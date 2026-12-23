/**
 * The 3D map takes the shape of its frame, so it fills it: width and depth in world units, and the height
 * of the view (in the same units) that shows all of it. About 15 pixels to a unit, on a phone as on a desk.
 */
export function mapSize(aspect: number) {
  const a = Math.min(3, Math.max(0.5, aspect)), D = a < 0.95 ? 34 : 26, view = D * 0.95 + 1.8;
  return { W: Math.round(view * a * 0.95 - 1), D, view };
}
