// Demo data: deterministic, plausible, and always labelled as demo in the UI.
// Used when the local proxy is not running (static build) or a live source fails.
import { gauss, hash, mulberry32 } from '../lib/rng';
import type { CalEvent, Candle, NewsItem, Quote, YieldGrid } from '../lib/types';
import { REF_PX } from './ref-prices';
import { ALL_SECTORS, ALL_STOCKS, FOMC_2027, MACRO as US_MACRO, MY_MACRO, MARKETS, MATURITIES, SECTORS, STOCKS } from './universe';
const MACRO = [...US_MACRO, ...MY_MACRO.filter((m) => !US_MACRO.some((u) => u.s === m.s))];

const DAY = new Date().toISOString().slice(0, 10);
const daySeed = hash(DAY);

function sectorMoves() {
  const r = mulberry32(daySeed ^ 0x51);
  const market = gauss(r) * 0.6 + 0.15;
  const out: Record<string, number> = {};
  for (const s of ALL_SECTORS) out[s.id] = market + gauss(r) * 0.9;
  return out;
}
const SECTOR_MOVE = sectorMoves();
const GROWTH = new Set(['tech', 'comm', 'disc']);

function spark(seed: number, endPct: number, n = 78) {
  const r = mulberry32(seed);
  const pts: number[] = [0];
  for (let i = 1; i < n; i++) pts.push(pts[i - 1] + gauss(r) * 0.18);
  // Bend the walk so it finishes exactly at endPct.
  const drift = (endPct - pts[n - 1]) / (n - 1);
  return pts.map((p, i) => p + drift * i);
}

function makeQuote(s: string, base: number, pctMove: number, extra?: Partial<Quote>): Quote {
  const path = spark(hash(s) ^ daySeed, pctMove);
  const prev = base;
  const series = path.map((p) => prev * (1 + p / 100));
  return { s, prev, price: series[series.length - 1], pct: pctMove, spark: series, ...extra };
}

function stockBase(s: string) {
  if (REF_PX[s]) return REF_PX[s];
  const r = mulberry32(hash(s));
  return 20 + r() * 480;
}

export function demoQuotes(): Record<string, Quote> {
  const out: Record<string, Quote> = {};
  for (const st of ALL_STOCKS) {
    const r = mulberry32(hash(st.s) ^ daySeed);
    const move = SECTOR_MOVE[st.sec] * (0.7 + r() * 0.6) + gauss(r) * 1.1 + (r() < 0.04 ? gauss(r) * 5 : 0);
    const my = st.s.endsWith('.KL');
    out[st.s] = makeQuote(st.s, REF_PX[st.s] ?? (my ? 1 + (hash(st.s) % 2000) / 100 : stockBase(st.s)), +(my ? move * 0.5 : move).toFixed(2), { cap: st.cap, name: st.n, cur: my ? 'MYR' : undefined });
  }
  for (const sec of SECTORS) out[sec.etf] = makeQuote(sec.etf, REF_PX[sec.etf] ?? 40 + (hash(sec.etf) % 200), +SECTOR_MOVE[sec.id].toFixed(2));
  for (const m of MACRO) {
    const r = mulberry32(hash(m.s) ^ daySeed);
    out[m.s] = makeQuote(m.s, REF_PX[m.s] ?? m.base, +(gauss(r) * m.vol * 0.6).toFixed(2), { name: m.label });
  }
  for (const m of MARKETS) {
    const r = mulberry32(hash(m.s) ^ daySeed);
    out[m.s] = makeQuote(m.s, REF_PX[m.s] ?? 1000 + (hash(m.s) % 40000), +(gauss(r) * 0.8).toFixed(2), { name: m.n });
  }
  agreeWithTiles(out);
  return out;
}

/** Size-weighted move of some stocks, the way an index or sector fund moves. */
function capMove(out: Record<string, Quote>, pick: (st: (typeof ALL_STOCKS)[number]) => boolean) {
  let w = 0, v = 0;
  for (const st of ALL_STOCKS) if (pick(st) && out[st.s]) { w += st.cap; v += st.cap * out[st.s].pct; }
  return w ? +(v / w).toFixed(2) : 0;
}

