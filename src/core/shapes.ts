// Shape definitions + exact (closed-form) geometric properties.
// All shape dimensions are in millimetres (CAD convention); the physics
// functions return SI (m³, m, m⁵) so mass math stays in SI.

import type { Vec3, Mat3 } from './math';
import { m3 } from './math';
import { bands, turnedLength, turnedRadius, type TurnedShape } from './turned';

import { acrossAxes, cavity, outerSlabs, slabProps, type StackedShape } from './stacked';

export type { TurnedShape } from './turned';
export type { StackedShape } from './stacked';

export type ShapeKind = 'box' | 'cylinder' | 'cone' | 'sphere' | 'torus' | 'capsule' | 'profile' | 'turned' | 'stacked';

/** Number of flat sides for columns / pyramids. 0 (or undefined) = perfectly round. */
export const MAX_SIDES = 64;
export const sidesOf = (n: number | undefined) => (n && n >= 3 ? Math.min(Math.round(n), MAX_SIDES) : 0);

export interface BoxShape { kind: 'box'; width: number; height: number; depth: number; /** edge fillet radius */ fillet: number }
/** Axis along local Y. With `sides` ≥ 3 it is a regular prism (column); radius is to the corners. */
export interface CylinderShape { kind: 'cylinder'; radius: number; length: number; sides?: number }
/** Frustum along local Y: radiusBottom at -Y, radiusTop at +Y. With `sides` ≥ 3 it is a pyramid frustum. */
export interface ConeShape { kind: 'cone'; radiusBottom: number; radiusTop: number; length: number; sides?: number }
export interface SphereShape { kind: 'sphere'; radius: number }
/** Ring lying in the XZ plane, axis along local Y. radius = ring centre-line radius, tube = tube radius. */
export interface TorusShape { kind: 'torus'; radius: number; tube: number }
/** Pill along local Y; length is tip to tip. */
export interface CapsuleShape { kind: 'capsule'; radius: number; length: number }
/**
 * Any closed outline (a cross-section, drawn in the local XY plane, mm) stretched along local Z by `length`.
 * An airfoil, an I-beam, a rail, a fin — the app doesn't know which: only the outline and length matter.
 * The outline is a list of points, or comes from a generator formula: NACA 4-digit (chord along X, the
 * quarter-chord point at the origin) is one generator.
 */
export interface ProfileShape { kind: 'profile'; length: number; outline: ProfileOutline }
export type ProfileOutline =
  | { from: 'points'; points: [number, number][] }
  | { from: 'naca'; code: string; chord: number };

export type Shape = BoxShape | CylinderShape | ConeShape | SphereShape | TorusShape | CapsuleShape | ProfileShape | TurnedShape | StackedShape;

export interface Shell {
  hollow: boolean;
  /** wall thickness, mm */
  wall: number;
  /** cylinders/cones only: no end caps (a tube) */
  openEnds: boolean;
}

/** Geometric properties per unit density. */
export interface GeomProps {
  /** m³ */
  volume: number;
  /** m, local frame */
  centroid: Vec3;
  /** ∫ r rᵀ dV about the LOCAL ORIGIN, m⁵ */
  second: Mat3;
}

const MM = 1e-3;

export const defaultShape = (kind: ShapeKind): Shape => {
  switch (kind) {
    case 'box': return { kind, width: 100, height: 50, depth: 80, fillet: 0 };
    case 'cylinder': return { kind, radius: 25, length: 200 };
    case 'cone': return { kind, radiusBottom: 40, radiusTop: 10, length: 120 };
    case 'sphere': return { kind, radius: 40 };
    case 'torus': return { kind, radius: 60, tube: 12 };
    case 'capsule': return { kind, radius: 20, length: 140 };
    case 'stacked': return { kind, axis: 1, sections: [{ length: 15, bottom: { w: 80, d: 60, u: 0, v: 0 }, top: { w: 80, d: 60, u: 0, v: 0 } }, { length: 60, bottom: { w: 30, d: 30, u: 0, v: 0 }, top: { w: 30, d: 30, u: 0, v: 0 } }] };
    case 'turned': return { kind, sections: [{ length: 30, bottom: 45, top: 25 }, { length: 120, bottom: 25, top: 25 }] };
    case 'profile': return { kind, length: 800, outline: { from: 'naca', code: '2412', chord: 200 } };
  }
};

