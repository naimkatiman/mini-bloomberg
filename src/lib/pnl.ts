// Profit and loss on what you hold. Kept per currency, because adding ringgit to dollars is wrong.
import type { Holding, Quote } from './types';

export type Pnl = { day: number; total: number; value: number };
export const curOf = (sym: string, q?: Quote) => q?.cur ?? (sym.endsWith('.KL') || sym === '^KLSE' ? 'MYR' : 'USD');

export function positionPnl(h: Holding, q: Quote): Pnl {
  return { day: (q.price - q.prev) * h.qty, total: (q.price - h.cost) * h.qty, value: q.price * h.qty };
}

export function portfolio(holdings: Record<string, Holding>, quotes: Record<string, Quote>) {
  const by: Record<string, Pnl & { cost: number }> = {};
  for (const [s, h] of Object.entries(holdings)) {
    const q = quotes[s]; if (!q) continue;
    const c = curOf(s, q), p = positionPnl(h, q);
    const a = (by[c] ??= { day: 0, total: 0, value: 0, cost: 0 });
    a.day += p.day; a.total += p.total; a.value += p.value; a.cost += h.cost * h.qty;
  }
  return by;
}

const SYM: Record<string, string> = { USD: '$', MYR: 'RM', EUR: '€', GBP: '£', JPY: '¥' };
export function money(v: number, cur = 'USD', signed = true, short = false) {
  const abs = Math.abs(v), sign = signed ? (v > 0 ? '+' : v < 0 ? '−' : '') : v < 0 ? '−' : '';
  const n = abs >= 1e6 ? `${(abs / 1e6).toFixed(2)}M` : abs >= (short ? 10 : 1e4) ? Math.round(abs).toLocaleString('en-US') : abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sign}${SYM[cur] ?? `${cur} `}${n}`;
}
