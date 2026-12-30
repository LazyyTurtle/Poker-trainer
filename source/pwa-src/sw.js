// Keeps the whole app on the phone. A new version downloads in the background and starts the next time the app opens.
const VERSION = '__VERSION__', PREFIX = 'gto-trainer-', OLD = 'preflop-trainer', FILES = __FILES__;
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
