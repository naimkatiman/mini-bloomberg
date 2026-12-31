// Free, no-key data sources behind one small cache and rate limiter.
// Terms matter: Yahoo endpoints are unofficial (personal use), SEC asks for a contact User-Agent and ≤10 req/s,
// RSS publishers allow headline + link. We only ever show headline, source and link.
import YahooFinance from 'yahoo-finance2';
import { XMLParser } from 'fast-xml-parser';
import { cnbcQuotes, cnbcHistory, cnbcSymbol } from './cnbc.mjs';
import { dayOf, headlinesFor, nameTest, remember } from './headlines.mjs';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'], validation: { logErrors: false, logOptionsErrors: false } });
const xml = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, attributeNamePrefix: '' });
const UA = 'Mini-Bloomberg/0.1 (+https://github.com/; open source market terminal)';
const SEC_UA = process.env.SEC_USER_AGENT || '';

// ---------- tiny cache + limiter ----------
// When a source fails, the last good answer is served again, but `staleSince` says so and the source is
// left alone for a while instead of being hit on every request.
const cache = new Map();
const RETRY_MS = 45_000; // shorter than the phone-alert check, so that one asks again every minute
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key), now = Date.now();
  if (hit?.p) return hit.p;
  const within = (t, ms) => Math.abs(now - t) < ms; // either way round, in case the clock is set back
  if (hit && 'v' in hit && (within(hit.t, ttlMs) || (hit.failed && within(hit.failed, RETRY_MS)))) return hit.v;
  const p = fn().then(
    (v) => { cache.set(key, { t: Date.now(), v }); return v; },
    (e) => {
      if (!hit || !('v' in hit)) { cache.delete(key); throw e; }
      cache.set(key, { t: hit.t, v: hit.v, failed: Date.now() });
      return hit.v;
    });
  cache.set(key, { ...(hit || {}), p });
  return p;
}
/** When the answer for `key` was really read, if the source has failed since; otherwise undefined. */
const staleSince = (key) => { const hit = cache.get(key); return hit?.failed ? hit.t : undefined; };

// ---------- which upstream source answered, and when ----------
/** name -> { ok: last time it answered, fail: last time it didn't, err } — shown in the app's Sources panel. */
const upstream = {};
function note(name, err) {
  const u = (upstream[name] ||= {});
  if (err) { u.fail = Date.now(); u.err = String(err.message || err).slice(0, 140); } else u.ok = Date.now();
}

function limiter(perSecond) {
  let next = 0;
  return async (fn) => {
    const now = performance.now(); // not the wall clock: setting it back must not stall every request
    const wait = Math.max(0, next - now);
    next = Math.max(now, next) + 1000 / perSecond;
    if (wait) await new Promise((r) => setTimeout(r, wait));
    return fn();
  };
}
/** The Yahoo library has no deadline of its own, and one hung call would block its cache entry for good. */
const YAHOO_TIMEOUT_MS = 15_000;
function deadline(promise, ms = YAHOO_TIMEOUT_MS) {
  let timer;
  return Promise.race([promise, new Promise((_, bad) => { timer = setTimeout(() => bad(new Error('Yahoo timed out')), ms); })]).finally(() => clearTimeout(timer));
}
const yLimit = limiter(2); // stay well under Yahoo's informal limits
const secLimit = limiter(8);

async function get(url, { headers = {}, timeout = 10000, type = 'text' } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, ...headers }, signal: ctl.signal });
    if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
    return await (type === 'json' ? res.json() : res.text()); // await here, so the timeout also covers the body
  } finally { clearTimeout(t); }
}

// ---------- quotes ----------
const toQuote = (r) => {
  const price = r.regularMarketPrice ?? r.postMarketPrice;
  const prev = r.regularMarketPreviousClose ?? r.previousClose ?? price;
  if (!Number.isFinite(price) || !Number.isFinite(prev) || !prev) return null;
  const earn = r.earningsTimestamp ? new Date(r.earningsTimestamp).getTime() : undefined;
  const div = r.dividendDate ? new Date(r.dividendDate).getTime() : undefined;
  return { s: r.symbol, price, prev, pct: ((price - prev) / prev) * 100, spark: [prev, price], cap: r.marketCap ? r.marketCap / 1e9 : undefined, name: r.shortName || r.longName, vol: r.regularMarketVolume, earn, div, cur: r.currency };
};

