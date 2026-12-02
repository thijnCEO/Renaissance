import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { panelMesh, solvePanels, panelPressures, sourceIntegral, solidAngle } from './panel';

const proc = (globalThis as { process?: { env: Record<string, string | undefined> } }).process;
const REPORT = !!proc?.env.REPORT;

function trisOf(g: THREE.BufferGeometry): Float64Array {
  const ng = g.index ? g.toNonIndexed() : g;
  return Float64Array.from(ng.getAttribute('position').array as Float32Array);
}

describe('panel method building blocks', () => {
  it('∫dS/r over a triangle matches brute-force quadrature', () => {
    const v = Float64Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    for (const P of [[0.3, 0.3, 0.2], [2, 1, -0.5], [0.2, 0.1, 0.001], [-1, 3, 0]]) {
      let s = 0; const M = 400;
      for (let i = 0; i < M; i++) for (let j = 0; j < M - i; j++) {
        const x = (i + 1 / 3) / M, y = (j + 1 / 3) / M;
        s += 1 / Math.hypot(P[0] - x, P[1] - y, P[2]) / (2 * M * M);
        if (i + j < M - 1) { const x2 = (i + 2 / 3) / M, y2 = (j + 2 / 3) / M; s += 1 / Math.hypot(P[0] - x2, P[1] - y2, P[2]) / (2 * M * M); }
      }
      const exact = sourceIntegral(P[0], P[1], P[2], v, 0, 0, 0, 1);
      expect(Math.abs(exact - s) / s).toBeLessThan(0.01);
    }
  });

  it('a point inside a closed box sees 4π of solid angle in all', () => {
    const t = trisOf(new THREE.BoxGeometry(1, 2, 3));
    let om = 0;
    for (let k = 0; k < t.length / 9; k++) om += solidAngle(0.1, -0.2, 0.3, t, 9 * k);
    expect(om).toBeCloseTo(4 * Math.PI, 6);
  });
});

describe('panel method: flows with known answers', () => {
  it('a sphere: air speeds up to 1.5× at its sides (Cp = 1 − 2.25 sin²θ)', () => {
    const t = trisOf(new THREE.IcosahedronGeometry(0.1, 3));
    const { mesh, verts } = panelMesh(t, new Int32Array(t.length / 9));
    const sol = solvePanels(mesh, verts, [1, 0, 0]);
    expect(sol.wakes.length).toBe(0);                     // smooth: nothing to shed from
    const p = panelPressures(mesh, sol, 2, [1, 0, 0], [0, 0, 0]);   // ½ρQ² = 1 → p = Cp
    let err = 0, worst = 0;
    for (let i = 0; i < mesh.count; i++) {
      const cosT = mesh.n[3 * i];
      const exact = 1 - 2.25 * (1 - cosT * cosT);
      err += Math.abs(p[i] - exact); worst = Math.max(worst, Math.abs(p[i] - exact));
    }
    if (REPORT) console.log(`sphere ${mesh.count} panels: mean |ΔCp| ${(err / mesh.count).toFixed(3)}, worst ${worst.toFixed(3)}`);
    expect(err / mesh.count).toBeLessThan(0.05);
  });
  it('a rod with air along it: its flat back end, ringed by sharp edges, sheds no wake (sides match the closed rod)', () => {
    // Air leaves every edge round the rod's flat back end; a closed ring of wake can't carry net swirl and
    // leaves the solve without an answer (session 6: sides at Cp +0.65; the turbine's shaft end at 10⁸ × size).
    // Known answer: the closed rod (no wake at all) — slender-body sides at Cp ≈ −0.03 at mid-length.
    const t = trisOf(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 24, 6));
    const { mesh, verts } = panelMesh(t, new Int32Array(t.length / 9));
    const sol = solvePanels(mesh, verts, [0, 1, 0]);
    expect(sol.wakes.length).toBe(0);
    const closed = solvePanels(mesh, verts, [0, 1, 0], undefined, { wakes: [], ties: [] });
    const p = panelPressures(mesh, sol, 2, [0, 1, 0], [0, 0, 0]), pc = panelPressures(mesh, closed, 2, [0, 1, 0], [0, 0, 0]);
    let worst = 0, mid = 0, nMid = 0;
    for (let i = 0; i < mesh.count; i++) {
      worst = Math.max(worst, Math.abs(p[i] - pc[i]));
      if (Math.abs(mesh.n[3 * i + 1]) < 0.5 && Math.abs(mesh.c[3 * i + 1]) < 0.06) { mid += p[i]; nMid++; }
    }
    if (REPORT) console.log(`rod end-on: mid-side Cp ${(mid / nMid).toFixed(3)}, worst |ΔCp| vs closed rod ${worst.toExponential(1)}`);
    expect(worst).toBeLessThan(1e-9);
    expect(mid / nMid).toBeGreaterThan(-0.1);
    expect(mid / nMid).toBeLessThan(0);
  });
});

