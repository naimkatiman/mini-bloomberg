import { useStore } from '../store';
import { marketOf, useUniverse } from '../lib/universe';
import { disp, nameOf } from '../data/universe';
import { palette } from '../lib/color';
import { Pill } from './Pill';
import { PriceTag } from './PriceTag';
import { isOpen, lastCloseLabel } from '../lib/sessions';
import { showQuote } from '../lib/showQuote';

/** Breadth and the day's biggest movers: the first thing a trader asks. */
export function Pulse() {
  const quotes = useStore((s) => s.quotes);
  const cb = useStore((s) => s.colorblind);
  const setSymbol = useStore((s) => s.setSymbol);
  const set = useStore((s) => s.set);
  const pal = palette(cb);
  const u = useUniverse();
  const rows = u.stocks.map((s) => quotes[s.s]).filter(Boolean);
  const adv = rows.filter((q) => q.pct > 0).length, dec = rows.filter((q) => q.pct < 0).length;
  const allSaved = rows.length > 0 && rows.every((q) => q.live && q.saved); // one mark in the heading then says it for all
  const allDemo = rows.length > 0 && rows.every((q) => !q.live);
  const sorted = [...rows].sort((a, b) => b.pct - a.pct);
  const show = (kind: 'gainers' | 'losers') => { useStore.getState().setView('map'); set({ highlight: { kind } }); };
  const list = (title: string, kind: 'gainers' | 'losers', qs: typeof rows) => (
    <div className="movers">
      <button className="movers-head" onClick={() => show(kind)} title={`Highlight the top ${kind} on the map`}>{title}</button>
      <ul>{qs.map((q) => <li key={q.s}><button onClick={() => { setSymbol(q.s); showQuote(); }} title={nameOf(q.s)}><b>{disp(q.s)}</b>{!allSaved && !allDemo && <PriceTag q={q} />}<Pill v={q.pct} size="sm" /></button></li>)}</ul>
    </div>
  );
  return (
    <section className="panel pulse">
      <div className="panel-head">
        <h2>Pulse {(allSaved || allDemo) && <PriceTag q={rows[0]} />}</h2>
        <span className="panel-note" title={`${rows.length} ${u.id === 'my' ? 'Bursa ' : ''}large caps`}>{isOpen(marketOf(u)) || allDemo ? `${rows.length} large caps${allDemo ? '' : ', today'}` : lastCloseLabel(marketOf(u))}</span>
      </div>
      <div className="breadth" title={`${adv} advancing, ${dec} declining of ${rows.length}`}>
        <span className="num">{adv} up</span>
        <span className="breadth-bar">
          <i style={{ width: `${(adv / rows.length) * 100}%`, background: pal.fill.up[2] }} />
          <i style={{ width: `${((rows.length - adv - dec) / rows.length) * 100}%`, background: '#59616d' }} />
          <i style={{ flex: 1, background: pal.fill.down[2] }} />
        </span>
        <span className="num">{dec} down</span>
      </div>
      <div className="movers-grid">{list('Strongest', 'gainers', sorted.slice(0, 12))}{list('Weakest', 'losers', sorted.slice(-12).reverse())}</div>
    </section>
  );
}
