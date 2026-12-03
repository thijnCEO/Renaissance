// Coupled flow over a body's faces: every face changes the air at every other face.
//
// Physics: away from the thin boundary layer, air at these speeds behaves as an incompressible,
// frictionless ("potential") flow. Its velocity is the gradient of a potential φ that obeys Laplace's
// equation, and the air may not pass through the body's surface. We solve that on the body's own faces
// (a panel method, Katz & Plotkin *Low-Speed Aerodynamics* ch. 12, Dirichlet form): each face carries a
// source (σ = the air's speed into the face) and a doublet μ (unknown). Requiring the potential inside
// the body to stay undisturbed gives one equation per face; every face appears in every equation — that
// is how a curved top makes the air over it go faster. Pressure then follows from Bernoulli:
// p = ½ρ(|Q∞|² − |V|²). Lift needs one more physical fact: air can't turn around a sharp edge it is
// leaving (the Kutta condition), so a thin sheet of turning air (the wake) leaves every sharp edge that
// points downstream. Which edges those are depends on where the air comes from — never on what a part is.
//
// Linear in the motion: the onset flow is Q∞(r) = Q + r × ω (body frame), so the solution is a sum of six
// solutions (three directions of travel, three axes of spin). They are solved once per wake layout and
// summed every step.

import { LU_WASM } from './luWasm';
import type { Vec3 } from './math';

/** Triangles of one closed body, frame metres. */
export interface PanelMesh {
  count: number;
  /** vertices: 9 per panel (A, B, C), counter-clockwise seen from outside */
  v: Float64Array;
  c: Float64Array;
  n: Float64Array;
  a: Float64Array;
  part: Int32Array;
  /** panels sharing each edge: [panelA, panelB, vertexIndex0, vertexIndex1] per edge (vertex = welded id) */
  edges: Int32Array;
  /** neighbour panels across each of the 3 edges (−1 = none), 3 per panel */
  nbr: Int32Array;
  size: number;
  /** typical panel size, m */
  h: number;
  /** each panel's three corners, as numbers shared by the panels that meet there; and how many corners there are */
  tri: Int32Array; corners: number;
}

const FOUR_PI = 4 * Math.PI;

/** Solid angle of triangle ABC seen from P (Van Oosterom & Strackee 1983): positive when P is behind
 *  the triangle (on the side opposite its counter-clockwise normal). */
export function solidAngle(px: number, py: number, pz: number, v: Float64Array, o: number): number {
  const ax = v[o] - px, ay = v[o + 1] - py, az = v[o + 2] - pz;
  const bx = v[o + 3] - px, by = v[o + 4] - py, bz = v[o + 5] - pz;
  const cx = v[o + 6] - px, cy = v[o + 7] - py, cz = v[o + 8] - pz;
  const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), lc = Math.hypot(cx, cy, cz);
  const num = ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  const den = la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (ax * cx + ay * cy + az * cz) * lb + (bx * cx + by * cy + bz * cz) * la;
  return 2 * Math.atan2(num, den);
}

/** ∫ dS / r over triangle ABC from P (exact, flat triangle). */
export function sourceIntegral(px: number, py: number, pz: number, v: Float64Array, o: number, nx: number, ny: number, nz: number): number {
  // distance of P above the plane (along n) and the solid angle term
  const z = (px - v[o]) * nx + (py - v[o + 1]) * ny + (pz - v[o + 2]) * nz;
  let sum = 0;
  for (let k = 0; k < 3; k++) {
    const i = o + 3 * k, j = o + 3 * ((k + 1) % 3);
    const ex = v[j] - v[i], ey = v[j + 1] - v[i + 1], ez = v[j + 2] - v[i + 2];
    const d = Math.hypot(ex, ey, ez);
    if (d < 1e-15) continue;
    const ri = Math.hypot(px - v[i], py - v[i + 1], pz - v[i + 2]);
    const rj = Math.hypot(px - v[j], py - v[j + 1], pz - v[j + 2]);
    // signed in-plane distance from the edge line to P (positive inside a counter-clockwise triangle)
    const qx = px - v[i], qy = py - v[i + 1], qz = pz - v[i + 2];
    // (e × n) points out of the triangle across this edge
    const ox = ey * nz - ez * ny, oy = ez * nx - ex * nz, oz = ex * ny - ey * nx;
    const h = -(qx * ox + qy * oy + qz * oz) / d;
    const den = ri + rj - d;
    if (den > 1e-15) sum += h * Math.log((ri + rj + d) / den);
  }
  // the solid angle seen from P, positive on the normal side
  const om = -solidAngle(px, py, pz, v, o);
  return sum - z * om;
}

/** Does a ray from P along d hit any panel (other than the two given)? Möller–Trumbore. */
function rayHits(m: PanelMesh, px: number, py: number, pz: number, d: Vec3, skipA: number, skipB: number): boolean {
  const v = m.v;
  for (let t = 0; t < m.count; t++) {
    if (t === skipA || t === skipB) continue;
    const o = 9 * t;
    const e1x = v[o + 3] - v[o], e1y = v[o + 4] - v[o + 1], e1z = v[o + 5] - v[o + 2];
    const e2x = v[o + 6] - v[o], e2y = v[o + 7] - v[o + 1], e2z = v[o + 8] - v[o + 2];
    const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x;
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-14) continue;
    const f = 1 / det, sx = px - v[o], sy = py - v[o + 1], sz = pz - v[o + 2];
    const u = f * (sx * hx + sy * hy + sz * hz);
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const w = f * (d[0] * qx + d[1] * qy + d[2] * qz);
    if (w < 0 || u + w > 1) continue;
    if (f * (e2x * qx + e2y * qy + e2z * qz) > 1e-6) return true;
  }
  return false;
}

function skimsBody(m: PanelMesh, verts: Float64Array, i0: number, i1: number, d: Vec3): boolean {
  const ax = verts[3 * i0], ay = verts[3 * i0 + 1], az = verts[3 * i0 + 2];
  const ex = verts[3 * i1] - ax, ey = verts[3 * i1 + 1] - ay, ez = verts[3 * i1 + 2] - az;
  const el = Math.hypot(ex, ey, ez) || 1e-12;
  const mx = ax + ex / 2, my = ay + ey / 2, mz = az + ez / 2;
  let px = ey * d[2] - ez * d[1], py = ez * d[0] - ex * d[2], pz = ex * d[1] - ey * d[0];
  const pl = Math.hypot(px, py, pz);
  if (pl < 1e-12) return false;
  px /= pl; py /= pl; pz /= pl;
  const h = m.h;
  for (let t = 0; t < m.count; t++) {
    const cx = m.c[3 * t] - mx, cy = m.c[3 * t + 1] - my, cz = m.c[3 * t + 2] - mz;
    const s = cx * d[0] + cy * d[1] + cz * d[2];
    if (s <= h || s > m.size) continue;
    if (Math.abs((cx * ex + cy * ey + cz * ez) / el) > el / 2 + h) continue;
    if (Math.abs(cx * px + cy * py + cz * pz) < h) return true;
  }
  return false;
}

