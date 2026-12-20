import { useEffect, useRef, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { useStore } from '../store';
import { countdown } from '../lib/format';
import { disp } from '../data/universe';
import type { CalEvent } from '../lib/types';

export function Calendar() {
  const events = useStore((s) => s.calendar);
  const quotes = useStore((s) => s.quotes);
  const watch = useStore((s) => s.watchlist);
  const holdings = useStore((s) => s.holdings);
  const setSymbol = useStore((s) => s.setSymbol);
  const universe = useStore((s) => s.universe);
  const src = useStore((s) => s.sources.calendar);
  const [, tick] = useState(0);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const f = () => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); ref.current?.classList.add('flash'); setTimeout(() => ref.current?.classList.remove('flash'), 1200); };
    window.addEventListener('mb:focus-calendar', f); return () => window.removeEventListener('mb:focus-calendar', f);
  }, []);
  // Your own dates first: earnings and dividends for what you hold or watch, in the next 30 days.
  const now = Date.now(), soonest = now + 30 * 86400_000;
  const mine: (CalEvent & { sym: string })[] = [];
  for (const s of [...new Set([...Object.keys(holdings), ...watch])]) {
    const q = quotes[s]; if (!q?.live) continue;
    if (q.earn && q.earn > now - 3600_000 && q.earn < soonest) mine.push({ id: `e-${s}`, t: q.earn, title: `${disp(s)} earnings`, country: 'EARN', impact: holdings[s] ? 3 : 2, src: 'Yahoo', sym: s });
    if (holdings[s] && q.div && q.div > now && q.div < soonest) mine.push({ id: `d-${s}`, t: q.div, title: `${disp(s)} dividend paid`, country: 'DIV', impact: 2, src: 'Yahoo', sym: s });
  }
  const home = universe === 'my' ? 'MY' : 'US';
  const local = events.filter((e) => e.country === home);
  const next = [...(local.length ? local : events), ...mine].filter((e) => e.t > now - 3600_000).sort((a, b) => a.t - b.t).slice(0, 5);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <section className="panel cal" ref={ref}>
      <div className="panel-head"><h2><CalendarClock size={14} /> {mine.length ? 'Coming up' : 'Macro'}</h2><span className="muted" title={src?.src}>{tz.split('/').pop()?.replace('_', ' ')} time</span></div>
      <ul className="events">
        {next.map((e, i) => {
          const d = new Date(e.t);
          const soon = e.t - Date.now() < 3 * 86400_000;
          return (
            <li key={e.id} className={`event ${i === 0 ? 'first' : ''} ${soon ? 'soon' : ''} ${'sym' in e ? 'mine' : ''}`} onClick={'sym' in e ? () => setSymbol((e as { sym: string }).sym) : undefined} title={'sym' in e ? 'Date from Yahoo; companies sometimes move it' : undefined}>
              <div className="ev-date"><b>{d.toLocaleDateString('en-GB', { day: '2-digit' })}</b><small>{d.toLocaleDateString('en-GB', { month: 'short' })}</small></div>
              <div className="ev-body">
                <span className="ev-title">{e.title}</span>
                <span className="ev-meta"><span className={`flag f-${e.country.toLowerCase()}`}>{e.country}</span>{d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}<span className="impact">{[1, 2, 3].map((k) => <i key={k} className={k <= e.impact ? 'on' : ''} />)}</span></span>
              </div>
              <div className="ev-cd num">{countdown(e.t)}</div>
            </li>
          );
        })}
        {!next.length && <li className="muted">No upcoming events loaded.</li>}
      </ul>
    </section>
  );
}
