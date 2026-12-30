import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { countdown } from '../lib/format';
import { disp } from '../data/universe';
import { useWholeRows } from '../lib/useWholeRows';
import type { CalEvent } from '../lib/types';
import { showQuote } from '../lib/showQuote';

const IMPACT = { 1: 'low impact', 2: 'medium impact', 3: 'high impact' } as const;
const KIND: Record<string, string> = { EARN: 'Earnings', DIV: 'Dividend' };

export function Calendar() {
  const events = useStore((s) => s.calendar);
  const quotes = useStore((s) => s.quotes);
  const watch = useStore((s) => s.watchlist);
  const holdings = useStore((s) => s.holdings);
  const setSymbol = useStore((s) => s.setSymbol);
  const universe = useStore((s) => s.universe);
  const src = useStore((s) => s.sources.calendar);
  const [, tick] = useState(0);
  const ref = useRef<HTMLElement>(null), rows = useWholeRows<HTMLUListElement>();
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
      <div className="panel-head"><h2>Coming up</h2><span className="panel-note" title={src?.src}>{tz.split('/').pop()?.replace('_', ' ')} time</span></div>
      <ul className="events" ref={rows}>
        {next.map((e) => {
          const d = new Date(e.t), sym = 'sym' in e ? (e as { sym: string }).sym : null;
          const body = (
            <>
              <span className="ev-date num">{d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}<small>{d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</small></span>
              <span className="ev-body"><span className="ev-title">{e.title}</span><small>{KIND[e.country] ?? e.country} · {IMPACT[e.impact]}</small></span>
              <span className="ev-cd num">{countdown(e.t)}</span>
            </>
          );
          const cls = `event ${e.t - Date.now() < 3 * 86400_000 ? 'soon' : ''}`;
          return <li key={e.id}>{sym ? <button className={cls} onClick={() => { setSymbol(sym); showQuote(); }} title="Date from Yahoo; companies sometimes move it">{body}</button> : <div className={cls} title={`${e.title} (${e.src})`}>{body}</div>}</li>;
        })}
        {!next.length && <li className="empty">No upcoming events loaded.</li>}
      </ul>
    </section>
  );
}
