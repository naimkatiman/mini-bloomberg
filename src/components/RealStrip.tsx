// Browser demo only: TradingView's free ticker tape, so visitors see real stocks, gold and coins beside
// the demo ones. TradingView draws it from its own data and keeps its logo and credit line; nothing in it
// feeds the map, the charts or an alert. If it doesn't load, the strip goes away and the demo is as before.
import { useEffect, useRef, useState } from 'react';

const SRC = 'https://widgets.tradingview-widget.com/w/en/tv-ticker-tape.js';
const TAG = 'tv-ticker-tape';
const SYMBOLS = 'FOREXCOM:SPXUSD,FOREXCOM:NSXUSD,NASDAQ:NVDA,NASDAQ:AAPL,NASDAQ:MSFT,NASDAQ:TSLA,CMCMARKETS:GOLD,BITSTAMP:BTCUSD,BITSTAMP:ETHUSD,FX:EURUSD';
const WAIT = 10_000;

export function RealStrip() {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'wait' | 'on' | 'off'>('wait');
  useEffect(() => {
    let gone = false;
    const late = setTimeout(() => { if (!gone) setState((s) => (s === 'on' ? s : 'off')); }, WAIT);
    import(/* @vite-ignore */ SRC).then(() => customElements.whenDefined(TAG)).then(() => {
      if (gone || !box.current || box.current.firstChild) return;
      const el = document.createElement(TAG);
      for (const [k, v] of [['symbols', SYMBOLS], ['item-size', 'compact'], ['theme', 'dark'], ['transparent', '']]) el.setAttribute(k, v);
      box.current.append(el);
      setState('on');
    }).catch(() => { if (!gone) setState('off'); });
    return () => { gone = true; clearTimeout(late); };
  }, []);
  if (state === 'off') return null;
  return (
    <section className="real-strip" aria-label="Real prices from TradingView">
      <p><b>Real prices</b><span>Stocks are delayed</span></p>
      <div ref={box}>{null}</div>
    </section>
  );
}
