import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useEffect, useState } from "react";
import RainbowTitle from "../shared/RainbowTitle";
import Button from "../shared/Button";
import { SIGNUPS_OPEN } from "../../util/signups";
import "./Landing.css";

const FLOATING_EMOJIS = [
  { emoji: "🪥", top: "12%", left: "8%",  delay: "0s",   size: "2.4rem" },
  { emoji: "📚", top: "20%", right: "10%", delay: "0.6s", size: "2.6rem" },
  { emoji: "🧹", top: "65%", left: "6%",  delay: "1.2s", size: "2.8rem" },
  { emoji: "🍽️", top: "72%", right: "8%", delay: "0.4s", size: "2.4rem" },
  { emoji: "⚡", top: "40%", left: "4%",  delay: "1.8s", size: "1.8rem" },
  { emoji: "🌟", top: "30%", right: "5%", delay: "0.9s", size: "2rem" },
  { emoji: "🏆", top: "85%", left: "45%", delay: "1.5s", size: "2.2rem" },
  { emoji: "✨", top: "8%",  left: "48%", delay: "0.2s", size: "1.6rem" },
];

const FEATURE_PILLS = [
  { emoji: "🦸", label: "Level up" },
  { emoji: "🏆", label: "Earn rewards" },
  { emoji: "👑", label: "Compete" },
];

// Trimmed copy so 6 cards fit cleanly on a single row on desktop. Each body
// is one short sentence to keep card heights uniform across the line.
const FEATURES = [
  { emoji: "🎯",   title: "Tasks built for kids",  body: "Each kid's own dashboard, color, and PIN." },
  { emoji: "💰",   title: "Real rewards",          body: "Set your own points-to-dollars rate." },
  { emoji: "👨‍👩‍👧‍👦", title: "Family quests",          body: "Group goals everyone earns toward." },
  { emoji: "🏅",   title: "Hero ranks",            body: "Five tiers; thresholds you set." },
  { emoji: "🏠",   title: "HA voice (Pro+)",       body: "Custom announcements + quiet hours." },
  { emoji: "📊",   title: "Reports that help",     body: "Daily, weekly, monthly per kid." },
];

const STEPS = [
  { n: 1, title: "Set up your family", body: "30-second wizard: family name, parent PIN, add your kids with their colors and PINs." },
  { n: 2, title: "Add chores + rewards", body: "Pick from 50+ task templates or create your own. Define rewards your kids will actually want." },
  { n: 3, title: "Kids start earning", body: "They log in with their PIN, mark chores done, and watch their points grow toward what they're saving for." },
];

const FAQS = [
  {
    q: "Is there a free trial?",
    a: "Yes — 14 days, full features, no credit card required to start.",
  },
  {
    q: "How much is it after the trial?",
    a: "Pro is $4.99/mo (full app access). Pro + Voice is $9.99/mo (adds Home Assistant voice announcements). Cancel any time.",
  },
  {
    q: "How many kids can I add?",
    a: "Unlimited. Add or remove kids any time from Settings.",
  },
  {
    q: "Do my kids need their own device?",
    a: "No. Most families share a tablet on the kitchen counter. Each kid signs in with their PIN. You can also use multiple devices — points sync in real time.",
  },
  {
    q: "Can kids see each other's chores?",
    a: "Each kid has their own dashboard with only their own tasks. They can see the family leaderboard if you enable it.",
  },
  {
    q: "What happens if I cancel?",
    a: "You keep access until the end of your billing period. Your data stays in your family doc — re-subscribe any time and pick up where you left off. You can also fully delete your family from Settings.",
  },
];

