// Turns a project into something a physics engine can run — without knowing
// what the object *is*. Parts joined by rigid connections (fused, glued,
// bolted, press-fit) become one rigid body; everything else is a free body
// held only by contact (a pin in a knuckle, a battery in a tube) or by nothing
// (it falls). There are no preset mechanisms: old files may still contain
// "hinge"/"slider" connections — they are ignored, with a warning (owner,
// prompts #34–#35, #42). Rapier joint support in runtime.ts stays dormant.
// Mass, centre of mass and inertia come from the exact physics core.

import * as THREE from 'three';
import { ROTARY, LINES, coil, torsionCoil } from '../components/specs';
import { localToWorld, worldTransform, type Device, type Project, type Part } from '../core/model';
import type { Material } from '../core/materials';
import type { SurfaceCondition } from '../core/friction';
import { rigidRoots } from '../core/structure';
import { brokenJoints } from '../viewport/contacts';
import { partMassProps, combine, type MassProps } from '../core/massProperties';
import { bands, lineY } from '../core/turned';
import { stackedHulls } from '../core/stacked';
import { symmetricEigen, m3, type Vec3 } from '../core/math';
import { sidesOf, insetRadius, profileSection } from '../core/shapes';
import { materialLookup } from '../app/store';
import { getGeometry, partGeometry } from '../viewport/geometry';
import { matterParts, cutPieces, isDrilled } from '../core/cuts';
import { worldMatrix } from '../viewport/interference';
import { flowOf } from './airFaces';
import type { BodyFlow } from '../core/flow';

export type ColliderShape =
  | { kind: 'hull'; points: Float32Array }
  | { kind: 'roundCuboid'; half: Vec3; radius: number }
  | { kind: 'ball'; radius: number }
  | { kind: 'cylinder'; halfHeight: number; radius: number }
  | { kind: 'capsule'; halfHeight: number; radius: number };

export interface SimCollider {
  partId: string;
  shape: ColliderShape;
  /** pose in the body frame (m, quaternion); identity for hulls whose points are already in the body frame */
  position: Vec3;
  rotation: [number, number, number, number];
  /** fallback box half-extents (m) in case a hull can't be built */
  fallbackHalf: Vec3;
  friction: number;
  restitution: number;
  /** what the surface is made of and how it is prepared — friction is decided per touching pair (core/friction.ts) */
  material?: Material;
  surface?: SurfaceCondition;
}

export interface SimBody {
  id: string;
  parts: string[];
  anchored: boolean;
  mass: number;
  /** world centre of mass at the start, m — also the body's frame origin (orientation starts as identity) */
  com: Vec3;
  principal: Vec3;
  /** orientation of the principal axes (quaternion x, y, z, w) */
  frame: [number, number, number, number];
  colliders: SimCollider[];
  /** each part's pose relative to the body frame (mm) */
  partLocal: Map<string, THREE.Matrix4>;
  /** builds the air around it (faces + panels, body frame, origin = centre of mass); moving bodies only.
   *  Built on first use, so a world without air pays nothing. */
  makeFlow?: () => BodyFlow;
  /** the frame the air is worked out in: the body's frame turned by this quaternion (its first part's own
   *  axes), so the same shape has the same air however it was placed */
  airFrame?: [number, number, number, number];
}

export interface SimJoint {
  id: string;
  kind: 'hinge' | 'slider';
  bodyA: string; bodyB: string;
  /** anchors in each body's frame (m) */
  anchorA: Vec3; anchorB: Vec3;
  /** world axis at the start (unit) */
  axis: Vec3;
  /** radians (hinge) or metres (slider), relative to the start */
  limits: [number, number] | null;
  damping: number;
  drive: { target: number; stiffness: number } | null;
  collide: boolean;
}

/** A bearing, motor or servo between two bodies (components/specs.ts): where its axis is, world, m. */
export interface SimDevice {
  id: string; name: string; device: Device;
  bodyA: string; bodyB: string;
  point: Vec3; axis: Vec3;
  /** gyro: its X, Y, Z axes in the world when Play starts */
  frame?: [Vec3, Vec3, Vec3];
}

/** A line between bodies: its ends and wraps in each body's own frame at the start (m; bodies start unturned at their
 *  centre of mass), its rest length (m) and its data sheet key. */
