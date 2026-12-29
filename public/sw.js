// Offline support. Network first, so a reload always gets the newest build when online; the cache is only
// the fallback when there is no connection. The whole game is one HTML file, so there is little to cache.
const CACHE = 'species-shell-v2';
const SHELL = ['./', './manifest.webmanifest', './icon-192.png', './favicon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // The log service and its private reading page are never cached.
  if (url.pathname.startsWith('/api/') || url.pathname === '/logs' || url.pathname === '/logs/') return;
  // 2.8.0: play counts on their way to PostHog are never cached either
  if (url.pathname.startsWith('/m/')) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: true });
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const shell = await caches.match('./');
          if (shell) return shell;
        }
        return Response.error();
      }),
  );
});
