// Smooth, damped camera moves: framing the selection (F) and the named
// views (1 / 3 / 7 / 0). Respects prefers-reduced-motion.

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useStore } from '../app/store';
import { partGeometry } from './geometry';
import { worldMatrix } from './interference';

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function CameraRig() {
  const req = useStore((s) => s.camera);
  const { camera, controls, invalidate } = useThree();
  const anim = useRef<{ fromPos: THREE.Vector3; toPos: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3; t: number } | null>(null);

  useEffect(() => {
    if (!req || !controls) return;
    const ctl = controls as unknown as { target: THREE.Vector3 };
    const { project, selection } = useStore.getState();
    // bounds of the selection (or everything)
    const ids = new Set<string>();
    const visit = (id: string) => { ids.add(id); (project.children[id] ?? []).forEach(visit); };
    // nothing selected: what you are working on, else everything
    (selection.length && req.kind !== 'home' ? selection : useStore.getState().focus?.ids ?? []).forEach(visit);
    const box = new THREE.Box3();
    for (const n of Object.values(project.nodes)) {
      if (n.type !== 'part' || !n.visible || (ids.size && !ids.has(n.id))) continue;
      box.union(partGeometry(project, n).boundingBox!.clone().applyMatrix4(worldMatrix(project, n.id)));
    }
    if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(200, 200, 200));
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
    const cam = camera as THREE.PerspectiveCamera;
    const dist = (radius / Math.sin(THREE.MathUtils.degToRad(cam.fov) / 2)) * 1.15;
    const dir = req.kind === 'home' ? new THREE.Vector3(0.6, 0.45, 0.66).normalize() : req.kind === 'view'
      ? new THREE.Vector3(...req.dir).normalize()
      : camera.position.clone().sub(ctl.target).normalize();
    // avoid a degenerate up vector when looking straight down
    if (Math.abs(dir.y) > 0.999) dir.add(new THREE.Vector3(0, 0, 0.001)).normalize();
    anim.current = { fromPos: camera.position.clone(), toPos: center.clone().add(dir.multiplyScalar(dist)), fromT: ctl.target.clone(), toT: center, t: reduced() ? 1 : 0 };
    invalidate();
  }, [req, camera, controls, invalidate]);

  useFrame((_, dt) => {
    const a = anim.current;
    if (!a || !controls) return;
    const ctl = controls as unknown as { target: THREE.Vector3; update: () => void };
    // after a pause in drawing the first dt is the whole pause: count it as one frame
    a.t = Math.min(1, a.t + Math.min(dt, 1 / 30) / 0.55);
    const e = 1 - Math.pow(1 - a.t, 4); // easeOutQuart
    camera.position.lerpVectors(a.fromPos, a.toPos, e);
    ctl.target.lerpVectors(a.fromT, a.toT, e);
    ctl.update();
    if (a.t >= 1) anim.current = null;
    invalidate();
  });

  return null;
}
