import { Plus, X } from 'lucide-react';
import { useStore } from '../store';
import { MARKETS, disp, nameOf } from '../data/universe';
import { isOpen } from '../lib/sessions';
import { px } from '../lib/format';
import { signCss } from '../lib/color';
import { Spark } from './Spark';
import { curOf, money, portfolio, positionPnl } from '../lib/pnl';
import { Move } from './Pill';
import { PriceTag } from './PriceTag';
import { FROM_COMPUTER } from './FromComputer';
import { showQuote } from '../lib/showQuote';

const tone = (v: number) => (v >= 0 ? 'up' : 'down');

export function Watchlist() {
  const wl = useStore((s) => s.watchlist);
  const quotes = useStore((s) => s.quotes);
  const symbol = useStore((s) => s.symbol);
  const cb = useStore((s) => s.colorblind);
  const setSymbol = useStore((s) => s.setSymbol);
  const toggle = useStore((s) => s.toggleWatch);
  const set = useStore((s) => s.set);
  const holdings = useStore((s) => s.holdings);
  const remote = useStore((s) => s.remote);
  const book = portfolio(holdings, quotes);
  const usClosed = !isOpen(MARKETS[0]);
  const mixedDemo = useStore((s) => !!s.sources.quotes?.real); // each row then carries a demo mark, which needs the room
  const sub = (s: string) => {
    const q = quotes[s], h = holdings[s];
    if (!h || !q) return <small>{nameOf(s)}</small>;
    const p = positionPnl(h, q);
    return <small className={`num ${tone(p.day)}`} title={`You hold ${h.qty.toLocaleString()} · today ${money(p.day, curOf(s, q), true)}`}>{money(p.day, curOf(s, q), true, true)}</small>;
  };
  return (
    <section className="panel watch">
      <div className="panel-head">
        <h2>Watchlist <span className="count num">{wl.length}</span></h2>
        <button className="icon-btn" onClick={() => set({ cmdOpen: true })} title="Add a symbol (type: add TSLA)" aria-label="Add a symbol"><Plus size={16} strokeWidth={1.75} /></button>
      </div>
      {remote && <p className="from-note">{FROM_COMPUTER}</p>}
      {Object.keys(book).length > 0 && (
        <div className="book" title={remote ? 'Your holdings, from your computer' : 'Your holdings, saved on this device'}>
          {Object.entries(book).map(([c, b]) => (
            <div key={c} className="book-row">
              <span className="book-ccy"><small>{c === 'MYR' ? 'Bursa' : c === 'USD' ? 'US' : c}</small><b>{c === 'MYR' ? 'RM' : c === 'USD' ? '$' : c}</b></span>
              <span><small>Today</small><b className={`num ${tone(b.day)}`}>{money(b.day, c, true, true)}</b></span>
              <span><small>Total{b.cost ? ` ${b.total >= 0 ? '+' : '−'}${Math.abs((b.total / b.cost) * 100).toFixed(1)}%` : ''}</small><b className={`num ${tone(b.total)}`}>{money(b.total, c, true, true)}</b></span>
              <span><small>Value</small><b className="num">{money(b.value, c, false, true)}</b></span>
            </div>
          ))}
          {(() => {
            // Both currencies held: one total in ringgit at today's USD/MYR rate, so the whole book reads as one number.
            const fx = quotes['MYR=X']?.price, us = book.USD, my = book.MYR;
            if (!fx || !us || !my) return null;
            const v = us.value * fx + my.value, d = us.day * fx + my.day;
            return <div className="book-row book-all"><span className="book-ccy"><small>All</small><b>RM</b></span><span><small>Today</small><b className={`num ${tone(d)}`}>{money(d, 'MYR', true, true)}</b></span><span /><span title={`Both at USD/MYR ${fx.toFixed(4)}`}><small>Value</small><b className="num">{money(v, 'MYR', false, true)}</b></span></div>;
          })()}
        </div>
      )}
      <ul className={`rows ${remote ? 'look' : ''}`}>
        {wl.map((s) => {
          const q = quotes[s];
          return (
            <li key={s} className={`row ${s === symbol ? 'active' : ''}`}>
              <button className="row-main" onClick={() => { setSymbol(s); showQuote(); }} aria-current={s === symbol || undefined}>
                <span className="row-id">
                  <b>{disp(s)}{usClosed && s.endsWith('-USD') && (q?.live || !mixedDemo) && <span className="tag plain">24/7</span>}<PriceTag q={q} /></b>
                  {sub(s)}
                </span>
                {q ? <Spark data={q.spark} color={signCss(q.pct, cb)} w={52} h={24} /> : <span className="skeleton" />}
                <span className="row-px"><span className="num">{q ? `${s.endsWith('.KL') ? 'RM' : ''}${px(q.price)}` : '—'}</span>{q && <Move sym={s} q={q} />}</span>
              </button>
              {!remote && <button className="row-x" onClick={() => toggle(s, false)} aria-label={`Remove ${s}`} title={`Remove ${disp(s)}`}><X size={14} strokeWidth={1.75} /></button>}
            </li>
          );
        })}
        {!wl.length && <li className="empty">Nothing on your watchlist. Try: add NVDA</li>}
      </ul>
    </section>
  );
}
