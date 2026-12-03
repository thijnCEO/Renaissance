// Hierarchical exploded view. At every level of the tree, children move away
// from their group's centre — relative to the group's size — so assemblies
// separate first and then their parts. Children that share a centre (a rod
// inside a wing) fan out in evenly spread directions instead of staying stuck.

import * as THREE from 'three';
import { ROOT, type Project } from '../core/model';
import { partGeometry } from './geometry';
import { worldMatrix } from './interference';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Evenly spread unit directions (Fibonacci sphere), used when children share a centre. */
function spreadDirection(i: number, n: number): THREE.Vector3 {
  if (n <= 1) return new THREE.Vector3(0, 1, 0);
  const y = 1 - (i / (n - 1)) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const t = GOLDEN * i;
  return new THREE.Vector3(Math.cos(t) * r, y * 0.6, Math.sin(t) * r).normalize();
}

export function nodeBounds(project: Project, id: string, cache = new Map<string, THREE.Box3>()): THREE.Box3 {
  const hit = cache.get(id);
  if (hit) return hit;
  const box = new THREE.Box3();
  const n = project.nodes[id];
  if (n?.type === 'part') {
    box.copy(partGeometry(project, n).boundingBox!).applyMatrix4(worldMatrix(project, id));
  }
  for (const c of project.children[id] ?? []) box.union(nodeBounds(project, c, cache));
  cache.set(id, box);
  return box;
}

/** World offset (mm) for every node at the given explode factor (0 = assembled). `only`: spread just these groups'
 *  contents (each about its own centre; the rest of the model stays put); empty or absent = the whole model. */
export function explodeOffsets(project: Project, factor: number, only?: string[]): Map<string, THREE.Vector3> {
  const out = new Map<string, THREE.Vector3>();
  if (factor <= 0) return out;
  const cache = new Map<string, THREE.Box3>();
  const visit = (parent: string, inherited: THREE.Vector3) => {
    const kids = project.children[parent] ?? [];
    if (!kids.length) return;
    const pBox = new THREE.Box3();
    kids.forEach((k) => pBox.union(nodeBounds(project, k, cache)));
    const center = pBox.getCenter(new THREE.Vector3());
    const R = Math.max(1, pBox.getSize(new THREE.Vector3()).length() / 2);
    const stuck: string[] = [];
    const dirs = new Map<string, THREE.Vector3>();
    for (const k of kids) {
      const d = nodeBounds(project, k, cache).getCenter(new THREE.Vector3()).sub(center);
      if (d.length() < 0.12 * R) stuck.push(k); else dirs.set(k, d);
    }
    stuck.forEach((k, i) => dirs.set(k, spreadDirection(i, stuck.length).multiplyScalar(0.12 * R)));
    for (const k of kids) {
      const d = dirs.get(k)!;
      // push out in proportion to the group's size, a bit more for things further out
      const own = d.clone().normalize().multiplyScalar(factor * R * 0.5 * (0.6 + d.length() / R));
      const total = inherited.clone().add(own);
      out.set(k, total);
      visit(k, total);
    }
  };
  const inside = (id: string, set: Set<string>) => { for (let p = project.nodes[id]?.parentId; p; p = project.nodes[p]?.parentId) if (set.has(p)) return true; return false; };
  const roots = new Set((only ?? []).filter((id) => project.nodes[id]?.type === 'group'));
  if (!roots.size) visit(ROOT, new THREE.Vector3());
  else for (const g of roots) if (!inside(g, roots)) visit(g, new THREE.Vector3());
  return out;
}
