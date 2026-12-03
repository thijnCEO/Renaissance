// A line with a loose end, as it lies before Play (owner #136): a path of points from end a to end b (world mm). The line
// is as long as that path; Play then gives it its own weight (sim/chain.ts) and it falls, drapes or hangs from there.
//
// Dragging a loose end moves the line like a real one: it keeps its length. With the other end loose too, the rest of
// the line follows the dragged end the way a rope pulled across a table follows your hand; with the other end tied, the
// tie stays where it is and the dragged end can go no further from it than the line is long.

import type { Vec3 } from './math';

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** a point `len` from `from`, toward `to` (straight on in `dir` if they are the same point) */
const toward = (from: Vec3, to: Vec3, len: number, dir: Vec3 = [1, 0, 0]): Vec3 => {
  const d = dist(from, to), u = d > 1e-9 ? scale(sub(to, from), 1 / d) : dir;
  return add(from, scale(u, len));
};
const r3 = (v: Vec3): Vec3 => v.map((x) => Math.round(x * 1000) / 1000) as Vec3;

/** The path's length, mm. */
export function pathLen(pts: Vec3[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i], pts[i - 1]);
  return s;
}

/** The same path as n pieces of equal length (n + 1 points, the ends where they were). */
export function resample(pts: Vec3[], n: number): Vec3[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i], pts[i - 1]));
  const total = cum[cum.length - 1], out: Vec3[] = [];
  for (let j = 0; j <= n; j++) {
    const s = (total * j) / n;
    let k = 1;
    while (k < pts.length - 1 && cum[k] < s) k++;
    const f = cum[k] > cum[k - 1] ? Math.min(1, Math.max(0, (s - cum[k - 1]) / (cum[k] - cum[k - 1]))) : 0;
    out.push(add(pts[k - 1], scale(sub(pts[k], pts[k - 1]), f)));
  }
  return out;
}

/** How many pieces a loose line's path is kept in: about 20 mm each (as Play's links), at least 2, at most 64. */
export const piecesFor = (len: number) => Math.max(2, Math.min(64, Math.ceil(len / 20)));

/** A loose line lying straight from `at` along `dir` (unit), `len` long. */
export function straight(at: Vec3, dir: Vec3, len: number): Vec3[] {
  const n = piecesFor(len);
  return Array.from({ length: n + 1 }, (_, i) => r3(add(at, scale(dir, (len * i) / n))));
}

/** End `end` (0 = a, 1 = b) dragged to `to`: the line keeps its length. `tied`: the other end stays where it is. */
export function dragEnd(pts: Vec3[], end: 0 | 1, to: Vec3, tied: boolean): Vec3[] {
  const p = end === 0 ? [...pts] : [...pts].reverse();   // work from the dragged end
  const seg = p.slice(1).map((q, i) => dist(q, p[i])), L = seg.reduce((a, b) => a + b, 0), fixed = p[p.length - 1];
  const follow = (q: Vec3[], head: Vec3) => {
    q[0] = head;
    for (let i = 1; i < q.length; i++) q[i] = toward(q[i - 1], q[i], seg[i - 1]);
  };
  if (!tied) { follow(p, to); return (end === 0 ? p : p.reverse()).map(r3); }
  if (dist(to, fixed) >= L) {
    // out of reach: the line pulled straight from the tie toward where you are pulling
    const u = scale(sub(to, fixed), 1 / Math.max(dist(to, fixed), 1e-9));
    let s = 0;
    const q: Vec3[] = p.map(() => fixed);
    for (let i = p.length - 2; i >= 0; i--) { s += seg[i]; q[i] = add(fixed, scale(u, s)); }
    return (end === 0 ? q : q.reverse()).map(r3);
  }
  // within reach: pull the end there and the tie back to where it was, in turn, until both hold (FABRIK)
  for (let it = 0; it < 24; it++) {
    follow(p, to);
    p[p.length - 1] = fixed;
    for (let i = p.length - 2; i >= 0; i--) p[i] = toward(p[i + 1], p[i], seg[i]);
    if (dist(p[0], to) < 0.01) break;
  }
  return (end === 0 ? p : p.reverse()).map(r3);
}

/** The line made `len` long: the loose end (b if it is loose, else a) moves on along the line's last piece, or back along
 *  the line. */
export function withLength(pts: Vec3[], len: number, end: 0 | 1): Vec3[] {
  const p = end === 1 ? [...pts] : [...pts].reverse(), L = pathLen(p);
  let out: Vec3[];
  if (len >= L) {
    const a = p[p.length - 2], b = p[p.length - 1];
    out = [...p, toward(b, add(b, sub(b, a)), len - L)];
  } else {
    out = [p[0]];
    let s = 0;
    for (let i = 1; i < p.length; i++) {
      const d = dist(p[i], p[i - 1]);
      if (s + d >= len) { out.push(toward(p[i - 1], p[i], len - s)); break; }
      out.push(p[i]); s += d;
    }
  }
  const r = resample(out, piecesFor(len)).map(r3);
  return end === 1 ? r : r.reverse();
}
