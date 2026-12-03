import { describe, it, expect } from 'vitest';
import { emptyProject, ROOT, type Part, type Project } from './model';
import { partMassProps } from './massProperties';
import { cutPieces, cutResult } from './cuts';
import { addLine, angleOf, lineNow, newSet, removeLine, sectionNow, turnSet, withAngle, type SliceSet } from './sectionsAny';

const add = (p: Project, part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[part.id] = { name: part.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
  p.children[ROOT].push(part.id);
  return p.nodes[part.id] as Part;
};
const AL = { density: 2700 } as never;
// a wheel: Ø 80, 20 thick, lying in the XZ plane (its axis is the part's Y); the drawn mesh has 72 sides
const R = 40, T = 20, POLY = (72 / 2) * Math.sin((2 * Math.PI) / 72) * R * R, V = POLY * T, C = (4 * R) / (3 * Math.PI);
const wheel = (slices?: SliceSet[]) => { const p = emptyProject(); return { p, part: add(p, { id: 'w', shape: { kind: 'cylinder', radius: R, length: T }, slices }) }; };
// seen face-on (looking down its axis, −Y), a line across the face running along Z: it cuts square to X
const faceOn = (sections: SliceSet['sections'], at = 0) => ({ ...newSet('s', [1, 0, 0], [0, 0, 1], at), sections });
const vol = (p: Project, part: Part) => partMassProps(p, part, AL).volume * 1e9;
const com = (p: Project, part: Part) => partMassProps(p, part, AL).com.map((x) => x * 1e3);

describe('section lines in any direction (owner #113, #142)', () => {
  it('a line alone is only a mark: the wheel is unchanged (no solid is rebuilt)', () => {
    const { p, part } = wheel([faceOn([{}, {}])]);
    expect(cutResult(p, part)).toBeNull();
    expect(vol(p, part)).toBeCloseTo(Math.PI * R * R * T, -1);
  });

  it('face-on, a line across the middle: take one half away and a half-wheel is left (half the volume, balance point 4r/3π off the middle)', () => {
    const { p, part } = wheel([faceOn([{}, { along: 0 }])]);
    expect(vol(p, part) / (V / 2)).toBeCloseTo(1, 3);
    const c = com(p, part);
    expect(c[0]).toBeCloseTo(-C, 1);                                // −16.98 mm
    expect(Math.abs(c[1]) + Math.abs(c[2])).toBeLessThan(1e-6);
  });

  it('turned 45°, the same line still halves it; the balance point moves along the new direction', () => {
    const s = turnSet(faceOn([{}, { along: 0 }]), 45);
    const { p, part } = wheel([s]);
    expect(vol(p, part) / (V / 2)).toBeCloseTo(1, 3);
    const c = com(p, part);
    // the half left is on the −dir side; dir is X turned 45° toward Z
    expect(c[0]).toBeCloseTo((-C) / Math.SQRT2, 1);
    expect(c[2]).toBeCloseTo((-C) / Math.SQRT2, 1);
  });

  it('one half 1.5× as long: a half-ellipse on a half-circle (volume ×1.25, balance point moves to +0.5 · 4r/3π)', () => {
    const { p, part } = wheel([faceOn([{}, { along: 1.5 }])]);
    expect(vol(p, part) / V).toBeCloseTo(1.25, 3);
    expect(com(p, part)[0]).toBeCloseTo(0.5 * C, 1);
    const bb = partGeometryBox(p, part);
    expect(bb.max[0]).toBeCloseTo(1.5 * R, 2);
    expect(bb.min[0]).toBeCloseTo(-R, 2);
  });

  it('one half twice as wide along the line: its volume doubles, a step where the halves meet', () => {
    const { p, part } = wheel([faceOn([{}, { u: 2 }])]);
    expect(vol(p, part) / V).toBeCloseTo(1.5, 3);
    expect(partGeometryBox(p, part).max[2]).toBeCloseTo(2 * R, 2);
  });

  it('one half twice as thick (the other way across): a step in thickness', () => {
    const { p, part } = wheel([faceOn([{}, { v: 2 }])]);
    expect(vol(p, part) / V).toBeCloseTo(1.5, 3);
    expect(partGeometryBox(p, part).max[1]).toBeCloseTo(T, 2);
  });

  it('a ball with a slanted line 20 mm off its middle: the cap alone is π h² (3r − h) / 3, and cap + rest = the ball', () => {
    const p = emptyProject();
    const set = (sections: SliceSet['sections']) => [{ ...newSet('s', [0, 0.6, 0.8], [1, 0, 0], 20), sections }];
    const ball = add(p, { id: 'b', shape: { kind: 'sphere', radius: 40 } }), whole = vol(p, ball);
    const cap = vol(p, { ...ball, slices: set([{ along: 0 }, {}]) }), rest = vol(p, { ...ball, slices: set([{}, { along: 0 }]) });
    expect(cap / ((Math.PI * 20 * 20 * (3 * 40 - 20)) / 3)).toBeCloseTo(1, 1);
    expect((cap + rest) / whole).toBeCloseTo(1, 2);
  });

  it('the middle section taken away: the rest closes up (a shorter bar)', () => {
    const p = emptyProject();
    const bar = add(p, { id: 'bar', shape: { kind: 'box', width: 100, height: 10, depth: 10, fillet: 0 }, slices: [{ ...newSet('s', [1, 0, 0], [0, 1, 0], -10), sections: [{}, { along: 0 }, {}] }] });
    bar.slices![0].at.push(10);
    expect(vol(p, bar)).toBeCloseTo(80 * 100, 0);
    const bb = partGeometryBox(p, bar);
    expect(bb.max[0] - bb.min[0]).toBeCloseTo(80, 3);
    expect(bb.min[0]).toBeCloseTo(-50, 3);                           // the −X end stays, the +X end comes back 20
  });

  it('Play colliders follow the sections: with one half gone, no collider piece reaches past the line', () => {
    const { p, part } = wheel([faceOn([{}, { along: 0 }])]);
    const hulls = [Array.from({ length: 72 }, (_, i) => { const a = (2 * Math.PI * i) / 72; return [[Math.sin(a) * R, -T / 2, Math.cos(a) * R], [Math.sin(a) * R, T / 2, Math.cos(a) * R]]; }).flat()];
    const pieces = cutPieces(p, part, hulls)!;
    expect(pieces.length).toBeGreaterThan(0);
    expect(Math.max(...pieces.flat().map((q) => q[0]))).toBeLessThan(1e-3);
    expect(Math.min(...pieces.flat().map((q) => q[0]))).toBeCloseTo(-R, 2);
  });

  it('lines: put one in a stretched section, take one out; where they are now', () => {
    let s = faceOn([{}, { along: 2 }]);
    expect(lineNow(s, 0)).toBe(0);
    const r = addLine(s, 20)!;                                       // 20 mm into the stretched half = 10 mm as it was
    expect(r.set.at).toEqual([0, 10]);
    expect(r.set.sections[1]).toEqual({ along: 2 });
    expect(lineNow(r.set, 1)).toBeCloseTo(20, 9);
    expect(sectionNow(r.set, 30)).toBe(2);
    s = removeLine(r.set, 1, -R, R);
    expect(s.at).toEqual([0]);
    expect(s.sections[1].along).toBeCloseTo(2, 9);
    expect(addLine(r.set, 20.1)).toBeNull();                          // on a line already
  });

  it('its angle reads from the part axis that lies in the view, and can be typed', () => {
    const s = faceOn([{}, {}]);
    expect(angleOf(s)).toEqual({ axis: 0, deg: 90 });                  // the line runs along Z: 90° from X
    const t = withAngle(s, 30);
    expect(angleOf(t).deg).toBeCloseTo(30, 6);
    expect(Math.hypot(...t.dir)).toBeCloseTo(1, 5);
  });
});

function partGeometryBox(p: Project, part: Part) {
  return cutResult(p, part)!.solid.boundingBox() as { min: number[]; max: number[] };
}
