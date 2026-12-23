// Manual: ask CNBC's quote service about symbols and print what comes back. Usage: node scripts/probe-cnbc.mjs SYM [SYM...]
const syms = process.argv.slice(2).flatMap((s) => s.split(/[\s,]+/)).filter(Boolean);
const u = `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(syms.join('|'))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json`;
const j = await (await fetch(u, { signal: AbortSignal.timeout(12000) })).json();
for (const q of [].concat(j?.FormattedQuoteResult?.FormattedQuote || [])) {
  console.log('Q', JSON.stringify({ s: q.symbol, code: q.code, name: q.name || q.altName, last: q.last, chg: q.change, pct: q.change_pct, prev: q.previous_day_closing, open: q.open, hi: q.high, lo: q.low, vol: q.volume, cur: q.currencyCode, t: q.last_time, type: q.assetType, st: q.curmktstatus, cc: q.countryCode }));
}
