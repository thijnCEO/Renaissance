// The wind tunnel in 3D (engine track, owner #139 second half, #160 "keep it optimized"): the smoke lines traced through the
// solved air (core/streamlines.ts, traced in a helper thread) and the camera locks (front, side, top, chase).
// Lines are coloured by the air's speed: sanguine where it is slower than the wind, plain ink at the wind's speed, teal where
// it is faster. Puffs ride along each line at the air's own pace (slowed down so the eye can follow): they bunch where the
// air slows and spread where it speeds up. Built once per new set of lines; each frame only moves the puffs.

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { activeSim, usePlay, useSmoke, useTunnel } from '../sim/controller';
import type { SmokeLine } from '../core/streamlines';
import { theme3d } from './theme3d';

/** puffs per line */
const PUFFS = 14;
/** seconds the slowed puffs take to cross the model and its wake once */
const CROSS_S = 5;

/** how much the puffs are slowed: real air at 20 m/s crosses a 1 m model in 1/20 s, far too quick to see */
export function smokeSlowdown(lines: SmokeLine[] | null, wind: number): number {
  if (!lines?.length || !(wind > 0)) return 1;
  let T = 0;
  for (const l of lines) T = Math.max(T, l.time[l.time.length - 1] / wind);
  return Math.max(1, CROSS_S / Math.max(T, 1e-6));
}

function colourOf(speed: number, slow: THREE.Color, mid: THREE.Color, fast: THREE.Color, out: THREE.Color) {
  // 0.5× and below: slow colour; 1×: mid; 1.5× and above: fast colour
  return speed < 1 ? out.copy(slow).lerp(mid, Math.max(0, (speed - 0.5) / 0.5)) : out.copy(mid).lerp(fast, Math.min(1, (speed - 1) / 0.5));
}

export function TunnelScene() {
  const on = useTunnel((s) => s.on);
  const smoke = useTunnel((s) => s.smoke);
  const status = usePlay((s) => s.status);
  const playing = status === 'playing' || status === 'paused';
  if (!on || !playing) return null;
  return (
    <>
      {smoke && <Smoke />}
      <CameraLock />
    </>
  );
}

function Smoke() {
  const { lines, wind } = useSmoke();
  const built = useMemo(() => {
    if (!lines?.length) return null;
    const slow = new THREE.Color(theme3d.sanguine), mid = new THREE.Color(theme3d.text2), fast = new THREE.Color(theme3d.instrument), c = new THREE.Color();
    // all lines in one geometry (one draw call): segments between neighbouring points
    let n = 0;
    for (const l of lines) n += Math.max(0, l.points.length / 3 - 1);
    const pos = new Float32Array(n * 6), col = new Float32Array(n * 6);
    let k = 0;
    for (const l of lines) {
      const m = l.points.length / 3;
      for (let i = 0; i + 1 < m; i++, k++) {
        pos.set(l.points.subarray(3 * i, 3 * i + 6), 6 * k);
        colourOf(l.speed[i], slow, mid, fast, c); col[6 * k] = c.r; col[6 * k + 1] = c.g; col[6 * k + 2] = c.b;
        colourOf(l.speed[i + 1], slow, mid, fast, c); col[6 * k + 3] = c.r; col[6 * k + 4] = c.g; col[6 * k + 5] = c.b;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lines.length * PUFFS * 3), 3));
    return { g, pg };
  }, [lines]);
  useEffect(() => () => { built?.g.dispose(); built?.pg.dispose(); }, [built]);
  const slowdown = useMemo(() => smokeSlowdown(lines, wind), [lines, wind]);
  const clock = useRef(0);
  useFrame((_, dt) => {
    if (!built || !lines || !(wind > 0)) return;
    clock.current += Math.min(dt, 0.1) / slowdown;
    const a = built.pg.getAttribute('position') as THREE.BufferAttribute, out = a.array as Float32Array;
    let k = 0;
    for (const l of lines) {
      const m = l.time.length, T = l.time[m - 1] / wind;
      for (let p = 0; p < PUFFS; p++, k++) {
        if (!(T > 0) || m < 2) { out[3 * k] = out[3 * k + 1] = out[3 * k + 2] = NaN; continue; }
        // where the air from this nozzle is now, (clock + p·T/PUFFS) seconds after leaving it (at 1 m/s times scale by 1/wind)
        const t = (((clock.current + (p * T) / PUFFS) % T) + T) % T * wind;
        let lo = 0, hi = m - 1;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (l.time[mid] <= t) lo = mid; else hi = mid; }
        const f = l.time[hi] > l.time[lo] ? (t - l.time[lo]) / (l.time[hi] - l.time[lo]) : 0;
        for (let j = 0; j < 3; j++) out[3 * k + j] = l.points[3 * lo + j] + f * (l.points[3 * hi + j] - l.points[3 * lo + j]);
      }
    }
    a.needsUpdate = true;
  });
  if (!built) return null;
  return (
    <group renderOrder={2}>
      <lineSegments geometry={built.g} frustumCulled={false}>
        <lineBasicMaterial vertexColors transparent opacity={0.55} depthWrite={false} />
      </lineSegments>
      <points geometry={built.pg} frustumCulled={false}>
        <pointsMaterial color={theme3d.text1} size={5} sizeAttenuation={false} transparent opacity={0.9} depthWrite={false} />
      </points>
    </group>
  );
}

