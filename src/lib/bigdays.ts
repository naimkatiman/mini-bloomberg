// The biggest daily moves on a chart, and what was published that day. Describes what happened; no advice.
import type { Candle } from './types';

export type Headline = { title: string; url?: string; src?: string; t: number };
export type BigDay = { time: number; day: string; pct: number };

const TZ = (s: string) => (s.endsWith('.KL') ? 'Asia/Kuala_Lumpur' : s.endsWith('-USD') ? 'UTC' : 'America/New_York');
/** The trading day a bar belongs to, in that market's own time zone (the server files headlines the same way). */
export const dayOf = (tMs: number, sym: string) => new Date(tMs).toLocaleDateString('en-CA', { timeZone: TZ(sym) });

/** Up to `n` of the biggest close-to-close moves, at least 1% and clearly bigger than a usual day. Oldest first. */
export function bigDays(c: Candle[], sym: string, n = 5): BigDay[] {
  if (c.length < 10) return [];
  const moves = c.slice(1).map((k, i) => ({ time: k.time, day: dayOf(k.time * 1000, sym), pct: (k.close / c[i].close - 1) * 100 }));
  const abs = moves.map((m) => Math.abs(m.pct)).sort((a, b) => a - b);
  const usual = abs[Math.floor(abs.length / 2)] || 0;
  return moves.filter((m) => Math.abs(m.pct) >= Math.max(1, usual * 2)).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, n).sort((a, b) => a.time - b.time);
}
