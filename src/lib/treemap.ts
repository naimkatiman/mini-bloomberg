// Squarified treemap (Bruls, Huizing, van Wijk). Returns rectangles in the given box.
export type Rect = { x: number; y: number; w: number; h: number };
export type Laid<T> = Rect & { item: T };

export function squarify<T>(items: T[], value: (t: T) => number, box: Rect, sort = true): Laid<T>[] {
  const total = items.reduce((s, t) => s + value(t), 0);
  if (!total || !items.length) return [];
  const scale = (box.w * box.h) / total;
  const nodes = items.map((item) => ({ item, a: value(item) * scale }));
  if (sort) nodes.sort((a, b) => b.a - a.a);
  const out: Laid<T>[] = [];
  let { x, y, w, h } = box;
  let row: typeof nodes = [];
  const worst = (r: typeof nodes, side: number) => {
    const s = r.reduce((a, n) => a + n.a, 0);
    const max = Math.max(...r.map((n) => n.a)), min = Math.min(...r.map((n) => n.a));
    return Math.max((side * side * max) / (s * s), (s * s) / (side * side * min));
  };
  const layout = (r: typeof nodes) => {
    const s = r.reduce((a, n) => a + n.a, 0);
    if (w >= h) {
      const cw = s / h; let cy = y;
      for (const n of r) { const nh = n.a / cw; out.push({ x, y: cy, w: cw, h: nh, item: n.item }); cy += nh; }
      x += cw; w -= cw;
    } else {
      const rh = s / w; let cx = x;
      for (const n of r) { const nw = n.a / rh; out.push({ x: cx, y, w: nw, h: rh, item: n.item }); cx += nw; }
      y += rh; h -= rh;
    }
  };
  for (const n of nodes) {
    const side = Math.min(w, h);
    if (row.length === 0 || worst([...row, n], side) <= worst(row, side)) row.push(n);
    else { layout(row); row = [n]; }
  }
  if (row.length) layout(row);
  return out;
}

/** Names are wider than tall: the same areas laid out `k` times wider hold more of them. */
export const STRETCH = [1, 1.4, 1.8, 2.3];
export const squarifyWide = <T,>(items: T[], value: (t: T) => number, box: Rect, k: number, sort = true): Laid<T>[] =>
  squarify(items, value, { ...box, h: box.h * k }, sort).map((r) => ({ ...r, y: box.y + (r.y - box.y) / k, h: r.h / k }));