/** Each symbol's last real price and when it was read, whichever list it was asked in. */
const lastGood = new Map();
async function yahooQuotes(symbols) {
  const out = {}, chunks = [];
  for (let i = 0; i < symbols.length; i += 50) chunks.push(symbols.slice(i, i + 50));
  const settled = await Promise.allSettled(chunks.map((chunk) => yLimit(() => deadline(yf.quote(chunk, {}, { validateResult: false })))));
  for (const r of settled) if (r.status === 'fulfilled') for (const x of [].concat(r.value || [])) { const q = toQuote(x); if (q) { out[q.s] = q; lastGood.set(q.s, { q, t: Date.now() }); } }
  if (chunks.length && settled.every((r) => r.status === 'rejected')) throw settled[0].reason; // one bad batch must not lose the rest
  return out;
}

async function yahooSpark(sym) {
  return cached(`spark:${sym}`, 120_000, async () => {
    const res = await yLimit(() => deadline(yf.chart(sym, { period1: new Date(Date.now() - 4 * 86400_000), interval: '5m' }, { validateResult: false })));
    const q = (res?.quotes || []).filter((x) => x.close != null);
    if (!q.length) return null;
    const lastDay = new Date(q[q.length - 1].date).toISOString().slice(0, 10);
    return q.filter((x) => new Date(x.date).toISOString().slice(0, 10) === lastDay).map((x) => x.close);
  });
}

const BINANCE = { 'BTC-USD': 'BTCUSDT', 'ETH-USD': 'ETHUSDT' };
async function binanceQuotes() {
  const rows = await get(`https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(Object.values(BINANCE)))}`, { type: 'json' });
  const out = {};
  for (const [s, b] of Object.entries(BINANCE)) {
    const r = rows.find((x) => x.symbol === b);
    if (r) { const price = +r.lastPrice, prev = +r.openPrice; out[s] = { s, price, prev, pct: ((price - prev) / prev) * 100, spark: [prev, price] }; }
  }
  return out;
}

async function openbbQuotes(symbols) {
  const base = process.env.OPENBB_API_URL;
  if (!base) return {};
  const data = await get(`${base.replace(/\/$/, '')}/api/v1/equity/price/quote?symbol=${encodeURIComponent(symbols.join(','))}&provider=yfinance`, { type: 'json', timeout: 15000 });
  const out = {};
  for (const r of data?.results || []) {
    const price = r.last_price ?? r.close, prev = r.prev_close ?? price;
    if (price && prev) out[r.symbol] = { s: r.symbol, price, prev, pct: ((price - prev) / prev) * 100, spark: [prev, price], name: r.name };
  }
  return out;
}

/** Two sources for the same coin should agree. Further apart than this, trust the exchange itself. */
const MAX_GAP = 0.02;

