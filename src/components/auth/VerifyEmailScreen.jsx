import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth } from "../../firebase/config";
import { useAuth } from "../../context/AuthContext";
import { sendVerificationLink } from "../../firebase/email";
import RainbowTitle from "../shared/RainbowTitle";
import Button from "../shared/Button";
import Background from "../shared/Background";

export default function VerifyEmailScreen() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [resendState, setResendState] = useState("idle"); // idle | sending | sent | error
  const [checkState, setCheckState] = useState("idle");   // idle | checking | not-yet | error

  const handleResend = async () => {
    if (resendState === "sending") return;
    setResendState("sending");
    try {
      await sendVerificationLink(user.email);
      setResendState("sent");
    } catch (e) {
      console.warn("[VerifyEmail] resend failed:", e.message);
      setResendState("error");
    }
  };

  // Firebase auth doesn't auto-update emailVerified after the user clicks the
  // link in their inbox — we have to ask the SDK to refresh the user record.
  const handleCheck = async () => {
    setCheckState("checking");
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        window.location.reload(); // hard reload so AuthContext picks up the new state
      } else {
        setCheckState("not-yet");
      }
    } catch (e) {
      console.warn("[VerifyEmail] reload failed:", e.message);
      setCheckState("error");
    }
  };

  return (
    <div style={{ position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <Background />
      <div className="glass-card" style={{ maxWidth: 480, width: "100%", padding: 32, textAlign: "center", position: "relative", zIndex: 1 }}>
        <div style={{ fontSize: "4rem", marginBottom: 8, lineHeight: 1 }}>✉️</div>
        <RainbowTitle subtitle="Verify your email" size="sm" />

        <p style={{ fontFamily: "'Baloo 2', cursive", fontSize: "1.05rem", color: "white", margin: "20px 0 4px", textShadow: "0 2px 6px rgba(0,0,0,0.4)" }}>
          We sent a verification link to
        </p>
        <p style={{ fontFamily: "'Baloo 2', cursive", fontWeight: 900, fontSize: "1.1rem", color: "white", margin: "0 0 20px", textShadow: "0 2px 6px rgba(0,0,0,0.45)" }}>
          {user?.email}
        </p>
        <p style={{ fontFamily: "'Baloo 2', cursive", fontSize: "0.95rem", color: "rgba(255,255,255,0.88)", margin: "0 0 24px", textShadow: "0 2px 4px rgba(0,0,0,0.3)", lineHeight: 1.5 }}>
          Click the link in your inbox (check spam too), then tap "I've verified" below to continue.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Button variant="success" size="lg" fullWidth onClick={handleCheck} loading={checkState === "checking"}>
            I've verified
          </Button>
          {checkState === "not-yet" && (
            <p style={{ fontFamily: "'Baloo 2', cursive", color: "white", margin: "-4px 0 0", fontSize: "0.88rem", textShadow: "0 1px 4px rgba(0,0,0,0.3)" }}>
              Not yet — check your email and try again.
            </p>
          )}
          <Button variant="ghost" size="md" fullWidth onClick={handleResend} disabled={resendState === "sending" || resendState === "sent"}>
            {resendState === "idle"    && "Resend email"}
            {resendState === "sending" && "Sending…"}
            {resendState === "sent"    && "✓ Sent — check your inbox"}
            {resendState === "error"   && "Try again"}
          </Button>
          <Button variant="ghost" size="md" fullWidth onClick={() => { logout(); navigate("/"); }}>
            Log out
          </Button>
        </div>
      </div>
    </div>
  );
}
