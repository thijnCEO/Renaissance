// Smoke lines for the wind tunnel (owner #139, second half): where the air goes round the model, traced through the solved
// air of every body (core/flowField.ts). A rake of smoke nozzles sits upstream of the model, as in a real smoke tunnel; each
// line follows the air from its nozzle until it is well past the model. Along each line it records how fast the air is
// going (as a share of the wind) and how long the air took to get there, so the page can colour the line by speed and send
// puffs along it at the air's own pace.
//
// Nothing here knows what the model is: the lines bend only because the solved air bends.

import { perturbation, type Field } from './flowField';
import type { Vec3 } from './math';

/** One body's solved air, placed in the world: its field (body frame, m), its turn (body → world) and its centre (m). */
export interface PlacedField { field: Field; q: [number, number, number, number]; com: Vec3 }

export interface SmokeLine {
  /** points along the line, world mm (x, y, z, …) */
  points: Float32Array;
  /** air speed at each point ÷ the wind speed */
  speed: Float32Array;
  /** seconds the air took to get from the nozzle to each point, at a wind of 1 m/s (scale by 1/wind for the real time) */
  time: Float32Array;
}

/** turn v by quaternion q (or its inverse) */
function turn(q: PlacedField['q'], v: Vec3, inverse = false): Vec3 {
  const [x, y, z, w0] = q, w = inverse ? -w0 : w0;
  // v + 2w(u × v) + 2u × (u × v), u = (x, y, z); the inverse turns the other way (−w)
  const cx = y * v[2] - z * v[1], cy = z * v[0] - x * v[2], cz = x * v[1] - y * v[0];
  return [
    v[0] + 2 * (w * cx + y * cz - z * cy),
    v[1] + 2 * (w * cy + z * cx - x * cz),
    v[2] + 2 * (w * cz + x * cy - y * cx),
  ];
}

/** Where the model is (world, m): the corners of a box round every body's panels, and its largest size. */
export function modelBox(fields: PlacedField[]): { lo: Vec3; hi: Vec3; size: number } {
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const b of fields) {
    const v = b.field.m.v;
    for (let i = 0; i < v.length; i += 3) {
      const p = turn(b.q, [v[i], v[i + 1], v[i + 2]]);
      for (let k = 0; k < 3; k++) { const x = p[k] + b.com[k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
    }
  }
  return { lo, hi, size: Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-3) };
}

/** The smoke rake: nozzles in a plane upstream of the model, across the wind (+X). Three upright rows (the middle and either
 *  side, where a wing's tips are) and one level row through the middle. */
export function rake(box: { lo: Vec3; hi: Vec3; size: number }, perRow = 9): Vec3[] {
  const L = box.size, x = box.lo[0] - 0.6 * L;
  const pad = 0.15 * L;
  const y0 = box.lo[1] - pad, y1 = box.hi[1] + pad, z0 = box.lo[2] - pad, z1 = box.hi[2] + pad;
  const ym = (box.lo[1] + box.hi[1]) / 2, zm = (box.lo[2] + box.hi[2]) / 2;
  const at = (a: number, b: number, i: number) => a + ((b - a) * (i + 0.5)) / perRow;
  const out: Vec3[] = [];
  for (const z of [zm, zm + 0.35 * (box.hi[2] - box.lo[2]), zm - 0.35 * (box.hi[2] - box.lo[2])])
    for (let i = 0; i < perRow; i++) out.push([x, at(y0, y1, i), z]);
  for (let i = 0; i < perRow; i++) { const z = at(z0, z1, i); if (Math.abs(z - zm) > 1e-9 * L) out.push([x, ym, z]); }
  return out;
}

/** The air's velocity at P (world, m/s): the wind plus what every body does to it. */
export function airAt(fields: PlacedField[], wind: Vec3, P: Vec3, g: Vec3 = [0, 0, 0]): Vec3 {
  const v: Vec3 = [wind[0], wind[1], wind[2]];
  for (const b of fields) {
    const p = turn(b.q, [P[0] - b.com[0], P[1] - b.com[1], P[2] - b.com[2]], true);
    const d = turn(b.q, perturbation(b.field, p, g));
    v[0] += d[0]; v[1] += d[1]; v[2] += d[2];
  }
  return v;
}

/** Most the drawn air may speed up, × the wind. Right on a sharp edge, or on the edge of a wake sheet (a tip vortex), the
 *  ideal air's speed has no limit; real air there is slowed by its own friction, so the drawn line just keeps its way. */
export const MAX_SPEED = 3;

/** Trace each nozzle's line. Steps are short near the model (1/80 of its size) and longer away from it (up to 1/8): the
 *  air bends only near the model. A line ends well downstream (1.5 sizes past the model), where the air stops (a nose:
 *  the smoke splits there), or after `maxSteps`. */
export function trace(fields: PlacedField[], wind: Vec3, seeds: Vec3[], maxSteps = 600): SmokeLine[] {
  const U = Math.hypot(...wind);
  const box = modelBox(fields), L = box.size;
  const mid: Vec3 = [(box.lo[0] + box.hi[0]) / 2, (box.lo[1] + box.hi[1]) / 2, (box.lo[2] + box.hi[2]) / 2];
  const reach = Math.hypot(box.hi[0] - box.lo[0], box.hi[1] - box.lo[1], box.hi[2] - box.lo[2]) / 2;
  const endX = box.hi[0] + 1.5 * L, dsMin = L / 80, dsMax = L / 8;
  const g: Vec3 = [0, 0, 0];
  const dirAt = (P: Vec3): { d: Vec3; s: number } => {
    const v = airAt(fields, wind, P, g), s = Math.hypot(...v);
    return { d: s > 0 ? [v[0] / s, v[1] / s, v[2] / s] : [1, 0, 0], s: Math.min(s, MAX_SPEED * U) };
  };
  const out: SmokeLine[] = [];
  if (!(U > 0)) return out;
  for (const seed of seeds) {
    const pts: number[] = [], spd: number[] = [], tim: number[] = [];
    let P: Vec3 = [...seed], t = 0;
    for (let n = 0; n < maxSteps; n++) {
      const a = dirAt(P);
      pts.push(P[0] * 1000, P[1] * 1000, P[2] * 1000); spd.push(a.s / U); tim.push(t * U);
      if (P[0] > endX || a.s < 0.02 * U) break;
      // step: short near the model, longer away from it
      const away = Math.hypot(P[0] - mid[0], P[1] - mid[1], P[2] - mid[2]) - reach;
      const ds = Math.max(dsMin, Math.min(dsMax, 0.25 * away));
      // midpoint rule along the air's direction
      const Pm: Vec3 = [P[0] + 0.5 * ds * a.d[0], P[1] + 0.5 * ds * a.d[1], P[2] + 0.5 * ds * a.d[2]];
      const b = dirAt(Pm);
      P = [P[0] + ds * b.d[0], P[1] + ds * b.d[1], P[2] + ds * b.d[2]];
      t += ds / Math.max(b.s, 0.02 * U);
    }
    out.push({ points: Float32Array.from(pts), speed: Float32Array.from(spd), time: Float32Array.from(tim) });
  }
  return out;
}
