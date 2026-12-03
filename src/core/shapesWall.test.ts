import { describe, expect, it } from 'vitest';
import { shapeProps, type Shape, type Shell } from './shapes';
import { radialWall, withInner, withOuter } from './shapesWall';
import { handlesFor } from '../viewport/ResizeHandles';

const tube = (radius: number, wall: number, sides?: number): { shape: Shape; shell: Shell } => ({ shape: { kind: 'cylinder', radius, length: 12, ...(sides ? { sides } : {}) }, shell: { hollow: true, wall, openEnds: true } });
const mm3 = (s: Shape, sh: Shell) => shapeProps(s, sh).volume * 1e9;

describe('inside and outside radius, each on its own (owner #158)', () => {
  it("the bearing's outer ring made wider: the inside stays at 145 mm, the wall grows, the volume is π(R² − r²)·L", () => {
    const { shape, shell } = tube(155, 10);
    expect(radialWall(shape, shell)).toMatchObject({ outer: 155, inner: 145 });
    const r = withOuter(shape, shell, 170)!;
    expect(radialWall(r.shape, r.shell)).toMatchObject({ outer: 170, inner: 145 });
    expect(r.shell.wall).toBeCloseTo(25, 9);
    expect(mm3(r.shape, r.shell)).toBeCloseTo(Math.PI * (170 ** 2 - 145 ** 2) * 12, 0);
  });
  it('the bore opened up: the outside stays, the wall gets thinner', () => {
    const { shape, shell } = tube(155, 10);
    const r = withInner(shape, shell, 148)!;
    expect((r.shape as { radius: number }).radius).toBe(155);
    expect(r.shell.wall).toBeCloseTo(7, 9);
    expect(mm3(r.shape, r.shell)).toBeCloseTo(Math.PI * (155 ** 2 - 148 ** 2) * 12, 0);
  });
  it('a hexagonal column: radii to the corners, the inside corner stays, area 3√3/2 (R² − r²)', () => {
    const { shape, shell } = tube(20, 2, 6);
    const r0 = radialWall(shape, shell)!.inner;
    expect(r0).toBeCloseTo(20 - 2 / Math.cos(Math.PI / 6), 9);
    const r = withOuter(shape, shell, 25)!;
    expect(radialWall(r.shape, r.shell)!.inner).toBeCloseTo(r0, 9);
    expect(mm3(r.shape, r.shell)).toBeCloseTo(((3 * Math.sqrt(3)) / 2) * (25 ** 2 - r0 ** 2) * 12, 1);
  });
  it('a hollow ball and a ring’s tube; the wall never goes below 0.05 mm or past the middle', () => {
    const ball = withOuter({ kind: 'sphere', radius: 10 }, { hollow: true, wall: 1, openEnds: false }, 12)!;
    expect(radialWall(ball.shape, ball.shell)).toMatchObject({ outer: 12, inner: 9 });
    expect(mm3(ball.shape, ball.shell)).toBeCloseTo((4 / 3) * Math.PI * (12 ** 3 - 9 ** 3), 0);
    const ring = withOuter({ kind: 'torus', radius: 50, tube: 5 }, { hollow: true, wall: 1, openEnds: false }, 8)!;
    expect(radialWall(ring.shape, ring.shell)).toMatchObject({ outer: 8, inner: 4 });
    const { shape, shell } = tube(155, 10);
    expect(withOuter(shape, shell, 100)!.shell.wall).toBeCloseTo(0.05, 9);     // can't pass the inside
    expect(withInner(shape, shell, -5)!.shell.wall).toBe(155);                 // a bore below 0 is no bore
    expect(radialWall(shape, { ...shell, hollow: false })).toBeNull();         // solid: no inside
  });
  it('the handles: the inside handle moves only the bore; ⌥ on the outside keeps the inside', () => {
    const { shape, shell } = tube(155, 10);
    const hs = handlesFor(shape, null, shell);
    const inside = hs.find((h) => h.label === 'Inside radius')!, outside = hs.find((h) => h.key === 'radius')!;
    expect(inside.at).toEqual([-145, 6, 0]);
    expect(inside.apply(shape, 3, false, 10)).toMatchObject({ shape, wall: 7 });
    expect(inside.value(shape, 7)).toBe(148);
    const kept = outside.apply(shape, 15, true, 10);
    expect(kept.wall).toBeCloseTo(25, 9); expect((kept.shape as { radius: number }).radius).toBe(170);
    const plain = outside.apply(shape, 15, false, 10);                         // without ⌥: as before, the wall stays
    expect(plain.wall).toBeUndefined(); expect((plain.shape as { radius: number }).radius).toBe(170);
    expect(handlesFor(shape, null, { ...shell, hollow: false }).some((h) => h.label === 'Inside radius')).toBe(false);
  });
});
