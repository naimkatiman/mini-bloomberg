// The browser's side of an outage: what is shown as live, and which prices may set off an alert.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let vite, engine, priceLabel, useStore, answer;
const quote = (s, price) => ({ s, price, prev: price, pct: 0, spark: [price, price] });
before(async () => {
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  globalThis.location = { hash: '' };
  globalThis.fetch = async () => { if (!answer) throw new Error('offline'); return Response.json({ ok: true, src: 'Yahoo', ...answer }); };
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
  engine = (await vite.ssrLoadModule('/src/lib/engine.ts'))._internal;
  ({ useStore } = await vite.ssrLoadModule('/src/store.ts'));
  ({ priceLabel } = await vite.ssrLoadModule('/src/lib/snapshot.ts'));
});
after(() => vite.close());
beforeEach(() => useStore.setState({ quotes: {}, sources: {}, alerts: [], watchlist: [] }));

const S = () => useStore.getState();
const poll = async (a) => { answer = a; const prev = S().quotes; await engine.refreshQuotes(false); engine.checkAlerts(prev); };
const alert = (s, op, px) => useStore.setState({ alerts: [{ id: s + op, s, op, px }] });
const fired = () => S().alerts.some((a) => a.fired);
/** Every symbol on the page at one price. */
const all = (price) => Object.fromEntries(Object.keys(S().quotes).map((s) => [s, quote(s, price)]));

test('a stock still on its demo price cannot set off an alert, even while coins are live', async () => {
  await poll({ data: { 'BTC-USD': quote('BTC-USD', 90_000) } });
  const demo = S().quotes.AAPL.price;
  assert.ok(demo > 0 && !S().quotes.AAPL.live);
  alert('AAPL', '>', demo * 0.9);
  await poll({ data: { 'BTC-USD': quote('BTC-USD', 90_000) } });
  assert.equal(fired(), false);
  assert.match(S().sources.quotes.partial, /^1\/\d+ LIVE$/, 'the badge says how many prices are live');
  await poll({ data: { AAPL: quote('AAPL', demo * 0.95) } });
  assert.equal(fired(), true, 'the same alert works on a real price');
});

test('a price missing from the newest answer is kept, marked as saved, and sets off nothing', async () => {
  await poll({ data: { AAPL: quote('AAPL', 100), MSFT: quote('MSFT', 50) } });
  alert('AAPL', '<', 101);
  await poll({ data: { MSFT: quote('MSFT', 51) } });
  assert.deepEqual([S().quotes.AAPL.price, S().quotes.AAPL.saved, S().quotes.MSFT.saved, fired()], [100, true, false, false]);
});

test('coins that are still live set off alerts while the stock source is down', async () => {
  await poll({ data: {} });
  await poll({ data: all(100) });
  assert.equal(S().sources.quotes.partial, undefined);
  alert('BTC-USD', '>', 95_000);
  await poll({ data: { ...all(100), 'BTC-USD': quote('BTC-USD', 96_000) }, stale: Date.now() - 60_000, fresh: ['BTC-USD'] });
  assert.equal(S().sources.quotes.stale, true, 'the page as a whole is on saved prices');
  assert.equal(fired(), true);
});

test('losing the local server freezes the prices and never swaps in demo ones', async () => {
  await poll({ data: { AAPL: quote('AAPL', 100) } });
  alert('AAPL', '<', 101);
  await poll(null);
  assert.deepEqual([S().quotes.AAPL.price, S().quotes.AAPL.saved, S().sources.quotes.stale, fired()], [100, true, true, false]);
  await poll({ data: { AAPL: quote('AAPL', 100) } });
  assert.equal(fired(), true, 'and it works again once the price is live');
});

test('an old yield curve keeps the time it was read', async () => {
  const readAt = Date.now() - 86_400_000, dates = Array.from({ length: 6 }, (_, i) => `2026-12-${10 + i}`);
  answer = { data: { dates, tenors: [], rows: [] }, stale: readAt };
  await engine.refreshYields();
  assert.deepEqual([S().sources.yields.t, S().sources.yields.stale], [readAt, true]);
});

test('an old price does not announce a big move', async () => {
  await poll({ data: {} });
  useStore.setState({ watchlist: ['NVDA'], toasts: [] });
  const jump = { ...quote('NVDA', 106), pct: 6.2 };
  await poll({ data: { ...all(100), NVDA: jump }, stale: Date.now() - 72_000_000, fresh: [] });
  assert.equal(S().toasts.some((t) => /NVDA/.test(t.title)), false);
});

test('the shared picture says "Live" only for live prices', () => {
  const now = Date.UTC(2026, 11, 23, 4), then = Date.UTC(2026, 11, 22, 4), row = (more) => ({ ...quote('X', 1), live: true, t: now, ...more });
  const label = (rows, open = true) => priceLabel(rows, open, 'Close 22 Dec', now), ten = Array(10).fill(row()), old = row({ saved: true, t: then });
  assert.match(label(ten).text, /^Live · Wed,? 23 Dec/);
  assert.equal(label(ten, false).text, 'Close 22 Dec');
  assert.match(label([...ten.slice(1), old]).text, /^Live · .* · 1 older price$/);
  for (const open of [true, false]) {
    assert.match(label(Array(10).fill(old), open).text, /^Prices from Tue,? 22 Dec.*\d$/, 'every price is old');
    assert.match(label([...ten.slice(5), ...Array(5).fill(old)], open).text, /^Prices from Tue,? 22 Dec.* or later$/);
  }
  assert.match(label(Array(10).fill(row({ t: then }))).text, /^Prices from/, 'the computer slept since the last answer');
  assert.deepEqual([label([...ten.slice(4), ...Array(4).fill(quote('X', 1))]).demo, label([...ten.slice(4), undefined]).text.endsWith('1 missing')], [false, true]);
  assert.equal(label([...ten.slice(6), ...Array(6).fill(quote('X', 1))]).demo, true, 'mostly demo prices');
});