/** Lift coefficient of a body from panel pressures, air arriving at α (degrees) in the x–y plane. */
function liftOf(t: Float64Array, alphaDeg: number, S: number) {
  const { mesh, verts } = panelMesh(t, new Int32Array(t.length / 9));
  const a = (alphaDeg * Math.PI) / 180, d: [number, number, number] = [Math.cos(a), Math.sin(a), 0];
  const t0 = performance.now();
  const sol = solvePanels(mesh, verts, d);
  const ms = performance.now() - t0;
  const p = panelPressures(mesh, sol, 2, d, [0, 0, 0]);
  let fx = 0, fy = 0;
  for (let i = 0; i < mesh.count; i++) { fx -= mesh.n[3 * i] * p[i] * mesh.a[i]; fy -= mesh.n[3 * i + 1] * p[i] * mesh.a[i]; }
  return { CL: (-Math.sin(a) * fx + Math.cos(a) * fy) / S, CD: (Math.cos(a) * fx + Math.sin(a) * fy) / S, N: mesh.count, wakes: sol.wakes.length, ms };
}
/** Lifting-line / Helmbold lift slope of a flat wing of aspect ratio AR, per radian. */
const slope = (AR: number) => (2 * Math.PI * AR) / (2 + Math.sqrt(AR * AR + 4));

describe('panel method: lift from the shape alone', () => {
  it('a thin flat plate (AR 3) lifts in proportion to its angle, as lifting-line theory says', () => {
    const t = trisOf(new THREE.BoxGeometry(0.3, 0.006, 0.9, 16, 1, 8));
    const rows = [0, 2, 4, 6].map((a) => ({ a, ...liftOf(t, a, 0.27) }));
    if (REPORT) for (const r of rows) console.log(`plate α=${r.a}° CL ${r.CL.toFixed(3)} (theory ${(slope(3) * r.a * Math.PI / 180).toFixed(3)}) CDi ${r.CD.toFixed(4)} N=${r.N} wakes=${r.wakes} ${r.ms.toFixed(0)} ms`);
    expect(Math.abs(rows[0].CL)).toBeLessThan(0.02);
    const th = slope(3) * (4 * Math.PI) / 180;
    // measured 0.73× of theory: the circulation (Kutta–Joukowski) is 0.94×, the rest is lost summing
    // pressures on even-sized panels — a thin plate carries a third of its lift in the first 6 % of chord
    expect(rows[2].CL).toBeGreaterThan(th * 0.6);
    expect(rows[2].CL).toBeLessThan(th * 1.2);
    expect(rows[3].CL / rows[1].CL).toBeGreaterThan(2.7); expect(rows[3].CL / rows[1].CL).toBeLessThan(3.3);
  });
});

