// Where a line lies in the model as built (world mm): its ends, and tangent points and arcs round each round part.
import * as THREE from 'three';
import type { Line, Project } from '../core/model';
import type { Vec3 } from '../core/math';
import { worldMatrix } from '../viewport/interference';
import { tangent, arc } from './lines';

/** The path of a line as drawn now (world mm): ends, and tangent points and arcs round each round part. */
export function pathPoints(p: Project, l: Line): THREE.Vector3[] {
  const at = (part: string, q: Vec3) => new THREE.Vector3(...q).applyMatrix4(worldMatrix(p, part));
  const A = at(l.a.part, l.a.point), Z = at(l.b.part, l.b.point);
  const W = (l.over ?? []).map((w) => { const m = worldMatrix(p, w.part); return { C: new THREE.Vector3(...w.point).applyMatrix4(m), n: new THREE.Vector3(...w.axis).transformDirection(m), r: w.radius, side: w.side, tin: new THREE.Vector3(), tout: new THREE.Vector3() }; });
  W.forEach((w) => { w.tin.copy(w.C); w.tout.copy(w.C); });
  // end b wound on a drum: the line ends where it first touches the drum
  const D = l.drum && (() => { const m = worldMatrix(p, l.drum!.part); return { C: new THREE.Vector3(...l.drum!.point).applyMatrix4(m), n: new THREE.Vector3(...l.drum!.axis).transformDirection(m) }; })();
  const toDrum = () => { if (D && l.drum) Z.copy(tangent(W.length ? W[W.length - 1].tout : A, D.C, D.n, l.drum.radius, l.drum.side, true)); };
  if (D) Z.copy(D.C);
  for (let it = 0; it < 4; it++) toDrum(), W.forEach((w, i) => { w.tin.copy(tangent(i ? W[i - 1].tout : A, w.C, w.n, w.r, w.side, true)); w.tout.copy(tangent(i < W.length - 1 ? W[i + 1].tin : Z, w.C, w.n, w.r, w.side, false)); });
  toDrum();
  const out = [A];
  for (const w of W) {
    const th = arc(w.tin, w.tout, w.C, w.n, w.side), n = Math.max(2, Math.ceil(th / 0.2)), u = w.tin.clone().sub(w.C);
    for (let i = 0; i <= n; i++) out.push(u.clone().applyAxisAngle(w.n, (w.side * th * i) / n).add(w.C));
  }
  out.push(Z);
  return out;
}
export const pathLength = (p: Project, l: Line) => { const q = pathPoints(p, l); let s = 0; for (let i = 1; i < q.length; i++) s += q[i].distanceTo(q[i - 1]); return s; };
