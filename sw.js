const CACHE = 'hoopcoach-v5';
// Only pre-cache the small app shell on install so SW registration never fails
// on slow mobile connections; large WASM/ONNX/task models are cached on first fetch.
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/app.js',
  './js/dribble.js',
  './js/drills.js',
  './js/demoAnimator.js',
  './js/report.js',
  './js/feedback.js',
  './js/tracker.js',
  './js/dfineDetector.js',
  './js/colorTracker.js',
  './js/audio.js',
  './js/storage.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;

  // Large static models/vendor: cache-first
  if (url.pathname.includes('/models/') || url.pathname.includes('/vendor/')) {
    e.respondWith(
      caches.match(e.request).then((cached) => cached || fetch(e.request).then((resp) => {
        if (resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return resp;
      })),
    );
    return;
  }

  // App shell: network-first so updates arrive immediately, with offline cache fallback
  e.respondWith(
    fetch(e.request)
      .then((resp) => {
        if (resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return resp;
      })
      .catch(() => caches.match(e.request)),
  );
});
