import { useStore } from '../store';
import { pct } from '../lib/format';
import { palette } from '../lib/color';
export function Pill({ v, size = 'md' }: { v: number; size?: 'sm' | 'md' | 'lg' }) {
  const cb = useStore((s) => s.colorblind);
  const p = palette(cb);
  const c = v >= 0 ? p.up : p.down;
  return <span className={`pill pill-${size}`} style={{ color: c, background: `${c}1f`, borderColor: `${c}40` }}>{pct(v)}</span>;
}
