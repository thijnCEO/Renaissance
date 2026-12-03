// Fewer, better-shaped triangles for the air's panels, without changing the shape by more than a set
// distance (edge collapse with a distance bound, after Garland & Heckbert 1997).
//
// Why: the screen draws a round shaft with 72 sides so it looks smooth, but air at these sizes can't
// tell a 72-sided Ø9 mm shaft from a 16-sided one (the difference is 0.03 mm). The coupled flow costs
// N² to set up and N³ to solve, so every panel spent on a shaft is one a blade can't have. This merges
// neighbouring corners wherever that moves the surface less than `tol`; flat faces collapse freely,
// curves keep as many sides as their curvature needs, sharp edges stay sharp (moving a corner off an
// edge moves the surface on both sides of it).

/** Merge corners of a closed triangle mesh while the surface moves less than `tol` (same units as the
 *  corners). Triangles: 9 numbers each (A, B, C, counter-clockwise from outside). Returns a new soup. */
export function decimate(tris: Float64Array, tol: number, opts: { minTris?: number; /** never make an edge longer than this; the shortest edges merge first (even panels) */ maxEdge?: number; /** which line a corner lies on (0 = none): such a corner only ever moves along its line */ lineOf?: (x: number, y: number, z: number) => number } = {}): Float64Array {
  if (tris.length / 9 < 8) return tris;
  // Needles on flat faces first: a merge that leaves a needle is refused, so a fan of them on a wing's end caps
  // kept every one of its strips (464 of 476 triangles; with the flips first 112, session 7) and the budget went
  // into panels 190 times longer than wide.
  tris = splitConforming(tris, Infinity);
  const nT0 = tris.length / 9;
  // ── weld corners
  const weld = Math.max(tol * 1e-3, 1e-12);
  const ids = new Map<string, number>();
  const P: number[] = [];
  const T = new Int32Array(nT0 * 3);
  for (let t = 0; t < nT0; t++) for (let k = 0; k < 3; k++) {
    const o = 9 * t + 3 * k;
    const key = `${Math.round(tris[o] / weld)},${Math.round(tris[o + 1] / weld)},${Math.round(tris[o + 2] / weld)}`;
    let id = ids.get(key);
    if (id === undefined) { id = P.length / 3; ids.set(key, id); P.push(tris[o], tris[o + 1], tris[o + 2]); }
    T[3 * t + k] = id;
  }
  const nV = P.length / 3;
  const pos = Float64Array.from(P);
  const alive = new Uint8Array(nT0).fill(1);
  const vtris: Set<number>[] = Array.from({ length: nV }, () => new Set());
  for (let t = 0; t < nT0; t++) {
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2];
    if (a === b || b === c || c === a) { alive[t] = 0; continue; }
    vtris[a].add(t); vtris[b].add(t); vtris[c].add(t);
  }
  // ── boundary corners (an open mesh's rim) never move: the surface would shrink
  const edgeCount = new Map<string, number>();
  const ek = (i: number, j: number) => (i < j ? `${i},${j}` : `${j},${i}`);
  for (let t = 0; t < nT0; t++) if (alive[t]) for (let k = 0; k < 3; k++) { const key = ek(T[3 * t + k], T[3 * t + (k + 1) % 3]); edgeCount.set(key, (edgeCount.get(key) ?? 0) + 1); }
  const pinned = new Uint8Array(nV);
  for (const [key, c] of edgeCount) if (c !== 2) for (const s of key.split(',')) pinned[+s] = 1;
  const line = new Int32Array(nV);
  if (opts.lineOf) for (let i = 0; i < nV; i++) line[i] = opts.lineOf(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
  const normal = (t: number, out: number[]) => {
    const a = 3 * T[3 * t], b = 3 * T[3 * t + 1], c = 3 * T[3 * t + 2];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx;
    const l = Math.hypot(out[0], out[1], out[2]);
    out[3] = l / 2;
    if (l > 0) { out[0] /= l; out[1] /= l; out[2] /= l; }
    return out;
  };
  // ── every original corner a merged corner has swallowed must stay within `tol` of the new triangles
  //    around it (a one-sided Hausdorff distance: how far the old surface is from the new one)
  const orig = Float64Array.from(pos);
  const absorbed: number[][] = Array.from({ length: nV }, (_, i) => [i]);
  // …and the other way round: every new triangle must stay within `tol` of the original surface. With
  // only the corner check, a triangle could bridge a 2 mm sheet from one face to the other (tilted up
  // to 42°) while every swallowed corner still lay near some triangle (session 5b: flat turbine blades).
  // Only needed where the original surface folds (a sharp edge under the merge): on a smooth patch the
  // corner check already holds the new triangles to it.
  const origVT: number[][] = Array.from({ length: nV }, () => []);
  for (let t = 0; t < nT0; t++) if (alive[t]) for (let k = 0; k < 3; k++) origVT[T[3 * t + k]].push(t);
  const origN = new Float64Array(3 * nT0), nb = [0, 0, 0, 0];
  for (let t = 0; t < nT0; t++) if (alive[t]) { normal(t, nb); origN[3 * t] = nb[0]; origN[3 * t + 1] = nb[1]; origN[3 * t + 2] = nb[2]; }
  const cosSmooth = Math.cos((SMOOTH_DEG * Math.PI) / 180);
  const fan = new Float64Array(9 * 64), fanIds = new Int32Array(3 * 64);
  /** the triangles around u and v after merging them at p (the two across the edge disappear) */
  const fanOf = (u: number, v: number, x: number, y: number, z: number) => {
    let n = 0;
    for (const s of [u, v]) for (const t of vtris[s]) {
      if (s === v && vtris[u].has(t)) continue;
      if (vtris[u].has(t) && vtris[v].has(t)) continue;
      if (n >= 64) return -1;
      for (let k = 0; k < 3; k++) {
        const w = T[3 * t + k], o = 9 * n + 3 * k;
        fanIds[3 * n + k] = w === v ? u : w;
        if (w === u || w === v) { fan[o] = x; fan[o + 1] = y; fan[o + 2] = z; } else { fan[o] = pos[3 * w]; fan[o + 1] = pos[3 * w + 1]; fan[o + 2] = pos[3 * w + 2]; }
      }
      n++;
    }
    return n;
  };
  // original triangles near one new triangle, each once (`seen` = the round it was last added in)
  const near: number[] = [], seen = new Int32Array(nT0);
  let mark = 0;
  const maxEdge = opts.maxEdge ?? Infinity;
  // a swallowed corner this close counts as on the surface (how close only matters when it sets the order)
  const near0 = maxEdge < Infinity ? tol / 4 : 1e-12;
  /** the longest edge from the merged corner */
  const fanReach = (nf: number, u: number, v: number, x: number, y: number, z: number) => {
    let far = 0;
    for (let k = 0; k < 3 * nf; k++) { const w = fanIds[k]; if (w !== u && w !== v) far = Math.max(far, Math.hypot(pos[3 * w] - x, pos[3 * w + 1] - y, pos[3 * w + 2] - z)); }
    return far;
  };
  /** best place for the merged corner (one of the two ends or the middle: no new points off the surface) */
  const plan = (u: number, v: number): [number, number, number, number] | null => {
    if (pinned[u] && pinned[v]) return null;
    if (line[u] && line[v] && line[u] !== line[v]) return null;
    const cands: [number, number, number][] = [], uStays = line[u] && !line[v], vStays = line[v] && !line[u];
    if (!pinned[v] && !vStays) cands.push([pos[3 * u], pos[3 * u + 1], pos[3 * u + 2]]);
    if (!pinned[u] && !uStays) cands.push([pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]]);
    if (!pinned[u] && !pinned[v] && !uStays && !vStays) cands.push([(pos[3 * u] + pos[3 * v]) / 2, (pos[3 * u + 1] + pos[3 * v + 1]) / 2, (pos[3 * u + 2] + pos[3 * v + 2]) / 2]);
    // the cheap check first (swallowed corners against the new triangles), for each place
    const ranked: [number, number, number, number][] = [];
    for (const [x, y, z] of cands) {
      const nf = fanOf(u, v, x, y, z);
      if (nf <= 0) continue;
      if (maxEdge < Infinity && fanReach(nf, u, v, x, y, z) > maxEdge) continue;
      let worst = 0;
      for (const list of [absorbed[u], absorbed[v]]) for (const i of list) {
        let d = Infinity;
        for (let f = 0; f < nf && d > near0; f++) d = Math.min(d, pointTriangle(orig[3 * i], orig[3 * i + 1], orig[3 * i + 2], fan, 9 * f));
        if (d > worst) worst = d;
        if (worst > tol) break;
      }
      if (worst <= tol) ranked.push([x, y, z, worst]);
    }
    ranked.sort((a, b) => a[3] - b[3]);
    // then the best place that also keeps every new triangle on the original surface: its centre and edge
    // midpoints against
    // the original triangles around the corners its own corners have swallowed (a centre farther than
    // `tol` from all of those counts as off the surface — conservative: at worst a merge is skipped)
    if (!ranked.length) return null;
    // is the original surface under the fan smooth (every triangle within SMOOTH_DEG of the first)?
    let first = -1, smooth = true;
    for (const s of [u, v]) for (const t of vtris[s]) for (let k = 0; k < 3 && smooth; k++) for (const i of absorbed[T[3 * t + k]]) {
      for (const o of origVT[i]) {
        if (first < 0) { first = o; continue; }
        if (origN[3 * o] * origN[3 * first] + origN[3 * o + 1] * origN[3 * first + 1] + origN[3 * o + 2] * origN[3 * first + 2] < cosSmooth) { smooth = false; break; }
      }
      if (!smooth) break;
    }
    if (smooth) return ranked[0];
    for (const r of ranked) {
      const nf = fanOf(u, v, r[0], r[1], r[2]);
      let worst = r[3];
      for (let f = 0; f < nf && worst <= tol; f++) {
        const o = 9 * f;
        near.length = 0; mark++;
        for (let k = 0; k < 3; k++) { const w = fanIds[3 * f + k]; for (const s of w === u ? [u, v] : [w]) for (const i of absorbed[s]) for (const t of origVT[i]) if (seen[t] !== mark) { seen[t] = mark; near.push(t); } }
        for (const [a, b, c] of SAMPLES) {
          const px = a * fan[o] + b * fan[o + 3] + c * fan[o + 6], py = a * fan[o + 1] + b * fan[o + 4] + c * fan[o + 7], pz = a * fan[o + 2] + b * fan[o + 5] + c * fan[o + 8];
          // (only whether this raises `worst` matters, and below a quarter of `tol` only roughly: it
          // orders the collapses — stop as soon as it can't matter)
          const enough = Math.max(worst, tol / 4);
          let d = Infinity;
          for (const t of near) { d = Math.min(d, pointTriangle(px, py, pz, tris, 9 * t)); if (d <= enough) break; }
          if (d > worst) worst = d;
          if (worst > tol) break;
        }
      }
      if (worst <= tol) return [r[0], r[1], r[2], worst];
    }
    return null;
  };
  // ── heap of candidate collapses (lazy: stale entries are skipped)
  const stamp = new Int32Array(nV);
  const heap: { c: number; u: number; v: number; su: number; sv: number; x: number; y: number; z: number }[] = [];
  const push = (e: (typeof heap)[0]) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p].c <= heap[i].c) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l].c < heap[m].c) m = l; if (r < heap.length && heap[r].c < heap[m].c) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } }
    return top;
  };
  const lazy = maxEdge < Infinity;
  const consider = (u: number, v: number) => {
    // shortest edge first: the order needs only its length, so whether (and where) it can merge is worked out when its
    // turn comes, not at every change around it (17 s → under 1 s for a drilled wing)
    if (lazy) {
      if ((pinned[u] && pinned[v]) || (line[u] && line[v] && line[u] !== line[v])) return;
      push({ c: Math.hypot(pos[3 * u] - pos[3 * v], pos[3 * u + 1] - pos[3 * v + 1], pos[3 * u + 2] - pos[3 * v + 2]), u, v, su: stamp[u], sv: stamp[v], x: 0, y: 0, z: 0 });
      return;
    }
    const p = plan(u, v);
    if (p && p[3] <= tol) push({ c: p[3], u, v, su: stamp[u], sv: stamp[v], x: p[0], y: p[1], z: p[2] });
  };
  const neighbours = (u: number) => { const s = new Set<number>(); for (const t of vtris[u]) for (let k = 0; k < 3; k++) { const w = T[3 * t + k]; if (w !== u) s.add(w); } return s; };
  for (let v = 0; v < nV; v++) for (const w of neighbours(v)) if (w > v) consider(v, w);

  let nT = 0; for (let t = 0; t < nT0; t++) nT += alive[t];
  const minTris = opts.minTris ?? 8;
  const n0 = [0, 0, 0, 0], n1 = [0, 0, 0, 0];
  const cosNeedle = Math.cos((165 * Math.PI) / 180);
  while (heap.length && nT > minTris) {
    const e = pop();
    if (e.su !== stamp[e.u] || e.sv !== stamp[e.v]) continue;
    if (lazy) { const p = plan(e.u, e.v); if (!p) continue; e.x = p[0]; e.y = p[1]; e.z = p[2]; }
    const { u, v } = e;
    // keep the surface a closed sheet: an edge's two corners may share exactly the two corners across it
    const nu = neighbours(u), nv = neighbours(v);
    if (!nu.has(v)) continue;
    let common = 0; for (const w of nu) if (nv.has(w)) common++;
    if (common !== 2) continue;
    // no flipped or needle-thin triangles after the merge
    let ok = true;
    const old = [pos[3 * u], pos[3 * u + 1], pos[3 * u + 2], pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]];
    for (const s of [u, v]) for (const t of vtris[s]) {
      if (vtris[u].has(t) && vtris[v].has(t)) continue;      // disappears
      normal(t, n0);
      pos[3 * s] = e.x; pos[3 * s + 1] = e.y; pos[3 * s + 2] = e.z;
      normal(t, n1);
      // corner angles of the moved triangle
      let worst = 1;
      for (let k = 0; k < 3; k++) {
        const a = 3 * T[3 * t + k], b = 3 * T[3 * t + (k + 1) % 3], c = 3 * T[3 * t + (k + 2) % 3];
        const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
        const wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
        worst = Math.min(worst, (ux * wx + uy * wy + uz * wz) / (Math.hypot(ux, uy, uz) * Math.hypot(wx, wy, wz) || 1));
      }
      pos[3 * u] = old[0]; pos[3 * u + 1] = old[1]; pos[3 * u + 2] = old[2];
      pos[3 * v] = old[3]; pos[3 * v + 1] = old[4]; pos[3 * v + 2] = old[5];
      if (n1[3] < 1e-14 || n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < 0.5 || worst < cosNeedle) { ok = false; break; }
    }
    if (!ok) continue;
    // merge v into u
    pos[3 * u] = e.x; pos[3 * u + 1] = e.y; pos[3 * u + 2] = e.z;
    if (pinned[v]) pinned[u] = 1;
    if (line[v]) line[u] = line[v];
    absorbed[u] = absorbed[u].concat(absorbed[v]);
    for (const t of vtris[v]) {
      if (vtris[u].has(t)) { alive[t] = 0; nT--; for (let k = 0; k < 3; k++) { const w = T[3 * t + k]; if (w !== v) vtris[w].delete(t); } continue; }
      for (let k = 0; k < 3; k++) if (T[3 * t + k] === v) T[3 * t + k] = u;
      vtris[u].add(t);
    }
    vtris[v].clear();
    stamp[u]++; stamp[v]++;
    for (const w of neighbours(u)) { stamp[w]++; }
    for (const w of neighbours(u)) { consider(u, w); for (const x of neighbours(w)) if (x !== u) consider(w, x); }
  }
  const out = new Float64Array(nT * 9);
  let o = 0;
  for (let t = 0; t < nT0; t++) {
    if (!alive[t]) continue;
    for (let k = 0; k < 3; k++) { const p = 3 * T[3 * t + k]; out[o++] = pos[p]; out[o++] = pos[p + 1]; out[o++] = pos[p + 2]; }
  }
  return out;
}

