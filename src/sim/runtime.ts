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

/** Fixed physics step. 1/480 s: at mm-scale parts this keeps a pin resting in its hole to within
 *  ~0.3 mm of where geometry says it should (1/240 s was measured at up to ~1 mm off). */
export const STEP = 1 / 480;
/** Rapier's tolerances (allowed overlap, contact prediction) assume objects about this many metres
 *  big. Its default (1 m) allows 1 mm of overlap — as big as a hinge's clearance. 0.05 m → 0.05 mm. */
export const LENGTH_UNIT = 0.05;
/** How closely contacts are resolved — the honest accuracy statement shown to the user. Measured
 *  (src/sim/contact-accuracy.test.ts): a pin resting in a bore lands within ~0.85 mm of where geometry
 *  puts it for small pins with ≤ 0.5 mm clearance, within ~0.1 mm for 1–2 mm clearances. Owner accepted
 *  ≈1 mm (prompt #42). Round pins collide as exact capsules so they can also slide (see simScene). */
export const CONTACT_ACCURACY_MM = 1.0;

export interface SimOptions {
  /** m/s², downward */
  gravity: number;
  /** a floor under the model */
  ground: boolean;
}

export class Simulation {
  readonly world: RAPIER.World;
  readonly bodies = new Map<string, RAPIER.RigidBody>();
  readonly joints = new Map<string, RAPIER.ImpulseJoint>();
  time = 0;
  readonly warnings: string[] = [];
  private acc = 0;

  constructor(readonly scene: SimScene, opts: SimOptions) {
    this.world = new RAPIER.World({ x: 0, y: -opts.gravity, z: 0 });
    this.world.timestep = STEP;
    this.world.lengthUnit = LENGTH_UNIT;
    if (opts.ground) {
      const g = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, scene.groundY - 0.05, 0));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.05, 200).setFriction(0.8).setRestitution(0.2), g);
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
      .setTranslation(b.com[0], b.com[1], b.com[2])
      .setCcdEnabled(true).setCanSleep(false);
    if (!b.anchored) {
      const [x, y, z, w] = b.frame;
      desc.setAdditionalMassProperties(b.mass, { x: 0, y: 0, z: 0 }, { x: b.principal[0], y: b.principal[1], z: b.principal[2] }, { x, y, z, w });
    }
    const body = this.world.createRigidBody(desc);
    for (const c of b.colliders) {
      const make = (): RAPIER.ColliderDesc | null => {
        const s = c.shape;
        switch (s.kind) {
          case 'hull': return RAPIER.ColliderDesc.convexHull(s.points);
          case 'roundCuboid': return s.radius > 1e-4 ? RAPIER.ColliderDesc.roundCuboid(s.half[0], s.half[1], s.half[2], s.radius) : RAPIER.ColliderDesc.cuboid(s.half[0], s.half[1], s.half[2]);
          case 'ball': return RAPIER.ColliderDesc.ball(s.radius);
          case 'cylinder': return RAPIER.ColliderDesc.cylinder(s.halfHeight, s.radius);
          case 'capsule': return RAPIER.ColliderDesc.capsule(s.halfHeight, s.radius);
        }
      };
      const finish = (cd: RAPIER.ColliderDesc) => cd
        .setTranslation(c.position[0], c.position[1], c.position[2])
        .setRotation({ x: c.rotation[0], y: c.rotation[1], z: c.rotation[2], w: c.rotation[3] })
        .setDensity(0).setFriction(c.friction).setRestitution(c.restitution);
      try {
        const cd = make();
        if (!cd) throw new Error('no shape');
        this.world.createCollider(finish(cd), body);
      } catch {
        // a hull the engine can't build: fall back to the part's bounding box (never crash Play)
        this.world.createCollider(finish(RAPIER.ColliderDesc.cuboid(...c.fallbackHalf)), body);
        this.warnings.push(`Simplified collision shape for ${c.partId}`);
      }
    }
    return body;
  }

  private addJoint(j: SimJoint): RAPIER.ImpulseJoint | null {
    const A = this.bodies.get(j.bodyA), B = this.bodies.get(j.bodyB);
    if (!A || !B) return null;
    const v = (p: Vec3) => ({ x: p[0], y: p[1], z: p[2] });
    const data = j.kind === 'hinge'
      ? RAPIER.JointData.revolute(v(j.anchorA), v(j.anchorB), v(j.axis))
      : RAPIER.JointData.prismatic(v(j.anchorA), v(j.anchorB), v(j.axis));
    if (j.limits) { data.limitsEnabled = true; data.limits = [j.limits[0], j.limits[1]]; }
    const joint = this.world.createImpulseJoint(data, A, B, true) as RAPIER.RevoluteImpulseJoint | RAPIER.PrismaticImpulseJoint;
    joint.setContactsEnabled(j.collide);
    if (j.drive) joint.configureMotorPosition(j.drive.target, j.drive.stiffness, Math.max(j.damping, 0.05 * j.drive.stiffness));
    else if (j.damping > 0) joint.configureMotorVelocity(0, j.damping);
    return joint;
  }

  /** Advance by real time dt (s), at the given speed; fixed internal steps keep it stable and repeatable. */
  advance(dt: number, speed = 1) {
    this.acc = Math.min(this.acc + dt * speed, STEP * 128);
    while (this.acc >= STEP) {
      this.world.step();
      this.acc -= STEP;
      this.time += STEP;
    }
  }

  /** Change a hinge servo / slider actuator target while playing. */
  setDrive(jointId: string, target: number, stiffness: number) {
    const j = this.joints.get(jointId) as RAPIER.RevoluteImpulseJoint | undefined;
    j?.configureMotorPosition(target, stiffness, 0.05 * stiffness);
  }

  /** Give a body a shove (N·s, world). */
  push(bodyId: string, impulse: Vec3) {
    this.bodies.get(bodyId)?.applyImpulse({ x: impulse[0], y: impulse[1], z: impulse[2] }, true);
  }

  /** Current world matrix of a part, in mm. */
  partMatrix(partId: string, out = new THREE.Matrix4()): THREE.Matrix4 | null {
    const bid = this.scene.bodyOfPart.get(partId);
    const body = bid ? this.bodies.get(bid) : undefined;
    const sb = bid ? this.scene.bodies.find((b) => b.id === bid) : undefined;
    if (!body || !sb) return null;
    const t = body.translation(), r = body.rotation();
    out.compose(new THREE.Vector3(t.x * 1000, t.y * 1000, t.z * 1000), new THREE.Quaternion(r.x, r.y, r.z, r.w), new THREE.Vector3(1, 1, 1));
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
    return { lin: Math.hypot(l.x, l.y, l.z), ang: Math.hypot(a.x, a.y, a.z) };
  }

  dispose() { this.world.free(); }
}
