// Calls every live data source the way the app does and reports what actually works.
// Run it anywhere with internet: `npm run live-check`. CI runs it daily so a broken source shows up fast.
import fs from 'node:fs';
import { sources, _internal } from '../server/sources.mjs';
import { runAsk } from '../server/ask.mjs';
import { cnbcQuotes, cnbcSymbol } from '../server/cnbc.mjs';
import { bigDays, rankHeadlines } from '../src/lib/bigdays.ts';
import { isBait } from '../src/lib/why.ts';
import { dayOf } from '../server/headlines.mjs';
import { MY_STOCKS } from '../src/data/universe.ts';
const MY = MY_STOCKS.map((s) => s.s);
// The backup source must answer, and agree with Yahoo, for every symbol it is meant to cover.
const BACKUP = ['AAPL', 'NVDA', 'BRK-B', 'SPY', 'XLK', '^GSPC', '^VIX', '^KLSE', '^FTSE', 'MYR=X', 'SGDMYR=X', 'EURUSD=X', '^TNX', 'GC=F', 'CL=F', 'BZ=F', 'DX-Y.NYB', ...MY].filter(cnbcSymbol);
async function backupCheck() {
  const [c, y] = await Promise.all([cnbcQuotes(BACKUP, _internal.get), sources.quotes({ symbols: BACKUP.join(',') })]);
  const off = BACKUP.filter((s) => c[s] && y.data[s] && !y.data[s].via && Math.abs(c[s].price / y.data[s].price - 1) > 0.03);
  return { src: 'CNBC', data: c, off, missing: BACKUP.filter((s) => !c[s]) };
}