/** Original triangles all within this angle of one another count as a smooth patch (no surface check). */
const SMOOTH_DEG = 15;
/** Points of a triangle checked against the original surface (barycentric): centre, edge midpoints. */
const SAMPLES = [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]];

/** Distance from point P to triangle t[o..o+9] (Ericson, Real-Time Collision Detection §5.1.5). */
/** Work left for the simplifying under way (point-to-triangle checks), see `withinWork`. */
let workLeft = Infinity;
const TOO_DETAILED = new Error('too detailed');
/** Run `f` with at most `checks` point-to-triangle checks of simplifying; null if it needed more. Why: simplifying is
 *  quadratic on big detailed surfaces (each merge re-checks every corner it swallowed) — a 49-part airframe took 378 M checks
 *  (24 s) and came out with too many panels anyway. A count, not a time, so the outcome is the same on every computer. */
export function withinWork<T>(checks: number, f: () => T): T | null {
  const was = workLeft;
  workLeft = checks;
  try { return f(); } catch (e) { if (e === TOO_DETAILED) return null; throw e; } finally { workLeft = was; }
}
function pointTriangle(px: number, py: number, pz: number, t: Float64Array, o: number): number {
  if (--workLeft < 0) throw TOO_DETAILED;
  const ax = t[o], ay = t[o + 1], az = t[o + 2];
  const abx = t[o + 3] - ax, aby = t[o + 4] - ay, abz = t[o + 5] - az;
  const acx = t[o + 6] - ax, acy = t[o + 7] - ay, acz = t[o + 8] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const at = (x: number, y: number, z: number) => { const dx = px - x, dy = py - y, dz = pz - z; return Math.sqrt(dx * dx + dy * dy + dz * dz); };
  if (d1 <= 0 && d2 <= 0) return at(ax, ay, az);
  const bpx = px - t[o + 3], bpy = py - t[o + 4], bpz = pz - t[o + 5];
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return at(t[o + 3], t[o + 4], t[o + 5]);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return at(ax + v * abx, ay + v * aby, az + v * abz); }
  const cpx = px - t[o + 6], cpy = py - t[o + 7], cpz = pz - t[o + 8];
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return at(t[o + 6], t[o + 7], t[o + 8]);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return at(ax + w * acx, ay + w * acy, az + w * acz); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return at(t[o + 3] + w * (t[o + 6] - t[o + 3]), t[o + 4] + w * (t[o + 7] - t[o + 4]), t[o + 5] + w * (t[o + 8] - t[o + 5])); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return at(ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w);
}

