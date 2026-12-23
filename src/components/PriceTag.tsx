import { useStore } from '../store';
import type { Quote } from '../lib/types';

/** Marks one price that is not live: "saved" for an old real price, "demo" for a made-up one. */
export function PriceTag({ q, always = false }: { q?: Quote; always?: boolean }) {
  const live = useStore((s) => !!s.sources.quotes?.live);
  if (!q) return null;
  if (q.saved) return <span className="tag saved" title="Not in the latest answer: this is the last price it gave">saved</span>;
  if (!q.live && (live || always)) return <span className="tag demo" title="Demo price, not a real one">demo</span>;
  return null; // when every price is demo, the panel heading says so once
}

/** For panel headings: says once that everything in the panel is demo data. */
export function DemoTag() {
  const src = useStore((s) => s.sources.quotes);
  return src && !src.live ? <span className="tag demo" title="Demo prices, not real ones">demo</span> : null;
}
