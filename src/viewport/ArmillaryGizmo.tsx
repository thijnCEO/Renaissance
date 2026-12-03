// The Renaissance manipulator: engraved axis arrows for moving, and three
// armillary rings with degree ticks for rotating — labelled with the aircraft
// names (roll / yaw / pitch) so the meaning of each ring is obvious.

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import { theme3d } from './theme3d';
import { useStore } from '../app/store';

export type GizmoMode = 'translate' | 'rotate';
export type GizmoDelta =
  | { kind: 'translate'; delta: THREE.Vector3 }
  | { kind: 'rotate'; axis: THREE.Vector3; angle: number };

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const AXIS_NAMES = ['X', 'Y', 'Z'] as const;
/** Aircraft names for rotation about each world axis (+X nose, +Y up, +Z right wing). */
const RING_NAMES = ['Roll', 'Yaw', 'Pitch'];
const PIXELS = 118; // on-screen radius of the gizmo
const RING_R = 0.86;

type Handle = { type: 'axis' | 'plane' | 'ring'; i: number };
const key = (h: Handle | null) => (h ? `${h.type}${h.i}` : '');

interface DragState {
  handle: Handle;
  plane: THREE.Plane;
  center: THREE.Vector3;
  start: THREE.Vector3;
  lastAngle: number;
  total: number;
}

export interface SnapTarget { p: THREE.Vector3; name: string }