/**
 * Split a closed triangle mesh until no edge is longer than `h`, always splitting an edge in both
 * triangles that share it (longest edge first, Rivara bisection) — so the surface stays watertight.
 * Splitting each triangle on its own leaves corners in the middle of a neighbour's edge (T-junctions):
 * the coupled flow then sees cracks, and an edge the air should leave from has no neighbour across it.
 * Stops early after `maxTris` triangles.
 */
/** Decides whether the edge from (ax, ay, az) to (bx, by, bz) is too long and must be split. */
export type EdgeTest = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => boolean;
/**
 * Cut a closed mesh along planes across x, y and z, `h` apart. Every edge is cut where it crosses a plane, the same
 * way in both its triangles, so the surface stays closed and where it was.
 */
export function slice(tris: Float64Array, h: number): Float64Array {
  let cur: number[] = Array.from(tris);
  for (let ax = 0; ax < 3; ax++) {
    let lo = Infinity, hi = -Infinity;
    for (let i = ax; i < cur.length; i += 3) { lo = Math.min(lo, cur[i]); hi = Math.max(hi, cur[i]); }
    const n = Math.ceil((hi - lo) / h - 1e-9), eps = (hi - lo) * 1e-6;
    for (let p = 1; p < n; p++) {
      const at = lo + ((hi - lo) * p) / n, next: number[] = [];
      for (let t = 0; t < cur.length; t += 9) {
        const s = [0, 3, 6].map((k) => { const d = cur[t + k + ax] - at; return Math.abs(d) < eps ? 0 : Math.sign(d); });
        if (!(s.includes(1) && s.includes(-1))) { for (let k = 0; k < 9; k++) next.push(cur[t + k]); continue; }
        // walk round the triangle, adding a corner wherever an edge crosses: a piece on each side
        const side: Record<string, number[][]> = { '1': [], '-1': [] };
        for (let k = 0; k < 3; k++) {
          const A = cur.slice(t + 3 * k, t + 3 * k + 3), j = (k + 1) % 3, B = cur.slice(t + 3 * j, t + 3 * j + 3);
          if (s[k] >= 0) side['1'].push(A);
          if (s[k] <= 0) side['-1'].push(A);
          if (s[k] * s[j] < 0) {
            // always from the lower end, so both triangles at this edge get the very same point
            const [L, H] = A[ax] < B[ax] ? [A, B] : [B, A], f = (at - L[ax]) / (H[ax] - L[ax]), X = L.map((v, q) => v + (H[q] - v) * f);
            X[ax] = at;
            side['1'].push(X); side['-1'].push(X);
          }
        }
        for (const P of [side['1'], side['-1']]) for (let k = 1; k + 1 < P.length; k++) next.push(...P[0], ...P[k], ...P[k + 1]);
      }
      cur = next;
    }
  }
  return Float64Array.from(cur);
}

