import { describe, it, expect } from 'vitest';
import { handlesFor } from './ResizeHandles';
import { shapeProps } from '../core/shapes';
import type { TurnedShape } from '../core/turned';
import type { StackedShape } from '../core/stacked';

// a rod with three sections, Ø 20, each 30 long
const rod: TurnedShape = { kind: 'turned', sections: [0, 1, 2].map(() => ({ length: 30, bottom: 10, top: 10 })) };
const frustum = (h: number, R: number, r: number) => (Math.PI * h * (R * R + R * r + r * r)) / 3;

describe("a picked section's own handles (owner #147)", () => {
  const h = handlesFor(rod, 1);
  it('only its own: its length at both ends and its radius at both ends', () => {
    expect(h.map((x) => x.label)).toEqual(['Length of section 2', 'Length of section 2', 'Radius, section 2 start', 'Radius, section 2 end']);
  });

  it('pull its start rim out 5 mm: that section alone becomes a cone (a step to the one below), the volume is a frustum', () => {
    const { shape } = h[2].apply(rod, 5, false), s = (shape as TurnedShape).sections;
    expect(s.map((x) => [x.bottom, x.top])).toEqual([[10, 10], [15, 10], [10, 10]]);
    const v = shapeProps(shape).volume * 1e9;
    expect(v / (2 * Math.PI * 100 * 30 + frustum(30, 15, 10))).toBeCloseTo(1, 2);
  });

  it('pull its end 10 mm: that section is 40 long, the part 100, and its start stays where it was', () => {
    const { shape, shift } = h[0].apply(rod, 10, false);
    expect((shape as TurnedShape).sections.map((x) => x.length)).toEqual([30, 40, 30]);
    expect(shift).toBe(5);                                                    // the part's middle moves 5: its bottom stays
  });

  it('a square part: the size at one end of one section, the other end and the other sections as they were', () => {
    const box: StackedShape = { kind: 'stacked', axis: 1, sections: [0, 1].map(() => ({ length: 50, bottom: { w: 20, d: 20, u: 0, v: 0 }, top: { w: 20, d: 20, u: 0, v: 0 } })) };
    const hb = handlesFor(box, 0), x = hb.find((q) => q.label === 'X size, section 1 end' && q.dir[0] === 1)!;
    const s = (x.apply(box, 4, false).shape as StackedShape).sections;
    expect(s[0].top).toEqual({ w: 24, d: 20, u: 2, v: 0 });                  // grows toward +X only
    expect(s[0].bottom).toEqual({ w: 20, d: 20, u: 0, v: 0 });
    expect(s[1].bottom).toEqual({ w: 20, d: 20, u: 0, v: 0 });
  });
});