/** Demo indexes and sector funds follow the demo tiles, so the S&P 500 can't be up 1% over a mostly red map. */
export function agreeWithTiles(out: Record<string, Quote>) {
  const set = (s: string, pct: number) => { const q = out[s]; if (q) out[s] = { ...makeQuote(s, q.prev, pct), ...(q.name ? { name: q.name } : {}), ...(q.cur ? { cur: q.cur } : {}) }; };
  const us = (st: { s: string }) => !st.s.endsWith('.KL');
  for (const sec of SECTORS) set(sec.etf, capMove(out, (st) => us(st) && st.sec === sec.id));
  const all = capMove(out, us);
  set('^GSPC', all); set('SPY', all);
  set('QQQ', capMove(out, (st) => us(st) && GROWTH.has(st.sec)));
  set('^KLSE', capMove(out, (st) => !us(st)));
}

/** Small random tick so the demo feels alive. Mutates nothing; returns new objects. */
export function tickDemo(q: Record<string, Quote>, stocksOpen: boolean): Record<string, Quote> {
  const out: Record<string, Quote> = {};
  for (const [k, v] of Object.entries(q)) {
    if (v.live) { out[k] = v; continue; } // a real rate must never drift
    // Weekends and nights: only crypto moves.
    if (!stocksOpen && !k.endsWith('-USD')) { out[k] = v; continue; }
    const vol = k.endsWith('-USD') ? 0.05 : 0.02;
    const price = v.price * (1 + (Math.random() - 0.5) * vol / 50);
    out[k] = { ...v, price, pct: ((price - v.prev) / v.prev) * 100, spark: [...v.spark.slice(1), price] };
  }
  return out;
}

const RANGE_BARS: Record<string, { n: number; step: number; vol: number }> = {
  '1D': { n: 78, step: 300, vol: 0.18 },
  '5D': { n: 130, step: 1800, vol: 0.3 },
  '1M': { n: 22, step: 86400, vol: 1.3 },
  '6M': { n: 126, step: 86400, vol: 1.3 },
  '1Y': { n: 252, step: 86400, vol: 1.3 },
  '5Y': { n: 260, step: 7 * 86400, vol: 2.8 },
};

export function demoCandles(sym: string, range: string, last: number): Candle[] {
  const cfg = RANGE_BARS[range] ?? RANGE_BARS['6M'];
  const r = mulberry32(hash(sym + range) ^ daySeed);
  const now = Math.floor(Date.now() / 1000);
  const closes: number[] = [last];
  for (let i = 1; i < cfg.n; i++) closes.unshift(closes[0] / (1 + (gauss(r) * cfg.vol + 0.02) / 100));
  return closes.map((c, i) => {
    const o = i === 0 ? c * (1 - gauss(r) * cfg.vol / 200) : closes[i - 1];
    const hi = Math.max(o, c) * (1 + Math.abs(gauss(r)) * cfg.vol / 250);
    const lo = Math.min(o, c) * (1 - Math.abs(gauss(r)) * cfg.vol / 250);
    return { time: now - (cfg.n - 1 - i) * cfg.step, open: o, high: hi, low: lo, close: c, volume: Math.round(1e6 * (0.5 + r() * 2)) };
  });
}

export function demoYields(): YieldGrid {
  const r = mulberry32(daySeed ^ 0x77);
  const days = 90;
  const dates: string[] = [];
  const d = new Date();
  while (dates.length < days) {
    if (d.getDay() !== 0 && d.getDay() !== 6) dates.unshift(d.toISOString().slice(0, 10));
    d.setDate(d.getDate() - 1);
  }
  let level = 3.95, slope = 0.55, curve = -0.35;
  const grid = dates.map(() => {
    level += gauss(r) * 0.03; slope += gauss(r) * 0.02; curve += gauss(r) * 0.015;
    return MATURITIES.map((m) => {
      const x = Math.log(1 + m.years) / Math.log(31);
      const hump = Math.exp(-((x - 0.25) ** 2) / 0.03);
      return +(level + slope * (x - 0.35) + curve * hump).toFixed(3);
    });
  });
  return { dates, tenors: MATURITIES.map((m) => m.k), grid };
}

