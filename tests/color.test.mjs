// The map prints white text on its fills, so every fill must stay dark enough to read it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PALETTES, moveCss } from '../src/lib/color.ts';

const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('white text on every map fill is at least 4.5:1, in both palettes', () => {
  for (const cb of [false, true]) for (let p = -12; p <= 12; p += 0.05) {
    const c = contrast('#ffffff', moveCss(p, cb));
    assert.ok(c >= 4.5, `${p.toFixed(2)}% ${cb ? 'colour-blind' : 'classic'}: ${c.toFixed(2)}`);
  }
});

test('gain and loss text reads on the panels at 4.5:1 or better', () => {
  for (const p of Object.values(PALETTES)) for (const c of [p.up, p.down]) assert.ok(contrast(c, '#1b1f25') >= 4.5, c);
});
