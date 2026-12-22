// Thin wrapper around Firebase Analytics so call-sites stay simple and we
// silently no-op in dev or when analytics never initialised (SSR, ad-blockers,
// browsers without IndexedDB, etc.). Event names follow Firebase conventions:
// snake_case, ≤40 chars, ≤25 params per event.
import { logEvent as fbLogEvent } from "firebase/analytics";
import { analytics } from "../firebase/config";

export function trackEvent(name, params) {
  try {
    if (!analytics) return;
    fbLogEvent(analytics, name, params || {});
  } catch (e) {
    // Never let analytics break the app.
    // eslint-disable-next-line no-console
    console.warn("[analytics] event failed:", name, e?.message);
  }
}
