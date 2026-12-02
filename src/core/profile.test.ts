// A profile is any outline stretched along a length — no part type knows it is a "wing".
import { describe, it, expect } from 'vitest';
import { emptyProject, ROOT, migrateProject, type Part, type Project } from './model';
import { shapeProps, type ProfileShape } from './shapes';
import { profileHulls } from '../sim/simScene';
import { profileSection } from './shapes';

describe('profile shape', () => {
  it('old files: a "wing" becomes a profile with the same airfoil outline and length', () => {
    const p: Project = emptyProject();
    p.nodes.w = { type: 'part', id: 'w', name: 'w', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'xps', massOverride: null, shape: { kind: 'wing', chord: 220, span: 700, naca: '2412' } } as unknown as Part;
    p.children[ROOT].push('w');
    migrateProject(p);
    expect((p.nodes.w as Part).shape).toEqual({ kind: 'profile', length: 700, outline: { from: 'naca', code: '2412', chord: 220 } });
  });

  // I-beam 40 wide × 60 tall, 4 mm flanges, 3 mm web: area = 2·40·4 + 52·3 = 476 mm²
  const ibeam: ProfileShape = { kind: 'profile', length: 100, outline: { from: 'points', points: [[-20, -30], [20, -30], [20, -26], [1.5, -26], [1.5, 26], [20, 26], [20, 30], [-20, 30], [-20, 26], [-1.5, 26], [-1.5, -26], [-20, -26]] } };

  it('any outline: an I-beam has exactly its area × length of material', () => {
    expect(shapeProps(ibeam).volume * 1e9).toBeCloseTo(476 * 100, 3);
  });

  it('in Play a concave outline is cut into convex pieces (an I-beam is not a solid box)', () => {
    const pieces = profileHulls(profileSection(ibeam), ibeam.length, 0);
    expect(pieces.length).toBeGreaterThanOrEqual(3); // two flanges + web at least
    // no piece reaches into the channel beside the web (x between 1.5 and 20, |y| < 26)
    for (const pc of pieces) {
      const xs = pc.map((q) => q[0]), ys = pc.map((q) => q[1]);
      const inChannel = Math.min(...xs) >= 1.5 - 1e-6 && Math.max(...ys) <= 26 + 1e-6 && Math.min(...ys) >= -26 - 1e-6 && Math.max(...xs) > 1.5 + 1e-6;
      expect(inChannel).toBe(false);
    }
  });
});
