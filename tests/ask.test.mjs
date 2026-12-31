// `ask` answers from public data or exits 2; it never returns demo numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAsk, runAsk, AskError } from '../server/ask.mjs';

const NOW = Date.parse('2027-01-04T02:00:00Z');
const cal = (extra = {}) => ({
  calendar: async () => ({
    src: 'BLS + BEA + DOSM release calendars',
    data: [
      { t: Date.parse('2027-01-08T13:30:00Z'), title: 'Nonfarm payrolls (Employment Situation)', country: 'US', impact: 3, src: 'bls.gov' },
      { t: Date.parse('2027-01-08T04:00:00Z'), title: 'Manufacturing (Nov 2026)', country: 'MY', impact: 2, src: 'dosm.gov.my' },
      { t: Date.parse('2027-01-21T07:00:00Z'), title: 'BNM rate decision (OPR)', country: 'MY', impact: 3, src: 'bnm.gov.my' },
      { t: Date.parse('2027-02-20T13:30:00Z'), title: 'CPI', country: 'US', impact: 3, src: 'bls.gov' },
    ],
    ...extra,
  }),
});
const days = Array.from({ length: 30 }, (_, i) => new Date(Date.parse('2026-11-20') + i * 86400_000).toISOString().slice(0, 10));
const tenors = ['1M', '2M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', '7Y', '10Y', '20Y', '30Y'];
const row = (lvl, slope) => tenors.map((_, i) => +(lvl + slope * i).toFixed(3));
const curve = (stale = false) => ({ yields: async () => ({ src: 'US Treasury', stale, data: { dates: days, tenors, grid: days.map((_, i) => row(4.3 + i * 0.002, i > 20 ? 0.05 : -0.01)) } }) });
const dead = { calendar: async () => { throw new Error('calendar feeds unreachable'); }, yields: async () => { throw new Error('treasury feed unreachable'); } };

test('unknown commands and flags are refused with the closest valid one', () => {
  assert.throws(() => parseAsk(['calender']), (e) => e instanceof AskError && e.code === 1 && /Did you mean "calendar"/.test(e.message));
  assert.throws(() => parseAsk(['calendar', '--contry', 'MY']), /Did you mean "--country"/);
  assert.throws(() => parseAsk(['calendar', '--country', 'SG']), /US, MY or all/);
  assert.throws(() => parseAsk(['calendar', '--days', '999']), /1 to 60/);
  assert.deepEqual(parseAsk(['calendar', '--country=my', '--days', '7', '--json']).opts, { country: 'MY', days: 7, json: true });
});

test('calendar: only the asked country and window, with sources and the Bank Negara note', async () => {
  const r = await runAsk(['calendar', '--country', 'MY', '--days', '7', '--json'], cal(), NOW);
  assert.equal(r.code, 0);
  const a = JSON.parse(r.out);
  assert.deepEqual(a.events.map((e) => e.title), ['Manufacturing (Nov 2026)']);
  assert.equal(a.synthetic, false);
  assert.match(a.source, /DOSM/);
  assert.ok(a.warnings.some((w) => /Bank Negara/.test(w)));
  const all = JSON.parse((await runAsk(['calendar', '--days', '30', '--json'], cal(), NOW)).out);
  assert.equal(all.events.length, 3); // Feb CPI is past the window
  assert.match(all.summary, /Nonfarm payrolls/);
});

test('calendar warns when a calendar did not answer', async () => {
  const a = JSON.parse((await runAsk(['calendar', '--json'], cal({ src: 'BLS + BEA release calendars', missing: ['dosm.gov.my'] }), NOW)).out);
  assert.ok(a.warnings.some((w) => /DOSM/.test(w)));
  const b = JSON.parse((await runAsk(['calendar', '--country', 'US', '--json'], cal({ src: 'DOSM release calendars', missing: ['bls.gov', 'bea.gov'] }), NOW)).out);
  assert.ok(b.warnings.some((w) => /bls\.gov and bea\.gov didn't answer/.test(w)));
  assert.ok(!b.warnings.some((w) => /Bank Negara/.test(w)));
});

test('curve: spreads in bp, inversion, change over about a month', async () => {
  const a = JSON.parse((await runAsk(['curve', '--json'], curve(), Date.parse('2026-12-20T03:00:00Z'))).out);
  assert.equal(a.date, days.at(-1));
  assert.equal(a.inverted_2s10s, false);
  assert.equal(a.spreads_bp['2s10s'], 20); // 4 tenors apart × 0.05
  assert.equal(a.change_bp_since.date, days.at(-22));
  assert.equal(typeof a.curve_pct['10Y'], 'number');
  assert.equal(a.synthetic, false);
  assert.deepEqual(a.warnings, []);
  const stale = JSON.parse((await runAsk(['curve', '--json'], curve(true), Date.parse('2027-01-02T03:00:00Z'))).out);
  assert.ok(stale.warnings.length >= 2 && stale.stale);
});

test('a dead source exits 2 with a reason and no numbers', async () => {
  for (const cmd of ['calendar', 'curve']) {
    const r = await runAsk([cmd, '--json'], dead, NOW);
    assert.equal(r.code, 2);
    assert.match(r.out, /Nothing was made up/);
    assert.doesNotMatch(r.out, /\d+\.\d+%/);
  }
});

test('help and text output', async () => {
  assert.equal((await runAsk(['--help'])).code, 0);
  const t = await runAsk(['calendar', '--country', 'US'], cal(), NOW);
  assert.match(t.out, /^1 release due in the US/);
  assert.match(t.out, /Source: BLS/);
});
