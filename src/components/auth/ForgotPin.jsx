import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { sendPinResetLink } from "../../firebase/email";
import RainbowTitle from "../shared/RainbowTitle";
import Button from "../shared/Button";

export default function ForgotPin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle"); // idle | sending | sent | error
  const [error, setError] = useState("");

  const handleSend = async () => {
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email.");
      return;
    }
    setState("sending");
    try {
      // Cloud Function returns ok regardless of user-not-found to avoid
      // leaking which emails are registered.
      await sendPinResetLink(email);
      setState("sent");
    } catch (e) {
      console.warn("[ForgotPin] reset email error:", e.message);
      setError("Couldn't send reset email. Please try again in a moment.");
      setState("error");
    }
  };

  return (
    <div className="login-page">
      <div className="login-content">
        <RainbowTitle subtitle="Forgot PIN" size="sm" />

        <div className="glass-card login-card">
          {state === "sent" ? (
            <>
              <h2 className="login-title">Check your email ✉️</h2>
              <p style={{ fontFamily: "'Baloo 2', cursive", color: "rgba(47,36,25,0.85)", textAlign: "center", margin: "12px 0 20px", fontWeight: 600 }}>
                If <strong>{email}</strong> is a registered account, we just sent a reset link.
                Open it on this device and you'll be able to set a new PIN.
              </p>
              <p style={{ fontFamily: "'Baloo 2', cursive", color: "rgba(47,36,25,0.6)", textAlign: "center", margin: "0 0 20px", fontWeight: 600, fontSize: "0.85rem" }}>
                Check your spam folder if it doesn't arrive in a few minutes.
              </p>
              <div className="login-actions">
                <Button variant="ghost" size="md" fullWidth onClick={() => navigate("/login")}>
                  ← Back to Log in
                </Button>
              </div>
            </>
          ) : (
            <>
              <h2 className="login-title">Reset your parent PIN</h2>
              <p style={{ fontFamily: "'Baloo 2', cursive", color: "rgba(47,36,25,0.75)", textAlign: "center", margin: "0 0 16px", fontWeight: 600, fontSize: "0.92rem" }}>
                Enter your email and we'll send you a link to set a new PIN.
              </p>

              <div className="login-fields">
                <input
                  className="ch-input"
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(""); }}
                  onKeyDown={(e) => e.key === "Enter" && handleSend()}
                  autoFocus
                />
              </div>

              {error && <p className="ch-error">{error}</p>}

              <div className="login-actions">
                <Button
                  variant="success"
                  size="lg"
                  fullWidth
                  onClick={handleSend}
                  loading={state === "sending"}
                >
                  Send reset link
                </Button>
                <Button variant="ghost" size="md" fullWidth onClick={() => navigate("/login")}>
                  ← Back
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
