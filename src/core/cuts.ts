// Holes, grooves and cut-outs: removing material.
//
// A "cut" is an ordinary part whose shape is *empty space*: it removes material from the parts it
// was cut into (`Part.cutFrom`). There is no "hole" feature and no "hinge" feature — a drilled
// knuckle is a solid cylinder with a cylinder of empty space through it, and whether a pin turns,
// slides or jams in it is decided by the resulting geometry and contact physics (owner, #32–#35).
//
// A cut can stay a shape of its own (move it and the hole moves), or be applied: then the hole belongs to the
// part (`Part.holes`) and the cutting shape is gone (owner #87).
//
// Everything downstream sees the same cut solid:
//   • mass, centre of mass, inertia: the exact closed-form shape MINUS the removed piece (the part's
//     solid ∩ the union of its cuts), integrated from the cut mesh (error ≈ 0.1 % of the removed
//     volume only, from the 72-sided meshes);
//   • rendering, collision report, contacts: the boolean result mesh (manifold-3d, exact booleans);
//   • Play colliders: convex pieces split around each cut so holes stay open (see `cutPieces`).
//
// manifold-3d is WebAssembly: `initCuts()` must have resolved before parts with cuts are evaluated
// (main.tsx and the test setup do this). Until then cuts are ignored — nothing crashes.

import Module, { type ManifoldToplevel, type Manifold, type Mat4 } from 'manifold-3d';
import { lineY, ownWalls } from './turned';
import { stackedPlanes } from './stacked';
import { warpPoint, warpEdgeLength } from './warp';
import { anyChanged, mapMatrix, sectionMaps, setChanged, setFrame, type SliceSet } from './sectionsAny';
import type { Hole, Part, Project, SceneNode } from './model';
import { worldTransform } from './model';
import type { GeomProps, Shape, Shell } from './shapes';
import { sidesOf, profileSection, sectionStats } from './shapes';
import type { Mat3, Vec3 } from './math';
import { m3, rotationFromEulerDeg } from './math';
import { getGeometry } from '../viewport/geometry';

let wasm: ManifoldToplevel | null = null;
let loading: Promise<void> | null = null;

/** Load the geometry kernel (WASM). `locateFile` lets the browser build point at the bundled .wasm. */
export function initCuts(opts?: { wasmUrl?: string }): Promise<void> {
  loading ??= Module(opts?.wasmUrl ? { locateFile: () => opts.wasmUrl! } : undefined).then((w) => { w.setup(); wasm = w; });
  return loading;
}
export const cutsReady = () => wasm !== null;

// ─── What is a cut ─────────────────────────────────────────────────────────

/** A part that is empty space (it removes material instead of adding it). */
export const isCut = (n: SceneNode | undefined): boolean => n?.type === 'part' && Array.isArray(n.cutFrom);
/** A part made of material (everything that isn't a cut). */
export const isMatter = (n: SceneNode | undefined): n is Part => n?.type === 'part' && !Array.isArray(n.cutFrom);
/** All parts that are material. */
export const matterParts = (p: Project): Part[] => Object.values(p.nodes).filter(isMatter);

/** The cuts that remove material from a part. */
export function cutsInto(p: Project, partId: string): Part[] {
  const out: Part[] = [];
  for (const id in p.nodes) { const n = p.nodes[id] as Part; if (n.cutFrom && n.cutFrom.includes(partId)) out.push(n); }
  return out;
}

/** An applied hole, as the cutting part it once was. */
export const holeAsPart = (owner: Part, h: Hole): Part => ({
  id: `${owner.id}#${h.id}`, name: h.name, type: 'part', parentId: null, position: h.position, rotation: h.rotation, visible: true,
  shape: h.shape, shell: h.shell, warps: h.warps, materialId: '', massOverride: null, cutFrom: [owner.id],
});
/** Are its plain shape's convex pieces not enough for Play's colliders: does anything remove material (cutting parts,
 *  applied holes), or did changed sections in some direction reshape it (core/sectionsAny.ts)? Warps: the caller asks. */
export const isDrilled = (p: Project, part: Part): boolean => !!part.holes?.length || cutsInto(p, part.id).length > 0 || anyChanged(part.slices) || sectionWalls(part);
/** Sections with their own wall or ends (core/turned.ts, core/stacked.ts): Play must use the shape's own pieces (one per
 *  section, hollow ones as walls), not a solid rod. */
const sectionWalls = (part: Part) => (part.shape.kind === 'turned' || part.shape.kind === 'stacked') && ownWalls(part.shape);

