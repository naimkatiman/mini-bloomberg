import { useEffect } from 'react';
import { useHover, setHover } from '../three/hover';
import { useStore } from '../store';
import { STOCK_BY_SYMBOL, disp, nameOf } from '../data/universe';
import { cap, px } from '../lib/format';
import { Pill } from './Pill';

export function HoverCard() {
  const h = useHover((s) => s.h);
  const q = useStore((s) => (h?.sym ? s.quotes[h.sym] : undefined));
  const why = useStore((s) => (h?.sym ? s.news.find((n) => n.syms.includes(h.sym!) && n.kind !== 'alert') : undefined));
  useEffect(() => { const f = () => setHover(null); window.addEventListener('mb:clear-hover', f); return () => window.removeEventListener('mb:clear-hover', f); }, []);
  if (!h) return null;
  const st = h.sym ? STOCK_BY_SYMBOL.get(h.sym) : undefined;
  const left = Math.min(window.innerWidth - 240, h.x + 16), top = Math.min(window.innerHeight - 150, h.y + 16);
  return (
    <div className="hovercard" style={{ left, top }}>
      <div className="hc-title">{h.title ?? <><b>{disp(h.sym!)}</b> <span>{nameOf(h.sym!)}</span></>}</div>
      {h.lines ? (
        <dl>{h.lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl>
      ) : q ? (
        <div className="hc-row"><span className="num">{px(q.price)}</span><Pill v={q.pct} size="sm" /><span className="muted">{cap(q.cap ?? st?.cap)}</span></div>
      ) : null}
      {why && <div className="hc-why">{why.title}</div>}
      {!h.lines && <div className="hc-hint">Click to chart</div>}
    </div>
  );
}
