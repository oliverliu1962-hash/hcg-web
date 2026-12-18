// HCG Web offline support: keeps a copy of the page so the checks work without internet.
// Change VERSION whenever any file changes, so phones pick up the new version.
const VERSION = "hcg-web-0.5.5";
const FILES = ["./", "index.html", "app.js", "core.js", "detect.js", "manifest.webmanifest",
  "health.js", "icon-192.png", "icon-512.png", "apple-touch-icon.png",
  ...["en", "zh", "ja", "ko", "fr", "de", "es", "it", "pt", "nl"].flatMap(l => [`i18n/${l}.js`, `i18n/health_${l}.js`])];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))));
  self.clients.claim();
});
// Network first (always the newest version when online), the saved copy when offline.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, {cache: "no-cache"}).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