/** The camera locked to the model: from ahead (looking down the wind at the nose), the side (nose to the left, wind
 *  left to right), above, or riding behind the held part as it turns (chase). Free: the usual orbiting. */
function CameraLock() {
  const view = useTunnel((s) => s.view);
  const { camera, controls } = useThree();
  const placed = useRef<string | null>(null);
  const c = controls as unknown as { target: THREE.Vector3; enableRotate: boolean; enablePan: boolean; update?: () => void } | null;
  useEffect(() => {
    placed.current = null;
    if (c) { c.enableRotate = view === 'free'; c.enablePan = view === 'free'; }
    return () => { if (c) { c.enableRotate = true; c.enablePan = true; } };
  }, [view, c]);
  const q = useMemo(() => new THREE.Quaternion(), []), off = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (view === 'free') return;
    const r = usePlay.getState().tunnel, lines = useSmoke.getState().lines;
    if (!r) return;
    const hold = new THREE.Vector3(...r.hold);
    // distance: 2.5 × the model's size (from the smoke rake's reach), else 2 m
    let size = 800;
    if (lines?.length) { let lo = Infinity, hi = -Infinity; for (const l of lines) { lo = Math.min(lo, l.points[1], l.points[2]); hi = Math.max(hi, l.points[1], l.points[2]); } if (hi > lo) size = hi - lo; }
    const D = 2.5 * size;
    if (view === 'chase') {
      // behind (downwind, +X) and a little above, turning with the held part
      const sim = activeSim(), i = sim ? sim.info.bodies.findIndex((b) => b.id === r.body) : -1;
      if (sim && i >= 0) { const o = i * 7, a = sim.poses; q.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6]); } else q.identity();
      off.set(D, 0.35 * D, 0).applyQuaternion(q);
      camera.position.copy(hold).add(off);
      camera.up.set(0, 1, 0).applyQuaternion(q);
    } else {
      if (placed.current === view) { c?.target.copy(hold); return; }
      placed.current = view;
      camera.up.set(0, 1, 0);
      if (view === 'front') off.set(-D, 0, 0);
      else if (view === 'side') off.set(0, 0, D);
      else { off.set(0, D, 0); camera.up.set(1, 0, 0); }
      camera.position.copy(hold).add(off);
    }
    camera.lookAt(hold);
    if (c) { c.target.copy(hold); c.update?.(); }
  });
  useEffect(() => () => { camera.up.set(0, 1, 0); }, [camera]);
  return null;
}
