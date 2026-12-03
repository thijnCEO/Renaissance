// The faces air can reach, taken from the parts' real geometry (after cuts: a drilled hole removes
// faces and adds the hole's walls, so the air layer sees exactly what you built). Shared by Play
// (per rigid body, body frame) and the instant readouts in the kernel (whole model, world frame).

import * as THREE from 'three';
import type { MeshBVH } from 'three-mesh-bvh';
import type { Project, Part } from '../core/model';
import type { Faces } from '../core/air';
import { BodyFlow, panelSet, type PanelJob } from '../core/flow';
import { partGeometry } from '../viewport/geometry';
import { worldMatrix } from '../viewport/interference';
import { matterParts, unionSkin, cutResult } from '../core/cuts';
import { decimate, evenPanels, withinWork } from '../core/decimate';

type BVHGeom = THREE.BufferGeometry & { boundsTree?: MeshBVH };

/** Faces are split until no edge is longer than this fraction of the body's size (and at most
 *  MAX_EDGE_M), so the air's speed can differ along a long face — a spinning blade's tip moves faster
 *  than its root. */
const EDGE_FRACTION = 1 / 12, MAX_EDGE_M = 0.05, MIN_EDGE_M = 0.002, MAX_FACES = 6000, FACE_BUDGET = 3000;
/** How far outside a face we check whether another part of the same body covers it, m. A face buried
 *  in another part (a blade's root inside the hub it is fused to) meets no air. */
const COVER_CHECK_M = 0.0003;

const ray = new THREE.Ray(), dir = new THREE.Vector3(0.5773, 0.5774, 0.5775).normalize();
/** The part whose surface lies nearest to point p (frame), measured in the frame. */
function nearestPart(geoms: BVHGeom[], mats: THREE.Matrix4[], inv: THREE.Matrix4[], p: THREE.Vector3): number {
  let best = 0, bestD = Infinity;
  const q = new THREE.Vector3();
  geoms.forEach((g, k) => {
    if (!g.boundsTree) return;
    const hit = g.boundsTree.closestPointToPoint(p.clone().applyMatrix4(inv[k]));
    if (!hit) return;
    const d = q.copy(hit.point).applyMatrix4(mats[k]).distanceTo(p);
    if (d < bestD) { bestD = d; best = k; }
  });
  return best;
}

function inside(geom: BVHGeom, pLocal: THREE.Vector3): boolean {
  if (!geom.boundsTree || !geom.boundingBox?.containsPoint(pLocal)) return false;
  ray.set(pLocal, dir);
  return geom.boundsTree.raycast(ray, THREE.DoubleSide).length % 2 === 1;
}

/**
 * @param toFrame each part's matrix from its local frame (mm) into the faces' frame (m)
 */
export interface FaceOptions {
  /** longest edge as a fraction of the body's size (default 1/12) */
  edgeFraction?: number;
  /** cap on faces before splitting stops (default 6000) */
  maxFaces?: number;
  /** keep each face's three corners (for the coupled flow's panels) */
  keepVerts?: boolean;
  /** aim for about this many faces in all (splits less on big bodies) */
  budget?: number;
  /** first merge corners wherever the surface moves less than this fraction of the body's size
   *  (core/decimate.ts) — the coupled flow's panels: a 72-sided shaft needs far fewer sides than the
   *  screen does, and every panel saved goes to the parts that turn the air */
  simplify?: number;
}
/** How far simplifying may move the surface: never less than this (m)… */
const SIMPLIFY_MIN_M = 0.00002, SIMPLIFY_MAX_M = 0.00025;

