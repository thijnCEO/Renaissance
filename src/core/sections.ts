// Sections of a part, round (core/turned.ts) or square (core/stacked.ts): what the tools need, the same for both.

import type { Shape } from './shapes';
import type { Vec3 } from './math';
import { asTurned, halves, joinBelow, joined, lineY, ownWalls, radiusAt, sectionAt, simplest, splitAt, turnedLength, type TurnedShape } from './turned';
import { acrossAxes, mixEnd, place, type StackedShape, type StackEnd } from './stacked';

export type Sectioned = TurnedShape | StackedShape;
export const isSectioned = (s: Shape): s is Sectioned => s.kind === 'turned' || s.kind === 'stacked';
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const endR = (e: StackEnd): StackEnd => ({ w: r4(e.w), d: r4(e.d), u: r4(e.u), v: r4(e.v) });

/** A cylinder, cone or box as a part with one section; `axis`: which way a box's sections follow each other. */
export function asSectioned(s: Shape, axis?: 0 | 1 | 2): Sectioned | null {
  if (s.kind === 'stacked') return s;
  if (s.kind === 'box') {
    const size = [s.width, s.height, s.depth], ax = axis ?? longest(size), [a, b] = acrossAxes(ax), e: StackEnd = { w: size[a], d: size[b], u: 0, v: 0 };
    return { kind: 'stacked', axis: ax, sections: [{ length: size[ax], bottom: { ...e }, top: { ...e } }] };
  }
  return asTurned(s);
}
const longest = (v: number[]) => v.indexOf(Math.max(...v)) as 0 | 1 | 2;
export const axisOf = (s: Sectioned): 0 | 1 | 2 => (s.kind === 'stacked' ? s.axis : 1);
/** `y` along the part's section axis, as a vector in the part's frame. */
export const alongAxis = (s: Sectioned, y: number): Vec3 => { const v: Vec3 = [0, 0, 0]; v[axisOf(s)] = y; return v; };

export function splitSections(s: Sectioned, y: number): { shape: Sectioned; upper: number } | null {
  if (s.kind === 'turned') return splitAt(s, y);
  const i = sectionAt(s, y), x = s.sections[i], a = y - lineY(s, i);
  if (a < 0.2 || x.length - a < 0.2) return null;
  const m = endR(mixEnd(x.bottom, x.top, a / x.length)), sections = [...s.sections];
  sections.splice(i, 1, { ...halves(x, 0), length: r4(a), bottom: x.bottom, top: { ...m } }, { ...halves(x, 1), length: r4(x.length - a), bottom: { ...m }, top: x.top });
  return { shape: { ...s, sections }, upper: i + 1 };
}
/** Take out the line under section i: the two become one, straight between their outer ends. */
export function joinSections(s: Sectioned, i: number): Sectioned {
  if (s.kind === 'turned') return joinBelow(s, i);
  if (i < 1 || i >= s.sections.length) return s;
  const a = s.sections[i - 1], b = s.sections[i], sections = [...s.sections];
  sections.splice(i - 1, 2, { ...joined(a, b), length: r4(a.length + b.length), bottom: a.bottom, top: b.top });
  return { ...s, sections };
}
/** A single plain section is simply a cylinder, a cone or a box again. */
export function simplestShape(s: Sectioned): Shape {
  if (s.kind === 'turned') return simplest(s);
  if (s.sections.length !== 1 || ownWalls(s)) return s;
  const x = s.sections[0], p = x.bottom, q = x.top;
  if (Math.abs(p.w - q.w) + Math.abs(p.d - q.d) + Math.abs(p.u - q.u) + Math.abs(p.v - q.v) + Math.abs(p.u) + Math.abs(p.v) > 1e-6) return s;
  const [width, height, depth] = place(s.axis, p.w, x.length, p.d);
  return { kind: 'box', width, height, depth, fillet: 0 };
}
/** The outline at line i as points of a closed loop in the part's frame: the wider of the two sections that meet there. */
export function outlineAt(s: Sectioned, i: number, y = lineY(s, i), grow = 0): Vec3[] {
  if (s.kind === 'turned') {
    const k = i < 0 ? sectionAt(s, y) : -1, r = (k >= 0 ? radiusAt(s.sections[k], (y - lineY(s, k)) / s.sections[k].length) : Math.max(i > 0 ? s.sections[i - 1].top : 0, i < s.sections.length ? s.sections[i].bottom : 0)) + grow;
    return Array.from({ length: 73 }, (_, q) => { const a = (q / 72) * 2 * Math.PI; return [Math.sin(a) * r, y, Math.cos(a) * r] as Vec3; });
  }
  const k = i < 0 ? sectionAt(s, y) : -1, ends = k >= 0 ? [mixEnd(s.sections[k].bottom, s.sections[k].top, (y - lineY(s, k)) / s.sections[k].length)] : [i > 0 ? s.sections[i - 1].top : null, i < s.sections.length ? s.sections[i].bottom : null].filter((e): e is StackEnd => !!e);
  const e = ends.reduce((a, b) => (b.w * b.d > a.w * a.d ? b : a)), w = e.w / 2 + grow, d = e.d / 2 + grow;
  return ([[-w, -d], [w, -d], [w, d], [-w, d], [-w, -d]] as const).map(([u, v]) => place(s.axis, e.u + u, y, e.v + v));
}
export { lineY, sectionAt, turnedLength as sectionsLength, ownWalls };

/** Section i's own outline at one of its ends (0 = where it starts, 1 = where it ends), as a closed loop in the part's
 *  frame: its own radius / rectangle there, not the wider of the two that meet (so a step shows). */
export function sectionLoop(s: Sectioned, i: number, end: 0 | 1, grow = 0): Vec3[] {
  const y = lineY(s, i + end);
  if (s.kind === 'turned') {
    const x = s.sections[i], r = (end ? x.top : x.bottom) + grow;
    return Array.from({ length: 49 }, (_, q) => { const a = (q / 48) * 2 * Math.PI; return [Math.sin(a) * r, y, Math.cos(a) * r] as Vec3; });
  }
  const e = end ? s.sections[i].top : s.sections[i].bottom, w = e.w / 2 + grow, d = e.d / 2 + grow;
  return ([[-w, -d], [w, -d], [w, d], [-w, d], [-w, -d]] as const).map(([u, v]) => place(s.axis, e.u + u, y, e.v + v));
}
/** Section i's outside as triangles (flat array of xyz, part frame): the band between its two end loops. */
export function sectionBand(s: Sectioned, i: number, grow = 0): number[] {
  const a = sectionLoop(s, i, 0, grow), b = sectionLoop(s, i, 1, grow), out: number[] = [];
  for (let q = 0; q + 1 < a.length; q++) out.push(...a[q], ...b[q], ...b[q + 1], ...a[q], ...b[q + 1], ...a[q + 1]);
  return out;
}
