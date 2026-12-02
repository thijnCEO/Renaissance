// The Play-mode world: Rapier rigid-body dynamics driven by a fixed clock.
// One world, general rules: gravity, contacts (material friction & bounce).
// No object-specific code. (addJoint is dormant: buildSimScene never emits joints —
// mechanisms are built from parts and held by contact.)

import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { SimScene, SimBody, SimJoint } from './simScene';
import type { Vec3 } from '../core/math';

let ready: Promise<void> | null = null;
export const initPhysics = () => (ready ??= RAPIER.init());

/** Fixed physics step. 1/960 s: lets contacts be stiff enough (240 Hz) that a hinge leaf levered against
 *  its neighbour can't push a 1.5 mm knuckle wall through the pin (at 1/480 s + 120 Hz it could when
 *  pulled hard). Costs ~2× the CPU of 1/480 s — fine for desk-sized models (session 2, measured). */
export const STEP = 1 / 960;
/** Rapier's tolerances (allowed overlap, contact prediction) assume objects about this many metres
 *  big. Its default (1 m) allows 1 mm of overlap — as big as a hinge's clearance. 0.05 m → 0.05 mm. */
export const LENGTH_UNIT = 0.05;
/** Rapier runs in centimetres (100 units per metre); everything outside this file stays in metres / mm.
 *  Why: Rapier's shape queries carry a fixed numeric tolerance. With metres as the unit it was ~0.27 mm on
 *  convex pieces and ~0.16 mm even on plain boxes — half of a pin's 0.5 mm clearance, enough to jam a 5 mm
 *  pin in a 6 mm hole. In centimetres the same queries are exact to ~0.002 mm (measured, session 3). */
export const UNITS_PER_M = 100;
const K = UNITS_PER_M;
/** How closely contacts are resolved — the honest accuracy statement shown to the user. Measured
 *  (src/sim/contact-accuracy.test.ts, `REPORT=1` prints it): a pin resting in a bore lands within 0.06 mm
 *  of where geometry puts it, for 0.25–2 mm clearances and 2.5–22 mm pins. (Session 2 measured up to
 *  0.85 mm and stated 1 mm; the cause was Rapier running in metres — see UNITS_PER_M.) Round pins collide
 *  as exact capsules so they can also slide (see simScene). */
export const CONTACT_ACCURACY_MM = 0.1;
/** How stiff contacts are, as a spring frequency (Rapier default 30 Hz). At 30 Hz a hinge leaf landing on
 *  its stop levers the knuckle ~7 mm through its 1.5 mm wall; at STEP 1/960 s, 240 Hz keeps knuckle and pin
 *  within ~1.6 mm under every tested pull; higher becomes unstable (measured, session 2). */
export const CONTACT_FREQUENCY_HZ = 240;
/** The hand (grab while playing). Why these: a 1.5 Hz spring, critically damped (ζ = 1: follows without
 *  wobbling), pulling at most 5 × the part's weight — enough to lift and swing it briskly, not enough to
 *  lever thin walls through each other (stronger hands tore a hinge leaf off its pin in tests). */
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
  /** contact stiffness, Hz (default CONTACT_FREQUENCY_HZ) */
  contactHz?: number;
  /** solver iterations per step (Rapier default 4) */
  iterations?: number;
}

export class Simulation {
  readonly world: RAPIER.World;
  readonly bodies = new Map<string, RAPIER.RigidBody>();
  readonly joints = new Map<string, RAPIER.ImpulseJoint>();
  time = 0;
  readonly step: number;
  readonly warnings: string[] = [];
  private acc = 0;

