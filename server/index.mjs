#!/usr/bin/env node
// Mini Bloomberg local server: one process, one port.
// - Serves the app (Vite middleware in --dev, ./dist otherwise)
// - Proxies free, no-key data sources with caching and polite rate limits
// Every route answers { ok, src, data } or { ok:false, error }, and the app falls back to demo data.
import './env.mjs'; // first, so every module sees your .env settings
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sources } from './sources.mjs';
import { HOME } from './env.mjs';
import { spawn } from 'node:child_process';
import { briefText, channels, initNotify, mine, send as push, setupPush, startNotify, sync } from './notify.mjs';
import { initLan, lanStatus, setLan } from './lan.mjs';
import { initHeadlines } from './headlines.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DEV = process.argv.includes('--dev');
let PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff': 'font/woff', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4' };

function send(res, code, body, headers = {}) {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

// Writes and pushes come only from this app's own pages, never from another site open in the same browser.
const sameSite = (req) => {
  if (['cross-site', 'same-site'].includes(String(req.headers['sec-fetch-site'] || ''))) return false;
  if (!req.headers.origin) return true;
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; } // "null" and other junk origins
};
const LOOPBACK = /^(127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+)$/;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
/** Your own settings and holdings: only for this computer's own browser, never another device or a rebound domain. */
const PRIVATE = new Set(['mine', 'lan', 'sync', 'push-test', 'push-setup']);
const readBody = (req) => new Promise((ok, bad) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > 200_000) { bad(new Error('too large')); req.destroy(); } }); req.on('end', () => ok(b)); req.on('error', bad); });

async function handleApi(req, res, url) {
  const name = url.pathname.replace(/^\/api\//, '');
  if (req.remote && !Object.hasOwn(sources, name) && name !== 'mine') return send(res, 403, { ok: false, error: 'read-only on the phone' });
  if (req.public && PRIVATE.has(name)) return send(res, 403, { ok: false, error: 'only from this computer' });
  if (name === 'mine') return sameSite(req) ? send(res, 200, { ok: true, src: 'your computer', data: mine() }) : send(res, 403, { ok: false, error: 'forbidden' });
  if (name === 'lan') {
    if (!sameSite(req)) return send(res, 403, { ok: false, error: 'forbidden' });
    if (req.method === 'GET') return send(res, 200, { ok: true, src: 'local', data: lanStatus() });
    if (req.method !== 'POST' || !String(req.headers['content-type']).includes('application/json')) return send(res, 405, { ok: false, error: 'POST json' });
    try { return send(res, 200, { ok: true, src: 'local', data: await setLan(JSON.parse((await readBody(req)) || '{}')) }); } catch (e) { return send(res, 200, { ok: false, error: `Could not open it on your Wi-Fi: ${String(e.message || e).slice(0, 120)}` }); }
  }
  if (name === 'sync' || name === 'push-test' || name === 'push-setup') {
    if (!sameSite(req)) return send(res, 403, { ok: false, error: 'forbidden' });
    try {
      if (name === 'push-setup') {
        if (req.method !== 'POST' || !String(req.headers['content-type']).includes('application/json')) return send(res, 405, { ok: false, error: 'POST json' });
        return send(res, 200, { ok: true, src: 'local', data: await setupPush(JSON.parse((await readBody(req)) || '{}')) });
      }
      if (name === 'sync') {
        if (req.method !== 'POST' || !String(req.headers['content-type']).includes('application/json')) return send(res, 405, { ok: false, error: 'POST json' });
        return send(res, 200, { ok: true, src: 'local', data: await sync(JSON.parse(await readBody(req))) });
      }
      if (!channels().length) return send(res, 200, { ok: false, error: 'no push channel set' });
      const body = await briefText(sources).catch(() => 'Phone alerts work. Prices could not be loaded just now, so the real brief will show them.');
      const n = await push('Mini Bloomberg test', body);
      return send(res, 200, { ok: n > 0, src: 'local', data: { sent: n }, error: n ? undefined : 'push failed' });
    } catch (err) { return send(res, 200, { ok: false, error: String(err?.message || err).slice(0, 200) }); }
  }
  const route = Object.hasOwn(sources, name) ? sources[name] : null;
  if (!route) return send(res, 404, { ok: false, error: 'unknown route' });
  try {
    const out = await route(Object.fromEntries(url.searchParams));
    if (name === 'health') out.data = { ...out.data, remote: !!req.remote, lan: lanStatus().on };
    send(res, 200, { ok: true, ...out });
  } catch (err) {
    send(res, 200, { ok: false, error: String(err?.message || err).slice(0, 200) });
  }
}

async function serveStatic(req, res, url) {
  const dist = join(ROOT, 'dist');
  let path;
  try { path = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'bad path', { 'content-type': 'text/plain' }); }
  let p = normalize(join(dist, path));
  if (p !== dist && !p.startsWith(dist + sep)) return send(res, 403, 'forbidden');
  try { if ((await stat(p)).isDirectory()) p = join(p, 'index.html'); } catch { p = join(dist, 'index.html'); }
  try {
    const body = await readFile(p);
    res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream', 'cache-control': p.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    res.end(body);
  } catch {
    send(res, 404, 'Build missing. Run "npm start" (it builds first) or "npm run dev".', { 'content-type': 'text/plain' });
  }
}