export function demoNews(q: Record<string, Quote>): NewsItem[] {
  const now = Date.now();
  // Skip the names Pulse already shows (top and bottom three) so the wire adds something.
  const byMove = STOCKS.map((s) => q[s.s]).filter(Boolean).sort((a, b) => b.pct - a.pct);
  const shown = new Set([...byMove.slice(0, 3), ...byMove.slice(-3)].map((x) => x.s));
  const movers = byMove.filter((x) => !shown.has(x.s)).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 7);
  const secOf = (s: string) => SECTORS.find((x) => x.id === STOCKS.find((k) => k.s === s)?.sec);
  const items: NewsItem[] = movers.map((m, i) => {
    const sec = secOf(m.s);
    const sp = sec ? q[sec.etf]?.pct ?? 0 : 0;
    const with_ = Math.sign(sp) === Math.sign(m.pct) && Math.abs(sp) > 0.4;
    return {
    id: `demo-${m.s}`,
    title: `${m.name ?? m.s} ${m.pct >= 0 ? '+' : '−'}${Math.abs(m.pct).toFixed(1)}%, ${with_ ? `moving with ${sec!.name} (${sp >= 0 ? '+' : '−'}${Math.abs(sp).toFixed(1)}%)` : `against its sector${sec ? ` (${sec.name} ${sp >= 0 ? '+' : '−'}${Math.abs(sp).toFixed(1)}%)` : ''}`}`,
    src: 'Sample',
    t: now - (i * 7 + 3) * 60_000,
    syms: [m.s],
    tone: m.pct >= 0 ? 'pos' : 'neg',
    kind: 'signal',
    demo: true,
  };
  });
  const sectors = SECTORS.map((s) => ({ s, v: q[s.etf]?.pct ?? 0 })).sort((a, b) => b.v - a.v);
  items.push(
    { id: 'demo-lead', title: `${sectors[0].s.name} leads, ${sectors[sectors.length - 1].s.name} lags`, src: 'Sample', t: now - 11 * 60_000, syms: [sectors[0].s.etf], tone: 'neu', kind: 'macro', demo: true },
  );
  return items.sort((a, b) => b.t - a.t);
}

/** Official dates that are known in advance. Times are 08:30 ET (BLS) and 14:00 ET (FOMC decision). */
export function seedCalendar(): CalEvent[] {
  const et = (date: string, hhmm: string) => {
    // ET is UTC-5 in winter and UTC-4 in summer; good enough for a countdown seed.
    const month = +date.slice(5, 7);
    const off = month >= 3 && month <= 10 ? 4 : 5;
    const [h, m] = hhmm.split(':').map(Number);
    return Date.UTC(+date.slice(0, 4), month - 1, +date.slice(8, 10), h + off, m);
  };
  const ev: CalEvent[] = [];
  FOMC_2027.forEach((d) => ev.push({ id: `fomc-${d}`, t: et(d, '14:00'), title: 'FOMC rate decision', country: 'US', impact: 3, src: 'federalreserve.gov' }));
  const nfp = ['2027-01-08', '2027-02-05', '2027-03-05', '2027-04-02', '2027-05-07', '2027-06-04', '2027-07-02', '2027-08-06', '2027-09-03', '2027-10-08', '2027-11-05', '2027-12-03'];
  nfp.forEach((d) => ev.push({ id: `nfp-${d}`, t: et(d, '08:30'), title: 'Nonfarm payrolls', country: 'US', impact: 3, src: 'bls.gov' }));
  ev.push({ id: 'cpi-2027-01-13', t: et('2027-01-13', '08:30'), title: 'CPI (Dec)', country: 'US', impact: 3, src: 'bls.gov' });
  ev.push({ id: 'ppi-2027-01-14', t: et('2027-01-14', '08:30'), title: 'PPI (Dec)', country: 'US', impact: 2, src: 'bls.gov' });
  return ev.filter((e) => e.t > Date.now() - 6 * 3600_000).sort((a, b) => a.t - b.t);
}
