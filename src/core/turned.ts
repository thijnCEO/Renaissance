// A round part made of sections, as if turned on a lathe (owner #88): each section has its own length and its own
// radius at both ends, so one part can have a flared foot, a cone, a collar, a neck. Sections lie along the
// part's Y axis, the first one at the bottom (−Y). Where neighbours' radii differ there is a flat step.
//
// Everything (mass, drawing, collision) is read from the same list of bands: stretches of height over which
// the outside and the inside are straight. So they can't disagree, and the mass is exact (a stack of frustums).

import type { Shape, Shell } from './shapes';

export interface TurnedSection { length: number; /** radius at its lower (−Y) end */ bottom: number; /** radius at its upper end */ top: number }
/** With `sides` ≥ 3 it is a faceted column; radii are to the corners. */
export interface TurnedShape { kind: 'turned'; sections: TurnedSection[]; sides?: number }

/** A stretch of height: outside radius o0→o1; inside (empty) radius i0→i1, or null where it is solid. mm. */
export interface Band { y0: number; y1: number; o0: number; o1: number; inner: [number, number] | null; section: number }

/** anything made of sections one after another */
type Row = { sections: { length: number }[] };
export const turnedLength = (s: Row) => s.sections.reduce((a, x) => a + x.length, 0);
export const turnedRadius = (s: TurnedShape) => Math.max(...s.sections.flatMap((x) => [x.bottom, x.top]));
/** Height (part frame) where section i starts; i = number of sections gives the top. */
export function lineY(s: Row, i: number): number {
  let y = -turnedLength(s) / 2;
  for (let k = 0; k < i; k++) y += s.sections[k].length;
  return y;
}
/** Which section height y is in. */
export function sectionAt(s: Row, y: number): number {
  for (let i = 0; i < s.sections.length; i++) if (y < lineY(s, i + 1)) return i;
  return s.sections.length - 1;
}
export const radiusAt = (x: TurnedSection, f: number) => x.bottom + (x.top - x.bottom) * f;

const STEP = 1e-6;
/** @param inset wall thickness measured as a change of radius (shapes.ts insetRadius) */
export function bands(s: TurnedShape, shell?: Shell, inset: (r: number, t: number) => number = (r, t) => r - t): Band[] {
  const n = s.sections.length, t = shell?.hollow ? Math.max(0, shell.wall) : 0;
  const ys = Array.from({ length: n + 1 }, (_, i) => lineY(s, i));
  if (t <= 0) return s.sections.map((x, i) => ({ y0: ys[i], y1: ys[i + 1], o0: x.bottom, o1: x.top, inner: null, section: i }));
  // The hollow of each section: its outside moved in by the wall. At a step the wider hollow stops a wall's
  // thickness short, so the flat ring between two radii is as thick as the wall; the narrower one reaches through it.
  const lo = ys.slice(0, n), hi = ys.slice(1);
  for (let i = 0; i < n; i++) {
    if (i === 0) { if (!shell!.openEnds) lo[0] += t; }
    else { const d = s.sections[i].bottom - s.sections[i - 1].top; if (d > STEP) { lo[i] += t; hi[i - 1] += t; } else if (d < -STEP) { hi[i - 1] -= t; lo[i] -= t; } }
    if (i === n - 1 && !shell!.openEnds) hi[i] -= t;
  }
  const hollow = (i: number) => (y: number) => { const x = s.sections[i], f = Math.min(1, Math.max(0, (y - ys[i]) / Math.max(x.length, 1e-9))); return Math.max(0, inset(radiusAt(x, f), t)); };
  const cuts = [...new Set([...ys, ...lo, ...hi].map((y) => Math.round(Math.min(ys[n], Math.max(ys[0], y)) * 1e7) / 1e7))].sort((a, b) => a - b);
  const out: Band[] = [];
  for (let k = 0; k + 1 < cuts.length; k++) {
    const y0 = cuts[k], y1 = cuts[k + 1], mid = (y0 + y1) / 2;
    if (y1 - y0 < 1e-6) continue;
    const i = sectionAt(s, mid), x = s.sections[i], f = (y: number) => (y - ys[i]) / x.length;
    const o0 = radiusAt(x, f(y0)), o1 = radiusAt(x, f(y1));
    // the hollow that reaches this height: never wider than what is left of the wall here
    const from = s.sections.map((_, j) => j).filter((j) => mid > lo[j] && mid < hi[j]);
    let inner: [number, number] | null = null;
    if (from.length) {
      const at = (y: number, o: number) => Math.min(Math.max(0, o - 1e-3), ...from.map((j) => hollow(j)(y)));
      inner = [at(y0, o0), at(y1, o1)];
      if (inner[0] <= 1e-6 && inner[1] <= 1e-6) inner = null;
    }
    out.push({ y0, y1, o0, o1, inner, section: i });
  }
  return out;
}