export default function Landing() {
  const { user, session } = useAuth();
  const navigate = useNavigate();
  const [openFaq, setOpenFaq] = useState(null);

  // If already logged in, go straight to dashboard
  useEffect(() => {
    if (user && session?.role === "parent") navigate("/family" + window.location.search); // keeps ?subscribed / ?cancelled from Stripe
    if (user && session?.role === "kid") navigate("/kid");
  }, [user, session, navigate]);

  return (
    <div className="landing">
      {/* Skip link for keyboard users — jumps past the decorative emojis. */}
      <a href="#landing-main" className="skip-link">Skip to main content</a>

      {/* Floating chore-themed decorations */}
      {FLOATING_EMOJIS.map((d, i) => (
        <span
          key={i}
          className="landing-float-emoji"
          style={{
            top: d.top,
            left: d.left,
            right: d.right,
            fontSize: d.size,
            animationDelay: d.delay,
          }}
          aria-hidden="true"
        >
          {d.emoji}
        </span>
      ))}

      <main id="landing-main" className="landing__content">
        <RainbowTitle subtitle="Family Task Tracker" size="lg" />

        <p className="landing__tagline">
          Turn chores into <span className="landing__tagline-shine">adventures</span>! ✨
        </p>

        <div className="landing__features" aria-label="Highlights">
          {FEATURE_PILLS.map((f, i) => (
            <div key={i} className="landing__feature-pill">
              <span className="landing__feature-emoji" aria-hidden="true">{f.emoji}</span>
              <span className="landing__feature-label">{f.label}</span>
            </div>
          ))}
        </div>

        <div className="glass-card landing__card">
          <div className="landing__buttons">
            {SIGNUPS_OPEN && (
              <Button variant="ocean" size="lg" fullWidth onClick={() => navigate("/create")}>
                🚀 Start free trial
              </Button>
            )}
            <Button variant="ocean" size="lg" fullWidth onClick={() => navigate("/login")}>
              Log in
            </Button>
            <Button variant="ocean" size="lg" fullWidth onClick={() => navigate("/kid-login")}>
              ✨ I'm a kid
            </Button>
            {!SIGNUPS_OPEN && <p className="ch-signups-paused">New sign-ups are paused for now.</p>}
          </div>

          <div className="landing__links">
            <a href="/privacy.html" className="landing__link">Privacy Policy</a>
            <span aria-hidden="true">·</span>
            <a href="/terms.html" className="landing__link">Terms of Service</a>
          </div>
        </div>

        {/* ── Why ChoreHeroes ── */}
        <section className="landing-section landing-section--wide-features" aria-labelledby="why-heading">
          <h2 id="why-heading" className="landing-section__title">Why it works</h2>
          <div className="landing-features-grid">
            {FEATURES.map((f) => (
              <div key={f.title} className="landing-feature-card">
                <div className="landing-feature-card__emoji" aria-hidden="true">{f.emoji}</div>
                <h3 className="landing-feature-card__title">{f.title}</h3>
                <p className="landing-feature-card__body">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── How it works ── */}
        <section className="landing-section landing-section--wide-features" aria-labelledby="how-heading">
          <h2 id="how-heading" className="landing-section__title">How it works</h2>
          <ol className="landing-steps">
            {STEPS.map((s) => (
              <li key={s.n} className="landing-step">
                <div className="landing-step__num" aria-hidden="true">{s.n}</div>
                <div className="landing-step__body">
                  <h3 className="landing-step__title">{s.title}</h3>
                  <p className="landing-step__desc">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ── Pricing teaser ── */}
        {SIGNUPS_OPEN && <section className="landing-section" aria-labelledby="pricing-heading">
          <h2 id="pricing-heading" className="landing-section__title">Simple pricing</h2>
          <div className="landing-pricing-grid">
            <div className="landing-price-card">
              <p className="landing-price-card__tier">Pro</p>
              <p className="landing-price-card__amount"><span className="landing-price-card__currency">$</span>4.99<span className="landing-price-card__per">/mo</span></p>
              <ul className="landing-price-card__list">
                <li>Full app for the whole family</li>
                <li>Unlimited kids, tasks, rewards</li>
                <li>Real-time multi-device sync</li>
                <li>Bonus + penalty points</li>
                <li>Email notifications</li>
              </ul>
              <button className="landing-price-card__cta" onClick={() => navigate("/create")}>Start free trial</button>
            </div>
            <div className="landing-price-card landing-price-card--highlight">
              <span className="landing-price-card__badge">Most popular</span>
              <p className="landing-price-card__tier">Pro + Voice</p>
              <p className="landing-price-card__amount"><span className="landing-price-card__currency">$</span>9.99<span className="landing-price-card__per">/mo</span></p>
              <ul className="landing-price-card__list">
                <li>Everything in Pro</li>
                <li>Home Assistant voice announcements</li>
                <li>Custom announcement messages</li>
                <li>Per-family quiet hours + timezone</li>
                <li>Time-of-day chore reminders</li>
              </ul>
              <button className="landing-price-card__cta" onClick={() => navigate("/create")}>Start free trial</button>
            </div>
          </div>
          <p className="landing-pricing-fineprint">14-day free trial · cancel anytime · no credit card to start</p>
        </section>}

        {/* ── FAQ ── */}
        <section className="landing-section landing-section--faq" aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="landing-section__title">FAQ</h2>
          <div className="landing-faq">
            {FAQS.filter(f => SIGNUPS_OPEN || !/trial/i.test(f.q)).map((f, i) => {
              const open = openFaq === i;
              return (
                <details
                  key={i}
                  className={"landing-faq__item" + (open ? " open" : "")}
                  open={open}
                  onToggle={(e) => setOpenFaq(e.currentTarget.open ? i : null)}
                >
                  <summary className="landing-faq__question">{f.q}</summary>
                  <p className="landing-faq__answer">{f.a}</p>
                </details>
              );
            })}
          </div>
        </section>

        {/* ── Footer ── */}
        <footer className="landing-footer">
          <p className="landing-footer__brand">ChoreHeroes</p>
          <p className="landing-footer__links">
            <a href="/privacy.html">Privacy</a>
            <span aria-hidden="true">·</span>
            <a href="/terms.html">Terms</a>
            <span aria-hidden="true">·</span>
            <a href="mailto:support@choreheroes.app">support@choreheroes.app</a>
          </p>
          <p className="landing-footer__copy">© {new Date().getFullYear()} ChoreHeroes. Made for families.</p>
        </footer>
      </main>

      {/* Decorative drifting bubbles */}
      <div className="bubble bubble--1" />
      <div className="bubble bubble--2" />
      <div className="bubble bubble--3" />
      <div className="bubble bubble--4" />
      <div className="bubble bubble--5" />
      <div className="bubble bubble--6" />
      <div className="bubble bubble--7" />
    </div>
  );
}
