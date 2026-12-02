// Structure: how parts are actually connected, and how load flows through
// those connections to the part that holds everything up (the support).
//
// Groups only organise; joints attach. A part is "attached" when a chain of
// joints links it to its body's support part. The load path is a tree rooted
// at the support: every other part hangs from its parent through one joint.

import type { Vec3, Mat3 } from './math';
import { m3, v3 } from './math';
import { ROOT, descendantParts, worldTransform, jointWorldPoint, isRigidJoint, type Joint, type Part, type Project } from './model';
import { shapeProps, sectionFactors, sidesOf, insetRadius, profileSection } from './shapes';
import { isCut, isMatter } from './cuts';
import { jointTouches } from '../viewport/contacts';
import { turnedLength } from './turned';
import { acrossAxes } from './stacked';

export const jointsOf = (p: Project): Joint[] => p.joints ?? [];

/** Top-level body each part belongs to. */
export function bodyIndex(p: Project): Map<string, string> {
  const out = new Map<string, string>();
  // cuts (holes, grooves) are empty space: they belong to no body and carry no load
  for (const top of p.children[ROOT] ?? []) for (const id of descendantParts(p, top)) if (isMatter(p.nodes[id])) out.set(id, top);
  return out;
}

export interface LoadEdge {
  joint: Joint;
  /** the part this one hangs from */
  parent: string;
  /** joint location, world mm */
  point: Vec3;
}

export interface LoadPath {
  /** support part per body */
  support: Map<string, string>;
  /** parent edge for every attached, non-support part */
  edge: Map<string, LoadEdge>;
  /** parts hanging beyond each part (including itself) */
  subtree: Map<string, string[]>;
  /** parts not linked to their body's support */
  floating: Set<string>;
}

/** Build the load path. `massOf` is used to pick a default support (heaviest part). */
export function loadPath(p: Project, massOf: (id: string) => number): LoadPath {
  const bodies = bodyIndex(p);
  // only connections that touch carry load: glue or a bolt holds nothing across a gap (owner #90)
  const joints = jointsOf(p).filter((j) => p.nodes[j.a] && p.nodes[j.b] && (!isRigidJoint(j.kind) || jointTouches(p, j)));
  // a bearing, motor or servo holds its turning part too: the load goes through it
  for (const d of p.devices ?? []) if (p.nodes[d.a] && p.nodes[d.b]) joints.push({ id: d.id, a: d.a, b: d.b, kind: 'press', point: d.point });
  const adj = new Map<string, { other: string; joint: Joint }[]>();
  for (const j of joints) {
    (adj.get(j.a) ?? adj.set(j.a, []).get(j.a)!).push({ other: j.b, joint: j });
    (adj.get(j.b) ?? adj.set(j.b, []).get(j.b)!).push({ other: j.a, joint: j });
  }

  const support = new Map<string, string>();
  const byBody = new Map<string, string[]>();
  for (const [part, body] of bodies) (byBody.get(body) ?? byBody.set(body, []).get(body)!).push(part);
  for (const [body, parts] of byBody) {
    const marked = parts.find((id) => (p.nodes[id] as Part).support);
    support.set(body, marked ?? parts.reduce((a, b) => (massOf(b) > massOf(a) ? b : a)));
  }

  const edge = new Map<string, LoadEdge>();
  const children = new Map<string, string[]>();
  const reached = new Set<string>();
  for (const root of new Set(support.values())) {
    if (reached.has(root)) continue; // two bodies joined together share one tree
    reached.add(root);
    const queue = [root];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const { other, joint } of adj.get(cur) ?? []) {
        if (reached.has(other)) continue;
        reached.add(other);
        edge.set(other, { joint, parent: cur, point: jointWorldPoint(p.nodes, joint) });
        (children.get(cur) ?? children.set(cur, []).get(cur)!).push(other);
        queue.push(other);
      }
    }
  }

  const subtree = new Map<string, string[]>();
  const collect = (id: string): string[] => {
    const hit = subtree.get(id);
    if (hit) return hit;
    const out = [id, ...(children.get(id) ?? []).flatMap(collect)];
    subtree.set(id, out);
    return out;
  };
  for (const id of reached) collect(id);

  const floating = new Set<string>();
  for (const id of bodies.keys()) if (!reached.has(id)) floating.add(id);
  return { support, edge, subtree, floating };
}

// ─── Beam sections ─────────────────────────────────────────────────────────

export interface Section {
  /** m² */ A: number;
  /** second moments about the section's centroid axes u and v, m⁴ */ Iu: number; Iv: number;
  /** extreme-fibre distances from those axes, m */ cu: number; cv: number;
  /** member axis and section axes in world space (unit) */ axis: Vec3; u: Vec3; v: Vec3;
  /** member length along its axis, m */ L: number;
  kind: string;
}