export function facesOf(project: Project, parts: Part[], toFrame: (p: Part) => THREE.Matrix4, opts: FaceOptions = {}): Faces & { v?: Float64Array } {
  const EDGE = opts.edgeFraction ?? EDGE_FRACTION, CAP = opts.maxFaces ?? MAX_FACES;
  opts = { budget: FACE_BUDGET, ...opts };
  const tris: number[][] = [];   // per part: flat xyz × 3 per triangle, frame metres
  const geoms = parts.map((p) => partGeometry(project, p) as BVHGeom);
  const mats = parts.map(toFrame);
  const inv = mats.map((m) => m.clone().invert());
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  // several parts moving as one: use their united outer skin (one closed surface, no buried faces) and
  // give each skin face to the part it lies on
  let skin = parts.length > 1 ? unionSkin(project, parts, (p) => new THREE.Matrix4().makeScale(1000, 1000, 1000).multiply(mats[parts.indexOf(p)]).elements) : null;
  const tolOf = (t: ArrayLike<number>) => {
    const b = new THREE.Box3();
    for (let i = 0; i < t.length; i += 3) b.expandByPoint(v.set(t[i], t[i + 1], t[i + 2]));
    return Math.min(SIMPLIFY_MAX_M, Math.max(SIMPLIFY_MIN_M, opts.simplify! * b.getSize(new THREE.Vector3()).length()));
  };
  // panels (corners kept) are split conformingly before they are given out to parts: an edge is split in
  // both faces that share it, so the coupled flow's surface has no cracks (T-junctions)
  const conform = !!opts.keepVerts && !!opts.simplify;
  const budget = opts.budget ?? CAP;
  if (skin && opts.simplify) {
    const m = Float64Array.from(skin, (x) => x / 1000);
    skin = Float64Array.from(conform ? evenPanels(m, tolOf(m), budget) : decimate(m, tolOf(m)), (x) => x * 1000);
  }
  if (skin) {
    const per: number[][] = parts.map(() => []);
    const cc = new THREE.Vector3(), nrm = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
    for (let i = 0; i < skin.length; i += 9) {
      const t = Array.from(skin.subarray(i, i + 9), (x) => x / 1000);
      cc.set((t[0] + t[3] + t[6]) / 3, (t[1] + t[4] + t[7]) / 3, (t[2] + t[5] + t[8]) / 3);
      nrm.crossVectors(u.set(t[3] - t[0], t[4] - t[1], t[5] - t[2]), w.set(t[6] - t[0], t[7] - t[1], t[8] - t[2])).normalize();
      // just inside the skin: which part's material is that?
      let owner = -1;
      for (let k = 0; k < parts.length; k++) if (inside(geoms[k], cc.clone().addScaledVector(nrm, -COVER_CHECK_M).applyMatrix4(inv[k]))) { owner = k; break; }
      // simplifying moves the skin by up to SIMPLIFY_MAX_M, so on a thin sheet the probe can miss every
      // part: then the face belongs to the part whose surface is nearest (it used to default to the
      // first part — 230 blade panels of the turbine were counted as the shaft)
      if (owner < 0) owner = nearestPart(geoms, mats, inv, cc);
      per[owner].push(...t);
      for (let k = 0; k < 9; k += 3) box.expandByPoint(v.set(t[k], t[k + 1], t[k + 2]));
    }
    tris.push(...per);
  } else parts.forEach((_, k) => {
    const pos = geoms[k].getAttribute('position');
    const idx = geoms[k].getIndex();
    const nTri = idx ? idx.count / 3 : pos.count / 3;
    const out: number[] = [];
    for (let t = 0; t < nTri; t++) for (let j = 0; j < 3; j++) {
      const vi = idx ? idx.getX(t * 3 + j) : t * 3 + j;
      v.fromBufferAttribute(pos, vi).applyMatrix4(mats[k]);
      out.push(v.x, v.y, v.z);
      box.expandByPoint(v);
    }
    tris.push(!opts.simplify ? out : Array.from(conform ? evenPanels(Float64Array.from(out), tolOf(out), budget / parts.length) : decimate(Float64Array.from(out), tolOf(out))));
  });
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3(), pc = new THREE.Vector3();
  const size = box.isEmpty() ? 0 : box.getSize(new THREE.Vector3()).length();
  const length = box.isEmpty() ? 0 : Math.max(...box.getSize(new THREE.Vector3()).toArray());
  const total = tris.reduce((s, t) => s + t.length / 9, 0);
  // finer split for bigger bodies, but never more than MAX_FACES in all
  let h = Math.min(MAX_EDGE_M, Math.max(MIN_EDGE_M, size * EDGE));
  if (conform) h = Infinity;            // already split, without cracks
  else if (opts.budget) {
    // dry run: how many faces would edge length h give? Grow h until it fits the budget.
    const leaves = (t: number[], i: number, hh: number) => {
      let n = 0;
      const go = (a: number[], d: number) => {
        const l0 = Math.hypot(a[0] - a[3], a[1] - a[4], a[2] - a[5]), l1 = Math.hypot(a[3] - a[6], a[4] - a[7], a[5] - a[8]), l2 = Math.hypot(a[6] - a[0], a[7] - a[1], a[8] - a[2]);
        const L = Math.max(l0, l1, l2);
        if (L <= hh || d >= 14) { n++; return; }
        const k0 = L === l0 ? 0 : L === l1 ? 3 : 6, k1 = (k0 + 3) % 9, k2 = (k0 + 6) % 9;
        const M = [(a[k0] + a[k1]) / 2, (a[k0 + 1] + a[k1 + 1]) / 2, (a[k0 + 2] + a[k1 + 2]) / 2];
        const P0 = a.slice(k0, k0 + 3), P1 = a.slice(k1, k1 + 3), P2 = a.slice(k2, k2 + 3);
        go([...P0, ...M, ...P2], d + 1); go([...M, ...P1, ...P2], d + 1);
      };
      go(t.slice(i, i + 9), 0);
      return n;
    };
    const count = (hh: number) => tris.reduce((s, t) => { for (let i = 0; i < t.length; i += 9) s += leaves(t, i, hh); return s; }, 0);
    while (count(h) > opts.budget && h < size) h *= 1.25;
  }
  if (total > CAP) h = Infinity;

  const c: number[] = [], n: number[] = [], a: number[] = [], part: number[] = [], vk: number[] = [];
  const emit = (k: number, ax: number[], depth: number) => {
    A.fromArray(ax, 0); B.fromArray(ax, 3); C.fromArray(ax, 6);
    const longest = Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A));
    if (longest > h && depth < 14 && c.length / 3 < CAP * 4) {
      // split the longest edge in two (keeps thin faces from multiplying: a 300 × 1 mm strip becomes
      // shorter strips, not thousands of slivers)
      const dAB = A.distanceTo(B), dBC = B.distanceTo(C);
      const k0 = longest === dAB ? 0 : longest === dBC ? 3 : 6, k1 = (k0 + 3) % 9, k2 = (k0 + 6) % 9;
      const P0 = ax.slice(k0, k0 + 3), P1 = ax.slice(k1, k1 + 3), P2 = ax.slice(k2, k2 + 3);
      const M = [(P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2, (P0[2] + P1[2]) / 2];
      emit(k, [...P0, ...M, ...P2], depth + 1);
      emit(k, [...M, ...P1, ...P2], depth + 1);
      return;
    }
    e1.subVectors(B, A); e2.subVectors(C, A); nn.crossVectors(e1, e2);
    const area = nn.length() / 2;
    if (area < 1e-12) return;
    nn.normalize();
    pc.addVectors(A, B).add(C).divideScalar(3);
    // covered by another part of the same body? (checked just outside the face)
    if (!skin) for (let o = 0; o < parts.length; o++) {
      if (o === k) continue;
      const pLocal = pc.clone().addScaledVector(nn, COVER_CHECK_M).applyMatrix4(inv[o]);
      if (inside(geoms[o], pLocal)) return;
    }
    c.push(pc.x, pc.y, pc.z); n.push(nn.x, nn.y, nn.z); a.push(area); part.push(k);
    if (opts.keepVerts) vk.push(...ax);
  };
  tris.forEach((t, k) => { for (let i = 0; i < t.length; i += 9) emit(k, t.slice(i, i + 9), 0); });
  return { count: a.length, c: Float64Array.from(c), n: Float64Array.from(n), a: Float64Array.from(a), part: Int32Array.from(part), parts: parts.map((p) => p.id), length, ...(opts.keepVerts ? { v: Float64Array.from(vk) } : {}) };
}

