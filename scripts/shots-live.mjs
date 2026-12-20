// Takes README screenshots on live data. Needs Chrome and puppeteer-core (installed only in CI):
//   CHROME_PATH=/usr/bin/google-chrome node scripts/shots-live.mjs http://127.0.0.1:5173 docs/screenshots/live
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const [base = 'http://127.0.0.1:5173', out = 'docs/screenshots/live'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1600, height: 1000 },
});
const shots = [['map', '#v=map'], ['city', '#v=map&m=3d'], ['bursa', '#v=map&u=my'], ['bursa-city', '#v=map&u=my&m=3d'], ['curve', '#v=curve'], ['globe', '#v=globe']];
const log = [];
for (const [name, hash] of shots) {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('mb:tip', '1'); } catch { /* */ } });
  await page.goto(`${base}/${hash}`, { waitUntil: 'networkidle2', timeout: 90000 });
  await page.waitForFunction(() => { const t = document.querySelector('.live')?.textContent ?? ''; return t && !t.includes('DEMO'); }, { timeout: 60000 }).catch(() => log.push(`${name}: never went live`));
  await new Promise((r) => setTimeout(r, hash.includes('3d') || hash.includes('curve') || hash.includes('globe') ? 9000 : 3000));
  await page.screenshot({ path: `${out}/${name}.png` });
  log.push(`${name}: ${await page.evaluate(() => document.querySelector('.live')?.textContent)}`);
  await page.close();
}
fs.writeFileSync(`${out}/README.md`, `Screenshots taken on live data by the "Live screenshots" workflow on ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC.\nPrices are delayed and from free sources.\n`);
console.log(log.join('\n'));
await browser.close();
