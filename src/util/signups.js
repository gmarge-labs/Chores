// New sign-ups are paused. Existing families and kids are not affected.
// To reopen: set PAUSED to false here AND make signupsOpen() return true in
// firestore.rules, then publish both hosting and firestore:rules.
const PAUSED = true;

// The tests set VITE_SIGNUPS_OPEN so the sign-up form stays covered.
export const SIGNUPS_OPEN = !PAUSED || import.meta.env.VITE_SIGNUPS_OPEN === "true";
