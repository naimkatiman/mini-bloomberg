import { test } from 'node:test';
import assert from 'node:assert/strict';
import { _internal } from '../server/sources.mjs';

const { parseRss, parseIcs, toQuote, tone } = _internal;

test('RSS items become headline, link and time only', () => {
  const xml = `<?xml version="1.0"?><rss><channel>
    <item><title>Stocks rally to record as chip makers surge</title><link>https://example.com/a</link><pubDate>Fri, 18 Dec 2026 15:00:00 GMT</pubDate></item>
    <item><title>Oil prices fall on weak demand</title><link>http://insecure.example.com/b</link></item>
  </channel></rss>`;
  const items = parseRss(xml, { src: 'Test' });
  assert.equal(items.length, 2);
  assert.equal(items[0].url, 'https://example.com/a');
  assert.equal(items[0].tone, 'pos');
  assert.equal(items[1].tone, 'neg');
  assert.equal(items[1].url, undefined, 'non-https links are dropped');
});

test('ICS releases are parsed with impact levels', () => {
  const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART;TZID=America/New_York:20270108T083000', 'SUMMARY:Employment Situation', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;TZID=America/New_York:20270114T083000', 'SUMMARY:Producer Price Index', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const ev = parseIcs(ics, 'bls.gov');
  assert.equal(ev.length, 2);
  assert.equal(ev[0].impact, 3);
  assert.match(ev[0].title, /Nonfarm payrolls/);
  assert.equal(new Date(ev[0].t).toISOString(), '2027-01-08T13:30:00.000Z');
  assert.equal(ev[1].impact, 2);
});

test('Yahoo quote rows map to percent change', () => {
  const q = toQuote({ symbol: 'AAPL', regularMarketPrice: 110, regularMarketPreviousClose: 100, marketCap: 3.2e12, shortName: 'Apple' });
  assert.equal(q.s, 'AAPL');
  assert.equal(Math.round(q.pct), 10);
  assert.equal(q.cap, 3200);
  assert.equal(toQuote({ symbol: 'X' }), null);
});

test('headline tone is neutral when mixed', () => {
  assert.equal(tone('Stocks rise then fall'), 'neu');
});

test('.env parsing: comments, quotes, export', async () => {
  const { parseEnv } = await import('../server/env.mjs');
  const e = parseEnv('# note\nNTFY_TOPIC=abc  # trailing\nexport BRIEF_AT="08:00"\nSEC_USER_AGENT=\'Jo jo@x.com\'\nbad line\n');
  assert.deepEqual(e, { NTFY_TOPIC: 'abc', BRIEF_AT: '08:00', SEC_USER_AGENT: 'Jo jo@x.com' });
});
