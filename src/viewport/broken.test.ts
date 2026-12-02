import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../app/store';
import { EXAMPLES } from '../app/examples';
import { kernelOf } from '../app/derived';
import { emptyProject, jointWorldPoint } from '../core/model';
import { buildSimScene } from '../sim/simScene';
import { brokenJoints } from './contacts';
import { settleAlone } from './BrokenLines';

const st = () => useStore.getState();
const demo = st().project;
describe('connections only hold where parts touch (owner #90)', () => {
  let a = '', b = '';
  beforeEach(() => {
    st().loadProject(emptyProject());
    a = st().addPart('box', { parentId: null, name: 'Base', shape: { kind: 'box', width: 100, height: 10, depth: 40, fillet: 0 } });
    b = st().addPart('box', { parentId: null, name: 'Block', shape: { kind: 'box', width: 20, height: 20, depth: 20, fillet: 0 }, position: [0, 15, 0] });
    st().connect(a, b, 'bonded');
  });
  const bodies = () => buildSimScene(st().project);
  it('pulled 3 mm off: shown as broken, two bodies in Play with a reason, floating in the structure check', () => {
    expect(brokenJoints(st().project)).toEqual([]); expect(bodies().bodies).toHaveLength(1);
    st().updateNode(b, { position: [0, 18, 0] });
    expect(brokenJoints(st().project)).toHaveLength(1);
    const s = bodies(); expect(s.bodies).toHaveLength(2); expect(s.warnings[0]).toContain('Base ↔ Block');
    const k = kernelOf(st().project); expect([a, b].map((x) => k.tryGet(x, 'hangsFrom'))).toContain('it is the support');
  });
  it('moved on its own along the base it stays joined, at the new spot; moved off the end it is broken', () => {
    st().beginLive(); st().live((p) => { p.nodes[b].position = [35, 15, 0]; }); settleAlone(new Set([b]));
    expect(st().project.joints).toHaveLength(1); expect(jointWorldPoint(st().project.nodes, st().project.joints![0])[0]).toBeCloseTo(35, 1);
    st().live((p) => { p.nodes[b].position = [80, 15, 0]; }); settleAlone(new Set([b]));
    expect(st().project.joints).toHaveLength(0); expect(st().notice).toContain('Connection broken: Base ↔ Block');
  });
  it('every example, and the first model you see, is really held together', () => {
    for (const p of [demo, ...EXAMPLES.map((e) => e.build())]) expect(brokenJoints(p).map((j) => `${p.name}: ${p.nodes[j.a].name} ↔ ${p.nodes[j.b].name}`)).toEqual([]);
  });
});
