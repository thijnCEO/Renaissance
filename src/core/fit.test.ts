import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../app/store';
import { emptyProject, worldTransform, type Part } from './model';
import { fitOf } from './fit';
import { checkInterference } from '../viewport/interference';

const st = () => useStore.getState(), part = (id: string) => st().project.nodes[id] as Part;
const solid = { hollow: false, wall: 1, openEnds: false };
describe('fit inside (owner #86: a pole in a tube with 4 mm clearance)', () => {
  beforeEach(() => st().loadProject(emptyProject()));
  const pole = () => st().addPart('cylinder', { parentId: null, name: 'Pole', shape: { kind: 'cylinder', radius: 10, length: 200 }, shell: solid, position: [37, 12, -80], rotation: [20, 0, 65] });
  const tube = () => st().addPart('cylinder', { parentId: null, name: 'Tube', shape: { kind: 'cylinder', radius: 30, length: 100 }, shell: { hollow: true, wall: 3, openEnds: true }, position: [5, 100, 0], rotation: [0, 30, 90] });

  it('changes the tube: hole = pole + 2 × 4 mm, wall kept; the pole ends exactly on its axis', () => {
    const a = pole(), b = tube();
    expect(st().fitInside(a, b, 4, 'hole', true)).toBeNull();
    expect(part(b).shape).toMatchObject({ radius: 17 }); expect(part(b).shell.wall).toBe(3); expect(part(a).shape).toMatchObject({ radius: 10 });
    const f = fitOf(st().project, a, b)!;
    expect(f.gap).toBeCloseTo(4, 6); expect(f.off).toBeLessThan(0.001); expect(f.tilt).toBeLessThan(0.001);
    worldTransform(st().project.nodes, a).t.forEach((v, i) => expect(v).toBeCloseTo([5, 100, 0][i], 3));
    expect(checkInterference(st().project)).toEqual([]);
  });
  it('or changes the pole, or nothing; says so when it can’t', () => {
    const a = pole(), b = tube();
    st().fitInside(a, b, 2, 'rod', true); expect(part(a).shape).toMatchObject({ radius: 25 }); expect(part(b).shape).toMatchObject({ radius: 30 });
    expect(st().fitInside(a, b, 0, 'none', true)).toBeNull(); expect(fitOf(st().project, a, b)!.gap).toBeCloseTo(2, 6);
    expect(st().fitInside(a, b, 40, 'rod', true)).toContain('leaves nothing');
    st().updateNode(a, { shape: { kind: 'cylinder', radius: 28, length: 200 } });
    expect(st().fitInside(a, b, 1, 'none', true)).toContain("doesn't go into");
    st().connect(a, b, 'fused'); expect(st().fitInside(a, b, 1, 'hole', true)).toContain('Take them apart');
  });
  it('keeps its place along the hole when asked, and brings along what is joined to it', () => {
    const a = pole(), b = tube();
    st().updateNode(a, { position: [5 - 40, 108, 3], rotation: [0, 30, 90] });
    const cap = st().addPart('box', { parentId: null, shape: { kind: 'box', width: 10, height: 10, depth: 10, fillet: 0 }, position: [5 - 40, 108, 3] });
    st().connect(a, cap, 'fused');
    const along = (id: string) => { const t = worldTransform(st().project.nodes, id).t, R = worldTransform(st().project.nodes, b).R; return (t[0] - 5) * R[1] + (t[1] - 100) * R[4] + t[2] * R[7]; };
    const was = along(a);
    st().fitInside(a, b, 4, 'hole', false);
    expect(along(a)).toBeCloseTo(was, 2); expect(fitOf(st().project, a, b)!.off).toBeLessThan(0.001);
    worldTransform(st().project.nodes, cap).t.forEach((v, i) => expect(v).toBeCloseTo(worldTransform(st().project.nodes, a).t[i], 3));
  });
  it('a drilled hole counts too: the drill changes size', () => {
    const a = pole(), block = st().addPart('box', { parentId: null, shape: { kind: 'box', width: 80, height: 80, depth: 80, fillet: 0 } });
    const drill = st().addPart('cylinder', { parentId: null, shape: { kind: 'cylinder', radius: 5, length: 120 }, shell: solid, position: [20, 0, 10], cutFrom: [block] });
    expect(st().fitInside(a, block, 0.5, 'hole', true)).toBeNull();
    expect(part(drill).shape).toMatchObject({ radius: 10.5 });
    expect(worldTransform(st().project.nodes, a).t.map((v) => Math.round(v * 1000) / 1000)).toEqual([20, 0, 10]);
    expect(checkInterference(st().project)).toEqual([]);
  });
});
