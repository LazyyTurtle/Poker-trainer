// Opens from the saved copy straight away, online or off, and refreshes that copy
// in the background. A new version therefore shows the next time the app is opened.
const CACHE = 'preflop-trainer';
const FILES = ['./', 'analyse.js', 'manifest.webmanifest', 'fonts/rokkitt.woff2', 'fonts/figtree.woff2',
  'icons/icon-180.png?v=2', 'icons/icon-192.png?v=2', 'icons/icon-512.png?v=2'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))));
});

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // The app is a single page, so every page load is served the same saved copy.
  const key = e.request.mode === 'navigate' ? './' : e.request.url;
  const fresh = caches.open(CACHE).then(async c => {
    const res = await fetch(key, { cache: 'no-cache' });
    if (res.ok) await c.put(key, res.clone());
    return res;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.open(CACHE).then(c => c.match(key)).then(hit => hit || fresh));
});
