// The loose-lines showcase (owner #136) played, against what a real cord and line would do.
import { describe, it, expect, beforeAll } from 'vitest';
import { looseLinesExample } from './mechanisms';
import { EXAMPLES } from './examples';
import { buildSimScene } from '../sim/simScene';
import { Simulation, initPhysics } from '../sim/runtime';
import { checkInterference } from '../viewport/interference';

beforeAll(async () => { await initPhysics(); });

describe('lines on their own: the showcase', () => {
  it('is in the Examples list and nothing overlaps', async () => {
    expect(EXAMPLES.some((e) => e.id === 'loose-lines')).toBe(true);
    expect(await checkInterference(looseLinesExample())).toEqual([]);
  });

  it('Play: the cord drapes over the peg with both ends on the floor; the line swings down and hangs from its hook, its full length', () => {
    const p = looseLinesExample(), sim = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: true });
    const tie = [250, 315, 0], L = p.lines!.find((l) => l.id === 'hung')!.length;
    let lowest = Infinity, furthest = 0;
    for (let i = 0; i < 4 * 60; i++) {
      sim.advance(1 / 60);
      const h = sim.lineReadings().find((r) => r.id === 'hung')!, e = h.path[h.path.length - 1];
      lowest = Math.min(lowest, e[1]);
      furthest = Math.max(furthest, Math.hypot(e[0] - tie[0], e[1] - tie[1], e[2] - tie[2]));
    }
    const R = sim.lineReadings(), cord = R.find((r) => r.id === 'cord')!, hung = R.find((r) => r.id === 'hung')!;
    expect(cord.broken || hung.broken).toBe(false);
    // the cord: its highest point rests on the peg (its top at 155, the cord's 2 mm radius on it), both ends lie on the floor
    const top = cord.path.reduce((a, q) => (q[1] > a[1] ? q : a));
    expect(Math.abs(top[0] + 150)).toBeLessThan(12);
    expect(Math.abs(top[1] - 157)).toBeLessThan(4);
    expect(cord.path[0][1]).toBeLessThan(6);
    expect(cord.path[cord.path.length - 1][1]).toBeLessThan(6);
    // the line: it swings down through straight under the hook (its end 250 mm below the tie) and never gets longer
    expect(Math.abs(lowest - (tie[1] - L))).toBeLessThan(8);
    expect(furthest).toBeLessThan(L + 2);
    sim.dispose();
  });
});