import { buildGeometry } from '../viewport/geometry';
/** A profile part's real mesh (as the app builds it), metres. */
function profileTris(code: string, chord: number, length: number): Float64Array {
  const g = buildGeometry({ kind: 'profile', length, outline: { from: 'naca', code, chord } }, { hollow: false, wall: 1, openEnds: false });
  const t = trisOf(g);
  for (let i = 0; i < t.length; i++) t[i] /= 1000;
  return t;
}
describe.runIf(REPORT)('panel spike: profiles', () => {
  it('NACA 0006 and 2412 at AR 3', () => {
    for (const code of ['0006', '2412']) {
      const t = profileTris(code, 300, 900);
      const bb = [0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < t.length; i += 3) { lo = Math.min(lo, t[i]); hi = Math.max(hi, t[i]); } return (hi - lo).toFixed(3); });
      console.log(code, 'bbox', bb.join(' × '), 'tris', t.length / 9);
      for (const a of [-2, 0, 4, 8]) { const r = liftOf(t, a, 0.27); console.log(`  α=${a}° CL ${r.CL.toFixed(3)} (flat-plate theory ${(slope(3) * a * Math.PI / 180).toFixed(3)}) CDi ${r.CD.toFixed(4)} N=${r.N} wakes=${r.wakes} ${r.ms.toFixed(0)} ms`); }
    }
  });
});

describe('panel method: spinning parts meet the air of their own motion (helical wakes)', () => {
  // A plate far out on a spinning arm meets almost uniform air: its own speed Rω sideways plus a slow
  // wind along the axis. Lift must equal the lift of the same plate meeting that air in a straight line.
  // This settles the signs of the spin terms (a wrong sign would turn lift into push-down or none).
  it('a plate 20 m out on a spinning arm lifts like the same plate in straight air', () => {
    const a = (4 * Math.PI) / 180, R = 20;
    const base = trisOf(new THREE.BoxGeometry(0.3, 0.006, 0.9, 16, 1, 8));
    const straight = liftOf(base, 4, 0.27).CL;
    const t = Float64Array.from(base);
    for (let i = 2; i < t.length; i += 3) t[i] += R;              // span along z, centred 20 m from the y axis
    const { mesh, verts } = panelMesh(t, new Int32Array(t.length / 9));
    // air at the plate: Q (along the axis, +y) + r × ω = sin a ŷ + R ẑ × ω ŷ = sin a ŷ − Rω x̂  →  want cos a x̂
    const Q: [number, number, number] = [0, Math.sin(a), 0], w: [number, number, number] = [0, -Math.cos(a) / R, 0];
    const dir: [number, number, number] = [0, 1, 0], spin: [number, number, number] = [0, w[1] / Math.sin(a), 0];
    const sol = solvePanels(mesh, verts, dir, undefined, undefined, spin);
    const p = panelPressures(mesh, sol, 2, Q, w);
    let fx = 0, fy = 0;
    for (let i = 0; i < mesh.count; i++) { fx -= mesh.n[3 * i] * p[i] * mesh.a[i]; fy -= mesh.n[3 * i + 1] * p[i] * mesh.a[i]; }
    const CL = (-Math.sin(a) * fx + Math.cos(a) * fy) / 0.27;
    // and the same arm with a straight (wrong) wake: the trailing edge sheds along the axis, not along the air
    const wrong = solvePanels(mesh, verts, dir);
    const pw = panelPressures(mesh, wrong, 2, Q, w);
    let gx = 0, gy = 0;
    for (let i = 0; i < mesh.count; i++) { gx -= mesh.n[3 * i] * pw[i] * mesh.a[i]; gy -= mesh.n[3 * i + 1] * pw[i] * mesh.a[i]; }
    const CLw = (-Math.sin(a) * gx + Math.cos(a) * gy) / 0.27;
    if (REPORT) console.log(`spinning arm: CL ${CL.toFixed(3)} (straight air ${straight.toFixed(3)}), wakes ${sol.wakes.length}; with a straight wake along the axis CL ${CLw.toFixed(3)}, wakes ${wrong.wakes.length}`);
    expect(sol.wakes.length).toBeGreaterThan(0);
    expect(Math.abs(CL / straight - 1)).toBeLessThan(0.08);
  });
});
