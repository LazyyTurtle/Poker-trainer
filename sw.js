// Keeps the whole app on the phone. A new version downloads in the background and starts the next time the app opens.
const VERSION = 'a9f2409e1c', PREFIX = 'gto-trainer-', OLD = 'preflop-trainer', FILES = ["./", "app.js", "data/flop-6c6d2s.json", "data/flop-7h5s4s.json", "data/flop-8h8d3s.json", "data/flop-8s7c5h.json", "data/flop-9c8c4d.json", "data/flop-9h6h3h.json", "data/flop-9s5d2h.json", "data/flop-AcTc7c.json", "data/flop-Ad9h4h.json", "data/flop-AhKd6c.json", "data/flop-As7d2c.json", "data/flop-AsAd8h.json", "data/flop-CO-7c7h2s.json", "data/flop-CO-8d6s2c.json", "data/flop-CO-Ac8d3h.json", "data/flop-CO-AhJd5c.json", "data/flop-CO-Jc7h3s.json", "data/flop-CO-Jh5h2h.json", "data/flop-CO-KcTh6s.json", "data/flop-CO-Kd9s4c.json", "data/flop-CO-Qc6s2h.json", "data/flop-CO-Qs9s3d.json", "data/flop-CO-Th8c4d.json", "data/flop-CO-Ts9c5h.json", "data/flop-HJ-8s5s3s.json", "data/flop-HJ-9d8h6d.json", "data/flop-HJ-9h7c3d.json", "data/flop-HJ-AdQs8c.json", "data/flop-HJ-As9h5c.json", "data/flop-HJ-Jd8s6c.json", "data/flop-HJ-Kc6h2d.json", "data/flop-HJ-KhJc3c.json", "data/flop-HJ-QcQd7s.json", "data/flop-HJ-QhTd4s.json", "data/flop-HJ-Tc5d3h.json", "data/flop-HJ-Ts6s2h.json", "data/flop-Jd7d4s.json", "data/flop-JhTs5d.json", "data/flop-Js8d3c.json", "data/flop-Kc9c4d.json", "data/flop-KcKh5d.json", "data/flop-Kd7d2d.json", "data/flop-Kh8d3s.json", "data/flop-KsQd5h.json", "data/flop-QdJc4s.json", "data/flop-Qh8h3c.json", "data/flop-Qs7h2d.json", "data/flop-Tc6h2s.json", "data/flop-Th9d6h.json", "data/flop-UTG-8c4h2s.json", "data/flop-UTG-AcKh9d.json", "data/flop-UTG-Ad7d3c.json", "data/flop-UTG-Ah5s2d.json", "data/flop-UTG-Jc9d7h.json", "data/flop-UTG-JsTc2d.json", "data/flop-UTG-KdQc8s.json", "data/flop-UTG-Kh9h2h.json", "data/flop-UTG-Ks7c4h.json", "data/flop-UTG-Qd8c5s.json", "data/flop-UTG-TdTs6c.json", "data/flop-UTG-Th7d2s.json", "data/flops.json", "data/preflop.json", "data/turn-BTN-6c6d2s.json", "data/turn-BTN-9c8c4d.json", "data/turn-BTN-Ad9h4h.json", "data/turn-BTN-Jd7d4s.json", "data/turn-BTN-KcKh5d.json", "data/turn-BTN-QdJc4s.json", "data/turn-CO-7c7h2s.json", "data/turn-CO-Ac8d3h.json", "data/turn-CO-AhJd5c.json", "data/turn-CO-Qc6s2h.json", "data/turn-CO-Th8c4d.json", "data/turn-CO-Ts9c5h.json", "data/turn-HJ-9d8h6d.json", "data/turn-HJ-AdQs8c.json", "data/turn-HJ-As9h5c.json", "data/turn-HJ-QcQd7s.json", "data/turn-HJ-QhTd4s.json", "data/turn-HJ-Tc5d3h.json", "data/turn-UTG-AcKh9d.json", "data/turn-UTG-Ah5s2d.json", "data/turn-UTG-Jc9d7h.json", "data/turn-UTG-Qd8c5s.json", "data/turn-UTG-TdTs6c.json", "data/turn-UTG-Th7d2s.json", "data/turns.json", "fonts/barlow-500.woff2", "fonts/barlow-600.woff2", "fonts/barlow-700.woff2", "hands.js", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "logic.js", "manifest.webmanifest", "pwa.js", "style.css"];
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
