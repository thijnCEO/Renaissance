// Play-mode controller: starts/stops the simulation from the current project
// and exposes its live state to the viewport. The project itself is never
// changed by playing — Reset returns everything to how you built it.

import { create } from 'zustand';
import { useStore } from '../app/store';
import { buildKernel } from '../kernel/world';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';
import joltWasm from 'jolt-physics/jolt-physics.wasm.wasm?url';

export type PlayStatus = 'stopped' | 'loading' | 'playing' | 'paused';

interface PlayState {
  status: PlayStatus;
  speed: number;
  ground: boolean;
  time: number;
  /** force the hand is pulling with right now, N (null when not holding) */
  pull: number | null;
  error: string | null;
  setSpeed: (s: number) => void;
  setGround: (g: boolean) => void;
}

export const usePlay = create<PlayState>((set) => ({
  status: 'stopped', speed: 1, ground: true, time: 0, pull: null, error: null,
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
    await initPhysics({ wasmUrl: joltWasm });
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
  const status = usePlay.getState().status;
  if (!sim || (status !== 'playing' && !(status === 'paused' && holding))) return;
  sim.advance(Math.min(dt, 1 / 20), usePlay.getState().speed);
  const now = performance.now();
  if (now - lastPublish > 100) { lastPublish = now; usePlay.setState({ time: sim.time, pull: sim.hand ? sim.hand.force : null }); }
}

// ─── The hand (Play and pause only) ─────────────────────────────────────
// Grab a part and pull it with a spring; physics decides how it moves. While paused, holding a part
// runs the world so you can pose things (it stops again when you let go).
let holding = false;
/** Start pulling `partId` at a world point (mm). Returns false if it is fixed in place. */
export function grabPart(partId: string, pointMm: [number, number, number]): boolean {
  if (!sim) return false;
  holding = sim.grab(partId, pointMm);
  return holding;
}
export const pullTo = (targetMm: [number, number, number]) => sim?.pull(targetMm);
export function releasePart() { sim?.release(); holding = false; usePlay.setState({ pull: null }); }
export const handInfo = () => (sim?.hand ? { from: sim.handPoint(), to: sim.hand.target.clone().multiplyScalar(1000), force: sim.hand.force } : null);
export const isHolding = () => holding;
