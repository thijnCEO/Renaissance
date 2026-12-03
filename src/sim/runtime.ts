// The Play-mode world: Jolt Physics rigid-body dynamics driven by a fixed clock.
// One world, general rules: gravity, contacts (material friction & bounce).
// No object-specific code: mechanisms are built from parts and held by contact.
//
// Engine history (session 3): Rapier until session 3, then Jolt. Measured on the pin hinge, pulling the
// top leaf hard in 8 directions, aluminium and steel (docs/spikes/jolt-lever.spike.test.ts.txt and
// lever.spike.test.ts.txt): Rapier (in cm) held 30/32 pulls up to 300 mm at 1/960 s but flipped to
// "leaf torn off" when its unit scale was nudged, and at 1/3840 s still tore off in 12 of 32 pulls up to
// 1 m. Jolt (in cm, 1/1920 s) held 32/32 up to 1 m with ≤ 0.3 mm dip, using less CPU. Jolt can also set
// friction per contact (needed for friction pairs). The Rapier runtime is kept in docs/spikes/rapier-runtime.ts.txt.

import initJolt from 'jolt-physics/wasm';
import * as THREE from 'three';
import type { SimScene, SimBody, SimCollider, SimDevice } from './simScene';
import { BEARINGS, GYROS, LINES, ROTARY, SERVO_EASE, gyroSettings, motorAmps, motorTorque, type GyroSpec } from '../components/specs';
import { pairFriction } from '../core/friction';
import type { Vec3 } from '../core/math';
import type { AirProps, AirLoad } from '../core/air';
import { LineRun, type LineBody, type LineReading } from './lines';
import { ChainRun, layOut, beadRadius, type ChainNode } from './chain';
import { airAbout, attitudeOf, holdOf, inTunnelAxes, turnFor, type TunnelReading, type TunnelSetup } from './windTunnel';

type JoltModule = Awaited<ReturnType<typeof initJolt>>;
let J: JoltModule | null = null;
let ready: Promise<void> | null = null;
/** Load the physics engine (WebAssembly). The browser passes the bundled .wasm URL; tests need nothing. */
export const initPhysics = (opts?: { wasmUrl?: string }) =>
  (ready ??= initJolt(opts?.wasmUrl ? { locateFile: () => opts.wasmUrl! } : undefined).then((m) => { J = m; }));

/** Fixed physics step. 1/1920 s with 20 velocity + 4 position solver passes: a steel hinge leaf levered
 *  hard against its neighbour (a hand dragging 1 m away, ≈ 7 N) keeps its knuckle within 0.3 mm of the
 *  pin (session 3 spike). */
export const STEP = 1 / 1920;
const VELOCITY_STEPS = 20, POSITION_STEPS = 4;
/** The engine runs in centimetres (100 units per metre); everything outside this file stays in metres
 *  and mm. Why: physics engines carry fixed numeric tolerances sized for metre-big objects. In metres,
 *  Rapier's shape queries were off by ≈ 0.27 mm — half a pin's clearance — and jammed a 5 mm pin in a
 *  6 mm hole (measured, session 3). In centimetres the same queries are exact to ≈ 0.002 mm. */
export const UNITS_PER_M = 100;
const K = UNITS_PER_M;
/** How closely contacts are resolved — the honest accuracy statement shown to the user. Measured
 *  (src/sim/contact-accuracy.test.ts, `REPORT=1` prints it): a pin resting in a bore lands within ≈ 0.05 mm
 *  of where geometry puts it, for 0.25–2 mm clearances and 2.5–22 mm pins. */
export const CONTACT_ACCURACY_MM = 0.1;
/** Contact tolerances, mm. Slop: overlap the solver leaves alone (Jolt's default, 0.02 m, is sized for
 *  metre-big objects — as big as a whole hinge). Speculative distance: how far ahead contacts are predicted. */
const SLOP_MM = 0.02, SPECULATIVE_MM = 0.5;
/** A moving part gets the engine's continuous collision check (a sweep along its path, so it can't pass through something
 *  thin between two steps) only while it travels more than this share of SPECULATIVE_MM in one step. Why: closer than
 *  SPECULATIVE_MM the engine already predicts the contact before the surfaces meet, so a slower part can't pass through
 *  anything; the sweep is then pure cost. Measured (engine track, src/bench/play.bench.test.ts): the engine sweeps a part
 *  whenever it moves more than ¾ of its thinnest collision piece per step, and one sliver of a cut or curved part
 *  (0.03–0.09 mm) made that every part moving faster than ≈ 0.1 m/s: the roll-out drone's steps cost 2.2 ms instead of
 *  0.53 ms. ½ leaves room for a part that speeds up within a step. */
export const SWEEP_FROM = 0.5;
/** Below this sliding speed at a contact, surfaces count as stuck and static friction applies; above it,
 *  kinetic friction (usually lower). Why 10 mm/s: when the engine asks, one step of gravity has already
 *  been added to the speeds (up to 9.8 m/s² × 1/1920 s ≈ 5 mm/s), so a part resting on a slope must not
 *  count as sliding below that. Anything visibly sliding is far faster (session 3, friction pairs). */
export const SLIP_SPEED_MM_S = 10;
/** The hand (grab while playing). Why these: a 1 Hz spring, critically damped (ζ = 1: follows without
 *  wobbling), pulling at most 5 × the part's weight — enough to lift and swing it briskly. */
export let HAND_HZ = 1.0, HAND_DAMPING = 1, HAND_MAX_WEIGHTS = 5;
export const HAND_MIN_KG = 0.1, HAND_MIN_N = 2;
export const setHand = (hz: number, damping: number, maxWeights: number) => { HAND_HZ = hz; HAND_DAMPING = damping; HAND_MAX_WEIGHTS = maxWeights; };

export interface SimOptions {
  /** m/s², downward */
  gravity: number;
  /** a floor under the model */
  ground: boolean;
  /** fixed physics step, s (default STEP) */
  step?: number;
  /** air around the model (null/absent = vacuum, or the air law switched off) */
  air?: (AirProps & { /** wind, m/s, world */ wind: Vec3 }) | null;
}

/** Highest spin a body may have, rad/s (≈ 40 000 rpm: small motors and model propellers). */
export const MAX_SPIN_RAD_S = 4200;

/** Farthest a body may turn in one step, rad. A gyroscope (steel wheel held at one end) at 800 rad/s, against the textbook:
 *  0.42 rad per step: it loses a third of its speed and wanders off; 0.1 rad: its round walk is right to 1 % (session 7). */
export const MAX_TURN = 0.11;
/** Small steps per step while bearings, motors or servos close a loop (a linkage: crank, rod, rocker and frame) AND that loop is
 *  loaded. Each pin is solved on its own, so in a loaded loop they fight each other and give way. Measured on the Humboldt's
 *  over-centre lock (servo off, 20 N pushing each wing 2 aft): its pins open 10.8 mm and it folds 68° at the normal step;
 *  2 small steps: 6.2 mm, 64°; 4: 1.6 mm, 5°; 8: 0.14 mm, 1°. 255 solver passes instead held only 3 N. */
export const LOOP_FINER = 8;
/** When a loop pin opens wider than LOOP_GAP_MM (the gap between where its two bodies hold it), the steps are split into
 *  LOOP_FINER at once; once every pin has stayed within LOOP_CALM_MM for LOOP_CALM_S, coarser again (÷2). Measured on the
 *  Humboldt (session 9): resting on the ground under its own weight its pins sit 0.08–0.095 mm apart at the normal step and
 *  0.03–0.06 at 8 small steps (the solver's steady give, not growing), while a loop that gives way keeps opening (10.8 mm under
 *  20 N). So an idle or lightly loaded linkage runs at the normal step (the fixed 8 made every Humboldt step 8 × dearer), and
 *  the lock under 20 N folds 1.9° at worst and settles at 0.8° (fixed 8: 1.0°). Going up step by step (×2) let it fold 2.7°;
 *  starting at 0.2 mm, 2.6°. */
export const LOOP_GAP_MM = 0.12, LOOP_CALM_MM = 0.1, LOOP_CALM_S = 0.1;

/** Air forces are worked out every AIR_EVERY physics steps (1/240 s) and held in between. Why: air
 *  changes how a body moves over tens of milliseconds at the quickest (a light sheet settling to its
 *  top speed), contacts over a fraction of a millisecond; 1/240 s is 8× finer than the fastest air
 *  effect we model and keeps the air layer to a few % of the step time. */
export const AIR_EVERY = 8;
/** Where the coupled flow could change the push by less than this fraction of a body's weight, only the simple per-face push is
 *  worked out (BodyFlow.load). Why 1 %: the two air models then differ by at most 0.1 m/s² of acceleration, invisible in Play;
 *  measured, a 4 g crank swung by a servo otherwise ran 19 solves (0.4 s each) for pushes of 0.00005 N. (Tried in session 9:
 *  the force through a part's pins as the yardstick instead of its weight — no measured gain on the Humboldt, dropped.) */
export const NEGLIGIBLE_AIR = 0.01;
/** A spring's push is worked out directly while ω·h (its bounce speed × the step) is below this; above, by the engine's soft limit. */
export const SPRING_EXPLICIT = 0.5;

type BodyID = InstanceType<JoltModule['BodyID']>;

interface Drive { d: SimDevice; hinge: InstanceType<JoltModule['HingeConstraint']>; /** the pin's point in each body's own frame (m), for loops: how far the pin has opened */ pa: THREE.Vector3; pb: THREE.Vector3; inLoop: boolean; set: number; on: boolean; volts?: number; /** rad turned since the start */ turned: number; last: number; torque: number; speed: number; /** s standing still at full power */ stalled: number; /** a motor told to hold its shaft at this angle, rad from where it started (the wind tunnel's Hold and Reset); null: it runs at `set` */ hold: number | null }
/** rpm and degrees of the shaft relative to its housing; torque it gives (N·m), current (A); a bearing's load (N);
 *  a gyro chip's output about its X, Y, Z (°/s) and whether it is at the end of its range */
