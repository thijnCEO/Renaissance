import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../app/store';
import { bladedRotorExample } from '../app/examples';
import { jointWorldPoint, worldTransform, type Part } from './model';
import { m3, v3, type Vec3 } from './math';
import { rigidRoots } from './structure';

const st = () => useStore.getState(), part = (id: string) => st().project.nodes[id] as Part;
const blades = Array.from({ length: 30 }, (_, k) => `blade${k}`);
const ends = (id: string): [Vec3, Vec3] => {
  const w = worldTransform(st().project.nodes, id), h = (part(id).shape as { height: number }).height / 2;
  return [-h, h].map((y) => v3.add(w.t, m3.mulVec(w.R, [0, y, 0]))) as [Vec3, Vec3];
};
const dist = (a: Vec3, b: Vec3) => Math.hypot(...v3.sub(a, b));

describe('many parts at once (owner #85, #89)', () => {
  beforeEach(() => st().loadProject(bladedRotorExample({ joined: false })));

  it('joins 30 blades to the cone in one go, each where it touches, in one undo step', () => {
    const past = st().past.length, r = st().connectAll(blades, 'cone', 'fused');
    expect(r).toEqual({ joined: 30, apart: [] });
    expect(st().past).toHaveLength(past + 1);
    const p = st().project, find = rigidRoots(p), hub = worldTransform(p.nodes, 'cone').t;
    expect(new Set([...blades, 'cone'].map(find)).size).toBe(1);
    for (const j of p.joints!) { const w = jointWorldPoint(p.nodes, j); expect(Math.hypot(w[1] - hub[1], w[2] - hub[2])).toBeLessThan(40); }
    st().connectAll(blades, 'cone', 'bolted');                      // again, another way: changed, not doubled
    expect(st().project.joints).toHaveLength(30); expect(st().project.joints!.every((j) => j.kind === 'bolted' && j.fastener)).toBe(true);
    st().disconnectAll([...blades, 'cone']); expect(st().project.joints).toHaveLength(0);
  });
  it('a part that doesn’t touch the target can’t be joined, and is named', () => {
    st().updateNode('blade3', { position: v3.add(part('blade3').position, [0, 400, 0]) });
    expect(st().connectAll(blades, 'cone', 'bonded')).toEqual({ joined: 29, apart: ['blade3'] });
  });
  it('taller blades: the root on the cone stays, the tip moves out; welds stay put', () => {
    st().connectAll(blades, 'cone', 'fused');
    const root0 = blades.map((b) => ends(b)[0]), tip0 = blades.map((b) => ends(b)[1]), welds = st().project.joints!.map((j) => jointWorldPoint(st().project.nodes, j)), past = st().past.length;
    st().resizeMany(blades, 'height', { to: 140 }, 'held');
    expect(st().past).toHaveLength(past + 1);
    blades.forEach((b, i) => { expect(dist(ends(b)[0], root0[i])).toBeLessThan(0.01); expect(dist(ends(b)[1], tip0[i])).toBeCloseTo(40, 2); });
    st().project.joints!.forEach((j, i) => expect(dist(jointWorldPoint(st().project.nodes, j), welds[i])).toBeLessThan(0.01));
  });
  it('welds stay put too when the connection is stored on the part that grows', () => {
    st().connectAll(['cone'], 'blade0', 'fused');
    expect(st().project.joints![0].a).toBe('blade0');
    const w = jointWorldPoint(st().project.nodes, st().project.joints![0]);
    st().resizeMany(['blade0'], 'height', { by: 60 }, 'held');
    expect(dist(jointWorldPoint(st().project.nodes, st().project.joints![0]), w)).toBeLessThan(0.01);
  });
  it('by an amount: each keeps its own size and grows the same; unconnected ones grow from the middle', () => {
    st().resizeMany(['blade0'], 'height', { to: 50 }, 'middle');
    const mid = part('blade1').position;
    st().resizeMany(['blade0', 'blade1'], 'height', { by: 10 }, 'held');
    expect([part('blade0').shape, part('blade1').shape].map((s) => (s as { height: number }).height)).toEqual([60, 110]);
    expect(part('blade1').position).toEqual(mid);
    st().resizeMany(['blade0', 'cone'], 'height', { to: 70 }, 'middle');   // a cone has no height: left alone
    expect(part('cone').shape).toEqual({ kind: 'cone', radiusBottom: 50, radiusTop: 20, length: 60 });
  });
});
