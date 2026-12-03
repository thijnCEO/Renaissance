// Resizing stops where parts touch, as dragging does (owner #141).
import { describe, it, expect } from 'vitest';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { ResizeStop } from './contactStop';

const box = (p: Project, id: string, x: number, w: number) => {
  p.nodes[id] = { id, type: 'part', name: id, parentId: null, position: [x, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'pla', massOverride: null, shape: { kind: 'box', width: w, height: 20, depth: 20, fillet: 0 } } as Part;
  p.children[ROOT].push(id);
};
describe('resize stops at contact (#141)', () => {
  it('a box widened to the right is free until its face meets the next box; a part it already sinks into does not block it', () => {
    const p = emptyProject();
    box(p, 'a', 0, 20); box(p, 'b', 50, 20); box(p, 'c', -5, 4);   // c already sits inside a
    const r = new ResizeStop(p, 'a');
    const grown = (d: number) => r.blockedBy({ kind: 'box', width: 20 + d, height: 20, depth: 20, fillet: 0 }, [d / 2, 0, 0]);
    expect(grown(0)).toBeNull();
    expect(grown(29.9)).toBeNull();       // right face at 39.9, b begins at 40
    expect(grown(30.5)).toBe('b');
  });
});
