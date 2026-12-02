import { beforeEach, describe, expect, it } from 'vitest';
import { inFocus, nearestRightAngles, useStore } from './store';
import { bladedRotorExample } from './examples';
import { emptyProject, worldTransform } from '../core/model';
import { rotationFromEulerDeg, m3, type Vec3 } from '../core/math';
const st = () => useStore.getState(), at = (id: string) => worldTransform(st().project.nodes, id);
const near = (a: readonly number[], b: readonly number[], d = 3) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], d));

describe('right angles and working on a few parts (owner #99)', () => {
  beforeEach(() => st().loadProject(emptyProject()));
  it('four quarter turns bring everything back; two things turn as one', () => {
    const a = st().addPart('box', { parentId: null, position: [0, 0, 0], rotation: [10, 20, 30] }), b = st().addPart('cylinder', { parentId: null, position: [100, 0, 0] });
    st().select([a, b]); const A = at(a), B = at(b);
    st().turnSelection(1, 90);
    const d: Vec3 = [at(b).t[0] - at(a).t[0], at(b).t[1] - at(a).t[1], at(b).t[2] - at(a).t[2]]; near(d, [0, 0, -100], 1);
    for (let i = 0; i < 3; i++) st().turnSelection(1, 90);
    near(at(a).t, A.t, 2); near(at(b).t, B.t, 2); near(at(a).R, A.R, 4);
  });
  it('a blade turns with the rotor it is fused to; inside a turned group it still turns about the world’s axis', () => {
    st().loadProject(bladedRotorExample()); st().select(['shaft']); const hub = at('cone').t, s0 = at('shaft').t, r = Math.hypot(hub[0] - s0[0], hub[1] - s0[1], hub[2] - s0[2]);
    st().turnSelection(1, 90); near([Math.hypot(at('cone').t[0] - s0[0], at('cone').t[1] - s0[1], at('cone').t[2] - s0[2])], [r], 1); near(at('tube').t, [0, 320, 0]);
  });
  it('straighten finds the nearest right angles, never a mirror image', () => {
    for (const e of [[3, -4, 88], [91, 2, -3], [178, 5, 92], [-88, 4, 181]] as Vec3[]) {
      const R = nearestRightAngles(rotationFromEulerDeg(e));
      for (const v of R) expect([0, 1, -1]).toContain(v + 0);
      near(m3.mul(R, m3.transpose(R)), m3.identity());
    }
    const a = st().addPart('box', { parentId: null, rotation: [2, 88, 1] }); st().select([a]); st().straighten(); near(at(a).R, rotationFromEulerDeg([0, 90, 0]));
  });
  it('new parts join what you are working on, inside its group when it is one', () => {
    const a = st().addPart('box'), b = st().addPart('box'); st().select([a]); st().groupSelection(); const g = st().selection[0];
    st().setFocus([g]); st().select([]);
    const c = st().addPart('sphere'); expect(st().project.nodes[c].parentId).toBe(g); expect(inFocus(st().project, st().focus!.ids, c)).toBe(true); expect(inFocus(st().project, st().focus!.ids, b)).toBe(false);
    st().setFocus([b]); const d = st().addPart('cone'); expect(st().focus!.ids).toEqual([b, d]);
    st().newProject(); expect(st().focus).toBeNull();
  });
});
