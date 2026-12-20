import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sync, pushEnabled, _state } from '../server/notify.mjs';

test('push is off unless a channel is configured', () => {
  assert.equal(pushEnabled(), !!(process.env.NTFY_TOPIC || (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)));
});

test('sync keeps only valid symbols and alerts', async () => {
  await sync({ watchlist: ['NVDA', '1155.KL', '<script>', 42], alerts: [{ id: 'a', s: 'NVDA', op: '>', px: 200 }, { id: 'b', s: 'X', op: '!', px: 1 }, { id: 'c', s: 'BTC-USD', op: '<', px: Infinity }] });
  assert.deepEqual(_state().watchlist, ['NVDA', '1155.KL']);
  assert.deepEqual(_state().alerts.map((a) => a.id), ['a']);
});
