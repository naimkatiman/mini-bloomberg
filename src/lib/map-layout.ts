// Where every sector and stock goes on the flat map and on the shared picture.
import { disp, type Sector, type Stock } from '../data/universe';
import { squarify, type Rect } from './treemap';
import { sectorText, tileText } from './map-text';

export const HEAD = 22, HEAD_TWO = 35;
export type MapTile = Rect & { stocks: Stock[] }; // more than one stock: the "+n more" tile
export type MapSector = Rect & { sec: Sector; head: ReturnType<typeof sectorText>; tiles: MapTile[] };
type Options = { gap: number; secGap: number; fontSize: number; /** Smallest side of a "+n more" tile; 0 never merges. */ more: number };

export function layoutMap(sectors: Sector[], stocks: Stock[], capOf: (s: Stock) => number, box: Rect, { gap, secGap, fontSize, more }: Options): MapSector[] {
  const value = (g: Stock[]) => g.reduce((a, s) => a + Math.sqrt(capOf(s)), 0);
  const groups = sectors.map((sec) => ({ sec, list: stocks.filter((s) => s.sec === sec.id).sort((a, b) => capOf(b) - capOf(a)) }));
  return squarify(groups, (g) => value(g.list), { ...box, w: box.w + secGap, h: box.h + secGap }).map((o) => {
    const w = o.w - secGap, h = o.h - secGap, head = sectorText(o.item.sec, w, fontSize), top = head.two ? HEAD_TWO : HEAD;
    const inner = { x: o.x, y: o.y + top, w: w + gap, h: h - top + gap };
    const cut = (r: Rect & { item: Stock[] }): MapTile => ({ x: r.x, y: r.y, w: Math.max(0, r.w - gap), h: Math.max(0, r.h - gap), stocks: r.item });
    const named = (t: MapTile) => t.stocks.length > 1 || tileText(disp(t.stocks[0].s), t.w, t.h).fs > 0;
    const list = o.item.list.map((s) => [s]);
    let tiles = squarify(list, value, inner).map(cut);
    if (more && !tiles.every(named)) {
      const least = Math.min(0.5, (more + 4) ** 2 / (inner.w * inner.h)), roomy = (t: MapTile) => Math.min(t.w, t.h) >= more;
      // Fold as few of the smallest stocks as it takes until every name left can be read. The tile for the rest
      // goes in the corner, or along the right or bottom side; a sector too small for any name becomes one tile.
      const folds = (n: number): MapTile[][] => {
        const kept = list.slice(0, -n), rest = list.slice(-n).flat(), sum = value(kept.flat());
        const share = Math.max(value(rest) / (sum + value(rest)), least), a = inner.w * (1 - share), b = inner.h * (1 - share);
        const size = (g: Stock[]) => (g === rest ? (sum * share) / (1 - share) : value(g));
        const beside = (left: Rect, last: Rect) => [...squarify(kept, value, left), { ...last, item: rest }].map(cut);
        return [
          squarify([...kept, rest], size, inner, false).map(cut),
          beside({ ...inner, w: a }, { ...inner, x: inner.x + a, w: inner.w - a }),
          beside({ ...inner, h: b }, { ...inner, y: inner.y + b, h: inner.h - b }),
        ].filter((f) => f.every(named));
      };
      const all = list.slice(2).flatMap((_, i) => folds(i + 2)), big = (f: MapTile[]) => roomy(f.find((t) => t.stocks.length > 1)!);
      tiles = all.find(big) ?? all[0] ?? [cut({ ...inner, item: list.flat() })];
    }
    return { sec: o.item.sec, head, tiles, x: o.x, y: o.y, w, h };
  });
}
