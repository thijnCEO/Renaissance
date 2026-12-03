import { describe, expect, it } from 'vitest';
import { emptyProject, type Part, type Project } from '../core/model';
import { EXAMPLES } from '../app/examples';
import { touchingPairs } from './contacts';

/** The owner's case (#152, #156): a ball bearing of 50 separate 9.8 mm steel balls between two rings, each ball
 *  touching both rings, all in one group, inside a tube (Body A). */
function bearing(): Project {
  const p = emptyProject(), r = 4.9, outerR = 155, wall = 10, pitch = outerR - wall - r;
  const part = (id: string, parentId: string | null, shape: Part['shape'], pos: [number, number, number], shell = { hollow: false, wall: 2, openEnds: false }) => {
    p.nodes[id] = { id, name: id, type: 'part', parentId, position: pos, rotation: [0, 0, 0], visible: true, shape, shell, materialId: 'steel-1018', massOverride: null };
    (p.children[parentId ?? 'root'] ??= []).push(id);
  };
  p.nodes.bb = { id: 'bb', name: 'Ball Bearing', type: 'group', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, collapsed: false };
  p.children.root.push('bb'); p.children.bb = [];
  part('outer', 'bb', { kind: 'cylinder', radius: outerR, length: 12 }, [0, 0, 0], { hollow: true, wall, openEnds: true });
  part('inner', 'bb', { kind: 'cylinder', radius: pitch - r, length: 12 }, [0, 0, 0], { hollow: true, wall, openEnds: true });
  for (let i = 0; i < 50; i++) { const a = (i / 50) * Math.PI * 2; part('ball' + i, 'bb', { kind: 'sphere', radius: r }, [pitch * Math.cos(a), 0, pitch * Math.sin(a)]); }
  part('body', null, { kind: 'cylinder', radius: 200, length: 300 }, [0, 0, 0], { hollow: true, wall: 3, openEnds: true });
  return p;
}

describe('what touches what, with many parts that touch (owner #152)', () => {
  it('every ball touches both rings and nothing else; moving the whole bearing answers again at once', () => {
    const p = bearing();
    const pairs = touchingPairs(p);
    expect(pairs.length).toBe(100);
    for (let i = 0; i < 50; i++) {
      const mine = pairs.filter(([a, b]) => a === 'ball' + i || b === 'ball' + i).map(([a, b]) => (a === 'ball' + i ? b : a)).sort();
      expect(mine).toEqual(['inner', 'outer']);
    }
    // moved as one: the balls and rings sit the same against each other (remembered), the tube 45 mm away is ruled
    // out by its boxes instead of a closest-point search (this took 13.6 s before, 6 ms after, on the owner's Mac)
    const q = structuredClone(p); (q.nodes.bb as Part).position = [1.3, 0, 0];
    const t = performance.now();
    expect(touchingPairs(q).length).toBe(100);
    expect(performance.now() - t).toBeLessThan(500);
  });
  it('two drums with their flat ends 1 mm apart do not touch (the closest-point search used to say 0 mm)', () => {
    const p = EXAMPLES.find((e) => e.id === 'rollout-stowed')!.build();
    // both turned 90° about Z, centres at x = 76 and 84, 7 mm long: faces at 79.5 and 80.5
    expect(touchingPairs(p).some(([a, b]) => [a, b].sort().join() === 'drumL,drumR')).toBe(false);
  });
});
