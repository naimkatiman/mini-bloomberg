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

test('in-app phone setup makes a random topic and saves it', async () => {
  const { mkdtemp, readFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { initNotify, setupPush } = await import('../server/notify.mjs');
  const saved = { t: process.env.NTFY_TOPIC, b: process.env.BRIEF_AT };
  delete process.env.NTFY_TOPIC;
  const dir = await mkdtemp(join(tmpdir(), 'mb-'));
  await initNotify(dir);
  const r = await setupPush({ brief: '07:30' });
  assert.match(r.ntfy.topic, /^mb-[\w-]{16}$/);
  assert.equal(r.brief, '07:30');
  assert.deepEqual(r.push, ['ntfy']);
  assert.match(await readFile(join(dir, '.env'), 'utf8'), new RegExp(`NTFY_TOPIC=${r.ntfy.topic}`));
  if (saved.t === undefined) delete process.env.NTFY_TOPIC; else process.env.NTFY_TOPIC = saved.t;
  if (saved.b === undefined) delete process.env.BRIEF_AT; else process.env.BRIEF_AT = saved.b;
});
