// =============================================================================
// Custom-claims helpers. Calls Cloud Functions deployed on chores-c605d.
//
// After a parent signs in, the client calls `ensureParentClaims(familyId)` so
// the auth token carries `{familyId, role:"parent"}`. Firestore rules use
// these claims to scope per-family access.
// =============================================================================
import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "./config";

const fns = getFunctions();
const _setParentClaims = httpsCallable(fns, "setParentClaims");

export async function ensureParentClaims(familyId) {
  if (!familyId) return;
  if (!auth.currentUser) return;
  try {
    await _setParentClaims({ familyId });
    // Force refresh so the next request picks up the new claims.
    await auth.currentUser.getIdToken(true);
  } catch (err) {
    console.warn("[claims] setParentClaims failed:", err.code || "", err.message);
  }
}
