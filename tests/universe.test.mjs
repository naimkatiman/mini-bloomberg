import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MY_STOCKS, UNIVERSES, disp, fromLabel } from '../src/data/universe.ts';

test('Bursa universe has unique codes, each with a short name', () => {
  const codes = MY_STOCKS.map((s) => s.s);
  assert.equal(new Set(codes).size, codes.length);
  for (const c of codes) { assert.match(c, /^\d{4}\.KL$/); assert.notEqual(disp(c), c); }
  assert.equal(UNIVERSES.my.sectors.every((sec) => MY_STOCKS.some((s) => s.sec === sec.id)), true);
});

test('short names map both ways', () => {
  assert.equal(disp('1155.KL'), 'MAYBANK');
  assert.equal(fromLabel('MAYBANK'), '1155.KL');
  assert.equal(disp('BTC-USD'), 'BTC');
  assert.equal(disp('NVDA'), 'NVDA');
});
