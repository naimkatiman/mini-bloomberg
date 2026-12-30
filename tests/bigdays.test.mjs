import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bigDays, dayOf } from '../src/lib/bigdays.ts';
import { dayOf as serverDay, nameTest, remember, headlinesFor, _reset } from '../server/headlines.mjs';

const day = (iso, close) => ({ time: Date.parse(iso) / 1000, open: close, high: close, low: close, close, volume: 0 });

test('the biggest moves are marked, small ones are not, at most five', () => {
  const c = [];
  let px = 100;
  for (let i = 0; i < 30; i++) { px *= i === 10 ? 1.08 : i === 20 ? 0.94 : 1 + (i % 2 ? 0.002 : -0.002); c.push(day(`2026-11-${String(i + 1).padStart(2, '0')}T14:30:00Z`, px)); }
  const b = bigDays(c, 'NVDA');
  assert.deepEqual(b.map((x) => x.day), ['2026-11-11', '2026-11-21']);
  assert.equal(Math.round(b[0].pct), 8);
  assert.equal(Math.round(b[1].pct), -6);
});

test('app and server agree on which day a moment belongs to, in each market\u2019s own time', () => {
  const t = Date.parse('2026-12-23T02:00:00Z'); // 10 AM in Kuala Lumpur, 9 PM the night before in New York
  assert.equal(dayOf(t, '1155.KL'), '2026-12-23');
  assert.equal(dayOf(t, 'NVDA'), '2026-12-22');
  for (const s of ['1155.KL', 'NVDA', 'BTC-USD']) assert.equal(dayOf(t, s), serverDay(t, s));
});

test('only headlines naming the company are kept, under the day they came out', () => {
  _reset();
  const test1 = nameTest('NVDA', 'NVIDIA Corporation');
  remember('NVDA', [
    { title: 'Nvidia jumps after record data-centre sales', t: Date.parse('2026-12-10T21:30:00Z'), src: 'Yahoo Finance', url: 'https://example.com/a' },
    { title: 'Oil slips as supply grows', t: Date.parse('2026-12-10T15:00:00Z'), src: 'CNBC' },
    { title: 'NVDA options volume surges', t: Date.parse('2026-12-11T15:00:00Z'), src: 'CNBC' },
  ], test1);
  const h = headlinesFor('NVDA');
  assert.deepEqual(Object.keys(h).sort(), ['2026-12-10', '2026-12-11']);
  assert.equal(h['2026-12-10'].length, 1);
  assert.equal(nameTest('1155.KL', 'MAYBANK').test('Maybank profit rises 5%'), true);
  assert.equal(nameTest('BAC', 'Bank of America Corporation').test('Bank of England holds rates'), false, '"Bank" alone is not a match');
});

test('the headline that says why it moved comes first; listicles go last or out', async () => {
  const { rankHeadlines } = await import('../src/lib/bigdays.ts');
  const day = [{ title: '$10,000 in Apple Stock vs. $10,000 in Alphabet: Which Could Be Worth More?' }, { title: 'Apple raises dividend' }, { title: 'Apple falls after iPhone sales miss estimates' }, { title: 'Apple shares jump on AI deal' }];
  assert.equal(rankHeadlines(day, -3.1)[0].title, 'Apple falls after iPhone sales miss estimates');
  assert.equal(rankHeadlines(day, 4)[0].title, 'Apple shares jump on AI deal');
  assert.ok(!rankHeadlines(day, -3.1).slice(0, 2).some((h) => h.title.startsWith('$10,000')));
});

test('a headline with an intraday figure is flagged, one matching the close is not', async () => {
  const { otherFigure } = await import('../src/lib/bigdays.ts');
  assert.equal(otherFigure('Stock Today: Maybank Climbs 1.72% Despite Concerns', 2.53), true);
  assert.equal(otherFigure('Amazon Stocks Fall 3.2% as capex rises', -3.1), false);
  assert.equal(otherFigure('Nvidia stock drops amid AI jitters', -7.8), false);
});

test('a shared first word does not pull in another company', () => {
  const amd = nameTest('AMD', 'Advanced Micro Devices, Inc.');
  assert.equal(amd.test('Does Advanced Energy (AEIS) Have the Potential to Rally'), false);
  assert.equal(amd.test('Advanced Micro Devices jumps on AI chip deal'), true);
  assert.equal(amd.test('AMD stock soars'), true);
  assert.equal(nameTest('HD', 'The Home Depot, Inc.').test('Home Depot beats estimates'), true);
  assert.equal(nameTest('5183.KL', 'Petronas Chemicals Group Berhad').test('Petronas Gas raises tariff'), false);
});
