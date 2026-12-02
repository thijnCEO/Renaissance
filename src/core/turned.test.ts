import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../app/store';
import { massOf } from '../app/derived';
import { emptyProject, jointWorldPoint, localToWorld, type Part } from './model';
import type { Vec3 } from './math';
import { shapeProps, frustumProps, shapeExtents, type Shape, type Shell } from './shapes';
import { asTurned, bands, joinBelow, simplest, splitAt, type TurnedShape } from './turned';
import { shapeSolid, meshGeomProps } from './cuts';
import { checkInterference } from '../viewport/interference';
import { buildSimScene } from '../sim/simScene';
import { Simulation, initPhysics } from '../sim/runtime';

const st = () => useStore.getState(), part = (id: string) => st().project.nodes[id] as Part;
const worldOf = (id: string, p: Vec3): Vec3 => localToWorld(st().project.nodes, id, p);
const solid: Shell = { hollow: false, wall: 2, openEnds: false };
const flared: TurnedShape = { kind: 'turned', sections: [{ length: 20, bottom: 45, top: 45 }, { length: 25, bottom: 40, top: 20 }, { length: 100, bottom: 20, top: 20 }, { length: 10, bottom: 28, top: 28 }] };
/** measured from the drawn mesh, whichever way round: must be a closed, outward solid */
const meshProps = (s: Shape, shell: Shell) => { const m = shapeSolid(s, shell); expect(m.status()).toBe('NoError'); const g = m.getMesh(); return { ...meshGeomProps(g.vertProperties, g.numProp, g.triVerts), genus: m.genus() }; };

