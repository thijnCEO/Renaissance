// The air's velocity anywhere around a body, from the same panel solution the coupled flow uses for its pressures
// (core/panel.ts). Used to draw the wind in the wind tunnel (owner #139): the lines are traced through this field, so they
// bend round the model exactly as the solved air does. It is the attached (frictionless) flow: where real air tears away
// behind a blunt body the drawn lines still close in behind it (said in the tunnel's Why?).
//
// The perturbation potential at a point P comes from every panel's doublet (strength μ) and source (σ = −n·q, the onset
// flow's normal part), plus the wake sheets behind trailing edges (strength μ_up − μ_down), with the same influence
// functions the solve used: φ(P) = (Σ μ Ω(P) − Σ σ ∫dS/r + Σ wake Ω)/4π. (Signs fixed by known answers: the flow round a
// sphere, and a wing's field next to its own surface speeds, core/flowField.test.ts.) Velocity = onset + ∇φ, by differences over a hair's breadth.

import { solidAngle, sourceIntegral, wakeSheet, jumpOffset, FAR_FIELD, type PanelMesh, type PanelSolution } from './panel';
import type { Vec3 } from './math';

const FOUR_PI = 4 * Math.PI;

export interface Field {
  m: PanelMesh;
  /** air arriving (travel velocity of the air relative to the body) and the body's spin, body frame */
  Q: Vec3; w: Vec3;
  mu: Float64Array; sigma: Float64Array;
  /** squared distance beyond which a panel counts as a point */
  far2: Float64Array;
  sheets: { wt: Float64Array; wc: Float64Array; nt: number; strength: number }[];
  /** a hair's breadth for the differences, m */
  h: number;
}

/** The field for air Q and spin w, from a solution of this mesh. */
export function flowField(m: PanelMesh, s: PanelSolution, Q: Vec3, w: Vec3 = [0, 0, 0]): Field {
  const N = m.count, coef = [Q[0], Q[1], Q[2], w[0], w[1], w[2]];
  const mu = new Float64Array(N), sigma = new Float64Array(N), far2 = new Float64Array(N);
  for (let k = 0; k < 6; k++) { const c = coef[k]; if (c) for (let i = 0; i < N; i++) mu[i] += c * s.mu[k * N + i]; }
  for (let j = 0; j < N; j++) {
    const cx = m.c[3 * j], cy = m.c[3 * j + 1], cz = m.c[3 * j + 2];
    const qx = Q[0] + (cy * w[2] - cz * w[1]), qy = Q[1] + (cz * w[0] - cx * w[2]), qz = Q[2] + (cx * w[1] - cy * w[0]);
    sigma[j] = -(qx * m.n[3 * j] + qy * m.n[3 * j + 1] + qz * m.n[3 * j + 2]);
    const o = 9 * j, v = m.v;
    const e = (a: number, b: number) => (v[o + a] - v[o + b]) ** 2 + (v[o + a + 1] - v[o + b + 1]) ** 2 + (v[o + a + 2] - v[o + b + 2]) ** 2;
    far2[j] = FAR_FIELD ** 2 * Math.max(e(0, 3), e(3, 6), e(6, 0));
  }
  const sheets: Field['sheets'] = [];
  const traces = new Map<string, Vec3[]>(), L = s.wakeLength ?? 30 * m.size;
  for (const wk of s.wakes) {
    const C = wk.thin ? jumpOffset(m, wk, s.ties ?? []) : null;
    let strength = mu[wk.up] - mu[wk.down];
    if (C) for (let k = 0; k < 6; k++) strength -= coef[k] * C[k];
    sheets.push({ ...wakeSheet(m, wk, s.dir, s.spin ?? [0, 0, 0], L, traces), strength });
  }
  return { m, Q, w, mu, sigma, far2, sheets, h: 1e-3 * m.size };
}

/** Perturbation potential at P (body frame, m). */
export function potential(f: Field, px: number, py: number, pz: number): number {
  const { m, mu, sigma, far2 } = f;
  let dub = 0, src = 0;
  for (let j = 0; j < m.count; j++) {
    const dx = m.c[3 * j] - px, dy = m.c[3 * j + 1] - py, dz = m.c[3 * j + 2] - pz, d2 = dx * dx + dy * dy + dz * dz;
    const nx = m.n[3 * j], ny = m.n[3 * j + 1], nz = m.n[3 * j + 2];
    if (d2 > far2[j]) {
      // far away a panel looks like a point: solid angle a·n·r/r³, ∫dS/r = a/r
      const d = Math.sqrt(d2);
      dub += (mu[j] * m.a[j] * (dx * nx + dy * ny + dz * nz)) / (d2 * d);
      src += (sigma[j] * m.a[j]) / d;
    } else {
      dub += mu[j] * solidAngle(px, py, pz, m.v, 9 * j);
      src += sigma[j] * sourceIntegral(px, py, pz, m.v, 9 * j, nx, ny, nz);
    }
  }
  let wake = 0;
  for (const s of f.sheets) {
    let om = 0;
    for (let q = 0; q < s.nt; q++) {
      const o = 7 * q, dx = s.wc[o] - px, dy = s.wc[o + 1] - py, dz = s.wc[o + 2] - pz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > s.wc[o + 6]) om += (dx * s.wc[o + 3] + dy * s.wc[o + 4] + dz * s.wc[o + 5]) / (d2 * Math.sqrt(d2));
      else om += solidAngle(px, py, pz, s.wt, 9 * q);
    }
    wake += s.strength * om;
  }
  return (dub - src + wake) / FOUR_PI;
}

