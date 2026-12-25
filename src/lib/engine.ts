// The data engine: polls the proxy, falls back to demo data, runs alerts and movement signals.
import { useEffect } from 'react';
import { useStore } from '../store';
import { api, DEMO_ONLY, isProxyDown, post } from './api';
import type { Alert, CalEvent, Holding, NewsItem, Quote, YieldGrid } from './types';
type Mine = { watchlist: string[]; holdings: Record<string, Holding>; alerts: Omit<Alert, 'created'>[]; universe: 'us' | 'my' };
import { demoNews, demoQuotes, demoYields, seedCalendar, tickDemo } from '../data/demo';
import { MACRO, MY_MACRO, MARKETS, SECTORS, ALL_STOCKS, nameOf } from '../data/universe';
import { isOpen } from './sessions';
import { demoReal } from './demo-real';

const ALL = [...new Set([...MACRO.map((m) => m.s), ...MY_MACRO.map((m) => m.s), ...SECTORS.map((s) => s.etf), ...ALL_STOCKS.map((s) => s.s), ...MARKETS.map((m) => m.s)])];

const asSaved = (qs: Record<string, Quote>) => Object.fromEntries(Object.entries(qs).map(([k, q]) => [k, q.live ? { ...q, saved: true } : q]));

async function refreshQuotes(first: boolean) {
  const st = useStore.getState();
  const base = Object.keys(st.quotes).length ? st.quotes : demoQuotes();
  const extra = st.watchlist.filter((s) => !ALL.includes(s));
  const spark = [...new Set([...MACRO.map((m) => m.s), ...st.watchlist, st.symbol])];
  const res = await api<Record<string, Quote>>(`quotes?symbols=${encodeURIComponent([...ALL, ...extra].join(','))}&spark=${encodeURIComponent(spark.join(','))}`, first ? 45000 : 30000);
  if (res && Object.keys(res.data).length > 0) {
    const merged = asSaved(base); // whatever this answer leaves out is no longer a current price
    const isFresh = (k: string) => !res.stale || !!res.fresh?.includes(k);
    for (const [k, v] of Object.entries(res.data)) merged[k] = { ...v, live: true, saved: !isFresh(k), t: isFresh(k) ? Date.now() : res.stale, name: v.name ?? nameOf(k) };
    const want = [...ALL, ...extra], liveCount = want.filter((k) => merged[k]?.live && !merged[k].saved).length;
    st.set({ quotes: merged });
    st.setSource('quotes', res.stale && liveCount < want.length / 2
      ? { live: true, src: res.src, t: res.stale, note: 'offline: saved copy', stale: true }
      : { live: true, src: res.src, t: Date.now(), note: `${liveCount}/${want.length} live`, partial: liveCount < want.length * 0.9 ? `${liveCount}/${want.length} LIVE` : undefined });
  } else if (st.sources.quotes?.live) {
    // Real prices were on screen: keep them, marked as saved, instead of drifting them with the demo generator.
    st.set({ quotes: asSaved(st.quotes) });
    st.setSource('quotes', { ...st.sources.quotes, note: 'source unavailable: saved copy', stale: true });
  } else {
    if (DEMO_ONLY) return demoPrices();
    st.set({ quotes: base });
    st.setSource('quotes', { live: false, src: 'Demo generator', t: Date.now(), note: isProxyDown() ? 'proxy offline' : 'live source unavailable' });
  }
}

/** The browser demo: demo prices, with the few real daily rates that a public page may show put over them. */
async function demoPrices() {
  const real = (await demoReal())?.quotes ?? {};
  const st = useStore.getState(), quotes = Object.keys(st.quotes).length ? { ...st.quotes } : demoQuotes();
  const made: Record<string, Quote> = Object.keys(quotes).some((k) => quotes[k].daily && !real[k]) ? demoQuotes() : {};
  for (const k of Object.keys(quotes)) if (quotes[k].daily && !real[k] && made[k]) quotes[k] = made[k]; // it got too old: back to a demo price, marked as one
  const n = Object.keys(real).length;
  st.set({ quotes: { ...quotes, ...real } });
  st.setSource('quotes', { live: false, src: 'Demo generator', t: Date.now(), note: n ? `${n} real daily rates, every other price is demo data` : 'no server on this page', real: n || undefined });
}

async function refreshNews() {
  const st = useStore.getState();
  const res = await api<NewsItem[]>(`news?symbols=${encodeURIComponent(st.watchlist.slice(0, 12).join(','))}`);
  if (res && res.data.length) {
    st.set({ news: mergeSignals(res.data) });
    st.setSource('news', { live: true, src: res.src, t: Date.now() });
  } else {
    st.set({ news: mergeSignals(demoNews(st.quotes)) });
    st.setSource('news', { live: false, src: 'Demo feed', t: Date.now() });
  }
}

function mergeSignals(items: NewsItem[]) {
  const keep = useStore.getState().news.filter((n) => n.kind === 'alert');
  return [...keep, ...items].sort((a, b) => b.t - a.t).slice(0, 80);
}

async function refreshCalendar() {
  const st = useStore.getState();
  const res = await api<CalEvent[]>('calendar');
  const seed = seedCalendar();
  if (res && res.data.length) {
    const byId = new Map([...seed, ...res.data].map((e) => [e.title + new Date(e.t).toISOString().slice(0, 10), e]));
    st.set({ calendar: [...byId.values()].filter((e) => e.t > Date.now() - 3 * 3600_000).sort((a, b) => a.t - b.t) });
    st.setSource('calendar', { live: true, src: res.src, t: Date.now() });
  } else {
    st.set({ calendar: seed });
    st.setSource('calendar', { live: false, src: 'Official 2027 dates (built in)', t: Date.now() });
  }
}

