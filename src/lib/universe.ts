// Which market the map, pulse and filters show: US large caps or Bursa Malaysia large caps.
import { MARKETS, UNIVERSES, type Sector, type Stock } from '../data/universe';
import { useStore } from '../store';
import type { Quote } from './types';

export const useUniverse = () => UNIVERSES[useStore((s) => s.universe)];
export const marketOf = (u: { market: string }) => MARKETS.find((m) => m.s === u.market) ?? MARKETS[0];

/** A sector's move: its ETF when there is one, otherwise the cap-weighted move of its stocks. */
export function sectorPct(sec: Sector, stocks: Stock[], quotes: Record<string, Quote>) {
  if (sec.etf && quotes[sec.etf]) return quotes[sec.etf].pct;
  let w = 0, v = 0;
  for (const s of stocks) { if (s.sec !== sec.id) continue; const q = quotes[s.s]; if (!q) continue; const c = q.cap ?? s.cap; w += c; v += c * q.pct; }
  return w ? v / w : 0;
}

/** Switch the map's market, and bring the chart along when it's showing a stock from the other market. */
export function switchUniverse(id: keyof typeof UNIVERSES) {
  const st = useStore.getState(), u = UNIVERSES[id];
  st.set({ universe: id });
  if (!u.stocks.some((s) => s.s === st.symbol)) {
    const mine = st.watchlist.find((s) => u.stocks.some((x) => x.s === s));
    st.setSymbol(mine ?? [...u.stocks].sort((a, b) => b.cap - a.cap)[0].s);
  }
}
