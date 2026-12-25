import { useEffect, useState } from 'react';
import { Eye, Gauge, Keyboard } from 'lucide-react';
import { useStore } from '../store';
import { ago } from '../lib/format';
import { MARKETS } from '../data/universe';
import { isOpen } from '../lib/sessions';
import { SourcesPanel } from './SourcesPanel';

const CLOCKS = [['NY', 'America/New_York', '^GSPC'], ['LDN', 'Europe/London', '^FTSE'], ['KL', 'Asia/Kuala_Lumpur', '^KLSE'], ['TYO', 'Asia/Tokyo', '^N225']] as const;
const LABEL: Record<string, string> = { quotes: 'Prices', news: 'Wire', calendar: 'Calendar', yields: 'Curve' };
const ICO = { size: 15, strokeWidth: 1.75 };

export function StatusBar() {
  const usShut = !isOpen(MARKETS[0]);
  const sources = useStore((s) => s.sources);
  const cb = useStore((s) => s.colorblind);
  const quality = useStore((s) => s.quality);
  const set = useStore((s) => s.set);
  const allDemo = Object.keys(LABEL).every((k) => sources[k] && !sources[k].live);
  const [, tick] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 5000); return () => clearInterval(t); }, []);
  return (
    <footer className="statusbar">
      <div className="srcs">
        {allDemo ? <button className="src" onClick={() => setOpen(true)} aria-haspopup="dialog" title="Prices, wire, calendar and curve are all demo data · click for every source"><i className="demo" /><b>All data</b><small className="num">demo · {ago(sources.quotes.t)}</small></button> : Object.entries(LABEL).map(([k, l]) => {
          const s = sources[k];
          return (
            <button key={k} className="src" onClick={() => setOpen(true)} aria-haspopup="dialog" title={`${s ? `${s.src}${s.note ? ` · ${s.note}` : ''}` : 'loading'} · click for every source`}>
              <i className={s ? (s.live && !s.stale && !s.partial ? 'ok' : 'demo') : 'wait'} /><b>{l}</b>{s ? <><small>{s.stale ? 'saved' : s.partial ? 'part live' : s.daily ? 'daily' : s.live ? (k === 'quotes' && usShut ? 'last close' : k === 'quotes' ? 'delayed' : 'live') : s.real ? 'mostly demo' : 'demo'}</small>{s.live && !s.daily && <small className="num">{ago(s.t)}</small>}</> : <small>…</small>}
            </button>
          );
        })}
      </div>
      {open && <SourcesPanel onClose={() => setOpen(false)} />}
      <div className="clocks">
        {CLOCKS.map(([k, tz, mk]) => { const o = isOpen(MARKETS.find((m) => m.s === mk)!); return (
          <span key={k} className="sclock" title={`${k} market ${o ? 'open' : 'closed'}`}><i className={o ? 'ok' : ''} />{k} <span className="num">{new Date().toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' })}</span></span>); })}
      </div>
      <span className="disclaimer">Not investment advice · free data can be delayed</span>
      <div className="status-tools">
        <button className={cb ? 'on' : ''} aria-pressed={cb} onClick={() => set({ colorblind: !cb })} title="Colour-blind palette" aria-label="Colour-blind palette"><Eye {...ICO} /></button>
        <span className="q" title="3D quality adapts to your device"><Gauge {...ICO} />{['Lite', 'Balanced', 'Max'][quality]}</span>
        <button onClick={() => set({ helpOpen: true })} title="Shortcuts (?)" aria-label="Shortcuts"><Keyboard {...ICO} /></button>
      </div>
    </footer>
  );
}
