import { describe, expect, it } from 'vitest';
import { luFactor, luFactorPlain, luSolve } from './panel';

/** repeatable pseudo-random numbers in −1…1 */
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) | 0; return seed / 2 ** 31; };

describe('solving the air’s equations', () => {
  it('gives back the x we started from, for every size round the block edges', () => {
    for (const n of [1, 2, 7, 31, 32, 33, 40, 64, 65, 97, 300, 321]) {
      const r = rng(n), A = new Float64Array(n * n), x = new Float64Array(n), b = new Float64Array(n);
      for (let i = 0; i < n * n; i++) A[i] = r();
      for (let i = 0; i < n; i++) x[i] = r();
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) b[i] += A[i * n + j] * x[j];
      const piv = luFactor(A, n);
      luSolve(A, n, piv, b);
      let worst = 0; for (let i = 0; i < n; i++) worst = Math.max(worst, Math.abs(b[i] - x[i]));
      expect(worst, `n = ${n}`).toBeLessThan(1e-8);
    }
  });
  it('the vector routine picks the same pivots and the same numbers as the plain loop', () => {
    const n = 203, r = rng(5), A = new Float64Array(n * n).map(() => r()), B = A.slice();
    expect([...luFactor(A, n)]).toEqual([...luFactorPlain(B, n)]);
    let worst = 0; for (let i = 0; i < n * n; i++) worst = Math.max(worst, Math.abs(A[i] - B[i]));
    expect(worst).toBeLessThan(1e-10);
  });
  it('swaps rows when the diagonal is zero', () => {
    const A = Float64Array.from([0, 2, 1, 1, 0, 0, 3, 1, 4]), b = Float64Array.from([7, 1, 17]); // x = 1, 2, 3
    luSolve(A, 3, luFactor(A, 3), b);
    expect([...b].map((v) => +v.toFixed(12))).toEqual([1, 2, 3]);
  });
});
