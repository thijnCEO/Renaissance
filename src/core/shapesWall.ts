// Inside and outside radius of a hollow round part, each on its own (owner #158/#159): widen the outside and the bore
// stays where it is (the wall gets thicker), or open up the bore and the outside stays (the wall gets thinner).
//
// A hollow part is stored as its outside size plus one wall thickness measured inward (core/shapes.ts), so the inside
// follows from those two. Changing one radius while the other stays is therefore a change of both the size and the
// wall; mass, collisions, cuts and Play all read the same shape and wall, so they follow without anything special.

import { insetRadius, sidesOf, type Shape, type Shell } from './shapes';

/** The thinnest wall, mm (as the Inspector's wall field allows). */
export const MIN_WALL = 0.05;

export interface RadialWall {
  /** outside radius, mm (for a column with flat sides: centre to corner, like its Radius) */
  outer: number;
  /** inside radius, mm (centre to the inside corner for a column with flat sides) */
  inner: number;
  /** which number of the shape is the outside radius */
  key: 'radius' | 'tube';
  /** flat sides of a column (0 = round) */
  sides: number;
}

/** Inside and outside radius of a hollow round part: a tube or closed hollow cylinder (also with flat sides), a hollow
 *  ball, a hollow capsule, or a hollow ring's tube. Null for anything else (solid parts, boxes, cones, profiles…). */
export function radialWall(shape: Shape, shell: Shell): RadialWall | null {
  if (!shell.hollow) return null;
  const t = Math.max(0, shell.wall);
  switch (shape.kind) {
    case 'cylinder': { const n = sidesOf(shape.sides); return { outer: shape.radius, inner: Math.max(0, insetRadius(shape.radius, t, n)), key: 'radius', sides: n }; }
    case 'sphere':
    case 'capsule': return { outer: shape.radius, inner: Math.max(0, shape.radius - t), key: 'radius', sides: 0 };
    case 'torus': { const r = Math.min(shape.tube, shape.radius); return { outer: r, inner: Math.max(0, r - t), key: 'tube', sides: 0 }; }
    default: return null;
  }
}

/** the wall that puts the inside at `inner` when the outside is `outer` (for flat sides the wall is measured across
 *  a flat, the radii to the corners) */
const wallBetween = (outer: number, inner: number, sides: number) => (outer - inner) * (sides ? Math.cos(Math.PI / sides) : 1);

/** The outside radius set to `outer`; the inside stays where it is (the wall grows or shrinks by the difference). The
 *  outside can't go closer to the inside than the thinnest wall. */
export function withOuter(shape: Shape, shell: Shell, outer: number): { shape: Shape; shell: Shell } | null {
  const w = radialWall(shape, shell);
  if (!w) return null;
  let o = Math.max(outer, w.inner + MIN_WALL / (w.sides ? Math.cos(Math.PI / w.sides) : 1));
  if (shape.kind === 'torus') o = Math.min(o, shape.radius);   // a ring's tube can't be wider than the ring itself
  return { shape: { ...shape, [w.key]: o } as Shape, shell: { ...shell, wall: Math.max(MIN_WALL, wallBetween(o, w.inner, w.sides)) } };
}

/** The inside radius set to `inner`; the outside stays (the wall grows or shrinks). The inside stays at least the
 *  thinnest wall inside the outside, and is never below 0. */
export function withInner(shape: Shape, shell: Shell, inner: number): { shape: Shape; shell: Shell } | null {
  const w = radialWall(shape, shell);
  if (!w) return null;
  const wall = Math.max(MIN_WALL, wallBetween(w.outer, Math.max(0, inner), w.sides));
  return { shape, shell: { ...shell, wall: Math.min(wall, wallBetween(w.outer, 0, w.sides)) } };
}
