import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useFamily } from "../../context/FamilyContext";
import { STRIPE_TIERS, startStripeCheckout } from "../../firebase/stripe";
import RainbowTitle from "../shared/RainbowTitle";
import Button from "../shared/Button";
import Background from "../shared/Background";
import "../parent/PricingModal.css";

export default function TrialExpiredScreen() {
  const { user, logout } = useAuth();
  const { family } = useFamily();
  const navigate = useNavigate();
  const [loadingTier, setLoadingTier] = useState(null);
  const [error, setError] = useState("");

  const handleUpgrade = async (tierId) => {
    setError("");
    setLoadingTier(tierId);
    try {
      const ownerUid = user?.uid || family?.ownerUid;
      if (!ownerUid) throw new Error("Sign in first.");
      await startStripeCheckout(ownerUid, tierId);
    } catch (e) {
      console.error("[TrialExpired] checkout failed:", e);
      setError(e.message || "Couldn't start checkout. Please try again.");
      setLoadingTier(null);
    }
  };

  return (
    <div style={{ position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <Background />
      <div className="pricing-modal" style={{ position: "relative", zIndex: 1, animation: "none" }}>
        <div style={{ textAlign: "center", marginBottom: 8 }}>
          <div style={{ fontSize: "3.5rem", lineHeight: 1, marginBottom: 8 }}>⏳</div>
          <RainbowTitle subtitle="Your free trial has ended" size="sm" />
        </div>

        <p className="pricing-subtitle" style={{ marginTop: 16 }}>
          Pick a plan to keep your family's chores, points, and rewards going.
        </p>

        <div className="pricing-tiers">
          {STRIPE_TIERS.map(tier => (
            <div
              key={tier.id}
              className={"pricing-tier" + (tier.highlight ? " pricing-tier--highlight" : "")}
            >
              {tier.highlight && <span className="pricing-badge">Most popular</span>}
              <h3 className="pricing-tier-name">{tier.name}</h3>
              <p className="pricing-tier-price">
                <span className="pricing-tier-price-amount">{tier.price}</span>
                <span className="pricing-tier-price-cadence">{tier.cadence}</span>
              </p>
              <p className="pricing-tier-blurb">{tier.blurb}</p>
              <ul className="pricing-tier-features">
                {tier.features.map((f, i) => (
                  <li key={i}><span className="pricing-check">✓</span>{f}</li>
                ))}
              </ul>
              <button
                className={"pricing-upgrade-btn" + (tier.highlight ? " pricing-upgrade-btn--highlight" : "")}
                onClick={() => handleUpgrade(tier.id)}
                disabled={loadingTier !== null}
              >
                {loadingTier === tier.id ? "Opening Stripe…" : `Choose ${tier.name}`}
              </button>
            </div>
          ))}
        </div>

        {error && <p className="pricing-error">{error}</p>}

        <p className="pricing-fineprint">Secure payment via Stripe. Cancel anytime.</p>

        <div style={{ display: "flex", justifyContent: "center", marginTop: 18 }}>
          <Button variant="ghost" size="md" onClick={() => { logout(); navigate("/"); }}>
            Log out
          </Button>
        </div>
      </div>
    </div>
  );
}
