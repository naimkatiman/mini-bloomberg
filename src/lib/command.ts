// The command bar brain: Bloomberg-style codes ("NVDA GP", "HMAP", "YC") and plain-English shortcuts
// ("show me banks", "alert btc above 100000", "compare aapl msft"). Runs locally, no model or key needed.
import { useStore } from '../store';
import { ALL_STOCKS, MACRO as US_MACRO, MY_MACRO, MARKETS, SECTORS, STOCKS, fromLabel, nameOf } from '../data/universe';
const MACRO = [...US_MACRO, ...MY_MACRO.filter((m) => !US_MACRO.some((u) => u.s === m.s))];
import type { Range } from './types';

export type Action = { id: string; label: string; hint?: string; kind: 'symbol' | 'view' | 'filter' | 'alert' | 'watch' | 'misc'; run: () => void; sym?: string };

const SECTOR_WORDS: Record<string, string[]> = {
  tech: ['tech', 'technology', 'semis', 'semiconductor', 'semiconductors', 'chips', 'software', 'ai'],
  comm: ['comm', 'communication', 'media', 'telecom', 'social'],
  disc: ['discretionary', 'consumer', 'retail', 'cars', 'autos'],
  fin: ['fin', 'financials', 'financial', 'banks', 'bank', 'payments', 'insurance'],
  health: ['health', 'healthcare', 'pharma', 'biotech', 'medical'],
  ind: ['industrials', 'industrial', 'defense', 'aerospace', 'airlines', 'rail'],
  staples: ['staples', 'food', 'beverages'],
  energy: ['energy', 'oil', 'gas'],
  util: ['utilities', 'utility', 'power'],
  re: ['realestate', 'reits', 'reit', 'property'],
  mat: ['materials', 'mining', 'metals', 'chemicals'],
};
const ALIASES: Record<string, string> = {
  BTC: 'BTC-USD', BITCOIN: 'BTC-USD', ETH: 'ETH-USD', ETHER: 'ETH-USD', ETHEREUM: 'ETH-USD', GOLD: 'GC=F', XAU: 'GC=F', XAUUSD: 'GC=F',
  OIL: 'CL=F', WTI: 'CL=F', VIX: '^VIX', DXY: 'DX-Y.NYB', DOLLAR: 'DX-Y.NYB', TNX: '^TNX', US10Y: '^TNX', EURUSD: 'EURUSD=X', USDMYR: 'MYR=X', MYR: 'MYR=X',
  SPX: '^GSPC', NIKKEI: '^N225', NKY: '^N225', DAX: '^GDAXI', FTSE: '^FTSE', HSI: '^HSI', KLCI: '^KLSE', STI: '^STI', SENSEX: '^BSESN', KOSPI: '^KS11',
  GOOG: 'GOOGL', BRK: 'BRK-B', 'BRK.B': 'BRK-B', NASDAQ: 'QQQ', 'S&P': 'SPY',
};
// Themes people say out loud, mapped to the names they usually mean.
const THEMES: Record<string, string[]> = {
  banks: ['JPM', 'BAC', 'WFC', 'C', 'GS', 'MS'], bank: ['JPM', 'BAC', 'WFC', 'C', 'GS', 'MS'],
  chips: ['NVDA', 'AVGO', 'AMD', 'MU', 'QCOM', 'INTC'], semis: ['NVDA', 'AVGO', 'AMD', 'MU', 'QCOM', 'INTC'], semiconductors: ['NVDA', 'AVGO', 'AMD', 'MU', 'QCOM', 'INTC'],
  ai: ['NVDA', 'MSFT', 'GOOGL', 'META', 'AVGO', 'PLTR'], oil: ['XOM', 'CVX', 'COP', 'EOG', 'SLB', 'CL=F'], payments: ['V', 'MA', 'AXP'],
  pharma: ['LLY', 'JNJ', 'ABBV', 'MRK', 'PFE'], crypto: ['BTC-USD', 'ETH-USD'], defense: ['LMT', 'RTX', 'GE', 'BA'], retail: ['AMZN', 'WMT', 'COST', 'HD', 'TJX'],
};
const RANGES: Range[] = ['1D', '5D', '1M', '6M', '1Y', '5Y'];
const KNOWN = [...ALL_STOCKS.map((s) => s.s), ...MACRO.map((m) => m.s), ...MARKETS.map((m) => m.s), ...SECTORS.map((s) => s.etf)];
const STOP = new Set(['SHOW', 'ME', 'THE', 'OPEN', 'CHART', 'GP', 'HOW', 'IS', 'ARE', 'DOING', 'TODAY', 'STOCKS', 'STOCK', 'PLEASE', 'GO', '<GO>', 'A', 'OF', 'FOR', 'ON', 'IN', 'AND']);

