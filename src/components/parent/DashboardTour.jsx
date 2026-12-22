import { useState } from "react";
import { useFamily } from "../../context/FamilyContext";
import "./DashboardTour.css";

const TIPS = [
  {
    emoji: "👆",
    title: "Tap a kid's card",
    body: "Opens their dashboard — tasks they've done, points earned, rewards claimed.",
  },
  {
    emoji: "📊",
    title: "Reports",
    body: "See how each kid is doing — completed tasks, points earned, claims pending.",
  },
  {
    emoji: "⚙️",
    title: "Settings",
    body: "Add or remove kids, manage rewards, set PINs, edit Family Quests.",
  },
  {
    emoji: "📧",
    title: "Email notifications",
    body: "When a kid marks a task done, you'll get an email with a Review & Approve link. Toggle it off any time in Settings → Notifications.",
  },
];

export default function DashboardTour() {
  const { family, updateFamily } = useFamily();
  const [step, setStep] = useState(0);
  const tip = TIPS[step];

  const finish = async () => {
    if (!family?.id) return;
    try {
      await updateFamily(family.id, { tourDone: true });
    } catch {}
  };

  const next = () => {
    if (step < TIPS.length - 1) {
      setStep(step + 1);
    } else {
      finish();
    }
  };

  const skip = () => finish();

  if (!tip) return null;

  return (
    <div className="dashboard-tour" role="status" aria-live="polite">
      <button className="tour-skip" onClick={skip} aria-label="Dismiss tour">✕</button>
      <div className="tour-emoji" aria-hidden="true">{tip.emoji}</div>
      <h3 className="tour-title">{tip.title}</h3>
      <p className="tour-body">{tip.body}</p>
      <div className="tour-footer">
        <span className="tour-progress">{step + 1} / {TIPS.length}</span>
        <button className="tour-next" onClick={next}>
          {step < TIPS.length - 1 ? "Next →" : "Got it ✓"}
        </button>
      </div>
    </div>
  );
}
