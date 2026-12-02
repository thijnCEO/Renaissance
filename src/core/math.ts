// Minimal, dependency-free linear algebra for the physics core.
// Kept separate from three.js so the core can run anywhere (tests, Electron main, workers).

export type Vec3 = [number, number, number];
/** Row-major 3x3 matrix. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

export const v3 = {
  add: (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a: Vec3) => Math.hypot(a[0], a[1], a[2]),
  zero: (): Vec3 => [0, 0, 0],
};

export const m3 = {
  zero: (): Mat3 => [0, 0, 0, 0, 0, 0, 0, 0, 0],
  identity: (): Mat3 => [1, 0, 0, 0, 1, 0, 0, 0, 1],
  diag: (x: number, y: number, z: number): Mat3 => [x, 0, 0, 0, y, 0, 0, 0, z],
  add: (a: Mat3, b: Mat3): Mat3 => a.map((v, i) => v + b[i]) as Mat3,
  sub: (a: Mat3, b: Mat3): Mat3 => a.map((v, i) => v - b[i]) as Mat3,
  scale: (a: Mat3, s: number): Mat3 => a.map((v) => v * s) as Mat3,
  mul: (a: Mat3, b: Mat3): Mat3 => {
    const r = m3.zero();
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    return r;
  },
  transpose: (a: Mat3): Mat3 => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]],
  mulVec: (a: Mat3, v: Vec3): Vec3 => [
    a[0] * v[0] + a[1] * v[1] + a[2] * v[2],
    a[3] * v[0] + a[4] * v[1] + a[5] * v[2],
    a[6] * v[0] + a[7] * v[1] + a[8] * v[2],
  ],
  outer: (a: Vec3, b: Vec3): Mat3 => [
    a[0] * b[0], a[0] * b[1], a[0] * b[2],
    a[1] * b[0], a[1] * b[1], a[1] * b[2],
    a[2] * b[0], a[2] * b[1], a[2] * b[2],
  ],
  trace: (a: Mat3) => a[0] + a[4] + a[8],
  /** R * A * R^T — rotate a tensor into another frame. */
  rotateTensor: (R: Mat3, A: Mat3): Mat3 => m3.mul(m3.mul(R, A), m3.transpose(R)),
};

/** Rotation matrix from XYZ Euler angles in degrees (same convention as three.js 'XYZ'). */
export function rotationFromEulerDeg(e: Vec3): Mat3 {
  const [x, y, z] = e.map((d) => (d * Math.PI) / 180);
  const a = Math.cos(x), b = Math.sin(x);
  const c = Math.cos(y), d = Math.sin(y);
  const ee = Math.cos(z), f = Math.sin(z);
  const ae = a * ee, af = a * f, be = b * ee, bf = b * f;
  // Matches THREE.Matrix4.makeRotationFromEuler for order 'XYZ'
  return [
    c * ee, -c * f, d,
    af + be * d, ae - bf * d, -b * c,
    bf - ae * d, be + af * d, a * c,
  ];
}

/** Eigenvalues of a symmetric 3x3 matrix (Jacobi iteration), sorted ascending. */
export function symmetricEigenvalues(A: Mat3): Vec3 {
  const a = [
    [A[0], A[1], A[2]],
    [A[3], A[4], A[5]],
    [A[6], A[7], A[8]],
  ];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2;
    if (off < 1e-30) break;
    for (let p = 0; p < 2; p++) {
      for (let q = p + 1; q < 3; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < 3; k++) {
          const akp = a[k][p], akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < 3; k++) {
          const apk = a[p][k], aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
      }
    }
  }
  return [a[0][0], a[1][1], a[2][2]].sort((x, y) => x - y) as Vec3;
}

/** Eigen-decomposition of a symmetric 3x3 matrix: A = V·diag(values)·Vᵀ (columns of V are the eigenvectors). */
export function symmetricEigen(A: Mat3): { values: Vec3; vectors: Mat3 } {
  const a = [[A[0], A[1], A[2]], [A[3], A[4], A[5]], [A[6], A[7], A[8]]];
  const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 60; sweep++) {
    if (a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2 < 1e-30) break;
    for (let p = 0; p < 2; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(a[p][q]) < 1e-300) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const kp = a[k][p], kq = a[k][q]; a[k][p] = c * kp - s * kq; a[k][q] = s * kp + c * kq; }
      for (let k = 0; k < 3; k++) { const pk = a[p][k], qk = a[q][k]; a[p][k] = c * pk - s * qk; a[q][k] = s * pk + c * qk; }
      for (let k = 0; k < 3; k++) { const kp = V[k][p], kq = V[k][q]; V[k][p] = c * kp - s * kq; V[k][q] = s * kp + c * kq; }
    }
  }
  // make it a proper rotation (det = +1)
  const det = V[0][0] * (V[1][1] * V[2][2] - V[1][2] * V[2][1]) - V[0][1] * (V[1][0] * V[2][2] - V[1][2] * V[2][0]) + V[0][2] * (V[1][0] * V[2][1] - V[1][1] * V[2][0]);
  if (det < 0) for (let k = 0; k < 3; k++) V[k][2] = -V[k][2];
  return { values: [a[0][0], a[1][1], a[2][2]], vectors: [V[0][0], V[0][1], V[0][2], V[1][0], V[1][1], V[1][2], V[2][0], V[2][1], V[2][2]] };
}
