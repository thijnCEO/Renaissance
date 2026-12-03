// Section lines in any direction (owner #113, #142): a line across a part at any angle, for every shape.
//
// What it is: a flat cut through the part, square to `dir`. Seen face-on, a line across a wheel halves it into two
// half-wheels; turned 30°, it cuts it on a slant. The lines of one set all run the same way; between them are the
// sections. Each section can then be made longer or shorter (along `dir`) or bigger or smaller across, or taken away.
// The part stays one part. Nothing about the shape changes until a section is changed: a line alone is a mark.
//
// A part's own lengthwise sections (core/turned.ts, core/stacked.ts) stay as they are: they are the 0° case of a round
// part or a block, with their own radius and sizes. A set here works on any shape (sphere, torus, profile, a part with
// lengthwise sections, …) because it works on the solid itself: core/cuts.ts splits the solid at the lines and moves each
// piece by its section's change (`sectionMaps`). So mass, drawing, collisions, cuts, warps and air all see the result.
//
// Each change is a stretch of the piece between its two lines: stretching along `dir` keeps the cut faces the same
// shape, so the pieces still meet face to face; changing the size across makes a step where they meet (as a turned
// part's sections do).

import type { Mat3, Vec3 } from './math';

/** How one section is changed; 1 (or missing) = as it was. */
export interface SliceSection {
  /** its length along the set's direction, as a factor; 0 = taken away (the rest closes up) */
  along?: number;
  /** its size across, along `across`, as a factor (about its own middle) */
  u?: number;
  /** its size across the other way (dir × across), as a factor */
  v?: number;
}
export interface SliceSet {
  id: string;
  /** the lines are flat cuts square to this (unit, part frame): sections follow each other along it */
  dir: Vec3;
  /** along the lines, as they were drawn (unit, square to dir, part frame) */
  across: Vec3;
  /** where the lines are: mm along `dir` from the part's own zero point, increasing */
  at: number[];
  /** one per section (at.length + 1), counted from the −dir end */
  sections: SliceSection[];
  /** sawn off: only sections from…to (inclusive) are left; the others are gone without anything moving */
  keep?: [number, number];
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

/** The third way: square to both the direction and the lines (the way you looked when you drew them). */
export const sideOf = (s: Pick<SliceSet, 'dir' | 'across'>): Vec3 => cross(s.dir, s.across);
/** Part frame → the set's frame (x along dir, y along the lines, z the side): rows dir, across, side. */
export const setFrame = (s: Pick<SliceSet, 'dir' | 'across'>): Mat3 => [...s.dir, ...s.across, ...sideOf(s)] as Mat3;

const f1 = (x: number | undefined) => x ?? 1;
/** Does any section differ from how it was (so the solid changes)? */
export const setChanged = (s: SliceSet) => !!s.keep || s.sections.some((x) => f1(x.along) !== 1 || f1(x.u) !== 1 || f1(x.v) !== 1);
export const anyChanged = (sets: SliceSet[] | undefined) => !!sets?.some(setChanged);

/** Section i as it was: from…to along dir, given where the solid begins and ends (lo, hi). */
export function spanOf(s: SliceSet, i: number, lo: number, hi: number): [number, number] {
  return [i === 0 ? Math.min(lo, s.at[0]) : s.at[i - 1], i === s.at.length ? Math.max(hi, s.at[s.at.length - 1]) : s.at[i]];
}
/** How far section i has moved along dir because the sections before it got longer or shorter (the first one grows
 *  away from the rest, so it moves nothing). */
function shiftBefore(s: SliceSet, i: number): number {
  let d = 0;
  for (let j = 1; j < i; j++) d += (f1(s.sections[j].along) - 1) * (s.at[j] - s.at[j - 1]);
  return d;
}
/** Where line i is now, along dir (after the sections' length changes). */
export const lineNow = (s: SliceSet, i: number) => s.at[i] + shiftBefore(s, i + 1);
/** Which section a point is in now (`x` along dir). */
export function sectionNow(s: SliceSet, x: number): number {
  for (let i = 0; i < s.at.length; i++) if (x < lineNow(s, i)) return i;
  return s.at.length;
}
/** Is section i still there? */
export const isThere = (s: SliceSet, i: number) => (!s.keep || (i >= s.keep[0] && i <= s.keep[1])) && f1(s.sections[i].along) > 0;

/** One section's change, in the set's frame: x' = k·x + bx, y' = su·y + bu, z' = sv·z + bv. */
export interface SectionMap { k: number; bx: number; su: number; bu: number; sv: number; bv: number }
/** Each section's change (null: gone), given where the solid begins and ends along dir and each section's middle
 *  across (y, z in the set's frame: it grows or shrinks about that). */
export function sectionMaps(s: SliceSet, mids: [number, number][]): (SectionMap | null)[] {
  return s.sections.map((x, i) => {
    if (!isThere(s, i)) return null;
    const k = f1(x.along), su = f1(x.u), sv = f1(x.v), [cu, cv] = mids[i] ?? [0, 0];
    // the first section keeps its line where it is and grows outward; the others keep their lower line, moved by
    // what the sections before them gained
    const bx = i === 0 ? s.at[0] * (1 - k) : s.at[i - 1] + shiftBefore(s, i) - k * s.at[i - 1];
    return { k, bx, su, bu: cu * (1 - su), sv, bv: cv * (1 - sv) };
  });
}
/** Column-major 4×4 of a section's change in the part frame: Fᵀ · map · F. */
export function mapMatrix(F: Mat3, m: SectionMap): number[] {
  // A = Fᵀ D F, t = Fᵀ b (D = diag(k, su, sv), b = (bx, bu, bv))
  const D = [m.k, m.su, m.sv], b = [m.bx, m.bu, m.bv], A = new Array(9).fill(0), t = [0, 0, 0];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let q = 0; q < 3; q++) A[3 * r + c] += F[3 * q + r] * D[q] * F[3 * q + c];
  for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) t[r] += F[3 * q + r] * b[q];
  return [A[0], A[3], A[6], 0, A[1], A[4], A[7], 0, A[2], A[5], A[8], 0, t[0], t[1], t[2], 1];
}

