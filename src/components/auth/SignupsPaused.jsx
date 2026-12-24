import { useNavigate } from "react-router-dom";
import RainbowTitle from "../shared/RainbowTitle";
import Button from "../shared/Button";
import "./CreateAccount.css";

export default function SignupsPaused() {
  const navigate = useNavigate();
  return (
    <div className="create-page">
      <div className="create-content">
        <RainbowTitle size="sm" />
        <div className="glass-card create-card">
          <h2 className="create-step-title">New sign-ups are paused</h2>
          <p className="create-step-hint">We aren't taking new families right now. If you already have an account, you can still log in.</p>
          <div className="create-actions">
            <Button variant="ocean" size="lg" fullWidth onClick={() => navigate("/login")}>Log in</Button>
            <Button variant="ghost" size="md" fullWidth onClick={() => navigate("/")}>← Back</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
