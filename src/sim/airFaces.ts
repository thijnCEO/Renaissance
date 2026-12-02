// The faces air can reach, taken from the parts' real geometry (after cuts: a drilled hole removes
// faces and adds the hole's walls, so the air layer sees exactly what you built). Shared by Play
// (per rigid body, body frame) and the instant readouts in the kernel (whole model, world frame).

import * as THREE from 'three';
import type { MeshBVH } from 'three-mesh-bvh';
import type { Project, Part } from '../core/model';
import type { Faces } from '../core/air';
import { partGeometry } from '../viewport/geometry';
import { worldMatrix } from '../viewport/interference';
import { matterParts } from '../core/cuts';

type BVHGeom = THREE.BufferGeometry & { boundsTree?: MeshBVH };

/** Faces are split until no edge is longer than this fraction of the body's size (and at most
 *  MAX_EDGE_M), so the air's speed can differ along a long face — a spinning blade's tip moves faster
 *  than its root. */
const EDGE_FRACTION = 1 / 12, MAX_EDGE_M = 0.05, MIN_EDGE_M = 0.002, MAX_FACES = 6000;
/** How far outside a face we check whether another part of the same body covers it, m. A face buried
 *  in another part (a blade's root inside the hub it is fused to) meets no air. */
const COVER_CHECK_M = 0.0003;

const ray = new THREE.Ray(), dir = new THREE.Vector3(0.5773, 0.5774, 0.5775).normalize();
function inside(geom: BVHGeom, pLocal: THREE.Vector3): boolean {
  if (!geom.boundsTree || !geom.boundingBox?.containsPoint(pLocal)) return false;
  ray.set(pLocal, dir);
  return geom.boundsTree.raycast(ray, THREE.DoubleSide).length % 2 === 1;
}

/**
 * @param toFrame each part's matrix from its local frame (mm) into the faces' frame (m)
 */
export function facesOf(project: Project, parts: Part[], toFrame: (p: Part) => THREE.Matrix4): Faces {
  const tris: number[][] = [];   // per part: flat xyz × 3 per triangle, frame metres
  const geoms = parts.map((p) => partGeometry(project, p) as BVHGeom);
  const mats = parts.map(toFrame);
  const inv = mats.map((m) => m.clone().invert());
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  parts.forEach((_, k) => {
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
    tris.push(out);
  });
  const size = box.isEmpty() ? 0 : box.getSize(new THREE.Vector3()).length();
  const length = box.isEmpty() ? 0 : Math.max(...box.getSize(new THREE.Vector3()).toArray());
  const total = tris.reduce((s, t) => s + t.length / 9, 0);
  // finer split for bigger bodies, but never more than MAX_FACES in all
  let h = Math.min(MAX_EDGE_M, Math.max(MIN_EDGE_M, size * EDGE_FRACTION));
  if (total > MAX_FACES) h = Infinity;

  const c: number[] = [], n: number[] = [], a: number[] = [], part: number[] = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3(), pc = new THREE.Vector3();
  const emit = (k: number, ax: number[], depth: number) => {
    A.fromArray(ax, 0); B.fromArray(ax, 3); C.fromArray(ax, 6);
    const longest = Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A));
    if (longest > h && depth < 8 && c.length / 3 < MAX_FACES * 4) {
      const ab = [(ax[0] + ax[3]) / 2, (ax[1] + ax[4]) / 2, (ax[2] + ax[5]) / 2];
      const bc = [(ax[3] + ax[6]) / 2, (ax[4] + ax[7]) / 2, (ax[5] + ax[8]) / 2];
      const ca = [(ax[6] + ax[0]) / 2, (ax[7] + ax[1]) / 2, (ax[8] + ax[2]) / 2];
      const a0 = ax.slice(0, 3), b0 = ax.slice(3, 6), c0 = ax.slice(6, 9);
      emit(k, [...a0, ...ab, ...ca], depth + 1); emit(k, [...ab, ...b0, ...bc], depth + 1);
      emit(k, [...ca, ...bc, ...c0], depth + 1); emit(k, [...ab, ...bc, ...ca], depth + 1);
      return;
    }
    e1.subVectors(B, A); e2.subVectors(C, A); nn.crossVectors(e1, e2);
    const area = nn.length() / 2;
    if (area < 1e-12) return;
    nn.normalize();
    pc.addVectors(A, B).add(C).divideScalar(3);
    // covered by another part of the same body? (checked just outside the face)
    for (let o = 0; o < parts.length; o++) {
      if (o === k) continue;
      const pLocal = pc.clone().addScaledVector(nn, COVER_CHECK_M).applyMatrix4(inv[o]);
      if (inside(geoms[o], pLocal)) return;
    }
    c.push(pc.x, pc.y, pc.z); n.push(nn.x, nn.y, nn.z); a.push(area); part.push(k);
  };
  tris.forEach((t, k) => { for (let i = 0; i < t.length; i += 9) emit(k, t.slice(i, i + 9), 0); });
  return { count: a.length, c: Float64Array.from(c), n: Float64Array.from(n), a: Float64Array.from(a), part: Int32Array.from(part), parts: parts.map((p) => p.id), length };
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