// ─── Solid primitives (inputs in metres) ───────────────────────────────────

/** ∫x² dV for an axis-aligned box a×b×c (along x,y,z) centered at origin with all edges rounded by r. */
function roundedBoxSx(a: number, b: number, c: number, r: number): number {
  const ap = a - 2 * r, bp = b - 2 * r, cp = c - 2 * r;
  const ha = ap / 2;
  const qA = (Math.PI * r * r) / 4; // quarter-disc area
  const V8 = (Math.PI * r ** 3) / 6; // eighth-sphere volume
  let s = 0;
  s += (bp * cp * ap ** 3) / 12; // core
  s += (2 * bp * cp * ((ha + r) ** 3 - ha ** 3)) / 3; // x-slabs
  s += (2 * r * cp * ap ** 3) / 12; // y-slabs
  s += (2 * r * bp * ap ** 3) / 12; // z-slabs
  s += (4 * qA * ap ** 3) / 12; // 4 edges running along x
  const edgeQ = ha * ha * qA + (2 * ha * r ** 3) / 3 + (Math.PI * r ** 4) / 16;
  s += 4 * bp * edgeQ; // edges along y
  s += 4 * cp * edgeQ; // edges along z
  s += 8 * (ha * ha * V8 + (2 * ha * Math.PI * r ** 4) / 16 + (Math.PI * r ** 5) / 30); // corners
  return s;
}

export function roundedBoxProps(a: number, b: number, c: number, r: number): GeomProps {
  r = Math.max(0, Math.min(r, a / 2, b / 2, c / 2));
  const ap = a - 2 * r, bp = b - 2 * r, cp = c - 2 * r;
  const volume =
    ap * bp * cp + 2 * r * (ap * bp + bp * cp + ap * cp) + Math.PI * r * r * (ap + bp + cp) + (4 / 3) * Math.PI * r ** 3;
  return {
    volume,
    centroid: [0, 0, 0],
    second: m3.diag(roundedBoxSx(a, b, c, r), roundedBoxSx(b, a, c, r), roundedBoxSx(c, a, b, r)),
  };
}

// 5-point Gauss–Legendre: exact for polynomials up to degree 9.
const GL_X = [0, -0.5384693101056831, 0.5384693101056831, -0.906179845938664, 0.906179845938664];
const GL_W = [0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908];

/** Area and in-plane second moment factors of a cross-section with circumradius 1:
 *  A = a·r², ∫x² dA = ∫z² dA = b·r⁴. Circle for sides = 0, regular polygon otherwise
 *  (regular polygons with ≥ 3 sides have an isotropic second moment). */
export function sectionFactors(sides: number): { a: number; b: number } {
  if (!sides) return { a: Math.PI, b: Math.PI / 4 };
  const poly: [number, number][] = [];
  for (let k = 0; k < sides; k++) { const t = (2 * Math.PI * k) / sides; poly.push([Math.cos(t), Math.sin(t)]); }
  let A = 0, Ixx = 0, Iyy = 0;
  for (let i = 0; i < sides; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % sides];
    const c = x0 * y1 - x1 * y0;
    A += c / 2;
    Ixx += ((x0 * x0 + x0 * x1 + x1 * x1) * c) / 12;
    Iyy += ((y0 * y0 + y0 * y1 + y1 * y1) * c) / 12;
  }
  return { a: A, b: (Ixx + Iyy) / 2 };
}

/** Wall offset → change in circumradius for a regular polygon (faces move by t). */
export const insetRadius = (r: number, t: number, sides: number) => r - (sides ? t / Math.cos(Math.PI / sides) : t);

