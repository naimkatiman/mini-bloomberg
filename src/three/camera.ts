// How far each 3D view may be turned, and how the map keeps filling its frame. Angles in radians.
export type Shot = [number, number, number, number, number, number]; // camera x, y, z, then the point it looks at
export const FOV = 20; // a long lens: columns stand up straight instead of leaning away from the middle
export const HALF = Math.tan((FOV * Math.PI) / 360);
export const rad = (deg: number) => (deg * Math.PI) / 180;

/**
 * The 3D map takes the shape of its frame, so it fills it: width and depth in world units, and the height
 * of the view (in the same units) that shows all of it. About 15 pixels to a unit, on a phone as on a desk.
 */
export function mapSize(aspect: number) {
  const a = Math.min(3, Math.max(0.5, aspect)), D = a < 0.95 ? 34 : 26, view = D * 0.95 + 1.8;
  return { W: Math.round(view * a * 0.95 - 1), D, view };
}

/** Turn (azimuth) and tilt from straight above. The names lie flat on the map, so it never turns far enough to upend them. */
export const LIMITS = {
  map: { turn: [rad(-35), rad(35)], tilt: [rad(6), rad(44)] },
  curve: { turn: [rad(-62), rad(30)], tilt: [rad(35), rad(84)] }, // always from the "today" side
  globe: { turn: [-Infinity, Infinity], tilt: [0, Math.PI] },
} as const;

/** Turn speeds for the controls, which count in full circles per frame height: a drag across the whole frame turns 80 degrees. */
export function dragSpeed(view: keyof typeof LIMITS, aspect: number) {
  if (view === 'globe') return { turn: 0.45, tilt: 0.45 }; // the land under the finger follows the finger
  return { turn: 80 / 360 / aspect, tilt: 50 / 360 };
}

/** Free floor that may show beyond the edge of the map, so a column at the edge is seen whole. */
export const MARGIN = 1;
/** The nearest point to (x, z) the camera can look at with the map still filling the frame, but for small corners. */
export function keepOnMap(x: number, z: number, turn: number, tilt: number, distance: number, aspect: number) {
  const { W, D } = mapSize(aspect), h = distance * HALF, w = h * aspect, d = h / Math.cos(tilt);
  const roomX = Math.max(0, W / 2 + MARGIN - Math.hypot(w * Math.cos(turn), d * Math.sin(turn)));
  const roomZ = Math.max(0, D / 2 + MARGIN - Math.hypot(w * Math.sin(turn), d * Math.cos(turn)));
  return { x: Math.min(roomX, Math.max(-roomX, x)), z: Math.min(roomZ, Math.max(-roomZ, z)) };
}

/** A view of the map from a turn, a tilt and a distance, looking at (x, z) or as near to it as fills the frame. */
export function mapShot(x: number, z: number, turn: number, tilt: number, distance: number, aspect: number, y = 0): Shot {
  const at = keepOnMap(x, z, turn, tilt, distance, aspect), out = Math.sin(tilt) * distance;
  return [at.x + Math.sin(turn) * out, y + Math.cos(tilt) * distance, at.z + Math.cos(turn) * out, at.x, y, at.z];
}

export const mapHome = (aspect: number) => mapShot(0, 0, 0, rad(18), mapSize(aspect).view / 2 / HALF, aspect);
/** The tour of the map: left, middle and right part, each from its own side. */
export function mapTour(aspect: number): Shot[] {
  const { W, D, view } = mapSize(aspect), d = view / 2 / HALF;
  return [
    mapShot(-W * 0.25, -D * 0.1, rad(-26), rad(38), d * 0.62, aspect),
    mapShot(W * 0.05, D * 0.1, 0, rad(32), d * 0.55, aspect),
    mapShot(W * 0.25, -D * 0.1, rad(26), rad(38), d * 0.62, aspect),
  ];
}