/** Strips along sharp edges: the planes that cut them off, each with the stretches of edge it belongs to. */
interface Strip { n: [number, number, number]; d: number; segs: number[][]; reach: number }
/**
 * Planes `w` in from every sharp edge. A thin wedge (a trailing edge) gets one plane straight across it, so the strips
 * above and below are equally wide; a square edge gets one for each face, parallel to the other face.
 */
function edgeStrips(tris: Float64Array, w: number): Strip[] {
  const key = (o: number) => `${Math.round(tris[o] * 1e7)},${Math.round(tris[o + 1] * 1e7)},${Math.round(tris[o + 2] * 1e7)}`;
  const nT = tris.length / 9, N: [number, number, number][] = [], at = new Map<string, number>();
  for (let t = 0; t < nT; t++) {
    const o = 9 * t, ux = tris[o + 3] - tris[o], uy = tris[o + 4] - tris[o + 1], uz = tris[o + 5] - tris[o + 2], vx = tris[o + 6] - tris[o], vy = tris[o + 7] - tris[o + 1], vz = tris[o + 8] - tris[o + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    N.push([x / l, y / l, z / l]);
    for (let k = 0; k < 3; k++) at.set(`${key(o + 3 * k)}>${key(o + 3 * ((k + 1) % 3))}`, t);
  }
  const strips = new Map<string, Strip>();
  const addStrip = (n: [number, number, number], p: number[], q: number[]) => {
    const l = Math.hypot(...n);
    if (l < 1e-6) return;
    n = [n[0] / l, n[1] / l, n[2] / l];                     // pointing into the body
    const d = n[0] * p[0] + n[1] * p[1] + n[2] * p[2] + w, id = `${n.map((v) => Math.round(v * 200)).join(',')},${Math.round((d / w) * 20)}`;
    const s = strips.get(id);
    if (s) s.segs.push([...p, ...q]); else strips.set(id, { n, d, segs: [[...p, ...q]], reach: w });
  };
  for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) {
    const o = 9 * t + 3 * k, o2 = 9 * t + 3 * ((k + 1) % 3), u = at.get(`${key(o2)}>${key(o)}`);
    if (u === undefined || u <= t) continue;
    const A = N[t], B = N[u], c = A[0] * B[0] + A[1] * B[1] + A[2] * B[2];
    if (c > 0.5) continue;                                   // folds less than 60°
    const p = [tris[o], tris[o + 1], tris[o + 2]], q = [tris[o2], tris[o2 + 1], tris[o2 + 2]], e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(e[0], e[1], e[2]);
    if (L < w) continue;
    // convex edges only: the third corner of B lies behind A
    let third = -1;
    for (let j = 0; j < 3; j++) { const kk = key(9 * u + 3 * j); if (kk !== key(o) && kk !== key(o2)) third = 9 * u + 3 * j; }
    if (third < 0 || (tris[third] - p[0]) * A[0] + (tris[third + 1] - p[1]) * A[1] + (tris[third + 2] - p[2]) * A[2] > 0) continue;
    if (c < -0.5) { addStrip([-(A[0] + B[0]), -(A[1] + B[1]), -(A[2] + B[2])], p, q); continue; }
    // a square edge: only where the body is a thin sheet just inside it (air turning round a hub's rim carries no lift,
    // and strips there took the panels the blades needed)
    for (const [F, G] of [[A, B], [B, A]]) {
      // on face F, `w` in from the edge: how thick is the body under it?
      const x = (p[0] + q[0]) / 2 - G[0] * w, y = (p[1] + q[1]) / 2 - G[1] * w, z = (p[2] + q[2]) / 2 - G[2] * w;
      if (thickness(tris, x, y, z, F) < 0.6 * w) addStrip([-G[0], -G[1], -G[2]], p, q);
    }
  }
  return [...strips.values()];
}
/** From a point on the surface straight into the body (against normal n): how far to the other side. */
function thickness(t: Float64Array, x: number, y: number, z: number, n: number[]): number {
  let best = Infinity;
  const dx = -n[0], dy = -n[1], dz = -n[2];
  for (let o = 0; o < t.length; o += 9) {
    const e1x = t[o + 3] - t[o], e1y = t[o + 4] - t[o + 1], e1z = t[o + 5] - t[o + 2], e2x = t[o + 6] - t[o], e2y = t[o + 7] - t[o + 1], e2z = t[o + 8] - t[o + 2];
    const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-18) continue;
    const f = 1 / det, sx = x - t[o], sy = y - t[o + 1], sz = z - t[o + 2], u = f * (sx * hx + sy * hy + sz * hz);
    if (u < -1e-9 || u > 1 + 1e-9) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (dx * qx + dy * qy + dz * qz);
    if (v < -1e-9 || u + v > 1 + 1e-9) continue;
    const d = f * (e2x * qx + e2y * qy + e2z * qz);
    if (d > 1e-7 && d < best) best = d;
  }
  return best;
}
/** Is a point of a strip's plane beside one of its stretches of edge? */
function onStrip(s: Strip, x: number, y: number, z: number): boolean {
  for (const g of s.segs) {
    const ex = g[3] - g[0], ey = g[4] - g[1], ez = g[5] - g[2], l2 = ex * ex + ey * ey + ez * ez, f = Math.max(0, Math.min(1, ((x - g[0]) * ex + (y - g[1]) * ey + (z - g[2]) * ez) / l2));
    if (Math.hypot(x - g[0] - f * ex, y - g[1] - f * ey, z - g[2] - f * ez) < 1.6 * s.reach) return true;
  }
  return false;
}
/** Cut the edges that cross a strip's plane beside its stretch of edge; closed stays closed (each edge is cut the same
 *  way in both its triangles). */
