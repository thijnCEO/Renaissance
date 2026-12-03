// Play-mode controller: starts/stops the simulation from the current project and exposes its live state to
// the viewport. The project itself is never changed by playing — Reset returns everything to how you built
// it. The physics runs in a background thread (simWorker.ts) that moves on by its own clock while playing; each drawn
// frame shows the latest poses it sent, so the page never waits for it and it never waits for the page.

import { create } from 'zustand';
import * as THREE from 'three';
import { useStore } from '../app/store';
import type { Project } from '../core/model';
import { kernelOf } from '../app/derived';
import type { DriveReading } from './runtime';
import type { LineReading } from './lines';
import type { SpringReading, TorsionReading } from './runtime';
import type { FromWorker, ReadyInfo, ToWorker } from './protocol';
import type { TunnelReading, TunnelSetup } from './windTunnel';
import type { SmokeLine } from '../core/streamlines';

export type PlayStatus = 'stopped' | 'loading' | 'playing' | 'paused';

interface PlayState {
  status: PlayStatus;
  /** what is being prepared (while loading) */
  preparing: string | null;
  speed: number;
  ground: boolean;
  time: number;
  /** simulated seconds per real second lately, as a share of what was asked for (1 = keeping up) */
  pace: number;
  /** force the hand is pulling with right now, N (null when not holding) */
  pull: number | null;
  error: string | null;
  /** what every motor, servo and bearing is doing, and what each motor and servo was last told */
  drives: DriveReading[];
  /** every line's pull, stretch and path (sim/lines.ts) */
  lines: LineReading[];
  springs: SpringReading[];
  torsions: TorsionReading[];
  /** what each motor and servo was last told; `hold`: a motor holding its shaft at this angle, degrees (null: running) */
  told: Record<string, { set: number; on: boolean; hold?: number | null }>;
  /** the wind tunnel's readouts while playing in it (sim/windTunnel.ts) */
  tunnel: TunnelReading | null;
  setSpeed: (s: number) => void;
  setGround: (g: boolean) => void;
}

export const usePlay = create<PlayState>((set) => ({
  status: 'stopped', preparing: null, speed: 1, ground: true, time: 0, pace: 1, pull: null, error: null, drives: [], lines: [], springs: [], torsions: [], told: {}, tunnel: null,
  setSpeed: (speed) => { set({ speed }); if (usePlay.getState().status === 'playing' && view) send({ t: 'run', speed }); },
  setGround: (ground) => set({ ground }),
}));

/** The wind tunnel's settings (owner #139): on, wind speed, and which of roll / pitch / yaw are free. Altitude is the World
 *  tab's (the air comes from the standard atmosphere there, and gravity from the World tab). */
export type TunnelView = 'free' | 'front' | 'side' | 'top' | 'chase';
interface TunnelState extends TunnelSetup {
  on: boolean;
  /** draw the smoke lines (core/streamlines.ts) */
  smoke: boolean;
  /** the camera: free, or locked looking at the model from ahead, the side, above, or riding behind it */
  view: TunnelView;
  set: (p: Partial<TunnelSetup & { on: boolean; smoke: boolean; view: TunnelView }>) => void;
}
export const useTunnel = create<TunnelState>((set) => ({
  on: false, speed: 20, free: { roll: false, pitch: false, yaw: false }, at: { roll: 0, pitch: 0, yaw: 0 }, smoke: true, view: 'free',
  set: (p) => {
    set(p);
    // the wind changes while playing; a different hold (on/off, free axes) needs Play started again
    if (p.speed !== undefined && view && useTunnel.getState().on) send({ t: 'tunnelSpeed', speed: p.speed });
  },
}));

/** The wind tunnel's smoke lines, the wind they were traced in (m/s) and how long a helper thread took to trace them (ms). */
export const useSmoke = create<{ lines: SmokeLine[] | null; wind: number; ms: number }>(() => ({ lines: null, wind: 0, ms: 0 }));

/** The running simulation as the page sees it: the latest poses. */
export class SimView {
  time = 0;
  hand: { from: THREE.Vector3; force: number } | null = null;
  drives: DriveReading[] = [];
  lines: LineReading[] = [];
  springs: SpringReading[] = [];
  torsions: TorsionReading[] = [];
  tunnel: TunnelReading | null = null;
  private part = new Map<string, { body: number; local: THREE.Matrix4 }>();
  private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1);
  constructor(readonly info: ReadyInfo, public poses: Float32Array) {
    for (const p of info.parts) this.part.set(p.id, { body: p.body, local: new THREE.Matrix4().fromArray(p.local) });
  }
  /** Current world matrix of a part, in mm. */
  partMatrix(id: string, out: THREE.Matrix4): THREE.Matrix4 | null {
    const p = this.part.get(id);
    if (!p) return null;
    const o = p.body * 7, a = this.poses;
    return out.compose(this.v.set(a[o], a[o + 1], a[o + 2]), this.q.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6]), this.one).multiply(p.local);
  }
  /** can the hand pull it? (parts fixed in place can't be) */
  movable(id: string): boolean { const p = this.part.get(id); return !!p && !this.info.bodies[p.body].anchored; }
}

