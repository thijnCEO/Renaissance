// The wind tunnel (owner #139, first half #156): the model is held at one point while the wind blows past it.
// Nothing here knows what the model "is": the hold is a joint at a point, the wind is the air the engine already pushes on
// every face with (core/air.ts, core/flow.ts), and the readouts add up exactly the air forces the engine applies.
//
// Axes (the app's convention, World → Lift & drag): the model's nose is its −X end, so the tunnel's wind arrives at the nose
// and blows toward +X. Then, in the tunnel's own fixed axes (a real tunnel balance reads the same way):
//   drag  = air force along the wind (+X)          lift = air force up (+Y)          side = air force to the right (−Z)
//   roll  = moment about the nose axis (−X), + = right wing down
//   pitch = moment about the right-hand axis (−Z), + = nose up
//   yaw   = moment about the down axis (−Y), + = nose right
// Attitude is read the same way from the held body's turn since Play started (yaw, then pitch, then roll: aircraft order).

import * as THREE from 'three';
import type { Vec3 } from '../core/math';

export interface TunnelSetup {
  /** wind speed, m/s (toward +X: the nose is the −X end) */
  speed: number;
  /** each axis free to turn, or locked */
  free: { roll: boolean; pitch: boolean; yaw: boolean };
  /** the attitude it is put at before the wind starts, degrees, aircraft signs (from how it was built): a locked axis is
   *  held there, a free one starts there */
  at?: { roll: number; pitch: number; yaw: number };
}

export interface TunnelReading {
  /** air force, N, tunnel axes */
  lift: number; drag: number; side: number;
  /** air moments about the hold point, N·m (signs as above) */
  roll: number; pitch: number; yaw: number;
  /** the held body's attitude now, degrees */
  attitude: { roll: number; pitch: number; yaw: number };
  /** the model's weight, N (what lift has to match to fly) */
  weight: number;
  /** where it is held (world, mm) and which body holds it */
  hold: Vec3; body: string;
  /** wind speed now, m/s, and dynamic pressure ½ρv², Pa */
  speed: number; q: number;
}

/** Tunnel axes in world coordinates: forward (nose), right, down. Right-handed: forward × right = down. */
export const FORWARD = new THREE.Vector3(-1, 0, 0), RIGHT = new THREE.Vector3(0, 0, -1), DOWN = new THREE.Vector3(0, -1, 0);
/** columns = forward, right, down: turns aircraft axes into world axes */
const B = new THREE.Matrix4().makeBasis(FORWARD, RIGHT, DOWN);
const Bt = B.clone().transpose();

/** Roll, pitch, yaw (degrees, aircraft signs) of a turn since the start (world quaternion). */
export function attitudeOf(q: THREE.Quaternion): { roll: number; pitch: number; yaw: number } {
  // the same turn written in aircraft axes, then split yaw → pitch → roll (three.js 'ZYX': z = down, y = right, x = forward)
  const m = Bt.clone().multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(B);
  const e = new THREE.Euler().setFromRotationMatrix(m, 'ZYX');
  const d = (r: number) => (r * 180) / Math.PI;
  return { roll: d(e.x), pitch: d(e.y), yaw: d(e.z) };
}

/** The turn (world quaternion) that puts a model at this attitude: the inverse of attitudeOf. */
export function turnFor(a: { roll: number; pitch: number; yaw: number }): THREE.Quaternion {
  const r = (d: number) => (d * Math.PI) / 180;
  const m = B.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r(a.roll), r(a.pitch), r(a.yaw), 'ZYX'))).multiply(Bt);
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

/** Which body to hold and where: the heaviest moving body, at the centre of mass of everything that moves (so its own weight
 *  turns nothing about the hold, as on a real tunnel's gimbal). Returns null when nothing moves. */
export function holdOf(bodies: { id: string; anchored: boolean; mass: number; com: Vec3 }[]): { body: string; point: Vec3 } | null {
  const moving = bodies.filter((b) => !b.anchored);
  if (!moving.length) return null;
  const heaviest = moving.reduce((a, b) => (b.mass > a.mass ? b : a));
  const m = moving.reduce((s, b) => s + b.mass, 0);
  const c = [0, 1, 2].map((i) => moving.reduce((s, b) => s + b.mass * b.com[i], 0) / m) as Vec3;
  return { body: heaviest.id, point: c };
}

/** Add up the air on every moving body: force (world, N) and its moment about `hold` (world, N·m). */
export function airAbout(loads: { F: Vec3; M: Vec3; com: Vec3 }[], hold: Vec3): { F: THREE.Vector3; M: THREE.Vector3 } {
  const F = new THREE.Vector3(), M = new THREE.Vector3(), h = new THREE.Vector3(...hold);
  for (const l of loads) {
    const f = new THREE.Vector3(...l.F);
    F.add(f);
    M.add(new THREE.Vector3(...l.M)).add(new THREE.Vector3(...l.com).sub(h).cross(f));
  }
  return { F, M };
}

/** Force and moment (world) as the tunnel's readouts. */
export function inTunnelAxes(F: THREE.Vector3, M: THREE.Vector3) {
  return {
    drag: F.x, lift: F.y, side: F.dot(RIGHT),
    roll: M.dot(FORWARD), pitch: M.dot(RIGHT), yaw: M.dot(DOWN),
  };
}
