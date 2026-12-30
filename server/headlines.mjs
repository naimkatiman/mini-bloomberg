// What happened on a stock's big days. The local server keeps each day's headlines that name the company,
// per watched stock, so the chart can say what happened on a big move. Free feeds only reach back days,
// so the history grows the longer the app runs. Kept in ~/.mini-bloomberg/headlines.json, on your computer.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

let file = '', store = {}, dirty = false, timer = null;
const KEEP_DAYS = 800, PER_DAY = 6, MAX_SYMBOLS = 300;

/** The trading day a moment belongs to, in that market's own time zone. */
const TZ = (s) => (s.endsWith('.KL') ? 'Asia/Kuala_Lumpur' : s.endsWith('-USD') ? 'UTC' : 'America/New_York');
export const dayOf = (t, sym) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ(sym) });

/** Words that show a headline is about this company: the ticker or board name, and the first word of its name. */
const SHARED = /^(advanced|texas|home|applied|intuitive|morgan|union|philip|phillips|public|press|hong|thermo|wells|american|general|lam|simon|southern|constellation|petronas|genting|sunway|ytl|eli|bank|united|international|global|first)$/i;
const SKIP = new RegExp(`${SHARED.source.slice(0, -2)}|the|group|corp)$`, 'i');
export function nameTest(sym, name = '', label = '') {
  const words = new Set();
  const bare = sym.replace(/\.KL$|-USD$/, '');
  if (!/^\d+$/.test(bare) && bare.length >= 2) words.add(bare);
  if (label && label.length >= 2) words.add(label);
  const parts = String(name).split(/[ ,()]+/).filter((w) => w && !/^(inc|corp|corporation|co|ltd|plc|bhd|berhad|company)\.?$/i.test(w));
  if (/^the$/i.test(parts[0] ?? '')) parts.shift();
  const first = (parts[0] ?? '').replace(/\.$/, '');
  if (first.length >= 4 && !SKIP.test(first)) words.add(first);
  // A first word that other companies share ("Advanced" Micro Devices, "Texas" Instruments, "Petronas" Gas) needs the second word too.
  else if (SHARED.test(first) && parts[1] && parts[1].length >= 3) words.add(`${first} ${parts[1].replace(/\.$/, '')}`);
  if (!words.size) return null;
  const esc = [...words].map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`\\b(${esc.join('|')})\\b`, 'i');
}

export async function initHeadlines(home) {
  file = join(home, 'headlines.json');
  try { store = JSON.parse(await readFile(file, 'utf8')); } catch { store = {}; }
}

/** Keeps the headlines from a feed that name this company, under the day they were published. */
export function remember(sym, items, test) {
  if (!test) return 0;
  const days = (store[sym] ||= {});
  let added = 0;
  for (const it of items) {
    if (!it?.title || !Number.isFinite(it.t) || !test.test(it.title)) continue;
    const d = dayOf(it.t, sym), list = (days[d] ||= []);
    if (list.length >= PER_DAY || list.some((x) => x.title === it.title)) continue;
    list.push({ title: String(it.title).slice(0, 200), url: it.url, src: it.src, t: it.t });
    added++;
  }
  const cut = new Date(Date.now() - KEEP_DAYS * 86400_000).toISOString().slice(0, 10);
  for (const d of Object.keys(days)) if (d < cut || !days[d].length) delete days[d];
  const syms = Object.keys(store);
  if (syms.length > MAX_SYMBOLS) for (const s of syms.slice(0, syms.length - MAX_SYMBOLS)) delete store[s];
  if (added) save();
  return added;
}

/** Saved headlines per day; with a test, only those that still name the company (older copies kept some that didn't). */
export function headlinesFor(sym, test) {
  const days = store[sym] || {};
  if (!test) return days;
  const out = {};
  for (const [d, list] of Object.entries(days)) { const keep = list.filter((x) => test.test(x.title)); if (keep.length) out[d] = keep; }
  return out;
}

function save() {
  dirty = true;
  if (timer || !file) return;
  timer = setTimeout(async () => {
    timer = null;
    if (!dirty) return;
    dirty = false;
    try { await mkdir(join(file, '..'), { recursive: true }); await writeFile(file, JSON.stringify(store), { mode: 0o600 }); } catch { dirty = true; }
  }, 2000);
  timer.unref?.();
}
export const _reset = () => { store = {}; };
