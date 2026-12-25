// The backup price source: what happens when Yahoo stops answering. No network: Yahoo and fetch are fakes.
import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sources, _internal } from '../server/sources.mjs';
import { cnbcSymbol, fromCnbc, BURSA_CNBC } from '../server/cnbc.mjs';

const { yf } = _internal;
const realFetch = globalThis.fetch, realQuote = yf.quote, realChart = yf.chart;
const row = (symbol, price, prev = price) => ({ symbol, regularMarketPrice: price, regularMarketPreviousClose: prev });
let cnbcCalls = [];
/** A fake CNBC answering every code it's asked about with this price. */
const fakeCnbc = (price, prev = price) => async (url) => {
  if (!String(url).includes('quote.cnbc.com')) throw new Error('offline');
  const codes = decodeURIComponent(new URL(url).searchParams.get('symbols')).split('|');
  cnbcCalls.push(codes);
  const rows = codes.map((symbol) => ({ symbol, code: 0, name: `Co ${symbol}`, last: price.toLocaleString('en-US'), previous_day_closing: String(prev), change: String(price - prev), volume: '1,000' }));
  return { ok: true, status: 200, json: async () => ({ FormattedQuoteResult: { FormattedQuote: rows } }), text: async () => '' };
};
beforeEach(() => { cnbcCalls = []; globalThis.fetch = async () => { throw new Error('offline'); }; });
afterEach(() => { globalThis.fetch = realFetch; yf.quote = realQuote; yf.chart = realChart; mock.timers.reset(); });

test('when Yahoo fails outright, prices come live from CNBC instead of demo or saved ones', async () => {
  yf.quote = async () => { throw new Error('Yahoo 429'); };
  globalThis.fetch = fakeCnbc(1234.5, 1200);
  const r = await sources.quotes({ symbols: 'BKUPA,^GSPC,1155.KL' });
  assert.equal(r.stale, undefined, 'these are fresh prices, not a saved copy');
  assert.equal(r.data.BKUPA.price, 1234.5);
  assert.equal(r.data.BKUPA.via, 'CNBC');
  assert.equal(r.data['1155.KL'].prev, 1200);
  assert.match(r.src, /CNBC/);
  assert.deepEqual(cnbcCalls[0].sort(), ['.SPX', 'BKUPA', 'MAYBANK-MY'].sort());
});

test('only symbols Yahoo missed are asked of CNBC', async () => {
  yf.quote = async (list) => list.filter((s) => s !== 'MISSB').map((s) => row(s, 10));
  globalThis.fetch = fakeCnbc(20);
  const r = await sources.quotes({ symbols: 'HAVEB,MISSB' });
  assert.equal(r.data.HAVEB.price, 10);
  assert.equal(r.data.MISSB.price, 20);
  assert.deepEqual(cnbcCalls, [['MISSB']]);
  assert.match(r.src, /CNBC backup for 1/);
});

test('a backup price far from the last real one is not trusted', async () => {
  yf.quote = async (list) => list.map((s) => row(s, 100));
  await sources.quotes({ symbols: 'SANEC' });
  mock.timers.enable({ apis: ['Date'], now: Date.now() + 10 * 60_000 });
  yf.quote = async () => { throw new Error('down'); };
  globalThis.fetch = fakeCnbc(400); // 4x the last price: a different company with the same code
  const r = await sources.quotes({ symbols: 'SANEC' });
  assert.equal(r.data.SANEC.price, 100, 'keeps the saved real price');
  assert.ok(r.stale, 'and says it is a saved copy');
});

test('the Sources panel hears which upstream failed', async () => {
  yf.quote = async () => { throw new Error('Yahoo 429'); };
  globalThis.fetch = fakeCnbc(5);
  await sources.quotes({ symbols: 'HLTHD' });
  const { data } = await sources.health();
  assert.ok(data.upstream.yahoo.fail && /429/.test(data.upstream.yahoo.err));
  assert.ok(data.upstream.cnbc.ok);
});