// ─── Solids ────────────────────────────────────────────────────────────────

const shapeKey = (shape: Shape, shell: Shell) => JSON.stringify([shape, shell.hollow ? shell : null]);
const solidCache = new Map<string, Manifold>();

/** The part's shape as a manifold solid, local frame, mm — built from the very mesh that is rendered. */
export function shapeSolid(shape: Shape, shell: Shell): Manifold {
  if (!wasm) throw new Error('initCuts() has not finished');
  const key = shapeKey(shape, shell);
  let m = solidCache.get(key);
  if (m) return m;
  if (shape.kind === 'profile' && shell.hollow && shell.wall > 0) {
    // A hollow profile is a skin of `wall` thickness, open at both ends (as in its exact mass, shapes.ts
    // skinProps). The rendered mesh is solid, so build the skin here: the outline minus its inset outline.
    const outer = wasm.CrossSection.ofPolygons([profileSection(shape)], 'NonZero');
    const inner = outer.offset(-shell.wall, 'Miter');
    m = outer.extrude(shape.length, 0, 0, [1, 1], true).subtract(inner.extrude(shape.length + 2, 0, 0, [1, 1], true));
    outer.delete(); inner.delete();
    solidCache.set(key, m);
    return m;
  }
  const g = getGeometry(shape, shell);
  const pos = g.attributes.position.array as ArrayLike<number>;
  const idx = g.index ? Array.from(g.index.array) : null;
  const n = idx ? idx.length : pos.length / 3;
  const ids = new Map<string, number>();
  const verts: number[] = [];
  const tris: number[] = [];
  const vid = (i: number) => {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const k = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
    let v = ids.get(k);
    if (v === undefined) { v = verts.length / 3; ids.set(k, v); verts.push(x, y, z); }
    return v;
  };
  for (let t = 0; t < n; t += 3) {
    const a = vid(idx ? idx[t] : t), b = vid(idx ? idx[t + 1] : t + 1), c = vid(idx ? idx[t + 2] : t + 2);
    if (a !== b && b !== c && a !== c) tris.push(a, b, c);
  }
  m = new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(tris) }));
  solidCache.set(key, m);
  if (solidCache.size > 300) { const [k0, m0] = solidCache.entries().next().value!; m0.delete(); solidCache.delete(k0); }
  return m;
}

// ─── Sections in any direction (core/sectionsAny.ts) ───────────────────────

/** Where the solid begins and ends along the set's direction, and each section's middle across (set frame). */
function sectionLayout(rotated: Manifold, set: SliceSet): [number, number][] {
  const n = set.sections.length, mids: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    let piece = rotated;
    if (i > 0) piece = piece.trimByPlane([1, 0, 0], set.at[i - 1]);
    if (i < n - 1) { const q = piece.trimByPlane([-1, 0, 0], -set.at[i]); if (piece !== rotated) piece.delete(); piece = q; }
    const bb = piece.boundingBox() as { min: Vec3; max: Vec3 };
    mids.push(piece.isEmpty() ? [0, 0] : [(bb.min[1] + bb.max[1]) / 2, (bb.min[2] + bb.max[2]) / 2]);
    if (piece !== rotated) piece.delete();
  }
  return mids;
}
/** Each section's change as a part-frame 4×4 (null: gone), for one set applied to `solid`. */
function setMatrices(solid: Manifold, set: SliceSet): (number[] | null)[] {
  const F = setFrame(set), rotated = solid.transform(mat4(F, [0, 0, 0]));
  const maps = sectionMaps(set, sectionLayout(rotated, set));
  rotated.delete();
  return maps.map((m) => (m ? mapMatrix(F, m) : null));
}
/** Pieces of `m` between the set's lines (part frame), each with its section's index. */
function piecesOf(m: Manifold, set: SliceSet): { i: number; piece: Manifold }[] {
  const out: { i: number; piece: Manifold }[] = [];
  let rest = m.translate([0, 0, 0]);
  for (let i = 0; i < set.at.length; i++) {
    const [above, below] = rest.splitByPlane(set.dir, set.at[i]);
    rest.delete();
    if (!below.isEmpty()) out.push({ i, piece: below }); else below.delete();
    rest = above;
  }
  if (!rest.isEmpty()) out.push({ i: set.at.length, piece: rest }); else rest.delete();
  return out;
}
/** The solid with every changed set of sections applied, in order. */
function slicedSolid(solid: Manifold, sets: SliceSet[]): Manifold {
  let m = solid;
  for (const set of sets) {
    if (!setChanged(set)) continue;
    const mats = setMatrices(m, set), moved: Manifold[] = [];
    for (const { i, piece } of piecesOf(m, set)) { if (mats[i]) moved.push(piece.transform(mats[i] as Mat4)); piece.delete(); }
    const next = moved.length === 0 ? wasm!.Manifold.cube([0, 0, 0]) : moved.length === 1 ? moved[0] : wasm!.Manifold.union(moved);
    if (moved.length > 1) moved.forEach((x) => x.delete());
    if (m !== solid) m.delete();
    m = next;
  }
  return m;
}
const sliceKey = (part: Part) => (anyChanged(part.slices) ? JSON.stringify(part.slices!.filter(setChanged).map((s) => [s.dir, s.across, s.at, s.sections, s.keep ?? null])) : '');
/** Is the part's solid more than its plain shape: warped, or with changed sections in some direction? */
export const isReshaped = (part: Part) => !!part.warps?.some((w) => Math.hypot(...w.move) > 0) || anyChanged(part.slices);

