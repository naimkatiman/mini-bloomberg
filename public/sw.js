// Mini Bloomberg service worker: the app opens offline, and data panels fall back to the last
// copy you saw, clearly marked as saved. Nothing leaves your machine.
const SHELL = 'mb-shell-v2', API = 'mb-api-v2';
// Your own settings and holdings are never kept in the cache: a phone that loses access must not keep a copy.
const NO_KEEP = /\/api\/(mine|lan|sync|push-)/;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', './index.html']))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && k !== API).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/api/')) { e.respondWith(NO_KEEP.test(url.pathname) ? fetch(req) : apiFirst(req)); return; }
  if (req.mode === 'navigate') { e.respondWith(pageFirst(req)); return; }
  e.respondWith(caches.open(SHELL).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' });
    const net = fetch(req).then((r) => { if (r.ok && r.type === 'basic') c.put(req, r.clone()); return r; }).catch(() => hit || (req.mode === 'navigate' ? c.match('./index.html') : Response.error()));
    return hit || net;
  }));
});
/** The page itself comes from the server whenever it answers, so a refusal (a phone whose link was replaced) is seen. */
async function pageFirst(req) {
  const c = await caches.open(SHELL);
  try {
    const r = await fetch(req);
    if (r.status === 403) await caches.delete(API);
    if (r.ok && r.type === 'basic') c.put('./index.html', r.clone());
    return r;
  } catch { return (await c.match('./index.html')) || Response.error(); }
}
async function apiFirst(req) {
  const c = await caches.open(API);
  try {
    const r = await fetch(req);
    if (r.status === 403) { await caches.delete(API); return r; }
    if (r.ok) { const body = await r.clone().json().catch(() => null); if (body?.ok) c.put(req, new Response(JSON.stringify({ ...body, savedAt: Date.now() }), { headers: { 'content-type': 'application/json' } })); }
    return r;
  } catch {
    const hit = await c.match(req);
    if (!hit) return new Response(JSON.stringify({ ok: false, error: 'offline' }), { status: 503, headers: { 'content-type': 'application/json' } });
    const body = await hit.json();
    return new Response(JSON.stringify({ ...body, stale: body.stale ?? body.savedAt, fresh: [] }), { headers: { 'content-type': 'application/json' } });
  }
}
