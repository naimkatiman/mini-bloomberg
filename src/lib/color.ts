// Pure colour helpers (no three.js import so the 2D shell stays light).
// `up` and `down` are for text and lines on the dark panels. `fill` is for areas that carry white text
// (map tiles, towers): every step keeps white on it at 4.5:1 or better, which tests/color.test.mjs checks.
export const PALETTES = {
  classic: { up: '#35d98f', down: '#ff6370', fill: { up: ['#0b4d38', '#00754a', '#008552'], down: ['#6a1c28', '#b02432', '#cf2e3c'] } },
  cb: { up: '#6db1ff', down: '#ff9550', fill: { up: ['#173f66', '#1560ad', '#2672c0'], down: ['#5e3a10', '#94540f', '#a95f10'] } },
};
const FLAT = '#2b2f37';
export const palette = (cb: boolean) => (cb ? PALETTES.cb : PALETTES.classic);

const rgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = (c: number[]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
export function mix(a: string, b: string, t: number) {
  const A = rgb(a), B = rgb(b);
  return hex(A.map((v, i) => v + (B[i] - v) * t));
}
/** Diverging fill for a % move: grey near zero, full colour at ±limit, one last step by twice that. */
export function moveCss(p: number, cb: boolean, limit = 3) {
  const [lo, mid, hi] = palette(cb).fill[p >= 0 ? 'up' : 'down'];
  const a = Math.abs(p) / limit;
  if (a < 0.06) return FLAT;
  if (a < 0.33) return mix(FLAT, lo, Math.min(1, (a - 0.06) / 0.12 + 0.45));
  if (a < 1) return mix(lo, mid, (a - 0.33) / 0.67);
  return mix(mid, hi, Math.min(1, a - 1));
}
export const signCss = (p: number, cb: boolean) => (p >= 0 ? palette(cb).up : palette(cb).down);
