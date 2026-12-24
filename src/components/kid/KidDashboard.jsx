import { useState, useEffect } from "react";
import { useLibraries } from "../../context/LibrariesContext";
import { useFamily } from "../../context/FamilyContext";
import { useAuth } from "../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import Background from "../shared/Background";
import KidDashboardTour from "./KidDashboardTour";
import { ACCENT_PALETTE } from "../../util/accentPalette";
import { trackEvent } from "../../util/analytics";
import FitList from "../shared/FitList";
import LaneTabs from "../shared/LaneTabs";
import "../parent/KidDetail.css";
import "./KidDashboard.css";

// Each rank carries its own default threshold. Family can override via
// family.heroThresholds (set on the Hero Journey tab in SettingsModal).
const HERO_RANKS = [
  { key: "rookie",   name: "Rookie Hero",   emoji: "🌱", defaultMin:    0 },
  { key: "rising",   name: "Rising Hero",   emoji: "⚡",   defaultMin:  100 },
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

export default function KidDashboard() {
  const { session, logout } = useAuth();
  const { kids, tasks, family, updateKid, changeKid, updateTaskStatus, setKidPin } = useFamily();
  const { activeQuest, donateToQuest, rewardLibrary } = useLibraries();
  const navigate = useNavigate();

  // "summary" is the landing view kids see right after PIN — a hero card with
  // points, dollar value, and tasks-left at a glance. They tap "Let's go →"
  // to switch to "dashboard" (task lanes).
  const [view, setView] = useState("summary");
  const [lane, setLane] = useState(0); // phones show one list at a time
  const [animPoints, setAnimPoints] = useState(0);
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showNewPin, setShowNewPin] = useState(false);
  const [pinError, setPinError] = useState("");
  const [pinSaved, setPinSaved] = useState(false);
  const [celebrating, setCelebrating] = useState({});
  const [confirmReward, setConfirmReward] = useState(null);
  const [justClaimed, setJustClaimed] = useState(null);
  const [leaving, setLeaving] = useState({});
  const [donateOpen, setDonateOpen] = useState(false);
  const [donateAmount, setDonateAmount] = useState(0);
  const [justDonated, setJustDonated] = useState(null);
  const [questTileOpen, setQuestTileOpen] = useState(false);
  const [dismissedQuestId, setDismissedQuestId] = useState(null);
  const [rankUp, setRankUp] = useState(null); // The new HERO_RANKS entry when celebrating

  // Derive kid + active notification BEFORE any conditional return, so hooks
  // below run in the same order on every render (rules-of-hooks).
  const kid = kids.find(k => k.id === session?.kidId);
  const allNotifications = kid?.notifications || [];
  const activeNotif = allNotifications.find(n => !n.seen);

  const markNotificationSeen = (notifId) => {
    if (!kid?.id) return;
    changeKid(kid.id, k => ({
      notifications: (k.notifications || []).map(n => n.id === notifId ? { ...n, seen: true } : n),
    }));
  };

  // Auto-mark the active notification as seen after 7s. Stays mounted as a hook
  // unconditionally; bails out internally when there's nothing to dismiss.
  // Kid can also tap the toast to dismiss earlier.
  useEffect(() => {
    // Only count down while the message is really on screen: the summary view
    // doesn't show it, and a level-up covers it.
    if (view === "summary" || rankUp) return;
    if (!activeNotif || !family?.id || !kid?.id) return;
    const timer = setTimeout(() => markNotificationSeen(activeNotif.id), 7000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNotif?.id, family?.id, kid?.id, view, rankUp]);

  // Rank-up detection — uses a persistent `lastSeenRankKey` on the kid doc.
  // Celebration fires whenever current rank > last seen, so it works even when
  // the kid wasn't on this screen at the moment the threshold was crossed.
  // Demotions (penalty pushed kid below threshold) silently catch up the marker
  // so a future re-cross celebrates correctly.
  useEffect(() => {
    if (!kid || !family?.id) return;
    const current = getRank(kid.points || 0, family?.heroThresholds);
    const lastSeenKey = kid.lastSeenRankKey || HERO_RANKS[0].key;
    const currentIdx = HERO_RANKS.findIndex(r => r.key === current.key);
    const lastIdx = HERO_RANKS.findIndex(r => r.key === lastSeenKey);

    if (currentIdx > lastIdx) {
      setRankUp(current);
      updateKid(family.id, kid.id, { lastSeenRankKey: current.key });
      return;
    }
    if (currentIdx < lastIdx) {
      // Quiet catch-up so a future re-cross fires.
      updateKid(family.id, kid.id, { lastSeenRankKey: current.key });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kid?.points, kid?.lastSeenRankKey, family?.heroThresholds, kid?.id, family?.id]);

  // Close the level-up message by itself, counted from when it's visible.
  useEffect(() => {
    if (!rankUp || view === "summary") return;
    const timer = setTimeout(() => setRankUp(null), 6500);
    return () => clearTimeout(timer);
  }, [rankUp, view]);

  // Count-up animation for the big number on the summary view. Runs whenever
  // the view becomes "summary" or the underlying point total changes.
  // ease-out cubic over ~800ms so it feels punchy without dragging.
  useEffect(() => {
    if (view !== "summary") return;
    const target = kid?.points || 0;
    setAnimPoints(0);
    if (target === 0) return;
    const duration = 800;
    const start = Date.now();
    let raf;
    const tick = () => {
      const elapsed = Date.now() - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimPoints(Math.floor(eased * target));
      if (t < 1) raf = requestAnimationFrame(tick);
      else setAnimPoints(target);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, kid?.points]);

  if (!kid) return (
    <div className="page-center">
      <div style={{ color: "white", fontSize: "1.2rem", fontWeight: 700 }}>Loading...</div>
    </div>
  );

  const accent = ACCENT_PALETTE.find(c => c.deep === kid.accentColour) || ACCENT_PALETTE[0];
  const rank = getRank(kid.points || 0, family?.heroThresholds);
  const currentPoints = kid.points || 0;
  const ppd = kid.pointsPerDollarReward || 0;
  const drv = kid.dollarRewardValue || 0;
  const dollarValue = ppd > 0 && drv > 0 ? (currentPoints / ppd) * drv : 0;
  const dueCount = tasks.filter(t => t.kidId === kid.id && t.status === "due").length;

  if (view === "summary") {
    return (
      <div className="kid-summary-page" style={{ "--accent": accent.deep, "--accent-light": accent.light }}>
        <Background />
        <button
          className="kid-summary-logout"
          onClick={() => { logout(); navigate("/kid-login"); }}
        >Log out</button>

        <div className="kid-summary-card">
          <span className="tile-bubbles" aria-hidden="true">
            <span/><span/><span/><span/><span/>
          </span>

          <div className="kid-summary-rank">
            <span className="kid-summary-rank-emoji" aria-hidden="true">{rank.emoji}</span>
            <p className="kid-summary-rank-name">{rank.name}</p>
          </div>

          <p className="kid-summary-greeting">Hey {kid.name}!</p>

          <div className="kid-summary-points">
            <span className="kid-summary-points-num">{animPoints}</span>
            <span className="kid-summary-points-label">points</span>
          </div>

          {dollarValue > 0 && (
            <p className="kid-summary-dollars">= ${dollarValue.toFixed(2)}</p>
          )}

          <div className="kid-summary-tasks-pill">
            {dueCount === 0
              ? "🎉 All tasks done!"
              : `🎯 ${dueCount} ${dueCount === 1 ? "task" : "tasks"} waiting`}
          </div>

          <button className="kid-summary-cta" onClick={() => setView("dashboard")}>
            Let's go →
          </button>
        </div>
        {kid.kidTourDone !== true && <KidDashboardTour kid={kid} familyId={family?.id} />}
      </div>
    );
  }

  // Derive task lanes from live Firestore tasks (real-time via FamilyContext).
  const due       = tasks.filter(t => t.kidId === kid.id && t.status === "due");
  const awaiting  = tasks.filter(t => t.kidId === kid.id && t.status === "awaiting");
  const completed = tasks.filter(t => t.kidId === kid.id && t.status === "completed");

  // Claimed rewards persist on the kid doc as kid.claims = [{rewardId, name, emoji, cost, claimedAt}].
  const kidClaims = kid.claims || [];
  // Only a claim still waiting on a parent blocks claiming that reward again.
  const claimedRewardIds = kidClaims.filter(c => c.status !== "fulfilled").map(c => c.rewardId);

  const changeColor = (deep) => {
    if (!family?.id || !kid?.id) return;
    if (deep === kid.accentColour) return;
    updateKid(family.id, kid.id, { accentColour: deep });
  };

  const savePin = async () => {
    setPinError("");
    setPinSaved(false);
    const a = newPin.trim();
    const b = confirmPin.trim();
    if (a.length !== 4 || !/^\d{4}$/.test(a)) {
      setPinError("PIN must be 4 digits.");
      return;
    }
    if (a !== b) {
      setPinError("PINs don't match. Try again.");
      return;
    }
    if (!family?.id || !kid?.id) return;
    try {
      await setKidPin(kid.id, a);
      setNewPin("");
      setConfirmPin("");
      setPinSaved(true);
      setTimeout(() => setPinSaved(false), 3000);
    } catch {
      setPinError("Couldn't save PIN. Try again.");
    }
  };

  const claimReward = async (reward) => {
    if (!family?.id || !kid?.id) return false;
    const cost = reward.points || 0;
    const newClaim = {
      rewardId: reward.id,
      name: reward.name,
      emoji: reward.emoji || "🎁",
      cost,
      claimedAt: Date.now(),
      status: "pending",
    };
    const ok = await changeKid(kid.id, k => (k.points || 0) < cost ? null : {
      points: (k.points || 0) - cost,
      claims: [...(k.claims || []), newClaim],
    });
    if (ok) trackEvent("reward_claimed", { cost });
    return ok;
  };

  // Goal celebration: shown once goal is reached, dismissed per-quest by tap.
  const goalReached = activeQuest
    ? activeQuest.contributions.reduce((s, c) => s + c.points, 0) >= activeQuest.goal
    : false;
  const showGoalCelebration = goalReached && activeQuest && dismissedQuestId !== activeQuest.id;

  const handleDone = (task) => {
    if (celebrating[task.id] || leaving[task.id]) return;
    setCelebrating(prev => ({ ...prev, [task.id]: true }));
    setTimeout(() => {
      setCelebrating(prev => { const n = { ...prev }; delete n[task.id]; return n; });
      setLeaving(prev => ({ ...prev, [task.id]: true }));
      setTimeout(() => {
        // Firestore write — onSnapshot in FamilyContext will move the task
        // from `due` to `awaiting` derived arrays on the next render.
        updateTaskStatus(task.id, "awaiting");
        trackEvent("task_done", { points: task.points || 0 });
        setLeaving(prev => { const n = { ...prev }; delete n[task.id]; return n; });
      }, 350);
    }, 600);
  };

  return (
    <div className="kid-detail-page" style={{ "--accent": accent.deep, "--accent-light": accent.light }}>
      <Background />

      {rankUp && (
        <div
          className="quest-goal-celebration"
          role="status"
          aria-live="polite"
          onClick={() => setRankUp(null)}
          style={{
            animationDuration: "6.5s",
            background: "radial-gradient(circle at center, rgba(120, 80, 220, 0.55), rgba(20, 12, 50, 0.92))",
          }}
        >
          <div className="quest-goal-confetti" aria-hidden="true">
            {Array.from({ length: 80 }).map((_, i) => {
              const colors = ["#ffd24d", "#ff8a3d", "#ff5836", "#c84cff", "#4dc8ff", "#6bcb77"];
              const left = Math.random() * 100;
              const delay = Math.random() * 0.7;
              const duration = 2.2 + Math.random() * 1.4;
              const rotate = Math.random() * 360;
              return (
                <span
                  key={i}
                  className="quest-confetti-piece"
                  style={{
                    background: colors[i % colors.length],
                    left: `${left}%`,
                    animationDelay: `${delay}s`,
                    animationDuration: `${duration}s`,
                    transform: `rotate(${rotate}deg)`,
                  }}
                />
              );
            })}
          </div>
          <div className="quest-goal-content">
            <div className="quest-goal-emoji">{rankUp.emoji}</div>
            <h1 className="quest-goal-title">LEVEL UP!</h1>
            <p className="quest-goal-subtitle">You're now a {rankUp.name}!</p>
            <p className="quest-goal-desc">Keep going, hero! ✨</p>
          </div>
        </div>
      )}

      {!rankUp && activeNotif && (
        <div
          className="quest-goal-celebration"
          role="status"
          aria-live="polite"
          onClick={() => markNotificationSeen(activeNotif.id)}
          style={{
            animationDuration: "7s",
            ...(activeNotif.kind === "penalty" ? {
              background: "radial-gradient(circle at center, rgba(70, 90, 130, 0.55), rgba(15, 18, 32, 0.92))",
            } : {}),
          }}
        >
          <div className="quest-goal-confetti" aria-hidden="true">
            {Array.from({ length: activeNotif.kind === "bonus" ? 60 : 26 }).map((_, i) => {
              const left = Math.random() * 100;
              const delay = Math.random() * 0.8;
              const duration = 2.4 + Math.random() * 1.6;
              const rotate = Math.random() * 360;
              if (activeNotif.kind === "bonus") {
                const colors = ["#ff6b6b","#ffd93d","#6bcb77","#4d96ff","#c84cff","#ff8a3d"];
                return (
                  <span
                    key={i}
                    className="quest-confetti-piece"
                    style={{
                      background: colors[i % colors.length],
                      left: `${left}%`,
                      animationDelay: `${delay}s`,
                      animationDuration: `${duration}s`,
                      transform: `rotate(${rotate}deg)`,
                    }}
                  />
                );
              }
              // Penalty: sad emojis falling slowly
              const emojis = ["😔", "😢", "😞", "💔", "😩"];
              return (
                <span
                  key={i}
                  className="quest-confetti-piece"
                  style={{
                    background: "transparent",
                    width: "auto",
                    height: "auto",
                    fontSize: "30px",
                    opacity: 0.85,
                    left: `${left}%`,
                    animationDelay: `${delay}s`,
                    animationDuration: `${duration + 1.6}s`,
                  }}
                >{emojis[i % emojis.length]}</span>
              );
            })}
          </div>
          <div className="quest-goal-content">
            <div className="quest-goal-emoji">
              {activeNotif.kind === "bonus" ? "🎉" : "😔"}
            </div>
            <h1
              className="quest-goal-title"
              style={activeNotif.kind === "penalty" ? {
                background: "none",
                WebkitTextFillColor: "rgba(195, 210, 235, 0.95)",
                color: "rgba(195, 210, 235, 0.95)",
                animation: "none",
                textShadow: "0 4px 16px rgba(0,0,0,0.5)",
              } : {}}
            >
              {activeNotif.kind === "bonus" ? "CONGRATULATIONS!" : "OOPS..."}
            </h1>
            <p className="quest-goal-subtitle">
              {activeNotif.kind === "bonus"
                ? `You just earned ${activeNotif.points} ${activeNotif.points === 1 ? "point" : "points"} for ${activeNotif.reason}!`
                : `You just lost ${activeNotif.points} ${activeNotif.points === 1 ? "point" : "points"} for ${activeNotif.reason}`}
            </p>
            <p className="quest-goal-desc">
              {activeNotif.kind === "bonus" ? "Way to go! ✨" : "You can earn them back 💭"}
            </p>
          </div>
        </div>
      )}

      <header className="kid-detail-header">
        <div className="kid-name-and-stripe">
          <div className="kid-detail-name-pill">
            <h1>
              <span className="kid-name-rank-emoji" aria-hidden="true">{rank.emoji}</span>
              {kid.name}
            </h1>
            <p className="kid-name-rank-title"><span className="kid-rank-shimmer">{rank.name}</span></p>
          </div>
          <div className="kid-identity-stripe">
            
            {kid.streak > 0 && (
              <span className="kid-stripe-streak">{kid.streak}/7 days</span>
            )}
          </div>
        </div>


        <div className="kid-points-counter kid-points-counter--header">
          {String(currentPoints).split("").map((d, i) => (
            <span key={i} className="kid-points-digit" style={{
              animationDelay: `${i * 0.15}s`,
              color: ["#ff6b6b","#ffd93d","#6bcb77","#4d96ff","#ff6bcb"][i % 5],
            }}>{d}</span>
          ))}
          <span className="kid-points-label">pts</span>
        </div>

        <div className="kid-header-right">
          <nav className="kid-detail-nav">
            <button className={"kid-nav-btn" + (view === "summary"   ? " active" : "")} onClick={() => setView("summary")}>Hero</button>
            <button className={"kid-nav-btn" + (view === "dashboard" ? " active" : "")} onClick={() => setView("dashboard")}>Dashboard</button>
            <button className={"kid-nav-btn" + (view === "rewards"   ? " active" : "")} onClick={() => setView("rewards")}>Rewards</button>
            <button className={"kid-nav-btn" + (view === "settings"  ? " active" : "")} onClick={() => setView("settings")}>Settings</button>
          </nav>
          <button className="kid-logout-btn" onClick={() => { logout(); navigate("/kid-login"); }}>Log out</button>
        </div>
      </header>

      <section className={"kid-detail-card" + (view === "settings" ? " kid-detail-card--settings" : "")}>
        <span className="panel-bubbles" aria-hidden="true"><span/><span/><span/></span>

        {view === "dashboard" && (
          <>
            <div className="kid-detail-card-head">
              <h2>Dashboard</h2>
              {due.length > 0 && (
                <span className="due-badge">{due.length} due tasks</span>
              )}
            </div>

            <LaneTabs active={lane} onChange={setLane} lanes={[
              { label: "Due", count: due.length },
              { label: "Waiting", count: awaiting.length },
              { label: "Completed", count: completed.length },
            ]} />
            <div className="task-columns" data-lane={lane}>
              <section className="task-lane">
                <span className="tile-bubbles" aria-hidden="true"><span/><span/><span/><span/><span/></span>
                <span className="lane-shimmer" aria-hidden="true"/>
                <h3>Due</h3>
                <FitList className="task-stack" label="chores">
                  {due.length === 0 && (
                    <div className="kid-empty kid-empty--due">
                      <div className="kid-empty-art" aria-hidden="true">🎯</div>
                      <p className="kid-empty-title">All caught up!</p>
                      <p className="kid-empty-sub">Come back tomorrow for more</p>
                    </div>
                  )}
                  {due.map(task => (
                    <article key={task.id} className={"task-card" + (leaving[task.id] ? " task-card--leaving" : "")}>
                      <span className="task-card__emoji" aria-hidden="true">{task.emoji || "📝"}</span>
                        <div className="task-card__info">
                        <p className="task-card__name">{task.title}</p>
                        <p className="task-card__meta">{task.meta}</p>
                        <p className="task-card__points">{task.points} points</p>
                      </div>
                      <div className="task-card__done-wrap">
                        {celebrating[task.id] && (
                          <span className="sparkle-burst" aria-hidden="true">
                            <span className="sparkle sparkle--1">✦</span>
                            <span className="sparkle sparkle--2">✦</span>
                            <span className="sparkle sparkle--3">✦</span>
                            <span className="sparkle sparkle--4">✦</span>
                            <span className="sparkle sparkle--5">✦</span>
                            <span className="sparkle sparkle--6">✦</span>
                          </span>
                        )}
                        <button className="task-card__done" onClick={() => handleDone(task)}>Done</button>
                      </div>
                    </article>
                  ))}
                </FitList>
              </section>

              <section className="task-lane">
                <span className="tile-bubbles" aria-hidden="true"><span/><span/><span/><span/><span/></span>
                <h3>Awaiting approval</h3>
                <FitList className="task-stack" label="chores">
                  {awaiting.length === 0 && (
                    <div className="kid-empty kid-empty--awaiting">
                      <div className="kid-empty-art" aria-hidden="true">⏳</div>
                      <p className="kid-empty-title">Nothing waiting</p>
                      <p className="kid-empty-sub">Tap a "Done" to send for approval</p>
                    </div>
                  )}
                  {awaiting.map(task => (
                    <article key={task.id} className="task-card task-card--awaiting">
                      <span className="task-card__emoji" aria-hidden="true">{task.emoji || "📝"}</span>
                        <div className="task-card__info">
                        <p className="task-card__name">{task.title}</p>
                        <p className="task-card__meta">{task.meta}</p>
                      </div>
                      <span className="task-card__status">⏳</span>
                    </article>
                  ))}
                </FitList>
              </section>

              <section className="task-lane">
                <span className="tile-bubbles" aria-hidden="true"><span/><span/><span/><span/><span/></span>
                <h3>Completed</h3>
                <FitList className="task-stack" label="chores">
                  {completed.length === 0 && (
                    <div className="kid-empty kid-empty--completed">
                      <div className="kid-empty-art" aria-hidden="true">🌟</div>
                      <p className="kid-empty-title">Your wins live here</p>
                      <p className="kid-empty-sub">Complete a task to start your streak</p>
                    </div>
                  )}
                  {completed.map(task => (
                    <article key={task.id} className="task-card task-card--completed">
                      <span className="task-card__emoji" aria-hidden="true">{task.emoji || "📝"}</span>
                        <div className="task-card__info">
                        <p className="task-card__name">{task.title}</p>
                        <p className="task-card__meta">+{task.points} points</p>
                      </div>
                      <span className="task-card__status">✓</span>
                    </article>
                  ))}
                </FitList>
              </section>
            </div>

          </>
        )}
        {view === "rewards" && (
          <>
            <div className="kid-detail-card-head">
              <h2>Rewards</h2>
            </div>
            <>
              {activeQuest && (() => {
                const total = activeQuest.contributions.reduce((s, c) => s + c.points, 0);
                const pct = Math.min(100, Math.round((total / activeQuest.goal) * 100));
                const goalReached = total >= activeQuest.goal;
                return (
                  <div className={"kid-quest-tile" + (questTileOpen ? " open" : "")}>
                    <button
                      className="kid-quest-tile-head"
                      onClick={() => setQuestTileOpen(o => !o)}
                      aria-expanded={questTileOpen}
                    >
                      <span className="kid-quest-tile-emoji">{activeQuest.emoji}</span>
                      <div className="kid-quest-tile-meta">
                        <h3 className="kid-quest-tile-title">Family Quest: {activeQuest.title}</h3>
                        <p className="kid-quest-tile-progress-mini">
                          {goalReached ? "Goal reached! ✨" : `${total} / ${activeQuest.goal} family points`}
                        </p>
                      </div>
                      <span className={"kid-quest-tile-caret" + (questTileOpen ? " open" : "")}>▾</span>
                    </button>
                    {questTileOpen && (
                      <div className="kid-quest-tile-body">
                        <div className="kid-quest-banner-progress">
                          <div className="kid-quest-banner-progress-bar">
                            <div className="kid-quest-banner-progress-fill" style={{ width: pct + "%" }} />
                          </div>
                          <p className="kid-quest-banner-progress-text">{pct}% complete</p>
                        </div>
                        <div className="kid-quest-tile-actions">
                          <button
                            type="button"
                            className="kid-quest-donate-btn"
                            onClick={() => {
                              setDonateAmount(Math.min(10, currentPoints));
                              setDonateOpen(true);
                            }}
                            disabled={currentPoints <= 0 || goalReached}
                          >
                            {goalReached ? "🎉 Goal reached!" : "Donate points ✦"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
              <FitList className="kid-rewards-grid" label="rewards">
              {(rewardLibrary || []).length === 0 && (
                <div className="kid-empty kid-empty--awaiting" style={{ gridColumn: "1 / -1" }}>
                  <div className="kid-empty-art" aria-hidden="true">🎁</div>
                  <p className="kid-empty-title">No rewards yet</p>
                  <p className="kid-empty-sub">Ask a parent to add some!</p>
                </div>
              )}
              {(rewardLibrary || []).map(r => {
                const cost = r.points || 0;
                const progress = cost > 0 ? Math.min(100, Math.round((currentPoints / cost) * 100)) : 100;
                const remaining = Math.max(0, cost - currentPoints);
                const affordable = remaining === 0;
                const claimed = claimedRewardIds.includes(r.id);
                return (
                  <div key={r.id} className={"reward-card" + (affordable ? " reward-card--affordable" : "")}>
                    <div className="reward-card__emoji" aria-hidden="true">{r.emoji}</div>
                    <h3 className="reward-card__name">{r.name}</h3>
                    <p className="reward-card__cost">⭐ {cost} points</p>
                    <div className="reward-card__bar" aria-hidden="true">
                      <div className="reward-card__bar-fill" style={{ width: progress + "%", background: accent.deep }}/>
                    </div>
                    <p className="reward-card__remaining">
                      {claimed
                        ? "✓ Claimed!"
                        : affordable ? "✨ You can get this!" : remaining + " points to go"}
                    </p>
                    {claimed ? (
                      <div className="reward-card__claimed-badge" aria-hidden="true">🏆</div>
                    ) : affordable ? (
                      <button
                        className="reward-card__claim-btn"
                        onClick={() => setConfirmReward(r)}
                      >Claim</button>
                    ) : null}
                  </div>
                );
              })}
            </FitList>
            </>
          </>
        )}
        {view === "settings" && (
          <>
            <div className="kid-detail-card-head">
              <h2>Settings</h2>
            </div>

            <div className="kid-settings-section kid-settings-section--colors">
              <h3 className="kid-settings-title">🎨 Pick your color</h3>
              <p className="kid-settings-hint">Tap a color to make it yours.</p>
              <div className="kid-settings-colors">
                {ACCENT_PALETTE.map(c => (
                  <button
                    key={c.deep}
                    className={"kid-settings-color" + (kid.accentColour === c.deep ? " selected" : "")}
                    style={{ background: `linear-gradient(145deg, ${c.light}, ${c.deep})` }}
                    onClick={() => changeColor(c.deep)}
                    aria-label={`Use color ${c.deep}`}
                    aria-pressed={kid.accentColour === c.deep}
                  >
                    {kid.accentColour === c.deep && <span className="kid-settings-color-check" aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
            </div>

            <div className="kid-settings-section kid-settings-section--pin">
              <h3 className="kid-settings-title">🔐 Reset your PIN</h3>
              <p className="kid-settings-hint">Pick a new 4-digit PIN. Tell your parent so they remember it too!</p>
              <div className="kid-settings-pin-fields">
                <div className="kid-settings-pin-wrap">
                  <input
                    className="kid-settings-pin-input"
                    type={showNewPin ? "text" : "password"}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={4}
                    placeholder="New PIN"
                    value={newPin}
                    onChange={e => { setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4)); setPinError(""); }}
                  />
                  <button
                    type="button"
                    className="kid-settings-pin-toggle"
                    onClick={() => setShowNewPin(s => !s)}
                    aria-label={showNewPin ? "Hide PIN" : "Show PIN"}
                  >{showNewPin ? "🙈" : "👁"}</button>
                </div>
                <input
                  className="kid-settings-pin-input"
                  type={showNewPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  placeholder="Confirm PIN"
                  value={confirmPin}
                  onChange={e => { setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4)); setPinError(""); }}
                />
              </div>
              {pinError && <p className="kid-settings-pin-error">{pinError}</p>}
              {pinSaved && <p className="kid-settings-pin-success">✓ PIN updated! Don't forget to tell your parent.</p>}
              <button
                className="kid-settings-pin-save"
                onClick={savePin}
                disabled={newPin.length !== 4 || confirmPin.length !== 4}
              >Save new PIN</button>
            </div>
          </>
        )}

        {view === "leaderboard" && (
          <>
            <button
              type="button"
              aria-label="Close Hall of Heroes"
              onClick={() => setView("dashboard")}
              style={{
                position: "absolute",
                top: 14,
                right: 14,
                width: 46,
                height: 46,
                borderRadius: "50%",
                border: "3px solid white",
                background: "linear-gradient(145deg, #ff6b6b, #c22f2f)",
                color: "white",
                fontFamily: "'Baloo 2', cursive",
                fontWeight: 900,
                fontSize: "1.7rem",
                lineHeight: 1,
                cursor: "pointer",
                zIndex: 10,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 6px 18px rgba(180, 30, 30, 0.5), inset 0 2px 0 rgba(255,255,255,0.3)",
                textShadow: "0 2px 4px rgba(0,0,0,0.3)",
                transition: "transform 0.15s, filter 0.15s",
              }}
              onMouseEnter={e => { e.currentTarget.style.transform = "scale(1.08)"; e.currentTarget.style.filter = "brightness(1.1)"; }}
              onMouseLeave={e => { e.currentTarget.style.transform = "scale(1)"; e.currentTarget.style.filter = "brightness(1)"; }}
            >×</button>
            <div className="hall-head">
              <h2 style={{
                fontFamily: "'Baloo 2', cursive",
                fontWeight: 900,
                margin: 0,
                letterSpacing: "1.5px",
                background: "linear-gradient(90deg, #ffd24d, #ff8a3d, #ff5836, #c84cff, #4dc8ff, #ffd24d)",
                backgroundSize: "300% 100%",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                WebkitTextFillColor: "transparent",
                animation: "questGoalShimmer 3s linear infinite",
                textShadow: "0 4px 14px rgba(255, 215, 0, 0.35)",
              }}>
                🏆 HALL OF HEROES 🏆
              </h2>
              <p style={{
                fontFamily: "'Baloo 2', cursive",
                fontWeight: 900,
                color: "#fff",
                                letterSpacing: "0.5px",
                textShadow: "0 2px 0 rgba(0,0,0,0.35), 0 4px 14px rgba(0,0,0,0.55), 0 0 18px rgba(255,200,80,0.35)",
              }}>
                Who's leading the pack today?
              </p>
            </div>
            <FitList label="heroes" style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 4px 8px" }}>
              {[...kids].sort((a, b) => (b.points || 0) - (a.points || 0)).map((k, idx) => {
                const isMe = k.id === kid.id;
                const kidRank = getRank(k.points || 0, family?.heroThresholds);
                const numClaims = (k.claims || []).length;
                const accentDeep = k.accentColour || "#888";
                const accentLight = ACCENT_PALETTE.find(c => c.deep === accentDeep)?.light || accentDeep;
                const medal = ["🥇", "🥈", "🥉"][idx] || `#${idx + 1}`;

                return (
                  <article key={k.id} className="task-card" style={{
                    border: isMe ? `3px solid ${accent.deep}` : undefined,
                    boxShadow: isMe ? `0 8px 28px ${accent.deep}55, rgba(255,255,255,0.5) 0px 2px 0px inset` : undefined,
                  }}>
                    <div style={{
                      fontSize: idx < 3 ? "1.9rem" : "1rem",
                      minWidth: 44,
                      textAlign: "center",
                      fontFamily: "'Baloo 2', cursive",
                      fontWeight: 900,
                      color: "rgba(47,36,25,0.7)",
                    }}>
                      {medal}
                    </div>
                    <div style={{
                      width: 48, height: 48, borderRadius: "50%",
                      background: `linear-gradient(145deg, ${accentLight}, ${accentDeep})`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      color: "white", fontFamily: "'Baloo 2', cursive", fontWeight: 900, fontSize: "1.4rem",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
                      flexShrink: 0,
                      marginLeft: 4,
                    }}>
                      {k.name[0]}
                    </div>
                    <div className="task-info" style={{ flex: 1, marginLeft: 12 }}>
                      <h4 style={{ margin: 0 }}>
                        {k.name}
                        {isMe && <span style={{ opacity: 0.65, fontSize: "0.85em", fontWeight: 700, marginLeft: 6 }}>(you)</span>}
                      </h4>
                      <p className="task-meta" style={{ margin: 0 }}>
                        {kidRank.emoji} {kidRank.name}
                      </p>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2, minWidth: 90 }}>
                      <div style={{
                        fontFamily: "'Baloo 2', cursive",
                        fontWeight: 900,
                        fontSize: "1.5rem",
                        color: accentDeep,
                        lineHeight: 1.1,
                      }}>
                        {k.points || 0}
                        <span style={{ fontSize: "0.6em", marginLeft: 4, opacity: 0.7 }}>pts</span>
                      </div>
                      <div style={{
                        fontFamily: "'Baloo 2', cursive",
                        fontWeight: 700,
                        fontSize: "0.78rem",
                        color: "rgba(47,36,25,0.6)",
                      }}>
                        🏆 {numClaims} {numClaims === 1 ? "reward" : "rewards"}
                      </div>
                    </div>
                  </article>
                );
              })}
            </FitList>
          </>
        )}
      </section>

      {/* Hall of Heroes CTA — lives outside the main dashboard card so it sits
          below it as its own row, only visible on the dashboard view. */}
      {view === "dashboard" && (
        <div className="hall-cta">
          <button
            onClick={() => setView("leaderboard")}
            style={{
              padding: "10px 28px",
              fontFamily: "'Baloo 2', cursive",
              fontSize: "1.05rem",
              letterSpacing: "1px",
              fontWeight: 900,
              color: "white",
              background: "rgba(255, 255, 255, 0.18)",
              border: "2px solid rgba(255,255,255,0.55)",
              borderRadius: 18,
              cursor: "pointer",
              boxShadow: "0 6px 18px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.35)",
              textShadow: "0 2px 4px rgba(0,0,0,0.35)",
              backdropFilter: "blur(10px)",
              WebkitBackdropFilter: "blur(10px)",
            }}
          >
            🏆 ENTER THE HALL OF HEROES 🏆
          </button>
        </div>
      )}

      {confirmReward && (
        <div className="kid-claim-overlay" onClick={() => setConfirmReward(null)}>
          <div className="kid-claim-dialog" onClick={e => e.stopPropagation()}>
            <div className="kid-claim-emoji" aria-hidden="true">{confirmReward.emoji}</div>
            <h3 className="kid-claim-title">Claim {confirmReward.name}?</h3>
            <p className="kid-claim-cost">This will use <strong>{confirmReward.points} points</strong></p>
            <div className="kid-claim-actions">
              <button className="kid-claim-cancel" onClick={() => setConfirmReward(null)}>Not yet</button>
              <button
                className="kid-claim-confirm"
                onClick={async () => {
                  const reward = confirmReward;
                  setConfirmReward(null);
                  if (await claimReward(reward)) setJustClaimed(reward);
                  // Auto-dismiss removed — kid taps to close the fullscreen celebration
                }}
              >Yes, claim it!</button>
            </div>
          </div>
        </div>
      )}

      {justClaimed && (
        <div className="quest-goal-celebration" role="status" aria-live="polite" onClick={() => setJustClaimed(null)}>
          <div className="quest-goal-confetti" aria-hidden="true">
            {Array.from({ length: 60 }).map((_, i) => {
              const colors = ["#ff6b6b","#ffd93d","#6bcb77","#4d96ff","#c84cff","#ff8a3d"];
              const color = colors[i % colors.length];
              const left = Math.random() * 100;
              const delay = Math.random() * 0.8;
              const duration = 2.4 + Math.random() * 1.6;
              const rotate = Math.random() * 360;
              return (
                <span
                  key={i}
                  className="quest-confetti-piece"
                  style={{
                    background: color,
                    left: `${left}%`,
                    animationDelay: `${delay}s`,
                    animationDuration: `${duration}s`,
                    transform: `rotate(${rotate}deg)`,
                  }}
                />
              );
            })}
          </div>
          <div className="quest-goal-content">
            <div className="quest-goal-emoji">{justClaimed.emoji}</div>
            <h1 className="quest-goal-title">YOU GOT IT!</h1>
            <p className="quest-goal-subtitle">{justClaimed.name}</p>
            <p className="quest-goal-desc">Show this to your parent ✨</p>
          </div>
        </div>
      )}

      {donateOpen && activeQuest && (
        <div className="kid-donate-overlay" onClick={() => setDonateOpen(false)}>
          <div className="kid-donate-dialog" onClick={e => e.stopPropagation()}>
            <div className="kid-donate-emoji" aria-hidden="true">{activeQuest.emoji}</div>
            <h3 className="kid-donate-title">Donate to {activeQuest.title}?</h3>
            <p className="kid-donate-balance">You have <strong>{currentPoints} pts</strong></p>
            <div className="kid-donate-amount-display">
              <span className="kid-donate-amount-num">{donateAmount}</span>
              <span className="kid-donate-amount-label">pts</span>
            </div>
            <input
              type="range"
              min="0"
              max={currentPoints}
              value={donateAmount}
              onChange={e => setDonateAmount(Number(e.target.value))}
              className="kid-donate-slider"
            />
            <div className="kid-donate-quick">
              <button onClick={() => setDonateAmount(Math.min(5, currentPoints))}>5</button>
              <button onClick={() => setDonateAmount(Math.min(10, currentPoints))}>10</button>
              <button onClick={() => setDonateAmount(Math.min(25, currentPoints))}>25</button>
              <button onClick={() => setDonateAmount(currentPoints)}>Max</button>
            </div>
            <div className="kid-donate-actions">
              <button className="kid-donate-cancel" onClick={() => setDonateOpen(false)}>Cancel</button>
              <button
                className="kid-donate-confirm"
                disabled={donateAmount <= 0}
                onClick={async () => {
                  const { emoji, title } = activeQuest;
                  setDonateOpen(false);
                  if (!await donateToQuest(kid.id, donateAmount)) return;
                  setJustDonated({ amount: donateAmount, emoji, title });
                  setTimeout(() => setJustDonated(null), 2200);
                }}
              >Donate {donateAmount} pts ✦</button>
            </div>
          </div>
        </div>
      )}

      {justDonated && (
        <div className="kid-donate-celebration" role="status" aria-live="polite">
          <div className="kid-donate-celebration-art" aria-hidden="true">{justDonated.emoji}</div>
          <p className="kid-donate-celebration-text">+{justDonated.amount} family points!</p>
          <p className="kid-donate-celebration-sub">Thanks for helping the team ✨</p>
        </div>
      )}

      {showGoalCelebration && (
        <div className="quest-goal-celebration" role="status" aria-live="polite" onClick={() => setDismissedQuestId(activeQuest.id)}>
          <div className="quest-goal-confetti" aria-hidden="true">
            {Array.from({ length: 60 }).map((_, i) => {
              const colors = ["#ff6b6b","#ffd93d","#6bcb77","#4d96ff","#c84cff","#ff8a3d"];
              const color = colors[i % colors.length];
              const left = Math.random() * 100;
              const delay = Math.random() * 0.8;
              const duration = 2.4 + Math.random() * 1.6;
              const rotate = Math.random() * 360;
              return (
                <span
                  key={i}
                  className="quest-confetti-piece"
                  style={{
                    background: color,
                    left: `${left}%`,
                    animationDelay: `${delay}s`,
                    animationDuration: `${duration}s`,
                    transform: `rotate(${rotate}deg)`,
                  }}
                />
              );
            })}
          </div>
          <div className="quest-goal-content">
            <div className="quest-goal-emoji">{activeQuest.emoji}</div>
            <h1 className="quest-goal-title">GOAL REACHED!</h1>
            <p className="quest-goal-subtitle">{activeQuest.title}</p>
            <p className="quest-goal-desc">The whole family did it together ✨</p>
          </div>
        </div>
      )}

      {kid.kidTourDone !== true && <KidDashboardTour kid={kid} familyId={family?.id} />}
    </div>
  );
}
