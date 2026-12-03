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
import { panelMesh, solvePanels, panelPressures, trailingEdges, type PanelMesh, type PanelSolution, type Spin } from './panel';

export const STALL_START_DEG = 12, STALL_END_DEG = 18;
/** Wind directions closer than this share one solved wake layout (the expensive step). */
const DIR_BIN_DEG = 7.5;
/** Above this many panels the N³ solve takes seconds in the browser: the body keeps the per-face push only. */
const MAX_PANELS = 1600;
/** The wakes are laid out along the air of a binned wind direction and spin. A trailing edge whose real
 *  air (wind + its own motion) differs from the binned one by more than this is treated as broken-away
 *  flow — the solved wake would leave it the wrong way. */
const WAKE_VALID_DEG = 15;
/** Spin binning. σ = |ω|·(size/2)/|Q| is how fast the body's rim moves compared with the air arriving:
 *  below SPIN_MIN the wake is laid straight; above it, its size is binned in steps of SPIN_STEP (×) and its
 *  axis like the wind's direction. */
const SPIN_MIN = 0.02, SPIN_STEP = 1.1;
/** Degenerate panels (one corner angle above 179°: three corners in a line, normal is noise) are left out
 *  of the coupled flow; they still feel the per-face push. Thin panels along a sheet's 2 mm edge reach
 *  ~175° and are fine (exact normals); dropping them left holes in the surface (session 5). */
const NEEDLE_COS = Math.cos((179 * Math.PI) / 180);
/** Panels smaller than this fraction of the mean are left out too. Only for what is nothing at all: a small panel with
 *  a decent shape (the tip of a wing's end cap) has an exact normal, and leaving it out opens the surface. */
const SLIVER = 1e-7;
/** Largest believable doublet strength: |μ| per unit travel speed ≤ MU_BOUND × size, per unit spin
 *  ≤ MU_BOUND × size². Physical flows stay near 1 (a sphere: ½ × radius; the turbine rotor: ≤ 1.0);
 *  the near-singular mode of session 5 reached 10⁷. A solve above this is rejected: that wind/spin bin
 *  keeps the per-face push only, so a bad solve can never pump energy into a body. */
export const MU_BOUND = 50;
/** Most the coupled flow can change the push on a body, per unit dynamic pressure and face area: pressures in attached
 *  flow stay within about −3 q (suction peaks at sharp leading edges) and +1 q (where the air stops), so the coupled push
 *  differs from the per-face push by at most ≈ 4 q × area. Used to skip the expensive solve when that cannot matter. */
export const COUPLED_MAX_CP = 4;

/** Works out a flow solve somewhere else (Play: other threads) and calls `done` with the answer later. Set by the Play
 *  worker (`setFlowSolver`); without one (tests, readouts) every solve runs on the spot. Why: one solve takes 0.4–2.5 s;
 *  done in the physics thread it stops the whole world while a part first moves (session 9: the folded Humboldt's crank,
 *  rod and arms needed 15–24 solves each in their first 2 s). Meanwhile the body keeps the per-face push. */
export interface FlowSolver {
  solve(m: PanelMesh, verts: Float64Array, dir: Vec3, spin: Spin, layout: ReturnType<typeof trailingEdges>, done: (s: PanelSolution | null, ms: number) => void): void;
  /** work out a wake layout (trailingEdges) elsewhere too (optional): until it is back the body keeps the per-face push */
  layout?(m: PanelMesh, verts: Float64Array, dir: Vec3, spin: Spin, done: (l: ReturnType<typeof trailingEdges> | null) => void): void;
  /** make a body's panels elsewhere too (optional) */
  panels?(job: PanelJob, done: (p: PanelSet | string | null) => void): void;
}
/** What a helper thread needs to make a body's panels itself: the model, the body's parts and each part's frame. */
export interface PanelJob { project: unknown; parts: string[]; frames: number[][] }
export interface PanelSet { mesh: PanelMesh; verts: Float64Array }
let solver: FlowSolver | null = null;
export function setFlowSolver(s: FlowSolver | null) { solver = s; }

type Wake = ReturnType<typeof trailingEdges>['wakes'][number];
interface Layout {
  key: string; dir: Vec3; spin: Spin; layout: ReturnType<typeof trailingEdges>;
  /** the thin trailing edges, and for each panel and face the index of the nearest one on the same part (−1: none) */
  near?: { edges: Wake[]; panel: Int32Array; face: Int32Array };
}