/** a coil spring now: length (mm), push (N), all coils touching, pushed past what gives it a set */
export interface SpringReading { id: string; name: string; length: number; force: number; solid: boolean; overloaded: boolean }
/** a torsion spring now: how far wound (°), moment (N·m), past what gives it a set */
export interface TorsionReading { id: string; name: string; wound: number; moment: number; overloaded: boolean }
export interface DriveReading { id: string; rpm: number; angle: number; torque: number; load: number; amps: number; stalled: boolean; rates?: Vec3; saturated?: boolean }
interface Gyro { d: SimDevice; s: GyroSpec; fs: number; lsb: number; tau: number; bw: number; y: number[]; m: number[]; out: Vec3; rnd: () => number }
/** Repeatable random numbers (mulberry32), so a run plays the same every time. */
const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export class Simulation {
  private jolt: InstanceType<JoltModule['JoltInterface']>;
  private bi: ReturnType<ReturnType<InstanceType<JoltModule['JoltInterface']>['GetPhysicsSystem']>['GetBodyInterface']>;
  readonly bodies = new Map<string, BodyID>();
  time = 0;
  readonly step: number;
  readonly warnings: string[] = [];
  private acc = 0;
  // reusable engine-side vectors: every `new` lives in the engine's memory until freed, so reuse them
  private tv: InstanceType<JoltModule['Vec3']>;
  private tr: InstanceType<JoltModule['RVec3']>;
  /** every collider in the world, by the index stored as its sub-shape user data (0 = the floor) */
  private colliderOf: (SimCollider | null)[] = [null];
  private ownPair = new Map<number, boolean>();
  private muCache = new Map<number, { static: number; kinetic: number }>();
  private listener: InstanceType<JoltModule['ContactListenerJS']>;
  /** latest air load on each moving body (body frame, moments about its centre of mass) */
  readonly airLoads = new Map<string, AirLoad>();
  private air: SimOptions['air'];
  /** the air model of each moving body, built when air first touches it */
  readonly flows = new Map<string, import('../core/flow').BodyFlow>();
  private stepCount = 0;
  private tq: InstanceType<JoltModule['Vec3']>;

  constructor(readonly scene: SimScene, opts: SimOptions) {
    if (!J) throw new Error('initPhysics() has not finished');
    this.step = opts.step ?? STEP;
    const settings = new J.JoltSettings();
    // limits sized for desk-sized models (thousands of contacts); the engine's scratch memory scales with them
    settings.mMaxBodies = 2048; settings.mMaxBodyPairs = 16384; settings.mMaxContactConstraints = 8192;
    // two layers: things that never move (0) and things that do (1)
    const pairs = new J.ObjectLayerPairFilterTable(2);
    pairs.EnableCollision(0, 1); pairs.EnableCollision(1, 1);
    const bp = new J.BroadPhaseLayerInterfaceTable(2, 2);
    bp.MapObjectToBroadPhaseLayer(0, new J.BroadPhaseLayer(0));
    bp.MapObjectToBroadPhaseLayer(1, new J.BroadPhaseLayer(1));
    settings.mObjectLayerPairFilter = pairs;
    settings.mBroadPhaseLayerInterface = bp;
    settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(settings.mBroadPhaseLayerInterface, 2, settings.mObjectLayerPairFilter, 2);
    this.jolt = new J.JoltInterface(settings);
    J.destroy(settings);
    const ps = this.jolt.GetPhysicsSystem();
    const phs = ps.GetPhysicsSettings();
    phs.mPenetrationSlop = (SLOP_MM / 1000) * K;
    phs.mSpeculativeContactDistance = (SPECULATIVE_MM / 1000) * K;
    phs.mManifoldTolerance = (0.01 / 1000) * K;
    phs.mMaxPenetrationDistance = (1 / 1000) * K;
    phs.mNumVelocitySteps = VELOCITY_STEPS;
    phs.mNumPositionSteps = POSITION_STEPS;
    phs.mAllowSleeping = false;
    ps.SetPhysicsSettings(phs);
    this.tv = new J.Vec3(0, -opts.gravity * K, 0);
    this.tr = new J.RVec3(0, 0, 0);
    this.tq = new J.Vec3(0, 0, 0);
    this.air = opts.air && opts.air.rho > 0 ? opts.air : null;
    ps.SetGravity(this.tv);
    this.bi = ps.GetBodyInterface();

    // Friction per touching pair (core/friction.ts): the engine asks for every new or continuing contact
    // and gets the μ of exactly these two surfaces — static while they grip, kinetic once they slip.
    const L = (this.listener = new J.ContactListenerJS());
    L.OnContactValidate = () => J!.ValidateResult_AcceptAllContactsForThisBodyPair;
    // a new contact starts gripping (static): the impact itself is what friction has to stop first
    L.OnContactAdded = (b1, b2, m, s) => this.onContact(b1, b2, m, s, true);
    L.OnContactPersisted = (b1, b2, m, s) => this.onContact(b1, b2, m, s, false);
    L.OnContactRemoved = () => {};
    ps.SetContactListener(L);

    this.hasFloor = opts.ground;
    if (opts.ground) {
      const box = new J.BoxShapeSettings(new J.Vec3(200 * K, 0.05 * K, 200 * K), 0);
      const cs = new J.BodyCreationSettings(box.Create().Get(), new J.RVec3(0, (scene.groundY - 0.05) * K, 0), new J.Quat(0, 0, 0, 1), J.EMotionType_Static, 0);
      cs.mFriction = 0.8; cs.mRestitution = 0.2;
      this.bi.CreateAndAddBody(cs, J.EActivation_DontActivate);
    }
    this.warnings.push(...scene.warnings);
    for (const b of scene.bodies) this.bodies.set(b.id, this.addBody(b));
    for (const d of scene.devices) this.addDevice(d);
    for (const x of this.drives.values()) x.inLoop = inLoop(scene.devices, x.d);
    this.loops = [...this.drives.values()].some((x) => x.inLoop);
    this.gravity = opts.gravity;
    for (const sp of scene.springs ?? []) this.addSpring(sp);
    for (const t of scene.torsions ?? []) this.addTorsion(t);
    for (const l of scene.lines ?? []) {
      if (!l.ends[0].body || !l.ends[1].body || l.chain) { this.addChain(l); continue; }
      const r = new LineRun(l);
      if (!r.spec) { this.warnings.push(`${l.name}: unknown line “${l.spec}”, left out.`); continue; }
      if (r.bodies().every((b) => scene.bodies.find((x) => x.id === b)?.anchored)) continue;
      this.lines.push(r);
    }
  }

  // ─── Coil springs: push while shorter than free length, never pull, stop dead at solid length ─────────────
  // Each is two engine constraints between its seats: a distance that may not fall below the free length without the spring's
  // rate pushing back (a soft limit, k = G d⁴ / 8 D³ n), and one that may not fall below the solid length at all (coils touching).
  // Why not always the engine's soft limit: it is worked out implicitly, which loses energy each bounce when the step is coarse
  // for the spring (measured: a 50 g weight thrown by the 71491CS rose 22 % short). So where the spring is soft enough for the
  // step (ω·h < SPRING_EXPLICIT), its push k·(free − length) is worked out directly each small step (loses < 1 %); only stiffer
  // springs on light parts use the soft limit, which stays steady at any stiffness.
  readonly springs: { s: import('./simScene').SimSpring; soft: InstanceType<JoltModule['DistanceConstraint']> | null; hard: InstanceType<JoltModule['DistanceConstraint']>; force: number; c: number }[] = [];
  private addSpring(sp: import('./simScene').SimSpring) {
    const Jm = J!, ps = this.jolt.GetPhysicsSystem();
    const sb = (id: string) => this.scene.bodies.find((x) => x.id === id)!;
    const w = (e: { body: string; p: Vec3 }) => { const c = sb(e.body).com; return [e.p[0] + c[0], e.p[1] + c[1], e.p[2] + c[2]]; };
    const A = w(sp.ends[0]), B = w(sp.ends[1]);
    // its own wobble dies away slowly: steel springs ring (damping ratio 1 % against the two bodies' reduced mass)
    const m = (b: string) => (sb(b).anchored ? Infinity : sb(b).mass), ma = m(sp.ends[0].body), mb = m(sp.ends[1].body);
    const mr = 1 / ((isFinite(ma) ? 1 / ma : 0) + (isFinite(mb) ? 1 / mb : 0));
    const make = (min: number, k: number) => {
      const d = new Jm.DistanceConstraintSettings();
      d.mSpace = Jm.EConstraintSpace_WorldSpace;
      d.mPoint1 = new Jm.RVec3(A[0] * K, A[1] * K, A[2] * K); d.mPoint2 = new Jm.RVec3(B[0] * K, B[1] * K, B[2] * K);
      d.mMinDistance = min * K; d.mMaxDistance = 1000 * K;
      if (k) { const ls = d.mLimitsSpringSettings; ls.mMode = Jm.ESpringMode_StiffnessAndDamping; ls.mStiffness = k; ls.mDamping = isFinite(mr) ? 2 * 0.01 * Math.sqrt(k * mr) : 0; }
      const c = Jm.castObject(d.Create(this.body(sp.ends[0].body), this.body(sp.ends[1].body)), Jm.DistanceConstraint);
      ps.AddConstraint(c); Jm.destroy(d);
      return c;
    };
    const direct = isFinite(mr) && Math.sqrt(sp.k / mr) * this.step < SPRING_EXPLICIT;
    this.springs.push({ s: sp, soft: direct ? null : make(sp.free, sp.k), hard: make(sp.solid, 0), force: 0, c: isFinite(mr) ? 2 * 0.01 * Math.sqrt(sp.k * mr) : 0 });
  }
  /** The push of every spring worked out directly (see above), at both seats, for this small step. */
  private pushSprings() {
    for (const x of this.springs) {
      if (x.soft) continue;
      const e = x.s.ends.map((en) => { const id = this.bodies.get(en.body)!, o = this.pose(en.body), r = new THREE.Vector3(...en.p).applyQuaternion(o.q), lv = this.bi.GetLinearVelocity(id), av = this.bi.GetAngularVelocity(id);
        return { id, anch: !!this.scene.bodies.find((b) => b.id === en.body)?.anchored, p: r.clone().add(o.t), v: new THREE.Vector3(lv.GetX() / K, lv.GetY() / K, lv.GetZ() / K).add(new THREE.Vector3(av.GetX(), av.GetY(), av.GetZ()).cross(r)) }; });
      const d = e[1].p.clone().sub(e[0].p), len = d.length();
      if (len >= x.s.free || len < 1e-9) { x.force = 0; continue; }
      d.divideScalar(len);
      const F = Math.max(0, x.s.k * (x.s.free - len) - x.c * e[1].v.clone().sub(e[0].v).dot(d));
      x.force = F;
      e.forEach((en, i) => {
        if (en.anch) return;
        const f = d.clone().multiplyScalar(i ? F : -F);
        this.tv.Set(f.x * K, f.y * K, f.z * K); this.tr.Set(en.p.x * K, en.p.y * K, en.p.z * K);
        this.bi.AddForce(en.id, this.tv, this.tr, J!.EActivation_Activate);
      });
    }
  }
  /** What every spring is doing: its length (mm), push (N), whether it is solid and whether that push would give it a set. */
  springReadings(): SpringReading[] {
    return this.springs.map((x) => {
      const p = (e: { body: string; p: Vec3 }) => { const o = this.pose(e.body); return new THREE.Vector3(...e.p).applyQuaternion(o.q).add(o.t); };
      const len = p(x.s.ends[0]).distanceTo(p(x.s.ends[1]));
      return { id: x.s.id, name: x.s.name, length: len * 1000, force: x.force, solid: len <= x.s.solid + 2e-5, overloaded: x.force > x.s.setForce };
    });
  }
  private readSprings(h: number) { for (const x of this.springs) x.force = (x.soft ? Math.abs(x.soft.GetTotalLambdaPosition()) / h / K : x.force) + Math.abs(x.hard.GetTotalLambdaPosition()) / h / K; }

  // ─── Torsion springs: twist one body against another about an axis, k = d⁴ E / 64 D N ────────────────────
  // How far it is wound = its start wind minus how far b has turned against a about the axis since the start (bodies start
  // unturned, so the relative turn is read straight from their orientations). Its moment k·wind (if its legs only rest on
  // the parts, only while wound) is given to both bodies every small step, directly while that is steady (ω·h < SPRING_EXPLICIT,
  // loses almost no energy), else worked out implicitly with the two bodies' turning inertia (steady at any stiffness).
  readonly torsions: { s: import('./simScene').SimTorsion; last: number; turned: number; moment: number; c: number; direct: boolean }[] = [];
  private addTorsion(t: import('./simScene').SimTorsion) {
    const W = this.axisInvInertia(t);
    // its own wobble dies away slowly: 1 % damping against the turning inertia it sees
    const I = W > 0 ? 1 / W : Infinity;
    this.torsions.push({ s: t, last: 0, turned: 0, moment: 0, c: isFinite(I) ? 2 * 0.01 * Math.sqrt(t.k * I) : 0, direct: isFinite(I) && Math.sqrt(t.k * W) * this.step < SPRING_EXPLICIT });
  }
  /** 1 / (turning inertia about the spring's axis) of the two bodies together, world, now. */
  private axisInvInertia(t: import('./simScene').SimTorsion) {
    let W = 0;
    for (const id of [t.bodyA, t.bodyB]) {
      const sb = this.scene.bodies.find((b) => b.id === id)!;
      if (sb.anchored) continue;
      const q = this.pose(id).q.multiply(new THREE.Quaternion(...sb.frame)), n = this.av.set(...t.axis).applyQuaternion(this.pose(t.bodyA).q).applyQuaternion(q.clone().invert());
      W += (n.x * n.x) / sb.principal[0] + (n.y * n.y) / sb.principal[1] + (n.z * n.z) / sb.principal[2];
    }
    return W;
  }
  private twistSprings(h: number) {
    for (const x of this.torsions) {
      const t = x.s, qa = this.pose(t.bodyA).q, qb = this.pose(t.bodyB).q;
      // b's turn against a about the axis (in a's frame), counted past half a turn
      const r = qa.clone().invert().multiply(qb), a = 2 * Math.atan2(r.x * t.axis[0] + r.y * t.axis[1] + r.z * t.axis[2], r.w);
      x.turned += Math.atan2(Math.sin(a - x.last), Math.cos(a - x.last)); x.last = a;
      const n = this.av.set(...t.axis).applyQuaternion(qa).clone();
      const wa = this.bi.GetAngularVelocity(this.bodies.get(t.bodyA)!), wb = this.bi.GetAngularVelocity(this.bodies.get(t.bodyB)!);
      const rel = (wb.GetX() - wa.GetX()) * n.x + (wb.GetY() - wa.GetY()) * n.y + (wb.GetZ() - wa.GetZ()) * n.z;
      const wound = t.wind - x.turned;
      if (!t.hooked && wound <= 0) { x.moment = 0; continue; }
      let M: number;
      if (x.direct) M = t.k * wound - x.c * rel;
      else { const W = this.axisInvInertia(t), kh = t.k * h + x.c; M = (t.k * wound - kh * rel) / (1 + kh * h * W); }
      if (!t.hooked) M = Math.max(0, M);
      x.moment = M;
      for (const [id, sgn] of [[t.bodyA, -1], [t.bodyB, 1]] as const) {
        if (this.scene.bodies.find((b) => b.id === id)?.anchored) continue;
        this.tq.Set(n.x * M * sgn * K * K, n.y * M * sgn * K * K, n.z * M * sgn * K * K);
        this.bi.AddTorque(this.bodies.get(id)!, this.tq, J!.EActivation_Activate);
      }
    }
  }
  /** What every torsion spring is doing: how far it is wound (°), its moment (N·m), and whether that would give it a set. */
  torsionReadings(): TorsionReading[] {
    return this.torsions.map((x) => ({ id: x.s.id, name: x.s.name, wound: ((x.s.wind - x.turned) * 180) / Math.PI, moment: x.moment, overloaded: Math.abs(x.moment) > x.s.setMoment }));
  }

  // ─── Lines (sim/lines.ts): pull, never push; stretch; grip or slide over round parts; snap ─────────────
  readonly lines: (LineRun | ChainRun)[] = [];
  /** beads of loose lines (sim/chain.ts): their mass, kg */
  private beads = new Map<string, number>();
  private tq4 = new J!.Quat(0, 0, 0, 1);
  /** bead shapes (their user data) → the line's friction */
  private beadMu = new Map<number, { static: number; kinetic: number }>();
  /** engine body → its place along its line */
  private beadAt = new Map<number, number>();
  /** A line with a loose end: a chain of beads with the line's own weight, its tied ends on their parts (sim/chain.ts). */
  private addChain(l: import('./simScene').SimLine) {
    const Jm = J!, spec = LINES[l.spec];
    if (!spec) { this.warnings.push(`${l.name}: unknown line “${l.spec}”, left out.`); return; }
    const com = (b: string) => new THREE.Vector3(...this.scene.bodies.find((x) => x.id === b)!.com);
    const { n, pts } = layOut(l, (e) => new THREE.Vector3(...l.ends[e].p).add(com(l.ends[e].body)));
    const nodes: ChainNode[] = pts.map((_, i) => {
      const end = i === 0 ? l.ends[0] : i === n ? l.ends[1] : null;
      if (end?.body) return { body: end.body, p: new THREE.Vector3(...end.p), bead: false };
      return { body: `~${l.id}#${i}`, p: new THREE.Vector3(), bead: true };
    });
    const run = new ChainRun(l, nodes), m = run.beadMass(), r = beadRadius(spec);
    const shape = new Jm.CapsuleShapeSettings((l.length / n / 2) * K, r * K).Create().Get();
    this.colliderOf.push(null as never); shape.SetUserData(this.colliderOf.length - 1); this.beadMu.set(this.colliderOf.length - 1, spec.mu);
    nodes.forEach((x, i) => {
      if (!x.bead) return;
      const t = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]), q = t.lengthSq() > 1e-12 ? new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), t.normalize()) : new THREE.Quaternion();
      const cs = new Jm.BodyCreationSettings(shape, new Jm.RVec3(pts[i].x * K, pts[i].y * K, pts[i].z * K), new Jm.Quat(q.x, q.y, q.z, q.w), Jm.EMotionType_Dynamic, 1);
      // a bead only moves along, never rolls: the line's links, not round beads, decide how it lies
      cs.mAllowedDOFs = Jm.EAllowedDOFs_TranslationX | Jm.EAllowedDOFs_TranslationY | Jm.EAllowedDOFs_TranslationZ;
      cs.mOverrideMassProperties = Jm.EOverrideMassProperties_CalculateInertia; cs.mMassPropertiesOverride.mMass = m;
      cs.mFriction = spec.mu.static; cs.mRestitution = 0;
      cs.mMotionQuality = Jm.EMotionQuality_Discrete; cs.mAllowSleeping = false;   // swept only while fast (SWEEP_FROM)
      cs.mLinearDamping = 0; cs.mAngularDamping = 0; cs.mMaxLinearVelocity = 500 * K;
      const body = this.bi.CreateBody(cs);
      this.bi.AddBody(body.GetID(), Jm.EActivation_Activate);
      this.bodies.set(x.body, body.GetID()); this.beads.set(x.body, m); this.beadAt.set(body.GetID().GetIndexAndSequenceNumber(), i);
      Jm.destroy(cs);
    });
    this.lines.push(run);
  }
  private gravity = 9.80665;
  private linesStarted = false;
  /** Work out every line's pull for a step of h seconds and give it to the bodies as impulses (before the engine's step). */
  private stepLines(h: number) {
    const cache = new Map<string, LineBody>();
    const B = (id: string): LineBody => {
      let b = cache.get(id);
      if (b) return b;
      const bid = this.bodies.get(id)!, bead = this.beads.get(id);
      const sb = bead !== undefined ? { anchored: false, mass: bead, frame: [0, 0, 0, 1] as const, principal: [Infinity, Infinity, Infinity] as const } : this.scene.bodies.find((x) => x.id === id)!;
      const p = this.bi.GetCenterOfMassTransform(bid).GetTranslation(), r = this.bi.GetRotation(bid), lv = this.bi.GetLinearVelocity(bid), av = this.bi.GetAngularVelocity(bid);
      const q = new THREE.Quaternion(r.GetX(), r.GetY(), r.GetZ(), r.GetW());
      const dyn = !sb.anchored;
      const invI = new THREE.Matrix3();
      if (dyn) {
        const R = new THREE.Matrix4().makeRotationFromQuaternion(q.clone().multiply(new THREE.Quaternion(...sb.frame)));
        const R3 = new THREE.Matrix3().setFromMatrix4(R), D = new THREE.Matrix3().set(1 / sb.principal[0], 0, 0, 0, 1 / sb.principal[1], 0, 0, 0, 1 / sb.principal[2]);
        invI.copy(R3).multiply(D).multiply(R3.clone().transpose());
      } else invI.set(0, 0, 0, 0, 0, 0, 0, 0, 0);
      // the speed the engine will start its step with: gravity is added at its start
      b = { x: new THREE.Vector3(p.GetX() / K, p.GetY() / K, p.GetZ() / K), q, v: dyn ? new THREE.Vector3(lv.GetX() / K, lv.GetY() / K - this.gravity * h, lv.GetZ() / K) : new THREE.Vector3(), w: dyn ? new THREE.Vector3(av.GetX(), av.GetY(), av.GetZ()) : new THREE.Vector3(), invM: dyn ? 1 / sb.mass : 0, invI };
      cache.set(id, b);
      return b;
    };
    const out = new Map<string, { P: THREE.Vector3; L: THREE.Vector3 }>();
    const Jm = J!, ps = this.jolt.GetPhysicsSystem();
    for (const r of this.lines) {
      if (r instanceof ChainRun) {
        r.solve(B, h, out);
        // each bead's rod turned along the line as it lies now (it can't turn by itself: sim/chain.ts)
        for (const a of r.aims()) { this.tq4.Set(a.q.x, a.q.y, a.q.z, a.q.w); this.bi.SetRotation(this.bodies.get(a.body)!, this.tq4, Jm.EActivation_DontActivate); }
        continue;
      }
      if (r.broken) continue;
      if (!this.linesStarted) r.start(B); else { r.geometry(B); r.shareOut(B); r.geometry(B); }
      const spans = r.solve(B, h, out);
      r.after(B);
      // gripping sections: an engine spring that only pulls, made fresh each step at the points where the line touches now
      for (const sp of spans) {
        const da = !this.scene.bodies.find((x) => x.id === sp.ba)?.anchored, db = !this.scene.bodies.find((x) => x.id === sp.bb)?.anchored;
        if (!da && !db) continue;
        const d = new Jm.DistanceConstraintSettings();
        d.mSpace = Jm.EConstraintSpace_WorldSpace;
        d.mPoint1 = new Jm.RVec3(sp.a.x * K, sp.a.y * K, sp.a.z * K); d.mPoint2 = new Jm.RVec3(sp.b.x * K, sp.b.y * K, sp.b.z * K);
        d.mMinDistance = 0; d.mMaxDistance = sp.rest * K;
        const ls = d.mLimitsSpringSettings;
        ls.mMode = Jm.ESpringMode_StiffnessAndDamping; ls.mStiffness = sp.stiffness; ls.mDamping = sp.damping;
        const c = Jm.castObject(d.Create(this.body(sp.ba), this.body(sp.bb)), Jm.DistanceConstraint);
        ps.AddConstraint(c);
        this.lineSprings.push({ run: r, k: sp.k, c });
        Jm.destroy(d);
      }
    }
    this.linesStarted = true;
    for (const [id, o] of out) {
      if (this.scene.bodies.find((x) => x.id === id)?.anchored) continue;
      const body = this.body(id);
      this.tv.Set(o.P.x * K, o.P.y * K, o.P.z * K); body.AddImpulse(this.tv);
      this.tq.Set(o.L.x * K * K, o.L.y * K * K, o.L.z * K * K); body.AddAngularImpulse(this.tq);
    }
  }
  /** this step's engine springs for gripping line sections; read and removed after the step */
  private lineSprings: { run: LineRun; k: number; c: InstanceType<JoltModule['DistanceConstraint']> }[] = [];
  private afterLines(h: number) {
    const ps = this.jolt.GetPhysicsSystem(), by = new Map<LineRun, Map<number, number>>();
    for (const s of this.lineSprings) {
      // the engine counts a pull (at the longest limit) as negative
      const T = -s.c.GetTotalLambdaPosition() / h / K;
      let m = by.get(s.run); if (!m) by.set(s.run, (m = new Map())); m.set(s.k, Math.max(0, T));
      ps.RemoveConstraint(s.c);
    }
    this.lineSprings = [];
    let B: ((id: string) => LineBody) | null = null;
    for (const r of this.lines) {
      if (r instanceof ChainRun) {
        const was = r.broken;
        r.settle();
        B ??= (id: string) => { const { t, q } = this.pose(id); return { x: t, q, v: new THREE.Vector3(), w: new THREE.Vector3(), invM: 0, invI: new THREE.Matrix3() }; };
        r.place(B);
        if (r.broken && !was) this.warnings.push(`${r.l.name} snapped at ${Math.round(r.brokeAt)} N (its breaking load is ${Math.round(r.spec.breaking)} N).`);
        continue;
      }
      if (r.broken) continue;
      const was = r.broken;
      r.settle(by.get(r) ?? new Map());
      if (r.broken && !was) this.warnings.push(`${r.l.name} snapped at ${Math.round(r.brokeAt)} N (its breaking load is ${Math.round(r.spec.breaking)} N).`);
    }
  }
  /** What every line is doing right now: pull, stretch, whether it snapped, and its path for drawing. */
  lineReadings(): LineReading[] { return this.lines.map((r) => r.reading()); }

  private addBody(b: SimBody): BodyID {
    const Jm = J!;
    const comp = new Jm.StaticCompoundShapeSettings();
    let friction = 0.5, restitution = 0.3;
    for (const c of b.colliders) {
      friction = c.friction; restitution = c.restitution;
      const s = c.shape;
      let sub: InstanceType<JoltModule['ShapeSettings']>;
      switch (s.kind) {
        case 'hull': {
          const h = new Jm.ConvexHullShapeSettings();
          for (let i = 0; i < s.points.length; i += 3) h.mPoints.push_back(new Jm.Vec3(s.points[i] * K, s.points[i + 1] * K, s.points[i + 2] * K));
          h.mMaxConvexRadius = 0;                      // sharp edges: exact geometry, no rounding
          h.mHullTolerance = (0.001 / 1000) * K;
          sub = h; break;
        }
        case 'capsule': sub = new Jm.CapsuleShapeSettings(Math.max(1e-6, s.halfHeight * K), s.radius * K); break;
        case 'ball': sub = new Jm.SphereShapeSettings(s.radius * K); break;
        case 'cylinder': sub = new Jm.CylinderShapeSettings(s.halfHeight * K, s.radius * K, 0); break;
        case 'roundCuboid': sub = new Jm.BoxShapeSettings(new Jm.Vec3((s.half[0] + s.radius) * K, (s.half[1] + s.radius) * K, (s.half[2] + s.radius) * K), 0); break;
      }
      // label the shape with its collider's index, so contacts can tell which surfaces touch
      // (a compound reports its inner shapes' user data, not the compound slot's)
      this.colliderOf.push(c);
      const made = sub.Create().Get();
      made.SetUserData(this.colliderOf.length - 1);
      comp.AddShapeShape(new Jm.Vec3(c.position[0] * K, c.position[1] * K, c.position[2] * K), new Jm.Quat(c.rotation[0], c.rotation[1], c.rotation[2], c.rotation[3]), made, this.colliderOf.length - 1);
    }
    let shape = comp.Create().Get();
    // The body's origin is its exact centre of mass (from the physics core); the engine's own estimate
    // (from collider volumes) is shifted back onto it.
    const sc = shape.GetCenterOfMass();
    if (Math.hypot(sc.GetX(), sc.GetY(), sc.GetZ()) > 1e-9)
      shape = new Jm.OffsetCenterOfMassShapeSettings(new Jm.Vec3(-sc.GetX(), -sc.GetY(), -sc.GetZ()), comp).Create().Get();
    const dyn = !b.anchored;
    const cs = new Jm.BodyCreationSettings(shape, new Jm.RVec3(b.com[0] * K, b.com[1] * K, b.com[2] * K), new Jm.Quat(0, 0, 0, 1), dyn ? Jm.EMotionType_Dynamic : Jm.EMotionType_Static, dyn ? 1 : 0);
    cs.mFriction = friction; cs.mRestitution = restitution;
    cs.mMotionQuality = Jm.EMotionQuality_Discrete;   // continuous collision only while fast enough to need it (sweepFast)
    cs.mAllowSleeping = false;
    cs.mMaxLinearVelocity = 500 * K;
    // Jolt's default cap is 15π rad/s (450 rpm): it silently clipped every faster spin (a turbine, a fan,
    // a drill). MAX_SPIN_RAD_S: above what small motors and model propellers do; a step of 1/1920 s is then up to a third
    // of a turn, fine for round things in a bearing, too coarse for teeth or blades touching something that fast.
    cs.mMaxAngularVelocity = MAX_SPIN_RAD_S;
    cs.mLinearDamping = 0; cs.mAngularDamping = 0;
    // a spinning body resists being tipped and tumbles about its middle axis: the −ω × (I ω) term, which the engine leaves
    // out unless asked (found in session 7: no gyro could ever have worked)
    cs.mApplyGyroscopicForce = true;
    const body = this.bi.CreateBody(cs);
    if (dyn) {
      // exact mass and inertia (principal moments + axes) from the physics core
      const mp = body.GetMotionProperties();
      mp.SetInverseMass(1 / b.mass);
      mp.SetInverseInertia(new Jm.Vec3(1 / (b.principal[0] * K * K), 1 / (b.principal[1] * K * K), 1 / (b.principal[2] * K * K)), new Jm.Quat(b.frame[0], b.frame[1], b.frame[2], b.frame[3]));
    }
    this.bi.AddBody(body.GetID(), dyn ? Jm.EActivation_Activate : Jm.EActivation_DontActivate);
    return body.GetID();
  }

  // ─── Bearings, motors, servos (components/specs.ts) ─────────────────────
  // Inside a bought component: an axis that b can only turn about, as its balls or bushings hold it, with that component's
  // own friction, and for a motor a torque that follows its real torque–speed line. The engine solves "turn toward this
  // speed with at most this torque"; speed and torque are set from the line every step, so light loads run at the no-load
  // speed, heavy ones slow it, too heavy ones stall it, and everything pushes back on the housing.
  readonly drives = new Map<string, Drive>();
  // ─── Gyro chips: what the part they sit on is really doing, as the chip reports it ─────────────────
  // The body's turning speed about the chip's own axes (which turn with it), through a one-step filter whose delay is the
  // data sheet's (or, where it gives none, that of a filter with the stated bandwidth), plus noise of exactly the data sheet's
  // size (noise density × √bandwidth) and shape (the same filter), then cut to whole counts and to the ends of its range.
  readonly gyros = new Map<string, Gyro>();
  private addGyro(d: SimDevice) {
    const s = GYROS[d.device.spec];
    if (!s) return;
    const g = gyroSettings(s, d.device.range, d.device.filter);
    let h = 0; for (const c of d.id) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
    this.gyros.set(d.id, { d, s, fs: g.fs, lsb: g.lsb, tau: g.ms ? g.ms / 1000 : 1 / (4 * g.hz), bw: g.hz, y: [0, 0, 0], m: [0, 0, 0], out: [0, 0, 0], rnd: random(h) });
  }
  private senseGyros(dt: number) {
    for (const g of this.gyros.values()) {
      const w = this.bi.GetAngularVelocity(this.bodies.get(g.d.bodyA)!), q = this.bi.GetRotation(this.bodies.get(g.d.bodyA)!);
      this.aq.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW());
      const a = 1 - Math.exp(-dt / g.tau), scale = (g.s.noise * Math.sqrt(g.bw)) / Math.sqrt(a / (2 - a)), top = 32767 / g.lsb;
      for (let i = 0; i < 3; i++) {
        const ax = this.av.set(...g.d.frame![i]).applyQuaternion(this.aq), rate = ((w.GetX() * ax.x + w.GetY() * ax.y + w.GetZ() * ax.z) * 180) / Math.PI;
        // a normal random number (Box–Muller) for the noise
        const n = Math.sqrt(-2 * Math.log(1 - g.rnd())) * Math.cos(2 * Math.PI * g.rnd());
        g.y[i] += a * (rate - g.y[i]); g.m[i] += a * (n - g.m[i]);
        g.out[i] = Math.max(-32768 / g.lsb, Math.min(top, Math.round((g.y[i] + g.m[i] * scale) * g.lsb) / g.lsb));
      }
    }
  }

  private addDevice(d: SimDevice) {
    if (d.device.kind === 'gyro') { this.addGyro(d); return; }
    const Jm = J!, h = new Jm.HingeConstraintSettings(), P = d.point, A = new THREE.Vector3(...d.axis).normalize(), N = new THREE.Vector3(Math.abs(A.x) < 0.9 ? 1 : 0, Math.abs(A.x) < 0.9 ? 0 : 1, 0).cross(A).normalize();
    h.mSpace = Jm.EConstraintSpace_WorldSpace;
    h.mPoint1 = h.mPoint2 = new Jm.RVec3(P[0] * K, P[1] * K, P[2] * K);
    h.mHingeAxis1 = h.mHingeAxis2 = new Jm.Vec3(A.x, A.y, A.z);
    h.mNormalAxis1 = h.mNormalAxis2 = new Jm.Vec3(N.x, N.y, N.z);
    h.mNumVelocityStepsOverride = VELOCITY_STEPS; h.mNumPositionStepsOverride = POSITION_STEPS;
    const c = Jm.castObject(h.Create(this.body(d.bodyA), this.body(d.bodyB)), Jm.HingeConstraint);
    this.jolt.GetPhysicsSystem().AddConstraint(c);
    const com = (id: string) => new THREE.Vector3(...this.scene.bodies.find((b) => b.id === id)!.com);
    // bodies start unturned at their centre of mass, so a world point minus that centre is the point in the body's frame
    const pw = new THREE.Vector3(...P);
    this.drives.set(d.id, { d, hinge: c, pa: pw.clone().sub(com(d.bodyA)), pb: pw.clone().sub(com(d.bodyB)), inLoop: false, set: d.device.on ? d.device.set : d.device.kind === 'servo' ? d.device.set : 0, on: d.device.on, volts: d.device.volts, turned: 0, last: 0, torque: 0, speed: 0, stalled: 0, hold: null });
  }
  /** Change what a motor or servo is told (see Device.set), or switch it on or off. `hold` (degrees from where it started)
   *  makes a motor hold its shaft at that angle with its own torque, as a servo does (a winch holding its load, a rotor
   *  parked); null lets it run at `set` again; left out, it stays as it was. */
  drive(id: string, set: number, on: boolean, hold?: number | null) {
    const x = this.drives.get(id);
    if (!x) return;
    x.set = set; x.on = on;
    if (hold !== undefined) x.hold = hold === null ? null : (hold * Math.PI) / 180;
  }
  private applyDrives(dt = this.step) {
    for (const x of this.drives.values()) {
      // impulses read back below are those of the previous step, which may have been a smaller one
      const c = x.hinge, was = this.lastDt || dt;
      // angle that keeps counting past half a turn, and speed of b about the axis relative to a
      const a = c.GetCurrentAngle(), da = Math.atan2(Math.sin(a - x.last), Math.cos(a - x.last));
      x.turned += da; x.last = a;
      const wa = this.bi.GetAngularVelocity(this.bodies.get(x.d.bodyA)!), ax = this.axisNow(x), A = [wa.GetX(), wa.GetY(), wa.GetZ()], wb = this.bi.GetAngularVelocity(this.bodies.get(x.d.bodyB)!);
      const w = (wb.GetX() - A[0]) * ax.x + (wb.GetY() - A[1]) * ax.y + (wb.GetZ() - A[2]) * ax.z;
      x.speed = w;
      const m = c.GetMotorSettings();
      if (x.d.device.kind === 'bearing') {
        const s = BEARINGS[x.d.device.spec];
        if (!s) continue;
        // friction of the balls under the load the bearing carried in the last step, plus grease and seals
        const l = c.GetTotalLambdaPosition(), load = Math.hypot(l.GetX(), l.GetY(), l.GetZ()) / was / K;
        c.SetMaxFrictionTorque((s.idle + 0.5 * s.mu * load * s.bore) * K * K);
        x.torque = load;
        continue;
      }
      const s = ROTARY[x.d.device.spec];
      if (!s) continue;
      x.torque = c.GetTotalLambdaMotor() / was / (K * K);
      if (!x.on) { c.SetMotorState(J!.EMotorState_Off); c.SetMaxFrictionTorque(s.drag * K * K); x.torque = 0; continue; }
      let level = x.set;
      if (x.d.device.kind === 'servo') { const r = ((s.range ?? 90) * Math.PI) / 180, goal = Math.max(-r, Math.min(r, (x.set * Math.PI) / 180)); level = Math.max(-1, Math.min(1, (goal - x.turned) / SERVO_EASE)); }
      // a motor holding an angle: the same law as a servo, with the motor's own torque (it sags under load as much as it must)
      else if (x.hold !== null) level = Math.max(-1, Math.min(1, (x.hold - x.turned) / SERVO_EASE));
      const volts = x.volts ?? s.volts, T = Math.abs(motorTorque(s, w, level, volts));
      m.mMinTorqueLimit = -T * K * K; m.mMaxTorqueLimit = T * K * K;
      c.SetMotorState(J!.EMotorState_Velocity);
      c.SetTargetAngularVelocity((level * s.free * volts) / s.volts);
      c.SetMaxFrictionTorque(0);
      x.stalled = Math.abs(level) > 0.9 && Math.abs(w) < 0.03 * s.free ? x.stalled + dt : 0;
    }
  }
  private axisNow(x: Drive): THREE.Vector3 {
    const r = this.bi.GetRotation(this.bodies.get(x.d.bodyA)!);
    return this.av.set(...x.d.axis).normalize().applyQuaternion(this.aq.set(r.GetX(), r.GetY(), r.GetZ(), r.GetW()));
  }
  /** How far the pins in a closed loop have come apart right now: the largest gap, mm, between where each body holds its pin. */
  loopGap(): number {
    let g = 0;
    for (const x of this.drives.values()) {
      if (!x.inLoop) continue;
      const a = this.pose(x.d.bodyA), b = this.pose(x.d.bodyB);
      const A = x.pa.clone().applyQuaternion(a.q).add(a.t), B = x.pb.clone().applyQuaternion(b.q).add(b.t);
      g = Math.max(g, A.distanceTo(B) * 1000);
    }
    return g;
  }
  /** What every motor, servo and bearing is doing right now. */
  driveReadings(): DriveReading[] {
    return [...this.drives.values()].map((x): DriveReading => { const s = ROTARY[x.d.device.spec]; return { id: x.d.id, rpm: (x.speed * 60) / (2 * Math.PI), angle: (x.turned * 180) / Math.PI, torque: x.d.device.kind === 'bearing' ? 0 : x.torque, load: x.d.device.kind === 'bearing' ? x.torque : 0, amps: s && x.on ? motorAmps(s, x.torque) : 0, stalled: x.stalled > 0.15 }; })
      .concat([...this.gyros.values()].map((g) => ({ id: g.d.id, rpm: 0, angle: 0, torque: 0, load: 0, amps: 0, stalled: false, rates: [...g.out] as Vec3, saturated: g.out.some((v) => Math.abs(v) * g.lsb >= 32767) })));
  }

  private body(bid: string) { return this.jolt.GetPhysicsSystem().GetBodyLockInterfaceNoLock().TryGetBody(this.bodies.get(bid)!); }

  /** A body's centre of mass (m) and orientation. */
  private pose(bid: string) {
    const id = this.bodies.get(bid)!;
    const p = this.bi.GetCenterOfMassTransform(id).GetTranslation(), r = this.bi.GetRotation(id);
    return { t: new THREE.Vector3(p.GetX() / K, p.GetY() / K, p.GetZ() / K), q: new THREE.Quaternion(r.GetX(), r.GetY(), r.GetZ(), r.GetW()) };
  }

  // ─── The hand: grab a part while playing and pull it with a spring ────────
  // Physics decides how it moves: the hand only pulls at the grab point; contacts, gravity and the
  // part's connections decide the rest (a hinge leaf swings about its pin, a loose pin slides out).
  hand: { bodyId: string; local: THREE.Vector3; target: THREE.Vector3; k: number; c: number; maxF: number; force: number } | null = null;

  /** Grab `partId` at a world point (mm). Returns false for parts fixed in place. */
  grab(partId: string, pointMm: Vec3): boolean {
    const bid = this.scene.bodyOfPart.get(partId);
    const sb = bid ? this.scene.bodies.find((b) => b.id === bid) : undefined;
    if (!bid || !sb || sb.anchored || !this.bodies.has(bid)) return false;
    const p = new THREE.Vector3(pointMm[0] / 1000, pointMm[1] / 1000, pointMm[2] / 1000);
    const { t, q } = this.pose(bid);
    const local = p.clone().sub(t).applyQuaternion(q.clone().invert());
    const w = 2 * Math.PI * HAND_HZ;
    // A hand's strength doesn't depend on what it holds: light parts get the spring of a 100 g part and
    // at least 2 N (about lifting a cup), so a small pin can still be pulled against friction.
    const M = Math.max(sb.mass, HAND_MIN_KG);
    this.hand = { bodyId: bid, local, target: p, k: M * w * w, c: 2 * HAND_DAMPING * M * w, maxF: Math.max(HAND_MAX_WEIGHTS * sb.mass * 9.80665, HAND_MIN_N), force: 0 };
    this.body(bid).GetMotionProperties().SetAngularDamping(2);
    return true;
  }
  /** Move the hand's target (world mm). */
  pull(targetMm: Vec3) { if (this.hand) this.hand.target.set(targetMm[0] / 1000, targetMm[1] / 1000, targetMm[2] / 1000); }
  release() {
    if (!this.hand) return;
    this.body(this.hand.bodyId).GetMotionProperties().SetAngularDamping(0);
    this.hand = null;
  }
  /** Where the hand holds the body now (world, mm). */
  handPoint(): THREE.Vector3 | null {
    const h = this.hand;
    if (!h) return null;
    const { t, q } = this.pose(h.bodyId);
    return h.local.clone().applyQuaternion(q).add(t).multiplyScalar(1000);
  }
  private applyHand() {
    const h = this.hand;
    if (!h) return;
    const id = this.bodies.get(h.bodyId)!;
    const { t, q } = this.pose(h.bodyId);
    const arm = h.local.clone().applyQuaternion(q);
    const p = arm.clone().add(t);
    const lv = this.bi.GetLinearVelocity(id), av = this.bi.GetAngularVelocity(id);
    const v = new THREE.Vector3(lv.GetX() / K, lv.GetY() / K, lv.GetZ() / K).add(new THREE.Vector3(av.GetX(), av.GetY(), av.GetZ()).cross(arm));
    const F = h.target.clone().sub(p).multiplyScalar(h.k).sub(v.multiplyScalar(h.c));
    if (F.length() > h.maxF) F.setLength(h.maxF);
    h.force = F.length();
    // the engine clears forces after every step, so the hand pulls again each step
    this.tv.Set(F.x * K, F.y * K, F.z * K);
    this.tr.Set(p.x * K, p.y * K, p.z * K);
    this.bi.AddForce(id, this.tv, this.tr, J!.EActivation_Activate);
  }

  // ─── Air: the push of moving air on every face (core/air.ts) ─────────────
  // Each body's faces live in its own frame; the wind and the body's motion are turned into that frame,
  // the faces' forces are added up, and the total is turned back and applied at the centre of mass.
  /** Build a moving body's air model now (it is otherwise built at the first step that needs it). */
  prepareAir(bodyId: string) {
    const b = this.scene.bodies.find((x) => x.id === bodyId);
    if (!b?.makeFlow || b.anchored || this.flows.has(bodyId)) return;
    this.flows.set(bodyId, b.makeFlow());
    // its first air load now: where the wind already matters at the start, that builds its panels and solves its flow here,
    // before the clock starts (BodyFlow builds panels only when first needed)
    if (this.air) this.airOf(b);
  }
  private updateAir() {
    for (const b of this.scene.bodies) if (b.makeFlow && !b.anchored) this.airOf(b, true);
  }
  /** @param async new flow solves may be worked out in other threads (BodyFlow.load); not while preparing */
  private airOf(b: SimBody, async = false) {
    const air = this.air!;
    let flow = this.flows.get(b.id);
    if (!flow) this.flows.set(b.id, (flow = b.makeFlow!()));
    const id = this.bodies.get(b.id)!;
    const r = this.bi.GetRotation(id), lv = this.bi.GetLinearVelocity(id), av = this.bi.GetAngularVelocity(id);
    // the air's frame: the body's, turned to its first part's axes (SimBody.airFrame)
    const turn = b.airFrame ? new THREE.Quaternion(...b.airFrame) : new THREE.Quaternion();
    const qi = new THREE.Quaternion(r.GetX(), r.GetY(), r.GetZ(), r.GetW()).multiply(turn).invert();
    const toBody = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(qi).toArray() as Vec3;
    // differences below 1 % of the body's weight cannot visibly change how it moves (NEGLIGIBLE_AIR)
    const load = flow.load(air, toBody(...air.wind), toBody(lv.GetX() / K, lv.GetY() / K, lv.GetZ() / K), toBody(av.GetX(), av.GetY(), av.GetZ()), [0, 0, 0], { negligible: NEGLIGIBLE_AIR * b.mass * 9.80665, async });
    // kept in the body's own frame: between updates the body may turn (a rotor at 400 rpm turns 10° in
    // 1/240 s), and the push turns with it
    const back = (v: Vec3) => new THREE.Vector3(...v).applyQuaternion(turn).toArray() as Vec3;
    this.airLoads.set(b.id, { F: back(load.F), M: back(load.M) });
  }
  private applyAir() {
    for (const [bid, l] of this.airLoads) {
      const id = this.bodies.get(bid)!;
      const r = this.bi.GetRotation(id);
      const q = this.aq.set(r.GetX(), r.GetY(), r.GetZ(), r.GetW());
      const F = this.av.set(l.F[0], l.F[1], l.F[2]).applyQuaternion(q);
      this.tv.Set(F.x * K, F.y * K, F.z * K);
      const M = this.av.set(l.M[0], l.M[1], l.M[2]).applyQuaternion(q);
      this.tq.Set(M.x * K * K, M.y * K * K, M.z * K * K);
      this.bi.AddForceAndTorque(id, this.tv, this.tq, J!.EActivation_Activate);
    }
  }
  private aq = new THREE.Quaternion();
  private av = new THREE.Vector3();
  /** Air force and moment on a body right now (world, N and N·m about its centre of mass). */
  airLoad(bodyId: string): AirLoad | null {
    const l = this.airLoads.get(bodyId);
    if (!l) return null;
    const q = this.bodyRotation(bodyId);
    return { F: new THREE.Vector3(...l.F).applyQuaternion(q).toArray() as Vec3, M: new THREE.Vector3(...l.M).applyQuaternion(q).toArray() as Vec3 };
  }

  // ─── Wind tunnel (owner #139, sim/windTunnel.ts) ─────────────────────────
  // The model is held at one point by a joint to the world that lets nothing slide; each of roll, pitch and yaw is free or
  // locked where it was built. The wind blows toward +X (the nose is the −X end). The readouts are the air forces the engine
  // applies, added up, so they are exactly what moves the model.
  tunnel: { setup: TunnelSetup; body: string; point: Vec3; joint: InstanceType<JoltModule['SixDOFConstraint']> } | null = null;
  /** Hold the model in the tunnel (call once, before the first step). Returns false when nothing in it can move. */
  holdInTunnel(setup: TunnelSetup): boolean {
    const h = holdOf(this.scene.bodies);
    if (!h) return false;
    const Jm = J!, P = h.point;
    // put the model at the attitude asked for, turned about the hold: every moving body together, so the joints between them
    // stay as built (before the hold is made: a locked axis then holds this attitude)
    const a = setup.at;
    if (a && (a.roll || a.pitch || a.yaw)) {
      const R = turnFor(a);
      for (const b of this.scene.bodies) {
        if (b.anchored) continue;
        const id = this.bodies.get(b.id)!, p = this.bi.GetPosition(id), r = this.bi.GetRotation(id);
        const x = new THREE.Vector3(p.GetX() / K - P[0], p.GetY() / K - P[1], p.GetZ() / K - P[2]).applyQuaternion(R);
        const q = R.clone().multiply(new THREE.Quaternion(r.GetX(), r.GetY(), r.GetZ(), r.GetW()));
        const pos = new Jm.RVec3((x.x + P[0]) * K, (x.y + P[1]) * K, (x.z + P[2]) * K), rot = new Jm.Quat(q.x, q.y, q.z, q.w);
        this.bi.SetPositionAndRotation(id, pos, rot, Jm.EActivation_Activate);
        Jm.destroy(pos); Jm.destroy(rot);
      }
    }
    const s = new Jm.SixDOFConstraintSettings();
    s.mSpace = Jm.EConstraintSpace_WorldSpace;
    s.mPosition1 = s.mPosition2 = new Jm.RVec3(P[0] * K, P[1] * K, P[2] * K);
    // constraint axes = world axes: X along the wind (roll), Y up (yaw), Z across (pitch)
    s.mAxisX1 = s.mAxisX2 = new Jm.Vec3(1, 0, 0);
    s.mAxisY1 = s.mAxisY2 = new Jm.Vec3(0, 1, 0);
    for (const a of [Jm.SixDOFConstraintSettings_EAxis_TranslationX, Jm.SixDOFConstraintSettings_EAxis_TranslationY, Jm.SixDOFConstraintSettings_EAxis_TranslationZ]) s.MakeFixedAxis(a);
    const rot: [number, boolean][] = [[Jm.SixDOFConstraintSettings_EAxis_RotationX, setup.free.roll], [Jm.SixDOFConstraintSettings_EAxis_RotationY, setup.free.yaw], [Jm.SixDOFConstraintSettings_EAxis_RotationZ, setup.free.pitch]];
    for (const [a, free] of rot) if (free) s.MakeFreeAxis(a); else s.MakeFixedAxis(a);
    s.mNumVelocityStepsOverride = VELOCITY_STEPS; s.mNumPositionStepsOverride = POSITION_STEPS;
    const joint = Jm.castObject(s.Create(this.jolt.sGetFixedToWorldBody(), this.body(h.body)), Jm.SixDOFConstraint);
    Jm.destroy(s);
    this.jolt.GetPhysicsSystem().AddConstraint(joint);
    this.tunnel = { setup, body: h.body, point: h.point, joint };
    this.setWind([setup.speed, 0, 0]);
    return true;
  }
  /** Change the tunnel's wind speed while running, m/s. */
  setTunnelSpeed(speed: number) { if (!this.tunnel) return; this.tunnel.setup = { ...this.tunnel.setup, speed }; this.setWind([speed, 0, 0]); }
  /** What the stand puts on the model now (world, N and N·m about the hold point): the joint's own push during the last step,
   *  read from the engine. A real tunnel balance measures exactly this; it equals −(air + weight) once the model is steady. */
  standLoad(): { F: Vec3; M: Vec3 } | null {
    const t = this.tunnel;
    if (!t) return null;
    const dt = this.step / this.finer, p = t.joint.GetTotalLambdaPosition(), r = t.joint.GetTotalLambdaRotation();
    return { F: [p.GetX() / (dt * K), p.GetY() / (dt * K), p.GetZ() / (dt * K)], M: [r.GetX() / (dt * K * K), r.GetY() / (dt * K * K), r.GetZ() / (dt * K * K)] };
  }
  /** What the tunnel reads now: the air on every moving body, added up about the hold point, and the held body's attitude. */
  tunnelReading(): TunnelReading | null {
    const t = this.tunnel;
    if (!t) return null;
    const loads = [];
    for (const b of this.scene.bodies) {
      if (b.anchored) continue;
      const l = this.airLoad(b.id);
      if (l) loads.push({ ...l, com: this.bodyState(b.id).pos });
    }
    const { F, M } = airAbout(loads, t.point);
    const weight = this.scene.bodies.reduce((s, b) => s + (b.anchored ? 0 : b.mass), 0) * this.gravity;
    const v = t.setup.speed;
    return { ...inTunnelAxes(F, M), attitude: attitudeOf(this.bodyRotation(t.body)), weight, hold: t.point.map((x) => x * 1000) as Vec3, body: t.body, speed: v, q: 0.5 * (this.air?.rho ?? 0) * v * v };
  }

  /** Every moving body's solved air, placed in the world (the tunnel's smoke lines, core/streamlines.ts): its panels and
   *  solution, the air it meets and its spin (its air frame), that frame's turn and its centre of mass. Bodies whose air is not
   *  solved yet are asked for (in the helper threads) and left out until it is. */
  solvedAir(): SolvedAir[] {
    const out: SolvedAir[] = [];
    if (!this.air) return out;
    for (const b of this.scene.bodies) {
      const flow = this.flows.get(b.id);
      if (!flow || b.anchored) continue;
      const id = this.bodies.get(b.id)!;
      const r = this.bi.GetRotation(id), lv = this.bi.GetLinearVelocity(id), av = this.bi.GetAngularVelocity(id);
      const q = new THREE.Quaternion(r.GetX(), r.GetY(), r.GetZ(), r.GetW()).multiply(b.airFrame ? new THREE.Quaternion(...b.airFrame) : new THREE.Quaternion());
      const qi = q.clone().invert();
      const toBody = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(qi).toArray() as Vec3;
      const w = this.air.wind, Q = toBody(w[0] - lv.GetX() / K, w[1] - lv.GetY() / K, w[2] - lv.GetZ() / K), spin = toBody(av.GetX(), av.GetY(), av.GetZ());
      const s = flow.solved(Q, spin);
      if (s) out.push({ id: b.id, ...s, Q, w: spin, q: [q.x, q.y, q.z, q.w], com: this.bodyState(b.id).pos });
    }
    return out;
  }

  /** Advance by real time dt (s), at the given speed; fixed internal steps keep it stable and repeatable. */
  advance(dt: number, speed = 1) {
    this.acc = Math.min(this.acc + dt * speed, this.step * 512);
    while (this.acc >= this.step) {
      if (this.air) { if (this.stepCount % AIR_EVERY === 0) this.updateAir(); this.applyAir(); }
      this.stepCount++;
      if (this.drives.size) this.applyDrives();
      this.applyHand();
      if (this.springs.length) this.pushSprings();
      if (this.torsions.length) this.twistSprings(this.step / this.finer);
      if (this.stepCount % 16 === 1) this.finer = this.finerSteps();
      if (this.finer === 1) { if (this.lines.length) this.stepLines(this.step); this.sweepFast(this.step); this.jolt.Step(this.step, 1); if (this.lines.length) this.afterLines(this.step); if (this.springs.length) this.readSprings(this.step); if (this.gyros.size) this.senseGyros(this.step); }
      else {
        // the same push in every small step: the engine clears forces after each one
        const dt = this.step / this.finer;
        for (let k = 0; k < this.finer; k++) {
          if (k) { if (this.air) this.applyAir(); if (this.drives.size) this.applyDrives(dt); this.applyHand(); if (this.springs.length) this.pushSprings(); if (this.torsions.length) this.twistSprings(dt); }
          if (this.lines.length) this.stepLines(dt);
          this.sweepFast(dt);
          this.jolt.Step(dt, 1);
          if (this.lines.length) this.afterLines(dt);
          if (this.springs.length) this.readSprings(dt);
          if (this.gyros.size) this.senseGyros(dt);
          this.lastDt = dt;
        }
      }
      if (this.finer === 1) this.lastDt = this.step;
      if (this.loops) this.watchLoops();
      this.acc -= this.step;
      this.time += this.step;
    }
  }
  /** moving bodies: whether the engine sweeps each now, and which group moves together (SWEEP_FROM) */
  private swept = new Map<BodyID, boolean>();
  private groupOf = new Map<BodyID, number>();
  private groups: { ids: BodyID[]; mass: number[] }[] = [];
  /** static bodies' bounds (engine units), the floor's top */
  private still: { lo: number[]; hi: number[] }[] = [];
  private floorAt = -Infinity;
  /** Which moving bodies move together: held to each other by a component's axis, a line, a spring or a loose line's beads.
   *  (Parts fused or bonded are one body already; something tied to a fixed part doesn't join others through it.) */
  private groupMoving() {
    const moving = (k: string) => this.beads.has(k) || (this.bodies.has(k) && !this.scene.bodies.find((b) => b.id === k)?.anchored);
    const up = new Map<string, string>();
    const find = (k: string): string => { let r = k; while (up.get(r) !== undefined && up.get(r) !== r) r = up.get(r)!; up.set(k, r); return r; };
    const join = (a: string, b: string) => { if (moving(a) && moving(b)) { const x = find(a), y = find(b); if (x !== y) up.set(x, y); } };
    for (const k of this.bodies.keys()) if (moving(k)) up.set(k, k);
    for (const d of this.scene.devices) if (d.bodyB) join(d.bodyA, d.bodyB);
    for (const sp of this.scene.springs ?? []) join(sp.ends[0].body, sp.ends[1].body);
    for (const t of this.scene.torsions ?? []) join(t.bodyA, t.bodyB);
    for (const l of this.scene.lines ?? []) { const on = [l.ends[0].body, l.ends[1].body, ...l.wraps.map((w) => w.body), ...(l.drum ? [l.drum.body] : [])].filter(Boolean); on.forEach((b) => join(on[0], b)); }
    for (const r of this.lines) if (r instanceof ChainRun) { const on = r.nodes.map((x) => x.body).filter(moving); on.forEach((b) => join(on[0], b)); }
    const index = new Map<string, number>();
    for (const [k, id] of this.bodies) {
      if (!moving(k)) {
        const b = this.body(k).GetWorldSpaceBounds(), lo = b.mMin, hi = b.mMax;
        this.still.push({ lo: [lo.GetX(), lo.GetY(), lo.GetZ()], hi: [hi.GetX(), hi.GetY(), hi.GetZ()] });
        continue;
      }
      const r = find(k);
      if (!index.has(r)) { index.set(r, this.groups.length); this.groups.push({ ids: [], mass: [] }); }
      const g = index.get(r)!;
      this.groupOf.set(id, g); this.groups[g].ids.push(id); this.groups[g].mass.push(this.beads.get(k) ?? this.scene.bodies.find((b) => b.id === k)!.mass);
      this.swept.set(id, false);
    }
    if (this.hasFloor) this.floorAt = this.scene.groundY * K;
  }
  private hasFloor = false;
  /** Continuous collision only where a part could pass through something between two steps of h seconds: it moves faster
   *  than SWEEP_FROM × SPECULATIVE_MM per step relative to the parts it moves with, or relative to the fixed world while
   *  something it doesn't move with (a fixed part, the floor, another group) is within its reach. Why the second part:
   *  a whole drone flying at 4 m/s moves 2 mm per step, but its own parts don't move against each other; sweeping each of
   *  them (against its neighbours in the same airframe) cost 3.6 ms per step (measured, the Humboldt pushed in free space). */
  private sweepFast(h: number) {
    if (!this.groups.length && this.bodies.size) this.groupMoving();
    const lim = (SWEEP_FROM * SPECULATIVE_MM * K) / 1000 / h, lim2 = lim * lim;
    const vel = new Map<BodyID, number[]>(), box = new Map<BodyID, number[][]>();
    const v = (id: BodyID) => { let x = vel.get(id); if (!x) { const w = this.bi.GetLinearVelocity(id); vel.set(id, (x = [w.GetX(), w.GetY(), w.GetZ()])); } return x; };
    const bounds = (id: BodyID) => { let x = box.get(id); if (!x) { const b = this.jolt.GetPhysicsSystem().GetBodyLockInterfaceNoLock().TryGetBody(id).GetWorldSpaceBounds(); box.set(id, (x = [[b.mMin.GetX(), b.mMin.GetY(), b.mMin.GetZ()], [b.mMax.GetX(), b.mMax.GetY(), b.mMax.GetZ()]])); } return x; };
    const mean = new Map<number, number[]>();
    for (const [id, was] of this.swept) {
      const u = v(id);
      let fast = u[0] ** 2 + u[1] ** 2 + u[2] ** 2 > lim2;
      if (fast) {
        const gi = this.groupOf.get(id)!, g = this.groups[gi];
        let c = mean.get(gi);
        if (!c) { c = [0, 0, 0]; let m = 0; g.ids.forEach((o, k) => { const w = v(o); c![0] += w[0] * g.mass[k]; c![1] += w[1] * g.mass[k]; c![2] += w[2] * g.mass[k]; m += g.mass[k]; }); c = c.map((x) => x / m); mean.set(gi, c); }
        const inside = (u[0] - c[0]) ** 2 + (u[1] - c[1]) ** 2 + (u[2] - c[2]) ** 2 > lim2;
        if (!inside) {
          // within reach this step: its bounds grown by how far it moves plus the predicted-contact distance
          const [lo, hi] = bounds(id), reach = Math.hypot(u[0], u[1], u[2]) * h + (SPECULATIVE_MM / 1000) * K;
          const near = (a: number[], b: number[]) => a[0] - reach <= hi[0] && b[0] + reach >= lo[0] && a[1] - reach <= hi[1] && b[1] + reach >= lo[1] && a[2] - reach <= hi[2] && b[2] + reach >= lo[2];
          fast = lo[1] - reach <= this.floorAt || this.still.some((s) => near(s.lo, s.hi));
          if (!fast) for (const [o, go] of this.groupOf) if (go !== gi) { const [a, b] = bounds(o); if (near(a, b)) { fast = true; break; } }
        }
      }
      if (fast !== was) { this.bi.SetMotionQuality(id, fast ? J!.EMotionQuality_LinearCast : J!.EMotionQuality_Discrete); this.swept.set(id, fast); }
    }
  }
  /** how many parts the engine sweeps right now (for the record) */
  get sweeping() { let n = 0; for (const f of this.swept.values()) if (f) n++; return n; }
  /** Small steps inside one step while something spins fast, so it turns at most MAX_TURN per step. */
  private finer = 1;
  private lastDt = 0;
  private loopFiner = 1;
  private loops = false;
  private calm = 0;
  /** Split the steps finer while a loaded loop's pins open, coarser once they have stayed closed (LOOP_GAP_MM). */
  private watchLoops() {
    const g = this.loopGap();
    if (g > LOOP_GAP_MM) {
      this.calm = 0;
      if (this.loopFiner < LOOP_FINER) { this.loopFiner = LOOP_FINER; this.finer = Math.max(this.finer, this.loopFiner); }
    } else if (g < LOOP_CALM_MM && this.loopFiner > 1) {
      if ((this.calm += this.step) >= LOOP_CALM_S) { this.loopFiner /= 2; this.calm = 0; this.finer = this.finerSteps(); }
    } else this.calm = 0;
  }
  /** Small steps per step right now (1 = the normal step). */
  get substeps() { return this.finer; }
  private finerSteps(): number {
    let w = 0;
    for (const b of this.scene.bodies) if (!b.anchored) { const a = this.bi.GetAngularVelocity(this.bodies.get(b.id)!); w = Math.max(w, Math.hypot(a.GetX(), a.GetY(), a.GetZ())); }
    let n = this.loopFiner;
    while (n < 8 && (w * this.step) / n > MAX_TURN) n *= 2;
    return n;
  }

  /** Called by the engine for each touching pair of surfaces, every step: set their friction. */
  private onContact(b1p: number, b2p: number, mp: number, sp: number, fresh: boolean) {
    const Jm = J!;
    const b1 = Jm.wrapPointer(b1p, Jm.Body), b2 = Jm.wrapPointer(b2p, Jm.Body);
    const m = Jm.wrapPointer(mp, Jm.ContactManifold), s = Jm.wrapPointer(sp, Jm.ContactSettings);
    const i1 = b1.GetShape().GetSubShapeUserData(m.mSubShapeID1), i2 = b2.GetShape().GetSubShapeUserData(m.mSubShapeID2);
    // a loose line's beads (sim/chain.ts): the line's own friction; one line's beads don't touch each other (its links do that)
    const bm = this.beadMu.get(i1) ?? this.beadMu.get(i2);
    if (bm) {
      // beads of one line: near neighbours overlap by design (their links hold them); farther ones touch, so a rope can't pass
      // through itself
      const k1 = this.beadAt.get(b1.GetID().GetIndexAndSequenceNumber()), k2 = this.beadAt.get(b2.GetID().GetIndexAndSequenceNumber());
      if (i1 === i2 && k1 !== undefined && k2 !== undefined && Math.abs(k1 - k2) <= 2) s.mIsSensor = true; else s.mCombinedFriction = bm.static;
      return;
    }
    const key = i1 < i2 ? i1 * 65536 + i2 : i2 * 65536 + i1;
    // the pieces of one bought component are held by its inside (addDevice), not by rubbing on each other
    if (this.scene.componentOf.size) {
      let own = this.ownPair.get(key);
      if (own === undefined) { const p1 = this.colliderOf[i1]?.partId, p2 = this.colliderOf[i2]?.partId, g = p1 && this.scene.componentOf.get(p1); own = !!g && !!p2 && g === this.scene.componentOf.get(p2); this.ownPair.set(key, own); }
      if (own) { s.mIsSensor = true; return; }
    }
    let mu = this.muCache.get(key);
    if (!mu) {
      const c1 = this.colliderOf[i1] ?? null, c2 = this.colliderOf[i2] ?? null;
      mu = pairFriction(c1?.material, c2?.material, c1?.surface ?? 'dry', c2?.surface ?? 'dry');
      this.muCache.set(key, mu);
    }
    // not yet pressed together (a predicted contact, still a hair apart): it will start by gripping
    if (fresh || m.mPenetrationDepth <= 0) { s.mCombinedFriction = mu.static; return; }
    // sliding speed at the contact: relative velocity of the two surfaces, minus its part along the normal
    const p = m.GetWorldSpaceContactPointOn1(0), n = m.mWorldSpaceNormal;
    const vel = (b: InstanceType<JoltModule['Body']>) => {
      const c = b.GetCenterOfMassPosition(), v = b.GetLinearVelocity(), w = b.GetAngularVelocity();
      const rx = p.GetX() - c.GetX(), ry = p.GetY() - c.GetY(), rz = p.GetZ() - c.GetZ();
      return [v.GetX() + w.GetY() * rz - w.GetZ() * ry, v.GetY() + w.GetZ() * rx - w.GetX() * rz, v.GetZ() + w.GetX() * ry - w.GetY() * rx];
    };
    const v1 = vel(b1), v2 = vel(b2);
    const d = [v1[0] - v2[0], v1[1] - v2[1], v1[2] - v2[2]];
    const dn = d[0] * n.GetX() + d[1] * n.GetY() + d[2] * n.GetZ();
    const slip = Math.hypot(d[0] - dn * n.GetX(), d[1] - dn * n.GetY(), d[2] - dn * n.GetZ()) / K; // m/s
    s.mCombinedFriction = slip * 1000 > SLIP_SPEED_MM_S ? mu.kinetic : mu.static;
  }

  /** Give a body a shove (N·s, world). */
  push(bodyId: string, impulse: Vec3) {
    const id = this.bodies.get(bodyId);
    if (!id) return;
    this.tv.Set(impulse[0] * K, impulse[1] * K, impulse[2] * K);
    this.bi.AddImpulse(id, this.tv);
  }

  /** Set a body turning (rad/s, world) — a flick of the hand. */
  spin(bodyId: string, omega: Vec3) {
    const id = this.bodies.get(bodyId);
    if (!id) return;
    this.tv.Set(omega[0], omega[1], omega[2]);
    this.bi.SetAngularVelocity(id, this.tv);
    this.bi.ActivateBody(id);
  }

  /** Current world matrix of a part, in mm. */
  partMatrix(partId: string, out = new THREE.Matrix4()): THREE.Matrix4 | null {
    const bid = this.scene.bodyOfPart.get(partId);
    const id = bid ? this.bodies.get(bid) : undefined;
    const sb = bid ? this.scene.bodies.find((b) => b.id === bid) : undefined;
    if (!id || !sb) return null;
    const t = this.bi.GetPosition(id), r = this.bi.GetRotation(id);
    const s = 1000 / K;
    out.compose(new THREE.Vector3(t.GetX() * s, t.GetY() * s, t.GetZ() * s), new THREE.Quaternion(r.GetX(), r.GetY(), r.GetZ(), r.GetW()), new THREE.Vector3(1, 1, 1));
    return out.multiply(sb.partLocal.get(partId)!);
  }

  /** A body's pose for drawing: position (mm) and quaternion, written to out[at…at+6]. */
  bodyPose(bodyId: string, out: Float32Array, at: number) {
    const id = this.bodies.get(bodyId)!, t = this.bi.GetPosition(id), s = 1000 / K;
    out[at] = t.GetX() * s; out[at + 1] = t.GetY() * s; out[at + 2] = t.GetZ() * s;
    const r = this.bi.GetRotation(id);
    out[at + 3] = r.GetX(); out[at + 4] = r.GetY(); out[at + 5] = r.GetZ(); out[at + 6] = r.GetW();
  }

  /** Body orientation (for tests / readouts). */
  bodyRotation(bodyId: string): THREE.Quaternion {
    const r = this.bi.GetRotation(this.bodies.get(bodyId)!);
    return new THREE.Quaternion(r.GetX(), r.GetY(), r.GetZ(), r.GetW());
  }

  /** Body centre of mass (m) and velocity (m/s), world. */
  bodyState(bodyId: string): { pos: Vec3; vel: Vec3; omega: Vec3 } {
    const id = this.bodies.get(bodyId)!;
    const p = this.bi.GetCenterOfMassTransform(id).GetTranslation(), l = this.bi.GetLinearVelocity(id), w = this.bi.GetAngularVelocity(id);
    return { pos: [p.GetX() / K, p.GetY() / K, p.GetZ() / K], vel: [l.GetX() / K, l.GetY() / K, l.GetZ() / K], omega: [w.GetX(), w.GetY(), w.GetZ()] };
  }
  /** Change the wind while running (m/s, world). */
  setWind(w: Vec3) { if (this.air) this.air = { ...this.air, wind: w }; }
  /** Change the air while running (density kg/m³, viscosity Pa·s): a new altitude. Every body's next air update uses it. */
  setAir(rho: number, mu: number) { if (this.air) this.air = { ...this.air, rho, mu }; }

  bodySpeed(bodyId: string): { lin: number; ang: number } {
    const id = this.bodies.get(bodyId)!;
    const l = this.bi.GetLinearVelocity(id), a = this.bi.GetAngularVelocity(id);
    return { lin: Math.hypot(l.GetX(), l.GetY(), l.GetZ()) / K, ang: Math.hypot(a.GetX(), a.GetY(), a.GetZ()) };
  }

  dispose() {
    J!.destroy(this.tv); J!.destroy(this.tr); J!.destroy(this.tq);
    J!.destroy(this.jolt);
    J!.destroy(this.listener);
  }
}

