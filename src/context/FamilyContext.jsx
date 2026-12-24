import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { auth, db } from "../firebase/config";
import { useAuth } from "./AuthContext";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection,
         onSnapshot, addDoc, query, where, getDocs, orderBy, serverTimestamp,
         arrayUnion, arrayRemove, deleteField, runTransaction } from "firebase/firestore";

const FamilyContext = createContext(null);

// How much approved-chore history to keep on each kid (Reports looks back 30 days).
const CHORE_LOG_DAYS = 45;
const CHORE_LOG_MAX = 800;

// Run a write; if it's refused, refresh the auth token once and retry. A refusal
// usually means the token is missing its family claim.
async function withFreshToken(fn) {
  try {
    return await fn();
  } catch (err) {
    const denied = err.code === "permission-denied" || /permission/i.test(err.message || "");
    if (!denied || !auth.currentUser) throw err;
    await auth.currentUser.getIdToken(true);
    return await fn();
  }
}

export function FamilyProvider({ children }) {
  const [family, setFamily] = useState(null);
  const [kids, setKids] = useState([]);
  const [kidsLoaded, setKidsLoaded] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [tasksLoaded, setTasksLoaded] = useState(false);
  const [familyStatus, setFamilyStatus] = useState("loading"); // loading | ready | missing | error
  const [saveError, setSaveError] = useState(null);

  const { user, claims } = useAuth();
  const uid = user?.uid || null;
  // Set only while the signed-in person belongs to the loaded family. Changes
  // on every login/logout, which restarts the members-only subscriptions.
  const memberKey = claims && family?.id && claims.familyId === family.id
    ? `${family.id}:${claims.uid}:${claims.role}`
    : null;

  const reportSaveError = useCallback((where, err) => {
    console.warn(`[${where}] save failed:`, err.code || "", err.message);
    setSaveError({ id: Date.now(), text: "That didn't save. Check your connection and try again." });
  }, []);
  const clearSaveError = useCallback(() => setSaveError(null), []);

  // Real-time tasks subscription — fires on any local or remote change to
  // families/{familyId}/tasks. Resubscribes whenever the member changes.
  useEffect(() => {
    setTasksLoaded(false);
    if (!memberKey) {
      setTasks([]);
      return;
    }
    const q = query(
      collection(db, "families", family.id, "tasks"),
      orderBy("createdAt", "asc")
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setTasks(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        setTasksLoaded(true);
      },
      (err) => console.warn("[FamilyContext] tasks subscription:", err.message)
    );
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberKey]);

  const loadFamily = useCallback(async (familyId) => {
    const snap = await getDoc(doc(db, "families", familyId));
    if (!snap.exists()) {
      setFamilyStatus("missing");
      return null;
    }
    const data = { id: snap.id, ...snap.data() };
    setFamily(data);
    setFamilyStatus("ready");
    // Kids are populated by the kids onSnapshot subscription (below).
    return data;
  }, []);

  // Auto-load the family as soon as anyone (even anonymous) is signed in, since
  // Firestore rules refuse reads before that. Prefers session.familyId, then
  // ch_device_familyId so KidLogin can show the kids before a session exists.
  const familyId = family?.id;
  useEffect(() => {
    if (!uid || familyId) return;
    let wanted = null;
    try {
      const session = JSON.parse(localStorage.getItem("ch_session") || "null");
      wanted = session?.familyId || localStorage.getItem("ch_device_familyId");
    } catch { /* unreadable storage — treat as a new device */ }
    if (!wanted) return;
    loadFamily(wanted).catch(err => {
      console.warn("[FamilyContext] auto-load skipped:", err.message);
      setFamilyStatus("error");
    });
  }, [uid, familyId, loadFamily]);

  // One-shot cleanup: older sign-ups left a login field on the family doc that
  // nothing reads. Remove it the next time the parent opens the app.
  const hasLegacyField = family?.parentPin !== undefined;
  useEffect(() => {
    if (!hasLegacyField || !memberKey || claims?.role !== "parent") return;
    updateDoc(doc(db, "families", familyId), { parentPin: deleteField() })
      .catch(err => console.warn("[FamilyContext] cleanup skipped:", err.message));
  }, [hasLegacyField, memberKey, claims?.role, familyId]);

  // Real-time kids subscription. Replaces the previous one-shot getDoc loop —
  // kids' points / claims / notifications now sync across devices in real time.
  useEffect(() => {
    if (!family?.id) {
      setKids([]);
      setKidsLoaded(false);
      return;
    }
    if (!uid) return;
    const kidsCol = collection(db, "families", family.id, "kids");
    const unsubscribe = onSnapshot(
      kidsCol,
      (snap) => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setKids(list);
        setKidsLoaded(true);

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
  }, [family?.id, uid]);

  // Real-time family-doc subscription so changes to family-scope settings
  // (heroThresholds, etc.) propagate across devices without a reload.
  useEffect(() => {
    if (!family?.id || !uid) return;
    const ref = doc(db, "families", family.id);
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) setFamily({ id: snap.id, ...snap.data() });
      },
      (err) => console.warn("[FamilyContext] family subscription:", err.message)
    );
    return unsubscribe;
  }, [family?.id, uid]);

  // Both return true when saved, false when refused. A refused write also shows
  // the shared "didn't save" message, and the live subscription restores the
  // real value on screen.
  const updateFamily = useCallback(async (familyId, updates) => {
    setFamily(prev => ({ ...prev, ...updates }));
    try {
      await withFreshToken(() => updateDoc(doc(db, "families", familyId), updates));
      return true;
    } catch (err) {
      reportSaveError("FamilyContext.updateFamily", err);
      return false;
    }
  }, [reportSaveError]);

  const updateKid = useCallback(async (familyId, kidId, updates) => {
    setKids(prev => prev.map(k => k.id === kidId ? { ...k, ...updates } : k));
    try {
      await withFreshToken(() => updateDoc(doc(db, "families", familyId, "kids", kidId), updates));
      return true;
    } catch (err) {
      reportSaveError("FamilyContext.updateKid", err);
      return false;
    }
  }, [reportSaveError]);

  // Change a kid based on their latest saved values. Use this for points and
  // lists, so two changes close together can't overwrite each other.
  // `change(kid)` returns the updates, or null to do nothing.
  const changeKid = useCallback(async (kidId, change) => {
    if (!familyId) return false;
    const ref = doc(db, "families", familyId, "kids", kidId);
    try {
      return await withFreshToken(() => runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return false;
        const updates = change({ id: snap.id, ...snap.data() });
        if (!updates) return false;
        tx.update(ref, updates);
        return true;
      }));
    } catch (err) {
      reportSaveError("FamilyContext.changeKid", err);
      return false;
    }
  }, [familyId, reportSaveError]);

  // Parent moves a task between lanes. The task and the points change together
  // or not at all. Returns { ok, awarded }.
  const settleTask = useCallback(async (taskId, to) => {
    if (!familyId) return { ok: false, awarded: 0 };
    const taskRef = doc(db, "families", familyId, "tasks", taskId);
    try {
      return await withFreshToken(() => runTransaction(db, async (tx) => {
        const taskSnap = await tx.get(taskRef);
        if (!taskSnap.exists()) return { ok: false, awarded: 0 };
        const task = taskSnap.data();
        if (task.status === to) return { ok: true, awarded: 0 };
        const pts = task.points || 0;
        const approving = to === "completed";
        const undoing = task.status === "completed";
        if (approving || undoing) {
          const kidRef = doc(db, "families", familyId, "kids", task.kidId);
          const kidSnap = await tx.get(kidRef);
          if (kidSnap.exists()) {
            const kid = kidSnap.data();
            // Reports reads this, because the task itself goes back to "due".
            const log = kid.choreLog || [];
            const last = log.findLastIndex(e => e.taskId === taskId);
            const cutoff = Date.now() - CHORE_LOG_DAYS * 86400000;
            const choreLog = approving
              ? [...log.filter(e => e.ts >= cutoff), { taskId, points: pts, ts: Date.now() }].slice(-CHORE_LOG_MAX)
              : log.filter((_, i) => i !== last);
            tx.update(kidRef, approving
              ? {
                  points: (kid.points || 0) + pts,
                  // Lifetime totals only ever go up; undo leaves them alone.
                  lifetimePointsEarned: (kid.lifetimePointsEarned || 0) + pts,
                  lifetimeTasksCompleted: (kid.lifetimeTasksCompleted || 0) + 1,
                  choreLog,
                }
              : { points: Math.max(0, (kid.points || 0) - pts), choreLog });
          }
        }
        // Approved without being marked done first: count it as done now.
        tx.update(taskRef, { status: to, ...(approving && task.status === "due" && { lastResetAt: serverTimestamp() }) });
        return { ok: true, awarded: approving ? pts : 0 };
      }));
    } catch (err) {
      reportSaveError("FamilyContext.settleTask", err);
      return { ok: false, awarded: 0 };
    }
  }, [familyId, reportSaveError]);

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
    if (!familyId) return false;
    try {
      await withFreshToken(() => updateDoc(doc(db, "families", familyId, "tasks", taskId), {
        status,
        // Remember when it was done, so an approved chore stays in Completed until
        // its next day or week instead of returning straight away.
        ...(status === "awaiting" && { lastResetAt: serverTimestamp() }),
      }));
      return true;
    } catch (err) {
      reportSaveError("FamilyContext.updateTaskStatus", err);
      return false;
    }
  }, [familyId, reportSaveError]);

  const deleteTask = useCallback(async (taskId) => {
    if (!familyId) return false;
    try {
      await withFreshToken(() => deleteDoc(doc(db, "families", familyId, "tasks", taskId)));
      return true;
    } catch (err) {
      reportSaveError("FamilyContext.deleteTask", err);
      return false;
    }
  }, [familyId, reportSaveError]);

  // Recurring task reset — flips approved tasks back to "due" when
  // their next occurrence has come around. lastResetAt is also set when a
  // chore is marked done. "Daily" resets at midnight (start of new local day).
  // "Weekly" resets 7 days after lastResetAt. "One-time"
  // and tasks with no schedule field never recur (back-compat for tasks
  // created before this feature).
  // Reads from a ref so the interval effect doesn't re-create on every snapshot.
  const tasksRef = useRef(tasks);
  useEffect(() => { tasksRef.current = tasks; }, [tasks]);

  const ownKidId = claims?.role === "kid" ? claims.kidId : null;
  const resetRecurringTasks = useCallback(async () => {
    if (!family?.id) return;
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startOfTodayMs = startOfToday.getTime();
    const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

    const candidates = (tasksRef.current || []).filter(t => {
      // Only approved chores come back. One still awaiting approval stays put, so
      // the kid keeps the points; it recurs once a parent approves it.
      if (t.status !== "completed") return false;
      // A kid's device only looks after that kid's own chores.
      if (ownKidId && t.kidId !== ownKidId) return false;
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
  }, [family?.id, ownKidId]);

  // Run as soon as the tasks arrive, every 5 minutes, and when someone comes
  // back to the app (timers pause while a phone or tablet sleeps).
  useEffect(() => {
    if (!memberKey || !tasksLoaded) return;
    resetRecurringTasks();
    const interval = setInterval(resetRecurringTasks, 5 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === "visible") resetRecurringTasks(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [memberKey, tasksLoaded, resetRecurringTasks]);

  // Create a kid: writes the kid public doc + the PIN to a private kid_secrets
  // doc + appends to family.kidIds.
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
      // The live subscriptions add the kid to the screen.
      return kidId;
    } catch (err) {
      reportSaveError("FamilyContext.addKid", err);
      return null;
    }
  }, [family?.id, reportSaveError]);

  // Set/reset a kid's PIN — writes to the private kid_secrets path and strips
  // any legacy plaintext PIN field off the public kid doc (one-shot cleanup
  // for families migrated from the old schema).
  const setKidPin = useCallback(async (kidId, pin) => {
    if (!family?.id || !kidId || !pin) return;
    try {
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
      reportSaveError("FamilyContext.removeKid", err);
    }
  }, [family?.id, reportSaveError]);

  return (
    <FamilyContext.Provider value={{ family, familyStatus, memberKey, kids, kidsLoaded, tasks, saveError, clearSaveError, reportSaveError, loadFamily, updateFamily, updateKid, changeKid, settleTask, getKid, addKid, removeKid, setKidPin, addTask, updateTaskStatus, deleteTask, setFamily, setKids }}>
      {children}
    </FamilyContext.Provider>
  );
}

export const useFamily = () => useContext(FamilyContext);
