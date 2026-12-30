// The main panel: the market map, the yield curve or the world, each with its answer above it
// and its scale below it, so nothing has to float over the picture.
import { lazy, Suspense } from 'react';
import { Minus, Plus, RotateCcw, RotateCw, Share2, Undo2 } from 'lucide-react';
import { useStore } from '../store';
import { marketOf, sectorPct, switchUniverse, useUniverse } from '../lib/universe';
import { moveCss, signCss } from '../lib/color';
import { onScreen, priceLabel, worldLabel } from '../lib/price-label';
import { MARKETS, MATURITIES, UNIVERSES } from '../data/universe';
import { isOpen, lastCloseLabel, nextOpen } from '../lib/sessions';
import { countdown, px } from '../lib/format';
import { useMedia } from '../lib/useMedia';
import { SessionStrip } from './SessionStrip';
import { FlatMap } from './FlatMap';
import { Pill } from './Pill';
import { Safe3D } from './Safe3D';
import { PriceTag } from './PriceTag';
import type { View } from '../lib/types';
import { showQuote } from '../lib/showQuote';

const Stage = lazy(() => import('../three/Stage').then((m) => ({ default: m.Stage })));

const VIEWS: { v: View; label: string; short: string; code: string }[] = [
  { v: 'map', label: 'Market map', short: 'Map', code: 'HMAP' },
  { v: 'curve', label: 'Yield curve', short: 'Curve', code: 'YC' },
  { v: 'globe', label: 'World', short: 'World', code: 'WEI' },
];
const ICO = { size: 16, strokeWidth: 1.75 };

export function StagePanel() {
  const view = useStore((s) => s.view);
  const map3d = useStore((s) => s.map3d);
  const flat = view === 'map' && !map3d;
  return (
    <section className="panel stage" data-view={view}>
      <StageHead />
      {view === 'map' ? <MapSummary /> : view === 'curve' ? <CurveSummary /> : <WorldSummary />}
      <div className="stage-body">
        <div className="stage-view">
          {flat ? <FlatMap /> : <Safe3D><Suspense fallback={<div className="stage-loading">Loading the 3D view</div>}><Stage /></Suspense></Safe3D>}
        </div>
        {view === 'curve' && <CurveInset />}
        {view === 'globe' && <SessionStrip />}
      </div>
      {view === 'map' ? <MapFoot /> : view === 'curve' ? <CurveFoot /> : <WorldFoot />}
    </section>
  );
}

function StageHead() {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const set = useStore((s) => s.set);
  const map3d = useStore((s) => s.map3d);
  const u = useUniverse();
  return (
    <div className="stage-head">
      <nav className="tabs" aria-label="Main view">
        {VIEWS.map(({ v, label, short, code }) => (
          <button key={v} className={view === v ? 'on' : ''} aria-current={view === v || undefined} onClick={() => setView(v)} title={`${label} (${code})`}>
            <span className="long">{label}</span><span className="short">{short}</span>
          </button>
        ))}
      </nav>
      <div className="stage-tools">
        {view === 'map' && <span className="seg" role="group" aria-label="Market">{Object.values(UNIVERSES).map((x) => <button key={x.id} className={u.id === x.id ? 'on' : ''} aria-pressed={u.id === x.id} onClick={() => switchUniverse(x.id)} title={x.label}>{x.short}</button>)}</span>}
        {view === 'map' && (
          <span className="seg" role="group" aria-label="Map style">
            <button className={map3d ? '' : 'on'} aria-pressed={!map3d} onClick={() => set({ map3d: false })} title="Flat map">Flat</button>
            <button className={map3d ? 'on' : ''} aria-pressed={map3d} onClick={() => set({ map3d: true })} title="See the map in 3D">3D</button>
          </span>
        )}
        {(view !== 'map' || map3d) && <CameraPad />}
        <button className="icon-btn reset" onClick={() => { set({ highlight: { kind: 'none' } }); window.dispatchEvent(new Event('mb:reset-camera')); }} title="Reset view (Esc)" aria-label="Reset view"><Undo2 {...ICO} /><span>Reset</span></button>
        {view === 'map' && <button className="btn" onClick={() => import('../lib/snapshot').then((m) => m.shareSnapshot())} title="Save or share today's map as a picture (type: share)"><Share2 {...ICO} /><span>Share</span></button>}
      </div>
    </div>
  );
}

/** Right on top of a picture drawn from made-up numbers. The browser demo shows real prices close by, so this has to be seen first. */
function DemoBand({ what = 'Demo prices' }: { what?: string }) {
  return <p className="demo-band"><b>{what}</b><span>Made up, not real</span></p>;
}