const MM = 1e-3;

function circle(R: number, r: number, n: number) {
  const { a, b } = sectionFactors(n);
  return { A: a * (R * R - r * r), I: b * (R ** 4 - r ** 4), c: R };
}

function rect(w: number, h: number, t: number | null) {
  const solid = (W: number, H: number) => ({ A: W * H, Iu: (W * H ** 3) / 12, Iv: (H * W ** 3) / 12 });
  const o = solid(w, h);
  if (t == null || 2 * t >= Math.min(w, h)) return { ...o, cu: h / 2, cv: w / 2 };
  const i = solid(w - 2 * t, h - 2 * t);
  return { A: o.A - i.A, Iu: o.Iu - i.Iu, Iv: o.Iv - i.Iv, cu: h / 2, cv: w / 2 };
}

/**
 * Cross-section of a part treated as a beam (a slender member carrying bending).
 * Returns null for shapes that don't act like beams (spheres, rings, chunky blocks).
 */
export function beamSection(p: Project, part: Part): Section | null {
  const { R } = worldTransform(p.nodes, part.id);
  const col = (i: number): Vec3 => [R[i], R[3 + i], R[6 + i]];
  const t = part.shell.hollow ? part.shell.wall * MM : null;
  const s = part.shape;
  switch (s.kind) {
    case 'cylinder':
    case 'capsule':
    case 'turned':
    case 'cone': {
      const n = s.kind === 'capsule' ? 0 : sidesOf(s.sides);
      // a part that gets thinner is judged by its thinnest place (too careful when the load sits elsewhere)
      const Ro = (s.kind === 'turned' ? Math.max(0.01, Math.min(...s.sections.flatMap((x) => [x.bottom, x.top]))) : s.kind === 'cone' ? Math.min(s.radiusBottom, s.radiusTop) || Math.max(s.radiusBottom, s.radiusTop) : s.radius) * MM;
      const Ri = t != null ? Math.max(0, insetRadius(Ro, t, n)) : 0;
      const c = circle(Ro, Ri, n);
      return { A: c.A, Iu: c.I, Iv: c.I, cu: c.c, cv: c.c, axis: col(1), u: col(0), v: col(2), L: (s.kind === 'turned' ? turnedLength(s) : s.length) * MM, kind: t != null ? 'tube' : 'rod' };
    }
    case 'box': {
      const d = [s.width * MM, s.height * MM, s.depth * MM];
      const ax = d.indexOf(Math.max(...d));
      const [i1, i2] = [0, 1, 2].filter((k) => k !== ax);
      // w along axis i2 (bending about u = i1), h along i1
      const sec = rect(d[i2], d[i1], t);
      return { A: sec.A, Iu: sec.Iu, Iv: sec.Iv, cu: sec.cu, cv: sec.cv, axis: col(ax), u: col(i2), v: col(i1), L: d[ax], kind: t != null ? 'box tube' : 'bar' };
    }
    case 'stacked': {
      // judged by its thinnest place, like a turned part
      const E = s.sections.flatMap((x) => [x.bottom, x.top]), w = Math.max(0.01, Math.min(...E.map((x) => x.w))) * MM, d = Math.max(0.01, Math.min(...E.map((x) => x.d))) * MM, [a, c] = acrossAxes(s.axis), sec = rect(d, w, t);
      return { A: sec.A, Iu: sec.Iu, Iv: sec.Iv, cu: sec.cu, cv: sec.cv, axis: col(s.axis), u: col(c), v: col(a), L: turnedLength(s) * MM, kind: t != null ? 'box tube' : 'bar' };
    }
    case 'profile': {
      const poly = profileSection(s).map(([x, y]) => [x * MM, y * MM] as [number, number]);
      let A = 0, cx = 0, cy = 0;
      for (let i = 0; i < poly.length; i++) {
        const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length];
        const k = x0 * y1 - x1 * y0;
        A += k / 2; cx += ((x0 + x1) * k) / 6; cy += ((y0 + y1) * k) / 6;
      }
      cx /= A; cy /= A;
      let Ixx = 0, Iyy = 0, P = 0;
      const skin = t != null;
      for (let i = 0; i < poly.length; i++) {
        const [x0, y0] = poly[i].map((q, j) => q - (j ? cy : cx));
        const [x1, y1] = poly[(i + 1) % poly.length].map((q, j) => q - (j ? cy : cx));
        if (skin) {
          const l = Math.hypot(x1 - x0, y1 - y0);
          P += l;
          Ixx += (l * (y0 * y0 + y0 * y1 + y1 * y1)) / 3;
          Iyy += (l * (x0 * x0 + x0 * x1 + x1 * x1)) / 3;
        } else {
          const k = x0 * y1 - x1 * y0;
          Ixx += ((y0 * y0 + y0 * y1 + y1 * y1) * k) / 12;
          Iyy += ((x0 * x0 + x0 * x1 + x1 * x1) * k) / 12;
        }
      }
      const area = skin ? P * t! : Math.abs(A);
      if (skin) { Ixx *= t!; Iyy *= t!; }
      const cu = Math.max(...poly.map(([, y]) => Math.abs(y - cy)));
      const cv = Math.max(...poly.map(([x]) => Math.abs(x - cx)));
      return { A: area, Iu: Math.abs(Ixx), Iv: Math.abs(Iyy), cu, cv, axis: col(2), u: col(0), v: col(1), L: s.length * MM, kind: skin ? 'thin-walled profile' : 'solid profile' };
    }
    default:
      return null;
  }
}

