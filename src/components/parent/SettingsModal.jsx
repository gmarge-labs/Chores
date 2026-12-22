import React, { useState, useEffect } from "react";
import { useFamily } from "../../context/FamilyContext";
import { useLibraries } from "../../context/LibrariesContext";
import { createPortal } from "react-dom";
import "./SettingsModal.css";
import { REWARD_ICONS } from "../shared/icons";
import { ACCENT_PALETTE as ACCENT_COLORS } from "../../util/accentPalette";

const HERO_LEVELS = [
  { key: "rookie",   emoji: "🌱", name: "Rookie Hero",   color: "rgba(160,200,120,0.25)", border: "rgba(160,200,120,0.5)" },
  { key: "rising",   emoji: "⚡", name: "Rising Hero",   color: "rgba(240,192,64,0.25)",  border: "rgba(240,192,64,0.5)"  },
  { key: "champion", emoji: "🔥", name: "Champion Hero", color: "rgba(240,122,69,0.25)",  border: "rgba(240,122,69,0.5)"  },
  { key: "legend",   emoji: "💫", name: "Legend Hero",   color: "rgba(126,96,223,0.25)",  border: "rgba(126,96,223,0.5)"  },
  { key: "ultimate", emoji: "👑", name: "Ultimate Hero", color: "rgba(230,168,0,0.25)",   border: "rgba(230,168,0,0.5)"   },
];

const MOCK_KIDS = [
  { id: "k1", name: "Simra",  accentColour: "#f07a45" },
  { id: "k2", name: "Rayyan", accentColour: "#3f84db" },
  { id: "k3", name: "Jinan",  accentColour: "#2f9f8f" },
];

const TABS = [
  { id: "profile",  emoji: "✏️",  label: "Edit Profile"  },
  { id: "bonus",    emoji: "🎁",  label: "Bonus Points"  },
  { id: "penalty",  emoji: "⚠️",  label: "Penalties"     },
  { id: "rewards",  emoji: "🛍️", label: "Rewards Store" },
  { id: "quests",   emoji: "🎯",  label: "Family Quest"  },
  { id: "journey",  emoji: "🏆",  label: "Hero Journey"  },
  { id: "notifications", emoji: "📧", label: "Notifications" },
  { id: "homeAssistant", emoji: "🏠", label: "Home Assistant", tier2Only: true },
  { id: "danger",        emoji: "🛑",  label: "Delete account" },
];

// Defaults must stay in sync with the matching constants in
// chores-functions/functions/index.js (renderTemplate fallbacks).
const DEFAULT_HA_TEMPLATES = {
  taskAwaiting:  "Heads up! {kid} just finished {task} and is waiting for the task to be approved!",
  taskCompleted: "Woohoo {kid}! You just completed {task} and bagged {points} points! Keep that energy going!",
  bonus:         "{kid}, you legend! Someone thinks you deserve a bonus of {points} points for {reason}. Keep shining!",
  penalty:       "Uh oh {kid}... a penalty of {points} points just landed for {reason}. Do better next time, OK?",
  reminder:      "Hey {kid}! Just a nudge — you really need to {task}. Knock it out and grab those {points} points!",
};

const HA_TEMPLATE_SLOTS = [
  { key: "taskAwaiting",  label: "Kid finishes a task",   placeholders: ["{kid}", "{task}", "{points}"] },
  { key: "taskCompleted", label: "Parent approves",        placeholders: ["{kid}", "{task}", "{points}"] },
  { key: "bonus",         label: "Bonus awarded",          placeholders: ["{kid}", "{points}", "{reason}"] },
  { key: "penalty",       label: "Penalty given",          placeholders: ["{kid}", "{points}", "{reason}"] },
  { key: "reminder",      label: "Time-of-day reminder",   placeholders: ["{kid}", "{task}", "{points}"] },
];

// Curated IANA list — covers ~99% of populated regions. Anything outside this
// list can be typed manually via the "Other" advanced field.
const COMMON_TIMEZONES = [
  "America/Anchorage",  "America/Los_Angeles", "America/Denver",
  "America/Chicago",    "America/New_York",    "America/Toronto",
  "America/Mexico_City","America/Sao_Paulo",   "America/Buenos_Aires",
  "Europe/London",      "Europe/Paris",        "Europe/Berlin",
  "Europe/Madrid",      "Europe/Rome",         "Europe/Amsterdam",
  "Europe/Stockholm",   "Europe/Athens",       "Europe/Moscow",
  "Africa/Cairo",       "Africa/Johannesburg", "Africa/Lagos",
  "Asia/Dubai",         "Asia/Kolkata",        "Asia/Bangkok",
  "Asia/Shanghai",      "Asia/Hong_Kong",      "Asia/Singapore",
  "Asia/Tokyo",         "Asia/Seoul",
  "Australia/Sydney",   "Pacific/Auckland",
];

// "America/New_York" → "America/New York (UTC−05:00)"
function tzLabel(tz) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" }).formatToParts(new Date());
    const offset = parts.find(p => p.type === "timeZoneName")?.value || "";
    return tz.replace(/_/g, " ") + (offset ? " (" + offset + ")" : "");
  } catch {
    return tz;
  }
}

const DEFAULT_QUIET_HOURS = { enabled: true, start: "19:30", end: "06:00" };

function detectBrowserTimezone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York"; }
  catch { return "America/New_York"; }
}

