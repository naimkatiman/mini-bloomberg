import { memo } from 'react';
/** A small line of today's prices. The dashed rule, when asked for, is the previous close. */
export const Spark = memo(function Spark({ data, color, w = 72, h = 22, base }: { data: number[]; color: string; w?: number; h?: number; base?: number }) {
  if (!data?.length) return <svg width={w} height={h} aria-hidden />;
  const all = base ? [...data, base] : data;
  const lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const y = (v: number) => h - 2 - ((v - lo) / span) * (h - 4);
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${((i / (data.length - 1)) * w).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      {base ? <line x1={0} x2={w} y1={y(base)} y2={y(base)} stroke="#59616d" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" /> : null}
      <path d={d} fill="none" stroke={color} strokeWidth="1.4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
});
