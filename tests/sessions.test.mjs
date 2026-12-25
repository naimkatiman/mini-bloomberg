import { test } from 'node:test';
import assert from 'node:assert/strict';
import { holidayOn, isOpen, nextOpen } from '../src/lib/sessions.ts';

const NY = { s: '^GSPC', n: 'S&P 500', tz: 'America/New_York', open: '09:30', close: '16:00' };
const KL = { s: '^KLSE', n: 'KLCI', tz: 'Asia/Kuala_Lumpur', open: '09:00', close: '17:00' };

test('Christmas: both markets shut, and the next US open is Monday 28 December', () => {
  const xmas = new Date('2026-12-25T15:00:00Z'); // 10 AM in New York, 11 PM in Kuala Lumpur
  assert.equal(isOpen(NY, xmas), false);
  assert.equal(holidayOn('America/New_York', xmas), 'Christmas');
  assert.equal(holidayOn('Asia/Kuala_Lumpur', new Date('2026-12-25T03:00:00Z')), 'Christmas');
  assert.equal(nextOpen([NY], xmas).t.toISOString(), '2026-12-28T14:30:00.000Z');
  assert.equal(nextOpen([KL], new Date('2026-12-25T03:00:00Z')).t.toISOString(), '2026-12-28T01:00:00.000Z');
});

test('Christmas Eve closes at 1 PM in New York', () => {
  assert.equal(isOpen(NY, new Date('2026-12-24T17:30:00Z')), true); // 12:30 PM
  assert.equal(isOpen(NY, new Date('2026-12-24T18:30:00Z')), false); // 1:30 PM
});

test('New Year: closed on 1 January 2027, open again on Monday 4 January', () => {
  assert.equal(nextOpen([NY], new Date('2026-12-31T22:00:00Z')).t.toISOString(), '2027-01-04T14:30:00.000Z');
  assert.equal(nextOpen([KL], new Date('2026-12-31T10:00:00Z')).t.toISOString(), '2027-01-04T01:00:00.000Z');
});
