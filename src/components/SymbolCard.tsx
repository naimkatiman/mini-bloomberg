import { Bell, Star } from 'lucide-react';
import { useStore } from '../store';
import { MACRO, MY_MACRO, MARKETS, STOCK_BY_SYMBOL, ALL_SECTORS as SECTORS, disp, nameOf } from '../data/universe';
import { isOpen } from '../lib/sessions';
import { whyMoved } from '../lib/why';
import { ago, cap, px } from '../lib/format';
import { signCss } from '../lib/color';
import { dayRange } from '../lib/price-label';
import { Move } from './Pill';
import { PriceTag } from './PriceTag';
import { curOf, money, positionPnl } from '../lib/pnl';
import { Spark } from './Spark';

/** Decimals for a symbol's price: a rate or currency keeps its own (USD/MYR 4.1632), a share keeps two. */
const dpOf = (sym: string, price: number) => [...MACRO, ...MY_MACRO].find((m) => m.s === sym)?.dp ?? (Math.abs(price) >= 10000 ? 0 : Math.abs(price) >= 1 ? 2 : 4);
/** The change in the price's own decimals, so a $512 share reads −0.77, not −0.7692. */
const signed = (v: number, dp: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${px(Math.abs(v), dp)}`;

export function SymbolCard() {
  const symbol = useStore((s) => s.symbol);
  const q = useStore((s) => s.quotes[s.symbol]);
  const cb = useStore((s) => s.colorblind);
  const watch = useStore((s) => s.watchlist.includes(s.symbol));
  const remote = useStore((s) => s.remote);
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
  const klse = symbol.endsWith('.KL');
  const market = klse ? MARKETS.find((m) => m.s === '^KLSE') ?? MARKETS[0] : MARKETS[0];
  const live = !!q?.live && !q.saved && !q.daily && (symbol.endsWith('-USD') || isOpen(market));
  const range = dayRange(q);
  const pos = q && range && range.hi > range.lo ? ((q.price - range.lo) / (range.hi - range.lo)) * 100 : 50;
  const quickAlert = () => {
    if (!q) return;
    const up = +(q.price * 1.03).toPrecision(5), dn = +(q.price * 0.97).toPrecision(5);
    addAlert({ s: symbol, op: '>', px: up }); addAlert({ s: symbol, op: '<', px: dn });
    toast({ title: `Alerts set for ${symbol}`, body: `Above ${up} or below ${dn} (±3%)`, tone: 'neu', sym: symbol });
  };
  return (
    <section className="panel card" aria-label={`${disp(symbol)} quote`}>
      <div className="card-top">
        <div className="card-title">
          <h2>{disp(symbol)}{klse && <span className="code">{symbol.replace('.KL', '')}</span>}{live ? <span className="tag live-tag">live</span> : <PriceTag q={q} />}{q?.live && !q.saved && q.via && <span className="tag" title={`The main source missed this price, so it came from ${q.via}`}>via {q.via}</span>}</h2>
          <span className="card-name">{nameOf(symbol)}{sec ? ` · ${sec.name}` : ''}</span>
        </div>
        {!remote && <div className="card-actions">
          <button className={`icon-btn ${watch ? 'on' : ''}`} aria-pressed={watch} onClick={() => toggle(symbol)} title={watch ? 'Remove from watchlist' : 'Add to watchlist'} aria-label={watch ? 'Remove from watchlist' : 'Add to watchlist'}><Star size={17} strokeWidth={1.75} fill={watch ? 'currentColor' : 'none'} /></button>
          <button className={`icon-btn ${alerts.length ? 'on' : ''}`} onClick={quickAlert} title={alerts.length ? `${alerts.length} alert${alerts.length > 1 ? 's' : ''} set on this symbol, none fired. Click to add a ±3% one` : 'Alert me on a ±3% move'} aria-label={`Alert me on a ±3% move${alerts.length ? `, ${alerts.length} set` : ''}`}><Bell size={17} strokeWidth={1.75} />{alerts.length ? <i className="badge num">{alerts.length}</i> : null}</button>
        </div>}
      </div>
      <div className="card-px">
        <span className="big num">{q ? px(q.price, dpOf(symbol, q.price)) : '—'}{q && st && <small>{klse ? 'RM' : curOf(symbol, q)}</small>}</span>
        {q && <span className="card-chg num" style={{ color: signCss(q.pct, cb) }}><span>{signed(q.price - q.prev, dpOf(symbol, q.price))}</span><Move sym={symbol} q={q} size="lg" /></span>}
      </div>
      {q && <Spark data={q.spark} color={signCss(q.pct, cb)} w={308} h={44} base={q.prev} />}
      {q && !range
        ? <div className="range-bar" title="Today's low and high did not come with this price, so the line only joins the previous close and the last price">
            <span className="num"><small>Prev close</small>{px(q.prev)}</span>
            <div className="rb" />
            <span className="num"><small>Last</small>{px(q.price)}</span>
          </div>
        : <div className="range-bar" title="Where the price sits in today's range">
            <span className="num"><small>Low</small>{range ? px(range.lo) : '—'}</span>
            <div className="rb"><i style={{ left: `${pos}%` }} /></div>
            <span className="num"><small>High</small>{range ? px(range.hi) : '—'}</span>
          </div>}
      {why && <div className="card-why">{why.url ? <a href={why.url} target="_blank" rel="noopener noreferrer">{why.title}</a> : why.title}<small>{why.src} · {ago(why.t)}</small></div>}
      <dl className="facts">
        <div><dt>Prev close</dt><dd className="num">{q ? px(q.prev) : '—'}</dd></div>
        <div><dt>Mkt cap</dt><dd className="num">{cap(q?.cap ?? st?.cap, q?.cur ?? (klse ? 'MYR' : 'USD'))}</dd></div>
        {q?.earn && q.earn > Date.now() - 86400_000
          ? <div title="Next earnings (Yahoo; can be off by a couple of days)"><dt>Earnings</dt><dd className="num">{new Date(q.earn).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</dd></div>
          : q?.vol ? <div><dt>Volume</dt><dd className="num">{q.vol.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 })}</dd></div> : null}
      </dl>
      {hold && q && (() => { const p = positionPnl(hold, q), c = curOf(symbol, q); return (
        <div className="position" title={remote ? 'Your holding, from your computer. Change it there.' : 'Your holding, saved on this device. Change it by typing: hold 10 NVDA at 120'}>
          <span>You hold <b className="num">{hold.qty.toLocaleString()}</b> at <b className="num">{px(hold.cost)}</b></span>
          <span><small>Today</small><b className={`num ${p.day >= 0 ? 'up' : 'down'}`}>{money(p.day, c)}</b></span>
          <span><small>Total</small><b className={`num ${p.total >= 0 ? 'up' : 'down'}`}>{money(p.total, c)}</b></span>
        </div>); })()}
    </section>
  );
}