// ─── Solving ───────────────────────────────────────────────────────────────

/**
 * LU factorisation with partial pivoting, in place (row-major n×n). The costliest step of the air (n³).
 * Done by a small WebAssembly routine with vector instructions (scripts/wasm/lu.ts; timings in HANDOFF §0);
 * where the browser can't run it, by the plain loop below. Same method, answers equal to rounding.
 */
export function luFactor(A: Float64Array, n: number): Int32Array {
  const w = luWasm();
  if (!w) return luFactorPlain(A, n);
  // [A | pivots | scratch] in the routine's own memory, starting after its first page
  const base = 65536, aBytes = n * n * 8, pivAt = base + aBytes, workAt = (pivAt + n * 4 + 15) & ~15, end = workAt + (n * 32 + 128) * 8;
  const have = w.memory.buffer.byteLength;
  if (end > have) { try { w.memory.grow(Math.ceil((end - have) / 65536)); } catch { return luFactorPlain(A, n); } }
  new Float64Array(w.memory.buffer, base, n * n).set(A.length === n * n ? A : A.subarray(0, n * n));
  w.lu(base, n, pivAt, workAt);
  A.set(new Float64Array(w.memory.buffer, base, n * n));
  return new Int32Array(w.memory.buffer, pivAt, n).slice();
}
let luModule: { lu: (a: number, n: number, piv: number, work: number) => void; memory: WebAssembly.Memory } | null | undefined;
function luWasm() {
  if (luModule === undefined) {
    try {
      const bytes = Uint8Array.from(atob(LU_WASM), (c) => c.charCodeAt(0)), memory = new WebAssembly.Memory({ initial: 2 });
      const inst = new WebAssembly.Instance(new WebAssembly.Module(bytes), { env: { memory } });
      luModule = { lu: inst.exports.lu as (a: number, n: number, piv: number, work: number) => void, memory };
    } catch { luModule = null; }       // no vector instructions here
  }
  return luModule;
}
export function luFactorPlain(A: Float64Array, n: number): Int32Array {
  const piv = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    let p = k, mx = Math.abs(A[k * n + k]);
    for (let i = k + 1; i < n; i++) { const v = Math.abs(A[i * n + k]); if (v > mx) { mx = v; p = i; } }
    piv[k] = p;
    if (p !== k) for (let j = 0; j < n; j++) { const t = A[k * n + j]; A[k * n + j] = A[p * n + j]; A[p * n + j] = t; }
    const d = A[k * n + k] || 1e-300;
    for (let i = k + 1; i < n; i++) {
      const f = (A[i * n + k] /= d);
      if (f === 0) continue;
      const ri = i * n, rk = k * n;
      for (let j = k + 1; j < n; j++) A[ri + j] -= f * A[rk + j];
    }
  }
  return piv;
}
export function luSolve(A: Float64Array, n: number, piv: Int32Array, b: Float64Array) {
  for (let k = 0; k < n; k++) { const p = piv[k]; if (p !== k) { const t = b[k]; b[k] = b[p]; b[p] = t; } }
  for (let i = 0; i < n; i++) { let s = b[i]; const r = i * n; for (let j = 0; j < i; j++) s -= A[r + j] * b[j]; b[i] = s; }
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; const r = i * n; for (let j = i + 1; j < n; j++) s -= A[r + j] * b[j]; b[i] = s / A[r + i]; }
}

/** Onset flow of basis k at point r: k = 0..2 travel (air arriving along +x/+y/+z), 3..5 spin (r × e). */
function basis(k: number, rx: number, ry: number, rz: number): Vec3 {
  switch (k) {
    case 0: return [1, 0, 0];
    case 1: return [0, 1, 0];
    case 2: return [0, 0, 1];
    case 3: return [0, rz, -ry];        // r × x̂
    case 4: return [-rz, 0, rx];        // r × ŷ
    default: return [ry, -rx, 0];       // r × ẑ
  }
}

/** Spin of the oncoming air relative to its travel, 1/m: ω/|Q| (body frame). The air reaching a point r
 *  moves along Q̂ + r × Ω — a spinning part meets the air of its own motion, so its wake leaves along that
 *  and winds into a spiral downstream (the air carried past a part that keeps turning). Zero: straight. */
export type Spin = Vec3;
const NO_SPIN: Spin = [0, 0, 0];
/** Direction of the air at r: Q̂ + r × Ω, unit. */
export function airDir(dir: Vec3, spin: Spin, x: number, y: number, z: number): Vec3 {
  const qx = dir[0] + (y * spin[2] - z * spin[1]), qy = dir[1] + (z * spin[0] - x * spin[2]), qz = dir[2] + (x * spin[1] - y * spin[0]);
  const l = Math.hypot(qx, qy, qz) || 1;
  return [qx / l, qy / l, qz / l];
}

/** A wake layout: the sharp edges air leaves from, for one direction of the oncoming air. */
/** `te`: the direction the trailing edge points (downstream along its faces): the bisector of a sharp
 *  edge, or the back face's normal for a blunt tail. */
export interface WakeEdge {
  up: number; down: number; v0: Vec3; v1: Vec3; te?: Vec3;
  /** a thin trailing edge: a sharp wedge (faces within THIN_EDGE_DEG of folding flat on each other) or a
   *  thin blunt tail shed top-and-bottom. Only there can air leave smoothly (Kutta); at a square corner of
   *  a thick body it breaks away. */
  thin?: boolean;
}
export const THIN_EDGE_DEG = 40;

/** Minimum angle between the faces at an edge for it to count as sharp (air can't follow it). */
export const SHARP_EDGE_DEG = 30;
/** An edge sheds a wake when the oncoming air leaves past it: the direction halfway between its two
 *  faces points downstream within this angle. */
export const TRAILING_WITHIN_DEG = 75;

/** A blunt tail thinner than this fraction of the body's size sheds one wake (top to bottom), not two. */
export const THIN_BASE_FRACTION = 0.15;
/** …and only if that back face is a strip at least this many times longer than it is wide. */
export const THIN_BASE_ELONGATION = 3;
/** …and narrower than the faces leading to it are deep (a 2 mm tail behind a 40 mm chord), times this.
 *  Without it a blade facing the wind flat (its 40 mm back face, 2 mm sides) passed as a "thin tail"
 *  on a 518 mm rotor, and its back face was left enclosed by wakes (session 5b). */
export const THIN_BASE_DEPTH = 1;

/** …and only if it really is a back face: its outward direction points downstream within 60°. Without this, two
 *  neighbouring pieces of one sharp trailing edge were taken for the two rims of a blunt tail (the "back face" being the
 *  wing's whole upper side) as soon as the pieces were short, and the wing lost all its lift (session 7). */
export const BASE_FACING = 0.5;

