import { create } from 'zustand';
import type { Alert, CalEvent, Holding, NewsItem, Quote, Range, View, YieldGrid } from './lib/types';
import { DEFAULT_WATCHLIST, type UniverseId } from './data/universe';
import { demoQuotes } from './data/demo';

export type SourceState = { live: boolean; src: string; t: number; note?: string; stale?: boolean; partial?: string; real?: number; daily?: boolean }; // real: how many prices are real while the rest are demo (browser demo)
export type Toast = { id: string; title: string; body?: string; tone: 'pos' | 'neg' | 'neu'; sym?: string };
export type Highlight = { kind: 'none' } | { kind: 'gainers' } | { kind: 'losers' } | { kind: 'sector'; id: string };

const load = <T,>(k: string, d: T): T => {
  try { const v = localStorage.getItem(`mb:${k}`); return v ? (JSON.parse(v) as T) : d; } catch { return d; }
};
const save = (k: string, v: unknown) => { try { localStorage.setItem(`mb:${k}`, JSON.stringify(v)); } catch { /* private mode */ } };

const hash = new URLSearchParams(location.hash.slice(1));
const initialView = (['map', 'curve', 'globe'] as View[]).includes(hash.get('v') as View) ? (hash.get('v') as View) : 'map';

type S = {
  quotes: Record<string, Quote>;
  candles: Record<string, { t: number; live: boolean }>;
  news: NewsItem[];
  calendar: CalEvent[];
  yields: YieldGrid | null;
  sources: Record<string, SourceState>;
  symbol: string;
  compare: string[];
  view: View;
  range: Range;
  watchlist: string[];
  alerts: Alert[];
  holdings: Record<string, Holding>;
  highlight: Highlight;
  colorblind: boolean;
  map3d: boolean;
  universe: UniverseId;
  quality: number; // 0 low, 1 mid, 2 high
  cmdOpen: boolean;
  helpOpen: boolean;
  briefOpen: boolean;
  phoneOpen: boolean;
  push: string[]; // phone channels the local server has set up (ntfy, telegram)
  remote: boolean; // this is a phone showing the computer's copy over Wi-Fi (read-only)
  toasts: Toast[];
  set: (p: Partial<S>) => void;
  setSymbol: (s: string) => void;
  setView: (v: View) => void;
  toggleWatch: (s: string, on?: boolean) => void;
  setWatchlist: (list: string[]) => void;
  addAlert: (a: Omit<Alert, 'id' | 'created'>) => void;
  removeAlert: (id: string) => void;
  setHolding: (s: string, h: Holding | null) => void;
  toast: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: string) => void;
  setSource: (k: string, v: SourceState) => void;
};

export const useStore = create<S>((set, get) => ({
  quotes: demoQuotes(),
  candles: {},
  news: [],
  calendar: [],
  yields: null,
  sources: {},
  // A link to the Bursa map with no symbol opens on Maybank rather than a US stock.
  symbol: hash.get('s') ?? (hash.get('u') === 'my' ? '1155.KL' : load('symbol', 'NVDA')),
  compare: [],
  view: initialView,
  range: load<Range>('range', '6M'),
  watchlist: load('watchlist', DEFAULT_WATCHLIST),
  alerts: load<Alert[]>('alerts', []),
  holdings: load<Record<string, Holding>>('holdings', {}),
  highlight: { kind: 'none' },
  colorblind: load('colorblind', false),
  map3d: hash.get('m') === '3d' ? true : load('map3d', false),
  universe: hash.get('u') === 'my' ? 'my' : hash.get('u') === 'us' ? 'us' : load<UniverseId>('universe', 'us'),
  quality: 2,
  cmdOpen: false,
  helpOpen: false,
  briefOpen: false,
  phoneOpen: false,
  push: [],
  remote: false,
  toasts: [],
  set: (p) => {
    set(p);
    if ('range' in p) save('range', p.range);
    if ('colorblind' in p) save('colorblind', p.colorblind);
    if ('map3d' in p) save('map3d', p.map3d);
    if ('universe' in p) { save('universe', p.universe); set({ highlight: { kind: 'none' } }); }
  },
  setSymbol: (s) => { set({ symbol: s, compare: [] }); save('symbol', s); syncHash(); },
  setView: (v) => { set({ view: v }); syncHash(); },
  setWatchlist: (list) => { set({ watchlist: list }); save('watchlist', list); },
  toggleWatch: (s, on) => {
    const w = get().watchlist;
    const has = w.includes(s);
    const next = (on ?? !has) ? (has ? w : [...w, s]) : w.filter((x) => x !== s);
    set({ watchlist: next }); save('watchlist', next);
  },
  addAlert: (a) => {
    const next = [...get().alerts, { ...a, id: crypto.randomUUID?.() ?? String(Math.random()), created: Date.now() }];
    set({ alerts: next }); save('alerts', next);
  },
  setHolding: (s, h) => {
    const next = { ...get().holdings };
    if (h && h.qty > 0) next[s] = h; else delete next[s];
    set({ holdings: next }); save('holdings', next);
    if (h && h.qty > 0) get().toggleWatch(s, true);
  },
  removeAlert: (id) => { const next = get().alerts.filter((a) => a.id !== id); set({ alerts: next }); save('alerts', next); },
  toast: (t) => {
    const id = String(Math.random());
    set({ toasts: [...get().toasts.slice(-3), { ...t, id }] });
    setTimeout(() => get().dismiss(id), 5000);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  setSource: (k, v) => set({ sources: { ...get().sources, [k]: v } }),
}));

function syncHash() {
  const { symbol, view } = useStore.getState();
  history.replaceState(null, '', `#s=${encodeURIComponent(symbol)}&v=${view}`);
}

export const up = (v: number) => v >= 0;
