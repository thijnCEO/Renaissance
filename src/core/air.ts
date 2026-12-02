// Layer 2 air: the push of moving air on every face of every part.
//
// Nothing here knows what a part "is". It gets a list of faces (centre, outward normal, area) and the
// air moving past each one, and returns the forces. A wing, a falling sheet, a ball and a turbine blade
// all go through the same code; what they do differs only because their faces differ.
//
// Model v1 (session 4) — "per-face", each face on its own:
//  • Pressure. A face turned into the oncoming air stops it and feels the pressure of stopping it:
//    p = q·cos²θ, with q = ½ρU² the dynamic pressure and θ the angle between the face and the flow
//    (Newton's impact idea, capped at full stagnation, Cp = 1 head-on). Faces turned away from the flow
//    sit in the wake and feel no push in v1. Checks against measured drag (Hoerner, *Fluid-Dynamic Drag*):
//    a ball gets C_d = 0.50 (measured 0.47 below Re ≈ 3×10⁵); a flat plate face-on gets C_d = 1.0
//    (measured 1.17 — the missing 15 % is the suction behind it, which v1 leaves out).
//  • Friction. Air sliding along a face drags it along: τ = ½ρU_t²·C_f, with C_f from the boundary-layer
//    results for a flat plate (Blasius 1.328/√Re laminar, Schlichting's mixed formula turbulent).
//  • Relative wind at each face = wind − (body velocity + ω × r). Because of the ω × r part a spinning
//    blade "runs away" from the wind and a tumbling sheet is slowed by the air (rotational damping).
//
// What v1 can't do, and why (needs faces that see each other — the coupled flow model, next step):
// air speeding up over a curved or tilted top (suction), so camber lift and the ~2π·α lift of a thin
// surface at small angles are missing (v1 gives a tilted plate a push ∝ sin²α, far too little at small
// angles); the centre of pressure moving toward the front edge (which makes falling sheets flutter);
// one part shielding another from the wind; stall. See HANDOFF §0 "Air model".

import type { Vec3 } from './math';

/** Faces of one rigid body (or a whole model), in one frame, metres. */
export interface Faces {
  count: number;
  /** centres, xyz per face */
  c: Float64Array;
  /** unit outward normals (out of the material into the air), xyz per face */
  n: Float64Array;
  /** areas, m² */
  a: Float64Array;
  /** which part each face belongs to (index into `parts`) */
  part: Int32Array;
  parts: string[];
  /** the body's largest size, m — the distance air travels along it, for the Reynolds number */
  length: number;
}

export interface AirProps {
  /** density, kg/m³ */
  rho: number;
  /** dynamic viscosity, Pa·s */
  mu: number;
}

export interface AirLoad {
  /** total force, N (in the faces' frame) */
  F: Vec3;
  /** total moment about `origin`, N·m */
  M: Vec3;
  /** pressure coefficient of every face (p / q of the free stream) — for the wind-tunnel lens */
  cp?: Float64Array;
  /** force on each part, N — for per-part readouts */
  perPart?: Vec3[];
}

/** Skin-friction coefficient of a flat plate at Reynolds number Re (laminar below 5×10⁵, then
 *  Schlichting's mixed laminar/turbulent plate, which joins the laminar value with no jump). */
export function skinFriction(Re: number): number {
  const lam = 1.328 / Math.sqrt(Math.max(Re, 1));
  return Re < 5e5 ? lam : Math.max(lam, 0.455 / Math.log10(Re) ** 2.58 - 1700 / Re);
}

export interface AirOptions {
  /** fill `cp` (pressure of every face) */
  cp?: boolean;
  /** fill `perPart` */
  perPart?: boolean;
  /** scale the impact pressure part by part (1 = all of it); friction is never scaled */
  pressureScale?: Float64Array;
  /** scale the impact pressure face by face (on top of pressureScale) */
  faceScale?: Float64Array;
}

/**
 * Forces of moving air on every face.
 * @param wind  air velocity far away, m/s (faces' frame)
 * @param vel   velocity of the frame's `origin`, m/s
 * @param omega angular velocity, rad/s
 * @param origin the point the body turns about and moments are taken about (its centre of mass), m
 */
export function airLoad(f: Faces, air: AirProps, wind: Vec3, vel: Vec3, omega: Vec3, origin: Vec3, opts: AirOptions = {}): AirLoad {
  const out: AirLoad = { F: [0, 0, 0], M: [0, 0, 0] };
  if (opts.cp) out.cp = new Float64Array(f.count);
  if (opts.perPart) out.perPart = f.parts.map(() => [0, 0, 0] as Vec3);
  if (air.rho <= 0 || f.count === 0) return out;
  // Reynolds number on the free-stream speed seen by the body's centre (one number per body per call)
  const u0x = wind[0] - vel[0], u0y = wind[1] - vel[1], u0z = wind[2] - vel[2];
  const U0 = Math.hypot(u0x, u0y, u0z);
  const Cf = skinFriction((air.rho * Math.max(U0, 1e-6) * f.length) / air.mu);
  const q0 = 0.5 * air.rho * U0 * U0;
  const { c, n, a } = f;
  let Fx = 0, Fy = 0, Fz = 0, Mx = 0, My = 0, Mz = 0;
  for (let i = 0; i < f.count; i++) {
    const i3 = i * 3;
    const rx = c[i3] - origin[0], ry = c[i3 + 1] - origin[1], rz = c[i3 + 2] - origin[2];
    // air velocity relative to this face: wind − (v + ω × r)
    const ux = wind[0] - (vel[0] + omega[1] * rz - omega[2] * ry);
    const uy = wind[1] - (vel[1] + omega[2] * rx - omega[0] * rz);
    const uz = wind[2] - (vel[2] + omega[0] * ry - omega[1] * rx);
    const U2 = ux * ux + uy * uy + uz * uz;
    if (U2 < 1e-12) continue;
    const nx = n[i3], ny = n[i3 + 1], nz = n[i3 + 2];
    const un = ux * nx + uy * ny + uz * nz;           // < 0: air flows into the face
    // pressure: q·cos²θ on faces turned into the flow, pushing into the material (−n)
    let p = 0;
    if (un < 0) p = 0.5 * air.rho * un * un;            // = q·cos²θ
    if (opts.pressureScale) p *= opts.pressureScale[f.part[i]];
    if (opts.faceScale) p *= opts.faceScale[i];
    let fx = -nx * p * a[i], fy = -ny * p * a[i], fz = -nz * p * a[i];
    // friction: along the air sliding past the face
    const tx = ux - un * nx, ty = uy - un * ny, tz = uz - un * nz;
    const Ut2 = tx * tx + ty * ty + tz * tz;
    if (Ut2 > 1e-12) {
      const s = (0.5 * air.rho * Math.sqrt(Ut2) * Cf * a[i]);
      fx += tx * s; fy += ty * s; fz += tz * s;
    }
    Fx += fx; Fy += fy; Fz += fz;
    Mx += ry * fz - rz * fy; My += rz * fx - rx * fz; Mz += rx * fy - ry * fx;
    if (out.cp) out.cp[i] = q0 > 0 ? p / q0 : 0;
    if (out.perPart) { const pp = out.perPart[f.part[i]]; pp[0] += fx; pp[1] += fy; pp[2] += fz; }
  }
  out.F = [Fx, Fy, Fz];
  out.M = [Mx, My, Mz];
  return out;
}