/**
 * Sharp edges the air leaves from, coming from direction `dir` (unit, the way the air moves).
 * A blunt tail (a sheet's square back edge) has two such edges with a narrow face between them that
 * faces downstream. Air leaving the top and the bottom meets behind that face, so the two edges shed
 * one wake whose strength is the difference between the top and bottom faces — otherwise the turning
 * of the air (and the lift) would leak through the gap. A wide back face (a sheet falling face-on) keeps
 * one wake per edge: the air breaks away all around it.
 */
export function trailingEdges(m: PanelMesh, dir: Vec3, verts: Float64Array, spin: Spin = NO_SPIN): { wakes: WakeEdge[]; ties: [number, number, number][]; dead: DeadAir[] } {
  const ties: [number, number, number][] = [];
  const raw = rawTrailingEdges(m, dir, verts, spin);
  const n = m.n, dotN = (a: number, b: number) => n[3 * a] * n[3 * b] + n[3 * a + 1] * n[3 * b + 1] + n[3 * a + 2] * n[3 * b + 2];
  const facing = (a: number) => { const d = airDir(dir, spin, m.c[3 * a], m.c[3 * a + 1], m.c[3 * a + 2]); return n[3 * a] * d[0] + n[3 * a + 1] * d[1] + n[3 * a + 2] * d[2]; };
  const cosSharp = Math.cos((SHARP_EDGE_DEG * Math.PI) / 180);
  const mid = (w: WakeEdge): Vec3 => [(w.v0[0] + w.v1[0]) / 2, (w.v0[1] + w.v1[1]) / 2, (w.v0[2] + w.v1[2]) / 2];
  const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // the face on the downstream side of each edge, and its smooth patch (flood fill)
  const patchOf = new Map<number, Set<number>>();
  const patch = (start: number) => {
    let set = patchOf.get(start);
    if (set) return set;
    set = new Set([start]);
    const stack = [start];
    while (stack.length) {
      const i = stack.pop()!;
      for (let k = 0; k < 3; k++) { const j = m.nbr[3 * i + k]; if (j >= 0 && !set.has(j) && dotN(i, j) > cosSharp) { set.add(j); stack.push(j); } }
    }
    for (const i of set) patchOf.set(i, set);
    return set;
  };
  // how deep the smooth face leading to an edge is, across the edge (in its own plane): a blade's chord
  const depth = (side: number, ux: number, uy: number, uz: number) => {
    const dx = n[3 * side + 1] * uz - n[3 * side + 2] * uy, dy = n[3 * side + 2] * ux - n[3 * side] * uz, dz = n[3 * side] * uy - n[3 * side + 1] * ux;
    let lo = Infinity, hi = -Infinity;
    for (const t of patch(side)) for (let k = 0; k < 9; k += 3) { const x = m.v[9 * t + k] * dx + m.v[9 * t + k + 1] * dy + m.v[9 * t + k + 2] * dz; lo = Math.min(lo, x); hi = Math.max(hi, x); }
    return hi - lo;
  };
  const used = new Set<number>(), out: WakeEdge[] = [];
  raw.forEach((w, idx) => {
    if (used.has(idx)) return;
    const base = facing(w.up) > facing(w.down) ? w.up : w.down, side = base === w.up ? w.down : w.up;
    const P = patch(base);
    // the matching edge on the other side of the same back face
    let best = -1, bestD = Infinity;
    if (facing(base) > BASE_FACING) raw.forEach((o, j) => {
      if (j === idx || used.has(j)) return;
      const ob = P.has(o.up) ? o.up : P.has(o.down) ? o.down : -1;
      if (ob < 0) return;
      const os = ob === o.up ? o.down : o.up;
      if (dotN(os, side) > -0.5) return;            // must be the opposite side (top ↔ bottom), not a tip
      const d = dist(mid(o), mid(w));
      if (d < bestD) { bestD = d; best = j; }
    });
    // a sheet's tail is a long thin strip (much longer along the edge than it is wide); a rod's round end is not
    const ex = w.v1[0] - w.v0[0], ey = w.v1[1] - w.v0[1], ez = w.v1[2] - w.v0[2], el = Math.hypot(ex, ey, ez) || 1;
    let lo = Infinity, hi = -Infinity;
    for (const t of P) for (let k = 0; k < 9; k += 3) { const x = (m.v[9 * t + k] * ex + m.v[9 * t + k + 1] * ey + m.v[9 * t + k + 2] * ez) / el; lo = Math.min(lo, x); hi = Math.max(hi, x); }
    if (best >= 0 && bestD < THIN_BASE_FRACTION * m.size && hi - lo > THIN_BASE_ELONGATION * bestD && bestD < THIN_BASE_DEPTH * depth(side, ex / el, ey / el, ez / el)) {
      const o = raw[best];
      const other = P.has(o.up) ? o.down : o.up;
      used.add(idx); used.add(best);
      // both edges shed (air leaves the top edge and the bottom edge); the narrow back face sits in dead
      // air between the two sheets, so its strength is tied to the average of the faces above and below
      // (otherwise the back face soaks up the turning and the lift leaks away — measured: CL ≈ 0)
      const bn: Vec3 = [n[3 * base], n[3 * base + 1], n[3 * base + 2]];
      out.push({ ...w, te: bn, thin: true }, { ...o, te: bn, thin: true });
      const bw = P.has(w.up) ? w.up : w.down, bo = P.has(o.up) ? o.up : o.down;
      ties.push([bw, side, other], [bo, side, other]);
      return;
    }
    used.add(idx);
    out.push(w);
  });
  return { wakes: out, ties, dead: deadAirBases(m, out, facing, patch) };
}

/** A blunt back face in dead air: its panels take the mean strength (and pressure) of the rim panels. */
export interface DeadAir { base: number[]; rim: number[] }
/** A back face is dead air when air leaves (sheds) along at least this fraction of its rim. */
export const DEAD_AIR_RIM = 0.75;

/**
 * Blunt back faces (the flat end of a rod, a block's rear face) with air leaving all round their rim.
 * The wakes from the rim form a tube that closes the back face into a bag: raising every panel inside by
 * the same strength changes nothing outside it, so the solve has no way to pick a value (measured on the
 * turbine rotor: μ ≈ 10⁷ × size on the shaft's end, and the error leaked into the blades — flat blades
 * ran away to −4934 rpm). Physically the air there has torn away and sits still behind the face (dead air,
 * Hoerner ch. 3 "base drag"): it carries the pressure the air had where it left the rim, and no flow of its
 * own. So the face's strength is tied to the mean of the rim panels it touches, and its pressure likewise.
 */
