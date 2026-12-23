import { Eye, Gauge, Keyboard } from 'lucide-react';
import { useStore } from '../store';
import { ago } from '../lib/format';
import { MARKETS } from '../data/universe';
import { isOpen } from '../lib/sessions';

const CLOCKS = [['NY', 'America/New_York', '^GSPC'], ['LDN', 'Europe/London', '^FTSE'], ['KL', 'Asia/Kuala_Lumpur', '^KLSE'], ['TYO', 'Asia/Tokyo', '^N225']] as const;
import { useEffect, useState } from 'react';
import { SourcesPanel } from './SourcesPanel';

const LABEL: Record<string, string> = { quotes: 'Prices', news: 'Wire', calendar: 'Calendar', yields: 'Curve' };

export function StatusBar() {
  const sources = useStore((s) => s.sources);
  const cb = useStore((s) => s.colorblind);
  const quality = useStore((s) => s.quality);
  const set = useStore((s) => s.set);
  const [, tick] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 5000); return () => clearInterval(t); }, []);
  return (
    <footer className="statusbar">
      {Object.entries(LABEL).map(([k, l]) => {
        const s = sources[k];
        return (
          <button key={k} className="src" onClick={() => setOpen(!open)} aria-expanded={open} title={`${s ? `${s.src}${s.note ? ` · ${s.note}` : ''}` : 'loading'} · click for every source`}>
            <i className={s ? (s.live && !s.stale && !s.partial ? 'ok' : 'demo') : 'wait'} />{l}<small>{s ? `${s.stale ? 'saved' : s.live ? s.src : 'demo'} · ${ago(s.t)}` : '…'}</small>
          </button>
        );
      })}
      {open && <SourcesPanel onClose={() => setOpen(false)} />}
      <span className="grow" />
      {CLOCKS.map(([k, tz, mk]) => { const o = isOpen(MARKETS.find((m) => m.s === mk)!); return (
        <span key={k} className="sclock" title={`${k} market ${o ? 'open' : 'closed'}`}><i className={o ? 'ok' : ''} />{k} <span className="num">{new Date().toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' })}</span></span>); })}
      <span className="disclaimer">Not investment advice · free data can be delayed</span>
      <button className={cb ? 'on' : ''} onClick={() => set({ colorblind: !cb })} title="Colour-blind palette"><Eye size={13} /></button>
      <span className="q" title="3D quality adapts to your device"><Gauge size={13} />{['Lite', 'Balanced', 'Max'][quality]}</span>
      <button onClick={() => set({ helpOpen: true })} title="Shortcuts (?)"><Keyboard size={13} /></button>
    </footer>
  );
}