  constructor(readonly scene: SimScene, opts: SimOptions) {
    this.world = new RAPIER.World({ x: 0, y: -opts.gravity * K, z: 0 });
    this.step = opts.step ?? STEP;
    this.world.timestep = this.step;
    if (opts.iterations) this.world.numSolverIterations = opts.iterations;
    this.world.lengthUnit = LENGTH_UNIT * K;
    (this.world.integrationParameters as unknown as { contact_natural_frequency: number }).contact_natural_frequency = opts.contactHz ?? CONTACT_FREQUENCY_HZ;
    if (opts.ground) {
      const g = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, (scene.groundY - 0.05) * K, 0));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(200 * K, 0.05 * K, 200 * K).setFriction(0.8).setRestitution(0.2), g);
    }
    this.warnings.push(...scene.warnings);
    for (const b of scene.bodies) this.bodies.set(b.id, this.addBody(b));
    for (const j of scene.joints) {
      const joint = this.addJoint(j);
      if (joint) this.joints.set(j.id, joint);
    }
  }

  private addBody(b: SimBody): RAPIER.RigidBody {
    const desc = (b.anchored ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic())
      .setTranslation(b.com[0] * K, b.com[1] * K, b.com[2] * K)
      .setCcdEnabled(true).setCanSleep(false);
    if (!b.anchored) {
      const [x, y, z, w] = b.frame;
      desc.setAdditionalMassProperties(b.mass, { x: 0, y: 0, z: 0 }, { x: b.principal[0] * K * K, y: b.principal[1] * K * K, z: b.principal[2] * K * K }, { x, y, z, w });
    }
    const body = this.world.createRigidBody(desc);
    for (const c of b.colliders) {
      const make = (): RAPIER.ColliderDesc | null => {
        const s = c.shape;
        switch (s.kind) {
          case 'hull': return RAPIER.ColliderDesc.convexHull(s.points.map((v) => v * K));
          case 'roundCuboid': return s.radius > 1e-4 ? RAPIER.ColliderDesc.roundCuboid(s.half[0] * K, s.half[1] * K, s.half[2] * K, s.radius * K) : RAPIER.ColliderDesc.cuboid(s.half[0] * K, s.half[1] * K, s.half[2] * K);
          case 'ball': return RAPIER.ColliderDesc.ball(s.radius * K);
          case 'cylinder': return RAPIER.ColliderDesc.cylinder(s.halfHeight * K, s.radius * K);
          case 'capsule': return RAPIER.ColliderDesc.capsule(s.halfHeight * K, s.radius * K);
        }
      };
      const finish = (cd: RAPIER.ColliderDesc) => cd
        .setTranslation(c.position[0] * K, c.position[1] * K, c.position[2] * K)
        .setRotation({ x: c.rotation[0], y: c.rotation[1], z: c.rotation[2], w: c.rotation[3] })
        .setDensity(0).setFriction(c.friction).setRestitution(c.restitution);
      try {
        const cd = make();
        if (!cd) throw new Error('no shape');
        this.world.createCollider(finish(cd), body);
      } catch {
        // a hull the engine can't build: fall back to the part's bounding box (never crash Play)
        this.world.createCollider(finish(RAPIER.ColliderDesc.cuboid(c.fallbackHalf[0] * K, c.fallbackHalf[1] * K, c.fallbackHalf[2] * K)), body);
        this.warnings.push(`Simplified collision shape for ${c.partId}`);
      }
    }
    return body;
  }

  private addJoint(j: SimJoint): RAPIER.ImpulseJoint | null {
    const A = this.bodies.get(j.bodyA), B = this.bodies.get(j.bodyB);
    if (!A || !B) return null;
    const v = (p: Vec3, s = 1) => ({ x: p[0] * s, y: p[1] * s, z: p[2] * s });
    const data = j.kind === 'hinge'
      ? RAPIER.JointData.revolute(v(j.anchorA, K), v(j.anchorB, K), v(j.axis))
      : RAPIER.JointData.prismatic(v(j.anchorA, K), v(j.anchorB, K), v(j.axis));
    const lim = j.kind === 'slider' ? K : 1;
    if (j.limits) { data.limitsEnabled = true; data.limits = [j.limits[0] * lim, j.limits[1] * lim]; }
    const joint = this.world.createImpulseJoint(data, A, B, true) as RAPIER.RevoluteImpulseJoint | RAPIER.PrismaticImpulseJoint;
    joint.setContactsEnabled(j.collide);
    if (j.drive) joint.configureMotorPosition(j.drive.target, j.drive.stiffness, Math.max(j.damping, 0.05 * j.drive.stiffness));
    else if (j.damping > 0) joint.configureMotorVelocity(0, j.damping);
    return joint;
  }

  // ─── The hand: grab a part while playing and pull it with a spring ────────
  // Physics decides how it moves: the hand only pulls at the grab point; contacts, gravity and the
  // part's connections decide the rest (a hinge leaf swings about its pin, a loose pin slides out).
  hand: { bodyId: string; local: THREE.Vector3; target: THREE.Vector3; k: number; c: number; maxF: number; force: number } | null = null;

  /** Grab `partId` at a world point (mm). Returns false for parts fixed in place. */
  grab(partId: string, pointMm: Vec3): boolean {
    const bid = this.scene.bodyOfPart.get(partId);
    const sb = bid ? this.scene.bodies.find((b) => b.id === bid) : undefined;
    const rb = bid ? this.bodies.get(bid) : undefined;
    if (!bid || !sb || !rb || sb.anchored) return false;
    const p = new THREE.Vector3(pointMm[0] / 1000, pointMm[1] / 1000, pointMm[2] / 1000);
    const t = this.pos(rb), r = rb.rotation();
    const local = p.clone().sub(new THREE.Vector3(t.x, t.y, t.z)).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w).invert());
    const w = 2 * Math.PI * HAND_HZ;
    // A hand's strength doesn't depend on what it holds: light parts get the spring of a 100 g part and
    // at least 2 N (about lifting a cup), so a small pin can still be pulled against friction.
    const M = Math.max(sb.mass, HAND_MIN_KG);
    this.hand = { bodyId: bid, local, target: p, k: M * w * w, c: 2 * HAND_DAMPING * M * w, maxF: Math.max(HAND_MAX_WEIGHTS * sb.mass * 9.80665, HAND_MIN_N), force: 0 };
    rb.setAngularDamping(2);
    rb.wakeUp();
    return true;
  }
  /** Move the hand's target (world mm). */
  pull(targetMm: Vec3) { if (this.hand) this.hand.target.set(targetMm[0] / 1000, targetMm[1] / 1000, targetMm[2] / 1000); }
  release() {
    if (!this.hand) return;
    const rb = this.bodies.get(this.hand.bodyId);
    rb?.resetForces(true); rb?.setAngularDamping(0);
    this.hand = null;
  }
  /** Where the hand holds the body now (world, mm). */
  handPoint(): THREE.Vector3 | null {
    const h = this.hand; const rb = h ? this.bodies.get(h.bodyId) : undefined;
    if (!h || !rb) return null;
    const t = this.pos(rb), r = rb.rotation();
    return h.local.clone().applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)).add(new THREE.Vector3(t.x, t.y, t.z)).multiplyScalar(1000);
  }
  private applyHand() {
    const h = this.hand; const rb = h ? this.bodies.get(h.bodyId) : undefined;
    if (!h || !rb) return;
    const t = this.pos(rb), r = rb.rotation(), lv = rb.linvel(), av = rb.angvel();
    const arm = h.local.clone().applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w));
    const p = arm.clone().add(new THREE.Vector3(t.x, t.y, t.z));
    const v = new THREE.Vector3(lv.x / K, lv.y / K, lv.z / K).add(new THREE.Vector3(av.x, av.y, av.z).cross(arm));
    const F = h.target.clone().sub(p).multiplyScalar(h.k).sub(v.multiplyScalar(h.c));
    if (F.length() > h.maxF) F.setLength(h.maxF);
    h.force = F.length();
    rb.resetForces(true);
    rb.addForceAtPoint({ x: F.x * K, y: F.y * K, z: F.z * K }, { x: p.x * K, y: p.y * K, z: p.z * K }, true);
  }

  /** A body's position in metres (Rapier works in UNITS_PER_M units). */
  private pos(rb: RAPIER.RigidBody) { const t = rb.translation(); return { x: t.x / K, y: t.y / K, z: t.z / K }; }

  /** Advance by real time dt (s), at the given speed; fixed internal steps keep it stable and repeatable. */
  advance(dt: number, speed = 1) {
    this.acc = Math.min(this.acc + dt * speed, this.step * 256);
    while (this.acc >= this.step) {
      this.applyHand();
      this.world.step();
      this.acc -= this.step;
      this.time += this.step;
    }
  }

  /** Change a hinge servo / slider actuator target while playing. */
  setDrive(jointId: string, target: number, stiffness: number) {
    const j = this.joints.get(jointId) as RAPIER.RevoluteImpulseJoint | undefined;
    j?.configureMotorPosition(target, stiffness, 0.05 * stiffness);
  }

  /** Give a body a shove (N·s, world). */
  push(bodyId: string, impulse: Vec3) {
    this.bodies.get(bodyId)?.applyImpulse({ x: impulse[0] * K, y: impulse[1] * K, z: impulse[2] * K }, true);
  }

  /** Current world matrix of a part, in mm. */
  partMatrix(partId: string, out = new THREE.Matrix4()): THREE.Matrix4 | null {
    const bid = this.scene.bodyOfPart.get(partId);
    const body = bid ? this.bodies.get(bid) : undefined;
    const sb = bid ? this.scene.bodies.find((b) => b.id === bid) : undefined;
    if (!body || !sb) return null;
    const t = body.translation(), r = body.rotation();
    out.compose(new THREE.Vector3((t.x * 1000) / K, (t.y * 1000) / K, (t.z * 1000) / K), new THREE.Quaternion(r.x, r.y, r.z, r.w), new THREE.Vector3(1, 1, 1));
    return out.multiply(sb.partLocal.get(partId)!);
  }

  /** Body orientation (for tests / readouts). */
  bodyRotation(bodyId: string): THREE.Quaternion {
    const r = this.bodies.get(bodyId)!.rotation();
    return new THREE.Quaternion(r.x, r.y, r.z, r.w);
  }

  bodySpeed(bodyId: string): { lin: number; ang: number } {
    const b = this.bodies.get(bodyId)!;
    const l = b.linvel(), a = b.angvel();
    return { lin: Math.hypot(l.x, l.y, l.z) / K, ang: Math.hypot(a.x, a.y, a.z) };
  }

  dispose() { this.world.free(); }
}