/** The part's own solid before cuts: its shape, its sections in any direction changed (core/sectionsAny.ts), then
 *  warped if it has warps (core/warp.ts). Cached. */
const warpCache = new Map<string, Manifold>();
const sliceCache = new Map<string, Manifold>();
/** The shape with its changed sections, before warps. */
export function slicedShapeSolid(part: Part): Manifold {
  const base = shapeSolid(part.shape, part.shell), sk = sliceKey(part);
  if (!sk) return base;
  const key = JSON.stringify([shapeKey(part.shape, part.shell), sk]);
  let m = sliceCache.get(key);
  if (m) return m;
  m = slicedSolid(base, part.slices!);
  sliceCache.set(key, m);
  if (sliceCache.size > 100) { const [k0, m0] = sliceCache.entries().next().value!; m0.delete(); sliceCache.delete(k0); }
  return m;
}
/** A surface-only warp moves corners whose surface faces within ~70° of the picked surface's normal. */
const FACING_COS = 0.34;
export function partSolid(part: Part): Manifold {
  const base = slicedShapeSolid(part);
  const warps = part.warps?.filter((w) => Math.hypot(...w.move) > 0);
  if (!warps?.length) return base;
  const key = JSON.stringify([shapeKey(part.shape, part.shell), sliceKey(part), warps.map((w) => [w.at, w.normal, w.move, w.radius, w.curve, w.through])]);
  let m = warpCache.get(key);
  if (m) return m;
  const bb = base.boundingBox() as { min: Vec3; max: Vec3 };
  const size = Math.hypot(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]);
  const L = warpEdgeLength(warps, size);
  const fine = L ? base.refineToLength(L) : base;
  // each corner moves by the warps that reach it; a surface-only warp reaches only the surface that faces
  // the way the picked surface does (otherwise a thin block's underside would rise with its top)
  const mesh = fine.getMesh(), np = mesh.numProp, P = mesh.vertProperties, T = mesh.triVerts;
  const nV = P.length / np, vn = new Float64Array(nV * 3);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * np, b = T[t + 1] * np, c = T[t + 2] * np;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;   // area-weighted
    for (const i of [T[t], T[t + 1], T[t + 2]]) { vn[3 * i] += nx; vn[3 * i + 1] += ny; vn[3 * i + 2] += nz; }
  }
  const out = new Float32Array(P.length);
  out.set(P);
  for (let i = 0; i < nV; i++) {
    const p0: Vec3 = [P[i * np], P[i * np + 1], P[i * np + 2]];
    const nl = Math.hypot(vn[3 * i], vn[3 * i + 1], vn[3 * i + 2]) || 1;
    const reach = warps.filter((w) => w.through || (vn[3 * i] * w.normal[0] + vn[3 * i + 1] * w.normal[1] + vn[3 * i + 2] * w.normal[2]) / nl > FACING_COS);
    if (!reach.length) continue;
    const q = warpPoint(reach, p0);
    out[i * np] = q[0]; out[i * np + 1] = q[1]; out[i * np + 2] = q[2];
  }
  m = new wasm!.Manifold(new wasm!.Mesh({ numProp: np, vertProperties: out, triVerts: T, mergeFromVert: mesh.mergeFromVert, mergeToVert: mesh.mergeToVert }));
  if (fine !== base) fine.delete();
  warpCache.set(key, m);
  if (warpCache.size > 100) { const [k0, m0] = warpCache.entries().next().value!; m0.delete(); warpCache.delete(k0); }
  return m;
}
const warpKey = (part: Part) => (part.warps?.length || anyChanged(part.slices) ? JSON.stringify([part.warps?.map((w) => [w.at, w.normal, w.move, w.radius, w.curve, w.through]) ?? [], sliceKey(part)]) : '');

