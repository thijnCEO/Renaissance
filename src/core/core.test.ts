import { describe, it, expect } from 'vitest';
import { shapeProps, roundedBoxProps, prismProps, nacaPolygon } from './shapes';
import { emptyProject, ROOT, type Part, type Project, type Group } from './model';
import { computeAllParts, totalMassProps, nodeMassProps, principalMoments } from './massProperties';
import { PRESET_MATERIALS } from './materials';
import { atmosphere } from './atmosphere';
import type { Shape, Shell } from './shapes';
import type { Vec3 } from './math';

const close = (a: number, b: number, rel = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(Math.abs(b) * rel + 1e-15);
const solid: Shell = { hollow: false, wall: 0, openEnds: false };
const lookup = (id: string) => PRESET_MATERIALS.find((m) => m.id === id);

function addPart(p: Project, id: string, shape: Shape, opts: Partial<Part> = {}): Part {
  const part: Part = {
    id, name: id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true,
    shape, shell: solid, materialId: 'al-6061-t6', massOverride: null, ...opts,
  };
  p.nodes[id] = part;
  const parent = part.parentId ?? ROOT;
  (p.children[parent] ??= []).push(id);
  return part;
}

describe('shape geometry', () => {
  it('rectangular box matches closed form', () => {
    const g = shapeProps({ kind: 'box', width: 100, height: 50, depth: 80, fillet: 0 });
    close(g.volume, 0.1 * 0.05 * 0.08);
    close(g.second[0], (g.volume * 0.1 ** 2) / 12);
    close(g.second[4], (g.volume * 0.05 ** 2) / 12);
  });

  it('fully rounded cube becomes a sphere', () => {
    const r = 0.03;
    const g = roundedBoxProps(2 * r, 2 * r, 2 * r, r);
    close(g.volume, (4 / 3) * Math.PI * r ** 3);
    close(g.second[0], (4 * Math.PI * r ** 5) / 15);
  });

  it('rounded box with r = half width/height is a capsule (stadium prism ends rounded)', () => {
    const r = 0.02, c = 0.2;
    const g = roundedBoxProps(2 * r, 2 * r, c, r);
    close(g.volume, Math.PI * r * r * (c - 2 * r) + (4 / 3) * Math.PI * r ** 3);
  });

  it('cylinder volume and second moments', () => {
    const g = shapeProps({ kind: 'cylinder', radius: 25, length: 200 });
    const R = 0.025, h = 0.2, V = Math.PI * R * R * h;
    close(g.volume, V);
    close(g.second[0], (V * R * R) / 4);
    close(g.second[4], (V * h * h) / 12);
  });

  it('cone centroid sits a quarter of the height above the base', () => {
    const g = shapeProps({ kind: 'cone', radiusBottom: 40, radiusTop: 0, length: 120 });
    close(g.volume, (Math.PI * 0.04 ** 2 * 0.12) / 3);
    close(g.centroid[1], -0.12 / 2 + 0.12 / 4);
  });

  it('rectangle prism equals box', () => {
    const g = prismProps([[-0.05, -0.02], [0.05, -0.02], [0.05, 0.02], [-0.05, 0.02]], 0.3);
    close(g.volume, 0.1 * 0.04 * 0.3);
    close(g.second[0], (g.volume * 0.1 ** 2) / 12);
    close(g.second[8], (g.volume * 0.3 ** 2) / 12);
  });

  it('NACA 0012 section area ≈ 0.0822 c²', () => {
    const poly = nacaPolygon('0012', 200);
    const g = prismProps(poly, 1);
    expect(g.volume).toBeGreaterThan(0.0815);
    expect(g.volume).toBeLessThan(0.0828);
    expect(Math.abs(g.centroid[1])).toBeLessThan(1e-9); // symmetric section
  });

  it('cambered NACA 2412 centroid is above the chord line', () => {
    const g = prismProps(nacaPolygon('2412'), 1);
    expect(g.centroid[1]).toBeGreaterThan(0);
  });
});

describe('mass properties', () => {
  it('solid aluminium cylinder: m, Iaxis = mR²/2, Itrans = m(3R²+h²)/12', () => {
    const p = emptyProject();
    addPart(p, 'c', { kind: 'cylinder', radius: 25, length: 200 });
    const parts = computeAllParts(p, lookup);
    const mp = totalMassProps(p, parts);
    const R = 0.025, h = 0.2, m = 2700 * Math.PI * R * R * h;
    close(mp.mass, m);
    close(mp.inertia[4], (m * R * R) / 2); // axis is Y
    close(mp.inertia[0], (m * (3 * R * R + h * h)) / 12);
  });

  it('open tube: Iaxis = m(Ro² + Ri²)/2', () => {
    const p = emptyProject();
    addPart(p, 't', { kind: 'cylinder', radius: 25, length: 500 }, { shell: { hollow: true, wall: 2, openEnds: true } });
    const mp = totalMassProps(p, computeAllParts(p, lookup));
    const Ro = 0.025, Ri = 0.023, h = 0.5;
    const m = 2700 * Math.PI * (Ro * Ro - Ri * Ri) * h;
    close(mp.mass, m);
    close(mp.inertia[4], (m * (Ro * Ro + Ri * Ri)) / 2);
  });

  it('rotating a cylinder 90° about Z moves its axis to X', () => {
    const p = emptyProject();
    addPart(p, 'c', { kind: 'cylinder', radius: 25, length: 200 }, { rotation: [0, 0, 90] });
    const mp = totalMassProps(p, computeAllParts(p, lookup));
    close(mp.inertia[0], (mp.mass * 0.025 ** 2) / 2, 1e-9);
  });

  it('mass override keeps geometry but sets mass', () => {
    const p = emptyProject();
    addPart(p, 'bat', { kind: 'box', width: 70, height: 35, depth: 30, fillet: 0 }, { massOverride: 0.45 });
    close(totalMassProps(p, computeAllParts(p, lookup)).mass, 0.45);
  });

  it('battery inside a tube shifts the centre of mass (parallel axis)', () => {
    const p = emptyProject();
    const g: Group = { id: 'g', name: 'Fuselage', type: 'group', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, collapsed: false };
    p.nodes.g = g; p.children[ROOT].push('g');
    addPart(p, 'tube', { kind: 'cylinder', radius: 40, length: 800 }, { parentId: 'g', rotation: [0, 0, 90], shell: { hollow: true, wall: 1.5, openEnds: false }, materialId: 'cfrp-qi' });
    addPart(p, 'bat', { kind: 'box', width: 100, height: 40, depth: 40, fillet: 0 }, { parentId: 'g', position: [250, 0, 0], massOverride: 0.6 });
    const parts = computeAllParts(p, lookup);
    const mp = nodeMassProps(p, 'g', parts);
    const mt = parts.tube.mass, mb = 0.6;
    close(mp.com[0], (mb * 0.25) / (mt + mb), 1e-9);
    // Iyy about COM = sum of each own Iyy + m d²
    const dT = mp.com[0], dB = 0.25 - mp.com[0];
    close(mp.inertia[4], parts.tube.inertia[4] + parts.bat.inertia[4] + mt * dT * dT + mb * dB * dB, 1e-9);
  });

  it('group transforms propagate to children', () => {
    const p = emptyProject();
    p.nodes.g = { id: 'g', name: 'G', type: 'group', parentId: null, position: [1000, 0, 0], rotation: [0, 90, 0], visible: true, collapsed: false };
    p.children[ROOT].push('g');
    addPart(p, 's', { kind: 'sphere', radius: 10 }, { parentId: 'g', position: [100, 0, 0] });
    const mp = totalMassProps(p, computeAllParts(p, lookup));
    // rotating +X by 90° about Y points it to -Z
    close(mp.com[0], 1.0, 1e-9);
    close(mp.com[2], -0.1, 1e-9);
  });

  it('principal moments of a box are its diagonal', () => {
    const p = emptyProject();
    addPart(p, 'b', { kind: 'box', width: 300, height: 100, depth: 50, fillet: 0 }, { rotation: [30, 45, 10] });
    const mp = totalMassProps(p, computeAllParts(p, lookup));
    const m = mp.mass, a = 0.3, b = 0.1, c = 0.05;
    const expected = [m * (b * b + c * c), m * (a * a + c * c), m * (a * a + b * b)].map((x) => x / 12).sort((x, y) => x - y) as Vec3;
    principalMoments(mp).forEach((v, i) => close(v, expected[i], 1e-7));
  });
});

describe('ISA atmosphere', () => {
  it('sea level', () => {
    const a = atmosphere(0);
    close(a.temperature, 288.15);
    close(a.pressure, 101325);
    close(a.density, 1.225, 1e-4);
    close(a.speedOfSound, 340.294, 1e-5);
  });
  it('10 km matches US Standard Atmosphere 1976 table', () => {
    const a = atmosphere(10000);
    close(a.temperature, 223.252, 1e-4);
    close(a.pressure, 26499.9, 1e-4);
    close(a.density, 0.41351, 1e-4);
  });
  it('stratosphere, 20 km', () => {
    const a = atmosphere(20000);
    close(a.temperature, 216.65, 1e-4);
    close(a.density, 0.088910, 1e-3);
  });
  it('hot day raises temperature and lowers density', () => {
    expect(atmosphere(0, 15).density).toBeLessThan(atmosphere(0).density);
  });
});

describe('material library', () => {
  it('has unique ids and physical values', () => {
    const ids = new Set(PRESET_MATERIALS.map((m) => m.id));
    expect(ids.size).toBe(PRESET_MATERIALS.length);
    for (const m of PRESET_MATERIALS) expect(m.density).toBeGreaterThan(0);
  });
});

import { evaluate } from '../ui/expr';
describe('number field expressions', () => {
  it('evaluates arithmetic safely', () => {
    expect(evaluate('200/2 + 5')).toBe(105);
    expect(evaluate('-(3*25.4)')).toBeCloseTo(-76.2);
    expect(evaluate('2^3^2')).toBe(512);
    expect(evaluate('1,5')).toBe(1.5);
    expect(evaluate('alert(1)')).toBeNull();
    expect(evaluate('3+')).toBeNull();
  });
});

import { sectionFactors, torusProps, capsuleProps, frustumProps } from './shapes';
describe('faceted columns, torus and capsule', () => {
  it('hexagon section factors match closed form', () => {
    const { a, b } = sectionFactors(6);
    close(a, (3 * Math.sqrt(3)) / 2); // area of unit-circumradius hexagon
    close(b, (5 * Math.sqrt(3)) / 16, 1e-12); // polar J = 5√3/8 · R⁴, so ∫x² dA = J/2
  });
  it('square prism equals a box', () => {
    // a 4-sided prism with circumradius R is a square of side R√2
    const R = 0.05, h = 0.2, side = R * Math.SQRT2;
    const g = frustumProps(R, R, -h / 2, h / 2, 4);
    close(g.volume, side * side * h);
    close(g.second[0], (g.volume * side * side) / 12);
  });
  it('many-sided column approaches a cylinder', () => {
    const g = frustumProps(1, 1, -0.5, 0.5, 64);
    expect(Math.abs(g.volume - Math.PI) / Math.PI).toBeLessThan(0.002);
  });
  it('square pyramid volume = base·h/3', () => {
    const R = 0.1, h = 0.3, side = R * Math.SQRT2;
    close(frustumProps(R, 0, -h / 2, h / 2, 4).volume, (side * side * h) / 3);
  });
  it('torus volume and moments', () => {
    const R = 0.1, r = 0.02, g = torusProps(R, r);
    close(g.volume, 2 * Math.PI ** 2 * R * r * r);
    // I_axis (about Y) = m(R² + 3r²/4) with unit density → Sxx + Szz
    close(g.second[0] + g.second[8], g.volume * (R * R + (3 * r * r) / 4));
  });
  it('capsule = cylinder + sphere', () => {
    const r = 0.02, L = 0.15;
    close(capsuleProps(r, L).volume, Math.PI * r * r * (L - 2 * r) + (4 / 3) * Math.PI * r ** 3);
  });
});
