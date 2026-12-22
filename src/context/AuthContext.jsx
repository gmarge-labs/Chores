import { createContext, useContext, useEffect, useState } from "react";
import { auth } from "../firebase/config";
import { onAuthStateChanged, signInAnonymously, signOut } from "firebase/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined);
  const [session, setSessionState] = useState(() => {
    // Persist session in localStorage
    try {
      const s = localStorage.getItem("ch_session");
      return s ? JSON.parse(s) : null;
    } catch { return null; }
  });

  const setSession = (val) => {
    const next = typeof val === "function" ? val(session) : val;
    setSessionState(next);
    if (next) {
      localStorage.setItem("ch_session", JSON.stringify(next));
      // Persist familyId at device level so kid login can find the family
      // before any session exists. Intentionally NOT cleared on logout.
      if (next.familyId) {
        localStorage.setItem("ch_device_familyId", next.familyId);
      }
    } else {
      localStorage.removeItem("ch_session");
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUser(u);
        // If we're signed in as a parent but don't yet have parent claims on
        // the token (e.g., existing sessions from before claims were added),
        // mint them now. Idempotent: server-side just overwrites the claims.
        try {
          const sessionRaw = localStorage.getItem("ch_session");
          const session = sessionRaw ? JSON.parse(sessionRaw) : null;
          if (session?.role === "parent" && session.familyId) {
            const tokenResult = await u.getIdTokenResult();
            if (tokenResult.claims.familyId !== session.familyId) {
              const { ensureParentClaims } = await import("../firebase/claims");
              await ensureParentClaims(session.familyId);
            }
          }
        } catch (e) {
          console.warn("[Auth] parent claims migration skipped:", e.message);
        }
        return;
      }
      // No Firebase user — clear non-kid sessions (kid sessions live in
      // localStorage, independent of Firebase auth) and sign in anonymously
      // so all clients have a UID for Firestore rules.
      setSessionState(prev => {
        if (prev && prev.role === "kid") return prev;
        localStorage.removeItem("ch_session");
        return null;
      });
      try {
        await signInAnonymously(auth);
        // The next callback will fire with the anon user; setUser there.
      } catch (err) {
        console.warn("[Auth] anon sign-in failed:", err.message);
        setUser(null); // Give up so loading flips off + app continues
      }
    });
    return unsub;
  }, []);

  // Backfill ch_device_familyId from any persisted session that has familyId
  // but predates the device-family feature. One-shot on mount.
  useEffect(() => {
    try {
      if (session?.familyId && !localStorage.getItem("ch_device_familyId")) {
        localStorage.setItem("ch_device_familyId", session.familyId);
      }
    } catch (err) {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const logout = async () => {
    await signOut(auth);
    setUser(null);
    setSession(null);
  };

  return (
    <AuthContext.Provider value={{ user, session, setSession, logout, loading: user === undefined }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
