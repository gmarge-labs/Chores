import ReportsModal from './ReportsModal';
import { useState, useEffect } from "react";
import { sendVerificationLink } from "../../firebase/email";
import { useAuth } from "../../context/AuthContext";
import { useFamily } from "../../context/FamilyContext";
import RainbowTitle from "../shared/RainbowTitle";
import Button from "../shared/Button";
import KidCard from "./KidCard";
import "./FamilyDashboard.css";
import SettingsModal from "./SettingsModal";
import PricingModal from "./PricingModal";
import OnboardingWizard from "./OnboardingWizard";
import DashboardTour from "./DashboardTour";
import Background from '../shared/Background';
import { planStatus } from "../../util/plan";
import { openSubscriptionPortal } from "../../firebase/stripe";
import { trackEvent } from "../../util/analytics";

const MOCK_KIDS = [
  { id: "k1", name: "Simra",  points: 149, pointsPerDollarReward: 20, dollarRewardValue: 1, accentColour: "#f07a45", awaiting: [] },
  { id: "k2", name: "Rayyan", points: 100, pointsPerDollarReward: 20, dollarRewardValue: 1, accentColour: "#3f84db", awaiting: [] },
  { id: "k3", name: "Jinan",  points: 105, pointsPerDollarReward: 20, dollarRewardValue: 1, accentColour: "#2f9f8f", awaiting: [] },
];
const MOCK_FAMILY = { id: "f1", familyName: "Bulamas" };

export default function FamilyDashboard() {
  const { family, kids, loadFamily } = useFamily();
  const { user, logout } = useAuth();
  const [showSettings, setShowSettings] = useState(false);
  const [showReports, setShowReports] = useState(false);
  const [showPricing, setShowPricing] = useState(false);
  const [toast, setToast] = useState(null); // { kind: "success" | "info" | "error", text: string }
  const [openingPortal, setOpeningPortal] = useState(false);
  const [resendState, setResendState] = useState("idle"); // idle | sending | sent | error

  const status = planStatus(family);
  const needsVerify = user && user.emailVerified === false;

  const handleResend = async () => {
    if (resendState === "sending") return;
    setResendState("sending");
    try {
      await sendVerificationLink(user.email);
      setResendState("sent");
    } catch (e) {
      console.warn("[FamilyDashboard] resend verification failed:", e.message);
      setResendState("error");
    }
  };

  const [confirmManageOpen, setConfirmManageOpen] = useState(false);

  const handleManage = () => setConfirmManageOpen(true);

  const proceedToPortal = async () => {
    if (openingPortal) return;
    setOpeningPortal(true);
    try {
      const ownerUid = user?.uid || family?.ownerUid;
      await openSubscriptionPortal(ownerUid);
      // Control transfers to Stripe portal — control returns via window.location
    } catch (e) {
      console.error("[FamilyDashboard] portal failed:", e);
      setToast({ kind: "error", text: "Couldn't open subscription portal. Try again." });
      setTimeout(() => setToast(null), 4000);
      setOpeningPortal(false);
      setConfirmManageOpen(false);
    }
  };

  // Format family.subscriptionEndsAt (ISO string) into "May 14, 2026" so
  // the cancel-confirm modal can show how much access is still paid for.
  const formattedSubEndsAt = family?.subscriptionEndsAt
    ? new Date(family.subscriptionEndsAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })
    : null;

  // Handle Stripe return URLs (?subscribed=true / ?cancelled=true).
  // The webhook updates the family doc server-side; we just show a toast and
  // refresh the family data so the new isPro/proTier reflects in the UI.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("subscribed") === "true") {
      setToast({ kind: "success", text: "🎉 Welcome to ChoreHeroes Pro! Your subscription is active." });
      trackEvent("subscription_started");
      if (family?.id) loadFamily(family.id).catch(() => {});
      // Strip the query param so a refresh doesn't re-toast
      const url = new URL(window.location.href);
      url.searchParams.delete("subscribed");
      window.history.replaceState({}, "", url.toString());
      const t = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(t);
    }
    if (params.get("cancelled") === "true") {
      setToast({ kind: "info", text: "Checkout cancelled — your trial is still active." });
      const url = new URL(window.location.href);
      url.searchParams.delete("cancelled");
      window.history.replaceState({}, "", url.toString());
      const t = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family?.id]);

  return (
    <div className="dashboard-page">
      <Background />
      {needsVerify && (
        <div className="verify-banner" role="status">
          <span className="verify-banner-text">
            <span className="verify-banner-emoji">✉️</span>
            <strong>Verify your email</strong> — we sent a link to <em>{user.email}</em>.
            Check your inbox (and spam) to confirm.
          </span>
          <button
            className="verify-banner-btn"
            onClick={handleResend}
            disabled={resendState === "sending" || resendState === "sent"}
          >
            {resendState === "idle"    && "Resend"}
            {resendState === "sending" && "Sending…"}
            {resendState === "sent"    && "✓ Sent"}
            {resendState === "error"   && "Try again"}
          </button>
        </div>
      )}
      <div className="dashboard-header">
        <div className="dashboard-title-area">
          <p className="dashboard-family-name">{(family?.familyName || "Your")} Family</p>
          <RainbowTitle size="md" />
        </div>
        <Button variant="ghost" size="sm" onClick={logout}>Log out</Button>
      </div>

      <div className="kid-grid">
        {kids.map(kid => (
          <KidCard key={kid.id} kid={kid} familyId={family?.id} />
        ))}
      </div>

      <div className="dashboard-actions">
        <button className="action-btn action-btn--reports" onClick={() => setShowReports(true)}>Reports<span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/></button>
        <button className="action-btn action-btn--settings" onClick={() => setShowSettings(true)}>Settings<span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/><span className="btn-bub"/></button>
      </div>
      {showReports && <ReportsModal onClose={() => setShowReports(false)} />}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      {showPricing && <PricingModal onClose={() => setShowPricing(false)} />}
      {family && family.onboardingDone !== true && <OnboardingWizard />}
      {family && family.onboardingDone === true && family.tourDone !== true && <DashboardTour />}

      {toast && (
        <div className={"plan-toast plan-toast--" + toast.kind} role="status">
          {toast.text}
        </div>
      )}

      <p className={"manage-sub manage-sub--" + status.tone}>
        {status.label}
        {status.cta === "upgrade" && (
          <button className="manage-sub-cta" onClick={() => setShowPricing(true)}>Upgrade →</button>
        )}
        {status.cta === "manage" && (
          <button className="manage-sub-link" onClick={handleManage} disabled={openingPortal}>
            {openingPortal ? "Opening…" : "Manage subscription"}
          </button>
        )}
      </p>

      {confirmManageOpen && (
        <div className="manage-overlay" onClick={() => !openingPortal && setConfirmManageOpen(false)}>
          <div className="manage-dialog" onClick={e => e.stopPropagation()}>
            <h3 className="manage-dialog-title">Manage subscription</h3>
            <p className="manage-dialog-body">
              You'll be sent to Stripe's secure portal where you can update your payment details
              {formattedSubEndsAt ? <> or cancel your plan. If you cancel, you'll keep access until <strong>{formattedSubEndsAt}</strong>.</> : <> or cancel your plan.</>}
            </p>
            <div className="manage-dialog-actions">
              <button
                className="manage-dialog-cancel"
                onClick={() => setConfirmManageOpen(false)}
                disabled={openingPortal}
              >Not now</button>
              <button
                className="manage-dialog-go"
                onClick={proceedToPortal}
                disabled={openingPortal}
              >{openingPortal ? "Opening…" : "Open portal"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
