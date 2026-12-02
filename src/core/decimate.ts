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
export function decimate(tris: Float64Array, tol: number, opts: { minTris?: number } = {}): Float64Array {
  const nT0 = tris.length / 9;
  if (nT0 < 8) return tris;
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
  const fan = new Float64Array(9 * 64);
  /** the triangles around u and v after merging them at p (the two across the edge disappear) */
  const fanOf = (u: number, v: number, x: number, y: number, z: number) => {
    let n = 0;
    for (const s of [u, v]) for (const t of vtris[s]) {
      if (s === v && vtris[u].has(t)) continue;
      if (vtris[u].has(t) && vtris[v].has(t)) continue;
      if (n >= 64) return -1;
      for (let k = 0; k < 3; k++) {
        const w = T[3 * t + k], o = 9 * n + 3 * k;
        if (w === u || w === v) { fan[o] = x; fan[o + 1] = y; fan[o + 2] = z; } else { fan[o] = pos[3 * w]; fan[o + 1] = pos[3 * w + 1]; fan[o + 2] = pos[3 * w + 2]; }
      }
      n++;
    }
    return n;
  };
  /** best place for the merged corner (one of the two ends or the middle: no new points off the surface) */
  const plan = (u: number, v: number): [number, number, number, number] | null => {
    if (pinned[u] && pinned[v]) return null;
    const cands: [number, number, number][] = [];
    if (!pinned[v]) cands.push([pos[3 * u], pos[3 * u + 1], pos[3 * u + 2]]);
    if (!pinned[u]) cands.push([pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]]);
    if (!pinned[u] && !pinned[v]) cands.push([(pos[3 * u] + pos[3 * v]) / 2, (pos[3 * u + 1] + pos[3 * v + 1]) / 2, (pos[3 * u + 2] + pos[3 * v + 2]) / 2]);
    let best: [number, number, number, number] | null = null;
    for (const [x, y, z] of cands) {
      const nf = fanOf(u, v, x, y, z);
      if (nf <= 0) continue;
      let worst = 0;
      for (const list of [absorbed[u], absorbed[v]]) for (const i of list) {
        let d = Infinity;
        for (let f = 0; f < nf && d > 1e-12; f++) d = Math.min(d, pointTriangle(orig[3 * i], orig[3 * i + 1], orig[3 * i + 2], fan, 9 * f));
        if (d > worst) worst = d;
        if (worst > tol) break;
      }
      if (!best || worst < best[3]) best = [x, y, z, worst];
    }
    return best;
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
  const consider = (u: number, v: number) => {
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

/** Distance from point P to triangle t[o..o+9] (Ericson, Real-Time Collision Detection §5.1.5). */
function pointTriangle(px: number, py: number, pz: number, t: Float64Array, o: number): number {
  const ax = t[o], ay = t[o + 1], az = t[o + 2];
  const abx = t[o + 3] - ax, aby = t[o + 4] - ay, abz = t[o + 5] - az;
  const acx = t[o + 6] - ax, acy = t[o + 7] - ay, acz = t[o + 8] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const at = (x: number, y: number, z: number) => Math.hypot(px - x, py - y, pz - z);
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
