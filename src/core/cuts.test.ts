// Holes & cuts: removing material changes mass, centre of mass and inertia exactly as it would
// in real life, and the hole is really there (rendered mesh, collision check).
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { emptyProject, ROOT, type Part, type Project } from './model';
import { partMassProps } from './massProperties';
import { cutResult, cutsInto, isCut, massRemovedBy } from './cuts';
import { PRESET_MATERIALS } from './materials';
import { partGeometry } from '../viewport/geometry';
import { checkInterference } from '../viewport/interference';

const add = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[x.id] = { type: 'part', name: x.id, parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...x } as Part;
  p.children[ROOT].push(x.id);
};

/** 40 × 10 × 40 mm aluminium plate with a 6 mm hole drilled straight through (vertical, Y). */
const plateWithHole = (holeX = 0, holeR = 3) => {
  const p = emptyProject();
  add(p, { id: 'plate', shape: { kind: 'box', width: 40, height: 10, depth: 40, fillet: 0 } });
  add(p, { id: 'drill', shape: { kind: 'cylinder', radius: holeR, length: 14 }, position: [holeX, 0, 0], cutFrom: ['plate'] });
  return p;
};

describe('holes & cuts', () => {
  const al = PRESET_MATERIALS.find((m) => m.id === 'al-6061-t6')!;

  it('a cut is empty space: no mass of its own', () => {
    const p = plateWithHole();
    expect(isCut(p.nodes.drill)).toBe(true);
    expect(partMassProps(p, p.nodes.drill as Part, al).mass).toBe(0);
    expect(cutsInto(p, 'plate').map((c) => c.id)).toEqual(['drill']);
  });

  it('drilling a 6 mm hole through a 10 mm plate removes π·3²·10 mm³ of aluminium', () => {
    const p = plateWithHole();
    const m = partMassProps(p, p.nodes.plate as Part, al);
    const exact = (40 * 10 * 40 - Math.PI * 9 * 10) * 1e-9; // m³
    expect(Math.abs(m.volume - exact) / exact).toBeLessThan(2e-4);
    expect(Math.abs(m.mass - exact * al.density) / (exact * al.density)).toBeLessThan(2e-4);
  });

  it('an off-centre hole moves the centre of mass away from the hole, by the lever rule', () => {
    const p = plateWithHole(10);
    const m = partMassProps(p, p.nodes.plate as Part, al);
    const Vh = Math.PI * 9 * 10, V = 16000 - Vh;
    const expected = (-10 * Vh) / V / 1000; // m
    expect(m.com[0]).toBeLessThan(0);
    expect(Math.abs(m.com[0] - expected)).toBeLessThan(1e-6);
    expect(Math.abs(m.com[2])).toBeLessThan(1e-7);
  });

  it('inertia: a hole on the axis lowers the spin inertia by the removed cylinder’s ½·m·r²', () => {
    const solid = emptyProject(); add(solid, { id: 'plate', shape: { kind: 'box', width: 40, height: 10, depth: 40, fillet: 0 } });
    const Is = partMassProps(solid, solid.nodes.plate as Part, al).inertia[4];
    const Ih = partMassProps(plateWithHole(), plateWithHole().nodes.plate as Part, al).inertia[4];
    const mh = Math.PI * 9 * 10 * 1e-9 * al.density;
    const expected = Is - 0.5 * mh * 0.003 ** 2;
    expect(Math.abs(Ih - expected) / expected).toBeLessThan(1e-3);
  });

  it('the hole is really there: a ray down the hole axis passes through; next to it, it hits metal', () => {
    const p = plateWithHole();
    const g = partGeometry(p, p.nodes.plate as Part);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const ray = (x: number) => new THREE.Raycaster(new THREE.Vector3(x, 50, 0), new THREE.Vector3(0, -1, 0)).intersectObject(mesh).length;
    expect(ray(0)).toBe(0);
    expect(ray(2.5)).toBe(0);
    expect(ray(3.5)).toBeGreaterThan(0);
  });

  it('a 5 mm pin in the 6 mm hole is not a collision: there is 0.5 mm of real clearance', () => {
    const p = plateWithHole();
    add(p, { id: 'pin', shape: { kind: 'cylinder', radius: 2.5, length: 30 }, materialId: 'ss-304' });
    expect(checkInterference(p)).toEqual([]);
    // a 7 mm pin doesn't fit: it overlaps the plate
    (p.nodes.pin as Part).shape = { kind: 'cylinder', radius: 3.5, length: 30 };
    expect(checkInterference(p).map((x) => [...x].sort())).toEqual([['pin', 'plate']]);
  });

  it('a groove: a box cut 2 mm deep across the top face removes exactly its overlap', () => {
    const p = emptyProject();
    add(p, { id: 'bar', shape: { kind: 'box', width: 100, height: 10, depth: 20, fillet: 0 } });
    add(p, { id: 'groove', shape: { kind: 'box', width: 4, height: 6, depth: 30, fillet: 0 }, position: [0, 5, 0], cutFrom: ['bar'] });
    const m = partMassProps(p, p.nodes.bar as Part, al);
    expect(m.volume * 1e9).toBeCloseTo(100 * 10 * 20 - 4 * 3 * 20, 3);
  });

  it('a hollow wing (thin skin) loses only skin where it is drilled, not its empty inside', () => {
    const p = emptyProject();
    add(p, { id: 'wing', shape: { kind: 'profile', length: 400, outline: { from: 'naca', code: '0012', chord: 200 } }, shell: { hollow: true, wall: 1, openEnds: false } });
    // a 10 mm hole straight down through the wing at 30 % chord: it crosses the top and bottom skin only
    add(p, { id: 'drill', shape: { kind: 'cylinder', radius: 5, length: 60 }, position: [10, 0, 0], cutFrom: ['wing'] });
    const removed = cutResult(p, p.nodes.wing as Part)!.removed.volume * 1e9; // mm³
    const twoSkins = 2 * Math.PI * 25 * 1;                                     // ≈ 157 mm³ (skins are ~1 mm, slightly sloped)
    expect(removed).toBeGreaterThan(twoSkins * 0.95);
    expect(removed).toBeLessThan(twoSkins * 1.15);
  });

  it('a cut shows the mass it takes away: drilling Ø6 through 10 mm of aluminium removes ≈ 0.76 g', () => {
    const p = plateWithHole();
    const removed = massRemovedBy(p, 'drill', () => al.density) * 1000; // g
    expect(removed).toBeCloseTo(Math.PI * 9 * 10 * 1e-9 * al.density * 1000, 2);
  });

  it('a cut only removes material from the parts it was cut into', () => {
    const p = plateWithHole();
    add(p, { id: 'pin', shape: { kind: 'cylinder', radius: 2.5, length: 30 }, materialId: 'ss-304' });
    expect(cutResult(p, p.nodes.pin as Part)).toBeNull();
  });
});
