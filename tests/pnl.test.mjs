import { test } from 'node:test';
import assert from 'node:assert/strict';
import { portfolio, positionPnl, money, curOf } from '../src/lib/pnl.ts';

test('position P&L: today vs previous close, total vs cost', () => {
  const p = positionPnl({ qty: 10, cost: 100 }, { s: 'X', price: 120, prev: 110, pct: 9.09, spark: [] });
  assert.equal(p.day, 100); assert.equal(p.total, 200); assert.equal(p.value, 1200);
});

test('portfolio keeps currencies apart', () => {
  const q = { AAPL: { s: 'AAPL', price: 200, prev: 190, pct: 0, spark: [] }, '1155.KL': { s: '1155.KL', price: 10, prev: 9.8, pct: 0, spark: [], cur: 'MYR' } };
  const b = portfolio({ AAPL: { qty: 5, cost: 150 }, '1155.KL': { qty: 1000, cost: 9 }, GONE: { qty: 1, cost: 1 } }, q);
  assert.deepEqual(Object.keys(b).sort(), ['MYR', 'USD']);
  assert.equal(b.USD.total, 250); assert.ok(Math.abs(b.MYR.day - 200) < 1e-9);
  assert.equal(curOf('5347.KL'), 'MYR');
});

test('money formats sign and currency', () => {
  assert.equal(money(1234.5), '+$1,234.50');
  assert.equal(money(-45000, 'MYR'), '−RM45,000');
  assert.equal(money(-215.79, 'USD', true, true), '−$216');
});
