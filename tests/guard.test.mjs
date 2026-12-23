// The real server, started in a child process: malformed requests must not crash it, and another site
// (DNS rebinding, odd origins) must not reach your holdings or switch on the Wi-Fi link.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const PORT = 21000 + Math.floor(Math.random() * 20000);
let child;
before(async () => {
  child = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT: String(PORT), PORT_STRICT: '1', MB_HOME: mkdtempSync(join(tmpdir(), 'mb-guard-')), NO_BACKUP: '1', NTFY_TOPIC: '', TELEGRAM_BOT_TOKEN: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((ok, bad) => { child.stdout.on('data', (d) => String(d).includes('Mini Bloomberg') && ok()); child.once('exit', () => bad(new Error('server exited'))); setTimeout(() => bad(new Error('server did not start')), 15000); });
});
after(() => child?.kill());

/** A raw request, so the test controls every header, including a forged Host. */
const raw = (lines) => new Promise((ok) => { const c = net.connect(PORT, '127.0.0.1', () => c.write(lines.join('\r\n') + '\r\n\r\n')); let d = ''; c.on('data', (b) => { d += b; }); c.on('end', () => ok(d)); c.on('error', () => ok(d)); setTimeout(() => { c.destroy(); ok(d); }, 3000); });
const status = (r) => Number((r.match(/^HTTP\/1\.1 (\d+)/) || [])[1]);
const alive = async () => status(await raw(['GET /api/health HTTP/1.1', `Host: localhost:${PORT}`, 'Connection: close'])) === 200;

test('a rebound domain is refused: no holdings, no Wi-Fi switch, no sync', async () => {
  for (const [m, path, body] of [['GET', '/api/mine'], ['GET', '/api/lan'], ['POST', '/api/lan', '{"on":true}'], ['POST', '/api/sync', '{"watchlist":["X"]}']]) {
    const r = await raw([`${m} ${path} HTTP/1.1`, `Host: evil.example:${PORT}`, `Origin: http://evil.example:${PORT}`, 'Sec-Fetch-Site: same-origin', 'Content-Type: application/json', `Content-Length: ${body ? body.length : 0}`, 'Connection: close', '', body || '']);
    assert.equal(status(r), 421, `${m} ${path}`);
  }
  const own = await raw(['GET /api/lan HTTP/1.1', `Host: localhost:${PORT}`, 'Connection: close']);
  assert.match(own, /"on":false/, 'still off');
});

test('origin "null" is refused, not a crash', async () => {
  const r = await raw(['GET /api/mine HTTP/1.1', `Host: localhost:${PORT}`, 'Origin: null', 'Connection: close']);
  assert.equal(status(r), 403);
  assert.ok(await alive());
});

test('a broken path or request target is answered, not a crash', async () => {
  assert.equal(status(await raw(['GET /%E0%A4%A HTTP/1.1', `Host: localhost:${PORT}`, 'Connection: close'])), 400);
  await raw(['GET http://[x HTTP/1.1', `Host: localhost:${PORT}`, 'Connection: close']);
  assert.ok(await alive());
});

test('prototype names are not routes', async () => {
  for (const n of ['constructor', 'toString', '__proto__']) assert.match(await raw([`GET /api/${n} HTTP/1.1`, `Host: localhost:${PORT}`, 'Connection: close']), /unknown route/, n);
});
