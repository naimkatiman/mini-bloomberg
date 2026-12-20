import { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdaptiveDpr, CameraControls, Grid, PerformanceMonitor } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import type CameraControlsImpl from 'camera-controls';
import { useStore } from '../store';
import { MarketCity } from './MarketCity';
import { YieldSurface } from './YieldSurface';
import { WorldGlobe } from './WorldGlobe';
import type { View } from '../lib/types';

const SHOTS: Record<View, [number, number, number, number, number, number]> = {
  map: [0, 62, 21, 0, 0, -0.2], // aimed a little behind centre so the back row clears the view switcher
  curve: [-15, 21, 51, 0.8, 4, 0],
  globe: [-6, 0, 53, -6, -0.6, 0],
};

type Shot = [number, number, number, number, number, number];
const TOUR_SEG = 2.2;
const TOURS: Record<View, Shot[]> = {
  map: [[0, 62, 21, 0, 0, -0.2], [-30, 20, 30, -2, 0, 0], [-8, 11, 24, 2, 0, -2], [24, 15, 20, 2, 0, -3], [0, 62, 21, 0, 0, -0.2]],
  curve: [[-15, 21, 51, 0.8, 4, 0], [-34, 10, 22, 0, 3, 0], [20, 14, 38, 0, 3, 0], [-15, 21, 51, 0.8, 4, 0]],
  globe: [[-6, 0, 53, -6, -0.6, 0], [30, 18, 40, 0, 0, 0], [-40, -10, 30, 0, 0, 0], [-6, 0, 53, -6, -0.6, 0]],
};

// Pull the camera back on narrow stages so the whole scene always fits.
function shot(v: View, aspect: number): [number, number, number, number, number, number] {
  if (v === 'map' && aspect < 0.95) return [0, 92, 14, 0, 0, 1];
  const [x, y, z, tx, ty, tz] = SHOTS[v];
  const k = Math.max(1, (v === 'globe' ? 1.25 : 1.75) / Math.max(0.4, aspect));
  return [tx + (x - tx) * k, ty + (y - ty) * k, tz + (z - tz) * k, tx, ty, tz];
}

function Rig({ focus }: { focus: React.MutableRefObject<((x: number, z: number, h: number) => void) | null> }) {
  const view = useStore((s) => s.view);
  const ctl = useRef<CameraControlsImpl>(null);
  const tour = useRef<{ t: number; keys: Shot[] } | null>(null);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const c = ctl.current; if (!c) return;
    c.setLookAt(...shot(view, size.width / size.height), true);
    c.minDistance = view === 'globe' ? 14 : 6;
    c.maxDistance = view === 'globe' ? 60 : 70;
    c.maxPolarAngle = view === 'globe' ? Math.PI : Math.PI * 0.47;
  }, [view, size.width, size.height]);
  useEffect(() => {
    focus.current = (x, z, h) => ctl.current?.setLookAt(x + 3, Math.max(9, h + 7), z + 9, x, Math.max(0, h * 0.5), z, true);
    const reset = () => { const el = ctl.current?.camera; const a = el && 'aspect' in el ? (el as any).aspect : 1.6; ctl.current?.setLookAt(...shot(useStore.getState().view, a), true); };
    window.addEventListener('mb:reset-camera', reset);
    const startTour = () => { (window as any).__mbTourPending = false; tour.current = { t: 0, keys: TOURS[useStore.getState().view] }; };
    if ((window as any).__mbTourPending) setTimeout(startTour, 300);
    const stopTour = () => { tour.current = null; };
    window.addEventListener('mb:tour', startTour);
    window.addEventListener('pointerdown', stopTour);
    window.addEventListener('wheel', stopTour);
    return () => {
      window.removeEventListener('mb:reset-camera', reset); window.removeEventListener('mb:tour', startTour);
      window.removeEventListener('pointerdown', stopTour); window.removeEventListener('wheel', stopTour);
    };
  }, [focus]);
  // Cinematic tour: glide through a few framed shots, eased, then settle on the home shot.
  useFrame((_, dt) => {
    const tr = tour.current, c = ctl.current; if (!tr || !c) return;
    tr.t += Math.min(dt, 0.1);
    const seg = TOUR_SEG, i = Math.floor(tr.t / seg);
    if (i >= tr.keys.length - 1) { c.setLookAt(...tr.keys[tr.keys.length - 1], true); tour.current = null; return; }
    const u = tr.t / seg - i, e = u * u * (3 - 2 * u);
    const a = tr.keys[i], b = tr.keys[i + 1];
    c.setLookAt(...(a.map((v, k) => v + (b[k] - v) * e) as Shot), false);
  });
  return <CameraControls ref={ctl} makeDefault smoothTime={0.45} dollySpeed={0.6} />;
}