/** Is the part slender enough to be judged as a beam? (length ≥ 2.5 × its thickness) */
export function isBeamLike(sec: Section | null): boolean {
  if (!sec) return false;
  const thickness = 2 * Math.max(sec.cu, sec.cv);
  return sec.L >= 2.5 * thickness;
}

export const sectionBending = (sec: Section, M: Vec3) => ({
  Mu: Math.abs(v3.dot(M, sec.u)),
  Mv: Math.abs(v3.dot(M, sec.v)),
});

export type { Mat3 };
export { m3, shapeProps };

// ─── Rigid clusters ───────────────────────────────────────────────────────
// Parts joined by rigid connections (fused / glued / bolted / press-fit) are one solid thing: they move
// together when edited and become one rigid body in Play. One definition, shared by both (session 2).


/** Union-find over rigid connections: returns a function giving each part's cluster root. `holds`: which
 *  connections count (Play: only those that touch; editing: all, so an assembly you are building moves as one). */
export function rigidRoots(p: Project, holds: (j: Joint) => boolean = () => true): (id: string) => string {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    if (!parent.has(x)) parent.set(x, x);
    while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x)!)!); x = parent.get(x)!; }
    return x;
  };
  for (const j of p.joints ?? []) if (p.nodes[j.a] && p.nodes[j.b] && isRigidJoint(j.kind) && holds(j)) parent.set(find(j.a), find(j.b));
  return find;
}
/** For editing: a component's turning part comes along when you move it, and what is fixed to it too. */
function editRoots(p: Project): (id: string) => string {
  return rigidRoots({ ...p, joints: [...(p.joints ?? []), ...(p.devices ?? []).map((d): Joint => ({ id: d.id, a: d.a, b: d.b, kind: 'press', point: d.point }))] });
}

/** Every part rigidly connected (directly or through others) to any of the given parts, including them. */
export function rigidClusterOf(p: Project, partIds: string[]): string[] {
  const find = editRoots(p);
  const roots = new Set(partIds.map(find));
  return Object.values(p.nodes).filter((n) => n.type === 'part' && roots.has(find(n.id))).map((n) => n.id);
}

/**
 * What moves when the user moves `ids` (parts or groups): `moving` = the nodes and their descendants;
 * `riders` = parts outside that set that are rigidly joined to a moving part (they must come along —
 * one solid thing), excluding parts that already move because an ancestor group moves.
 */
export function rigidRiders(p: Project, ids: string[]): { moving: Set<string>; riders: string[] } {
  const moving = new Set<string>();
  const visit = (id: string) => { moving.add(id); (p.children[id] ?? []).forEach(visit); };
  ids.forEach(visit);
  const movingParts = [...moving].filter((id) => p.nodes[id]?.type === 'part');
  const movesWithAncestor = (id: string) => { for (let n = p.nodes[id]; n?.parentId; n = p.nodes[n.parentId]) if (moving.has(n.parentId)) return true; return false; };
  const riders = rigidClusterOf(p, movingParts).filter((id) => !moving.has(id) && !movesWithAncestor(id));
  // a hole goes where its material goes: a cut rides along when every part it cuts moves
  const goes = new Set([...movingParts, ...riders]);
  for (const n of Object.values(p.nodes))
    if (n.type === 'part' && isCut(n) && !moving.has(n.id) && !movesWithAncestor(n.id) && n.cutFrom!.length && n.cutFrom!.every((t) => goes.has(t) || !p.nodes[t])) riders.push(n.id);
  return { moving, riders };
}
