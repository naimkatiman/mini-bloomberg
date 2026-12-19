// Pure colour helpers (no three.js import so the 2D shell stays light).
export const PALETTES = {
  classic: { up: '#20d39a', down: '#ff4d6a', flat: '#3a3f4b', upHi: '#3dffb4', downHi: '#ff2e55', upLo: '#16694f', downLo: '#7a2433' },
  cb: { up: '#3d9bff', down: '#ff9a2e', flat: '#3a3f4b', upHi: '#7cc0ff', downHi: '#ffb35c', upLo: '#1d4e86', downLo: '#7a4a14' },
};
export const palette = (cb: boolean) => (cb ? PALETTES.cb : PALETTES.classic);

const rgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = (c: number[]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
export function mix(a: string, b: string, t: number) {
  const A = rgb(a), B = rgb(b);
  return hex(A.map((v, i) => v + (B[i] - v) * t));
}
/** Diverging colour for a % move, saturating at ±limit. */
export function moveCss(p: number, cb: boolean, limit = 3) {
  // Finviz-style: grey near zero, a clear step by ±limit/6, then brighter up to ±limit and beyond.
  const pal = palette(cb);
  const a = Math.abs(p) / limit, up = p >= 0;
  const lo = up ? pal.upLo : pal.downLo, mid = up ? pal.up : pal.down, hi = up ? pal.upHi : pal.downHi;
  if (a < 0.06) return pal.flat;
  if (a < 0.33) return mix(pal.flat, lo, Math.min(1, (a - 0.06) / 0.12 + 0.45));
  if (a < 1) return mix(lo, mid, (a - 0.33) / 0.67);
  return mix(mid, hi, Math.min(1, (a - 1) / 1));
}
export const signCss = (p: number, cb: boolean) => (p >= 0 ? palette(cb).up : palette(cb).down);
