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

test('the phone brief names the alert nearest to firing, from live prices only', async () => {
  const { briefText } = await import('../server/notify.mjs');
  await sync({ watchlist: ['AAPL'], alerts: [{ id: 'n1', s: 'NVDA', op: '>', px: 210 }, { id: 'n2', s: 'TSLA', op: '<', px: 300 }, { id: 'n3', s: 'AMD', op: '>', px: 999 }] });
  const fake = { quotes: async () => ({ data: { AAPL: { s: 'AAPL', price: 100, pct: 0.2 }, NVDA: { s: 'NVDA', price: 200, pct: 1 }, TSLA: { s: 'TSLA', price: 310, pct: -1 }, AMD: { s: 'AMD', price: 150, pct: 0 } } }), news: async () => ({ data: [] }), calendar: async () => ({ data: [] }) };
  assert.match(await briefText(fake), /Nearest alert: TSLA below 300\.00, needs to go down 3\.2%/);
  const stale = { ...fake, quotes: async () => ({ ...(await fake.quotes()), stale: 1, fresh: ['NVDA', 'AAPL'] }) };
  assert.match(await briefText(stale), /Nearest alert: NVDA above 210\.00, needs to go up 5\.0%/, 'a saved price is not used');
});