function deadAirBases(m: PanelMesh, wakes: WakeEdge[], facing: (a: number) => number, patch: (start: number) => Set<number>): DeadAir[] {
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  const shed = new Set<string>();
  for (const w of wakes) if (!w.thin) shed.add(key(w.up, w.down));
  const done = new Set<Set<number>>(), out: DeadAir[] = [];
  for (const w of wakes) {
    if (w.thin) continue;
    const P = patch(facing(w.up) > facing(w.down) ? w.up : w.down);
    if (done.has(P)) continue;
    done.add(P);
    // rim of the patch: edges to panels outside it, by length; which of them shed
    let all = 0, shedLen = 0;
    const rim = new Set<number>();
    for (const i of P) for (let k = 0; k < 3; k++) {
      const j = m.nbr[3 * i + k];
      if (j < 0 || P.has(j)) continue;
      const o = 9 * i, a = 3 * k, b = 3 * ((k + 1) % 3);
      const len = Math.hypot(m.v[o + b] - m.v[o + a], m.v[o + b + 1] - m.v[o + a + 1], m.v[o + b + 2] - m.v[o + a + 2]);
      all += len;
      if (shed.has(key(i, j))) { shedLen += len; rim.add(j); }
    }
    if (all > 0 && shedLen >= DEAD_AIR_RIM * all && rim.size) out.push({ base: [...P], rim: [...rim] });
  }
  return out;
}

function rawTrailingEdges(m: PanelMesh, dir0: Vec3, verts: Float64Array, spin: Spin): WakeEdge[] {
  const out: WakeEdge[] = [];
  const cosSharp = Math.cos((SHARP_EDGE_DEG * Math.PI) / 180), cosTrail = Math.cos((TRAILING_WITHIN_DEG * Math.PI) / 180);
  for (let e = 0; e < m.edges.length; e += 4) {
    const p = m.edges[e], q = m.edges[e + 1];
    if (q < 0) continue;
    const n = m.n;
    const dot = n[3 * p] * n[3 * q] + n[3 * p + 1] * n[3 * q + 1] + n[3 * p + 2] * n[3 * q + 2];
    if (dot > cosSharp) continue;                         // smooth: air can follow it
    // convex? (the other face's centre lies behind this face's plane)
    const cx = m.c[3 * q] - m.c[3 * p], cy = m.c[3 * q + 1] - m.c[3 * p + 1], cz = m.c[3 * q + 2] - m.c[3 * p + 2];
    if (cx * n[3 * p] + cy * n[3 * p + 1] + cz * n[3 * p + 2] > 0) continue;
    const bx = n[3 * p] + n[3 * q], by = n[3 * p + 1] + n[3 * q + 1], bz = n[3 * p + 2] + n[3 * q + 2];
    const bl = Math.hypot(bx, by, bz);
    if (bl < 1e-9) continue;                               // a knife edge (zero thickness): shed both ways, skip
    const i0 = m.edges[e + 2], i1 = m.edges[e + 3];
    // the air this edge itself meets (a spinning part: mostly the air of its own motion)
    const dir = airDir(dir0, spin, (verts[3 * i0] + verts[3 * i1]) / 2, (verts[3 * i0 + 1] + verts[3 * i1 + 1]) / 2, (verts[3 * i0 + 2] + verts[3 * i1 + 2]) / 2);
    if ((bx * dir[0] + by * dir[1] + bz * dir[2]) / bl < cosTrail) continue;
    // air leaving here must have somewhere to go: an edge whose downstream path runs straight back into
    // the body (the upstream rim of a drilled hole, an inside corner of a slot) sheds nothing
    const mx = (verts[3 * i0] + verts[3 * i1]) / 2 + (bx / bl) * 1e-4, my = (verts[3 * i0 + 1] + verts[3 * i1 + 1]) / 2 + (by / bl) * 1e-4, mz = (verts[3 * i0 + 2] + verts[3 * i1 + 2]) / 2 + (bz / bl) * 1e-4;
    if (rayHits(m, mx, my, mz, dir, p, q)) continue;
    // …or skims straight back onto the body: surface lying just under its path downstream (air leaving the
    // upstream rim of a hole re-attaches on the far side; it isn't free to leave)
    if (skimsBody(m, verts, i0, i1, dir)) continue;
    out.push({ up: p, down: q, v0: [verts[3 * i0], verts[3 * i0 + 1], verts[3 * i0 + 2]], v1: [verts[3 * i1], verts[3 * i1 + 1], verts[3 * i1 + 2]], te: [bx / bl, by / bl, bz / bl], thin: dot < -Math.cos((THIN_EDGE_DEG * Math.PI) / 180) });
  }
  return out;
}

/** How far downstream (in body sizes) the wake is traced along the air before it continues straight. */
export const WAKE_TRACE_SIZES = 3;
/** Most steps per traced wake line (each step is a strip of two triangles in every equation). */
export const WAKE_MAX_STEPS = 96;

/**
 * A line of air leaving point p0: it moves with the oncoming air, dr/dt = Q̂ + r × Ω (t in metres of
 * travel along Q̂ when the spin is about the travel). Straight when nothing spins. Behind a spinning part
 * it winds into a helix whose pitch is set by the wind and the spin. Every line of one solve takes the
 * same time steps, so point k of every line is air that left the edge at the same moment: neighbouring
 * strips of the wake sheet meet exactly (lines cut at different lengths left stray vortex lines).
 * Steps start at half a panel for the fastest air and grow (the far wake matters less); after
 * WAKE_TRACE_SIZES body sizes the caller carries the sheet on straight to the far end.
 * Not included: the wake's own induced speed (a real turbine's wake slows and widens, a propeller's
 * speeds up and narrows) — a prescribed wake.
 */
function wakeLine(p0: Vec3, dir: Vec3, spin: Spin, m: PanelMesh, cache: Map<string, Vec3[]>): Vec3[] {
  const key = `${p0[0]},${p0[1]},${p0[2]}`;
  let pts = cache.get(key);
  if (pts) return pts;
  pts = [p0];
  const w = Math.hypot(spin[0], spin[1], spin[2]);
  if (w > 0) {
    const f = (q: Vec3): Vec3 => [dir[0] + (q[1] * spin[2] - q[2] * spin[1]), dir[1] + (q[2] * spin[0] - q[0] * spin[2]), dir[2] + (q[0] * spin[1] - q[1] * spin[0])];
    let p = p0, dt = m.h / 2 / (1 + w * m.size), t = 0;
    const reach = WAKE_TRACE_SIZES * m.size;
    for (let k = 0; k < WAKE_MAX_STEPS && t < reach; k++) {
      const k1 = f(p), k2 = f([p[0] + k1[0] * dt / 2, p[1] + k1[1] * dt / 2, p[2] + k1[2] * dt / 2]);
      const k3 = f([p[0] + k2[0] * dt / 2, p[1] + k2[1] * dt / 2, p[2] + k2[2] * dt / 2]), k4 = f([p[0] + k3[0] * dt, p[1] + k3[1] * dt, p[2] + k3[2] * dt]);
      p = [0, 1, 2].map((j) => p[j] + (dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])) as Vec3;
      pts.push(p);
      t += dt;
      dt = Math.min(dt * 1.15, m.size / 4 / (1 + w * m.size / 2));
    }
  }
  cache.set(key, pts);
  return pts;
}

