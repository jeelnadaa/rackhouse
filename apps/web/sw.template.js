// Keeps Rackhouse playable without a connection. The list and version are filled in by the build.
const VERSION = '__VERSION__', SHELL = `shell-${VERSION}`, STORE = 'pictures-1', FILES = __FILES__;
self.addEventListener('install', (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== SHELL && x !== STORE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/ws') || e.request.headers.has('range')) return;
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).catch(() => caches.match('/'))); return; }
  // Rooms, people and music are kept once they have been used
  const big = /^\/(rooms|mats|people)\//.test(u.pathname); e.respondWith(caches.match(e.request, { ignoreSearch: !big }).then((hit) => hit ?? fetch(e.request).then((r) => { if (big && r.ok && r.status === 200) { const c = r.clone(); caches.open(STORE).then((s) => s.put(e.request, c)); } return r; })));
});
