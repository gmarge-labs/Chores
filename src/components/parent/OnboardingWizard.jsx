import { useState } from "react";
import { useFamily } from "../../context/FamilyContext";
import { useLibraries } from "../../context/LibrariesContext";
import "./OnboardingWizard.css";

export default function OnboardingWizard() {
  const { family, kids, addTask, updateFamily } = useFamily();
  const { rewardLibrary, setRewardLibrary, activeQuest, setActiveQuest } = useLibraries();

  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Step 1 state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPoints, setTaskPoints] = useState(10);
  // Step 2 state
  const [rewardName, setRewardName] = useState("");
  const [rewardPoints, setRewardPoints] = useState(50);
  // Step 3 state
  const [questTitle, setQuestTitle] = useState("");
  const [questGoal, setQuestGoal] = useState(200);

  const finish = async () => {
    if (!family?.id) return;
    try {
      await updateFamily(family.id, { onboardingDone: true });
    } catch {}
  };

  const next = () => {
    setError("");
    setStep((s) => Math.min(s + 1, 3));
  };

  const handleSaveTask = async () => {
    setError("");
    if (!taskTitle.trim()) return setError("Pick a name for the task.");
    if (!kids || kids.length === 0) {
      // No kids to assign to — skip silently.
      next();
      return;
    }
    setBusy(true);
    try {
      await addTask(
        { title: taskTitle.trim(), emoji: "✨", meta: "Daily", points: Number(taskPoints) || 5, schedule: "daily" },
        kids.map((k) => k.id)
      );
      setTaskTitle("");
      next();
    } catch (e) {
      setError(e.message || "Couldn't save task.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveReward = async () => {
    setError("");
    if (!rewardName.trim()) return setError("Pick a name for the reward.");
    setBusy(true);
    try {
      const r = {
        id: "r" + Date.now(),
        emoji: "🎁",
        name: rewardName.trim(),
        points: Number(rewardPoints) || 50,
      };
      setRewardLibrary([r, ...(rewardLibrary || [])].slice(0, 30));
      setRewardName("");
      next();
    } catch (e) {
      setError(e.message || "Couldn't save reward.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveQuest = async () => {
    setError("");
    if (!questTitle.trim()) return setError("Pick a name for the quest.");
    setBusy(true);
    try {
      setActiveQuest({
        ...(activeQuest || { id: "q" + Date.now(), contributions: [], createdAt: Date.now() }),
        title: questTitle.trim(),
        emoji: "🎯",
        description: "",
        goal: Number(questGoal) || 200,
      });
      setStep(3); // step 3 = "all done" screen
    } catch (e) {
      setError(e.message || "Couldn't save quest.");
    } finally {
      setBusy(false);
    }
  };

  const dismiss = async () => {
    await finish();
  };

  return (
    <div className="onboarding-overlay" role="dialog" aria-modal="true">
      <div className="onboarding-card">
        <button className="onboarding-skip-all" onClick={dismiss} aria-label="Skip onboarding">
          Skip ✕
        </button>

        <div className="onboarding-progress" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className={"onboarding-dot" + (i <= step ? " active" : "")} />
          ))}
        </div>

        {step === 0 && (
          <>
            <h2 className="onboarding-title">Add your first task ✨</h2>
            <p className="onboarding-hint">
              We've added a few starter tasks for you. Want to add one that's specific to your family?
            </p>
            <div className="onboarding-fields">
              <input
                className="onboarding-input"
                type="text"
                placeholder="e.g. Walk the dog"
                value={taskTitle}
                onChange={(e) => { setTaskTitle(e.target.value); setError(""); }}
                maxLength={60}
                autoFocus
              />
              <div className="onboarding-row">
                <label className="onboarding-label">Points</label>
                <input
                  className="onboarding-input onboarding-input--small"
                  type="number"
                  min="1"
                  max="100"
                  value={taskPoints}
                  onChange={(e) => setTaskPoints(e.target.value)}
                />
              </div>
            </div>
            {error && <p className="onboarding-error">{error}</p>}
            <div className="onboarding-actions">
              <button className="onboarding-btn onboarding-btn--ghost" onClick={next} disabled={busy}>
                Skip
              </button>
              <button className="onboarding-btn" onClick={handleSaveTask} disabled={busy}>
                {busy ? "Saving…" : "Add task →"}
              </button>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h2 className="onboarding-title">Add a reward 🎁</h2>
            <p className="onboarding-hint">
              Kids spend points on rewards you set. Add one that'll motivate them.
            </p>
            <div className="onboarding-fields">
              <input
                className="onboarding-input"
                type="text"
                placeholder="e.g. Pick the family movie"
                value={rewardName}
                onChange={(e) => { setRewardName(e.target.value); setError(""); }}
                maxLength={60}
                autoFocus
              />
              <div className="onboarding-row">
                <label className="onboarding-label">Cost</label>
                <input
                  className="onboarding-input onboarding-input--small"
                  type="number"
                  min="1"
                  max="9999"
                  value={rewardPoints}
                  onChange={(e) => setRewardPoints(e.target.value)}
                />
                <span className="onboarding-suffix">points</span>
              </div>
            </div>
            {error && <p className="onboarding-error">{error}</p>}
            <div className="onboarding-actions">
              <button className="onboarding-btn onboarding-btn--ghost" onClick={next} disabled={busy}>
                Skip
              </button>
              <button className="onboarding-btn" onClick={handleSaveReward} disabled={busy}>
                {busy ? "Saving…" : "Add reward →"}
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="onboarding-title">Set a family quest 🎯</h2>
            <p className="onboarding-hint">
              A shared goal where kids pool points toward something big — pizza night, day trip, you pick.
            </p>
            <div className="onboarding-fields">
              <input
                className="onboarding-input"
                type="text"
                placeholder="e.g. Pizza Friday"
                value={questTitle}
                onChange={(e) => { setQuestTitle(e.target.value); setError(""); }}
                maxLength={40}
                autoFocus
              />
              <div className="onboarding-row">
                <label className="onboarding-label">Goal</label>
                <input
                  className="onboarding-input onboarding-input--small"
                  type="number"
                  min="10"
                  max="9999"
                  value={questGoal}
                  onChange={(e) => setQuestGoal(e.target.value)}
                />
                <span className="onboarding-suffix">points</span>
              </div>
            </div>
            {error && <p className="onboarding-error">{error}</p>}
            <div className="onboarding-actions">
              <button className="onboarding-btn onboarding-btn--ghost" onClick={() => setStep(3)} disabled={busy}>
                Skip
              </button>
              <button className="onboarding-btn" onClick={handleSaveQuest} disabled={busy}>
                {busy ? "Saving…" : "Start quest →"}
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="onboarding-celebrate" aria-hidden="true">🎉</div>
            <h2 className="onboarding-title">You're all set!</h2>
            <p className="onboarding-hint">
              Tap a kid's card to manage their tasks. Open Settings to add more rewards or change PINs anytime.
            </p>
            <div className="onboarding-actions">
              <button className="onboarding-btn" onClick={dismiss}>
                Open my dashboard
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
