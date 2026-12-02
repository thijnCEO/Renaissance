// LU factorisation with partial pivoting for the air's equations, in WebAssembly with vector instructions.
// AssemblyScript source of src/core/luWasm.ts; rebuild with scripts/wasm/build.sh after a change.
//
// Blocks of NB columns (Golub & Van Loan §3.4.8): factor the block, solve its rows, then C −= L·U for all the
// rest. That last step is nearly all the work: L and U are copied into tight strips and multiplied 4 rows × 4
// columns at a time with every number held in a register (Goto & van de Geijn 2008).
const NB: i32 = 32;

// @ts-ignore: decorator
@inline function at(A: usize, n: i32, i: i32, j: i32): usize { return A + (((<usize>i) * n + j) << 3); }

/** row[j] −= f · src[j] for j in [j0, j1) */
// @ts-ignore: decorator
@inline function axpy(row: usize, src: usize, f: f64, j0: i32, j1: i32): void {
  const F = f64x2.splat(f);
  let j = j0;
  for (; j + 4 <= j1; j += 4) {
    const o = (<usize>j) << 3;
    v128.store(row + o, f64x2.sub(v128.load(row + o), f64x2.mul(F, v128.load(src + o))));
    v128.store(row + o, f64x2.sub(v128.load(row + o, 16), f64x2.mul(F, v128.load(src + o, 16))), 16);
  }
  for (; j < j1; j++) { const o = (<usize>j) << 3; store<f64>(row + o, load<f64>(row + o) - f * load<f64>(src + o)); }
}

/** A: n×n doubles, row by row; piv: n int32; work: (n·NB + NB·4) doubles of scratch */
export function lu(A: usize, n: i32, piv: usize, work: usize): void {
  const Lp = work, Up = work + (((<usize>n) * NB) << 3);
  for (let k0 = 0; k0 < n; k0 += NB) {
    const k1 = min(n, k0 + NB), nb = k1 - k0;
    for (let k = k0; k < k1; k++) {
      let p = k, mx = Math.abs(load<f64>(at(A, n, k, k)));
      for (let i = k + 1; i < n; i++) { const v = Math.abs(load<f64>(at(A, n, i, k))); if (v > mx) { mx = v; p = i; } }
      store<i32>(piv + ((<usize>k) << 2), p);
      if (p != k) {
        const rk = at(A, n, k, 0), rp = at(A, n, p, 0);
        for (let j = 0; j < n; j++) { const o = (<usize>j) << 3, t = load<f64>(rk + o); store<f64>(rk + o, load<f64>(rp + o)); store<f64>(rp + o, t); }
      }
      let d = load<f64>(at(A, n, k, k));
      if (d == 0) d = 1e-300;
      for (let i = k + 1; i < n; i++) {
        const c = at(A, n, i, k), f = load<f64>(c) / d;
        store<f64>(c, f);
        if (f != 0) axpy(at(A, n, i, 0), at(A, n, k, 0), f, k + 1, k1);
      }
    }
    if (k1 == n) break;
    for (let k = k0 + 1; k < k1; k++) for (let p = k0; p < k; p++) {
      const f = load<f64>(at(A, n, k, p));
      if (f != 0) axpy(at(A, n, k, 0), at(A, n, p, 0), f, k1, n);
    }
    // L in strips of 4 rows: for each p, the four rows' numbers next to one another
    const i4 = k1 + ((n - k1) & ~3), j4 = k1 + ((n - k1) & ~3);
    let w = Lp;
    for (let i = k1; i < i4; i += 4) for (let p = k0; p < k1; p++) {
      store<f64>(w, load<f64>(at(A, n, i, p))); store<f64>(w, load<f64>(at(A, n, i + 1, p)), 8);
      store<f64>(w, load<f64>(at(A, n, i + 2, p)), 16); store<f64>(w, load<f64>(at(A, n, i + 3, p)), 24);
      w += 32;
    }
    for (let j = k1; j < j4; j += 4) {
      w = Up;
      for (let p = k0; p < k1; p++) { const s = at(A, n, p, j); v128.store(w, v128.load(s)); v128.store(w, v128.load(s, 16), 16); w += 32; }
      let l = Lp;
      for (let i = k1; i < i4; i += 4) {
        const r0 = at(A, n, i, j), r1 = r0 + ((<usize>n) << 3), r2 = r1 + ((<usize>n) << 3), r3 = r2 + ((<usize>n) << 3);
        let a0 = v128.load(r0), b0 = v128.load(r0, 16), a1 = v128.load(r1), b1 = v128.load(r1, 16);
        let a2 = v128.load(r2), b2 = v128.load(r2, 16), a3 = v128.load(r3), b3 = v128.load(r3, 16);
        let u = Up;
        for (let p = 0; p < nb; p++) {
          const x = v128.load(u), y = v128.load(u, 16);
          const f0 = v128.load64_splat(l), f1 = v128.load64_splat(l, 8), f2 = v128.load64_splat(l, 16), f3 = v128.load64_splat(l, 24);
          a0 = f64x2.sub(a0, f64x2.mul(f0, x)); b0 = f64x2.sub(b0, f64x2.mul(f0, y));
          a1 = f64x2.sub(a1, f64x2.mul(f1, x)); b1 = f64x2.sub(b1, f64x2.mul(f1, y));
          a2 = f64x2.sub(a2, f64x2.mul(f2, x)); b2 = f64x2.sub(b2, f64x2.mul(f2, y));
          a3 = f64x2.sub(a3, f64x2.mul(f3, x)); b3 = f64x2.sub(b3, f64x2.mul(f3, y));
          u += 32; l += 32;
        }
        v128.store(r0, a0); v128.store(r0, b0, 16); v128.store(r1, a1); v128.store(r1, b1, 16);
        v128.store(r2, a2); v128.store(r2, b2, 16); v128.store(r3, a3); v128.store(r3, b3, 16);
      }
    }
    // what is left over when n isn't a multiple of 4: the last rows in full, the last columns of the others
    for (let i = k1; i < n; i++) {
      const from = i < i4 ? j4 : k1;
      if (from < n) for (let p = k0; p < k1; p++) { const f = load<f64>(at(A, n, i, p)); if (f != 0) axpy(at(A, n, i, 0), at(A, n, p, 0), f, from, n); }
    }
  }
}
