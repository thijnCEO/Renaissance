// Where do two parts touch? Closest points between their real surfaces
// (BVH-accelerated), used to place joints, suggest connections and size struts.

import * as THREE from 'three';
import type { MeshBVH } from 'three-mesh-bvh';
import type { Project } from '../core/model';
import { partGeometry } from './geometry';
import { isMatter, matterParts } from '../core/cuts';
import { worldMatrix } from './interference';

type BVHGeom = THREE.BufferGeometry & { boundsTree: MeshBVH };

export interface Contact {
  /** gap between surfaces in mm (0 when touching or overlapping) */
  distance: number;
  /** closest point on part a, world mm */
  pa: THREE.Vector3;
  /** closest point on part b, world mm */
  pb: THREE.Vector3;
  /** midpoint — where a joint would sit */
  point: THREE.Vector3;
}

export const TOUCH_MM = 0.5;

export function findContact(project: Project, a: string, b: string): Contact | null {
  const A = project.nodes[a], B = project.nodes[b];
  if (!isMatter(A) || !isMatter(B)) return null; // empty space (a cut) touches nothing
  const ga = partGeometry(project, A) as BVHGeom;
  const gb = partGeometry(project, B) as BVHGeom;
  const ma = worldMatrix(project, a), mb = worldMatrix(project, b);
  const bToA = ma.clone().invert().multiply(mb);
  const t1 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const t2 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const hit = ga.boundsTree.closestPointToGeometry(gb, bToA, t1, t2);
  if (!hit) return null;
  const pa = t1.point.clone().applyMatrix4(ma);
  // target2 is reported in the frame of geometry b
  const pb = t2.point.clone().applyMatrix4(mb);
  // overlapping parts: closest-point distance is 0 but the points may sit on a surface; use the overlap centre
  let distance = Math.max(0, t1.distance);
  let point = pa.clone().add(pb).multiplyScalar(0.5);
  const boxA = ga.boundingBox!.clone().applyMatrix4(ma), boxB = gb.boundingBox!.clone().applyMatrix4(mb);
  if (distance <= TOUCH_MM && boxA.intersectsBox(boxB)) {
    const overlap = boxA.clone().intersect(boxB);
    if (!overlap.isEmpty()) point = overlap.getCenter(new THREE.Vector3());
    distance = Math.min(distance, TOUCH_MM);
  }
  return { distance, pa, pb, point };
}

/** Touching pairs that have no joint yet (candidates to connect). */
export function suggestConnections(project: Project, partId?: string): { a: string; b: string; contact: Contact }[] {
  const parts = matterParts(project);
  const joined = new Set((project.joints ?? []).map((j) => [j.a, j.b].sort().join('|')));
  const out: { a: string; b: string; contact: Contact }[] = [];
  const boxes = new Map(parts.map((p) => [p.id, partGeometry(project, p).boundingBox!.clone().applyMatrix4(worldMatrix(project, p.id)).expandByScalar(TOUCH_MM)]));
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i].id, b = parts[j].id;
      if (partId && a !== partId && b !== partId) continue;
      if (joined.has([a, b].sort().join('|'))) continue;
      if (!boxes.get(a)!.intersectsBox(boxes.get(b)!)) continue;
      const c = findContact(project, a, b);
      if (c && c.distance <= TOUCH_MM) out.push({ a, b, contact: c });
    }
  }
  return out;
}
