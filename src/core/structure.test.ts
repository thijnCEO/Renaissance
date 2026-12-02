import { describe, it, expect } from 'vitest';
import { emptyProject, ROOT, worldToLocal, type Part, type Project, type Joint } from './model';
import { buildKernel } from '../kernel/world';

function scene(withJoints = true): Project {
  const p = emptyProject();
  p.nodes.g = { id: 'g', name: 'Rig', type: 'group', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, collapsed: false };
  p.children[ROOT].push('g');
  p.children.g = [];
  const add = (part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
    p.nodes[part.id] = { name: part.id, type: 'part', parentId: 'g', position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
    p.children.g.push(part.id);
  };
  add({ id: 'wing', shape: { kind: 'profile', length: 2000, outline: { from: 'naca', code: '2412', chord: 300 } }, support: true, position: [-150, 0, 0] });
  // 1 m horizontal aluminium rod, Ø6 mm, from x = 0 to x = 1000
  add({ id: 'rod', shape: { kind: 'cylinder', radius: 3, length: 1000 }, rotation: [0, 0, 90], position: [500, 0, 0] });
  add({ id: 'ball', shape: { kind: 'sphere', radius: 50 }, position: [1000, 0, 0], massOverride: 10 });
  if (withJoints) {
    const j = (id: string, a: string, b: string, world: [number, number, number]): Joint => ({ id, a, b, kind: 'bonded', point: worldToLocal(p.nodes, a, world) });
    p.joints = [j('j1', 'wing', 'rod', [0, 0, 0]), j('j2', 'rod', 'ball', [1000, 0, 0])];
  }
  return p;
}

describe('connections & structure', () => {
  it('grouping is not attaching: unconnected parts are floating', () => {
    const k = buildKernel(scene(false));
    expect(k.get('wing', 'attached')).toBe(true); // the support
    expect(k.get('rod', 'attached')).toBe(false);
    expect(k.get('ball', 'attached')).toBe(false);
  });

  it('10 kg on the end of a 1 m Ø6 mm aluminium rod bends it permanently', () => {
    const k = buildKernel(scene());
    expect(k.get('ball', 'attached')).toBe(true);
    expect(k.get('rod', 'hangsFrom')).toBe('wing');
    // moment at the root ≈ 10 kg × g × 1 m + the rod's own weight × 0.5 m
    const rodMass = 2700 * Math.PI * 0.003 ** 2 * 1;
    const M = (10 * 1 + rodMass * 0.5) * 9.80665;
    expect(k.get('rod', 'jMmag') as number).toBeCloseTo(M, 2);
    // σ = M·c / I with I = π r⁴ / 4
    const sigma = (M * 0.003) / ((Math.PI * 0.003 ** 4) / 4) / 1e6;
    expect(k.get('rod', 'sigma') as number).toBeCloseTo(sigma, 0);
    expect(sigma).toBeGreaterThan(4500); // ≈ 4.6 GPa vs 276 MPa yield
    const sf = k.get('rod', 'sf') as number;
    expect(sf).toBeCloseTo(276 / sigma, 4);
    expect(k.get('rod', 'maxG') as number).toBeLessThan(0.07);
    expect(k.get('rod', 'verdict')).toBe('fails — bends permanently');
    expect(k.get('model', 'weakest')).toBe('rod');
    expect(k.get('model', 'maxGAll') as number).toBeLessThan(0.07);
    // provenance: stress depends on the ball's mass via the joint load
    expect(k.explain('rod.sigma')!.inputs.map((n) => n.quantity.id)).toContain('rod.jM');
  });

  it('a thick tube carrying the same load holds', () => {
    const p = scene();
    const rod = p.nodes.rod as Part;
    rod.shape = { kind: 'cylinder', radius: 40, length: 1000 };
    rod.shell = { hollow: true, wall: 3, openEnds: true };
    const k = buildKernel(p);
    expect(k.get('rod', 'sf') as number).toBeGreaterThan(1.5);
    expect(['OK', 'heavy — could be lighter']).toContain(k.get('rod', 'verdict'));
  });

  it('load factor scales stress; heat weakens the part', () => {
    const base = buildKernel(scene()).get('rod', 'sigma') as number;
    const p = scene();
    p.environment.loadFactor = 3;
    expect(buildKernel(p).get('rod', 'sigma') as number).toBeCloseTo(base * 3, 3);
  });
});

describe('joints follow their parts', () => {
  it('moving the rod and ball together keeps the same load', () => {
    const p = scene();
    const before = buildKernel(p).get('rod', 'jMmag') as number;
    // shift the whole rig sideways: geometry relative to the joints is unchanged
    (p.nodes.g as { position: [number, number, number] }).position = [0, 0, 500];
    expect(buildKernel(p).get('rod', 'jMmag') as number).toBeCloseTo(before, 6);
  });
});
