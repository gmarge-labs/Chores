import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  verifyPasswordResetCode,
  confirmPasswordReset,
  applyActionCode,
} from "firebase/auth";
import { auth } from "../../firebase/config";
import RainbowTitle from "../shared/RainbowTitle";
import Button from "../shared/Button";

const WEAK_PINS = [
  "0000","1111","2222","3333","4444","5555","6666","7777","8888","9999",
  "1234","4321","1212","0101","1122","1100","0011","2580","0852","1357","7531",
];

// Single entry point for Firebase Auth action emails (verifyEmail,
// resetPassword, etc.). Firebase Console must be configured to point email
// templates at https://choreheroes.app/auth-action so users land here.
export default function AuthAction() {
  const [params] = useSearchParams();
  const mode = params.get("mode");
  const oobCode = params.get("oobCode");

  if (!oobCode) return <BadLink reason="The link is missing required parameters." />;

  if (mode === "resetPassword") return <ResetPin oobCode={oobCode} />;
  if (mode === "verifyEmail")   return <VerifyEmail oobCode={oobCode} />;
  if (mode === "recoverEmail")  return <BadLink reason="Email recovery isn't supported here." />;
  return <BadLink reason="Unknown action." />;
}

function BadLink({ reason }) {
  const navigate = useNavigate();
  return (
    <div className="login-page">
      <div className="login-content">
        <RainbowTitle subtitle="Hmm…" size="sm" />
        <div className="glass-card login-card">
          <h2 className="login-title">Link not valid</h2>
          <p style={{ fontFamily: "'Baloo 2', cursive", color: "rgba(47,36,25,0.85)", textAlign: "center", margin: "12px 0 20px", fontWeight: 600 }}>
            {reason} It may have expired or already been used.
          </p>
          <div className="login-actions">
            <Button variant="ghost" size="md" fullWidth onClick={() => navigate("/")}>← Home</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ResetPin({ oobCode }) {
  const navigate = useNavigate();
  const [stage, setStage] = useState("loading"); // loading | ready | done | error
  const [email, setEmail] = useState(null);
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    verifyPasswordResetCode(auth, oobCode)
      .then((emailResolved) => {
        setEmail(emailResolved);
        setStage("ready");
      })
      .catch((e) => {
        console.warn("[AuthAction] reset code invalid:", e.code, e.message);
        setStage("error");
      });
  }, [oobCode]);

  const handleSubmit = async () => {
    if (!/^\d{4,8}$/.test(pin))            return setError("PIN must be 4–8 digits.");
    if (WEAK_PINS.includes(pin))           return setError("That PIN is too easy to guess.");
    if (pin !== confirmPin)                return setError("PINs don't match.");

    setError("");
    setStage("loading");
    try {
      // Synthesize the same password format the rest of the app uses, so that
      // the next sign-in with email + new PIN derives a matching password.
      const synthetic = `chores::${email.toLowerCase()}::${pin}::v1`;
      await confirmPasswordReset(auth, oobCode, synthetic);
      setStage("done");
      setTimeout(() => navigate("/login"), 2200);
    } catch (e) {
      console.warn("[AuthAction] confirmPasswordReset failed:", e.code, e.message);
      setError("Could not reset PIN. The link may have expired — request a fresh one.");
      setStage("ready");
    }
  };

  if (stage === "loading") {
    return (
      <div className="login-page">
        <div className="login-content">
          <RainbowTitle subtitle="One moment…" size="sm" />
        </div>
      </div>
    );
  }
  if (stage === "error") return <BadLink reason="This reset link is invalid or has already been used." />;
  if (stage === "done") {
    return (
      <div className="login-page">
        <div className="login-content">
          <RainbowTitle subtitle="PIN updated" size="sm" />
          <div className="glass-card login-card">
            <h2 className="login-title">All set ✨</h2>
            <p style={{ fontFamily: "'Baloo 2', cursive", color: "rgba(47,36,25,0.85)", textAlign: "center", margin: "12px 0 16px", fontWeight: 600 }}>
              Your new PIN is active. Redirecting you to log in…
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="login-page">
      <div className="login-content">
        <RainbowTitle subtitle="Set a new PIN" size="sm" />
        <div className="glass-card login-card">
          <h2 className="login-title">New parent PIN</h2>
          <p style={{ fontFamily: "'Baloo 2', cursive", color: "rgba(47,36,25,0.75)", textAlign: "center", margin: "0 0 16px", fontWeight: 600, fontSize: "0.9rem" }}>
            Resetting PIN for <strong>{email}</strong>.
            Pick something 4–8 digits and not too obvious.
          </p>
          <div className="login-fields">
            <input
              className="ch-input"
              type="password"
              inputMode="numeric"
              placeholder="New PIN"
              value={pin}
              onChange={(e) => { setPin(e.target.value); setError(""); }}
              autoFocus
            />
            <input
              className="ch-input"
              type="password"
              inputMode="numeric"
              placeholder="Confirm new PIN"
              value={confirmPin}
              onChange={(e) => { setConfirmPin(e.target.value); setError(""); }}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            />
          </div>
          {error && <p className="ch-error">{error}</p>}
          <div className="login-actions">
            <Button variant="success" size="lg" fullWidth onClick={handleSubmit}>
              Set new PIN
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function VerifyEmail({ oobCode }) {
  const navigate = useNavigate();
  const [stage, setStage] = useState("loading"); // loading | done | error

  useEffect(() => {
    applyActionCode(auth, oobCode)
      .then(() => setStage("done"))
      .catch((e) => {
        console.warn("[AuthAction] verifyEmail failed:", e.code, e.message);
        setStage("error");
      });
  }, [oobCode]);

  if (stage === "error") return <BadLink reason="This verification link is invalid or has already been used." />;

  return (
    <div className="login-page">
      <div className="login-content">
        <RainbowTitle subtitle={stage === "done" ? "Email verified" : "Verifying…"} size="sm" />
        <div className="glass-card login-card">
          {stage === "loading" && (
            <p style={{ fontFamily: "'Baloo 2', cursive", color: "rgba(47,36,25,0.85)", textAlign: "center", margin: "16px 0", fontWeight: 600 }}>
              Confirming your email…
            </p>
          )}
          {stage === "done" && (
            <>
              <h2 className="login-title">All set ✨</h2>
              <p style={{ fontFamily: "'Baloo 2', cursive", color: "rgba(47,36,25,0.85)", textAlign: "center", margin: "12px 0 20px", fontWeight: 600 }}>
                Your email is verified. You can sign in below.
              </p>
              <div className="login-actions">
                <Button variant="success" size="lg" fullWidth onClick={() => navigate("/login")}>
                  Continue to Log in
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