export interface SimLine {
  id: string; name: string; spec: string; length: number;
  ends: [{ body: string; p: Vec3 }, { body: string; p: Vec3 }];
  wraps: { body: string; c: Vec3; axis: Vec3; r: number; side: 1 | -1 }[];
  /** end b wound on a turning round part (a winch drum) */
  drum?: { body: string; c: Vec3; axis: Vec3; r: number; side: 1 | -1 };
  /** a loose end has body '' and p = where it lies (world m); `lay` = where the line lies between its ends (world m) */
  lay?: Vec3[];
  /** run as a chain with its own weight even when tied at both ends (measuring; sim/chain.ts) */
  chain?: boolean;
}

/** A compression spring between bodies: its seats in each body's own frame at the start (m), rate (N/m), free and solid
 *  length (m), the force that would give it a set (N). */
export interface SimSpring { id: string; name: string; ends: [{ body: string; p: Vec3 }, { body: string; p: Vec3 }]; k: number; free: number; solid: number; setForce: number }

/** A torsion spring between two bodies: its axis (world, at the start = each body's own frame then), rate (N·m/rad), how far
 *  it is wound at the start (rad), whether its legs are hooked, and the moment that would give it a set (N·m). */
export interface SimTorsion { id: string; name: string; bodyA: string; bodyB: string; axis: Vec3; k: number; wind: number; hooked: boolean; setMoment: number }

export interface SimScene { torsions?: SimTorsion[]; springs?: SimSpring[]; lines?: SimLine[]; devices: SimDevice[]; /** component a part belongs to: its own pieces don't collide with each other */ componentOf: Map<string, string>; bodies: SimBody[]; joints: SimJoint[]; bodyOfPart: Map<string, string>; groundY: number; warnings: string[] }

// Collider shrink: keeps exactly-touching parts from starting in deep contact. Kept tiny: at a few
// tenths of a mm it would eat the clearance of a pin in a hole (session 2 contact-accuracy work).
const SHRINK_MM = 0.05;
// Round parts become 32-sided convex pieces. Rapier's own round cylinder primitive falls through thin
// convex wall segments (measured in session 2: a pin dropped straight through its tube), and 16 sides
// left visible flats in small bores.
const ROUND_SIDES = 32;

// ─── Collision shapes (part-local, mm) ─────────────────────────────────────

function uniquePoints(g: THREE.BufferGeometry): number[][] {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const seen = new Set<string>();
  const out: number[][] = [];
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const k = p.map((v) => v.toFixed(2)).join(',');
    if (!seen.has(k)) { seen.add(k); out.push(p); }
  }
  return out;
}

