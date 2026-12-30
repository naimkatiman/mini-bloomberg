import { useEffect, useRef, useState } from 'react';
import { createChart, createSeriesMarkers, CandlestickSeries, HistogramSeries, LineSeries, type IChartApi, type ISeriesApi, type ISeriesMarkersPluginApi, type Time, type UTCTimestamp } from 'lightweight-charts';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { bigDays, type BigDay, type Headline } from '../lib/bigdays';
import { BigDayCard, pctText, type DayMarks, type Heads } from './BigDayCard';
import { useStore } from '../store';
import { api, DEMO_ONLY } from '../lib/api';
import { demoReal, inRange, REAL_SYMBOLS } from '../lib/demo-real';
import { PriceTag } from './PriceTag';
import { demoCandles } from '../data/demo';
import { palette } from '../lib/color';
import { MARKETS, disp } from '../data/universe';
import { isOpen, lastCloseLabel } from '../lib/sessions';
import type { Candle, Range } from '../lib/types';

const RANGES: Range[] = ['1D', '5D', '1M', '6M', '1Y', '5Y'];
const MAIN = '#ffb02e', CMP_COLORS = ['#8ab4f8', '#c9ced6', '#b79cf0'];
const LABEL_W = 54; // room one marker label needs, in px
type Loaded = { c: Candle[]; live: boolean; saved: boolean; daily?: boolean }; // daily: one rate a day, so a line and no candles
const cache = new Map<string, Loaded & { t: number }>();

