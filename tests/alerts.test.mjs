import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pendingAlerts, moveText, toGo } from '../src/lib/alerts.ts';

test('distance to each alert, nearest first, fired and unpriced ones handled', () => {
  const al = [
    { id: 'a', s: 'NVDA', op: '>', px: 210, created: 0 },
    { id: 'b', s: 'TSLA', op: '<', px: 300, created: 0 },
    { id: 'c', s: 'XXX', op: '>', px: 1, created: 0 },
    { id: 'd', s: 'AMD', op: '>', px: 160, created: 0, fired: 1 },
  ];
  const q = { NVDA: { s: 'NVDA', price: 200, live: true }, TSLA: { s: 'TSLA', price: 310, live: true, saved: true }, AMD: { s: 'AMD', price: 150 } };
  const p = pendingAlerts(al, q);
  assert.deepEqual(p.map((x) => x.a.id), ['b', 'a', 'c']);
  assert.equal(p[0].real, false, 'a saved price is flagged');
  assert.equal(p[1].real, true);
  assert.equal(moveText(toGo(al[0], 200)), 'up 5.0%');
  assert.equal(moveText(toGo(al[1], 310)), 'down 3.2%');
  assert.equal(moveText(toGo(al[0], 210)), 'at the level now');
});
