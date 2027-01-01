// `mini-bloomberg ask ...`: one answer, printed, then exit. For people at a terminal and for AI agents.
// Public data only: US Treasury yields and official release calendars (BLS, BEA, DOSM, the Fed, Bank Negara).
// It never makes up numbers: if every source fails it says so and exits 2, with no demo data.
import { sources } from './sources.mjs';

const DAY = 86400_000;
const COMMANDS = {
  calendar: { flags: { country: 'value', days: 'value', json: 'bool' }, about: 'Economic data due soon in the US and Malaysia, from the official release calendars' },
  curve: { flags: { json: 'bool' }, about: 'The US Treasury yield curve today: inverted or not, and how it moved over the last month' },
};
const HELP = `mini-bloomberg ask <command> [flags]

  calendar [--country US|MY|all] [--days 1-60] [--json]   ${COMMANDS.calendar.about}
  curve [--json]                                          ${COMMANDS.curve.about}

Examples:
  npx -y github:naimkatiman/mini-bloomberg ask calendar --country MY --days 7 --json
  npx -y github:naimkatiman/mini-bloomberg ask curve --json

Exit codes: 0 answered · 1 bad input · 2 the data source didn't answer (nothing made up).
Public data only (US Treasury, BLS, BEA, DOSM, Bank Negara). Not investment advice.`;

export class AskError extends Error { constructor(msg, code) { super(msg); this.code = code; } }

/** Levenshtein distance, for "did you mean". */
function dist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const closest = (word, list) => list.map((w) => [w, dist(word, w)]).sort((x, y) => x[1] - y[1])[0][0];

/** Parses `calendar --country MY --days 7 --json`. Unknown commands and flags are refused, with the closest valid one. */
export function parseAsk(argv) {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') return { help: true };
  const spec = COMMANDS[cmd];
  if (!spec) throw new AskError(`Unknown command "${cmd}". Did you mean "${closest(cmd, Object.keys(COMMANDS))}"? Commands: ${Object.keys(COMMANDS).join(', ')}. Example: ask calendar --country MY --days 7`, 1);
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (!a.startsWith('--')) throw new AskError(`Unexpected "${a}". ${cmd} takes only flags: ${Object.keys(spec.flags).map((f) => `--${f}`).join(', ')}.`, 1);
    let [name, val] = a.slice(2).split('=');
    if (!(name in spec.flags)) throw new AskError(`Unknown flag "--${name}" for ${cmd}. Did you mean "--${closest(name, Object.keys(spec.flags))}"? It takes: ${Object.keys(spec.flags).map((f) => `--${f}`).join(', ')}.`, 1);
    if (spec.flags[name] === 'bool') { opts[name] = true; continue; }
    if (val === undefined) { val = rest[++i]; if (val === undefined || val.startsWith('--')) throw new AskError(`--${name} needs a value. Example: ask ${cmd} --${name} ${name === 'days' ? '7' : 'MY'}`, 1); }
    opts[name] = val;
  }
  if (cmd === 'calendar') {
    const c = String(opts.country ?? 'all').toUpperCase();
    if (!['US', 'MY', 'ALL'].includes(c)) throw new AskError(`--country must be US, MY or all, not "${opts.country}". Example: ask calendar --country MY`, 1);
    const days = opts.days === undefined ? 7 : Number(opts.days);
    if (!Number.isInteger(days) || days < 1 || days > 60) throw new AskError(`--days must be a whole number from 1 to 60, not "${opts.days}". Example: ask calendar --days 7`, 1);
    opts.country = c === 'ALL' ? 'all' : c; opts.days = days;
  }
  return { cmd, opts };
}

