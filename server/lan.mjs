// Open the app on your phone over your home Wi-Fi, with your laptop's watchlist and holdings.
// Off unless you turn it on. A second listener on your local network answers only to a secret link
// (shown as a QR code on the laptop), and only reads: it can't change your watchlist, alerts or push settings.
import http from 'node:http';
import os from 'node:os';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

let file = '', cfg = { on: false, key: '' }, server = null, port = 0, handler = null;
const COOKIE = 'mbk';

/** Private IPv4 addresses of this computer that a phone on the same Wi-Fi can reach, home-router ones first.
 *  Docker, VM bridge and VPN interfaces are left out: a phone can't reach them. */
export function lanAddresses(ifaces = os.networkInterfaces()) {
  const out = [];
  for (const [name, list] of Object.entries(ifaces)) {
    if (/^(docker|br-|veth|virbr|vmnet|vboxnet|tun|tap|utun|wg|zt|tailscale|lo)/i.test(name)) continue;
    for (const a of list || []) {
      if (a.internal || (a.family !== 'IPv4' && a.family !== 4)) continue;
      if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) out.push(a.address);
    }
  }
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
  return out.sort((x, y) => rank(x) - rank(y));
}

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const cookieKey = (req) => (String(req.headers.cookie || '').match(/(?:^|;\s*)mbk=([\w-]+)/) || [])[1] || '';

/** What the Wi-Fi listener allows: GET only, and only with the secret, from the link or its cookie. */
export function lanGate(req, url, key) {
  if (!key) return { code: 403 };
  const given = url.searchParams.get('k');
  if (given) return same(given, key) ? { code: 302, cookie: `${COOKIE}=${key}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax` } : { code: 403 };
  if (!same(cookieKey(req), key)) return { code: 403 };
  if (req.method !== 'GET' && req.method !== 'HEAD') return { code: 405 };
  return { code: 200 };
}

const DENIED = `<!doctype html><meta name="viewport" content="width=device-width"><body style="font:16px system-ui;background:#0b0e14;color:#cfd6e4;padding:28px">
<h3>Mini Bloomberg</h3><p>Scan the code on your computer again to open it here. On the computer: Phone, then Open on this phone.</p>`;

async function start() {
  if (server) return;
  const s = http.createServer((req, res) => {
    let url;
    try { url = new URL(req.url, 'http://lan'); } catch { res.writeHead(400); return res.end(); }
    const g = lanGate(req, url, cfg.key);
    if (g.code === 302) { res.writeHead(302, { 'set-cookie': g.cookie, location: '/', 'cache-control': 'no-store' }); return res.end(); }
    if (g.code !== 200) { res.writeHead(g.code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(DENIED); }
    req.remote = true; // tells the app it is the phone's read-only copy
    return Promise.resolve(handler(req, res, url)).catch(() => { if (!res.headersSent) res.writeHead(500); res.end(); });
  });
  await new Promise((ok, bad) => { s.once('error', bad); s.listen(port, '0.0.0.0', ok); });
  server = s; // only once it really listens, so a failed start never reads as on
}
async function stop() { if (!server) return; const s = server; server = null; await new Promise((ok) => { s.close(ok); s.closeAllConnections(); }); }

/** Call once at startup with the app's own request handler and the port for the Wi-Fi listener. */
export async function initLan(home, lanPort, handle) {
  file = join(home, 'lan.json'); port = lanPort; handler = handle;
  try { cfg = { ...cfg, ...JSON.parse(await readFile(file, 'utf8')) }; } catch { /* first run */ }
  if (cfg.on) await start().catch((e) => { cfg.on = false; console.error(`  Phone over Wi-Fi: could not start on port ${port} (${e.message})`); });
}

export function lanStatus() {
  const on = !!server;
  return { on, port, urls: on ? lanAddresses().map((ip) => `http://${ip}:${port}/?k=${cfg.key}`) : [] };
}

/** Turns the Wi-Fi listener on or off. `fresh` makes a new secret, so old links stop working. */
export async function setLan({ on, fresh } = {}) {
  const next = on === undefined ? cfg.on : !!on;
  // A new secret on New link, and on Turn off, so phones that scanned before are locked out. It's checked on every request.
  if (fresh || !cfg.key || (cfg.on && !next)) cfg.key = randomBytes(18).toString('base64url');
  cfg.on = next;
  if (cfg.on) { try { await start(); } catch (e) { cfg.on = false; await save(); throw e; } } else await stop();
  await save();
  return lanStatus();
}
async function save() {
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, JSON.stringify(cfg), { mode: 0o600 });
}
export const _lanKey = () => cfg.key; // for tests
