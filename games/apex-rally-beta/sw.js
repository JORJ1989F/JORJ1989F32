// Apex Rally Beta: keeps a copy of everything the game loads, so it works offline.
// The program itself (pages, scripts, styles, lists) is asked for from the network first, so an update arrives whole on the
// next start: answering those from the copy could mix old and new files, and a mixed program does not start. The big files
// (pictures, models, fonts, roads) come from the copy when there is one, and are refreshed in the background.
// Each address of the game has a copy of its own, so removing one leaves the others alone.
// Produced by Jack Orville Rose Jr
const CACHE = 'apex-rally-beta-v2-kit8' + new URL('.', self.location.href).pathname, WAIT = 6000;
const code = (p) => /\.(html|js|css|webmanifest)$|\/$/.test(p) || p.endsWith('/index.json');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.endsWith('/offline.json')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE).catch(() => null); if (!c) return fetch(r);
    const key = u.origin + u.pathname, keep = (res) => { if (res && res.ok && res.status === 200) c.put(key, res.clone()).catch(() => {}); return res; }; // the same file whatever its ?v=; a full disk never stops the game
    const net = fetch(r).then(keep).catch(() => null);
    if (code(u.pathname)) { const res = await Promise.race([net, new Promise((ok) => setTimeout(() => ok(null), WAIT))]); if (res && res.ok) return res; return (await c.match(key)) || (await net) || gone(); }
    const hit = await c.match(key); if (hit) { e.waitUntil(net); return hit; }
    return (await net) || gone();
  })());
});
const gone = () => new Response('Offline, and this file has not been downloaded yet.', { status: 503 });