/** Slope of a flat triangle's solid angle at P, into g (added, × k): the edges as straight vortex lines (Biot–Savart), exact. */
function solidAngleSlope(px: number, py: number, pz: number, v: Float64Array, o: number, k: number, g: Vec3) {
  for (let e = 0; e < 3; e++) {
    const i = o + 3 * e, j = o + 3 * ((e + 1) % 3);
    const ax = v[i] - px, ay = v[i + 1] - py, az = v[i + 2] - pz, bx = v[j] - px, by = v[j + 1] - py, bz = v[j + 2] - pz;
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), den = la * lb * (la * lb + ax * bx + ay * by + az * bz);
    if (!(den > 1e-30)) continue;   // on the edge line itself
    const f = (k * (la + lb)) / den;
    g[0] += f * (ay * bz - az * by); g[1] += f * (az * bx - ax * bz); g[2] += f * (ax * by - ay * bx);
  }
}
/** Slope of ∫dS/r over a flat triangle at P, into g (added, × k): n·Ω less each edge's log term (exact). */
function sourceSlope(px: number, py: number, pz: number, v: Float64Array, o: number, nx: number, ny: number, nz: number, k: number, g: Vec3) {
  const om = solidAngle(px, py, pz, v, o) * k;
  g[0] += nx * om; g[1] += ny * om; g[2] += nz * om;
  for (let e = 0; e < 3; e++) {
    const i = o + 3 * e, j = o + 3 * ((e + 1) % 3);
    const ex = v[j] - v[i], ey = v[j + 1] - v[i + 1], ez = v[j + 2] - v[i + 2], d = Math.hypot(ex, ey, ez);
    const ri = Math.hypot(px - v[i], py - v[i + 1], pz - v[i + 2]), rj = Math.hypot(px - v[j], py - v[j + 1], pz - v[j + 2]);
    if (!(d > 1e-15) || !(ri + rj - d > 1e-15)) continue;
    const L = (k * Math.log((ri + rj + d) / (ri + rj - d))) / d;
    g[0] -= L * (ey * nz - ez * ny); g[1] -= L * (ez * nx - ex * nz); g[2] -= L * (ex * ny - ey * nx);
  }
}

/** The slope of the perturbation potential at P (body frame): how much the body changes the air there, m/s. Every panel's
 *  slope in closed form, one pass: far panels as points, near ones exactly (edges as vortex lines for the doublets, edge
 *  logarithms for the sources). The same answer as `velocity`'s differences (flowField.test.ts), without its six passes. */
export function perturbation(f: Field, p: Vec3, out: Vec3 = [0, 0, 0]): Vec3 {
  const { m, mu, sigma, far2 } = f, [px, py, pz] = p;
  const g: Vec3 = [0, 0, 0];
  for (let j = 0; j < m.count; j++) {
    const dx = m.c[3 * j] - px, dy = m.c[3 * j + 1] - py, dz = m.c[3 * j + 2] - pz, d2 = dx * dx + dy * dy + dz * dz;
    const nx = m.n[3 * j], ny = m.n[3 * j + 1], nz = m.n[3 * j + 2];
    if (d2 > far2[j]) {
      // doublet μ a (D·n)/d³ → μ a (3 (D·n) D/d⁵ − n/d³); source −σ a/d → −σ a D/d³   (D = centre − P)
      const d = Math.sqrt(d2), i3 = 1 / (d2 * d), dn = dx * nx + dy * ny + dz * nz, A = mu[j] * m.a[j], S = sigma[j] * m.a[j];
      const c = (3 * A * dn) / d2 - S;
      g[0] += i3 * (c * dx - A * nx); g[1] += i3 * (c * dy - A * ny); g[2] += i3 * (c * dz - A * nz);
    } else {
      if (mu[j]) solidAngleSlope(px, py, pz, m.v, 9 * j, mu[j], g);
      if (sigma[j]) sourceSlope(px, py, pz, m.v, 9 * j, nx, ny, nz, -sigma[j], g);
    }
  }
  for (const s of f.sheets) {
    if (!s.strength) continue;
    for (let q = 0; q < s.nt; q++) {
      const o = 7 * q, dx = s.wc[o] - px, dy = s.wc[o + 1] - py, dz = s.wc[o + 2] - pz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > s.wc[o + 6]) {
        const d = Math.sqrt(d2), i3 = 1 / (d2 * d), ax = s.wc[o + 3], ay = s.wc[o + 4], az = s.wc[o + 5], dn = dx * ax + dy * ay + dz * az;
        const c = (3 * s.strength * dn) / d2;
        g[0] += i3 * (c * dx - s.strength * ax); g[1] += i3 * (c * dy - s.strength * ay); g[2] += i3 * (c * dz - s.strength * az);
      } else solidAngleSlope(px, py, pz, s.wt, 9 * q, s.strength, g);
    }
  }
  out[0] = g[0] / FOUR_PI; out[1] = g[1] / FOUR_PI; out[2] = g[2] / FOUR_PI;
  return out;
}

/** The air's velocity at P (body frame, m/s): the onset flow there plus the slope of the perturbation potential. */
export function velocity(f: Field, p: Vec3, out: Vec3 = [0, 0, 0]): Vec3 {
  const { Q, w, h } = f, [x, y, z] = p;
  const gx = (potential(f, x + h, y, z) - potential(f, x - h, y, z)) / (2 * h);
  const gy = (potential(f, x, y + h, z) - potential(f, x, y - h, z)) / (2 * h);
  const gz = (potential(f, x, y, z + h) - potential(f, x, y, z - h)) / (2 * h);
  // onset at P: the air minus the body's own turning there (r × ω seen from the body is −ω × r = r × ω)
  out[0] = Q[0] + (y * w[2] - z * w[1]) + gx;
  out[1] = Q[1] + (z * w[0] - x * w[2]) + gy;
  out[2] = Q[2] + (x * w[1] - y * w[0]) + gz;
  return out;
}
