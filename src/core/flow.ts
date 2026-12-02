// The air around one rigid body: coupled flow where the air stays attached, per-face push where it
// breaks away. Used by Play (every 1/240 s) and by the instant readouts.
//
// Attached flow (core/panel.ts): every face sees every other face — air speeds up over curved and tilted
// tops, sharp trailing edges shed the turning air (that is where lift comes from), the push moves toward
// the front edge at small angles. Broken-away flow (core/air.ts): each face pushed by the air hitting it.
//
// Which one, part by part, is decided by the flow, not by what a part is: air leaving a trailing edge
// stays attached while it arrives within a few degrees of the edge's own direction and breaks away
// (stall) beyond that. Measured on real shapes (Abbott & von Doenhoff; Hoerner): thin sheets stall from
// ~8–10°, ordinary airfoils ~12–16°. Here: fully attached up to STALL_START, fully broken away from
// STALL_END, blended between — an empirical fact standing in for a boundary-layer model (next step).
// A part with no thin trailing edge for this wind (a ball, a cube, a sheet falling face-down or steeply
// tilted) is broken-away flow: air can leave a thick body's square corner only by tearing away from it.

import type { Vec3 } from './math';
import { airLoad, type AirLoad, type AirProps, type Faces } from './air';
import { panelMesh, solvePanels, panelPressures, trailingEdges, type PanelMesh, type PanelSolution } from './panel';

export const STALL_START_DEG = 12, STALL_END_DEG = 18;
/** Wind directions closer than this share one solved wake layout (the expensive step). */
const DIR_BIN_DEG = 7.5;
/** Above this many panels the N³ solve takes seconds in the browser: the body keeps the per-face push only. */
const MAX_PANELS = 1600;
/** The wakes are laid out straight downstream of the body's own relative wind. A part whose own air
 *  (spin included) differs from that by more than this is treated as broken-away flow — the solved
 *  wake would point the wrong way for it (a fast-spinning blade's wake is a helix: next step). */
const WAKE_VALID_DEG = 30;
/** Needle panels (one corner angle above 170°: three corners nearly in a line) are left out of the coupled
 *  flow; they still feel the per-face push. */
const NEEDLE_COS = Math.cos((170 * Math.PI) / 180);

export interface FlowReport extends AirLoad {
  /** how attached the air is on each part (1 = fully, 0 = broken away) */
  attached: Float64Array;
}

export class BodyFlow {
  private mesh: PanelMesh | null = null;
  private verts: Float64Array | null = null;
  private cache = new Map<string, PanelSolution>();
  /** area-weighted centre of each part's faces (where its own relative wind is measured) */
  private centres: Vec3[];
  private layouts = new Map<string, { dir: Vec3; layout: ReturnType<typeof trailingEdges> }>();
  /** why the coupled flow is off for this body (null = on) */
  coupledOff: string | null = null;
  /** time spent solving wake layouts, ms (for the record) */
  solveMs = 0;
  solves = 0;

