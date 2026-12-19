// World markets on a dotted globe with a live day/night line. Open exchanges pulse; towers show today's move.
import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import dots from '../data/globe-dots.json';
import { MARKETS, type Market } from '../data/universe';
import { useStore } from '../store';
import { moveCss } from '../lib/color';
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
    vec3 n = normalize(position);
    vLight = smoothstep(-0.12, 0.25, dot(n, uSun));
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uSize * (60.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const dotFrag = /* glsl */ `
  varying float vLight;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    if (dot(c, c) > 0.25) discard;
    vec3 night = vec3(0.34, 0.42, 0.64);
    vec3 day = vec3(0.62, 0.68, 0.78);
    gl_FragColor = vec4(mix(night, day, vLight), 0.75 + 0.25 * vLight);
  }`;
const atmoVert = /* glsl */ `varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`;
const atmoFrag = /* glsl */ `varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 4.0); gl_FragColor = vec4(vec3(0.35,0.55,1.0)*f*0.9, f*0.8); }`;

const SHORT: Record<string, string> = { '^GSPC': 'SPX', '^IXIC': 'NDX', '^GSPTSE': 'TSX', '^BVSP': 'IBOV', '^MXX': 'IPC', '^FTSE': 'FTSE', '^GDAXI': 'DAX', '^FCHI': 'CAC', '^SSMI': 'SMI', '^TASI.SR': 'TASI', '^J203.JO': 'JSE', '^BSESN': 'SENSEX', '^KLSE': 'KLCI', '^STI': 'STI', '^JKSE': 'JCI', '^HSI': 'HSI', '000001.SS': 'SHCOMP', '^KS11': 'KOSPI', '^N225': 'NKY', '^AXJO': 'ASX' };
const baseVert = /* glsl */ `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const baseFrag = /* glsl */ `uniform vec3 uSun; varying vec3 vP;
  void main(){ float d = dot(vP, uSun); float day = smoothstep(-0.08, 0.12, d);
    vec3 c = mix(vec3(0.008,0.01,0.018), vec3(0.03,0.045,0.075), day);
    gl_FragColor = vec4(c,1.0); }`;

export function WorldGlobe() {
  const quotes = useStore((s) => s.quotes);
  const cb = useStore((s) => s.colorblind);
  const setSymbol = useStore((s) => s.setSymbol);
  const symbol = useStore((s) => s.symbol);
  const spin = useRef<THREE.Group>(null);
  const baseMat = useRef<THREE.ShaderMaterial>(null);
  const baseUniforms = useMemo(() => ({ uSun: { value: sunDirection() } }), []);
  const t0 = useRef(0);

  const { geo, mat } = useMemo(() => {
    const arr = dots as number[];
    const pos = new Float32Array((arr.length / 2) * 3);
    for (let i = 0; i < arr.length; i += 2) { const v = ll(arr[i], arr[i + 1], R + 0.02); pos.set([v.x, v.y, v.z], (i / 2) * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.ShaderMaterial({ vertexShader: dotVert, fragmentShader: dotFrag, transparent: true, depthWrite: false, uniforms: { uSun: { value: sunDirection() }, uSize: { value: 1.75 } } });
    return { geo: g, mat: m };
  }, []);

  // Label only markets that won't collide: biggest movers win, the selected market always shows.
  const labelled = useMemo(() => {
    const ranked = [...MARKETS].sort((a, b) => (b.s === symbol ? 1 : 0) - (a.s === symbol ? 1 : 0) || Math.abs(quotes[b.s]?.pct ?? 0) - Math.abs(quotes[a.s]?.pct ?? 0));
    const keep: Market[] = [];
    for (const m of ranked) if (keep.every((k) => ll(k.lat, k.lon, 1).angleTo(ll(m.lat, m.lon, 1)) > 0.2)) keep.push(m);
    return new Set(keep.map((m) => m.s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, Math.round(Object.keys(quotes).length)]);

  // Start with the viewer's own side of the world facing the camera.
  // Face the markets that are open now, or the next ones to open.
  const startRot = useMemo(() => {
    const now = new Date();
    const open = MARKETS.filter((m) => isOpen(m, now));
    const lon = open.length ? open.reduce((a, m) => a + m.lon, 0) / open.length : (nextOpen(MARKETS, now)?.m.lon ?? 0) - 30;
    return -(lon + 90) * (Math.PI / 180);
  }, []);

  useFrame((_, dt) => {
    t0.current += dt;
    const sun = sunDirection();
    mat.uniforms.uSun.value.copy(sun);
    baseUniforms.uSun.value.copy(sun);
    void dt;
  });

  const now = new Date();
  return (
    <group ref={spin} rotation-x={0.42}><group rotation-y={startRot}>
      <mesh>
        <sphereGeometry args={[R, 96, 96]} />
        <shaderMaterial ref={baseMat} vertexShader={baseVert} fragmentShader={baseFrag} uniforms={baseUniforms} />
      </mesh>
      <mesh scale={1.06}>
        <sphereGeometry args={[R, 64, 64]} />
        <shaderMaterial vertexShader={atmoVert} fragmentShader={atmoFrag} transparent blending={THREE.AdditiveBlending} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      <points geometry={geo} material={mat} />
      {MARKETS.map((m) => {
        const q = quotes[m.s];
        const p = q?.pct ?? 0;
        const open = isOpen(m, now);
        return <Tower key={m.s} m={m} pct={p} open={open} label={labelled.has(m.s)} color={moveCss(p, cb, 2)} selected={symbol === m.s}
          onClick={() => setSymbol(m.s)}
          onHover={(e) => setHover({ sym: m.s, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, title: `${m.n} · ${m.city}`, lines: [['Today', `${p >= 0 ? '+' : ''}${p.toFixed(2)}%`], ['Session', open ? 'Open now' : 'Closed'], ['Hours', `${m.open}–${m.close} local`]] })} />;
      })}
    </group></group>
  );
}

function Tower({ m, pct, open, color, selected, onClick, onHover, label }: { label: boolean; m: Market; pct: number; open: boolean; color: string; selected: boolean; onClick: () => void; onHover: (e: ThreeEvent<PointerEvent>) => void }) {
  const ring = useRef<THREE.Mesh>(null);
  const h = 0.6 + Math.min(3, Math.abs(pct) * 1.6);
  const base = ll(m.lat, m.lon, R);
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), base.clone().normalize()), [base.x, base.y, base.z]);
  const chip = useRef<HTMLDivElement>(null);
  const root = useRef<THREE.Group>(null);
  const wp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock, camera }) => {
    if (root.current) {
      root.current.getWorldPosition(wp);
      const facing = wp.clone().normalize().dot(camera.position.clone().normalize());
      root.current.visible = facing > 0.12; // towers on the far side or the limb are hidden
      if (chip.current) chip.current.style.opacity = facing > 0.55 ? '1' : '0';
    }
    if (!ring.current) return;
    const t = (clock.elapsedTime * 0.8) % 1;
    ring.current.scale.setScalar(open ? 0.4 + t * 1.6 : 0.0001);
    (ring.current.material as THREE.MeshBasicMaterial).opacity = open ? (1 - t) * 0.8 : 0;
  });
  return (
    <group position={base} quaternion={q} ref={root}>
      <mesh position={[0, h / 2, 0]} onClick={(e) => { e.stopPropagation(); onClick(); }} onPointerMove={(e) => { e.stopPropagation(); onHover(e); document.body.style.cursor = 'pointer'; }} onPointerOut={() => { setHover(null); document.body.style.cursor = ''; }}>
        <cylinderGeometry args={[0.22, 0.22, h, 16]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.03, 0]} rotation-x={-Math.PI / 2} ref={ring}>
        <ringGeometry args={[0.35, 0.5, 32]} />
        <meshBasicMaterial color="#ffb547" transparent toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {label && (
        <Html position={[0, h, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div ref={chip} className={`gchip ${selected ? 'sel' : ''} ${open ? 'open' : ''}`} style={{ borderColor: color, transform: 'translateY(-14px)' }}>
            <b>{SHORT[m.s] ?? m.n}</b><span style={{ color }}>{`${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%`}</span>
          </div>
        </Html>
      )}
    </group>
  );
}
