const CACHE_NAME = 'steadpage-offline-v5';
const ASSETS = [
  '/',
  '/index.html',
  '/assets/css/styles.css',
  '/assets/css/accessibility.css',
  '/assets/images/icon.svg',
  '/assets/images/icon-192.png',
  '/assets/images/apple-touch-icon.png',
  '/manifest.webmanifest',
  '/app/',
  '/app/index.html',
  '/app/planner.css',
  '/app/planner.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('/app/')))
  );
});
