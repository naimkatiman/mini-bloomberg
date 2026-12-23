// What the screen and the shared picture may say about where their prices come from.
import type { Quote } from './types';

const stamp = (t: number) => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const RECENT = 5 * 60_000; // prices are asked for every 30 seconds, so older than this means they stopped coming

/**
 * What the picture may say about its prices, judged only by the stocks drawn on it. It gets posted in
 * public, so it never says "Live" (or "close") over old prices, or shows demo ones without a warning.
 */
export function priceLabel(quotes: (Quote | undefined)[], open: boolean, closed: string, now = Date.now()): { demo: boolean; text: string } {
  const real = quotes.filter((q): q is Quote => !!q?.live), missing = quotes.length - real.length;
  if (!real.length || missing > quotes.length / 2) return { demo: true, text: 'Demo data, not real prices' };
  const old = real.filter((q) => q.saved || now - (q.t ?? 0) > RECENT);
  const count = (n: number, word: string) => n ? ` · ${n} ${word}` : '';
  if (old.length > real.length * 0.1) {
    const from = Math.min(...old.map((q) => q.t ?? 0));
    return { demo: false, text: `${from ? `Prices from ${stamp(from)}` : 'Old prices'}${old.length < real.length ? ' or later' : ''}${count(missing, 'missing')}` };
  }
  return { demo: false, text: `${open ? `Live · ${stamp(Math.max(...real.map((q) => q.t ?? 0)))}` : closed}${count(old.length, old.length === 1 ? 'older price' : 'older prices')}${count(missing, 'missing')}` };
}

/** On screen a price that did not come is filled by a demo one, so say that instead of "missing". */
export const onScreen = (text: string) => text.replace(/(\d+) missing/, '$1 on demo prices');

/** The world view mixes open and closed exchanges, so it says "Last moves" instead of "Live · time", and keeps every count after it. */
export function worldLabel(quotes: (Quote | undefined)[], now = Date.now()): { demo: boolean; text: string } {
  const { demo, text } = priceLabel(quotes, true, '', now);
  return { demo, text: onScreen(text.replace(/^Live · [^·]*[^·\s]/, 'Last moves, delayed')) };
}

/** Today's low and high, or null when the price came without its path through the day (then `spark` is only the previous close and the price). */
export function dayRange(q?: Quote): { lo: number; hi: number } | null {
  if (!q || q.spark.length <= 3) return null; // the server sends a series only when it has more than 3 prices
  return { lo: Math.min(q.price, ...q.spark), hi: Math.max(q.price, ...q.spark) };
}
