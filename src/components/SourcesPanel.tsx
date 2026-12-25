import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { api, isProxyDown } from '../lib/api';
import { ago } from '../lib/format';
import { useStore } from '../store';

type Up = Record<string, { ok?: number; fail?: number; err?: string }>;
const NAMES: [string, string, string][] = [
  ['yahoo', 'Yahoo Finance', 'Main price source for stocks, indices, FX and futures'],
  ['cnbc', 'CNBC quotes', 'Backup: takes over any price Yahoo misses'],
  ['binance', 'Binance', 'Bitcoin and Ether'],
  ['history', 'Yahoo charts', 'Price history for the chart'],
  ['cnbc-chart', 'CNBC charts', 'Backup: chart history when Yahoo\u2019s fails (daily bars only for Bursa stocks)'],
  ['news', 'News feeds', 'Fed, ECB, CNBC, MarketWatch, Malaysian outlets'],
  ['calendar', 'Calendars', 'BLS, BEA, DOSM release dates'],
  ['treasury', 'US Treasury', 'Yield curve'],
];

/** Which upstream answered, and when. Opens from "Prices" in the status bar. */
export function SourcesPanel({ onClose }: { onClose: () => void }) {
  const [up, setUp] = useState<Up | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  const quotes = useStore((s) => s.quotes);
  useEffect(() => {
    let on = true;
    ref.current?.showModal();
    const load = () => api<{ upstream?: Up }>('health').then((r) => on && setUp(r?.data.upstream ?? null));
    load();
    const t = setInterval(load, 10_000);
    return () => { on = false; clearInterval(t); };
  }, []);
  const all = Object.values(quotes);
  const backup = all.filter((q) => q.via === 'CNBC' && q.live).length;
  const saved = all.filter((q) => q.saved).length;
  const demo = !useStore((s) => s.sources.quotes?.live);
  const real = useStore((s) => !!s.sources.quotes?.real), curve = useStore((s) => !!s.sources.yields?.live);
  return (
    <dialog ref={ref} className="sources" aria-label="Data sources" onClose={onClose} onKeyDown={(e) => e.stopPropagation()} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="panel-head">
        <h2>Where the data comes from</h2>
        <button className="icon-btn" onClick={() => ref.current?.close()} aria-label="Close" title="Close"><X size={16} strokeWidth={1.75} /></button>
      </div>
      {isProxyDown() || !up ? <p>{isProxyDown() ? real || curve ? `This page has no server. ${[real && 'The prices marked with a date', curve && `${real ? 'the' : 'The'} Treasury curve`].filter(Boolean).join(' and ')} are real, saved once a day. Everything else is demo data. Run it on your computer for real prices.` : 'This copy runs without its server, so every number is demo data. Run it on your computer for real prices.' : 'Checking…'}</p> : (
        <ul>
          {NAMES.map(([k, name, what]) => {
            const u = up[k];
            const state = !u ? 'wait' : u.fail && (!u.ok || u.fail > u.ok) ? 'bad' : 'ok';
            return (
              <li key={k} className={state}>
                <i />
                <span><b>{name}</b><small>{what}</small>{state === 'bad' && <small className="err">Not answering, last tried {ago(u!.fail!)} ago{u?.ok ? `; last answer ${ago(u.ok)} ago` : ''}</small>}</span>
                <em>{!u ? 'not asked yet' : state === 'ok' ? `${ago(u.ok!)} ago` : ''}</em>
              </li>
            );
          })}
        </ul>
      )}
      <p>{demo ? real || curve ? <>Real numbers: US Treasury and <a href="https://frankfurter.dev" target="_blank" rel="noopener noreferrer">Frankfurter</a>, for exchange rates.</> : 'Prices on screen are demo data until a price source answers.' : <>{backup ? `${backup} price${backup > 1 ? 's' : ''} on screen came from the backup source. ` : ''}{saved ? `${saved} ${saved > 1 ? 'are saved copies' : 'is a saved copy'}, shown with their age, and never trigger alerts.` : backup ? '' : 'Every price on screen came from the main source.'}</>}</p>
    </dialog>
  );
}
