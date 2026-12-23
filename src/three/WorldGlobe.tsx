// World markets on a dotted globe with a live day/night line. A ring marks an open exchange; tower height is the last move.
import { useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import dots from '../data/globe-dots.json';
import { MARKETS, type Market } from '../data/universe';
import { useStore } from '../store';
import { signCss } from '../lib/color';
import { isOpen, nextOpen } from '../lib/sessions';
import { setHover } from './hover';

const R = 10;
export function ll(lat: number, lon: number, r = R) {
  const phi = (90 - lat) * (Math.PI / 180), th = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
}

export function sunDirection(d = new Date()) {
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  const day = (d.getTime() - start) / 86400000;
  const decl = -23.44 * Math.cos(((2 * Math.PI) / 365) * (day + 10));
  const hours = d.getUTCHours() + d.getUTCMinutes() / 60;
  return ll(decl, (12 - hours) * 15, 1).normalize();
}

const dotVert = /* glsl */ `
  uniform vec3 uSun; uniform float uSize;
  varying float vLight;
  void main() {
    vLight = smoothstep(-0.06, 0.06, dot(normalize(position), uSun));
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uSize / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const dotFrag = /* glsl */ `
  varying float vLight;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    if (dot(c, c) > 0.25) discard;
    gl_FragColor = vec4(mix(vec3(0.25, 0.27, 0.30), vec3(0.74, 0.77, 0.82), vLight), 1.0);
  }`;
const baseVert = /* glsl */ `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const baseFrag = /* glsl */ `uniform vec3 uSun; varying vec3 vP;
  void main(){ float day = smoothstep(-0.06, 0.06, dot(vP, uSun)); gl_FragColor = vec4(mix(vec3(0.052,0.058,0.068), vec3(0.105,0.117,0.135), day), 1.0); }`;

const SHORT: Record<string, string> = { '^GSPC': 'SPX', '^IXIC': 'NDX', '^GSPTSE': 'TSX', '^BVSP': 'IBOV', '^MXX': 'IPC', '^FTSE': 'FTSE', '^GDAXI': 'DAX', '^FCHI': 'CAC', '^SSMI': 'SMI', '^TASI.SR': 'TASI', '^J203.JO': 'JSE', '^BSESN': 'SENSEX', '^KLSE': 'KLCI', '^STI': 'STI', '^JKSE': 'JCI', '^HSI': 'HSI', '000001.SS': 'SHCOMP', '^KS11': 'KOSPI', '^N225': 'NKY', '^AXJO': 'ASX' };
const pct = (p: number, dp: number) => `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(dp)}%`;

