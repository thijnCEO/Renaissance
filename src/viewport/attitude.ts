// Aircraft attitude (heading / pitch / roll) from a world rotation matrix.
// World frame: +X = nose (forward), +Y = up, +Z = right wing (X × Y = Z).

import type { Mat3 } from '../core/math';

export interface Attitude {
  /** degrees, positive = turning right (toward +Z), 0..360 */
  heading: number;
  /** degrees, positive = nose up */
  pitch: number;
  /** degrees, positive = right wing down */
  roll: number;
}

export function attitudeFromMatrix(R: Mat3): Attitude {
  // columns of R are the body axes in world space
  const f = [R[0], R[3], R[6]]; // body forward (+X)
  const u = [R[1], R[4], R[7]]; // body up (+Y)
  const r = [R[2], R[5], R[8]]; // body right (+Z)
  const pitch = (Math.asin(Math.max(-1, Math.min(1, f[1]))) * 180) / Math.PI;
  let heading = (Math.atan2(f[2], f[0]) * 180) / Math.PI;
  if (heading < 0) heading += 360;
  const roll = (Math.atan2(-r[1], u[1]) * 180) / Math.PI;
  return { heading, pitch, roll };
}