export interface PanelSolution {
  /** doublet strength of each panel for each of the 6 basis motions (6 × N) */
  mu: Float64Array;
  /** dead-air back faces of thin blunt tails: [back face, panel above, panel below] */
  ties?: [number, number, number][];
  /** blunt back faces in dead air */
  dead?: DeadAir[];
  wakes: WakeEdge[];
  dir: Vec3;
  /** the spin the wakes were laid for (absent = none) and the sheets' length, m: to rebuild them (core/flowField.ts) */
  spin?: Spin; wakeLength?: number;
}

/** A wake triangle farther than this many times its own size from a panel counts as a point there. */
export const FAR_FIELD = 4;

/** The body's own panels acting on each other (doublets: A; sources: the right-hand sides of the six basis
 *  flows). The same for every wind direction and spin — only the wakes differ — so it is worked out once per
 *  body (half the cost of a solve on the turbine rotor). */
const bodyCache = new WeakMap<PanelMesh, { A: Float64Array; rhs: Float64Array[] }>();
function bodyInfluence(m: PanelMesh): { A: Float64Array; rhs: Float64Array[] } {
  let c = bodyCache.get(m);
  if (c) return c;
  const N = m.count;
  const A = new Float64Array(N * N);
  const rhs = Array.from({ length: 6 }, () => new Float64Array(N));
  const sig = Array.from({ length: 6 }, () => new Float64Array(N));
  for (let j = 0; j < N; j++) for (let k = 0; k < 6; k++) {
    const b = basis(k, m.c[3 * j], m.c[3 * j + 1], m.c[3 * j + 2]);
    // no air through the surface: the sources must cancel the onset flow's normal part, σ = −n·Q∞
    sig[k][j] = -(b[0] * m.n[3 * j] + b[1] * m.n[3 * j + 1] + b[2] * m.n[3 * j + 2]);
  }
  for (let i = 0; i < N; i++) {
    const px = m.c[3 * i], py = m.c[3 * i + 1], pz = m.c[3 * i + 2];
    for (let j = 0; j < N; j++) {
      // doublet: φ = μ·Ω/4π (Ω positive seen from inside); a panel seen from its own centre, inside: ½
      A[i * N + j] = i === j ? 0.5 : solidAngle(px, py, pz, m.v, 9 * j) / FOUR_PI;
      // source: φ = −σ/4π ∫dS/r
      const B = -sourceIntegral(px, py, pz, m.v, 9 * j, m.n[3 * j], m.n[3 * j + 1], m.n[3 * j + 2]) / FOUR_PI;
      for (let k = 0; k < 6; k++) rhs[k][i] -= B * sig[k][j];
    }
  }
  c = { A, rhs };
  bodyCache.set(m, c);
  return c;
}

/** For each basis flow: how much the oncoming air's own potential differs between the panel middles above and below a
 *  trailing edge. The narrow back face of a blunt tail takes the mean of the two sides (its tie), so its "middle" is
 *  the mean of theirs. */
export function jumpOffset(m: PanelMesh, w: WakeEdge, ties: [number, number, number][]): number[] {
  const at = (p: number): Vec3 => {
    const t = ties.find((x) => x[0] === p), q = t ? [t[1], t[2]] : [p];
    return [0, 1, 2].map((k) => q.reduce((s, x) => s + m.c[3 * x + k], 0) / q.length) as Vec3;
  };
  const u = at(w.up), d = at(w.down), x = (w.v0[0] + w.v1[0]) / 2, y = (w.v0[1] + w.v1[1]) / 2, z = (w.v0[2] + w.v1[2]) / 2;
  return [0, 1, 2, 3, 4, 5].map((k) => { const b = basis(k, x, y, z); return b[0] * (u[0] - d[0]) + b[1] * (u[1] - d[1]) + b[2] * (u[2] - d[2]); });
}

/** One trailing edge's wake: a doublet sheet that follows the air from each end of the edge (a spiral behind a spinning
 *  part), as triangles: corners (9 per triangle), and per triangle its centre, area × normal and the squared distance beyond
 *  which it counts as a point (7 per triangle). */
export function wakeSheet(m: PanelMesh, w: WakeEdge, dir: Vec3, spin: Spin, L: number, traces: Map<string, Vec3[]>): { wt: Float64Array; wc: Float64Array; nt: number } {
  // the sheet follows the air from each end of the edge (a spiral behind a spinning part); order the edge
  // like the upstream-side panel winds it, so the sheet's normal continues that panel's
  // the two lines can need different numbers of steps to get downstream: use the common traced part of
  // both, then carry on straight to the far end
  const l0 = wakeLine(w.v0, dir, spin, m, traces), l1 = wakeLine(w.v1, dir, spin, m, traces);
  const k = Math.min(l0.length, l1.length);
  const far = (p: Vec3): Vec3 => [p[0] + dir[0] * L, p[1] + dir[1] * L, p[2] + dir[2] * L];
  const t0 = [...l0.slice(0, k), far(l0[k - 1])], t1 = [...l1.slice(0, k), far(l1[k - 1])];
  const tris: Vec3[][] = [];
  for (let j = 0; j + 1 < t0.length; j++) tris.push([t1[j], t0[j], t0[j + 1]], [t1[j], t0[j + 1], t1[j + 1]]);
  // per wake triangle: corners, centre, area × normal, and its size² (for the far-field shortcut)
  const nt = tris.length, wt = new Float64Array(9 * nt), wc = new Float64Array(7 * nt);
  tris.forEach((t, q) => {
    wt.set(t[0], 9 * q); wt.set(t[1], 9 * q + 3); wt.set(t[2], 9 * q + 6);
    const ux = t[1][0] - t[0][0], uy = t[1][1] - t[0][1], uz = t[1][2] - t[0][2], vx = t[2][0] - t[0][0], vy = t[2][1] - t[0][1], vz = t[2][2] - t[0][2];
    const o = 7 * q;
    wc[o] = (t[0][0] + t[1][0] + t[2][0]) / 3; wc[o + 1] = (t[0][1] + t[1][1] + t[2][1]) / 3; wc[o + 2] = (t[0][2] + t[1][2] + t[2][2]) / 3;
    wc[o + 3] = (uy * vz - uz * vy) / 2; wc[o + 4] = (uz * vx - ux * vz) / 2; wc[o + 5] = (ux * vy - uy * vx) / 2;
    wc[o + 6] = FAR_FIELD ** 2 * Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, (vx - ux) ** 2 + (vy - uy) ** 2 + (vz - uz) ** 2);
  });
  return { wt, wc, nt };
}

/**
 * Solve the six basis flows for one wake layout (air arriving along `dir`, body frame).
 * Cost: N² influence terms + N³/3 for the factorisation — done once per layout, not per step.
 */
