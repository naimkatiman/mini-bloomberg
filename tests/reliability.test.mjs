// What happens when a data source misbehaves. No network: Yahoo and fetch are replaced with fakes.
import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { sources, _internal } from '../server/sources.mjs';

const { yf, get, parseIcs } = _internal;
const realFetch = globalThis.fetch, realQuote = yf.quote;
const row = (symbol, price, prev = price) => ({ symbol, regularMarketPrice: price, regularMarketPreviousClose: prev });
beforeEach(() => { globalThis.fetch = async () => { throw new Error('offline'); }; });
afterEach(() => { globalThis.fetch = realFetch; yf.quote = realQuote; mock.timers.reset(); });

test('old prices are marked stale when the source fails, never passed off as live', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 22, 15) });
  yf.quote = async (list) => list.map((s) => row(s, 100));
  const fresh = await sources.quotes({ symbols: 'STALE1' });
  assert.equal(fresh.stale, undefined);
  const readAt = Date.now();
  mock.timers.tick(10 * 60_000);
  yf.quote = async () => { throw new Error('429'); };
  const old = await sources.quotes({ symbols: 'STALE1' });
  assert.equal(old.data.STALE1.price, 100);
  assert.equal(old.stale, readAt, 'the answer says when these prices were read');
});

test('a failing source is retried after a pause, not on every request', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 22, 16) });
  yf.quote = async (list) => list.map((s) => row(s, 50));
  await sources.quotes({ symbols: 'BACKOFF1' });
  let calls = 0;
  yf.quote = async () => { calls++; throw new Error('429'); };
  mock.timers.tick(60_000);
  for (let i = 0; i < 5; i++) await sources.quotes({ symbols: 'BACKOFF1' });
  assert.equal(calls, 1);
  mock.timers.tick(60_000);
  yf.quote = async (list) => list.map((s) => row(s, 51));
  const back = await sources.quotes({ symbols: 'BACKOFF1' });
  assert.equal(back.data.BACKOFF1.price, 51);
  assert.equal(back.stale, undefined);
});

test('one bad batch of symbols does not lose the others', async () => {
  const symbols = Array.from({ length: 60 }, (_, i) => `B${i}`);
  yf.quote = async (list) => { if (list.includes('B0')) throw new Error('bad batch'); return list.map((s) => row(s, 10)); };
  const r = await sources.quotes({ symbols: symbols.join(',') });
  assert.equal(Object.keys(r.data).length, 10);
});

test('a batch that fails keeps its last real prices, and says which ones are old', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 22, 18) });
  const symbols = Array.from({ length: 60 }, (_, i) => `P${i}`).join(',');
  yf.quote = async (list) => list.map((s) => row(s, 100));
  await sources.quotes({ symbols });
  const readAt = Date.now();
  mock.timers.tick(5 * 60_000);
  yf.quote = async (list) => { if (list.includes('P0')) throw new Error('429'); return list.map((s) => row(s, 110)); };
  const r = await sources.quotes({ symbols });
  assert.equal(r.data.P0.price, 100);
  assert.equal(r.data.P59.price, 110);
  assert.equal(r.stale, readAt);
  assert.deepEqual([r.fresh.length, r.fresh.includes('P0'), r.fresh.includes('P59')], [10, false, true]);
});

test('asking for a different list during an outage does not turn old prices live again', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 22, 19) });
  yf.quote = async (list) => list.map((s) => row(s, 100));
  await sources.quotes({ symbols: 'LISTA' });
  mock.timers.tick(5 * 60_000);
  yf.quote = async () => { throw new Error('429'); };
  const r = await sources.quotes({ symbols: 'LISTA,LISTB' });
  assert.equal(r.data.LISTA.price, 100);
  assert.ok(r.stale);
  assert.deepEqual(r.fresh, []);
});

test('coin prices are marked old once Binance fails too', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 22, 20) });
  yf.quote = async () => { throw new Error('429'); };
  globalThis.fetch = async () => new Response(JSON.stringify([{ symbol: 'ETHUSDT', lastPrice: '3100', openPrice: '3000' }]));
  assert.equal((await sources.quotes({ symbols: 'ETH-USD,NEVER1' })).stale, undefined);
  const readAt = Date.now();
  globalThis.fetch = async () => { throw new Error('offline'); };
  mock.timers.tick(6 * 3600_000);
  const r = await sources.quotes({ symbols: 'ETH-USD,NEVER1' });
  assert.equal(r.data['ETH-USD'].price, 3_100);
  assert.equal(r.stale, readAt);
});

