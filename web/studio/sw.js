// Makes the app open at once and work without internet.
// APP: the files of this version, put away together when the version arrives and then served from here, so a slow network cannot hold the app up on stage.
// KEEP: big files that never change under the same name (hand and face models, fonts, recorded sounds). They stay when a new version comes; a changed one gets a new name.
importScripts('js/files.js');
const V = 'v113', APP = 'elpedali-' + V, KEEP = 'elpedali-kalici-1', ROOT = new URL('./', location.href).pathname;
const big = p => p.startsWith('vendor/') || p.startsWith('ses/');
const hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil((async () => {
  const c = await caches.open(APP);
  // only a file that is exactly the one of this version is kept: right after a release the server can still hand out an old one. A missing file simply comes from the network
  await Promise.all(Object.entries(self.FILES).map(async ([f, h]) => { try { const r = await fetch(f, { cache: 'reload' }); if (r.ok && await hex(await r.clone().arrayBuffer()) === h) await c.put(f, r); } catch {} }));
})()); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  const keep = await caches.open(KEEP);
  for (const k of await caches.keys()) { if (k === APP || k === KEEP || !k.startsWith('elpedali-')) continue;
    const c = await caches.open(k); for (const r of await c.keys()) { const u = new URL(r.url); if (u.origin === location.origin && u.pathname.startsWith(ROOT) && big(u.pathname.slice(ROOT.length)) && !await keep.match(r)) { const x = await c.match(r); if (x?.ok) await keep.put(r, x); } } // the models saved by an older version need not be fetched again
    await caches.delete(k); }
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || r.headers.has('range') || r.cache === 'no-store' || r.cache === 'reload') return; // "is there a new version?" always asks the server
  const u = new URL(r.url), same = u.origin === location.origin && u.pathname.startsWith(ROOT), p = same ? u.pathname.slice(ROOT.length) : '';
  if (!same && u.hostname !== 'gleitz.github.io') return; // song pages, lyrics, YouTube: always live
  e.respondWith((async () => {
    if (!same || big(p)) { const c = await caches.open(KEEP), hit = await c.match(r); if (hit) return hit; const n = await fetch(r); if (n.ok) c.put(r, n.clone()); return n; }
    const c = await caches.open(APP), key = p === '' ? 'index.html' : p, hit = !u.search && await c.match(key); if (hit) return hit;
    try { const n = await fetch(r, { cache: 'no-cache' }); if (n.ok && !u.search) { const x = n.clone(), h = self.FILES[key]; (async () => { if (!h || await hex(await x.clone().arrayBuffer()) === h) await c.put(key, x); })().catch(() => {}); } return n; } catch { return (r.mode === 'navigate' && await c.match('index.html')) || Response.error(); }
  })());
});
