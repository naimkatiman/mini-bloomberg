// 24 hours around "now": who is trading, who opens next. Reads without words.
import { useEffect, useState } from 'react';
import { MARKETS } from '../data/universe';
import { sessionsBetween } from '../lib/sessions';

const ROWS = ['^AXJO', '^N225', '^HSI', '^KLSE', '^BSESN', '^GDAXI', '^FTSE', '^GSPC'];
const NAMES: Record<string, string> = { '^AXJO': 'SYD', '^N225': 'TYO', '^HSI': 'HKG', '^KLSE': 'KUL', '^BSESN': 'BOM', '^GDAXI': 'FRA', '^FTSE': 'LON', '^GSPC': 'NYC' };

export function SessionStrip() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const from = now - 6 * 3600_000, to = now + 42 * 3600_000; // 48 hours, so a weekend still shows Monday
  const W = 330, L = 38, rowH = 17, H = ROWS.length * rowH + 22;
  const x = (t: number) => L + ((t - from) / (to - from)) * (W - L - 4);
  const ticks: number[] = [];
  for (let t = Math.ceil(from / 43200_000) * 43200_000; t < to - 3600_000; t += 43200_000) ticks.push(t);
  return (
    <svg className="sessions stat" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-label="Trading sessions over the next two days">
      {ROWS.map((s, i) => {
        const m = MARKETS.find((k) => k.s === s)!;
        const y = 4 + i * rowH;
        return (
          <g key={s}>
            <text x={2} y={y + 10}>{NAMES[s]}</text>
            <rect x={L} y={y + 3} width={W - L - 4} height={8} rx={4} fill="#151a24" />
            {sessionsBetween(m, from, to).map(([a, b]) => {
              const live = a <= now && b > now;
              return <rect key={a} x={x(a)} y={y + 2} width={Math.max(2, x(b) - x(a))} height={10} rx={4} fill={live ? '#20d39a' : '#ffb547'} opacity={live ? 1 : 0.55} />;
            })}
          </g>
        );
      })}
      {ticks.map((t) => <text key={t} x={x(t)} y={H - 2} textAnchor="middle">{`${new Date(t).toLocaleDateString('en-GB', { weekday: 'short' })} ${new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`}</text>)}
      <line x1={x(now)} x2={x(now)} y1={0} y2={H - 12} stroke="#fff" strokeWidth={1.2} />
      <text x={x(now) + 3} y={H - 12} fill="#fff" style={{ fill: '#fff' }}>now</text>
    </svg>
  );
}
