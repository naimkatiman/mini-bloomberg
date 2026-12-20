// "Since you last looked": remembers what your watchlist was worth when you left,
// so the next visit opens on what changed instead of on a wall of numbers.
import { useStore } from '../store';

export type Seen = { t: number; live: boolean; px: Record<string, number> };
const KEY = 'mb:seen';
export const GAP_MS = 2 * 3600_000;

export function readSeen(): Seen | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return v && typeof v === 'object' && typeof v.t === 'number' && v.px && typeof v.px === 'object' ? (v as Seen) : null;
  } catch { return null; }
}
export function writeSeen() {
  const st = useStore.getState();
  const live = !!st.sources.quotes?.live;
  if (!st.sources.quotes) return; // nothing loaded yet; keep the old snapshot
  const px: Record<string, number> = {};
  for (const s of st.watchlist) { const q = st.quotes[s]; if (q?.price) px[s] = q.price; }
  try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), live, px } satisfies Seen)); } catch { /* private mode */ }
}

export type Move = { s: string; from: number; to: number; pct: number };
export function movesSince(seen: Seen, quotes: Record<string, { price: number }>, watch: string[]): Move[] {
  return watch
    .filter((s) => seen.px[s] && quotes[s]?.price)
    .map((s) => ({ s, from: seen.px[s], to: quotes[s].price, pct: (quotes[s].price / seen.px[s] - 1) * 100 }))
    .sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}
