import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signInWithCustomToken } from "firebase/auth";
import { auth } from "../../firebase/config";
import { useAuth } from "../../context/AuthContext";
import { useFamily } from "../../context/FamilyContext";
import Background from "../shared/Background";
import RainbowTitle from "../shared/RainbowTitle";
import { ACCENT_PALETTE, lightFor } from "../../util/accentPalette";
import { trackEvent } from "../../util/analytics";
import "../shared/Button.css"; // this screen uses the ch-btn styles directly
import FitList from "../shared/FitList";
import "./KidLogin.css";

const KID_LOGIN_URL = "https://us-central1-chores-c605d.cloudfunctions.net/kidLogin";

// defaultMin used when family has no heroThresholds override yet.
const HERO_RANKS = [
  { key: "rookie",   name: "Rookie Hero",   emoji: "🌱", defaultMin:    0 },
  { key: "rising",   name: "Rising Hero",   emoji: "⚡", defaultMin:  100 },
  { key: "champion", name: "Champion Hero", emoji: "🔥", defaultMin:  250 },
  { key: "legend",   name: "Legend Hero",   emoji: "🪐", defaultMin:  500 },
  { key: "ultimate", name: "Ultimate Hero", emoji: "👑", defaultMin: 1000 },
];

function getRank(points, thresholds) {
  let current = HERO_RANKS[0];
  for (const r of HERO_RANKS) {
    const min = thresholds?.[r.key] ?? r.defaultMin;
    if (points >= min) current = r;
  }
  return current;
}