/** Column-major 4×4 for manifold from a row-major rotation + translation (mm). */
const mat4 = (R: Mat3, t: Vec3): Mat4 => [R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, t[0], t[1], t[2], 1];

/** Pose of `cut` in `target`'s local frame (mm). */
export function relativePose(p: Project, targetId: string, cutId: string): { R: Mat3; t: Vec3 } {
  const A = worldTransform(p.nodes, targetId), B = worldTransform(p.nodes, cutId);
  const At = m3.transpose(A.R);
  const d: Vec3 = [B.t[0] - A.t[0], B.t[1] - A.t[1], B.t[2] - A.t[2]];
  return { R: m3.mul(At, B.R), t: m3.mulVec(At, d) };
}

// ─── Mass properties of a closed triangle mesh ─────────────────────────────

/**
 * Volume, centroid and ∫ r rᵀ dV of a closed, outward-facing triangle mesh (positions in mm → SI out).
 * Sum of signed tetrahedra from the origin; exact for the polyhedron.
 */
export function meshGeomProps(vert: ArrayLike<number>, stride: number, tri: ArrayLike<number>): GeomProps {
  let V = 0;
  const c = [0, 0, 0];
  const S = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const s = 1e-3;
  for (let t = 0; t < tri.length; t += 3) {
    const a = [vert[tri[t] * stride] * s, vert[tri[t] * stride + 1] * s, vert[tri[t] * stride + 2] * s];
    const b = [vert[tri[t + 1] * stride] * s, vert[tri[t + 1] * stride + 1] * s, vert[tri[t + 1] * stride + 2] * s];
    const d = [vert[tri[t + 2] * stride] * s, vert[tri[t + 2] * stride + 1] * s, vert[tri[t + 2] * stride + 2] * s];
    const det = a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0]);
    V += det / 6;
    const sum = [a[0] + b[0] + d[0], a[1] + b[1] + d[1], a[2] + b[2] + d[2]];
    for (let i = 0; i < 3; i++) c[i] += (det * sum[i]) / 24;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
      S[i * 3 + j] += (det / 120) * (a[i] * a[j] + b[i] * b[j] + d[i] * d[j] + sum[i] * sum[j]);
  }
  if (Math.abs(V) < 1e-18) return { volume: 0, centroid: [0, 0, 0], second: m3.zero() };
  return { volume: V, centroid: [c[0] / V, c[1] / V, c[2] / V], second: S as Mat3 };
}

const manifoldProps = (m: Manifold): GeomProps => {
  const mesh = m.getMesh();
  return meshGeomProps(mesh.vertProperties, mesh.numProp, mesh.triVerts);
};

// ─── The cut result of one part ────────────────────────────────────────────

export interface CutResult {
  key: string;
  /** what is left of the part, local frame, mm */
  solid: Manifold;
  /** the material that was removed (part ∩ cuts), SI, local frame — subtract from the exact shape */
  removed: GeomProps;
  /** the cuts, placed in the part's frame (mm), with their shapes — for collider splitting */
  cuts: { part: Part; solid: Manifold; R: Mat3; t: Vec3 }[];
  /** a warped part: volume, centroid and second moment of the whole final solid (SI, local frame) —
   *  used instead of exact shape − removed, since the warp changed the shape itself */
  own?: GeomProps;
}

const resultCache = new Map<string, CutResult>();

