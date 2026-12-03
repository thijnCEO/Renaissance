// Changing several parts at once: which sizes a shape has, and what "stays put" when one of them grows.

import { ROOT, type Joint, type Part, type Project } from './model';
import type { Shape, ShapeKind } from './shapes';
import { m3, v3, rotationFromEulerDeg, type Vec3 } from './math';

export interface Dim { key: string; label: string; /** the part axis it grows along (sizes measured right across) */ axis?: 0 | 1 | 2; min?: number }
export const DIMS: Record<ShapeKind, Dim[]> = {
  box: [{ key: 'width', label: 'Width (X)', axis: 0 }, { key: 'height', label: 'Height (Y)', axis: 1 }, { key: 'depth', label: 'Depth (Z)', axis: 2 }, { key: 'fillet', label: 'Corner radius', min: 0 }],
  cylinder: [{ key: 'radius', label: 'Radius' }, { key: 'length', label: 'Length', axis: 1 }],
  cone: [{ key: 'radiusBottom', label: 'Bottom radius', min: 0 }, { key: 'radiusTop', label: 'Top radius', min: 0 }, { key: 'length', label: 'Length', axis: 1 }],
  sphere: [{ key: 'radius', label: 'Radius' }],
  torus: [{ key: 'radius', label: 'Ring radius' }, { key: 'tube', label: 'Tube radius' }],
  capsule: [{ key: 'radius', label: 'Radius' }, { key: 'length', label: 'Length', axis: 1 }],
  profile: [{ key: 'length', label: 'Length', axis: 2 }],
  stacked: [],
  turned: [],   // each section has its own sizes (ui/Sections.tsx)
};
export const dimValue = (s: Shape, key: string) => (s as unknown as Record<string, number>)[key];

/** What stays in place when a size changes: the middle, or the part's − or + end along that axis. */
export type Keep = 'middle' | 'low' | 'high';

/** Every part under these nodes (groups opened up), each once, in the order given. */
export function partsIn(p: Project, ids: string[]): Part[] {
  const out = new Map<string, Part>();
  const visit = (id: string) => { const n = p.nodes[id]; if (n?.type === 'part') out.set(id, n); for (const c of p.children[id] ?? []) visit(c); };
  ids.forEach(visit);
  return [...out.values()];
}
/** All parts in the order the list shows them. */
export const partsInOrder = (p: Project): Part[] => partsIn(p, p.children[ROOT] ?? []);

/** The end a part is held by along one of its axes (where its connections sit), or the middle. A blade on a hub
 *  is held by its root, so making it taller must not push the root through the hub. */
export function heldEnd(p: Project, part: Part, axis: 0 | 1 | 2, pointIn: (j: Joint) => Vec3): Keep {
  const js = (p.joints ?? []).filter((j) => j.a === part.id || j.b === part.id);
  const dim = DIMS[part.shape.kind].find((d) => d.axis === axis);
  if (!js.length || !dim) return 'middle';
  const mean = js.reduce((s, j) => s + pointIn(j)[axis], 0) / js.length, half = dimValue(part.shape, dim.key) / 2;
  return mean < -0.3 * half ? 'low' : mean > 0.3 * half ? 'high' : 'middle';
}

/**
 * Set one size of a part in place (in a project being edited). `keep` end stays where it is; the part's
 * connections stay where they are in the world.
 */
export function resizePart(p: Project, id: string, key: string, value: number, keep: Keep): void {
  const part = p.nodes[id];
  if (part?.type !== 'part') return;
  const dim = DIMS[part.shape.kind].find((d) => d.key === key);
  if (!dim) return;
  const was = dimValue(part.shape, key), next = Math.max(dim.min ?? 0.01, value);
  part.shape = { ...part.shape, [key]: next } as Shape;
  if (dim.axis == null || keep === 'middle') return;
  const shift: Vec3 = [0, 0, 0];
  shift[dim.axis] = ((keep === 'low' ? 1 : -1) * (next - was)) / 2;
  moveOrigin(p, part, shift);
}

/** Move a part's own zero point by `shift` (its own axes, mm), keeping its connections and holes where they are in
 *  the world. */
export function moveOrigin(p: Project, part: Part, shift: Vec3): void {
  part.position = v3.add(part.position, m3.mulVec(rotationFromEulerDeg(part.rotation), shift)).map((x) => Math.round(x * 1e4) / 1e4) as Vec3;
  holdInPlace(p, part, shift);
}
/** The part's zero point moved by `shift` (its own axes): what is written in its own frame stays where it was. */
export function holdInPlace(p: Project, part: Part, shift: Vec3): void {
  for (const j of p.joints ?? []) if (j.a === part.id) j.point = v3.sub(j.point, shift);
  for (const h of part.holes ?? []) h.position = v3.sub(h.position, shift);
  for (const s of part.slices ?? []) s.at = s.at.map((x) => Math.round((x - v3.dot(shift, s.dir)) * 1e6) / 1e6);
}
