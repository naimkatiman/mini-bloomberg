// Backup price source: CNBC's public quote service (the one behind cnbc.com quote pages).
// Used only for symbols Yahoo didn't answer, or answered with an old price. No key, no sign-in.
// Symbol codes were checked from GitHub's servers in December 2026 (scripts/probe-cnbc.mjs).

/** Bursa codes on CNBC: mostly the board name, a few use Reuters' code. CelcomDigi has none there. */
export const BURSA_CNBC = {
  '1155.KL': 'MAYBANK', '1295.KL': 'PBBANK', '1023.KL': 'CIMB', '5819.KL': 'HLBANK', '1066.KL': 'RHBBANK', '1015.KL': 'AMBANK', '1082.KL': 'HLFG', '1818.KL': 'BURSA', '5258.KL': 'BIMB',
  '5347.KL': 'TENAGA', '6033.KL': 'PETGAS', '6742.KL': 'YTLPOWR', '4677.KL': 'YTL', '6012.KL': 'MAXIS', '4863.KL': 'TLMM', '6888.KL': 'AXIATA',
  '5326.KL': '99SMART', '4707.KL': 'NESM', '7084.KL': 'QL', '4065.KL': 'PPB', '5296.KL': 'MRDI', '4715.KL': 'GENM', '3182.KL': 'GENTING',
  '5285.KL': 'SDGU', '1961.KL': 'IOICORP', '2445.KL': 'KLKK', '8869.KL': 'PMETAL', '5183.KL': 'PCHEM', '4197.KL': 'SIME', '3034.KL': 'HAPSENG',
  '3816.KL': 'MISC', '5681.KL': 'PETDAG', '7277.KL': 'DIALOG', '5211.KL': 'SUNWAY', '5398.KL': 'GAMUDA', '5263.KL': 'SUNCON', '5225.KL': 'IHH', '0166.KL': 'INARI',
};
/** Yahoo symbols that CNBC spells differently. Crypto is left to Binance. */
const SPECIAL = {
  '^GSPC': '.SPX', '^DJI': '.DJI', '^IXIC': '.IXIC', '^VIX': '.VIX', '^KLSE': '.KLSE', '^GSPTSE': '.GSPTSE', '^BVSP': '.BVSP', '^MXX': '.MXX',
  '^FTSE': '.FTSE', '^GDAXI': '.GDAXI', '^FCHI': '.FCHI', '^SSMI': '.SSMI', '^STI': '.STI',
  'DX-Y.NYB': '.DXY', '^TNX': 'US10Y', 'MYR=X': 'MYR=', 'SGDMYR=X': 'SGDMYR=', 'EURUSD=X': 'EUR=',
  'GC=F': '@GC.1', 'CL=F': '@CL.1', 'BZ=F': '@LCO.1', // CNBC's palm oil is a different contract from Yahoo's CPO=F, so it is left out
};
/** CNBC's code for a Yahoo symbol, or null when CNBC has no match we trust. */
export function cnbcSymbol(s) {
  if (s.endsWith('.KL')) return BURSA_CNBC[s] ? `${BURSA_CNBC[s]}-MY` : null;
  if (s in SPECIAL) return SPECIAL[s];
  if (/^[A-Z]{1,5}(-[A-Z])?$/.test(s)) return s.replace('-', '.'); // US listings: BRK-B is BRK.B there
  return null;
}

const num = (v) => (v == null || v === '' ? NaN : v === 'UNCH' ? 0 : +String(v).replace(/[,%+]/g, ''));

/** One CNBC row as the same quote shape Yahoo gives, or null when it isn't usable. */
export function fromCnbc(q, sym) {
  if (!q || q.code !== 0) return null;
  const price = num(q.last);
  let prev = num(q.previous_day_closing);
  if (!Number.isFinite(prev) || !prev) prev = price - num(q.change);
  if (!Number.isFinite(price) || !Number.isFinite(prev) || price <= 0 || prev <= 0) return null;
  const vol = num(q.volume);
  return { s: sym, price, prev, pct: ((price - prev) / prev) * 100, spark: [prev, price], name: q.name, vol: Number.isFinite(vol) ? vol : undefined, cur: q.currencyCode || undefined, via: 'CNBC' };
}

/** Prices for these Yahoo symbols from CNBC. `get` fetches JSON; `known` holds last real prices to sanity-check against. */
export async function cnbcQuotes(symbols, get, known = new Map()) {
  const pairs = symbols.map((s) => [s, cnbcSymbol(s)]).filter(([, c]) => c);
  const out = {}, chunks = [];
  for (let i = 0; i < pairs.length; i += 40) chunks.push(pairs.slice(i, i + 40));
  const settled = await Promise.allSettled(chunks.map(async (chunk) => {
    const url = `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(chunk.map(([, c]) => c).join('|'))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json`;
    const j = await get(url, { type: 'json', timeout: 10000 });
    const rows = [].concat(j?.FormattedQuoteResult?.FormattedQuote || []);
    const byCode = new Map(rows.map((r) => [r.symbol, r]));
    for (const [s, c] of chunk) {
      const q = fromCnbc(byCode.get(c), s);
      if (!q) continue;
      const last = known.get(s)?.q?.price;
      if (last && Math.abs(q.price / last - 1) > 0.25) continue; // a different company or unit: don't trust it
      out[s] = q;
    }
  }));
  if (chunks.length && settled.every((r) => r.status === 'rejected')) throw settled[0].reason;
  return out;
}

/** Chart history from CNBC, in the same candle shape as Yahoo's: { time (s), open, high, low, close, volume }. */
export async function cnbcHistory(sym, range, days, get, file = ['1D', '5D', '1M', '6M', '1Y', '5Y'].includes(range) ? range : '6M') {
  const code = cnbcSymbol(sym);
  if (!code) throw new Error(`no backup chart for ${sym}`);
  const j = await get(`https://ts-api.cnbc.com/harmony/app/charts/${file}.json?symbol=${encodeURIComponent(code)}`, { type: 'json', timeout: 12000 });
  const since = Date.now() - days * 86400_000;
  const ok = (v) => Number.isFinite(v) && v > 0; // FX rows carry -9999401 where there is no open, high or low
  let rows = (j?.barData?.priceBars || []).map((b) => {
    const close = +b.close, t = +b.tradeTimeinMills;
    const open = ok(+b.open) ? +b.open : close, high = ok(+b.high) ? +b.high : Math.max(open, close), low = ok(+b.low) ? +b.low : Math.min(open, close);
    return { time: Math.floor(t / 1000), open, high, low, close, volume: +b.volume || 0 };
  }).filter((c) => ok(c.close) && c.time * 1000 >= since);
  if (range === '1D' && rows.length) { const d = new Date(rows.at(-1).time * 1000).toISOString().slice(0, 10); rows = rows.filter((c) => new Date(c.time * 1000).toISOString().slice(0, 10) === d); }
  if (rows.length < 2 && file === '1D') return cnbcHistory(sym, range, 7, get, '5D'); // after the close some markets' 1D is empty: use the last day of 5D
  if (rows.length < 2) throw new Error(`no backup chart for ${sym}`);
  return rows;
}
