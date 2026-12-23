// How far each alert is from firing. Plain arithmetic on the price on screen; no advice.
import type { Alert, Quote } from './types';

/** The move, in percent, the price still needs for the alert to fire: +2.1 means up 2.1%. 0 or past means it should fire. */
export const toGo = (a: Pick<Alert, 'op' | 'px'>, price: number) => ((a.px - price) / price) * 100;

export type Pending = { a: Alert; price?: number; move?: number; away?: number; real: boolean; kind?: 'live' | 'saved' | 'demo' };

/** Alerts not yet fired, nearest first. Those without a price go last. */
export function pendingAlerts(alerts: Alert[], quotes: Record<string, Quote>): Pending[] {
  return alerts.filter((a) => !a.fired).map((a): Pending => {
    const q = quotes[a.s];
    if (!q?.price) return { a, real: false };
    const move = toGo(a, q.price);
    return { a, price: q.price, move, away: Math.abs(move), real: !!q.live && !q.saved, kind: !q.live ? 'demo' : q.saved ? 'saved' : 'live' };
  }).sort((x, y) => (x.away ?? Infinity) - (y.away ?? Infinity));
}

/** "up 2.1%" / "down 0.4%" / "at the level now". */
export const moveText = (move: number) => (Math.abs(move) < 0.05 ? 'at the level now' : `${move > 0 ? 'up' : 'down'} ${Math.abs(move).toFixed(Math.abs(move) < 10 ? 1 : 0)}%`);
