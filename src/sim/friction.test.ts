// Friction pairs in Play: a block on a ramp. Physics says it holds while tan(slope) < static μ of the
// pair, slides once tan(slope) > static μ, and then accelerates at g·(sin θ − kinetic μ·cos θ).
// The μ come from the pair table (core/friction.ts), not from either material alone.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { pairFriction, type SurfaceCondition } from '../core/friction';
import { PRESET_MATERIALS } from '../core/materials';
import { pinHingeExample } from '../app/examples';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';

beforeAll(async () => { await initPhysics(); });
const mat = (id: string) => PRESET_MATERIALS.find((m) => m.id === id)!;
const g = 9.80665;

const add = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[x.id] = { type: 'part', name: x.id, parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...x } as Part;
  p.children[ROOT].push(x.id);
};

/** A 40 mm block resting on a long ramp tilted θ about Z. Returns how far it slid down the slope (mm). */
function slide(deg: number, block: string, ramp: string, seconds: number, surface: SurfaceCondition = 'dry') {
  const p = emptyProject();
  const th = (deg * Math.PI) / 180;
  add(p, { id: 'ramp', shape: { kind: 'box', width: 600, height: 20, depth: 200, fillet: 0 }, rotation: [0, 0, deg], position: [0, 200, 0], anchored: true, materialId: ramp });
  // block centre: 10 mm (ramp half) + 20 mm (block half) along the ramp's normal, minus the two colliders'
  // 0.05 mm shrink, so it is placed resting on the ramp. (Dropped even 0.15 mm, it lands with ~30 mm/s of
  // sideways speed — and once sliding, kinetic μ 0.57 < tan 33° can't stop it: true in real life too.)
  const nrm = new THREE.Vector3(-Math.sin(th), Math.cos(th), 0);
  const c = new THREE.Vector3(0, 200, 0).addScaledVector(nrm, 29.905);
  add(p, { id: 'block', shape: { kind: 'box', width: 40, height: 40, depth: 40, fillet: 0 }, rotation: [0, 0, deg], position: [c.x, c.y, c.z], materialId: block, surface });
  const sim = new Simulation(buildSimScene(p), { gravity: g, ground: false });
  const start = new THREE.Vector3().setFromMatrixPosition(sim.partMatrix('block')!);
  for (let i = 0; i < seconds * 60; i++) sim.advance(1 / 60);
  const end = new THREE.Vector3().setFromMatrixPosition(sim.partMatrix('block')!);
  sim.dispose();
  const down = new THREE.Vector3(-Math.cos(th), -Math.sin(th), 0); // down the slope
  return end.sub(start).dot(down);
}

describe('friction belongs to pairs of surfaces', () => {
  it('the table: steel on steel grips harder than steel on aluminium; oil and PTFE make it slippery', () => {
    const ss = pairFriction(mat('steel-1018'), mat('steel-4130'));
    expect(ss.static).toBeCloseTo(0.74); expect(ss.kinetic).toBeCloseTo(0.57);
    expect(pairFriction(mat('steel-1018'), mat('al-6061-t6')).static).toBeCloseTo(0.61);
    expect(pairFriction(mat('steel-1018'), mat('steel-1018'), 'lubricated').static).toBeLessThan(0.2);
    expect(pairFriction(mat('steel-1018'), mat('al-6061-t6'), 'dry', 'ptfe').kinetic).toBeLessThan(0.06);
    expect(pairFriction(mat('al-6061-t6'), mat('steel-1018')).static).toBeCloseTo(0.61); // order doesn't matter
    expect(pairFriction(mat('pc'), mat('abs')).derived).toBe(true);                       // no exact data → said so
    expect(ss.why).toMatch(/starts to slide/);
  });

  // steel on steel: static 0.74 → holds below atan 0.74 = 36.5°, slides above
  it('steel block on a steel ramp holds at 33° (tan 33° = 0.65 < static μ 0.74)', () => {
    expect(Math.abs(slide(33, 'steel-1018', 'steel-4130', 1))).toBeLessThan(1);
  });

  it('…and slides at 40° (tan 40° = 0.84 > 0.74), accelerating at g·(sin θ − kinetic μ·cos θ)', () => {
    const t = 0.6, th = (40 * Math.PI) / 180;
    const expected = 0.5 * g * (Math.sin(th) - 0.57 * Math.cos(th)) * t * t * 1000; // mm
    const d = slide(40, 'steel-1018', 'steel-4130', t);
    expect(d).toBeGreaterThan(expected * 0.85);
    expect(d).toBeLessThan(expected * 1.15);
  });

  it('the same block oiled slides at only 15° (lubricated static μ 0.16 < tan 15° = 0.27)', () => {
    expect(slide(15, 'steel-1018', 'steel-4130', 1, 'lubricated')).toBeGreaterThan(50);
    expect(Math.abs(slide(15, 'steel-1018', 'steel-4130', 1))).toBeLessThan(1);
  });

  it('a greased hinge pin slides out at 20°, where the dry one is held by friction', () => {
    const travel = (surface?: SurfaceCondition) => {
      const p = pinHingeExample({ stoppers: false, axisSlopeDeg: 20, stopPost: false, topLeaf: false });
      (p.nodes.pin as Part).surface = surface;
      const sim = new Simulation(buildSimScene(p), { gravity: g, ground: true });
      const a = new THREE.Vector3().setFromMatrixPosition(sim.partMatrix('pin')!);
      for (let i = 0; i < 180; i++) sim.advance(1 / 60);
      const d = new THREE.Vector3().setFromMatrixPosition(sim.partMatrix('pin')!).distanceTo(a);
      sim.dispose();
      return d;
    };
    expect(travel()).toBeLessThan(3);
    expect(travel('lubricated')).toBeGreaterThan(30);
  });
});
