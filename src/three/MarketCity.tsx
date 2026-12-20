// The 3D market map: every sector is a district, every stock a tower.
// Footprint = market cap, height = size of today's move, rising for gains and sinking below the glass for losses.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useStore } from '../store';
import { UNIVERSES, disp, type Stock } from '../data/universe';
import { sectorPct } from '../lib/universe';
import { squarify } from '../lib/treemap';
import { moveCss } from '../lib/color';
import { FONT } from './fonts';
import { setHover } from './hover';

const GAP = 0.16, SECTOR_PAD = 0.55;
const H_PER_PCT = 0.85, H_MIN = 0.12, H_MAX = 5.2;

export type Tile = { st: Stock; x: number; z: number; w: number; d: number };

export function useLayout(portrait = false) {
  const quotes = useStore((s) => s.quotes);
  const uid = useStore((s) => s.universe);
  const { sectors: SECTORS, stocks: STOCKS } = UNIVERSES[uid];
  const [W, D] = portrait ? [26, 40] : [44, 26];
  // Re-layout only when the set of caps changes meaningfully (live caps arrive once).
  const capKey = uid + STOCKS.map((s) => Math.round(Math.log(quotes[s.s]?.cap ?? s.cap) * 4)).join(',');
  return useMemo(() => {
    const capOf = (s: Stock) => quotes[s.s]?.cap ?? s.cap;
    const secs = SECTORS.map((sec) => ({ sec, stocks: STOCKS.filter((s) => s.sec === sec.id) }));
    const outer = squarify(secs, (g) => g.stocks.reduce((a, s) => a + Math.sqrt(capOf(s)) * 10, 0), { x: -W / 2, y: -D / 2, w: W, h: D });
    const tiles: Tile[] = [];
    const districts = outer.map((o) => {
      const inner = squarify(o.item.stocks, (s) => Math.sqrt(capOf(s)) * 10, { x: o.x + SECTOR_PAD / 2, y: o.y + SECTOR_PAD / 2 + 0.9, w: o.w - SECTOR_PAD, h: o.h - SECTOR_PAD - 0.9 });
      for (const r of inner) tiles.push({ st: r.item, x: r.x + r.w / 2, z: r.y + r.h / 2, w: Math.max(0.05, r.w - GAP), d: Math.max(0.05, r.h - GAP) });
      return { sec: o.item.sec, x: o.x, z: o.y, w: o.w, d: o.h };
    });
    return { tiles, districts };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capKey, portrait]);
}

