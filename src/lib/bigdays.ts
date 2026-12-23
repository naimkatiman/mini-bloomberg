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

/** True when a headline prints a move that differs from the day's close-to-close move, usually because it was written during the day. */
export const otherFigure = (title: string, pct: number) => { const m = title.match(/(\d+(?:\.\d+)?)\s?%/); return !!m && Math.abs(+m[1] - Math.abs(pct)) > 0.4; };

const UP = /\b(jump|jumps|jumped|surge|surges|surged|soar|soars|soared|rall(y|ies|ied)|climb|climbs|climbed|rise|rises|rose|gain|gains|gained|rebound|rebounds|rebounded|pop|pops|spike|spikes|higher|record high|beats?)\b/i;
const DOWN = /\b(fall|falls|fell|drop|drops|dropped|slide|slides|slid|sink|sinks|sank|plunge|plunges|plunged|tumble|tumbles|tumbled|slump|slumps|slumped|sell-?off|lower|misses?|cuts?|warns?)\b/i;
const CAUSE = /\b(why|after|on|as|amid|earnings|results|profit|revenue|guidance|forecast|outlook|downgrade|upgrade|deal|acquisition|ruling|probe|lawsuit|launch|tariffs?|rate)\b/i;
const NOISE = /\$\d[\d,]* in|\bvs\.?\b|\b(buy|avoid|sell) (1|one|the other)\b|\b(should you|is it time|buy now|best .* to buy|could be worth|prediction|here'?s why .* (buy|own)|\d+ reasons?)\b|\?$/i;
/** Orders a day's headlines so the one most likely to say why it moved comes first: a move word in the same direction, a cause, no listicle. */
export function rankHeadlines<T extends { title: string; src?: string }>(list: T[], pct: number, bait: (t: string) => boolean = () => false): T[] {
  const score = (t: string) => (pct >= 0 ? (UP.test(t) ? 3 : DOWN.test(t) ? -1 : 0) : (DOWN.test(t) ? 3 : UP.test(t) ? -1 : 0)) + (CAUSE.test(t) ? 1 : 0) - (NOISE.test(t) ? 3 : 0) - (bait(t) ? 5 : 0);
  return list.map((h, i) => ({ h, i, s: score(h.title) - (/motley fool/i.test(h.src ?? '') ? 2 : 0) })).filter((x) => x.s > -4).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.h);
}