export function solvePanels(m: PanelMesh, verts: Float64Array, dir: Vec3, wakeLength?: number, layout?: ReturnType<typeof trailingEdges>, spin: Spin = NO_SPIN): PanelSolution {
  const N = m.count;
  const body = bodyInfluence(m);
  const A = body.A.slice();
  const rhs = body.rhs.map((r) => r.slice());
  // wakes: a doublet sheet from each trailing edge, straight downstream, strength μ_up − μ_down
  const { wakes, ties, dead = [] } = layout ?? trailingEdges(m, dir, verts, spin);
  const L = wakeLength ?? 30 * m.size;
  const traces = new Map<string, Vec3[]>();
  for (const w of wakes) {
    const { wt, wc, nt } = wakeSheet(m, w, dir, spin, L, traces);
    // The wake carries the jump in potential across the edge. It is read from the middles of the panels above and
    // below, which lie at different distances from the edge; the oncoming air alone makes a difference between two
    // such places, and that is no jump. Take it out (Morino & Kuo 1974). On irregular panels it was up to a fifth of
    // the lift (session 7); on a regular grid, where the two middles lie opposite each other, it is nothing.
    const C = w.thin ? jumpOffset(m, w, ties) : null;
    for (let i = 0; i < N; i++) {
      let om = 0;
      const px = m.c[3 * i], py = m.c[3 * i + 1], pz = m.c[3 * i + 2];
      for (let q = 0; q < nt; q++) {
        const o = 7 * q, dx = wc[o] - px, dy = wc[o + 1] - py, dz = wc[o + 2] - pz, d2 = dx * dx + dy * dy + dz * dz;
        // far away a triangle looks like a point: solid angle = area · cos / r² (error ~ (size/r)²)
        if (d2 > wc[o + 6]) om += (dx * wc[o + 3] + dy * wc[o + 4] + dz * wc[o + 5]) / (d2 * Math.sqrt(d2));
        else om += solidAngle(px, py, pz, wt, 9 * q);
      }
      A[i * N + w.up] += om / FOUR_PI;
      A[i * N + w.down] -= om / FOUR_PI;
      if (C) for (let k = 0; k < 6; k++) rhs[k][i] += (om / FOUR_PI) * C[k];
    }
  }
  // dead-air back faces: μ_base = ½(μ_above + μ_below) replaces their no-flow condition
  for (const [b, u, l] of ties) {
    A.fill(0, b * N, (b + 1) * N);
    A[b * N + b] = 1; A[b * N + u] -= 0.5; A[b * N + l] -= 0.5;
    for (let k = 0; k < 6; k++) rhs[k][b] = 0;
  }
  // dead air behind a blunt back face: each of its panels takes the mean strength of the rim panels
  for (const { base, rim } of dead) for (const b of base) {
    A.fill(0, b * N, (b + 1) * N);
    A[b * N + b] = 1;
    for (const r of rim) A[b * N + r] -= 1 / rim.length;
    for (let k = 0; k < 6; k++) rhs[k][b] = 0;
  }
  const piv = luFactor(A, N);
  const mu = new Float64Array(6 * N);
  for (let k = 0; k < 6; k++) { luSolve(A, N, piv, rhs[k]); mu.set(rhs[k], k * N); }
  return { mu, wakes, dir, ties, dead, spin, wakeLength: L };
}

// ─── From potential to surface speed ─────────────────────────────────────
// The air's speed along the surface is the slope of the potential along it. Each panel has one value, at its middle.
// Here every corner gets a value from the panels round it, and a panel's slope is that of the flat piece through its three
// corners. Neighbours share corners, so the slopes add up exactly to the total rise from front to back: the push on a wing
// agrees with the turning air it sheds, however coarse the panels (a flat sheet lost a quarter of its lift when each panel
// fitted its own slope, session 7). Where air leaves (a wake) the potential jumps: the two sides get their own corners.

/** For a mesh and a wake layout: how every corner's value follows from the panels', as weights. Three per panel. */
interface CornerWeights { /** corner value used by panel i at its k-th corner */ slot: Int32Array; start: Int32Array; panel: Int32Array; w: Float64Array }
const cornerCache = new WeakMap<WakeEdge[], CornerWeights>();
function cornerWeights(m: PanelMesh, wakes: WakeEdge[]): CornerWeights {
  const hit = cornerCache.get(wakes);
  if (hit) return hit;
  const N = m.count, shed = new Set<number>();
  const pk = (a: number, b: number) => (a < b ? a * N + b : b * N + a);
  for (const w of wakes) shed.add(pk(w.up, w.down));
  const at: number[][] = Array.from({ length: m.corners }, () => []);
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) at[m.tri[3 * i + k]].push(3 * i + k);
  const slot = new Int32Array(3 * N).fill(-1), start = [0], panel: number[] = [], wt: number[] = [];
  const cosS = Math.cos((SHARP_EDGE_DEG * Math.PI) / 180);
  const dotN = (a: number, b: number) => m.n[3 * a] * m.n[3 * b] + m.n[3 * a + 1] * m.n[3 * b + 1] + m.n[3 * a + 2] * m.n[3 * b + 2];
  for (let v = 0; v < m.corners; v++) {
    const left = new Set(at[v]);
    while (left.size) {
      // the panels round this corner that hang together without crossing an edge air leaves from
      const first = left.values().next().value!, fan = [first];
      left.delete(first);
      for (let q = 0; q < fan.length; q++) {
        const i = Math.floor(fan[q] / 3), k = fan[q] % 3;
        for (const e of [k, (k + 2) % 3]) {                    // the two edges of this panel that end here
          const j = m.nbr[3 * i + e];
          if (j < 0 || shed.has(pk(i, j))) continue;
          for (const c of [3 * j, 3 * j + 1, 3 * j + 2]) if (left.has(c) && m.tri[c] === v) { left.delete(c); fan.push(c); }
        }
      }
      const s = start.length - 1, x = m.v[3 * first], y = m.v[3 * first + 1], z = m.v[3 * first + 2], P = fan.map((c) => Math.floor(c / 3));
      for (const c of fan) slot[c] = s;
      // The sides of a crease each give their own value (the plane through their panels, read at the corner) and the
      // corner takes the mean, nearer sides counting more: exact for any even slope, also on tiny panels.
      const groups: number[][] = [];
      for (const i of P) { const g = groups.find((q) => q.some((j) => dotN(i, j) > cosS)); if (g) g.push(i); else groups.push([i]); }
      const list: number[] = [], w: number[] = [], far = (i: number) => Math.hypot(m.c[3 * i] - x, m.c[3 * i + 1] - y, m.c[3 * i + 2] - z) || 1e-12;
      const pull = groups.map((g) => g.reduce((t, i) => t + 1 / far(i), 0)), sum = pull.reduce((p, q) => p + q, 0);
      groups.forEach((g, gi) => {
        let L = g, W = L.length >= 4 && groups.length === 1 && !shedsHere(m, P, shed, pk) ? planeWeights(m, L, x, y, z) : null;
        // at a rim the corner lies outside its panels (or there are too few): their neighbours on the same side help
        for (let ring = 0; !W && ring < 2; ring++) {
          const more = new Set(L);
          for (const i of L) for (let k = 0; k < 3; k++) { const j = m.nbr[3 * i + k]; if (j >= 0 && !shed.has(pk(i, j)) && dotN(i, j) > cosS) more.add(j); }
          L = [...more];
          W = planeWeights(m, L, x, y, z);
        }
        if (!W) { L = g; const r = g.map((i) => 1 / far(i)), t = r.reduce((p, q) => p + q, 0); W = r.map((v) => v / t); }
        L.forEach((i, q) => { list.push(i); w.push((W![q] * pull[gi]) / sum); });
      });
      list.forEach((i, q) => { panel.push(i); wt.push(w[q]); });
      start.push(panel.length);
    }
  }
  const out = { slot, start: Int32Array.from(start), panel: Int32Array.from(panel), w: Float64Array.from(wt) };
  cornerCache.set(wakes, out);
  return out;
}
/** Panels far narrower than the ones beside them on the same side (two cut lines that nearly met), each with the nearest
 *  proper panels round it. */