async function quotes({ symbols = '', spark = '' }) {
  const list = [...new Set(symbols.split(',').map((s) => s.trim()).filter(Boolean))].slice(0, 300);
  const sparkList = spark.split(',').filter(Boolean).slice(0, 40);
  let src = 'Yahoo Finance (free, delayed)';
  let data = {};
  const key = `q:${list.join(',')}`, obb = `obb:${list.join(',')}`, readAt = {}; // readAt: symbol -> when an OLD price was read
  const mark = (syms, t) => { for (const s of syms) if (t) readAt[s] = t; else delete readAt[s]; };
  try { data = { ...(await cached(key, 25_000, () => yahooQuotes(list))) }; mark(Object.keys(data), staleSince(key)); note('yahoo', staleSince(key) && 'not answering, using its last answer'); } catch (e) { src = `fallback (${e.message})`; note('yahoo', e); }
  if (Object.keys(data).length < list.length / 3 && process.env.OPENBB_API_URL) {
    try { const o = await cached(obb, 30_000, () => openbbQuotes(list)); Object.assign(data, o); mark(Object.keys(o), staleSince(obb)); src = 'OpenBB'; } catch { /* optional */ }
  }
  // Backup: anything Yahoo didn't answer, or answered with an old price, is asked of CNBC.
  const need = list.filter((s) => !data[s] || readAt[s]);
  if (need.length && !process.env.NO_BACKUP) {
    const ck = `cnbc:${need.join(',')}`;
    try {
      const c = await cached(ck, 25_000, () => cnbcQuotes(need, get, lastGood)), since = staleSince(ck);
      let n = 0;
      for (const [k, v] of Object.entries(c)) if (!data[k] || (readAt[k] && (!since || since > readAt[k]))) { data[k] = v; mark([k], since); n++; if (!since) lastGood.set(k, { q: v, t: Date.now() }); }
      note('cnbc', since && 'not answering, using its last answer');
      if (n) src = src.startsWith('fallback') ? 'CNBC (backup: Yahoo not answering)' : `${src} + CNBC backup for ${n}`;
    } catch (e) { note('cnbc', e); }
  }
  // Second opinion on indices: Yahoo sometimes keeps an old previous close for an index (KLCI on 24 Dec 2026 showed +2.51%
  // when it rose 0.70%). Where CNBC agrees on the price but not on the previous close, its previous close is used.
  const idx = list.filter((s) => s.startsWith('^') && data[s] && !readAt[s] && cnbcSymbol(s));
  if (idx.length && !process.env.NO_BACKUP) {
    try {
      const c = await cached(`cnbc-idx:${idx.join(',')}`, 60_000, () => cnbcQuotes(idx, get, lastGood));
      for (const s of idx) {
        const y = data[s], v = c[s];
        if (!v || Math.abs(v.price / y.price - 1) > 0.01 || Math.abs(v.prev / y.prev - 1) < 0.003) continue;
        data[s] = { ...y, prev: v.prev, pct: ((y.price - v.prev) / v.prev) * 100, prevFrom: 'CNBC' };
      }
    } catch { /* second opinion is optional */ }
  }
  for (const s of list) if (!data[s] && lastGood.has(s)) { const g = lastGood.get(s); data[s] = g.q; readAt[s] = g.t; } // its batch failed, or this list is new
  try { const b = await cached('binance', 15_000, binanceQuotes), since = staleSince('binance'); note('binance', since && 'not answering, using its last answer'); for (const [k, v] of Object.entries(b)) {
    if (!data[k] || (since ? readAt[k] < since : readAt[k] || Math.abs(data[k].price / v.price - 1) > MAX_GAP)) { data[k] = v; mark([k], since); }
  } } catch (e) { note('binance', e); }
  await Promise.all(sparkList.map(async (s) => {
    if (!data[s]) return;
    try { const sp = await yahooSpark(s); if (sp?.length > 3) data[s] = { ...data[s], spark: sp }; } catch { /* keep 2-point spark */ }
  }));
  if (!Object.keys(data).length) throw new Error('no live quotes');
  const old = list.filter((s) => readAt[s]).map((s) => readAt[s]);
  return old.length ? { src, data, stale: Math.min(...old), fresh: list.filter((s) => data[s] && !readAt[s]) } : { src, data };
}

