import { pendingAlerts, moveText } from '../lib/alerts';
import { useEffect, useRef, useState } from 'react';
import { Coffee, X, Bell, CalendarClock, Sparkles } from 'lucide-react';
import { useStore } from '../store';
import { GAP_MS, movesSince, readSeen, writeSeen, type Seen } from '../lib/brief';
import { MARKETS, STARTERS, STOCK_BY_SYMBOL, UNIVERSES, disp, nameOf } from '../data/universe';
import { sectorPct } from '../lib/universe';
import { parse } from '../lib/command';
import { isOpen, nextOpen, fmtLocal } from '../lib/sessions';
import { countdown, px } from '../lib/format';
import { Pill } from './Pill';
import { curOf, money } from '../lib/pnl';
import { whyMoved } from '../lib/why';

const when = (t: number) => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Opens on what changed since your last visit: your biggest watchlist moves, alerts that fired, what's next. */
export function Brief() {
  const quotes = useStore((s) => s.quotes);
  const watch = useStore((s) => s.watchlist);
  const alerts = useStore((s) => s.alerts);
  const calendar = useStore((s) => s.calendar);
  const qsrc = useStore((s) => s.sources.quotes);
  const open = useStore((s) => s.briefOpen);
  const set = useStore((s) => s.set);
  const holdings = useStore((s) => s.holdings);
  const news = useStore((s) => s.news);
  const setSymbol = useStore((s) => s.setSymbol);
  const [seen] = useState<Seen | null>(() => readSeen());
  const decided = useRef(false);

  // Decide once, after the first quote load, whether there's anything worth a brief.
  useEffect(() => {
    if (decided.current || !qsrc) return;
    decided.current = true;
    const forced = /(^|&)brief(=|&|$)/.test(location.hash.slice(1));
    if (!seen && !localStorage.getItem('mb:tip')) { try { localStorage.setItem('mb:tip', '1'); } catch { /* */ } set({ briefOpen: true }); return; }
    if (forced || (seen && Date.now() - seen.t > GAP_MS && seen.live === qsrc.live && Object.keys(seen.px).length)) set({ briefOpen: true });
  }, [qsrc, seen, set]);

  // Remember where things stood whenever you leave, and every few minutes while you watch.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') writeSeen(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', writeSeen);
    const iv = setInterval(writeSeen, 5 * 60_000);
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', writeSeen); clearInterval(iv); };
  }, []);

  if (!open) return null;
  if (!seen) return <Welcome onClose={() => set({ briefOpen: false })} />;
  const now = Date.now();
  const since = seen?.t ?? now - 86400_000;
  const moves = seen ? movesSince(seen, quotes, watch).slice(0, 4) : [];
  const fired = alerts.filter((a) => a.fired && a.fired > since);
  const next = calendar.filter((e) => e.t > now).sort((a, b) => a.t - b.t)[0];
  const us = MARKETS[0];
  const usOpen = isOpen(us, new Date(now));
  const usNext = usOpen ? null : nextOpen([us], new Date(now));
  const held: Record<string, number> = {};
  if (seen) for (const m of movesSince(seen, quotes, Object.keys(holdings))) { const c = curOf(m.s, quotes[m.s]); held[c] = (held[c] ?? 0) + (m.to - m.from) * holdings[m.s].qty; }
  const quiet = seen && moves.every((m) => Math.abs(m.pct) < 0.5) && !fired.length;
  const close = () => set({ briefOpen: false });

  return (
    <section className="brief" role="dialog" aria-label="Since you last looked">
      <header>
        <Coffee size={14} />
        <div><b>{seen ? 'Since you last looked' : 'Your brief'}</b><small>{seen ? when(seen.t) : 'today'}{qsrc && !qsrc.live ? ' · demo data' : ''}</small></div>
        <button aria-label="Close" onClick={close}><X size={14} /></button>
      </header>
      {quiet && <p className="brief-quiet">Quiet: nothing on your watchlist moved more than half a percent.</p>}
      {!!moves.length && !quiet && (
        <ul className="brief-moves">
          {moves.map((m) => (
            <li key={m.s} onClick={() => { setSymbol(m.s); close(); }}>
              <b>{disp(m.s)}</b><span className="muted">{px(m.from)} → {px(m.to)}</span><Pill v={m.pct} size="sm" />
              {Math.abs(m.pct) >= 1 && (() => {
                const w = whyMoved(m.s, news, nameOf);
                if (w && Date.now() - w.t < 36 * 3600_000) return <small className="brief-why">{w.title}</small>;
                const st = STOCK_BY_SYMBOL.get(m.s), u = st && (m.s.endsWith('.KL') ? UNIVERSES.my : UNIVERSES.us), sec = u?.sectors.find((x) => x.id === st!.sec);
                return sec ? <small className="brief-why muted">No company news. {sec.name} moved {sectorPct(sec, u!.stocks, quotes) >= 0 ? '+' : '−'}{Math.abs(sectorPct(sec, u!.stocks, quotes)).toFixed(1)}% today.</small> : null;
              })()}
            </li>
          ))}
        </ul>
      )}
      {Object.keys(held).length > 0 && <p className="brief-line brief-book">Your holdings: {Object.entries(held).map(([c, v]) => <b key={c} className={v >= 0 ? 'up' : 'down'}>{money(v, c)}</b>)} since then</p>}
      {!!fired.length && <p className="brief-line"><Bell size={12} />{fired.length === 1 ? '1 alert fired' : `${fired.length} alerts fired`}: {fired.slice(0, 2).map((a) => `${a.s} ${a.op === '>' ? 'above' : 'below'} ${a.px}`).join(', ')}</p>}
      {(() => { const n = pendingAlerts(alerts, quotes).find((x) => x.move !== undefined); return n ? <p className="brief-line"><Bell size={12} />Nearest alert: {disp(n.a.s)} {n.a.op === '>' ? 'above' : 'below'} {n.a.px.toLocaleString()}, needs to go {moveText(n.move!)}<button className="linkish" onClick={() => { close(); window.dispatchEvent(new Event('mb:focus-alerts')); }}>all alerts</button></p> : null; })()}
      <p className="brief-line"><span className={`dot ${usOpen ? 'on' : ''}`} />{usOpen ? 'US market is open' : usNext ? `US opens ${fmtLocal(usNext.t)} · in ${countdown(usNext.t.getTime(), now)}` : 'US closed'}</p>
      {next && <p className="brief-line"><CalendarClock size={12} />Next: {next.title} · {fmtLocal(new Date(next.t))} · in {countdown(next.t, now)}</p>}
      {!useStore.getState().push.length && <p className="brief-line"><button className="linkish" onClick={() => { close(); set({ phoneOpen: true }); }}>Get this on your phone every morning →</button></p>}
      <footer><button onClick={close}>Got it</button><span className="muted">Type <kbd>brief</kbd> to see this again</span></footer>
    </section>
  );
}