/** For each panel and face: the nearest thin trailing edge of the same part (by its midpoint). Depends only on the wake
 *  layout, so it is found once per layout instead of at every air update (it was most of the air's time on big bodies). */
function nearestEdges(wakes: Wake[], m: PanelMesh, faces: Faces): NonNullable<Layout['near']> {
  const edges = wakes.filter((w) => w.te && w.thin);
  const mid = edges.map((w) => [(w.v0[0] + w.v1[0]) / 2, (w.v0[1] + w.v1[1]) / 2, (w.v0[2] + w.v1[2]) / 2]);
  const part = edges.map((w) => m.part[w.up]);
  const find = (c: Float64Array, p: Int32Array, n: number) => {
    const out = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      let best = Infinity;
      for (let k = 0; k < edges.length; k++) {
        if (part[k] !== p[i]) continue;
        const dd = (c[3 * i] - mid[k][0]) ** 2 + (c[3 * i + 1] - mid[k][1]) ** 2 + (c[3 * i + 2] - mid[k][2]) ** 2;
        if (dd < best) { best = dd; out[i] = k; }
      }
    }
    return out;
  };
  return { edges, panel: find(m.c, m.part, m.count), face: find(faces.c, faces.part, faces.count) };
}

export interface FlowReport extends AirLoad {
  /** how attached the air is on each part (1 = fully, 0 = broken away) */
  attached: Float64Array;
}

/** a body's panels, or why it has none (too detailed) */
export type Panels = (Faces & { v?: Float64Array }) | string | null | undefined;

/** Faces with corners → the coupled flow's panels (slivers and needles left out), or why there are none. */
export function panelSet(panels: Panels): PanelSet | string | null {
  if (typeof panels === 'string') return panels;
  if (!(panels?.v && panels.count >= 4)) return null;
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
  const keep = [...panels.a.keys()].filter((i) => panels.a[i] > mean * SLIVER && maxAngleCos(i) > NEEDLE_COS);
  const v = new Float64Array(keep.length * 9), part = new Int32Array(keep.length);
  keep.forEach((i, k) => { v.set(pv.subarray(9 * i, 9 * i + 9), 9 * k); part[k] = panels.part[i]; });
  if (keep.length > MAX_PANELS) return `${keep.length} panels — more than ${MAX_PANELS}, too slow to solve here`;
  return panelMesh(v, part);
}
export class BodyFlow {
  private _mesh: PanelMesh | null = null;
  private verts: Float64Array | null = null;
  /** panels not built yet: they are built the first time the coupled flow can matter (see `mesh`) */
  private pending: (() => Panels) | null = null;
  private cache = new Map<string, PanelSolution | null>();
  /** solves rejected as unphysical (MU_BOUND) */
  rejected = 0;
  private layouts = new Map<string, Layout>();
  private _off: string | null = null;
  /** why the coupled flow is off for this body (null = on) */
  get coupledOff(): string | null { void this.mesh; return this._off; }
  /** time spent solving wake layouts, ms (for the record) */
  solveMs = 0;
  solves = 0;
  /** time spent making the panels, ms (for the record) */
  buildMs = 0;

  /** @param faces fine faces (per-face push, friction); @param panels coarser faces with corners (coupled flow), or how to
   *  make them: then they are made only when first needed. Why: simplifying a big airframe into panels took 23 s at the
   *  start of Play (session 9), mostly for bodies that never move fast enough for the coupled flow to matter, or whose
   *  panels were then too many and thrown away.
   *  @param remote what another thread needs to make the same panels (see FlowSolver.panels) */
  constructor(readonly faces: Faces, panels?: Panels | (() => Panels), private remote?: PanelJob) {
    if (typeof panels === 'function') this.pending = panels;
    else this.build(panels);
  }
  /** The coupled flow's panels (built now if they weren't yet). */
  get mesh(): PanelMesh | null {
    if (this.pending) { const f = this.pending, t = performance.now(); this.pending = null; this.build(f()); this.buildMs = performance.now() - t; }
    return this._mesh;
  }
  private build(panels: Panels | PanelSet) {
    const b = panels && typeof panels === 'object' && 'mesh' in panels ? panels : panelSet(panels as Panels);
    if (typeof b === 'string') this._off = b;
    else if (b) { this._mesh = b.mesh; this.verts = b.verts; }
  }
  /** being built in another thread */
  private building = false;
  /** The panels if they are there; otherwise (with a solver that builds them elsewhere) asks for them and returns null: the
   *  body keeps the per-face push until they arrive. Why: simplifying a part into panels took 0.9–5 s each when the folded
   *  Humboldt's linkage first moved (session 11), stopping the whole world in the physics thread. */
  private meshSoon(): PanelMesh | null {
    if (!this.pending || !solver?.panels || !this.remote) return this.mesh;
    if (!this.building) {
      this.building = true;
      const t = performance.now();
      solver.panels(this.remote, (p) => {
        this.building = false;
        if (!this.pending) return;   // built here meanwhile
        this.pending = null; this.build(p); this.buildMs = performance.now() - t;
      });
    }
    return null;
  }

