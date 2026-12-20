import { Activity } from 'lucide-react';
import { useStore } from '../store';
import { marketOf, useUniverse } from '../lib/universe';
import { disp } from '../data/universe';
import { palette } from '../lib/color';
import { Pill } from './Pill';
import { isOpen, lastCloseLabel } from '../lib/sessions';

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
  const sorted = [...rows].sort((a, b) => b.pct - a.pct);
  const top = sorted.slice(0, 3), bottom = sorted.slice(-3).reverse();
  const Item = ({ q }: { q: (typeof rows)[number] }) => (
    <li onClick={() => setSymbol(q.s)}><b>{disp(q.s)}</b><Pill v={q.pct} size="sm" /></li>
  );
  return (
    <section className="panel pulse">
      <div className="panel-head">
        <h2><Activity size={14} /> Pulse</h2>
        <button className="muted" style={{ fontSize: 11 }} onClick={() => { set({ highlight: { kind: 'gainers' } }); useStore.getState().setView('map'); }}>{adv} up · {dec} down</button>
      </div>
      <div className="breadth" title={`${adv} advancing, ${dec} declining of ${rows.length}`}>
        <i style={{ width: `${(adv / rows.length) * 100}%`, background: pal.up }} />
        <i style={{ width: `${((rows.length - adv - dec) / rows.length) * 100}%`, background: '#3a4050' }} />
        <i style={{ flex: 1, background: pal.down }} />
      </div>
      <div className="breadth-labels"><span>{isOpen(marketOf(u)) ? 'today' : lastCloseLabel(marketOf(u))}</span><span>{rows.length} {u.id === 'my' ? 'Bursa' : ''} large caps</span></div>
      <div className="movers"><ul>{top.map((q) => <Item key={q.s} q={q} />)}</ul><ul>{bottom.map((q) => <Item key={q.s} q={q} />)}</ul></div>
    </section>
  );
}
