import { useStore } from '../store';
import { pct } from '../lib/format';
import { signCss } from '../lib/color';
/** A signed % move. The sign carries the direction, the colour only repeats it. */
export function Pill({ v, size = 'md' }: { v: number; size?: 'sm' | 'md' | 'lg' }) {
  const cb = useStore((s) => s.colorblind);
  return <span className={`pct pct-${size} num`} style={{ color: signCss(v, cb) }}>{pct(v)}</span>;
}
