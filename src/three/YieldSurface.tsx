// US Treasury yield curve as a 3D surface: maturity across, time going back, yield up.
import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Line, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useStore } from '../store';
import { MATURITIES } from '../data/universe';
import { FONT } from './fonts';
import { setHover } from './hover';

const SHOW_TENOR = new Set(['3M', '1Y', '2Y', '5Y', '10Y', '30Y']);
const W = 34, DEPTH = 24, YS = 8; // world units per 1% of yield above the floor

const xOf = (years: number) => (Math.log(1 + years) / Math.log(31) - 0.5) * W;
const INV = new THREE.Color('#c23a55');
const LEVEL = ['#1e3a6e', '#2f6fae', '#3fa7a0', '#c9b458', '#e98b3a'].map((x) => new THREE.Color(x));
function levelColour(t: number, out: THREE.Color) {
  const x = Math.min(0.999, Math.max(0, t)) * (LEVEL.length - 1), i = Math.floor(x);
  return out.copy(LEVEL[i]).lerp(LEVEL[i + 1], x - i);
}

export function YieldSurface() {
  const yields = useStore((s) => s.yields);
  const reveal = useRef(0);
  const grp = useRef<THREE.Group>(null);

  const built = useMemo(() => {
    if (!yields) return null;
    const { dates, grid } = yields;
    const n = dates.length, m = MATURITIES.length;
    // Fill gaps (e.g. 2M before it was issued) from neighbours.
    const g = grid.map((row) => row.map((v, j) => v ?? row[j + 1] ?? row[j - 1] ?? 0) as number[]);
    const all = g.flat();
    const lo = Math.floor(Math.min(...all) * 2) / 2 - 0.25, hi = Math.max(...all);
    const pos = new Float32Array(n * m * 3), col = new Float32Array(n * m * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const k = (i * m + j) * 3;
      const z = (i / (n - 1) - 0.5) * DEPTH; // oldest at the back (negative z), today at the front
      pos[k] = xOf(MATURITIES[j].years); pos[k + 1] = (g[i][j] - lo) * YS; pos[k + 2] = z;
      // Colour by age (slate = older, steel blue = recent); rows where 2s10s is inverted turn red.
      // Colour by yield level (cool = low, warm = high); history slightly dimmer than recent days.
      levelColour((g[i][j] - lo) / (hi - lo || 1), c);
      c.multiplyScalar(0.6 + 0.4 * (i / (n - 1)));
      if ((g[i][9] ?? 0) < (g[i][5] ?? 0)) c.lerp(INV, 0.6);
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
    const curveAt = (i: number) => MATURITIES.map((mt, j) => new THREE.Vector3(xOf(mt.years), (g[i][j] - lo) * YS + 0.05, (i / (n - 1) - 0.5) * DEPTH));
    const ticks: number[] = [];
    for (let y = Math.ceil(lo * 2) / 2; y <= hi + 0.01; y += 0.5) ticks.push(+y.toFixed(2));
    const ribs: THREE.Vector3[][] = [];
    for (let i = n - 1; i >= 0; i -= 5) ribs.push(curveAt(i).map((v) => v.clone().setY(v.y - 0.03)));
    for (let j = 0; j < m; j++) ribs.push(g.map((row, i) => new THREE.Vector3(xOf(MATURITIES[j].years), (row[j] - lo) * YS + 0.02, (i / (n - 1) - 0.5) * DEPTH)));
    return { geo, g, lo, hi, n, ribs, today: curveAt(n - 1), month: curveAt(Math.max(0, n - 22)), quarter: curveAt(0), ticks, dates };
  }, [yields]);

  useFrame((_, dt) => {
    reveal.current = Math.min(1, reveal.current + dt * 0.9);
    if (grp.current) grp.current.scale.y = THREE.MathUtils.smootherstep(reveal.current, 0, 1);
  });

  if (!built) return null;
  const { geo, g, lo, n, ribs, today, month, quarter, ticks, dates } = built;

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const p = e.point;
    const i = Math.round(((p.z / DEPTH) + 0.5) * (n - 1));
    let j = 0, best = Infinity;
    MATURITIES.forEach((mt, k) => { const d = Math.abs(xOf(mt.years) - p.x); if (d < best) { best = d; j = k; } });
    const row = g[Math.min(n - 1, Math.max(0, i))];
    setHover({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, title: `${MATURITIES[j].label} Treasury`, lines: [['Date', dates[Math.min(n - 1, Math.max(0, i))]], ['Yield', `${row[j].toFixed(3)}%`], ['2s10s', `${((row[9] - row[5]) * 100).toFixed(0)} bp`]] });
  };

  return (
    <group position={[0, 0, 2]}>
      <group ref={grp}>
        <mesh geometry={geo} onPointerMove={onMove} onPointerOut={() => setHover(null)}>
          <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.5} metalness={0.15} transparent opacity={0.95} emissive="#05070c" />
        </mesh>
        {ribs.map((pts, k) => <Line key={k} points={pts} color="#0b0d12" lineWidth={1} transparent opacity={0.55} />)}
        <Line points={quarter} color="#5b6478" lineWidth={1.5} dashed dashSize={0.5} gapSize={0.3} />
        <Tube pts={month} r={0.09} color="#eef2f8" />
        <Tube pts={today} r={0.16} color="#ffb547" />
        {today.map((p, j) => (
          <mesh key={j} position={p}>
            <sphereGeometry args={[0.16, 16, 16]} />
            <meshBasicMaterial color="#ffd08a" toneMapped={false} />
          </mesh>
        ))}
      </group>
      {/* Axes */}
      {MATURITIES.filter((mt) => SHOW_TENOR.has(mt.k)).map((mt) => (
        <Text key={mt.k} font={FONT} position={[xOf(mt.years), 0.02, DEPTH / 2 + 1.1]} rotation-x={-Math.PI / 3} fontSize={0.8} color="#8a93a6" anchorX="center">
          {mt.label}
        </Text>
      ))}
      {dates.map((d, i) => ({ d, i })).filter(({ i }) => i % 21 === 0 && i < n - 10).map(({ d, i }) => (
        <Text key={d} font={FONT} position={[W / 2 + 1.2, 0.02, (i / (n - 1) - 0.5) * DEPTH]} rotation-x={-Math.PI / 3} fontSize={0.8} color="#a3abbb" anchorX="left" anchorY="middle">
          {new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
        </Text>
      ))}
      {ticks.map((y) => (
        <group key={y} position={[-W / 2 - 0.6, (y - lo) * YS, -DEPTH / 2]}>
          <Text font={FONT} fontSize={0.8} color="#8a93a6" anchorX="right">{`${y.toFixed(1)}%`}</Text>
          <Line points={[[0.3, 0, 0], [W + 0.6, 0, 0]]} color="#232836" lineWidth={1} />
        </group>
      ))}
      <Text font={FONT} position={[today[today.length - 1].x - 0.4, today[today.length - 1].y + 0.9, today[today.length - 1].z]} fontSize={1.05} color="#ffb547" anchorX="right" anchorY="bottom" outlineWidth={0.05} outlineColor="#06070a">TODAY</Text>
      <Text font={FONT} position={[month[0].x - 0.6, month[0].y + 0.4, month[0].z]} fontSize={0.85} color="#eef2f8" anchorX="right" anchorY="middle" outlineWidth={0.05} outlineColor="#06070a">1M AGO</Text>
      <Text font={FONT} position={[W / 2 + 1, 0.02, -DEPTH / 2]} rotation-x={-Math.PI / 2} fontSize={0.75} color="#5b6478" anchorX="left">{dates[0]}</Text>
    </group>
  );
}

function Tube({ pts, r, color }: { pts: THREE.Vector3[]; r: number; color: string }) {
  const geo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => p.clone().setY(p.y + r))), 96, r, 8, false), [pts, r]);
  return <mesh geometry={geo} renderOrder={10}><meshBasicMaterial color={color} toneMapped={false} depthTest={false} transparent opacity={0.95} /></mesh>;
}