const sliverCache = new WeakMap<PanelMesh, Map<number, number[]>>();
function slivers(m: PanelMesh): Map<number, number[]> {
  const hit = sliverCache.get(m);
  if (hit) return hit;
  const N = m.count, width = new Float64Array(N), cosS = Math.cos((SHARP_EDGE_DEG * Math.PI) / 180);
  for (let i = 0; i < N; i++) { let L = 0; for (let k = 0; k < 9; k += 3) { const a = 9 * i + k, b = 9 * i + (k + 3) % 9; L = Math.max(L, Math.hypot(m.v[a] - m.v[b], m.v[a + 1] - m.v[b + 1], m.v[a + 2] - m.v[b + 2])); } width[i] = (2 * m.a[i]) / (L || 1); }
  const same = (i: number) => [0, 1, 2].map((k) => m.nbr[3 * i + k]).filter((j) => j >= 0 && m.n[3 * i] * m.n[3 * j] + m.n[3 * i + 1] * m.n[3 * j + 1] + m.n[3 * i + 2] * m.n[3 * j + 2] > cosS);
  const out = new Map<number, number[]>();
  for (let i = 0; i < N; i++) {
    // up to three rings on the same side: slivers come in strips
    const seen = new Set([i]);
    let ring = [i];
    for (let r = 0; r < 3; r++) { const next: number[] = []; for (const j of ring) for (const q of same(j)) if (!seen.has(q)) { seen.add(q); next.push(q); } ring = next; }
    seen.delete(i);
    const usual = [...seen].map((j) => width[j]).sort((a, b) => b - a)[Math.floor(seen.size / 3)] ?? 0;
    if (width[i] > 0.25 * usual) continue;
    const good = [...seen].filter((j) => width[j] > 0.5 * usual);
    if (good.length) { const d = (j: number) => Math.hypot(m.c[3 * j] - m.c[3 * i], m.c[3 * j + 1] - m.c[3 * i + 1], m.c[3 * j + 2] - m.c[3 * i + 2]); out.set(i, good.sort((a, b) => d(a) - d(b)).slice(0, 2)); }
  }
  sliverCache.set(m, out);
  return out;
}
const shedsHere = (m: PanelMesh, P: number[], shed: Set<number>, pk: (a: number, b: number) => number) => P.some((i) => [0, 1, 2].some((k) => m.nbr[3 * i + k] >= 0 && shed.has(pk(i, m.nbr[3 * i + k]))));
/** Weights that give the value at (x, y, z) of the best plane through the panels' values (nearer ones count more); null
 *  when the panels don't pin a plane down. */
function planeWeights(m: PanelMesh, P: number[], x: number, y: number, z: number): number[] | null {
  if (P.length < 3) return null;
  let nx = 0, ny = 0, nz = 0;
  for (const i of P) { nx += m.n[3 * i] * m.a[i]; ny += m.n[3 * i + 1] * m.a[i]; nz += m.n[3 * i + 2] * m.a[i]; }
  const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
  let tx = Math.abs(nx) < 0.9 ? 1 : 0, ty = Math.abs(nx) < 0.9 ? 0 : 1, tz = 0;
  const d = tx * nx + ty * ny + tz * nz; tx -= d * nx; ty -= d * ny; tz -= d * nz;
  const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
  const ux = ny * tz - nz * ty, uy = nz * tx - nx * tz, uz = nx * ty - ny * tx;
  const q = P.map((i) => { const dx = m.c[3 * i] - x, dy = m.c[3 * i + 1] - y, dz = m.c[3 * i + 2] - z, a = dx * tx + dy * ty + dz * tz, b = dx * ux + dy * uy + dz * uz; return { a, b, g: 1 / (a * a + b * b || 1e-30) }; });
  let s0 = 0, sa = 0, sb = 0, saa = 0, sab = 0, sbb = 0;
  for (const { a, b, g } of q) { s0 += g; sa += g * a; sb += g * b; saa += g * a * a; sab += g * a * b; sbb += g * b * b; }
  // take out the middle first, then the slope; how well the panels spread tells whether the slope can be trusted
  const ma = sa / s0, mb = sb / s0, A = saa - s0 * ma * ma, B = sab - s0 * ma * mb, C = sbb - s0 * mb * mb, det = A * C - B * B;
  if (spread(A, B, C) < 1e-4 || !(det > 0)) return null;
  const ga = (-ma * C + mb * B) / det, gb = (ma * B - mb * A) / det;      // value at 0 = mean + slope · (0 − middle)
  const w = q.map(({ a, b, g }) => g / s0 + g * ((a - ma) * ga + (b - mb) * gb));
  // a wild weight means the corner is far outside its panels: better the plain mean
  return w.some((k) => Math.abs(k) > 3) ? null : w;
}

/** How well a panel's neighbours spread round it, 0 (all on one line) … 1 (evenly all round): the smaller over the
 *  larger principal moment of their directions. */
function spread(sxx: number, sxy: number, syy: number): number {
  const h = (sxx + syy) / 2, d = Math.hypot((sxx - syy) / 2, sxy);
  return h + d > 0 ? Math.max(0, h - d) / (h + d) : 0;
}
/** Strongest suction attached air can pull, as a multiple of the oncoming air's own pressure ½ρQ² there (Cp ≥ −6).
 *  Frictionless air would run round a square corner infinitely fast; real air tears loose first: on real leading edges at
 *  these sizes and speeds the peak reached before the flow lets go is about −4 … −8 (Abbott & von Doenhoff; Gault 1957). */
export const MAX_SUCTION = 6;

/**
 * Surface pressure of the attached (potential) flow on each panel, Pa, for travel velocity `Q` of the
 * oncoming air and spin ω (body frame).
 */
