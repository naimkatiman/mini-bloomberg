// Looks symbols up on Yahoo and prints name, exchange, currency and market cap, to check a universe list.
// Usage: node scripts/check-symbols.mjs 1155.KL 1295.KL ...
import YahooFinance from 'yahoo-finance2';
const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
const syms = process.argv.slice(2).flatMap((s) => s.split(',')).filter(Boolean);
const rows = await yf.quote(syms, {}, { validateResult: false });
for (const s of syms) {
  const r = [].concat(rows).find((x) => x?.symbol === s);
  console.log(r ? `OK   ${s.padEnd(9)} ${String(r.shortName ?? r.longName).padEnd(36)} ${r.fullExchangeName ?? r.exchange} ${r.currency} cap=${r.marketCap ? (r.marketCap / 1e9).toFixed(1) + 'bn' : '?'}` : `MISS ${s}`);
}
// One JSON line of rounded prices, used to give the demo realistic price levels (not live data).
const px = {};
for (const r of [].concat(rows)) if (r?.symbol && r.regularMarketPrice) px[r.symbol] = +Number(r.regularMarketPrice).toPrecision(4);
console.log('PX ' + JSON.stringify(px));
