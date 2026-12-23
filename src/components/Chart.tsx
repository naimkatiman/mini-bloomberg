import { useEffect, useRef, useState } from 'react';
import { createChart, CandlestickSeries, HistogramSeries, LineSeries, type IChartApi, type UTCTimestamp } from 'lightweight-charts';
import { useStore } from '../store';
import { api } from '../lib/api';
import { demoCandles } from '../data/demo';
import { palette } from '../lib/color';
import { MARKETS, disp } from '../data/universe';
import { isOpen, lastCloseLabel } from '../lib/sessions';
import type { Candle, Range } from '../lib/types';

const RANGES: Range[] = ['1D', '5D', '1M', '6M', '1Y', '5Y'];
const MAIN = '#ffb02e', CMP_COLORS = ['#8ab4f8', '#c9ced6', '#b79cf0'];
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
  const realQuotes = useStore((s) => !!s.sources.quotes?.live); // when every price is demo the top bar says it for all
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const [live, setLive] = useState<boolean | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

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
      } else {
        const cs = c.addSeries(CandlestickSeries, { upColor: pal.up, downColor: pal.down, borderVisible: false, wickUpColor: pal.up, wickDownColor: pal.down });
        cs.setData(main.c.map((k) => ({ ...k, time: k.time as UTCTimestamp })));
        const vs = c.addSeries(HistogramSeries, { priceScaleId: '', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
        vs.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
        vs.setData(main.c.map((k) => ({ time: k.time as UTCTimestamp, value: k.volume, color: k.close >= k.open ? `${pal.up}40` : `${pal.down}40` })));
        series.push(cs, vs);
      }
      (c as any).__series = series;
      c.timeScale().fitContent();
      setLive(main.live);
      setSaved([main, ...cmps].some((x) => x.saved));
      setLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, range, compare.join(','), cb]);

  const mk = symbol.endsWith('.KL') ? MARKETS.find((m) => m.s === '^KLSE') ?? MARKETS[0] : MARKETS[0];
  const closed = !isOpen(mk) && !symbol.endsWith('-USD');
  return (
    <section className="panel chart">
      <div className="panel-head">
        <h2>
          {compare.length
            ? <span className="chart-names">{[symbol, ...compare].map((s, i) => <span key={s} style={{ color: i ? CMP_COLORS[i - 1] : MAIN }}>{i ? <i>vs</i> : null}{disp(s)}</span>)}</span>
            : disp(symbol)}
          {live === false && realQuotes && <span className="tag demo" title="Demo chart, not real prices">demo</span>}
          {saved && <span className="tag saved" title="The source is not answering: these are the last prices it gave">saved</span>}
          {closed && <span className="tag plain">{lastCloseLabel(mk).replace(/^\w+ /, '')}</span>}
        </h2>
        <div className="seg" role="group" aria-label="Chart range">
          {RANGES.map((r) => <button key={r} className={r === range ? 'on' : ''} aria-pressed={r === range} onClick={() => set({ range: r })}>{r}</button>)}
          {compare.length > 0 && <button onClick={() => set({ compare: [] })} title="Clear comparison" aria-label="Clear comparison">×</button>}
        </div>
      </div>
      <div className="chart-box" ref={el}>{loading && <div className="chart-loading">Loading prices</div>}</div>
      <div className="chart-foot"><span>{compare.length ? '% change since the start of the range' : 'Price and volume'}</span><a className="chart-attr" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">Charts by TradingView</a></div>
    </section>
  );
}
