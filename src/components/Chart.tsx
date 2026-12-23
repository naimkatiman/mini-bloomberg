import { useEffect, useRef, useState } from 'react';
import { createChart, createSeriesMarkers, CandlestickSeries, HistogramSeries, LineSeries, type IChartApi, type UTCTimestamp } from 'lightweight-charts';
import { X } from 'lucide-react';
import { bigDays, otherFigure, rankHeadlines, type BigDay, type Headline } from '../lib/bigdays';
import { isBait } from '../lib/why';
import { useStore } from '../store';
import { api } from '../lib/api';
import { demoCandles } from '../data/demo';
import { palette } from '../lib/color';
import { MARKETS, disp } from '../data/universe';
import { isOpen, lastCloseLabel } from '../lib/sessions';
import type { Candle, Range } from '../lib/types';

const RANGES: Range[] = ['1D', '5D', '1M', '6M', '1Y', '5Y'];
const CMP_COLORS = ['#7aa2ff', '#c084fc', '#f472b6'];
const cache = new Map<string, { t: number; c: Candle[]; live: boolean; saved: boolean }>();

async function loadCandles(sym: string, range: Range, last: number): Promise<{ c: Candle[]; live: boolean; saved: boolean }> {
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
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const [live, setLive] = useState<boolean | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  // Big days: the largest moves in view, and what was published those days.
  const [marks, setMarks] = useState<BigDay[]>([]);
  const [heads, setHeads] = useState<Record<string, Headline[]> | null>(null);
  const [dayMarks, setDayMarks] = useState<Record<string, { div?: number; split?: string; earn?: boolean }>>({});
  const [cur, setCur] = useState<string | undefined>();
  const [hover, setHover] = useState<BigDay | null>(null);
  const [pinned, setPinned] = useState<BigDay | null>(null);
  const marksRef = useRef<BigDay[]>([]);
  marksRef.current = marks;

  useEffect(() => {
    if (!el.current) return;
    const c = createChart(el.current, {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: '#8a93a6', fontFamily: 'JetBrains Mono Variable, ui-monospace, monospace', fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: '#151923' }, horzLines: { color: '#151923' } },
      rightPriceScale: { borderColor: '#1c2130', scaleMargins: { top: 0.08, bottom: 0.12 } },
      timeScale: {
        borderColor: '#1c2130', timeVisible: true, secondsVisible: false, rightOffset: 4, fixLeftEdge: true,
        tickMarkFormatter: (t: number, type: number) => {
          const d = new Date(t * 1000);
          if (type === 0) return String(d.getFullYear());
          if (type === 1) return d.toLocaleDateString('en-GB', { month: 'short' });
          if (type === 2) return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
          return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        },
      },
      crosshair: { vertLine: { color: '#ffb54766', labelBackgroundColor: '#2a2112' }, horzLine: { color: '#ffb54766', labelBackgroundColor: '#2a2112' } },
    });
    chart.current = c;
    const at = (t: unknown) => (typeof t === 'number' ? marksRef.current.find((m) => m.time === t) ?? null : null);
    c.subscribeCrosshairMove((p) => setHover(at(p.time)));
    c.subscribeClick((p) => setPinned(at(p.time)));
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
        const s0 = c.addSeries(LineSeries, { color: '#ffb547', lineWidth: 2, priceFormat: { type: 'custom', formatter: (v: number) => `${v.toFixed(1)}%` } });
        s0.setData(norm(main.c)); series.push(s0);
        cmps.forEach((cm, i) => { const s = c.addSeries(LineSeries, { color: CMP_COLORS[i], lineWidth: 2 }); s.setData(norm(cm.c)); series.push(s); });
      } else {
        const cs = c.addSeries(CandlestickSeries, { upColor: pal.up, downColor: pal.down, borderVisible: false, wickUpColor: pal.up, wickDownColor: pal.down });
        cs.setData(main.c.map((k) => ({ ...k, time: k.time as UTCTimestamp })));
        const vs = c.addSeries(HistogramSeries, { priceScaleId: '', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
        vs.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
        vs.setData(main.c.map((k) => ({ time: k.time as UTCTimestamp, value: k.volume, color: k.close >= k.open ? `${pal.up}40` : `${pal.down}40` })));
        series.push(cs, vs);
        const big = ['1M', '6M', '1Y'].includes(range) ? bigDays(main.c, symbol) : [];
        createSeriesMarkers(cs, big.map((m) => ({ time: m.time as UTCTimestamp, position: m.pct >= 0 ? 'aboveBar' : 'belowBar', shape: 'circle', color: m.pct >= 0 ? pal.up : pal.down, text: `${m.pct >= 0 ? '+' : '−'}${Math.abs(m.pct).toFixed(1)}%`, size: 0.6 } as const)));
        setMarks(big); setPinned(null); setHeads(null); setDayMarks({});
        if (big.length && main.live) api<{ days: Record<string, Headline[]>; marks: Record<string, { div?: number; split?: string; earn?: boolean }>; cur?: string }>(`events?symbol=${encodeURIComponent(symbol)}&days=${big.map((b) => b.day).join(',')}`, 30000).then((r) => { if (!cancelled) { setHeads(r?.data.days ?? {}); setDayMarks(r?.data.marks ?? {}); setCur(r?.data.cur); } });
      }
      if (compare.length) { setMarks([]); setPinned(null); }
      (c as any).__series = series;
      c.timeScale().fitContent();
      setLive(main.live);
      setSaved([main, ...cmps].some((x) => x.saved));
      setLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, range, compare.join(','), cb]);

  return (
    <section className="panel chart">
      <div className="panel-head">
        <h2>
          {compare.length ? <>{[symbol, ...compare].map((s, i) => <span key={s} style={{ color: i ? CMP_COLORS[i - 1] : '#ffb547' }}>{disp(s)}{i < compare.length ? ' vs ' : ''}</span>)}</> : disp(symbol)}
          {live === false && <span className="tag demo">demo</span>}
          {saved && <span className="tag demo" title="The source is not answering: these are the last prices it gave">saved</span>}
          {(() => { const mk = symbol.endsWith('.KL') ? MARKETS.find((m) => m.s === '^KLSE') ?? MARKETS[0] : MARKETS[0]; return !isOpen(mk) && !symbol.endsWith('-USD') ? <span className="tag closed">{lastCloseLabel(mk).replace(/^\w+ /, '')}</span> : null; })()}
          <a className="chart-attr" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView</a>
        </h2>
        <div className="seg">
          {RANGES.map((r) => <button key={r} className={r === range ? 'on' : ''} onClick={() => set({ range: r })}>{r}</button>)}
          {compare.length > 0 && <button onClick={() => set({ compare: [] })} title="Clear comparison">×</button>}
        </div>
      </div>
      <div className="chart-box" ref={el}>
        {loading && <div className="chart-loading" />}
        {(() => {
          const m = pinned ?? hover;
          if (!m) return marks.length && !compare.length ? <div className="bigday-hint">Dots mark the {marks.length} biggest moves. Point at one to see what happened.</div> : null;
          const list = rankHeadlines(heads?.[m.day] ?? [], m.pct, isBait);
          return (
            <div className="bigday" role="status">
              <header><b>{new Date(`${m.day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</b><span className={m.pct >= 0 ? 'up' : 'down'} title="From the day before's close to this day's close">{m.pct >= 0 ? '+' : '−'}{Math.abs(m.pct).toFixed(1)}%</span><small className="muted">close to close</small>{pinned && <button aria-label="Close" onClick={() => setPinned(null)}><X size={12} /></button>}</header>
              {live !== false && dayMarks[m.day]?.div !== undefined && <p className="bigday-event">Ex-dividend day: {cur === 'MYR' ? 'RM' : cur === 'USD' ? '$' : ''}{dayMarks[m.day].div!.toFixed(dayMarks[m.day].div! < 1 ? 3 : 2)} a share went to holders, and the price usually drops by about that much.</p>}
              {live !== false && dayMarks[m.day]?.earn && <p className="bigday-event">Earnings day.</p>}
              {live !== false && dayMarks[m.day]?.split && <p className="bigday-event">Share split {dayMarks[m.day].split}.</p>}
              {live === false ? <p className="muted">Demo prices: run it on your computer to see real moves and headlines.</p>
                : heads === null ? <p className="muted">Looking for that day's headlines…</p>
                : list.length ? list.slice(0, 2).map((h) => <p key={h.title}>{h.url ? <a href={h.url} target="_blank" rel="noopener noreferrer">{h.title}</a> : h.title}<small>{h.src} · {new Date(h.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}{otherFigure(h.title, m.pct) ? ' · its figure is from during the day' : ''}</small></p>)
                : dayMarks[m.day] ? null : <p className="muted">No headline found for that day. Free news feeds only go back a few days, and the app keeps each day's headlines from now on.</p>}
            </div>
          );
        })()}
      </div>
    </section>
  );
}
