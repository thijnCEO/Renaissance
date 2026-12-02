import { describe, it, expect } from 'vitest';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { buildKernel, defaultWorld, PRESETS } from './world';

/** A 1.4 m span, 220 mm chord NACA 2412 wing carrying a 1.68 kg model (like the demo glider). */
function glider(): Project {
  const p = emptyProject();
  const add = (part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
    p.nodes[part.id] = { name: part.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'xps', massOverride: null, ...part } as Part;
    p.children[ROOT].push(part.id);
  };
  add({ id: 'wL', shape: { kind: 'profile', length: 700, outline: { from: 'naca', code: '2412', chord: 220 } }, massOverride: 0.1, position: [0, 0, 400] });
  add({ id: 'wR', shape: { kind: 'profile', length: 700, outline: { from: 'naca', code: '2412', chord: 220 } }, massOverride: 0.1, position: [0, 0, -400] });
  add({ id: 'body', shape: { kind: 'capsule', radius: 45, length: 1000 }, rotation: [0, 0, 90], massOverride: 1.484 });
  p.environment.airspeed = 20;
  p.environment.angleOfAttack = 4;
  return p;
}

describe('lift & drag (instant estimates)', () => {
  it('finite-wing lift matches hand calculation', () => {
    const k = buildKernel(glider());
    const S = 2 * 0.22 * 0.7, b = 1.4, AR = (b * b) / S;
    const CL = ((2 * Math.PI) / (1 + 2 / AR)) * ((4 + 2.1) * Math.PI) / 180;
    expect(k.get('model', 'S') as number).toBeCloseTo(S, 9);
    expect(k.get('model', 'CL') as number).toBeCloseTo(CL, 6);
    expect(k.get('model', 'lift') as number).toBeCloseTo((k.get('world', 'q') as number) * S * CL, 6);
  });

  it('stall speed and required speed are sensible for a 1.7 kg glider', () => {
    const k = buildKernel(glider());
    const vs = k.get('model', 'vStall') as number;
    expect(vs).toBeGreaterThan(7);
    expect(vs).toBeLessThan(9.5);
    expect(k.get('model', 'vNeeded') as number).toBeGreaterThan(vs);
    expect(k.get('model', 'LW') as number).toBeGreaterThan(1); // 20 m/s is plenty
  });

  it('drag is positive, induced drag included, L/D plausible', () => {
    const k = buildKernel(glider());
    expect(k.get('model', 'drag') as number).toBeGreaterThan(0);
    expect(k.get('model', 'Di') as number).toBeGreaterThan(0);
    const ld = k.get('model', 'LD') as number;
    expect(ld).toBeGreaterThan(5);
    expect(ld).toBeLessThan(40);
  });

  it('twice the speed → about four times the drag', () => {
    const p = glider();
    const d1 = buildKernel(p).get('wL', 'D0') as number;
    p.environment.airspeed = 40;
    const d2 = buildKernel(p).get('wL', 'D0') as number;
    expect(d2 / d1).toBeGreaterThan(3);
    expect(d2 / d1).toBeLessThan(4.5);
  });

  it('too steep an angle stalls; no air, no lift', () => {
    const p = glider();
    p.environment.angleOfAttack = 25;
    expect(buildKernel(p).get('model', 'stalled')).toBe(true);
    p.environment.world = { ...defaultWorld(), preset: 'moon', ...PRESETS.moon.settings };
    expect(buildKernel(p).tryGet('model', 'lift')).toBeUndefined();
  });
});