// ─── The whole model as it stands (instant readouts in the kernel) ───────
const modelCache = new WeakMap<Project, Faces>();
/** Every face of every real part (cuts applied, faces buried in a neighbour skipped), world frame, m. */
export function modelFaces(project: Project): Faces {
  let f = modelCache.get(project);
  if (!f) {
    const toM = new THREE.Matrix4().makeScale(1e-3, 1e-3, 1e-3);
    f = facesOf(project, matterParts(project), (p) => toM.clone().multiply(worldMatrix(project, p.id)));
    modelCache.set(project, f);
  }
  return f;
}

/** How far air travels along the model: its length in X (the direction the air flows), m. Used for the
 *  Reynolds number. 1 m when there is nothing yet. */
export function flowLength(project: Project): number {
  const box = new THREE.Box3();
  for (const p of matterParts(project)) box.union(partGeometry(project, p).boundingBox!.clone().applyMatrix4(worldMatrix(project, p.id)));
  return box.isEmpty() ? 1 : Math.max(1e-3, (box.max.x - box.min.x) / 1000);
}

/** Simplify the panels (merge corners where the surface moves < 5e-4 of the body's size, at most 0.25 mm):
 *  the turbine rotor goes from 2030 panels to 666, under the coupled-flow cap. */
export const PANEL_SIMPLIFY = 5e-4;
/** Coarser faces with their corners: the panels of the coupled flow (an N×N solve per wake layout). */
export const PANEL_OPTIONS: FaceOptions = { edgeFraction: 1 / 6, maxFaces: 700, keepVerts: true, budget: 1200, simplify: PANEL_SIMPLIFY };
/** Most simplifying work (point-to-triangle checks, core/decimate.ts withinWork) one body's panels may take: ≈ 5 s on a
 *  laptop. Above it the body keeps the per-face push only, as with too many panels. Measured (session 9): the most any test's
 *  body needs is 58 M; the Humboldt's 49-part airframe needs 378 M (24 s) and then has 5 900 panels, too many to solve. */