/** Solid along Y whose cross-section (circle or regular polygon) scales linearly from r0 at y0 to r1 at y1. */
export function frustumProps(r0: number, r1: number, y0: number, y1: number, sides = 0): GeomProps {
  const { a: fa, b: fb } = sectionFactors(sides);
  const h = y1 - y0;
  if (h <= 0 || (r0 <= 0 && r1 <= 0)) return { volume: 0, centroid: [0, 0, 0], second: m3.zero() };
  let V = 0, My = 0, Syy = 0, Sxx = 0;
  for (let i = 0; i < 5; i++) {
    const t = (GL_X[i] + 1) / 2; // 0..1
    const w = (GL_W[i] * h) / 2;
    const y = y0 + t * h;
    const r = r0 + (r1 - r0) * t;
    const area = fa * r * r;
    V += w * area;
    My += w * area * y;
    Syy += w * area * y * y;
    Sxx += w * fb * r ** 4;
  }
  return { volume: V, centroid: [0, My / V, 0], second: m3.diag(Sxx, Syy, Sxx) };
}

/** Torus around Y: ring radius R, tube radius r. */
export function torusProps(R: number, r: number): GeomProps {
  if (r <= 0) return { volume: 0, centroid: [0, 0, 0], second: m3.zero() };
  const V = 2 * Math.PI * Math.PI * R * r * r;
  const sxz = V * (R * R / 2 + (3 * r * r) / 8);
  return { volume: V, centroid: [0, 0, 0], second: m3.diag(sxz, (V * r * r) / 4, sxz) };
}

/** Capsule along Y = a box fully rounded on its two short axes. */
export const capsuleProps = (r: number, L: number): GeomProps => roundedBoxProps(2 * r, Math.max(L, 2 * r), 2 * r, r);

export function sphereProps(R: number): GeomProps {
  const V = (4 / 3) * Math.PI * R ** 3;
  const s = (4 * Math.PI * R ** 5) / 15;
  return { volume: V, centroid: [0, 0, 0], second: m3.diag(s, s, s) };
}

// ─── Airfoils ──────────────────────────────────────────────────────────────

/** NACA 4-digit airfoil as a closed CCW polygon, unit chord, LE at x=0. */
export function nacaPolygon(code: string, n = 60): [number, number][] {
  const digits = code.replace(/\D/g, '').padStart(4, '0').slice(-4);
  const m = Number(digits[0]) / 100;
  const p = Number(digits[1]) / 10;
  const t = Number(digits.slice(2)) / 100 || 0.12;
  const upper: [number, number][] = [];
  const lower: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const x = (1 - Math.cos((i / n) * Math.PI)) / 2; // cosine spacing
    // closed trailing edge coefficient (-0.1036)
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    let yc = 0, dyc = 0;
    if (m > 0 && p > 0) {
      if (x < p) { yc = (m / (p * p)) * (2 * p * x - x * x); dyc = ((2 * m) / (p * p)) * (p - x); }
      else { yc = (m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x); dyc = ((2 * m) / (1 - p) ** 2) * (p - x); }
    }
    const th = Math.atan(dyc);
    upper.push([x - yt * Math.sin(th), yc + yt * Math.cos(th)]);
    lower.push([x + yt * Math.sin(th), yc - yt * Math.cos(th)]);
  }
  // CCW: trailing edge → lower surface → leading edge → upper surface → trailing edge
  const poly: [number, number][] = [...lower.reverse(), ...upper.slice(1, -1)];
  return poly;
}

/** The profile's outline in its local frame (mm), counter-clockwise. */
export function profileSection(s: ProfileShape): [number, number][] {
  const o = s.outline;
  if (o.from === 'naca') return nacaPolygon(o.code).map(([x, y]) => [(x - 0.25) * o.chord, y * o.chord]);
  const pts = o.points.length >= 3 ? o.points : [[-10, -5], [10, -5], [10, 5], [-10, 5]] as [number, number][];
  // make it counter-clockwise (positive area) whatever order the points were typed in
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; a += x0 * y1 - x1 * y0; }
  return a >= 0 ? pts : [...pts].reverse();
}

/**
 * Plain measurements of any outline, read from its shape (not from a label): chord = its length along X
 * (the direction air flows over it when it points into the wind), thickness and camber as fractions of the
 * chord. Camber = how far the middle line between top and bottom bows up (0 for symmetric shapes).
 */