async function loadCandles(sym: string, range: Range, last: number): Promise<Loaded> {
  if (DEMO_ONLY && REAL_SYMBOLS.includes(sym)) {
    const p = inRange((await demoReal())?.history[sym] ?? [], range);
    if (p.length > 1) return { c: p.map(({ time, value: v }) => ({ time, open: v, high: v, low: v, close: v, volume: 0 })), live: true, saved: false, daily: true };
  }
  const key = `${sym}|${range}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < 60_000) return hit;
  const res = await api<Candle[]>(`history?symbol=${encodeURIComponent(sym)}&range=${range}`);
  if (res && res.data.length > 2) { const out = { c: res.data, live: true, saved: !!res.stale }; cache.set(key, { ...out, t: Date.now() }); return out; }
  return { c: demoCandles(sym, range, last || 100), live: false, saved: false };
}

export function Chart() {
  const symbol = useStore((s) => s.symbol);
  const compare = useStore((s) => s.compare);
  const range = useStore((s) => s.range);
  const cb = useStore((s) => s.colorblind);
  const set = useStore((s) => s.set);
  const last = useStore((s) => s.quotes[s.symbol]?.price ?? 0);
  const realQuotes = useStore((s) => !!s.sources.quotes?.live || !!s.sources.quotes?.real); // when every price is demo the top bar says it for all
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const [live, setLive] = useState<boolean | null>(null);
  const [saved, setSaved] = useState(false);
  const [daily, setDaily] = useState(false);
  const quote = useStore((s) => s.quotes[s.symbol]);
  const [loading, setLoading] = useState(true);
  // Big days: the largest moves in view, and what was published those days.
  const [marks, setMarks] = useState<BigDay[]>([]);
  const [heads, setHeads] = useState<Heads>(null);
  const [dayMarks, setDayMarks] = useState<DayMarks>({});
  const [cur, setCur] = useState<string | undefined>();
  const [hover, setHover] = useState<BigDay | null>(null);
  const [pinned, setPinned] = useState<BigDay | null>(null);
  const [place, setPlace] = useState<{ side: 'left' | 'right'; width: number }>({ side: 'left', width: 300 });
  const marksRef = useRef<BigDay[]>([]);
  marksRef.current = marks;
  const dots = useRef<{ api: ISeriesMarkersPluginApi<Time>; series: ISeriesApi<'Candlestick'>; close: Map<number, number>; pal: { up: string; down: string } } | null>(null);
  const picked = pinned ?? hover;
  const draw = useRef(() => {});
  // Above the bar for a rise, below for a fall. When that spot is taken by a bigger move close by, the other side;
  // when both are taken, or the bigger move's bar would run through the label, the dot stays without one.
  draw.current = () => {
    const c = chart.current, d = dots.current;
    if (!c || !d) return;
    const x = (m: BigDay) => c.timeScale().timeToCoordinate(m.time as UTCTimestamp) ?? -1;
    const put: { m: BigDay; above: boolean }[] = [], text = new Set<BigDay>();
    for (const m of [...marks].sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))) {
      const up = m.pct >= 0, free = [up, !up].find((above) => !put.some((n) => n.above === above && Math.abs(x(n.m) - x(m)) < LABEL_W));
      if (free !== undefined && x(m) > LABEL_W / 2 && !put.some((n) => Math.abs(x(n.m) - x(m)) < LABEL_W * 0.6)) text.add(m);
      put.push({ m, above: free ?? up });
    }
    put.sort((a, b) => a.m.time - b.m.time);
    d.api.setMarkers(put.map(({ m, above }) => ({ time: m.time as UTCTimestamp, position: above ? 'aboveBar' : 'belowBar', shape: 'circle', color: m.pct >= 0 ? d.pal.up : d.pal.down, text: text.has(m) ? pctText(m.pct) : undefined, size: m === picked ? 1.2 : 0.7 } as const)));
  };
  useEffect(() => {
    draw.current();
    // The card sits beside the marked day, on the side with more room, so it never covers it.
    const c = chart.current;
    if (!c || !picked) return;
    const x = c.timeScale().timeToCoordinate(picked.time as UTCTimestamp) ?? 0, left = x, right = (el.current?.clientWidth ?? 0) - x;
    setPlace({ side: left > right ? 'left' : 'right', width: Math.min(400, Math.max(left, right) - 34) });
  }, [marks, picked]);
  // The crosshair stays on the open day, also when it was picked with the buttons.
  useEffect(() => {
    const c = chart.current, d = dots.current;
    if (!c || !d || !pinned) return;
    c.setCrosshairPosition(d.close.get(pinned.time) ?? 0, pinned.time as UTCTimestamp, d.series);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPinned(null); };
    addEventListener('keydown', esc);
    return () => { removeEventListener('keydown', esc); chart.current?.clearCrosshairPosition(); };
  }, [pinned]);
  const next = useRef<HTMLButtonElement>(null);
  const close = () => { if (document.activeElement?.closest('.bigday')) next.current?.focus({ preventScroll: true }); setPinned(null); };
  const step = (by: 1 | -1) => {
    const i = pinned ? marks.indexOf(pinned) : by > 0 ? -1 : 0;
    setPinned(marks[(i + by + marks.length) % marks.length] ?? null);
  };

  useEffect(() => {
    if (!el.current) return;
    const c = createChart(el.current, {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: '#a0a6b0', fontFamily: 'JetBrains Mono Variable, ui-monospace, monospace', fontSize: 12, attributionLogo: false },
      grid: { vertLines: { color: '#191c21' }, horzLines: { color: '#1d2126' } },
      rightPriceScale: { borderColor: '#2a2f37', scaleMargins: { top: 0.08, bottom: 0.12 } },
      timeScale: {
        borderColor: '#2a2f37', timeVisible: true, secondsVisible: false, rightOffset: 6, fixLeftEdge: true,
        tickMarkFormatter: (t: number, type: number) => {
          const d = new Date(t * 1000);
          if (type === 0) return String(d.getFullYear());
          if (type === 1) return d.toLocaleDateString('en-GB', { month: 'short' });
          if (type === 2) return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
          return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        },
      },
      crosshair: { vertLine: { color: '#7c8490', labelBackgroundColor: '#343a43' }, horzLine: { color: '#7c8490', labelBackgroundColor: '#343a43' } },
    });
    chart.current = c;
    // A bar can be one pixel wide on a phone, so the nearest marked day within reach counts.
    const at = (x: number | undefined, reach: number) => {
      if (x === undefined) return null;
      const near = marksRef.current.map((m) => ({ m, d: Math.abs((c.timeScale().timeToCoordinate(m.time as UTCTimestamp) ?? -999) - x) })).sort((a, b) => a.d - b.d)[0];
      return near && near.d <= reach ? near.m : null;
    };
    const coarse = matchMedia('(pointer: coarse)').matches;
    c.subscribeCrosshairMove((p) => {
      if (!(p.sourceEvent || !p.point)) return;
      const m = at(p.point?.x, coarse ? 16 : 6);
      setHover(m);
      // A marked day picked from a bar or two away: move the crosshair onto it, so its date matches the card's day.
      const d = dots.current;
      if (m && d && p.time !== m.time) c.setCrosshairPosition(d.close.get(m.time) ?? 0, m.time as UTCTimestamp, d.series);
    });
    c.subscribeClick((p) => setPinned(at(p.point?.x, coarse ? 22 : 10)));
    const redraw = () => draw.current();
    c.timeScale().subscribeVisibleLogicalRangeChange(redraw);
    c.timeScale().subscribeSizeChange(redraw);
    return () => { c.remove(); chart.current = null; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const c = chart.current; if (!c) return;
    setLoading(true);
    (async () => {
      const main = await loadCandles(symbol, range, last);
      const cmps = await Promise.all(compare.map((s) => loadCandles(s, range, useStore.getState().quotes[s]?.price ?? 100)));
      if (cancelled || !chart.current) return;
      // Clear old series.
      (c as any).__series?.forEach((s: any) => c.removeSeries(s));
      const series: any[] = [];
      const pal = palette(cb);
      if (compare.length) {
        const norm = (arr: Candle[]) => arr.map((k) => ({ time: k.time as UTCTimestamp, value: (k.close / arr[0].close - 1) * 100 }));
        const s0 = c.addSeries(LineSeries, { color: MAIN, lineWidth: 2, priceFormat: { type: 'custom', formatter: (v: number) => `${v.toFixed(1)}%` } });
        s0.setData(norm(main.c)); series.push(s0);
        cmps.forEach((cm, i) => { const s = c.addSeries(LineSeries, { color: CMP_COLORS[i], lineWidth: 2 }); s.setData(norm(cm.c)); series.push(s); });
      } else if (main.daily) {
        const ls = c.addSeries(LineSeries, { color: MAIN, lineWidth: 2, priceFormat: { type: 'price', precision: symbol === '^TNX' ? 2 : 4, minMove: symbol === '^TNX' ? 0.01 : 0.0001 } });
        ls.setData(main.c.map((k) => ({ time: k.time as UTCTimestamp, value: k.close })));
        series.push(ls);
      } else {
        const cs = c.addSeries(CandlestickSeries, { upColor: pal.up, downColor: pal.down, borderVisible: false, wickUpColor: pal.up, wickDownColor: pal.down });
        cs.setData(main.c.map((k) => ({ ...k, time: k.time as UTCTimestamp })));
        const vs = c.addSeries(HistogramSeries, { priceScaleId: '', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
        vs.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
        vs.setData(main.c.map((k) => ({ time: k.time as UTCTimestamp, value: k.volume, color: k.close >= k.open ? `${pal.up}40` : `${pal.down}40` })));
        series.push(cs, vs);
        const big = ['1M', '6M', '1Y'].includes(range) ? bigDays(main.c, symbol) : [];
        dots.current = { api: createSeriesMarkers(cs, []), series: cs, close: new Map(main.c.map((k) => [k.time, k.close])), pal };
        setMarks(big); setPinned(null); setHover(null); setHeads(null); setDayMarks({});
        if (big.length && main.live) api<{ days: Record<string, Headline[]>; marks: DayMarks; cur?: string }>(`events?symbol=${encodeURIComponent(symbol)}&days=${big.map((b) => b.day).join(',')}&check=${big.filter((b) => Math.abs(b.pct) >= 8).map((b) => `${b.day}:${b.pct.toFixed(2)}`).join(',')}`, 30000).then((r) => { if (!cancelled) { setHeads(r?.data.days ?? 'failed'); setDayMarks(r?.data.marks ?? {}); setCur(r?.data.cur); } });
      }
      if (compare.length || main.daily) { dots.current = null; setMarks([]); setPinned(null); setHover(null); }
      (c as any).__series = series;
      c.timeScale().applyOptions({ timeVisible: !main.daily && (range === '1D' || range === '5D') }); // daily bars have a date, not a time
      c.timeScale().fitContent();
      setLive(main.live && cmps.every((x) => x.live || !DEMO_ONLY));
      setDaily(!!main.daily);
      setSaved([main, ...cmps].some((x) => x.saved));
      setLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, range, compare.join(','), cb]);

  const mk = symbol.endsWith('.KL') ? MARKETS.find((m) => m.s === '^KLSE') ?? MARKETS[0] : MARKETS[0];
  const closed = !isOpen(mk) && !symbol.endsWith('-USD');
  return (
    <section className="panel chart" onKeyDown={(e) => { if (e.key === 'Escape' && pinned) { e.stopPropagation(); close(); } }}>
      <div className="panel-head">
        <h2>
          {compare.length
            ? <span className="chart-names">{[symbol, ...compare].map((s, i) => <span key={s} style={{ color: i ? CMP_COLORS[i - 1] : MAIN }}>{i ? <i>vs</i> : null}{disp(s)}</span>)}</span>
            : disp(symbol)}
          {live === false && realQuotes && <span className="tag demo" title="Demo chart, not real prices">demo</span>}
          {saved && <span className="tag saved" title="The source is not answering: these are the last prices it gave">saved</span>}
          {daily && live && <PriceTag q={quote} />}
          {closed && !daily && !(DEMO_ONLY && !live) && <span className="tag plain">{lastCloseLabel(mk).replace(/^\w+ /, '')}</span>}
        </h2>
        <div className="seg" role="group" aria-label="Chart range">
          {RANGES.map((r) => <button key={r} className={r === range ? 'on' : ''} aria-pressed={r === range} onClick={() => set({ range: r })}>{r}</button>)}
          {compare.length > 0 && <button onClick={() => set({ compare: [] })} title="Clear comparison" aria-label="Clear comparison">×</button>}
        </div>
      </div>
      <div className="chart-area">
        <div className="chart-box" ref={el}>{loading && <div className="chart-loading">Loading prices</div>}</div>
        {picked && <BigDayCard m={picked} heads={heads} marks={dayMarks} cur={cur} live={live} {...place} onClose={pinned ? close : undefined} />}
      </div>
      <div className="chart-foot">
        {marks.length ? (<>
          <span className="pad" role="group" aria-label="Biggest moves">
            <button onClick={() => step(-1)} aria-label="Previous big move" title="Previous big move"><ChevronLeft size={16} strokeWidth={1.75} /></button>
            <button ref={next} onClick={() => step(1)} aria-label="Next big move" title="Next big move"><ChevronRight size={16} strokeWidth={1.75} /></button>
          </span>
          <p className="bigday-hint"><span>{marks.length === 1 ? 'The dot marks the biggest move.' : `Dots mark the ${marks.length} biggest moves.`}</span> <span>Point at one to see what happened.</span></p>
        </>) : <span>{compare.length ? '% change since the start of the range' : daily ? 'One rate a day' : 'Price and volume'}</span>}
        <a className="chart-attr" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">Charts by TradingView</a>
      </div>
    </section>
  );
}
