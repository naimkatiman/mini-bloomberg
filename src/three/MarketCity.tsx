// The 3D market map: every sector is a district, every stock a column.
// Footprint = market cap, height = today's move on one linear scale. Gains rise from the floor, losses are
// wells sunk into it. Top faces keep the exact legend colour: the light is white and adds up to 1 from above.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Billboard, Line, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useStore } from '../store';
import { UNIVERSES, disp, type Stock } from '../data/universe';
import { sectorPct } from '../lib/universe';
import { squarify } from '../lib/treemap';
import { moveCss, signCss } from '../lib/color';
import { sectorText } from '../lib/map-text';
import { FONT } from './fonts';
import { setHover } from './hover';
import { REDUCED } from './motion';

const GAP = 0.14, SECTOR_PAD = 0.5, HEAD = 1.35;
const H_PER_PCT = 0.6, PCT_MAX = 6; // world units per 1%, and where the height stops growing
const FLOOR = '#14171b';

type Tile = { st: Stock; x: number; z: number; w: number; d: number };
type District = { sec: (typeof UNIVERSES)['us']['sectors'][number]; x: number; z: number; w: number; d: number };

function useLayout(portrait = false) {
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
    const tiles: Tile[] = [], cells: { x: number; y: number; w: number; h: number }[] = [];
    const districts: District[] = outer.map((o) => {
      const inner = squarify(o.item.stocks, (s) => Math.sqrt(capOf(s)) * 10, { x: o.x + SECTOR_PAD / 2, y: o.y + SECTOR_PAD / 2 + HEAD, w: o.w - SECTOR_PAD, h: o.h - SECTOR_PAD - HEAD });
      for (const r of inner) { cells.push(r); tiles.push({ st: r.item, x: r.x + r.w / 2, z: r.y + r.h / 2, w: Math.max(0.05, r.w - GAP), d: Math.max(0.05, r.h - GAP) }); }
      return { sec: o.item.sec, x: o.x, z: o.y, w: o.w, d: o.h };
    });
    return { tiles, districts, floor: floorWithWells(tiles, cells, districts, W, D), W, D };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capKey, portrait]);
}