function cutStrip(cur: Float64Array, s: Strip): Float64Array {
  const next: number[] = [], eps = s.reach * 0.02;
  let cut = false;
  for (let t = 0; t < cur.length; t += 9) {
    const h = [0, 3, 6].map((k) => { const d = s.n[0] * cur[t + k] + s.n[1] * cur[t + k + 1] + s.n[2] * cur[t + k + 2] - s.d; return Math.abs(d) < eps ? 0 : d; });
    const P = [0, 3, 6].map((k) => [cur[t + k], cur[t + k + 1], cur[t + k + 2]]), M: (number[] | null)[] = [null, null, null];
    for (let k = 0; k < 3; k++) {
      const j = (k + 1) % 3;
      if (h[k] * h[j] >= 0) continue;
      const [a, b, ha, hb] = h[k] < h[j] ? [P[k], P[j], h[k], h[j]] : [P[j], P[k], h[j], h[k]], f = -ha / (hb - ha), X = a.map((v, q) => v + (b[q] - v) * f);
      if (onStrip(s, X[0], X[1], X[2])) M[k] = X;
    }
    const n = M.filter(Boolean).length;
    if (!n) { for (let k = 0; k < 9; k++) next.push(cur[t + k]); continue; }
    cut = true;
    if (n === 1) { const k = M.findIndex(Boolean), m = M[k]!; next.push(...P[k], ...m, ...P[(k + 2) % 3], ...m, ...P[(k + 1) % 3], ...P[(k + 2) % 3]); continue; }
    // two cut edges share the corner that is alone on its side
    const k = M.findIndex((m) => !m), c = (k + 2) % 3, a = P[k], b = P[(k + 1) % 3], C = P[c], mb = M[(k + 1) % 3]!, ma = M[c]!;
    next.push(...C, ...ma, ...mb, ...a, ...b, ...mb, ...a, ...mb, ...ma);
  }
  return cut ? Float64Array.from(next) : cur;
}

