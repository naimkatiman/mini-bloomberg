// Manual: ask CNBC's quote service about symbols and print what comes back.
// Usage: node scripts/probe-cnbc.mjs SYM [SYM...]   or   node scripts/probe-cnbc.mjs chart:RANGE:SYM [...]
const args = process.argv.slice(2).flatMap((s) => s.split(/[\s,]+/)).filter(Boolean);
const charts = args.filter((a) => a.startsWith('chart:')), yh = args.filter((a) => a.startsWith('yh:')), syms = args.filter((a) => !/^(chart|yh):/.test(a));
// yh:SYM:RANGE:FROM:TO prints the app's own chart history (Yahoo) between two dates, close to close.
if (yh.length) {
  const { sources } = await import('../server/sources.mjs');
  for (const y of yh) {
    const [, sym, range, from, to] = y.split(':');
    const r = await sources.history({ symbol: sym, range });
    let prev;
    for (const k of r.data) { const d = new Date(k.time * 1000).toISOString(); if (d.slice(0, 10) >= from && d.slice(0, 10) <= to) console.log('Y', sym, d, 'O', k.open, 'C', k.close, prev ? `${((k.close / prev - 1) * 100).toFixed(2)}%` : ''); prev = k.close; }
  }
}
for (const c of charts) {
  const [, range, sym, from, to] = c.split(':');
  const r = await fetch(`https://ts-api.cnbc.com/harmony/app/charts/${range}.json?symbol=${encodeURIComponent(sym)}`, { signal: AbortSignal.timeout(12000) });
  const j = await r.json().catch(() => null);
  const bars = j?.barData?.priceBars || [];
  if (from) { let prev; for (const b of bars) { const d = new Date(+b.tradeTimeinMills).toISOString(); if (d.slice(0, 10) >= from && d.slice(0, 10) <= to) console.log('C', sym, d, 'C', b.close, prev ? `${((b.close / prev - 1) * 100).toFixed(2)}%` : ''); prev = +b.close; } continue; }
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
