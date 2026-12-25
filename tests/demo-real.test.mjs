// The browser demo's few real numbers: what is taken from the saved file, and what sends the page back to demo data.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { REAL_SYMBOLS, inRange, readDemoFile, demoReal, _reset } from '../src/lib/demo-real.ts';
import { fxTable } from '../scripts/demo-data.mjs';

const NOW = Date.parse('2026-12-25T01:00:00Z');
const TENORS = ['1M', '2M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', '7Y', '10Y', '20Y', '30Y'];
const days = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];
const file = () => ({
  v: 1, built: NOW - 3600_000,
  yields: { dates: [...days], tenors: [...TENORS], grid: days.map((_, i) => TENORS.map((__, j) => 4 + j / 100 + i / 1000)) },
  fx: { dates: ['2026-12-23', '2026-12-24'], EUR: [0.93544, 0.93573], MYR: [4.1739, 4.1645], SGD: [1.301, 1.3002] },
});

test('a good file gives four dated real rates and the curve', () => {
  const r = readDemoFile(file(), NOW);
  assert.deepEqual(Object.keys(r.quotes).sort(), ['EURUSD=X', 'MYR=X', 'SGDMYR=X', '^TNX']);
  for (const q of Object.values(r.quotes)) assert.ok(q.live && q.daily === '2026-12-24' && q.spark.length === 2, q.s);
  assert.equal(r.quotes['MYR=X'].price, 4.1645);
  assert.ok(Math.abs(r.quotes['MYR=X'].pct - (4.1645 / 4.1739 - 1) * 100) < 1e-9);
  assert.ok(Math.abs(r.quotes['EURUSD=X'].price - 1 / 0.93573) < 1e-12, 'dollars for one euro, not the other way round');
  assert.ok(Math.abs(r.quotes['SGDMYR=X'].price - 4.1645 / 1.3002) < 1e-12);
  assert.equal(r.quotes['^TNX'].price, 4.096);
  assert.equal(r.yields.dates.length, 7);
  assert.deepEqual(Object.keys(r.history).sort(), [...REAL_SYMBOLS].sort());
  for (const [s, p] of Object.entries(r.history)) assert.equal(p.at(-1).value, r.quotes[s].price, `${s}: the chart ends on the price shown`);
  assert.equal(inRange(r.history['^TNX'], '5D').length, 6);
});

test('old numbers are dropped, each source on its own', () => {
  const f = file();
  f.fx.dates = ['2026-12-10', '2026-12-11'];
  assert.deepEqual(Object.keys(readDemoFile(f, NOW).quotes), ['^TNX']);
  assert.equal(readDemoFile(file(), NOW + 9 * 86400_000), null, 'the daily job stopped: back to demo data');
});

test('a broken file never reaches the screen', () => {
  const bad = [null, 'hello', {}, { v: 2, built: NOW }, { v: 1, built: 'x' }, { v: 1, built: NOW }];
  for (const b of bad) assert.equal(readDemoFile(b, NOW), null);
  const f = file();
  f.fx.MYR = [4.17, null];
  f.yields.grid.pop();
  const r = readDemoFile(f, NOW);
  assert.deepEqual(Object.keys(r.quotes), ['EURUSD=X'], 'only the pair whose numbers are whole');
  assert.equal(r.yields, undefined);
});

test('fxTable drops weekends and days that miss a currency', () => {
  const day = (date, o) => Object.entries(o).map(([quote, rate]) => ({ date, base: 'USD', quote, rate }));
  const t = fxTable([...day('2026-12-24', { EUR: 0.93573, MYR: 4.1645, SGD: 1.3002 }), ...day('2026-12-18', { EUR: 0.93367, MYR: 4.1811, SGD: 1.3018 }),
    ...day('2026-12-19', { EUR: 0.93369, MYR: 4.1817, SGD: 1.3016 }), ...day('2026-12-25', { EUR: 0.9357 })]);
  assert.deepEqual(t, { dates: ['2026-12-18', '2026-12-24'], EUR: [0.93367, 0.93573], MYR: [4.1811, 4.1645], SGD: [1.3018, 1.3002] });
});

const realFetch = globalThis.fetch;
beforeEach(_reset);
afterEach(() => { globalThis.fetch = realFetch; });
test('a file that cannot be read means demo data, not an error', async () => {
  for (const f of [async () => { throw new Error('offline'); }, async () => new Response('nope', { status: 404 }), async () => new Response('<html>')]) {
    _reset(); globalThis.fetch = f;
    assert.equal(await demoReal(), null);
  }
});
test('the file is asked for once, however many parts of the page want it', async () => {
  let n = 0;
  const f = file(), today = Date.now();
  const d = (back) => new Date(today - back * 86400_000).toISOString().slice(0, 10);
  f.built = today; f.fx.dates = [d(1), d(0)]; f.yields.dates = f.yields.dates.map((_, i) => d(6 - i));
  globalThis.fetch = async () => { n++; return Response.json(f); };
  const [a, b] = await Promise.all([demoReal(), demoReal()]);
  await demoReal();
  assert.equal(n, 1);
  assert.equal(Object.keys(a.quotes).length, 4);
  assert.deepEqual(a, b);
});
