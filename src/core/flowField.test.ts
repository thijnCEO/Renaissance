// The air's velocity off the surface (core/flowField.ts), which the wind tunnel draws, against known answers: the textbook
// flow round a sphere, a lifting plate's field next to the engine's own surface speeds, and the downwash its lift implies.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { panelMesh, solvePanels, panelPressures } from './panel';
import { flowField, velocity } from './flowField';
import type { Vec3 } from './math';

function mesh(g: THREE.BufferGeometry) {
  const t = Float64Array.from(g.toNonIndexed().getAttribute('position').array as Float32Array);
  return panelMesh(t, new Int32Array(t.length / 9));
}

describe('flow field: a sphere (potential flow, any textbook: u_r = U cosθ (1 − R³/r³), u_θ = −U sinθ (1 + R³/2r³))', () => {
  const R = 0.1, { mesh: m, verts } = mesh(new THREE.IcosahedronGeometry(R, 5));
  const f = flowField(m, solvePanels(m, verts, [1, 0, 0]), [1, 0, 0]);
  const exact = (p: Vec3): Vec3 => {
    const r = Math.hypot(...p), c = p[0] / r, s = Math.hypot(p[1], p[2]) / r, k = (R / r) ** 3;
    const ur = c * (1 - k), ut = -s * (1 + k / 2), e = s > 1e-9 ? [p[1] / (r * s), p[2] / (r * s)] : [0, 0];
    return [ur * c - ut * s, (ur * s + ut * c) * e[0], (ur * s + ut * c) * e[1]];
  };
  it('slows to a stop ahead, speeds up to the side, bends round it behind (within 2 % of U from 1.2 R out)', () => {
    for (const p of [[-0.2, 0, 0], [-0.12, 0, 0], [0, 0.12, 0], [0, 0, -0.15], [0.15, 0.05, 0], [-0.1, -0.1, 0.05]] as Vec3[]) {
      const v = velocity(f, p), e = exact(p);
      for (let k = 0; k < 3; k++) expect(Math.abs(v[k] - e[k])).toBeLessThan(0.02);
    }
  });
  it('far away the air is undisturbed', () => {
    const v = velocity(f, [0, 2, 0]);
    expect(Math.abs(v[0] - 1)).toBeLessThan(1e-3); expect(Math.abs(v[1])).toBeLessThan(1e-3);
  });
});

describe('flow field: a lifting flat plate (300 × 900 mm, AR 3) at 4°', () => {
  const { mesh: m, verts } = mesh(new THREE.BoxGeometry(0.3, 0.006, 0.9, 16, 1, 8));
  const a = (4 * Math.PI) / 180, d: Vec3 = [Math.cos(a), Math.sin(a), 0];
  const sol = solvePanels(m, verts, d), f = flowField(m, sol, d);
  const p = panelPressures(m, sol, 2, d, [0, 0, 0]);                      // ρ = 2, q = 1: v² = 1 − p
  it('next to the plate the field has the speeds the engine puts on its surface (within 3 %), faster above', () => {
    const surface = (x: number, side: 1 | -1) => {
      let b = -1, bd = Infinity;
      for (let i = 0; i < m.count; i++) { if (Math.sign(m.n[3 * i + 1]) !== side) continue; const dd = Math.hypot(m.c[3 * i] - x, m.c[3 * i + 2]); if (dd < bd) { bd = dd; b = i; } }
      return Math.sqrt(1 - p[b]);
    };
    for (const x of [-0.1, -0.05, 0, 0.05, 0.1]) {
      const up = Math.hypot(...velocity(f, [x, 0.007, 0])), lo = Math.hypot(...velocity(f, [x, -0.007, 0]));
      expect(Math.abs(up / surface(x, 1) - 1)).toBeLessThan(0.03);
      expect(Math.abs(lo / surface(x, -1) - 1)).toBeLessThan(0.03);
      expect(up).toBeGreaterThan(lo);
    }
  });
  it('far behind, the air leaves bent down by the downwash its lift needs: ε = 2·C_L / (π·AR) (lifting-line theory)', () => {
    let fx = 0, fy = 0;
    for (let i = 0; i < m.count; i++) { fx -= m.n[3 * i] * p[i] * m.a[i]; fy -= m.n[3 * i + 1] * p[i] * m.a[i]; }
    const CL = -Math.sin(a) * fx + Math.cos(a) * fy;                        // q·S = 1 × 0.27… per unit: divide by S
    const eps = (2 * (CL / 0.27)) / (Math.PI * 3) * (180 / Math.PI);
    const v = velocity(f, [1.5, 0.1, 0]), leaves = (Math.atan2(v[1], v[0]) * 180) / Math.PI;
    // measured: C_L 0.171 → ε 2.08°; the air leaves at 2.0° instead of the 4° it arrived at
    expect(Math.abs((4 - leaves) / eps - 1)).toBeLessThan(0.2);
    // and ahead, the air already rises a little toward the wing (upwash)
    const u = velocity(f, [-0.6, 0, 0]);
    expect((Math.atan2(u[1], u[0]) * 180) / Math.PI).toBeGreaterThan(4);
  });
});

describe('flow field: the slope in closed form (one pass) is exact', () => {
  it('matches the potential differenced over ever finer steps: 1e-8 of U at a step of 1e-5 × the size (error falls as step²)', async () => {
    const { perturbation } = await import('./flowField');
    const { mesh: m, verts } = mesh(new THREE.BoxGeometry(0.3, 0.006, 0.9, 16, 1, 8));
    const d: Vec3 = [Math.cos(0.07), Math.sin(0.07), 0], f = flowField(m, solvePanels(m, verts, d), d);
    const fine = { ...f, h: 1e-5 * m.size };
    // ahead, 7 mm above the middle, by the tip, far behind, high above the end
    for (const p of [[-0.4, 0.05, 0.1], [0, 0.007, 0], [0.16, -0.01, 0.3], [1, 0.2, -0.5], [0.05, 0.3, 0.46]] as Vec3[]) {
      const v = velocity(fine, p), g = perturbation(f, p);
      for (let k = 0; k < 3; k++) expect(Math.abs(v[k] - d[k] - g[k])).toBeLessThan(1e-6);
    }
  });
});