export function resolveSymbol(tok: string): string | null {
  const t = tok.toUpperCase().replace(/[,]/g, '');
  if (ALIASES[t]) return ALIASES[t];
  if (KNOWN.includes(t)) return t;
  if (KNOWN.includes(t + '.KL')) return t + '.KL';
  return fromLabel(t) ?? null;
}
const looksLikeTicker = (t: string) => /^[A-Z][A-Z0-9.\-=^]{0,9}$/.test(t) && !STOP.has(t);

export function parse(input: string): Action[] {
  const st = useStore.getState();
  const q = input.trim();
  const lower = q.toLowerCase();
  const words = lower.split(/\s+/).filter(Boolean);
  const toks = q.toUpperCase().split(/\s+/).filter(Boolean);
  const out: Action[] = [];
  const go = (sym: string, label?: string) => out.push({ id: `sym-${sym}`, sym, kind: 'symbol', label: label ?? `${sym}  ${nameOf(sym)}`, hint: 'GP', run: () => { st.setSymbol(sym); window.dispatchEvent(new CustomEvent('mb:focus-symbol', { detail: sym })); } });
  const view = (v: 'map' | 'curve' | 'globe', label: string, code: string) => out.push({ id: `view-${v}`, kind: 'view', label, hint: code, run: () => st.setView(v) });

  if (!q) {
    view('map', 'Market map: every S&P sector in 3D', 'HMAP');
    view('curve', 'Treasury yield curve surface', 'YC');
    view('globe', 'World markets and who is open now', 'WEI');
    out.push({ id: 'gain', kind: 'filter', label: 'Top gainers', hint: 'MOV+', run: () => { st.setView('map'); st.set({ highlight: { kind: 'gainers' } }); } });
    out.push({ id: 'lose', kind: 'filter', label: 'Top losers', hint: 'MOV−', run: () => { st.setView('map'); st.set({ highlight: { kind: 'losers' } }); } });
    out.push({ id: 'help', kind: 'misc', label: 'All commands and shortcuts', hint: '?', run: () => st.set({ helpOpen: true }) });
    return out;
  }

  // alert NVDA above 200 | alert btc < 90000 | NVDA ALRT > 200
  const am = lower.match(/(?:alert|alrt|notify|ping)\s*(?:me\s*)?(?:when\s*|if\s*)?([a-z0-9.\-=^&]+)\s*(?:alrt\s*)?(?:goes\s*|is\s*|crosses\s*)?(>|<|above|over|below|under)\s*\$?([\d.,]+k?)/i)
    ?? lower.match(/([a-z0-9.\-=^&]+)\s+(?:alrt|alert)\s*(>|<|above|over|below|under)\s*\$?([\d.,]+k?)/i);
  if (am) {
    const sym = resolveSymbol(am[1]) ?? am[1].toUpperCase();
    const op = /[>]|above|over/.test(am[2]) ? '>' : '<';
    let pxv = parseFloat(am[3].replace(/,/g, ''));
    if (/k$/i.test(am[3])) pxv *= 1000;
    out.push({ id: 'alert', kind: 'alert', sym, label: `Alert me when ${sym} goes ${op === '>' ? 'above' : 'below'} ${pxv.toLocaleString()}`, hint: 'ALRT', run: () => { st.addAlert({ s: sym, op, px: pxv }); st.toast({ title: `Alert set: ${sym} ${op} ${pxv.toLocaleString()}`, body: st.push.length ? `Your phone gets it too (${st.push.join(', ')})` : undefined, tone: 'neu', sym }); try { Notification.requestPermission?.(); } catch { /* ignore */ } } });
    return out;
  }

  // hold 10 nvda at 120 | bought 25 aapl @ 190.5 | hold nvda 0 (removes)
  const hm = lower.match(/^(?:hold|holding|own|bought|buy|add)\s+([\d.,]+)\s+(?:shares?\s+(?:of\s+)?|units?\s+(?:of\s+)?)?([a-z0-9.\-=^&]+)\s*(?:at|@|for)\s*\$?([\d.,]+)/i);
  const hz = lower.match(/^(?:hold|sold|sell|remove)\s+([a-z0-9.\-=^&]+)(?:\s+0|\s+all)?$/i);
  if (hm) {
    const qty = parseFloat(hm[1].replace(/,/g, '')), cost = parseFloat(hm[3].replace(/,/g, ''));
    const sym = resolveSymbol(hm[2]) ?? hm[2].toUpperCase();
    if (qty > 0 && cost > 0) out.push({ id: 'hold', kind: 'watch', sym, label: `Record ${qty.toLocaleString()} ${sym} at ${cost.toLocaleString()} (saved on this device)`, hint: 'HOLD', run: () => { st.setHolding(sym, { qty, cost }); st.setSymbol(sym); st.toast({ title: `Holding ${qty.toLocaleString()} ${sym}`, body: 'Your profit and loss now shows on the watchlist', tone: 'neu', sym }); } });
    return out;
  }
  if (hz && /^(sold|sell|remove)/.test(lower) || (hz && /\s(0|all)$/.test(lower))) {
    const sym = resolveSymbol(hz![1]) ?? hz![1].toUpperCase();
    if (st.holdings[sym]) { out.push({ id: 'unhold', kind: 'watch', sym, label: `Remove your ${sym} holding`, hint: 'HOLD', run: () => st.setHolding(sym, null) }); return out; }
  }

  // compare aapl msft | aapl vs msft
  if (/\b(compare|vs|versus)\b/.test(lower)) {
    const syms = toks.map(resolveSymbol).filter(Boolean) as string[];
    const extra = toks.filter((t) => looksLikeTicker(t) && !['COMPARE', 'VS', 'VERSUS'].includes(t) && !resolveSymbol(t));
    const all = [...new Set([...syms, ...extra])];
    if (all.length >= 2) {
      out.push({ id: 'cmp', kind: 'symbol', sym: all[0], label: `Compare ${all.join(' vs ')} (% change)`, hint: 'COMP', run: () => { st.setSymbol(all[0]); st.set({ compare: all.slice(1, 4) }); } });
      return out;
    }
  }

  // add / remove from watchlist
  const wm = lower.match(/^(add|watch|w|follow|remove|rm|unwatch|drop)\s+(.+)$/);
  if (wm) {
    const on = !/remove|rm|unwatch|drop/.test(wm[1]);
    for (const t of wm[2].toUpperCase().split(/[\s,]+/)) {
      const sym = resolveSymbol(t) ?? (looksLikeTicker(t) ? t : null);
      if (sym) out.push({ id: `w-${sym}`, kind: 'watch', sym, label: `${on ? 'Add' : 'Remove'} ${sym} ${on ? 'to' : 'from'} watchlist`, hint: on ? 'W+' : 'W−', run: () => st.toggleWatch(sym, on) });
    }
    if (out.length) return out;
  }

  // range
  const rg = RANGES.find((r) => toks.includes(r) || words.includes(r.toLowerCase()));
  if (rg && toks.length <= 3) out.push({ id: `rg-${rg}`, kind: 'misc', label: `Chart range ${rg}`, hint: rg, run: () => st.set({ range: rg }) });

  // views and filters
  if (/\b(hmap|map|heat ?map|treemap|market|markets? map|sectors?)\b/.test(lower)) view('map', 'Market map', 'HMAP');
  if (/\b(yc|ycrv|yield|yields|curve|rates?|treasur(y|ies)|bonds?|inversion)\b/.test(lower)) view('curve', 'Treasury yield curve surface', 'YC');
  if (/\b(wei|world|globe|global|asia|europe|who'?s open|open now|sessions?)\b/.test(lower)) view('globe', 'World markets', 'WEI');
  const mover = (kind: 'gainers' | 'losers') => out.push({ id: kind === 'gainers' ? 'gain' : 'lose', kind: 'filter', label: `Highlight the top ${kind}`, hint: kind === 'gainers' ? 'MOV+' : 'MOV−', run: () => { st.setView('map'); st.set({ highlight: { kind } }); } });
  const rose = /\b(gainers?|winners?|leaders?|best|up|rally|rallying|green)\b/.test(lower), fell = /\b(losers?|laggards?|worst|down|falling|red|selloff|sell-off)\b/.test(lower);
  if (fell && !rose) mover('losers'); // "top losers": the word "top" alone also offers the gainers, but after what was asked for
  if (rose || /\btop\b/.test(lower)) mover('gainers');
  if (fell && rose) mover('losers');
  for (const [id, ws] of Object.entries(SECTOR_WORDS)) {
    if (ws.some((w) => words.includes(w)) || (id === 're' && /real\s*estate/.test(lower))) {
      const sec = SECTORS.find((s) => s.id === id)!;
      out.push({ id: `sec-${id}`, kind: 'filter', label: `Show ${sec.name} on the map`, hint: sec.etf, run: () => { st.setView('map'); st.set({ highlight: { kind: 'sector', id } }); } });
      const theme = words.map((w) => THEMES[w]).find(Boolean);
      (theme ?? STOCKS.filter((x) => x.sec === id).sort((a, b) => b.cap - a.cap).slice(0, 4).map((x) => x.s)).forEach((x) => go(x));
      go(sec.etf, `${sec.etf}  ${sec.name} sector ETF`);
    }
  }
  if (words.includes('crypto')) THEMES.crypto.forEach((x) => go(x));
  if (/\b(n|news|headlines?|top)\b/.test(lower)) out.push({ id: 'news', kind: 'misc', label: 'Focus the news feed', hint: 'N', run: () => window.dispatchEvent(new Event('mb:focus-news')) });
  if (/\b(eco|calendar|fomc|fed|cpi|nfp|payrolls|events?)\b/.test(lower)) out.push({ id: 'eco', kind: 'misc', label: 'Economic calendar', hint: 'ECO', run: () => window.dispatchEvent(new Event('mb:focus-calendar')) });
  if (/\b(3d|three ?d|city)\b/.test(lower)) out.push({ id: '3d', kind: 'view', label: 'Market map in 3D', hint: '3D', run: () => { st.setView('map'); st.set({ map3d: true }); } });
  if (/\b(malaysia|malaysian|bursa|klci|klse|my stocks|my market)\b/.test(lower)) out.push({ id: 'u-my', kind: 'view', label: 'Map: Bursa Malaysia large caps', hint: 'MY', run: () => { st.setView('map'); import('./universe').then((m) => m.switchUniverse('my')); } });
  if (/\b(us stocks|s&p|sp500|spx|wall street|us market|america)\b/.test(lower)) out.push({ id: 'u-us', kind: 'view', label: 'Map: US large caps', hint: 'US', run: () => { st.setView('map'); import('./universe').then((m) => m.switchUniverse('us')); } });
  if (/^(my )?alerts?$|\b(show|list|all) (my )?alerts\b/.test(lower.trim())) out.push({ id: 'alerts', kind: 'alert', label: 'Your alerts, nearest to firing first', hint: 'ALRT', run: () => window.dispatchEvent(new Event('mb:focus-alerts')) });
  if (/\b(phone|mobile|ntfy|telegram|notify me|morning brief|push)\b/.test(lower) && !/test/.test(lower)) out.push({ id: 'phone', kind: 'misc', label: 'Get the morning brief and alerts on your phone', hint: 'PHONE', run: () => st.set({ phoneOpen: true }) });
  if (/\b(test (phone|push|alerts?)|phone test|push test)\b/.test(lower)) out.push({ id: 'push-test', kind: 'misc', label: st.push.length ? 'Send a test brief to your phone' : 'Phone alerts are off: set NTFY_TOPIC or TELEGRAM_BOT_TOKEN in .env', hint: 'PUSH', run: async () => { if (!st.push.length) return; const r = await fetch('/api/push-test').then((x) => x.json()).catch(() => null); st.toast({ title: r?.ok ? 'Test sent to your phone' : 'Could not reach your phone', body: r?.ok ? undefined : r?.error, tone: r?.ok ? 'pos' : 'neg' }); } });
  if (/\b(share|snapshot|export|screenshot|picture|image)\b/.test(lower)) out.push({ id: 'share', kind: 'misc', label: 'Share today\u2019s market map as a picture', hint: 'SHARE', run: () => { import('./snapshot').then((m) => m.shareSnapshot()); } });
  if (/\b(brief|since|morning|catch ?up|what changed)\b/.test(lower)) out.push({ id: 'brief', kind: 'misc', label: 'What changed since you last looked', hint: 'BRIEF', run: () => st.set({ briefOpen: true }) });
  if (/\b(tour|fly ?over|cinematic|demo)\b/.test(lower)) out.push({ id: 'tour', kind: 'view', label: 'Cinematic tour of this view in 3D', hint: 'TOUR', run: () => { (window as any).__mbTourPending = true; if (st.view === 'map') st.set({ map3d: true }); window.dispatchEvent(new Event('mb:tour')); } });
  if (/\b(flat|2d|treemap)\b/.test(lower)) out.push({ id: '2d', kind: 'view', label: 'Flat market map', hint: '2D', run: () => { st.setView('map'); st.set({ map3d: false }); } });
  if (/\b(cb|colou?r ?blind|accessib)/.test(lower)) out.push({ id: 'cb', kind: 'misc', label: `${st.colorblind ? 'Turn off' : 'Turn on'} colour-blind palette`, hint: 'CB', run: () => st.set({ colorblind: !st.colorblind }) });
  if (/\b(reset|clear|home)\b/.test(lower)) out.push({ id: 'reset', kind: 'misc', label: 'Reset view and filters', hint: 'ESC', run: () => { st.set({ highlight: { kind: 'none' }, compare: [] }); window.dispatchEvent(new Event('mb:reset-camera')); } });
  if (/\b(help|\?|commands?|shortcuts?)\b/.test(lower)) out.push({ id: 'help', kind: 'misc', label: 'All commands and shortcuts', hint: '?', run: () => st.set({ helpOpen: true }) });

  // symbols: exact codes first, then fuzzy name matches
  const seen = new Set<string>();
  for (const t of toks) {
    const sym = resolveSymbol(t);
    if (sym && !seen.has(sym)) { seen.add(sym); go(sym); }
  }
  if (lower.length >= 2) {
    const pool = [
      ...ALL_STOCKS.map((s) => ({ s: s.s, n: s.n })),
      ...MACRO.map((m) => ({ s: m.s, n: m.label })),
      ...MARKETS.map((m) => ({ s: m.s, n: `${m.n} ${m.city}` })),
    ];
    const scored = pool
      .map((p) => {
        const S = p.s.toLowerCase(), N = p.n.toLowerCase();
        const score = S === lower ? 100 : S.startsWith(lower) ? 80 : N.startsWith(lower) ? 70 : N.includes(lower) ? 50 : words.some((w) => w.length > 2 && N.includes(w)) ? 30 : 0;
        return { p, score };
      })
      .filter((x) => x.score > 0 && !seen.has(x.p.s))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    for (const { p } of scored) { seen.add(p.s); go(p.s, `${p.s}  ${p.n}`); }
  }
  // Unknown but ticker-shaped: try it live.
  const first = toks[0];
  if (!out.some((a) => a.kind === 'symbol') && toks.length <= 2 && first && looksLikeTicker(first) && !resolveSymbol(first)) {
    go(first, `${first}  look up live`);
  }
  return dedupe(out).slice(0, 9);
}

function dedupe(a: Action[]) {
  const s = new Set<string>();
  return a.filter((x) => (s.has(x.id) ? false : (s.add(x.id), true)));
}