// ─── Changing a set ─────────────────────────────────────────────────────────

/** A new set with one line at `x` (mm along dir from the part's zero point). */
export function newSet(id: string, dir: Vec3, across: Vec3, x: number): SliceSet {
  const d = unit(dir), a = unit(sub(across, scale(d, dot(across, d))));
  return { id, dir: d.map(r6) as Vec3, across: a.map(r6) as Vec3, at: [r6(x)], sections: [{}, {}] };
}
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];

/** Put a line at `x` (along dir, where it is now): the section there becomes two, both changed as it was. Null when
 *  it would be (nearly) on a line already. */
export function addLine(s: SliceSet, x: number, least = 0.2): { set: SliceSet; upper: number } | null {
  const i = sectionNow(s, x);
  if (s.at.some((_, j) => Math.abs(lineNow(s, j) - x) < least)) return null;
  // back to where that point was before the section's length changed
  const k = f1(s.sections[i].along), x0 = i === 0 ? s.at[0] - (s.at[0] - x) / k : s.at[i - 1] + (x - s.at[i - 1] - shiftBefore(s, i)) / k;
  const at = [...s.at], sections = [...s.sections];
  at.splice(i, 0, r6(x0));
  sections.splice(i, 0, { ...s.sections[i] });
  const keep = s.keep ? ([s.keep[0] > i ? s.keep[0] + 1 : s.keep[0], s.keep[1] >= i ? s.keep[1] + 1 : s.keep[1]] as [number, number]) : undefined;
  return { set: { ...s, at, sections, ...(keep ? { keep } : {}) }, upper: i + 1 };
}
/** Take out line i: the sections on both sides become one. Its length is what the two were together; across, it
 *  keeps the first one's change. */
export function removeLine(s: SliceSet, i: number, lo: number, hi: number): SliceSet {
  const [a0, a1] = spanOf(s, i, lo, hi), [b0, b1] = spanOf(s, i + 1, lo, hi), A = s.sections[i], B = s.sections[i + 1];
  const along = (f1(A.along) * (a1 - a0) + f1(B.along) * (b1 - b0)) / (b1 - a0);
  const at = s.at.filter((_, j) => j !== i), sections = [...s.sections];
  sections.splice(i, 2, clean({ ...A, along: r6(along) }));
  const keep = s.keep ? ([s.keep[0] > i ? s.keep[0] - 1 : s.keep[0], s.keep[1] > i ? s.keep[1] - 1 : s.keep[1]] as [number, number]) : undefined;
  return { ...s, at, sections, ...(keep ? { keep } : { keep: undefined }) };
}
/** Leave out factors that are 1. */
export function clean(x: SliceSection): SliceSection {
  const out: SliceSection = {};
  for (const k of ['along', 'u', 'v'] as const) if (x[k] != null && Math.abs(x[k]! - 1) > 1e-9) out[k] = r6(x[k]!);
  return out;
}
/** Turn the set's lines by `deg` about the side axis (as seen from where they were drawn, counter-clockwise). */
export function turnSet(s: SliceSet, deg: number): SliceSet {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a);
  const dir = unit([0, 1, 2].map((k) => c * s.dir[k] + n * s.across[k]) as Vec3), across = unit([0, 1, 2].map((k) => -n * s.dir[k] + c * s.across[k]) as Vec3);
  return { ...s, dir: dir.map(r6) as Vec3, across: across.map(r6) as Vec3 };
}

/** The part's axis the lines are measured from when their angle is shown: of X, Y, Z the one that lies most in the
 *  plane you looked at them in; and the angle (degrees, −90…90] of the lines from it, turning toward the next axis. */
export function angleOf(s: Pick<SliceSet, 'dir' | 'across'>): { axis: 0 | 1 | 2; deg: number } {
  const side = sideOf(s), axis = ([0, 1, 2] as const).reduce((b, k) => (Math.abs(side[k]) < Math.abs(side[b]) ? k : b), 0 as 0 | 1 | 2);
  const ref: Vec3 = [0, 0, 0]; ref[axis] = 1;
  const r = unit(sub(ref, scale(side, dot(ref, side)))), q = cross(side, r);
  let deg = (Math.atan2(dot(s.across, q), dot(s.across, r)) * 180) / Math.PI;
  while (deg <= -90) deg += 180;
  while (deg > 90) deg -= 180;
  return { axis, deg: Math.round(deg * 1e3) / 1e3 };
}
/** The same lines turned so their angle (as `angleOf` shows it) is `deg`. */
export const withAngle = (s: SliceSet, deg: number): SliceSet => turnSet(s, deg - angleOf(s).deg);

/** Two directions the same (or opposite) within `tol` degrees? */
export const sameWay = (a: Vec3, b: Vec3, tol = 0.5) => Math.abs(dot(unit(a), unit(b))) > Math.cos((tol * Math.PI) / 180);
