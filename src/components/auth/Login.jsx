import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signInWithEmailAndPassword } from "firebase/auth";
import { collection, query, where, getDocs } from "firebase/firestore";
import { auth, db } from "../../firebase/config";
import { useAuth } from "../../context/AuthContext";
import { useFamily } from "../../context/FamilyContext";
import { ensureParentClaims } from "../../firebase/claims";
import RainbowTitle from "../shared/RainbowTitle";
import Button from "../shared/Button";
import { trackEvent } from "../../util/analytics";
import { SIGNUPS_OPEN } from "../../util/signups";
import "./Login.css";

export default function Login() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { loadFamily } = useFamily();

  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);

  const validate = () => {
    if (!email.trim()) return "Please enter your email.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "Please enter a valid email.";
    if (!pin.trim()) return "Please enter your PIN.";
    return "";
  };

  const handleLogin = async () => {
    setTouched(true);
    const err = validate();
    if (err) { setError(err); return; }

    setLoading(true);
    setError("");

    try {
      const emailLower = email.toLowerCase().trim();
      const pinTrimmed = pin.trim();
      // Synthetic password format matches the old vanilla-JS app's
      // `buildCloudAuthPassword` so existing accounts on chores-c605d work.
      const password = `chores::${emailLower}::${pinTrimmed}::v1`;
      await signInWithEmailAndPassword(auth, emailLower, password);

      // Find family by email
      const q = query(
        collection(db, "families"),
        where("parentEmailLower", "==", emailLower)
      );
      const snap = await getDocs(q);
      if (snap.empty) throw new Error("Family not found.");

      const familyId = snap.docs[0].id;
      await loadFamily(familyId);
      await ensureParentClaims(familyId);
      setSession({ role: "parent", familyId });
      trackEvent("parent_login_success");
      navigate("/family");
    } catch (e) {
      // Generic message for all credential errors so attackers can't tell
      // whether an email is registered (prevents account enumeration).
      if (
        e.code === "auth/invalid-credential" ||
        e.code === "auth/wrong-password" ||
        e.code === "auth/user-not-found"
      ) {
        setError("Incorrect email or PIN. Please try again.");
      } else if (e.code === "auth/too-many-requests") {
        setError("Too many attempts. Please try again later.");
      } else {
        setError(e.message || "Something went wrong.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <button
        className="ch-btn ch-btn--ghost ch-btn--sm login-back-floating"
        onClick={() => navigate("/")}
      >
        ← Back
      </button>
      <div className="login-content">
        <RainbowTitle subtitle="Welcome back" size="sm" />

        <div className="glass-card login-card">
          <h2 className="login-title">Parent login</h2>

          <div className="login-fields">
            <label htmlFor="login-email" className="sr-only">Email address</label>
            <input
              id="login-email"
              name="email"
              className={`ch-input ${touched && !email.trim() ? "error" : ""}`}
              type="email"
              autoComplete="email"
              enterKeyHint="next"
              placeholder="Email address"
              value={email}
              onChange={e => { setEmail(e.target.value); setError(""); setTouched(false); }}
              onKeyDown={e => e.key === "Enter" && handleLogin()}
              autoFocus
            />
            <label htmlFor="login-pin" className="sr-only">Parent PIN</label>
            <div className="login-pin-wrap">
              <input
                id="login-pin"
                name="password"
                className={`ch-input login-pin-input ${touched && !pin.trim() ? "error" : ""}`}
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="current-password"
                enterKeyHint="go"
                placeholder="Parent PIN"
                value={pin}
                onChange={e => {
                  // Strip anything non-numeric so the field stays a clean PIN.
                  const digitsOnly = e.target.value.replace(/\D/g, "");
                  setPin(digitsOnly);
                  setError("");
                  setTouched(false);
                }}
                onKeyDown={e => e.key === "Enter" && handleLogin()}
              />
              <button
                type="button"
                className="login-pin-toggle"
                onClick={() => setShowPin(s => !s)}
                aria-label={showPin ? "Hide PIN" : "Show PIN"}
                aria-pressed={showPin}
              >
                {showPin ? "🙈" : "👁"}
              </button>
            </div>
          </div>

          {touched && error && <p className="ch-error">{error}</p>}

          <div className="login-actions">
            <Button
              variant="ocean"
              size="lg"
              fullWidth
              onClick={handleLogin}
              loading={loading}
            >
              Log in
            </Button>
            <div className="login-link-bar">
              {SIGNUPS_OPEN && <>
                <button
                  type="button"
                  className="login-link"
                  onClick={() => navigate("/create")}
                >
                  Create account
                </button>
                <span className="login-link-sep" aria-hidden="true">·</span>
              </>}
              <button
                type="button"
                className="login-link"
                onClick={() => navigate("/forgot-pin")}
              >
                Forgot PIN?
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
