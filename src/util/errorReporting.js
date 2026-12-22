// =============================================================================
// Lightweight client-side error reporting → existing `logError` Cloud Function.
// Stopgap until Sentry (or similar) is wired. The Cloud Function emails the
// report to Halima via Resend.
// =============================================================================

const LOG_ERROR_URL = "https://us-central1-chores-c605d.cloudfunctions.net/logError";

// Per-session throttling so a runaway error loop doesn't email 1000 times.
const MAX_REPORTS_PER_SESSION = 10;
const DEDUPE_WINDOW_MS = 30_000;

let reportCount = 0;
const recentReports = new Map(); // message-key → last-sent timestamp

function shouldSend(key) {
  if (reportCount >= MAX_REPORTS_PER_SESSION) return false;
  const last = recentReports.get(key);
  if (last && Date.now() - last < DEDUPE_WINDOW_MS) return false;
  recentReports.set(key, Date.now());
  reportCount += 1;
  return true;
}

function familyIdFromSession() {
  try {
    const raw = localStorage.getItem("ch_session");
    if (raw) {
      const s = JSON.parse(raw);
      if (s?.familyId) return s.familyId;
    }
    return localStorage.getItem("ch_device_familyId") || null;
  } catch {
    return null;
  }
}

// Errors that shouldn't page the developer. Chunk-load failures are almost
// always caused by a deploy invalidating a hashed filename mid-session and
// are auto-recovered by the vite:preloadError handler in main.jsx. Filtering
// them here stops the email firehose every time we ship a build.
const SUPPRESS_PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /Loading chunk \d+ failed/i,
  /Importing a module script failed/i,
  /ChunkLoadError/i,
];

export function reportError(message, extra = {}) {
  if (!message) return;
  const messageStr = String(message).slice(0, 1000);
  if (SUPPRESS_PATTERNS.some((rx) => rx.test(messageStr))) return;
  const key = messageStr.split("\n")[0]; // first line as dedupe key
  if (!shouldSend(key)) return;

  const body = {
    message: messageStr,
    source: extra.source || (typeof window !== "undefined" ? window.location.pathname : ""),
    stack: extra.stack || "",
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    familyId: familyIdFromSession(),
    timestamp: new Date().toISOString(),
  };

  // Fire-and-forget. Wrap in try so a failure to report never crashes the app.
  try {
    fetch(LOG_ERROR_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true, // survives page-unload (e.g., navigation during error)
    }).catch(() => {}); // swallow network errors
  } catch {
    // Pass — reporting is best-effort.
  }
}

// Wire global handlers. Call once on app boot.
export function installGlobalErrorHandlers() {
  if (typeof window === "undefined") return;

  window.addEventListener("error", (e) => {
    reportError(e.message || "window.onerror", {
      source: e.filename + ":" + e.lineno + ":" + e.colno,
      stack: e.error?.stack || "",
    });
  });

  window.addEventListener("unhandledrejection", (e) => {
    const reason = e.reason;
    const message = reason instanceof Error ? reason.message : String(reason);
    reportError("Unhandled promise rejection: " + message, {
      stack: reason instanceof Error ? reason.stack : "",
    });
  });
}