// ---------- history ----------
const RANGE = {
  '1D': { days: 4, interval: '5m', lastDay: true }, '5D': { days: 7, interval: '30m' }, '1M': { days: 31, interval: '1d' },
  '6M': { days: 183, interval: '1d' }, '1Y': { days: 366, interval: '1d' }, '5Y': { days: 1830, interval: '1wk' },
};
async function history({ symbol, range = '6M' }) {
  if (!symbol) throw new Error('symbol required');
  const cfg = RANGE[range] || RANGE['6M'];
  const data = await cached(`h:${symbol}:${range}`, range === '1D' ? 60_000 : 600_000, async () => {
    const res = await yLimit(() => deadline(yf.chart(symbol, { period1: new Date(Date.now() - cfg.days * 86400_000), interval: cfg.interval }, { validateResult: false })));
    let rows = (res?.quotes || []).filter((q) => q.open != null && q.close != null);
    if (cfg.lastDay && rows.length) { const d = new Date(rows[rows.length - 1].date).toISOString().slice(0, 10); rows = rows.filter((q) => new Date(q.date).toISOString().slice(0, 10) === d); }
    return rows.map((q) => ({ time: Math.floor(new Date(q.date).getTime() / 1000), open: q.open, high: q.high, low: q.low, close: q.close, volume: q.volume || 0 }));
  });
  return { src: 'Yahoo Finance (free, delayed)', data, stale: staleSince(`h:${symbol}:${range}`) };
}
/** Chart history from Yahoo, or from CNBC when Yahoo can't answer or only has an old copy. */
async function historyWithBackup(args) {
  const { symbol, range = '6M' } = args;
  let main, mainErr;
  try { main = await history(args); if (!main.stale && main.data.length > 1) { note('history'); return main; } note('history', main.stale ? 'not answering, using its last answer' : 'empty answer'); } catch (e) { mainErr = e; note('history', e); }
  if (!process.env.NO_BACKUP) {
    try {
      const cfg = RANGE[range] || RANGE['6M'];
      const data = await cached(`ch:${symbol}:${range}`, range === '1D' ? 60_000 : 600_000, () => cnbcHistory(symbol, range, cfg.days, get));
      note('cnbc-chart');
      return { src: 'CNBC (backup)', data, stale: staleSince(`ch:${symbol}:${range}`) };
    } catch (e) { note('cnbc-chart', e); }
  }
  if (main) return main;
  throw mainErr;
}