export function sectionStats(s: ProfileShape): { chord: number; thickness: number; camber: number } {
  if (s.outline.from === 'naca') { const n = nacaParams(s.outline.code); return { chord: s.outline.chord, thickness: n.thickness, camber: n.camber }; }
  const poly = profileSection(s);
  const xs = poly.map((p) => p[0]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), chord = Math.max(1e-6, x1 - x0);
  let tMax = 0, cMax = 0;
  for (let k = 1; k < 20; k++) {
    const x = x0 + (k / 20) * chord;
    const ys: number[] = [];
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
      if ((ax - x) * (bx - x) <= 0 && ax !== bx) ys.push(ay + ((x - ax) / (bx - ax)) * (by - ay));
    }
    if (ys.length < 2) continue;
    const top = Math.max(...ys), bot = Math.min(...ys);
    tMax = Math.max(tMax, top - bot);
    if (Math.abs((top + bot) / 2) > Math.abs(cMax)) cMax = (top + bot) / 2;
  }
  return { chord, thickness: tMax / chord, camber: cMax / chord };
}

/** Solid prism of a polygon (metres) extruded symmetrically along Z by length L. */
export function prismProps(poly: [number, number][], L: number): GeomProps {
  let A = 0, Sx = 0, Sy = 0, Ixx = 0, Iyy = 0, Ixy = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    const c = x0 * y1 - x1 * y0;
    A += c / 2;
    Sx += ((x0 + x1) * c) / 6;
    Sy += ((y0 + y1) * c) / 6;
    Ixx += ((x0 * x0 + x0 * x1 + x1 * x1) * c) / 12; // ∫x² dA
    Iyy += ((y0 * y0 + y0 * y1 + y1 * y1) * c) / 12; // ∫y² dA
    Ixy += ((x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0) * c) / 24;
  }
  const sgn = A < 0 ? -1 : 1;
  A *= sgn; Sx *= sgn; Sy *= sgn; Ixx *= sgn; Iyy *= sgn; Ixy *= sgn;
  const V = A * L;
  const second: Mat3 = [Ixx * L, Ixy * L, 0, Ixy * L, Iyy * L, 0, 0, 0, (A * L ** 3) / 12];
  return { volume: V, centroid: [Sx / A, Sy / A, 0], second };
}

/** Thin-walled skin (no end ribs) around a polygon, thickness t, extruded by L. */
export function skinProps(poly: [number, number][], t: number, L: number): GeomProps {
  let P = 0, Sx = 0, Sy = 0, Ixx = 0, Iyy = 0, Ixy = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    const l = Math.hypot(x1 - x0, y1 - y0);
    P += l;
    Sx += (l * (x0 + x1)) / 2;
    Sy += (l * (y0 + y1)) / 2;
    Ixx += (l * (x0 * x0 + x0 * x1 + x1 * x1)) / 3;
    Iyy += (l * (y0 * y0 + y0 * y1 + y1 * y1)) / 3;
    Ixy += (l * (2 * x0 * y0 + x0 * y1 + x1 * y0 + 2 * x1 * y1)) / 6;
  }
  const k = t * L;
  return {
    volume: P * k,
    centroid: [Sx / P, Sy / P, 0],
    second: [Ixx * k, Ixy * k, 0, Ixy * k, Iyy * k, 0, 0, 0, (P * k * L * L) / 12],
  };
}

// ─── Combining ─────────────────────────────────────────────────────────────

export function subtract(outer: GeomProps, inner: GeomProps): GeomProps {
  const V = outer.volume - inner.volume;
  if (V <= 0) return { volume: 0, centroid: [0, 0, 0], second: m3.zero() };
  const c: Vec3 = [0, 1, 2].map(
    (i) => (outer.centroid[i] * outer.volume - inner.centroid[i] * inner.volume) / V,
  ) as Vec3;
  return { volume: V, centroid: c, second: m3.sub(outer.second, inner.second) };
}

export function add(a: GeomProps, b: GeomProps): GeomProps {
  const V = a.volume + b.volume;
  if (V <= 0) return a;
  return { volume: V, centroid: [0, 1, 2].map((i) => (a.centroid[i] * a.volume + b.centroid[i] * b.volume) / V) as Vec3, second: m3.add(a.second, b.second) };
}

