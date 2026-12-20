import { Box, Boxes, Globe2, RotateCcw, Share2, TrendingDown, TrendingUp, Waves } from 'lucide-react';
import { useStore } from '../store';
import { marketOf, useUniverse } from '../lib/universe';
import { palette } from '../lib/color';
import { MARKETS, MATURITIES } from '../data/universe';
import { isOpen, lastCloseLabel, nextOpen } from '../lib/sessions';
import { countdown } from '../lib/format';
import { SessionStrip } from './SessionStrip';
import type { View } from '../lib/types';

const VIEWS: { v: View; label: string; Icon: typeof Boxes; code: string }[] = [
  { v: 'map', label: 'Market map', Icon: Boxes, code: 'HMAP' },
  { v: 'curve', label: 'Yield curve', Icon: Waves, code: 'YC' },
  { v: 'globe', label: 'World', Icon: Globe2, code: 'WEI' },
];

export function ViewDock() {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const hl = useStore((s) => s.highlight);
  const set = useStore((s) => s.set);
  const cb = useStore((s) => s.colorblind);
  const yields = useStore((s) => s.yields);
  const map3d = useStore((s) => s.map3d);
  const u = useUniverse();
  const SECTORS = u.sectors;
  const um = marketOf(u);
  const ysrc = useStore((s) => s.sources.yields);
  const pal = palette(cb);
  const last = yields?.grid[yields.grid.length - 1];
  const s2_10 = last && last[9] != null && last[5] != null ? (last[9]! - last[5]!) * 100 : null;
  const s3m_10 = last && last[9] != null && last[2] != null ? (last[9]! - last[2]!) * 100 : null;
  const ago = yields?.grid[Math.max(0, yields.grid.length - 22)];
  const d = (a?: number | null, b?: number | null) => (a != null && b != null ? (a - b) * 100 : null);
  const d2s10 = ago ? d(s2_10 != null ? s2_10 / 100 : null, ago[9] != null && ago[5] != null ? ago[9]! - ago[5]! : null) : null;
  const d10 = ago ? d(last?.[9], ago[9]) : null;
  const Delta = ({ v }: { v: number | null }) => v == null ? null : <em className="delta" style={{ color: v >= 0 ? pal.up : pal.down }}>{v >= 0 ? '+' : '−'}{Math.abs(v).toFixed(0)} bp 1M</em>;
  const openNow = MARKETS.filter((m) => isOpen(m));
  const nxt = openNow.length ? null : nextOpen(MARKETS);
  return (
    <>
      <nav className="dock" aria-label="3D views">
        {VIEWS.map(({ v, label, Icon, code }) => (
          <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)} title={`${label} (${code})`}>
            <Icon size={16} /><span>{label}</span><span className="short">{code === 'HMAP' ? 'Map' : code === 'YC' ? 'Curve' : 'World'}</span>
          </button>
        ))}
        {view === 'map' && <span className="uni" role="group" aria-label="Market">{(['us', 'my'] as const).map((id) => <button key={id} className={u.id === id ? 'on' : ''} onClick={() => set({ universe: id })} title={id === 'us' ? 'US large caps' : 'Bursa Malaysia large caps'}>{id.toUpperCase()}</button>)}</span>}
        {view === 'map' && <button className={`toggle3d ${map3d ? 'on3d' : ''}`} onClick={() => set({ map3d: !map3d })} title={map3d ? 'Switch to the flat map' : 'See the map in 3D'}><Box size={14} /><span>3D</span></button>}
        <button className="ghost" onClick={() => { set({ highlight: { kind: 'none' } }); window.dispatchEvent(new Event('mb:reset-camera')); }} title="Reset view (Esc)"><RotateCcw size={15} /></button>
      </nav>
      <div className={`legend ${view === 'map' ? '' : view === 'curve' ? 'br' : 'top'}`}>
        {view === 'map' && (<>
          <span className="lg-bar" style={{ background: `linear-gradient(90deg, ${pal.down}, #2a2f3a 50%, ${pal.up})` }} />
          <span className="lg-labels"><span>−3%</span><span>0</span><span>+3%</span></span>
          <span className="lg-note">{isOpen(um) ? '' : `${lastCloseLabel(um)} · `}{map3d ? 'Size = market cap · Height = move · Below the glass = down' : 'Size = market cap · Colour = today\'s move · Click to chart'}</span>
          <span className="grow" />
          <button className="share-btn" onClick={() => import('../lib/snapshot').then((m) => m.shareSnapshot())} title="Save or share today's map as a picture (type: share)"><Share2 size={13} />Share</button>
          <div className="filters in-legend">
          <button className={hl.kind === 'gainers' ? 'on' : ''} onClick={() => set({ highlight: hl.kind === 'gainers' ? { kind: 'none' } : { kind: 'gainers' } })}><TrendingUp size={13} />Gainers</button>
          <button className={hl.kind === 'losers' ? 'on' : ''} onClick={() => set({ highlight: hl.kind === 'losers' ? { kind: 'none' } : { kind: 'losers' } })}><TrendingDown size={13} />Losers</button>
          <span className="sep" />
          {SECTORS.map((s) => (
            <button key={s.id} className={hl.kind === 'sector' && hl.id === s.id ? 'on' : ''} onClick={() => set({ highlight: hl.kind === 'sector' && hl.id === s.id ? { kind: 'none' } : { kind: 'sector', id: s.id } })} title={s.name}>{s.etf || s.name.split(' ')[0]}</button>
          ))}
        </div>
        </>)}
        {view === 'curve' && (<>
          <span className="stat"><small>2s10s</small><b className="num" style={{ color: s2_10 != null && s2_10 < 0 ? pal.down : pal.up }}>{s2_10 != null ? `${s2_10.toFixed(0)} bp` : '—'}</b><Delta v={d2s10} /></span>
          <span className="stat"><small>3m10y</small><b className="num" style={{ color: s3m_10 != null && s3m_10 < 0 ? pal.down : pal.up }}>{s3m_10 != null ? `${s3m_10.toFixed(0)} bp` : '—'}</b></span>
          <span className="stat"><small>10Y</small><b className="num">{last?.[9] != null ? `${last[9]!.toFixed(2)}%` : '—'}</b><Delta v={d10} /></span>
          <span className="stat lvl"><small>Yield level</small><span className="lvl-bar" /><span className="lvl-lab"><i>low</i><i>high</i></span></span>
          {yields && <CurveInset grid={yields.grid} />}
          <span className="lg-note">{s2_10 != null && s2_10 < 0 ? 'Curve inverted' : 'Curve upward sloping'} · {ysrc?.live ? 'US Treasury' : 'demo curve'}</span>
        </>)}
        {view === 'globe' && (<>
          <span className="stat"><small>Open now</small><b className="num">{openNow.length ? `${openNow.length}/${MARKETS.length}` : [0, 6].includes(new Date().getDay()) ? 'Weekend · all closed' : 'All closed'}</b></span>
          {!openNow.length && nxt && <span className="stat"><small>Next open</small><b className="num">{nxt.m.n} · {countdown(nxt.t.getTime())}</b></span>}
          <SessionStrip />
          <span className="lg-note">Green = trading now · amber = upcoming · tower = last move</span>
        </>)}
      </div>
    </>
  );
}

