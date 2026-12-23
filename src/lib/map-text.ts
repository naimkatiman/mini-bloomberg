// What fits on a map tile, shared by the flat map and the shared picture so both read the same.
import type { Sector } from '../data/universe';

export const MIN_FS = 11;
const SHORT: Record<string, string> = { tech: 'Tech', comm: 'Comm.', disc: 'Cons. disc.', fin: 'Financials', health: 'Health', ind: 'Indust.', staples: 'Staples', energy: 'Energy', util: 'Utils', re: 'Real est.', mat: 'Mater.', 'my-fin': 'Financials', 'my-plant': 'Plant.', 'my-build': 'Constr.', 'my-health': 'Health', 'my-ind': 'Indust.' };

/** Rough width of a semibold Inter label, in ems: enough to know whether it fits. */
export const ems = (s: string) => [...s].reduce((a, c) => a + (/[MW]/.test(c) ? 0.92 : /[IJ1.\-]/.test(c) ? 0.42 : /[a-z]/.test(c) ? 0.58 : 0.74), 0);
export const fmtMove = (p: number) => `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(2)}%`;

/** Text sizes for one tile. `fs` is 0 when the name would be too small to read; `pfs` is 0 when the move does not fit. */
export function tileText(name: string, w: number, h: number, max = 20) {
  const room = Math.min((w - 10) / ems(name), h / 1.4, max);
  const fs = room >= MIN_FS ? room : Math.min((w - 2) / ems(name), h / 1.1) >= MIN_FS ? MIN_FS : 0; // small tiles may use their full width
  const pfs = Math.min(Math.max(MIN_FS, fs * 0.62), 15);
  return { fs, pfs: fs && w - 4 >= pfs * 3.75 && h >= fs + pfs + 8 ? pfs : 0 };
}

/** The longest sector name that fits, with room for its move when possible. */
export function sectorText(sec: Sector, w: number, size = 12.5) {
  const names = [sec.name, SHORT[sec.id] ?? sec.name];
  const withMove = names.find((n) => ems(n) * size + size * 4 < w);
  return { name: withMove ?? names.find((n) => ems(n) * size < w) ?? (ems(sec.etf || 'WWWWWWWW') * size < w ? sec.etf : ''), move: !!withMove };
}
