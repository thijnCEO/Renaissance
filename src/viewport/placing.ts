// Placing a new part or component where you click (owner #143), instead of at the origin.
// The pure part: where the new thing lands for a pointed-at spot, and a scratch copy of it to measure and draw.
import * as THREE from 'three';
import { emptyProject, ROOT, newId, type Part, type Project } from '../core/model';
import { m3, v3, type Mat3, type Vec3 } from '../core/math';
import { rotationBetween } from '../core/fit';
import { defaultShape, type ShapeKind } from '../core/shapes';
import { componentById, insertComponent } from '../components/catalog';
import { nodeBounds } from './explode';

/** what is being placed: a plain shape or a component from the list */
export type PlaceWhat = { shape: ShapeKind } | { component: string };

/** A new part as `addPart` makes it (before position, name and parent are set). */
export function freshPart(kind: ShapeKind, id = newId()): Part {
  return {
    id, name: kind, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true,
    shape: defaultShape(kind), shell: { hollow: false, wall: 2, openEnds: false }, materialId: 'al-6061-t6', massOverride: null,
  };
}

/** The new thing alone in a scratch project, at the origin and unturned: to measure its size and draw its ghost. */
export function placeDraft(what: PlaceWhat): { project: Project; root: string; box: { min: Vec3; max: Vec3 } } | null {
  const p = emptyProject();
  let root: string;
  if ('shape' in what) {
    const part = freshPart(what.shape);
    p.nodes[part.id] = part;
    p.children[ROOT].push(part.id);
    root = part.id;
  } else {
    const c = componentById(what.component);
    if (!c) return null;
    root = insertComponent(p, c, null, [0, 0, 0]);
  }
  const b = nodeBounds(p, root);
  if (b.isEmpty()) return null;
  return { project: p, root, box: { min: b.min.toArray() as Vec3, max: b.max.toArray() as Vec3 } };
}

const UP: Vec3 = [0, 1, 0];

/** Where the new thing goes when the pointer is at `hit` on a face with outward `normal` (null: the floor, y = 0).
 *  It is turned so its own up (+Y) points out of the face, and moved along the face's normal until its lowest
 *  point (along that normal) sits on the face: flush, not in it and not floating. The middle of its footprint is
 *  at the pointed-at spot, snapped to the grid (`snap` mm, 0 = free) within the face's plane.
 *  `box`: its size in its own frame (unturned, at the origin). Returns the world position and turn. */
export function placeOn(box: { min: Vec3; max: Vec3 }, hit: Vec3, normal: Vec3 | null, snap: number): { position: Vec3; R: Mat3 } {
  let n: Vec3 = normal ? v3.scale(normal, 1 / Math.hypot(...normal)) : UP;
  // a face that is square to an axis up to rounding is square to it: keeps the angles whole
  n = n.map((x) => (Math.abs(x) < 1e-6 ? 0 : Math.abs(Math.abs(x) - 1) < 1e-6 ? Math.sign(x) : x)) as Vec3;
  let at: Vec3 = normal ? hit : [hit[0], 0, hit[2]];
  if (snap > 0) {
    const s = at.map((x) => Math.round(x / snap) * snap) as Vec3;
    at = v3.sub(s, v3.scale(n, v3.dot(v3.sub(s, at), n)));   // back onto the face's plane
  }
  const R = rotationBetween(UP, n);
  const { min, max } = box;
  let low = Infinity;
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]])
    low = Math.min(low, v3.dot(m3.mulVec(R, [x, y, z]), n));
  const c = m3.mulVec(R, v3.scale(v3.add(min, max), 0.5));
  const across = v3.sub(c, v3.scale(n, v3.dot(c, n)));
  const position = v3.sub(v3.sub(at, across), v3.scale(n, low)).map((x) => Math.round(x * 1e4) / 1e4) as Vec3;
  return { position, R };
}

/** Euler angles in degrees (three.js 'XYZ', as nodes store them) of a turn. */
export function eulerDegOf(R: Mat3): Vec3 {
  const m = new THREE.Matrix4().set(R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, 0, 0, 0, 1);
  const e = new THREE.Euler().setFromRotationMatrix(m, 'XYZ');
  return [e.x, e.y, e.z].map((r) => Math.round(((r * 180) / Math.PI) * 1e4) / 1e4 + 0) as Vec3;
}
