/** The person asked for less motion: 3D views then jump instead of gliding. */
export const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
