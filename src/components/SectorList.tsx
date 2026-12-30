// Every stock of one sector as a list: what the "+n more" tile on the map opens.
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useStore } from '../store';
import { disp, nameOf } from '../data/universe';
import { sectorPct, useUniverse } from '../lib/universe';
import { px } from '../lib/format';
import { Pill } from './Pill';
import { PriceTag } from './PriceTag';
import { showQuote } from '../lib/showQuote';

export function SectorList({ id, onClose }: { id: string; onClose: () => void }) {
  const quotes = useStore((s) => s.quotes);
  const symbol = useStore((s) => s.symbol);
  const setSymbol = useStore((s) => s.setSymbol);
  const u = useUniverse(), sec = u.sectors.find((s) => s.id === id);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  if (!sec) return null;
  const rows = u.stocks.filter((s) => s.sec === id).sort((a, b) => (quotes[b.s]?.cap ?? b.cap) - (quotes[a.s]?.cap ?? a.cap));
  return (
    <dialog ref={ref} className="sector-list" aria-label={`${sec.name}: all ${rows.length} stocks`} onClose={onClose} onKeyDown={(e) => e.stopPropagation()} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="panel-head">
        <h2>{sec.name} <Pill v={sectorPct(sec, u.stocks, quotes)} /></h2>
        <button className="icon-btn" onClick={() => ref.current?.close()} aria-label="Close" title="Close"><X size={16} strokeWidth={1.75} /></button>
      </div>
      <ul>
        {rows.map(({ s }) => {
          const q = quotes[s];
          return (
            <li key={s}><button className={s === symbol ? 'on' : ''} onClick={() => { setSymbol(s); ref.current?.close(); showQuote(); }}>
              <b>{disp(s)}</b><span className="sl-name">{nameOf(s)} <PriceTag q={q} /></span><span className="num">{q ? px(q.price) : '—'}</span>{q ? <Pill v={q.pct} /> : <span />}
            </button></li>
          );
        })}
      </ul>
    </dialog>
  );
}