function FpsProbe() {
  const acc = useRef({ t: 0, n: 0 });
  useFrame((_, dt) => {
    acc.current.t += dt; acc.current.n++;
    if (acc.current.t > 1) { (window as any).__mbFps = Math.round(acc.current.n / acc.current.t); acc.current = { t: 0, n: 0 }; }
  });
  return null;
}

function Background() {
  const { scene } = useThree();
  useEffect(() => { scene.background = null; }, [scene]);
  return null;
}

export function Stage() {
  const view = useStore((s) => s.view);
  const quality = useStore((s) => s.quality);
  const set = useStore((s) => s.set);
  const focus = useRef<((x: number, z: number, h: number) => void) | null>(null);

  return (
    <Canvas
      className="stage-canvas"
      dpr={quality === 2 ? [1, 2] : quality === 1 ? [1, 1.25] : 0.75}
      camera={{ position: SHOTS[view].slice(0, 3) as [number, number, number], fov: 30, near: 0.1, far: 400 }}
      gl={{ antialias: quality > 0, powerPreference: 'high-performance', alpha: true }}
      onPointerMissed={() => window.dispatchEvent(new Event('mb:clear-hover'))}
    >
      <Background />
      <PerformanceMonitor onDecline={() => set({ quality: Math.max(0, useStore.getState().quality - 1) })} flipflops={3} onFallback={() => set({ quality: 0 })} />
      <AdaptiveDpr pixelated />
      <FpsProbe />
      <fog attach="fog" args={['#06070a', view === 'globe' ? 40 : 45, view === 'globe' ? 80 : 110]} />
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#c9d6ff', '#1a1208', 0.6]} />
      <directionalLight position={[18, 30, 14]} intensity={1.6} color="#fff4e0" />
      <directionalLight position={[-20, 12, -18]} intensity={0.5} color="#6fa8ff" />
      <Suspense fallback={null}>
        {view === 'map' && <MarketCity onFocus={(x, z, h) => focus.current?.(x, z, h)} />}
        {view === 'curve' && <YieldSurface />}
        {view === 'globe' && <WorldGlobe />}
      </Suspense>
      {view !== 'globe' && (
        <Grid position={[0, view === "map" ? -6 : -0.03, 0]} args={[200, 200]} cellSize={1} cellThickness={0.5} cellColor="#141824" sectionSize={5} sectionThickness={0.9} sectionColor="#1d2333" fadeDistance={90} fadeStrength={1.6} infiniteGrid />
      )}
      {view === 'map' && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.0, 0]} renderOrder={10}>
          <planeGeometry args={[46, 42]} />
          <meshPhysicalMaterial color="#0a0e16" transparent opacity={0.4} roughness={0.15} metalness={0.2} depthWrite={false} />
        </mesh>
      )}
      <Rig focus={focus} />
      {quality > 0 && (
        <EffectComposer multisampling={quality === 2 ? 4 : 0}>
          <Bloom luminanceThreshold={0.62} luminanceSmoothing={0.2} intensity={0.75} mipmapBlur />
          <Vignette offset={0.25} darkness={0.65} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
