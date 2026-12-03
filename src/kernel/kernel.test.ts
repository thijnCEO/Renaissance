import { describe, it, expect } from 'vitest';
import { buildKernel, defaultWorld, PRESETS } from './world';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { computeAllParts, totalMassProps } from '../core/massProperties';
import { PRESET_MATERIALS } from '../core/materials';
import { atmosphere } from '../core/atmosphere';

function demo(): Project {
  const p = emptyProject();
  const add = (part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
    p.nodes[part.id] = { name: part.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
    p.children[ROOT].push(part.id);
  };
  add({ id: 'tube', shape: { kind: 'cylinder', radius: 25, length: 500 }, shell: { hollow: true, wall: 2, openEnds: true }, rotation: [0, 0, 90] });
  add({ id: 'bat', shape: { kind: 'box', width: 80, height: 30, depth: 30, fillet: 0 }, position: [150, 0, 0], massOverride: 0.35 });
  add({ id: 'ring', shape: { kind: 'torus', radius: 40, tube: 5 }, position: [-200, 0, 0], materialId: 'pla' });
  return p;
}
const lookup = (id: string) => PRESET_MATERIALS.find((m) => m.id === id);

describe('kernel', () => {
  it('reproduces the physics core: mass, centre of mass, inertia', () => {
    const p = demo();
    const k = buildKernel(p);
    const ref = totalMassProps(p, computeAllParts(p, lookup));
    expect(k.get('model', 'M')).toBeCloseTo(ref.mass, 12);
    (k.get('model', 'cg') as number[]).forEach((v, i) => expect(v).toBeCloseTo(ref.com[i], 12));
    (k.get('model', 'I') as number[]).forEach((v, i) => expect(v).toBeCloseTo(ref.inertia[i], 12));
  });

  it('reproduces the ISA atmosphere', () => {
    const p = demo();
    p.environment.altitude = 10000;
    const k = buildKernel(p);
    expect(k.get('world', 'rho')).toBeCloseTo(atmosphere(10000).density, 10);
    expect(k.get('world', 'g')).toBeCloseTo(atmosphere(10000).gravity, 4);
  });

  it('records provenance automatically', () => {
    const k = buildKernel(demo());
    k.get('tube', 'W');
    const w = k.quantity('tube', 'W')!;
    expect(w.law).toBe('weight');
    expect(w.inputs).toEqual(['tube.m', 'world.g']);
    const tree = k.explain('tube.W')!;
    expect(tree.inputs.map((n) => n.law?.id)).toEqual(['mass-density', 'gravity-inverse-square']);
    // datasheet mass short-circuits density × volume
    expect(k.quantity('bat', 'm')!.law).toBe('known-mass');
  });

  it('switching a law off falls back to a simpler one', () => {
    const p = demo();
    p.environment.altitude = 100000 / 10;
    p.environment.world = { ...defaultWorld(), disabled: ['gravity-inverse-square'] };
    const k = buildKernel(p);
    expect(k.get('world', 'g')).toBe(9.80665);
    expect(k.quantity('world', 'g')!.law).toBe('gravity-uniform');
  });

  it('thermal expansion: aluminium grows with heat, mass is conserved', () => {
    const p = demo();
    p.environment.world = { ...defaultWorld(), preset: 'lab', ...PRESETS.lab.settings, labT: 120 };
    const k = buildKernel(p);
    const s = k.get('tube', 'scale') as number;
    expect(s).toBeCloseTo(1 + 23.6e-6 * 100, 9);
    expect(k.get('tube', 'm')).toBeCloseTo(buildKernel(demo()).get('tube', 'm') as number, 12);
    expect((k.get('tube', 'rho') as number)).toBeLessThan(2700);
  });

  it('material state follows temperature: PLA softens in a hot chamber', () => {
    const p = demo();
    p.environment.world = { ...defaultWorld(), preset: 'lab', ...PRESETS.lab.settings, labT: 70 };
    const k = buildKernel(p);
    expect(k.get('ring', 'state')).toBe('softening');
    expect(k.get('ring', 'k') as number).toBeLessThan(0.2);
    expect(k.get('tube', 'state')).toBe('solid');
  });

  it('Moon: no air, one-sixth gravity, same mass', () => {
    const p = demo();
    p.environment.world = { ...defaultWorld(), preset: 'moon', ...PRESETS.moon.settings };
    const k = buildKernel(p);
    expect(k.get('world', 'rho')).toBe(0);
    expect(k.tryGet('world', 'mach')).toBeUndefined(); // no sound without air
    expect(k.get('world', 'g')).toBeCloseTo(1.62, 2);
    expect(k.get('model', 'M')).toBeCloseTo(buildKernel(demo()).get('model', 'M') as number, 12);
  });

  it('Mars surface air matches the NASA Glenn model', () => {
    const p = demo();
    p.environment.world = { ...defaultWorld(), preset: 'mars', ...PRESETS.mars.settings };
    const k = buildKernel(p);
    expect(k.get('world', 'p')).toBeCloseTo(699, 6);
    expect(k.get('world', 'rho')).toBeCloseTo(0.699 / (0.1921 * (-31 + 273.1)), 2);
  });
});

describe('space', () => {
  it('above the Kármán line: real gravity, almost no air, no Mach number', () => {
    const p = demo();
    p.environment.altitude = 400_000;
    const k = buildKernel(p);
    expect(k.get('world', 'g') as number).toBeCloseTo(8.69, 1); // ~89 % of surface gravity at ISS height
    expect(k.get('world', 'rho') as number).toBeCloseTo(2.803e-12, 14);
    expect(k.tryGet('world', 'mach')).toBeUndefined();
    expect(k.get('world', 'vOrbit') as number).toBeGreaterThan(7600);
    expect(k.get('world', 'vOrbit') as number).toBeLessThan(7720);
    expect(k.get('world', 'period') as number).toBeCloseTo(92.4, 0); // ISS ≈ 92–93 min
  });
  it('1000 km: density ~3.6e-15, gravity ~7.3', () => {
    const p = demo();
    p.environment.altitude = 1_000_000;
    const k = buildKernel(p);
    expect(k.get('world', 'rho') as number).toBeCloseTo(3.561e-15, 17);
    expect(k.get('world', 'g') as number).toBeCloseTo(7.33, 1);
  });
});

describe('Inspector mass counts holes and cuts (orchestrator #150)', () => {
  it('a 40 × 10 × 40 mm aluminium plate with a 6 mm hole drilled through weighs π·3²·10 mm³ less, in the kernel too', () => {
    const p = emptyProject();
    const add = (part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
      p.nodes[part.id] = { name: part.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
      p.children[ROOT].push(part.id);
    };
    add({ id: 'plate', shape: { kind: 'box', width: 40, height: 10, depth: 40, fillet: 0 } });
    add({ id: 'drill', shape: { kind: 'cylinder', radius: 3, length: 14 }, cutFrom: ['plate'] });
    const k = buildKernel(p);
    const al = lookup('al-6061-t6')!;
    const exact = (40 * 10 * 40 - Math.PI * 9 * 10) * 1e-9 * al.density; // kg
    expect(Math.abs((k.get('plate', 'm') as number) - exact) / exact).toBeLessThan(2e-4);
    const ref = totalMassProps(p, computeAllParts(p, lookup));
    expect(k.get('model', 'M')).toBeCloseTo(ref.mass, 12);
    expect(ref.mass).toBeCloseTo(exact, 5);
  });
});
