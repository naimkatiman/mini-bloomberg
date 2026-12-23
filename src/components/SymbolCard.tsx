import { Bell, Newspaper, Star } from 'lucide-react';
import { useStore } from '../store';
import { MARKETS, STOCK_BY_SYMBOL, ALL_SECTORS as SECTORS, disp, nameOf } from '../data/universe';
import { isOpen } from '../lib/sessions';
import { whyMoved } from '../lib/why';
import { ago, cap, px } from '../lib/format';
import { signCss } from '../lib/color';
import { Pill } from './Pill';
import { curOf, money, positionPnl } from '../lib/pnl';
import { Spark } from './Spark';

export function SymbolCard() {
  const symbol = useStore((s) => s.symbol);
  const q = useStore((s) => s.quotes[s.symbol]);
  const cb = useStore((s) => s.colorblind);
  const watch = useStore((s) => s.watchlist.includes(s.symbol));
  const hold = useStore((s) => s.holdings[s.symbol]);
  const toggle = useStore((s) => s.toggleWatch);
  const addAlert = useStore((s) => s.addAlert);
  const toast = useStore((s) => s.toast);
  const allAlerts = useStore((s) => s.alerts);
  const alerts = allAlerts.filter((a) => a.s === symbol && !a.fired);
  const news = useStore((s) => s.news);
  const why = whyMoved(symbol, news, nameOf) ?? news.find((n) => n.syms.includes(symbol) && n.kind !== 'alert');
  const st = STOCK_BY_SYMBOL.get(symbol);
  const sec = st && SECTORS.find((x) => x.id === st.sec);
  const hi = q ? Math.max(q.price, ...q.spark) : 0, lo = q ? Math.min(q.price, ...q.spark) : 0;
  const pos = q && hi > lo ? ((q.price - lo) / (hi - lo)) * 100 : 50;
  const quickAlert = () => {
    if (!q) return;
    const up = +(q.price * 1.03).toPrecision(5), dn = +(q.price * 0.97).toPrecision(5);
    addAlert({ s: symbol, op: '>', px: up }); addAlert({ s: symbol, op: '<', px: dn });
    toast({ title: `Alerts set for ${symbol}`, body: `Above ${up} or below ${dn} (±3%)`, tone: 'neu', sym: symbol });
  };
  return (
    <section className="panel card">
      <div className="card-top">
        <div>
          <div className="card-sym">{disp(symbol)}{symbol.endsWith('.KL') && <span className="muted code" style={{ marginLeft: 8, fontSize: "0.6em", fontWeight: 500 }}>{symbol.replace('.KL', '')}</span>}{q?.live && !q.saved && (symbol.endsWith('-USD') || isOpen(symbol.endsWith('.KL') ? MARKETS.find((m) => m.s === '^KLSE') ?? MARKETS[0] : MARKETS[0])) ? <span className="tag live">live</span> : q?.saved ? <span className="tag demo" title="Not in the latest answer: this is the last price it gave">saved</span> : null}{q?.live && !q.saved && q.via && <span className="tag" title={`The main source missed this price, so it came from ${q.via}`}>via {q.via}</span>}</div>
          <div className="card-name">{nameOf(symbol)}{sec ? <span className="muted"> · {sec.name}</span> : null}</div>
        </div>
        <div className="card-actions">
          <button className={`icon-btn ${watch ? 'on' : ''}`} onClick={() => toggle(symbol)} title={watch ? 'Remove from watchlist' : 'Add to watchlist'}><Star size={15} fill={watch ? 'currentColor' : 'none'} /></button>
          <button className={`icon-btn ${alerts.length ? 'on' : ''}`} onClick={quickAlert} title="Alert me on a ±3% move"><Bell size={15} />{alerts.length ? <i className="badge">{alerts.length}</i> : null}</button>
        </div>
      </div>
      <div className="card-px">
        <span className="num big">{q && symbol.endsWith('.KL') && <small className="ccy">RM</small>}{q ? px(q.price) : '—'}</span>
        {q && <Pill v={q.pct} size="lg" />}
      </div>
      {q && <Spark data={q.spark} color={signCss(q.pct, cb)} w={300} h={46} />}
      <div className="range-bar" title="Where the price sits in today's range">
        <span className="num">{q ? px(lo) : ''}</span>
        <div className="rb"><i style={{ left: `${pos}%` }} /></div>
        <span className="num">{q ? px(hi) : ''}</span>
      </div>
      {why && <div className="card-why"><Newspaper size={13} style={{ flex: 'none', marginTop: 2, color: '#ffb547' }} /><div>{why.url ? <a href={why.url} target="_blank" rel="noopener noreferrer">{why.title}</a> : why.title}<small>{why.src} · {ago(why.t)}</small></div></div>}
      <div className="facts">
        <div><small>Prev close</small><b className="num">{q ? px(q.prev) : '—'}</b></div>
        <div><small>Mkt cap</small><b className="num">{cap(q?.cap ?? st?.cap, q?.cur ?? (symbol.endsWith('.KL') ? 'MYR' : 'USD'))}</b></div>
        {q?.earn && q.earn > Date.now() - 86400_000
          ? <div title="Next earnings (Yahoo; can be off by a couple of days)"><small>Earnings</small><b className="num">{new Date(q.earn).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</b></div>
          : <div><small>Change</small><b className="num" style={{ color: signCss(q?.pct ?? 0, cb) }}>{q ? px(q.price - q.prev) : '—'}</b></div>}
      </div>
      {hold && q && (() => { const p = positionPnl(hold, q), c = curOf(symbol, q); return (
        <div className="position" title="Your holding, kept only in this browser. Change it by typing: hold 10 NVDA at 120">
          <span className="muted">You hold <b className="num">{hold.qty.toLocaleString()}</b> at <b className="num">{px(hold.cost)}</b></span>
          <span><small>Today</small><b className={`num ${p.day >= 0 ? 'up' : 'down'}`}>{money(p.day, c)}</b></span>
          <span><small>Total</small><b className={`num ${p.total >= 0 ? 'up' : 'down'}`}>{money(p.total, c)}</b></span>
        </div>); })()}
    </section>
  );
}
