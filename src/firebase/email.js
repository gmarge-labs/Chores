// =============================================================================
// Auth-email Cloud Function calls (deployed on chores-c605d).
// Source for these functions lives in /Users/halima/chores-functions/functions/.
//
// We send via Resend instead of Firebase's built-in SMTP because Firebase's
// deliverability for verifyEmail / passwordReset is unreliable for this project.
// =============================================================================

const FUNCTIONS_BASE = "https://us-central1-chores-c605d.cloudfunctions.net";

export async function sendVerificationLink(email) {
  if (!email) throw new Error("Missing email.");
  const res = await fetch(`${FUNCTIONS_BASE}/sendVerificationLink`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.toLowerCase().trim() }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Verification email failed (${res.status})`);
  }
  return res.json();
}

export async function sendPinResetLink(email) {
  if (!email) throw new Error("Missing email.");
  const res = await fetch(`${FUNCTIONS_BASE}/sendPasswordResetLink`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.toLowerCase().trim() }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Reset email failed (${res.status})`);
  }
  return res.json();
}
