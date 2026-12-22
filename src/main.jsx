import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import AppErrorBoundary from './components/AppErrorBoundary.jsx'
import { installGlobalErrorHandlers } from './util/errorReporting.js'

installGlobalErrorHandlers();

// Auto-recover from stale-chunk errors after a production deploy. When Vite
// rotates chunk hashes, users mid-session try to import filenames that no
// longer exist on gh-pages → "Failed to fetch dynamically imported module".
// Reloading pulls the fresh index.html with the new chunk hashes. The
// sessionStorage guard prevents an infinite reload loop if the failure is
// real (network down, function offline, etc).
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  if (sessionStorage.getItem("ch_chunk_reload_done")) return;
  sessionStorage.setItem("ch_chunk_reload_done", "1");
  window.location.reload();
});
window.addEventListener("load", () => {
  // Clear the guard once a fresh load succeeds, so future deploys can
  // trigger the auto-reload again.
  sessionStorage.removeItem("ch_chunk_reload_done");
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)

// Register the service worker only in production builds. In dev, Vite's HMR
// doesn't play well with service-worker caching — easier to skip entirely.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .catch((err) => console.warn("[sw] registration failed:", err.message));
  });
}
