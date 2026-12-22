import { useState } from "react";
import { useFamily } from "../../context/FamilyContext";
import { useAuth } from "../../context/AuthContext";
import { STRIPE_TIERS, startStripeCheckout } from "../../firebase/stripe";
import "./PricingModal.css";

export default function PricingModal({ onClose }) {
  const { family } = useFamily();
  const { user } = useAuth();
  const [loadingTier, setLoadingTier] = useState(null);
  const [error, setError] = useState("");

  const handleUpgrade = async (tierId) => {
    setError("");
    setLoadingTier(tierId);
    try {
      const ownerUid = user?.uid || family?.ownerUid;
      if (!ownerUid) throw new Error("Sign in first.");
      await startStripeCheckout(ownerUid, tierId);
      // Control transfers to Stripe via window.location — nothing to do here.
    } catch (e) {
      console.error("[PricingModal] checkout failed:", e);
      setError(e.message || "Couldn't start checkout. Please try again.");
      setLoadingTier(null);
    }
  };

  return (
    <div className="pricing-overlay" onClick={onClose}>
      <div className="pricing-modal" onClick={e => e.stopPropagation()}>
        <button className="pricing-close" onClick={onClose} aria-label="Close">×</button>

        <h2 className="pricing-title">Pick your plan</h2>
        <p className="pricing-subtitle">Cancel anytime · 14-day free trial · No surprises</p>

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

        <p className="pricing-fineprint">
          Secure payment via Stripe. Subscriptions auto-renew until cancelled.
        </p>
      </div>
    </div>
  );
}
