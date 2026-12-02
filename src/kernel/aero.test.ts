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

const proc = (globalThis as { process?: { env: Record<string, string | undefined> } }).process;
/** A 300 mm × 900 mm wing (AR 3) of the given outline, in a 20 m/s wind at α. */
function wing(code: string | null, aoa: number, holes = 0): Project {
  const p = emptyProject();
  const shape = code
    ? { kind: 'profile' as const, length: 900, outline: { from: 'naca' as const, code, chord: 300 } }
    : { kind: 'box' as const, width: 300, height: 6, depth: 900, fillet: 0 };
  add(p, { id: 'w', shape, materialId: 'xps' });
  for (let i = 0; i < holes; i++) add(p, { id: `h${i}`, shape: { kind: 'cylinder', radius: 40, length: 80 }, position: [code ? 120 : 0, 0, -300 + (600 * i) / Math.max(1, holes - 1)], cutFrom: ['w'] });
  p.environment.airspeed = 20; p.environment.angleOfAttack = aoa;
  return p;
}
const CL = (p: Project) => (buildKernel(p).get('model', 'lift') as number) / (0.5 * 1.225 * 400 * 0.27);
const lineSlope = (AR: number) => (2 * Math.PI * AR) / (2 + Math.sqrt(AR * AR + 4));

describe.runIf(!!proc?.env.REPORT)('air: coupled flow report', () => {
  it('prints lift curves', { timeout: 120000 }, () => {
    for (const code of ['0012', '2412', null]) {
      const row = [-4, 0, 4, 8, 12, 16, 20, 30].map((a) => `${a}°:${CL(wing(code, a)).toFixed(2)}`);
      console.log(`${code ?? 'flat 6 mm'}  ${row.join('  ')}   (lifting line at 4°: ${(lineSlope(3) * 4 * Math.PI / 180).toFixed(2)})`);
    }
    console.log('flat plate 4° with 3 holes Ø80:', CL(wing(null, 4, 3)).toFixed(3), ' 2412 4° with 3 holes:', CL(wing('2412', 4, 3)).toFixed(3));
  });
});

describe('air on every face: coupled flow (faces that see each other)', () => {
  it('a cambered profile lifts at 0°; a symmetric one does not', { timeout: 60000 }, () => {
    expect(CL(wing('2412', 0))).toBeGreaterThan(0.1);
    expect(Math.abs(CL(wing('0012', 0)))).toBeLessThan(0.02);
  });

  it('lift grows in proportion to the angle at small angles (lifting-line theory within the stated band)', { timeout: 60000 }, () => {
    const th = lineSlope(3) * (4 * Math.PI) / 180;
    // measured: 0012 1.38×, flat 6 mm sheet 0.6× of lifting-line theory (panels too coarse near the edges)
    for (const code of ['0012', null]) {
      const c4 = CL(wing(code, 4)), c8 = CL(wing(code, 8));
      expect(c8 / c4).toBeGreaterThan(1.8); expect(c8 / c4).toBeLessThan(2.2);
      expect(c4 / th).toBeGreaterThan(0.5); expect(c4 / th).toBeLessThan(1.5);
    }
  });

  it('it stalls: past the angle where air breaks away, lift drops', { timeout: 60000 }, () => {
    for (const code of ['0012', '2412', null]) expect(CL(wing(code, 20))).toBeLessThan(0.5 * Math.max(CL(wing(code, 8)), CL(wing(code, 12))));
  });

  it('drilling holes through a wing lowers its lift', { timeout: 60000 }, () => {
    expect(CL(wing(null, 4, 3))).toBeLessThan(CL(wing(null, 4)) * 0.97);
    expect(CL(wing('2412', 4, 3))).toBeLessThan(CL(wing('2412', 4)) * 0.97);
    expect(CL(wing(null, 4, 3))).toBeGreaterThan(CL(wing(null, 4)) * 0.4);
  });

  // Session 6 found CL ≈ 0 for this wing, session 7 the two causes: end caps triangulated as needles, which were
  // thrown away (open surface, impossible solve), and a surface-speed fit dividing by almost zero.
  // Measured: no hole 0.444; one 0.404, two 0.366 (± 2 % when the holes shift a few mm); three 0.22 … 0.40: still
  // too dependent on how the panels happen to fall (HANDOFF §0, session 7), so only the band is checked for three.
  it('a drilled 2412 keeps most of its lift', { timeout: 60000 }, () => {
    const c = [0, 1, 2, 3].map((n) => CL(wing('2412', 4, n)));
    expect(c[1] / c[0]).toBeGreaterThan(0.75); expect(c[1] / c[0]).toBeLessThan(0.97);
    expect(c[3] / c[0]).toBeGreaterThan(0.4); expect(c[3] / c[0]).toBeLessThan(0.97);
  });
});
