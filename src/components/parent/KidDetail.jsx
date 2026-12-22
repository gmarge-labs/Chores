import { useState, useEffect } from "react";
import { useFamily } from "../../context/FamilyContext";
import { useNavigate, useParams } from "react-router-dom";
import "./KidDetail.css";
import AddTaskModal from "./AddTaskModal";
import SettingsModal from "./SettingsModal";
import Background from '../shared/Background';
import { ACCENT_PALETTE as ACCENT_COLORS } from "../../util/accentPalette";
import { trackEvent } from "../../util/analytics";

const HERO_RANKS = [
  { key: "rookie",   name: "Rookie Hero",   emoji: "🌱", defaultMin: 0    },
  { key: "rising",   name: "Rising Hero",   emoji: "⚡", defaultMin: 100  },
  { key: "champion", name: "Champion Hero", emoji: "🔥", defaultMin: 250  },
  { key: "legend",   name: "Legend Hero",   emoji: "🪐", defaultMin: 500  },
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

// Used only when no real family is loaded (dev/testing fallback). Tasks come from Firestore.
const MOCK_KIDS = [
  { id: "k1", name: "Simra",  accentColour: "#f07a45", points: 149 },
  { id: "k2", name: "Rayyan", accentColour: "#3f84db", points: 100 },
  { id: "k3", name: "Jinan",  accentColour: "#2f9f8f", points: 105 },
];

export default function KidDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [activePanel, setActivePanel] = useState("dashboard");
  const [showAddTask, setShowAddTask] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [displayPoints, setDisplayPoints] = useState(0);
  const [celebrating, setCelebrating] = useState(false);
  const [celebratePoints, setCelebratePoints] = useState(0);
  const { kids: realKids, tasks, family, updateKid, addTask, updateTaskStatus, deleteTask } = useFamily();

  const handleDelete = (task) => {
    if (window.confirm(`Delete "${task.title}"? This can't be undone.`)) {
      deleteTask(task.id);
    }
  };
  // Real kids + tasks come from FamilyContext (Firestore via onSnapshot).
  // Falls back to MOCK_KIDS with empty task lanes when no family is loaded (dev/testing).
  const sourceKids = (realKids && realKids.length > 0) ? realKids : MOCK_KIDS;
  const kids = sourceKids.map(k => {
    const kidTasks = tasks.filter(t => t.kidId === k.id);
    return {
      ...k,
      due:       kidTasks.filter(t => t.status === "due"),
      awaiting:  kidTasks.filter(t => t.status === "awaiting"),
      completed: kidTasks.filter(t => t.status === "completed"),
    };
  });

  const kid = kids.find(k => k.id === id) || kids[0];
  const accent = ACCENT_COLORS.find(c => c.deep === kid.accentColour) || ACCENT_COLORS[0];
  const rank = getRank(kid.points || 0, family?.heroThresholds);

  const handleAddTask = (task, kidIds) => {
    addTask(task, kidIds);
  };
  useEffect(() => {
    const end = kid.points || 0;
    const startFrom = Math.max(0, end - 20);
    let current = startFrom;
    setDisplayPoints(startFrom);
    const timer = setInterval(() => {
      current = Math.min(current + 1, end);
      setDisplayPoints(current);
      if (current >= end) clearInterval(timer);
    }, 40);
    return () => clearInterval(timer);
  }, [kid.points]);

  const moveTask = (taskId, from, to) => {
    const task = (kid[from] || []).find(t => t.id === taskId);
    if (!task) return;
    const pointsDelta =
      (to === "completed" && from === "awaiting") ? (task.points || 0) :
      (to === "due" && from === "completed") ? -(task.points || 0) :
      0;
    if (to === "completed" && from === "awaiting") {
      setCelebratePoints(task.points || 0);
      setCelebrating(true);
      setTimeout(() => setCelebrating(false), 2000);
    }
    updateTaskStatus(taskId, to);
    if (to === "completed") trackEvent("task_approved", { points: task?.points || 0 });
    if (pointsDelta !== 0 && family?.id && kid?.id) {
      const updates = { points: (kid.points || 0) + pointsDelta };
      // Bump lifetime totals on real approval (awaiting → completed). Undo
      // (completed → due) intentionally does NOT decrement — the lifetime
      // counter is cumulative-positive history, not current-balance arithmetic.
      if (to === "completed" && from === "awaiting") {
        updates.lifetimePointsEarned = (kid.lifetimePointsEarned || 0) + (task.points || 0);
        updates.lifetimeTasksCompleted = (kid.lifetimeTasksCompleted || 0) + 1;
      }
      updateKid(family.id, kid.id, updates);
    }
  };

  return (
    <div className="kid-detail-page" style={{ '--accent': accent.deep, '--accent-light': accent.light }}>
      <Background />
      {celebrating && (
        <div className="celebration-burst" aria-hidden="true">
          {Array.from({length: 20}).map((_, i) => (
            <span key={i} className="confetti-piece" style={{
              left: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 0.5}s`,
              background: ['#ff6b6b','#ffd93d','#6bcb77','#4d96ff','#ff6bcb','#fff'][i % 6],
              transform: `rotate(${Math.random() * 360}deg)`,
            }}/>
          ))}
          <div className="celebration-text">🎉 +{celebratePoints} pts!</div>
        </div>
      )}

      {/* Header */}
      <header className="kid-detail-header">
        <div className="kid-detail-name-pill">
          <h1>
            <span className="kid-detail-rank-emoji" aria-hidden="true">{rank.emoji}</span>
            {kid.name}
          </h1>
          <p className="kid-detail-rank-title">{rank.name}</p>
        </div>
        <nav className="kid-detail-nav">
          {["dashboard","rewards","reports","settings"].map(panel => (
            <button
              key={panel}
              className={`kid-nav-btn${activePanel === panel ? " active" : ""}`}
              onClick={() => {
                if (panel === "settings") {
                  setShowSettings(true);
                } else {
                  setActivePanel(panel);
                }
              }}
            >
              {panel.charAt(0).toUpperCase() + panel.slice(1)}
            </button>
          ))}
        </nav>
        <div className="kid-points-counter">
          {String(displayPoints).split('').map((digit, i) => (
            <span key={i} className="kid-points-digit" style={{
              animationDelay: `${i * 0.15}s`,
              color: ['#ff6b6b','#ffd93d','#6bcb77','#4d96ff','#ff6bcb'][i % 5],
            }}>{digit}</span>
          ))}
          <span className="kid-points-label">pts</span>
        </div>
      </header>

      {/* Main content */}
      <section className={"kid-detail-card" + (activePanel === "rewards" ? " kid-detail-card--rewards-cols" : "")}>
        <span className="panel-bubbles" aria-hidden="true"><span/><span/><span/></span>

        {activePanel === "dashboard" && (
          <>
            <div className="kid-detail-card-head">
              <h2>Dashboard</h2>
              {kid.due.length > 0 && (
                <span className="due-badge">{kid.due.length} due tasks</span>
              )}
              <button className="add-task-btn" onClick={() => setShowAddTask(true)}>+ Add Task</button>
            </div>

            <div className="task-columns">
              {/* Due */}
              <section className="task-lane">
                <span className="tile-bubbles" aria-hidden="true"><span/><span/><span/><span/><span/></span>
                <span className="lane-shimmer" aria-hidden="true"/>
                <h3>Due</h3>
                <div className="task-stack">
                  {kid.due.length === 0 && <p className="empty-msg">Nothing due right now.</p>}
                  {kid.due.map(task => (
                    <article key={task.id} className="task-card" style={{ position: "relative" }}>
                      <button className="task-delete-btn" aria-label={`Delete ${task.title}`} onClick={() => handleDelete(task)}>×</button>
                      <div className="task-info">
                        <h4>{task.title}</h4>
                        <p className="task-meta">{task.meta}</p>
                        <p className="task-meta">{task.points} points</p>
                      </div>
                      <button className="task-done-btn" onClick={() => moveTask(task.id, "due", "awaiting")}>Done</button>
                    </article>
                  ))}
                </div>
              </section>

              {/* Awaiting */}
              <section className="task-lane">
                <span className="tile-bubbles" aria-hidden="true"><span/><span/><span/><span/><span/></span>
                <span className="lane-shimmer" aria-hidden="true"/>
                <h3>Awaiting approval</h3>
                <div className="task-stack">
                  {kid.awaiting.length === 0 && <div className="empty-state"><span className="empty-icon">⏳</span><p className="empty-msg">Nothing waiting yet</p></div>}
                  {kid.awaiting.map(task => (
                    <article key={task.id} className="task-card" style={{ position: "relative" }}>
                      <button className="task-delete-btn" aria-label={`Delete ${task.title}`} onClick={() => handleDelete(task)}>×</button>
                      <div className="task-info">
                        <h4>{task.title}</h4>
                        <p className="task-meta">{task.meta}</p>
                        <p className="task-meta">{task.points} points</p>
                      </div>
                      <div className="task-actions">
                        <button className="task-undo-btn" onClick={() => moveTask(task.id, "awaiting", "due")}>Undo</button>
                        <button className="task-undo-btn" onClick={() => moveTask(task.id, "awaiting", "completed")}>Approve</button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>

              {/* Completed */}
              <section className="task-lane">
                <span className="tile-bubbles" aria-hidden="true"><span/><span/><span/><span/><span/></span>
                <span className="lane-shimmer" aria-hidden="true"/>
                <h3>Completed</h3>
                <div className="task-stack">
                  {kid.completed.length === 0 && <div className="empty-state"><span className="empty-icon">🌟</span><p className="empty-msg">Nothing completed yet</p></div>}
                  {kid.completed.map(task => (
                    <article key={task.id} className="task-card" style={{ position: "relative" }}>
                      <button className="task-delete-btn" aria-label={`Delete ${task.title}`} onClick={() => handleDelete(task)}>×</button>
                      <div className="task-info">
                        <h4>{task.title}</h4>
                        <p className="task-meta">{task.meta}</p>
                        <p className="task-meta">{task.points} points</p>
                      </div>
                      <button className="task-undo-btn" onClick={() => moveTask(task.id, "completed", "due")}>Undo</button>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}


        {activePanel === "rewards" && (() => {
          const claims = kid.claims || [];
          const pending = claims.filter(c => (c.status || "pending") === "pending");
          const fulfilled = claims.filter(c => c.status === "fulfilled");

          const setClaimStatus = (claimedAt, status) => {
            if (!family?.id || !kid?.id) return;
            const next = claims.map(c => c.claimedAt === claimedAt ? { ...c, status } : c);
            updateKid(family.id, kid.id, { claims: next });
          };
          const removeClaim = (claimedAt) => {
            if (!family?.id || !kid?.id) return;
            if (!window.confirm("Remove this claim from the record?")) return;
            const next = claims.filter(c => c.claimedAt !== claimedAt);
            updateKid(family.id, kid.id, { claims: next });
          };

          const Row = ({ c, action }) => (
            <article key={c.claimedAt} className="task-card" style={{ position: "relative" }}>
              <button className="task-delete-btn" aria-label="Remove claim" onClick={() => removeClaim(c.claimedAt)}>×</button>
              <div className="task-info">
                <h4>{c.emoji} {c.name}</h4>
                <p className="task-meta">{c.cost} points • {new Date(c.claimedAt).toLocaleDateString()}</p>
              </div>
              {action}
            </article>
          );

          return (
            <>
              <div className="kid-detail-card-head">
                <h2>Rewards claimed</h2>
                {pending.length > 0 && <span className="due-badge">{pending.length} to fulfill</span>}
              </div>
              <div className="task-columns">
                <section className="task-lane">
                  <span className="tile-bubbles" aria-hidden="true"><span/><span/><span/><span/><span/></span>
                  <span className="lane-shimmer" aria-hidden="true"/>
                  <h3>Needs follow-through</h3>
                  <div className="task-stack">
                    {pending.length === 0 && <div className="empty-state"><span className="empty-icon">🎁</span><p className="empty-msg">Nothing to fulfill</p></div>}
                    {pending.map(c => (
                      <Row
                        key={c.claimedAt}
                        c={c}
                        action={<button className="task-done-btn" onClick={() => setClaimStatus(c.claimedAt, "fulfilled")}>Mark fulfilled</button>}
                      />
                    ))}
                  </div>
                </section>
                <section className="task-lane">
                  <span className="tile-bubbles" aria-hidden="true"><span/><span/><span/><span/><span/></span>
                  <span className="lane-shimmer" aria-hidden="true"/>
                  <h3>Fulfilled</h3>
                  <div className="task-stack">
                    {fulfilled.length === 0 && <div className="empty-state"><span className="empty-icon">🌟</span><p className="empty-msg">Nothing yet</p></div>}
                    {fulfilled.map(c => (
                      <Row
                        key={c.claimedAt}
                        c={c}
                        action={<button className="task-undo-btn" onClick={() => setClaimStatus(c.claimedAt, "pending")}>Restore</button>}
                      />
                    ))}
                  </div>
                </section>
              </div>
            </>
          );
        })()}

        {activePanel === "reports" && (() => {
          const kidNotifs = kid.notifications || [];
          const kidClaims = kid.claims || [];
          const lifetimeTasksCompleted = kid.lifetimeTasksCompleted || 0;
          const lifetimeEarned = kid.lifetimePointsEarned || 0;
          const lifetimeLost   = kid.lifetimePointsLost   || 0;
          const tasksAwaitingNow = tasks.filter(t => t.kidId === kid.id && t.status === "awaiting").length;
          const tasksDueNow      = tasks.filter(t => t.kidId === kid.id && t.status === "due").length;
          const pendingClaims   = kidClaims.filter(c => (c.status || "pending") === "pending").length;
          const fulfilledClaims = kidClaims.filter(c => c.status === "fulfilled").length;
          const totalClaimedPts = kidClaims.reduce((s, c) => s + (c.cost || 0), 0);

          // Build a unified recent-activity feed from notifications + claims, newest first.
          const feed = [
            ...kidNotifs.map(n => ({
              ts: n.ts,
              kind: n.kind, // "bonus" | "penalty"
              emoji: n.kind === "bonus" ? "🎉" : "😔",
              label: n.reason,
              delta: n.kind === "bonus" ? `+${n.points}` : `−${n.points}`,
              tone: n.kind === "bonus" ? "good" : "bad",
            })),
            ...kidClaims.map(c => ({
              ts: c.claimedAt,
              kind: "claim",
              emoji: c.emoji || "🏆",
              label: `Claimed ${c.name}${c.status === "fulfilled" ? " (fulfilled)" : ""}`,
              delta: `−${c.cost}`,
              tone: "neutral",
            })),
          ].sort((a, b) => b.ts - a.ts).slice(0, 30);

          const fmtTime = (ts) => {
            const d = new Date(ts);
            const today = new Date();
            const sameDay = d.toDateString() === today.toDateString();
            return sameDay
              ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
              : d.toLocaleDateString([], { month: "short", day: "numeric" });
          };

          const StatTile = ({ emoji, label, value, sub, color }) => (
            <div style={{
              flex: "1 1 140px",
              minWidth: 140,
              padding: "14px 16px",
              borderRadius: 18,
              border: "2px solid rgba(255,255,255,0.85)",
              boxShadow: "rgba(97,74,41,0.18) 0px 8px 24px, rgba(255,255,255,0.5) 0px 2px 0px inset",
              background: "radial-gradient(circle at 100% 0%, rgba(255,255,255,0.65), transparent 28%), linear-gradient(145deg, rgba(255,255,255,0.92), rgba(255,220,190,0.85))",
              fontFamily: "'Baloo 2', cursive",
            }}>
              <div style={{ fontSize: "1.5rem", lineHeight: 1 }}>{emoji}</div>
              <div style={{ fontWeight: 900, fontSize: "1.7rem", color: color || "rgb(47,36,25)", lineHeight: 1.1, marginTop: 4 }}>{value}</div>
              <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "rgba(47,36,25,0.65)", marginTop: 2 }}>{label}</div>
              {sub && <div style={{ fontSize: "0.72rem", fontWeight: 600, color: "rgba(47,36,25,0.55)", marginTop: 2 }}>{sub}</div>}
            </div>
          );

          return (
            <>
              <div className="kid-detail-card-head">
                <h2>Reports</h2>
                <span className="task-meta" style={{ fontSize: "0.85rem", color: "rgba(255,255,255,0.85)" }}>
                  Recent activity & at-a-glance
                </span>
              </div>

              {/* Stat tiles */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 18 }}>
                <StatTile emoji="💎" label="Current points"   value={kid.points || 0} color={accent.deep} />
                <StatTile emoji="✅" label="Tasks completed"   value={lifetimeTasksCompleted} sub={`${tasksAwaitingNow} awaiting · ${tasksDueNow} due`} />
                <StatTile emoji="🏆" label="Rewards claimed"   value={kidClaims.length} sub={pendingClaims > 0 ? `${pendingClaims} to fulfill` : `${fulfilledClaims} fulfilled`} />
                <StatTile emoji="🎉" label="Earned (lifetime)"  value={`+${lifetimeEarned}`} color="#0a907f" sub="tasks + bonuses" />
                <StatTile emoji="😔" label="Lost (lifetime)"    value={`−${lifetimeLost}`}   color="#c22f2f" sub="penalties" />
                <StatTile emoji="💸" label="Spent on rewards"   value={totalClaimedPts} sub="lifetime" />
              </div>

              {/* Recent activity timeline */}
              <h3 style={{ fontFamily: "'Baloo 2', cursive", color: "white", margin: "8px 0 10px", textShadow: "0 2px 6px rgba(0,0,0,0.35)" }}>
                Recent activity
              </h3>
              <div style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                maxHeight: 260,
                overflowY: "auto",
                paddingRight: 4,
              }}>
                {feed.length === 0 && (
                  <div className="empty-state"><span className="empty-icon">📭</span><p className="empty-msg">No activity yet</p></div>
                )}
                {feed.map((f, i) => (
                  <div key={i} className="task-card" style={{ padding: "8px 12px" }}>
                    <span style={{ fontSize: "1.4rem", marginRight: 10 }}>{f.emoji}</span>
                    <div className="task-info" style={{ flex: 1 }}>
                      <h4 style={{ margin: 0, fontSize: "0.95rem" }}>{f.label}</h4>
                      <p className="task-meta" style={{ margin: 0, fontSize: "0.78rem" }}>{fmtTime(f.ts)}</p>
                    </div>
                    <span style={{
                      fontFamily: "'Baloo 2', cursive",
                      fontWeight: 900,
                      fontSize: "1.05rem",
                      color: f.tone === "good" ? "#0a907f" : f.tone === "bad" ? "#c22f2f" : "rgba(47,36,25,0.7)",
                    }}>
                      {f.delta}
                    </span>
                  </div>
                ))}
              </div>

            </>
          );
        })()}

        {activePanel !== "dashboard" && activePanel !== "settings" && activePanel !== "rewards" && activePanel !== "reports" && (
          <div className="panel-placeholder">
            <h2>{activePanel.charAt(0).toUpperCase() + activePanel.slice(1)}</h2>
            <p>Coming soon.</p>
          </div>
        )}
      {showSettings && (
        <SettingsModal onClose={() => setShowSettings(false)} />
      )}
      {showAddTask && (
        <AddTaskModal
          kid={kid}
          accent={accent}
          allKids={kids}
          onAdd={handleAddTask}
          onClose={() => setShowAddTask(false)}
        />
      )}
      </section>
      <button className="kid-back-btn" onClick={() => navigate("/family")}>
        ← Back to family
      </button>
    </div>
  );
}
