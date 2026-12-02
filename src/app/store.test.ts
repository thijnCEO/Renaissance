import { describe, it, expect, beforeEach } from 'vitest';
import { useStore } from './store';
import { emptyProject, worldTransform, jointWorldPoint, type Part } from '../core/model';
import { rigidRoots } from '../core/structure';
import { bladedRotorExample } from './examples';
import { m3, v3, type Vec3 } from '../core/math';
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const st = () => useStore.getState();

describe('duplicate, paste, patterns', () => {
  beforeEach(() => { st().loadProject(emptyProject()); });

  it('⌘D again repeats the offset you gave the last copy (serrated edge)', () => {
    const a = st().addPart('box');
    st().duplicate([a]);
    const b = st().selection[0];
    st().updateNode(b, { position: [12, 0, 0], rotation: [0, 0, 0] }); // user moves the copy 12 mm along X
    st().duplicate([b]);
    const c = st().selection[0];
    expect(st().project.nodes[c].position).toEqual([24, 0, 0]);
    st().duplicate([c]);
    expect(st().project.nodes[st().selection[0]].position).toEqual([36, 0, 0]);
  });

  it('copy/paste clones subtrees and the joints inside them', () => {
    const a = st().addPart('box');
    const b = st().addPart('cylinder');
    st().select([a, b]);
    st().groupSelection();
    const g = st().selection[0];
    st().connect(a, b, 'bolted');
    st().select([g]);
    st().copy();
    st().paste();
    const pasted = st().selection[0];
    expect(pasted).not.toBe(g);
    expect(st().project.children[pasted]).toHaveLength(2);
    expect(st().project.joints).toHaveLength(2); // original + copied joint, rewired to the new parts
    const copied = st().project.joints![1];
    expect(st().project.children[pasted]).toContain(copied.a);
  });

  it('circular pattern places 4 arms 90° apart', () => {
    const arm = st().addPart('box', { position: [100, 0, 0] });
    st().pattern([arm], 4, { kind: 'circular', axis: 1, totalDeg: 360 });
    const xs = st().selection.map((id) => st().project.nodes[id].position.map((v) => Math.round(v) + 0));
    expect(xs).toEqual(expect.arrayContaining([[100, 0, 0], [0, 0, -100], [-100, 0, 0], [0, 0, 100]]));
  });

  it('linear pattern steps evenly', () => {
    const t = st().addPart('box');
    st().pattern([t], 5, { kind: 'linear', step: [0, 0, 8] });
    expect(st().selection.map((id) => st().project.nodes[id].position[2])).toEqual([0, 8, 16, 24, 32]);
  });
  it('a copy lands in place; moving it 30 mm in Z repeats exactly that — no drift in X (owner #76)', () => {
    const a = st().addPart('box', { position: [5, 0, 7] });
    st().duplicate([a]);
    const b = st().selection[0];
    expect(st().project.nodes[b].position).toEqual([5, 0, 7]);
    st().updateNode(b, { position: [5, 0, 37] });
    st().duplicate([b]);
    expect(st().project.nodes[st().selection[0]].position).toEqual([5, 0, 67]);
  });

  it('12 copies around a tilted cone: same distance from its axis, 30° apart, same pose relative to it (owner #75)', () => {
    const cone = st().addPart('cone', { position: [200, 50, -30], rotation: [0, 0, 90] });   // round axis now along world −X
    const blade = st().addPart('box', { position: [180, 50 + 60, -30], rotation: [10, 0, 0] });
    st().pattern([blade], 12, { kind: 'circular', axis: 1, totalDeg: 360, about: cone });
    const hub = worldTransform(st().project.nodes, cone);
    const axis = m3.mulVec(hub.R, [0, 1, 0]);
    const ids = st().selection;
    expect(ids).toHaveLength(12);
    const radial = ids.map((id) => {
      const t = worldTransform(st().project.nodes, id).t, d = v3.sub(t, hub.t);
      const along = v3.dot(d, axis);
      return { along, r: v3.sub(d, v3.scale(axis, along)) };
    });
    for (const x of radial) {
      expect(x.along).toBeCloseTo(radial[0].along, 2);                          // all in one plane across the axis
      expect(Math.hypot(...x.r)).toBeCloseTo(Math.hypot(...radial[0].r), 2);  // same distance from the axis
    }
    const angles = radial.map((x) => Math.atan2(v3.dot(cross(radial[0].r, x.r), axis), v3.dot(radial[0].r, x.r)) * 180 / Math.PI).map((a) => Math.round((a + 360) % 360)).sort((p, q) => p - q);
    expect(angles).toEqual([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]);
    // each copy is turned with its position: its pose seen from the cone's frame only rotates about the axis
    const local = (id: string) => m3.mul(m3.transpose(hub.R), worldTransform(st().project.nodes, id).R);
    const L0 = local(ids[0]), L1 = local(ids[1]);
    expect(v3.dot(m3.mulVec(L0, [1, 0, 0]), [0, 1, 0])).toBeCloseTo(v3.dot(m3.mulVec(L1, [1, 0, 0]), [0, 1, 0]), 6);
  });

  it('copies of several connected parts stay connected to each other, and copied holes cut the copies', () => {
    st().loadProject(bladedRotorExample());
    const ids = Object.keys(st().project.nodes), before = st().project.joints!.length, past = st().past.length;
    st().pattern(ids, 3, { kind: 'linear', step: [0, 0, 600] });
    const p = st().project;
    expect(p.joints).toHaveLength(3 * before);
    expect(st().past).toHaveLength(past + 1);
    const cuts = Object.values(p.nodes).filter((n): n is Part => n.type === 'part' && !!n.cutFrom);
    expect(new Set(cuts.map((c) => c.cutFrom![0])).size).toBe(3);         // each copy's hole is in its own cone
    const find = rigidRoots(p);
    expect(new Set(Object.values(p.nodes).filter((n) => n.name.startsWith('Cone')).map((n) => find(n.id))).size).toBe(3);   // and three separate rotors
  });

  it('a blade fused to a cone, copied round it: every copy that touches the cone is fused to it', () => {
    st().loadProject(bladedRotorExample({ blades: 1 }));
    st().pattern(['blade0'], 12, { kind: 'circular', axis: 1, totalDeg: 360, about: 'cone' });
    const p = st().project, find = rigidRoots(p), blades = st().selection;
    expect(blades).toHaveLength(12);
    for (const b of blades) expect(find(b)).toBe(find('cone'));
    expect(p.joints!.filter((j) => j.a === 'cone' || j.b === 'cone').length).toBe(1 + 12);          // shaft + 12 blades
    const copy = p.joints!.find((j) => j.a === blades[6])!, at = jointWorldPoint(p.nodes, copy), hub = worldTransform(p.nodes, 'cone').t;
    expect(Math.hypot(at[1] - hub[1], at[2] - hub[2])).toBeLessThan(50);                             // where it really touches
  });

  it('deleting a part removes its connections', () => {
    st().loadProject(bladedRotorExample());
    const n = st().project.joints!.length;
    st().deleteNodes(['blade3']);
    expect(st().project.joints).toHaveLength(n - 1);
    st().undo(); expect(st().project.joints).toHaveLength(n);
  });

  it('a cut moved into a part starts cutting it; the ticks are yours after that (owner #75)', () => {
    const plate = st().addPart('box', { position: [0, 0, 0] });
    const hole = st().addPart('cylinder', { position: [500, 0, 0] });
    st().updateNode(hole, { cutFrom: [] });                       // switched to empty space, away from everything
    expect((st().project.nodes[hole] as { cutFrom?: string[] }).cutFrom).toEqual([]);
    st().updateNode(hole, { position: [0, 0, 0] });               // moved into the plate
    expect((st().project.nodes[hole] as { cutFrom?: string[] }).cutFrom).toEqual([plate]);
    st().updateNode(hole, { position: [500, 0, 0] });             // moved away again: still the owner's tick
    expect((st().project.nodes[hole] as { cutFrom?: string[] }).cutFrom).toEqual([plate]);
  });
});
