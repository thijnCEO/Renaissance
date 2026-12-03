// The air's slow work in other threads (owner #131: "Yeah just multiple threads"). The Play thread asks (core/flow.ts
// FlowSolver); a few helper threads (sim/solveWorker.ts) work it out side by side: a body's panels (simplifying its parts,
// 0.9–5 s) and its flow solves (0.4–2.5 s each). The answer comes back as a message and the body uses it from its next air
// update; until then it keeps the per-face push.

import type { FlowSolver, PanelJob, PanelSet } from '../core/flow';
import { solvePanels, trailingEdges, type PanelMesh, type PanelSolution, type Spin } from '../core/panel';
import type { Vec3 } from '../core/math';
import { panelsFor } from './airFaces';
import { flowField } from '../core/flowField';
import { modelBox, rake, trace, type SmokeLine } from '../core/streamlines';
import type { SolvedAir } from './runtime';

type Layout = ReturnType<typeof trailingEdges>;
export interface SolveRequest {
  /** 'layout': only the wake layout for this air direction and spin (core/panel.ts trailingEdges), no solve */
  kind: 'solve' | 'layout'; job: number; id: number; dir: Vec3; spin: Spin; layout?: Layout;
  /** the body's panels, sent only the first time this helper sees them */
  mesh?: PanelMesh; verts?: Float64Array;
}
export interface PanelRequest { kind: 'panels'; job: number; panels: PanelJob }
/** the wind tunnel's smoke lines through every body's solved air (core/streamlines.ts); panels sent only when the helper
 *  hasn't got them */
export interface TraceRequest { kind: 'trace'; job: number; wind: Vec3; bodies: (Omit<SolvedAir, 'mesh'> & { mid: number; mesh?: PanelMesh })[] }
export type HelperRequest = SolveRequest | PanelRequest | TraceRequest;
export interface HelperReply {
  job: number; ms: number;
  s?: PanelSolution | null;
  p?: PanelSet | string | null;
  lay?: Layout | null;
  lines?: SmokeLine[];
  /** the helper had dropped these panels: ask again with them */
  lost?: boolean;
}

/** Smoke lines through these bodies' air (in whichever thread this runs). */
export function smoke(wind: Vec3, bodies: { mesh: PanelMesh; sol: PanelSolution; Q: Vec3; w: Vec3; q: SolvedAir['q']; com: Vec3 }[]): SmokeLine[] {
  const placed = bodies.map((b) => ({ field: flowField(b.mesh, b.sol, b.Q, b.w), q: b.q, com: b.com }));
  return placed.length ? trace(placed, wind, rake(modelBox(placed))) : [];
}

/** In a helper thread: the panels it was sent, kept with their body-on-body influences (half the cost of a solve, cached
 *  in core/panel.ts per panel set), so a body's later solves cost only its wakes and the factorisation. */
