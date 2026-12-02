// Fly through the model with W A S D (E up, Q down), as in a game. The point you turn round comes along, so turning and
// zooming go on from where you are. How fast depends on how far you look: across a machine in a second, round a screw at a
// screw's pace. ⇧ is four times as fast.

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { FLY, forView } from '../app/keymap';
import { useStore } from '../app/store';
import { ROOT } from '../core/model';
import { nodeBounds } from './explode';

/** speed as a multiple of the distance to what you look at, per second */
const PACE = 1.5, FAST = 4;
/** how quickly it gets going and stops, s */
const EASE = 0.07;

export function Fly() {
  const { camera, controls, invalidate } = useThree();
  const down = useRef(new Set<string>()), fast = useRef(false), v = useRef(new THREE.Vector3());
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      fast.current = e.shiftKey;
      if (FLY.has(e.code) && forView(e)) { down.current.add(e.code); invalidate(); }
    };
    const release = (e: KeyboardEvent) => { fast.current = e.shiftKey; down.current.delete(e.code); };
    const stop = () => down.current.clear();
    // a held ⌘ swallows the key-up of other keys: let go of everything
    const meta = (e: KeyboardEvent) => { if (e.key === 'Meta') stop(); };
    window.addEventListener('keydown', press); window.addEventListener('keyup', release); window.addEventListener('keydown', meta); window.addEventListener('blur', stop);
    return () => { window.removeEventListener('keydown', press); window.removeEventListener('keyup', release); window.removeEventListener('keydown', meta); window.removeEventListener('blur', stop); };
  }, [invalidate]);
  useFrame((_, dt0) => {
    const k = down.current, ctl = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (!ctl || (!k.size && v.current.lengthSq() < 1e-12)) return;
    const dt = Math.min(dt0, 1 / 30), on = (c: string) => (k.has(c) ? 1 : 0);
    const look = ctl.target.clone().sub(camera.position), far = Math.max(5, look.length());
    const side = new THREE.Vector3().crossVectors(look, camera.up).normalize();
    // wanted speed, in distances-to-the-target per second
    const want = look.clone().normalize().multiplyScalar(on('KeyW') - on('KeyS')).addScaledVector(side, on('KeyD') - on('KeyA')).addScaledVector(camera.up, on('KeyE') - on('KeyQ'));
    if (want.lengthSq() > 0) want.normalize().multiplyScalar(PACE * (fast.current ? FAST : 1));
    v.current.lerp(want, 1 - Math.exp(-dt / EASE));
    if (!k.size && v.current.length() < 0.01) { v.current.set(0, 0, 0); return; }
    const step = v.current.clone().multiplyScalar(far * dt);
    camera.position.add(step); ctl.target.add(step);
    ctl.update();
    invalidate();
  });
  return null;
}

const ball = new THREE.Sphere(), frustum = new THREE.Frustum(), view = new THREE.Matrix4();
/** Is none of the model (or of what you are working on) in view, or is it too small to see? */
function outOfSight(camera: THREE.Camera): boolean {
  const { project, focus } = useStore.getState(), ids = focus?.ids ?? project.children[ROOT] ?? [], box = new THREE.Box3();
  for (const id of ids) box.union(nodeBounds(project, id));
  if (box.isEmpty()) return false;
  box.getBoundingSphere(ball);
  frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return !frustum.intersectsBox(box) || ball.radius / camera.position.distanceTo(ball.center) < 0.004;
}

/** Near and far limits that follow how close you are: a 2 mm screw isn't cut off, a whole machine isn't either. */
export function CloseUp() {
  const { camera, controls } = useThree();
  const looked = useRef(0);
  useFrame(() => {
    if (performance.now() - looked.current > 200) { looked.current = performance.now(); const lost = outOfSight(camera); if (lost !== useStore.getState().lost) useStore.setState({ lost }); }
    const cam = camera as THREE.PerspectiveCamera, t = (controls as unknown as { target?: THREE.Vector3 } | null)?.target;
    if (!t) return;
    const d = cam.position.distanceTo(t), near = Math.min(20, Math.max(0.05, d / 250));
    if (Math.abs(near - cam.near) > 0.1 * cam.near) { cam.near = near; cam.far = Math.max(20000, d * 400); cam.updateProjectionMatrix(); }
  });
  return null;
}
