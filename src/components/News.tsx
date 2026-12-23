import { pendingAlerts, moveText } from '../lib/alerts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Landmark, Newspaper, Zap } from 'lucide-react';
import { useStore } from '../store';
import { ago } from '../lib/format';
import { palette } from '../lib/color';
import { disp, nameOf } from '../data/universe';
import { isBait } from '../lib/why';
import type { NewsItem } from '../lib/types';

const TABS = ['Mine', 'All', 'Symbol', 'Macro', 'Alerts'] as const;
const ICON = { news: Newspaper, macro: Landmark, filing: Landmark, signal: Zap, alert: BellRing };

export function News() {
  const news = useStore((s) => s.news);
  const symbol = useStore((s) => s.symbol);
  const wl = useStore((s) => s.watchlist);
  const cb = useStore((s) => s.colorblind);
  const src = useStore((s) => s.sources.news);
  const setSymbol = useStore((s) => s.setSymbol);
  const alerts = useStore((s) => s.alerts);
  const removeAlert = useStore((s) => s.removeAlert);
  const holdings = useStore((s) => s.holdings);
  const universe = useStore((s) => s.universe);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Mine');
  const [, tick] = useState(0);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 20_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const f = () => { setTab('All'); ref.current?.classList.add('flash'); setTimeout(() => ref.current?.classList.remove('flash'), 1200); };
    const fa = () => { setTab('Alerts'); ref.current?.classList.add('flash'); setTimeout(() => ref.current?.classList.remove('flash'), 1200); };
    window.addEventListener('mb:focus-news', f); window.addEventListener('mb:focus-alerts', fa);
    return () => { window.removeEventListener('mb:focus-news', f); window.removeEventListener('mb:focus-alerts', fa); };
  }, []);
  const pal = palette(cb);
  const items = useMemo(() => {
    const mine = new Set([...wl, ...Object.keys(holdings)]);
    // Also match by company name ("Nvidia", "Maybank"), since most headlines don't print the ticker.
    const names = [...mine].map((x) => nameOf(x).split(/[ .,]/)[0]).filter((n) => n.length >= 4 && !/^(the|bank|group|corp)$/i.test(n));
    const byName = names.length ? new RegExp(`\\b(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i') : null;
    const f = (n: NewsItem) => tab === 'Mine' ? (universe === 'my' && n.region === 'MY') || n.kind === 'alert' || n.kind === 'signal' || n.kind === 'macro' || n.syms.some((x) => mine.has(x)) || !!byName?.test(n.title) : tab === 'All' ? true : tab === 'Symbol' ? n.syms.includes(symbol) : tab === 'Macro' ? n.kind === 'macro' : n.kind === 'alert';
    return news.filter((n) => !isBait(n.title)).filter(f).slice(0, 40);
  }, [news, tab, symbol, wl, holdings, universe]);
  const toneColor = (n: NewsItem) => (n.tone === 'pos' ? pal.up : n.tone === 'neg' ? pal.down : '#8a93a6');
  const quotes = useStore((s) => s.quotes);
  const pending = pendingAlerts(alerts, quotes);
  return (
    <section className="panel news" ref={ref}>
      <div className="panel-head">
        <h2>Wire</h2>
        <div className="seg">{TABS.map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t === 'Symbol' ? symbol.replace('-USD', '') : t}</button>)}</div>
      </div>
      {src && !src.live && <div className="wire-banner"><Zap size={12} />Sample headlines written from the demo prices. Real headlines appear when you run it on your computer.</div>}
      {tab === 'Alerts' && pending.length > 0 && (
        <ul className="alert-list">
          {pending.map(({ a, price, move, real, kind }) => (
            <li key={a.id}>
              <BellRing size={12} />
              <button className="tick" onClick={() => setSymbol(a.s)}>{disp(a.s)}</button>
              <span className="alert-lvl">{a.op === '>' ? 'above' : 'below'} <span className="num">{a.px.toLocaleString()}</span></span>
              <span className="alert-away" title={price ? `Now ${price.toLocaleString()}${real ? '' : ' (not a live price)'}` : 'No price yet'}>{move === undefined ? 'no price yet' : `${moveText(move)}${real ? '' : kind === 'demo' ? ' · demo price' : ' · saved price'}`}</span>
              <button onClick={() => removeAlert(a.id)} aria-label={`Delete alert on ${disp(a.s)}`}>×</button>
            </li>))}
        </ul>
      )}
      <ul className="wire">
        {items.map((n) => {
          const Ico = ICON[n.kind] ?? Newspaper;
          const hot = n.syms.some((s) => wl.includes(s));
          return (
            <li key={n.id} className={`item ${hot ? 'hot' : ''}`}>
              <span className="tone" style={{ background: toneColor(n) }} />
              <div className="item-body">
                {n.url ? <a href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a> : <span>{n.title}</span>}
                <span className="item-meta">
                  {!n.demo && <><Ico size={11} />{n.src}<span className="dot">·</span>{ago(n.t)}</>}
                  {n.syms.slice(0, 3).map((s) => <button key={s} className="tick" onClick={() => setSymbol(s)}>{s}</button>)}
                </span>
              </div>
            </li>
          );
        })}
        {!items.length && !(tab === 'Alerts' && pending.length) && <li className="empty">{tab === 'Alerts' ? 'No alerts yet. Try: alert NVDA above 200' : 'Nothing here yet.'}</li>}
      </ul>
    </section>
  );
}