/** Hollow parts are split into convex wall pieces so things can sit inside them. */
function partHulls(part: Part): number[][][] {
  const s = part.shape;
  const t = part.shell.hollow ? part.shell.wall : 0;
  const ring = (r0: number, r1: number, y0: number, y1: number, seg: number, i: number) => {
    const a = (2 * Math.PI * i) / seg, b = (2 * Math.PI * (i + 1)) / seg;
    const pts: number[][] = [];
    for (const ang of [a, (a + b) / 2, b]) for (const [r, y] of [[r0, y0], [r1, y1]]) pts.push([Math.sin(ang) * r, y, Math.cos(ang) * r]);
    return pts;
  };
  if (t > 0 && (s.kind === 'cylinder' || s.kind === 'cone' || s.kind === 'capsule')) {
    const n = s.kind === 'capsule' ? 0 : sidesOf(s.sides);
    const seg = n || ROUND_SIDES;
    const h = s.length / 2;
    const rB = s.kind === 'cone' ? s.radiusBottom : s.radius;
    const rT = s.kind === 'cone' ? s.radiusTop : s.radius;
    const hulls: number[][][] = [];
    for (let i = 0; i < seg; i++) {
      const outer = ring(rB, rT, -h, h, seg, i);
      const inner = ring(Math.max(0, insetRadius(rB, t, n)), Math.max(0, insetRadius(rT, t, n)), -h, h, seg, i);
      hulls.push([...outer, ...inner]);
    }
    if (!part.shell.openEnds) {
      for (const [y, r] of [[-h + t / 2, rB], [h - t / 2, rT]] as [number, number][]) {
        const cap: number[][] = [];
        for (let k = 0; k < 24; k++) { const a = (2 * Math.PI * k) / 24; cap.push([Math.sin(a) * r, y - t / 2, Math.cos(a) * r], [Math.sin(a) * r, y + t / 2, Math.cos(a) * r]); }
        hulls.push(cap);
      }
    }
    return hulls;
  }
  if (t > 0 && s.kind === 'box') {
    const [w, h, d] = [s.width / 2, s.height / 2, s.depth / 2];
    const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
      [[x0, y0, z0], [x1, y0, z0], [x0, y1, z0], [x1, y1, z0], [x0, y0, z1], [x1, y0, z1], [x0, y1, z1], [x1, y1, z1]];
    return [
      slab(-w, w, -h, -h + t, -d, d), slab(-w, w, h - t, h, -d, d),
      slab(-w, -w + t, -h, h, -d, d), slab(w - t, w, -h, h, -d, d),
      slab(-w, w, -h, h, -d, -d + t), slab(-w, w, -h, h, d - t, d),
    ];
  }
  if (s.kind === 'torus' || (t > 0 && s.kind === 'sphere')) {
    const hulls: number[][][] = [];
    if (s.kind === 'torus') {
      const segs = 24;
      for (let i = 0; i < segs; i++) {
        const pts: number[][] = [];
        for (const a of [(2 * Math.PI * i) / segs, (2 * Math.PI * (i + 1)) / segs])
          for (let k = 0; k < 12; k++) {
            const b = (2 * Math.PI * k) / 12, rr = s.radius + Math.cos(b) * s.tube;
            pts.push([Math.cos(a) * rr, Math.sin(b) * s.tube, Math.sin(a) * rr]);
          }
        hulls.push(pts);
      }
      return hulls;
    }
    // hollow sphere: latitude/longitude wall patches
    const R = s.radius, Ri = Math.max(0, R - t);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
      const pts: number[][] = [];
      for (const a of [(2 * Math.PI * i) / 8, (2 * Math.PI * (i + 1)) / 8])
        for (const b of [(Math.PI * j) / 4, (Math.PI * (j + 1)) / 4])
          for (const r of [R, Ri]) pts.push([Math.sin(b) * Math.cos(a) * r, Math.cos(b) * r, Math.sin(b) * Math.sin(a) * r]);
      hulls.push(pts);
    }
    return hulls;
  }
  if (s.kind === 'stacked') return stackedHulls(s, part.shell);
  if (s.kind === 'turned') {
    // each band on its own: a solid one is one convex piece, a hollow one a ring of wall pieces
    const n = sidesOf(s.sides), seg = n || ROUND_SIDES, out: number[][][] = [];
    for (const b of bands(s, part.shell, (r, w) => insetRadius(r, w, n))) {
      if (b.inner) { for (let i = 0; i < seg; i++) out.push([...ring(b.o0, b.o1, b.y0, b.y1, seg, i), ...ring(b.inner[0], b.inner[1], b.y0, b.y1, seg, i)]); continue; }
      const pts: number[][] = [];
      for (const [r, y] of [[b.o0, b.y0], [b.o1, b.y1]]) if (r > 0.01) for (let i = 0; i < seg; i++) { const a = (2 * Math.PI * i) / seg; pts.push([Math.sin(a) * r, y, Math.cos(a) * r]); } else pts.push([0, y, 0]);
      out.push(pts);
    }
    return out;
  }
  if (s.kind === 'cone' || s.kind === 'cylinder') {
    const n = sidesOf(s.sides) || ROUND_SIDES;
    const rB = s.kind === 'cone' ? s.radiusBottom : s.radius, rT = s.kind === 'cone' ? s.radiusTop : s.radius;
    const pts: number[][] = [];
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n;
      pts.push([Math.sin(a) * rB, -s.length / 2, Math.cos(a) * rB]);
      if (rT > 0.01) pts.push([Math.sin(a) * rT, s.length / 2, Math.cos(a) * rT]);
    }
    if (rT <= 0.01) pts.push([0, s.length / 2, 0]);
    return [pts];
  }
  if (s.kind === 'profile') return profileHulls(profileSection(s), s.length, t);
  const all = uniquePoints(getGeometry(s, { hollow: false, wall: 0, openEnds: false }));
  // keep hulls small: an even subset is plenty for a convex outline
  const step = Math.max(1, Math.floor(all.length / 160));
  return [all.filter((_, i) => i % step === 0)];
}

/**
 * Convex pieces of any outline stretched along Z (a profile). Physics engines collide convex shapes, so a
 * concave outline (an I-beam, a C-channel, a cambered airfoil's underside) is cut into convex pieces:
 * triangulate it, then merge neighbouring triangles while the result stays convex. A hollow profile
 * (thin skin) becomes one four-sided piece per stretch of wall.
 */
