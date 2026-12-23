import { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdaptiveDpr, CameraControls, PerformanceMonitor } from '@react-three/drei';
import { Spherical, Vector3 } from 'three';
import type CameraControlsImpl from 'camera-controls';
import { useStore } from '../store';
import { MarketCity } from './MarketCity';
import { YieldSurface } from './YieldSurface';
import { WorldGlobe } from './WorldGlobe';
import { FOV, HALF, LIMITS, dragSpeed, keepOnMap, mapHome, mapShot, mapTour, rad, type Shot } from './camera';
import { REDUCED } from './motion';
import type { View } from '../lib/types';

// Home view of the curve and the globe: where to look, from which direction, and how much width and height must fit in the frame.
const HOME: Record<Exclude<View, 'map'>, { at: [number, number, number]; from: [number, number, number]; w: number; h: number }> = {
  curve: { at: [1, 2.6, 2.2], from: [-0.4, 0.38, 0.84], w: 52, h: 26 },
  globe: { at: [0, 0, 0], from: [0, 0, 1], w: 31, h: 24 },
};
const TOUR_SEG = 2.2;
const TOURS: Record<Exclude<View, 'map'>, Shot[]> = {
  curve: [[-52, 15, 34, 0, 3, 0], [31, 20, 58, 0, 3, 0]],
  globe: [[46, 27, 61, 0, 0, 0], [-61, -15, 46, 0, 0, 0]],
};

// Stand back just far enough for the whole scene, whatever the shape of the frame.
function shot(v: View, aspect: number): Shot {
  if (v === 'map') return mapHome(aspect);
  const { at, from, w, h } = HOME[v], d = Math.max(h, w / aspect) / 2 / HALF;
  return [at[0] + from[0] * d, at[1] + from[1] * d, at[2] + from[2] * d, ...at];
}
const target = new Vector3(), around = new Spherical();

function Rig({ focus }: { focus: React.MutableRefObject<((x: number, z: number, h: number) => void) | null> }) {
  const view = useStore((s) => s.view);
  const ctl = useRef<CameraControlsImpl>(null);
  const tour = useRef<{ t: number; keys: Shot[] } | null>(null);
  const placed = useRef<View | null>(null);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const c = ctl.current; if (!c) return;
    const aspect = size.width / size.height, home = shot(view, aspect), { turn, tilt } = LIMITS[view], speed = dragSpeed(view, aspect);
    [c.minAzimuthAngle, c.maxAzimuthAngle] = turn;
    [c.minPolarAngle, c.maxPolarAngle] = tilt;
    c.azimuthRotateSpeed = speed.turn;
    c.polarRotateSpeed = speed.tilt;
    c.minDistance = view === 'globe' ? 22 : 12;
    c.maxDistance = Math.hypot(home[0] - home[3], home[1] - home[4], home[2] - home[5]) * (view === 'map' ? 1.25 : 2);
    c.setLookAt(...home, placed.current === view && !REDUCED); // a new view starts in place
    placed.current = view;
  }, [view, size.width, size.height]);
  useEffect(() => {
    const move = !REDUCED;
    focus.current = (x, z, h) => {
      const c = ctl.current; if (!c) return;
      tour.current = null;
      c.setLookAt(...mapShot(x, z, c.getSpherical(around, true).theta, rad(34), 34, aspectOf(c), Math.max(0, h * 0.5)), move); // closer, from the side it is seen from now
    };
    const reset = () => { const c = ctl.current; tour.current = null; if (!c) return; c.setLookAt(...shot(useStore.getState().view, aspectOf(c)), move); c.normalizeRotations(); /* the short way round */ };
    const step = (e: Event) => {
      const { turn, zoom } = (e as CustomEvent<{ turn?: number; zoom?: number }>).detail, c = ctl.current; if (!c) return;
      if (turn) c.rotate((turn * Math.PI) / 12, 0, move);
      if (zoom) c.dollyTo(Math.min(c.maxDistance, Math.max(c.minDistance, c.distance * (zoom > 0 ? 0.8 : 1.25))), move);
    };
    const startTour = () => { (window as any).__mbTourPending = false; const v = useStore.getState().view, aspect = ctl.current ? aspectOf(ctl.current) : 1.6, home = shot(v, aspect); tour.current = { t: 0, keys: [home, ...(v === 'map' ? mapTour(aspect) : TOURS[v]), home] }; };
    if ((window as any).__mbTourPending) setTimeout(startTour, 300);
    const stopTour = () => { tour.current = null; };
    const on: [string, (e: Event) => void][] = [['mb:reset-camera', reset], ['mb:camera', step], ['mb:tour', startTour], ['pointerdown', stopTour], ['wheel', stopTour]];
    for (const [k, f] of on) window.addEventListener(k, f);
    return () => { for (const [k, f] of on) window.removeEventListener(k, f); };
  }, [focus]);
  // While the map is turned, tilted, moved or zoomed, slide it so that it keeps filling the frame.
  useFrame(() => {
    const c = ctl.current; if (!c || view !== 'map' || tour.current) return;
    c.getTarget(target, true); c.getSpherical(around, true);
    const at = keepOnMap(target.x, target.z, around.theta, around.phi, around.radius, aspectOf(c));
    if (Math.abs(at.x - target.x) + Math.abs(at.z - target.z) > 0.01) c.moveTo(at.x, target.y, at.z, !REDUCED);
  });
  // The tour: glide through a few framed shots, then settle on the home shot. With reduced motion it cuts instead.
  useFrame((_, dt) => {
    const tr = tour.current, c = ctl.current; if (!tr || !c) return;
    tr.t += Math.min(dt, 0.1);
    const i = Math.floor(tr.t / TOUR_SEG);
    if (i >= tr.keys.length - 1) { tour.current = null; c.setLookAt(...tr.keys[tr.keys.length - 1], !REDUCED); return; }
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
      camera={{ position: shot(view, 1.6).slice(0, 3) as [number, number, number], fov: FOV, near: 1, far: 900 }}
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
