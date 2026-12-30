import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useStore } from '../store';
import { GAP_MS, movesSince, readSeen, writeSeen, type Seen } from '../lib/brief';
import { MARKETS, STARTERS, STOCK_BY_SYMBOL, UNIVERSES, disp, nameOf } from '../data/universe';
import { sectorPct } from '../lib/universe';
import { parse } from '../lib/command';
import { isOpen, nextOpen, fmtLocal } from '../lib/sessions';
import { countdown, px } from '../lib/format';
import { Pill } from './Pill';
import { PriceTag } from './PriceTag';
import { FROM_COMPUTER } from './FromComputer';
import { curOf, money } from '../lib/pnl';
import { whyMoved } from '../lib/why';
import { moveText, pendingAlerts } from '../lib/alerts';
import { showQuote } from '../lib/showQuote';

const when = (t: number) => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const Close = ({ onClick }: { onClick: () => void }) => <button className="icon-btn" aria-label="Close" title="Close" onClick={onClick}><X size={16} strokeWidth={1.75} /></button>;

/**
 * Opens on what changed since your last visit: your biggest watchlist moves, alerts that fired, what's next.
 * It is a strip in the page with its own space, so it never covers the map.
 */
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
  const since = seen.t;
  const moves = movesSince(seen, quotes, watch).slice(0, 4);
  const fired = alerts.filter((a) => a.fired && a.fired > since);
  const next = calendar.filter((e) => e.t > now).sort((a, b) => a.t - b.t)[0];
  const us = MARKETS[0];
  const usOpen = isOpen(us, new Date(now));
  const usNext = usOpen ? null : nextOpen([us], new Date(now));
  const held: Record<string, number> = {};
  for (const m of movesSince(seen, quotes, Object.keys(holdings))) { const c = curOf(m.s, quotes[m.s]); held[c] = (held[c] ?? 0) + (m.to - m.from) * holdings[m.s].qty; }
  const quiet = moves.every((m) => Math.abs(m.pct) < 0.5) && !fired.length;
  const nearest = pendingAlerts(alerts, quotes).find((x) => x.move !== undefined);
  const close = () => set({ briefOpen: false });
  const why = (s: string, move: number) => {
    if (Math.abs(move) < 1) return null;
    const w = whyMoved(s, news, nameOf);
    if (w && Date.now() - w.t < 36 * 3600_000) return w.title;
    const st = STOCK_BY_SYMBOL.get(s), u = st && (s.endsWith('.KL') ? UNIVERSES.my : UNIVERSES.us), sec = u?.sectors.find((x) => x.id === st!.sec);
    if (!sec) return null;
    const p = sectorPct(sec, u!.stocks, quotes);
    return `No company news. ${sec.name} moved ${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}% today.`;
  };

  return (
    <section className="intro brief" aria-label="Since you last looked">
      <header>
        <b>Since you last looked</b>
        <small>{when(seen.t)}{qsrc && !qsrc.live ? ' · demo data' : ''}</small>
      </header>
      {quiet && <p className="brief-quiet">Quiet: nothing on your watchlist moved more than half a percent.</p>}
      {!!moves.length && !quiet && (
        <ul className="brief-moves">
          {moves.map((m) => {
            const text = why(m.s, m.pct);
            return (
              <li key={m.s}><button onClick={() => { setSymbol(m.s); close(); showQuote(); }}>
                <span className="brief-move"><b>{disp(m.s)}</b><Pill v={m.pct} size="sm" /><PriceTag q={quotes[m.s]} /><span className="num brief-from">{px(m.from)} → {px(m.to)}</span></span>
                {text && <small className="brief-why" title={text}>{text}</small>}
              </button></li>
            );
          })}
        </ul>
      )}
      <div className="brief-next">
        {Object.keys(held).length > 0 && <p>Your holdings: {Object.entries(held).map(([c, v]) => <b key={c} className={`num ${v >= 0 ? 'up' : 'down'}`}>{money(v, c)} </b>)}since then</p>}
        {!!fired.length && <p>{fired.length === 1 ? '1 alert fired' : `${fired.length} alerts fired`}: {fired.slice(0, 2).map((a) => `${a.s} ${a.op === '>' ? 'above' : 'below'} ${a.px}`).join(', ')}</p>}
        {nearest && <p>Nearest alert: {disp(nearest.a.s)} {nearest.a.op === '>' ? 'above' : 'below'} <span className="num">{nearest.a.px.toLocaleString()}</span>, needs to go <span className="nowrap">{moveText(nearest.move!)}</span>{!nearest.real && qsrc?.live ? ` (${nearest.kind} price)` : ''} <button className="linkish" onClick={() => { close(); window.dispatchEvent(new Event('mb:focus-alerts')); }}>all alerts</button></p>}
        <p>{usOpen ? 'US market is open' : usNext ? `US opens ${fmtLocal(usNext.t)} · in ${countdown(usNext.t.getTime(), now)}` : 'US closed'}</p>
        {next && <p>Next: {next.title} · {fmtLocal(new Date(next.t))} · in {countdown(next.t, now)}</p>}
        {!useStore.getState().push.length && <p><button className="linkish" onClick={() => { close(); set({ phoneOpen: true }); }}>Get this on your phone every morning</button></p>}
      </div>
      <footer><button className="btn" onClick={close}>Got it</button><small>Type <kbd>brief</kbd> to see this again</small></footer>
      <Close onClick={close} />
    </section>
  );
}

const TRY: [string, string][] = [['show me banks', 'Light up a sector'], ['tour', 'Fly over the market in 3D'], ['hold 10 nvda at 120', 'See your own profit'], ['malaysia', 'Bursa Malaysia map']];

/** First visit: pick a starting watchlist and try one thing. Two taps and it's yours. */
function Welcome({ onClose }: { onClose: () => void }) {
  const st = useStore.getState();
  const remote = useStore((s) => s.remote); // a phone shows the computer's watchlist, so there is none to pick here
  const [picked, setPicked] = useState<string | null>(null);
  const run = (cmd: string) => { onClose(); parse(cmd)[0]?.run(); };
  return (
    <section className="intro welcome" aria-label="Start here">
      <header>
        <b>Start here</b>
        <small>Free · no sign-up · runs on your machine</small>
      </header>
      {remote ? <p>{FROM_COMPUTER}</p> : <div className="intro-group">
        <span className="intro-label">What do you follow?</span>
        {STARTERS.map((x) => (
          <button key={x.id} className={`btn ${picked === x.id ? 'on' : ''}`} aria-pressed={picked === x.id} onClick={() => { setPicked(x.id); st.setWatchlist(x.list); if (x.universe) st.set({ universe: x.universe }); st.setSymbol(x.list[0]); }}>{x.label}</button>
        ))}
      </div>}
      <div className="intro-group try">
        <span className="intro-label">Then try one:</span>
        {TRY.map(([cmd, what]) => <button key={cmd} className="try-btn" onClick={() => run(cmd)}><kbd>{cmd}</kbd><span>{what}</span></button>)}
      </div>
      <div className="intro-group end">
        {!remote && <button className="linkish" onClick={() => { onClose(); useStore.getState().set({ phoneOpen: true }); }}>Get this brief on your phone every morning</button>}
        <small className="desk-only">Press <kbd>/</kbd> any time to type</small>
      </div>
      <footer><button className="btn" onClick={onClose}>Got it</button></footer>
      <Close onClick={onClose} />
    </section>
  );
}
