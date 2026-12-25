// One big day on the chart: how far it moved, and what was published that day, with its source.
import { X } from 'lucide-react';
import { otherFigure, rankHeadlines, type BigDay, type Headline } from '../lib/bigdays';
import { isBait } from '../lib/why';

export type DayMarks = Record<string, { div?: number; split?: string; earn?: boolean; second?: number }>;
/** null while the headlines are on their way, 'failed' when nothing answered. */
export type Heads = Record<string, Headline[]> | null | 'failed';

export const pctText = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;
const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

type Props = { m: BigDay; heads: Heads; marks: DayMarks; cur?: string; live: boolean | null; side: 'left' | 'right'; width: number; onClose?: () => void };

export function BigDayCard({ m, heads, marks, cur, live, side, width, onClose }: Props) {
  const day = live === false ? undefined : marks[m.day];
  const list = heads && heads !== 'failed' ? rankHeadlines(heads[m.day] ?? [], m.pct, isBait) : [];
  return (
    <div className={`bigday ${side} ${onClose ? 'pinned' : ''}`} style={{ width }} role="status">
      <header>
        <b>{longDay(m.day)}</b>
        <span className={`num ${m.pct >= 0 ? 'up' : 'down'}`} title="From the day before's close to this day's close">{pctText(m.pct)}</span>
        <small>close to close</small>
        {onClose && <button className="icon-btn" aria-label="Close" title="Close" onClick={onClose}><X size={16} strokeWidth={1.75} /></button>}
      </header>
      {day?.div !== undefined && <p className="bigday-event">Ex-dividend day: {cur === 'MYR' ? 'RM' : cur === 'USD' ? '$' : ''}{day.div.toFixed(day.div < 1 ? 3 : 2)} a share went to holders, and the price usually drops by about that much.</p>}
      {day?.second !== undefined && (Math.abs(day.second - m.pct) < 1
        ? <p className="bigday-check">Checked: CNBC's prices show the same move ({pctText(day.second)}), so this isn't a bad price.</p>
        : <p className="bigday-event">CNBC's prices show {pctText(day.second)} that day, not {pctText(m.pct)}. One source may have a bad price.</p>)}
      {day?.earn && <p className="bigday-event">Earnings day.</p>}
      {day?.split && <p className="bigday-event">Share split {day.split}.</p>}
      {live === false ? <p>Demo prices: run it on your computer to see real moves and headlines.</p>
        : heads === null ? <p>Looking for that day's headlines…</p>
        : heads === 'failed' ? <p>The headline search did not answer. Open this chart again in a minute.</p>
        : list.length ? list.slice(0, 2).map((h) => (
          <p key={h.title}>
            {h.url ? <a href={h.url} target="_blank" rel="noopener noreferrer">{h.title}</a> : h.title}
            <small>{h.src} · {new Date(h.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}{otherFigure(h.title, m.pct) ? ' · its figure is from during the day' : ''}</small>
          </p>))
        : day ? null : <p>No headline found for that day. Free news feeds only go back a few days, and the app keeps each day's headlines from now on.</p>}
    </div>
  );
}
