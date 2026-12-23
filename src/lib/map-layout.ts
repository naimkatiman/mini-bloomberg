// Where every sector and stock goes on the flat map and on the shared picture. A tile's area always follows its
// stocks' size: folding stocks together adds their areas, it never resizes them.
import { disp, type Sector, type Stock } from '../data/universe';
import { STRETCH, squarify, squarifyWide, type Rect } from './treemap';
import { MIN_FS, sectorText, tileText } from './map-text';

export const HEAD = 22, HEAD_TWO = 35;
export type MapTile = Rect & { stocks: Stock[] }; // more than one stock: the "+n more" tile
export type MapSector = Rect & { sec: Sector; head: ReturnType<typeof sectorText>; tiles: MapTile[] };
type Options = { gap: number; secGap: number; fontSize: number; /** Fold stocks whose name would not fit into one tile. */ fold: boolean; /** Smallest size of a name. */ min?: number };

export function layoutMap(sectors: Sector[], stocks: Stock[], capOf: (s: Stock) => number, box: Rect, { gap, secGap, fontSize, fold, min = MIN_FS }: Options): MapSector[] {
  const value = (g: Stock[]) => g.reduce((a, s) => a + Math.sqrt(capOf(s)), 0);
  const groups = sectors.map((sec) => ({ sec, list: stocks.filter((s) => s.sec === sec.id).sort((a, b) => capOf(b) - capOf(a)) }));
  return squarify(groups, (g) => value(g.list), { ...box, w: box.w + secGap, h: box.h + secGap }).map((o) => {
    const w = o.w - secGap, h = o.h - secGap, head = sectorText(o.item.sec, w, fontSize), top = head.two ? HEAD_TWO : HEAD;
    const inner = { x: o.x, y: o.y + top, w: w + gap, h: h - top + gap };
    const cut = (r: Rect & { item: Stock[] }): MapTile => ({ x: r.x, y: r.y, w: Math.max(0, r.w - gap), h: Math.max(0, r.h - gap), stocks: r.item });
    const lay = (g: Stock[][], b: Rect, k: number, sort = true) => squarifyWide(g, value, b, k, sort);
    const named = (f: MapTile[]) => f.every((t) => (t.stocks.length > 1 ? t.w >= 24 && t.h >= 14 : tileText(disp(t.stocks[0].s), t.w, t.h, 28, min).fs > 0));
    const list = o.item.list.map((s) => [s]);
    // All stocks if every name fits, else fold as few of the smallest as it takes. Their tile goes last: in the
    // corner, or along the right or bottom side. A sector too small for any name becomes one tile.
    const ways = function* (): Generator<MapTile[]> {
      for (const k of STRETCH) yield lay(list, inner, k).map(cut);
      for (let n = 2; n < list.length; n++) {
        const kept = list.slice(0, -n), rest = list.slice(-n).flat(), share = value(rest) / value(o.item.list), a = inner.w * (1 - share), b = inner.h * (1 - share);
        for (const k of STRETCH) {
          yield lay([...kept, rest], inner, k, false).map(cut);
          yield [...lay(kept, { ...inner, w: a }, k), { ...inner, x: inner.x + a, w: inner.w - a, item: rest }].map(cut);
          yield [...lay(kept, { ...inner, h: b }, k), { ...inner, y: inner.y + b, h: inner.h - b, item: rest }].map(cut);
        }
      }
      yield [cut({ ...inner, item: o.item.list })];
    };
    let tiles: MapTile[] = [];
    for (tiles of ways()) if (!fold || tiles.length === 1 || named(tiles)) break;
    return { sec: o.item.sec, head, tiles, x: o.x, y: o.y, w, h };
  });
}
