// =============================================================================
// Stripe wiring — calls the Cloud Functions deployed on `chores-c605d`.
//
// Source for these functions lives in /Users/halima/chores-functions/functions/
// (separate repo, deployed independently). v2 just calls them.
// =============================================================================

import { auth } from "./config";

const REGION = "us-central1";
const PROJECT = "chores-c605d";
const FUNCTIONS_BASE = `https://${REGION}-${PROJECT}.cloudfunctions.net`;

// Stripe price IDs (Live mode). Source: chores-functions/functions/index.js:13-14.
export const STRIPE_PRICES = {
  tier1: "price_1TO5E9Rt74M3AjXKT7mRnvyE", // $4.99/mo — app only
  tier2: "price_1TO5JPRt74M3AjXK2gfE7BXv", // $9.99/mo — app + Home Assistant voice
};

// Marketing copy for the pricing UI. Single source of truth.
export const STRIPE_TIERS = [
  {
    id: "tier1",
    priceId: STRIPE_PRICES.tier1,
    name: "ChoreHeroes Pro",
    price: "$4.99",
    cadence: "/month",
    blurb: "Everything kids and parents need.",
    features: [
      "Unlimited kids, tasks, and rewards",
      "Cross-device sync in real time",
      "Family Quest + leaderboard",
      "Daily / weekly recurring chores",
      "Bonus + penalty points with notifications",
    ],
    highlight: false,
  },
  {
    id: "tier2",
    priceId: STRIPE_PRICES.tier2,
    name: "ChoreHeroes Pro + Voice",
    price: "$9.99",
    cadence: "/month",
    blurb: "Everything in Pro, plus voice announcements.",
    features: [
      "Everything in ChoreHeroes Pro",
      "Home Assistant voice announcements when kids earn or lose points",
    ],
    highlight: true,
  },
];

// The server works out whose billing this is from the login token.
async function signedInHeaders() {
  if (!auth.currentUser) throw new Error("Please log in again.");
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${await auth.currentUser.getIdToken()}`,
  };
}

// Redirect to Stripe Checkout. Returns nothing — control transfers to Stripe.
// On success Stripe redirects back to `${origin}?subscribed=true`,
// on cancel back to `${origin}?cancelled=true`.
export async function startStripeCheckout(ownerUid, tierId) {
  if (!ownerUid) throw new Error("Sign in before starting checkout.");
  const tier = STRIPE_TIERS.find(t => t.id === tierId);
  if (!tier) throw new Error(`Unknown tier: ${tierId}`);
  const origin = window.location.origin;
  const res = await fetch(`${FUNCTIONS_BASE}/createCheckoutSession`, {
    method: "POST",
    headers: await signedInHeaders(),
    body: JSON.stringify({
      priceId: tier.priceId,
      successUrl: `${origin}?subscribed=true`,
      cancelUrl: `${origin}?cancelled=true`,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Checkout failed (${res.status})`);
  }
  const data = await res.json();
  if (!data.url) throw new Error("Checkout returned no URL.");
  window.location.href = data.url;
}

// Open Stripe Customer Portal so the parent can update card / cancel /
// download invoices. Returns nothing — control transfers to Stripe.
export async function openSubscriptionPortal(ownerUid) {
  if (!ownerUid) throw new Error("Sign in before managing subscription.");
  const res = await fetch(`${FUNCTIONS_BASE}/createPortalSession`, {
    method: "POST",
    headers: await signedInHeaders(),
    body: JSON.stringify({
      returnUrl: window.location.origin,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Portal failed (${res.status})`);
  }
  const data = await res.json();
  if (!data.url) throw new Error("Portal returned no URL.");
  window.location.href = data.url;
}
