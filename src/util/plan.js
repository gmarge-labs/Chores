// =============================================================================
// Plan / subscription status helpers — shared by FamilyDashboard, the route
// guard, and any future paywall-aware UI.
// =============================================================================

export const TRIAL_DAYS = 14;

// Returns the per-family display + flow state used by FamilyDashboard's status
// pill and elsewhere. Pure function — safe to call repeatedly.
export function planStatus(family) {
  if (!family) return { label: "Loading…", cta: null, tone: "neutral" };
  if (family.isTester) {
    return { label: "Tester family · ✦ unlimited access", cta: null, tone: "tester" };
  }
  if (family.isPro) {
    const tierLabel = family.proTier === "tier2" ? "Pro + Voice" : "Pro";
    return { label: `ChoreHeroes ${tierLabel}`, cta: "manage", tone: "pro" };
  }
  // Free trial — count days remaining.
  const start = family.trialStartDate ? new Date(family.trialStartDate) : null;
  if (!start || isNaN(start.getTime())) {
    return { label: "Free trial", cta: "upgrade", tone: "trial" };
  }
  const daysLeft = Math.max(0, TRIAL_DAYS - Math.floor((Date.now() - start.getTime()) / 86400000));
  if (daysLeft === 0)  return { label: "Trial ended — upgrade to keep using ChoreHeroes", cta: "upgrade", tone: "expired" };
  if (daysLeft === 1)  return { label: "Free trial — 1 day left",  cta: "upgrade", tone: "trial" };
  return                       { label: `Free trial — ${daysLeft} days left`, cta: "upgrade", tone: "trial" };
}

// True when the family must hit the paywall before they can use the app.
// Tester families are always exempt; Pro families never expire (their access
// is governed by Stripe, not the trial timer).
export function isTrialExpired(family) {
  if (!family) return false;
  if (family.isTester) return false;
  if (family.isPro) return false;
  const start = family.trialStartDate ? new Date(family.trialStartDate) : null;
  if (!start || isNaN(start.getTime())) return false;
  const elapsedDays = (Date.now() - start.getTime()) / 86400000;
  return elapsedDays >= TRIAL_DAYS;
}