export default function KidLogin() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { kids, kidsLoaded, family, familyStatus } = useFamily();
  const [selectedKid, setSelectedKid] = useState(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);

  const deviceFamilyId = (typeof window !== "undefined")
    ? localStorage.getItem("ch_device_familyId")
    : null;

  const handleKidSelect = (kid) => {
    setSelectedKid(kid);
    setPin("");
    setError("");
  };

  // Validate PIN server-side via Cloud Function. On success we get a custom
  // Firebase auth token that carries kid claims; signInWithCustomToken then
  // upgrades the anonymous auth context into a kid-scoped one.
  const submitLogin = async (pinToSubmit) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(KID_LOGIN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          familyId: deviceFamilyId,
          kidId: selectedKid.id,
          pin: pinToSubmit,
        }),
      });
      if (!res.ok) {
        if (res.status === 429) {
          setShake(true);
          setError("Too many tries. Wait 15 minutes, then try again.");
          setTimeout(() => { setPin(""); setShake(false); setError(""); }, 5000);
          return;
        }
        // Only blame the PIN when the server did; otherwise it's our problem.
        if (![400, 401, 403, 404].includes(res.status)) throw new Error(`kidLogin ${res.status}`);
        setShake(true);
        setError("Wrong PIN, try again!");
        setTimeout(() => { setPin(""); setShake(false); setError(""); }, 1200);
        return;
      }
      const { customToken } = await res.json();
      await signInWithCustomToken(auth, customToken);
      setSession({ role: "kid", kidId: selectedKid.id, familyId: deviceFamilyId });
      trackEvent("kid_login_success");
      navigate("/kid");
    } catch (e) {
      console.warn("[KidLogin] kidLogin failed:", e.message);
      setShake(true);
      setError("Couldn't sign in. Try again.");
      setTimeout(() => { setPin(""); setShake(false); setError(""); }, 1200);
    } finally {
      setBusy(false);
    }
  };

  const handlePinInput = (digit) => {
    if (pin.length >= 4) return;
    const newPin = pin + digit;
    setPin(newPin);
    if (newPin.length === 4) submitLogin(newPin);
  };

  const handleEnter = () => {
    if (pin.length === 4) submitLogin(pin);
    // If < 4 digits, do nothing — the empty pin-dots already show progress.
  };

  const handleBackspace = () => setPin(p => p.slice(0, -1));

  // Empty / loading states ---------------------------------------------------
  if (!deviceFamilyId) {
    return (
      <div className="kid-login-page">
        <Background />
        <div className="kid-login-header"><RainbowTitle size="md" /></div>
        <div className="kid-login-content">
          <p className="kid-login-prompt">Ask a parent to set up this device first ✦</p>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "20px", maxWidth: "320px", width: "100%" }}>
            <button className="ch-btn ch-btn--success ch-btn--md ch-btn--full" onClick={() => navigate("/login")}>
              Parent login
            </button>
            <button className="ch-btn ch-btn--ghost ch-btn--md ch-btn--full" onClick={() => navigate("/")}>
              ← Back
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (!family || kids.length === 0) {
    const failed = !family && familyStatus !== "loading" && familyStatus !== "ready";
    const message = failed
      ? "We couldn't find your family. Ask a parent to log in on this device ✦"
      : family && kidsLoaded ? "No kids yet. Ask a parent to add you in Settings ✦" : "Loading family…";
    return (
      <div className="kid-login-page">
        <Background />
        <div className="kid-login-header"><RainbowTitle size="md" /></div>
        <div className="kid-login-content">
          <p className="kid-login-prompt">{message}</p>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "20px", maxWidth: "320px", width: "100%" }}>
            {message !== "Loading family…" && (
              <button className="ch-btn ch-btn--success ch-btn--md ch-btn--full" onClick={() => navigate("/login")}>
                Parent login
              </button>
            )}
            <button className="ch-btn ch-btn--ghost ch-btn--md ch-btn--full" onClick={() => navigate("/")}>
              ← Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="kid-login-page">
      <Background />

      <button
        className="ch-btn ch-btn--ghost ch-btn--sm"
        style={{ position: "fixed", top: "16px", left: "16px", zIndex: 10 }}
        onClick={() => selectedKid ? handleKidSelect(null) : navigate("/")}
      >
        ← Back
      </button>

      <div className="kid-login-header">
        <RainbowTitle size="md" />
      </div>

      {!selectedKid ? (
        /* Step 1 — pick your avatar */
        <div className="kid-login-content">
          <p className="kid-login-prompt">Who are you?</p>
          <FitList className="kid-avatar-grid" label="kids">
            {kids.map((kid, idx) => {
              // Robust accent colors: missing or unrecognized colors fall back
              // to a palette entry by index so every tile renders glassy.
              const deep = kid.accentColour || ACCENT_PALETTE[idx % ACCENT_PALETTE.length].deep;
              const light = lightFor(deep) || ACCENT_PALETTE[idx % ACCENT_PALETTE.length].light;
              return (
              <button
                key={kid.id}
                className="kid-avatar-tile"
                style={{ '--accent': deep, '--accent-light': light }}
                onClick={() => handleKidSelect({ ...kid, accentColour: deep })}
              >
                <span className="tile-bubbles" aria-hidden="true">
                  <span/><span/><span/><span/><span/>
                </span>
                <div className="kid-avatar-circle">
                  <span className="avatar-shimmer" aria-hidden="true"/>
                  <span className="avatar-letter">{kid.name[0]}</span>
                </div>
                <h2 className="kid-avatar-name">
                  {kid.name}
                  <span className="kid-rank-overlay" aria-hidden="true">
                    {getRank(kid.points || 0, family?.heroThresholds).emoji}
                  </span>
                </h2>
              </button>
              );
            })}
          </FitList>
        </div>
      ) : (
        /* Step 2 — enter PIN */
        <div className="kid-login-content kid-login-content--pin">
          <div
            className="kid-pin-card"
            style={{ '--accent': selectedKid.accentColour, '--accent-light': lightFor(selectedKid.accentColour) }}
          >
            <span className="tile-bubbles" aria-hidden="true">
              <span/><span/><span/><span/><span/>
            </span>

            <div className="kid-pin-left">
              <div className="kid-pin-avatar">
                <span className="avatar-shimmer" aria-hidden="true"/>
                <span className="avatar-letter">{selectedKid.name[0]}</span>
              </div>
              <h2 className="kid-pin-name">{selectedKid.name}</h2>
            </div>
            <p className="kid-pin-prompt">Enter your PIN</p>

            {/* PIN dots */}
            <div className={`pin-dots${shake ? " shake" : ""}`}>
              {[0,1,2,3].map(i => (
                <span key={i} className={`pin-dot${i < pin.length ? " filled" : ""}`}/>
              ))}
            </div>

            {error && <p className="pin-error">{error}</p>}

            {/* Number pad */}
            <div className="pin-pad">
              {[1,2,3,4,5,6,7,8,9].map(n => (
                <button key={n} className="pin-btn" onClick={() => handlePinInput(String(n))}>{n}</button>
              ))}
              <button
                className="pin-btn pin-btn--enter"
                onClick={handleEnter}
                aria-label="Submit PIN"
                disabled={pin.length !== 4}
              >↵</button>
              <button className="pin-btn" onClick={() => handlePinInput("0")}>0</button>
              <button className="pin-btn pin-btn--del" onClick={handleBackspace}>⌫</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