async function refreshYields() {
  const st = useStore.getState();
  const res = await api<YieldGrid>('yields');
  let real: Awaited<ReturnType<typeof demoReal>> = null;
  if (res && res.data.dates.length > 5) {
    st.set({ yields: res.data });
    st.setSource('yields', { live: true, src: res.src, t: res.stale ?? Date.now(), stale: !!res.stale });
  } else if (DEMO_ONLY && (real = await demoReal())?.yields) {
    st.set({ yields: real.yields });
    st.setSource('yields', { live: true, src: 'US Treasury', t: real.built, note: 'saved once a day', daily: true });
  } else {
    st.set({ yields: demoYields() });
    st.setSource('yields', { live: false, src: 'Demo curve', t: Date.now() });
  }
}

const announced = new Set<string>();
function checkAlerts(prev: Record<string, Quote>) {
  const st = useStore.getState();
  let changed = false;
  const alerts = st.alerts.map((a) => {
    const q = st.quotes[a.s];
    if (a.fired || !q || (!DEMO_ONLY && (!q.live || q.saved))) return a; // a made-up or old price must not use up a real alert
    const hit = a.op === '>' ? q.price >= a.px : q.price <= a.px;
    if (!hit) return a;
    changed = true;
    const title = `${a.s} ${a.op === '>' ? 'crossed above' : 'fell below'} ${a.px}`;
    st.toast({ title, body: `Now ${q.price.toFixed(2)}`, tone: a.op === '>' ? 'pos' : 'neg', sym: a.s });
    st.set({ news: [{ id: `alert-${a.id}`, title, src: 'Your alert', t: Date.now(), syms: [a.s], tone: a.op === '>' ? 'pos' : 'neg', kind: 'alert' as const }, ...st.news] });
    try { if (Notification.permission === 'granted') new Notification('Mini Bloomberg', { body: title }); } catch { /* unsupported */ }
    return { ...a, fired: Date.now() };
  });
  if (changed) { st.set({ alerts }); localStorage.setItem('mb:alerts', JSON.stringify(alerts)); }
  // Unusual moves on the watchlist become signals once per symbol per day.
  if (!st.sources.quotes?.live) return; // demo ticks are noise, not signals
  for (const s of st.watchlist) {
    const q = st.quotes[s], p = prev[s];
    if (!q?.live || q.saved || !p) continue; // the same rule as above
    const crossed = [2, 4, 6].find((lvl) => Math.abs(p.pct) < lvl && Math.abs(q.pct) >= lvl);
    if (crossed && !announced.has(`${s}:${crossed}`)) {
      announced.add(`${s}:${crossed}`);
      st.toast({ title: `${s} ${q.pct > 0 ? 'up' : 'down'} ${Math.abs(q.pct).toFixed(1)}% today`, tone: q.pct > 0 ? 'pos' : 'neg', sym: s });
    }
  }
}

export const _internal = { demoPrices, refreshQuotes, refreshYields, checkAlerts }; // for the tests

export function useDataEngine() {
  useEffect(() => {
    let alive = true, pullT: ReturnType<typeof setInterval> | undefined;
    const st = useStore.getState();
    st.set({ quotes: demoQuotes() });
    (async () => {
      const h = await api<{ push?: string[]; remote?: boolean }>('health', 3000);
      if (h && !isProxyDown() && h.data.remote) {
        // A phone on the same Wi-Fi: show the computer's watchlist, holdings and alerts, refreshed every minute.
        let first = true;
        const pull = async () => {
          const m = await api<Mine>('mine');
          if (!m || !alive) return;
          useStore.setState({ remote: true, watchlist: m.data.watchlist.length ? m.data.watchlist : useStore.getState().watchlist, holdings: m.data.holdings, alerts: m.data.alerts.map((a) => ({ created: 0, ...a })) });
          if (first && m.data.universe !== useStore.getState().universe) import('./universe').then((u) => u.switchUniverse(m.data.universe));
          first = false;
        };
        await pull();
        pullT = setInterval(pull, 60_000);
      } else if (h && !isProxyDown()) {
        // Keep the local server's copy of your watchlist, holdings and alerts, so it can alert your phone with the browser closed
        // and show them on your phone over Wi-Fi.
        const push = () => { const s = useStore.getState(); post('sync', { watchlist: s.watchlist, alerts: s.alerts, holdings: s.holdings, universe: s.universe }); };
        push();
        useStore.setState({ push: h.data.push ?? [] });
        let last = '';
        useStore.subscribe((s) => { const k = JSON.stringify([s.watchlist, s.alerts, s.holdings, s.universe]); if (k !== last) { last = k; push(); } });
      }
      if (!alive) return;
      await Promise.all([refreshQuotes(true), refreshYields(), refreshCalendar()]);
      await refreshNews();
    })();
    const qT = setInterval(() => { const prev = useStore.getState().quotes; refreshQuotes(false).then(() => checkAlerts(prev)); }, 30_000);
    const tick = setInterval(() => {
      const s = useStore.getState();
      if (s.sources.quotes?.live) return;
      const prev = s.quotes;
      s.set({ quotes: tickDemo(prev, isOpen(MARKETS[0])) });
      checkAlerts(prev);
    }, 2500);
    const nT = setInterval(refreshNews, 120_000);
    const cT = setInterval(refreshCalendar, 3600_000);
    return () => { alive = false; clearInterval(pullT); clearInterval(qT); clearInterval(tick); clearInterval(nT); clearInterval(cT); };
  }, []);
}
