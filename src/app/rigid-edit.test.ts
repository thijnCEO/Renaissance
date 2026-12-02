// Editing respects real connections (owner prompt #36): moving a part moves everything rigidly joined
// to it (one solid thing); parts only held by contact (a loose pin) stay where they are.
import { describe, it, expect } from 'vitest';
import { useStore } from './store';
import { nudge, turn } from './keymap';
import { pinHingeExample } from './examples';
import { rigidClusterOf, rigidRiders } from '../core/structure';
import { worldTransform, type Project } from '../core/model';
import { m3, v3 } from '../core/math';

const t = (p: Project, id: string) => worldTransform(p.nodes, id).t;
const rel = (p: Project, a: string, b: string) => {
  const A = worldTransform(p.nodes, a), B = worldTransform(p.nodes, b);
  return { d: m3.mulVec(m3.transpose(A.R), v3.sub(B.t, A.t)), R: m3.mul(m3.transpose(A.R), B.R) };
};

describe('rigid clusters in edit mode', () => {
  it('clusters follow rigid connections only', () => {
    const p = pinHingeExample();
    expect(rigidClusterOf(p, ['top']).sort()).toEqual(['knuckleTop', 'top']);
    expect(rigidClusterOf(p, ['pin']).sort()).toEqual(['pin', 'stopperL', 'stopperR']);
    // the hole drilled in the top knuckle goes where the knuckle goes; the bottom knuckles' holes stay
    expect(rigidRiders(p, ['top']).riders.sort()).toEqual(['holeTop', 'knuckleTop']);
  });

  it('a hole moves with the part it is drilled into, and can be moved on its own', () => {
    const p = pinHingeExample();
    expect(rigidRiders(p, ['knuckleL']).riders).toContain('holeL');      // moving the bottom leaf's cluster
    expect(rigidRiders(p, ['holeL']).riders).toEqual([]);                 // moving just the hole re-drills it
  });

  it('moving the top leaf carries its fused knuckle; the loose pin stays', () => {
    useStore.getState().loadProject(pinHingeExample());
    useStore.getState().select(['top']);
    const p0 = useStore.getState().project;
    nudge(0, 20);
    const p1 = useStore.getState().project;
    expect(t(p1, 'top')[0] - t(p0, 'top')[0]).toBeCloseTo(20, 3);
    expect(t(p1, 'knuckleTop')[0] - t(p0, 'knuckleTop')[0]).toBeCloseTo(20, 3);
    expect(t(p1, 'pin')).toEqual(t(p0, 'pin'));
  });

  it('turning keeps the joined parts locked together', () => {
    useStore.getState().loadProject(pinHingeExample());
    useStore.getState().select(['top']);
    const before = rel(useStore.getState().project, 'top', 'knuckleTop');
    turn(2, 30);
    const after = rel(useStore.getState().project, 'top', 'knuckleTop');
    after.d.forEach((v, i) => expect(v).toBeCloseTo(before.d[i], 1));
    after.R.forEach((v, i) => expect(v).toBeCloseTo(before.R[i], 3));
  });
});