const fmtLocal = (t, tz) => new Date(t).toLocaleString('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const TZ = { US: 'America/New_York', MY: 'Asia/Kuala_Lumpur' };

/** Economic data due in the next `days` days. */
export async function askCalendar({ country = 'all', days = 7 } = {}, src = sources, now = Date.now()) {
  let r;
  try { r = await src.calendar(); } catch (e) { throw new AskError(`The release calendars didn't answer (${e.message}). Nothing was made up; try again in a few minutes.`, 2); }
  const until = now + days * DAY;
  const events = r.data
    .filter((e) => e.t >= now - 3600_000 && e.t <= until && (country === 'all' || e.country === country))
    .map((e) => ({ when_utc: new Date(e.t).toISOString(), when_local: fmtLocal(e.t, TZ[e.country] ?? 'UTC'), country: e.country, title: e.title, impact: e.impact === 3 ? 'high' : 'medium', source: e.src }));
  const warnings = [];
  const myAsked = country !== 'US', usAsked = country !== 'MY', missing = r.missing ?? [];
  if (myAsked && (missing.includes('dosm.gov.my') || !/DOSM/.test(r.src))) warnings.push("DOSM's calendar didn't answer, so Malaysian releases other than Bank Negara's may be missing.");
  const usGone = missing.filter((m) => m === 'bls.gov' || m === 'bea.gov');
  if (usAsked && usGone.length) warnings.push(`${usGone.join(' and ')} didn't answer, so US releases from ${usGone.length > 1 ? 'them' : 'it'} may be missing; Fed rate decisions are built in.`);
  if (myAsked) warnings.push('Bank Negara has one 2027 rate decision built in (21 Jan); its other 2027 dates are not included yet.');
  const where = country === 'all' ? 'the US and Malaysia' : country === 'US' ? 'the US' : 'Malaysia';
  const high = events.filter((e) => e.impact === 'high');
  const summary = events.length
    ? `${events.length} release${events.length > 1 ? 's' : ''} due in ${where} in the next ${days} day${days > 1 ? 's' : ''}${high.length ? `; the biggest: ${high.slice(0, 3).map((e) => `${e.title} (${e.when_local.replace(/,? \d\d:\d\d$/, '')})`).join(', ')}` : ''}.`
    : `Nothing of medium or high importance is due in ${where} in the next ${days} day${days > 1 ? 's' : ''}.`;
  return { question: `economic calendar, ${where}, next ${days} days`, summary, events, source: r.src, as_of: new Date(now).toISOString(), stale: !!r.stale, synthetic: false, warnings, note: 'Medium and high importance releases only. Times are the agencies\' own; not investment advice.' };
}

/** The Treasury curve: the latest day, the key spreads, and the change over about a month. */
export async function askCurve(_ = {}, src = sources, now = Date.now()) {
  let r;
  try { r = await src.yields(); } catch (e) { throw new AskError(`The US Treasury didn't answer (${e.message}). Nothing was made up; try again in a few minutes.`, 2); }
  const { dates, tenors, grid } = r.data;
  const at = (row, k) => row[tenors.indexOf(k)];
  const n = dates.length - 1, back = Math.max(0, n - 21), today = grid[n], then = grid[back];
  const bp = (a, b) => (a == null || b == null ? null : Math.round((a - b) * 100));
  const s2s10 = bp(at(today, '10Y'), at(today, '2Y')), s3m10 = bp(at(today, '10Y'), at(today, '3M'));
  const was2s10 = bp(at(then, '10Y'), at(then, '2Y'));
  const curve = Object.fromEntries(tenors.map((k, i) => [k, today[i]]));
  const moved = Object.fromEntries(['3M', '2Y', '10Y', '30Y'].map((k) => [k, bp(at(today, k), at(then, k))]));
  const inverted = s2s10 != null && s2s10 < 0, inverted3m = s3m10 != null && s3m10 < 0;
  const signed = (v) => (v > 0 ? `+${v}` : `${v}`);
  const ageDays = Math.floor((now - Date.parse(`${dates[n]}T21:00:00Z`)) / DAY);
  const warnings = [];
  if (ageDays > 4) warnings.push(`The latest Treasury day is ${dates[n]}, ${ageDays} days ago.`);
  if (r.stale) warnings.push("The Treasury isn't answering right now; this is its last answer.");
  const summary = `On ${dates[n]} the US 10-year was ${at(today, '10Y')?.toFixed(2)}% and the 2-year ${at(today, '2Y')?.toFixed(2)}%: `
    + `2s10s ${signed(s2s10)} bp (${inverted ? 'inverted' : 'not inverted'}), 3m10y ${signed(s3m10)} bp (${inverted3m ? 'inverted' : 'not inverted'}). `
    + `Since ${dates[back]} the 10-year moved ${signed(moved['10Y'])} bp and 2s10s ${signed(s2s10 - was2s10)} bp.`;
  return { question: 'US Treasury yield curve', summary, date: dates[n], inverted_2s10s: inverted, inverted_3m10y: inverted3m, spreads_bp: { '2s10s': s2s10, '3m10y': s3m10 }, change_bp_since: { date: dates[back], ...moved, '2s10s': s2s10 - was2s10 }, curve_pct: curve, source: 'US Treasury daily par yield curve', as_of: new Date(now).toISOString(), stale: !!r.stale, synthetic: false, warnings };
}

function toText(cmd, a) {
  const lines = [a.summary];
  if (cmd === 'calendar') for (const e of a.events) lines.push(`  ${e.when_local.padEnd(22)} ${e.country}  ${e.impact === 'high' ? '●' : '○'} ${e.title}  (${e.source})`);
  if (cmd === 'curve') lines.push('  ' + Object.entries(a.curve_pct).map(([k, v]) => `${k} ${v == null ? '–' : v.toFixed(2)}`).join('  '));
  for (const w of a.warnings) lines.push(`Note: ${w}`);
  lines.push(`Source: ${a.source}${a.stale ? ' (last answer, source not answering)' : ''}.`);
  return lines.join('\n');
}

/** Runs one ask and returns { out, code } so the CLI and tests share it. */
export async function runAsk(argv, src = sources, now = Date.now()) {
  let parsed;
  try { parsed = parseAsk(argv); } catch (e) { return { out: e.message, code: e.code ?? 1, err: true, json: argv.includes('--json') }; }
  if (parsed.help) return { out: HELP, code: 0 };
  const json = !!parsed.opts.json;
  try {
    const a = parsed.cmd === 'calendar' ? await askCalendar(parsed.opts, src, now) : await askCurve(parsed.opts, src, now);
    return { out: json ? JSON.stringify(a, null, 2) : toText(parsed.cmd, a), code: 0, json };
  } catch (e) {
    return { out: e.message, code: e instanceof AskError ? e.code : 2, err: true, json };
  }
}

export async function main(argv) {
  const r = await runAsk(argv);
  if (r.err) (r.json ? console.log(JSON.stringify({ error: r.out, exit_code: r.code })) : console.error(r.out));
  else console.log(r.out);
  process.exit(r.code);
}
