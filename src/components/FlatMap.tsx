// The flat market map (default view): same data, layout and colours as the 3D map, laid out in screen pixels
// so every label is sized for reading, like Finviz. The 3D city is one toggle away.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { disp, type Stock } from '../data/universe';
import { sectorPct, useUniverse } from '../lib/universe';
import { moveCss, signCss } from '../lib/color';
import { HEAD, HEAD_TWO, layoutMap } from '../lib/map-layout';
import { MIN_FS, ems, fmtMove as fmt, groupPct, tileLines, tileText } from '../lib/map-text';
import { useMedia } from '../lib/useMedia';
import { setHover } from '../three/hover';
import { SectorList } from './SectorList';

export function FlatMap() {
  const quotes = useStore((s) => s.quotes);
  const cb = useStore((s) => s.colorblind);
  const symbol = useStore((s) => s.symbol);
  const hl = useStore((s) => s.highlight);
  const live = useStore((s) => !!s.sources.quotes?.live && !s.sources.quotes.stale);
  const set = useStore((s) => s.set);
  const touch = useMedia('(hover: none), (max-width: 900px)'), noHover = useMedia('(hover: none)'), narrow = useMedia('(max-width: 900px)');
  const min = useMedia('(max-width: 640px)') ? 10 : MIN_FS; // phones are held closer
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
  const layout = useMemo(
    () => layoutMap(SECTORS, STOCKS, (s: Stock) => quotes[s.s]?.cap ?? s.cap, { x: 0, y: 0, ...size }, { gap: 1, secGap: 6, fontSize: 12.5, fold: true, min }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [capKey, size.w, size.h, min],
  );
  const [list, setList] = useState<string | null>(null); // the sector whose full list is open

  const ranked = useMemo(() => STOCKS.map((s) => ({ s: s.s, p: quotes[s.s]?.pct ?? 0 })).sort((a, b) => b.p - a.p), [quotes]);
  const winners = new Set(ranked.slice(0, 12).map((x) => x.s)), bottom = new Set(ranked.slice(-12).map((x) => x.s));
  const pctOf = (s: string) => quotes[s]?.pct ?? 0;

  return (
    <div className="flatmap" ref={box}>
      <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} role="group" aria-label={`Market map: ${u.label} sized by market cap, coloured by today's move`}>
        <defs><pattern id="old-price" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="6" fill="#0a0b0d" opacity="0.5" /></pattern></defs>
        {layout.map(({ sec, head, tiles, x, y: top, w: W }) => {
          const on = hl.kind === 'sector' && hl.id === sec.id;
          const secDim = hl.kind === 'sector' && !on;
          const sp = sectorPct(sec, STOCKS, quotes);
          const dimmed = (s: string) => secDim || (hl.kind === 'gainers' && !winners.has(s)) || (hl.kind === 'losers' && !bottom.has(s));
          return (
            <g key={sec.id}>
              <g className="fsec" opacity={secDim ? 0.55 : 1} onClick={() => touch ? setList(sec.id) : set({ highlight: on ? { kind: 'none' } : { kind: 'sector', id: sec.id } })}>
                {/* A finger gets the sector's list, which also reaches the smallest tiles; the menu below still highlights. */}
                <title>{`${sec.name} ${fmt(sp)}: ${touch ? 'open the list' : `click to ${on ? 'clear the highlight' : 'highlight'}`}`}</title>
                <rect x={x} y={top} width={W} height={head.two ? HEAD_TWO : HEAD} fill="transparent" />
                <text x={x} y={top + 15} fontSize={12.5} fill={on ? '#fff' : '#ffb02e'} fontWeight={700}>{head.name}</text>
                <text x={x + head.dx} y={top + (head.two ? 29 : 15)} fontSize={12.5} fill={signCss(sp, cb)} fontWeight={500}>{fmt(sp, head.digits)}</text>
              </g>
              {tiles.map((t) => {
                const s = t.stocks[0].s, { w, h } = t, cx = t.x + w / 2;
                if (t.stocks.length > 1) {
                  const n = t.stocks.length, all = tiles.length === 1, gp = groupPct(t.stocks, quotes), open = () => { setHover(null); setList(sec.id); };
                  const word = all ? `${n} stocks` : `+${n} more`, label = w >= ems(word) * 11 + 4 ? word : all ? `${n}` : `+${n}`;
                  const two = gp != null && h >= 29 && w >= ems('+0.0%') * 11 + 2, y = tileLines(t.y + h / 2, 11, two ? 11 : 0);
                  return (
                    <g key="more" className="ftile" role="button" tabIndex={0} aria-label={`${n} ${all ? 'stocks' : 'more'} in ${sec.name}${gp != null ? `, together ${fmt(gp)}` : ''}: open the list`} opacity={t.stocks.every((x) => dimmed(x.s)) ? 0.28 : 1}
                      onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); open(); } }}>
                      <title>{t.stocks.map((x) => `${disp(x.s)} ${fmt(pctOf(x.s))}`).join('\n')}</title>
                      <rect x={t.x} y={t.y} width={w} height={h} fill={gp == null ? '#20242b' : moveCss(gp, cb)} />
                      {live && t.stocks.some((x) => { const q = quotes[x.s]; return q && (q.saved || !q.live); }) && <rect x={t.x} y={t.y} width={w} height={h} fill="url(#old-price)" />}
                      <rect x={t.x + 2.5} y={t.y + 2.5} width={Math.max(0, w - 5)} height={Math.max(0, h - 5)} fill="none" stroke="#fff" strokeOpacity={0.4} strokeDasharray="2 2" />
                      {t.stocks.some((x) => x.s === symbol) && <rect x={t.x + 1} y={t.y + 1} width={Math.max(0, w - 2)} height={Math.max(0, h - 2)} fill="none" stroke="#ffb02e" strokeWidth={2} />}
                      <text x={cx} y={y.name} fontSize={11} fill="#fff" textAnchor="middle" fontWeight={500}>{label}</text>
                      {two && <text x={cx} y={y.move} fontSize={11} fill="#fff" textAnchor="middle" fontWeight={500}>{fmt(gp!, w >= ems('+0.00%') * 11 + 4 ? 2 : 1)}</text>}
                    </g>
                  );
                }
                const q = quotes[s], p = pctOf(s), name = disp(s);
                const { fs, pfs, digits } = tileText(name, w, h, 28, min), y = tileLines(t.y + h / 2, fs, pfs);
                return (
                  <g key={s} className="ftile" opacity={dimmed(s) ? 0.28 : 1}
                    onClick={() => { setSymbol(s); if (noHover) setHover(null); if (narrow) showChart(); }}
                    onMouseMove={noHover ? undefined : (e) => setHover({ sym: s, x: e.clientX, y: e.clientY })}
                    onMouseLeave={noHover ? undefined : () => setHover(null)}>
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
      {list && <SectorList id={list} onClose={() => setList(null)} />}
    </div>
  );
}

/** On a phone the chart sits under the map, so a tap on a tile brings the quote and chart into view instead of leaving a hover box over the map. */
function showChart() {
  requestAnimationFrame(() => (document.querySelector('.card') ?? document.querySelector('.under'))?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }));
}