test('setting the clock back does not freeze prices', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 22, 23) });
  yf.quote = async (list) => list.map((s) => row(s, 100));
  await sources.quotes({ symbols: 'CLOCK1' });
  mock.timers.setTime(Date.UTC(2026, 11, 22, 21));
  yf.quote = async (list) => list.map((s) => row(s, 101));
  assert.equal((await sources.quotes({ symbols: 'CLOCK1' })).data.CLOCK1.price, 101);
});

test('a price that disagrees with the exchange by more than 2% is replaced by the exchange price', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 22, 17) });
  yf.quote = async (list) => list.map((s) => row(s, s === 'BTC-USD' ? 9_000 : 3_000));
  globalThis.fetch = async () => new Response(JSON.stringify([{ symbol: 'BTCUSDT', lastPrice: '90000', openPrice: '89000' }, { symbol: 'ETHUSDT', lastPrice: '3010', openPrice: '3000' }]));
  const r = await sources.quotes({ symbols: 'BTC-USD,ETH-USD' });
  assert.equal(r.data['BTC-USD'].price, 90_000);
  assert.equal(r.data['ETH-USD'].price, 3_000, 'normal differences are left alone');
});

test('coins stay live from Binance while Yahoo is down', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 23, 9) });
  yf.quote = async (list) => list.map((s) => row(s, 90_000));
  await sources.quotes({ symbols: 'BTC-USD,COINTEST' });
  mock.timers.tick(5 * 60_000);
  yf.quote = async () => { throw new Error('429'); };
  globalThis.fetch = async () => new Response(JSON.stringify([{ symbol: 'BTCUSDT', lastPrice: '90500', openPrice: '89000' }]));
  const r = await sources.quotes({ symbols: 'BTC-USD,COINTEST' });
  assert.equal(r.data['BTC-USD'].price, 90_500);
  assert.deepEqual(r.fresh, ['BTC-USD']);
  assert.ok(r.stale, 'the other symbol is still old');
});

test('a response that stops halfway times out instead of hanging', { timeout: 5000 }, async () => {
  globalThis.fetch = realFetch;
  const server = http.createServer((_, res) => { res.writeHead(200); res.write('{"half":'); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  try {
    const url = `http://127.0.0.1:${server.address().port}/`;
    await assert.rejects(Promise.race([get(url, { timeout: 300, type: 'json' }), new Promise((ok) => setTimeout(() => ok('hung'), 2000))]).then((v) => { if (v !== 'hung') return v; assert.fail('still waiting after 2s'); }), (e) => e.code !== 'ERR_ASSERTION');
  } finally { server.closeAllConnections(); server.close(); }
});

test('US release times follow the real clock changes, not whole months', () => {
  const at = (stamp) => new Date(parseIcs(`BEGIN:VEVENT\r\nDTSTART;TZID=America/New_York:${stamp}\r\nSUMMARY:Employment Situation\r\nEND:VEVENT`, 'bls.gov')[0].t).toISOString().slice(0, 16);
  assert.equal(at('20270305T083000'), '2027-03-05T13:30', 'early March is still winter time');
  assert.equal(at('20270402T083000'), '2027-04-02T12:30');
  assert.equal(at('20271105T083000'), '2027-11-05T12:30', 'early November is still summer time');
  assert.equal(at('20271203T083000'), '2027-12-03T13:30');
});

test('phone alerts ignore stale prices and are retried until one is delivered', async () => {
  const { sync, _checkAlerts, _state } = await import('../server/notify.mjs');
  const saved = process.env.NTFY_TOPIC;
  process.env.NTFY_TOPIC = 'test-topic';
  try {
    await sync({ watchlist: ['AAA'], alerts: [{ id: 'r1', s: 'AAA', op: '>', px: 100 }] });
    let sent = 0, up = false;
    globalThis.fetch = async () => { sent++; return new Response('', { status: up ? 200 : 503 }); };
    const feed = (extra) => ({ quotes: async () => ({ data: { AAA: { s: 'AAA', price: 120, pct: 1 } }, ...extra }) });
    await _checkAlerts(feed({ stale: Date.now() - 3600_000 }));
    assert.equal(sent, 0, 'an hour-old price must not set off an alert');
    await _checkAlerts(feed());
    assert.equal(sent, 1);
    assert.equal(_state().fired.r1, undefined, 'delivery failed, so it is not finished');
    up = true;
    await _checkAlerts(feed());
    assert.ok(_state().fired.r1);
    await _checkAlerts(feed());
    assert.equal(sent, 2, 'delivered once');
  } finally { if (saved === undefined) delete process.env.NTFY_TOPIC; else process.env.NTFY_TOPIC = saved; }
});