export function profileHulls(poly: [number, number][], length: number, wall: number): number[][][] {
  const h = length / 2;
  const prism = (pts: [number, number][]) => pts.flatMap(([x, y]) => [[x, y, -h], [x, y, h]]);
  if (wall > 0) {
    // inner outline: each corner moved inward along the bisector of its two edges' normals (a miter)
    const n = poly.length;
    const inner = poly.map((p, i) => {
      const a = poly[(i - 1 + n) % n], b = poly[(i + 1) % n];
      const n1 = norm([-(p[1] - a[1]), p[0] - a[0]]), n2 = norm([-(b[1] - p[1]), b[0] - p[0]]); // left normals = inward (CCW)
      const m = norm([n1[0] + n2[0], n1[1] + n2[1]]);
      const k = wall / Math.max(0.3, m[0] * n1[0] + m[1] * n1[1]);
      return [p[0] + m[0] * k, p[1] + m[1] * k] as [number, number];
    });
    return poly.map((p, i) => prism([p, poly[(i + 1) % n], inner[(i + 1) % n], inner[i]]));
  }
  const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, y]) => new THREE.Vector2(x, y)), []);
  let parts: number[][] = tris.map((t) => [...t]);
  const convex = (ids: number[]) => {
    let sign = 0;
    for (let i = 0; i < ids.length; i++) {
      const a = poly[ids[i]], b = poly[ids[(i + 1) % ids.length]], c = poly[ids[(i + 2) % ids.length]];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cr) < 1e-9) continue;
      if (sign === 0) sign = Math.sign(cr); else if (Math.sign(cr) !== sign) return false;
    }
    return true;
  };
  // greedy merge across shared edges
  for (let merged = true; merged;) {
    merged = false;
    outer: for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const A = parts[i], B = parts[j];
      for (let a = 0; a < A.length; a++) {
        const u = A[a], v = A[(a + 1) % A.length];
        const b = B.findIndex((x, k) => x === v && B[(k + 1) % B.length] === u);
        if (b < 0) continue;
        // walk A from v around to u, then B from u around to v (skipping the shared edge)
        const ring: number[] = [];
        for (let k = 0; k < A.length; k++) ring.push(A[(a + 1 + k) % A.length]);
        for (let k = 2; k < B.length; k++) ring.push(B[(b + k) % B.length]);
        if (!convex(ring)) continue;
        parts = parts.filter((_, k) => k !== i && k !== j).concat([ring]);
        merged = true;
        break outer;
      }
    }
  }
  return parts.map((ids) => prism(ids.map((k) => poly[k])));
}
const norm = (v: [number, number]): [number, number] => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

/** Exact engine primitives for solid round/box shapes (fast, robust, exactly round). */
function primitiveCollider(part: Part): ColliderShape | null {
  if (part.shell.hollow) return null;
  const s = part.shape;
  const k = SHRINK_MM;
  const m = (v: number) => Math.max(v, 0.05) / 1000;
  switch (s.kind) {
    case 'box': {
      const r = Math.min(s.fillet, s.width / 2, s.height / 2, s.depth / 2);
      return { kind: 'roundCuboid', half: [m(s.width / 2 - r - k), m(s.height / 2 - r - k), m(s.depth / 2 - r - k)], radius: r / 1000 };
    }
    case 'sphere': return { kind: 'ball', radius: m(s.radius - k) };
    // cylinders: faceted hulls (see ROUND_SIDES), never the engine's round primitive
    case 'capsule': return { kind: 'capsule', halfHeight: m(Math.max(0, s.length / 2 - s.radius)), radius: m(s.radius - k) };
    default: return null;
  }
}

/**
 * Solid round rods (pins, shafts, axles — any plain cylinder at least as long as it is wide) collide
 * through an exact capsule for their round side plus two thin flat discs that square off the ends.
 * Why: sliding and turning inside a hole is decided by the round surface. Faceted hulls and Rapier's
 * cylinder primitive catch on their edges and refuse to slide where real physics says they must
 * (session 2: a steel pin in a 60°-sloped bore stuck; as a capsule it slides out at 60° and, correctly,
 * holds at 20° where tan 20° = 0.36 < μ 0.575). The discs are slightly smaller than the rod so their
 * rims never touch the bore — only the round side does.
 */
