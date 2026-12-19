import { useEffect, useRef, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { useStore } from '../store';
import { countdown } from '../lib/format';

export function Calendar() {
  const events = useStore((s) => s.calendar);
  const src = useStore((s) => s.sources.calendar);
  const [, tick] = useState(0);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const f = () => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); ref.current?.classList.add('flash'); setTimeout(() => ref.current?.classList.remove('flash'), 1200); };
    window.addEventListener('mb:focus-calendar', f); return () => window.removeEventListener('mb:focus-calendar', f);
  }, []);
  const next = events.slice(0, 4);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <section className="panel cal" ref={ref}>
      <div className="panel-head"><h2><CalendarClock size={14} /> Macro</h2><span className="muted" title={src?.src}>{tz.split('/').pop()?.replace('_', ' ')} time</span></div>
      <ul className="events">
        {next.map((e, i) => {
          const d = new Date(e.t);
          const soon = e.t - Date.now() < 3 * 86400_000;
          return (
            <li key={e.id} className={`event ${i === 0 ? 'first' : ''} ${soon ? 'soon' : ''}`}>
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
