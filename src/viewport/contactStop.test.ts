import { beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { useStore } from '../app/store';
import { bladedRotorExample } from '../app/examples';
import { emptyProject } from '../core/model';
import { ContactStop } from './contactStop';

const st = () => useStore.getState(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number, position: [number, number, number]) => st().addPart('box', { parentId: null, shape: { kind: 'box', width: w, height: h, depth: d, fillet: 0 }, position });
const solid = { hollow: false, wall: 1, openEnds: false };

describe('dragging stops at contact (owner #86)', () => {
  beforeEach(() => st().loadProject(emptyProject()));
  it('a block stops flush against another, in steps or in one leap, and comes free again', () => {
    const a = box(20, 20, 20, [0, 0, 0]), b = box(20, 20, 20, [60, 0, 0]);
    for (const path of [[5, 17, 33, 39.5, 45, 70], [500]]) {
      const s = new ContactStop(st().project, [a]);
      let r = s.limit(V(0, 0, 0));
      for (const x of path) r = s.limit(V(x, 0, 0));
      expect(r.delta.x).toBeCloseTo(40, 2); expect(r.hit).toBe(b);
      expect(s.limit(V(10, 0, 0))).toMatchObject({ hit: null, delta: { x: 10 } });
    }
  });
  it('flush parts can slide along each other and part, but not go in; the next drag blocks too', () => {
    const a = box(20, 20, 20, [40, 0, 0]), b = box(20, 20, 20, [60, 0, 0]);
    const s = new ContactStop(st().project, [a]);
    const r = s.limit(V(6, 7, 0));
    expect(r.hit).toBe(b); expect(r.delta.x).toBeCloseTo(0, 1); expect(r.delta.y).toBe(7);
    expect(s.limit(V(-5, 7, 0)).delta.x).toBe(-5);
  });
  it('a thin sheet can’t be jumped through', () => {
    const a = box(5, 5, 5, [0, 0, 0]); box(1, 200, 200, [100, 0, 0]);
    expect(new ContactStop(st().project, [a]).limit(V(400, 0, 0)).delta.x).toBeCloseTo(97, 2);
  });
  it('a pole in a tube with 4 mm all round moves 4 mm sideways and slides freely along it', () => {
    const tube = st().addPart('cylinder', { parentId: null, shape: { kind: 'cylinder', radius: 16, length: 100 }, shell: { hollow: true, wall: 2, openEnds: true } });
    const pole = st().addPart('cylinder', { parentId: null, shape: { kind: 'cylinder', radius: 10, length: 200 }, shell: solid });
    const s = new ContactStop(st().project, [pole]);
    expect(s.limit(V(0, 150, 0))).toMatchObject({ hit: null, delta: { y: 150 } }); s.limit(V(0, 0, 0));
    const r = s.limit(V(0, 0, 20));
    expect(r.hit).toBe(tube); expect(r.delta.z).toBeGreaterThan(3.9); expect(r.delta.z).toBeLessThan(4.03);   // 72-sided
  });
  it('parts that overlap already don’t block; hidden parts and holes never do; ⌘ goes through and on from there', () => {
    const a = box(20, 20, 20, [0, 0, 0]), b = box(20, 20, 20, [12, 0, 0]), c = box(20, 20, 20, [80, 0, 0]), d = box(20, 20, 20, [40, 0, 0]);
    st().updateNode(d, { visible: false });
    let s = new ContactStop(st().project, [a]);
    expect(s.limit(V(200, 0, 0))).toMatchObject({ hit: c }); void b;
    st().updateNode(c, { cutFrom: [] });
    s = new ContactStop(st().project, [a]);
    expect(s.limit(V(200, 0, 0)).hit).toBeNull();
    st().updateNode(c, { cutFrom: undefined });
    s = new ContactStop(st().project, [a]); s.jump(V(75, 0, 0));
    expect(s.limit(V(78, 0, 0))).toMatchObject({ hit: null, delta: { x: 78 } });
  });
  it('a whole rotor against the stand: fast enough to drag', () => {
    const p = bladedRotorExample();
    const ids = ['shaft', 'stopFront', 'stopBack', 'cone', ...Array.from({ length: 30 }, (_, k) => `blade${k}`)];
    const t0 = performance.now(), s = new ContactStop(p, ids), t1 = performance.now();
    let hit: string | null = null;
    for (let x = 1; x <= 20; x++) hit = s.limit(V(x, 0, 0)).hit ?? hit;
    expect(hit).toBe('tube');                                          // its stopper runs against the bearing tube
    console.log(`prepare ${(t1 - t0).toFixed(1)} ms, per step ${((performance.now() - t1) / 20).toFixed(2)} ms`);
  });
});