const TRY: [string, string][] = [['show me banks', 'Light up a sector'], ['tour', 'Fly over the market in 3D'], ['hold 10 nvda at 120', 'See your own profit'], ['malaysia', 'Bursa Malaysia map']];

/** First visit: pick a starting watchlist and try one thing. Two taps and it's yours. */
function Welcome({ onClose }: { onClose: () => void }) {
  const st = useStore.getState();
  const [picked, setPicked] = useState<string | null>(null);
  const run = (cmd: string) => { onClose(); parse(cmd)[0]?.run(); };
  return (
    <section className="brief welcome" role="dialog" aria-label="Start here">
      <header>
        <Sparkles size={14} />
        <div><b>Start here</b><small>Free · no sign-up · runs on your machine</small></div>
        <button aria-label="Close" onClick={onClose}><X size={14} /></button>
      </header>
      <p className="brief-line">What do you follow?</p>
      <div className="starters">
        {STARTERS.map((x) => (
          <button key={x.id} className={picked === x.id ? 'on' : ''} onClick={() => { setPicked(x.id); st.setWatchlist(x.list); if (x.universe) st.set({ universe: x.universe }); st.setSymbol(x.list[0]); }}>{x.label}</button>
        ))}
      </div>
      <p className="brief-line">Then try one:</p>
      <ul className="brief-try">
        {TRY.map(([cmd, what]) => <li key={cmd} onClick={() => run(cmd)}><kbd>{cmd}</kbd><span className="muted">{what}</span></li>)}
      </ul>
      <p className="brief-line"><button className="linkish" onClick={() => { onClose(); useStore.getState().set({ phoneOpen: true }); }}>Get this brief on your phone every morning →</button></p>
      <footer><button onClick={onClose}>Got it</button><span className="muted desk-only">Press <kbd>/</kbd> any time to type</span></footer>
    </section>
  );
}
