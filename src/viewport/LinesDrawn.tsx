// Lines drawn in 3D: while editing, the path as it lies now (slack drawn hanging as a real chain of its length would; a line
// with a loose end as it was laid down), clickable to pick it, its loose ends draggable; while playing, the path the
// simulation reports every frame (gone once snapped; the inspector says at what pull). The line being drawn shows its clicks.

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { useStore } from '../app/store';
import { activeSim } from '../sim/controller';
import { useLineDraft, stopLine, drawnPath, endMoved, isLoose, lift, lineFloor, loosened, pickLine, useLinePick } from '../ui/Lines';
import { pathPoints } from '../sim/linePath';
import { theme3d } from './theme3d';
import { TunnelScene } from './TunnelScene';
import type { Line as LineModel } from '../core/model';
import type { Vec3 } from '../core/math';

/** Where the pointer is over the parts or the floor (world mm), and which part it is on. */
function underPointer(e: { clientX: number; clientY: number }, el: HTMLElement, camera: THREE.Camera, meshes: Map<string, THREE.Object3D>, floorY: number): { at: Vec3; on: string | null } | null {
  const r = el.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const hit = ray.intersectObjects([...meshes.values()], false)[0];
  if (hit) { for (const [id, o] of meshes) if (o === hit.object) return { at: hit.point.toArray() as Vec3, on: id }; }
  const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -floorY), new THREE.Vector3());
  return p ? { at: p.toArray() as Vec3, on: null } : null;
}

export function LinesDrawn({ playing, meshes }: { playing: boolean; meshes: Map<string, THREE.Object3D> }) {
  const project = useStore((s) => s.project);
  const draft = useLineDraft((s) => s.line);
  const drawing = useLineDraft((s) => s.spec);
  const picked = useLinePick((s) => s.id);
  const { gl, camera, controls } = useThree();
  useEffect(() => {
    if (!drawing || playing) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { stopLine(); useStore.getState().setNotice('Line not made.'); } };
    // a click on the floor (on no part): the line lands loose there, or its other end lies loose there
    const el = gl.domElement;
    let down: { x: number; y: number } | null = null;
    const press = (e: PointerEvent) => { if (e.target === el && e.button === 0) down = { x: e.clientX, y: e.clientY }; };
    const click = (e: MouseEvent) => {
      if (e.target !== el || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) { down = null; return; }
      down = null;
      if (e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return;   // ⌥ / ⇧ clicks are for going over / winding on a part
      const u = underPointer(e, el, camera, meshes, 0);
      if (!u || u.on) return;                                     // on a part: the part's own click ties it (lineClick)
      e.stopPropagation();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).setY(0);
      if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
      lineFloor(u.at, right.normalize().toArray() as Vec3);
    };
    window.addEventListener('keydown', esc);
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('click', click, true);
    return () => { window.removeEventListener('keydown', esc); window.removeEventListener('pointerdown', press, true); window.removeEventListener('click', click, true); };
  }, [drawing, playing, gl, camera, meshes]);
  const still = useMemo(() => (project.lines ?? []).map((l) => ({ l, pts: drawnPath(project, l) })), [project]);
  const draftPts = useMemo(() => (draft ? pathPoints(project, draft).slice(0, -1) : null), [project, draft]);
  if (playing) return <><PlayingLines /><TunnelScene /></>;
  const setOrbit = (on: boolean) => { if (controls) (controls as unknown as { enabled: boolean }).enabled = on; };
  return (
    <>
      {still.map(({ l, pts }) => pts.length > 1 && (
        <group key={l.id}>
          <Line points={pts} color={picked === l.id ? theme3d.selection : theme3d.text1} lineWidth={picked === l.id ? 3 : 2} />
          {/* a wider see-through copy to click it by */}
          <Line points={pts} color={theme3d.text1} lineWidth={14} transparent opacity={0} depthWrite={false}
            onClick={(e) => { e.stopPropagation(); pickLine(l.id); }}
            onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }} />
          {([0, 1] as const).map((end) => ((end === 0 ? l.a : l.b).free || picked === l.id) && (
            <EndHandle key={end} l={l} end={end} at={pts[end === 0 ? 0 : pts.length - 1]} meshes={meshes} setOrbit={setOrbit} />
          ))}
        </group>
      ))}
      {draftPts && draftPts.length > 1 && <Line points={draftPts} color={theme3d.selection} lineWidth={2} dashed dashSize={4} gapSize={3} />}
      {draftPts && draftPts.length === 1 && <mesh position={draftPts[0]}><sphereGeometry args={[2, 12, 8]} /><meshBasicMaterial color={theme3d.selection} /></mesh>}
    </>
  );
}

