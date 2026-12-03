// Exploded view on selected groups only (owner #140): switched on with groups selected, it spreads just their contents.
import { describe, it, expect } from 'vitest';
import { useStore } from '../app/store';
import { explodeOffsets } from './explode';
import { emptyProject } from '../core/model';

const st = () => useStore.getState();
describe('exploded view on selected groups only', () => {
  it('spreads only the selected group; nothing selected spreads everything; a later click keeps the choice', () => {
    st().loadProject(emptyProject());
    const grp = st().addGroup('Assembly');
    const box = (name: string, x: number, parentId: string | null) => st().addPart('box', { parentId, name, shape: { kind: 'box', width: 10, height: 10, depth: 10, fillet: 0 }, position: [x, 0, 0] });
    const a = box('A', 0, grp), b = box('B', 40, grp), c = box('C', 200, null);
    st().select([grp]); st().setView({ explode: 0.8 });
    expect(st().view.explodeOnly).toEqual([grp]);
    const m = explodeOffsets(st().project, 0.8, st().view.explodeOnly);
    expect(m.get(a)!.length()).toBeGreaterThan(1); expect(m.get(b)!.length()).toBeGreaterThan(1);
    expect(m.has(c)).toBe(false); expect(m.has(grp)).toBe(false);
    st().select([a]); st().setView({ explode: 1 });          // clicking a part / moving the slider keeps the scope
    expect(st().view.explodeOnly).toEqual([grp]);
    st().setView({ explode: 0 }); st().select([]); st().setView({ explode: 0.8 });
    expect(st().view.explodeOnly).toEqual([]);
    expect(explodeOffsets(st().project, 0.8, []).has(c)).toBe(true);
  });
});