test('CNBC codes: indices, futures, FX and US share classes', () => {
  assert.equal(cnbcSymbol('BRK-B'), 'BRK.B');
  assert.equal(cnbcSymbol('^KLSE'), '.KLSE');
  assert.equal(cnbcSymbol('BZ=F'), '@LCO.1');
  assert.equal(cnbcSymbol('CPO=F'), null, 'a different palm oil contract: not a backup for this one');
  assert.equal(cnbcSymbol('MYR=X'), 'MYR=');
  assert.equal(cnbcSymbol('BTC-USD'), null, 'crypto is left to Binance');
  assert.equal(cnbcSymbol('6947.KL'), null, 'CelcomDigi has no CNBC code');
  assert.equal(fromCnbc({ code: 0, last: '5.026%', previous_day_closing: '5.011%' }, '^TNX').price, 5.026);
  assert.equal(fromCnbc({ code: 0, last: '9.96', change: 'UNCH' }, 'X').prev, 9.96);
  assert.equal(fromCnbc({ code: 1 }, 'X'), null);
});

test('every Bursa stock in the app has a CNBC code, except CelcomDigi', () => {
  const ts = readFileSync(new URL('../src/data/universe.ts', import.meta.url), 'utf8');
  const kl = [...new Set(ts.slice(ts.indexOf('const myRaw'), ts.indexOf('export const MY_STOCKS')).match(/\d{4}\.KL/g))];
  assert.equal(kl.length, 39);
  assert.deepEqual(kl.filter((s) => !BURSA_CNBC[s]), ['6947.KL']);
});

test('every route still answers or fails cleanly after the source log was added', async () => {
  yf.chart = async () => { throw new Error('offline'); };
  for (const run of [() => sources.history({ symbol: 'AAPL', range: '6M' }), () => sources.yields()]) {
    await run().catch((e) => assert.ok(!(e instanceof ReferenceError), e.message));
  }
});

test('chart history comes from CNBC when Yahoo fails, with FX gaps filled from the close', async () => {
  yf.chart = async () => { throw new Error('Yahoo 429'); };
  const now = Date.now();
  globalThis.fetch = async (url) => {
    assert.match(String(url), /ts-api\.cnbc\.com\/harmony\/app\/charts\/6M\.json\?symbol=MYR%3D/);
    const bars = [3, 2, 1].map((d) => ({ close: String(4 + d / 100), open: '-9999401.0000', high: '-9999401.0000', low: '-9999401.0000', tradeTimeinMills: String(now - d * 86400_000), volume: '0' }));
    bars.unshift({ close: '9', open: '9', high: '9', low: '9', tradeTimeinMills: String(now - 400 * 86400_000) }); // older than 6 months: dropped
    return { ok: true, status: 200, json: async () => ({ barData: { priceBars: bars } }) };
  };
  const r = await sources.history({ symbol: 'MYR=X', range: '6M' });
  assert.equal(r.src, 'CNBC (backup)');
  assert.equal(r.data.length, 3);
  assert.deepEqual([r.data[0].open, r.data[0].high, r.data[0].low, r.data[0].close], [4.03, 4.03, 4.03, 4.03]);
});

test('an index whose previous close Yahoo has wrong takes CNBC\u2019s, when both agree on the price', async () => {
  yf.quote = async (list) => list.map((s) => row(s, 1547.52, s === '^KLSE' ? 1509.6 : 1547.52));
  globalThis.fetch = async (url) => {
    if (!String(url).includes('quote.cnbc.com')) throw new Error('offline');
    return { ok: true, status: 200, json: async () => ({ FormattedQuoteResult: { FormattedQuote: [{ symbol: '.KLSE', code: 0, last: '1,547.52', previous_day_closing: '1,536.77' }, { symbol: '.FTSE', code: 0, last: '1,547.52', previous_day_closing: '1,547.52' }] } }) };
  };
  const r = await sources.quotes({ symbols: '^KLSE,^FTSE' });
  assert.equal(r.data['^KLSE'].prev, 1536.77);
  assert.equal(r.data['^KLSE'].pct.toFixed(2), '0.70');
  assert.equal(r.data['^KLSE'].prevFrom, 'CNBC');
  assert.equal(r.data['^FTSE'].prevFrom, undefined, 'left alone when both agree');
});
