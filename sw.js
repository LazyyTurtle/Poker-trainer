// Keeps the whole app on the phone. A new version downloads in the background and starts the next time the app opens.
const VERSION = '1f7e6b21cd', PREFIX = 'gto-trainer-', OLD = 'preflop-trainer', FILES = ["./", "app.js", "data/flop-6c6d2s.json", "data/flop-7h5s4s.json", "data/flop-8h8d3s.json", "data/flop-8s7c5h.json", "data/flop-9c8c4d.json", "data/flop-9h6h3h.json", "data/flop-9s5d2h.json", "data/flop-AcTc7c.json", "data/flop-Ad9h4h.json", "data/flop-AhKd6c.json", "data/flop-As7d2c.json", "data/flop-AsAd8h.json", "data/flop-Jd7d4s.json", "data/flop-JhTs5d.json", "data/flop-Js8d3c.json", "data/flop-Kc9c4d.json", "data/flop-KcKh5d.json", "data/flop-Kd7d2d.json", "data/flop-Kh8d3s.json", "data/flop-KsQd5h.json", "data/flop-QdJc4s.json", "data/flop-Qh8h3c.json", "data/flop-Qs7h2d.json", "data/flop-Tc6h2s.json", "data/flop-Th9d6h.json", "data/flops.json", "data/preflop.json", "fonts/barlow-500.woff2", "fonts/barlow-600.woff2", "fonts/barlow-700.woff2", "hands.js", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "logic.js", "manifest.webmanifest", "pwa.js", "style.css"];
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const first = !self.registration.active || (await caches.has(OLD)); // also take over from the earlier Preflop trainer at once
  const c = await caches.open(PREFIX + VERSION);
  await c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })));
  if (first) await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== PREFIX + VERSION) await caches.delete(k);
  const replaced = await caches.delete(OLD);
  await self.clients.claim();
  if (replaced) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('message', (e) => { if (e.data === 'go') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const key = e.request.mode === 'navigate' ? './' : e.request.url;
  e.respondWith(caches.open(PREFIX + VERSION).then((c) => c.match(key)).then((hit) => hit || fetch(e.request)));
});