function roundRodColliders(part: Part): { capsule: ColliderShape | null; discs: number[][][]; y: number }[] | null {
  const s = part.shape;
  if (part.shell.hollow) return null;
  const rod = (radius: number, length: number, y: number) => {
    const r = radius - SHRINK_MM, h = length / 2 - SHRINK_MM;
    const capsule: ColliderShape = { kind: 'capsule', halfHeight: Math.max(0, h - r) / 1000, radius: r / 1000 };
    const rd = r * 0.85, t = Math.min(0.4, r * 0.2);
    const disc = (y0: number, y1: number) => {
      const pts: number[][] = [];
      for (let i = 0; i < 24; i++) { const a = (2 * Math.PI * i) / 24; for (const yy of [y0, y1]) pts.push([Math.sin(a) * rd, y + yy, Math.cos(a) * rd]); }
      return pts;
    };
    return { capsule, discs: [disc(-h, -h + t), disc(h - t, h)], y };
  };
  if (s.kind === 'cylinder' && !sidesOf(s.sides) && s.length >= 2 * s.radius) return [rod(s.radius, s.length, 0)];
  // a turned part: every long straight section is such a rod (a shaft's journal), the others are plain pieces
  if (s.kind === 'turned' && !sidesOf(s.sides)) {
    const long = (i: number) => { const x = s.sections[i]; return Math.abs(x.bottom - x.top) < 1e-6 && x.length >= 2 * x.bottom; };
    if (!s.sections.some((_, i) => long(i))) return null;
    const hulls = partHulls(part);       // one per section: the part is solid
    return s.sections.map((x, i) => (long(i) ? rod(x.bottom, x.length, (lineY(s, i) + lineY(s, i + 1)) / 2) : { capsule: null, discs: [hulls[i]], y: 0 }));
  }
  return null;
}

function shrink(points: number[][]): number[][] {
  const c = points.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]).map((v) => v / points.length);
  return points.map((p) => {
    const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    const k = Math.max(0, (l - SHRINK_MM) / l);
    return [c[0] + d[0] * k, c[1] + d[1] * k, c[2] + d[2] * k];
  });
}

// ─── Build ─────────────────────────────────────────────────────────────────