// ---------- news ----------
const FEEDS = [
  { url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', src: 'CNBC' },
  { url: 'https://www.cnbc.com/id/20910258/device/rss/rss.html', src: 'CNBC Economy', kind: 'macro' },
  { url: 'https://feeds.marketwatch.com/marketwatch/topstories', src: 'MarketWatch' },
  { url: 'https://www.federalreserve.gov/feeds/press_monetary.xml', src: 'Federal Reserve', kind: 'macro' },
  { url: 'https://www.ecb.europa.eu/rss/press.html', src: 'ECB', kind: 'macro' },
  // Malaysia (checked from GitHub's servers, Dec 2026). Headline, source and link only.
  { url: 'https://www.freemalaysiatoday.com/category/business/feed/', src: 'FMT Business', region: 'MY' },
  { url: 'https://www.malaymail.com/feed/rss/money', src: 'Malay Mail Money', region: 'MY' },
];
const POS = /\b(surge|soar|jump|rall(y|ies)|beat|beats|record|gain|gains|rise|rises|climb|upgrade|raise[sd]?|boost|strong|tops)\b/i;
const NEG = /\b(plunge|slump|tumble|fall|falls|drop|drops|sink|miss|misses|cut|cuts|downgrade|warn|weak|fear|selloff|sell-off|slide|lawsuit|probe)\b/i;
const tone = (t) => (POS.test(t) && !NEG.test(t) ? 'pos' : NEG.test(t) && !POS.test(t) ? 'neg' : 'neu');

function parseRss(text, feed) {
  const doc = xml.parse(text);
  const items = doc?.rss?.channel?.item || doc?.RDF?.item || doc?.feed?.entry || [];
  return [].concat(items).slice(0, 25).map((it) => {
    const title = String(it.title?.['#text'] ?? it.title ?? '').trim();
    const link = typeof it.link === 'string' ? it.link : it.link?.href ?? it.guid?.['#text'] ?? it.guid;
    const t = Date.parse(it.pubDate || it.date || it.updated || it.published) || Date.now();
    return { id: `${feed.src}:${link || title}`, title, src: feed.src, url: typeof link === 'string' && /^https:\/\//.test(link) ? link : undefined, t, syms: [], tone: tone(title), kind: feed.kind || 'news', ...(feed.region ? { region: feed.region } : {}) };
  }).filter((x) => x.title);
}

async function secFilings(symbols) {
  if (!SEC_UA) return [];
  const map = await cached('sec:tickers', 86400_000, async () => {
    const j = await secLimit(() => get('https://www.sec.gov/files/company_tickers.json', { type: 'json', headers: { 'user-agent': SEC_UA } }));
    const m = {}; for (const r of Object.values(j)) m[r.ticker.replace('.', '-')] = String(r.cik_str).padStart(10, '0');
    return m;
  });
  const out = [];
  for (const s of symbols.filter((x) => map[x]).slice(0, 6)) {
    try {
      const sub = await cached(`sec:${s}`, 1800_000, () => secLimit(() => get(`https://data.sec.gov/submissions/CIK${map[s]}.json`, { type: 'json', headers: { 'user-agent': SEC_UA } })));
      const r = sub.filings.recent;
      for (let i = 0; i < Math.min(r.form.length, 30) && out.length < 40; i++) {
        if (!['8-K', '10-Q', '10-K', '4', 'S-1', '13D', 'SC 13D'].includes(r.form[i])) continue;
        const acc = r.accessionNumber[i].replace(/-/g, '');
        out.push({ id: `sec:${r.accessionNumber[i]}`, title: `${s} filed ${r.form[i]}${r.primaryDocDescription?.[i] ? `: ${r.primaryDocDescription[i]}` : ''}`, src: 'SEC EDGAR', url: `https://www.sec.gov/Archives/edgar/data/${Number(map[s])}/${acc}/${r.primaryDocument[i]}`, t: Date.parse(r.acceptanceDateTime?.[i] || r.filingDate[i]), syms: [s], tone: 'neu', kind: 'filing' });
      }
    } catch { /* skip */ }
  }
  return out;
}

async function news({ symbols = '' }) {
  const syms = symbols.split(',').filter(Boolean).slice(0, 12);
  const feeds = [...FEEDS];
  const eq = syms.filter((s) => /^[A-Z]{1,5}(-[A-Z])?$/.test(s) || /^\d{4}\.KL$/.test(s));
  if (eq.length) feeds.push({ url: `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${eq.slice(0, 8).join(',')}&region=US&lang=en-US`, src: 'Yahoo Finance' });
  const settled = await Promise.allSettled(feeds.map((f) => cached(`rss:${f.url}`, 180_000, async () => parseRss(await get(f.url), f))));
  const items = settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  try { items.push(...(await secFilings(eq))); } catch { /* optional */ }
  if (!items.length) throw new Error('no feeds reachable');
  // Tag tickers mentioned in headlines.
  for (const it of items) {
    for (const s of syms) {
      const bare = s.replace(/-USD|=F|=X|\^/g, '');
      if (bare.length >= 2 && new RegExp(`\\b${bare}\\b`).test(it.title) && !it.syms.includes(s)) it.syms.push(s);
    }
  }
  const seen = new Set();
  const data = items.filter((i) => (seen.has(i.title) ? false : seen.add(i.title))).sort((a, b) => b.t - a.t).slice(0, 120);
  const ok = settled.filter((r) => r.status === 'fulfilled').length;
  for (const s of eq) remember(s, data, nameTest(s, lastGood.get(s)?.q?.name)); // keep what each day said, for the chart
  return { src: `${ok}/${feeds.length} feeds`, data };
}

// ---------- what happened on a stock's big days ----------
const EQUITY = (s) => /^[A-Z]{1,5}(-[A-Z])?$/.test(s) || /^\d{4}\.KL$/.test(s);
/** Headlines saved per day for one stock. Reads that stock's own feed first, at most every 3 hours. */
async function events({ symbol = '', days = '', check = '' }) {
  if (!EQUITY(symbol)) return { src: 'none', data: { days: {}, marks: {} } };
  const name = lastGood.get(symbol)?.q?.name, test = nameTest(symbol, name);
  try {
    const items = await cached(`rss1:${symbol}`, 3 * 3600_000, async () => parseRss(await get(`https://feeds.finance.yahoo.com/rss/2.0/headline?s=${symbol}&region=US&lang=en-US`), { src: 'Yahoo Finance' }));
    remember(symbol, items, test);
  } catch { /* keep what was saved before */ }
  // Older big days: ask Google News for that one day, once a day at most. Only headlines naming the company, from that day, are kept.
  const want = days.split(',').filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !headlinesFor(symbol, test)[d]?.length).slice(0, 5);
  const first = String(name || symbol).split(/[ .,()]/)[0];
  for (const d of want) {
    try {
      const items = await cached(`gn:${symbol}:${d}`, 86400_000, () => gLimit(async () => googleNews(symbol.endsWith('.KL') ? first : `${symbol} stock`, d, symbol.endsWith('.KL'))));
      remember(symbol, items.filter((x) => dayOf(x.t, symbol) === d), test);
    } catch { /* optional */ }
  }
  // Days with a dividend going ex, a split or earnings: these explain a move better than any headline.
  let marks = {};
  try {
    marks = await cached(`ev:${symbol}`, 86400_000, async () => {
      const r = await yLimit(() => deadline(yf.chart(symbol, { period1: new Date(Date.now() - 760 * 86400_000), interval: '1d', events: 'div|split|earn' }, { validateResult: false })));
      const ev = r?.events || {}, out = {};
      const at = (d) => dayOf(new Date(d).getTime(), symbol);
      for (const d of [].concat(ev.dividends || [])) if (d?.date && Number.isFinite(d.amount)) (out[at(d.date)] ||= {}).div = d.amount;
      for (const s of [].concat(ev.splits || [])) if (s?.date) (out[at(s.date)] ||= {}).split = String(s.splitRatio || `${s.numerator}:${s.denominator}`);
      for (const e of [].concat(ev.earnings || [])) if (e?.date) (out[at(e.date)] ||= {}).earn = true;
      return out;
    });
  } catch { /* optional */ }
  // A very big day gets a second opinion: the same day's close-to-close move in CNBC's prices.
  const asks = check.split(',').map((x) => x.split(':')).filter(([d, p]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(+p)).slice(0, 5);
  if (asks.length && !process.env.NO_BACKUP) {
    try {
      const bars = await cached(`chk:${symbol}`, 6 * 3600_000, () => cnbcHistory(symbol, '1Y', 760, get));
      marks = { ...marks };
      for (const [d] of asks) {
        const i = bars.findIndex((b) => dayOf(b.time * 1000, symbol) === d);
        if (i > 0) (marks[d] = { ...(marks[d] || {}) }).second = ((bars[i].close / bars[i - 1].close - 1) * 100);
      }
    } catch { /* optional */ }
  }
  return { src: 'headlines saved on this computer', data: { days: headlinesFor(symbol, test), marks, cur: lastGood.get(symbol)?.q?.cur } };
}
const gLimit = limiter(1);
/** Google News search for one day. Titles end in " - Publisher": that becomes the source. */
async function googleNews(q, day, my) {
  const next = new Date(Date.parse(day) + 86400_000).toISOString().slice(0, 10), prev = new Date(Date.parse(day) - 86400_000).toISOString().slice(0, 10);
  const loc = my ? 'hl=en-MY&gl=MY&ceid=MY:en' : 'hl=en-US&gl=US&ceid=US:en';
  const items = parseRss(await get(`https://news.google.com/rss/search?q=${encodeURIComponent(`${q} after:${prev} before:${next}`)}&${loc}`), { src: 'Google News' });
  return items.map((x) => { const m = x.title.match(/^(.*) - ([^-]{2,60})$/); return m ? { ...x, title: m[1].trim(), src: m[2].trim() } : x; });
}

// ---------- calendar (BLS + BEA official ICS) ----------
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
/** A New York wall-clock time (given as if it were UTC) to real UTC, on the actual clock-change dates. */
function newYorkToUtc(wall) {
  const shown = (t) => { const p = Object.fromEntries(NY.formatToParts(t).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
  const guess = wall + 5 * 3600_000;
  return guess + (wall - shown(guess));
}
function parseIcs(text, src, country = 'US') {
  const out = [];
  for (const block of text.split('BEGIN:VEVENT').slice(1)) {
    const field = (k) => { const m = block.match(new RegExp(`^${k}[^:\\n]*:(.*(?:\\r?\\n[ \\t].*)*)`, 'm')); return m ? m[1].replace(/\r?\n[ \t]/g, '').trim() : ''; };
    const dt = field('DTSTART'), title = field('SUMMARY').replace(/\\,/g, ',');
    const tzid = (block.match(/DTSTART;TZID=([^:]+):/) || [])[1];
    const m = dt.match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
    if (!m || !title) continue;
    let t = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || (country === 'MY' ? 13 : 8)), +(m[5] || 30)); // no time given: US data is out at 8:30
    if (country === 'MY') { if (!dt.endsWith('Z')) t -= 8 * 3600_000; } // DOSM publishes in Malaysia time (UTC+8)
    else if (!dt.endsWith('Z') && (tzid?.includes('New_York') || tzid?.includes('Eastern') || !tzid)) t = newYorkToUtc(t);
    const impact = country === 'MY'
      ? (/consumer price|gross domestic|^gdp|external trade|industrial production/i.test(title) ? 3 : /producer price|labour force|wholesale|retail|manufacturing/i.test(title) ? 2 : 1)
      : /employment situation|consumer price|gross domestic|personal income|fomc/i.test(title) ? 3 : /producer price|job openings|retail|employment cost|trade/i.test(title) ? 2 : 1;
    const short = title.replace(/^The /, '').replace('Employment Situation', 'Nonfarm payrolls (Employment Situation)').replace('Consumer Price Index', 'CPI');
    out.push({ id: `${src}:${dt}:${title}`, t, title: country === 'MY' ? `${short.replace(/:.*$/, '')}${/:/.test(short) ? ` (${short.split(':').pop().trim()})` : ''}` : short, country, impact, src });
  }
  return out;
}
// Bank Negara rate decisions (3pm Malaysia time). Only dates BNM has named; add the rest when it publishes the 2027 schedule.
const BNM_MPC = [['2027-01-21', 'BNM rate decision (OPR)']].map(([d, title]) => ({ id: `bnm:${d}`, t: Date.parse(`${d}T07:00:00Z`), title, country: 'MY', impact: 3, src: 'bnm.gov.my' }));
// BLS's main 2027 releases, 8:30am New York time, from its published schedule. Used only when its calendar feed doesn't answer.
const BLS_2027 = [
  ...['2027-01-08', '2027-02-05', '2027-03-05', '2027-04-02', '2027-05-07', '2027-06-04', '2027-07-02', '2027-08-06', '2027-09-03', '2027-10-08', '2027-11-05', '2027-12-03'].map((d) => [d, 'Nonfarm payrolls (Employment Situation)', 3]),
  ['2027-01-13', 'CPI (Dec)', 3], ['2027-01-14', 'PPI (Dec)', 2],
].map(([d, title, impact]) => ({ id: `bls-built-in:${d}:${title}`, t: newYorkToUtc(Date.parse(`${d}T08:30:00Z`)), title, country: 'US', impact, src: 'bls.gov (built-in schedule)' }));
// FOMC rate decisions, 2pm New York time, from the Fed's published 2027 calendar. Not in the BLS or BEA feeds.
const FOMC = ['2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-10-27', '2027-11-17']
  .map((d) => ({ id: `fomc:${d}`, t: newYorkToUtc(Date.parse(`${d}T14:00:00Z`)), title: 'FOMC rate decision', country: 'US', impact: 3, src: 'federalreserve.gov' }));

async function calendar() {
  const now = Date.now(), horizon = now + 75 * 86400_000;
  // US: BLS and BEA. Malaysia: DOSM's advance release calendar (OpenDOSM, CC BY 4.0).
  const feeds = [['https://www.bls.gov/schedule/news_release/bls.ics', 'bls.gov', 'US'], ['https://www.bea.gov/news/schedule/ics', 'bea.gov', 'US'], ['https://storage.dosm.gov.my/meta/arc_en.ics', 'dosm.gov.my', 'MY']];
  const settled = await Promise.allSettled(feeds.map(([u, s, c]) => cached(`ics:${u}`, 6 * 3600_000, async () => parseIcs(await get(u, { headers: { accept: 'text/calendar' } }), s, c))));
  const data = settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])).filter((e) => e.t > now - 3600_000 && e.t < horizon && e.impact >= 2);
  if (!data.length) throw new Error('calendar feeds unreachable');
  for (const e of [...BNM_MPC, ...FOMC]) if (e.t > now && e.t < horizon) data.push(e);
  // BLS often turns away cloud servers. Then its main 2027 dates, from its published schedule, stand in, marked as built in.
  if (settled[0].status !== 'fulfilled') for (const e of BLS_2027) if (e.t > now && e.t < horizon) data.push(e);
  data.sort((a, b) => a.t - b.t);
  // Name only the calendars that answered, so a missing one shows instead of hiding behind the label.
  const answered = feeds.map(([, s], i) => settled[i].status === 'fulfilled' && s.replace('.gov', '').replace('.my', '').toUpperCase()).filter(Boolean);
  const missing = feeds.map(([, s], i) => settled[i].status !== 'fulfilled' && s).filter(Boolean);
  return { src: `${answered.join(' + ')} release calendars`, missing, data };
}