export function panelPressures(m: PanelMesh, s: PanelSolution, rho: number, Q: Vec3, w: Vec3, out = new Float64Array(m.count)): Float64Array {
  const N = m.count;
  const coef = [Q[0], Q[1], Q[2], w[0], w[1], w[2]];
  const mu = new Float64Array(N);
  for (let k = 0; k < 6; k++) { const c = coef[k]; if (c === 0) continue; for (let i = 0; i < N; i++) mu[i] += c * s.mu[k * N + i]; }
  const cw = cornerWeights(m, s.wakes), val = new Float64Array(cw.start.length - 1);
  for (let c = 0; c < val.length; c++) { let x = 0; for (let q = cw.start[c]; q < cw.start[c + 1]; q++) x += cw.w[q] * mu[cw.panel[q]]; val[c] = x; }
  const G = new Float64Array(3 * N);
  for (let i = 0; i < N; i++) {
    const nx = m.n[3 * i], ny = m.n[3 * i + 1], nz = m.n[3 * i + 2];
    // slope of the flat piece through the three corner values: Σ value · (n × opposite edge) / 2A
    let gx = 0, gy = 0, gz = 0;
    const o = 9 * i, f = 1 / (2 * m.a[i]);
    for (let k = 0; k < 3; k++) {
      const b = o + 3 * ((k + 1) % 3), c = o + 3 * ((k + 2) % 3), ex = m.v[c] - m.v[b], ey = m.v[c + 1] - m.v[b + 1], ez = m.v[c + 2] - m.v[b + 2], u = val[cw.slot[3 * i + k]] * f;
      gx += u * (ny * ez - nz * ey); gy += u * (nz * ex - nx * ez); gz += u * (nx * ey - ny * ex);
    }
    G[3 * i] = gx; G[3 * i + 1] = gy; G[3 * i + 2] = gz;
  }
  const sliver = slivers(m);
  for (let i = 0; i < N; i++) {
    const nx = m.n[3 * i], ny = m.n[3 * i + 1], nz = m.n[3 * i + 2];
    const cx = m.c[3 * i], cy = m.c[3 * i + 1], cz = m.c[3 * i + 2];
    // a sliver takes the slope of the proper panels beside it: its own is a difference over almost no distance
    let gx = G[3 * i], gy = G[3 * i + 1], gz = G[3 * i + 2];
    const beside = sliver.get(i);
    if (beside) { gx = gy = gz = 0; let t = 0; for (const j of beside) { gx += G[3 * j] * m.a[j]; gy += G[3 * j + 1] * m.a[j]; gz += G[3 * j + 2] * m.a[j]; t += m.a[j]; } gx /= t; gy /= t; gz /= t; }
    // onset flow here, its part along the surface, minus the surface gradient of μ (μ = −φ: the doublet
    // layer's jump in potential; a sphere gets μ = −½·U·a·cosθ and surface speed 1.5·U·sinθ — panel.test.ts)
    const qx = Q[0] + (cy * w[2] - cz * w[1]), qy = Q[1] + (cz * w[0] - cx * w[2]), qz = Q[2] + (cx * w[1] - cy * w[0]);
    const qn = qx * nx + qy * ny + qz * nz;
    const vx = qx - qn * nx - gx, vy = qy - qn * ny - gy, vz = qz - qn * nz - gz;
    const q2 = qx * qx + qy * qy + qz * qz;
    out[i] = 0.5 * rho * (q2 - Math.min(vx * vx + vy * vy + vz * vz, (1 + MAX_SUCTION) * q2));
  }
  // a thin blunt tail's back face sits in dead air between the sheets leaving its top and bottom edges;
  // they leave at equal pressure (Kutta), and the dead air takes that pressure. (From the flow along the
  // narrow strip itself it got spurious suction on irregular triangles: a blade's torque changed sign.)
  if (s.ties) for (const [b, u, l] of s.ties) out[b] = 0.5 * (out[u] + out[l]);
  // dead air behind a blunt back face carries the mean pressure of the rim where the air left
  if (s.dead) for (const { base, rim } of s.dead) {
    let p = 0;
    for (const r of rim) p += out[r];
    p /= rim.length;
    for (const b of base) out[b] = p;
  }
  return out;
}

// ─── Building the mesh ────────────────────────────────────────────────────

/** Weld triangle corners into shared vertices and find which panels share each edge. */
export function panelMesh(verts9: Float64Array, part: Int32Array): { mesh: PanelMesh; verts: Float64Array } {
  const N = verts9.length / 9;
  const key = (x: number, y: number, z: number) => `${Math.round(x * 1e6)},${Math.round(y * 1e6)},${Math.round(z * 1e6)}`;
  const ids = new Map<string, number>(), verts: number[] = [], tri = new Int32Array(N * 3);
  for (let t = 0; t < N; t++) for (let k = 0; k < 3; k++) {
    const o = 9 * t + 3 * k, kk = key(verts9[o], verts9[o + 1], verts9[o + 2]);
    let id = ids.get(kk);
    if (id === undefined) { id = verts.length / 3; ids.set(kk, id); verts.push(verts9[o], verts9[o + 1], verts9[o + 2]); }
    tri[3 * t + k] = id;
  }
  const c = new Float64Array(3 * N), n = new Float64Array(3 * N), a = new Float64Array(N);
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < N; t++) {
    const o = 9 * t;
    const e1 = [verts9[o + 3] - verts9[o], verts9[o + 4] - verts9[o + 1], verts9[o + 5] - verts9[o + 2]];
    const e2 = [verts9[o + 6] - verts9[o], verts9[o + 7] - verts9[o + 1], verts9[o + 8] - verts9[o + 2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(cr[0], cr[1], cr[2]);
    a[t] = l / 2;
    for (let k = 0; k < 3; k++) {
      n[3 * t + k] = l > 0 ? cr[k] / l : 0;
      c[3 * t + k] = (verts9[o + k] + verts9[o + 3 + k] + verts9[o + 6 + k]) / 3;
      lo[k] = Math.min(lo[k], verts9[o + k], verts9[o + 3 + k], verts9[o + 6 + k]);
      hi[k] = Math.max(hi[k], verts9[o + k], verts9[o + 3 + k], verts9[o + 6 + k]);
    }
  }
  // edges: directed (i→j) in a panel's winding; its partner panel winds it j→i
  const directed = new Map<string, number>();
  for (let t = 0; t < N; t++) for (let k = 0; k < 3; k++) directed.set(`${tri[3 * t + k]}>${tri[3 * t + (k + 1) % 3]}`, t);
  const nbr = new Int32Array(3 * N).fill(-1), edges: number[] = [];
  for (let t = 0; t < N; t++) for (let k = 0; k < 3; k++) {
    const i = tri[3 * t + k], j = tri[3 * t + (k + 1) % 3];
    const other = directed.get(`${j}>${i}`) ?? -1;
    nbr[3 * t + k] = other;
    if (other > t || other < 0) edges.push(t, other, i, j);
  }
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const h = 1.5 * Math.sqrt(a.reduce((x, y) => x + y, 0) / Math.max(1, N));
  return { mesh: { count: N, v: verts9, c, n, a, part, edges: Int32Array.from(edges), nbr, size, h, tri, corners: ids.size }, verts: Float64Array.from(verts) };
}