let worker: Worker | null = null;
let view: SimView | null = null;
let run = 0;
/** waiting for an answer to 'advance' */
let busy = false;
/** real time not yet asked for, s */
let owed = 0;
export const activeSim = () => view;

/** A background thread with the physics and the air. */
export const newSimWorker = () => new Worker(new URL('./simWorker.ts', import.meta.url), { type: 'module' });
const send = (m: ToWorker) => worker?.postMessage(m);

/** Why the physics thread stopped when it gave no reason. Found for #149: a thread that can't load says nothing, and it
 *  can't load when the app was updated while this page was open (the page asks for its own build's files; deploys used to
 *  remove them). Then the page's own address serves a different build than this page's scripts. */
async function whyStopped(): Promise<string> {
  const mine = [...document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')].map((x) => new URL(x.src, location.href).pathname);
  try {
    const html = await (await fetch(location.pathname, { cache: 'no-store' })).text();
    if (mine.length && !mine.every((p) => html.includes(p))) return 'Play could not start: the app was updated while this page was open. Reload the page (⌘R); your model comes back.';
  } catch { /* offline: can't tell */ }
  return 'The physics stopped without giving a reason. Reload the page (⌘R; your model comes back) and press Play again; if it happens again, save the model (⌘S) and send it.';
}

function fail(message: string) {
  worker?.terminate(); worker = null; view = null; busy = false;
  usePlay.setState({ status: 'stopped', preparing: null, error: message });
}

function listen(m: FromWorker) {
  if (m.t === 'airResult' || m.run !== run) return;      // an older Play's answer
  switch (m.t) {
    case 'progress': usePlay.setState({ preparing: m.text }); break;
    case 'ready':
      view = new SimView(m.info, m.poses);
      busy = false; owed = 0;
      usePlay.setState({ status: 'playing', preparing: null, time: 0, pace: 1 });
      send({ t: 'run', speed: usePlay.getState().speed });
      if (m.info.warnings.length) useStore.getState().setNotice(m.info.warnings[0]);
      break;
    case 'poses': {
      busy = false;
      if (!view) return;
      view.poses = m.poses; view.time = m.time;
      view.hand = m.hand ? { from: new THREE.Vector3(...m.hand.from), force: m.hand.force } : null;
      view.drives = m.drives; view.lines = m.lines; view.springs = m.springs; view.torsions = m.torsions; view.tunnel = m.tunnel ?? null;
      pace.done += m.did;
      if (usePlay.getState().status === 'paused') publish();   // one step, or posing by hand
      break;
    }
    case 'smoke': useSmoke.setState({ lines: m.lines, wind: m.wind, ms: m.ms }); break;
    case 'error': fail(m.message); break;
  }
}

export async function play() {
  const { status } = usePlay.getState();
  if (status === 'paused') { owed = 0; usePlay.setState({ status: 'playing' }); if (view) send({ t: 'run', speed: usePlay.getState().speed }); return; }
  if (status !== 'stopped') return;
  const project = useStore.getState().project, kernel = kernelOf(project);
  useSmoke.setState({ lines: null, wind: 0, ms: 0 });
  usePlay.setState({ status: 'loading', preparing: 'Building the world…', error: null, drives: [], lines: [], springs: [], torsions: [], tunnel: null, told: Object.fromEntries((project.devices ?? []).map((d) => [d.id, { set: d.set, on: d.on }])) });
  if (!worker) {
    // kept for the next Play: its engines are loaded and it remembers the air of shapes it has seen
    try { worker = newSimWorker(); } catch (e) { fail((e as Error).message); return; }
    worker.onmessage = (e: MessageEvent<FromWorker>) => listen(e.data);
    worker.onerror = (e) => { if (e.message) fail(e.message); else void whyStopped().then(fail); };
  }
  run++; busy = false;
  const g = (kernel.tryGet('world', 'g') as number | undefined) ?? 9.80665;
  // in the wind tunnel the model hangs on its hold, with no floor under it to knock against
  const t = useTunnel.getState(), tunnel = t.on ? { speed: t.speed, free: { ...t.free }, at: { roll: 0, pitch: 0, yaw: 0, ...t.at } } : null;
  send({ t: 'play', run, project, gravity: g, ground: !tunnel && usePlay.getState().ground, air: airFor(project, kernel), tunnel });
}

/** The air Play runs in: the world's density and viscosity (planet, altitude, chamber) and the wind.
 *  None in a vacuum or with the air law switched off — then everything falls alike (Galileo). */
function airFor(project: Project, kernel: ReturnType<typeof kernelOf>) {
  if (kernel.isDisabled('air-on-faces')) return null;
  const rho = kernel.tryGet('world', 'rho') as number | undefined, mu = kernel.tryGet('world', 'mu') as number | undefined;
  if (!rho || !mu) return null;
  const w = project.environment.wind, a = ((w?.toward ?? 0) * Math.PI) / 180, s = w?.speed ?? 0;
  return { rho, mu, wind: [s * Math.cos(a), 0, -s * Math.sin(a)] as [number, number, number] };
}

// The air changes while playing (owner #157: altitude in the wind tunnel): a new altitude, planet or chamber in the World tab
// goes to the running physics at once; the wind stays the running one (the tunnel's, or the World tab's at Play).
useStore.subscribe((s, prev) => {
  if (!view || s.project.environment === prev.project.environment) return;
  const air = airFor(s.project, kernelOf(s.project));
  if (air) send({ t: 'setAir', rho: air.rho, mu: air.mu });
});

export const pause = () => { if (usePlay.getState().status === 'playing') { send({ t: 'stop' }); usePlay.setState({ status: 'paused' }); } };
export const togglePlay = () => (usePlay.getState().status === 'playing' ? pause() : play());

export function reset() {
  // still preparing: the worker can't be interrupted, so it goes and a fresh one is made next time
  if (usePlay.getState().status === 'loading') { worker?.terminate(); worker = null; }
  send({ t: 'reset' });
  run++; view = null; busy = false; holding = false;
  usePlay.setState({ status: 'stopped', preparing: null, time: 0, pull: null, tunnel: null });
  useSmoke.setState({ lines: null, wind: 0, ms: 0 });
}

/** Advance one 60th of a second while paused. */
export function stepOnce() {
  if (!view || busy) return;
  busy = true;
  send({ t: 'advance', dt: 1 / 60 });
}

/** asked for and done since the last look, simulated s */
const pace = { asked: 0, done: 0, since: 0 };
let lastPublish = 0;
function publish() { if (view) usePlay.setState({ time: view.time, pull: view.hand?.force ?? null, drives: view.drives, lines: view.lines, springs: view.springs, torsions: view.torsions, tunnel: view.tunnel }); }

/** Tell a motor or servo what to do while playing. */
export function drive(id: string, set: number, on = true, hold?: number | null) {
  send({ t: 'drive', id, set, on, hold });
  usePlay.setState((s) => ({ told: { ...s.told, [id]: { set, on, hold: hold === undefined ? s.told[id]?.hold ?? null : hold } } }));
}

/** Called every drawn frame by the viewport. Playing, the physics thread runs by itself; paused, holding a part moves the
 *  world on frame by frame (posing by hand). */
export function tick(dt: number) {
  const { status, speed } = usePlay.getState();
  if (!view || (status !== 'playing' && !(status === 'paused' && holding))) return;
  const now = performance.now();
  if (status === 'paused') {
    owed = Math.min(owed + Math.min(dt, 1 / 20), 1 / 20);
    if (!busy) { busy = true; send({ t: 'advance', dt: owed * speed }); owed = 0; }
    return;
  }
  // real time passed (a hidden tab's long gap doesn't count)
  pace.asked += Math.min(dt, 0.25) * speed;
  if (now - lastPublish > 100) { lastPublish = now; publish(); }
  if (now - pace.since > 700) {
    if (pace.asked > 0 && now - pace.since < 2000) usePlay.setState({ pace: Math.min(1, pace.done / pace.asked) });
    pace.asked = pace.done = 0; pace.since = now;
  }
}

// ─── The hand (Play and pause only) ─────────────────────────────────────
// Grab a part and pull it with a spring; physics decides how it moves. While paused, holding a part
// runs the world so you can pose things (it stops again when you let go).
let holding = false;
const target = new THREE.Vector3();
/** Start pulling `partId` at a world point (mm). Returns false if it is fixed in place. */
export function grabPart(partId: string, pointMm: [number, number, number]): boolean {
  if (!view?.movable(partId)) return false;
  target.set(...pointMm);
  send({ t: 'grab', part: partId, point: pointMm });
  holding = true;
  return true;
}
export function pullTo(targetMm: [number, number, number]) { target.set(...targetMm); send({ t: 'pull', target: targetMm }); }
export function releasePart() { send({ t: 'release' }); holding = false; if (view) view.hand = null; usePlay.setState({ pull: null }); }
export const handInfo = () => (holding && view?.hand ? { from: view.hand.from, to: target, force: view.hand.force } : null);
export const isHolding = () => holding;
