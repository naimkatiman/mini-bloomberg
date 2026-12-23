import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useStore } from '../store';
import { MACRO as US_MACRO, MY_MACRO, MARKETS } from '../data/universe';
import { fmtLocal, isOpen, nextOpen } from '../lib/sessions';
import { countdown, px } from '../lib/format';
import { signCss } from '../lib/color';
import { Spark } from './Spark';
import { Pill } from './Pill';
import { PriceTag } from './PriceTag';
import { FromComputer } from './FromComputer';

export function TopBar() {
  const MACRO = useStore((st) => st.universe) === 'my' ? MY_MACRO : US_MACRO;
  const quotes = useStore((s) => s.quotes);
  const cb = useStore((s) => s.colorblind);
  const symbol = useStore((s) => s.symbol);
  const setSymbol = useStore((s) => s.setSymbol);
  const src = useStore((s) => s.sources.quotes);
  const set = useStore((s) => s.set);
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const live = !!src?.live;
  const state = src?.stale ? 'saved' : src?.partial ? 'partial' : live ? 'on' : 'demo';
  const closed = !isOpen(MARKETS[0], now);
  return (
    <>
      <header className="topbar">
        <button className="brand" onClick={() => window.dispatchEvent(new Event('mb:reset-camera'))} title="Reset view" aria-label="Mini Bloomberg: reset view">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width={24} height={24} />
          <span className="brand-name">mini<b>bloomberg</b></span>
        </button>
        <button className="cmd-btn" onClick={() => set({ cmdOpen: true })} aria-label="Open command bar">
          <Search size={16} strokeWidth={1.75} /><span>Ask or type a code</span><kbd>/</kbd>
        </button>
        <span className="grow" />
        <MarketState now={now} />
        <FromComputer />
        <span className={`live ${state}`} title={src?.stale ? `Offline: showing prices saved at ${new Date(src.t).toLocaleTimeString()}` : live ? `Live: ${src?.src} (${src?.note ?? ''})` : `Demo data: ${src?.note ?? ''}. Run npm run dev for live data.`}>
          <i />{src?.stale ? `SAVED ${new Date(src.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : src?.partial ? src.partial : live ? (isOpen(MARKETS[0], now) ? 'LIVE' : 'REAL DATA') : 'DEMO DATA'}
        </span>
      </header>
      <div className="tape">
        <FromComputer />
        <MarketState now={now} />
        {MACRO.map((m) => {
          const q = quotes[m.s];
          if (!q) return null;
          return (
            <button key={m.s} className={`quote ${symbol === m.s ? 'on' : ''}`} onClick={() => setSymbol(m.s)} title={`${m.label} · click to chart`}>
              <span className="quote-text">
                <span className="quote-label">{m.label}<PriceTag q={q} /></span>
                <span className="quote-px"><span className="num">{px(q.price, m.dp)}</span><Pill v={q.pct} size="sm" /></span>
              </span>
              <span className="quote-spark" style={{ opacity: closed && !m.s.endsWith('-USD') ? 0.5 : 1 }}><Spark data={q.spark.slice(-40)} color={signCss(q.pct, cb)} w={36} h={20} /></span>
            </button>
          );
        })}
      </div>
    </>
  );
}

const tzShort = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? '';
function MarketState({ now }: { now: Date }) {
  const us = MARKETS[0];
  if (isOpen(us, now)) return <span className="mstate open" title="US regular session"><i />US open</span>;
  const n = nextOpen([us], now);
  const any = MARKETS.filter((m) => isOpen(m, now));
  return (
    <span className="mstate" title={any.length ? `Open now: ${any.map((m) => m.n).join(', ')}` : 'All tracked exchanges closed'}>
      <i />US closed{n ? <small>opens {fmtLocal(n.t)} {tzShort} · in {countdown(n.t.getTime(), now.getTime())}</small> : null}
    </span>
  );
}