/** Geometric properties of a shape (with optional hollow shell), in SI units. */
export function shapeProps(shape: Shape, shell?: Shell): GeomProps {
  const t = shell?.hollow ? Math.max(0, shell.wall) * MM : 0;
  const hollow = t > 0;
  switch (shape.kind) {
    case 'box': {
      const a = shape.width * MM, b = shape.height * MM, c = shape.depth * MM, r = shape.fillet * MM;
      const outer = roundedBoxProps(a, b, c, r);
      if (!hollow) return outer;
      return subtract(outer, roundedBoxProps(a - 2 * t, b - 2 * t, c - 2 * t, Math.max(0, r - t)));
    }
    case 'cylinder': {
      const n = sidesOf(shape.sides);
      const R = shape.radius * MM, h = shape.length * MM;
      const outer = frustumProps(R, R, -h / 2, h / 2, n);
      if (!hollow) return outer;
      const ih = shell!.openEnds ? h / 2 : h / 2 - t;
      const ri = Math.max(0, insetRadius(R, t, n));
      return subtract(outer, frustumProps(ri, ri, -ih, ih, n));
    }
    case 'cone': {
      const n = sidesOf(shape.sides);
      const r0 = shape.radiusBottom * MM, r1 = shape.radiusTop * MM, h = shape.length * MM;
      const outer = frustumProps(r0, r1, -h / 2, h / 2, n);
      if (!hollow) return outer;
      // Inner surface offset by t horizontally (approximation for slanted walls).
      const ih = shell!.openEnds ? h / 2 : h / 2 - t;
      const slope = (r1 - r0) / h;
      const rAt = (y: number) => insetRadius(r0 + slope * (y + h / 2), t, n);
      return subtract(outer, frustumProps(Math.max(0, rAt(-ih)), Math.max(0, rAt(ih)), -ih, ih, n));
    }
    case 'stacked': {
      const o = slabProps(shape.axis, outerSlabs(shape)), h = slabProps(shape.axis, cavity(shape, shell).flat()), V = o.V - h.V;
      return { volume: V, centroid: V > 0 ? (o.m.map((x, i) => (x - h.m[i]) / V) as Vec3) : [0, 0, 0], second: m3.sub(o.S, h.S) };
    }
    case 'turned': {
      const n = sidesOf(shape.sides);
      let all: GeomProps = { volume: 0, centroid: [0, 0, 0], second: m3.zero() };
      for (const b of bands(shape, shell, (r, w) => insetRadius(r, w, n))) {
        const outer = frustumProps(b.o0 * MM, b.o1 * MM, b.y0 * MM, b.y1 * MM, n);
        all = add(all, b.inner ? subtract(outer, frustumProps(b.inner[0] * MM, b.inner[1] * MM, b.y0 * MM, b.y1 * MM, n)) : outer);
      }
      return all;
    }
    case 'torus': {
      const R = shape.radius * MM, r = Math.min(shape.tube, shape.radius) * MM;
      const outer = torusProps(R, r);
      return hollow ? subtract(outer, torusProps(R, Math.max(0, r - t))) : outer;
    }
    case 'capsule': {
      const r = shape.radius * MM, L = Math.max(shape.length, 2 * shape.radius) * MM;
      const outer = capsuleProps(r, L);
      return hollow && r > t ? subtract(outer, capsuleProps(r - t, L - 2 * t)) : outer;
    }
    case 'sphere': {
      const R = shape.radius * MM;
      const outer = sphereProps(R);
      if (!hollow) return outer;
      return subtract(outer, sphereProps(Math.max(0, R - t)));
    }
    case 'profile': {
      const poly = profileSection(shape).map(([x, y]) => [x * MM, y * MM] as [number, number]);
      const L = shape.length * MM;
      return hollow ? skinProps(poly, t, L) : prismProps(poly, L);
    }
  }
}

