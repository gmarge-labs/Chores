import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { db } from "../firebase/config";
import { doc, setDoc, getDoc, onSnapshot, runTransaction } from "firebase/firestore";
import { useFamily } from "./FamilyContext";

const LibrariesContext = createContext(null);

const STORAGE_KEY = "ch_active_quest_v1";
const HISTORY_KEY = "ch_quest_history_v1";

// Mock initial quest used only when nothing's in storage.
const INITIAL_QUEST = {
  id: "q1",
  title: "Pizza Friday",
  emoji: "🍕",
  description: "Family pizza night when we hit the goal!",
  goal: 200,
  contributions: [],
  createdAt: Date.now(),
};

function loadQuest() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return INITIAL_QUEST;
    if (raw === "null") return null;
    return JSON.parse(raw);
  } catch (e) {
    return INITIAL_QUEST;
  }
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

export function LibrariesProvider({ children }) {
  const { family, memberKey, reportSaveError } = useFamily();
  // Raw setters drive local state; the wrapped setters below also write to Firestore.
  const [bonusLibrary, setBonusLibraryRaw] = useState([]);
  const [taskLibrary, setTaskLibraryRaw] = useState([]);
  const [rewardLibrary, setRewardLibraryRaw] = useState([]);
  const [penaltyLibrary, setPenaltyLibraryRaw] = useState([]);
  // loadQuest/loadHistory still seed initial state from localStorage so the migration
  // path below has something to copy into Firestore the first time a family loads.
  const [activeQuest, setActiveQuestRaw] = useState(loadQuest);
  const [questHistory, setQuestHistoryRaw] = useState(loadHistory);

  // Subscribe to families/{familyId}/libraries/main — single doc holding all three lists.
  // Resubscribes when the signed-in member changes; clears local state when there is none.
  useEffect(() => {
    if (!memberKey) {
      setTaskLibraryRaw([]);
      setBonusLibraryRaw([]);
      setRewardLibraryRaw([]);
      setPenaltyLibraryRaw([]);
      return;
    }
    const ref = doc(db, "families", family.id, "libraries", "main");
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        const data = snap.data() || {};
        setTaskLibraryRaw(data.taskLibrary || []);
        setBonusLibraryRaw(data.bonusLibrary || []);
        setRewardLibraryRaw(data.rewardLibrary || []);
        setPenaltyLibraryRaw(data.penaltyLibrary || []);
      },
      (err) => console.warn("[Libraries] subscription:", err.message)
    );
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberKey]);

  // Wrap each library setter so consumers can keep using setX(prev => next) ergonomics
  // while the change also persists to Firestore. The onSnapshot above will echo the
  // server-confirmed value back into local state.
  const writeLibraryField = useCallback((field, value) => {
    if (!family?.id) return;
    setDoc(
      doc(db, "families", family.id, "libraries", "main"),
      { [field]: value },
      { merge: true }
    ).catch(err => reportSaveError(`Libraries.${field}`, err));
  }, [family?.id, reportSaveError]);

  const setTaskLibrary = useCallback((updater) => {
    const next = typeof updater === "function" ? updater(taskLibrary) : updater;
    setTaskLibraryRaw(next);
    writeLibraryField("taskLibrary", next);
  }, [taskLibrary, writeLibraryField]);

  const setBonusLibrary = useCallback((updater) => {
    const next = typeof updater === "function" ? updater(bonusLibrary) : updater;
    setBonusLibraryRaw(next);
    writeLibraryField("bonusLibrary", next);
  }, [bonusLibrary, writeLibraryField]);

  const setRewardLibrary = useCallback((updater) => {
    const next = typeof updater === "function" ? updater(rewardLibrary) : updater;
    setRewardLibraryRaw(next);
    writeLibraryField("rewardLibrary", next);
  }, [rewardLibrary, writeLibraryField]);

  const setPenaltyLibrary = useCallback((updater) => {
    const next = typeof updater === "function" ? updater(penaltyLibrary) : updater;
    setPenaltyLibraryRaw(next);
    writeLibraryField("penaltyLibrary", next);
  }, [penaltyLibrary, writeLibraryField]);

  // Quest sync — single doc at families/{familyId}/quest/main holds { active, history }.
  // First load on a family with no doc seeds it from current local state (i.e. localStorage),
  // making the localStorage → Firestore migration a one-shot copy. After that Firestore is
  // canonical and the localStorage keys are ignored on subsequent loads.
  useEffect(() => {
    if (!memberKey) return;
    const ref = doc(db, "families", family.id, "quest", "main");
    let cancelled = false;
    let unsubscribe = null;

    (async () => {
      try {
        const snap = await getDoc(ref);
        if (cancelled) return;
        if (!snap.exists()) {
          await setDoc(ref, {
            active: activeQuest ?? null,
            history: questHistory ?? [],
          });
        }
      } catch (err) {
        console.warn("[Quest] seed check skipped:", err.message);
      }
      if (cancelled) return;

      unsubscribe = onSnapshot(
        ref,
        (s) => {
          const data = s.data() || {};
          if ("active" in data) setActiveQuestRaw(data.active);
          if ("history" in data) setQuestHistoryRaw(data.history || []);
        },
        (err) => console.warn("[Quest] subscription:", err.message)
      );
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
    // activeQuest/questHistory captured at mount-time are intentional — they're the
    // localStorage seed for the migration write. We don't want the effect to re-run
    // every time those values change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberKey]);

  const writeQuestField = useCallback((field, value) => {
    if (!family?.id) return;
    setDoc(
      doc(db, "families", family.id, "quest", "main"),
      { [field]: value },
      { merge: true }
    ).catch(err => reportSaveError(`Quest.${field}`, err));
  }, [family?.id, reportSaveError]);

  const setActiveQuest = useCallback((updater) => {
    const next = typeof updater === "function" ? updater(activeQuest) : updater;
    setActiveQuestRaw(next);
    writeQuestField("active", next);
  }, [activeQuest, writeQuestField]);

  const setQuestHistory = useCallback((updater) => {
    const next = typeof updater === "function" ? updater(questHistory) : updater;
    setQuestHistoryRaw(next);
    writeQuestField("history", next);
  }, [questHistory, writeQuestField]);

  // Move points from a kid to the family quest in one step, so points can't
  // vanish and two kids donating at once both count. Returns true if it worked.
  const donateToQuest = useCallback(async (kidId, amount) => {
    if (!family?.id || !(amount > 0)) return false;
    const kidRef = doc(db, "families", family.id, "kids", kidId);
    const questRef = doc(db, "families", family.id, "quest", "main");
    try {
      return await runTransaction(db, async (tx) => {
        const kidSnap = await tx.get(kidRef);
        const questSnap = await tx.get(questRef);
        const quest = questSnap.data()?.active;
        const balance = kidSnap.data()?.points || 0;
        if (!quest || balance < amount) return false;
        const contributions = [...(quest.contributions || []), { kidId, points: amount, ts: Date.now() }];
        const total = contributions.reduce((sum, c) => sum + c.points, 0);
        const active = { ...quest, contributions };
        if (total >= quest.goal && !active.completedAt) active.completedAt = Date.now();
        tx.update(kidRef, { points: balance - amount });
        tx.set(questRef, { active }, { merge: true });
        return true;
      });
    } catch (err) {
      reportSaveError("Quest.donate", err);
      return false;
    }
  }, [family?.id, reportSaveError]);

  const archiveActiveQuest = () => {
    setActiveQuest(prev => {
      if (prev) setQuestHistory(h => [{ ...prev, archivedAt: Date.now() }, ...h]);
      return null;
    });
  };

  const value = {
    bonusLibrary, setBonusLibrary,
    taskLibrary, setTaskLibrary,
    rewardLibrary, setRewardLibrary,
    penaltyLibrary, setPenaltyLibrary,
    activeQuest, setActiveQuest,
    questHistory, setQuestHistory,
    donateToQuest,
    archiveActiveQuest,
  };

  return (
    <LibrariesContext.Provider value={value}>
      {children}
    </LibrariesContext.Provider>
  );
}

export function useLibraries() {
  const ctx = useContext(LibrariesContext);
  if (!ctx) {
    throw new Error("useLibraries must be used inside a LibrariesProvider");
  }
  return ctx;
}
