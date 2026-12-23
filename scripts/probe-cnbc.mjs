// Manual: ask CNBC's quote service about symbols and print what comes back.
// Usage: node scripts/probe-cnbc.mjs SYM [SYM...]   or   node scripts/probe-cnbc.mjs chart:RANGE:SYM [...]
const args = process.argv.slice(2).flatMap((s) => s.split(/[\s,]+/)).filter(Boolean);
const charts = args.filter((a) => a.startsWith('chart:')), syms = args.filter((a) => !a.startsWith('chart:'));
for (const c of charts) {
  const [, range, sym] = c.split(':');
  const r = await fetch(`https://ts-api.cnbc.com/harmony/app/charts/${range}.json?symbol=${encodeURIComponent(sym)}`, { signal: AbortSignal.timeout(12000) });
  const j = await r.json().catch(() => null);
  const bars = j?.barData?.priceBars || [];
  console.log('C', range, sym, r.status, bars.length, JSON.stringify(bars[0] || null), JSON.stringify(bars.at(-1) || null), Object.keys(j?.barData || {}).join(','));
}
if (syms.length) {
  const u = `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(syms.join('|'))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json`;
  const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
  const j = await r.json();
  for (const q of [].concat(j?.FormattedQuoteResult?.FormattedQuote || [])) {
    console.log('Q', JSON.stringify({ s: q.symbol, code: q.code, name: q.name || q.altName, last: q.last, chg: q.change, pct: q.change_pct, prev: q.previous_day_closing, vol: q.volume, cur: q.currencyCode, t: q.last_time, st: q.curmktstatus }));
  }
}
