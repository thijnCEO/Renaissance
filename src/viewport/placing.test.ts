// Placing a new part where you click (owner #143): on the floor, flush on a face, snapped to the grid.
import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../app/store';
import { emptyProject, worldTransform } from '../core/model';
import { m3, type Vec3 } from '../core/math';
import { CATALOG } from '../components/catalog';
import { nodeBounds } from './explode';
import { placeDraft, placeOn, type PlaceWhat } from './placing';

const st = () => useStore.getState();
const near = (a: readonly number[], b: readonly number[], d = 3) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], d));
const bounds = (id: string) => { const b = nodeBounds(st().project, id); return { min: b.min.toArray(), max: b.max.toArray() }; };
/** place `what` as the viewport does: pose from the pointed-at spot, then a click */
const put = (what: PlaceWhat, hit: Vec3, normal: Vec3 | null, snap = 0, more = false) => {
  st().startPlacing(what);
  const { position, R } = placeOn(placeDraft(what)!.box, hit, normal, snap);
  return st().placeHere(position, R, more)!;
};

describe('placing a new part where you click (owner #143)', () => {
  beforeEach(() => st().loadProject(emptyProject()));

  it('on the floor: stands on y = 0 with its middle at the spot, not at the origin', () => {
    const id = put({ shape: 'box' }, [123, 0, 47], null);
    const b = bounds(id);
    expect(b.min[1]).toBeCloseTo(0, 6);
    near([(b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2], [123, 47]);
    expect(st().project.nodes[id].rotation).toEqual([0, 0, 0]);
    expect(st().selection).toEqual([id]);
    expect(st().placing).toBeNull();
  });

  it('grid snap moves the spot to the grid within the face, never off the face', () => {
    const a = put({ shape: 'sphere' }, [123, 0, 47], null, 10);
    const b = bounds(a);
    near([(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2], [120, 0, 50]);
    // on a side face (x = 50) snapping keeps x on the face
    const base = put({ shape: 'box' }, [0, 0, 0], null);
    const bb = bounds(base);
    const c = put({ shape: 'box' }, [bb.max[0], 17, 3], [1, 0, 0], 10);
    const cb = bounds(c);
    expect(cb.min[0]).toBeCloseTo(bb.max[0], 6);
    near([(cb.min[1] + cb.max[1]) / 2, (cb.min[2] + cb.max[2]) / 2], [20, 0]);
  });

  it('on top of another part: its bottom sits on the face (touching, not in it, not floating)', () => {
    const base = put({ shape: 'box' }, [0, 0, 0], null);
    const top = bounds(base).max[1];
    const id = put({ shape: 'cylinder' }, [10, top, -5], [0, 1, 0]);
    const b = bounds(id);
    expect(b.min[1]).toBeCloseTo(top, 6);
    near([(b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2], [10, -5]);
  });

  it('on a side face: turned so it stands out of the face (a cylinder on a wall points along the wall’s normal)', () => {
    const base = put({ shape: 'box' }, [0, 0, 0], null);
    const bb = bounds(base), x = bb.max[0], y = (bb.min[1] + bb.max[1]) / 2;
    const id = put({ shape: 'cylinder' }, [x, y, 0], [1, 0, 0]);
    const b = bounds(id), R = worldTransform(st().project.nodes, id).R;
    expect(b.min[0]).toBeCloseTo(x, 4);
    expect(b.max[0]).toBeCloseTo(x + 200, 4);   // the 200 mm cylinder sticks straight out
    near(m3.mulVec(R, [0, 1, 0]), [1, 0, 0], 6);
    // underneath: hangs below the face
    const under = put({ shape: 'cone' }, [0, bb.min[1], 0], [0, -1, 0]);
    expect(bounds(under).max[1]).toBeCloseTo(bb.min[1], 4);
  });

  it('a slanted face: flush along its normal', () => {
    const n: Vec3 = [0, Math.SQRT1_2, Math.SQRT1_2], hit: Vec3 = [5, 30, 30];
    const draft = placeDraft({ shape: 'box' })!;
    const { position, R } = placeOn(draft.box, hit, n, 0);
    // every corner is on or above the face's plane, and one touches it
    let low = Infinity;
    for (const x of [draft.box.min[0], draft.box.max[0]]) for (const y of [draft.box.min[1], draft.box.max[1]]) for (const z of [draft.box.min[2], draft.box.max[2]]) {
      const c = m3.mulVec(R, [x, y, z]).map((v, i) => v + position[i] - hit[i]);
      low = Math.min(low, c[0] * n[0] + c[1] * n[1] + c[2] * n[2]);
    }
    expect(low).toBeCloseTo(0, 3);
  });

  it('a component lands where clicked; one undo takes it away; ⇧ keeps placing', () => {
    const c = CATALOG[0];
    const g = put({ component: c.id }, [200, 0, -100], null, 0, true);
    const b = bounds(g);
    expect(b.min[1]).toBeCloseTo(0, 4);
    near([(b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2], [200, -100]);
    expect(st().placing).not.toBeNull();   // ⇧-click: still placing
    st().undo();
    expect(st().project.nodes[g]).toBeUndefined();
    st().startPlacing(null);
    expect(st().placing).toBeNull();
  });

  it('into a turned group: lands at the clicked spot in the world all the same', () => {
    const grp = st().addGroup();
    st().updateNode(grp, { position: [40, 10, 0], rotation: [0, 30, 0] });
    st().select([grp]);
    const id = put({ shape: 'box' }, [100, 0, 100], null);
    expect(st().project.nodes[id].parentId).toBe(grp);
    const b = bounds(id);
    expect(b.min[1]).toBeCloseTo(0, 4);
    near([(b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2], [100, 100]);
  });
});