function MapSummary() {
  const quotes = useStore((s) => s.quotes);
  const setSymbol = useStore((s) => s.setSymbol);
  const u = useUniverse(), m = marketOf(u), idx = quotes[m.s];
  const rows = u.stocks.map((s) => quotes[s.s]).filter(Boolean);
  const adv = rows.filter((q) => q.pct > 0).length, dec = rows.filter((q) => q.pct < 0).length;
  const secs = u.sectors.map((sec) => ({ sec, p: sectorPct(sec, u.stocks, quotes) })).sort((a, b) => b.p - a.p);
  const best = secs[0], worst = secs[secs.length - 1];
  // The same rule as the shared picture: never "live" or "close" over old or demo prices.
  const src = priceLabel(u.stocks.map((s) => quotes[s.s]), isOpen(m), lastCloseLabel(m));
  return (
    <>
    <div className="summary">
      {idx && <button className="lead" onClick={() => { setSymbol(m.s); showQuote(); }} title={`Chart ${m.n}`}><span>{m.n}</span><b className="num">{px(idx.price)}</b><Pill v={idx.pct} size="lg" /><PriceTag q={idx} /></button>}
      <span className="fact breadth-fact"><b className="num">{adv} up · {dec} down</b></span>
      <span className="fact wide-only"><small>Best sector</small><b>{best.sec.name}</b><Pill v={best.p} /></span>
      <span className="fact wide-only worst"><small>Worst sector</small><b>{worst.sec.name}</b><Pill v={worst.p} /></span>
      {!src.demo && <span className="status">{onScreen(src.text)}</span>}
    </div>
    {src.demo && <DemoBand />}
    </>
  );
}

function MapFoot() {
  const hl = useStore((s) => s.highlight);
  const set = useStore((s) => s.set);
  const cb = useStore((s) => s.colorblind);
  const map3d = useStore((s) => s.map3d);
  const mixed = useStore((s) => !!s.sources.quotes?.live && !s.sources.quotes.stale && UNIVERSES[s.universe].stocks.some((x) => { const q = s.quotes[x.s]; return q && (q.saved || !q.live); }));
  const u = useUniverse();
  const pick = (kind: 'none' | 'gainers' | 'losers') => set({ highlight: { kind } });
  return (
    <div className="stage-foot">
      <span className="scale" aria-label="Colour scale: today's move, from minus 3% to plus 3%">
        <span className="num">−3%</span>
        <span className="swatches">{[-3, -2, -1, 0, 1, 2, 3].map((p) => <i key={p} style={{ background: moveCss(p, cb) }} />)}</span>
        <span className="num">+3%</span>
      </span>
      <span className="note">{map3d ? 'Height = move, up to 6% · Sunk = down' : 'Bigger tile = bigger company in its sector · Colour\u00a0=\u00a0today\'s\u00a0move'}{mixed ? (map3d ? ' · * = not a live price' : ' · Hatched = not a live price') : ''}</span>
      <span className="filters">
        <span className="seg" role="group" aria-label="Highlight">
          <button className={hl.kind === 'none' ? 'on' : ''} aria-pressed={hl.kind === 'none'} onClick={() => pick('none')}>All</button>
          <button className={hl.kind === 'gainers' ? 'on' : ''} aria-pressed={hl.kind === 'gainers'} onClick={() => pick(hl.kind === 'gainers' ? 'none' : 'gainers')} title="Highlight the 12 biggest gains">Gainers</button>
          <button className={hl.kind === 'losers' ? 'on' : ''} aria-pressed={hl.kind === 'losers'} onClick={() => pick(hl.kind === 'losers' ? 'none' : 'losers')} title="Highlight the 12 biggest losses">Losers</button>
        </span>
        <select className={hl.kind === 'sector' ? 'on' : ''} aria-label="Highlight a sector" value={hl.kind === 'sector' ? hl.id : ''} onChange={(e) => set({ highlight: e.target.value ? { kind: 'sector', id: e.target.value } : { kind: 'none' } })}>
          <option value="">All sectors</option>
          {u.sectors.map((s) => <option key={s.id} value={s.id}>{s.name}{s.etf ? ` (${s.etf})` : ''}</option>)}
        </select>
      </span>
    </div>
  );
}