/** A body's solved air, placed in the world (Simulation.solvedAir). */
export interface SolvedAir { id: string; mesh: import('../core/panel').PanelMesh; sol: import('../core/panel').PanelSolution; Q: Vec3; w: Vec3; q: [number, number, number, number]; com: Vec3 }

/** Is this device part of a closed loop: are its two bodies still joined through the other devices without it? */
export function inLoop(devices: SimDevice[], d: SimDevice): boolean {
  if (d.device.kind === 'gyro' || d.bodyA === d.bodyB) return false;
  const up = new Map<string, string>();
  const root = (b: string): string => { let r = b; while (up.has(r)) r = up.get(r)!; return r; };
  for (const x of devices) {
    if (x === d || x.device.kind === 'gyro') continue;
    const a = root(x.bodyA), b = root(x.bodyB);
    if (a !== b) up.set(a, b);
  }
  return root(d.bodyA) === root(d.bodyB);
}

/** Do turning devices (bearings, motors, servos) join bodies into a closed loop? Bodies are points, devices lines between them:
 *  a loop exists when a device joins two bodies that are already joined through others. */
export function hasLoop(devices: SimDevice[]): boolean {
  const up = new Map<string, string>();
  const root = (b: string): string => { let r = b; while (up.has(r)) r = up.get(r)!; return r; };
  for (const d of devices) {
    if (d.device.kind === 'gyro' || d.bodyA === d.bodyB) continue;
    const a = root(d.bodyA), b = root(d.bodyB);
    if (a === b) return true;
    up.set(a, b);
  }
  return false;
}