/** An end of a line you can drag: loose ends always, both ends of the picked line. Dragged, the line keeps its length
 *  (a tied other end stays put); let go over a part, the end is tied there; elsewhere it lies loose. */
function EndHandle({ l, end, at, meshes, setOrbit }: { l: LineModel; end: 0 | 1; at: Vec3; meshes: Map<string, THREE.Object3D>; setOrbit: (on: boolean) => void }) {
  const { gl, camera } = useThree();
  const [hover, setHover] = useState(false);
  const r = Math.max(2.5, 0.008 * camera.position.distanceTo(new THREE.Vector3(...at)));
  const down = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const st = useStore.getState(), start0 = (st.project.lines ?? []).find((x) => x.id === l.id);
    if (!start0) return;
    // a tied end picked up is let go first, where it lies
    const start = (end === 0 ? start0.a : start0.b).free ? start0 : loosened(st.project, start0, end);
    const floorY = lift(l.spec), el = gl.domElement;
    let on: string | null = null, moved = false;
    setOrbit(false);
    st.beginLive();
    pickLine(l.id);
    const move = (ev: PointerEvent) => {
      const u = underPointer(ev, el, camera, meshes, floorY);
      if (!u) return;
      on = u.on; moved = true;
      useStore.getState().live((p) => { p.lines = (p.lines ?? []).map((x) => (x.id === l.id ? endMoved(p, start, end, u.at, null) : x)); });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      setOrbit(true);
      if (!moved) return;                                          // a click on the end: only picks the line
      const u = underPointer(ev, el, camera, meshes, floorY);
      if (u) on = u.on;
      const s2 = useStore.getState();
      if (on && u) {
        const name = s2.project.nodes[on]?.name ?? 'the part';
        s2.live((p) => { p.lines = (p.lines ?? []).map((x) => (x.id === l.id ? endMoved(p, start, end, u.at, on) : x)); });
        const now = (useStore.getState().project.lines ?? []).find((x) => x.id === l.id);
        s2.setNotice(`Tied to ${name}.${now && !isLoose(now) ? ' Both ends are tied: it is a line between two parts again (set how slack in the panel).' : ' Its other end is loose: in Play it hangs by its own weight.'}`);
      }
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
  };
  const end_ = end === 0 ? l.a : l.b;
  return (
    <mesh position={at} renderOrder={1000} onPointerDown={down}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'grab'; }} onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}>
      <sphereGeometry args={[hover ? r * 1.3 : r, 16, 12]} />
      <meshBasicMaterial color={end_.free ? theme3d.highlight : theme3d.selection} depthTest={false} transparent toneMapped={false} />
    </mesh>
  );
}

/** Lines while playing: paths from the simulation, redrawn each frame. */
function PlayingLines() {
  const ids = useMemo(() => (useStore.getState().project.lines ?? []).map((l) => l.id), []);
  return <>{ids.map((id) => <PlayingLine key={id} id={id} />)}</>;
}
function PlayingLine({ id }: { id: string }) {
  const ref = useRef<THREE.Line>(null);
  const geo = useMemo(() => new THREE.BufferGeometry(), []);
  const mat = useMemo(() => new THREE.LineBasicMaterial({ color: theme3d.text1 }), []);
  const obj = useMemo(() => new THREE.Line(geo, mat), [geo, mat]);
  useFrame(() => {
    const r = activeSim()?.lines.find((x) => x.id === id);
    if (!r) { obj.visible = false; return; }
    obj.visible = !r.broken;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(r.path.flat(), 3));
    geo.computeBoundingSphere();
  });
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  return <primitive ref={ref} object={obj} />;
}
