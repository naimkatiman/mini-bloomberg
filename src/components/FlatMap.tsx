// The flat market map (default view): same data, layout and colours as the 3D map, laid out in screen pixels
// so every label is sized for reading, like Finviz. The 3D city is one toggle away.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { disp, type Stock } from '../data/universe';
import { sectorPct, useUniverse } from '../lib/universe';
import { squarify } from '../lib/treemap';
import { moveCss, signCss } from '../lib/color';
import { fmtMove as fmt, sectorText, tileLines, tileText } from '../lib/map-text';
import { setHover } from '../three/hover';

const HEAD = 22, GAP = 1, SEC_GAP = 3;

export function FlatMap() {
  const quotes = useStore((s) => s.quotes);
  const cb = useStore((s) => s.colorblind);
  const symbol = useStore((s) => s.symbol);
  const hl = useStore((s) => s.highlight);
  const live = useStore((s) => !!s.sources.quotes?.live && !s.sources.quotes.stale);
  const set = useStore((s) => s.set);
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
    const outer = squarify(secs, (g) => g.stocks.reduce((a, s) => a + Math.sqrt(capOf(s)), 0), { x: 0, y: 0, w: size.w + SEC_GAP, h: size.h + SEC_GAP });
    return outer.map((o) => ({ o, tiles: squarify(o.item.stocks, (s) => Math.sqrt(capOf(s)), { x: o.x, y: o.y + HEAD, w: o.w - SEC_GAP + GAP, h: o.h - HEAD - SEC_GAP + GAP }) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capKey, size.w, size.h]);

  const ranked = useMemo(() => STOCKS.map((s) => ({ s: s.s, p: quotes[s.s]?.pct ?? 0 })).sort((a, b) => b.p - a.p), [quotes]);
  const top = new Set(ranked.slice(0, 12).map((x) => x.s)), bottom = new Set(ranked.slice(-12).map((x) => x.s));
  const pctOf = (s: string) => quotes[s]?.pct ?? 0;

  return (
    <div className="flatmap" ref={box}>
      <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label={`Market map: ${u.label} sized by market cap, coloured by today's move`}>
        <defs><pattern id="old-price" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="6" fill="#0a0b0d" opacity="0.5" /></pattern></defs>
        {layout.map(({ o, tiles }) => {
          const sec = o.item.sec, on = hl.kind === 'sector' && hl.id === sec.id;
          const secDim = hl.kind === 'sector' && !on;
          const sp = sectorPct(sec, STOCKS, quotes);
          const W = o.w - SEC_GAP, label = sectorText(sec, W);
          return (
            <g key={sec.id}>
              <g className="fsec" opacity={secDim ? 0.55 : 1} onClick={() => set({ highlight: on ? { kind: 'none' } : { kind: 'sector', id: sec.id } })}>
                <title>{`${sec.name} ${fmt(sp)}: click to ${on ? 'clear the highlight' : 'highlight'}`}</title>
                <rect x={o.x} y={o.y} width={W} height={HEAD} fill="transparent" />
                <text x={o.x + 1} y={o.y + 15} fontSize={12.5} fill={on ? '#fff' : '#ffb02e'} fontWeight={700}>{label.name}</text>
                {label.move && <text x={o.x + W - 1} y={o.y + 15} fontSize={12.5} fill={signCss(sp, cb)} textAnchor="end" fontWeight={500}>{fmt(sp)}</text>}
              </g>
              {tiles.map((t) => {
                const s = t.item.s, q = quotes[s], p = pctOf(s), name = disp(s);
                const dim = secDim || (hl.kind === 'gainers' && !top.has(s)) || (hl.kind === 'losers' && !bottom.has(s));
                const w = Math.max(0, t.w - GAP), h = Math.max(0, t.h - GAP);
                const { fs, pfs, digits } = tileText(name, w, h);
                const cx = t.x + w / 2, y = tileLines(t.y + h / 2, fs, pfs);
                return (
                  <g key={s} className="ftile" opacity={dim ? 0.28 : 1}
                    onClick={() => setSymbol(s)}
                    onMouseMove={(e) => setHover({ sym: s, x: e.clientX, y: e.clientY })}
                    onMouseLeave={() => setHover(null)}>
                    <rect x={t.x} y={t.y} width={w} height={h} fill={moveCss(p, cb)} />
                    {live && q && (q.saved || !q.live) && <rect x={t.x} y={t.y} width={w} height={h} fill="url(#old-price)" />}
                    {s === symbol && <rect x={t.x + 1} y={t.y + 1} width={Math.max(0, w - 2)} height={Math.max(0, h - 2)} fill="none" stroke="#ffb02e" strokeWidth={2} />}
                    {fs > 0 && <text x={cx} y={y.name} fontSize={fs} fill="#fff" textAnchor="middle" fontWeight={700}>{name}</text>}
                    {pfs > 0 && <text x={cx} y={y.move} fontSize={pfs} fill="#fff" textAnchor="middle" fontWeight={500}>{fmt(p, digits)}</text>}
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
