// Screenshots of everyday moments on live data, for a blind reviewer. Not committed: uploaded as a workflow artifact.
//   CHROME_PATH=/usr/bin/google-chrome node scripts/shots-review.mjs http://127.0.0.1:5173 review
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const [base = 'http://127.0.0.1:5173', out = 'review'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// A returning user: a watchlist with Bursa and US names, two holdings, three alerts, last visit 18 hours ago at yesterday's closes.
const WL = ['NVDA', 'AAPL', 'TSLA', '1155.KL', '5347.KL', 'BTC-USD', 'GC=F'];
const q = await (await fetch(`${base}/api/quotes?symbols=${WL.join(',')}`)).json().catch(() => ({ data: {} }));
const PX = Object.fromEntries(WL.map((s) => [s, q.data?.[s]?.prev ?? q.data?.[s]?.price]).filter(([, v]) => v));
const setup = (px) => {
  localStorage.setItem('mb:tip', '1');
  localStorage.setItem('mb:watchlist', JSON.stringify(['NVDA', 'AAPL', 'TSLA', '1155.KL', '5347.KL', 'BTC-USD', 'GC=F']));
  localStorage.setItem('mb:holdings', JSON.stringify({ NVDA: { qty: 20, cost: 120 }, '1155.KL': { qty: 2000, cost: 9.2 } }));
  localStorage.setItem('mb:alerts', JSON.stringify([{ id: 'r1', s: 'NVDA', op: '>', px: 200, created: 1 }, { id: 'r2', s: '1155.KL', op: '<', px: 9.5, created: 1 }, { id: 'r3', s: 'BTC-USD', op: '<', px: 40000, created: 1 }]));
  localStorage.setItem('mb:seen', JSON.stringify({ t: Date.now() - 18 * 3600_000, px, live: true }));
};
const live = (p) => p.waitForFunction(() => { const t = document.querySelector('.live')?.textContent ?? ''; return t && !t.includes('DEMO'); }, { timeout: 60000 }).catch(() => {});
const log = [];
async function shot(name, { w = 1440, h = 900, hash = '#v=map', act } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(setup, PX);
  await page.goto(`${base}/${hash}`, { waitUntil: 'networkidle2', timeout: 90000 });
  await live(page);
  await new Promise((r) => setTimeout(r, 4000));
  if (act) await act(page);
  await page.screenshot({ path: `${out}/${name}.png` });
  log.push(`${name}: ${await page.evaluate(() => document.querySelector('.live')?.textContent)}`);
  await page.close();
}
const type = async (p, text) => { await p.keyboard.press('/'); await new Promise((r) => setTimeout(r, 400)); await p.keyboard.type(text, { delay: 30 }); await new Promise((r) => setTimeout(r, 600)); await p.keyboard.press('Enter'); await new Promise((r) => setTimeout(r, 2500)); };
await shot('1-morning-open-desktop');
await shot('2-morning-open-phone', { w: 390, h: 844 });
await shot('3-alerts', { act: (p) => type(p, 'alerts') });
// Point at the biggest marked move on the chart, if any.
await shot('4-chart-big-day', { act: async (p) => {
  await p.evaluate(() => document.querySelector('.brief footer button')?.click());
  const box = await p.evaluate(() => { const r = document.querySelector('.chart-box')?.getBoundingClientRect(); return r && { x: r.x, y: r.y, w: r.width, h: r.height }; });
  if (box) for (let x = box.x + box.w * 0.15; x < box.x + box.w * 0.85; x += 6) { await p.mouse.move(x, box.y + box.h * 0.5); if (await p.$('.bigday')) break; }
  await new Promise((r) => setTimeout(r, 2500));
} });
await shot('5-bursa', { hash: '#v=map&u=my', act: (p) => p.evaluate(() => document.querySelector('.brief footer button')?.click()) });
await shot('6-holding-symbol', { hash: '#v=map&s=1155.KL&u=my', act: (p) => p.evaluate(() => document.querySelector('.brief footer button')?.click()) });
await shot('7-phone-symbol', { w: 390, h: 844, hash: '#v=map&s=NVDA', act: (p) => p.evaluate(() => { document.querySelector('.brief footer button')?.click(); window.scrollTo(0, 900); }) });
fs.writeFileSync(`${out}/LOG.txt`, log.join('\n') + '\n');
console.log(log.join('\n'));
await browser.close();
