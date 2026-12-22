import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getPerformance } from "firebase/performance";
import { getAnalytics, isSupported as analyticsIsSupported } from "firebase/analytics";

// Switched 2026-05-05 from choreheroes-dev → chores-c605d (production project,
// inherited from the old vanilla-JS app at choreheroes.app). Stripe Cloud
// Functions, choreheroes.app domain, and prior Firebase setup live on this project.
const firebaseConfig = {
  apiKey: "AIzaSyAsFgzF-QwnV8aQ1IlTOY7U7GI5iew_nlk",
  authDomain: "chores-c605d.firebaseapp.com",
  projectId: "chores-c605d",
  storageBucket: "chores-c605d.firebasestorage.app",
  messagingSenderId: "870197245532",
  appId: "1:870197245532:web:6dee276a2de32c1c331899",
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
// Performance SDK auto-instruments page-load + network latency. Initialized
// in production only since dev HMR generates noisy traces.
if (import.meta.env.PROD && typeof window !== "undefined") {
  try { getPerformance(app); } catch (e) { console.warn("[perf] init failed:", e.message); }
}

// Firebase Analytics — only initialize in browsers that support it (excludes
// SSR / some embedded environments). Lazy resolve so it doesn't block import.
export let analytics = null;
if (import.meta.env.PROD && typeof window !== "undefined") {
  analyticsIsSupported()
    .then((ok) => { if (ok) analytics = getAnalytics(app); })
    .catch((e) => console.warn("[analytics] init skipped:", e.message));
}

export default app;