/**
 * Even panels for the coupled flow: the surface simplified to within `tol`, then laid out so that no edge is much longer
 * than some h, with a narrow strip along every sharp edge, and h as small as `budget` panels allow.
 *
 * Why: on regular wing grids the flow is right to a few per cent with 200 panels. Plain splitting gave strips 190 times
 * longer than wide, 20 % off, and an answer that changed when a hole moved a millimetre (session 7). The strip makes the
 * panels above and below a trailing edge lie opposite each other, which is where the lift is decided.
 */
export function evenPanels(tris: Float64Array, tol: number, budget: number): Float64Array {
  const base = decimate(tris, tol);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < base.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], base[i]); hi[k] = Math.max(hi[k], base[i]); }
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const at = (h: number) => {
    const strips = STRIPS.flatMap((f) => edgeStrips(base, f * h));
    let s = base;
    for (const x of strips) s = cutStrip(s, x);
    s = slice(s, h);
    if (s.length / 9 > 10 * budget) return null;             // far too many to be worth merging
    const lineOf = (x: number, y: number, z: number) => { for (let i = 0; i < strips.length; i++) { const q = strips[i]; if (Math.abs(q.n[0] * x + q.n[1] * y + q.n[2] * z - q.d) < 0.021 * q.reach && onStrip(q, x, y, z)) return i + 1; } return 0; };
    return decimate(s, tol, { maxEdge: 1.5 * h, lineOf });
  };
  let best = base, a = size / 60, b = size, h = size / 12;
  for (let k = 0; k < 5; k++) {
    const m = at(h), n = m ? m.length / 9 : Infinity;
    if (m && n <= budget) { if (m.length > best.length || best === base) best = m; b = h; if (n > 0.8 * budget) break; } else a = h;
    // panels go roughly with 1/h²: aim for 90 % of the budget, within what is known
    const guess = isFinite(n) ? h * Math.sqrt(n / (0.9 * budget)) : h * 1.7;
    h = guess > a * 1.02 && guess < b * 0.98 ? guess : Math.sqrt(a * b);
  }
  return best;
}
/** Strips along a sharp edge, how far in, as a fraction of h. */
const STRIPS = [0.4];

/**
 * Better triangles on the same surface (Lawson's flips, the Delaunay criterion): where two triangles lie flat
 * against each other and the corners across their shared edge add up to more than 180°, the other diagonal gives
 * better-shaped ones. Corners and surface don't change and no cracks appear. Across a crease nothing is flipped:
 * that would move the surface. The end caps of an airfoil come out of triangulation as a fan of needles; left in,
 * they were thrown away later and the wing's surface was open (session 7: a drilled wing lost all its lift).
 */
