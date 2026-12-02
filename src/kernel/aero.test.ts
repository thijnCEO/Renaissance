import { describe, it, expect } from 'vitest';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { buildKernel, defaultWorld, PRESETS } from './world';

const add = (p: Project, part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[part.id] = { name: part.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
  p.children[ROOT].push(part.id);
};
/** A 300 × 300 × 1 mm sheet standing face-on to air arriving along X. */
function plate(v = 20): Project {
  const p = emptyProject();
  add(p, { id: 'plate', shape: { kind: 'box', width: 1, height: 300, depth: 300, fillet: 0 } });
  p.environment.airspeed = v;
  p.environment.angleOfAttack = 0;
  return p;
}
const drag = (p: Project) => buildKernel(p).get('model', 'drag') as number;

describe('air on every face (instant readouts)', () => {
  it('a flat plate face-on: drag grows with the square of speed', () => {
    const d10 = drag(plate(10)), d20 = drag(plate(20)), d40 = drag(plate(40));
    expect(d20 / d10).toBeGreaterThan(3.95); expect(d20 / d10).toBeLessThan(4.05);
    expect(d40 / d20).toBeGreaterThan(3.95); expect(d40 / d20).toBeLessThan(4.05);
    // ≈ q·A with C_d ≈ 1 (measured: 1.17)
    const q = 0.5 * 1.225 * 20 * 20;
    expect(d20 / (q * 0.09)).toBeGreaterThan(0.98); expect(d20 / (q * 0.09)).toBeLessThan(1.05);
  });

  it('a steel cube barely lifts: little face area for its weight', () => {
    const p = emptyProject();
    add(p, { id: 'cube', shape: { kind: 'box', width: 100, height: 100, depth: 100, fillet: 0 }, materialId: 'steel-1018' });
    p.environment.airspeed = 20; p.environment.angleOfAttack = 4;
    const k = buildKernel(p);
    expect(Math.abs(k.get('model', 'LW') as number)).toBeLessThan(0.01);
    expect(k.get('model', 'drag') as number).toBeGreaterThan(0);
  });

  it('drilling a hole through the plate removes face area, so less drag', () => {
    const solid = drag(plate());
    const p = plate();
    // a 100 mm hole straight through, along X (a cylinder's axis is Y until turned)
    add(p, { id: 'hole', shape: { kind: 'cylinder', radius: 50, length: 20 }, rotation: [0, 0, 90], cutFrom: ['plate'] });
    const holed = drag(p);
    const expected = 1 - (Math.PI * 0.05 ** 2) / 0.09;   // 8.7 % less area
    expect(holed / solid).toBeGreaterThan(expected - 0.02);
    expect(holed / solid).toBeLessThan(expected + 0.02);
  });

  it('no air, no lift; air law off, no air forces', () => {
    const p = plate();
    p.environment.world = { ...defaultWorld(), preset: 'moon', ...PRESETS.moon.settings };
    expect(buildKernel(p).tryGet('model', 'lift')).toBeUndefined();
    const q = plate();
    q.environment.world = { ...defaultWorld(), disabled: ['air-on-faces'] };
    expect(buildKernel(q).tryGet('model', 'drag')).toBeUndefined();
  });

  it('old saved switches for the removed lift laws now switch the air law', () => {
    const p = plate();
    p.environment.world = { ...defaultWorld(), disabled: ['wing-lift'] };
    expect(buildKernel(p).tryGet('model', 'drag')).toBeUndefined();
  });
});
