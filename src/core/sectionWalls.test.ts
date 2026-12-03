// Sections as their own things (owner #147/#148): each section its own hollow, wall and ends. Known volumes, and Play.
import { describe, it, expect, beforeAll } from 'vitest';
import { emptyProject, ROOT, type Part, type Project } from './model';
import { partMassProps } from './massProperties';
import { shapeProps } from './shapes';
import { cavity, type StackedShape } from './stacked';
import { bands, splitAt, type TurnedShape } from './turned';
import { buildSimScene } from '../sim/simScene';
import { Simulation, initPhysics } from '../sim/runtime';

beforeAll(async () => { await initPhysics(); });
const SOLID = { hollow: false, wall: 2, openEnds: false }, HOLLOW = { hollow: true, wall: 2, openEnds: false };
const V = (s: TurnedShape | StackedShape, shell = SOLID) => shapeProps(s, shell).volume * 1e9;
const PI = Math.PI;
const two = (a: object, b: object): TurnedShape => ({ kind: 'turned', sections: [{ length: 50, bottom: 20, top: 20, ...a }, { length: 50, bottom: 20, top: 20, ...b }] });

describe('each section its own hollow (#147)', () => {
  it('a solid part, its upper half hollow (wall 2): the solid half closes it below, a 2 mm wall closes it on top', () => {
    expect(V(two({}, { wall: 2 }))).toBeCloseTo(PI * 400 * 100 - PI * 18 * 18 * 48, 0);
  });
  it('… with its top end open: the hollow runs out of the end', () => {
    expect(V(two({}, { wall: 2, shut: [null, false] }))).toBeCloseTo(PI * 400 * 100 - PI * 18 * 18 * 50, 0);
  });
  it('a hollow part with one section made solid: only the other is hollow', () => {
    expect(V(two({ wall: 0 }, {}), HOLLOW)).toBeCloseTo(PI * 400 * 100 - PI * 18 * 18 * 48, 0);
  });
  it('a hollow part, a wall across where the sections meet: two closed chambers (48 + 46 mm long)', () => {
    expect(V(two({}, { shut: [true, null] }), HOLLOW)).toBeCloseTo(PI * 400 * 100 - PI * 18 * 18 * 94, 0);
    expect(V(two({}, {}), HOLLOW)).toBeCloseTo(PI * 400 * 100 - PI * 18 * 18 * 96, 0);   // as before: one chamber
  });
  it('its own wall thickness: 5 mm in the lower half, 2 in the upper (a step inside, one chamber)', () => {
    const v = V(two({ wall: 5 }, {}), HOLLOW);
    expect(v).toBeCloseTo(PI * 400 * 100 - PI * 15 * 15 * 45 - PI * 18 * 18 * 48, 0);   // its own 5 mm closes the bottom
  });
  it('a line through a section with its own wall: both halves keep it', () => {
    const r = splitAt(two({}, { wall: 3, shut: [true, false] }), 25)!;
    expect(r.shape.sections.slice(1).map((x) => [x.wall, x.shut])).toEqual([[3, [true, null]], [3, [null, false]]]);
    expect(V(r.shape)).toBeCloseTo(V(two({}, { wall: 3, shut: [true, false] })), 3);
  });
  it('a block: upper half hollow (wall 2): 40 × 40 × 100 minus 36 × 36 × 48', () => {
    const e = { w: 40, d: 40, u: 0, v: 0 };
    const s: StackedShape = { kind: 'stacked', axis: 1, sections: [{ length: 50, bottom: e, top: e }, { length: 50, bottom: e, top: e, wall: 2 }] };
    expect(V(s)).toBeCloseTo(40 * 40 * 100 - 36 * 36 * 48, 0);
    expect(cavity(s, SOLID)).toHaveLength(1);
    // open at the top, and a wall across in a hollow part
    expect(V({ ...s, sections: [s.sections[0], { ...s.sections[1], shut: [null, false] }] })).toBeCloseTo(40 * 40 * 100 - 36 * 36 * 50, 0);
    expect(cavity({ ...s, sections: [{ ...s.sections[0] }, { ...s.sections[1], wall: undefined, shut: [true, null] }] }, HOLLOW)).toHaveLength(2);
  });
  it('the inside reads as hollow only where it is (bands)', () => {
    const b = bands(two({}, { wall: 2 }), SOLID);
    expect(b.filter((x) => x.inner).every((x) => x.section === 1)).toBe(true);
  });
  it('Play: a pin dropped into the hollow, open-topped half of a cup goes in and stands on its solid bottom', () => {
    const p: Project = emptyProject();
    const add = (x: Partial<Part> & Pick<Part, 'id' | 'shape'>) => { p.nodes[x.id] = { name: x.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: SOLID, materialId: 'al-6061-t6', massOverride: null, ...x } as Part; p.children[ROOT].push(x.id); };
    // cup: solid base 20 mm, then 60 mm hollow (wall 3, Ø 40), open at the top; from y = 0 to 80
    add({ id: 'cup', anchored: true, position: [0, 40, 0], shape: { kind: 'turned', sections: [{ length: 20, bottom: 20, top: 20 }, { length: 60, bottom: 20, top: 20, wall: 3, shut: [null, false] }] } });
    add({ id: 'pin', position: [0, 110, 0], shape: { kind: 'cylinder', radius: 10, length: 40 } });
    expect(partMassProps(p, p.nodes.cup as Part, { density: 2700 } as never).volume * 1e9).toBeCloseTo(PI * 400 * 80 - PI * 17 * 17 * 60, 0);
    const sim = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: false });
    const id = [...sim.bodies.keys()].find((k) => sim.bodyState(k).pos[1] > 0.09)!;
    for (let i = 0; i < 480; i++) sim.advance(1 / 480);
    const y = sim.bodyState(id).pos[1] * 1000;
    sim.dispose();
    expect(y).toBeGreaterThan(38);           // its middle 20 mm above the base's top (20 mm): 40
    expect(y).toBeLessThan(42);
  });
});
