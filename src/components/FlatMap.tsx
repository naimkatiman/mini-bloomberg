// Phones get a flat treemap: same layout and colours as the 3D map, sized for thumbs and small screens.
import { useMemo } from 'react';
import { useStore } from '../store';
import { SECTORS, STOCKS, type Stock } from '../data/universe';
import { squarify } from '../lib/treemap';
import { moveCss } from '../lib/color';

const W = 100, H = 150;

export function FlatMap() {
  const quotes = useStore((s) => s.quotes);
  const cb = useStore((s) => s.colorblind);
  const symbol = useStore((s) => s.symbol);
  const hl = useStore((s) => s.highlight);
  const setSymbol = useStore((s) => s.setSymbol);
  const layout = useMemo(() => {
    const capOf = (s: Stock) => quotes[s.s]?.cap ?? s.cap;
    const secs = SECTORS.map((sec) => ({ sec, stocks: STOCKS.filter((s) => s.sec === sec.id) }));
    const outer = squarify(secs, (g) => g.stocks.reduce((a, s) => a + Math.sqrt(capOf(s)), 0), { x: 0, y: 0, w: W, h: H });
    return outer.map((o) => ({ o, tiles: squarify(o.item.stocks, (s) => Math.sqrt(capOf(s)), { x: o.x + 0.4, y: o.y + 4.2, w: o.w - 0.8, h: o.h - 4.6 }) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Object.keys(quotes).length]);
  const pctOf = (s: string) => quotes[s]?.pct ?? 0;
  return (
    <div className="flatmap">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Market map">
        {layout.map(({ o, tiles }) => {
          const dim = hl.kind === 'sector' && hl.id !== o.item.sec.id;
          const sp = pctOf(o.item.sec.etf);
          return (
            <g key={o.item.sec.id} opacity={dim ? 0.25 : 1}>
              <rect x={o.x + 0.2} y={o.y + 0.2} width={o.w - 0.4} height={o.h - 0.4} rx={1} fill="#0d1017" stroke="#1d2333" strokeWidth={0.2} />
              <text x={o.x + 1.2} y={o.y + 3} fontSize={Math.min(2.6, o.w / 9)} fill="#ffb547" fontWeight={700}>{o.item.sec.name.toUpperCase()}</text>
              <text x={o.x + o.w - 1.2} y={o.y + 3} fontSize={Math.min(2.4, o.w / 10)} fill={moveCss(sp, cb, 1)} textAnchor="end">{`${sp >= 0 ? '+' : '−'}${Math.abs(sp).toFixed(2)}%`}</text>
              {tiles.map((t) => {
                const p = pctOf(t.item.s);
                const fs = Math.min(t.w / (t.item.s.length * 0.7 + 1), t.h / 2.6, 4.2);
                return (
                  <g key={t.item.s} onClick={() => setSymbol(t.item.s)} style={{ cursor: 'pointer' }}>
                    <rect x={t.x + 0.15} y={t.y + 0.15} width={t.w - 0.3} height={t.h - 0.3} rx={0.6} fill={moveCss(p, cb)} stroke={t.item.s === symbol ? '#ffc46b' : 'none'} strokeWidth={0.6} />
                    {fs >= 1.6 && <>
                      <text x={t.x + t.w / 2} y={t.y + t.h / 2 - fs * 0.05} fontSize={fs} fill="#f4f6fb" textAnchor="middle" fontWeight={700}>{t.item.s}</text>
                      {t.h > fs * 2.4 && <text x={t.x + t.w / 2} y={t.y + t.h / 2 + fs * 0.95} fontSize={fs * 0.62} fill="#e7ebf3" textAnchor="middle" opacity={0.85}>{`${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(2)}%`}</text>}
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