export function WorldGlobe() {
  const quotes = useStore((s) => s.quotes);
  const cb = useStore((s) => s.colorblind);
  const anyLive = useStore((s) => !!s.sources.quotes?.live && !s.sources.quotes.stale); // then a "*" marks each price that is not live, as on the 3D map
  const setSymbol = useStore((s) => s.setSymbol);
  const symbol = useStore((s) => s.symbol);
  const baseUniforms = useMemo(() => ({ uSun: { value: sunDirection() } }), []);

  const { geo, mat } = useMemo(() => {
    const arr = dots as number[];
    const pos = new Float32Array((arr.length / 2) * 3);
    for (let i = 0; i < arr.length; i += 2) { const v = ll(arr[i], arr[i + 1], R + 0.02); pos.set([v.x, v.y, v.z], (i / 2) * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.ShaderMaterial({ vertexShader: dotVert, fragmentShader: dotFrag, uniforms: { uSun: { value: sunDirection() }, uSize: { value: 150 } } });
    return { geo: g, mat: m };
  }, []);

  // Label only markets that won't collide: biggest movers win, the selected market always shows.
  // A crowded neighbour is named on the same label, so no marker is left without a name.
  const labels = useMemo(() => {
    const ranked = [...MARKETS].sort((a, b) => (b.s === symbol ? 1 : 0) - (a.s === symbol ? 1 : 0) || Math.abs(quotes[b.s]?.pct ?? 0) - Math.abs(quotes[a.s]?.pct ?? 0));
    const keep: { m: Market; near: Market[] }[] = [];
    for (const m of ranked) {
      const host = keep.find((k) => ll(k.m.lat, k.m.lon, 1).angleTo(ll(m.lat, m.lon, 1)) <= 0.2);
      if (host) host.near.push(m); else keep.push({ m, near: [] });
    }
    return new Map(keep.map((k) => [k.m.s, k.near.map((n) => SHORT[n.s] ?? n.n)]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, Math.round(Object.keys(quotes).length)]);

  // Face the markets that are open now, or the next ones to open.
  const startRot = useMemo(() => {
    const now = new Date();
    const open = MARKETS.filter((m) => isOpen(m, now));
    const lon = open.length ? open.reduce((a, m) => a + m.lon, 0) / open.length : (nextOpen(MARKETS, now)?.m.lon ?? 0) - 30;
    return -(lon + 90) * (Math.PI / 180);
  }, []);

  useFrame(({ size, viewport }) => { mat.uniforms.uSize.value = 0.36 * size.height * viewport.dpr; /* dots keep their share of the picture on every screen */ const sun = sunDirection(); mat.uniforms.uSun.value.copy(sun); baseUniforms.uSun.value.copy(sun); });

  const now = new Date();
  return (
    <group rotation-x={0.42}><group rotation-y={startRot}>
      <mesh>
        <sphereGeometry args={[R, 96, 96]} />
        <shaderMaterial vertexShader={baseVert} fragmentShader={baseFrag} uniforms={baseUniforms} />
      </mesh>
      <points geometry={geo} material={mat} />
      {MARKETS.map((m) => {
        const q = quotes[m.s], p = q?.pct ?? 0, open = isOpen(m, now);
        const state = q?.saved ? 'Saved price' : q?.live ? 'Delayed' : 'Demo, not real';
        return <Tower key={m.s} m={m} old={anyLive && !!q && (!!q.saved || !q.live)} pct={p} open={open} near={labels.get(m.s)} color={signCss(p, cb)} selected={symbol === m.s}
          onClick={() => setSymbol(m.s)}
          onHover={(e) => setHover({ sym: m.s, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, title: `${m.n} · ${m.city}`, lines: [['Last move', pct(p, 2)], ['Session', open ? 'Open now' : 'Closed'], ['Hours', `${m.open}–${m.close} local`], ['Price', state]] })} />;
      })}
    </group></group>
  );
}

function Tower({ m, old, pct: p, open, color, selected, onClick, onHover, near }: { near?: string[]; m: Market; old: boolean; pct: number; open: boolean; color: string; selected: boolean; onClick: () => void; onHover: (e: ThreeEvent<PointerEvent>) => void }) {
  const h = Math.max(0.12, Math.min(3, Math.abs(p)) * 1.4); // linear: 1.4 units for 1%, up to 3%
  const base = ll(m.lat, m.lon, R);
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), base.clone().normalize()), [base.x, base.y, base.z]);
  const chip = useRef<HTMLDivElement>(null);
  // A fixed place for the labels: without it the first one is moved after mounting and ends up empty.
  const canvas = useThree((s) => s.gl.domElement), portal = useMemo(() => ({ current: canvas.parentElement! }), [canvas]);
  const root = useRef<THREE.Group>(null);
  const wp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    if (!root.current) return;
    root.current.getWorldPosition(wp);
    const facing = wp.clone().normalize().dot(camera.position.clone().normalize());
    root.current.visible = facing > 0.3; // towers on the far side or the limb are hidden, together with their labels
    if (!chip.current) return;
    chip.current.style.visibility = facing > 0.3 ? 'visible' : 'hidden';
    if (facing <= 0.3) return;
    // Push the label away from the middle of the globe, clear of its own markers, and keep it inside the picture.
    root.current.localToWorld(wp.set(0, h, 0)).project(camera);
    const x = ((wp.x + 1) / 2) * size.width, y = ((1 - wp.y) / 2) * size.height; // the globe's middle is the middle of the frame
    const dx = x - size.width / 2, dy = y - size.height / 2, far = Math.hypot(dx, dy) || 1, hw = chip.current.offsetWidth / 2, hh = chip.current.offsetHeight / 2;
    const push = Math.min(hw / Math.max(Math.abs(dx / far), 1e-3), hh / Math.max(Math.abs(dy / far), 1e-3)) + 8;
    const inside = (v: number, half: number, all: number) => Math.max(half + 4, Math.min(all - half - 4, v));
    chip.current.style.transform = `translate(${inside(x + (dx / far) * push, hw, size.width) - x}px, ${inside(y + (dy / far) * push, hh, size.height) - y}px)`;
  });
  return (
    <group position={base} quaternion={q} ref={root}>
      <mesh position={[0, h / 2, 0]}>
        <cylinderGeometry args={[0.12, 0.12, h, 20]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      {/* A wider, unseen target so a finger can hit a thin tower. */}
      <mesh position={[0, h / 2, 0]} onClick={(e) => { e.stopPropagation(); if (e.delta > 6) return; onClick(); onHover(e as unknown as ThreeEvent<PointerEvent>); }} onPointerMove={(e) => { e.stopPropagation(); onHover(e); document.body.style.cursor = 'pointer'; }} onPointerOut={() => { setHover(null); document.body.style.cursor = ''; }}>
        <cylinderGeometry args={[0.5, 0.5, h + 0.4, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {open && (
        <mesh position={[0, 0.05, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.18, 0.26, 40]} />
          <meshBasicMaterial color="#e6e8eb" toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      )}
      {near && (
        <Html portal={portal} position={[0, h, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div ref={chip} className={`gchip ${selected ? 'sel' : ''}`}>
            <b>{SHORT[m.s] ?? m.n}{old ? '*' : ''}</b><span style={{ color }}>{pct(p, 1)}</span>{near.length > 0 && <small>with {near.join(', ')}</small>}
          </div>
        </Html>
      )}
    </group>
  );
}