/** The part after its cuts, or null when nothing cuts it (or the kernel isn't loaded yet). */
export function cutResult(p: Project, part: Part): CutResult | null {
  if (!wasm || isCut(part)) return null;
  const cuts = cutsInto(p, part.id);
  const wk = warpKey(part);
  const holes = part.holes ?? [];
  if (!cuts.length && !holes.length && !wk) return null;   // (wk also covers changed sections in any direction)
  const poses = [
    ...cuts.map((c) => ({ part: c, ...relativePose(p, part.id, c.id) })),
    ...holes.map((h) => ({ part: holeAsPart(part, h), R: rotationFromEulerDeg(h.rotation), t: h.position })),
  ];
  const key = JSON.stringify([shapeKey(part.shape, part.shell), wk, poses.map((c) => [shapeKey(c.part.shape, c.part.shell), warpKey(c.part), c.R.map((v) => +v.toFixed(9)), c.t.map((v) => +v.toFixed(6))])]);
  const hit = resultCache.get(key);
  if (hit) return hit;
  const base = partSolid(part);
  let result: CutResult;
  if (!poses.length) {
    const solid = base.translate([0, 0, 0]);
    result = { key, solid, removed: { volume: 0, centroid: [0, 0, 0], second: m3.zero() }, cuts: [], own: manifoldProps(solid) };
  } else {
    const placed = poses.map((c) => ({ ...c, solid: partSolid(c.part).transform(mat4(c.R, c.t)) }));
    const union = placed.length === 1 ? placed[0].solid : wasm.Manifold.union(placed.map((c) => c.solid));
    const removedSolid = base.intersect(union);
    const solid = base.subtract(union);
    result = { key, solid, removed: manifoldProps(removedSolid), cuts: placed, own: wk ? manifoldProps(solid) : undefined };
    removedSolid.delete();
  }
  resultCache.set(key, result);
  if (resultCache.size > 200) {
    const [k0, r0] = resultCache.entries().next().value!;
    r0.solid.delete();
    resultCache.delete(k0);
  }
  return result;
}

/**
 * What one cut takes away from one part, on its own (overlaps with other cuts ignored): volume m³.
 * Shown as "−0.6 g" next to the cut, so it is clear that empty space removes mass.
 */
export function removedByCut(p: Project, cutId: string, targetId: string, cuts?: string[]): number {
  const tool = p.nodes[cutId], target = p.nodes[targetId];
  if (tool?.type !== 'part' || target?.type !== 'part') return 0;
  const bare: Part = { ...target, holes: undefined };
  const nodes: Project['nodes'] = { [targetId]: bare, [cutId]: { ...tool, cutFrom: cuts ?? tool.cutFrom } };
  // only these two and the groups they sit in
  for (const n of [tool, target]) for (let g = n.parentId; g && p.nodes[g]; g = p.nodes[g].parentId) nodes[g] = p.nodes[g];
  return cutResult({ ...p, nodes }, bare)?.removed.volume ?? 0;
}

/** What one applied hole takes away from its part, on its own, m³. */
export function removedByHole(p: Project, partId: string, holeId: string): number {
  const n = p.nodes[partId];
  if (n?.type !== 'part') return 0;
  const alone: Part = { ...n, holes: n.holes?.filter((h) => h.id === holeId) };
  return cutResult({ ...p, nodes: { [partId]: alone } }, alone)?.removed.volume ?? 0;
}

/** Mass (kg) a cut removes from all the parts it cuts. */
export function massRemovedBy(p: Project, cutId: string, density: (partId: string) => number): number {
  const c = p.nodes[cutId];
  if (c?.type !== 'part' || !c.cutFrom) return 0;
  return c.cutFrom.reduce((s, t) => s + removedByCut(p, cutId, t) * density(t), 0);
}

/** The middle (world mm) of the space two parts share, after their cuts; null when their solids don't overlap. */
export function overlapCentre(p: Project, a: string, b: string): Vec3 | null {
  const A = p.nodes[a], B = p.nodes[b];
  if (!wasm || !isMatter(A) || !isMatter(B)) return null;
  const solid = (n: Part) => cutResult(p, n)?.solid ?? partSolid(n);
  const { R, t } = relativePose(p, a, b);
  const placed = solid(B).transform(mat4(R, t)), common = solid(A).intersect(placed);
  let out: Vec3 | null = null;
  if (!common.isEmpty() && common.volume() > 1e-6) {
    const c = manifoldProps(common).centroid.map((x) => x * 1000) as Vec3, W = worldTransform(p.nodes, a), r = m3.mulVec(W.R, c);
    out = [r[0] + W.t[0], r[1] + W.t[1], r[2] + W.t[2]];
  }
  placed.delete(); common.delete();
  return out;
}

/** Triangle mesh of a cut part (local mm): positions + indices. */
export function cutMesh(r: CutResult): { positions: Float32Array; indices: Uint32Array } {
  const mesh = r.solid.getMesh();
  const n = mesh.vertProperties.length / mesh.numProp;
  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = mesh.vertProperties[i * mesh.numProp + k];
  return { positions, indices: mesh.triVerts };
}

// ─── Colliders: convex pieces that keep holes open ─────────────────────────