function wellShaped(P: number[], T: number[], edgeTris: Map<number, number[]>, ek: (i: number, j: number) => number, addTri: (t: number) => void, dropTri: (t: number) => void) {
  const normal = (x: number, y: number, z: number): [number, number, number, number] => {
    const ux = P[3 * y] - P[3 * x], uy = P[3 * y + 1] - P[3 * x + 1], uz = P[3 * y + 2] - P[3 * x + 2], wx = P[3 * z] - P[3 * x], wy = P[3 * z + 1] - P[3 * x + 1], wz = P[3 * z + 2] - P[3 * x + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1e-300;
    return [nx / l, ny / l, nz / l, l / 2];
  };
  const angle = (at: number, x: number, y: number) => {
    const ux = P[3 * x] - P[3 * at], uy = P[3 * x + 1] - P[3 * at + 1], uz = P[3 * x + 2] - P[3 * at + 2], wx = P[3 * y] - P[3 * at], wy = P[3 * y + 1] - P[3 * at + 1], wz = P[3 * y + 2] - P[3 * at + 2];
    return Math.acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy + uz * wz) / (Math.hypot(ux, uy, uz) * Math.hypot(wx, wy, wz) || 1))));
  };
  const queue = [...edgeTris.keys()];
  for (let q = 0, limit = 40 * queue.length; q < queue.length && q < limit; q++) {
    const key = queue[q], owners = edgeTris.get(key);
    if (!owners || owners.length !== 2) continue;
    const [t, u] = owners;
    // t = (c, b, d) and u = (d, b, e) wind the quad c → b → e → d; flipped: (c, b, e) and (c, e, d)
    let k = 0;
    while (k < 3 && ek(T[3 * t + (k + 1) % 3], T[3 * t + (k + 2) % 3]) !== key) k++;
    const c = T[3 * t + k], b = T[3 * t + (k + 1) % 3], d = T[3 * t + (k + 2) % 3];
    let e = -1;
    for (let j = 0; j < 3; j++) { const x = T[3 * u + j]; if (x !== b && x !== d) e = x; }
    if (e < 0 || e === c || edgeTris.has(ek(c, e))) continue;
    if (angle(c, b, d) + angle(e, b, d) <= Math.PI + 1e-6) continue;
    // a needle's own normal is noise: judge flatness by the bigger triangle and how far the fourth corner lies off it
    const n1 = normal(c, b, d), n2 = normal(d, b, e), big = n1[3] >= n2[3] ? n1 : n2, other = n1[3] >= n2[3] ? e : c;
    const size = Math.hypot(P[3 * b] - P[3 * d], P[3 * b + 1] - P[3 * d + 1], P[3 * b + 2] - P[3 * d + 2]);
    const off = Math.abs((P[3 * other] - P[3 * b]) * big[0] + (P[3 * other + 1] - P[3 * b + 1]) * big[1] + (P[3 * other + 2] - P[3 * b + 2]) * big[2]);
    if (off > 1e-4 * size) continue;
    const m1 = normal(c, b, e), m2 = normal(c, e, d);
    // both new triangles must face the same way (the quad is convex) and not be nothing
    if (m1[0] * big[0] + m1[1] * big[1] + m1[2] * big[2] < 0.999 || m2[0] * big[0] + m2[1] * big[1] + m2[2] * big[2] < 0.999) continue;
    dropTri(t); dropTri(u);
    T[3 * t] = c; T[3 * t + 1] = b; T[3 * t + 2] = e;
    T[3 * u] = c; T[3 * u + 1] = e; T[3 * u + 2] = d;
    addTri(t); addTri(u);
    queue.push(ek(c, b), ek(b, e), ek(e, d), ek(d, c));
  }
}

export function splitConforming(tris: Float64Array, h: number | ((x: number, y: number, z: number) => number) | { test: EdgeTest }, maxTris = Infinity): Float64Array {
  const test: EdgeTest = typeof h === 'object' ? h.test
    : typeof h === 'number' ? (ax, ay, az, bx, by, bz) => Math.hypot(bx - ax, by - ay, bz - az) > h
    : (ax, ay, az, bx, by, bz) => Math.hypot(bx - ax, by - ay, bz - az) > h((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  const nT0 = tris.length / 9;
  const weld = 1e-9;
  const ids = new Map<string, number>();
  const P: number[] = [];
  const T: number[] = [];
  for (let t = 0; t < nT0; t++) for (let k = 0; k < 3; k++) {
    const o = 9 * t + 3 * k;
    const key = `${Math.round(tris[o] / weld)},${Math.round(tris[o + 1] / weld)},${Math.round(tris[o + 2] / weld)}`;
    let id = ids.get(key);
    if (id === undefined) { id = P.length / 3; ids.set(key, id); P.push(tris[o], tris[o + 1], tris[o + 2]); }
    T.push(id);
  }
  const ek = (i: number, j: number) => (i < j ? i * 4194304 + j : j * 4194304 + i);
  const edgeTris = new Map<number, number[]>();
  const addTri = (t: number) => { for (let k = 0; k < 3; k++) { const e = ek(T[3 * t + k], T[3 * t + (k + 1) % 3]); const l = edgeTris.get(e); if (l) l.push(t); else edgeTris.set(e, [t]); } };
  const dropTri = (t: number) => { for (let k = 0; k < 3; k++) { const e = ek(T[3 * t + k], T[3 * t + (k + 1) % 3]); const l = edgeTris.get(e)!; l.splice(l.indexOf(t), 1); if (!l.length) edgeTris.delete(e); } };
  const len = (i: number, j: number) => Math.hypot(P[3 * i] - P[3 * j], P[3 * i + 1] - P[3 * j + 1], P[3 * i + 2] - P[3 * j + 2]);
  for (let t = 0; t < nT0; t++) addTri(t);
  wellShaped(P, T, edgeTris, ek, addTri, dropTri);   // first: splitting a sliver only makes more slivers
  // heap of edges by length (lazy: an edge that no longer exists is skipped)
  const heap: [number, number, number][] = [];
  const push = (e: [number, number, number]) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] >= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] > heap[m][0]) m = l; if (r < heap.length && heap[r][0] > heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const tooLong = (i: number, j: number, _l: number) => test(P[3 * i], P[3 * i + 1], P[3 * i + 2], P[3 * j], P[3 * j + 1], P[3 * j + 2]);
  for (const e of edgeTris.keys()) { const i = Math.floor(e / 4194304), j = e % 4194304, l = len(i, j); if (tooLong(i, j, l)) push([l, i, j]); }
  let nT = nT0;
  while (heap.length && nT < maxTris) {
    const [, i, j] = pop();
    const owners = edgeTris.get(ek(i, j));
    if (!owners) continue;
    const m = P.length / 3;
    P.push((P[3 * i] + P[3 * j]) / 2, (P[3 * i + 1] + P[3 * j + 1]) / 2, (P[3 * i + 2] + P[3 * j + 2]) / 2);
    for (const t of [...owners]) {
      dropTri(t);
      // the triangle's corners in order, rotated so the split edge is (a, b)
      let k = 0;
      while (!((T[3 * t + k] === i && T[3 * t + (k + 1) % 3] === j) || (T[3 * t + k] === j && T[3 * t + (k + 1) % 3] === i))) k++;
      const a = T[3 * t + k], b = T[3 * t + (k + 1) % 3], c = T[3 * t + (k + 2) % 3];
      T[3 * t] = a; T[3 * t + 1] = m; T[3 * t + 2] = c;
      const u = T.length / 3;
      T.push(m, b, c);
      addTri(t); addTri(u);
      nT++;
      for (const [x, y] of [[a, m], [m, b], [m, c]]) { const l = len(x, y); if (tooLong(x, y, l)) push([l, x, y]); }
    }
  }
  wellShaped(P, T, edgeTris, ek, addTri, dropTri);
  const out = new Float64Array(T.length * 3);
  for (let q = 0; q < T.length; q++) { out[3 * q] = P[3 * T[q]]; out[3 * q + 1] = P[3 * T[q] + 1]; out[3 * q + 2] = P[3 * T[q] + 2]; }
  return out;
}