// Let each tower glow in its own colour so hues stay true under the lights (and big movers bloom).
const glowByColour = (sh: { fragmentShader: string }) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\n  totalEmissiveRadiance += vColor * 0.55;\n#endif');
};
const tmpM = new THREE.Matrix4(), tmpC = new THREE.Color(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();

export function MarketCity({ onFocus }: { onFocus: (x: number, z: number, h: number) => void }) {
  const uid = useStore((s) => s.universe);
  const portrait = useThree((s) => s.size.width / s.size.height < 0.95);
  const { tiles, districts } = useLayout(portrait);
  const quotes = useStore((s) => s.quotes);
  const symbol = useStore((s) => s.symbol);
  const highlight = useStore((s) => s.highlight);
  const cb = useStore((s) => s.colorblind);
  const setSymbol = useStore((s) => s.setSymbol);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const heights = useRef<Float32Array>(new Float32Array(tiles.length));
  const targets = useRef<Float32Array>(new Float32Array(tiles.length));
  const [hoverIdx, setHoverIdx] = useState(-1);
  const geom = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 2, 0.06), []);
  const cage = useRef<THREE.LineSegments>(null);
  const cageGeo = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), []);
  const selIdx = tiles.findIndex((t) => t.st.s === symbol);

  useEffect(() => {
    if (heights.current.length !== tiles.length) { heights.current = new Float32Array(tiles.length); targets.current = new Float32Array(tiles.length); }
  }, [tiles.length]);

  const rank = useMemo(() => {
    const sorted = tiles.map((t, i) => ({ i, p: quotes[t.st.s]?.pct ?? 0 })).sort((a, b) => b.p - a.p);
    const r = new Map<number, number>();
    sorted.forEach((x, k) => r.set(x.i, k));
    return r;
  }, [tiles, quotes]);

  // Colours + target heights whenever data or filters change.
  useEffect(() => {
    const m = mesh.current; if (!m) return;
    tiles.forEach((t, i) => {
      const p = quotes[t.st.s]?.pct ?? 0;
      targets.current[i] = Math.sign(p || 0.0001) * Math.min(H_MAX, H_MIN + Math.abs(p) * H_PER_PCT);
      tmpC.set(moveCss(p, cb, 3));
      const dim =
        highlight.kind === 'sector' ? t.st.sec !== highlight.id
        : highlight.kind === 'gainers' ? (rank.get(i) ?? 0) >= 12
        : highlight.kind === 'losers' ? (rank.get(i) ?? 0) < tiles.length - 12
        : false;
      if (dim) tmpC.multiplyScalar(0.18);
      if (i === hoverIdx) tmpC.multiplyScalar(1.45);
      m.setColorAt(i, tmpC);
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [tiles, quotes, cb, highlight, symbol, hoverIdx, rank]);

  useFrame((_, dt) => {
    const m = mesh.current; if (!m) return;
    const k = 1 - Math.exp(-dt * 4);
    let dirty = false;
    tiles.forEach((t, i) => {
      const h0 = heights.current[i], h1 = h0 + (targets.current[i] - h0) * k;
      if (Math.abs(h1 - h0) > 1e-4 || m.count === 0) dirty = true;
      heights.current[i] = h1;
      const h = Math.max(0.04, Math.abs(h1));
      tmpP.set(t.x, (Math.sign(h1) * h) / 2, t.z);
      tmpS.set(t.w, h, t.d);
      tmpM.compose(tmpP, tmpQ, tmpS);
      m.setMatrixAt(i, tmpM);
    });
    if (dirty) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
    const c = cage.current, t = tiles[selIdx];
    if (c) {
      c.visible = !!t;
      if (t) {
        const h1 = heights.current[selIdx], h = Math.max(0.04, Math.abs(h1)) + 0.12;
        c.position.set(t.x, (Math.sign(h1) * (h - 0.12)) / 2, t.z);
        c.scale.set(t.w + 0.14, h, t.d + 0.14);
        (c.material as THREE.LineBasicMaterial).opacity = 0.65 + 0.35 * Math.sin(performance.now() / 260);
      }
    }
  });

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const i = e.instanceId ?? -1;
    if (i !== hoverIdx) setHoverIdx(i);
    const t = tiles[i];
    if (t) setHover({ sym: t.st.s, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
    document.body.style.cursor = 'pointer';
  };
  const onOut = () => { setHoverIdx(-1); setHover(null); document.body.style.cursor = ''; };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const t = tiles[e.instanceId ?? -1]; if (!t) return;
    setSymbol(t.st.s);
    onFocus(t.x, t.z, Math.abs(targets.current[e.instanceId!]));
  };

  // Labels: only on tiles big enough to read.
  const labels = tiles.map((t, i) => ({ t, i })).filter(({ t }) => Math.min(t.w / (disp(t.st.s).length * 0.62 + 0.6), t.d / 2.3) > 0.46);

  return (
    <group>
      <instancedMesh ref={mesh} args={[geom, undefined, tiles.length]} key={tiles.length} onPointerMove={onMove} onPointerOut={onOut} onClick={onClick} castShadow>
        <meshStandardMaterial roughness={0.42} metalness={0.1} toneMapped={false} onBeforeCompile={glowByColour} />
      </instancedMesh>
      <lineSegments ref={cage} geometry={cageGeo} renderOrder={30}>
        <lineBasicMaterial color="#ffc46b" transparent depthTest={false} toneMapped={false} />
      </lineSegments>
      {districts.map((d) => (
        <group key={d.sec.id}>
          <mesh position={[d.x + d.w / 2, -0.015, d.z + d.d / 2]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[d.w - 0.12, d.d - 0.12]} />
            <meshBasicMaterial color={highlight.kind === 'sector' && highlight.id === d.sec.id ? '#3a2a12' : '#11141b'} transparent opacity={0.85} />
          </mesh>
          <mesh position={[d.x + d.w / 2, 0.03, d.z + 0.5]} rotation-x={-Math.PI / 2} renderOrder={19}>
            <planeGeometry args={[d.w - 0.16, 0.82]} />
            <meshBasicMaterial color="#0b0e15" transparent opacity={0.92} depthTest={false} />
          </mesh>
          <Text font={FONT} position={[d.x + 0.35, 0.05, d.z + 0.5]} rotation-x={-Math.PI / 2} fontSize={Math.min(0.66, d.w / (d.sec.name.length * 0.95 + 8))} color="#ffb547" anchorX="left" anchorY="middle" letterSpacing={0.04} renderOrder={20} material-depthTest={false} outlineWidth={0.04} outlineColor="#06070a">
            {d.sec.name.toUpperCase()}
          </Text>
          <Text font={FONT} position={[d.x + d.w - 0.3, 0.05, d.z + 0.5]} rotation-x={-Math.PI / 2} fontSize={Math.min(0.6, d.w / (d.sec.name.length * 0.95 + 8))} color={sectorPct(d.sec, UNIVERSES[uid].stocks, quotes) >= 0 ? (cb ? '#3d9bff' : '#20d39a') : cb ? '#ff9a2e' : '#ff4d6a'} anchorX="right" anchorY="middle" renderOrder={20} material-depthTest={false} outlineWidth={0.04} outlineColor="#06070a">
            {fmtPct(sectorPct(d.sec, UNIVERSES[uid].stocks, quotes))}
          </Text>
        </group>
      ))}
      {labels.map(({ t, i }) => (
        <TileLabel key={t.st.s} t={t} idx={i} heights={heights} pct={quotes[t.st.s]?.pct ?? 0} />
      ))}
    </group>
  );
}

const fmtPct = (p: number) => `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(2)}%`;

function TileLabel({ t, idx, heights, pct }: { t: Tile; idx: number; heights: React.MutableRefObject<Float32Array>; pct: number }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    const h = heights.current[idx] ?? 0;
    if (g.current) g.current.position.y = (h > 0 ? h : 0) + 0.03;
  });
  const size = Math.min(t.w / (disp(t.st.s).length * 0.62 + 0.6), t.d / 2.3, 1.15);
  return (
    <group ref={g} position={[t.x, 0, t.z]}>
      <Text font={FONT} rotation-x={-Math.PI / 2} fontSize={size} color="#f4f6fb" anchorX="center" anchorY="middle" position={[0, 0, size > 0.55 ? -size * 0.3 : 0]} outlineWidth={size * 0.04} outlineColor="#0b0d12" fillOpacity={0.95}>
        {disp(t.st.s)}
      </Text>
      {size > 0.55 && <Text font={FONT} rotation-x={-Math.PI / 2} fontSize={size * 0.52} color="#e7ebf3" anchorX="center" anchorY="middle" position={[0, 0, size * 0.55]} fillOpacity={0.8}>
        {fmtPct(pct)}
      </Text>}
    </group>
  );
}
