// What fits on a map tile, shared by the flat map and the shared picture so both read the same.
import type { Sector, Stock } from '../data/universe';
import type { Quote } from './types';

export const MIN_FS = 11;
const SHORT: Record<string, string> = { tech: 'Tech', comm: 'Comm.', disc: 'Cons. disc.', fin: 'Financials', health: 'Health', ind: 'Indust.', staples: 'Staples', energy: 'Energy', util: 'Utils', re: 'REITs', mat: 'Mater.', 'my-fin': 'Financials', 'my-plant': 'Plant.', 'my-build': 'Constr.', 'my-health': 'Health', 'my-ind': 'Indust.' };

/** Width of a label in ems. Every map label is JetBrains Mono, whose letters are all 0.6 em wide. */
export const ems = (s: string) => s.length * 0.6;
export const fmtMove = (p: number, digits = 2) => `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(Math.abs(p) >= 10 ? 1 : digits)}%`;

/** Text sizes for one tile. `fs` is 0 when the name would be too small to read; `pfs` is 0 when not even a one-decimal move fits. */
export function tileText(name: string, w: number, h: number, max = 28, min = MIN_FS) {
  const room = Math.min((w - 10) / ems(name), h / 1.4, max);
  let fs = room >= min ? room : Math.min((w - 2) / ems(name), h / 1.1) >= min ? min : 0; // small tiles may use their full width
  const two = fs > 0 && h >= min * 2 + 6, full = w - 4 >= ems('+0.00%') * min;
  if (!two || (!full && w - 2 < ems('+0.0%') * min)) return { fs, pfs: 0, digits: 2 };
  fs = Math.min(fs, Math.max(min, (h - 14) / 1.7)); // room for both lines and some air
  return { fs, pfs: full ? Math.min(Math.max(min, fs * 0.6), (w - 4) / ems('+0.00%'), 16) : min, digits: full ? 2 : 1 };
}

/** The cap-weighted move of a few stocks, or null when a price or a market cap that belongs to it is missing. */
export function groupPct(stocks: Stock[], quotes: Record<string, Quote>) {
  let w = 0, v = 0;
  for (const s of stocks) {
    const q = quotes[s.s], c = q?.cap ?? (q?.live ? undefined : s.cap);
    if (!q || !c) return null;
    w += c; v += c * q.pct;
  }
  return w ? v / w : null;
}

/** Baselines that centre the one or two lines on `cy` (capitals and figures are 0.73 em tall). */
export function tileLines(cy: number, fs: number, pfs: number) {
  const gap = pfs ? Math.max(3, fs * 0.22) : 0, top = cy - (fs * 0.73 + gap + pfs * 0.73) / 2;
  return { name: top + fs * 0.73, move: top + fs * 0.73 + gap + pfs * 0.73 };
}

/**
 * A sector heading: the name with its own move right behind it, and clear space before the next sector.
 * When both do not fit on one line the move goes under the name (`two`), so no sector is left without its figure.
 */
export function sectorText(sec: Sector, w: number, size = 12.5) {
  const short = SHORT[sec.id] ?? sec.name;
  const fits = (n: string, digits: number) => (ems(n) + 0.6 + ems(digits === 2 ? '+0.00%' : '+0.0%') + 0.5) * size <= w;
  for (const [name, digits] of [[sec.name, 2], [short, 2], [short, 1]] as const) if (fits(name, digits)) return { name, digits, two: false, dx: (ems(name) + 0.6) * size };
  return { name: [sec.name, short].find((n) => (ems(n) + 0.6) * size <= w) ?? sec.etf, digits: 2, two: true, dx: 0 };
}
