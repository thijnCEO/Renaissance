// A square-cornered part made of sections (owner #102): like a turned part (core/turned.ts), but every section has a
// width and a depth at both ends, and a place (so a step can be on one side only). Sections follow each other along
// one of the part's axes. A wedge, a stepped block, a tapered column, a hull: one part.
//
// Worked out along "y" with the cross-section in (u, v), then turned to the part's axis (see `place`). Mass, drawing and
// collision all read the same bands.

import type { Shell } from './shapes';
import { m3, type Mat3, type Vec3 } from './math';

/** One end of a section, mm: its size across (w along u, d along v) and where its middle is. */
export interface StackEnd { w: number; d: number; u: number; v: number }
export interface StackSection {
  length: number; bottom: StackEnd; top: StackEnd;
  /** its own wall (mm): 0 = solid, more = hollow; missing = like the whole part (owner #147) */
  wall?: number;
  /** its hollow closed (true) or open (false) at its −/+ end; missing = closed at the part's ends, open into a hollow
   *  neighbour (a solid neighbour closes it anyway) */
  shut?: [boolean | null, boolean | null];
}
export interface StackedShape { kind: 'stacked'; axis: 0 | 1 | 2; sections: StackSection[] }

/** (u, y, v) of the working frame → the part's x, y, z: a plain renaming of axes (never a mirror image). */
export const place = (axis: 0 | 1 | 2, u: number, y: number, v: number): Vec3 => (axis === 1 ? [u, y, v] : axis === 0 ? [y, v, u] : [v, u, y]);
/** Which part axes u and v are. */
export const acrossAxes = (axis: 0 | 1 | 2): [0 | 1 | 2, 0 | 1 | 2] => (axis === 1 ? [0, 2] : axis === 0 ? [2, 1] : [1, 0]);

interface Rect { u0: number; u1: number; v0: number; v1: number }
const rect = (e: StackEnd, t = 0): Rect => ({ u0: e.u - e.w / 2 + t, u1: e.u + e.w / 2 - t, v0: e.v - e.d / 2 + t, v1: e.v + e.d / 2 - t });
const mixR = (a: Rect, b: Rect, f: number): Rect => ({ u0: a.u0 + (b.u0 - a.u0) * f, u1: a.u1 + (b.u1 - a.u1) * f, v0: a.v0 + (b.v0 - a.v0) * f, v1: a.v1 + (b.v1 - a.v1) * f });
const within = (a: Rect, b: Rect) => a.u0 >= b.u0 - 1e-6 && a.u1 <= b.u1 + 1e-6 && a.v0 >= b.v0 - 1e-6 && a.v1 <= b.v1 + 1e-6;
const common = (a: Rect, b: Rect): Rect => ({ u0: Math.max(a.u0, b.u0), u1: Math.min(a.u1, b.u1), v0: Math.max(a.v0, b.v0), v1: Math.min(a.v1, b.v1) });
const some = (r: Rect) => r.u1 - r.u0 > 1e-3 && r.v1 - r.v0 > 1e-3;
export const mixEnd = (a: StackEnd, b: StackEnd, f: number): StackEnd => ({ w: a.w + (b.w - a.w) * f, d: a.d + (b.d - a.d) * f, u: a.u + (b.u - a.u) * f, v: a.v + (b.v - a.v) * f });

/** A stretch over which the outline changes evenly from r0 (at y0) to r1 (at y1). */
export interface Slab { y0: number; y1: number; r0: Rect; r1: Rect }
export function outerSlabs(s: StackedShape): Slab[] {
  let y = -s.sections.reduce((a, x) => a + x.length, 0) / 2;
  return s.sections.map((x) => { const y0 = y; y += x.length; return { y0, y1: y, r0: rect(x.bottom), r1: rect(x.top) }; });
}
/** The hollow of a part with a wall: chains of slabs, each chain one closed cavity. The wall has its thickness everywhere,
 *  also across a step (where a section is wider than its neighbour its hollow stops a wall short). */