const meshes = new Map<number, { m: PanelMesh; verts: Float64Array }>();
/** most bodies' panels one helper keeps (each up to ≈ 20 MB with its influences at 1600 panels) */
const KEEP = 24;
function keepMesh(id: number, m: PanelMesh, verts: Float64Array) {
  if (meshes.has(id)) return;
  meshes.set(id, { m, verts });
  if (meshes.size > KEEP) meshes.delete(meshes.keys().next().value!);
}
export function answer(r: HelperRequest): HelperReply {
  const t = performance.now();
  if (r.kind === 'panels') {
    let p: HelperReply['p'] = null;
    try { p = panelsFor(r.panels); } catch { p = null; }
    return { job: r.job, p, ms: performance.now() - t };
  }
  if (r.kind === 'trace') {
    for (const b of r.bodies) if (b.mesh) keepMesh(b.mid, b.mesh, new Float64Array(0));
    const missing = r.bodies.some((b) => !meshes.has(b.mid));
    if (missing) return { job: r.job, ms: 0, lost: true };
    let lines: SmokeLine[] = [];
    try { lines = smoke(r.wind, r.bodies.map((b) => ({ ...b, mesh: meshes.get(b.mid)!.m }))); } catch { lines = []; }
    return { job: r.job, lines, ms: performance.now() - t };
  }
  if (r.mesh) {
    meshes.set(r.id, { m: r.mesh, verts: r.verts! });
    if (meshes.size > KEEP) meshes.delete(meshes.keys().next().value!);
  }
  const held = meshes.get(r.id);
  if (r.kind === 'layout') {
    let lay: Layout | null = null;
    if (held) { try { lay = trailingEdges(held.m, r.dir, held.verts, r.spin); } catch { lay = null; } }
    return { job: r.job, lay, ms: performance.now() - t, lost: !held };
  }
  let s: PanelSolution | null = null;
  if (held) { try { s = solvePanels(held.m, held.verts, r.dir, undefined, r.layout!, r.spin); } catch { s = null; } }
  return { job: r.job, s, ms: performance.now() - t, lost: !held };
}
/** what a reply can hand over without copying */
export function transfers(r: HelperReply): Transferable[] {
  const out: Transferable[] = [];
  if (r.s) out.push(r.s.mu.buffer);
  for (const l of r.lines ?? []) out.push(l.points.buffer, l.speed.buffer, l.time.buffer);
  return out;
}

type Job =
  | { kind: 'solve'; req: Omit<SolveRequest, 'job'>; m: PanelMesh; verts: Float64Array; done: (s: PanelSolution | null, ms: number) => void }
  | { kind: 'layout'; req: Omit<SolveRequest, 'job'>; m: PanelMesh; verts: Float64Array; done: (l: Layout | null) => void }
  | { kind: 'panels'; req: Omit<PanelRequest, 'job'>; done: (p: PanelSet | string | null) => void }
  | { kind: 'trace'; wind: Vec3; bodies: SolvedAir[]; done: (lines: SmokeLine[], ms: number) => void };

/** How many helpers: the machine's cores less two (the page, the Play thread), at least 1, at most 4. Why 4: each holds
 *  every moving body's influences (up to ≈ 20 MB each); past 4 the few bodies solving at once rarely use more. */
export function helperCount(cores = (globalThis.navigator?.hardwareConcurrency ?? 4)): number {
  return Math.max(1, Math.min(4, cores - 2));
}

export class SolvePool implements FlowSolver {
  /** started on the first job (the readouts' thread never needs any) */
  private helpers: { w: Worker; busy: number; has: Set<number> }[] = [];
  private ids = new WeakMap<PanelMesh, number>();
  private next = 1;
  private jobs = new Map<number, Job>();
  private job = 1;
  /** jobs sent and not back yet */
  get inFlight() { return this.jobs.size; }

  constructor(private make: () => Worker, private n = helperCount()) {}
  private start() {
    this.helpers = Array.from({ length: this.n }, (_, i) => {
      const w = this.make();
      w.onmessage = (e: MessageEvent<HelperReply>) => this.reply(i, e.data);
      // handled here (work goes on in the Play thread): not passed on, or the page would think Play itself stopped
      w.onerror = (e?: Event) => { e?.preventDefault?.(); this.fail(); };
      return { w, busy: 0, has: new Set<number>() };
    });
  }

  solve(m: PanelMesh, verts: Float64Array, dir: Vec3, spin: Spin, layout: ReturnType<typeof trailingEdges>, done: (s: PanelSolution | null, ms: number) => void) {
    let id = this.ids.get(m);
    if (!id) this.ids.set(m, (id = this.next++));
    this.send({ kind: 'solve', req: { kind: 'solve', id, dir, spin, layout }, m, verts, done });
  }
  layout(m: PanelMesh, verts: Float64Array, dir: Vec3, spin: Spin, done: (l: Layout | null) => void) {
    let id = this.ids.get(m);
    if (!id) this.ids.set(m, (id = this.next++));
    this.send({ kind: 'layout', req: { kind: 'layout', id, dir, spin }, m, verts, done });
  }
  panels(job: PanelJob, done: (p: PanelSet | string | null) => void) {
    this.send({ kind: 'panels', req: { kind: 'panels', panels: job }, done });
  }
  /** The wind tunnel's smoke lines, traced in a helper (about a second of work: never in the physics thread). */
  trace(wind: Vec3, bodies: SolvedAir[], done: (lines: SmokeLine[], ms: number) => void) {
    this.send({ kind: 'trace', wind, bodies, done });
  }
  private idOf(m: PanelMesh) { let id = this.ids.get(m); if (!id) this.ids.set(m, (id = this.next++)); return id; }

