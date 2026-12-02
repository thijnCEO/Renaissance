// Fitting a round part into a round hole with a set gap (owner #86: "a pole inside a hollow cylinder with
// 4 mm clearance"). Works on shapes, not names: anything round goes into any round hole wide enough —
// the inside of a hollow cylinder, or a cylinder of empty space cut through a part.

import type { Part, Project } from './model';
import { worldTransform } from './model';
import { m3, v3, rotationFromEulerDeg, type Mat3, type Vec3 } from './math';
import { cutsInto, isMatter } from './cuts';
import { insetRadius, sidesOf } from './shapes';
import { rigidRiders } from './structure';

/** A round hole: its radius (mm), a point on its axis and the axis direction (world). */
export interface Bore { owner: string; /** the cut that makes it, or null: the owner is hollow */ cut: string | null; /** the applied hole that makes it */ hole?: string; radius: number; point: Vec3; axis: Vec3 }

const yOf = (R: Mat3): Vec3 => [R[1], R[4], R[7]];

export function boresOf(p: Project, part: Part): Bore[] {
  const out: Bore[] = [], s = part.shape;
  if (!isMatter(part)) return out;
  if (s.kind === 'cylinder' && !sidesOf(s.sides) && part.shell.hollow) {
    const r = insetRadius(s.radius, part.shell.wall, 0), w = worldTransform(p.nodes, part.id);
    if (r > 0) out.push({ owner: part.id, cut: null, radius: r, point: w.t, axis: yOf(w.R) });
  }
  for (const c of cutsInto(p, part.id)) if (c.shape.kind === 'cylinder' && !sidesOf(c.shape.sides)) {
    const w = worldTransform(p.nodes, c.id);
    out.push({ owner: part.id, cut: c.id, radius: c.shape.radius, point: w.t, axis: yOf(w.R) });
  }
  if (part.holes?.length) {
    const w = worldTransform(p.nodes, part.id);
    for (const h of part.holes) if (h.shape.kind === 'cylinder' && !sidesOf(h.shape.sides))
      out.push({ owner: part.id, cut: null, hole: h.id, radius: h.shape.radius, point: v3.add(w.t, m3.mulVec(w.R, h.position)), axis: yOf(m3.mul(w.R, rotationFromEulerDeg(h.rotation))) });
  }
  return out;
}
/** Outer radius of a round rod (cylinder, or the straight part of a capsule); null for anything else. */
export const rodRadius = (n: Part): number | null =>
  isMatter(n) && ((n.shape.kind === 'cylinder' && !sidesOf(n.shape.sides)) || n.shape.kind === 'capsule') ? n.shape.radius : null;

export interface Fit { rod: string; bore: Bore;
  /** gap all round when centred, mm (negative: the rod is too thick) */ gap: number;
  /** how far the rod's middle is off the hole's axis, mm; and how far they are out of line, degrees */ off: number; tilt: number }

/** How `rod` sits in (one of) the holes of `host`: the hole nearest to it. */
export function fitOf(p: Project, rodId: string, hostId: string): Fit | null {
  const rod = p.nodes[rodId], host = p.nodes[hostId];
  if (rod?.type !== 'part' || host?.type !== 'part') return null;
  const r = rodRadius(rod);
  if (r == null) return null;
  const w = worldTransform(p.nodes, rodId), a = yOf(w.R);
  return boresOf(p, host).map((bore): Fit => {
    const d = v3.sub(w.t, bore.point), off = v3.sub(d, v3.scale(bore.axis, v3.dot(d, bore.axis)));
    return { rod: rodId, bore, gap: bore.radius - r, off: Math.hypot(...off), tilt: (Math.acos(Math.min(1, Math.abs(v3.dot(a, bore.axis)))) * 180) / Math.PI };
  }).sort((x, y) => x.off - y.off)[0] ?? null;
}

/** The smallest rotation that turns unit vector a onto unit vector b. */
export function rotationBetween(a: Vec3, b: Vec3): Mat3 {
  const c = v3.dot(a, b), v: Vec3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  if (c > 1 - 1e-12) return m3.identity();
  if (c < -1 + 1e-12) { // opposite: half a turn about any axis across a
    const t: Vec3 = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], d = v3.dot(t, a), u0 = v3.sub(t, v3.scale(a, d)), l = Math.hypot(...u0), u = v3.scale(u0, 1 / l);
    return [2 * u[0] * u[0] - 1, 2 * u[0] * u[1], 2 * u[0] * u[2], 2 * u[1] * u[0], 2 * u[1] * u[1] - 1, 2 * u[1] * u[2], 2 * u[2] * u[0], 2 * u[2] * u[1], 2 * u[2] * u[2] - 1];
  }
  const k = 1 / (1 + c), K: Mat3 = [0, -v[2], v[1], v[2], 0, -v[0], -v[1], v[0], 0];
  return m3.add(m3.add(m3.identity(), K), m3.scale(m3.mul(K, K), k));
}

/** Turn (about `pivot`) and shift nodes in a project being edited, with everything rigidly joined to them. */
export function moveWithRiders(p: Project, ids: string[], turn: Mat3, pivot: Vec3, shift: Vec3, euler: (R: number[]) => Vec3): string[] {
  const nodes = [...ids, ...rigidRiders(p, ids).riders];
  const world = new Map(nodes.map((id) => [id, worldTransform(p.nodes, id)]));
  const tops = nodes.filter((id) => { for (let q = p.nodes[id]?.parentId; q; q = p.nodes[q]?.parentId ?? null) if (world.has(q)) return false; return !!p.nodes[id]; });
  for (const id of tops) {
    const w = world.get(id)!, n = p.nodes[id], t = v3.add(v3.add(pivot, m3.mulVec(turn, v3.sub(w.t, pivot))), shift), R = m3.mul(turn, w.R);
    const par = n.parentId ? worldTransform(p.nodes, n.parentId) : { R: m3.identity(), t: [0, 0, 0] as Vec3 }, Pt = m3.transpose(par.R);
    n.position = m3.mulVec(Pt, v3.sub(t, par.t)).map((x) => Math.round(x * 1e4) / 1e4) as Vec3;
    n.rotation = euler(m3.mul(Pt, R));
  }
  return nodes;
}
