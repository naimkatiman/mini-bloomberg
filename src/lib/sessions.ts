import type { Market } from '../data/universe';
/** Is this exchange in its regular session right now? (Holidays and lunch breaks are not modelled.) */
export function isOpen(m: Market, d = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: m.tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const wd = get('weekday');
  if (wd === 'Sat' || wd === 'Sun' || (m.tz === 'Asia/Riyadh' && wd === 'Fri')) return false;
  if (m.tz === 'Asia/Riyadh' && wd === 'Sat') return false;
  const now = (+get('hour') % 24) * 60 + +get('minute');
  const [oh, om] = m.open.split(':').map(Number), [ch, cm] = m.close.split(':').map(Number);
  return now >= oh * 60 + om && now < ch * 60 + cm;
}

/** First moment (15-minute resolution, up to 4 days ahead) when any of these markets is open. */
export function nextOpen(markets: Market[], from = new Date()): { m: Market; t: Date } | null {
  for (let k = 1; k < 4 * 96; k++) {
    const t = new Date(from.getTime() + k * 15 * 60_000);
    const m = markets.find((x) => isOpen(x, t));
    if (m) return { m, t };
  }
  return null;
}
export const fmtLocal = (t: Date) => t.toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
