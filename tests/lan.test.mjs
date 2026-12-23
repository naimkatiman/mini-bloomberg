// Phone over Wi-Fi: off by default, only a secret link gets in, and the phone can only read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initLan, lanAddresses, lanGate, lanStatus, setLan, _lanKey } from '../server/lan.mjs';

const req = (method = 'GET', cookie = '') => ({ method, headers: cookie ? { cookie } : {} });
const url = (q = '') => new URL(`http://lan/${q}`);

test('only private addresses a phone on the same Wi-Fi can reach', () => {
  const ifaces = { lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true }], wlan0: [{ address: '192.168.1.20', family: 'IPv4' }, { address: 'fe80::1', family: 'IPv6' }], tun0: [{ address: '100.64.0.2', family: 'IPv4' }], eth0: [{ address: '10.0.0.5', family: 4 }, { address: '172.20.1.1', family: 'IPv4' }, { address: '172.40.1.1', family: 'IPv4' }] };
  assert.deepEqual(lanAddresses(ifaces), ['192.168.1.20', '10.0.0.5', '172.20.1.1']);
});

test('the gate: secret link sets a cookie, wrong or missing secret is refused, writes are refused', () => {
  const key = 'k'.repeat(24);
  assert.equal(lanGate(req(), url(), key).code, 403);
  assert.equal(lanGate(req(), url('?k=nope'), key).code, 403);
  const ok = lanGate(req(), url(`?k=${key}`), key);
  assert.equal(ok.code, 302);
  assert.match(ok.cookie, /HttpOnly; SameSite=Strict/);
  assert.equal(lanGate(req('GET', `mbk=${key}`), url('api/quotes'), key).code, 200);
  assert.equal(lanGate(req('POST', `mbk=${key}`), url('api/sync'), key).code, 405);
  assert.equal(lanGate(req('GET', `mbk=${key}`), url(), '').code, 403, 'no secret yet: nobody gets in');
});

const get = (port, path, cookie) => new Promise((ok, bad) => http.get({ host: '127.0.0.1', port, path, agent: false, headers: cookie ? { cookie } : {} }, (r) => { r.resume(); r.on('end', () => ok(r)); }).on('error', bad));

test('end to end: off at first, on with a link, a new link locks old phones out, off closes it', async () => {
  const seen = [];
  const port = 20000 + Math.floor(Math.random() * 20000);
  await initLan(mkdtempSync(join(tmpdir(), 'mb-lan-')), port, (rq, res) => { seen.push(rq.remote); res.end('app'); });
  assert.equal(lanStatus().on, false);
  await assert.rejects(get(port, '/'), 'nothing listens until it is turned on');
  await setLan({ on: true });
  try {
  const key = _lanKey();
  assert.ok(key.length >= 24);
  for (const u of lanStatus().urls) assert.ok(u.endsWith(`/?k=${key}`));
  assert.equal((await get(port, '/')).statusCode, 403);
  const first = await get(port, `/?k=${key}`);
  assert.equal(first.statusCode, 302);
  const cookie = first.headers['set-cookie'][0].split(';')[0];
  assert.equal((await get(port, '/api/quotes', cookie)).statusCode, 200);
  assert.deepEqual(seen, [true], 'the app is told this is the phone copy');
  await setLan({ fresh: true });
  assert.equal((await get(port, '/', cookie)).statusCode, 403, 'old link no longer works');
  } finally { await setLan({ on: false }); }
  await assert.rejects(get(port, '/'));
});