const checks = [
  ['Quotes: US stocks', () => sources.quotes({ symbols: 'SPY,AAPL,NVDA,MSFT,JPM' }), (r) => Object.keys(r.data).filter((k) => k !== 'BTC-USD' && k !== 'ETH-USD').length >= 4 && !r.src.startsWith('fallback'), (r) => `${['SPY','AAPL','NVDA','MSFT','JPM'].filter((k) => r.data[k]).length} of 5 · SPY ${r.data.SPY?.price ?? '–'}`],
  ['Quotes: FX, rates, futures', () => sources.quotes({ symbols: 'EURUSD=X,MYR=X,SGDMYR=X,^TNX,GC=F,CL=F,BZ=F,CPO=F,^VIX' }), (r) => Object.keys(r.data).length >= 7, (r) => `${['EURUSD=X','MYR=X','SGDMYR=X','^TNX','GC=F','CL=F','BZ=F','CPO=F','^VIX'].filter((k) => r.data[k]).length} of 9`],
  ['Quotes: Bursa Malaysia', () => sources.quotes({ symbols: ['^KLSE', ...MY].join(',') }), (r) => MY.filter((k) => r.data[k]).length >= MY.length - 2, (r) => `${MY.filter((k) => r.data[k]).length} of ${MY.length} stocks · KLCI ${r.data['^KLSE']?.price ?? '–'}`],
  ['Backup prices (CNBC)', backupCheck, (r) => r.missing.length <= 2 && r.off.length <= 2, (r) => `${BACKUP.length - r.missing.length} of ${BACKUP.length}${r.missing.length ? `, missing ${r.missing.join(' ')}` : ''}${r.off.length ? `, differ from Yahoo: ${r.off.join(' ')}` : ', agree with Yahoo'}`],
  ['Switch-over with Yahoo cut off', async () => {
    const real = _internal.yf.quote;
    _internal.yf.quote = async () => { throw new Error('Yahoo cut off for this check'); };
    try { return await sources.quotes({ symbols: 'AMZN,GOOGL,^DJI,1295.KL,5347.KL,MYR=X' }); } finally { _internal.yf.quote = real; }
  }, (r) => ['AMZN', 'GOOGL', '^DJI', '1295.KL', '5347.KL', 'MYR=X'].filter((k) => r.data[k]?.via === 'CNBC').length >= 5 && !r.stale, (r) => `${['AMZN', 'GOOGL', '^DJI', '1295.KL', '5347.KL', 'MYR=X'].filter((k) => r.data[k]?.via === 'CNBC').length} of 6 live from the backup${r.stale ? ', some saved' : ''}`],
  ['Crypto (Binance)', () => sources.quotes({ symbols: 'BTC-USD' }), (r) => !!r.data['BTC-USD'], (r) => `BTC ${Math.round(r.data['BTC-USD']?.price ?? 0)}`],
  ['Sparklines (intraday)', () => sources.quotes({ symbols: 'AAPL', spark: 'AAPL' }), (r) => (r.data.AAPL?.spark?.length ?? 0) > 3, (r) => `${r.data.AAPL?.spark?.length ?? 0} points`],
  ['Chart history', () => sources.history({ symbol: 'NVDA', range: '6M' }), (r) => r.data.length > 100, (r) => `${r.data.length} candles`],
  ['Chart switch-over, Yahoo cut off', async () => {
    const real = _internal.yf.chart;
    _internal.yf.chart = async () => { throw new Error('Yahoo cut off for this check'); };
    try {
      const want = [['MSFT', '6M', 100], ['AAPL', '1D', 20], ['1155.KL', '6M', 100], ['^KLSE', '1Y', 200], ['MYR=X', '1M', 15]]; // CNBC has no intraday bars for Bursa stocks
      const got = await Promise.all(want.map(([symbol, range]) => sources.history({ symbol, range }).then((r) => r.data.length, (e) => e.message.slice(0, 40))));
      return { src: 'CNBC (backup)', rows: want.map(([s, r, min], i) => ({ s: `${s} ${r}`, n: got[i], ok: typeof got[i] === 'number' && got[i] >= min })), err: _internal.upstream['cnbc-chart']?.err };
    } finally { _internal.yf.chart = real; }
  }, (r) => r.rows.every((x) => x.ok), (r) => r.rows.map((x) => `${x.s}: ${x.n}`).join(', ') + (r.err ? ` (backup said: ${r.err})` : '')],
  ['Big days on the chart', async () => {
    const syms = ['NVDA', 'AAPL', 'MSFT', 'TSLA', 'AMZN', 'META', 'AMD', 'NFLX', '1155.KL', '5347.KL'];
    await sources.quotes({ symbols: syms.join(',') }); // names, for matching headlines to companies
    const rows = await Promise.all(syms.map(async (s) => {
      const h = await sources.history({ symbol: s, range: '1M' });
      const big = bigDays(h.data, s);
      const e = await sources.events({ symbol: s, days: big.map((b) => b.day).join(','), check: big.filter((b) => Math.abs(b.pct) >= 8).map((b) => `${b.day}:${b.pct}`).join(',') });
      const checks = big.filter((b) => Math.abs(b.pct) >= 8).map((b) => `${s} ${b.day} ${b.pct.toFixed(1)}% vs CNBC ${e.data.marks[b.day]?.second?.toFixed(1) ?? 'none'}%`);
      const days = e.data.days, mk = e.data.marks;
      const wrong = Object.entries(days).flatMap(([d, list]) => list.filter((x) => dayOf(x.t, s) !== d));
      const saved = Object.values(days).flat().length;
      const ex = big.find((b) => rankHeadlines(days[b.day] ?? [], b.pct, isBait).length);
      return { s, checks, sample: ex && `${s} ${ex.day} ${ex.pct.toFixed(1)}%: ${rankHeadlines(days[ex.day], ex.pct, isBait)[0].title.slice(0, 70)} (${rankHeadlines(days[ex.day], ex.pct, isBait)[0].src})`, marked: big.length, explained: big.filter((b) => rankHeadlines(days[b.day] ?? [], b.pct, isBait).length).length, saved, wrong: wrong.length, days: Object.keys(days).sort(), divs: Object.entries(mk).filter(([, v]) => v.div).map(([d, v]) => `${d} ${v.div}`).slice(-2), earns: Object.entries(mk).filter(([, v]) => v.earn).length };
    }));
    return { src: 'Yahoo per-stock feeds', rows };
  }, (r) => r.rows.every((x) => !x.wrong) && r.rows.reduce((a, x) => a + x.explained, 0) * 2 >= r.rows.reduce((a, x) => a + x.marked, 0), (r) => `${r.rows.reduce((a, x) => a + x.explained, 0)} of ${r.rows.reduce((a, x) => a + x.marked, 0)} marked days have a headline from that day; ${r.rows.reduce((a, x) => a + x.saved, 0)} headlines saved over ${new Set(r.rows.flatMap((x) => x.days)).size} days (${r.rows.map((x) => x.days[0]).filter(Boolean).sort()[0] ?? 'none'} onward); wrong-day: ${r.rows.reduce((a, x) => a + x.wrong, 0)}; per stock ${r.rows.map((x) => `${x.s.replace('.KL', '')} ${x.explained}/${x.marked}`).join(' ')} || big-move checks: ${r.rows.flatMap((x) => x.checks).join('; ') || 'none'} || ex-dividend: ${r.rows.filter((x) => x.divs.length).map((x) => `${x.s} ${x.divs.join(', ')}`).slice(0, 4).join('; ') || 'none found'}; earnings days found for ${r.rows.filter((x) => x.earns).length} of ${r.rows.length} || ${r.rows.map((x) => x.sample).filter(Boolean).slice(0, 10).join(' || ')}`],
  ['News wire', () => sources.news({ symbols: 'AAPL' }), (r) => r.data.length >= 5, (r) => `${r.data.length} headlines from ${[...new Set(r.data.map((x) => x.src))].length} feeds, ${r.data.filter((x) => x.region === 'MY').length} Malaysian`],
  ['Macro calendar', () => sources.calendar(), (r) => r.data.length >= 1 && r.data.some((e) => e.country === 'US' && e.src !== 'federalreserve.gov'), (r) => `${r.missing?.length ? `MISSING ${r.missing.join(', ')} · ` : ''}${r.data.length} events (${r.data.filter((e) => e.country === 'MY').length} Malaysian; next MY: ${r.data.filter((e) => e.country === 'MY' && e.src !== 'bnm.gov.my').slice(0, 2).map((e) => `${e.title} ${new Date(e.t).toISOString().slice(0, 16)}Z`).join(' | ') || 'none'})`],
  ['Yield curve', () => sources.yields(), (r) => r.data.dates.length >= 20, (r) => `${r.data.dates.length} days, latest ${r.data.dates.at(-1)}`],
  // The agent command, run as an agent would: real answers, no demo numbers, exit 0.
  ['Agent command: ask', async () => {
    const [c, y] = await Promise.all([runAsk(['calendar', '--days', '14', '--json']), runAsk(['curve', '--json'])]);
    return { src: 'mini-bloomberg ask', c, y, cal: c.code === 0 ? JSON.parse(c.out) : null, cur: y.code === 0 ? JSON.parse(y.out) : null };
  }, (r) => r.c.code === 0 && r.y.code === 0 && r.cal.synthetic === false && r.cur.synthetic === false && typeof r.cur.spreads_bp['2s10s'] === 'number', (r) => `calendar exit ${r.c.code}: ${r.cal?.summary ?? r.c.out} || curve exit ${r.y.code}: ${r.cur?.summary ?? r.y.out}`],
];

