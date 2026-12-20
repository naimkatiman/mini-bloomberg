// Sends the morning brief (and any price alerts that have triggered) from anywhere with internet,
// for example GitHub's servers on a schedule, so your computer can be off.
// Settings come from the environment: NTFY_TOPIC or TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID, WATCHLIST, ALERTS.
//   WATCHLIST="NVDA,AAPL,1155.KL,BTC-USD"    ALERTS="NVDA>150,BTC-USD<90000"
import { sources } from '../server/sources.mjs';
import { briefText, channels, send, sync } from '../server/notify.mjs';

if (!channels().length) { console.log('No phone channel set (NTFY_TOPIC or TELEGRAM_*), nothing to send.'); process.exit(0); }
const watchlist = (process.env.WATCHLIST || 'SPY,QQQ,BTC-USD').split(',').map((s) => s.trim()).filter(Boolean);
const alerts = (process.env.ALERTS || '').split(',').map((s) => s.trim().match(/^([A-Za-z0-9.\-=^&]+)\s*([<>])\s*([\d.]+)$/)).filter(Boolean)
  .map(([, s, op, px], i) => ({ id: `env-${i}`, s, op, px: +px }));
await sync({ watchlist, alerts: [] });

const lines = [await briefText(sources)];
if (alerts.length) {
  const { data } = await sources.quotes({ symbols: [...new Set(alerts.map((a) => a.s))].join(',') });
  for (const a of alerts) { const q = data[a.s]; if (q && (a.op === '>' ? q.price >= a.px : q.price <= a.px)) lines.push(`Alert: ${a.s} ${a.op === '>' ? 'above' : 'below'} ${a.px} (now ${q.price.toFixed(2)})`); }
}
const n = await send(process.env.BRIEF_TITLE || 'Your market brief', lines.join('\n'), { tags: 'coffee' });
console.log(`Sent to ${n} of ${channels().length} channels.`);
process.exit(n ? 0 : 1);
