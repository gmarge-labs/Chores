// ChoreHeroes service worker.
// - Network-first for HTML/JS/CSS so users always get the latest deployed code.
// - Cache-first for everything else (images, fonts, icons) so repeat loads are fast.
// Bump the CACHE_NAME on every release to invalidate stale caches.
const CACHE_NAME = "choreheroes-v2-3";

const SHELL = ["/", "/manifest.webmanifest", "/icons/icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);

  // Only intercept same-origin requests; let cross-origin (Firebase APIs,
  // Stripe, fonts.googleapis.com) hit the network normally.
  if (url.origin !== self.location.origin) return;

  // Page loads (/family, /kid, …): always ask the network first. Caching these
  // would pin people to an old release. Offline, fall back to the app shell.
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match("/")));
    return;
  }

  // Network-first for HTML/JS/CSS — never serve stale code.
  if (
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css") ||
    url.pathname === "/" ||
    url.pathname === ""
  ) {
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          if (r.ok) {
            const clone = r.clone();
            caches.open(CACHE_NAME).then((c) => c.put(e.request, clone));
          }
          return r;
        })
        .catch((err) => {
          console.warn("[sw] network fetch failed, falling back to cache:", url.pathname, err.message);
          return caches.match(e.request);
        })
    );
    return;
  }

  // Cache-first for everything else (images, fonts, icons).
  e.respondWith(
    caches.match(e.request).then(
      (cached) =>
        cached ||
        fetch(e.request)
          .then((r) => {
            if (r.ok) {
              const clone = r.clone(); // copy before the page reads the original
              caches.open(CACHE_NAME).then((c) => c.put(e.request, clone));
            }
            return r;
          })
    )
  );
});