/**
 * Planes that split the space around a cut into cells where "cell minus cut" is (nearly) convex.
 * In the cut's own frame: returns [normal, offset] with plane n·x = offset.
 *  • box: its six face planes → every cell outside the box is untouched and convex: exact.
 *  • round shapes (cylinder, cone, capsule, sphere, torus): planes through the cut's axis (local Y)
 *    every 360/WEDGES degrees, plus planes across the axis. Each wedge piece has the hole's curved
 *    wall only as a thin arc; its convex hull bridges that arc with a straight chord that intrudes
 *    r·(1 − cos(π/WEDGES)) ≈ 0.014 mm into a 6 mm hole — far below contact accuracy (1 mm).
 *  • N-sided columns: planes through each corner → one flat face per wedge: exact.
 *  • profile: slices across its outline's length (X).
 */
const WEDGES = 32;
function cutPlanes(c: Part): [Vec3, number][] {
  const s = c.shape;
  const out: [Vec3, number][] = [];
  const radial = (n: number, offset: number) => {
    for (let k = 0; k < n / 2; k++) { const a = (2 * Math.PI * k) / n + offset; out.push([[Math.cos(a), 0, -Math.sin(a)], 0]); }
  };
  const across = (ys: number[]) => ys.forEach((y) => out.push([[0, 1, 0], y]));
  switch (s.kind) {
    case 'box':
      out.push([[1, 0, 0], s.width / 2], [[1, 0, 0], -s.width / 2], [[0, 1, 0], s.height / 2], [[0, 1, 0], -s.height / 2], [[0, 0, 1], s.depth / 2], [[0, 0, 1], -s.depth / 2]);
      break;
    case 'cylinder':
    case 'turned':
    case 'cone': {
      const n = sidesOf(s.sides);
      // lathe corners sit at angle 2πi/n measured from +Z toward +X; a plane through corner i has normal (cos a, 0, −sin a)
      if (n && n % 2 === 0) radial(2 * n, 0); else if (n) { for (let i = 0; i < n; i++) { const a = (2 * Math.PI * i) / n; out.push([[Math.cos(a), 0, -Math.sin(a)], 0]); } }
      else radial(WEDGES, Math.PI / WEDGES);
      across(s.kind === 'turned' ? Array.from({ length: s.sections.length + 1 }, (_, i) => lineY(s, i)) : [-s.length / 2, s.length / 2]);
      break;
    }
    case 'stacked': out.push(...stackedPlanes(s)); break;
    case 'capsule': {
      radial(WEDGES, Math.PI / WEDGES);
      const h = Math.max(0, s.length / 2 - s.radius);
      across([-h, h, ...[0.4, 0.7, 0.9].flatMap((f) => [h + f * s.radius, -h - f * s.radius])]);
      break;
    }
    case 'sphere':
      radial(WEDGES, Math.PI / WEDGES);
      across([-0.9, -0.7, -0.4, 0, 0.4, 0.7, 0.9].map((f) => f * s.radius));
      break;
    case 'torus':
      radial(WEDGES, Math.PI / WEDGES);
      across([-0.7, 0, 0.7].map((f) => f * s.tube));
      break;
    case 'profile': {
      const xs = profileSection(s).map((q) => q[0]), x0 = Math.min(...xs), c = sectionStats(s).chord;
      for (let i = 1; i < 12; i++) out.push([[1, 0, 0], x0 + (i / 12) * c]);
      for (const f of [-0.25, 0, 0.25]) out.push([[0, 1, 0], f * c * 0.3]);
      break;
    }
  }
  return out;
}

const overlaps = (a: { min: Vec3; max: Vec3 }, b: { min: Vec3; max: Vec3 }) =>
  a.min[0] < b.max[0] && b.min[0] < a.max[0] && a.min[1] < b.max[1] && b.min[1] < a.max[1] && a.min[2] < b.max[2] && b.min[2] < a.max[2];

const vertsOf = (m: Manifold): number[][] => {
  const mesh = m.getMesh();
  const out: number[][] = [];
  for (let i = 0; i < mesh.vertProperties.length; i += mesh.numProp) out.push([mesh.vertProperties[i], mesh.vertProperties[i + 1], mesh.vertProperties[i + 2]]);
  return out;
};

/**
 * Convex collider pieces (local mm point clouds) of a part with cuts. Starts from the part's normal
 * convex pieces; every piece a cut touches is split by that cut's planes, the cut is subtracted, and
 * each remaining lump becomes its own convex hull. Pieces a cut doesn't reach stay as they are.
 */
const pieceCache = new Map<string, number[][][]>();
/**
 * Convex pieces of a warped solid: split it on a grid of planes (cells about a sixth of its size, at most
 * 6 per direction, none across a direction thinner than a cell) and wrap each lump in its convex hull. A
 * dent narrower than a cell is bridged by its piece's hull — the collider is then up to that much fuller
 * than the shape (the drawing, mass and air use the exact warped shape).
 */