/** Flat read of the same data: today's curve vs a month ago, the gap shaded. */
function CurveInset({ grid }: { grid: (number | null)[][] }) {
  const today = grid[grid.length - 1], ago = grid[Math.max(0, grid.length - 22)];
  const vals = [...today, ...ago].filter((v): v is number => v != null);
  const lo = Math.min(...vals) - 0.05, hi = Math.max(...vals) + 0.05;
  const W = 210, H = 84, X = (j: number) => 22 + (Math.log(1 + MATURITIES[j].years) / Math.log(31)) * (W - 30), Y = (v: number) => 6 + (1 - (v - lo) / (hi - lo)) * (H - 22);
  const path = (r: (number | null)[]) => r.map((v, j) => `${j ? 'L' : 'M'}${X(j).toFixed(1)},${Y(v ?? lo).toFixed(1)}`).join('');
  const area = `${path(today)}${[...ago].reverse().map((v, k) => `L${X(ago.length - 1 - k).toFixed(1)},${Y(v ?? lo).toFixed(1)}`).join('')}Z`;
  return (
    <svg className="inset stat" width={W + 20} height={H + 10} viewBox={`0 0 ${W} ${H}`}>
      <path d={area} fill="#ffb54722" />
      <path d={path(ago)} fill="none" stroke="#e9eef7" strokeWidth="1.4" strokeDasharray="3 2" />
      <path d={path(today)} fill="none" stroke="#ffb547" strokeWidth="2" />
      {['3M', '2Y', '10Y', '30Y'].map((k) => { const j = MATURITIES.findIndex((m) => m.k === k); return <text key={k} x={X(j)} y={H - 3} textAnchor="middle">{k}</text>; })}
      <text x="2" y={Y(hi - 0.05) + 3}>{(hi - 0.05).toFixed(2)}</text>
      <text x="2" y={Y(lo + 0.05) + 3}>{(lo + 0.05).toFixed(2)}</text>
    </svg>
  );
}
