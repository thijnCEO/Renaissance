import { describe, it, expect } from 'vitest';
import { applyOperations, PlanSchema, type Operation } from './operations';
import { emptyProject, ROOT } from '../core/model';
import { eulerFromMatrix } from '../app/store';
import { rotationFromEulerDeg } from '../core/math';
import { computeAllParts, totalMassProps } from '../core/massProperties';
import { PRESET_MATERIALS } from '../core/materials';

const blank: Omit<Operation, 'op' | 'ref'> = {
  name: null, parent: null, shape: null, dims: null, hollow: null, wall: null, openEnds: null,
  materialId: null, massGrams: null, position: null, rotation: null,
};
const valid = (id: string) => PRESET_MATERIALS.some((m) => m.id === id);

describe('AI operations', () => {
  it('builds a grouped assembly using refs, then edits and deletes', () => {
    const p = emptyProject();
    const r = applyOperations(p, [
      { ...blank, op: 'add_group', ref: 'fus', name: 'Fuselage' },
      { ...blank, op: 'add_part', ref: 'tube', parent: 'fus', shape: 'cylinder', dims: { ...nullDims(), radius: 30, length: 600 }, hollow: true, wall: 1.5, openEnds: true, materialId: 'cfrp-qi', rotation: { x: 0, y: 0, z: 90 } },
      { ...blank, op: 'add_part', ref: 'bat', parent: 'fus', shape: 'box', dims: { ...nullDims(), width: 100, height: 35, depth: 35 }, massGrams: 350, materialId: 'not-a-material' },
    ], valid);
    expect(r.applied).toBe(3);
    expect(r.skipped).toHaveLength(1); // unknown material → fallback
    const group = Object.values(p.nodes).find((n) => n.type === 'group')!;
    expect(p.children[group.id]).toHaveLength(2);
    expect(p.children[ROOT]).toEqual([group.id]);
    const tube = Object.values(p.nodes).find((n) => n.name === 'tube')!;
    expect(tube.type === 'part' && tube.shape.kind === 'cylinder' && tube.shape.radius).toBe(30);

    applyOperations(p, [{ ...blank, op: 'update', ref: tube.id, materialId: 'al-6061-t6', dims: { ...nullDims(), length: 800 } }], valid);
    const t2 = p.nodes[tube.id];
    expect(t2.type === 'part' && t2.materialId).toBe('al-6061-t6');
    expect(t2.type === 'part' && t2.shape.kind === 'cylinder' && t2.shape.length).toBe(800);

    applyOperations(p, [{ ...blank, op: 'delete', ref: group.id }], valid);
    expect(Object.keys(p.nodes)).toHaveLength(0);
  });

  it('skips operations that target missing nodes instead of throwing', () => {
    const p = emptyProject();
    const r = applyOperations(p, [{ ...blank, op: 'update', ref: 'nope', name: 'x' }], valid);
    expect(r.applied).toBe(0);
    expect(r.skipped).toHaveLength(1);
  });

  it('schema accepts a well-formed plan', () => {
    expect(PlanSchema.safeParse({ reply: 'ok', operations: [{ ...blank, op: 'delete', ref: 'a' }] }).success).toBe(true);
  });
});

describe('rotation round-trip', () => {
  it('eulerFromMatrix inverts rotationFromEulerDeg', () => {
    for (const e of [[10, 20, 30], [-45, 80, 170], [0, 0, 90], [120, -30, 5]] as [number, number, number][]) {
      const back = eulerFromMatrix(rotationFromEulerDeg(e));
      const R1 = rotationFromEulerDeg(e), R2 = rotationFromEulerDeg(back);
      R1.forEach((v, i) => expect(v).toBeCloseTo(R2[i], 6));
    }
  });
});

describe('centre of mass of an AI-built model', () => {
  it('a heavy ballast placed by the assistant dominates the centre of mass', () => {
    const p = emptyProject();
    applyOperations(p, [
      { ...blank, op: 'add_part', ref: 'w', shape: 'profile', dims: { ...nullDims(), chord: 200, length: 1000, naca: '0012' }, materialId: 'eps' },
      // a heavy point mass placed exactly at the leading edge + 30 % chord
      { ...blank, op: 'add_part', ref: 'ballast', shape: 'sphere', dims: { ...nullDims(), radius: 5 }, massGrams: 100000, position: { x: -50 + 60, y: 0, z: 0 } },
    ], valid);
    const parts = computeAllParts(p, (id) => PRESET_MATERIALS.find((m) => m.id === id));
    const x = totalMassProps(p, parts).com[0] * 1000;
    expect(x).toBeGreaterThan(9.9);   // ballast at x = 10 mm, 100 kg against a few grams of foam
    expect(x).toBeLessThan(10.1);
  });
});

function nullDims() {
  return { width: null, height: null, depth: null, fillet: null, radius: null, length: null, radiusBottom: null, radiusTop: null, tube: null, sides: null, chord: null, naca: null, outline: null };
}