/** Sharp edges of a triangle mesh (faces meeting at more than `deg`), as segments (6 numbers each). */
export function sharpEdges(tris: Float64Array, deg = 30): Float64Array {
  const key = (o: number) => `${Math.round(tris[o] * 1e9)},${Math.round(tris[o + 1] * 1e9)},${Math.round(tris[o + 2] * 1e9)}`;
  const nrm = (t: number) => { const o = 9 * t; const ux = tris[o + 3] - tris[o], uy = tris[o + 4] - tris[o + 1], uz = tris[o + 5] - tris[o + 2], wx = tris[o + 6] - tris[o], wy = tris[o + 7] - tris[o + 1], wz = tris[o + 8] - tris[o + 2]; const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx]; const l = Math.hypot(n[0], n[1], n[2]) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
  const seen = new Map<string, number>();
  const out: number[] = [];
  const c = Math.cos((deg * Math.PI) / 180);
  for (let t = 0; t < tris.length / 9; t++) for (let k = 0; k < 3; k++) {
    const a = 9 * t + 3 * k, b = 9 * t + 3 * ((k + 1) % 3);
    const ka = key(a), kb = key(b), e = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    const o = seen.get(e);
    if (o === undefined) { seen.set(e, t); continue; }
    const n1 = nrm(o), n2 = nrm(t);
    if (n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2] < c) out.push(tris[a], tris[a + 1], tris[a + 2], tris[b], tris[b + 1], tris[b + 2]);
  }
  return Float64Array.from(out);
}

/** Distance from P to the nearest of the segments (6 numbers each). */
export function distToSegments(x: number, y: number, z: number, s: Float64Array): number {
  return nearestSegment(x, y, z, s)[0];
}
/** [distance, unit direction of that segment (x, y, z)] for the nearest of the segments. */
export function nearestSegment(x: number, y: number, z: number, s: Float64Array): [number, number, number, number] {
  let best = Infinity, bo = -1;
  for (let o = 0; o < s.length; o += 6) {
    const ex = s[o + 3] - s[o], ey = s[o + 4] - s[o + 1], ez = s[o + 5] - s[o + 2];
    const px = x - s[o], py = y - s[o + 1], pz = z - s[o + 2];
    const l2 = ex * ex + ey * ey + ez * ez;
    const u = l2 > 0 ? Math.max(0, Math.min(1, (px * ex + py * ey + pz * ez) / l2)) : 0;
    const d = Math.hypot(px - u * ex, py - u * ey, pz - u * ez);
    if (d < best) { best = d; bo = o; }
  }
  if (bo < 0) return [Infinity, 0, 0, 0];
  const ex = s[bo + 3] - s[bo], ey = s[bo + 4] - s[bo + 1], ez = s[bo + 5] - s[bo + 2], l = Math.hypot(ex, ey, ez) || 1;
  return [best, ex / l, ey / l, ez / l];
}

/**
 * Edge test for panels graded toward sharp edges: across the nearest sharp edge a panel may be at most
 * `scale·(d + offset)` wide (d = distance to that edge), along it `aspect` times that. Air turns fastest
 * across an edge (the suction peak behind a leading edge, the Kutta condition at a trailing edge), and
 * hardly changes along it, so panels there are thin strips — many across the chord, few along the span.
 */
export function gradedEdges(sharp: Float64Array, scale: number, offset: number, aspect: number, maxEdge: number): { test: EdgeTest } {
  return {
    test: (ax, ay, az, bx, by, bz) => {
      const ex = bx - ax, ey = by - ay, ez = bz - az, L = Math.hypot(ex, ey, ez);
      if (L > maxEdge) return true;
      const [d, tx, ty, tz] = nearestSegment((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, sharp);
      if (!isFinite(d)) return false;
      const lim = scale * (d + offset);
      const along = Math.abs(ex * tx + ey * ty + ez * tz), across = Math.sqrt(Math.max(0, L * L - along * along));
      return across > lim || along > aspect * lim;
    },
  };
}