export default function SettingsModal({ onClose }) {
  const [activeTab, setActiveTab] = useState("landing");
  const { kids: realKids, family, updateKid, addKid, removeKid, updateFamily, setKidPin } = useFamily();
  const sourceKids = (realKids && realKids.length > 0) ? realKids : MOCK_KIDS;
  const [kids, setKids] = useState(sourceKids);
  // Sync kids state when FamilyContext updates (color changes, new kids, etc.)
  useEffect(() => {
    if (realKids && realKids.length > 0) setKids(realKids);
  }, [realKids]);
  const [saved, setSaved] = useState(false);

  // Edit Profile
  const [selectedKidId, setSelectedKidId] = useState(sourceKids[0]?.id);
  const [kidColour, setKidColour] = useState(sourceKids[0]?.accentColour);
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [showPinForm, setShowPinForm] = useState(false);

  // Add Kid / Delete
  const [showAddKid, setShowAddKid] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [newKidName, setNewKidName] = useState("");
  const [newKidColour, setNewKidColour] = useState(ACCENT_COLORS[0].deep);
  const [newKidPin, setNewKidPin] = useState("");

  // Bonus Points
  const [bonusKids, setBonusKids] = useState([]);
  const [bonusReason, setBonusReason] = useState("");
  const [bonusPoints, setBonusPoints] = useState("");
  const [notifyKids, setNotifyKids] = useState(true);
  const [bonusAdded, setBonusAdded] = useState(false);
  const { bonusLibrary, setBonusLibrary, rewardLibrary, setRewardLibrary, penaltyLibrary, setPenaltyLibrary, activeQuest, setActiveQuest, archiveActiveQuest } = useLibraries();
  const [showBonusLibrary, setShowBonusLibrary] = useState(false);

  // Penalties — mirror of Bonus Points.
  const [penaltyKids, setPenaltyKids] = useState([]);
  const [penaltyReason, setPenaltyReason] = useState("");
  const [penaltyPoints, setPenaltyPoints] = useState("");
  const [penaltyAdded, setPenaltyAdded] = useState(false);
  const [showPenaltyLibrary, setShowPenaltyLibrary] = useState(false);

  // Rewards Store — rewardLibrary (from LibrariesContext) is the canonical
  // list. Kids see it directly; the local rewards state was write-only dead code.
  const [newRewardEmoji, setNewRewardEmoji] = useState("🎁");
  const [justAddedReward, setJustAddedReward] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [questDraft, setQuestDraft] = useState({
    title: activeQuest?.title || "",
    emoji: activeQuest?.emoji || "🎯",
    description: activeQuest?.description || "",
    goal: activeQuest?.goal || 200,
  });
  const [questIconPickerOpen, setQuestIconPickerOpen] = useState(false);
  const [questSaved, setQuestSaved] = useState(false);
  const [questEditOpen, setQuestEditOpen] = useState(false);

  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [newRewardName, setNewRewardName] = useState("");
  const [newRewardPoints, setNewRewardPoints] = useState("");
  const [selectedRewardId, setSelectedRewardId] = useState(null);
  const [editingReward, setEditingReward] = useState(null);
  const [pointsPerDollar, setPointsPerDollar] = useState(20);
  const [dollarValue, setDollarValue] = useState(1);

  const [ratePtsEditing, setRatePtsEditing] = useState(false);
  const [rateDollarEditing, setRateDollarEditing] = useState(false);
  const [animPts, setAnimPts] = useState(pointsPerDollar);
  const [animDollar, setAnimDollar] = useState(dollarValue);
  const [rateEditorOpen, setRateEditorOpen] = useState(false);

  useEffect(() => {
    const target = pointsPerDollar || 0;
    if (animPts === target) return;
    const step = target > animPts ? 1 : -1;
    const t = setTimeout(() => setAnimPts(animPts + step), 25);
    return () => clearTimeout(t);
  }, [pointsPerDollar, animPts]);

  useEffect(() => {
    const target = dollarValue || 0;
    if (animDollar === target) return;
    const step = target > animDollar ? 1 : -1;
    const t = setTimeout(() => setAnimDollar(animDollar + step), 50);
    return () => clearTimeout(t);
  }, [dollarValue, animDollar]);

  // Hero Journey — thresholds persist on family.heroThresholds.
  // Local state mirrors the family doc; saves to Firestore on input blur.
  const DEFAULT_HERO_THRESHOLDS = { rookie: 0, rising: 100, champion: 250, legend: 500, ultimate: 1000 };
  const [heroThresholds, setHeroThresholds] = useState(family?.heroThresholds || DEFAULT_HERO_THRESHOLDS);
  useEffect(() => {
    if (family?.heroThresholds) setHeroThresholds(family.heroThresholds);
  }, [family?.heroThresholds]);
  const saveHeroThresholds = () => {
    if (!family?.id) return;
    updateFamily(family.id, { heroThresholds });
  };

  // Home Assistant — webhook URL, timezone, quiet hours, and custom templates.
  // Tier-2 only, but `isTester` families (internal accounts) get the same view.
  const isTier2 = family?.proTier === "tier2" || family?.isTester === true;
  const visibleTabs = TABS.filter(t => !t.tier2Only || isTier2);
  const [haWebhookUrl, setHaWebhookUrl] = useState(family?.haWebhookUrl || "");
  const [haTemplates, setHaTemplates] = useState({ ...DEFAULT_HA_TEMPLATES, ...(family?.haTemplates || {}) });
  const initialTz = family?.timezone || detectBrowserTimezone();
  const [haTimezone, setHaTimezone] = useState(initialTz);
  // If the family's saved timezone isn't in the curated list, surface the
  // "Other…" custom-input mode automatically.
  const [tzCustomMode, setTzCustomMode] = useState(!COMMON_TIMEZONES.includes(initialTz));
  const [haQuietHours, setHaQuietHours] = useState(family?.haQuietHours || DEFAULT_QUIET_HOURS);
  const [haSaveState, setHaSaveState] = useState("idle"); // idle | saving | saved | error
  useEffect(() => {
    setHaWebhookUrl(family?.haWebhookUrl || "");
    setHaTemplates({ ...DEFAULT_HA_TEMPLATES, ...(family?.haTemplates || {}) });
    const nextTz = family?.timezone || detectBrowserTimezone();
    setHaTimezone(nextTz);
    setTzCustomMode(!COMMON_TIMEZONES.includes(nextTz));
    setHaQuietHours(family?.haQuietHours || DEFAULT_QUIET_HOURS);
  }, [family?.haWebhookUrl, family?.haTemplates, family?.timezone, family?.haQuietHours]);

  const saveHaSettings = async () => {
    if (!family?.id) return;
    setHaSaveState("saving");
    try {
      await updateFamily(family.id, {
        haWebhookUrl: haWebhookUrl.trim() || null,
        haTemplates,
        timezone: haTimezone || null,
        haQuietHours: {
          enabled: !!haQuietHours.enabled,
          start: haQuietHours.start || DEFAULT_QUIET_HOURS.start,
          end:   haQuietHours.end   || DEFAULT_QUIET_HOURS.end,
        },
      });
      setHaSaveState("saved");
      setTimeout(() => setHaSaveState("idle"), 1800);
    } catch (e) {
      console.warn("[SettingsModal] saveHaSettings failed:", e.message);
      setHaSaveState("error");
      setTimeout(() => setHaSaveState("idle"), 2400);
    }
  };

  const resetHaTemplate = (key) => {
    setHaTemplates(prev => ({ ...prev, [key]: DEFAULT_HA_TEMPLATES[key] }));
  };

  // Email notifications — default ON. Stored as `family.emailNotifications`
  // (boolean). Cloud Function `onTaskStatusChange` checks this before sending
  // the "kid finished a task" email.
  const emailNotificationsOn = family?.emailNotifications !== false;
  const [savedNotif, setSavedNotif] = useState(false);
  const toggleEmailNotifications = async () => {
    if (!family?.id) return;
    try {
      await updateFamily(family.id, { emailNotifications: !emailNotificationsOn });
      setSavedNotif(true);
      setTimeout(() => setSavedNotif(false), 1500);
    } catch (e) {
      console.warn("[SettingsModal] toggleEmailNotifications failed:", e.message);
    }
  };

  // Account deletion — requires the parent to type the family name to confirm.
  // Calls the deleteFamily Cloud Function which wipes Firestore data; we then
  // log out and bounce to the landing page so they can't accidentally hit
  // stale cached state.
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteState, setDeleteState] = useState("idle"); // idle | deleting | error
  const [deleteError, setDeleteError] = useState("");
  const handleDeleteFamily = async () => {
    if (!family?.id) return;
    setDeleteError("");
    setDeleteState("deleting");
    try {
      const { deleteFamily } = await import("../../firebase/account");
      await deleteFamily(family.id);
      // Hard reload to clear in-memory React state + local storage and bounce
      // to landing. Parent's Firebase Auth user still exists but is now
      // detached from any family.
      try { localStorage.clear(); } catch {}
      window.location.replace("/");
    } catch (e) {
      console.warn("[SettingsModal] deleteFamily failed:", e.message);
      setDeleteError(e.message || "Couldn't delete the family.");
      setDeleteState("error");
    }
  };

  const selectedKid = kids.find(k => k.id === selectedKidId);
  const accent = ACCENT_COLORS.find(c => c.deep === selectedKid?.accentColour) || ACCENT_COLORS[0];

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div className="settings-modal" onClick={e => e.stopPropagation()}>
        <span className="settings-sparkle top-right" aria-hidden="true">✦</span>
        <span className="settings-sparkle top-left"  aria-hidden="true">✦</span>
        <div className="settings-modal-header">
          <h2 className="settings-modal-title">Settings</h2>
          <button className="settings-modal-close" onClick={onClose} aria-label="Close settings">✕</button>
        </div>
        {activeTab !== "landing" && (
          <div className="settings-tab-bar">
          {visibleTabs.map(t => (
            <button key={t.id} className={`settings-tab-btn${activeTab === t.id ? " active" : ""}`}
              onClick={() => setActiveTab(t.id)}>
              <span>{t.emoji}</span> {t.label}
            </button>
          ))}
        </div>
        )}
                <div className="settings-tab-content" key={activeTab}>

          {/* ── Edit Profile ── */}
          {activeTab === "landing" && (
            <div className="settings-landing">
              {visibleTabs.map(t => (
                <button
                  key={t.id}
                  className="settings-landing-tile"
                  onClick={() => setActiveTab(t.id)}
                >
                  <span className="settings-landing-tile-emoji">{t.emoji}</span>
                  <span className="settings-landing-tile-label">{t.label}</span>
                  <span className="settings-landing-tile-caret">›</span>
                </button>
              ))}
              <button
                type="button"
                className="settings-landing-tile"
                onClick={() => { window.location.href = "mailto:support@choreheroes.app?subject=ChoreHeroes%20support"; }}
              >
                <span className="settings-landing-tile-emoji">💬</span>
                <span className="settings-landing-tile-label">Need help?</span>
                <span className="settings-landing-tile-caret">›</span>
              </button>
            </div>
          )}

          {activeTab === "profile" && (
            <>
              <div className="settings-section">
                <h3 className="settings-section-title">✨ Kid Profiles</h3>
                <div className="settings-kid-chips">
                  {kids.map(k => {
                    const ac = ACCENT_COLORS.find(c => c.deep === k.accentColour) || ACCENT_COLORS[0];
                    const isSelected = selectedKidId === k.id;
                    const liveColour = isSelected ? kidColour : k.accentColour;
                    const liveAc = ACCENT_COLORS.find(c => c.deep === liveColour) || ac;
                    return (
                      <button key={k.id}
                        className={`settings-kid-chip-btn${isSelected ? " active" : ""}`}
                        style={{ "--tab-accent": liveAc.deep, "--tab-light": liveAc.light }}
                        onClick={() => { setSelectedKidId(k.id); setKidColour(k.accentColour); setPinError(""); setShowPinForm(false); }}>
                        <span className="settings-kid-chip-avatar"
                          style={{ background: `linear-gradient(145deg, ${liveAc.light}, ${liveAc.deep})`, transition: "background 0.3s" }}>
                          {k.name[0]}
                        </span>
                        {k.name}
                      </button>
                    );
                  })}
                </div>
                <div className="settings-colour-swatches settings-colour-swatches--full">
                  {ACCENT_COLORS.map(c => (
                    <button key={c.name}
                      className={`settings-colour-swatch-lg${kidColour === c.deep ? " active" : ""}`}
                      style={{ background: `linear-gradient(145deg, ${c.light}, ${c.deep})` }}
                      title={c.name}
                      onClick={() => {
                        setKidColour(c.deep);
                        if (family?.id && selectedKidId) {
                          updateKid(family.id, selectedKidId, { accentColour: c.deep });
                        }
                      }} />
                  ))}
                </div>
                {!showPinForm ? (
                  <div className="settings-ep-action-row">
                    <button className="settings-lib-toggle-btn"
                      onClick={() => { setShowPinForm(true); setPin(""); setConfirmPin(""); setPinError(""); }}>
                      🔒 Reset PIN
                    </button>
                    <button className="settings-modal-save" style={{ padding:"9px 20px", fontSize:"0.95rem" }}
                      onClick={() => setShowAddKid(true)}>
                      👶 Add a Kid ✦
                    </button>
                    <button className="settings-modal-save" style={{ padding:"9px 20px", fontSize:"0.95rem" }}
                      onClick={() => setShowDeleteConfirm(true)}>
                      🗑️ Delete Kid / Family
                    </button>
                  </div>
                ) : (
                  <div className="settings-ep-row" style={{ alignItems:"flex-end" }}>
                    <div className="settings-field" style={{ flex:1 }}>
                      <label className="settings-label">New PIN</label>
                      <div className="settings-pin-dots">
                        {[0,1,2,3].map(i => (
                          <span key={i} className={`settings-pin-dot${i < pin.length ? " filled" : ""}`}
                            style={{ "--dot-color": kidColour }} />
                        ))}
                        <input className="settings-pin-hidden" type="password" inputMode="numeric" maxLength={4}
                          value={pin} onChange={e => { setPin(e.target.value.replace(/\D/g,"")); setPinError(""); }} />
                      </div>
                    </div>
                    <div className="settings-field" style={{ flex:1 }}>
                      <label className="settings-label">Confirm PIN</label>
                      <div className="settings-pin-dots">
                        {[0,1,2,3].map(i => (
                          <span key={i} className={`settings-pin-dot${i < confirmPin.length ? " filled" : ""}`}
                            style={{ "--dot-color": kidColour }} />
                        ))}
                        <input className="settings-pin-hidden" type="password" inputMode="numeric" maxLength={4}
                          value={confirmPin} onChange={e => { setConfirmPin(e.target.value.replace(/\D/g,"")); setPinError(""); }} />
                      </div>
                    </div>
                    <button className="settings-modal-save" style={{ padding:"9px 20px", fontSize:"0.95rem" }}
                      onClick={async () => {
                        if (pin.length !== 4) { setPinError("PIN must be exactly 4 digits"); return; }
                        if (pin !== confirmPin) { setPinError("PINs don't match"); return; }
                        if (!family?.id || !selectedKidId) { setPinError("Pick a kid first"); return; }
                        try {
                          await setKidPin(selectedKidId, pin);
                          setPin(""); setConfirmPin(""); setPinError(""); setShowPinForm(false);
                          setSaved(true);
                          setTimeout(() => setSaved(false), 1500);
                        } catch {
                          setPinError("Couldn't save PIN. Try again.");
                        }
                      }}>
                      Save PIN ✦
                    </button>
                    <button className="settings-lib-toggle-btn" style={{ alignSelf:"flex-end", marginBottom:"2px" }}
                      onClick={() => { setPin(""); setConfirmPin(""); setPinError(""); setShowPinForm(false); }}>✕</button>
                  </div>
                )}
                {pinError && <p className="settings-error">{pinError}</p>}
              </div>

              {showAddKid && createPortal(
                <div className="settings-pin-overlay"
                  onClick={e => { if (e.target === e.currentTarget) { setShowAddKid(false); setNewKidName(""); setNewKidPin(""); }}}>
                  <div className="settings-pin-overlay-card">
                    <h3 className="settings-section-title" style={{ marginBottom:"16px" }}>👶 Add a Kid</h3>
                    <div className="settings-field">
                      <label className="settings-label">Name</label>
                      <input className="settings-input" type="text" placeholder="Kid name" maxLength={20} autoFocus
                        value={newKidName} onChange={e => setNewKidName(e.target.value)} />
                    </div>
                    <div className="settings-field">
                      <label className="settings-label">Colour</label>
                      <div style={{ display:"flex", gap:"8px", flexWrap:"wrap" }}>
                        {ACCENT_COLORS.map(c => (
                          <button key={c.name}
                            className={"settings-colour-swatch-lg" + (newKidColour === c.deep ? " active" : "")}
                            style={{ background:"linear-gradient(145deg," + c.light + "," + c.deep + ")" }}
                            onClick={() => setNewKidColour(c.deep)} />
                        ))}
                      </div>
                    </div>
                    <div className="settings-field">
                      <label className="settings-label">PIN</label>
                      <div className="settings-pin-dots">
                        {[0,1,2,3].map(i => (
                          <span key={i}
                            className={"settings-pin-dot" + (i < newKidPin.length ? " filled" : "")}
                            style={{ "--dot-color": newKidColour }} />
                        ))}
                        <input className="settings-pin-hidden" type="password" inputMode="numeric" maxLength={4}
                          value={newKidPin} onChange={e => setNewKidPin(e.target.value.replace(/[^0-9]/g, ""))} />
                      </div>
                    </div>
                    <div style={{ display:"flex", gap:"10px", justifyContent:"flex-end", marginTop:"8px" }}>
                      <button className="settings-lib-toggle-btn"
                        onClick={() => { setShowAddKid(false); setNewKidName(""); setNewKidPin(""); }}>
                        Cancel
                      </button>
                      <button className="settings-modal-save"
                        onClick={async () => {
                          if (newKidName.trim().length < 1 || newKidPin.length !== 4) return;
                          await addKid({
                            name: newKidName.trim(),
                            accentColour: newKidColour,
                            pin: newKidPin,
                          });
                          setShowAddKid(false); setNewKidName(""); setNewKidPin("");
                        }}>
                        Add Kid ✦
                      </button>
                    </div>
                  </div>
                </div>,
                document.body
              )}

              {showDeleteConfirm && createPortal(
                <div className="settings-pin-overlay"
                  onClick={e => { if (e.target === e.currentTarget) setShowDeleteConfirm(false); }}>
                  <div className="settings-pin-overlay-card">
                    <h3 className="settings-section-title" style={{ marginBottom:"8px" }}>
                      🗑️ Delete {kids.find(k => k.id === selectedKidId)?.name || "Kid"}?
                    </h3>
                    <p style={{ fontFamily:"Nunito,sans-serif", fontSize:"0.9rem", color:"rgba(47,36,25,0.7)", marginBottom:"16px", lineHeight:"1.5" }}>
                      This will permanently delete this kid and all their data. This cannot be undone.
                    </p>
                    <div style={{ display:"flex", gap:"10px", justifyContent:"flex-end" }}>
                      <button className="settings-lib-toggle-btn" onClick={() => setShowDeleteConfirm(false)}>
                        Cancel
                      </button>
                      <button className="settings-modal-save"
                        style={{ background:"linear-gradient(145deg,#e07070,#c04040)" }}
                        onClick={async () => {
                          const remaining = kids.filter(k => k.id !== selectedKidId);
                          await removeKid(selectedKidId);
                          setSelectedKidId(remaining[0]?.id || null);
                          setShowDeleteConfirm(false);
                        }}>
                        Delete
                      </button>
                    </div>
                  </div>
                </div>,
                document.body
              )}
            </>
          )}

          {/* ── Bonus Points ── */}
          {activeTab === "bonus" && (
            <div className="settings-bonus-single">
              <div className="settings-section settings-bonus-right-tile">
                <h3 className="settings-section-title">🎁 Bonus Points</h3>
                <div className="settings-field">
                  <label className="settings-label">Assign to</label>
                  <div className="settings-bonus-kids">
                    {kids.map(k => {
                      const ac = ACCENT_COLORS.find(c => c.deep === k.accentColour) || ACCENT_COLORS[0];
                      const checked = bonusKids.includes(k.id);
                      return (
                        <label key={k.id}
                          className={`settings-bonus-kid-chip${checked ? " active" : ""}`}
                          style={{ "--tab-accent": ac.deep, "--tab-light": ac.light }}>
                          <span className={`settings-bonus-checkbox${checked ? " checked" : ""}`}
                            style={{ borderColor: checked ? ac.deep : undefined, background: checked ? ac.deep : undefined }}>
                            {checked && <span className="settings-bonus-check">✓</span>}
                          </span>
                          <span className="settings-kid-tab-avatar"
                            style={{ background: `linear-gradient(145deg, ${ac.light}, ${ac.deep})` }}>{k.name[0]}</span>
                          {k.name}
                          <input type="checkbox" style={{ display:"none" }} checked={checked}
                            onChange={() => setBonusKids(p => p.includes(k.id) ? p.filter(id => id !== k.id) : [...p, k.id])} />
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="settings-reason-points-row">
                  <div className="settings-field" style={{ flex:1 }}>
                    <label className="settings-label">Reason</label>
                    <input className="settings-input" type="text" placeholder="e.g. Good behaviour" maxLength={60}
                      value={bonusReason} onChange={e => setBonusReason(e.target.value)} style={{ width:"100%" }} />
                  </div>
                  <div className="settings-field" style={{ width:"80px", flexShrink:0 }}>
                    <label className="settings-label">Pts</label>
                    <input className="settings-input" type="number" placeholder="000" min="1"
                      value={bonusPoints}
                      onChange={e => setBonusPoints(e.target.value.replace(/\D/g,"").slice(0,3))}
                      style={{ textAlign:"center", width:"100%" }} />
                  </div>
                </div>
                <div className="settings-bonus-footer">
                  <div className="settings-notify-toggle-row">
                    <button className={`settings-toggle-btn${notifyKids ? " on" : ""}`}
                      onClick={() => setNotifyKids(p => !p)}>
                      <span className="settings-toggle-knob" />
                    </button>
                    <span className="settings-toggle-label">{notifyKids ? "Notify kids" : "Silent"}</span>
                  </div>
                  <div style={{ display:"flex", gap:"10px", alignItems:"center", marginLeft:"auto" }}>
                    {bonusAdded && <span className="settings-bonus-confirm">🎉 Added!</span>}
                    <button className="settings-lib-toggle-btn" style={{ width:"auto" }}
                      onClick={() => setShowBonusLibrary(p => !p)}>
                      ☰ Pick from library {bonusLibrary.length > 0 ? `(${bonusLibrary.length})` : ""}
                    </button>
                    <button className="settings-modal-save" style={{ width:"auto" }}
                      onClick={() => {
                        if (!bonusReason.trim() || !bonusPoints) return;
                        const points = Number(bonusPoints);
                        const reason = bonusReason.trim();

                        // Award points + append a notification for each selected kid.
                        // Empty selection just saves the template (used as a quick-add later).
                        if (family?.id && bonusKids.length > 0) {
                          bonusKids.forEach(kidId => {
                            const k = realKids.find(kk => kk.id === kidId);
                            if (!k) return;
                            const notif = {
                              id: `n${Date.now()}-${kidId}`,
                              kind: "bonus",
                              reason,
                              points,
                              ts: Date.now(),
                              seen: false,
                            };
                            updateKid(family.id, kidId, {
                              points: (k.points || 0) + points,
                              notifications: [...(k.notifications || []), notif].slice(-20),
                              lifetimePointsEarned: (k.lifetimePointsEarned || 0) + points,
                            });
                          });
                        }

                        // Save the reason+points combo as a reusable template.
                        setBonusLibrary(prev => {
                          const updated = [{ reason, points }, ...prev.filter(b => b.reason !== reason)];
                          return updated.slice(0, 30);
                        });
                        setBonusPoints(""); setBonusReason(""); setBonusKids([]);
                        setBonusAdded(true); setTimeout(() => setBonusAdded(false), 2000);
                      }}>
                      Add Bonus ✦
                    </button>
                  </div>
                </div>
                {showBonusLibrary && (
                  <div className="settings-bonus-library">
                    {bonusLibrary.length === 0
                      ? <p className="settings-hero-desc">No saved bonuses yet.</p>
                      : bonusLibrary.map((b, i) => (
                        <button key={i} className="settings-bonus-lib-item"
                          onClick={() => { setBonusReason(b.reason); setBonusPoints(String(b.points)); setShowBonusLibrary(false); }}>
                          <span className="settings-reward-name">{b.reason}</span>
                          <span className="settings-reward-pts">{b.points} pts</span>
                        </button>
                      ))
                    }
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Penalties ── */}
          {activeTab === "penalty" && (
            <div className="settings-bonus-single">
              <div className="settings-section settings-bonus-right-tile">
                <h3 className="settings-section-title">⚠️ Penalty Points</h3>
                <div className="settings-field">
                  <label className="settings-label">Apply to</label>
                  <div className="settings-bonus-kids">
                    {kids.map(k => {
                      const ac = ACCENT_COLORS.find(c => c.deep === k.accentColour) || ACCENT_COLORS[0];
                      const checked = penaltyKids.includes(k.id);
                      return (
                        <label key={k.id}
                          className={`settings-bonus-kid-chip${checked ? " active" : ""}`}
                          style={{ "--tab-accent": ac.deep, "--tab-light": ac.light }}>
                          <span className={`settings-bonus-checkbox${checked ? " checked" : ""}`}
                            style={{ borderColor: checked ? ac.deep : undefined, background: checked ? ac.deep : undefined }}>
                            {checked && <span className="settings-bonus-check">✓</span>}
                          </span>
                          <span className="settings-kid-tab-avatar"
                            style={{ background: `linear-gradient(145deg, ${ac.light}, ${ac.deep})` }}>{k.name[0]}</span>
                          {k.name}
                          <input type="checkbox" style={{ display:"none" }} checked={checked}
                            onChange={() => setPenaltyKids(p => p.includes(k.id) ? p.filter(id => id !== k.id) : [...p, k.id])} />
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="settings-reason-points-row">
                  <div className="settings-field" style={{ flex:1 }}>
                    <label className="settings-label">Reason</label>
                    <input className="settings-input" type="text" placeholder="e.g. Talking back" maxLength={60}
                      value={penaltyReason} onChange={e => setPenaltyReason(e.target.value)} style={{ width:"100%" }} />
                  </div>
                  <div className="settings-field" style={{ width:"80px", flexShrink:0 }}>
                    <label className="settings-label">Pts</label>
                    <input className="settings-input" type="number" placeholder="000" min="1"
                      value={penaltyPoints}
                      onChange={e => setPenaltyPoints(e.target.value.replace(/\D/g,"").slice(0,3))}
                      style={{ textAlign:"center", width:"100%" }} />
                  </div>
                </div>
                <div className="settings-bonus-footer">
                  <div style={{ display:"flex", gap:"10px", alignItems:"center", marginLeft:"auto" }}>
                    {penaltyAdded && <span className="settings-bonus-confirm">⚠️ Applied</span>}
                    <button className="settings-lib-toggle-btn" style={{ width:"auto" }}
                      onClick={() => setShowPenaltyLibrary(p => !p)}>
                      ☰ Pick from library {penaltyLibrary.length > 0 ? `(${penaltyLibrary.length})` : ""}
                    </button>
                    <button className="settings-modal-save" style={{ width:"auto", background: "linear-gradient(145deg,#e07070,#c04040)" }}
                      onClick={() => {
                        if (!penaltyReason.trim() || !penaltyPoints) return;
                        const points = Number(penaltyPoints);
                        const reason = penaltyReason.trim();

                        // Subtract points + append a penalty notification for each selected kid.
                        if (family?.id && penaltyKids.length > 0) {
                          penaltyKids.forEach(kidId => {
                            const k = realKids.find(kk => kk.id === kidId);
                            if (!k) return;
                            const notif = {
                              id: `n${Date.now()}-${kidId}`,
                              kind: "penalty",
                              reason,
                              points,
                              ts: Date.now(),
                              seen: false,
                            };
                            updateKid(family.id, kidId, {
                              points: Math.max(0, (k.points || 0) - points),
                              notifications: [...(k.notifications || []), notif].slice(-20),
                              lifetimePointsLost: (k.lifetimePointsLost || 0) + points,
                            });
                          });
                        }

                        setPenaltyLibrary(prev => {
                          const updated = [{ reason, points }, ...prev.filter(b => b.reason !== reason)];
                          return updated.slice(0, 30);
                        });
                        setPenaltyPoints(""); setPenaltyReason(""); setPenaltyKids([]);
                        setPenaltyAdded(true); setTimeout(() => setPenaltyAdded(false), 2000);
                      }}>
                      Apply Penalty ⚠️
                    </button>
                  </div>
                </div>
                {showPenaltyLibrary && (
                  <div className="settings-bonus-library">
                    {penaltyLibrary.length === 0
                      ? <p className="settings-hero-desc">No saved penalties yet.</p>
                      : penaltyLibrary.map((b, i) => (
                        <button key={i} className="settings-bonus-lib-item"
                          onClick={() => { setPenaltyReason(b.reason); setPenaltyPoints(String(b.points)); setShowPenaltyLibrary(false); }}>
                          <span className="settings-reward-name">{b.reason}</span>
                          <span className="settings-reward-pts">{b.points} pts</span>
                        </button>
                      ))
                    }
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Rewards Store ── */}
          {activeTab === "rewards" && (
            <div className="settings-rewards-two-col">
                            <div className="settings-section settings-section--compact settings-rewards-right-tile">
                {justAddedReward && (
                  <div className="modal-toast" role="status">
                    <span className="modal-toast-emoji">✦</span>
                    <span className="modal-toast-text">Reward added!</span>
                  </div>
                )}
                <div className="settings-rewards-tile-head">
                  <h3 className="settings-section-title">🛍️ Rewards Store</h3>
                  <button
                    type="button"
                    className="settings-rate-corner-btn"
                    onClick={() => setRateEditorOpen(true)}
                    title="Set conversion rate"
                  >💵 Conversion Rate</button>
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:"10px", width:"100%" }}>
                  <div style={{ display:"flex", flexDirection:"column", gap:"4px", position:"relative" }}>
                    <label className="settings-label">Pick an icon</label>
                    <button
                      type="button"
                      className="settings-reward-icon-trigger"
                      onClick={() => setIconPickerOpen(o => !o)}
                      aria-expanded={iconPickerOpen}
                    >
                      <span className="settings-reward-icon-trigger-emoji">{newRewardEmoji}</span>
                      <span className="settings-reward-icon-trigger-label">Choose icon</span>
                      <span className={"settings-reward-icon-trigger-caret" + (iconPickerOpen ? " open" : "")}>▾</span>
                    </button>
                    {iconPickerOpen && (
                      <div className="settings-reward-icon-panel">
                        {REWARD_ICONS.map(ico => (
                          <button
                            key={ico}
                            type="button"
                            className={"settings-reward-icon-btn" + (newRewardEmoji === ico ? " active" : "")}
                            onClick={() => { setNewRewardEmoji(ico); setIconPickerOpen(false); }}
                            aria-label={`Pick ${ico}`}
                          >{ico}</button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div style={{ display:"flex", flexDirection:"row", alignItems:"flex-end", gap:"10px", width:"100%" }}>
                  <div style={{ flex:1, minWidth:0, display:"flex", flexDirection:"column", gap:"4px" }}>
                    <label className="settings-label">Reward name</label>
                    <input className="settings-input" type="text" placeholder="e.g. Reward name..."
                      maxLength={40} value={newRewardName} onChange={e => setNewRewardName(e.target.value)}
                      style={{ width:"100%" }} />
                  </div>
                  <div style={{ width:"70px", flexShrink:0, display:"flex", flexDirection:"column", gap:"4px" }}>
                    <label className="settings-label">Pts</label>
                    <input className="settings-input" type="number" placeholder="Pts" min="1"
                      value={newRewardPoints}
                      onChange={e => setNewRewardPoints(e.target.value.replace(/\D/g,"").slice(0,3))}
                      style={{ textAlign:"center", width:"70px" }} />
                  </div>
                  <div style={{ flexShrink:0, alignSelf:"flex-end", display:"flex", flexDirection:"column", alignItems:"flex-end", gap:"4px" }}>
                    {editingReward && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReward(null);
                          setSelectedRewardId(null);
                          setNewRewardName(""); setNewRewardPoints(""); setNewRewardEmoji("🎁");
                        }}
                        style={{ background:"transparent", border:"none", color:"rgba(47,36,25,0.6)", fontSize:"0.78rem", cursor:"pointer", padding:0, fontFamily:"inherit", textDecoration:"underline" }}
                      >Cancel edit</button>
                    )}
                    <button className="settings-modal-save" style={{ padding:"9px 20px", whiteSpace:"nowrap" }}
                      onClick={() => {
                        if (!newRewardName.trim() || !newRewardPoints) return;
                        const points = Number(newRewardPoints);
                        const name = newRewardName.trim();
                        const emoji = newRewardEmoji;

                        if (editingReward) {
                          // Update existing entry in place; preserve original id.
                          setRewardLibrary(prev => prev.map(x =>
                            x.id === editingReward.id ? { ...x, emoji, name, points } : x
                          ));
                          setEditingReward(null);
                          setSelectedRewardId(null);
                        } else {
                          const r = { id: "r"+Date.now(), emoji, name, points };
                          setRewardLibrary(prev => {
                            const exists = prev.some(x => x.name.trim().toLowerCase() === name.toLowerCase());
                            if (exists) return prev;
                            return [r, ...prev].slice(0, 30);
                          });
                        }
                        setNewRewardName(""); setNewRewardPoints(""); setNewRewardEmoji("🎁");
                        setJustAddedReward(true);
                        setTimeout(() => setJustAddedReward(false), 1100);
                      }}>{editingReward ? "Update ✦" : "Add ✦"}</button>
                  </div>
                </div>
                </div>

                <div className="settings-field">
                  <div className="settings-reward-pill-row">
                    <button
                      type="button"
                      className={"settings-reward-lib-toggle" + (libraryOpen ? " active" : "")}
                      onClick={() => setLibraryOpen(p => !p)}
                    >📚 Library {rewardLibrary.length > 0 ? `(${rewardLibrary.length})` : ""} <span className="settings-reward-lib-caret">{libraryOpen ? "▾" : "▸"}</span></button>
                  </div>
                  {libraryOpen && (rewardLibrary.length === 0 ? (
                    <div className="settings-lib-empty-art">
                      <div className="settings-lib-empty-emoji">🎁</div>
                      <p className="settings-lib-empty-title">No saved rewards yet</p>
                      <p className="settings-lib-empty-sub">Add a reward with "Save to library" on</p>
                    </div>
                  ) : (
                    <div className="settings-rewards-lib-list settings-rewards-lib-list--compact">
                      {rewardLibrary.map(r => (
                        <div key={r.id}
                          className={`settings-rewards-lib-item${selectedRewardId === r.id ? " active" : ""}`}
                          onClick={() => {
                            setSelectedRewardId(r.id === selectedRewardId ? null : r.id);
                            setEditingReward(null);
                            setNewRewardName(r.name);
                            setNewRewardPoints(String(r.points));
                            setNewRewardEmoji(r.emoji || "🎁");
                          }}>
                          <span className="settings-reward-detail-icon" aria-hidden="true">{r.emoji || "🎁"}</span>
                          <span className="settings-reward-detail-name">{r.name}</span>
                          <span className="settings-reward-detail-pts">⭐ {r.points}</span>
                          <div className="settings-reward-lib-actions" onClick={e => e.stopPropagation()}>
                            <button className="settings-reward-edit-btn" onClick={() => {
                              setEditingReward({ ...r });
                              setSelectedRewardId(r.id);
                              setNewRewardEmoji(r.emoji || "🎁");
                              setNewRewardName(r.name);
                              setNewRewardPoints(String(r.points));
                            }}>✏️</button>
                            <button className="settings-reward-del-btn"
                              onClick={() => { setRewardLibrary(prev => prev.filter(x => x.id !== r.id)); setSelectedRewardId(null); }}>🗑️</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── Hero Journey ── */}
          {/* ── Family Quest ── */}
          {activeTab === "quests" && (
            <div className="settings-quest-tab">
              {activeQuest ? (
                <>
                  <div className="settings-section">
                    <h3 className="settings-section-title">🎯 Active Quest</h3>
                    {(() => {
                      const total = activeQuest.contributions.reduce((s, c) => s + c.points, 0);
                      const pct = Math.min(100, Math.round((total / activeQuest.goal) * 100));
                      const complete = total >= activeQuest.goal;
                      return (
                        <div className="settings-quest-status">
                          <div className="settings-quest-status-head">
                            <span className="settings-quest-status-emoji">{activeQuest.emoji}</span>
                            <div className="settings-quest-status-meta">
                              <h4>{activeQuest.title}</h4>
                              <p>{activeQuest.description}</p>
                            </div>
                          </div>
                          <div className="settings-quest-progress">
                            <div className="settings-quest-progress-bar">
                              <div className="settings-quest-progress-fill" style={{ width: pct + "%" }} />
                            </div>
                            <p className="settings-quest-progress-text">
                              {complete ? "🎉 Goal reached!" : `${total} / ${activeQuest.goal} points`}
                            </p>
                          </div>
                          {activeQuest.contributions.length > 0 && (() => {
                            const byKid = {};
                            activeQuest.contributions.forEach(c => {
                              byKid[c.kidId] = (byKid[c.kidId] || 0) + c.points;
                            });
                            const breakdown = kids
                              .map(k => ({ name: k.name, accent: k.accentColour, points: byKid[k.id] || 0 }))
                              .filter(k => k.points > 0)
                              .sort((a, b) => b.points - a.points);
                            return (
                              <div className="settings-quest-contribs">
                                <h5>Kid contributions</h5>
                                <div className="settings-quest-contribs-list">
                                  {breakdown.map(k => (
                                    <div key={k.name} className="settings-quest-kid-chip" style={{ borderColor: k.accent }}>
                                      <span className="settings-quest-kid-name" style={{ color: k.accent }}>{k.name}</span>
                                      <span className="settings-quest-kid-pts">{k.points} pts</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })()}
                          {complete ? (
                            <button className="settings-modal-save settings-quest-archive-btn" onClick={() => { archiveActiveQuest(); setQuestDraft({ title: "", emoji: "🎯", description: "", goal: 200 }); }}>
                              ✓ Archive & Start New
                            </button>
                          ) : (
                            <button className="settings-modal-save settings-quest-archive-btn" onClick={archiveActiveQuest}>
                              End this quest
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  {!questEditOpen && (
                    <button
                      className="settings-modal-save settings-quest-add-btn"
                      onClick={() => setQuestEditOpen(true)}
                    >+ Add New Quest</button>
                  )}
                  {questEditOpen && (
                  <div className="settings-section">
                    <div className="settings-quest-edit-head">
                      <h3 className="settings-section-title">✏️ Edit Quest</h3>
                      <button
                        className="settings-quest-edit-close"
                        onClick={() => setQuestEditOpen(false)}
                        aria-label="Close edit"
                      >✕</button>
                    </div>
                    <div className="settings-quest-form">
                      <div className="settings-field">
                        <label className="settings-label">Quest title</label>
                        <input
                          className="settings-input"
                          type="text"
                          placeholder="e.g. Pizza Friday"
                          value={questDraft.title}
                          onChange={e => setQuestDraft(d => ({ ...d, title: e.target.value }))}
                          maxLength={40}
                        />
                      </div>
                      <div className="settings-field" style={{ position: "relative" }}>
                        <label className="settings-label">Pick an icon</label>
                        <button
                          type="button"
                          className="settings-reward-icon-trigger"
                          onClick={() => setQuestIconPickerOpen(o => !o)}
                          aria-expanded={questIconPickerOpen}
                        >
                          <span className="settings-reward-icon-trigger-emoji">{questDraft.emoji}</span>
                          <span className="settings-reward-icon-trigger-label">Choose icon</span>
                          <span className={"settings-reward-icon-trigger-caret" + (questIconPickerOpen ? " open" : "")}>▾</span>
                        </button>
                        {questIconPickerOpen && (
                          <div className="settings-reward-icon-panel">
                            {REWARD_ICONS.map(ico => (
                              <button
                                key={ico}
                                type="button"
                                className={"settings-reward-icon-btn" + (questDraft.emoji === ico ? " active" : "")}
                                onClick={() => { setQuestDraft(d => ({ ...d, emoji: ico })); setQuestIconPickerOpen(false); }}
                                aria-label={`Pick ${ico}`}
                              >{ico}</button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="settings-field">
                        <label className="settings-label">Description</label>
                        <input
                          className="settings-input"
                          type="text"
                          placeholder="Family pizza night when we hit the goal!"
                          value={questDraft.description}
                          onChange={e => setQuestDraft(d => ({ ...d, description: e.target.value }))}
                          maxLength={80}
                        />
                      </div>
                      <div className="settings-field">
                        <label className="settings-label">Goal (combined family points)</label>
                        <input
                          className="settings-input"
                          type="number"
                          min="10"
                          value={questDraft.goal}
                          onChange={e => setQuestDraft(d => ({ ...d, goal: Number(e.target.value) || "" }))}
                          style={{ width: "120px" }}
                        />
                      </div>
                      <div className="settings-quest-form-actions">
                        <button
                          className="settings-modal-cancel"
                          onClick={() => {
                            setQuestEditOpen(false);
                            setQuestDraft({
                              title: activeQuest?.title || "",
                              emoji: activeQuest?.emoji || "🎯",
                              description: activeQuest?.description || "",
                              goal: activeQuest?.goal || 200,
                            });
                          }}
                        >Cancel Edits</button>
                        <button
                          className="settings-modal-save"
                          onClick={() => {
                            if (!questDraft.title.trim() || !questDraft.goal) return;
                            setActiveQuest(q => ({
                              ...(q || { id: "q" + Date.now(), contributions: [], createdAt: Date.now() }),
                              title: questDraft.title.trim(),
                              emoji: questDraft.emoji,
                              description: questDraft.description.trim(),
                              goal: Number(questDraft.goal),
                            }));
                            setQuestSaved(true);
                            setTimeout(() => { setQuestSaved(false); setQuestEditOpen(false); }, 1300);
                          }}
                        >Save Edits ✦</button>
                        {questSaved && <span className="settings-quest-saved">✓ Saved!</span>}
                      </div>
                    </div>
                  </div>
                  )}
                </>
              ) : (
                <div className="settings-section">
                  <h3 className="settings-section-title">🎯 Start a Family Quest</h3>
                                    <div className="settings-quest-form">
                    <div className="settings-field">
                      <label className="settings-label">Quest title</label>
                      <input
                        className="settings-input"
                        type="text"
                        placeholder="e.g. Pizza Friday"
                        value={questDraft.title}
                        onChange={e => setQuestDraft(d => ({ ...d, title: e.target.value }))}
                        maxLength={40}
                      />
                    </div>
                    <div className="settings-field">
                      <label className="settings-label">Description</label>
                      <input
                        className="settings-input"
                        type="text"
                        placeholder="Family pizza night when we hit the goal!"
                        value={questDraft.description}
                        onChange={e => setQuestDraft(d => ({ ...d, description: e.target.value }))}
                        maxLength={80}
                      />
                    </div>
                    <div className="settings-field">
                      <label className="settings-label">Goal (combined family points)</label>
                      <input
                        className="settings-input"
                        type="number"
                        min="10"
                        value={questDraft.goal}
                        onChange={e => setQuestDraft(d => ({ ...d, goal: Number(e.target.value) || "" }))}
                        style={{ width: "120px" }}
                      />
                    </div>
                    <div className="settings-quest-form-actions">
                      <button
                        className="settings-modal-cancel"
                        onClick={() => setQuestDraft({ title: "", emoji: "🎯", description: "", goal: 200 })}
                      >Cancel</button>
                      <button
                        className="settings-modal-save"
                        onClick={() => {
                          if (!questDraft.title.trim() || !questDraft.goal) return;
                          setActiveQuest({
                            id: "q" + Date.now(),
                            title: questDraft.title.trim(),
                            emoji: questDraft.emoji,
                            description: questDraft.description.trim(),
                            goal: Number(questDraft.goal),
                            contributions: [],
                            createdAt: Date.now(),
                          });
                          setQuestSaved(true);
                          setTimeout(() => setQuestSaved(false), 1300);
                        }}
                      >Start Quest ✦</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "journey" && (
            <div className="settings-section settings-section--hero">
              <h3 className="settings-section-title">🏆 Hero Journey</h3>
              <div className="settings-hero-levels-grid">
                {HERO_LEVELS.map((l, i) => (
                  <React.Fragment key={l.key}>
                    <div className="settings-hero-level-card"
                      style={{ background: l.color, borderColor: l.border }}>
                      <span className="settings-hero-emoji-lg">{l.emoji}</span>
                      <span className="settings-hero-name-lg">{l.name}</span>
                      <div className="settings-hero-pts-row">
                        <input className="settings-hero-input-lg" type="number" min="0"
                          value={heroThresholds[l.key]}
                          onChange={e => setHeroThresholds(prev => ({ ...prev, [l.key]: Number(e.target.value) || 0 }))}
                          onBlur={saveHeroThresholds} />
                        <span className="settings-hero-pts">pts</span>
                      </div>
                    </div>
                    {i < HERO_LEVELS.length - 1 && (
                      <span className="settings-hero-arrow">→</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}

          {activeTab === "homeAssistant" && isTier2 && (
            <>
              <div className="settings-section">
                <h3 className="settings-section-title">🏠 Home Assistant</h3>
                <p className="settings-ha-hint">
                  Voice announcements through your HA Green when kids tap done, parents approve,
                  or points change.
                </p>
                <label className="settings-ha-label">Webhook URL</label>
                <input
                  className="settings-ha-input"
                  type="url"
                  placeholder="https://your-ha.example.com/api/webhook/…"
                  value={haWebhookUrl}
                  onChange={e => setHaWebhookUrl(e.target.value)}
                />
                <p className="settings-ha-tip">
                  In Home Assistant: Settings → Automations &amp; Scenes → create an automation
                  triggered by a Webhook, then copy the webhook URL here.
                </p>
              </div>

              <div className="settings-section">
                <h3 className="settings-section-title">⏰ Schedule</h3>
                <p className="settings-ha-hint">
                  Used for time-of-day reminders and quiet hours. Defaults to your browser's timezone.
                </p>
                <label className="settings-ha-label">Timezone</label>
                {tzCustomMode ? (
                  <div className="settings-ha-tz-row">
                    <input
                      className="settings-ha-input"
                      type="text"
                      placeholder="Asia/Tashkent"
                      value={haTimezone}
                      onChange={e => setHaTimezone(e.target.value)}
                    />
                    <button
                      className="settings-ha-reset"
                      onClick={() => { setTzCustomMode(false); setHaTimezone(detectBrowserTimezone()); }}
                      type="button"
                    >Use list</button>
                  </div>
                ) : (
                  <select
                    className="settings-ha-input"
                    value={COMMON_TIMEZONES.includes(haTimezone) ? haTimezone : "__other__"}
                    onChange={e => {
                      if (e.target.value === "__other__") {
                        setTzCustomMode(true);
                      } else {
                        setHaTimezone(e.target.value);
                      }
                    }}
                  >
                    {COMMON_TIMEZONES.map(tz => (
                      <option key={tz} value={tz}>{tzLabel(tz)}</option>
                    ))}
                    <option value="__other__">Other… (type your own IANA zone)</option>
                  </select>
                )}

                <div className="settings-ha-quiet-row">
                  <label className="settings-ha-toggle">
                    <input
                      type="checkbox"
                      checked={!!haQuietHours.enabled}
                      onChange={e => setHaQuietHours(prev => ({ ...prev, enabled: e.target.checked }))}
                    />
                    Pause announcements during quiet hours
                  </label>
                </div>

                {haQuietHours.enabled && (
                  <div className="settings-ha-quiet-times">
                    <div className="settings-ha-quiet-field">
                      <label className="settings-ha-label">Start</label>
                      <input
                        className="settings-ha-input"
                        type="time"
                        value={haQuietHours.start || DEFAULT_QUIET_HOURS.start}
                        onChange={e => setHaQuietHours(prev => ({ ...prev, start: e.target.value }))}
                      />
                    </div>
                    <div className="settings-ha-quiet-field">
                      <label className="settings-ha-label">End</label>
                      <input
                        className="settings-ha-input"
                        type="time"
                        value={haQuietHours.end || DEFAULT_QUIET_HOURS.end}
                        onChange={e => setHaQuietHours(prev => ({ ...prev, end: e.target.value }))}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="settings-section">
                <h3 className="settings-section-title">📣 Announcement Messages</h3>
                <p className="settings-ha-hint">
                  Use placeholders <code>{'{kid}'}</code>, <code>{'{task}'}</code>,{" "}
                  <code>{'{points}'}</code>, <code>{'{reason}'}</code>. They're filled in at announce time.
                </p>
                {HA_TEMPLATE_SLOTS.map(slot => (
                  <div className="settings-ha-template" key={slot.key}>
                    <div className="settings-ha-template-head">
                      <label className="settings-ha-template-label">{slot.label}</label>
                      <button
                        className="settings-ha-reset"
                        onClick={() => resetHaTemplate(slot.key)}
                        type="button"
                      >Reset</button>
                    </div>
                    <textarea
                      className="settings-ha-textarea"
                      rows={2}
                      value={haTemplates[slot.key] ?? ""}
                      onChange={e => setHaTemplates(prev => ({ ...prev, [slot.key]: e.target.value }))}
                    />
                    <div className="settings-ha-placeholders">
                      {slot.placeholders.map(p => (
                        <span className="settings-ha-placeholder" key={p}>{p}</span>
                      ))}
                    </div>
                  </div>
                ))}
                <button
                  className="settings-ha-save"
                  onClick={saveHaSettings}
                  disabled={haSaveState === "saving"}
                  type="button"
                >
                  {haSaveState === "idle"   && "Save Home Assistant settings"}
                  {haSaveState === "saving" && "Saving…"}
                  {haSaveState === "saved"  && "✓ Saved"}
                  {haSaveState === "error"  && "Failed — try again"}
                </button>
              </div>
            </>
          )}

          {activeTab === "notifications" && (
            <div className="settings-section">
              <h3 className="settings-section-title">📧 Email notifications</h3>
              <p className="settings-ha-hint">
                Get an email when one of your kids marks a task as done. The email includes a link
                to review and approve right from your inbox.
              </p>
              <label className="settings-notif-toggle">
                <input
                  type="checkbox"
                  checked={emailNotificationsOn}
                  onChange={toggleEmailNotifications}
                />
                <span className="settings-notif-toggle-text">
                  Email me when a kid marks a task done
                </span>
              </label>
              <p className="settings-ha-tip">
                Even when this is off, you'll still see "awaiting approval" tasks on your dashboard.
                Stripe / billing / verification emails are not affected.
              </p>
              {savedNotif && <p className="settings-notif-saved">✓ Saved</p>}
            </div>
          )}

          {activeTab === "danger" && (
            <div className="settings-danger">
              <h3 className="settings-danger-title">🛑 Delete this family</h3>
              <p className="settings-danger-blurb">
                This permanently removes <strong>{family?.familyName || "your family"}</strong>:
                all kids, tasks, rewards, claims, history, and settings. This action <strong>cannot be undone</strong>.
              </p>
              <p className="settings-danger-blurb">
                Active subscriptions are <strong>not</strong> auto-cancelled — cancel from the manage subscription
                button on the dashboard first if you want to stop being charged.
              </p>
              <label className="settings-danger-label">
                Type <code>{family?.familyName || "DELETE"}</code> to confirm:
              </label>
              <input
                className="settings-danger-input"
                type="text"
                value={deleteConfirmText}
                onChange={e => { setDeleteConfirmText(e.target.value); setDeleteError(""); }}
                placeholder={family?.familyName || "DELETE"}
                autoComplete="off"
              />
              {deleteError && <p className="settings-danger-error">{deleteError}</p>}
              <button
                className="settings-danger-btn"
                disabled={deleteState === "deleting" || deleteConfirmText !== (family?.familyName || "DELETE")}
                onClick={handleDeleteFamily}
                type="button"
              >
                {deleteState === "deleting" ? "Deleting…" : "Permanently delete this family"}
              </button>
            </div>
          )}
        </div>

        <div className="settings-modal-footer"
          style={{ "--tab-accent": ACCENT_COLORS.find(c=>c.deep===kidColour)?.deep||"#f07a45", "--tab-light": ACCENT_COLORS.find(c=>c.deep===kidColour)?.light||"#ff9d57" }}>
          <button className="settings-modal-cancel" onClick={() => setActiveTab("landing")}>Cancel</button>
          <button className="settings-modal-save"
            onClick={() => { setSaved(true); setTimeout(() => setSaved(false), 2000); onClose(); }}>
            Save changes
          </button>
        </div>
      {rateEditorOpen && createPortal(
        <div className="settings-rate-editor-overlay" onClick={() => setRateEditorOpen(false)}>
          <div className="settings-rate-editor" onClick={e => e.stopPropagation()}>
            <button className="settings-rate-editor-close" onClick={() => setRateEditorOpen(false)} aria-label="Close rate editor">✕</button>
            <h4 className="settings-rate-editor-title">💵 Set Conversion Rate</h4>
            <p className="settings-rate-editor-hint">How many points equal one dollar?</p>
            <div className="settings-rate-editor-row">
              <input
                className="settings-rate-editor-input"
                type="number"
                min="1"
                value={pointsPerDollar}
                onChange={e => setPointsPerDollar(Number(e.target.value) || "")}
                autoFocus
              />
              <span className="settings-rate-editor-label">points</span>
              <span className="settings-rate-editor-equals">=</span>
              <span className="settings-rate-editor-dollar">$</span>
              <input
                className="settings-rate-editor-input"
                type="number"
                min="1"
                value={dollarValue}
                onChange={e => setDollarValue(Number(e.target.value) || "")}
              />
            </div>
            <button className="settings-rate-editor-done" onClick={() => setRateEditorOpen(false)}>Done ✦</button>
          </div>
        </div>,
        document.body
      )}

      </div>
    </div>
  );
}
