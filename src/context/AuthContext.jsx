import { createContext, useContext, useEffect, useState } from "react";
import { auth } from "../firebase/config";
import { onAuthStateChanged, onIdTokenChanged, signInAnonymously, signOut } from "firebase/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined);
  // Who the current auth token belongs to: { uid, familyId, role, kidId }.
  // Data subscriptions key off this, so they (re)start when access changes
  // instead of staying dead after a permission-denied.
  const [claims, setClaims] = useState(null);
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
        // An anonymous user can't own a session. Drop leftovers so the person
        // is asked to log in again rather than seeing an empty screen.
        if (u.isAnonymous) {
          localStorage.removeItem("ch_session");
          setSessionState(null);
          return;
        }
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
      // No Firebase user — clear the session (kids sign in with a custom token
      // too, so theirs is just as dead) and sign in anonymously so all clients
      // have a UID for Firestore rules.
      localStorage.removeItem("ch_session");
      setSessionState(null);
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

  useEffect(() => {
    let latest = 0;
    const unsub = onIdTokenChanged(auth, async (u) => {
      const turn = ++latest;
      if (!u) { setClaims(null); return; }
      let next = { uid: u.uid, familyId: null, role: null, kidId: null };
      try {
        const { claims: c } = await u.getIdTokenResult();
        next = { uid: u.uid, familyId: c.familyId || null, role: c.role || null, kidId: c.kidId || null };
      } catch (e) {
        console.warn("[Auth] couldn't read token claims:", e.message);
      }
      if (turn !== latest) return;
      setClaims(prev =>
        prev && prev.uid === next.uid && prev.familyId === next.familyId
          && prev.role === next.role && prev.kidId === next.kidId ? prev : next
      );
    });
    return () => { latest = -1; unsub(); };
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
    <AuthContext.Provider value={{ user, claims, session, setSession, logout, loading: user === undefined }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
