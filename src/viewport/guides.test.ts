import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { guideTargets, guideText, nearestGuide } from './guides';

const add = (p: Project, part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[part.id] = { name: part.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
  p.children[ROOT].push(part.id);
};

describe('guides while resizing (owner #149)', () => {
  // a tube Ø 40 with a 2 mm wall (inside Ø 36), and a rod inside it, Ø 20, on the same axis
  const p = emptyProject();
  add(p, { id: 'tube', shape: { kind: 'cylinder', radius: 20, length: 60 }, shell: { hollow: true, wall: 2, openEnds: true } });
  add(p, { id: 'rod', shape: { kind: 'cylinder', radius: 10, length: 100 } });
  const at = new THREE.Vector3(10, 0, 0), dir = new THREE.Vector3(1, 0, 0);
  const g = guideTargets(p, 'rod', at, dir);

  it("pulling the rod's rim outward: it meets the tube's inside after 8 mm, its outside after 10", () => {
    const surf = g.filter((x) => x.what === 'surface').map((x) => x.t).sort((a, b) => a - b);
    expect(surf.some((t) => Math.abs(t - 8) < 0.05)).toBe(true);
    expect(surf.some((t) => Math.abs(t - 10) < 0.05)).toBe(true);
    expect(g.some((x) => x.name === 'rod')).toBe(false);                        // never itself
  });

  it('close by it snaps there and says so; further off it shows the gap', () => {
    const a = nearestGuide(g, 7.6, 0.5, 3)!;
    expect(a.snapped).toBe(true);
    expect(a.guide.t).toBeCloseTo(8, 1);
    expect(guideText(a.guide, a.guide.t, true)).toBe('meets tube');
    const b = nearestGuide(g, 6, 0.5, 3)!;
    expect(b.snapped).toBe(false);
    expect(guideText(b.guide, 6, false)).toMatch(/^2\.0 mm gap to tube$/);
    expect(nearestGuide(g, 0, 0.5, 3)).toBeNull();
  });

  it("an end pulled along the axis lines up with the tube's ends (flush)", () => {
    const e = guideTargets(p, 'rod', new THREE.Vector3(0, 50, 0), new THREE.Vector3(0, 1, 0)).filter((x) => x.what === 'end').map((x) => x.t);
    expect(e.some((t) => Math.abs(t + 20) < 1e-6)).toBe(true);                 // the tube's top, 20 mm below the rod's
    expect(e.some((t) => Math.abs(t + 80) < 1e-6)).toBe(true);
  });
});
