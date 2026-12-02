import { describe, it, expect } from 'vitest';
import { decimate, pointTriangle } from './decimate';
import { unionSkin, matterParts } from './cuts';
import { worldMatrix } from '../viewport/interference';
import { turbineExample } from '../app/examples';
import type { Part } from './model';
import { buildGeometry } from '../viewport/geometry';
import type { Shape } from './shapes';

const soup = (shape: Shape) => {
  const g = buildGeometry(shape, { hollow: false, wall: 0 } as never);
  const p = g.getAttribute('position'), idx = g.getIndex();
  const n = idx ? idx.count : p.count, out = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) { const j = idx ? idx.getX(i) : i; out[3 * i] = p.getX(j); out[3 * i + 1] = p.getY(j); out[3 * i + 2] = p.getZ(j); }
  return out;
};
const volume = (t: Float64Array) => { let v = 0; for (let i = 0; i < t.length; i += 9) v += (t[i] * (t[i + 4] * t[i + 8] - t[i + 5] * t[i + 7]) - t[i + 1] * (t[i + 3] * t[i + 8] - t[i + 5] * t[i + 6]) + t[i + 2] * (t[i + 3] * t[i + 7] - t[i + 4] * t[i + 6])) / 6; return v; };
const closed = (t: Float64Array) => {
  const k = (o: number) => `${t[o].toFixed(6)},${t[o + 1].toFixed(6)},${t[o + 2].toFixed(6)}`;
  const e = new Map<string, number>();
  for (let i = 0; i < t.length; i += 9) for (let j = 0; j < 3; j++) { const a = k(i + 3 * j), b = k(i + 3 * ((j + 1) % 3)); e.set(`${a}>${b}`, (e.get(`${a}>${b}`) ?? 0) + 1); }
  for (const [key, c] of e) { const [a, b] = key.split('>'); if (c !== 1 || e.get(`${b}>${a}`) !== 1) return false; }
  return true;
};

describe('decimate: fewer panels, same shape', () => {
  it('a 72-sided Ø9 shaft keeps its shape within the tolerance with far fewer triangles', () => {
    const t = soup({ kind: 'cylinder', radius: 4.5, length: 80 } as Shape);
    const d = decimate(t, 0.05);
    // every corner still on the surface of the round rod (radius 4.5 within the 0.05 mm tolerance, inside)
    let worst = 0;
    for (let i = 0; i < d.length; i += 3) { const r = Math.hypot(d[i], d[i + 2]); if (Math.abs(d[i + 1]) < 39.99) worst = Math.max(worst, Math.abs(r - 4.5)); }
    const v0 = volume(t), v1 = volume(d), exact = Math.PI * 4.5 ** 2 * 80;
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.REPORT) console.log(`shaft: ${t.length / 9} → ${d.length / 9} triangles, volume ${(v0 / exact).toFixed(4)} → ${(v1 / exact).toFixed(4)} of πr²L`);
    expect(d.length / 9).toBeLessThan(t.length / 9 / 3);
    expect(worst).toBeLessThan(1e-6);           // corners only merge onto existing corners: still on the rod
    expect(Math.abs(v1 / exact - 1)).toBeLessThan(0.03);
    expect(closed(d)).toBe(true);
  });
  it('a box is already as simple as it gets: unchanged volume, still closed', () => {
    const t = soup({ kind: 'box', width: 40, height: 200, depth: 2, fillet: 0 } as Shape);
    const d = decimate(t, 0.05);
    expect(volume(d)).toBeCloseTo(40 * 200 * 2, 3);
    expect(closed(d)).toBe(true);
  });
  it('a tighter tolerance keeps more sides on a bigger round', () => {
    const t = soup({ kind: 'cylinder', radius: 15, length: 10 } as Shape);
    const coarse = decimate(t, 0.5).length, fine = decimate(t, 0.05).length;
    expect(fine).toBeGreaterThan(coarse);
  });
  it('keeps its promise on a real fused skin: every original corner within the tolerance (turbine rotor)', { timeout: 60000 }, () => {
    // Session 6: merging two corners also reshapes the triangles of their neighbours; their swallowed
    // corners weren't re-checked and the shaft's skin crept 2.4 mm from a 0.25 mm promise (324 skin faces
    // then lay outside every part). Measured here brute-force, both blade pitches.
    for (const pitch of [0, 30]) {
      const p = turbineExample({ pitchDeg: pitch });
      const ids = ['shaft', 'stopFront', 'stopBack', 'hub', 'blade0', 'blade1', 'blade2'];
      const parts = matterParts(p).filter((x) => ids.includes(x.id)) as Part[];
      const t = unionSkin(p, parts, (x) => worldMatrix(p, x.id).elements)!;
      const tol = 0.25, d = decimate(t, tol);
      let worst = 0;
      for (let i = 0; i < t.length; i += 3) {
        let best = Infinity;
        for (let f = 0; f < d.length && best > tol; f += 9) best = Math.min(best, pointTriangle(t[i], t[i + 1], t[i + 2], d, f));
        worst = Math.max(worst, best);
      }
      if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.REPORT) console.log(`rotor skin (pitch ${pitch}°): ${t.length / 9} → ${d.length / 9} triangles, worst corner off the new surface ${worst.toFixed(3)} mm (tolerance ${tol})`);
      expect(worst).toBeLessThanOrEqual(tol * 1.0001);
      expect(closed(d)).toBe(true);
    }
  });
});

import { splitConforming } from './decimate';
describe('splitConforming: finer panels without cracks', () => {
  it('splits a box until no edge is longer than h, and stays closed (no T-junctions)', () => {
    const t = soup({ kind: 'box', width: 40, height: 200, depth: 2, fillet: 0 } as Shape);
    const d = splitConforming(t, 20);
    let longest = 0;
    for (let i = 0; i < d.length; i += 9) for (let k = 0; k < 3; k++) { const a = i + 3 * k, b = i + 3 * ((k + 1) % 3); longest = Math.max(longest, Math.hypot(d[a] - d[b], d[a + 1] - d[b + 1], d[a + 2] - d[b + 2])); }
    expect(longest).toBeLessThanOrEqual(20);
    expect(closed(d)).toBe(true);
    expect(volume(d)).toBeCloseTo(40 * 200 * 2, 3);
  });
});
