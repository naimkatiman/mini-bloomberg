import type { Market } from '../data/universe';

// Exchange holidays and early closes, so the clock never says a market opens on a day it is shut.
// NYSE: from NYSE Group's own calendar (announced 2025, covers 2026 and 2027).
// Bursa Malaysia: only days that are certain. Its 2027 calendar is not published yet; religious and
// replacement holidays get added when Bursa announces them. Checked December 2026.
export const HOLIDAYS: Record<string, Record<string, string>> = {
  'America/New_York': {
    '2026-01-01': 'New Year', '2026-01-19': 'Martin Luther King Jr. Day', '2026-02-16': 'Washington\u2019s Birthday', '2026-04-03': 'Good Friday',
    '2026-05-25': 'Memorial Day', '2026-06-19': 'Juneteenth', '2026-07-03': 'Independence Day', '2026-09-07': 'Labor Day', '2026-11-26': 'Thanksgiving', '2026-12-25': 'Christmas',
    '2027-01-01': 'New Year', '2027-01-18': 'Martin Luther King Jr. Day', '2027-02-15': 'Washington\u2019s Birthday', '2027-03-26': 'Good Friday',
    '2027-05-31': 'Memorial Day', '2027-06-18': 'Juneteenth', '2027-07-05': 'Independence Day', '2027-09-06': 'Labor Day', '2027-11-25': 'Thanksgiving', '2027-12-24': 'Christmas',
  },
  'Asia/Kuala_Lumpur': {
    '2026-08-25': 'Maulidur Rasul', '2026-08-31': 'National Day', '2026-09-16': 'Malaysia Day', '2026-11-09': 'Deepavali', '2026-12-25': 'Christmas',
    '2027-01-01': 'New Year', '2027-08-31': 'National Day', '2027-09-16': 'Malaysia Day',
  },
};
/** Days the session ends early, as the local closing time. */
export const EARLY_CLOSE: Record<string, Record<string, string>> = {
  'America/New_York': { '2026-11-27': '13:00', '2026-12-24': '13:00', '2027-11-26': '13:00' },
};
/** Which exchanges share a calendar: Nasdaq follows NYSE's. */
export const CALENDAR_OF: Record<string, string> = { 'America/New_York': 'America/New_York', 'Asia/Kuala_Lumpur': 'Asia/Kuala_Lumpur' };
export const localDay = (tz: string, d: Date) => d.toLocaleDateString('en-CA', { timeZone: tz });
/** The holiday's name if this exchange is shut all day on d's local date. */
export const holidayOn = (tz: string, d: Date) => HOLIDAYS[tz]?.[localDay(tz, d)];

/** Is this exchange in its regular session right now? Known holidays and early closes count; lunch breaks are not modelled. */
export function isOpen(m: Market, d = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: m.tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const wd = get('weekday');
  if (wd === 'Sat' || wd === 'Sun' || (m.tz === 'Asia/Riyadh' && wd === 'Fri')) return false;
  if (m.tz === 'Asia/Riyadh' && wd === 'Sat') return false;
  if (holidayOn(m.tz, d)) return false;
  const now = (+get('hour') % 24) * 60 + +get('minute');
  const [oh, om] = m.open.split(':').map(Number), [ch, cm] = (EARLY_CLOSE[m.tz]?.[localDay(m.tz, d)] ?? m.close).split(':').map(Number);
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
const HOLIDAY_OF = (tz: string, ymd: string) => HOLIDAYS[tz]?.[ymd];
/** Regular sessions (as UTC ms ranges) that overlap [from, to]. Weekends and known holidays skipped. */
export function sessionsBetween(m: Market, from: number, to: number) {
  const out: [number, number][] = [];
  for (let day = from - 86400_000; day <= to + 86400_000; day += 86400_000) {
    const off = tzOffset(m.tz, new Date(day));
    const local = new Date(day + off * 60000);
    const wd = local.getUTCDay();
    if (wd === 0 || wd === 6 || (m.tz === 'Asia/Riyadh' && wd === 5)) continue;
    const ymd = local.toISOString().slice(0, 10);
    if (HOLIDAY_OF(m.tz, ymd)) continue;
    const base = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
    const [oh, om] = m.open.split(':').map(Number), [ch, cm] = (EARLY_CLOSE[m.tz]?.[ymd] ?? m.close).split(':').map(Number);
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
