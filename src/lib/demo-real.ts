// Real numbers for the browser demo. A static page has no server, so a daily job (.github/workflows/demo-data.yml)
// saves the few series whose terms allow a public page: the US Treasury curve and daily exchange rates.
// Everything else on the demo stays demo data, and each price says which it is.
import type { Quote, Range, YieldGrid } from './types';

export type DemoFile = { v: 1; built: number; yields?: YieldGrid; fx?: { dates: string[]; EUR: number[]; MYR: number[]; SGD: number[] } }; // fx: units of each currency for 1 US dollar
export type DemoReal = { built: number; quotes: Record<string, Quote>; history: Record<string, Point[]>; yields?: YieldGrid };
export type Point = { time: number; value: number }; // one rate a day, at midnight UTC
/** The symbols the saved file can hold. */
export const REAL_SYMBOLS = ['^TNX', 'EURUSD=X', 'MYR=X', 'SGDMYR=X'];

const MAX_AGE = 7 * 86400_000; // older than this and the page goes back to demo numbers, rather than show an old rate as today's
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const recent = (day: string | undefined, now: number) => !!day && DAY.test(day) && Math.abs(now - Date.parse(day)) < MAX_AGE;
const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

const series = (dates: string[], g: (i: number) => unknown): Point[] => dates.flatMap((d, i) => { const value = g(i); return DAY.test(d) && ok(value) ? [{ time: Date.parse(d) / 1000, value }] : []; });
const BARS: Record<Range, number> = { '1D': 6, '5D': 6, '1M': 23, '6M': 131, '1Y': 262, '5Y': 1310 };
/** The part of a daily series that a chart range shows; never fewer than six days, since there is nothing inside one. */
export const inRange = (p: Point[], range: Range) => p.slice(-BARS[range]);

function quote(s: string, name: string, price: unknown, prev: unknown, daily: string, t: number): Quote | null {
  if (!ok(price) || !ok(prev)) return null;
  // Two points only: these are daily rates, so there is no path through the day to draw.
  return { s, name, price, prev, pct: ((price - prev) / prev) * 100, spark: [prev, price], live: true, daily, t };
}

/** Checks the saved file and turns it into quotes and a curve. Whatever is missing, broken or old is left out. */
export function readDemoFile(raw: unknown, now = Date.now()): DemoReal | null {
  const f = raw as DemoFile | null;
  if (!f || typeof f !== 'object' || f.v !== 1 || !ok(f.built)) return null;
  const quotes: Record<string, Quote> = {};
  const history: Record<string, Point[]> = {};
  const put = (q: Quote | null, line: Point[]) => { if (q) { quotes[q.s] = q; history[q.s] = line; } };
  let yields: YieldGrid | undefined;
  const y = f.yields, n = y?.dates?.length ?? 0;
  if (y && n > 5 && Array.isArray(y.tenors) && y.grid?.length === n && y.grid.every((r) => Array.isArray(r) && r.length === y.tenors.length) && recent(y.dates[n - 1], now)) {
    yields = y;
    const ten = y.tenors.indexOf('10Y');
    put(quote('^TNX', 'US 10Y', y.grid[n - 1][ten], y.grid[n - 2][ten], y.dates[n - 1], f.built), series(y.dates, (i) => y.grid[i][ten]));
  }
  const x = f.fx, m = x?.dates?.length ?? 0;
  if (x && m > 1 && [x.EUR, x.MYR, x.SGD].every((r) => r?.length === m) && recent(x.dates[m - 1], now)) {
    const day = x.dates[m - 1], add = (s: string, name: string, g: (i: number) => number) => put(quote(s, name, g(m - 1), g(m - 2), day, f.built), series(x.dates, g));
    add('EURUSD=X', 'EUR/USD', (i) => 1 / x.EUR[i]);
    add('MYR=X', 'USD/MYR', (i) => x.MYR[i]);
    add('SGDMYR=X', 'SGD/MYR', (i) => x.MYR[i] / x.SGD[i]);
  }
  return yields || Object.keys(quotes).length ? { built: f.built, quotes, history, yields } : null;
}

const URL_ = import.meta.env?.VITE_DEMO_DATA_URL || 'https://raw.githubusercontent.com/naimkatiman/mini-bloomberg/demo-data/demo.json';
const KEEP = 30 * 60_000, RETRY = 5 * 60_000;
let last: { t: number; raw: unknown; p?: Promise<void> } | null = null;

/** The saved file, asked for at most every 30 minutes. Null when it can't be read: the page then stays on demo data. */
export async function demoReal(): Promise<DemoReal | null> {
  if (!last || (!last.p && Date.now() - last.t > (last.raw ? KEEP : RETRY))) {
    const old = last?.raw ?? null;
    last = { t: Date.now(), raw: old };
    last.p = (async () => {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
      try { const r = await fetch(URL_, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.ok) last!.raw = await r.json(); }
      catch { /* offline, blocked or not JSON */ }
      finally { clearTimeout(timer); last!.p = undefined; }
    })();
  }
  await last.p;
  return readDemoFile(last.raw);
}
/** For the tests. */
export const _reset = () => { last = null; };
