// Warping: push or pull a point of a part's surface, and let the surface around it follow.
//
// What it is, physically: a change of shape — like beating a dent into sheet metal, raising a boss on a
// casting, or bending a pane's corner over. The warped surface IS the part from then on: its volume,
// mass, balance point, collisions, cuts and the air it meets all come from the new shape (core/cuts.ts
// builds the solid; nothing else knows a warp happened).
//
// One warp: a point on the surface (`at`, the part's own frame, mm), how far it moves (`move`, mm), and
// how far the pull spreads (`radius`, mm) with a falloff `curve`. Every corner of the surface within the
// radius moves by move × weight(distance / radius). Radius 0 moves only the corner exactly at `at` —
// straight edges stay straight (a square pane's corner dragged to the middle gives a triangle).
// `through`: distance is measured from the line through `at` along the surface's normal there, so a
// thin pane's front and back move together (it bends as a whole); off, from the point itself, so only
// the surface near it moves (a hump on a thick block).

import type { Vec3 } from './math';

export type WarpCurve = 'smooth' | 'round' | 'sharp' | 'linear' | 'flat';

export interface Warp {
  id: string;
  /** the picked point on the surface, part frame, mm */
  at: Vec3;
  /** the surface's outward normal at that point, part frame (unit) */
  normal: Vec3;
  /** how far the point moves, part frame, mm */
  move: Vec3;
  /** how far the pull spreads, mm (0 = only the corner at `at`) */
  radius: number;
  curve: WarpCurve;
  /** measure the spread from the line through `at` along the normal (moves front and back of a pane together) */
  through: boolean;
}

export const WARP_CURVES: { id: WarpCurve; label: string; hint: string }[] = [
  { id: 'smooth', label: 'Smooth', hint: 'A soft hill or dent: flat at the top and blending flat into the surface at the edge.' },
  { id: 'round', label: 'Round', hint: 'A dome: round on top, meeting the surface at an angle at the edge.' },
  { id: 'sharp', label: 'Sharp', hint: 'A peak: pointed at the middle, easing into the surface.' },
  { id: 'linear', label: 'Straight (cone)', hint: 'Straight slopes from the point to the edge: a cone or a pyramid.' },
  { id: 'flat', label: 'Flat (plateau)', hint: 'Everything inside the radius moves the same: a raised boss or a sunk pocket with steep walls.' },
];

/** How much of the move a corner at distance d gets (1 at the point, 0 at the radius and beyond). */
export function warpWeight(d: number, radius: number, curve: WarpCurve): number {
  if (radius <= 0) return d <= POINT_TOL_MM ? 1 : 0;
  const x = d / radius;
  if (x >= 1) return 0;
  switch (curve) {
    case 'smooth': { const t = 1 - x; return t * t * (3 - 2 * t); }
    case 'round': return Math.sqrt(1 - x * x);
    case 'sharp': return (1 - x) * (1 - x);
    case 'linear': return 1 - x;
    case 'flat': return 1;
  }
}

/** Radius 0 moves corners within this distance of the point (they are the same corner). */
export const POINT_TOL_MM = 1e-3;

/** Distance of p from the warp's point (or from its line along the normal, `through`). */
export function warpDistance(w: Warp, p: Vec3): number {
  const dx = p[0] - w.at[0], dy = p[1] - w.at[1], dz = p[2] - w.at[2];
  if (!w.through) return Math.hypot(dx, dy, dz);
  const n = w.normal, l = Math.hypot(n[0], n[1], n[2]) || 1;
  const s = (dx * n[0] + dy * n[1] + dz * n[2]) / l;
  return Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - s * s));
}

/** Where a surface corner at p ends up after all warps (each measured on the unwarped shape). */
export function warpPoint(warps: Warp[], p: Vec3): Vec3 {
  const out: Vec3 = [p[0], p[1], p[2]];
  for (const w of warps) {
    const k = warpWeight(warpDistance(w, p), w.radius, w.curve);
    if (k === 0) continue;
    out[0] += k * w.move[0]; out[1] += k * w.move[1]; out[2] += k * w.move[2];
  }
  return out;
}

/** How fine the surface must be for the warps to show their curve: about a fifth of the smallest radius
 *  (a radius-0 warp needs no new corners — it moves an existing one). null = no refining needed. */
export function warpEdgeLength(warps: Warp[], size: number): number | null {
  const radii = warps.filter((w) => w.radius > 0 && Math.hypot(...w.move) > 0).map((w) => w.radius);
  if (!radii.length) return null;
  return Math.max(0.5, size / 80, Math.min(...radii) / 5);
}
