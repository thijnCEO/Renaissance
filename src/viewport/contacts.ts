// Where do two parts touch? Closest points between their real surfaces
// (BVH-accelerated), used to place joints, suggest connections and size struts.

import * as THREE from 'three';
import type { MeshBVH } from 'three-mesh-bvh';
import { isRigidJoint, type Joint, type Project } from '../core/model';
import { partGeometry } from './geometry';
import { isMatter, matterParts, overlapCentre } from '../core/cuts';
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
  // One part sunk into the other (a blade in a hub): they meet all over the space they share, so the contact
  // is the middle of it. (The closest-point search doesn't see surfaces that cross: it reported a blade sunk
  // 7 mm into a cone as 16 mm away from it, session 7.)
  const centre = ga.boundsTree.intersectsGeometry(gb, bToA) ? overlapCentre(project, a, b) : null;
  if (centre) {
    const c = new THREE.Vector3(...centre);
    return { distance: 0, pa: c.clone(), pb: c.clone(), point: c };
  }
  const t1 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const t2 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const hit = ga.boundsTree.closestPointToGeometry(gb, bToA, t1, t2);
  if (!hit) return null;
  const pa = t1.point.clone().applyMatrix4(ma);
  // target2 is reported in the frame of geometry b
  const pb = t2.point.clone().applyMatrix4(mb);
  const distance = Math.max(0, t1.distance);
  let point = pa.clone().add(pb).multiplyScalar(0.5);
  // faces lying against each other: any spot on them is "closest"; use the middle of where they meet
  const boxA = ga.boundingBox!.clone().applyMatrix4(ma), boxB = gb.boundingBox!.clone().applyMatrix4(mb);
  if (distance <= TOUCH_MM) point = boxA.min.clone().max(boxB.min).add(boxA.max.clone().min(boxB.max)).multiplyScalar(0.5);
  return { distance, pa, pb, point };
}

// Do two parts touch? The answer depends only on their two shapes and where one sits relative to the other,
// so it is remembered: renaming, selecting or moving something else never measures it again. Asking "closer
// than TOUCH_MM?" also stops at the first such spot, where finding the closest point of all has to search on.
const touchCache = new WeakMap<THREE.BufferGeometry, WeakMap<THREE.BufferGeometry, Map<string, boolean>>>();
/** a hair more than TOUCH_MM, so parts exactly TOUCH_MM apart are still decided by the measured distance below */
const TOUCH_REACH = TOUCH_MM + 0.005;
const _box = new THREE.Box3(), _nodeBox = new THREE.Box3(), _tri = new THREE.Triangle();
/** Does any triangle of b (placed by bToA) reach into a's box grown by TOUCH_MM? If not, no spot of b can be within
 *  TOUCH_MM of a's surface (such a spot lies inside that grown box), so the two can't touch or overlap. An exact
 *  "no", found by walking b's tree of boxes: a ball inside a tube's box but far from its wall is answered here
 *  instead of by a full closest-point search (that took 0.26 s per ball with the owner's bearing, #152). */
function reachesBox(ga: BVHGeom, gb: BVHGeom, bToA: THREE.Matrix4): boolean {
  if (!ga.boundingBox) ga.computeBoundingBox();
  _box.copy(ga.boundingBox!).expandByScalar(TOUCH_REACH);
  return gb.boundsTree.shapecast({
    // b's boxes moved into a's frame (the box around the moved box: never smaller, so nothing is skipped wrongly)
    intersectsBounds: (box) => _nodeBox.copy(box).applyMatrix4(bToA).intersectsBox(_box),
    intersectsTriangle: (tri: THREE.Triangle) => {
      _tri.a.copy(tri.a).applyMatrix4(bToA); _tri.b.copy(tri.b).applyMatrix4(bToA); _tri.c.copy(tri.c).applyMatrix4(bToA);
      return _box.intersectsTriangle(_tri);
    },
  });
}
function near(ga: BVHGeom, gb: BVHGeom, bToA: THREE.Matrix4): boolean {
  const byB = touchCache.get(ga) ?? touchCache.set(ga, new WeakMap()).get(ga)!;
  const m = byB.get(gb) ?? byB.set(gb, new Map()).get(gb)!;
  const key = bToA.elements.map((v) => Math.round(v * 1e5)).join(',');
  let hit = m.get(key);
  if (hit === undefined) {
    // nothing of b near a's box: they can't touch (cheap, exact); then overlapping surfaces, then "within TOUCH_MM"
    const reach = reachesBox(ga, gb, bToA) && reachesBox(gb, ga, bToA.clone().invert());
    hit = reach && ga.boundsTree.intersectsGeometry(gb, bToA);
    if (reach && !hit) {
      // stops searching at the first spot closer than TOUCH_MM and never looks further than TOUCH_REACH; the limits
      // only steer the search, so the distance it comes back with still has to be looked at
      const c = { point: new THREE.Vector3(), distance: Infinity, faceIndex: 0 };
      ga.boundsTree.closestPointToGeometry(gb, bToA, c, undefined, TOUCH_MM, TOUCH_REACH);
      hit = c.distance <= TOUCH_MM;
    }
    if (m.size > 64) m.clear();
    m.set(key, hit);
  }
  return hit;
}

/** Every pair of parts that touch or overlap (surfaces within TOUCH_MM); with `partId`, only pairs with that part. */
export function touchingPairs(project: Project, partId?: string): [string, string][] {
  const items = matterParts(project).map((p) => {
    const g = partGeometry(project, p) as BVHGeom, m = worldMatrix(project, p.id);
    return { id: p.id, g, m, box: g.boundingBox!.clone().applyMatrix4(m).expandByScalar(TOUCH_MM) };
  });
  const out: [string, string][] = [];
  const test = (a: (typeof items)[0], b: (typeof items)[0]) => {
    if (a.box.intersectsBox(b.box) && near(a.g, b.g, a.m.clone().invert().multiply(b.m))) out.push([a.id, b.id]);
  };
  if (partId) {
    const me = items.find((x) => x.id === partId);
    if (me) for (const o of items) if (o !== me) test(me, o);
  } else for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) test(items[i], items[j]);
  return out;
}

/** Touching pairs that have no joint yet (candidates to connect). */
export function suggestConnections(project: Project, partId?: string): { a: string; b: string }[] {
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const joined = new Set((project.joints ?? []).map((j) => key(j.a, j.b)));
  return touchingPairs(project, partId).filter(([a, b]) => !joined.has(key(a, b))).map(([a, b]) => ({ a, b }));
}

/** Do the two parts of a connection (still) touch? Glue, welds and bolts hold nothing across a gap. */
export function jointTouches(project: Project, j: Joint): boolean {
  const A = project.nodes[j.a], B = project.nodes[j.b];
  if (!isMatter(A) || !isMatter(B)) return false;
  const ga = partGeometry(project, A) as BVHGeom, gb = partGeometry(project, B) as BVHGeom, ma = worldMatrix(project, j.a), mb = worldMatrix(project, j.b);
  if (!ga.boundingBox!.clone().applyMatrix4(ma).expandByScalar(TOUCH_MM).intersectsBox(gb.boundingBox!.clone().applyMatrix4(mb))) return false;
  return near(ga, gb, ma.invert().multiply(mb));
}
/** Connections whose parts no longer touch. */
export const brokenJoints = (project: Project): Joint[] => (project.joints ?? []).filter((j) => isRigidJoint(j.kind) && project.nodes[j.a] && project.nodes[j.b] && !jointTouches(project, j));
