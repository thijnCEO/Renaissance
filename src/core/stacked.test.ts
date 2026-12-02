import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../app/store';
import { massOf } from '../app/derived';
import { emptyProject, type Part } from './model';
import { shapeProps, shapeExtents, type Shape, type Shell } from './shapes';
import { asSectioned, joinSections, simplestShape, splitSections } from './sections';
import type { StackedShape, StackEnd } from './stacked';
import { meshGeomProps, shapeSolid } from './cuts';
import { buildSimScene } from '../sim/simScene';
import { setSections } from '../ui/Sections';

const st = () => useStore.getState(), part = (id: string) => st().project.nodes[id] as Part;
const solid: Shell = { hollow: false, wall: 2, openEnds: false }, hollow: Shell = { hollow: true, wall: 3, openEnds: false };
const E = (w: number, d: number, u = 0, v = 0): StackEnd => ({ w, d, u, v });
/** a stepped, tapering, leaning block: wide foot, tapered middle, a head that sticks out on one side only */
const odd = (axis: 0 | 1 | 2): StackedShape => ({ kind: 'stacked', axis, sections: [{ length: 15, bottom: E(80, 60), top: E(80, 60) }, { length: 40, bottom: E(40, 30, -5, 2), top: E(24, 20, 5, 2) }, { length: 20, bottom: E(50, 26, 20, 0), top: E(50, 10, 20, 0) }] });
const mesh = (s: Shape, shell: Shell) => { const m = shapeSolid(s, shell); expect(m.status()).toBe('NoError'); const g = m.getMesh(); return { ...meshGeomProps(g.vertProperties, g.numProp, g.triVerts), genus: m.genus() }; };
const pieces = (s: Shape, shell: Shell) => { st().loadProject(emptyProject()); st().addPart('box', { parentId: null, shape: s, shell }); return buildSimScene(st().project).bodies[0].colliders.length; };

describe('square parts made of sections (owner #102)', () => {
  beforeEach(() => st().loadProject(emptyProject()));
  it('mass, balance point and second moments equal those of the drawn solid, on every axis, solid and hollow', () => {
    for (const axis of [0, 1, 2] as const) for (const shell of [solid, hollow]) {
      const s = odd(axis), m = mesh(s, shell), p = shapeProps(s, shell);
      expect(m.volume).toBeGreaterThan(0);
      expect(p.volume / m.volume).toBeCloseTo(1, 5); p.centroid.forEach((v, i) => expect(v).toBeCloseTo(m.centroid[i], 6)); p.second.forEach((v, i) => expect(v / (m.volume * 1e-4)).toBeCloseTo(m.second[i] / (m.volume * 1e-4), 3));
      expect(m.genus).toBe(shell.hollow ? -1 : 0);
    }
    const V = 80 * 60 * 15 + (40 / 6) * (40 * 30 + 4 * 32 * 25 + 24 * 20) + (20 / 6) * (50 * 26 + 4 * 50 * 18 + 50 * 10);       // prismatoid formula
    expect(shapeProps(odd(1)).volume * 1e9).toBeCloseTo(V, 3);
    expect(shapeExtents(odd(1))).toEqual([85, 75, 60]);
  });
  it('a line through a box changes nothing; on any axis; taking it out gives the box back', () => {
    const box: Shape = { kind: 'box', width: 100, height: 40, depth: 60, fillet: 0 };
    for (const axis of [0, 1, 2] as const) for (const shell of [solid, hollow]) {
      const r = splitSections(asSectioned(box, axis)!, 7)!, a = shapeProps(box, shell), b = shapeProps(r.shape, shell);
      expect(b.volume).toBeCloseTo(a.volume, 12); b.second.forEach((v, i) => expect(v).toBeCloseTo(a.second[i], 12));
      expect(simplestShape(joinSections(r.shape, 1))).toEqual(box); expect(mesh(r.shape, shell).volume).toBeCloseTo(a.volume, 9);
    }
  });
  it('wedges and points are closed solids with the right volume', () => {
    const wedge: Shape = { kind: 'stacked', axis: 1, sections: [{ length: 30, bottom: E(40, 20), top: E(40, 0) }] }, point: Shape = { kind: 'stacked', axis: 1, sections: [{ length: 30, bottom: E(40, 20), top: E(0, 0) }] };
    expect(mesh(wedge, solid).volume * 1e9).toBeCloseTo(12000, 1); expect(mesh(point, solid).volume * 1e9).toBeCloseTo(8000, 1);
    expect(shapeProps(wedge).volume * 1e9).toBeCloseTo(12000, 3); expect(shapeProps(point).volume * 1e9).toBeCloseTo(8000, 3);
  });
  it('collides as its own shape: one convex piece per section, walls round a hollow', () => {
    expect(pieces(odd(1), solid)).toBe(3); expect(pieces(odd(1), hollow)).toBeGreaterThan(10);
  });
  it('a foot under a box: the rest stays where it is; sawn off, nothing is lost', () => {
    const id = st().addPart('box', { parentId: null, shape: { kind: 'box', width: 30, height: 100, depth: 30, fillet: 0 }, position: [5, 50, 0], rotation: [0, 30, 0] });
    const s = splitSections(asSectioned(part(id).shape)!, -40)!.shape as StackedShape;
    st().commit((p) => setSections(p, id, { ...s, sections: [{ length: 20, bottom: E(90, 90), top: E(90, 90) }, s.sections[1]] }, 'top'));
    expect(part(id).position[1]).toBeCloseTo(45, 4);                            // top still at 100, bottom now at −10
    const m = massOf(st().project).total, b = st().sawOff(id, -55 + 20)!, n = massOf(st().project).total;
    expect(n.mass).toBeCloseTo(m.mass, 9); n.com.forEach((v, i) => expect(v).toBeCloseTo(m.com[i], 6));
    expect(part(id).shape).toEqual({ kind: 'box', width: 90, height: 20, depth: 90, fillet: 0 }); expect(part(b).shape).toEqual({ kind: 'box', width: 30, height: 90, depth: 30, fillet: 0 });
  });
});
