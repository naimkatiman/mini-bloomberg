import { useStore } from '../store';
import type { Quote } from '../lib/types';

/** Marks one price that is not live: "saved" for an old real price, "demo" for a made-up one, and the day for a real rate that comes once a day. */
export function PriceTag({ q, always = false }: { q?: Quote; always?: boolean }) {
  const mixed = useStore((s) => !!s.sources.quotes?.live || !!s.sources.quotes?.real);
  if (!q) return null;
  if (q.saved) return <span className="tag saved" title="Not in the latest answer: this is the last price it gave">saved</span>;
  if (q.live && q.daily) return <span className="tag daily" title="A real rate, published once a day">{new Date(q.daily).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</span>;
  if (!q.live && (mixed || always)) return <span className="tag demo" title="Demo price, not a real one">demo</span>;
  return null; // when every price is demo, the badge in the top bar and the line above the map say so
}