  /** a helper couldn't start or crashed: everything is worked out here again, as before (slower, never lost) */
  private broken = false;
  private fail() {
    this.broken = true;
    this.dispose();
  }
  private here(j: Job) {
    if (j.kind === 'panels') { j.done(answer({ ...j.req, job: 0 }).p ?? null); return; }
    if (j.kind === 'trace') { const t = performance.now(); let l: SmokeLine[] = []; try { l = smoke(j.wind, j.bodies); } catch { l = []; } j.done(l, performance.now() - t); return; }
    if (j.kind === 'layout') { let l: Layout | null = null; try { l = trailingEdges(j.m, j.req.dir, j.verts, j.req.spin); } catch { l = null; } j.done(l); return; }
    const t = performance.now();
    let s: PanelSolution | null = null;
    try { s = solvePanels(j.m, j.verts, j.req.dir, undefined, j.req.layout!, j.req.spin); } catch { s = null; }
    j.done(s, performance.now() - t);
  }

  private send(j: Job) {
    if (this.broken) { this.here(j); return; }
    if (!this.helpers.length) this.start();
    const id = j.kind === 'solve' || j.kind === 'layout' ? j.req.id : -1;
    // least busy helper; among equals one that already holds this body's panels (its influences are worked out there)
    let best = 0;
    this.helpers.forEach((h, i) => {
      const b = this.helpers[best];
      if (h.busy < b.busy || (h.busy === b.busy && h.has.has(id) && !b.has.has(id))) best = i;
    });
    const h = this.helpers[best], job = this.job++;
    let req: HelperRequest;
    if (j.kind === 'trace') {
      req = { kind: 'trace', job, wind: j.wind, bodies: j.bodies.map(({ mesh, ...b }) => {
        const mid = this.idOf(mesh);
        if (h.has.has(mid)) return { ...b, mid };
        h.has.add(mid);
        return { ...b, mid, mesh };
      }) };
    } else if (j.kind !== 'panels') {
      req = { ...j.req, job };
      if (!h.has.has(id)) { req.mesh = j.m; req.verts = j.verts; h.has.add(id); }
    } else req = { ...j.req, job };
    h.busy++;
    this.jobs.set(job, j);
    h.w.postMessage(req);
  }

  private reply(i: number, r: HelperReply) {
    const h = this.helpers[i], j = this.jobs.get(r.job);
    if (h) h.busy = Math.max(0, h.busy - 1);
    if (!j) return;
    this.jobs.delete(r.job);
    if (j.kind === 'panels') { j.done(r.p ?? null); return; }
    if (j.kind === 'trace') {
      if (r.lost) { for (const b of j.bodies) h?.has.delete(this.idOf(b.mesh)); this.send(j); return; }
      j.done(r.lines ?? [], r.ms); return;
    }
    if (r.lost) { h?.has.delete(j.req.id); this.send(j); return; }
    if (j.kind === 'layout') { j.done(r.lay ?? null); return; }
    j.done(r.s ?? null, r.ms);
  }

  /** stops the helpers; jobs still out are worked out here */
  dispose() {
    for (const h of this.helpers) h.w.terminate();
    this.helpers = [];
    const left = [...this.jobs.values()];
    this.jobs.clear();
    for (const j of left) this.here(j);
  }
}
