import { useState } from "react";
import { useFamily } from "../../context/FamilyContext";
import "./KidDashboardTour.css";

const TIPS = [
  {
    emoji: "🏆",
    title: "These are your points!",
    body: "Do chores to earn more. The big number is your total — trade points for rewards your parent picks!",
  },
  {
    emoji: "✅",
    title: "Tap Done when you finish a chore",
    body: "Open the Dashboard tab to see what's due. Tap Done — your parent approves it and you get the points.",
  },
  {
    emoji: "🎁",
    title: "Spend points on rewards",
    body: "Open the Rewards tab to see what you can claim. Save up for the big stuff!",
  },
  {
    emoji: "🎨",
    title: "Make it yours",
    body: "In Settings you can pick your color or change your PIN. Tell your parent if you change your PIN!",
  },
];

export default function KidDashboardTour({ kid, familyId }) {
  const { updateKid } = useFamily();
  const [step, setStep] = useState(0);
  const tip = TIPS[step];

  const finish = async () => {
    if (!familyId || !kid?.id) return;
    try { await updateKid(familyId, kid.id, { kidTourDone: true }); } catch {}
  };

  const next = () => {
    if (step < TIPS.length - 1) setStep(step + 1);
    else finish();
  };

  const skip = () => finish();

  if (!tip) return null;

  return (
    <div className="kid-tour" role="status" aria-live="polite">
      <button className="kid-tour-skip" onClick={skip} aria-label="Dismiss tour">✕</button>
      <div className="kid-tour-emoji" aria-hidden="true">{tip.emoji}</div>
      <h3 className="kid-tour-title">{tip.title}</h3>
      <p className="kid-tour-body">{tip.body}</p>
      <div className="kid-tour-footer">
        <span className="kid-tour-progress">
          {TIPS.map((_, i) => (
            <span key={i} className={"kid-tour-dot" + (i === step ? " active" : "")} />
          ))}
        </span>
        <button className="kid-tour-next" onClick={next}>
          {step < TIPS.length - 1 ? "Next →" : "Got it ✨"}
        </button>
      </div>
    </div>
  );
}
