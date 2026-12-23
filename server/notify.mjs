// Phone alerts and a morning brief, sent by the local server so they arrive even when the browser is closed.
// Off unless you set a channel in .env: NTFY_TOPIC (free ntfy.sh app, no account) or TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID.
// Nothing is sent anywhere until you do.
import { appendFile, mkdir, readFile, writeFile, chmod } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

const NTFY_BASE = () => (process.env.NTFY_SERVER || 'https://ntfy.sh').replace(/\/$/, '');
const ntfyUrl = () => (process.env.NTFY_TOPIC ? `${NTFY_BASE()}/${encodeURIComponent(process.env.NTFY_TOPIC)}` : '');
const tg = () => (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID ? { token: process.env.TELEGRAM_BOT_TOKEN, chat: process.env.TELEGRAM_CHAT_ID } : null);
const briefAt = () => (/^\d{1,2}:\d{2}$/.test(process.env.BRIEF_AT || '') ? process.env.BRIEF_AT : '');

export const channels = () => [ntfyUrl() && 'ntfy', tg() && 'telegram'].filter(Boolean);
export const pushEnabled = () => channels().length > 0;

let file = '', home = '';
let state = { watchlist: [], alerts: [], fired: {}, briefDay: '' };

export async function initNotify(dir) {
  home = dir;
  file = join(home, 'state.json');
  try { state = { ...state, ...JSON.parse(await readFile(file, 'utf8')) }; } catch { /* first run */ }
}
async function persist() {
  if (!file) return;
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, JSON.stringify(state, null, 1), { mode: 0o600 }); // holds your holdings: yours only
  await chmod(file, 0o600).catch(() => {}); // files written before this change
}

const SYM = /^[A-Za-z0-9.\-=^&]{1,15}$/;
/** The app tells the server what you watch and which alerts you set. Validated and capped. */
export async function sync(body) {
  const wl = Array.isArray(body?.watchlist) ? body.watchlist.filter((s) => typeof s === 'string' && SYM.test(s)).slice(0, 100) : state.watchlist;
  const al = Array.isArray(body?.alerts)
    ? body.alerts.filter((a) => a && typeof a.id === 'string' && SYM.test(a.s) && (a.op === '>' || a.op === '<') && Number.isFinite(a.px)).slice(0, 200).map((a) => ({ id: a.id.slice(0, 64), s: a.s, op: a.op, px: a.px, fired: a.fired || 0 }))
    : state.alerts;
  const hd = body?.holdings && typeof body.holdings === 'object' && !Array.isArray(body.holdings)
    ? Object.fromEntries(Object.entries(body.holdings).filter(([k, h]) => SYM.test(k) && h && Number.isFinite(h.qty) && Number.isFinite(h.cost)).slice(0, 200).map(([k, h]) => [k, { qty: h.qty, cost: h.cost }]))
    : state.holdings;
  state.watchlist = wl; state.alerts = al; state.holdings = hd || {};
  if (body?.universe === 'us' || body?.universe === 'my') state.universe = body.universe;
  for (const a of al) if (a.fired) state.fired[a.id] = state.fired[a.id] || a.fired; // fired in the app already
  await persist();
  return { push: channels(), brief: briefAt() || null };
}

export async function send(title, body, { tags = '' } = {}) {
  const jobs = [];
  const NTFY = ntfyUrl(), TG = tg();
  if (NTFY) jobs.push(fetch(NTFY, { method: 'POST', signal: AbortSignal.timeout(10_000), body, headers: { Title: title.replace(/[^\x20-\x7e]/g, ''), Tags: tags } }));
  if (TG) jobs.push(fetch(`https://api.telegram.org/bot${TG.token}/sendMessage`, { method: 'POST', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: TG.chat, text: `${title}\n${body}` }) }));
  const res = await Promise.allSettled(jobs);
  return res.filter((r) => r.status === 'fulfilled' && r.value.ok).length;
}