function warpPieces(solid: Manifold): Manifold[] {
  const M = wasm!.Manifold;
  const bb = solid.boundingBox() as { min: Vec3; max: Vec3 };
  const ext = [0, 1, 2].map((k) => bb.max[k] - bb.min[k]);
  const cell = Math.max(...ext) / 6;
  let cells: Manifold[] = [solid.translate([0, 0, 0])];
  for (let k = 0; k < 3; k++) {
    const n = Math.min(6, Math.floor(ext[k] / cell));
    for (let i = 1; i < n; i++) {
      const nrm: Vec3 = [0, 0, 0]; nrm[k] = 1;
      const d = bb.min[k] + (i * ext[k]) / n;
      const next: Manifold[] = [];
      for (const c of cells) {
        const [a, b] = c.splitByPlane(nrm, d);
        c.delete();
        for (const x of [a, b]) if (!x.isEmpty() && x.volume() > 1e-6) next.push(x); else x.delete();
      }
      cells = next;
    }
  }
  const out: Manifold[] = [];
  for (const c of cells) { for (const lump of c.decompose()) { if (lump.volume() > 1e-4) out.push(M.hull([lump])); lump.delete(); } c.delete(); }
  return out;
}

/** The shape's convex pieces with its changed sections applied: each piece split at the lines and moved with its
 *  section. A stretch keeps a convex piece convex, so this is exact (no extra bridging). */
function slicedHulls(part: Part, pieces: Manifold[]): Manifold[] {
  if (!anyChanged(part.slices)) return pieces;
  let solid = shapeSolid(part.shape, part.shell), owned = false;
  for (const set of part.slices!) {
    if (!setChanged(set)) continue;
    const mats = setMatrices(solid, set), next: Manifold[] = [];
    for (const p of pieces) {
      for (const { i, piece } of piecesOf(p, set)) {
        if (mats[i] && piece.volume() > 1e-6) next.push(piece.transform(mats[i] as Mat4).hull());
        piece.delete();
      }
      p.delete();
    }
    pieces = next;
    const s2 = slicedSolid(solid, [set]);
    if (owned) solid.delete();
    solid = s2; owned = true;
  }
  if (owned) solid.delete();
  return pieces;
}

export function cutPieces(p: Project, part: Part, hulls: number[][][]): number[][][] | null {
  const r = cutResult(p, part);
  if (!r || !wasm) return r == null && sectionWalls(part) ? hulls : null;
  const cached = pieceCache.get(r.key);
  if (cached) return cached;
  const M = wasm.Manifold;
  let pieces: Manifold[] = part.warps?.some((w) => Math.hypot(...w.move) > 0) ? warpPieces(partSolid(part)) : slicedHulls(part, hulls.map((h) => M.hull(h as Vec3[])));
  for (const c of r.cuts) {
    const cb = c.solid.boundingBox() as { min: Vec3; max: Vec3 };
    const planes = cutPlanes(c.part).map(([n, d]): [Vec3, number] => {
      const nw = m3.mulVec(c.R, n);
      return [nw, d + nw[0] * c.t[0] + nw[1] * c.t[1] + nw[2] * c.t[2]];
    });
    const next: Manifold[] = [];
    for (const piece of pieces) {
      if (!overlaps(piece.boundingBox() as { min: Vec3; max: Vec3 }, cb)) { next.push(piece); continue; }
      const touched = piece.intersect(c.solid);
      const hit = touched.volume() > 1e-6;
      touched.delete();
      if (!hit) { next.push(piece); continue; }
      let cells = [piece];
      for (const [n, d] of planes) {
        const split: Manifold[] = [];
        for (const cell of cells) {
          const [a, b] = cell.splitByPlane(n, d);
          for (const x of [a, b]) if (!x.isEmpty() && x.volume() > 1e-6) split.push(x); else x.delete();
        }
        cells = split;
      }
      for (const cell of cells) {
        const left = cell.subtract(c.solid);
        for (const lump of left.decompose()) if (lump.volume() > 1e-4) next.push(M.hull([lump]));
      }
    }
    pieces = next;
  }
  const out = pieces.map(vertsOf).filter((v) => v.length >= 4);
  pieces.forEach((m) => m.delete());
  pieceCache.set(r.key, out);
  if (pieceCache.size > 200) pieceCache.delete(pieceCache.keys().next().value!);
  return out;
}

