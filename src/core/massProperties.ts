// Mass, centre of mass and inertia — per part and for whole assemblies.
// Every part is integrated exactly from its geometry, then rotated and moved
// into the world frame and combined with the parallel-axis theorem.

import type { Vec3, Mat3 } from './math';
import { m3, v3, symmetricEigenvalues } from './math';
import { shapeProps, subtract, type GeomProps } from './shapes';
import { isCut, cutResult } from './cuts';
import type { Material } from './materials';
import type { Part, Project } from './model';
import { worldTransform, descendantParts } from './model';

export interface MassProps {
  /** kg */
  mass: number;
  /** m³ of material */
  volume: number;
  /** centre of mass, world frame, m */
  com: Vec3;
  /** inertia tensor about the COM in world axes, kg·m² */
  inertia: Mat3;
  /** ∫(r-c)(r-c)ᵀ dm about the COM, world axes, kg·m² — used for combining */
  second: Mat3;
}

export const EMPTY_MASS: MassProps = { mass: 0, volume: 0, com: [0, 0, 0], inertia: m3.zero(), second: m3.zero() };

const inertiaFromSecond = (J: Mat3): Mat3 => m3.sub(m3.scale(m3.identity(), m3.trace(J)), J);

/** Volume, centroid and second moment (SI, part frame) of the part as it really is: its exact shape minus what holes and
 *  cuts remove, or, when warps or changed sections reshaped it, measured on the final solid. */
export function partGeomProps(project: Project, part: Part): GeomProps {
  const g = shapeProps(part.shape, part.shell);
  const cut = cutResult(project, part);
  return cut ? cut.own ?? subtract(g, cut.removed) : g;
}

export function partMassProps(project: Project, part: Part, material: Material | undefined): MassProps {
  if (isCut(part)) return { ...EMPTY_MASS }; // empty space has no mass
  const g = partGeomProps(project, part);
  if (g.volume <= 0) return { ...EMPTY_MASS };
  const density = part.massOverride != null ? part.massOverride / g.volume : material?.density ?? 0;
  const mass = density * g.volume;
  // second moment about local centroid
  const Jc = m3.scale(m3.sub(g.second, m3.scale(m3.outer(g.centroid, g.centroid), g.volume)), density);
  const { R, t } = worldTransform(project.nodes, part.id);
  const com = v3.add(m3.mulVec(R, g.centroid), v3.scale(t, 1e-3));
  const second = m3.rotateTensor(R, Jc);
  return { mass, volume: g.volume, com, second, inertia: inertiaFromSecond(second) };
}

export function combine(items: MassProps[]): MassProps {
  const mass = items.reduce((s, i) => s + i.mass, 0);
  if (mass <= 0) return { ...EMPTY_MASS, volume: items.reduce((s, i) => s + i.volume, 0) };
  const com = items.reduce<Vec3>((c, i) => v3.add(c, v3.scale(i.com, i.mass / mass)), [0, 0, 0]);
  let second = m3.zero();
  for (const i of items) {
    const d = v3.sub(i.com, com);
    second = m3.add(second, m3.add(i.second, m3.scale(m3.outer(d, d), i.mass)));
  }
  return {
    mass,
    volume: items.reduce((s, i) => s + i.volume, 0),
    com,
    second,
    inertia: inertiaFromSecond(second),
  };
}

export type MaterialLookup = (id: string) => Material | undefined;

export function computeAllParts(project: Project, lookup: MaterialLookup): Record<string, MassProps> {
  const out: Record<string, MassProps> = {};
  for (const n of Object.values(project.nodes)) {
    if (n.type === 'part') out[n.id] = partMassProps(project, n, lookup(n.materialId));
  }
  return out;
}

/** Mass properties of a node (part or group, including hidden parts — physics doesn't care about visibility). */
export function nodeMassProps(project: Project, id: string, parts: Record<string, MassProps>): MassProps {
  return combine(descendantParts(project, id).map((pid) => parts[pid]).filter(Boolean));
}

export function totalMassProps(_project: Project, parts: Record<string, MassProps>): MassProps {
  return combine(Object.values(parts));
}

export const principalMoments = (p: MassProps): Vec3 => symmetricEigenvalues(p.inertia);
