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
  // Exact scheduled open (not "now + rounded steps"), earliest across the given markets.
  let best: { m: Market; t: Date } | null = null;
  const now = from.getTime();
  for (const m of markets) {
    const s = sessionsBetween(m, now, now + 5 * 86400_000).map(([a]) => a).filter((a) => a > now).sort((a, b) => a - b)[0];
    if (s && (!best || s < best.t.getTime())) best = { m, t: new Date(s) };
  }
  return best;
}
// A weekday is enough this week; further out, say the date so 'Fri' isn't read as this Friday.
export const fmtLocal = (t: Date) => t.toLocaleString('en-GB', t.getTime() - Date.now() > 6 * 86400_000 ? { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/** Minutes the given time zone is ahead of UTC at instant d. */
export function tzOffset(tz: string, d = new Date()) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d);
  const g = (t: string) => +(p.find((x) => x.type === t)?.value ?? 0);
  return (Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - Math.floor(d.getTime() / 60000) * 60000) / 60000;
}
/** Regular sessions (as UTC ms ranges) that overlap [from, to]. Weekends skipped; holidays not modelled. */
export function sessionsBetween(m: Market, from: number, to: number) {
  const out: [number, number][] = [];
  for (let day = from - 86400_000; day <= to + 86400_000; day += 86400_000) {
    const off = tzOffset(m.tz, new Date(day));
    const local = new Date(day + off * 60000);
    const wd = local.getUTCDay();
    if (wd === 0 || wd === 6 || (m.tz === 'Asia/Riyadh' && wd === 5)) continue;
    const base = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
    const [oh, om] = m.open.split(':').map(Number), [ch, cm] = m.close.split(':').map(Number);
    const a = base + (oh * 60 + om - off) * 60000, b = base + (ch * 60 + cm - off) * 60000;
    if (b > from && a < to && !out.some(([x]) => x === a)) out.push([Math.max(a, from), Math.min(b, to)]);
  }
  return out;
}

/** Label for the most recent finished session, e.g. "Fri 19 Dec close". */
export function lastCloseLabel(m: Market, now = Date.now()) {
  const s = sessionsBetween(m, now - 5 * 86400_000, now).filter(([, b]) => b <= now).sort((a, b) => b[1] - a[1])[0];
  if (!s) return 'last close';
  return `${new Date(s[1]).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: m.tz })} close`;
}
