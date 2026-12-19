import { Plus, X } from 'lucide-react';
import { useStore } from '../store';
import { MARKETS, nameOf } from '../data/universe';
import { isOpen } from '../lib/sessions';
import { px } from '../lib/format';
import { signCss } from '../lib/color';
import { Spark } from './Spark';
import { Pill } from './Pill';

export function Watchlist() {
  const wl = useStore((s) => s.watchlist);
  const quotes = useStore((s) => s.quotes);
  const symbol = useStore((s) => s.symbol);
  const cb = useStore((s) => s.colorblind);
  const setSymbol = useStore((s) => s.setSymbol);
  const toggle = useStore((s) => s.toggleWatch);
  const set = useStore((s) => s.set);
  const usClosed = !isOpen(MARKETS[0]);
  return (
    <section className="panel watch">
      <div className="panel-head">
        <h2>Watchlist <span className="muted" style={{ letterSpacing: 0 }}>{wl.length}</span></h2>
        <button className="icon-btn" onClick={() => set({ cmdOpen: true })} title="Add a symbol (type: add TSLA)"><Plus size={15} /></button>
      </div>
      <ul className="rows">
        {wl.map((s) => {
          const q = quotes[s];
          return (
            <li key={s} className={`row ${s === symbol ? 'active' : ''}`} onClick={() => setSymbol(s)}>
              <div className="row-id"><b>{s.replace('-USD', '').replace('=F', '').replace('=X', '')}{usClosed && s.endsWith('-USD') && <i className="tag live">24/7</i>}</b><small>{nameOf(s)}</small></div>
              {q ? <Spark data={q.spark} color={signCss(q.pct, cb)} w={64} h={24} /> : <span className="skeleton" style={{ width: 64, height: 24 }} />}
              <div className="row-px"><span className="num">{q ? px(q.price) : '—'}</span>{q && <Pill v={q.pct} size="sm" />}</div>
              <button className="row-x" onClick={(e) => { e.stopPropagation(); toggle(s, false); }} aria-label={`Remove ${s}`}><X size={12} /></button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