const rows = [];
let failed = 0;
for (const [name, run, pass, info] of checks) {
  const t0 = Date.now();
  try {
    const r = await run();
    const ok = pass(r);
    if (!ok) failed++;
    rows.push([ok ? 'PASS' : 'FAIL', name, info(r), r.src, Date.now() - t0]);
  } catch (e) {
    failed++;
    rows.push(['FAIL', name, String(e.message || e).slice(0, 80), '–', Date.now() - t0]);
  }
}
for (const r of rows) console.log(`${r[0]}  ${r[1].padEnd(28)} ${r[2]}  (${r[3]}, ${r[4]} ms)`);
console.log(`\n${rows.length - failed}/${rows.length} live sources working`);
if (process.env.GITHUB_STEP_SUMMARY) {
  const md = ['| | Source | Result | From | Time |', '|---|---|---|---|---|', ...rows.map((r) => `| ${r[0] === 'PASS' ? '✅' : '❌'} | ${r[1]} | ${r[2]} | ${r[3]} | ${r[4]} ms |`), '', `**${rows.length - failed}/${rows.length} live sources working**`].join('\n');
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
}
fs.writeFileSync('live-check.json', JSON.stringify({ at: new Date().toISOString(), rows }, null, 1));
process.exit(failed ? 1 : 0);