export function ArmillaryGizmo({
  position, mode, onStart, onDrag, onEnd, snapTargets = [], limit,
}: {
  /** how far a move gets before something is in the way (⌘ held: `through`, it isn't stopped) */
  limit?: (delta: THREE.Vector3, through: boolean) => { delta: THREE.Vector3; hit: string | null };
  position: THREE.Vector3;
  mode: GizmoMode;
  /** centres of other parts: moving items softly snap into line with them */
  snapTargets?: SnapTarget[];
  /** altKey: ⌥ held when the drag started (detach from rigidly joined parts) */
  onStart: (mods: { altKey: boolean }) => void;
  onDrag: (d: GizmoDelta) => void;
  onEnd: () => void;
}) {
  const group = useRef<THREE.Group>(null);
  const { camera, size, controls } = useThree();
  const [hover, setHover] = useState<Handle | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [readout, setReadout] = useState<{ text: string; at: THREE.Vector3; sweep?: { i: number; start: number; angle: number } } | null>(null);
  const [guides, setGuides] = useState<{ from: THREE.Vector3; to: THREE.Vector3; axis: number; name: string }[]>([]);
  const scaleRef = useRef(1);

  // Keep a constant on-screen size.
  useFrame(() => {
    if (!group.current) return;
    group.current.position.copy(drag ? drag.center : position);
    const cam = camera as THREE.PerspectiveCamera;
    const d = cam.position.distanceTo(group.current.position);
    const worldPerPx = (2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / size.height;
    scaleRef.current = PIXELS * worldPerPx;
    group.current.scale.setScalar(scaleRef.current);
  });

  const setOrbit = (enabled: boolean) => { if (controls) (controls as unknown as { enabled: boolean }).enabled = enabled; };
  // gone mid-drag (another tool picked, Esc): give the camera back
  useEffect(() => () => { if (controls) (controls as unknown as { enabled: boolean }).enabled = true; }, [controls]);

  const begin = (h: Handle) => (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    const center = position.clone();
    const camDir = camera.getWorldDirection(new THREE.Vector3());
    let normal: THREE.Vector3;
    if (h.type === 'axis') {
      const a = AXES[h.i];
      normal = a.clone().cross(camDir.clone().cross(a)).normalize();
      if (normal.lengthSq() < 1e-6) normal = camDir.clone();
    } else {
      normal = AXES[h.i].clone();
    }
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, center);
    const start = e.ray.intersectPlane(plane, new THREE.Vector3());
    if (!start) return;
    setDrag({ handle: h, plane, center, start, lastAngle: 0, total: 0 });
    setOrbit(false);
    onStart({ altKey: !!e.nativeEvent?.altKey });
  };

  const move = (e: ThreeEvent<PointerEvent>) => {
    if (!drag) return;
    e.stopPropagation();
    const hit = e.ray.intersectPlane(drag.plane, new THREE.Vector3());
    if (!hit) return;
    const { handle: h, center, start } = drag;
    if (h.type === 'ring') {
      const a = AXES[h.i];
      const v0 = start.clone().sub(center);
      const v = hit.clone().sub(center);
      const raw = Math.atan2(a.dot(v0.clone().cross(v)), v0.dot(v));
      // unwrap so dragging past ±180° keeps counting
      let total = drag.total + wrap(raw - drag.lastAngle);
      drag.lastAngle = raw;
      drag.total = total;
      // ⇧ = hard 15° steps, ⌘ = completely free, otherwise whole degrees
      if (!e.metaKey) {
        const step = e.shiftKey ? 15 : 1;
        total = THREE.MathUtils.degToRad(Math.round(THREE.MathUtils.radToDeg(total) / step) * step);
      }
      onDrag({ kind: 'rotate', axis: a, angle: total });
      const startAngle = ringAngle(h.i, v0);
      setReadout({ text: `${RING_NAMES[h.i]} ${fmtSigned(THREE.MathUtils.radToDeg(total), 0)}°`, at: hit, sweep: { i: h.i, start: startAngle, angle: total } });
    } else {
      let delta = hit.clone().sub(start);
      if (h.type === 'axis') delta = AXES[h.i].clone().multiplyScalar(delta.dot(AXES[h.i]));
      // modifiers: ⌘ free, ⌥ fine (0.1 mm), ⇧ coarse; grid snap when switched on
      const snap = useStore.getState().view.snap;
      if (!e.metaKey) {
        // finer steps when you are close: the gizmo is always the same size on screen, so its size says how close
        const own = scaleRef.current > 60 ? 0.5 : scaleRef.current > 12 ? 0.1 : 0.02;
        const step = e.altKey ? own / 5 : snap > 0 ? (e.shiftKey ? snap * 10 : snap) : e.shiftKey ? own * 20 : own;
        delta.set(Math.round(delta.x / step) * step, Math.round(delta.y / step) * step, Math.round(delta.z / step) * step);
      }
      // smart guides: soft-snap the moving centre into line with other parts' centres
      const found: { from: THREE.Vector3; to: THREE.Vector3; axis: number; name: string }[] = [];
      if (!e.metaKey && snapTargets.length) {
        const free = h.type === 'axis' ? [h.i] : [0, 1, 2].filter((k) => k !== h.i);
        const tol = 8 * (scaleRef.current / PIXELS); // ≈ 8 px in world units
        const P = center.clone().add(delta);
        for (const ax of free) {
          let best: SnapTarget | null = null, bestD = tol;
          for (const t of snapTargets) {
            const d = Math.abs(t.p.getComponent(ax) - P.getComponent(ax));
            if (d < bestD) { bestD = d; best = t; }
          }
          if (best) {
            delta.setComponent(ax, best.p.getComponent(ax) - center.getComponent(ax));
            found.push({ from: center.clone().add(delta), to: best.p.clone(), axis: ax, name: best.name });
          }
        }
      }
      const stop = limit?.(delta, e.metaKey) ?? null;
      if (stop) {
        // a guide it was stopped short of doesn't hold
        for (let i = found.length - 1; i >= 0; i--) if (Math.abs(stop.delta.getComponent(found[i].axis) - delta.getComponent(found[i].axis)) > 0.01) found.splice(i, 1);
        delta = stop.delta;
      }
      setGuides(found);
      onDrag({ kind: 'translate', delta });
      const text = h.type === 'axis'
        ? `${AXIS_NAMES[h.i]} ${fmtSigned(delta.dot(AXES[h.i]), scaleRef.current > 60 ? 1 : 2)} mm`
        : `${fmtSigned(delta.length(), 1)} mm`;
      setReadout({ text: stop?.hit ? `${text} · touches ${stop.hit}` : text, at: center.clone().add(delta) });
    }
  };

  const end = (e: ThreeEvent<PointerEvent>) => {
    if (!drag) return;
    e.stopPropagation();
    (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
    setDrag(null);
    setReadout(null);
    setGuides([]);
    setOrbit(true);
    onEnd();
  };

  const handlers = (h: Handle) => ({
    onPointerDown: begin(h),
    onPointerMove: move,
    onPointerUp: end,
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); if (!drag) setHover(h); document.body.style.cursor = 'grab'; },
    onPointerOut: () => { if (!drag) setHover(null); document.body.style.cursor = ''; },
  });

  const active = drag ? key(drag.handle) : key(hover);

  return (
    <>
    <group ref={group} renderOrder={1000}>
      {mode === 'translate' && (
        <>
          {AXES.map((a, i) => (
            <AxisArrow key={i} i={i} dir={a} lit={active === `axis${i}`} dim={!!drag && active !== `axis${i}`} handlers={handlers({ type: 'axis', i })} />
          ))}
          {[0, 1, 2].map((i) => (
            <PlaneHandle key={i} normalAxis={i} lit={active === `plane${i}`} dim={!!drag && active !== `plane${i}`} handlers={handlers({ type: 'plane', i })} />
          ))}
          <Hub />
        </>
      )}
      {mode === 'rotate' && (
        <>
          {AXES.map((_, i) => (
            <Ring key={i} i={i} lit={active === `ring${i}`} dim={!!drag && active !== `ring${i}`} handlers={handlers({ type: 'ring', i })} />
          ))}
          {readout?.sweep && <Sweep {...readout.sweep} />}
          {hover && !drag && hover.type === 'ring' && (
            <Html position={ringLabelPos(hover.i)} center className="gizmo-tag">{RING_NAMES[hover.i]} · about {AXIS_NAMES[hover.i]}</Html>
          )}
          <Hub />
        </>
      )}
      {drag?.handle.type === 'axis' && <GuideLine i={drag.handle.i} />}
    </group>
    {readout && (
      <Html position={readout.at} className="gizmo-readout" style={{ transform: 'translate(16px, -30px)' }}>
        {readout.text}
      </Html>
    )}
    {guides.map((g, i) => (
      <group key={i}>
        <Line points={[g.from.toArray(), g.to.toArray()] as [number, number, number][]} color={theme3d.gilt} lineWidth={1.2} dashed dashSize={6} gapSize={4} depthTest={false} transparent renderOrder={1005} />
        <Html position={g.to} className="gizmo-tag snap" style={{ transform: 'translate(10px, -10px)' }}>
          {'XYZ'[g.axis]} centred on {g.name}
        </Html>
      </group>
    ))}
    </>
  );
}