/** Outer bounding size (mm) along local x, y, z — used for exploded views and labels. */
export function shapeExtents(shape: Shape): Vec3 {
  switch (shape.kind) {
    case 'box': return [shape.width, shape.height, shape.depth];
    case 'cylinder': return [shape.radius * 2, shape.length, shape.radius * 2];
    case 'cone': { const r = Math.max(shape.radiusBottom, shape.radiusTop); return [r * 2, shape.length, r * 2]; }
    case 'stacked': {
      const b = outerSlabs(shape).flatMap((x) => [x.r0, x.r1]), [a, c] = acrossAxes(shape.axis), out: Vec3 = [0, 0, 0];
      out[shape.axis] = turnedLength(shape); out[a] = Math.max(...b.map((r) => r.u1)) - Math.min(...b.map((r) => r.u0)); out[c] = Math.max(...b.map((r) => r.v1)) - Math.min(...b.map((r) => r.v0));
      return out;
    }
    case 'turned': { const r = turnedRadius(shape); return [r * 2, turnedLength(shape), r * 2]; }
    case 'sphere': return [shape.radius * 2, shape.radius * 2, shape.radius * 2];
    case 'torus': { const o = 2 * (shape.radius + shape.tube); return [o, shape.tube * 2, o]; }
    case 'capsule': return [shape.radius * 2, Math.max(shape.length, 2 * shape.radius), shape.radius * 2];
    case 'profile': { const p = profileSection(shape); const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), shape.length]; }
  }
}

/** Outer (wetted) surface area in mm² — what the air touches. Fillets and facets are approximated. */
export function surfaceArea(shape: Shape): number {
  switch (shape.kind) {
    case 'box': return 2 * (shape.width * shape.height + shape.height * shape.depth + shape.width * shape.depth);
    case 'cylinder': return 2 * Math.PI * shape.radius * shape.length + 2 * Math.PI * shape.radius ** 2;
    case 'cone': {
      const { radiusBottom: a, radiusTop: b, length: L } = shape;
      return Math.PI * (a + b) * Math.hypot(a - b, L) + Math.PI * (a * a + b * b);
    }
    case 'stacked': {
      const b = outerSlabs(shape), area = (r: { u0: number; u1: number; v0: number; v1: number }) => (r.u1 - r.u0) * (r.v1 - r.v0);
      let A = area(b[0].r0) + area(b[b.length - 1].r1);
      b.forEach((x, i) => { const h = x.y1 - x.y0, per = (r: typeof x.r0) => 2 * (r.u1 - r.u0 + r.v1 - r.v0); A += ((per(x.r0) + per(x.r1)) / 2) * h; if (i) A += Math.abs(area(x.r0) - area(b[i - 1].r1)); });
      return A;
    }
    case 'turned': {
      const x = shape.sections;
      let A = Math.PI * (x[0].bottom ** 2 + x[x.length - 1].top ** 2);
      x.forEach((k, i) => { A += Math.PI * (k.bottom + k.top) * Math.hypot(k.bottom - k.top, k.length); if (i) A += Math.PI * Math.abs(k.bottom ** 2 - x[i - 1].top ** 2); });
      return A;
    }
    case 'sphere': return 4 * Math.PI * shape.radius ** 2;
    case 'torus': return 4 * Math.PI ** 2 * shape.radius * shape.tube;
    case 'capsule': return 2 * Math.PI * shape.radius * Math.max(0, shape.length - 2 * shape.radius) + 4 * Math.PI * shape.radius ** 2;
    case 'profile': {
      const poly = profileSection(shape);
      let P = 0;
      for (let i = 0; i < poly.length; i++) { const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length]; P += Math.hypot(x1 - x0, y1 - y0); }
      return P * shape.length;
    }
  }
}

/**
 * Old files had a 'wing' shape (a preset). It is now an ordinary profile: the same airfoil outline
 * (NACA generator) stretched by the old span. Called on every loaded project.
 */
export function migrateShape(shape: Shape | { kind: 'wing'; chord: number; span: number; naca: string }): Shape {
  if (shape.kind === 'wing') return { kind: 'profile', length: shape.span, outline: { from: 'naca', code: shape.naca, chord: shape.chord } };
  return shape;
}

/** Thickness-to-chord and camber of a NACA 4-digit code. */
export function nacaParams(code: string) {
  const d = code.replace(/\D/g, '').padStart(4, '0').slice(-4);
  return { camber: Number(d[0]) / 100, camberPos: Number(d[1]) / 10, thickness: Number(d.slice(2)) / 100 || 0.12 };
}
