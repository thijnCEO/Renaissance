// Quick, exact answers to "can these two surfaces meet?", used by every check of what touches, overlaps or blocks.

import * as THREE from 'three';
import type { MeshBVH } from 'three-mesh-bvh';

type BVHGeom = THREE.BufferGeometry & { boundsTree: MeshBVH };

const _box = new THREE.Box3(), _nodeBox = new THREE.Box3(), _tri = new THREE.Triangle();
/** Does any triangle of b (placed by bToA) reach into a's box grown by `grow` mm? If not, no spot of b can be within
 *  `grow` of a's surface (such a spot lies inside that grown box), so the two can't touch or overlap. An exact
 *  "no", found by walking b's tree of boxes: a ball inside a tube's box but far from its wall is answered here
 *  instead of by a full closest-point search (that took 0.26 s per ball with the owner's bearing, #152). */
export function reachesBox(ga: THREE.BufferGeometry, gb: THREE.BufferGeometry, bToA: THREE.Matrix4, grow: number): boolean {
  if (!ga.boundingBox) ga.computeBoundingBox();
  _box.copy(ga.boundingBox!).expandByScalar(grow);
  return (gb as BVHGeom).boundsTree.shapecast({
    // b's boxes moved into a's frame (the box around the moved box: never smaller, so nothing is skipped wrongly)
    intersectsBounds: (box) => _nodeBox.copy(box).applyMatrix4(bToA).intersectsBox(_box),
    intersectsTriangle: (tri: THREE.Triangle) => {
      _tri.a.copy(tri.a).applyMatrix4(bToA); _tri.b.copy(tri.b).applyMatrix4(bToA); _tri.c.copy(tri.c).applyMatrix4(bToA);
      return _box.intersectsTriangle(_tri);
    },
  });
}

/** Do the surfaces of a and b (placed by bToA, a's frame) cross? The same answer as three-mesh-bvh's
 *  intersectsGeometry, but first ruled out quickly when no triangle of either reaches into the other's box (crossing
 *  triangles lie in both boxes). A part inside a big hollow part's box, far from its wall (a ball inside an inlet
 *  cone), took 20 ms per test; the drag tested 50 of them on every move (owner #152). */
export function surfacesCross(ga: THREE.BufferGeometry, gb: THREE.BufferGeometry, bToA: THREE.Matrix4): boolean {
  if (!reachesBox(ga, gb, bToA, 0.001) || !reachesBox(gb, ga, _inv.copy(bToA).invert(), 0.001)) return false;
  return (ga as BVHGeom).boundsTree.intersectsGeometry(gb, bToA);
}
const _inv = new THREE.Matrix4();
