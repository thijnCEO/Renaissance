import { describe, expect, it } from 'vitest';
import { share } from './share';
import { useStore } from './store';
import { bladedRotorExample } from './examples';
import { massOf, kernelOf } from './derived';

describe('structural sharing', () => {
  it('keeps unchanged pieces identical and changed ones new', () => {
    const a = { x: { p: [1, 2, 3] }, y: { q: 'same' }, z: [1, 2] };
    const b = structuredClone(a); b.x.p[1] = 9;
    const s = share(a, b);
    expect(s).toEqual({ x: { p: [1, 9, 3] }, y: { q: 'same' }, z: [1, 2] });
    expect(s.y).toBe(a.y); expect(s.z).toBe(a.z); expect(s.x).not.toBe(a.x); expect(a.x.p[1]).toBe(2);
    expect(share(a, structuredClone(a))).toBe(a);
  });
  it('sees added, removed, reordered and undefined entries', () => {
    expect(share({ a: 1, b: 2 } as object, { a: 1 })).toEqual({ a: 1 });
    expect(Object.keys(share({ a: 1, b: 2 }, { b: 2, a: 1 } as { a: number; b: number }))).toEqual(['b', 'a']);
    expect(share([1, 2, 3], [1, 2])).toEqual([1, 2]);
    expect('b' in share({ a: 1 } as object, { a: 1, b: undefined })).toBe(true);
    expect(share([] as unknown, {})).toEqual({});
  });
  it('an edit to one part leaves the other parts the same objects, and undo still works', () => {
    const st = () => useStore.getState();
    st().loadProject(bladedRotorExample());
    const before = st().project;
    st().updateNode('blade1', { name: 'Renamed' });
    expect(st().project.nodes.blade1.name).toBe('Renamed');
    expect(before.nodes.blade1.name).toBe('Blade 2');
    for (const id in before.nodes) if (id !== 'blade1') expect(st().project.nodes[id]).toBe(before.nodes[id]);
    st().undo();
    expect(st().project).toBe(before);
  });
  it('mass and kernel are worked out once per project state', () => {
    const p = bladedRotorExample();
    expect(massOf(p)).toBe(massOf(p)); expect(kernelOf(p)).toBe(kernelOf(p));
    const q = structuredClone(p); q.nodes.blade1.position[0] += 100;
    expect(massOf(q).total.com[0]).not.toBe(massOf(p).total.com[0]);
  });
});