  /** @param faces fine faces (per-face push, friction); @param panels coarser faces with corners (coupled flow) */
  constructor(readonly faces: Faces, panels?: (Faces & { v?: Float64Array }) | null) {
    const acc = faces.parts.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < faces.count; i++) { const a = acc[faces.part[i]], w = faces.a[i]; a[0] += faces.c[3 * i] * w; a[1] += faces.c[3 * i + 1] * w; a[2] += faces.c[3 * i + 2] * w; a[3] += w; }
    this.centres = acc.map(([x, y, z, w]) => (w > 0 ? [x / w, y / w, z / w] : [0, 0, 0]) as Vec3);
    if (panels?.v && panels.count >= 4) {
      // slivers and needles (from cutting and re-triangulating) carry almost no area, but their normals are
      // numerically noisy (fake sharp edges) and they make the solve ill-conditioned: leave them out
      const mean = panels.a.reduce((x, y) => x + y, 0) / panels.count;
      const pv = panels.v;
      // a needle has its three corners almost on one line: one angle near 180° (a long thin strip has ~90°)
      const maxAngleCos = (i: number) => {
        const o = 9 * i;
        let worst = 1;
        for (let k = 0; k < 9; k += 3) {
          const j = (k + 3) % 9, l = (k + 6) % 9;
          const ux = pv[o + j] - pv[o + k], uy = pv[o + j + 1] - pv[o + k + 1], uz = pv[o + j + 2] - pv[o + k + 2];
          const wx = pv[o + l] - pv[o + k], wy = pv[o + l + 1] - pv[o + k + 1], wz = pv[o + l + 2] - pv[o + k + 2];
          worst = Math.min(worst, (ux * wx + uy * wy + uz * wz) / (Math.hypot(ux, uy, uz) * Math.hypot(wx, wy, wz) || 1));
        }
        return worst;
      };
      const keep = [...panels.a.keys()].filter((i) => panels.a[i] > mean * 1e-3 && maxAngleCos(i) > NEEDLE_COS);
      const v = new Float64Array(keep.length * 9), part = new Int32Array(keep.length);
      keep.forEach((i, k) => { v.set(panels.v!.subarray(9 * i, 9 * i + 9), 9 * k); part[k] = panels.part[i]; });
      if (keep.length > MAX_PANELS) { this.coupledOff = `${keep.length} panels — more than ${MAX_PANELS}, too slow to solve here`; return; }
      const pm = panelMesh(v, part);
      this.mesh = pm.mesh; this.verts = pm.verts;
    }
  }

  /** Wind directions are binned: one wake layout (cheap) and one solve (expensive, only when needed) per bin. */
  private bin(dir: Vec3) {
    const step = (DIR_BIN_DEG * Math.PI) / 180;
    const th = Math.round(Math.acos(Math.max(-1, Math.min(1, dir[1]))) / step), ph = Math.round(Math.atan2(dir[2], dir[0]) / step);
    const pole = th === 0 || th * step >= Math.PI - 1e-9;
    const key = `${th},${pole ? 0 : ph}`;
    let l = this.layouts.get(key);
    if (!l) {
      const T = th * step, P = pole ? 0 : ph * step;
      const d: Vec3 = [Math.sin(T) * Math.cos(P), Math.cos(T), Math.sin(T) * Math.sin(P)];
      l = { dir: d, layout: trailingEdges(this.mesh!, d, this.verts!) };
      if (this.layouts.size > 512) this.layouts.delete(this.layouts.keys().next().value!);
      this.layouts.set(key, l);
    }
    return { key, ...l };
  }
  private solution(b: ReturnType<BodyFlow['bin']>): PanelSolution {
    let s = this.cache.get(b.key);
    if (!s) {
      const t0 = performance.now();
      s = solvePanels(this.mesh!, this.verts!, b.dir, undefined, b.layout);
      this.solveMs += performance.now() - t0; this.solves++;
      if (this.cache.size > 48) this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(b.key, s);
    }
    return s;
  }

  /** Air load (body frame): wind, travel velocity and spin as in core/air.ts airLoad. */
  load(air: AirProps, wind: Vec3, vel: Vec3, omega: Vec3, origin: Vec3, opts: { perPart?: boolean } = {}): FlowReport {
    const nParts = this.faces.parts.length;
    const attached = new Float64Array(nParts);
    // air arriving at the body (at `origin`). Spin is measured about the frame's zero, so a spinning body
    // must have `origin` = 0 (Play: frame at the centre of mass); the readouts have no spin.
    const Q: Vec3 = [wind[0] - vel[0], wind[1] - vel[1], wind[2] - vel[2]];
    const U = Math.hypot(...Q);
    const m = this.mesh;
    let bin: ReturnType<BodyFlow['bin']> | null = null;
    if (m && air.rho > 0 && U > 1e-3) {
      const d: Vec3 = [Q[0] / U, Q[1] / U, Q[2] / U];
      bin = this.bin(d);
      // attachment of each part: from its thin trailing edges and the air that part itself meets (a spinning
      // blade meets mostly the air of its own motion, Q + r × ω); the coupled solution is only trusted where
      // its wakes were laid out within WAKE_VALID_DEG of that air
      const deg = (x: number) => (Math.acos(Math.max(-1, Math.min(1, x))) * 180) / Math.PI;
      const local = this.centres.map((c) => {
        const q: Vec3 = [Q[0] + (c[1] * omega[2] - c[2] * omega[1]), Q[1] + (c[2] * omega[0] - c[0] * omega[2]), Q[2] + (c[0] * omega[1] - c[1] * omega[0])];
        const l = Math.hypot(...q) || 1;
        return [q[0] / l, q[1] / l, q[2] / l] as Vec3;
      });
      for (const w of bin.layout.wakes) {
        if (!w.te || !w.thin) continue;
        const pa = m.part[w.up], dl = local[pa];
        if (deg(dl[0] * bin.dir[0] + dl[1] * bin.dir[1] + dl[2] * bin.dir[2]) > WAKE_VALID_DEG) continue;
        const ang = deg(dl[0] * w.te[0] + dl[1] * w.te[1] + dl[2] * w.te[2]);
        const a = Math.max(0, Math.min(1, (STALL_END_DEG - ang) / (STALL_END_DEG - STALL_START_DEG)));
        attached[pa] = Math.max(attached[pa], a);
      }
    }
    // broken-away push (scaled down where air is attached) + friction everywhere
    const scale = new Float64Array(nParts).map((_, i) => 1 - attached[i]);
    const base = airLoad(this.faces, air, wind, vel, omega, origin, { perPart: opts.perPart, pressureScale: scale });
    const out: FlowReport = { ...base, attached };
    if (!bin || !m || attached.every((a) => a === 0)) return out;
    const sol = this.solution(bin);
    // attached flow: potential-flow pressure on every panel (Q∞ at r = Q + r × ω)
    const p = panelPressures(m, sol, air.rho, Q, omega);
    let Fx = 0, Fy = 0, Fz = 0, Mx = 0, My = 0, Mz = 0;
    for (let i = 0; i < m.count; i++) {
      const w = attached[m.part[i]];
      if (w === 0) continue;
      const f = -p[i] * m.a[i] * w;
      const fx = m.n[3 * i] * f, fy = m.n[3 * i + 1] * f, fz = m.n[3 * i + 2] * f;
      const rx = m.c[3 * i] - origin[0], ry = m.c[3 * i + 1] - origin[1], rz = m.c[3 * i + 2] - origin[2];
      Fx += fx; Fy += fy; Fz += fz;
      Mx += ry * fz - rz * fy; My += rz * fx - rx * fz; Mz += rx * fy - ry * fx;
      if (out.perPart) { const pp = out.perPart[m.part[i]]; pp[0] += fx; pp[1] += fy; pp[2] += fz; }
    }
    out.F = [out.F[0] + Fx, out.F[1] + Fy, out.F[2] + Fz];
    out.M = [out.M[0] + Mx, out.M[1] + My, out.M[2] + Mz];
    return out;
  }
}