export function cavity(s: StackedShape, shell?: Shell): Slab[][] {
  const T = s.sections.map((x) => Math.max(0, x.wall ?? (shell?.hollow ? shell.wall : 0)));
  if (T.every((w) => w <= 0)) return [];
  const o = outerSlabs(s), n = o.length, chains: Slab[][] = [];
  let cur: Slab[] = [];
  const end = () => { if (cur.length) chains.push(cur); cur = []; };
  const inner = (i: number, y: number): Rect => { const b = o[i], r = mixR(b.r0, b.r1, (y - b.y0) / (b.y1 - b.y0)), t = T[i]; return { u0: r.u0 + t, u1: r.u1 - t, v0: r.v0 + t, v1: r.v1 - t }; };
  for (let i = 0; i < n; i++) {
    const t = T[i], sh = s.sections[i].shut;
    if (t <= 0) { end(); continue; }
    const ya = o[i].y0 + ((i === 0 ? sh?.[0] ?? true : sh?.[0] || !within(o[i].r0, o[i - 1].r1)) ? t : 0), yb = o[i].y1 - ((i === n - 1 ? sh?.[1] ?? true : sh?.[1] || !within(o[i].r1, o[i + 1].r0)) ? t : 0);
    if (yb - ya < 1e-6 || !some(inner(i, ya)) || !some(inner(i, yb))) { end(); continue; }
    if (i > 0 && (sh?.[0] || s.sections[i - 1].shut?.[1] || T[i - 1] <= 0)) end();          // a wall across: a cavity of its own
    const last = cur[cur.length - 1];
    if (last && ya - last.y1 > 1e-9) {                      // through the wall of the step: what the two hollows share
      const r = common(last.r1, inner(i, ya));
      if (some(r)) cur.push({ y0: last.y1, y1: ya, r0: r, r1: r }); else end();
    }
    cur.push({ y0: ya, y1: yb, r0: inner(i, ya), r1: inner(i, yb) });
  }
  end();
  return chains;
}

// 5-point Gauss–Legendre: exact for the polynomials here (degree 4)
const GX = [0, -0.5384693101056831, 0.5384693101056831, -0.906179845938664, 0.906179845938664], GW = [0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908];
/** Volume, ∫r dV and ∫r rᵀ dV of slabs, SI, part frame. */
export function slabProps(axis: 0 | 1 | 2, slabs: Slab[]): { V: number; m: Vec3; S: Mat3 } {
  let V = 0;
  const m: Vec3 = [0, 0, 0], S = m3.zero(), mm = 1e-3;
  for (const b of slabs) for (let q = 0; q < 5; q++) {
    const f = (GX[q] + 1) / 2, h = (b.y1 - b.y0) * mm, y = (b.y0 + f * (b.y1 - b.y0)) * mm, r = mixR(b.r0, b.r1, f);
    const a = (r.u1 - r.u0) * mm, c = (r.v1 - r.v0) * mm, u = ((r.u0 + r.u1) / 2) * mm, v = ((r.v0 + r.v1) / 2) * mm, w = (GW[q] * h * a * c) / 2;
    V += w;
    const p = place(axis, u, y, v), own = place(axis, (a * a) / 12, 0, (c * c) / 12);
    for (let i = 0; i < 3; i++) { m[i] += w * p[i]; for (let j = 0; j < 3; j++) S[3 * i + j] += w * (p[i] * p[j] + (i === j ? own[i] : 0)); }
  }
  return { V, m, S };
}