describe('round parts made of sections (owner #88)', () => {
  beforeEach(() => st().loadProject(emptyProject()));
  it('solid: exactly a stack of frustums', () => {
    const p = shapeProps(flared, solid), V = [[45, 45, 20], [40, 20, 25], [20, 20, 100], [28, 28, 10]].reduce((s, [a, b, h]) => s + (Math.PI * h * (a * a + a * b + b * b)) / 3, 0);
    expect(p.volume * 1e9).toBeCloseTo(V, 3);
    expect(shapeExtents(flared)).toEqual([90, 155, 90]);
  });
  it('one section is exactly the cylinder or cone it came from, hollow or not', () => {
    for (const s of [{ kind: 'cylinder', radius: 20, length: 80 }, { kind: 'cone', radiusBottom: 30, radiusTop: 12, length: 50 }, { kind: 'cylinder', radius: 20, length: 80, sides: 6 }] as Shape[])
      for (const shell of [solid, { hollow: true, wall: 2, openEnds: true }, { hollow: true, wall: 2, openEnds: false }]) {
        const a = shapeProps(s, shell), t = asTurned(s)!, b = shapeProps(t, shell);
        expect(b.volume / a.volume).toBeCloseTo(1, 6); b.second.forEach((v, i) => expect(v).toBeCloseTo(a.second[i], 12)); expect(simplest(t)).toEqual(s);
      }
  });
  it('drawn mesh and mass agree for solid, closed hollow and open tube, with steps both ways', () => {
    const up: TurnedShape = { kind: 'turned', sections: [...flared.sections].reverse().map((x) => ({ length: x.length, bottom: x.top, top: x.bottom })) };
    for (const s of [flared, up]) for (const shell of [solid, { hollow: true, wall: 3, openEnds: false }, { hollow: true, wall: 3, openEnds: true }]) {
      const m = meshProps(s, shell), p = shapeProps(s, shell);
      expect(m.volume / p.volume).toBeGreaterThan(0.995); expect(m.volume / p.volume).toBeLessThan(1.0005);   // 72 sides
      expect(m.centroid[1]).toBeCloseTo(p.centroid[1], 4);
      expect(m.genus).toBe(shell.openEnds ? 1 : shell.hollow ? -1 : 0);       // a tube has one way through; a closed hollow is two surfaces
      // the wall is never thinner than 3 mm across a step
      if (shell.hollow) for (const b of bands(s, shell)) if (b.inner) expect(Math.min(b.o0 - b.inner[0], b.o1 - b.inner[1])).toBeGreaterThan(2.99);
    }
  });
  it('a line changes nothing until you change a section; taking it out gives a straight part back', () => {
    const cyl: Shape = { kind: 'cylinder', radius: 20, length: 200 }, r = splitAt(asTurned(cyl)!, -80)!;
    expect(r.upper).toBe(1); expect(r.shape.sections.map((x) => x.length)).toEqual([20, 180]);
    expect(shapeProps(r.shape).volume).toBeCloseTo(shapeProps(cyl).volume, 12);
    expect(simplest(joinBelow(r.shape, 1))).toEqual(cyl);
    expect(splitAt(r.shape, -80)).toBeNull();
    expect(frustumProps(1, 1, 0, 0).volume).toBe(0);
  });
  it('cutting off at a line: two parts in the same places, same total mass, connections on the right piece, undo in one', () => {
    const id = st().addPart('turned', { parentId: null, shape: flared, position: [10, 50, -20], rotation: [30, 0, 70] });
    const arm = (y: number, r: number) => st().addPart('box', { parentId: null, shape: { kind: 'box', width: 10, height: 6, depth: 6, fillet: 0 }, position: worldOf(id, [r, y, 0]), rotation: [30, 0, 70] });
    const foot = arm(-70, 45), top = arm(30, 20);
    st().connect(id, foot, 'fused'); st().connect(top, id, 'fused');
    const before = massOf(st().project).total, joints = st().project.joints!.map((j) => jointWorldPoint(st().project.nodes, j)), past = st().past.length;
    const b = st().sawOff(id, -155 / 2 + 45)!;
    expect(part(id).shape).toMatchObject({ kind: 'turned' }); expect((part(b).shape as TurnedShape).sections).toHaveLength(2);
    const after = massOf(st().project).total;
    expect(after.mass).toBeCloseTo(before.mass, 9); after.com.forEach((v, i) => expect(v).toBeCloseTo(before.com[i], 6)); after.inertia.forEach((v, i) => expect(v).toBeCloseTo(before.inertia[i], 8));
    const js = st().project.joints!; expect(js[0].a).toBe(id); expect(js[1].b).toBe(b);
    js.forEach((j, i) => jointWorldPoint(st().project.nodes, j).forEach((v, k) => expect(v).toBeCloseTo(joints[i][k], 2)));
    expect(st().past).toHaveLength(past + 1);
    // a plain rod can be sawn too
    st().loadProject(emptyProject()); const rod = st().addPart('cylinder', { parentId: null, shape: { kind: 'cylinder', radius: 5, length: 100 }, shell: solid });
    const c = st().sawOff(rod, 20)!; expect(part(c).shape).toEqual({ kind: 'cylinder', radius: 5, length: 30 }); expect(part(c).position).toEqual([0, 35, 0]); expect(part(rod).position).toEqual([0, -15, 0]);
  });
  it('in Play a shaft with a collar hangs by its collar in a ring', async () => {
    await initPhysics();
    const shaft = st().addPart('turned', { parentId: null, shape: { kind: 'turned', sections: [{ length: 60, bottom: 5, top: 5 }, { length: 6, bottom: 9, top: 9 }] }, position: [0, 80, 0] });
    st().addPart('cylinder', { parentId: null, shape: { kind: 'cylinder', radius: 15, length: 20 }, shell: { hollow: true, wall: 9.4, openEnds: true }, position: [0, 80, 0], anchored: true });
    expect(checkInterference(st().project)).toEqual([]);
    const sc = buildSimScene(st().project), s = new Simulation(sc, { gravity: 9.81, ground: false }), b = sc.bodyOfPart.get(shaft)!, y0 = s.bodyState(b).pos[1];
    s.advance(0.25); s.advance(0.25); s.advance(0.25); s.advance(0.25);
    // the collar's underside starts at 80 − 33 + 60 = 107, the ring's top is at 90: it falls 17 mm and stays
    expect((y0 - s.bodyState(b).pos[1]) * 1000).toBeGreaterThan(16.5); expect((y0 - s.bodyState(b).pos[1]) * 1000).toBeLessThan(17.5);
    s.dispose();
  });
});
