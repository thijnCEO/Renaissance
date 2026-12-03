// Interference (overlap) detection between parts using BVH-accelerated
// triangle intersection, plus a ray-parity test for one part fully buried
// inside another's material. Hollow cavities count as empty space, so a
// battery sitting inside a tube is NOT an interference.

import * as THREE from 'three';
import { surfacesCross } from './crossing';
import type { MeshBVH } from 'three-mesh-bvh';
import type { Project } from '../core/model';
import { worldTransform, isRigidJoint } from '../core/model';
import { partGeometry, getGeometry } from './geometry';
import { matterParts } from '../core/cuts';

type BVHGeom = THREE.BufferGeometry & { boundsTree: MeshBVH };

export function worldMatrix(project: Project, id: string): THREE.Matrix4 {
  const { R, t } = worldTransform(project.nodes, id);
  return new THREE.Matrix4().set(
    R[0], R[1], R[2], t[0],
    R[3], R[4], R[5], t[1],
    R[6], R[7], R[8], t[2],
    0, 0, 0, 1,
  );
}

function pointInside(geom: BVHGeom, pLocal: THREE.Vector3): boolean {
  const ray = new THREE.Ray(pLocal, new THREE.Vector3(0.5773, 0.5774, 0.5775).normalize());
  const hits = geom.boundsTree.raycast(ray, THREE.DoubleSide);
  return hits.length % 2 === 1;
}

export function checkInterference(project: Project): [string, string][] {
  // cuts are empty space: they never collide; parts they cut are checked with their holes
  const parts = matterParts(project);
  const items = parts.map((p) => {
    const geom = partGeometry(project, p) as BVHGeom;
    const m = worldMatrix(project, p.id);
    const box = geom.boundingBox!.clone().applyMatrix4(m);
    return { id: p.id, geom, m, inv: m.clone().invert(), box };
  });
  const out: [string, string][] = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      if (!a.box.intersectsBox(b.box)) continue;
      const bToA = a.inv.clone().multiply(b.m);
      let hit = surfacesCross(a.geom, b.geom, bToA);
      if (!hit) {
        // fully contained? test one vertex of each part against the other
        const vb = new THREE.Vector3().fromBufferAttribute(b.geom.attributes.position as THREE.BufferAttribute, 0).applyMatrix4(bToA);
        const aToB = b.inv.clone().multiply(a.m);
        const va = new THREE.Vector3().fromBufferAttribute(a.geom.attributes.position as THREE.BufferAttribute, 0).applyMatrix4(aToB);
        hit = pointInside(a.geom, vb) || pointInside(b.geom, va);
      }
      if (hit) out.push([a.id, b.id]);
    }
  }
  return out;
}

/** Material parts that the given part's own shape overlaps (what it would cut if it were empty space). */
export function overlapsOf(project: Project, id: string): string[] {
  const me0 = project.nodes[id];
  if (me0?.type !== 'part') return [];
  // judge against the parts as they'd be without this cut (its own hole would only touch it at the walls)
  const me = { ...me0, cutFrom: undefined };
  project = { ...project, nodes: { ...project.nodes, [id]: me } };
  const g = getGeometry(me.shape, me.shell) as BVHGeom;
  const m = worldMatrix(project, id);
  const box = g.boundingBox!.clone().applyMatrix4(m);
  const out: string[] = [];
  for (const p of matterParts(project)) {
    if (p.id === id) continue;
    const pg = partGeometry(project, p) as BVHGeom;
    const pm = worldMatrix(project, p.id);
    if (!box.intersectsBox(pg.boundingBox!.clone().applyMatrix4(pm))) continue;
    const toP = pm.clone().invert().multiply(m);
    const v = new THREE.Vector3().fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, 0).applyMatrix4(toP);
    if (surfacesCross(pg, g, toP) || pointInside(pg, v)) out.push(p.id);
  }
  return out;
}

/**
 * Split overlap pairs into real collisions and intended ones. Parts joined by a rigid connection
 * (fused / glued / bolted / press-fit) touch or overlap on purpose — a knuckle printed onto a leaf,
 * a spar glued into a wing — so they are not collisions. Everything else that overlaps is: two
 * solid parts can't occupy the same space in real life.
 */
export function splitJoined(project: Project, pairs: [string, string][]): { overlaps: [string, string][]; joined: [string, string][] } {
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const rigid = new Set((project.joints ?? []).filter((j) => isRigidJoint(j.kind)).map((j) => key(j.a, j.b)));
  // the pieces of one bought component belong together
  const comp = (id: string) => { for (let g = project.nodes[id]?.parentId; g; g = project.nodes[g]?.parentId ?? null) { const n = project.nodes[g]; if (n?.type === 'group' && n.component) return g; } return null; };
  const overlaps: [string, string][] = [], joined: [string, string][] = [];
  for (const p of pairs) (rigid.has(key(p[0], p[1])) || (comp(p[0]) && comp(p[0]) === comp(p[1])) ? joined : overlaps).push(p);
  return { overlaps, joined };
}
