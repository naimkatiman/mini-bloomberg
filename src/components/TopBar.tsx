import { useEffect, useState } from 'react';
import { Command, Radio, Search, Laptop } from 'lucide-react';
import { useStore } from '../store';
import { MACRO as US_MACRO, MY_MACRO, MARKETS } from '../data/universe';
import { fmtLocal, isOpen, nextOpen } from '../lib/sessions';
import { countdown, px } from '../lib/format';
import { signCss } from '../lib/color';
import { Spark } from './Spark';
import { Pill } from './Pill';


export function TopBar() {
  const MACRO = useStore((st) => st.universe) === 'my' ? MY_MACRO : US_MACRO;
  const quotes = useStore((s) => s.quotes);
  const cb = useStore((s) => s.colorblind);
  const remote = useStore((s) => s.remote);
  const setSymbol = useStore((s) => s.setSymbol);
  const src = useStore((s) => s.sources.quotes);
  const set = useStore((s) => s.set);
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const live = !!src?.live;
  const closed = !isOpen(MARKETS[0], now);
  return (
    <header className="topbar">
      <div className="brand" onClick={() => window.dispatchEvent(new Event('mb:reset-camera'))} title="Reset view">
        <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width={26} height={26} />
        <span className="brand-name">mini<b>bloomberg</b></span>
      </div>
      <div className="strip" role="list">
        {MACRO.map((m) => {
          const q = quotes[m.s];
          if (!q) return null;
          return (
            <button key={m.s} className="chip" role="listitem" onClick={() => setSymbol(m.s)} title={`${m.label} · click to chart`}>
              <span className="chip-label">{m.label}</span>
              <span className="chip-px num">{px(q.price, m.dp)}</span>
              <Pill v={q.pct} size="sm" />
              <span className="chip-spark" style={{ opacity: closed && !m.s.endsWith('-USD') ? 0.45 : 1 }}><Spark data={q.spark.slice(-40)} color={signCss(q.pct, cb)} w={34} h={16} fill={false} /></span>
            </button>
          );
        })}
      </div>
      <MarketState now={now} />
      {remote && <span className="remote-chip" title="Your computer's watchlist, holdings and alerts, refreshed every minute. Change them on the computer." aria-label="From your computer"><Laptop size={12} /><span className="desk">FROM YOUR COMPUTER</span></span>}
      <span className={`live ${src?.stale || src?.partial ? 'demo' : live ? 'on' : 'demo'}`} title={src?.stale ? `Offline: showing prices saved at ${new Date(src.t).toLocaleTimeString()}` : live ? `Live: ${src?.src} (${src?.note ?? ''})` : `Demo data: ${src?.note ?? ''}. Run npm run dev for live data.`}>
        <Radio size={13} />{src?.stale ? `SAVED ${new Date(src.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : src?.partial ? src.partial : live ? (isOpen(MARKETS[0], now) ? 'LIVE' : 'REAL DATA') : 'DEMO DATA'}
      </span>
      <button className="cmd-btn" onClick={() => set({ cmdOpen: true })} aria-label="Open command bar">
        <Command size={14} className="desk" /><Search size={15} className="phone" /><span>Ask or type a code</span><kbd>/</kbd>
      </button>
    </header>
  );
}

const tzShort = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? '';
function MarketState({ now }: { now: Date }) {
  const us = MARKETS[0];
  if (isOpen(us, now)) return <span className="mstate open" title="US regular session"><b />US open</span>;
  const n = nextOpen([us], now);
  const any = MARKETS.filter((m) => isOpen(m, now));
  return (
    <span className="mstate" title={any.length ? `Open now: ${any.map((m) => m.n).join(', ')}` : 'All tracked exchanges closed'}>
      <b className={any.length ? 'some' : ''} />US closed{n ? <small>opens {fmtLocal(n.t)} {tzShort} · in {countdown(n.t.getTime(), now.getTime())}</small> : null}
    </span>
  );
}