let vite;
if (DEV) {
  const { createServer } = await import('vite');
  vite = await createServer({ root: ROOT, server: { middlewareMode: true }, appType: 'spa' });
}

await initNotify(HOME);
await initHeadlines(HOME);
// Keep each watched stock's headlines growing, browser open or not: one stock's feed per minute, round and round.
let turn = 0;
setInterval(() => { const m = mine(); const list = [...new Set([...m.watchlist, ...Object.keys(m.holdings)])]; if (list.length) sources.events({ symbol: list[turn++ % list.length] }).catch(() => {}); }, 60_000).unref();
startNotify(sources);

function handle(req, res, url) {
  if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
  if (vite) return vite.middlewares(req, res);
  return serveStatic(req, res, url);
}
const server = http.createServer((req, res) => {
  // A page on another site can point its own domain at 127.0.0.1 (DNS rebinding). Its Host header then isn't ours: refuse it.
  // Requests from other devices (HOST=0.0.0.0, as in Docker) get market data but never your settings or holdings.
  const fromHere = LOOPBACK.test(req.socket.remoteAddress || '');
  if (fromHere && !LOCAL_HOST.test(String(req.headers.host || ''))) return send(res, 421, { ok: false, error: 'open it at http://localhost' });
  if (!fromHere && !process.env.TRUST_NETWORK) req.public = true;
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { return send(res, 400, { ok: false, error: 'bad request' }); }
  Promise.resolve(handle(req, res, url)).catch((e) => { if (!res.headersSent) send(res, 500, { ok: false, error: 'server error' }); else res.end(); console.error(e); });
});

// If the port is taken (another copy, another app), try the next few instead of failing.
let tries = 0;
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && !process.env.PORT_STRICT && tries++ < 10) { PORT++; setTimeout(() => server.listen(PORT, HOST), 50); return; }
  console.error(`\n  Could not start on port ${PORT}: ${e.message}\n  Try another: PORT=5199 npm start\n`); process.exit(1);
});
server.listen(PORT, HOST);
server.on('listening', async () => {
  await initLan(HOME, Number(process.env.LAN_PORT) || PORT + 1, handle);
  const link = `http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`;
  console.log(`\n  \x1b[38;5;214m▮▮▮ Mini Bloomberg\x1b[0m  ${DEV ? 'dev' : 'ready'} on \x1b[1m${link}\x1b[0m`);
  console.log('  Live data: Yahoo (unofficial), Binance, US Treasury, BLS/BEA, Fed, ECB, CNBC, MarketWatch RSS');
  console.log(`  SEC filings: ${process.env.SEC_USER_AGENT ? 'on' : 'off (set SEC_USER_AGENT="Your Name you@example.com")'}  ·  OpenBB: ${process.env.OPENBB_API_URL ? process.env.OPENBB_API_URL : 'off (optional, set OPENBB_API_URL)'}`);
  if (!/^(127\.|::1|localhost)/.test(HOST)) console.log(`  Listening beyond this computer (HOST=${HOST}): other devices get market data only, not your settings or holdings${process.env.TRUST_NETWORK ? ' (TRUST_NETWORK is set, so they get those too)' : '. Set TRUST_NETWORK=1 if only you can reach it'}.`);
  if (lanStatus().on) console.log(`  On your phone (same Wi-Fi): on, port ${lanStatus().port} · turn off in the app: Phone, then Open on this phone`);
  console.log(`  Phone alerts: ${channels().length ? `on (${channels().join(', ')})${process.env.BRIEF_AT ? ` · brief at ${process.env.BRIEF_AT}` : ''}` : 'off (optional, set NTFY_TOPIC or TELEGRAM_BOT_TOKEN in .env)'}\n`);
  if (process.env.MB_OPEN && process.stdout.isTTY && !process.env.CI) {
    const cmd = process.platform === 'darwin' ? ['open', [link]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', link]] : ['xdg-open', [link]];
    try { spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* no browser to open */ }
  }
});
