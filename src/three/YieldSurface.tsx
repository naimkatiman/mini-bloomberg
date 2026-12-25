// US Treasury yield curve as a 3D surface: maturity across, time going back, yield up.
import { useMemo } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { Billboard, Line, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useStore } from '../store';
import { MATURITIES } from '../data/universe';
import { FONT } from './fonts';
import { setHover } from './hover';

const SHOW_TENOR = new Set(['3M', '1Y', '2Y', '5Y', '10Y', '30Y']);
const W = 34, DEPTH = 24, YS = 8, TOP = 13; // YS: world units per 1% of yield above the floor; TOP: the tallest surface that still fits the frame

const xOf = (years: number) => (Math.log(1 + years) / Math.log(31) - 0.5) * W;
const INV = new THREE.Color('#b8434f');
// One ramp, dark to light, the same stops as the legend under the view.
const LEVEL = ['#22344e', '#3f6288', '#7797b8', '#b4c5d6'].map((x) => new THREE.Color(x));
function levelColour(t: number, out: THREE.Color) {
  const x = Math.min(0.999, Math.max(0, t)) * (LEVEL.length - 1), i = Math.floor(x);
  return out.copy(LEVEL[i]).lerp(LEVEL[i + 1], x - i);
}

export function YieldSurface() {
  const yields = useStore((s) => s.yields);

  const built = useMemo(() => {
    if (!yields) return null;
    const { dates, grid } = yields;
    const n = dates.length, m = MATURITIES.length;
    // Fill gaps (e.g. 2M before it was issued) from neighbours.
    const g = grid.map((row) => row.map((v, j) => v ?? row[j + 1] ?? row[j - 1] ?? 0) as number[]);
    const all = g.flat();
    const min = Math.min(...all), lo = Math.floor(min * 2) / 2 - 0.25, hi = Math.max(...all);
    const ys = Math.min(YS, TOP / (hi - lo)); // a quarter with big moves is drawn flatter instead of running off the top
    const pos = new Float32Array(n * m * 3), col = new Float32Array(n * m * 3);
    const c = new THREE.Color();
    const zOf = (i: number) => (i / (n - 1) - 0.5) * DEPTH; // oldest at the back, today at the front
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const k = (i * m + j) * 3;
      pos[k] = xOf(MATURITIES[j].years); pos[k + 1] = (g[i][j] - lo) * ys; pos[k + 2] = zOf(i);
      levelColour((g[i][j] - min) / (hi - min || 1), c); // colour is yield level and nothing else ...
      if ((g[i][9] ?? 0) < (g[i][5] ?? 0)) c.lerp(INV, 0.6); // ... except on days when 2s10s is inverted
      col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
    }
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) {
      const a = i * m + j, b = a + 1, d = a + m, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const curveAt = (i: number) => MATURITIES.map((mt, j) => new THREE.Vector3(xOf(mt.years), (g[i][j] - lo) * ys + 0.05, zOf(i)));
    const ticks: number[] = [];
    for (let y = Math.ceil(lo * 2) / 2; y <= hi + 0.01; y += 0.5) ticks.push(+y.toFixed(2));
    const ribs: THREE.Vector3[][] = [];
    for (let i = n - 1; i >= 0; i -= 5) ribs.push(curveAt(i).map((v) => v.clone().setY(v.y - 0.02)));
    for (let j = 0; j < m; j++) ribs.push(g.map((row, i) => new THREE.Vector3(xOf(MATURITIES[j].years), (row[j] - lo) * ys + 0.03, zOf(i))));
    return { ys, geo, g, lo, n, ribs, zOf, today: curveAt(n - 1), month: curveAt(Math.max(0, n - 22)), ticks, dates };
  }, [yields]);

  if (!built) return null;
  const { ys, geo, g, lo, n, ribs, zOf, today, month, ticks, dates } = built;

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const p = e.object.worldToLocal(e.point.clone());
    const i = Math.min(n - 1, Math.max(0, Math.round((p.z / DEPTH + 0.5) * (n - 1))));
    let j = 0, best = Infinity;
    MATURITIES.forEach((mt, k) => { const d = Math.abs(xOf(mt.years) - p.x); if (d < best) { best = d; j = k; } });
    const row = g[i];
    setHover({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, title: `${MATURITIES[j].label} Treasury`, lines: [['Date', dates[i]], ['Yield', `${row[j].toFixed(3)}%`], ['2s10s', `${((row[9] - row[5]) * 100).toFixed(0)} bp`]] });
  };
  const label = { font: FONT, fontSize: 1.05, color: '#c9ced6' } as const;
  const X0 = -W / 2, X1 = W / 2, Z0 = -DEPTH / 2, Z1 = DEPTH / 2;
  const day = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  return (
    <group position={[0, 0, 2]}>
      <mesh geometry={geo} onPointerMove={onMove} onPointerOut={() => setHover(null)}>
        <meshLambertMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
      </mesh>
      {ribs.map((pts, k) => <Line key={k} points={pts} color="#0a0b0d" lineWidth={1} transparent opacity={0.45} />)}
      <Line points={month} color="#fff" lineWidth={2} dashed dashSize={0.7} gapSize={0.4} />
      <Line points={today} color="#ffb02e" lineWidth={3} />
      {/* Floor box and axes */}
      <Line points={[[X0, 0, Z0], [X1, 0, Z0], [X1, 0, Z1], [X0, 0, Z1], [X0, 0, Z0]]} color="#3a414b" lineWidth={1} />
      {MATURITIES.filter((mt) => SHOW_TENOR.has(mt.k)).map((mt) => (
        <group key={mt.k} position={[xOf(mt.years), 0, Z1]}>
          <Line points={[[0, 0, 0], [0, 0, 0.6]]} color="#7c8490" lineWidth={1} />
          <Billboard position={[0, -0.3, 1.5]}><Text {...label}>{mt.label}</Text></Billboard>
        </group>
      ))}
      {/* The first two days stand behind the surface, where their labels would be half hidden. */}
      {dates.map((d, i) => ({ d, i })).filter(({ i }) => i > 21 && i % 21 === 0 && i < n - 10).map(({ d, i }) => (
        <group key={d} position={[X1, 0, zOf(i)]}>
          <Line points={[[0, 0, 0], [0.6, 0, 0]]} color="#7c8490" lineWidth={1} />
          <Billboard position={[1, 0, 0]}><Text {...label} anchorX="left">{day(d)}</Text></Billboard>
        </group>
      ))}
      {ticks.map((y) => (
        <group key={y} position={[X0, (y - lo) * ys, Z0]}>
          <Line points={[[0, 0, 0], [W, 0, 0]]} color="#2a2f37" lineWidth={1} />
          <Line points={[[0, 0, 0], [0, 0, DEPTH]]} color="#2a2f37" lineWidth={1} />
          <Billboard position={[-0.6, 0, 0]}><Text {...label} anchorX="right">{`${y.toFixed(1)}%`}</Text></Billboard>
        </group>
      ))}
      <Billboard position={[today[today.length - 1].x + 0.6, today[today.length - 1].y, Z1]}><Text {...label} color="#ffb02e" anchorX="left">Today</Text></Billboard>
      <Billboard position={[month[0].x - 0.5, month[0].y + 0.2, month[0].z]}><Text {...label} color="#fff" anchorX="right">1M ago</Text></Billboard>
    </group>
  );
}