// ---------- US Treasury par yield curve ----------
const TENORS = [['1M', 'BC_1MONTH'], ['2M', 'BC_2MONTH'], ['3M', 'BC_3MONTH'], ['6M', 'BC_6MONTH'], ['1Y', 'BC_1YEAR'], ['2Y', 'BC_2YEAR'], ['3Y', 'BC_3YEAR'], ['5Y', 'BC_5YEAR'], ['7Y', 'BC_7YEAR'], ['10Y', 'BC_10YEAR'], ['20Y', 'BC_20YEAR'], ['30Y', 'BC_30YEAR']];
async function yields() {
  const data = await cached('yields', 3 * 3600_000, async () => {
    const months = [];
    const d = new Date();
    for (let i = 0; i < 5; i++) { months.unshift(`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`); d.setUTCMonth(d.getUTCMonth() - 1); }
    const rows = [];
    for (const m of months) {
      try {
        const doc = xml.parse(await get(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=${m}`, { timeout: 15000 }));
        for (const e of [].concat(doc?.feed?.entry || [])) {
          const p = e?.content?.properties; if (!p) continue;
          const val = (k) => { const v = p[k]; const n = parseFloat(v?.['#text'] ?? v); return isFinite(n) ? n : null; };
          const date = String(p.NEW_DATE?.['#text'] ?? p.NEW_DATE).slice(0, 10);
          rows.push({ date, v: TENORS.map(([, k]) => val(k)) });
        }
      } catch { /* month missing */ }
    }
    rows.sort((a, b) => a.date.localeCompare(b.date));
    const last = rows.slice(-90);
    if (last.length < 5) throw new Error('treasury feed unreachable');
    return { dates: last.map((r) => r.date), tenors: TENORS.map(([k]) => k), grid: last.map((r) => r.v) };
  });
  return { src: 'US Treasury', data, stale: staleSince('yields') };
}

async function health() {
  return { src: 'local', data: { version: '0.3.0', upstream, sec: !!SEC_UA, openbb: !!process.env.OPENBB_API_URL, push: [process.env.NTFY_TOPIC && 'ntfy', process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID && 'telegram'].filter(Boolean) } };
}

/** Records whether a route's own upstream answered, for the Sources panel. */
const watched = (name, fn) => async (args) => {
  try { const r = await fn(args); note(name, r?.stale && 'not answering, using its last answer'); return r; } catch (e) { note(name, e); throw e; }
};
export const sources = { health, quotes, events, history: historyWithBackup, news: watched('news', news), calendar: watched('calendar', calendar), yields: watched('treasury', yields) };
// Exposed for tests.
export const _internal = { parseRss, parseIcs, toQuote, tone, cached, get, yf, upstream };
