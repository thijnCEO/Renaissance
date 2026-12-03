// The air's push on the whole model held still in the wind, for the readouts in World → Lift & drag.
// In the app a background thread works it out and the readouts follow when it is ready: on a big model it
// takes seconds, and it used to run in the page at every edit while that tab was open. Tests (no worker)
// work it out on the spot.

import { create } from 'zustand';
import type { Project, Part } from '../core/model';
import { matterParts } from '../core/cuts';
import type { AirProps, AirLoad } from '../core/air';
import type { Vec3 } from '../core/math';
import { KernelError } from '../kernel/kernel';
import { modelFlow } from './airFaces';
import type { FromWorker, ToWorker } from './protocol';

type Load = Pick<AirLoad, 'F' | 'M'>;

/** `version` changes when new results arrive; `working` while the worker is busy. */
export const useAirReadout = create<{ version: number; working: boolean }>(() => ({ version: 0, working: false }));

const results = new Map<string, Load | null>();
let makeWorker: (() => Worker) | null = null;
let worker: Worker | null = null;
let busy = false;
/** asked for since the last edit, not yet sent */
let wanted = new Map<string, ToWorker>();
let wantedFor: Project | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
/** wait this long after the last edit before starting (ms) */
const PAUSE_MS = 250;

/** The app: work in the background from now on. */
export function airInBackground(make: () => Worker) { makeWorker = make; }

function pump() {
  if (busy || !wanted.size) { useAirReadout.setState({ working: busy || wanted.size > 0 }); return; }
  const [key, msg] = wanted.entries().next().value!;
  wanted.delete(key);
  if (!worker) {
    worker = makeWorker!();
    worker.onmessage = (e: MessageEvent<FromWorker>) => {
      if (e.data.t !== 'airResult') return;
      results.set(e.data.key, e.data.load);
      if (results.size > 300) results.delete(results.keys().next().value!);
      busy = false;
      useAirReadout.setState((s) => ({ version: s.version + 1 }));
      pump();
    };
    worker.onerror = () => { results.set(key, null); busy = false; worker = null; useAirReadout.setState((s) => ({ version: s.version + 1 })); pump(); };
  }
  busy = true;
  useAirReadout.setState({ working: true });
  worker.postMessage(msg);
}

const shapeKeys = new WeakMap<Project, string>();
/** Everything about the model that the air can feel: shapes and where they are (not names or colours). */
function shapeKey(p: Project): string {
  let k = shapeKeys.get(p);
  if (k === undefined) {
    k = JSON.stringify(Object.values(p.nodes).map((n) => [n.id, n.parentId, n.position, n.rotation, ...(n.type === 'part' ? [(n as Part).shape, n.shell, n.cutFrom, n.warps, (n as Part).slices, n.holes] : [])]));
    shapeKeys.set(p, k);
  }
  return k;
}

export const hasFaces = (p: Project) => matterParts(p).length > 0;

/** Force and moment (about `about`) of the wind on the whole model. Throws a KernelError while it is being worked out. */
export function modelAirLoad(project: Project, air: AirProps, wind: Vec3, about: Vec3): Load {
  if (!makeWorker) return modelFlow(project).load(air, wind, [0, 0, 0], [0, 0, 0], about);
  const key = `${shapeKey(project)}|${[air.rho, air.mu, ...wind, ...about].map((v) => v.toPrecision(9)).join(',')}`;
  const hit = results.get(key);
  if (hit) return hit;
  if (hit === null) throw new KernelError('The air on this model could not be worked out');
  if (wantedFor !== project) { wanted = new Map(); wantedFor = project; }   // an older edit: no longer interesting
  if (!wanted.has(key)) {
    wanted.set(key, { t: 'air', key, shape: shapeKey(project), project, air, wind, about });
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; pump(); }, PAUSE_MS);
    queueMicrotask(() => { if (!useAirReadout.getState().working) useAirReadout.setState({ working: true }); });
  }
  throw new KernelError('The air is being worked out');
}