/** Closed surface of a chain of slabs, outward, as corners in the working frame (u, y, v): 9 numbers per triangle. */
export function slabMesh(b: Slab[]): number[] {
  const out: number[] = [];
  type P = [number, number, number];
  const tri = (p: P, q: P, r: P) => {
    const same = (x: P, y: P) => Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 1e-7;
    if (!same(p, q) && !same(q, r) && !same(r, p)) out.push(...p, ...q, ...r);
  };
  const uniq = (a: number[]) => a.sort((x, y) => x - y).filter((x, i) => i === 0 || x - a[i - 1] > 1e-7);
  // grid lines at every level where sections meet: both outlines' edges, so no corner ends up in the middle of an edge
  const levels = Array.from({ length: b.length + 1 }, (_, k) => {
    const lo = k > 0 ? b[k - 1].r1 : null, hi = k < b.length ? b[k].r0 : null, R = [lo, hi].filter((r): r is Rect => !!r);
    return { y: k < b.length ? b[k].y0 : b[k - 1].y1, lo, hi, U: uniq(R.flatMap((r) => [r.u0, r.u1])), V: uniq(R.flatMap((r) => [r.v0, r.v1])) };
  });
  for (const { y, lo, hi, U, V } of levels) for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < V.length; j++) {
    const cu = (U[i] + U[i + 1]) / 2, cv = (V[j] + V[j + 1]) / 2, has = (r: Rect | null) => !!r && cu > r.u0 && cu < r.u1 && cv > r.v0 && cv < r.v1, below = has(lo), above = has(hi);
    if (below === above) continue;
    const A: P = [U[i], y, V[j]], B: P = [U[i + 1], y, V[j]], C: P = [U[i + 1], y, V[j + 1]], D: P = [U[i], y, V[j + 1]];
    if (below) { tri(A, C, B); tri(A, D, C); } else { tri(A, B, C); tri(A, C, D); }       // top of what is below: faces up
  }
  for (let k = 0; k < b.length; k++) {
    const s = b[k], L = levels[k], H = levels[k + 1];
    // the four sides, each walked so that outside is on the right hand: bottom points and top points zipped together
    const side = (bot: P[], top: P[]) => {
      let i = 0, j = 0;
      const len = (a: P[]) => { const z = a[a.length - 1], l = Math.hypot(z[0] - a[0][0], z[2] - a[0][2]) || 1; return a.map((p) => Math.hypot(p[0] - a[0][0], p[2] - a[0][2]) / l); };
      const fb = len(bot), ft = len(top);
      while (i + 1 < bot.length || j + 1 < top.length) {
        if (j + 1 >= top.length || (i + 1 < bot.length && fb[i + 1] <= ft[j + 1] + 1e-12)) { tri(bot[i], top[j], bot[i + 1]); i++; } else { tri(bot[i], top[j], top[j + 1]); j++; }
      }
    };
    const on = (g: number[], a: number, z: number) => { const m = g.filter((x) => x > a + 1e-7 && x < z - 1e-7); return [a, ...m, z]; };
    const line = (lev: typeof L, r: Rect, which: 0 | 1 | 2 | 3): P[] => {
      const y = lev.y;
      if (which === 0) return on(lev.U, r.u0, r.u1).map((u) => [u, y, r.v0] as P);
      if (which === 1) return on(lev.V, r.v0, r.v1).map((v) => [r.u1, y, v] as P);
      if (which === 2) return on(lev.U, r.u0, r.u1).reverse().map((u) => [u, y, r.v1] as P);
      return on(lev.V, r.v0, r.v1).reverse().map((v) => [r.u0, y, v] as P);
    };
    for (const w of [0, 1, 2, 3] as const) side(line(L, s.r0, w), line(H, s.r1, w));
  }
  return out;
}

/** Convex pieces (corners, part frame, mm): a solid section each, or the walls round its hollow. */
export function stackedHulls(s: StackedShape, shell?: Shell): number[][][] {
  const o = outerSlabs(s), holes = cavity(s, shell).flat(), out: number[][][] = [];
  const pts = (r: Rect, y: number, pick?: (c: [number, number]) => boolean) => ([[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]] as [number, number][]).filter((c) => !pick || pick(c)).map(([u, v]) => place(s.axis, u, y, v) as number[]);
  for (const b of o) {
    const ys = [b.y0, b.y1, ...holes.flatMap((h) => [h.y0, h.y1])].filter((y) => y >= b.y0 - 1e-9 && y <= b.y1 + 1e-9).sort((x, y) => x - y).filter((y, i, a) => i === 0 || y - a[i - 1] > 1e-6);
    for (let i = 0; i + 1 < ys.length; i++) {
      const y0 = ys[i], y1 = ys[i + 1], at = (q: Slab, y: number) => mixR(q.r0, q.r1, (y - q.y0) / (q.y1 - q.y0)), h = holes.find((x) => (y0 + y1) / 2 > x.y0 && (y0 + y1) / 2 < x.y1);
      const O0 = at(b, y0), O1 = at(b, y1);
      if (!h) { out.push([...pts(O0, y0), ...pts(O1, y1)]); continue; }
      const I0 = at(h, y0), I1 = at(h, y1);
      for (const side of [0, 1, 2, 3]) {
        const pick = (r: Rect) => ([u, v]: [number, number]) => [u === r.u0, u === r.u1, v === r.v0, v === r.v1][side];
        out.push([...pts(O0, y0, pick(O0)), ...pts(O1, y1, pick(O1)), ...pts(I0, y0, pick(I0)), ...pts(I1, y1, pick(I1))]);
      }
    }
  }
  return out;
}
/** Planes of all its faces (normal, offset; part frame, mm): for splitting what it cuts. */
export function stackedPlanes(s: StackedShape): [Vec3, number][] {
  const out: [Vec3, number][] = [];
  for (const b of outerSlabs(s)) {
    const h = b.y1 - b.y0;
    out.push([place(s.axis, 0, 1, 0), b.y0], [place(s.axis, 0, 1, 0), b.y1]);
    for (const k of ['u0', 'u1', 'v0', 'v1'] as const) {
      const g = (b.r1[k] - b.r0[k]) / h, l = Math.hypot(1, g), isU = k[0] === 'u';       // u = r0 + g·(y − y0)
      out.push([place(s.axis, isU ? 1 / l : 0, -g / l, isU ? 0 : 1 / l), (b.r0[k] - g * b.y0) / l]);
    }
  }
  return out;
}
