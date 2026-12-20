// The flat market map (default view): same data, layout and colours as the 3D map, laid out in screen pixels
// so every label is sized for reading, like Finviz. The 3D city is one toggle away.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { disp, type Stock } from '../data/universe';
import { sectorPct, useUniverse } from '../lib/universe';
import { squarify } from '../lib/treemap';
import { moveCss } from '../lib/color';
import { setHover } from '../three/hover';

const HEAD = 20, PAD = 3, GAP = 1.5;
const SHORT_SEC: Record<string, string> = { tech: 'TECH', comm: 'COMM', disc: 'CONS DISC', fin: 'FINANCIALS', health: 'HEALTH', ind: 'INDUSTRIALS', staples: 'STAPLES', energy: 'ENERGY', util: 'UTILITIES', re: 'REAL EST', mat: 'MATERIALS' };

export function FlatMap() {
  const quotes = useStore((s) => s.quotes);
  const cb = useStore((s) => s.colorblind);
  const symbol = useStore((s) => s.symbol);
  const hl = useStore((s) => s.highlight);
  const u = useUniverse();
  const SECTORS = u.sectors, STOCKS = u.stocks;
  const setSymbol = useStore((s) => s.setSymbol);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.max(200, e.contentRect.width), h: Math.max(200, e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const capKey = u.id + STOCKS.map((s) => Math.round(Math.log(quotes[s.s]?.cap ?? s.cap) * 4)).join(',');
  const layout = useMemo(() => {
    const capOf = (s: Stock) => quotes[s.s]?.cap ?? s.cap;
    const secs = SECTORS.map((sec) => ({ sec, stocks: STOCKS.filter((s) => s.sec === sec.id) }));
    const outer = squarify(secs, (g) => g.stocks.reduce((a, s) => a + Math.sqrt(capOf(s)), 0), { x: 0, y: 0, w: size.w, h: size.h });
    return outer.map((o) => ({ o, tiles: squarify(o.item.stocks, (s) => Math.sqrt(capOf(s)), { x: o.x + PAD, y: o.y + HEAD, w: o.w - PAD * 2, h: o.h - HEAD - PAD }) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capKey, size.w, size.h]);

  const ranked = useMemo(() => STOCKS.map((s) => ({ s: s.s, p: quotes[s.s]?.pct ?? 0 })).sort((a, b) => b.p - a.p), [quotes]);
  const top = new Set(ranked.slice(0, 12).map((x) => x.s)), bottom = new Set(ranked.slice(-12).map((x) => x.s));
  const pctOf = (s: string) => quotes[s]?.pct ?? 0;
  const fmt = (p: number) => `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(2)}%`;

  return (
    <div className="flatmap" ref={box}>
      <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label={`Market map: ${u.label} sized by market cap, coloured by today's move`}>
        {layout.map(({ o, tiles }) => {
          const secDim = hl.kind === 'sector' && hl.id !== o.item.sec.id;
          const sp = sectorPct(o.item.sec, STOCKS, quotes);
          const headFs = 11;
          return (
            <g key={o.item.sec.id}>
              <rect x={o.x + 1} y={o.y + 1} width={o.w - 2} height={o.h - 2} rx={4} fill="#0c0f15" stroke="#1d2333" />
              <text x={o.x + 7} y={o.y + 14} fontSize={headFs} fill={secDim ? '#4a4f5c' : '#ffb547'} fontWeight={700} letterSpacing={0.6}>{o.w > 150 ? o.item.sec.name.toUpperCase() : o.w > 85 ? (SHORT_SEC[o.item.sec.id] ?? o.item.sec.name.toUpperCase()) : (o.item.sec.etf || o.item.sec.name.slice(0, 4).toUpperCase())}</text>
              {o.w > 110 && <text x={o.x + o.w - 7} y={o.y + 14} fontSize={headFs} fill={secDim ? '#4a4f5c' : moveCss(sp, cb, 1.2)} textAnchor="end" fontWeight={600}>{fmt(sp)}</text>}
              {tiles.map((t) => {
                const s = t.item.s, p = pctOf(s);
                const dim = secDim || (hl.kind === 'gainers' && !top.has(s)) || (hl.kind === 'losers' && !bottom.has(s));
                const w = t.w - GAP * 2, h = t.h - GAP * 2;
                const fs = Math.min(w / (disp(s).length * 0.66 + 0.6), h / 1.5, 30);
                const pfs = Math.min(fs * 0.62, w / 5);
                const showPct = w >= 38 && h >= 26 && h > fs * 2.3 && pfs >= 7.5;
                return (
                  <g key={s} className="ftile" opacity={dim ? 0.22 : 1}
                    onClick={() => setSymbol(s)}
                    onMouseMove={(e) => setHover({ sym: s, x: e.clientX, y: e.clientY })}
                    onMouseLeave={() => setHover(null)}>
                    <rect x={t.x + GAP} y={t.y + GAP} width={w} height={h} rx={3} fill={moveCss(p, cb)} />
                    {s === symbol && <rect x={t.x + GAP + 1} y={t.y + GAP + 1} width={w - 2} height={h - 2} rx={3} fill="none" stroke="#ffc46b" strokeWidth={2} />}
                    {fs >= 6.5 && <>
                      <text x={t.x + t.w / 2} y={t.y + t.h / 2 + (showPct ? -fs * 0.12 : fs * 0.35)} fontSize={fs} fill="#f6f8fc" textAnchor="middle" fontWeight={700}>{disp(s)}</text>
                      {showPct && <text x={t.x + t.w / 2} y={t.y + t.h / 2 + fs * 0.85} fontSize={pfs} fill="#eef1f7" textAnchor="middle" opacity={0.88}>{fmt(p)}</text>}
                    </>}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