// ─── Pieces ────────────────────────────────────────────────────────────────

type Handlers = Record<string, (e: ThreeEvent<PointerEvent>) => void>;

const color = (i: number) => theme3d.axis[i];
const overlay = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false } as const;

function AxisArrow({ i, dir, lit, dim, handlers }: { i: number; dir: THREE.Vector3; lit: boolean; dim: boolean; handlers: Handlers }) {
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), [dir]);
  const c = lit ? theme3d.highlight : color(i);
  const opacity = dim ? 0.18 : 1;
  return (
    <group quaternion={q}>
      {/* shaft: a fine engraved line */}
      <Line points={[[0, 0.16, 0], [0, 0.84, 0]]} color={c} lineWidth={lit ? 2.6 : 1.6} transparent opacity={opacity} depthTest={false} renderOrder={1001} />
      {/* quill-nib head: slender four-sided point */}
      <mesh position={[0, 0.93, 0]} renderOrder={1002}>
        <coneGeometry args={[0.042, 0.2, 4, 1]} />
        <meshBasicMaterial color={c} opacity={opacity} {...overlay} />
      </mesh>
      {/* collar where the shaft meets the head */}
      <mesh position={[0, 0.835, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={1002}>
        <torusGeometry args={[0.03, 0.006, 6, 24]} />
        <meshBasicMaterial color={c} opacity={opacity} {...overlay} />
      </mesh>
      {/* axis letter */}
      <Html position={[0, 1.1, 0]} center className={`gizmo-axis-label ${dim ? 'dim' : ''}`} style={{ color: c }}>{AXIS_NAMES[i]}</Html>
      {/* generous invisible hit target */}
      <mesh position={[0, 0.6, 0]} {...handlers}>
        <cylinderGeometry args={[0.09, 0.09, 0.95, 8]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
}

function PlaneHandle({ normalAxis, lit, dim, handlers }: { normalAxis: number; lit: boolean; dim: boolean; handlers: Handlers }) {
  // square in the plane of the other two axes
  const [u, v] = [0, 1, 2].filter((k) => k !== normalAxis);
  const p = (a: number, b: number) => {
    const out = [0, 0, 0]; out[u] = a; out[v] = b; return out as [number, number, number];
  };
  const s0 = 0.22, s1 = 0.38;
  const outline = [p(s0, s0), p(s1, s0), p(s1, s1), p(s0, s1), p(s0, s0)];
  const rot: [number, number, number] = normalAxis === 0 ? [0, Math.PI / 2, 0] : normalAxis === 1 ? [-Math.PI / 2, 0, 0] : [0, 0, 0];
  const c = lit ? theme3d.highlight : color(normalAxis);
  return (
    <group>
      <Line points={outline} color={c} lineWidth={lit ? 2 : 1.2} transparent opacity={dim ? 0.15 : 0.9} depthTest={false} renderOrder={1001} />
      <mesh position={p((s0 + s1) / 2, (s0 + s1) / 2)} rotation={rot} renderOrder={1000} {...handlers}>
        <planeGeometry args={[s1 - s0, s1 - s0]} />
        <meshBasicMaterial color={c} opacity={dim ? 0.04 : lit ? 0.35 : 0.12} side={THREE.DoubleSide} {...overlay} />
      </mesh>
    </group>
  );
}

/** Points on a ring around axis i, at angle t measured in the ring's own plane. */
function ringPoint(i: number, t: number, r: number): [number, number, number] {
  const c = Math.cos(t) * r, s = Math.sin(t) * r;
  if (i === 0) return [0, c, s];   // around X: in the YZ plane
  if (i === 1) return [s, 0, c];   // around Y: in the ZX plane
  return [c, s, 0];                // around Z: in the XY plane
}
function ringAngle(i: number, v: THREE.Vector3): number {
  if (i === 0) return Math.atan2(v.z, v.y);
  if (i === 1) return Math.atan2(v.x, v.z);
  return Math.atan2(v.y, v.x);
}
const ringLabelPos = (i: number) => ringPoint(i, Math.PI / 4, RING_R * 1.16);

function Ring({ i, lit, dim, handlers }: { i: number; lit: boolean; dim: boolean; handlers: Handlers }) {
  const { circle, ticks } = useMemo(() => {
    const circle: [number, number, number][] = [];
    for (let k = 0; k <= 128; k++) circle.push(ringPoint(i, (k / 128) * Math.PI * 2, RING_R));
    const ticks: [number, number, number][] = [];
    for (let deg = 0; deg < 360; deg += 5) {
      const len = deg % 90 === 0 ? 0.11 : deg % 30 === 0 ? 0.07 : deg % 15 === 0 ? 0.045 : 0.025;
      const t = THREE.MathUtils.degToRad(deg);
      ticks.push(ringPoint(i, t, RING_R), ringPoint(i, t, RING_R - len));
    }
    return { circle, ticks };
  }, [i]);
  const c = lit ? theme3d.highlight : color(i);
  const rot: [number, number, number] = i === 0 ? [0, Math.PI / 2, 0] : i === 1 ? [Math.PI / 2, 0, 0] : [0, 0, 0];
  return (
    <group>
      <Line points={circle} color={c} lineWidth={lit ? 2.6 : 1.4} transparent opacity={dim ? 0.12 : 0.95} depthTest={false} renderOrder={1001} />
      <Line points={ticks} segments color={c} lineWidth={1} transparent opacity={dim ? 0.08 : lit ? 0.9 : 0.55} depthTest={false} renderOrder={1001} />
      <mesh rotation={rot} {...handlers}>
        <torusGeometry args={[RING_R, 0.055, 6, 64]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
}

/** Filled wedge showing how far the user has rotated. */
function Sweep({ i, start, angle }: { i: number; start: number; angle: number }) {
  const geo = useMemo(() => {
    const steps = Math.max(2, Math.ceil(Math.abs(angle) / 0.05));
    const pts: number[] = [];
    for (let k = 0; k < steps; k++) {
      const a0 = start + (angle * k) / steps, a1 = start + (angle * (k + 1)) / steps;
      pts.push(0, 0, 0, ...ringPoint(i, a0, RING_R), ...ringPoint(i, a1, RING_R));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [i, start, angle]);
  const edge = useMemo(() => [[0, 0, 0], ringPoint(i, start, RING_R)] as [number, number, number][], [i, start]);
  const edge2 = useMemo(() => [[0, 0, 0], ringPoint(i, start + angle, RING_R)] as [number, number, number][], [i, start, angle]);
  return (
    <group>
      <mesh geometry={geo} renderOrder={999}>
        <meshBasicMaterial color={theme3d.axis[i]} opacity={0.18} side={THREE.DoubleSide} {...overlay} />
      </mesh>
      <Line points={edge} color={theme3d.ink} lineWidth={1} dashed dashSize={0.04} gapSize={0.03} transparent opacity={0.6} depthTest={false} />
      <Line points={edge2} color={theme3d.highlight} lineWidth={1.6} transparent depthTest={false} />
    </group>
  );
}

function GuideLine({ i }: { i: number }) {
  const a = AXES[i];
  const pts = [a.clone().multiplyScalar(-40).toArray(), a.clone().multiplyScalar(40).toArray()] as [number, number, number][];
  return <Line points={pts} color={theme3d.axis[i]} lineWidth={1} dashed dashSize={0.06} gapSize={0.05} transparent opacity={0.55} depthTest={false} renderOrder={998} />;
}

function Hub() {
  return (
    <group renderOrder={1003}>
      <mesh renderOrder={1003}>
        <sphereGeometry args={[0.035, 16, 12]} />
        <meshBasicMaterial color={theme3d.brass} {...overlay} />
      </mesh>
      <mesh renderOrder={1003}>
        <ringGeometry args={[0.06, 0.068, 40]} />
        <meshBasicMaterial color={theme3d.brass} side={THREE.DoubleSide} opacity={0.8} {...overlay} />
      </mesh>
    </group>
  );
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const fmtSigned = (v: number, d: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;