  /** Wind direction and spin are binned: one wake layout (cheap) and one solve (expensive, only when
   *  needed) per bin. The wakes follow the binned air: Q̂ + r × Ω with Ω = ω/|Q|. */
  private binKey(dir: Vec3, spin: Vec3): { key: string; dir: Vec3; spin: Spin } {
    const step = (DIR_BIN_DEG * Math.PI) / 180;
    const dirKey = (d: Vec3) => {
      const th = Math.round(Math.acos(Math.max(-1, Math.min(1, d[1]))) / step), ph = Math.round(Math.atan2(d[2], d[0]) / step);
      const pole = th === 0 || th * step >= Math.PI - 1e-9;
      const T = th * step, P = pole ? 0 : ph * step;
      return { key: `${th},${pole ? 0 : ph}`, d: [Math.sin(T) * Math.cos(P), Math.cos(T), Math.sin(T) * Math.sin(P)] as Vec3 };
    };
    const D = dirKey(dir);
    const R = this.mesh!.size / 2, w = Math.hypot(...spin), sigma = w * R;
    let key = D.key, S: Spin = [0, 0, 0];
    if (sigma > SPIN_MIN) {
      const A = dirKey([spin[0] / w, spin[1] / w, spin[2] / w]);
      const k = Math.round(Math.log(sigma / SPIN_MIN) / Math.log(SPIN_STEP));
      const sb = (SPIN_MIN * SPIN_STEP ** k) / R;
      S = [A.d[0] * sb, A.d[1] * sb, A.d[2] * sb];
      key += `|${A.key},${k}`;
    }
    return { key, dir: D.d, spin: S };
  }
  private keep(l: Layout) {
    if (this.layouts.size > 512) this.layouts.delete(this.layouts.keys().next().value!);
    this.layouts.set(l.key, l);
    return l;
  }
  private bin(dir: Vec3, spin: Vec3) {
    const k = this.binKey(dir, spin);
    return this.layouts.get(k.key) ?? this.keep({ ...k, layout: trailingEdges(this.mesh!, k.dir, this.verts!, k.spin) });
  }
  /** wake layouts being worked out in another thread (bin keys) */
  private laying = new Set<string>();
  /** The layout for this air if it is known; otherwise (with a solver that lays them out elsewhere) asks for it and returns
   *  null. Why: laying out the wakes for each new air direction was 60 % of the Play thread's air time on the roll-out drone
   *  (0.8 s per simulated s, engine track). */
  private binSoon(dir: Vec3, spin: Vec3) {
    if (!solver?.layout) return this.bin(dir, spin);
    const k = this.binKey(dir, spin), l = this.layouts.get(k.key);
    if (l) return l;
    if (!this.laying.has(k.key)) {
      this.laying.add(k.key);
      solver.layout(this.mesh!, this.verts!, k.dir, k.spin, (lay) => {
        this.laying.delete(k.key);
        if (!this.layouts.has(k.key)) this.keep({ ...k, layout: lay ?? trailingEdges(this.mesh!, k.dir, this.verts!, k.spin) });
      });
    }
    return null;
  }
  /** solves sent to another thread and not back yet (bin keys) */
  private waiting = new Set<string>();
  /** solves that came back from another thread */
  solvedElsewhere = 0;
  /** @returns undefined while the solve is being worked out in another thread */
  private solution(b: Layout, async = false): PanelSolution | null | undefined {
    let s = this.cache.get(b.key);
    if (s === undefined && async && solver) {
      if (this.waiting.has(b.key)) return undefined;
      this.waiting.add(b.key);
      const m = this.mesh!;
      solver.solve(m, this.verts!, b.dir, b.spin, b.layout, (r, ms) => {
        this.waiting.delete(b.key);
        this.solveMs += ms; this.solves++; this.solvedElsewhere++;
        if (r && !physical(r, m)) { r = null; this.rejected++; }
        if (this.cache.size > 400) this.cache.delete(this.cache.keys().next().value!);
        this.cache.set(b.key, r);
      });
      return undefined;
    }
    if (s === undefined) {
      const t0 = performance.now();
      s = solvePanels(this.mesh!, this.verts!, b.dir, undefined, b.layout, b.spin);
      this.solveMs += performance.now() - t0; this.solves++;
      if (!physical(s, this.mesh!)) { s = null; this.rejected++; }
      // (about 60 kB each; identical loose parts share one flow and tumble through many directions)
      if (this.cache.size > 400) this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(b.key, s);
    }
    return s;
  }

