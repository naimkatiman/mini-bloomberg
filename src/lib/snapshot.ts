// "Share today's map": draws the market map as a 1200x675 picture (the size social posts use),
// with the date, breadth and where it came from, then shares, copies or downloads it.
import { useStore } from '../store';
import { priceLabel } from './price-label';
import { UNIVERSES, disp, type Stock } from '../data/universe';
import { squarify } from './treemap';
import { moveCss, signCss } from './color';
import { fmtMove, sectorText, tileLines, tileText } from './map-text';
import { marketOf, sectorPct } from './universe';
import { isOpen, lastCloseLabel } from './sessions';

const W = 1200, H = 675, TOP = 74, BOTTOM = 40, SIDE = 18, HEAD = 22, GAP = 1, SEC_GAP = 4;
const MONO = "'JetBrains Mono Variable', ui-monospace, Menlo, monospace";
const SANS = "'Inter Variable', system-ui, sans-serif";

export { priceLabel };

export function drawSnapshot(): HTMLCanvasElement {
  const st = useStore.getState();
  const u = UNIVERSES[st.universe], cb = st.colorblind, m = marketOf(u);
  const { demo, text: when } = priceLabel(u.stocks.map((s) => st.quotes[s.s]), isOpen(m), lastCloseLabel(m));
  // On a picture of real prices, a stock without one is left grey instead of showing its demo price.
  const q = demo ? st.quotes : Object.fromEntries(Object.entries(st.quotes).filter(([, x]) => x.live));
  const c = document.createElement('canvas');
  c.width = W * 2; c.height = H * 2;
  const g = c.getContext('2d')!;
  g.scale(2, 2);
  g.fillStyle = '#0a0b0d'; g.fillRect(0, 0, W, H);

  // Header: brand, what this is, breadth.
  const rows = u.stocks.map((s) => q[s.s]).filter(Boolean);
  const up = rows.filter((x) => x.pct > 0).length, down = rows.filter((x) => x.pct < 0).length;
  g.fillStyle = '#ffb02e'; [10, 16, 22].forEach((h, i) => { g.fillRect(SIDE + i * 8, 40 - h, 5, h); });
  g.font = `700 20px ${SANS}`; g.fillStyle = '#e6e8eb'; g.fillText('mini', SIDE + 30, 38);
  g.fillStyle = '#ffb02e'; g.fillText('bloomberg', SIDE + 30 + g.measureText('mini').width, 38);
  g.font = `600 15px ${SANS}`; g.fillStyle = '#e6e8eb'; g.textAlign = 'right';
  g.fillText(`${u.label} · ${when}`, W - SIDE, 30);
  g.font = `500 14px ${SANS}`; g.fillStyle = '#a0a6b0';
  g.fillText(`${up} up · ${down} down${demo ? ' · demo data' : ''}`, W - SIDE, 52);
  g.textAlign = 'left';

  // The map, laid out exactly like the flat map.
  const capOf = (s: Stock) => q[s.s]?.cap ?? s.cap;
  const box = { x: SIDE, y: TOP - 6, w: W - SIDE * 2 + SEC_GAP, h: H - TOP - BOTTOM + 6 };
  const secs = u.sectors.map((sec) => ({ sec, stocks: u.stocks.filter((s) => s.sec === sec.id) }));
  for (const o of squarify(secs, (x) => x.stocks.reduce((a, s) => a + Math.sqrt(capOf(s)), 0), box)) {
    const sp = sectorPct(o.item.sec, u.stocks, q), w0 = o.w - SEC_GAP, head = sectorText(o.item.sec, w0, 13);
    g.font = `700 13px ${MONO}`; g.fillStyle = '#ffb02e';
    g.fillText(head.name, o.x, o.y + 15);
    if (head.move && o.item.stocks.some((s) => q[s.s])) { g.textAlign = 'right'; g.fillStyle = signCss(sp, cb); g.fillText(fmtMove(sp), o.x + w0, o.y + 15); g.textAlign = 'left'; }
    for (const t of squarify(o.item.stocks, (s) => Math.sqrt(capOf(s)), { x: o.x, y: o.y + HEAD, w: w0 + GAP, h: o.h - HEAD - SEC_GAP + GAP })) {
      const s = t.item.s, p = q[s]?.pct ?? 0, w = t.w - GAP, h = t.h - GAP, label = disp(s), cx = t.x + w / 2, cy = t.y + h / 2;
      g.fillStyle = moveCss(p, cb); g.fillRect(t.x, t.y, w, h);
      const { fs, pfs, digits } = tileText(label, w, h, 34), showPct = pfs > 0 && !!q[s];
      if (!fs) continue;
      const y = tileLines(cy, fs, showPct ? pfs : 0);
      g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `700 ${fs}px ${MONO}`;
      g.fillText(label, cx, y.name);
      if (showPct) { g.font = `500 ${pfs}px ${MONO}`; g.fillText(fmtMove(p, digits), cx, y.move); }
      g.textAlign = 'left';
    }
  }

  // Never let a demo picture pass for real prices once it's been shared.
  if (demo) {
    g.save(); g.translate(W / 2, (TOP + H - BOTTOM) / 2); g.rotate(-0.18);
    g.font = `800 64px ${SANS}`; g.textAlign = 'center'; g.fillStyle = 'rgba(255,176,46,0.9)'; g.strokeStyle = 'rgba(6,7,10,0.9)'; g.lineWidth = 8;
    g.strokeText('DEMO DATA · NOT REAL PRICES', 0, 20); g.fillText('DEMO DATA · NOT REAL PRICES', 0, 20);
    g.restore(); g.textAlign = 'left';
  }

  // Footer: how to read it, and where it comes from.
  g.font = `400 13px ${SANS}`; g.fillStyle = '#a0a6b0';
  g.fillText('Size = market cap · Colour = today\u2019s move · Delayed data from free sources', SIDE, H - 16);
  g.textAlign = 'right'; g.fillStyle = '#e6e8eb';
  g.fillText('Free and open source · github.com/naimkatiman/mini-bloomberg', W - SIDE, H - 16);
  g.textAlign = 'left';
  return c;
}

export async function shareSnapshot() {
  const st = useStore.getState();
  await document.fonts?.ready;
  const blob = await new Promise<Blob | null>((ok) => drawSnapshot().toBlob(ok, 'image/png'));
  if (!blob) return st.toast({ title: 'Could not make the picture', tone: 'neg' });
  const name = `market-map-${st.universe}-${new Date().toISOString().slice(0, 10)}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file], title: 'Today\u2019s market map' }); return; } catch { /* cancelled: fall through to download */ }
  }
  let copied = false;
  try { await navigator.clipboard?.write?.([new ClipboardItem({ 'image/png': blob })]); copied = true; } catch { /* not allowed here */ }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  st.toast({ title: copied ? 'Map copied and saved' : 'Map saved', body: copied ? 'Paste it straight into a post or chat' : name, tone: 'pos' });
}
