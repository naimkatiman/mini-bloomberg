#!/usr/bin/env node
// Mini Bloomberg local server: one process, one port.
// - Serves the app (Vite middleware in --dev, ./dist otherwise)
// - Proxies free, no-key data sources with caching and polite rate limits
// Every route answers { ok, src, data } or { ok:false, error }, and the app falls back to demo data.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sources } from './sources.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DEV = process.argv.includes('--dev');
const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff': 'font/woff', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4' };

function send(res, code, body, headers = {}) {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

async function handleApi(req, res, url) {
  const name = url.pathname.replace(/^\/api\//, '');
  const route = sources[name];
  if (!route) return send(res, 404, { ok: false, error: 'unknown route' });
  try {
    const out = await route(Object.fromEntries(url.searchParams));
    send(res, 200, { ok: true, ...out });
  } catch (err) {
    send(res, 200, { ok: false, error: String(err?.message || err).slice(0, 200) });
  }
}

async function serveStatic(req, res, url) {
  const dist = join(ROOT, 'dist');
  let p = normalize(join(dist, decodeURIComponent(url.pathname)));
  if (!p.startsWith(dist)) return send(res, 403, 'forbidden');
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
  if (vite) return vite.middlewares(req, res);
  return serveStatic(req, res, url);
});

server.listen(PORT, HOST, () => {
  const link = `http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`;
  console.log(`\n  \x1b[38;5;214m▮▮▮ Mini Bloomberg\x1b[0m  ${DEV ? 'dev' : 'ready'} on \x1b[1m${link}\x1b[0m`);
  console.log('  Live data: Yahoo (unofficial), Binance, US Treasury, BLS/BEA, Fed, ECB, CNBC, MarketWatch RSS');
  console.log(`  SEC filings: ${process.env.SEC_USER_AGENT ? 'on' : 'off (set SEC_USER_AGENT="Your Name you@example.com")'}  ·  OpenBB: ${process.env.OPENBB_API_URL ? process.env.OPENBB_API_URL : 'off (optional, set OPENBB_API_URL)'}\n`);
});