/** A real component drawn with this state (a server render reads the store's first state). */
const draw = async (file, name, state) => {
  const C = (await vite.ssrLoadModule(file))[name], first = useStore.getInitialState(), before = { ...first };
  try { Object.assign(first, state); return renderToStaticMarkup(createElement(C)); } finally { Object.assign(first, before); }
};
const live = (s, more) => ({ ...quote(s, 100), live: true, t: Date.now(), ...more });

test('the world view says how many of its prices are demo or old', async () => {
  const { MARKETS } = await vite.ssrLoadModule('/src/data/universe.ts');
  assert.equal(MARKETS.length, 20);
  const html = (f) => draw('/src/components/StagePanel.tsx', 'WorldSummary', { quotes: Object.fromEntries(MARKETS.map((m, i) => [m.s, f(m.s, i)])), sources: { quotes: { live: true } } });
  const status = async (f) => { const h = await html(f); assert.doesNotMatch(h, /demo-band/); return h.match(/class="status">([^<]*)</)[1]; };
  assert.equal(await status((s) => live(s)), 'Last moves, delayed');
  assert.equal(await status((s, i) => (i < 11 ? live(s) : quote(s, 100))), 'Last moves, delayed · 9 on demo prices');
  assert.equal(await status((s, i) => (i ? live(s) : live(s, { saved: true, t: Date.now() - 3_600_000 }))), 'Last moves, delayed · 1 older price');
  const mostlyDemo = await html((s, i) => (i < 9 ? live(s) : quote(s, 100)));
  assert.match(mostlyDemo, /class="demo-band"><b>Demo prices<\/b><span>Made up, not real</);
  assert.doesNotMatch(mostlyDemo, /class="status/, 'the band stands alone, with no line calling them moves or live');
});

test('the quote card says Low and High only when it has the prices of the day', async () => {
  const words = async (spark) => (await draw('/src/components/SymbolCard.tsx', 'SymbolCard', { symbol: 'NVDA', quotes: { NVDA: live('NVDA', { prev: 98, spark }) } })).split('class="range-bar"')[1].replace(/^[^>]*>/, '').split('<dl')[0].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.equal(await words([98, 100]), 'Prev close 98.00 Last 100.00');
  assert.equal(await words([98, 97, 101, 99, 100]), 'Low 97.00 High 101.00');
});

test('a map whose own prices are all old is not live, even while other lists are', async () => {
  await poll({ data: {} });
  await poll({ data: all(100) });
  const names = Object.keys(S().quotes), malaysian = names.filter((s) => s.endsWith('.KL')), since = Date.now() - 10_800_000;
  await poll({ data: all(100), stale: since, fresh: names.filter((s) => !s.endsWith('.KL')) });
  assert.equal(S().sources.quotes.stale, undefined, 'the page as a whole is live');
  assert.ok(malaysian.length > 20);
  assert.match(priceLabel(malaysian.map((s) => S().quotes[s]), true, '').text, /^Prices from/);
});

test('the browser demo puts real daily rates over demo prices, never moves them, and drops them when they get old', async () => {
  const realFetch = globalThis.fetch, now = Date.now();
  const d = (back) => new Date(now - back * 86400_000).toISOString().slice(0, 10);
  const { _reset } = await vite.ssrLoadModule('/src/lib/demo-real.ts');
  const { tickDemo } = await vite.ssrLoadModule('/src/data/demo.ts');
  const file = { v: 1, built: now, fx: { dates: [d(1), d(0)], EUR: [0.93, 0.94], MYR: [4.17, 4.16], SGD: [1.3, 1.3] } };
  try {
    _reset(); globalThis.fetch = async () => Response.json(file);
    await engine.demoPrices();
    assert.deepEqual([S().quotes['MYR=X'].price, S().sources.quotes.live, S().sources.quotes.real], [4.16, false, 3]);
    assert.ok(S().quotes.AAPL.price > 0 && !S().quotes.AAPL.live);
    assert.equal(tickDemo(S().quotes, true)['MYR=X'], S().quotes['MYR=X'], 'the demo ticker leaves a real rate alone');
    const bar = await draw('/src/components/TopBar.tsx', 'TopBar', { quotes: S().quotes, sources: S().sources });
    const mark = (label) => bar.match(new RegExp(`quote-label">${label}<span class="tag (\\w+)"`))?.[1];
    assert.deepEqual([mark('SPY'), mark('Bitcoin'), mark('US 10Y'), mark('USD/MYR'), mark('EUR/USD')], ['demo', 'demo', 'demo', 'daily', 'daily'], 'each price says which it is');
    assert.match(bar, /MOSTLY DEMO/);
    _reset(); file.fx.dates = [d(20), d(19)];
    await engine.demoPrices();
    assert.ok(!S().quotes['MYR=X'].live && !S().quotes['MYR=X'].daily, 'an old rate goes back to a demo price');
    assert.equal(S().sources.quotes.real, undefined);
  } finally { globalThis.fetch = realFetch; _reset(); }
});
