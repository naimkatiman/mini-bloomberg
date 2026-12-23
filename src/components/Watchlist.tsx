import { Plus, X } from 'lucide-react';
import { useStore } from '../store';
import { MARKETS, disp, nameOf } from '../data/universe';
import { isOpen } from '../lib/sessions';
import { px } from '../lib/format';
import { signCss } from '../lib/color';
import { Spark } from './Spark';
import { curOf, money, portfolio, positionPnl } from '../lib/pnl';
import { Pill } from './Pill';

export function Watchlist() {
  const wl = useStore((s) => s.watchlist);
  const quotes = useStore((s) => s.quotes);
  const symbol = useStore((s) => s.symbol);
  const cb = useStore((s) => s.colorblind);
  const setSymbol = useStore((s) => s.setSymbol);
  const toggle = useStore((s) => s.toggleWatch);
  const set = useStore((s) => s.set);
  const holdings = useStore((s) => s.holdings);
  const book = portfolio(holdings, quotes);
  const usClosed = !isOpen(MARKETS[0]);
  return (
    <section className="panel watch">
      <div className="panel-head">
        <h2>Watchlist <span className="muted" style={{ letterSpacing: 0 }}>{wl.length}</span></h2>
        <button className="icon-btn" onClick={() => set({ cmdOpen: true })} title="Add a symbol (type: add TSLA)"><Plus size={15} /></button>
      </div>
      {Object.keys(book).length > 0 && (
        <div className="book" title="Your holdings, kept only in this browser">
          {Object.entries(book).map(([c, b]) => (
            <div key={c} className="book-row">
              <span><small>Today</small><b className={b.day >= 0 ? 'up' : 'down'}>{money(b.day, c, true, true)}</b></span>
              <span><small>Total{b.cost ? ` ${b.total >= 0 ? '+' : '−'}${Math.abs((b.total / b.cost) * 100).toFixed(1)}%` : ''}</small><b className={b.total >= 0 ? 'up' : 'down'}>{money(b.total, c, true, true)}</b></span>
              <span><small>Value</small><b>{money(b.value, c, false, true)}</b></span>
            </div>
          ))}
        </div>
      )}
      <ul className="rows">
        {wl.map((s) => {
          const q = quotes[s];
          return (
            <li key={s} className={`row ${s === symbol ? 'active' : ''}`} onClick={() => setSymbol(s)}>
              <div className="row-id"><b>{disp(s)}{usClosed && s.endsWith('-USD') && <i className="tag live">24/7</i>}{q?.saved && <i className="tag demo" title="Not in the latest answer: this is the last price it gave">saved</i>}</b>{holdings[s] && q ? (() => { const p = positionPnl(holdings[s], q); return <small className={p.day >= 0 ? 'up' : 'down'}>{holdings[s].qty.toLocaleString()} · {money(p.day, curOf(s, q), true, true)}</small>; })() : <small>{nameOf(s)}</small>}</div>
              {q ? <Spark data={q.spark} color={signCss(q.pct, cb)} w={64} h={24} /> : <span className="skeleton" style={{ width: 64, height: 24 }} />}
              <div className="row-px"><span className="num">{q ? `${s.endsWith('.KL') ? 'RM' : ''}${px(q.price)}` : '—'}</span>{q && <Pill v={q.pct} size="sm" />}</div>
              <button className="row-x" onClick={(e) => { e.stopPropagation(); toggle(s, false); }} aria-label={`Remove ${s}`}><X size={12} /></button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
