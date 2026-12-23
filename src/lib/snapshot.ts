// "Share today's map": draws the market map as a 1200x675 picture (the size social posts use),
// with the date, breadth and where it came from, then shares, copies or downloads it.
import { useStore } from '../store';
import type { Quote } from './types';
import { UNIVERSES, disp, type Stock } from '../data/universe';
import { squarify } from './treemap';
import { moveCss } from './color';
import { marketOf, sectorPct } from './universe';
import { isOpen, lastCloseLabel } from './sessions';

const W = 1200, H = 675, TOP = 74, BOTTOM = 44, SIDE = 18, HEAD = 22, PAD = 3, GAP = 1.5;
const MONO = "'JetBrains Mono Variable', ui-monospace, Menlo, monospace";
const SANS = "'Inter Variable', system-ui, sans-serif";

const stamp = (t: number) => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const RECENT = 5 * 60_000; // prices are asked for every 30 seconds, so older than this means they stopped coming

/**
 * What the picture may say about its prices, judged only by the stocks drawn on it. It gets posted in
 * public, so it never says "Live" (or "close") over old prices, or shows demo ones without a warning.
 */
export function priceLabel(quotes: (Quote | undefined)[], open: boolean, closed: string, now = Date.now()): { demo: boolean; text: string } {
  const real = quotes.filter((q): q is Quote => !!q?.live), missing = quotes.length - real.length;
  if (!real.length || missing > quotes.length / 2) return { demo: true, text: 'Demo data, not real prices' };
  const old = real.filter((q) => q.saved || now - (q.t ?? 0) > RECENT);
  const count = (n: number, word: string) => n ? ` · ${n} ${word}` : '';
  if (old.length > real.length * 0.1) {
    const from = Math.min(...old.map((q) => q.t ?? 0));
    return { demo: false, text: `${from ? `Prices from ${stamp(from)}` : 'Old prices'}${old.length < real.length ? ' or later' : ''}${count(missing, 'missing')}` };
  }
  return { demo: false, text: `${open ? `Live · ${stamp(Math.max(...real.map((q) => q.t ?? 0)))}` : closed}${count(old.length, old.length === 1 ? 'older price' : 'older prices')}${count(missing, 'missing')}` };
}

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
  g.fillStyle = '#06070a'; g.fillRect(0, 0, W, H);

  // Header: brand, what this is, breadth.
  const rows = u.stocks.map((s) => q[s.s]).filter(Boolean);
  const up = rows.filter((x) => x.pct > 0).length, down = rows.filter((x) => x.pct < 0).length;
  g.fillStyle = '#ffb547'; [10, 16, 22].forEach((h, i) => { g.fillRect(SIDE + i * 8, 40 - h, 5, h); });
  g.font = `700 20px ${SANS}`; g.fillStyle = '#e8ebf2'; g.fillText('mini', SIDE + 30, 38);
  g.fillStyle = '#ffb547'; g.fillText('bloomberg', SIDE + 30 + g.measureText('mini').width + 3, 38);
  g.font = `600 15px ${SANS}`; g.fillStyle = '#c3c9d6'; g.textAlign = 'right';
  g.fillText(`${u.label} · ${when}`, W - SIDE, 30);
  g.font = `500 13px ${MONO}`; g.fillStyle = '#7f889b';
  g.fillText(`${up} up · ${down} down${demo ? ' · demo data' : ''}`, W - SIDE, 52);
  g.textAlign = 'left';

  // The map, laid out exactly like the flat map.
  const capOf = (s: Stock) => q[s.s]?.cap ?? s.cap;
  const box = { x: SIDE, y: TOP, w: W - SIDE * 2, h: H - TOP - BOTTOM };
  const secs = u.sectors.map((sec) => ({ sec, stocks: u.stocks.filter((s) => s.sec === sec.id) }));
  for (const o of squarify(secs, (x) => x.stocks.reduce((a, s) => a + Math.sqrt(capOf(s)), 0), box)) {
    g.fillStyle = '#0c0f15'; g.strokeStyle = '#1d2333'; g.lineWidth = 1;
    g.beginPath(); g.roundRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2, 4); g.fill(); g.stroke();
    const sp = sectorPct(o.item.sec, u.stocks, q);
    g.font = `700 11px ${MONO}`; g.fillStyle = '#ffb547';
    if (o.w > 70) g.fillText(o.item.sec.name.toUpperCase().slice(0, Math.floor(o.w / 8)), o.x + 7, o.y + 15);
    if (o.w > 130 && o.item.stocks.some((s) => q[s.s])) { g.textAlign = 'right'; g.fillStyle = moveCss(sp, cb, 1.2); g.fillText(`${sp >= 0 ? '+' : '−'}${Math.abs(sp).toFixed(2)}%`, o.x + o.w - 7, o.y + 15); g.textAlign = 'left'; }
    for (const t of squarify(o.item.stocks, (s) => Math.sqrt(capOf(s)), { x: o.x + PAD, y: o.y + HEAD, w: o.w - PAD * 2, h: o.h - HEAD - PAD })) {
      const s = t.item.s, p = q[s]?.pct ?? 0, w = t.w - GAP * 2, h = t.h - GAP * 2, label = disp(s);
      g.fillStyle = moveCss(p, cb); g.beginPath(); g.roundRect(t.x + GAP, t.y + GAP, w, h, 3); g.fill();
      const fs = Math.min(w / (label.length * 0.66 + 0.6), h / 1.5, 32);
      if (fs < 6.5) continue;
      const pfs = Math.min(fs * 0.62, w / 5), showPct = !!q[s] && w >= 38 && h >= 26 && h > fs * 2.3 && pfs >= 7.5;
      g.textAlign = 'center'; g.fillStyle = '#f6f8fc'; g.font = `700 ${fs}px ${MONO}`;
      g.fillText(label, t.x + t.w / 2, t.y + t.h / 2 + (showPct ? -fs * 0.12 : fs * 0.35));
      if (showPct) { g.font = `500 ${pfs}px ${MONO}`; g.globalAlpha = 0.88; g.fillText(`${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(2)}%`, t.x + t.w / 2, t.y + t.h / 2 + fs * 0.85); g.globalAlpha = 1; }
      g.textAlign = 'left';
    }
  }

  // Never let a demo picture pass for real prices once it's been shared.
  if (demo) {
    g.save(); g.translate(W / 2, (TOP + H - BOTTOM) / 2); g.rotate(-0.18);
    g.font = `800 64px ${SANS}`; g.textAlign = 'center'; g.fillStyle = 'rgba(255,181,71,0.85)'; g.strokeStyle = 'rgba(6,7,10,0.9)'; g.lineWidth = 8;
    g.strokeText('DEMO DATA · NOT REAL PRICES', 0, 20); g.fillText('DEMO DATA · NOT REAL PRICES', 0, 20);
    g.restore(); g.textAlign = 'left';
  }

  // Footer: how to read it, and where it comes from.
  g.font = `500 12px ${SANS}`; g.fillStyle = '#7f889b';
  g.fillText('Size = market cap · Colour = today\u2019s move · Delayed data from free sources', SIDE, H - 16);
  g.textAlign = 'right'; g.fillStyle = '#c3c9d6';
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