/** The floor at zero, with an opening under every tile, so a loss can be seen going down. */
function floorWithWells(tiles: Tile[], cells: { x: number; y: number; w: number; h: number }[], districts: District[], W: number, D: number) {
  const pos: number[] = [];
  const rect = (x0: number, z0: number, x1: number, z1: number) => { if (x1 > x0 && z1 > z0) pos.push(x0, 0, z0, x0, 0, z1, x1, 0, z0, x1, 0, z0, x0, 0, z1, x1, 0, z1); };
  const frame = (X0: number, Z0: number, X1: number, Z1: number, x0: number, z0: number, x1: number, z1: number) => { rect(X0, Z0, X1, z0); rect(X0, z1, X1, Z1); rect(X0, z0, x0, z1); rect(x1, z0, X1, z1); };
  frame(-200, -200, 200, 200, -W / 2, -D / 2, W / 2, D / 2);
  for (const d of districts) frame(d.x, d.z, d.x + d.w, d.z + d.d, d.x + SECTOR_PAD / 2, d.z + SECTOR_PAD / 2 + HEAD, d.x + d.w - SECTOR_PAD / 2, d.z + d.d - SECTOR_PAD / 2);
  tiles.forEach((t, i) => { const c = cells[i]; frame(c.x, c.y, c.x + c.w, c.y + c.h, t.x - t.w / 2, t.z - t.d / 2, t.x + t.w / 2, t.z + t.d / 2); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

const tmpM = new THREE.Matrix4(), tmpC = new THREE.Color(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
const AWAY = new THREE.Matrix4().compose(new THREE.Vector3(0, -900, 0), new THREE.Quaternion(), new THREE.Vector3(0.01, 0.01, 0.01));

export function MarketCity({ onFocus }: { onFocus: (x: number, z: number, h: number) => void }) {
  const uid = useStore((s) => s.universe);
  const portrait = useThree((s) => s.size.width / s.size.height < 0.95);
  const { tiles, districts, floor, W, D } = useLayout(portrait);
  const quotes = useStore((s) => s.quotes);
  const anyLive = useStore((s) => !!s.sources.quotes?.live && !s.sources.quotes.stale); // then a "*" marks each price that is not live
  const symbol = useStore((s) => s.symbol);
  const highlight = useStore((s) => s.highlight);
  const cb = useStore((s) => s.colorblind);
  const setSymbol = useStore((s) => s.setSymbol);
  const up = useRef<THREE.InstancedMesh>(null), down = useRef<THREE.InstancedMesh>(null);
  const heights = useRef<Float32Array>(new Float32Array(tiles.length));
  const targets = useRef<Float32Array>(new Float32Array(tiles.length));
  const fresh = useRef(true);
  const [hoverIdx, setHoverIdx] = useState(-1);
  const geom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const cage = useRef<THREE.LineSegments>(null);
  const cageGeo = useMemo(() => new THREE.EdgesGeometry(geom), [geom]);
  const selIdx = tiles.findIndex((t) => t.st.s === symbol);

  useEffect(() => {
    if (heights.current.length !== tiles.length) { heights.current = new Float32Array(tiles.length); targets.current = new Float32Array(tiles.length); }
    fresh.current = true;
  }, [tiles]);

  const rank = useMemo(() => {
    const sorted = tiles.map((t, i) => ({ i, p: quotes[t.st.s]?.pct ?? 0 })).sort((a, b) => b.p - a.p);
    const r = new Map<number, number>();
    sorted.forEach((x, k) => r.set(x.i, k));
    return r;
  }, [tiles, quotes]);

  const isDim = (i: number) =>
    highlight.kind === 'sector' ? tiles[i].st.sec !== highlight.id
    : highlight.kind === 'gainers' ? (rank.get(i) ?? 0) >= 12
    : highlight.kind === 'losers' ? (rank.get(i) ?? 0) < tiles.length - 12
    : false;

  // Colours + target heights whenever data or filters change.
  useEffect(() => {
    const a = up.current, b = down.current; if (!a || !b) return;
    tiles.forEach((t, i) => {
      const p = quotes[t.st.s]?.pct ?? 0;
      targets.current[i] = Math.sign(p || 1) * Math.max(0.03, Math.min(PCT_MAX, Math.abs(p)) * H_PER_PCT);
      tmpC.set(moveCss(p, cb, 3));
      if (isDim(i)) tmpC.multiplyScalar(0.25);
      if (i === hoverIdx) tmpC.multiplyScalar(1.35);
      a.setColorAt(i, tmpC); b.setColorAt(i, tmpC);
    });
    if (a.instanceColor) a.instanceColor.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles, quotes, cb, highlight, symbol, hoverIdx, rank]);

  useFrame((_, dt) => {
    const a = up.current, b = down.current; if (!a || !b) return;
    const k = REDUCED || fresh.current ? 1 : 1 - Math.exp(-dt * 16);
    let dirty = fresh.current;
    fresh.current = false;
    tiles.forEach((t, i) => {
      const h0 = heights.current[i], h1 = h0 + (targets.current[i] - h0) * k;
      if (Math.abs(h1 - h0) > 1e-4) dirty = true;
      heights.current[i] = h1;
      const h = Math.max(0.03, Math.abs(h1));
      tmpM.compose(tmpP.set(t.x, (Math.sign(h1) * h) / 2, t.z), tmpQ, tmpS.set(t.w, h, t.d));
      a.setMatrixAt(i, h1 >= 0 ? tmpM : AWAY);
      b.setMatrixAt(i, h1 >= 0 ? AWAY : tmpM);
    });
    if (dirty) for (const m of [a, b]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
    const c = cage.current, t = tiles[selIdx];
    if (c) {
      c.visible = !!t;
      if (t) { const h1 = heights.current[selIdx], h = Math.max(0.03, Math.abs(h1)); c.position.set(t.x, (Math.sign(h1) * h) / 2, t.z); c.scale.set(t.w, h, t.d); }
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
    if (e.delta > 6) return; // the end of a drag, not a click
    e.stopPropagation();
    const t = tiles[e.instanceId ?? -1]; if (!t) return;
    setSymbol(t.st.s);
    onFocus(t.x, t.z, Math.max(0, targets.current[e.instanceId!]));
  };

  // Labels: only on tiles big enough to read.
  const labels = tiles.map((t, i) => ({ t, i, size: labelSize(t) })).filter(({ size }) => size > 0.6);
  const on = { onPointerMove: onMove, onPointerOut: onOut, onClick };

  return (
    <group>
      <instancedMesh ref={up} args={[geom, undefined, tiles.length]} key={`u${tiles.length}`} {...on}><meshLambertMaterial toneMapped={false} /></instancedMesh>
      <instancedMesh ref={down} args={[geom, undefined, tiles.length]} key={`d${tiles.length}`} {...on}><meshLambertMaterial side={THREE.BackSide} toneMapped={false} /></instancedMesh>
      <lineSegments ref={cage} geometry={cageGeo} renderOrder={30}><lineBasicMaterial color="#ffb02e" depthTest={false} transparent toneMapped={false} /></lineSegments>
      <mesh geometry={floor}><meshBasicMaterial color={FLOOR} toneMapped={false} side={THREE.DoubleSide} /></mesh>
      {districts.map((d) => {
        const p = sectorPct(d.sec, UNIVERSES[uid].stocks, quotes), sel = highlight.kind === 'sector' && highlight.id === d.sec.id;
        const size = 0.95, label = sectorText(d.sec, d.w - SECTOR_PAD, size);
        const z = d.z + SECTOR_PAD / 2 + 0.4; // against the far edge, clear of the columns in front of it
        return (
          <group key={d.sec.id}>
            <Text font={FONT} position={[d.x + SECTOR_PAD / 2, 0.02, z]} rotation-x={-Math.PI / 2} fontSize={size} color={sel ? '#ffffff' : '#ffb02e'} anchorX="left" anchorY="middle">{label.name}</Text>
            {label.move && <Text font={FONT} position={[d.x + d.w - SECTOR_PAD / 2, 0.02, z]} rotation-x={-Math.PI / 2} fontSize={size} color={signCss(p, cb)} anchorX="right" anchorY="middle">{fmtPct(p)}</Text>}
          </group>
        );
      })}
      {labels.map(({ t, i, size }) => <TileLabel key={t.st.s} t={t} idx={i} size={size} dim={isDim(i)} heights={heights} pct={quotes[t.st.s]?.pct ?? 0} old={anyLive && !!quotes[t.st.s] && (quotes[t.st.s].saved || !quotes[t.st.s].live)} />)}
      <HeightScale x={-W / 2 - 0.9} z={D / 2} />
    </group>
  );
}

const fmtPct = (p: number) => `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(2)}%`;
const labelSize = (t: Tile) => Math.min((t.w - 0.2) / (disp(t.st.s).length * 0.62), t.d / 1.5, 1.15);

/** A ruler standing on the floor: how tall 6% is. */
function HeightScale({ x, z }: { x: number; z: number }) {
  const line = { color: '#a0a6b0', lineWidth: 1 };
  return (
    <group position={[x, 0, z]}>
      <Line points={[[0, 0, 0], [0, PCT_MAX * H_PER_PCT, 0]]} {...line} />
      <group position={[0, PCT_MAX * H_PER_PCT, 0]}>
        <Line points={[[-0.35, 0, 0], [0, 0, 0]]} {...line} />
        <Billboard position={[-0.5, 0, 0]}><Text font={FONT} fontSize={0.8} color="#c9ced6" anchorX="right" anchorY="middle">6%+</Text></Billboard>
      </group>
    </group>
  );
}

function TileLabel({ t, idx, size, dim, heights, pct, old }: { t: Tile; idx: number; size: number; dim: boolean; heights: React.MutableRefObject<Float32Array>; pct: number; old: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => { if (g.current) g.current.position.y = Math.max(0, heights.current[idx] ?? 0) + 0.03; });
  const sub = Math.max(0.64, size * 0.58), two = t.d > size + sub + 0.55 && t.w > sub * 4.4;
  return (
    <group ref={g} position={[t.x, 0, t.z]}>
      <Text font={FONT} rotation-x={-Math.PI / 2} fontSize={size} color="#fff" anchorX="center" anchorY="middle" position={[0, 0, two ? -sub * 0.62 : 0]} fillOpacity={dim ? 0.35 : 1}>{disp(t.st.s)}{old ? '*' : ''}</Text>
      {two && <Text font={FONT} rotation-x={-Math.PI / 2} fontSize={sub} color="#fff" anchorX="center" anchorY="middle" position={[0, 0, size * 0.62]} fillOpacity={dim ? 0.35 : 1}>{fmtPct(pct)}</Text>}
    </group>
  );
}