  /** The solved air round this body for air Q and spin ω (body frame), for drawing it (the wind tunnel's smoke): its panels
   *  and their solution. Asks for whatever is missing (in other threads, when there are some) and returns null until it is
   *  there. Unlike `load` it solves blunt bodies too: the drawn air is then the attached flow (the tunnel's Why? says so). */
  solved(Q: Vec3, omega: Vec3): { mesh: PanelMesh; sol: PanelSolution } | null {
    const U = Math.hypot(...Q);
    if (!(U > 1e-3)) return null;
    const m = this.meshSoon();
    if (!m) return null;
    const bin = this.binSoon([Q[0] / U, Q[1] / U, Q[2] / U], [omega[0] / U, omega[1] / U, omega[2] / U]);
    const sol = bin ? this.solution(bin, true) : null;
    return sol ? { mesh: m, sol } : null;
  }

  /** Air load (body frame): wind, travel velocity and spin as in core/air.ts airLoad. */
  private area = -1;
  private reach = 0;
  /** @param opts.negligible a force (N) too small to change how this body moves (Play: 1 % of its weight, NEGLIGIBLE_AIR). When the
   *  coupled flow cannot change the push by more than that (≈ 4 q × area, COUPLED_MAX_CP), only the per-face push is
   *  worked out. Why: a slow part (a crank creeping at 0.1 m/s) turns its air direction through many bins, each a solve
   *  of up to 1.5 s, for forces of micronewtons (measured: 84–96 % of Play's time, src/bench/play.bench.test.ts).
   *  @param opts.async a solve not worked out yet is sent to another thread (setFlowSolver, if any); until it is back the body
   *  gets the per-face push (as broken-away air). */
  load(air: AirProps, wind: Vec3, vel: Vec3, omega: Vec3, origin: Vec3, opts: { perPart?: boolean; negligible?: number; async?: boolean } = {}): FlowReport {
    const nParts = this.faces.parts.length;
    const attached = new Float64Array(nParts);
    // air arriving at the body (at `origin`). Spin is measured about the frame's zero, so a spinning body
    // must have `origin` = 0 (Play: frame at the centre of mass); the readouts have no spin.
    const Q: Vec3 = [wind[0] - vel[0], wind[1] - vel[1], wind[2] - vel[2]];
    const U = Math.hypot(...Q);
    let skip = false;
    if (opts.negligible) {
      if (this.area < 0) {
        this.area = this.faces.a.reduce((x, y) => x + y, 0);
        const c = this.faces.c, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < c.length; i++) { lo[i % 3] = Math.min(lo[i % 3], c[i]); hi[i % 3] = Math.max(hi[i % 3], c[i]); }
        this.reach = c.length ? Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 : 0;
      }
      // fastest air any face meets: the arriving air plus the rim's own speed (|ω| × the body's half size)
      const Um = U + Math.hypot(...omega) * this.reach;
      skip = COUPLED_MAX_CP * 0.5 * air.rho * Um * Um * this.area < opts.negligible;
    }
    const m = skip || !(air.rho > 0 && U > 1e-3) ? null : opts.async ? this.meshSoon() : this.mesh;
    let bin: Layout | null = null;
    // how attached the air is at every panel and face: from the nearest thin trailing edge of the same part
    let panelAtt: Float64Array | null = null, faceAtt: Float64Array | null = null;
    if (m) {
      const d: Vec3 = [Q[0] / U, Q[1] / U, Q[2] / U];
      const spin: Vec3 = [omega[0] / U, omega[1] / U, omega[2] / U];
      bin = opts.async ? this.binSoon(d, spin) : this.bin(d, spin);
    }
    if (m && bin) {
      // attachment at each thin trailing edge, from the air that edge itself meets (wind + its own motion,
      // Q + r × ω); trusted only where the binned wake was laid within WAKE_VALID_DEG of that air
      const deg = (x: number) => (Math.acos(Math.max(-1, Math.min(1, x))) * 180) / Math.PI;
      const b = bin;
      // which thin trailing edge is nearest to each panel and face (same part): fixed for a wake layout, so found once
      const near = (b.near ??= nearestEdges(b.layout.wakes, m, this.faces));
      const a = new Float64Array(near.edges.length);
      let any = false;
      near.edges.forEach((w, k) => {
        const x = (w.v0[0] + w.v1[0]) / 2, y = (w.v0[1] + w.v1[1]) / 2, z = (w.v0[2] + w.v1[2]) / 2;
        const ql = unit([Q[0] + (y * omega[2] - z * omega[1]), Q[1] + (z * omega[0] - x * omega[2]), Q[2] + (x * omega[1] - y * omega[0])]);
        const qb = unit([b.dir[0] + (y * b.spin[2] - z * b.spin[1]), b.dir[1] + (z * b.spin[0] - x * b.spin[2]), b.dir[2] + (x * b.spin[1] - y * b.spin[0])]);
        if (deg(ql[0] * qb[0] + ql[1] * qb[1] + ql[2] * qb[2]) <= WAKE_VALID_DEG) {
          const ang = deg(ql[0] * w.te![0] + ql[1] * w.te![1] + ql[2] * w.te![2]);
          a[k] = Math.max(0, Math.min(1, (STALL_END_DEG - ang) / (STALL_END_DEG - STALL_START_DEG)));
          if (a[k] > 0) any = true;
        }
      });
      if (any) {
        const gather = (idx: Int32Array) => { const out = new Float64Array(idx.length); for (let i = 0; i < idx.length; i++) if (idx[i] >= 0) out[i] = a[idx[i]]; return out; };
        panelAtt = gather(near.panel);
        faceAtt = gather(near.face);
        // per part, for the report: area-weighted
        const area = new Float64Array(nParts);
        for (let i = 0; i < m.count; i++) { attached[m.part[i]] += panelAtt[i] * m.a[i]; area[m.part[i]] += m.a[i]; }
        for (let k = 0; k < nParts; k++) attached[k] = area[k] > 0 ? attached[k] / area[k] : 0;
      }
    }
    // broken-away push (scaled down where air is attached) + friction everywhere
    const scale = faceAtt ? faceAtt.map((a) => 1 - a) : undefined;
    const base = airLoad(this.faces, air, wind, vel, omega, origin, { perPart: opts.perPart, faceScale: scale });
    const out: FlowReport = { ...base, attached };
    if (!bin || !m || !panelAtt) return out;
    const sol = this.solution(bin, opts.async);
    if (!sol) {
      // unphysical solve, or not back from another thread yet: per-face push at full strength (as if broken away)
      return { ...airLoad(this.faces, air, wind, vel, omega, origin, { perPart: opts.perPart }), attached: new Float64Array(nParts) };
    }
    // attached flow: potential-flow pressure on every panel (Q∞ at r = Q + r × ω)
    const p = panelPressures(m, sol, air.rho, Q, omega);
    let Fx = 0, Fy = 0, Fz = 0, Mx = 0, My = 0, Mz = 0;
    for (let i = 0; i < m.count; i++) {
      const w = panelAtt[i];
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

/** Doublet strengths within MU_BOUND (see there), and finite. */
export function physical(s: PanelSolution, m: PanelMesh): boolean {
  const N = m.count;
  for (let k = 0; k < 6; k++) {
    const lim = MU_BOUND * (k < 3 ? m.size : m.size * m.size);
    for (let i = 0; i < N; i++) { const x = s.mu[k * N + i]; if (!(Math.abs(x) <= lim)) return false; }
  }
  return true;
}

const unit = (v: Vec3): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
