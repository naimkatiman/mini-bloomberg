import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useStore } from '../store';
import { MACRO as US_MACRO, MY_MACRO, MARKETS } from '../data/universe';
import { fmtLocal, holidayOn, isOpen, nextOpen } from '../lib/sessions';
import { countdown, px } from '../lib/format';
import { signCss } from '../lib/color';
import { Spark } from './Spark';
import { Move } from './Pill';
import { PriceTag } from './PriceTag';
import { FromComputer } from './FromComputer';
import { showQuote } from '../lib/showQuote';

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
          <i />{src?.stale ? `SAVED ${new Date(src.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : src?.partial ? src.partial : live ? (isOpen(MARKETS[0], now) ? 'LIVE' : 'REAL DATA') : src?.real ? 'MOSTLY DEMO' : 'DEMO DATA'}
        </span>
      </header>
      <div className="tape">
        <FromComputer />
        <MarketState now={now} />
        {MACRO.map((m) => {
          const q = quotes[m.s];
          if (!q) return null;
          return (
            <button key={m.s} className={`quote ${symbol === m.s ? 'on' : ''}`} onClick={() => { setSymbol(m.s); showQuote(); }} title={`${m.label} · click to chart`}>
              <span className="quote-text">
                <span className="quote-label">{m.label}<PriceTag q={q} /></span>
                <span className="quote-px"><span className="num">{px(q.price, m.dp)}</span>{closed && q.pct === 0 && !m.s.endsWith('-USD') ? <span className="quote-shut" title="No trading since the last close">closed</span> : closed && !m.s.endsWith('-USD') ? <span className="quote-last" title="Market closed: this is the last session's change"><Move sym={m.s} q={q} /></span> : <Move sym={m.s} q={q} />}</span>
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
  // The market of the map on screen: US, or Bursa when the Malaysia view is on.
  const my = useStore((s) => s.universe) === 'my';
  const mk = my ? MARKETS.find((m) => m.s === '^KLSE') ?? MARKETS[0] : MARKETS[0];
  const name = my ? 'Bursa' : 'US';
  if (isOpen(mk, now)) return <span className="mstate open" title={`${mk.n} regular session`}><i />{name} open</span>;
  const n = nextOpen([mk], now);
  const any = MARKETS.filter((m) => isOpen(m, now));
  const hol = holidayOn(mk.tz, now);
  return (
    <span className="mstate" title={any.length ? `Open now: ${any.map((m) => m.n).join(', ')}` : 'All tracked exchanges closed'}>
      <i />{name} closed{hol ? ` (${hol})` : ''}{n ? <small>opens {fmtLocal(n.t)} {tzShort} · in {countdown(n.t.getTime(), now.getTime())}</small> : null}
    </span>
  );
}
