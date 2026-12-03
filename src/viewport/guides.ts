// Guides while resizing (owner #149): when a dragged face, rim or section end comes close to where another part is,
// it snaps there softly and a guide shows what it lines up with and how big the gap still is. Hold ⌘ (Ctrl) to place
// it freely.
//
// What it lines up with comes from the other parts' real solids, never from what they are called:
//  - their surfaces along the handle's own line (a rim pulled outward inside a tube meets the tube's inside; the gap
//    is the distance still left),
//  - where they begin and end along the handle's direction (two ends flush, two outsides the same size).

import * as THREE from 'three';
import type { Project } from '../core/model';
import { partGeometry } from './geometry';
import { worldMatrix } from './interference';

export interface Guide {
  /** where along the handle's direction it lines up: mm from where the handle was when the drag began */
  t: number;
  /** the point on the other part it lines up with (world, mm) */
  p: THREE.Vector3;
  name: string;
  /** on that part's surface, on the handle's line; or level with where that part begins / ends */
  what: 'surface' | 'end';
}

const BOTH = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

/** Everything a handle at `at` (world), moving along `dir` (world, unit), can line up with: other visible parts only. */
export function guideTargets(project: Project, self: string, at: THREE.Vector3, dir: THREE.Vector3, reach = 5000): Guide[] {
  const out: Guide[] = [];
  const ray = new THREE.Raycaster(at.clone().addScaledVector(dir, -reach), dir, 0, 2 * reach);
  const a0 = at.dot(dir), v = new THREE.Vector3();
  for (const n of Object.values(project.nodes)) {
    if (n.type !== 'part' || n.id === self || n.visible === false) continue;
    const geo = partGeometry(project, n), M = worldMatrix(project, n.id);
    const mesh = new THREE.Mesh(geo, BOTH);
    mesh.matrixWorld.copy(M);
    for (const h of ray.intersectObject(mesh, false)) out.push({ t: h.distance - reach, p: h.point.clone(), name: n.name, what: 'surface' });
    // where it begins and ends along the handle's direction
    const pos = geo.getAttribute('position');
    let lo = Infinity, hi = -Infinity, pl: THREE.Vector3 | null = null, ph: THREE.Vector3 | null = null;
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(M);
      const x = v.dot(dir);
      if (x < lo) { lo = x; pl = v.clone(); }
      if (x > hi) { hi = x; ph = v.clone(); }
    }
    if (pl) out.push({ t: lo - a0, p: pl, name: n.name, what: 'end' });
    if (ph) out.push({ t: hi - a0, p: ph, name: n.name, what: 'end' });
  }
  return out;
}

/** The guide nearest to `d` (mm along the handle) within `show` mm; `snap`: within `tol` it takes the guide's place. */
export function nearestGuide(targets: Guide[], d: number, tol: number, show: number): { guide: Guide; snapped: boolean } | null {
  let best: Guide | null = null;
  for (const g of targets) if (Math.abs(g.t - d) <= show && (!best || Math.abs(g.t - d) < Math.abs(best.t - d) - 1e-9 || (Math.abs(Math.abs(g.t - d) - Math.abs(best.t - d)) < 1e-9 && g.what === 'surface'))) best = g;
  return best ? { guide: best, snapped: Math.abs(best.t - d) <= tol } : null;
}

/** What the guide says: lined up, or the gap still left. */
export function guideText(g: Guide, d: number, snapped: boolean): string {
  if (snapped) return g.what === 'surface' ? `meets ${g.name}` : `level with ${g.name}'s end`;
  const gap = Math.abs(g.t - d);
  return g.what === 'surface' ? `${gap.toFixed(1)} mm gap to ${g.name}` : `${gap.toFixed(1)} mm from ${g.name}'s end`;
}
