import { describe, it, expect, beforeEach } from 'vitest';
import { useStore } from './store';
import { emptyProject } from '../core/model';

const st = () => useStore.getState();

describe('duplicate, paste, patterns', () => {
  beforeEach(() => { st().loadProject(emptyProject()); });

  it('⌘D again repeats the offset you gave the last copy (serrated edge)', () => {
    const a = st().addPart('box');
    st().duplicate([a]);
    const b = st().selection[0];
    st().updateNode(b, { position: [12, 0, 0], rotation: [0, 0, 0] }); // user moves the copy 12 mm along X
    st().duplicate([b]);
    const c = st().selection[0];
    expect(st().project.nodes[c].position).toEqual([24, 0, 0]);
    st().duplicate([c]);
    expect(st().project.nodes[st().selection[0]].position).toEqual([36, 0, 0]);
  });

  it('copy/paste clones subtrees and the joints inside them', () => {
    const a = st().addPart('box');
    const b = st().addPart('cylinder');
    st().select([a, b]);
    st().groupSelection();
    const g = st().selection[0];
    st().connect(a, b, 'bolted');
    st().select([g]);
    st().copy();
    st().paste();
    const pasted = st().selection[0];
    expect(pasted).not.toBe(g);
    expect(st().project.children[pasted]).toHaveLength(2);
    expect(st().project.joints).toHaveLength(2); // original + copied joint, rewired to the new parts
    const copied = st().project.joints![1];
    expect(st().project.children[pasted]).toContain(copied.a);
  });

  it('circular pattern places 4 arms 90° apart', () => {
    const arm = st().addPart('box', { position: [100, 0, 0] });
    st().pattern([arm], 4, { kind: 'circular', axis: 1, totalDeg: 360 });
    const xs = st().selection.map((id) => st().project.nodes[id].position.map((v) => Math.round(v) + 0));
    expect(xs).toEqual(expect.arrayContaining([[100, 0, 0], [0, 0, -100], [-100, 0, 0], [0, 0, 100]]));
  });

  it('linear pattern steps evenly', () => {
    const t = st().addPart('box');
    st().pattern([t], 5, { kind: 'linear', step: [0, 0, 8] });
    expect(st().selection.map((id) => st().project.nodes[id].position[2])).toEqual([0, 8, 16, 24, 32]);
  });
});
