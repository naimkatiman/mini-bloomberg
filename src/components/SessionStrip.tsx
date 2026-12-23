// 48 hours around "now": who is trading, who opens next.
import { useEffect, useState } from 'react';
import { MARKETS } from '../data/universe';
import { isOpen, sessionsBetween } from '../lib/sessions';
import { useStore } from '../store';
import { palette } from '../lib/color';

const ROWS = ['^AXJO', '^N225', '^HSI', '^KLSE', '^BSESN', '^GDAXI', '^FTSE', '^GSPC'];
const NAMES: Record<string, string> = { '^AXJO': 'Sydney', '^N225': 'Tokyo', '^HSI': 'Hong Kong', '^KLSE': 'Kuala Lumpur', '^BSESN': 'Mumbai', '^GDAXI': 'Frankfurt', '^FTSE': 'London', '^GSPC': 'New York' };

export function SessionStrip() {
  const cb = useStore((s) => s.colorblind);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const from = now - 6 * 3600_000, to = now + 42 * 3600_000; // 48 hours, so a weekend still shows Monday
  const W = 320, L = 88, top = 20, rowH = 25, H = top + ROWS.length * rowH + 22;
  const x = (t: number) => L + ((t - from) / (to - from)) * (W - L - 2);
  const green = palette(cb).up;
  // A rule at each local midnight, named by the day that starts there.
  const days: number[] = [];
  const d0 = new Date(from); d0.setHours(24, 0, 0, 0);
  for (let t = d0.getTime(); t < to; t += 86400_000) days.push(t);
  return (
    <figure className="side">
      <figcaption><b>Trading sessions</b><span>48 hours, your local time</span></figcaption>
      <svg className="sessions" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Trading sessions over the next two days. Open now: ${ROWS.filter((s) => isOpen(MARKETS.find((k) => k.s === s)!)).map((s) => NAMES[s]).join(', ') || 'none of these'}`}>
        {days.map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={top - 4} y2={H - 18} stroke="#343a43" /><text x={x(t) + (x(t) > W - 34 ? -4 : 4)} y={H - 5} textAnchor={x(t) > W - 34 ? 'end' : 'start'}>{new Date(t).toLocaleDateString('en-GB', { weekday: 'short' })}</text></g>)}
        {ROWS.map((s, i) => {
          const m = MARKETS.find((k) => k.s === s)!, y = top + i * rowH, open = isOpen(m, new Date(now));
          return (
            <g key={s}>
              <text x={0} y={y + 14} className={open ? 'on' : ''}>{NAMES[s]}</text>
              <line x1={L} x2={W - 2} y1={y + 10} y2={y + 10} stroke="#23272e" />
              {sessionsBetween(m, from, to).map(([a, b]) => {
                const live = a <= now && b > now, w = Math.max(3, x(b) - x(a));
                return live
                  ? <rect key={a} x={x(a)} y={y + 4} width={w} height={12} fill={green} />
                  : <rect key={a} x={x(a) + 0.5} y={y + 4.5} width={w - 1} height={11} fill={b <= now ? '#2a2f37' : '#6b4a14'} stroke={b <= now ? '#59616d' : '#ffb02e'} />;
              })}
            </g>
          );
        })}
        <line x1={x(now)} x2={x(now)} y1={top - 4} y2={H - 18} stroke="#e6e8eb" />
        <text x={x(now)} y={12} textAnchor="middle" className="on">Now</text>
      </svg>
      <p className="side-key"><span><i className="k-open" style={{ background: green }} />Trading now</span><span><i className="k-next" />Upcoming</span></p>
    </figure>
  );
}
