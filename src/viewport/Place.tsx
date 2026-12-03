// Placing mode (owner #143): a see-through ghost of the new part follows the pointer, flush on the face under it or
// on the floor; a click puts it there. Handled here with the pointer's own events (caught before the parts' own
// click handlers), so parts don't need to know about placing.
import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { create } from 'zustand';
import { useStore } from '../app/store';
import { usePlay } from '../sim/controller';
import type { Mat3, Vec3 } from '../core/math';
import { partGeometry } from './geometry';
import { worldMatrix } from './interference';
import { placeDraft, placeOn } from './placing';
import { theme3d } from './theme3d';

/** where the ghost is now (null: the pointer is over nothing it can stand on) */
const useGhost = create<{ pose: { position: Vec3; R: Mat3 } | null }>(() => ({ pose: null }));
const noRaycast = () => {};
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export function Place({ meshes }: { meshes: Map<string, THREE.Object3D> }) {
  const placing = useStore((s) => s.placing);
  const snap = useStore((s) => s.view.snap);
  const playing = usePlay((s) => s.status !== 'stopped');
  const { gl, camera, invalidate } = useThree();
  const draft = useMemo(() => (placing ? placeDraft(placing.what) : null), [placing]);

  useEffect(() => {
    if (!placing || !draft || playing) { useGhost.setState({ pose: null }); return; }
    const el = gl.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    let down: { x: number; y: number } | null = null;
    const poseAt = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects([...meshes.values()], false).find((h) => h.face);
      if (hit) {
        const n = hit.face!.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
        return placeOn(draft.box, hit.point.toArray() as Vec3, n.toArray() as Vec3, snap);
      }
      const p = ray.ray.intersectPlane(FLOOR, new THREE.Vector3());
      return p ? placeOn(draft.box, p.toArray() as Vec3, null, snap) : null;
    };
    const move = (e: PointerEvent) => { useGhost.setState({ pose: poseAt(e) }); invalidate(); };
    const press = (e: PointerEvent) => { if (e.target === el && e.button === 0) down = { x: e.clientX, y: e.clientY }; };
    const click = (e: MouseEvent) => {
      if (e.target !== el || !down) return;
      const dragged = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4;   // turning the view, not a click
      down = null;
      if (dragged) return;
      e.stopPropagation();   // the parts' own click (select) and the "clicked nothing" (deselect) don't run
      const pose = poseAt(e);
      if (!pose) { useStore.getState().setNotice('Point at a part or the floor to place it. Esc stops.'); return; }
      useStore.getState().placeHere(pose.position, pose.R, e.shiftKey);
    };
    const leave = () => { useGhost.setState({ pose: null }); invalidate(); };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('click', click, true);
    el.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('click', click, true);
      el.removeEventListener('pointerleave', leave);
      useGhost.setState({ pose: null });
    };
  }, [placing, draft, playing, snap, gl, camera, meshes, invalidate]);

  const pose = useGhost((s) => s.pose);
  const parts = useMemo(() => (draft ? Object.values(draft.project.nodes).filter((n) => n.type === 'part').map((n) => {
    const g = partGeometry(draft.project, n as never);
    return { id: n.id, geometry: g, edges: new THREE.EdgesGeometry(g, 25), matrix: worldMatrix(draft.project, n.id) };
  }) : []), [draft]);
  const matrix = useMemo(() => {
    if (!pose) return null;
    const R = pose.R, t = pose.position;
    return new THREE.Matrix4().set(R[0], R[1], R[2], t[0], R[3], R[4], R[5], t[1], R[6], R[7], R[8], t[2], 0, 0, 0, 1);
  }, [pose]);
  if (!matrix || !placing) return null;
  return (
    <group matrix={matrix} matrixAutoUpdate={false}>
      {parts.map((p) => (
        <mesh key={p.id} geometry={p.geometry} matrix={p.matrix} matrixAutoUpdate={false} raycast={noRaycast} renderOrder={6}>
          <meshBasicMaterial color={theme3d.selection} transparent opacity={0.28} depthWrite={false} />
          <lineSegments geometry={p.edges} raycast={noRaycast} renderOrder={6}>
            <lineBasicMaterial color={theme3d.selection} transparent opacity={0.9} depthWrite={false} />
          </lineSegments>
        </mesh>
      ))}
    </group>
  );
}
