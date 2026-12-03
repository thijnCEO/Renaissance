import { describe, it, expect } from 'vitest';
import { dragEnd, pathLen, resample, straight, withLength } from './looseLine';
import type { Vec3 } from './math';

const d = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('a loose line as it lies (owner #136)', () => {
  const line = straight([0, 1, 0], [1, 0, 0], 500);

  it('placed straight: 500 mm in 25 pieces of 20 mm', () => {
    expect(line.length).toBe(26);
    expect(pathLen(line)).toBeCloseTo(500, 6);
    expect(line[25]).toEqual([500, 1, 0]);
  });

  it('both ends loose: drag one end and the rest follows, the line keeps its length', () => {
    const p = dragEnd(line, 1, [700, 1, 300], false);
    expect(p[25]).toEqual([700, 1, 300]);
    expect(pathLen(p)).toBeCloseTo(500, 2);
    // the far end was pulled along toward the dragged one (it was 500 away, now it is closer than the line is long)
    expect(d(p[0], p[25])).toBeLessThanOrEqual(500 + 1e-6);
    expect(p[0][0]).toBeGreaterThan(0);
  });

  it('one end tied: the tie stays; within reach the dragged end goes where it is put', () => {
    const p = dragEnd(line, 1, [300, 200, 0], true);
    expect(p[0]).toEqual([0, 1, 0]);
    expect(d(p[25], [300, 200, 0])).toBeLessThan(0.05);
    expect(pathLen(p)).toBeCloseTo(500, 1);
  });

  it('one end tied: pulled further than the line is long, it lies straight from the tie toward the pull, 500 mm', () => {
    const p = dragEnd(line, 1, [0, 1, 900], true);
    expect(p[0]).toEqual([0, 1, 0]);
    expect(p[25][2]).toBeCloseTo(500, 2);
    expect(Math.abs(p[25][0]) + Math.abs(p[25][1] - 1)).toBeLessThan(1e-6);
  });

  it('made longer or shorter: the loose end moves, the length is what was asked', () => {
    const longer = withLength(line, 650, 1), shorter = withLength(line, 300, 1), other = withLength(line, 300, 0);
    expect(pathLen(longer)).toBeCloseTo(650, 6);
    expect(longer[0]).toEqual([0, 1, 0]);
    expect(longer.at(-1)![0]).toBeCloseTo(650, 6);
    expect(pathLen(shorter)).toBeCloseTo(300, 6);
    expect(shorter.at(-1)![0]).toBeCloseTo(300, 6);
    expect(other.at(-1)![0]).toBeCloseTo(500, 6);                    // end b stays; a moves in
    expect(other[0][0]).toBeCloseTo(200, 6);
  });

  it('resampled: same ends, equal pieces', () => {
    const r = resample([[0, 0, 0], [100, 0, 0], [100, 100, 0]], 4);
    expect(r[0]).toEqual([0, 0, 0]);
    expect(r[4]).toEqual([100, 100, 0]);
    expect(r[2]).toEqual([100, 0, 0]);
  });
});
