// Offline cache: app files are fetched fresh when online (cache fallback); CDN files (MediaPipe, model, fonts) are cached on first use.
const V = 'elpedali-v101';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== V) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || r.headers.has('range')) return;
  const u = new URL(r.url), same = u.origin === location.origin;
  if (!same && !/(^|\.)(jsdelivr\.net|googleapis\.com|gstatic\.com|gleitz\.github\.io)$/.test(u.hostname)) return; // song pages / proxies: always live
  e.respondWith((async () => {
    const c = await caches.open(V);
    if (same) { try { const n = await fetch(r, { cache: 'no-cache' }); if (n.ok) c.put(r, n.clone()); return n; } catch { return (await c.match(r)) || (await c.match('./')) || Response.error(); } }
    const hit = await c.match(r); if (hit) return hit;
    const n = await fetch(r); if (n.ok || n.type === 'opaque') c.put(r, n.clone()); return n;
  })());
});