/** The outline to spin round the Y axis: [radius, y] going up the outside and down the inside (a closed walk). */
export function outline(b: Band[]): [number, number][] {
  const pts: [number, number][] = [], put = (r: number, y: number) => { const l = pts[pts.length - 1]; if (!l || Math.abs(l[0] - r) > 1e-9 || Math.abs(l[1] - y) > 1e-9) pts.push([r, y]); };
  const first = b[0], last = b[b.length - 1];
  put(first.inner ? first.inner[0] : 0, first.y0);
  for (const x of b) { put(x.o0, x.y0); put(x.o1, x.y1); }
  let open = !!last.inner;                              // is the walk inside a hollow right now?
  put(open ? last.inner![1] : 0, last.y1);
  for (let k = b.length - 1; k >= 0; k--) {
    const x = b[k];
    if (x.inner) { if (!open) { put(0, x.y1); open = true; } put(x.inner[1], x.y1); put(x.inner[0], x.y0); }
    else if (open) { put(0, x.y1); open = false; }
  }
  if (first.inner) put(first.inner[0], first.y0); else put(0, first.y0);
  return pts;
}

// ─── Changing sections ───────────────────────────────────────────────────

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** A cylinder or cone as a one-section turned shape; null for other shapes. */
export function asTurned(s: Shape): TurnedShape | null {
  if (s.kind === 'turned') return s;
  if (s.kind === 'cylinder') return { kind: 'turned', sections: [{ length: s.length, bottom: s.radius, top: s.radius }], ...(s.sides ? { sides: s.sides } : {}) };
  if (s.kind === 'cone') return { kind: 'turned', sections: [{ length: s.length, bottom: s.radiusBottom, top: s.radiusTop }], ...(s.sides ? { sides: s.sides } : {}) };
  return null;
}
/** Back to a plain cylinder or cone when only one section is left. */
export function simplest(s: TurnedShape): Shape {
  if (s.sections.length !== 1) return s;
  const x = s.sections[0], sides = s.sides ? { sides: s.sides } : {};
  return Math.abs(x.bottom - x.top) < 1e-6 ? { kind: 'cylinder', radius: x.bottom, length: x.length, ...sides } : { kind: 'cone', radiusBottom: x.bottom, radiusTop: x.top, length: x.length, ...sides };
}
/** A line across at height y: the section there becomes two. Nothing about the shape changes yet. Null when the
 *  line would be (nearly) on an existing one. */
export function splitAt(s: TurnedShape, y: number, least = 0.2): { shape: TurnedShape; upper: number } | null {
  const i = sectionAt(s, y), x = s.sections[i], a = y - lineY(s, i);
  if (a < least || x.length - a < least) return null;
  const r = r4(radiusAt(x, a / x.length));
  const sections = [...s.sections];
  sections.splice(i, 1, { length: r4(a), bottom: x.bottom, top: r }, { length: r4(x.length - a), bottom: r, top: x.top });
  return { shape: { ...s, sections }, upper: i + 1 };
}
/** Take out the line under section i (1…): the two sections become one straight one between their outer ends. */
export function joinBelow(s: TurnedShape, i: number): TurnedShape {
  if (i < 1 || i >= s.sections.length) return s;
  const a = s.sections[i - 1], b = s.sections[i], sections = [...s.sections];
  sections.splice(i - 1, 2, { length: r4(a.length + b.length), bottom: a.bottom, top: b.top });
  return { ...s, sections };
}
