import { describe, it, expect } from 'vitest';
import { emptyProject, ROOT, type Part, type Project } from './model';
import { partMassProps } from './massProperties';
import { cutPieces } from './cuts';
import type { Warp } from './warp';

const add = (p: Project, part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[part.id] = { name: part.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
  p.children[ROOT].push(part.id);
  return p.nodes[part.id] as Part;
};
const AL = { density: 2700 } as never;
const w = (o: Partial<Warp>): Warp => ({ id: 'w', at: [0, 0, 0], normal: [0, 1, 0], move: [0, 0, 0], radius: 0, curve: 'smooth', through: true, ...o });

describe('warping changes the real shape (mass, balance point, collisions)', () => {
  it("a square pane's corner dragged to the middle with radius 0 is a triangle: half the volume, centroid at a third", () => {
    const p = emptyProject();
    const pane = add(p, { id: 'pane', shape: { kind: 'box', width: 100, height: 100, depth: 2, fillet: 0 } });
    pane.warps = [w({ at: [50, 50, 1], normal: [0, 0, 1], move: [-50, -50, 0], radius: 0, through: true })];
    const m = partMassProps(p, pane, AL);
    expect(m.volume * 1e9).toBeCloseTo(10000, 0);                 // ½ × 100 × 100 × 2 mm³
    expect(m.com[0] * 1e3).toBeCloseTo(-100 / 6, 1);              // triangle (−50,50) (−50,−50) (50,−50): centroid (−16.7, −16.7)
    expect(m.com[1] * 1e3).toBeCloseTo(-100 / 6, 1);
    expect(m.com[2] * 1e3).toBeCloseTo(0, 3);
  });

  it('a straight-sided pull (cone) of 20 mm over 50 mm radius adds π·r²·h/3 to a block', () => {
    const p = emptyProject();
    const block = add(p, { id: 'b', shape: { kind: 'box', width: 200, height: 10, depth: 200, fillet: 0 } });
    const v0 = partMassProps(p, block, AL).volume;
    block.warps = [w({ at: [0, 5, 0], normal: [0, 1, 0], move: [0, 20, 0], radius: 50, curve: 'linear', through: false })];
    const added = (partMassProps(p, block, AL).volume - v0) * 1e9;
    const cone = (Math.PI * 50 * 50 * 20) / 3;
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.REPORT) console.log(`cone pull: added ${added.toFixed(0)} mm³, exact ${cone.toFixed(0)} (${((added / cone - 1) * 100).toFixed(1)} %)`);
    expect(Math.abs(added / cone - 1)).toBeLessThan(0.05);
  });

  it('pushing in (a dent) removes volume the same way', () => {
    const p = emptyProject();
    const block = add(p, { id: 'b', shape: { kind: 'box', width: 200, height: 40, depth: 200, fillet: 0 } });
    const v0 = partMassProps(p, block, AL).volume;
    block.warps = [w({ at: [0, 20, 0], normal: [0, 1, 0], move: [0, -20, 0], radius: 50, curve: 'linear', through: false })];
    const removed = (v0 - partMassProps(p, block, AL).volume) * 1e9;
    expect(Math.abs(removed / ((Math.PI * 50 * 50 * 20) / 3) - 1)).toBeLessThan(0.05);
  });

  it('Play collides with the warped shape: the triangle pane has no collider where its corner was', () => {
    const p = emptyProject();
    const pane = add(p, { id: 'pane', shape: { kind: 'box', width: 100, height: 100, depth: 2, fillet: 0 } });
    pane.warps = [w({ at: [50, 50, 1], normal: [0, 0, 1], move: [-50, -50, 0], radius: 0, through: true })];
    const pieces = cutPieces(p, pane, [])!;                    // the part's convex collider pieces, part frame mm
    expect(pieces.length).toBeGreaterThan(0);
    // no collider corner beyond the new edge (the old top-right half: x + y > 0)
    let worst = -Infinity;
    for (const piece of pieces) for (const q of piece) worst = Math.max(worst, q[0] + q[1]);
    expect(worst).toBeLessThan(0.01);
  });
});
