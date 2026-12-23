// The market map: areas keep their meaning, a folded tile's move is a true one, and the 3D view stays readable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STRETCH, squarifyWide } from '../src/lib/treemap.ts';
import { groupPct } from '../src/lib/map-text.ts';
import { HALF, LIMITS, MARGIN, dragSpeed, keepOnMap, mapHome, mapShot, mapSize, mapTour, rad } from '../src/three/camera.ts';

test('laying tiles out wider never changes their areas', () => {
  const items = [90, 40, 22, 9, 4, 1], total = 166, box = { x: 10, y: 5, w: 120, h: 70 };
  for (const k of STRETCH) {
    const out = squarifyWide(items, (v) => v, box, k);
    assert.equal(out.length, items.length);
    for (const r of out) {
      assert.ok(Math.abs(r.w * r.h - (r.item / total) * box.w * box.h) < 1e-6);
      assert.ok(r.x >= box.x - 1e-6 && r.y >= box.y - 1e-6 && r.x + r.w <= box.x + box.w + 1e-6 && r.y + r.h <= box.y + box.h + 1e-6);
    }
  }
});

test('a folded tile shows the cap-weighted move, or none when a figure is missing', () => {
  const stocks = [{ s: 'A', cap: 1 }, { s: 'B', cap: 1 }];
  assert.equal(groupPct(stocks, { A: { pct: 2, cap: 300, live: true }, B: { pct: -2, cap: 100, live: true } }), 1);
  assert.equal(groupPct(stocks, { A: { pct: 2, cap: 300, live: true } }), null);
  assert.equal(groupPct(stocks, { A: { pct: 2, cap: 300, live: true }, B: { pct: -2, live: true } }), null); // no real cap: not guessed
});

const pose = ([x, y, z, tx, ty, tz]) => ({ turn: Math.atan2(x - tx, z - tz), tilt: Math.atan2(Math.hypot(x - tx, z - tz), y - ty) });

test('the 3D map cannot be turned until its names are hard to read', () => {
  const { turn, tilt } = LIMITS.map;
  assert.ok(turn[0] >= rad(-40) && turn[1] <= rad(40) && tilt[1] <= rad(45));
  for (const aspect of [0.7, 0.85, 1.6, 2.1]) {
    for (const s of [mapHome(aspect), ...mapTour(aspect)]) {
      const p = pose(s);
      assert.ok(p.turn >= turn[0] && p.turn <= turn[1] && p.tilt >= tilt[0] && p.tilt <= tilt[1], JSON.stringify(p));
    }
    // The controls turn a full circle per frame height at speed 1: across the whole frame this is 80 degrees.
    assert.ok(Math.abs(dragSpeed('map', aspect).turn * aspect * 360 - 80) < 1e-9);
  }
});

test('a closer look keeps the map in the whole frame, whatever the turn', () => {
  for (const aspect of [0.85, 2]) {
    const { W, D } = mapSize(aspect), distance = 34, tilt = rad(34), h = distance * HALF, w = h * aspect, d = h / Math.cos(tilt);
    for (const deg of [-35, -15, 0, 15, 35]) for (const [x, z] of [[-W / 2, -D / 2], [W / 2, D / 2], [0, 0]]) {
      const at = keepOnMap(x, z, rad(deg), tilt, distance, aspect), c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
      // the middles of the four edges of the frame all lie on the map or its narrow margin
      for (const [a, b] of [[w, 0], [-w, 0], [0, d], [0, -d]]) {
        const px = at.x + a * c + b * s, pz = at.z - a * s + b * c;
        assert.ok(Math.abs(px) <= W / 2 + MARGIN + 0.01 && Math.abs(pz) <= D / 2 + MARGIN + 0.01, `${aspect} ${deg} ${px} ${pz}`);
      }
      assert.deepEqual(mapShot(x, z, rad(deg), tilt, distance, aspect).slice(3), [at.x, 0, at.z]);
    }
  }
});
