// Play-mode controller: starts/stops the simulation from the current project
// and exposes its live state to the viewport. The project itself is never
// changed by playing — Reset returns everything to how you built it.

import { create } from 'zustand';
import * as THREE from 'three';
import { useStore } from '../app/store';
import { buildKernel } from '../kernel/world';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';

export type PlayStatus = 'stopped' | 'loading' | 'playing' | 'paused';

interface PlayState {
  status: PlayStatus;
  speed: number;
  ground: boolean;
  time: number;
  error: string | null;
  setSpeed: (s: number) => void;
  setGround: (g: boolean) => void;
}

export const usePlay = create<PlayState>((set) => ({
  status: 'stopped', speed: 1, ground: true, time: 0, error: null,
  setSpeed: (speed) => set({ speed }),
  setGround: (ground) => set({ ground }),
}));

let sim: Simulation | null = null;
export const activeSim = () => sim;

export async function play() {
  const { status } = usePlay.getState();
  if (status === 'paused') { usePlay.setState({ status: 'playing' }); return; }
  if (status !== 'stopped') return;
  usePlay.setState({ status: 'loading', error: null });
  try {
    await initPhysics();
    const project = useStore.getState().project;
    const g = (buildKernel(project).tryGet('world', 'g') as number | undefined) ?? 9.80665;
    sim = new Simulation(buildSimScene(project), { gravity: g, ground: usePlay.getState().ground });
    usePlay.setState({ status: 'playing', time: 0 });
  } catch (e) {
    sim = null;
    usePlay.setState({ status: 'stopped', error: (e as Error).message });
  }
}

export const pause = () => { if (usePlay.getState().status === 'playing') usePlay.setState({ status: 'paused' }); };
export const togglePlay = () => (usePlay.getState().status === 'playing' ? pause() : play());

export function reset() {
  sim?.dispose();
  sim = null;
  usePlay.setState({ status: 'stopped', time: 0 });
}

/** Advance one 60th of a second while paused. */
export function stepOnce() {
  if (!sim) return;
  sim.advance(1 / 60, 1);
  usePlay.setState({ time: sim.time });
}

let lastPublish = 0;
/** Called every rendered frame by the viewport. */
export function tick(dt: number) {
  if (!sim || usePlay.getState().status !== 'playing') return;
  sim.advance(Math.min(dt, 1 / 20), usePlay.getState().speed);
  const now = performance.now();
  if (now - lastPublish > 100) { lastPublish = now; usePlay.setState({ time: sim.time }); }
}

/** A shove away from the camera, sized to the body's mass (about 0.6 m/s). */
export function pushPart(partId: string, from: THREE.Vector3) {
  if (!sim) return;
  const bid = sim.scene.bodyOfPart.get(partId);
  const body = bid ? sim.scene.bodies.find((b) => b.id === bid) : undefined;
  if (!bid || !body || body.anchored) return;
  const m = sim.partMatrix(partId);
  if (!m) return;
  const dir = new THREE.Vector3().setFromMatrixPosition(m).sub(from).normalize();
  sim.push(bid, [dir.x * body.mass * 0.6, (dir.y + 0.3) * body.mass * 0.6, dir.z * body.mass * 0.6]);
}