const fmt = (v) => (Math.abs(v) >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : v.toFixed(2));
const pct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%`;

async function checkAlerts(sources) {
  const open = state.alerts.filter((a) => !state.fired[a.id]);
  if (!open.length) return;
  const { data, stale, fresh = [] } = await sources.quotes({ symbols: [...new Set(open.map((a) => a.s))].join(',') });
  let changed = false;
  for (const a of open) {
    const q = data[a.s];
    if (!q || (stale && !fresh.includes(a.s))) continue; // the source is down: an old price must not set off an alert
    if (a.op === '>' ? q.price >= a.px : q.price <= a.px) {
      const delivered = await send(`${a.s} ${a.op === '>' ? 'above' : 'below'} ${fmt(a.px)}`, `Now ${fmt(q.price)} (${pct(q.pct)} today)`, { tags: a.op === '>' ? 'chart_with_upwards_trend' : 'chart_with_downwards_trend' });
      if (delivered) { state.fired[a.id] = Date.now(); changed = true; } // otherwise try again next minute
    }
  }
  if (changed) await persist();
}

export async function briefText(sources) {
  const wl = state.watchlist.length ? state.watchlist : ['SPY', 'QQQ', 'BTC-USD'];
  const waiting = (state.alerts || []).filter((a) => !a.fired && !state.fired[a.id]);
  const { data, stale, fresh = [] } = await sources.quotes({ symbols: [...new Set([...wl, ...waiting.map((a) => a.s)])].join(',') });
  const moves = wl.map((s) => data[s]).filter(Boolean).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 5);
  const label = (q) => (q.s.endsWith('.KL') && q.name ? q.name.toUpperCase() : q.s.replace('-USD', '').replace('=F', '').replace('=X', ''));
  const money = (q) => `${q.cur === 'MYR' || q.s.endsWith('.KL') ? 'RM' : ''}${fmt(q.price)}`;
  let heads = [];
  try { heads = (await sources.news({ symbols: moves.map((q) => q.s).join(',') })).data; } catch { /* news optional */ }
  const why = (q) => { const n = (q.name || '').split(/[ .,]/)[0]; const re = n.length >= 4 ? new RegExp(`\\b${n.replace(/[^\w]/g, '')}\\b`, 'i') : null; return heads.find((h) => h.syms.includes(q.s) || re?.test(h.title))?.title; };
  const lines = stale ? [`${fresh.length ? 'Some prices' : 'Prices'} are from ${new Date(stale).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}: ${fresh.length ? 'part of the price source' : 'the price source'} is not answering.`] : [];
  lines.push(...moves.flatMap((q) => { const w = Math.abs(q.pct) >= 1 ? why(q) : null; return [`${label(q)} ${money(q)} ${pct(q.pct)}`, ...(w ? [`  ${w.slice(0, 110)}`] : [])]; }));
  const near = waiting.filter((a) => data[a.s] && (!stale || fresh.includes(a.s))).map((a) => ({ a, move: ((a.px - data[a.s].price) / data[a.s].price) * 100 })).sort((x, y) => Math.abs(x.move) - Math.abs(y.move))[0];
  if (near) lines.push(`Nearest alert: ${label(data[near.a.s])} ${near.a.op === '>' ? 'above' : 'below'} ${fmt(near.a.px)}, needs to go ${near.move >= 0 ? 'up' : 'down'} ${Math.abs(near.move).toFixed(1)}%`);
  try {
    const cal = await sources.calendar();
    const next = cal.data.filter((e) => e.t > Date.now()).sort((a, b) => a.t - b.t)[0];
    if (next) lines.push(`Next: ${next.title}, ${new Date(next.t).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`);
  } catch { /* calendar optional */ }
  return lines.join('\n');
}

async function maybeBrief(sources) {
  const BRIEF_AT = briefAt();
  if (!BRIEF_AT) return;
  const now = new Date();
  const day = now.toLocaleDateString('en-CA');
  const [h, m] = BRIEF_AT.split(':').map(Number);
  const mins = now.getHours() * 60 + now.getMinutes();
  if (state.briefDay === day || mins < h * 60 + m || mins > h * 60 + m + 180) return; // only in the 3 hours after BRIEF_AT
  if (!(await send('Your market brief', await briefText(sources), { tags: 'coffee' }))) return; // try again next minute
  state.briefDay = day; await persist();
}

export function startNotify(sources) {
  let busy = false; // a slow check must not overlap the next one and send twice
  const tick = async () => {
    if (busy || !pushEnabled()) return;
    busy = true;
    try { await checkAlerts(sources); await maybeBrief(sources); } catch { /* try again next minute */ } finally { busy = false; }
  };
  setTimeout(tick, 5000);
  setInterval(tick, 60_000);
}
/** Turn on phone pushes from inside the app: makes a random ntfy topic and saves it to ~/.mini-bloomberg/.env. */
export async function setupPush({ brief } = {}) {
  const at = /^\d{1,2}:\d{2}$/.test(brief || '') ? brief : process.env.BRIEF_AT || '08:00';
  const lines = [];
  if (!process.env.NTFY_TOPIC && !tg()) { process.env.NTFY_TOPIC = `mb-${randomBytes(12).toString('base64url')}`; lines.push(`NTFY_TOPIC=${process.env.NTFY_TOPIC}`); }
  if (process.env.BRIEF_AT !== at) { process.env.BRIEF_AT = at; lines.push(`BRIEF_AT=${at}`); }
  if (lines.length && home) { await mkdir(home, { recursive: true }); await appendFile(join(home, '.env'), `\n# Added by the app's phone setup\n${lines.join('\n')}\n`); }
  const topic = process.env.NTFY_TOPIC || '';
  return { push: channels(), brief: at, ntfy: topic ? { server: NTFY_BASE(), topic, url: `${NTFY_BASE()}/${encodeURIComponent(topic)}` } : null };
}

/** Your watchlist, holdings and alerts as the laptop last sent them, for the phone's read-only copy. */
export const mine = () => ({ watchlist: state.watchlist || [], holdings: state.holdings || {}, alerts: (state.alerts || []).map(({ id, s, op, px, fired }) => ({ id, s, op, px, fired })), universe: state.universe || 'us' });
export const _state = () => state; // for tests
export const _checkAlerts = checkAlerts;
