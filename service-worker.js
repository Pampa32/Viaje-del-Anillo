/* service-worker.js */
const CACHE_NAME = "viaje-anillo-v10";
const ASSETS = [
  "./",
  "./index.html",
  "./map.html",
  "./history.html",
  "./progress.html",
  "./css/base.css",
  "./css/theme.css",
  "./css/components.css",
  "./js/app.js",
  "./js/api.js",
  "./js/render.js",
  "./js/utils.js",
  "./data/hitos.json",
  "./manifest.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.map(k => k !== CACHE_NAME ? caches.delete(k) : null)))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // No cachear llamadas a la API
  if (new URL(req.url).pathname.includes("/api/")) return;
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});
