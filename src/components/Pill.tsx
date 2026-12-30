import { useStore } from '../store';
import { pct } from '../lib/format';
import { signCss } from '../lib/color';
import { MACRO } from '../data/universe';

const RATES = new Set(MACRO.filter((m) => m.kind === 'rate').map((m) => m.s));
/** A signed % move. The sign carries the direction, the colour only repeats it. */
export function Pill({ v, size = 'md' }: { v: number; size?: 'sm' | 'md' | 'lg' }) {
  const cb = useStore((s) => s.colorblind);
  return <span className={`pct pct-${size} num`} style={{ color: signCss(v, cb) }}>{pct(v)}</span>;
}

/** A yield's change in basis points, the way traders quote it (5.07% from 5.04% is +3.0 bp, not +0.60%). */
export function BpPill({ price, prev, size = 'md' }: { price: number; prev: number; size?: 'sm' | 'md' | 'lg' }) {
  const cb = useStore((s) => s.colorblind);
  const raw = Math.round((price - prev) * 1000) / 10, bp = Object.is(raw, -0) ? 0 : raw;
  const text = Math.abs(bp) >= 10 ? Math.abs(bp).toFixed(0) : Math.abs(bp).toFixed(1);
  return <span className={`pct pct-${size} num`} style={{ color: signCss(bp, cb) }}>{bp > 0 ? '+' : bp < 0 ? '\u2212' : ''}{text} bp</span>;
}

/** A symbol's move as traders quote it: basis points for a yield, percent for everything else. */
export function Move({ sym, q, size = 'sm' }: { sym: string; q: { price: number; prev: number; pct: number }; size?: 'sm' | 'md' | 'lg' }) {
  return RATES.has(sym) ? <BpPill price={q.price} prev={q.prev} size={size} /> : <Pill v={q.pct} size={size} />;
}
