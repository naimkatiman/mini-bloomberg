import { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdaptiveDpr, CameraControls, PerformanceMonitor } from '@react-three/drei';
import type CameraControlsImpl from 'camera-controls';
import { useStore } from '../store';
import { MarketCity } from './MarketCity';
import { YieldSurface } from './YieldSurface';
import { WorldGlobe } from './WorldGlobe';
import { REDUCED } from './motion';
import type { View } from '../lib/types';

type Shot = [number, number, number, number, number, number];
const SHOTS: Record<View, Shot> = {
  map: [0, 50, 33, -0.6, 0, 1],
  curve: [-22, 21, 47, 0.5, 3.6, 0],
  globe: [0, 0, 51, 0, 0, 0],
};
const TOUR_SEG = 2.2;
const TOURS: Record<View, Shot[]> = {
  map: [SHOTS.map, [-30, 20, 30, -2, 0, 0], [-8, 11, 24, 2, 0, -2], [24, 15, 20, 2, 0, -3], SHOTS.map],
  curve: [SHOTS.curve, [-34, 10, 22, 0, 3, 0], [20, 14, 38, 0, 3, 0], SHOTS.curve],
  globe: [SHOTS.globe, [30, 18, 40, 0, 0, 0], [-40, -10, 30, 0, 0, 0], SHOTS.globe],
};

// Pull the camera back on narrow stages so the whole scene always fits.
function shot(v: View, aspect: number): Shot {
  if (v === 'map' && aspect < 0.95) return [0, 82, 34, -0.6, 0, 1.5];
  const [x, y, z, tx, ty, tz] = SHOTS[v];
  const k = Math.max(1, (v === 'globe' ? 1.1 : v === 'curve' ? 1.55 : 1.62) / Math.max(0.4, aspect));
  return [tx + (x - tx) * k, ty + (y - ty) * k, tz + (z - tz) * k, tx, ty, tz];
}

function Rig({ focus }: { focus: React.MutableRefObject<((x: number, z: number, h: number) => void) | null> }) {
  const view = useStore((s) => s.view);
  const ctl = useRef<CameraControlsImpl>(null);
  const tour = useRef<{ t: number; keys: Shot[] } | null>(null);
  const placed = useRef<View | null>(null);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const c = ctl.current; if (!c) return;
    c.minDistance = view === 'globe' ? 14 : 6;
    c.maxDistance = view === 'globe' ? 90 : 160;
    c.maxPolarAngle = view === 'globe' ? Math.PI : Math.PI * 0.47;
    c.setLookAt(...shot(view, size.width / size.height), placed.current === view && !REDUCED); // a new view starts in place
    placed.current = view;
  }, [view, size.width, size.height]);
  useEffect(() => {
    const move = !REDUCED;
    focus.current = (x, z, h) => ctl.current?.setLookAt(x + 3, Math.max(13, h + 11), z + 13, x, Math.max(0, h * 0.5), z, move);
    const reset = () => { const c = ctl.current; tour.current = null; c?.setLookAt(...shot(useStore.getState().view, aspectOf(c)), move); };
    const step = (e: Event) => {
      const { turn, zoom } = (e as CustomEvent<{ turn?: number; zoom?: number }>).detail, c = ctl.current; if (!c) return;
      if (turn) c.rotate((turn * Math.PI) / 12, 0, move);
      if (zoom) c.dollyTo(Math.min(c.maxDistance, Math.max(c.minDistance, c.distance * (zoom > 0 ? 0.8 : 1.25))), move);
    };
    const startTour = () => { (window as any).__mbTourPending = false; tour.current = { t: 0, keys: TOURS[useStore.getState().view] }; };
    if ((window as any).__mbTourPending) setTimeout(startTour, 300);
    const stopTour = () => { tour.current = null; };
    const on: [string, (e: Event) => void][] = [['mb:reset-camera', reset], ['mb:camera', step], ['mb:tour', startTour], ['pointerdown', stopTour], ['wheel', stopTour]];
    for (const [k, f] of on) window.addEventListener(k, f);
    return () => { for (const [k, f] of on) window.removeEventListener(k, f); };
  }, [focus]);
  // The tour: glide through a few framed shots, then settle on the home shot. With reduced motion it cuts instead.
  useFrame((_, dt) => {
    const tr = tour.current, c = ctl.current; if (!tr || !c) return;
    tr.t += Math.min(dt, 0.1);
    const i = Math.floor(tr.t / TOUR_SEG);
    if (i >= tr.keys.length - 1) { tour.current = null; c.setLookAt(...shot(useStore.getState().view, aspectOf(c)), !REDUCED); return; }
    const u = tr.t / TOUR_SEG - i, e = REDUCED ? 0 : u * u * (3 - 2 * u);
    const a = tr.keys[i], b = tr.keys[i + 1];
    c.setLookAt(...(a.map((v, k) => v + (b[k] - v) * e) as Shot), false);
  });
  return <CameraControls ref={ctl} makeDefault smoothTime={0.18} draggingSmoothTime={0.06} dollySpeed={0.6} />;
}
const aspectOf = (c: CameraControlsImpl) => ('aspect' in c.camera ? (c.camera as { aspect: number }).aspect : 1.6);

function FpsProbe() {
  const acc = useRef({ t: 0, n: 0 });
  useFrame((_, dt) => {
    acc.current.t += dt; acc.current.n++;
    if (acc.current.t > 1) { (window as any).__mbFps = Math.round(acc.current.n / acc.current.t); acc.current = { t: 0, n: 0 }; }
  });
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
      camera={{ position: SHOTS[view].slice(0, 3) as [number, number, number], fov: 30, near: 1, far: 500 }}
      gl={{ antialias: quality > 0, powerPreference: 'high-performance', alpha: true }}
      onPointerMissed={() => window.dispatchEvent(new Event('mb:clear-hover'))}
    >
      <PerformanceMonitor onDecline={() => set({ quality: Math.max(0, useStore.getState().quality - 1) })} flipflops={3} onFallback={() => set({ quality: 0 })} />
      <AdaptiveDpr />
      <FpsProbe />
      {/* White light only. A face seen from above receives exactly 1, so colours match the legend; sides are darker. */}
      <ambientLight intensity={0.5 * Math.PI} />
      <directionalLight position={[0.35, 1, 0.55]} intensity={0.595 * Math.PI} />
      <Suspense fallback={null}>
        {view === 'map' && <MarketCity onFocus={(x, z, h) => focus.current?.(x, z, h)} />}
        {view === 'curve' && <YieldSurface />}
        {view === 'globe' && <WorldGlobe />}
      </Suspense>
      <Rig focus={focus} />
    </Canvas>
  );
}
