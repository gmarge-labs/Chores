import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { auth, db } from "../firebase/config";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection,
         onSnapshot, addDoc, query, where, getDocs, orderBy, serverTimestamp,
         arrayUnion, arrayRemove } from "firebase/firestore";

const FamilyContext = createContext(null);

export function FamilyProvider({ children }) {
  const [family, setFamily] = useState(null);
  const [kids, setKids] = useState([]);
  const [tasks, setTasks] = useState([]);

  // Real-time tasks subscription — fires on any local or remote change to
  // families/{familyId}/tasks. Resubscribes whenever family.id changes.
  useEffect(() => {
    if (!family?.id) {
      setTasks([]);
      return;
    }
    const q = query(
      collection(db, "families", family.id, "tasks"),
      orderBy("createdAt", "asc")
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => setTasks(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      (err) => console.warn("[FamilyContext] tasks subscription:", err.message)
    );
    return unsubscribe;
  }, [family?.id]);

  // Auto-load family on app mount.
  // Prefers session.familyId (parent or kid), falls back to ch_device_familyId
  // so KidLogin can show real kids before any session exists.
  // Awaits auth.authStateReady() so we don't fire Firestore reads before the
  // anonymous sign-in (in AuthContext) has settled — Firestore rules require
  // request.auth != null.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await auth.authStateReady();
        if (cancelled) return;
        const sessionRaw = localStorage.getItem("ch_session");
        const session = sessionRaw ? JSON.parse(sessionRaw) : null;
        const deviceFamilyId = localStorage.getItem("ch_device_familyId");
        const familyId = session?.familyId || deviceFamilyId;

        // For parent sessions, proactively ensure claims are minted. Belt-
        // and-suspenders alongside AuthContext's migration — covers the case
        // where the SPA was loaded before the migration code existed (claims
        // may be missing despite a valid session).
        if (session?.role === "parent" && session.familyId && auth.currentUser) {
          try {
            const tok = await auth.currentUser.getIdTokenResult();
            if (tok.claims.familyId !== session.familyId) {
              const { ensureParentClaims } = await import("../firebase/claims");
              await ensureParentClaims(session.familyId);
            }
          } catch (e) {
            console.warn("[FamilyContext] parent claims check skipped:", e.message);
          }
        }

        if (familyId) {
          loadFamily(familyId).catch(err =>
            console.warn("[FamilyContext] auto-load skipped:", err.message)
          );
        }
      } catch (err) {
        console.warn("[FamilyContext] auto-load setup failed:", err.message);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadFamily = useCallback(async (familyId) => {
    const snap = await getDoc(doc(db, "families", familyId));
    if (!snap.exists()) return null;
    const data = { id: snap.id, ...snap.data() };
    setFamily(data);
    // Kids are populated by the kids onSnapshot subscription (below).
    return data;
  }, []);

  // Real-time kids subscription. Replaces the previous one-shot getDoc loop —
  // kids' points / claims / notifications now sync across devices in real time.
  useEffect(() => {
    if (!family?.id) {
      setKids([]);
      return;
    }
    const kidsCol = collection(db, "families", family.id, "kids");
    const unsubscribe = onSnapshot(
      kidsCol,
      (snap) => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setKids(list);

        // One-shot migration: legacy kid docs stored a plaintext `pin` (or
        // `kidPin`) field. Move it to the private kid_secrets subcollection
        // and strip the field off the public doc. Runs only when the caller
        // is the family's parent (kids can't write kid_secrets for other kids
        // anyway, so the no-op is fine).
        (async () => {
          if (!auth.currentUser) return;
          try {
            const tok = await auth.currentUser.getIdTokenResult();
            if (tok.claims.role !== "parent" || tok.claims.familyId !== family.id) return;
            const { deleteField } = await import("firebase/firestore");
            for (const k of list) {
              const legacyPin = k.pin || k.kidPin;
              if (!legacyPin) continue;
              try {
                await setDoc(doc(db, "families", family.id, "kid_secrets", k.id), { pin: legacyPin }, { merge: true });
                await updateDoc(doc(db, "families", family.id, "kids", k.id), {
                  pin: deleteField(),
                  kidPin: deleteField(),
                });
                console.info("[FamilyContext] migrated PIN for kid", k.id);
              } catch (e) {
                console.warn("[FamilyContext] PIN migration skipped for", k.id, e.message);
              }
            }
          } catch (e) { /* token check failed, skip silently */ }
        })();
      },
      (err) => console.warn("[FamilyContext] kids subscription:", err.message)
    );
    return unsubscribe;
  }, [family?.id]);

  // Real-time family-doc subscription so changes to family-scope settings
  // (heroThresholds, etc.) propagate across devices without a reload.
  useEffect(() => {
    if (!family?.id) return;
    const ref = doc(db, "families", family.id);
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) setFamily({ id: snap.id, ...snap.data() });
      },
      (err) => console.warn("[FamilyContext] family subscription:", err.message)
    );
    return unsubscribe;
  }, [family?.id]);

  const updateFamily = useCallback(async (familyId, updates) => {
    // Optimistic local update first
    setFamily(prev => ({ ...prev, ...updates }));
    // Try Firestore but do not break if offline / not wired
    try {
      await updateDoc(doc(db, "families", familyId), updates);
    } catch (err) {
      console.warn("[FamilyContext] updateFamily Firestore skipped:", err.message);
    }
  }, []);

  const updateKid = useCallback(async (familyId, kidId, updates) => {
    // Optimistic local update first
    setKids(prev => prev.map(k => k.id === kidId ? { ...k, ...updates } : k));
    try {
      await updateDoc(doc(db, "families", familyId, "kids", kidId), updates);
    } catch (err) {
      console.warn("[FamilyContext] updateKid Firestore skipped:", err.message);
    }
  }, []);

  const getKid = useCallback((kidId) => kids.find(k => k.id === kidId), [kids]);

  const addTask = useCallback(async (task, kidIds) => {
    if (!family?.id) return [];
    const tasksCol = collection(db, "families", family.id, "tasks");
    const ids = await Promise.all(
      kidIds.map(kidId =>
        addDoc(tasksCol, {
          kidId,
          title: task.title,
          emoji: task.emoji ?? null,
          meta: task.meta ?? "",
          points: task.points ?? 0,
          schedule: task.schedule ?? "one-time",
          status: "due",
          createdAt: serverTimestamp(),
          lastResetAt: serverTimestamp(),
        }).then(ref => ref.id)
      )
    );
    return ids;
  }, [family?.id]);

  const updateTaskStatus = useCallback(async (taskId, status) => {
    if (!family?.id) return;
    const ref = doc(db, "families", family.id, "tasks", taskId);
    try {
      await updateDoc(ref, { status });
    } catch (err) {
      // permission-denied here almost always means the auth token is missing
      // the {familyId} claim (e.g., kid token refreshed without persisted
      // claims, or parent claims never minted). Force a token refresh and
      // try once more — covers stale-claim cases without a re-login.
      const isPermDenied = (err.code === "permission-denied")
        || /permission/i.test(err.message || "");
      if (isPermDenied && auth.currentUser) {
        try {
          await auth.currentUser.getIdToken(true);
          await updateDoc(ref, { status });
          return;
        } catch (retryErr) {
          console.error("[FamilyContext] updateTaskStatus retry failed:", retryErr.code || "", retryErr.message);
          throw retryErr;
        }
      }
      console.error("[FamilyContext] updateTaskStatus failed:", err.code || "", err.message);
      throw err;
    }
  }, [family?.id]);

  const deleteTask = useCallback(async (taskId) => {
    if (!family?.id) return;
    try {
      await deleteDoc(doc(db, "families", family.id, "tasks", taskId));
    } catch (err) {
      console.warn("[FamilyContext] deleteTask skipped:", err.message);
    }
  }, [family?.id]);

  // Recurring task reset — flips eligible non-due tasks back to "due" when
  // their next occurrence has come around. "Daily" resets at midnight (start
  // of new local day). "Weekly" resets 7 days after lastResetAt. "One-time"
  // and tasks with no schedule field never recur (back-compat for tasks
  // created before this feature).
  // Reads from a ref so the interval effect doesn't re-create on every snapshot.
  const tasksRef = useRef(tasks);
  useEffect(() => { tasksRef.current = tasks; }, [tasks]);

  const resetRecurringTasks = useCallback(async () => {
    if (!family?.id) return;
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startOfTodayMs = startOfToday.getTime();
    const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

    const candidates = (tasksRef.current || []).filter(t => {
      if (t.status === "due") return false;
      if (!t.schedule || t.schedule === "one-time") return false;
      const lastResetMs = t.lastResetAt?.toMillis?.() ?? 0;
      if (t.schedule === "daily")  return lastResetMs < startOfTodayMs;
      if (t.schedule === "weekly") return now - lastResetMs >= WEEK_MS;
      return false;
    });

    if (candidates.length === 0) return;
    await Promise.all(
      candidates.map(t =>
        updateDoc(doc(db, "families", family.id, "tasks", t.id), {
          status: "due",
          lastResetAt: serverTimestamp(),
        }).catch(err =>
          console.warn(`[FamilyContext] reset ${t.id} skipped:`, err.message)
        )
      )
    );
  }, [family?.id]);

  useEffect(() => {
    if (!family?.id) return;
    // Run once on family load (after the first tasks snapshot has populated).
    // The 1.5s delay gives onSnapshot a chance to deliver initial data.
    const initial = setTimeout(resetRecurringTasks, 1500);
    const interval = setInterval(resetRecurringTasks, 5 * 60 * 1000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [family?.id, resetRecurringTasks]);

  // Create a kid: writes the kid public doc + the PIN to a private kid_secrets
  // doc + appends to family.kidIds. Optimistic on the public side.
  const addKid = useCallback(async (kidData) => {
    if (!family?.id) return null;
    const kidId = "k" + Date.now();
    // Pull the PIN out of the input — it lives in a private subcollection,
    // not on the public kid doc.
    const { pin, ...publicFields } = kidData || {};
    const fullData = { points: 0, ...publicFields };
    try {
      // Belt-and-suspenders: ensure parent claims are present before writing.
      // Idempotent and only refreshes the token if claims are missing.
      try {
        if (auth.currentUser) {
          const tok = await auth.currentUser.getIdTokenResult();
          if (tok.claims.familyId !== family.id) {
            const { ensureParentClaims } = await import("../firebase/claims");
            await ensureParentClaims(family.id);
          }
        }
      } catch (e) { /* fall through — let the write fail with a clear error */ }
      await setDoc(doc(db, "families", family.id, "kids", kidId), fullData);
      if (pin) {
        await setDoc(doc(db, "families", family.id, "kid_secrets", kidId), { pin });
      }
      await updateDoc(doc(db, "families", family.id), {
        kidIds: arrayUnion(kidId),
      });
      setKids(prev => [...prev, { id: kidId, ...fullData }]);
      setFamily(prev => prev && ({
        ...prev,
        kidIds: [...(prev.kidIds || []), kidId],
      }));
      return kidId;
    } catch (err) {
      console.warn("[FamilyContext] addKid skipped:", err.message);
      return null;
    }
  }, [family?.id]);

  // Set/reset a kid's PIN — writes to the private kid_secrets path and strips
  // any legacy plaintext PIN field off the public kid doc (one-shot cleanup
  // for families migrated from the old schema).
  const setKidPin = useCallback(async (kidId, pin) => {
    if (!family?.id || !kidId || !pin) return;
    try {
      const { deleteField } = await import("firebase/firestore");
      await setDoc(doc(db, "families", family.id, "kid_secrets", kidId), { pin }, { merge: true });
      try {
        await updateDoc(doc(db, "families", family.id, "kids", kidId), {
          pin: deleteField(),
          kidPin: deleteField(),
        });
      } catch {}
    } catch (err) {
      console.warn("[FamilyContext] setKidPin failed:", err.message);
      throw err;
    }
  }, [family?.id]);

  // Delete a kid: cascades to their tasks, then removes the kid doc + family.kidIds entry.
  const removeKid = useCallback(async (kidId) => {
    if (!family?.id) return;
    try {
      const tasksQ = query(
        collection(db, "families", family.id, "tasks"),
        where("kidId", "==", kidId)
      );
      const taskSnap = await getDocs(tasksQ);
      await Promise.all(taskSnap.docs.map(d => deleteDoc(d.ref)));

      await deleteDoc(doc(db, "families", family.id, "kids", kidId));
      // Also drop the private PIN doc — best-effort, ignore if it never existed.
      try { await deleteDoc(doc(db, "families", family.id, "kid_secrets", kidId)); } catch {}
      await updateDoc(doc(db, "families", family.id), {
        kidIds: arrayRemove(kidId),
      });
      setKids(prev => prev.filter(k => k.id !== kidId));
      setFamily(prev => prev && ({
        ...prev,
        kidIds: (prev.kidIds || []).filter(id => id !== kidId),
      }));
    } catch (err) {
      console.warn("[FamilyContext] removeKid skipped:", err.message);
    }
  }, [family?.id]);

  return (
    <FamilyContext.Provider value={{ family, kids, tasks, loadFamily, updateFamily, updateKid, getKid, addKid, removeKid, setKidPin, addTask, updateTaskStatus, deleteTask, setFamily, setKids }}>
      {children}
    </FamilyContext.Provider>
  );
}

export const useFamily = () => useContext(FamilyContext);
