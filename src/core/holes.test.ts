import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../app/store';
import { massOf } from '../app/derived';
import { emptyProject, worldTransform, type Part } from './model';
import { boresOf, fitOf } from './fit';
import { removedByHole } from './cuts';
import { buildSimScene } from '../sim/simScene';
import { partGeometry } from '../viewport/geometry';

const st = () => useStore.getState(), part = (id: string) => st().project.nodes[id] as Part;
const solid = { hollow: false, wall: 1, openEnds: false };
const state = (id: string) => { const m = massOf(st().project).parts[id], g = partGeometry(st().project, part(id)); return { m: m.mass, com: m.com, v: g.getAttribute('position').count }; };
describe('holes that stay (owner #87)', () => {
  let block = '', drill = '';
  beforeEach(() => {
    st().loadProject(emptyProject());
    block = st().addPart('box', { parentId: null, name: 'Block', shape: { kind: 'box', width: 60, height: 40, depth: 60, fillet: 0 }, position: [10, 5, 0], rotation: [0, 25, 10] });
    drill = st().addPart('cylinder', { parentId: null, name: 'Drill', shape: { kind: 'cylinder', radius: 8, length: 90 }, shell: solid, position: [18, 5, 3], rotation: [15, 0, 0], cutFrom: [block] });
  });
  it('applying changes nothing about the part: same mass, balance point, surface and collision pieces; the pink shape is gone', () => {
    const before = state(block), pieces = buildSimScene(st().project).bodies[0].colliders.length;
    expect(st().applyCut(drill)).toEqual([block]);
    expect(st().project.nodes[drill]).toBeUndefined(); expect(part(block).holes).toHaveLength(1);
    const after = state(block);
    expect(after.m).toBeCloseTo(before.m, 7); after.com.forEach((c, i) => expect(c).toBeCloseTo(before.com[i], 7)); expect(after.v).toBe(before.v);
    expect(buildSimScene(st().project).bodies[0].colliders.length).toBe(pieces);
    // about π r² h of aluminium (the hole is a little slanted)
    expect(removedByHole(st().project, block, part(block).holes![0].id) * 1e9 / (Math.PI * 64 * 40)).toBeGreaterThan(0.99);
  });
  it('deleting the cutting shape keeps the hole; deleting both leaves nothing; undo is one step', () => {
    const m = state(block).m, past = st().past.length;
    st().deleteNodes([drill]);
    expect(state(block).m).toBeCloseTo(m, 7); expect(st().past).toHaveLength(past + 1); expect(st().notice).toContain('stays in Block');
    st().undo(); expect(part(drill).cutFrom).toEqual([block]); expect(part(block).holes).toBeUndefined();
    st().deleteNodes([block, drill]); expect(Object.keys(st().project.nodes)).toEqual([]);
  });
  it('the hole moves and copies with its part, can be taken out and put back, and filled', () => {
    const m = state(block).m, w = worldTransform(st().project.nodes, drill);
    st().applyCut(drill);
    st().updateNode(block, { position: [300, 0, 0], rotation: [40, 0, 0] }); expect(state(block).m).toBeCloseTo(m, 7);
    st().undo();
    st().duplicate([block]); expect(state(st().selection[0]).m).toBeCloseTo(m, 7); st().undo();
    st().takeOutHole(block, part(block).holes![0].id);
    const out = st().selection[0], w2 = worldTransform(st().project.nodes, out);
    expect(part(out).cutFrom).toEqual([block]); expect(part(block).holes).toBeUndefined();
    w2.t.forEach((v, i) => expect(v).toBeCloseTo(w.t[i], 2)); w2.R.forEach((v, i) => expect(v).toBeCloseTo(w.R[i], 5));
    expect(state(block).m).toBeCloseTo(m, 5);
    st().applyCut(out); st().fillHole(block, part(block).holes![0].id);
    expect(state(block).m).toBeCloseTo(0.06 * 0.04 * 0.06 * 2700, 6);
  });
  it('growing the part with one end held leaves the hole where it is in the world', () => {
    st().applyCut(drill);
    const at = () => boresOf(st().project, part(block))[0].point, p0 = at();
    st().resizeMany([block], 'height', { to: 80 }, 'low');
    at().forEach((v, i) => expect(v).toBeCloseTo(p0[i], 2));
  });
  it('a solid can press its own shape into what it overlaps and stay; a pole fits an applied hole', () => {
    st().updateNode(drill, { cutFrom: undefined });
    expect(st().applyCut(drill, { into: [block], keep: true })).toEqual([block]);
    expect(part(drill).cutFrom).toBeUndefined(); expect(part(block).holes).toHaveLength(1);
    expect(st().fitInside(drill, block, 1, 'hole', false)).toBeNull();
    expect(part(block).holes![0].shape).toMatchObject({ radius: 9 }); expect(fitOf(st().project, drill, block)!.gap).toBeCloseTo(1, 6);
  });
});