function useCurve() {
  const yields = useStore((s) => s.yields);
  if (!yields) return null;
  const last = yields.grid[yields.grid.length - 1], ago = yields.grid[Math.max(0, yields.grid.length - 22)];
  const gap = (r: (number | null)[], a: number, b: number) => (r[a] != null && r[b] != null ? (r[a]! - r[b]!) * 100 : null);
  const diff = (a: number | null, b: number | null) => (a != null && b != null ? a - b : null);
  const s2 = gap(last, 9, 5), s3 = gap(last, 9, 2);
  const vals = yields.grid.flat().filter((v): v is number => v != null);
  return {
    yields, last, ago, s2, s3, y10: last[9], lo: Math.min(...vals), hi: Math.max(...vals),
    d2: diff(s2, gap(ago, 9, 5)), d3: diff(s3, gap(ago, 9, 2)), d10: last[9] != null && ago[9] != null ? (last[9]! - ago[9]!) * 100 : null,
  };
}
const bp = (v: number | null, signed = false) => (v == null ? '—' : `${v < 0 ? '−' : signed && v > 0 ? '+' : ''}${Math.abs(v).toFixed(0)} bp`);

function CurveSummary() {
  const c = useCurve();
  const src = useStore((s) => s.sources.yields);
  if (!c) return <div className="summary"><span className="fact">Loading the curve</span></div>;
  const delta = (v: number | null) => <span className="num delta">{bp(v, true)} in 1M</span>;
  const day = new Date(c.yields.dates[c.yields.dates.length - 1]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return (
    <>
    <div className="summary">
      <span className="lead"><span>US 10-year</span><b className="num">{c.y10 != null ? `${c.y10.toFixed(2)}%` : '—'}</b>{delta(c.d10)}</span>
      <span className="fact" title="10-year minus 2-year yield. Below zero, the curve is inverted."><small>2s10s</small><b className="num">{bp(c.s2)}</b>{delta(c.d2)}</span>
      <span className="fact wide-only" title="10-year minus 3-month yield"><small>3m10y</small><b className="num">{bp(c.s3)}</b>{delta(c.d3)}</span>
      <span className={`fact wide-only ${c.s2 != null && c.s2 < 0 ? '' : 'worst'}`}>{c.s2 != null && c.s2 < 0 ? 'Curve inverted' : 'Curve upward sloping'}</span>
      {src?.live && <span className="status">{`US Treasury, ${day}${src.stale ? ' · saved copy' : ''}`}</span>}
    </div>
    {!src?.live && <DemoBand what="Demo rates" />}
    </>
  );
}

function CurveFoot() {
  const c = useCurve();
  return (
    <div className="stage-foot">
      {c && <span className="scale" aria-label={`Colour scale: yield level, from ${c.lo.toFixed(2)}% to ${c.hi.toFixed(2)}%`}><span className="num">{c.lo.toFixed(2)}%</span><span className="lvl-bar" /><span className="num">{c.hi.toFixed(2)}%</span></span>}
      <span className="note">Colour = yield level · Red = days when 2s10s is below zero</span>
      <span className="note end">Drag to turn, scroll to zoom</span>
    </div>
  );
}

export function WorldSummary() {
  const quotes = useStore((s) => s.quotes);
  const setSymbol = useStore((s) => s.setSymbol);
  const openNow = MARKETS.filter((m) => isOpen(m));
  const nxt = openNow.length ? null : nextOpen(MARKETS);
  const rank = MARKETS.filter((m) => quotes[m.s]).sort((a, b) => quotes[b.s].pct - quotes[a.s].pct);
  const src = worldLabel(MARKETS.map((m) => quotes[m.s]));
  const end = (label: string, m?: (typeof MARKETS)[number], extra = '') => m && <button className={`fact wide-only ${extra}`} onClick={() => { setSymbol(m.s); showQuote(); }} title={`Chart ${m.n}`}><small>{label}</small><b>{m.n}</b><Pill v={quotes[m.s].pct} /><PriceTag q={quotes[m.s]} /></button>;
  return (
    <>
    <div className="summary">
      <span className="lead"><span>Open now</span><b className="num">{openNow.length ? `${openNow.length} of ${MARKETS.length}` : [0, 6].includes(new Date().getDay()) ? 'Weekend · all closed' : 'All closed'}</b></span>
      {nxt && <span className="fact"><small>Next open</small><b>{nxt.m.n}</b><span className="num">in {countdown(nxt.t.getTime())}</span></span>}
      {end('Strongest', rank[0])}{end('Weakest', rank[rank.length - 1], src.text.includes(' · ') ? 'worst' : '') /* makes room for a longer line about the prices */}
      {!src.demo && <span className="status">{src.text}</span>}
    </div>
    {src.demo && <DemoBand />}
    </>
  );
}

function WorldFoot() {
  const cb = useStore((s) => s.colorblind);
  const mixed = useStore((s) => !!s.sources.quotes?.live && !s.sources.quotes.stale && MARKETS.some((m) => { const q = s.quotes[m.s]; return q && (q.saved || !q.live); }));
  return (
    <div className="stage-foot">
      <span className="scale"><i className="bar3" style={{ background: signCss(1, cb) }} />up<i className="bar3" style={{ background: signCss(-1, cb) }} />down</span>
      <span className="note">Tower height = size of the last move, up to 3% · Ring = open now · Darker side = night{mixed ? ' · * = not a live price' : ''}</span>
      <span className="note end">Land: Natural Earth</span>
    </div>
  );
}

/** Exact steps for the 3D views, beside dragging and scrolling. */
function CameraPad() {
  const go = (detail: { turn?: number; zoom?: number }) => () => window.dispatchEvent(new CustomEvent('mb:camera', { detail }));
  return (
    <div className="pads" role="group" aria-label="Camera">
      <div className="pad" role="group" aria-label="Zoom"><span>Zoom</span>
      <button onClick={go({ zoom: 1 })} title="Zoom in" aria-label="Zoom in"><Plus {...ICO} /></button>
      <button onClick={go({ zoom: -1 })} title="Zoom out" aria-label="Zoom out"><Minus {...ICO} /></button>
      </div>
      <div className="pad" role="group" aria-label="Turn"><span>Turn</span>
      <button onClick={go({ turn: -1 })} title="Turn left 15°" aria-label="Turn left"><RotateCw {...ICO} /></button>
      <button onClick={go({ turn: 1 })} title="Turn right 15°" aria-label="Turn right"><RotateCcw {...ICO} /></button>
      </div>
    </div>
  );
}

/** Flat read of the same data: today's curve against a month ago. */
function CurveInset() {
  const c = useCurve();
  const narrow = useMedia('(max-width: 1180px)');
  if (!c) return null;
  const { last: today, ago } = c;
  const vals = [...today, ...ago].filter((v): v is number => v != null);
  const step = Math.max(...vals) - Math.min(...vals) > 1.4 ? 0.5 : 0.25;
  const lo = Math.floor((Math.min(...vals) - 0.02) / step) * step, hi = Math.ceil((Math.max(...vals) + 0.02) / step) * step;
  const W = narrow ? 520 : 300, H = narrow ? 230 : 300, L = 40, R = 10, T = 10, B = 24;
  const X = (j: number) => L + (Math.log(1 + MATURITIES[j].years) / Math.log(31)) * (W - L - R), Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const path = (r: (number | null)[]) => { let pen = false; return r.map((v, j) => { if (v == null) { pen = false; return ''; } const k = pen ? 'L' : 'M'; pen = true; return `${k}${X(j).toFixed(1)},${Y(v).toFixed(1)}`; }).join(''); };
  const ticks: number[] = [];
  for (let y = lo; y <= hi + 1e-6; y += step) ticks.push(+y.toFixed(2));
  const d10 = c.d10;
  return (
    <figure className="side">
      <figcaption><b>Curve today and a month ago</b><span>Yield by maturity, %</span></figcaption>
      <svg className="inset" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Treasury yields by maturity. Ten-year today ${today[9]?.toFixed(2) ?? 'unknown'}%${d10 != null ? `, ${bp(d10, true)} in a month` : ''}.`}>
        {ticks.map((y) => <g key={y}><line x1={L} x2={W - R} y1={Y(y)} y2={Y(y)} stroke="#23272e" /><text x={L - 8} y={Y(y) + 4} textAnchor="end">{y.toFixed(2)}</text></g>)}
        {['3M', '2Y', '5Y', '10Y', '30Y'].map((k) => { const j = MATURITIES.findIndex((m) => m.k === k); return <text key={k} x={X(j)} y={H - 6} textAnchor={k === '30Y' ? 'end' : 'middle'}>{k}</text>; })}
        <path d={path(ago)} fill="none" stroke="#c9ced6" strokeWidth="1.5" strokeDasharray="4 3" />
        <path d={path(today)} fill="none" stroke="#ffb02e" strokeWidth="2" />
        {today.map((v, j) => v != null && <circle key={j} cx={X(j)} cy={Y(v)} r="2.5" fill="#ffb02e" />)}
      </svg>
      <p className="side-key"><span><i className="k-line today" />Today</span><span><i className="k-line ago" />1M ago</span></p>
    </figure>
  );
}