export function buildSimScene(project: Project): SimScene {
  const lookup = materialLookup(project);
  // cuts are empty space: they're not bodies; their effect is in the shapes of the parts they cut
  // a part with no size or a negative one can't exist (and crashed the engine: a box of negative height, session 11): left out
  const bad = matterParts(project).filter((p) => !sizeOk(p.shape));
  const parts = matterParts(project).filter((p) => sizeOk(p.shape));

  // rigid clusters: the same definition edit mode uses (core/structure.ts)
  const broken = new Set(brokenJoints(project).map((j) => j.id));   // glue holds nothing across a gap
  const find = rigidRoots(project, (j) => !broken.has(j.id));
  const joints = (project.joints ?? []).filter((j) => project.nodes[j.a] && project.nodes[j.b]);

  const clusters = new Map<string, string[]>();
  for (const p of parts) (clusters.get(find(p.id)) ?? clusters.set(find(p.id), []).get(find(p.id))!).push(p.id);

  const props = new Map<string, MassProps>(parts.map((p) => [p.id, partMassProps(project, p, lookup(p.materialId))]));
  const bodies: SimBody[] = [];
  const bodyOfPart = new Map<string, string>();
  let groundY = Infinity;

  for (const [root, ids] of clusters) {
    const mp = combine(ids.map((id) => props.get(id)!));
    const com = mp.mass > 0 ? mp.com : (props.get(ids[0])!.com);
    const eig = symmetricEigen(mp.second.some((v) => v !== 0) ? mp.inertia : m3.identity());
    const V = eig.vectors;
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(V[0], V[3], V[6]), new THREE.Vector3(V[1], V[4], V[7]), new THREE.Vector3(V[2], V[5], V[8]));
    const q = new THREE.Quaternion().setFromRotationMatrix(basis);
    const comMm = new THREE.Vector3(com[0] * 1000, com[1] * 1000, com[2] * 1000);
    const toBody = new THREE.Matrix4().makeTranslation(comMm.clone().negate());

    const colliders: SimCollider[] = [];
    const partLocal = new Map<string, THREE.Matrix4>();
    for (const id of ids) {
      const part = project.nodes[id] as Part;
      const mat = lookup(part.materialId);
      const local = toBody.clone().multiply(worldMatrix(project, id));
      partLocal.set(id, local);
      const friction = mat?.friction ?? 0.5, restitution = mat?.restitution ?? 0.3;
      const pos = new THREE.Vector3(), rot = new THREE.Quaternion(), scl = new THREE.Vector3();
      local.decompose(pos, rot, scl);
      const pose = { position: [pos.x / 1000, pos.y / 1000, pos.z / 1000] as Vec3, rotation: [rot.x, rot.y, rot.z, rot.w] as [number, number, number, number] };
      const poseAt = (y: number) => { const p = new THREE.Vector3(0, y, 0).applyMatrix4(local); return { ...pose, position: [p.x / 1000, p.y / 1000, p.z / 1000] as Vec3 }; };
      const ext = partGeometry(project, part).boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5 / 1000);
      const fallbackHalf: Vec3 = [ext.x, ext.y, ext.z];
      // holes / grooves: convex pieces split around each cut, so a hole stays a hole (core/cuts.ts)
      const pieces = isDrilled(project, part) || part.warps?.length ? cutPieces(project, part, partHulls(part)) : null;
      const prim = pieces ? null : primitiveCollider(part);
      const rod = pieces ? null : roundRodColliders(part);
      if (pieces) {
        for (const piece of pieces) {
          const pts = shrink(piece).map((p) => new THREE.Vector3(...p).applyMatrix4(local));
          colliders.push({ partId: id, shape: { kind: 'hull', points: new Float32Array(pts.flatMap((p) => [p.x / 1000, p.y / 1000, p.z / 1000])) }, position: [0, 0, 0], rotation: [0, 0, 0, 1], fallbackHalf, friction, restitution, material: mat, surface: part.surface });
        }
      } else if (rod) {
        // a solid round rod/pin: exactly round sides (capsule) + flat end discs
        for (const k of rod) if (k.capsule) colliders.push({ partId: id, shape: k.capsule, ...poseAt(k.y), fallbackHalf, friction, restitution, material: mat, surface: part.surface });
        for (const disc of rod.flatMap((k) => k.discs)) {
          const pts = disc.map((p) => new THREE.Vector3(...p).applyMatrix4(local));
          colliders.push({ partId: id, shape: { kind: 'hull', points: new Float32Array(pts.flatMap((p) => [p.x / 1000, p.y / 1000, p.z / 1000])) }, position: [0, 0, 0], rotation: [0, 0, 0, 1], fallbackHalf, friction, restitution, material: mat, surface: part.surface });
        }
      } else if (prim) {
        colliders.push({ partId: id, shape: prim, ...pose, fallbackHalf, friction, restitution, material: mat, surface: part.surface });
      } else {
        for (const hull of partHulls(part)) {
          const pts = shrink(hull).map((p) => new THREE.Vector3(...p).applyMatrix4(local));
          colliders.push({
            partId: id, shape: { kind: 'hull', points: new Float32Array(pts.flatMap((p) => [p.x / 1000, p.y / 1000, p.z / 1000])) },
            position: [0, 0, 0], rotation: [0, 0, 0, 1], fallbackHalf, friction, restitution, material: mat, surface: part.surface,
          });
        }
      }
      const box = partGeometry(project, part).boundingBox!.clone().applyMatrix4(worldMatrix(project, id));
      groundY = Math.min(groundY, box.min.y);
    }
    const id = `body:${root}`;
    ids.forEach((pid) => bodyOfPart.set(pid, id));
    const anchored = ids.some((pid) => (project.nodes[pid] as Part).anchored);
    const toM = new THREE.Matrix4().makeScale(1e-3, 1e-3, 1e-3);
    // Thirty loose blades round a cone are thirty times the same blade: seen along its own axes the air is the
    // same, so it is prepared and solved once (session 7; before, each blade solved its own).
    const turn = new THREE.Quaternion().setFromRotationMatrix(partLocal.get(ids[0])!);
    const unturn = new THREE.Matrix4().makeRotationFromQuaternion(turn.clone().invert());
    const makeFlow = anchored ? undefined : () => flowOf(project, ids.map((pid) => project.nodes[pid] as Part), (p) => toM.clone().multiply(unturn).multiply(partLocal.get(p.id)!));
    bodies.push({
      id, parts: ids, anchored, makeFlow, airFrame: [turn.x, turn.y, turn.z, turn.w],
      mass: Math.max(mp.mass, 1e-6), com,
      principal: eig.values.map((v) => Math.max(v, 1e-9)) as Vec3,
      frame: [q.x, q.y, q.z, q.w], colliders, partLocal,
    });
  }

  const warnings: string[] = [];
  if (bad.length) warnings.push(`${bad.length === 1 ? `${bad[0].name} has` : `${bad.length} parts have`} a size of zero or less, which can't exist: left out of Play (${bad.slice(0, 3).map((p) => p.name).join(', ')}${bad.length > 3 ? '…' : ''}).`);
  const devices: SimDevice[] = [], componentOf = new Map<string, string>();
  for (const p of parts) for (let g = p.parentId; g; g = project.nodes[g]?.parentId ?? null) { const n = project.nodes[g]; if (n?.type === 'group' && n.component) { componentOf.set(p.id, g); break; } }
  for (const d of project.devices ?? []) {
    const A = bodyOfPart.get(d.a), B = bodyOfPart.get(d.b);
    if (!A || !B) continue;
    const comp = componentOf.get(d.a), name = (comp && project.nodes[comp]?.name) || project.nodes[d.a]?.name || '?';
    if (d.kind === 'gyro') {
      const R = worldTransform(project.nodes, d.a).R;
      devices.push({ id: d.id, name, device: d, bodyA: A, bodyB: A, point: localToWorld(project.nodes, d.a, d.point).map((x) => x / 1000) as Vec3, axis: m3.mulVec(R, [0, 1, 0]), frame: [m3.mulVec(R, [1, 0, 0]), m3.mulVec(R, [0, 0, -1]), m3.mulVec(R, [0, 1, 0])] });
      continue;
    }
    if (A === B) { warnings.push(`${name} can't turn: its turning part is joined to what it should turn in.`); continue; }
    const w = worldTransform(project.nodes, d.a);
    devices.push({ id: d.id, name, device: d, bodyA: A, bodyB: B, point: localToWorld(project.nodes, d.a, d.point).map((x) => x / 1000) as Vec3, axis: m3.mulVec(w.R, d.axis) });
    // a motor's or servo's rotor, felt at its shaft (gear ratio²), turns with the shaft (components/specs.ts ROTOR_NOTE)
    const rotor = d.kind === 'motor' || d.kind === 'servo' ? ROTARY[d.spec]?.rotor : undefined;
    if (rotor) addAxisInertia(bodies.find((b) => b.id === B)!, m3.mulVec(w.R, d.axis), rotor);
  }
  const lines: SimLine[] = [];
  const local = (part: string, pt: Vec3) => { const b = bodyOfPart.get(part); if (!b) return null; const com = bodies.find((x) => x.id === b)!.com; const w = localToWorld(project.nodes, part, pt); return { body: b, p: [w[0] / 1000 - com[0], w[1] / 1000 - com[1], w[2] / 1000 - com[2]] as Vec3 }; };
  for (const l of project.lines ?? []) {
    const loose = (e: typeof l.a) => (e.free ? { body: '', p: e.point.map((v) => v / 1000) as Vec3 } : local(e.part, e.point));
    const a = loose(l.a), b = loose(l.b);
    const wraps = (l.over ?? []).map((o) => { const c = local(o.part, o.point); return c && { body: c.body, c: c.p, axis: m3.mulVec(worldTransform(project.nodes, o.part).R, o.axis), r: o.radius / 1000, side: o.side }; });
    if (!a || !b || wraps.some((w) => !w)) { warnings.push(`${l.name ?? 'A line'} is tied to a part that isn’t there: left out.`); continue; }
    const dc = l.drum && local(l.drum.part, l.drum.point);
    const drum = l.drum && dc ? { body: dc.body, c: dc.p, axis: m3.mulVec(worldTransform(project.nodes, l.drum.part).R, l.drum.axis), r: l.drum.radius / 1000, side: l.drum.side } : undefined;
    lines.push({ id: l.id, name: l.name ?? 'Line', spec: l.spec, length: l.length / 1000, ends: [{ body: a.body, p: a.p }, { body: b.body, p: b.p }], wraps: wraps as SimLine['wraps'], ...(drum ? { drum } : {}), ...(l.lay?.length ? { lay: l.lay.map((v) => v.map((x) => x / 1000) as Vec3) } : {}) });
  }
  // a loose line lying lower than every part: the floor is under it (a line's own radius below its middle)
  for (const l of project.lines ?? []) if (l.a.free || l.b.free) for (const v of [...(l.lay ?? []), ...(l.a.free ? [l.a.point] : []), ...(l.b.free ? [l.b.point] : [])]) groundY = Math.min(groundY, v[1] - Math.max((LINES[l.spec]?.diameter ?? 0) / 2, 0.001) * 1000);
  const springs: SimSpring[] = [];
  for (const sp of project.springs ?? []) {
    const a = local(sp.a.part, sp.a.point), b = local(sp.b.part, sp.b.point);
    if (!a || !b || a.body === b.body) { warnings.push(`${sp.name ?? 'A spring'} ${a && b ? 'sits between two parts joined together: it can’t push them apart' : 'sits on a part that isn’t there'}: left out.`); continue; }
    const c = coil({ wire: sp.wire, d: sp.d / 1000, OD: sp.OD / 1000, total: sp.total, free: sp.free / 1000, ends: sp.ends });
    springs.push({ id: sp.id, name: sp.name ?? 'Spring', ends: [a, b], k: c.k, free: sp.free / 1000, solid: c.solid, setForce: c.setForce });
  }
  const torsions: SimTorsion[] = [];
  for (const t of project.torsions ?? []) {
    const A = bodyOfPart.get(t.a), B = bodyOfPart.get(t.b);
    if (!A || !B || A === B) { warnings.push(`${t.name ?? 'A torsion spring'} ${A && B ? 'has both legs on parts joined together: it can’t turn one against the other' : 'sits on a part that isn’t there'}: left out.`); continue; }
    const c = torsionCoil({ wire: t.wire, d: t.d / 1000, OD: t.OD / 1000, coils: t.coils });
    const ax = m3.mulVec(worldTransform(project.nodes, t.a).R, t.axis), n = Math.hypot(...ax);
    torsions.push({ id: t.id, name: t.name ?? 'Torsion spring', bodyA: A, bodyB: B, axis: ax.map((v) => v / n) as Vec3, k: c.k, wind: (t.wind * Math.PI) / 180, hooked: t.hooked, setMoment: c.setMoment });
  }
  if (broken.size) {
    const names = (project.joints ?? []).filter((j) => broken.has(j.id)).map((j) => `${project.nodes[j.a]?.name} ↔ ${project.nodes[j.b]?.name}`);
    warnings.push(`${names.length === 1 ? 'A connection doesn’t hold' : `${names.length} connections don’t hold`}, because the parts don’t touch: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more` : ''}.`);
  }
  const legacy = joints.filter((j) => j.kind === 'hinge' || j.kind === 'slider');
  if (legacy.length) {
    const names = legacy.map((j) => `${project.nodes[j.a]?.name ?? j.a} ↔ ${project.nodes[j.b]?.name ?? j.b}`).join(', ');
    warnings.push(`This file has ${legacy.length} old "${legacy[0].kind}" connection${legacy.length > 1 ? 's' : ''} (${names}). Play ignores ${legacy.length > 1 ? 'them' : 'it'} — build the mechanism from parts instead: a pin through hollow knuckles, with clearance and stoppers.`);
  }
  return { torsions, springs, lines, devices, componentOf, bodies, joints: [], bodyOfPart, groundY: isFinite(groundY) ? groundY / 1000 : 0, warnings };
}

/** Every size of a shape is a positive, finite number (lengths, radii, widths; nested section lists too). */
export function sizeOk(shape: unknown): boolean {
  // must be more than zero; may be zero (a cone's tip, a section that narrows to a point) but never less
  const POS = /^(width|height|depth|radius|length|tube|chord)$/, NONNEG = /^(radiusTop|radiusBottom|bottom|top|fillet)$/;
  const walk = (v: unknown, key = ''): boolean => {
    if (typeof v === 'number') return POS.test(key) ? Number.isFinite(v) && v > 0 : NONNEG.test(key) ? Number.isFinite(v) && v >= 0 : true;
    if (Array.isArray(v)) return v.every((x) => walk(x, key === 'points' ? '' : key));
    if (v && typeof v === 'object') return Object.entries(v).every(([k, x]) => walk(x, k));
    return true;
  };
  return walk(shape);
}

/** Add turning inertia I (kg·m²) about a world axis to a body: its principal moments and axes change. */
function addAxisInertia(b: SimBody, axis: Vec3, I: number) {
  if (b.anchored) return;
  const q = new THREE.Quaternion(...b.frame), R = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
  const D = new THREE.Matrix3().set(b.principal[0], 0, 0, 0, b.principal[1], 0, 0, 0, b.principal[2]);
  const T = R.clone().multiply(D).multiply(R.clone().transpose()).elements;   // column-major, symmetric
  const n = new THREE.Vector3(...axis).normalize(), N = [n.x, n.y, n.z];
  const M = [0, 0, 0, 0, 0, 0, 0, 0, 0] as Parameters<typeof symmetricEigen>[0];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i * 3 + j] = T[j * 3 + i] + I * N[i] * N[j];
  const eig = symmetricEigen(M), V = eig.vectors;
  b.principal = eig.values.map((v) => Math.max(v, 1e-9)) as Vec3;
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(V[0], V[3], V[6]), new THREE.Vector3(V[1], V[4], V[7]), new THREE.Vector3(V[2], V[5], V[8]));
  if (basis.determinant() < 0) basis.makeBasis(new THREE.Vector3(V[0], V[3], V[6]), new THREE.Vector3(V[1], V[4], V[7]), new THREE.Vector3(-V[2], -V[5], -V[8]));
  const f = new THREE.Quaternion().setFromRotationMatrix(basis);
  b.frame = [f.x, f.y, f.z, f.w];
}
