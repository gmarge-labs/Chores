import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { sendVerificationLink } from "../../firebase/email";
import { doc, setDoc, addDoc, collection, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../../firebase/config";
import { useAuth } from "../../context/AuthContext";
import { useFamily } from "../../context/FamilyContext";
import { ensureParentClaims } from "../../firebase/claims";
import RainbowTitle from "../shared/RainbowTitle";
import { trackEvent } from "../../util/analytics";
import Button from "../shared/Button";
import "./CreateAccount.css";

const WEAK_PINS = ["0000","1111","2222","3333","4444","5555","6666","7777","8888","9999",
  "1234","4321","1212","0101","1122","1100","0011","2580","0852","1357","7531"];

// Same palette used by KidLogin / KidDashboard / KidDetail. Kids cycle through
// these by index at signup so each tile gets a distinct accent.
const KID_ACCENT_DEEPS = [
  "#f07a45", // orange
  "#3f84db", // blue
  "#2f9f8f", // teal
  "#7e60df", // purple
  "#c22f7e", // pink
  "#e6a800", // yellow
];

function generateId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2,10)}-${Math.random().toString(36).slice(2,10)}`;
}

function hashPin(pin) {
  // Simple consistent hash matching existing app
  let h = 0;
  for (let i = 0; i < pin.length; i++) {
    h = (Math.imul(31, h) + pin.charCodeAt(i)) | 0;
  }
  return Math.abs(h).toString(16).padStart(8, "0");
}

const STEPS = ["familyName","parentName","parentEmail","parentPin","confirmPin","kids"];

// Starter content seeded on every new family. Three small daily tasks per kid
// + a small reward library. Removable from Settings; flagged with `seeded:true`
// so we (or the parent) can identify them later.
const STARTER_TASKS = [
  { title: "Brush teeth",   emoji: "🪥", meta: "Daily • 8:00 AM",  points: 5 },
  { title: "Make your bed", emoji: "🛏️", meta: "Daily • 8:30 AM",  points: 5 },
  { title: "Tidy your room",emoji: "🧹", meta: "Daily • 6:00 PM",  points: 10 },
];
const STARTER_REWARDS = [
  { id: "seed-r1", emoji: "🌙", name: "Stay up 30 mins late", points: 50 },
  { id: "seed-r2", emoji: "🍿", name: "Movie night pick",     points: 100 },
  { id: "seed-r3", emoji: "🍦", name: "Ice cream trip",       points: 150 },
];

export default function CreateAccount() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { loadFamily } = useFamily();

  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState({
    familyName: "", parentName: "", parentEmail: "",
    parentPin: "", confirmPin: "",
    kids: [{ name: "", pin: "" }]
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);

  const set = (field, val) => {
    setDraft(d => ({ ...d, [field]: val }));
    setError("");
    setTouched(false);
  };

  const setKid = (i, field, val) => {
    setDraft(d => {
      const kids = [...d.kids];
      kids[i] = { ...kids[i], [field]: val };
      return { ...d, kids };
    });
    setError("");
    setTouched(false);
  };

  const validate = () => {
    if (step === 0) {
      if (!draft.familyName.trim()) return "Please enter your family name.";
    }
    if (step === 1) {
      if (!draft.parentName.trim()) return "Please enter your name.";
    }
    if (step === 2) {
      if (!draft.parentEmail.trim()) return "Please enter your email.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.parentEmail)) return "Please enter a valid email.";
    }
    if (step === 3) {
      if (!draft.parentPin.trim()) return "Please enter a PIN.";
      if (!/^\d{4,8}$/.test(draft.parentPin)) return "PIN must be 4–8 digits.";
      if (WEAK_PINS.includes(draft.parentPin)) return "That PIN is too easy to guess. Try something less predictable.";
    }
    if (step === 4) {
      if (!draft.confirmPin.trim()) return "Please confirm your PIN.";
      if (draft.confirmPin !== draft.parentPin) return "PINs don't match. Please try again.";
    }
    if (step === 5) {
      const filled = draft.kids.filter(k => k.name.trim());
      if (filled.length === 0) return "Please add at least one child.";
      for (const k of filled) {
        if (!k.pin || !/^\d{4}$/.test(k.pin)) return `${k.name || "Each child"} needs a 4-digit PIN.`;
      }
    }
    return "";
  };

  const next = () => {
    setTouched(true);
    const err = validate();
    if (err) { setError(err); return; }
    setError("");
    setTouched(false);
    if (step < STEPS.length - 1) setStep(s => s + 1);
    else handleSubmit();
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const familyId = generateId("family");
      const email = draft.parentEmail.toLowerCase().trim();

      // Create Firebase auth user. Synthetic password format matches the old
      // vanilla-JS app's `buildCloudAuthPassword`, since we're now writing to
      // the same Firebase project (chores-c605d).
      const cred = await createUserWithEmailAndPassword(
        auth,
        email,
        `chores::${email}::${draft.parentPin}::v1`
      );

      // Send verification email via Resend Cloud Function — fire-and-forget,
      // don't block account creation if it fails (user can resend later).
      sendVerificationLink(email).catch((verifyErr) => {
        console.warn("[CreateAccount] sendVerificationLink skipped:", verifyErr.message);
      });

      // Create family doc
      const kidDocs = draft.kids.filter(k => k.name.trim()).map((k, i) => ({
        id: generateId("kid"),
        name: k.name.trim(),
        pin: k.pin,
        accentColour: KID_ACCENT_DEEPS[i % KID_ACCENT_DEEPS.length],
        points: 0,
        pointsPerDollarReward: 20,
        dollarRewardValue: 1,
        celebrationThreshold: 100,
        lastCelebratedThreshold: 0,
        due: [], awaiting: [], completed: [],
        taskTemplates: [], rewards: [],
        bonusPenalty: [], missedDaysInARow: 0,
      }));

      // Order matters: family doc → claims (so subcollection writes pass
       //  the strict `isMember` rule below) → kid docs.
      await setDoc(doc(db, "families", familyId), {
        id: familyId,
        // ownerUid lets the Stripe Cloud Functions look up this family by the
        // authenticated user's UID. Required for createCheckoutSession + portal.
        ownerUid: cred.user.uid,
        familyName: draft.familyName.trim(),
        parentName: draft.parentName.trim(),
        parentEmail: email,
        parentEmailLower: email,
        parentPin: draft.parentPin,
        isPro: false,
        proTier: null,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
        subscriptionEndsAt: null,
        trialStartDate: new Date().toISOString(),
        kidIds: kidDocs.map(k => k.id),
        createdAt: new Date().toISOString(),
      });

      // Mint parent claims now that the family doc exists. Subcollection
      // writes below require `isMember(familyId)` per Firestore rules — claims
      // satisfy that.
      await ensureParentClaims(familyId);

      // Create kid docs (now writable thanks to the claims above). PINs go
      // into a private kid_secrets subcollection — never on the public kid doc.
      for (const kid of kidDocs) {
        const { pin, ...publicFields } = kid;
        await setDoc(doc(db, "families", familyId, "kids", kid.id), publicFields);
        if (pin) {
          await setDoc(doc(db, "families", familyId, "kid_secrets", kid.id), { pin });
        }
      }

      // Seed starter tasks for each kid + a small reward library so the
      // dashboard isn't empty on day one. All marked `seeded:true` so the
      // parent (or future cleanup logic) can spot them.
      try {
        const tasksCol = collection(db, "families", familyId, "tasks");
        for (const kid of kidDocs) {
          for (const t of STARTER_TASKS) {
            await addDoc(tasksCol, {
              kidId: kid.id,
              title: t.title,
              emoji: t.emoji,
              meta: t.meta,
              points: t.points,
              schedule: "daily",
              status: "due",
              createdAt: serverTimestamp(),
              lastResetAt: serverTimestamp(),
              seeded: true,
            });
          }
        }
        await setDoc(
          doc(db, "families", familyId, "libraries", "main"),
          { rewardLibrary: STARTER_REWARDS },
          { merge: true }
        );
      } catch (seedErr) {
        console.warn("[CreateAccount] seeding starter content skipped:", seedErr.message);
      }

      // Load family into context and set session
      await loadFamily(familyId);
      setSession({ role: "parent", familyId });
      trackEvent("account_created", { kid_count: kidDocs.length });
      navigate("/family");
    } catch (e) {
      if (e.code === "auth/email-already-in-use") {
        setError("An account with this email already exists. Please log in instead.");
      } else if (e.code === "auth/weak-password") {
        setError("That PIN is too weak. Please choose a stronger one.");
      } else if (e.code === "auth/invalid-email") {
        setError("That email address looks invalid.");
      } else if (e.code === "auth/network-request-failed") {
        setError("Network error. Please check your connection and try again.");
      } else {
        setError("Something went wrong. Please try again.");
      }
      setTouched(true);
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const stepTitles = [
    "What's your family name?",
    "What's your name?",
    "Your email address",
    "Create a parent PIN",
    "Confirm your PIN",
    "Add your children",
  ];

  const stepHints = [
    "e.g. The Smiths",
    "Your first name is fine",
    "Used to log in",
    "4–8 digits, not too obvious",
    "Type your PIN again",
    "You can add more later in settings",
  ];

  return (
    <div className="create-page">
      <div className="create-content">
        <RainbowTitle subtitle="Create account" size="sm" />

        {/* Progress dots */}
        <div className="create-progress">
          {STEPS.map((_, i) => (
            <div key={i} className={`progress-dot ${i <= step ? "progress-dot--active" : ""}`} />
          ))}
        </div>

        <div className="glass-card create-card">
          <h2 className="create-step-title">{stepTitles[step]}</h2>
          <p className="create-step-hint">{stepHints[step]}</p>

          {step < 5 && (
            <div className="create-field">
              {step === 3 || step === 4 ? (
                <input
                  className={`ch-input ${touched && error ? "error" : ""}`}
                  type="password"
                  inputMode="numeric"
                  placeholder={step === 3 ? "Enter PIN" : "Confirm PIN"}
                  value={step === 3 ? draft.parentPin : draft.confirmPin}
                  onChange={e => set(step === 3 ? "parentPin" : "confirmPin", e.target.value)}
                  onKeyDown={e => e.key === "Enter" && next()}
                  autoFocus
                />
              ) : step === 2 ? (
                <input
                  className={`ch-input ${touched && error ? "error" : ""}`}
                  type="email"
                  placeholder="email@example.com"
                  value={draft.parentEmail}
                  onChange={e => set("parentEmail", e.target.value)}
                  onKeyDown={e => e.key === "Enter" && next()}
                  autoFocus
                />
              ) : (
                <input
                  className={`ch-input ${touched && error ? "error" : ""}`}
                  type="text"
                  placeholder={step === 0 ? "e.g. The Smiths" : "Your first name"}
                  value={step === 0 ? draft.familyName : draft.parentName}
                  onChange={e => set(step === 0 ? "familyName" : "parentName", e.target.value)}
                  onKeyDown={e => e.key === "Enter" && next()}
                  autoFocus
                />
              )}
            </div>
          )}

          {step === 5 && (
            <div className="kids-list">
              {draft.kids.map((kid, i) => (
                <div key={i} className="kid-row">
                  <input
                    className="ch-input"
                    type="text"
                    placeholder={`Child ${i + 1} name`}
                    value={kid.name}
                    onChange={e => setKid(i, "name", e.target.value)}
                  />
                  <input
                    className="ch-input"
                    type="password"
                    inputMode="numeric"
                    placeholder="4-digit PIN"
                    maxLength={4}
                    value={kid.pin}
                    onChange={e => setKid(i, "pin", e.target.value)}
                  />
                </div>
              ))}
              {draft.kids.length < 8 && (
                <button
                  className="add-child-btn"
                  onClick={() => setDraft(d => ({ ...d, kids: [...d.kids, { name: "", pin: "" }] }))}
                >
                  + Add another child
                </button>
              )}
            </div>
          )}

          {/* Error only shows after user clicks Next */}
          {touched && error && <p className="ch-error">{error}</p>}

          <div className="create-actions">
            <Button
              variant="ocean"
              size="lg"
              fullWidth
              onClick={next}
              loading={loading}
            >
              {step === 5 ? "Create account" : "Next →"}
            </Button>

            {step > 0 && (
              <Button variant="ghost" size="md" fullWidth onClick={() => { setStep(s => s - 1); setError(""); setTouched(false); }}>
                ← Back
              </Button>
            )}

            {step === 0 && (
              <Button variant="ghost" size="md" fullWidth onClick={() => navigate("/login")}>
                Already have an account? Log in
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