/**
 * The outer skin of several parts that move as one (fused, glued, bolted): the boolean union of their
 * solids, each after its own cuts, placed by `pose` (column-major 4×4, local mm → frame mm). Faces buried
 * where parts meet disappear, and the skin is one closed surface — what air actually meets.
 * Returns triangles (9 numbers each, frame mm), or null if the geometry kernel isn't loaded.
 */
export function unionSkin(p: Project, parts: Part[], pose: (part: Part) => number[]): Float64Array | null {
  if (!wasm || parts.length === 0) return null;
  const made: Manifold[] = [];
  try {
    for (const part of parts) {
      const own = cutResult(p, part)?.solid ?? partSolid(part);
      made.push(own.transform(pose(part) as Mat4));
    }
    const all = made.length === 1 ? made[0] : wasm.Manifold.union(made);
    const mesh = all.getMesh();
    const np = mesh.numProp, tri = mesh.triVerts, vp = mesh.vertProperties;
    const out = new Float64Array(tri.length * 3);
    for (let i = 0; i < tri.length; i++) for (let k = 0; k < 3; k++) out[3 * i + k] = vp[tri[i] * np + k];
    if (all !== made[0]) all.delete();
    return out;
  } finally {
    for (const m of made) m.delete();
  }
}

// ─── Lines in any direction: outlines and sizes (core/sectionsAny.ts) ─────────

/** Where a flat cut square to `dir` at `x` (mm along it) meets the part as it really is (after its sections, warps and
 *  cuts): closed loops of points, part frame. `across` and dir × across span the cut. Empty where it misses. */
export function outlineAcross(p: Project, part: Part, dir: Vec3, across: Vec3, x: number): Vec3[][] {
  if (!wasm) return [];
  const solid = cutResult(p, part)?.solid ?? partSolid(part), side: Vec3 = [dir[1] * across[2] - dir[2] * across[1], dir[2] * across[0] - dir[0] * across[2], dir[0] * across[1] - dir[1] * across[0]];
  // turn it so that dir is up (z): rows across, side, dir (a proper turn: across × side = dir)
  const turned = solid.transform(mat4([...across, ...side, ...dir] as Mat3, [0, 0, 0]));
  const cs = turned.slice(x), loops = cs.toPolygons();
  turned.delete(); cs.delete();
  return loops.map((loop) => { const pts = loop.map(([a, b]) => [0, 1, 2].map((k) => a * across[k] + b * side[k] + x * dir[k]) as Vec3); return pts.length ? [...pts, pts[0]] : pts; });
}
/** Where the part's solid begins and ends along `dir` (part frame, mm, as it really is). */
export function extentAlong(p: Project, part: Part, dir: Vec3): [number, number] {
  if (!wasm) return [0, 0];
  const solid = cutResult(p, part)?.solid ?? partSolid(part), mesh = solid.getMesh(), P = mesh.vertProperties, np = mesh.numProp;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < P.length; i += np) { const d = P[i] * dir[0] + P[i + 1] * dir[1] + P[i + 2] * dir[2]; lo = Math.min(lo, d); hi = Math.max(hi, d); }
  return lo <= hi ? [lo, hi] : [0, 0];
}
/** Each section's size as it was (before this set's changes): its length along the set's direction and its size
 *  across, both ways (mm). Gone or empty sections read 0. */
export function sectionSizes(part: Part, setIndex: number): { len: number; u: number; v: number }[] {
  const sets = part.slices ?? [], set = sets[setIndex];
  if (!wasm || !set) return [];
  const before = slicedSolid(shapeSolid(part.shape, part.shell), sets.slice(0, setIndex));
  const F = setFrame(set), rotated = before.transform(mat4(F, [0, 0, 0])), out: { len: number; u: number; v: number }[] = [];
  for (let i = 0; i < set.sections.length; i++) {
    let piece = rotated;
    if (i > 0) piece = piece.trimByPlane([1, 0, 0], set.at[i - 1]);
    if (i < set.sections.length - 1) { const q = piece.trimByPlane([-1, 0, 0], -set.at[i]); if (piece !== rotated) piece.delete(); piece = q; }
    const bb = piece.boundingBox() as { min: Vec3; max: Vec3 };
    out.push(piece.isEmpty() ? { len: 0, u: 0, v: 0 } : { len: bb.max[0] - bb.min[0], u: bb.max[1] - bb.min[1], v: bb.max[2] - bb.min[2] });
    if (piece !== rotated) piece.delete();
  }
  rotated.delete();
  if (before !== shapeSolid(part.shape, part.shell)) before.delete();
  return out;
}
