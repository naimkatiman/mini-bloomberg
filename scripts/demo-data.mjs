// Saves the real numbers that the browser demo may show: the US Treasury curve and daily exchange rates.
//   node scripts/demo-data.mjs out/demo.json
// Only sources whose terms allow a public page belong here. Checked 25 Dec 2026:
//   US Treasury par yield curve: public domain (catalog.data.gov lists it as CC0)
//   Frankfurter blended daily rates: free for any use, commercial included (frankfurter.dev). A credit is asked for, not required.
// Left out on purpose: Yahoo, CNBC, Binance, Coinbase, CoinGecko, CoinPaprika, Pyth, DefiLlama. Their terms say no, or don't clearly say yes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const QUOTES = ['EUR', 'MYR', 'SGD'];

/** Rows of { date, quote, rate } to one line per weekday that has every currency, oldest first: about six months, for the chart. */
export function fxTable(rows) {
  const byDay = new Map();
  for (const r of rows) {
    const dow = new Date(`${r.date}T00:00:00Z`).getUTCDay();
    if (dow === 0 || dow === 6 || !QUOTES.includes(r.quote) || !(r.rate > 0)) continue; // weekend rows only repeat Friday
    byDay.set(r.date, { ...byDay.get(r.date), [r.quote]: r.rate });
  }
  const days = [...byDay].filter(([, v]) => QUOTES.every((q) => v[q])).sort(([a], [b]) => a.localeCompare(b)).slice(-135);
  return { dates: days.map(([d]) => d), ...Object.fromEntries(QUOTES.map((q) => [q, days.map(([, v]) => v[q])])) };
}

async function fx() {
  const from = new Date(Date.now() - 190 * 86400_000).toISOString().slice(0, 10);
  const res = await fetch(`https://api.frankfurter.dev/v2/rates?base=USD&quotes=${QUOTES.join(',')}&from=${from}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`frankfurter.dev ${res.status}`);
  const t = fxTable(await res.json());
  if (t.dates.length < 2) throw new Error('frankfurter.dev: fewer than two full days');
  return t;
}

async function main(out) {
  const { sources } = await import('../server/sources.mjs');
  const [y, x] = await Promise.allSettled([sources.yields(), fx()]);
  for (const [name, r] of [['Treasury', y], ['Exchange rates', x]]) console.log(`${r.status === 'fulfilled' ? 'PASS' : 'FAIL'}  ${name}${r.reason ? `: ${r.reason.message}` : ''}`);
  // One failed source must not wipe out good numbers already published: nothing is written, and the run turns red.
  if (y.status !== 'fulfilled' || x.status !== 'fulfilled') process.exit(1);
  const file = { v: 1, built: Date.now(), yields: y.value.data, fx: x.value };
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(file));
  console.log(`Saved ${out}: curve to ${file.yields.dates.at(-1)}, rates to ${file.fx.dates.at(-1)}`);
  process.exit(0);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2] || 'out/demo.json');