export const PANEL_WORK = 80e6;
const panelsOf = (project: Project, parts: Part[], toFrame: (p: Part) => THREE.Matrix4) =>
  withinWork(PANEL_WORK, () => facesOf(project, parts, toFrame, PANEL_OPTIONS)) ?? 'too detailed to simplify into panels in reasonable time';

/** The air model of one set of parts moving as one (faces for the per-face push, panels for the coupled flow). */
export function flowOf(project: Project, parts: Part[], toFrame: (p: Part) => THREE.Matrix4): BodyFlow {
  // Same shapes in the same places relative to one another → same air (copies of a rotor; pressing Play
  // again), to about 1 µm and 0.0006°. Preparing it takes seconds for a 30-blade rotor, so it is kept, with the wakes it has solved.
  const key = JSON.stringify(parts.map((p) => {
    const cut = cutResult(project, p);
    return [p.shape, p.shell.hollow ? p.shell : null, cut?.key ?? null, toFrame(p).elements.map((v, i) => Math.round(v * (i < 12 ? 1e8 : 1e6)) || 0)];
  }));
  let f = bodyFlows.get(key);
  if (f) { bodyFlows.delete(key); bodyFlows.set(key, f); return f; }
  f = makeFlow(project, parts, toFrame);
  bodyFlows.set(key, f);
  if (bodyFlows.size > 24) bodyFlows.delete(bodyFlows.keys().next().value!);
  return f;
}
const bodyFlows = new Map<string, BodyFlow>();
function makeFlow(project: Project, parts: Part[], toFrame: (p: Part) => THREE.Matrix4): BodyFlow {
  // the panels are made only when the coupled flow is first needed (BodyFlow.mesh), in Play in a helper thread (panelsFor)
  const job: PanelJob = { project, parts: parts.map((p) => p.id), frames: parts.map((p) => toFrame(p).elements.slice()) };
  return new BodyFlow(facesOf(project, parts, toFrame), () => panelsOf(project, parts, toFrame), job);
}
/** A body's panels made from what another thread sent (BodyFlow's PanelJob): the same as made in Play's own thread. */
export function panelsFor(job: PanelJob) {
  const project = job.project as Project, parts = job.parts.map((id) => project.nodes[id] as Part);
  const frames = new Map(parts.map((p, i) => [p.id, new THREE.Matrix4().fromArray(job.frames[i])]));
  return panelSet(panelsOf(project, parts, (p) => frames.get(p.id)!.clone()));
}

const flowCache = new WeakMap<Project, BodyFlow>();
/** The whole model as it stands, world frame, for the instant readouts. */
export function modelFlow(project: Project): BodyFlow {
  let f = flowCache.get(project);
  if (!f) {
    const toM = new THREE.Matrix4().makeScale(1e-3, 1e-3, 1e-3);
    f = new BodyFlow(modelFaces(project), panelsOf(project, matterParts(project), (p) => toM.clone().multiply(worldMatrix(project, p.id))));
    flowCache.set(project, f);
  }
  return f;
}
