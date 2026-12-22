import React, { useState } from "react";
import { useFamily } from "../../context/FamilyContext";
import "./ReportsModal.css";
import { ACCENT_PALETTE, lightFor } from "../../util/accentPalette";

const PERIODS = [{id:"today",label:"Today"},{id:"week",label:"This Week"},{id:"month",label:"This Month"}];

// Period start in epoch ms. "today" = local-midnight; week/month = rolling 7/30d.
function periodStartMs(period) {
  const now = new Date();
  if (period === "today") {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  if (period === "week")  return now.getTime() - 7  * 24 * 60 * 60 * 1000;
  if (period === "month") return now.getTime() - 30 * 24 * 60 * 60 * 1000;
  return 0;
}

// Pull a usable timestamp out of a Firestore claim/notification entry. Older
// entries may have been written as numeric ms; newer ones might be Firestore
// Timestamp objects. Default to 0 (= always before period start) so missing
// timestamps don't accidentally fall into the period.
function tsOf(x) {
  if (!x) return 0;
  if (typeof x === "number") return x;
  if (x.seconds) return x.seconds * 1000;
  if (x.toMillis) return x.toMillis();
  return 0;
}

// Compute one kid's per-period stats from real Firestore data.
// Limitations: tasks don't carry a completion timestamp, so the chores list
// shows current status only and task earnings count points from tasks that
// are currently in `status: "completed"`. Bonus/penalty notifications and
// reward claims have timestamps and are filtered properly.
function buildStats(kid, kidTasks, period) {
  const start = periodStartMs(period);
  const now = Date.now();

  const completed = kidTasks.filter(t => t.status === "completed");
  const taskEarned = completed.reduce((s, t) => s + (t.points || 0), 0);

  const notifs = (kid.notifications || []).filter(n => {
    const t = tsOf(n.ts);
    return t >= start && t <= now;
  });
  const bonusPoints   = notifs.filter(n => n.kind === "bonus")  .reduce((s,n) => s + (n.points || 0), 0);
  const penaltyPoints = notifs.filter(n => n.kind === "penalty").reduce((s,n) => s + (n.points || 0), 0);

  const claims = (kid.claims || []).filter(c => {
    const t = tsOf(c.claimedAt);
    return t >= start && t <= now;
  });
  const claimsCost = claims.reduce((s, c) => s + (c.cost || 0), 0);

  return {
    earned: taskEarned + bonusPoints,
    spent:  claimsCost + penaltyPoints,
    chores: kidTasks.map(t => ({
      name: t.title,
      pts:  t.points || 0,
      done: t.status === "completed",
    })),
    rewards: claims.map(c => ({ name: c.name, pts: c.cost || 0 })),
  };
}

export default function ReportsModal({ onClose }) {
  const [period, setPeriod] = useState("week");
  const [selectedKid, setSelectedKid] = useState(null);
  const { kids: realKids, tasks: realTasks } = useFamily();

  // Build per-kid display objects from real data (no mock fallback). If there
  // are no kids yet, render an empty state instead of fake families.
  const kids = (realKids || []).map(rk => {
    const accentDeep  = rk.accentColour || ACCENT_PALETTE[0].deep;
    const accentLight = lightFor(accentDeep);
    const kidTasks    = (realTasks || []).filter(t => t.kidId === rk.id);
    return {
      id: rk.id,
      name: rk.name,
      accent: accentDeep,
      accentLight,
      today: buildStats(rk, kidTasks, "today"),
      week:  buildStats(rk, kidTasks, "week"),
      month: buildStats(rk, kidTasks, "month"),
    };
  });

  const kid = selectedKid ? kids.find(k => k.id === selectedKid) : null;
  const pd = kid ? kid[period] : null;
  const net = pd ? pd.earned - pd.spent : 0;

  return (
    <div className="reports-overlay" onClick={e => { if(e.target===e.currentTarget) onClose(); }}>
      <div className="reports-modal">

        <div className="reports-header">
          <h2 className="reports-title">✨ Reports</h2>
          <button className="reports-close" onClick={onClose} aria-label="Close reports">×</button>
        </div>

        <div className="reports-period-bar">
          {PERIODS.map(p => (
            <button key={p.id} className={`reports-period-btn${period===p.id?" active":""}`} onClick={() => setPeriod(p.id)}>{p.label}</button>
          ))}
        </div>

        {/* Summary view */}
        {!selectedKid && kids.length === 0 && (
          <div className="reports-empty" style={{ padding: "40px 20px" }}>
            <span style={{fontSize:"2.4rem"}}>📊</span>
            <p>No kids yet. Add one in Settings → Edit Profile to start seeing reports.</p>
          </div>
        )}
        {!selectedKid && kids.length > 0 && (
          <div className="reports-summary-grid">
            {kids.map(k => {
              const d = k[period];
              const done = d.chores.filter(c=>c.done).length;
              const total = d.chores.length;
              const pct = total > 0 ? Math.round((done/total)*100) : 0;
              return (
                <button key={k.id} className="reports-kid-card"
                  style={{"--kid-accent":k.accent,"--kid-light":k.accentLight}}
                  onClick={() => setSelectedKid(k.id)}>
                  <div className="reports-kid-card-top">
                    <div className="reports-kid-avatar">{k.name[0]}</div>
                    <span className="reports-kid-name">{k.name}</span>
                    <span className="reports-kid-arrow">›</span>
                  </div>
                  <div className="reports-hero-pts">
                    <span className="reports-hero-num">{d.earned}</span>
                    <span className="reports-hero-label">pts</span>
                  </div>
                  <div className="reports-kid-stats">
                    <div className="reports-stat-pill reports-stat-pill--green">✅ {done}/{total} chores</div>
                    {d.rewards.length > 0
                      ? <div className="reports-stat-pill reports-stat-pill--amber">🎁 {d.rewards.length} redeemed</div>
                      : <div className="reports-stat-pill reports-stat-pill--neutral">🎁 0 redeemed</div>
                    }
                  </div>
                  <div className="reports-progress-track">
                    <div className="reports-progress-fill" style={{width:`${pct}%`}} />
                  </div>
                  <span className="reports-progress-label">{pct}% chores complete</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Drill-down view */}
        {selectedKid && kid && pd && (
          <div className="reports-detail">
            <div className="reports-detail-hero" style={{"--kid-accent":kid.accent,"--kid-light":kid.accentLight}}>
              <div className="reports-detail-hero-bg" />
              <button className="reports-back-btn" onClick={() => setSelectedKid(null)}>‹ Back</button>
              <div className="reports-kid-avatar reports-kid-avatar--lg">{kid.name[0]}</div>
              <div className="reports-detail-hero-info">
                <span className="reports-kid-name" style={{fontSize:"1.2rem"}}>{kid.name}</span>
                <div className="reports-detail-stats-row">
                  <span className="reports-detail-stat reports-detail-stat--green">+{pd.earned} earned</span>
                  <span className="reports-detail-stat--divider">·</span>
                  <span className="reports-detail-stat reports-detail-stat--red">−{pd.spent} spent</span>
                  <span className="reports-detail-stat--divider">·</span>
                  <span className="reports-detail-stat--net" style={{color: net >= 0 ? "rgb(30,120,60)" : "rgb(180,40,40)"}}>
                    {net >= 0 ? `+${net}` : net} net ✦
                  </span>
                </div>
              </div>
            </div>

            <div className="reports-detail-cols">
              <div className="reports-detail-tile">
                <h4 className="reports-tile-title">🧹 Chores</h4>
                {pd.chores.map((c,i) => (
                  <div key={i} className={`reports-chore-row${c.done?" done":" pending"}`}>
                    <span className="reports-chore-badge">{c.done ? "✓" : "…"}</span>
                    <span className="reports-chore-name">{c.name}</span>
                    <span className="reports-chore-pts">{c.done ? `+${c.pts}` : `${c.pts}`} pts</span>
                  </div>
                ))}
              </div>

              <div className="reports-detail-tile">
                <h4 className="reports-tile-title">🎁 Rewards Redeemed</h4>
                {pd.rewards.length === 0
                  ? <div className="reports-empty"><span style={{fontSize:"2rem"}}>🎯</span><p>No rewards redeemed yet</p></div>
                  : <>
                    {pd.rewards.map((r,i) => (
                      <div key={i} className="reports-reward-row">
                        <span className="reports-reward-name">{r.name}</span>
                        <span className="reports-reward-cost">−{r.pts} pts</span>
                      </div>
                    ))}
                    <div className="reports-reward-total">
                      <span className="reports-reward-total-label">Total spent</span>
                      <span className="reports-reward-cost reports-reward-cost--lg">−{pd.spent} pts</span>
                    </div>
                  </>
                }
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
