import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useStore } from '../store';
import { ago } from '../lib/format';
import { palette } from '../lib/color';
import { disp, nameOf } from '../data/universe';
import { isBait } from '../lib/why';
import { moveText, pendingAlerts } from '../lib/alerts';
import { useWholeRows } from '../lib/useWholeRows';
import type { NewsItem } from '../lib/types';
import { showQuote } from '../lib/showQuote';

const TABS = ['Mine', 'All', 'Symbol', 'Macro', 'Alerts'] as const;
const KIND: Partial<Record<NewsItem['kind'], string>> = { macro: 'Macro', filing: 'Filing', signal: 'Move', alert: 'Alert' };
const TONE = { pos: ['▲', 'positive'], neg: ['▼', 'negative'], neu: ['–', 'neutral'] } as const;

export function News() {
  const news = useStore((s) => s.news);
  const symbol = useStore((s) => s.symbol);
  const wl = useStore((s) => s.watchlist);
  const cb = useStore((s) => s.colorblind);
  const src = useStore((s) => s.sources.news);
  const setSymbol = useStore((s) => s.setSymbol);
  const alerts = useStore((s) => s.alerts);
  const removeAlert = useStore((s) => s.removeAlert);
  const remote = useStore((s) => s.remote); // a linked phone only looks
  const holdings = useStore((s) => s.holdings);
  const universe = useStore((s) => s.universe);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Mine');
  const [, tick] = useState(0);
  const ref = useRef<HTMLElement>(null), rows = useWholeRows<HTMLUListElement>();
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 20_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const show = (t: (typeof TABS)[number]) => () => { setTab(t); ref.current?.scrollIntoView({ block: 'nearest' }); ref.current?.classList.add('flash'); setTimeout(() => ref.current?.classList.remove('flash'), 1200); };
    const all = show('All'), waiting = show('Alerts');
    window.addEventListener('mb:focus-news', all); window.addEventListener('mb:focus-alerts', waiting);
    return () => { window.removeEventListener('mb:focus-news', all); window.removeEventListener('mb:focus-alerts', waiting); };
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
  const toneColor = (n: NewsItem) => (n.tone === 'pos' ? pal.up : n.tone === 'neg' ? pal.down : '#a0a6b0');
  const quotes = useStore((s) => s.quotes);
  const pending = pendingAlerts(alerts, quotes);
  return (
    <section className="panel news" ref={ref}>
      <div className="panel-head">
        <h2>Wire</h2>
        <div className="seg" role="group" aria-label="Filter the wire">{TABS.map((t) => <button key={t} className={t === tab ? 'on' : ''} aria-pressed={t === tab} onClick={() => setTab(t)}>{t === 'Symbol' ? disp(symbol) : t}{t === 'Alerts' && pending.length ? ` ${pending.length}` : ''}</button>)}</div>
      </div>
      {src && !src.live && <p className="wire-banner">Sample headlines written from the demo prices. Real headlines appear when you run it on your computer.</p>}
      {tab === 'Alerts' && pending.length > 0 && (
        <ul className={`alert-list ${remote ? 'look' : ''}`}>
          <li className="alert-head"><span>Nearest to firing first</span><span>needs to go</span></li>
          {pending.map(({ a, price, move, real, kind }) => {
            const name = `${disp(a.s)} ${a.op === '>' ? 'above' : 'below'} ${a.px.toLocaleString()}`;
            return (
              <li key={a.id}>
                <span className="alert-lvl"><button className="tick" onClick={() => { setSymbol(a.s); showQuote(); }} title={`Chart ${nameOf(a.s)}`}>{disp(a.s)}</button>{a.op === '>' ? 'above' : 'below'} <b className="num">{a.px.toLocaleString()}</b></span>
                <span className="alert-away" title={price ? `Now ${price.toLocaleString()}${real ? '' : ' (not a live price)'}` : 'No price yet'}>
                  <span className="num">{move === undefined ? 'no price yet' : moveText(move)}</span>
                  {move !== undefined && !real && <small>{kind} price</small>}
                </span>
                {!remote && <button className="icon-btn" onClick={() => removeAlert(a.id)} aria-label={`Delete alert: ${name}`} title="Delete alert"><X size={14} strokeWidth={1.75} /></button>}
              </li>
            );
          })}
        </ul>
      )}
      <ul className="wire" ref={rows}>
        {items.map((n) => (
          <li key={n.id} className="item">
            <span className="tone" style={{ color: toneColor(n) }} title={`Tone: ${TONE[n.tone][1]}`} aria-label={TONE[n.tone][1]}>{TONE[n.tone][0]}</span>
            <div className="item-body">
              {n.url ? <a href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a> : <span className="item-title">{n.title}</span>}
              <span className="item-meta">
                {!n.demo && <span className="num">{ago(n.t)}</span>}
                {!n.demo && <span>{n.src}</span>}
                {!n.demo && KIND[n.kind] && n.src !== 'Your alert' && <span>{KIND[n.kind]}</span>}
                {n.syms.slice(0, 3).map((s) => <button key={s} className={`tick ${wl.includes(s) ? 'mine' : ''}`} onClick={() => { setSymbol(s); showQuote(); }} title={`Chart ${nameOf(s)}`}>{disp(s)}</button>)}
              </span>
            </div>
          </li>
        ))}
        {!items.length && <li className="empty">{tab === 'Alerts' ? (pending.length ? 'None has fired yet.' : 'No alerts yet. Try: alert NVDA above 200') : 'Nothing here yet.'}</li>}
      </ul>
    </section>
  );
}
