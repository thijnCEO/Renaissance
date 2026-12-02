import { describe, expect, it } from 'vitest';
import { bladedRotorExample } from '../app/examples';
import { useStore } from '../app/store';
import { emptyProject } from '../core/model';
import { findContact, touchingPairs } from './contacts';

const st = () => useStore.getState();

describe('where parts touch', () => {
  it('a blade sunk into a cone touches it, at the middle of the space they share, whichever way it points', () => {
    const p = bladedRotorExample();
    const axis = [-50, 320, 0];
    for (let k = 0; k < 30; k++) {
      const c = findContact(p, `blade${k}`, 'cone')!;
      expect(c.distance).toBe(0);
      // the blade starts 30 mm from the axis, the cone is 35–40 mm there
      const r = Math.hypot(c.point.y - axis[1], c.point.z - axis[2]);
      expect(r).toBeGreaterThan(30); expect(r).toBeLessThan(38);
    }
    expect(touchingPairs(p, 'cone').length).toBe(30 + 1);      // 30 blades and the shaft in its hole
  });
  it('a gap is measured exactly, and faces that meet touch at their middle', () => {
    st().loadProject(emptyProject());
    const a = st().addPart('box', { shape: { kind: 'box', width: 20, height: 20, depth: 20, fillet: 0 } });
    const b = st().addPart('box', { shape: { kind: 'box', width: 20, height: 20, depth: 20, fillet: 0 }, position: [24, 0, 0] });
    expect(findContact(st().project, a, b)!.distance).toBeCloseTo(4, 6);
    expect(touchingPairs(st().project)).toEqual([]);
    st().updateNode(b, { position: [20.2, 6, 0] });
    const c = findContact(st().project, a, b)!;
    expect(c.distance).toBeCloseTo(0.2, 5);
    expect(touchingPairs(st().project)).toEqual([[a, b]]);
    expect(c.point.x).toBeCloseTo(10.1, 5); expect(c.point.y).toBeCloseTo(3, 5);
  });
  it('close is not touching: a rod 1 mm short of a tube’s wall, inside its box, doesn’t touch it', () => {
    st().loadProject(emptyProject());
    const tube = st().addPart('cylinder', { parentId: null, shape: { kind: 'cylinder', radius: 20, length: 60 }, shell: { hollow: true, wall: 2, openEnds: true } });
    const rod = st().addPart('cylinder', { parentId: null, shape: { kind: 'cylinder', radius: 5, length: 100 }, shell: { hollow: false, wall: 1, openEnds: false }, position: [12, 0, 0] });
    expect(findContact(st().project, rod, tube)!.distance).toBeCloseTo(1, 1);
    expect(touchingPairs(st().project)).toEqual([]);
    st().updateNode(rod, { position: [12.7, 0, 0] });
    expect(touchingPairs(st().project)).toEqual([[tube, rod]]);
  });
});
