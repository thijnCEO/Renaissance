// Flow solves in other threads (owner #131). The physics thread never waits: until a solve is back the body gets the
// per-face push; once back, the very same answer as worked out on the spot. A new air direction takes two trips (engine
// track): first its wake layout, then, only where the air stays attached, its solve.
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { wingTestExample } from '../app/examples';
import { modelFlow } from './airFaces';
import { initCuts } from '../core/cuts';
import { airLoad } from '../core/air';
import { setFlowSolver } from '../core/flow';
import { SolvePool, answer, helperCount, type HelperRequest } from './solvePool';
import { buildSimScene } from './simScene';
import type { Vec3 } from '../core/math';

const AIR = { rho: 1.225, mu: 1.789e-5 };
const a = (4 * Math.PI) / 180, wind = [Math.cos(a) * 20, Math.sin(a) * 20, 0] as Vec3;

/** a stand-in for a browser thread: copies every message (like the real thing) and answers a moment later */
class FakeHelper {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  sent = 0;
  constructor(private fail = false) {}
  postMessage(m: HelperRequest) {
    this.sent++;
    const copy = structuredClone(m);
    setTimeout(() => (this.fail ? this.onerror?.() : this.onmessage?.({ data: structuredClone(answer(copy)) } as MessageEvent)), 1);
  }
  terminate() {}
}
const settle = async (pool: SolvePool) => { for (let i = 0; i < 2000 && pool.inFlight; i++) await new Promise((r) => setTimeout(r, 5)); };

beforeAll(async () => { await initCuts(); });
afterEach(() => setFlowSolver(null));

describe('flow solves in other threads', () => {
  it('until the solve is back: the per-face push; after: the same lift as on the spot', async () => {
    const now = modelFlow(wingTestExample('2412', 4, 0)).load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0]);
    const helpers: FakeHelper[] = [];
    const pool = new SolvePool(() => { const h = new FakeHelper(); helpers.push(h); return h as unknown as Worker; }, 2);
    setFlowSolver(pool);
    const f = modelFlow(wingTestExample('2412', 4, 0));
    const first = f.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true });
    const faces = airLoad(f.faces, AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0]);
    expect(first.F[1]).toBeCloseTo(faces.F[1], 9);
    expect(pool.inFlight).toBe(1);
    // asking again while it is out sends nothing more
    f.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true });
    expect(pool.inFlight).toBe(1);
    await settle(pool);   // the wake layout is back
    expect(f.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true }).F[1]).toBeCloseTo(faces.F[1], 9);
    expect(pool.inFlight).toBe(1);   // now the solve is out
    await settle(pool);
    const after = f.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true });
    expect(after.F[1]).toBeCloseTo(now.F[1], 6);
    expect(after.F[1]).toBeGreaterThan(1.5 * faces.F[1]);   // attached flow lifts much more than per-face push
    expect(f.solvedElsewhere).toBe(1);
  }, 60000);

  it('two bodies solve side by side; panels go to each helper once', async () => {
    const helpers: FakeHelper[] = [];
    const pool = new SolvePool(() => { const h = new FakeHelper(); helpers.push(h); return h as unknown as Worker; }, 2);
    setFlowSolver(pool);
    const f1 = modelFlow(wingTestExample('2412', 4, 0)), f2 = modelFlow(wingTestExample('0012', 4, 0));
    f1.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true });
    f2.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true });
    expect(helpers.map((h) => h.sent)).toEqual([1, 1]);
    await settle(pool);
    f1.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true });
    f2.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true });
    expect(helpers.map((h) => h.sent)).toEqual([2, 2]);
    await settle(pool);
    expect(f1.solvedElsewhere + f2.solvedElsewhere).toBe(2);
  }, 60000);

  it('a helper that fails: solves are worked out on the spot instead, none lost', async () => {
    const pool = new SolvePool(() => new FakeHelper(true) as unknown as Worker, 2);
    setFlowSolver(pool);
    const f = modelFlow(wingTestExample('2412', 4, 0));
    f.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true });
    await settle(pool);
    f.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true });
    await settle(pool);
    const now = modelFlow(wingTestExample('2412', 4, 0)).load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0]);
    expect(f.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true }).F[1]).toBeCloseTo(now.F[1], 6);
  }, 60000);

  it("a body's panels are made in a helper too: the same flow as made on the spot", async () => {
    const pool = new SolvePool(() => new FakeHelper() as unknown as Worker, 2);
    const body = (p = wingTestExample('2412', 4, 0)) => buildSimScene(p).bodies.find((b) => b.makeFlow)!.makeFlow!();
    const ref = body(), f = body(wingTestExample('2412', 4, 0));
    // a different model object, same shapes: flowOf shares one flow by shape, so take a fresh one for the helper's
    const fresh = new (f.constructor as typeof import('../core/flow').BodyFlow)(f.faces, () => { throw new Error('made here'); }, (f as unknown as { remote: never }).remote);
    const now = ref.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0]);
    setFlowSolver(pool);
    const faces = airLoad(fresh.faces, AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0]);
    expect(fresh.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true }).F[1]).toBeCloseTo(faces.F[1], 9);
    await settle(pool);   // panels back
    fresh.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true });
    await settle(pool);   // wake layout back
    fresh.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true });
    await settle(pool);   // solve back
    expect(fresh.load(AIR, wind, [0, 0, 0], [0, 0, 0], [0, 0, 0], { async: true }).F[1]).toBeCloseTo(now.F[1], 6);
    expect(fresh.buildMs).toBeGreaterThan(0);
  }, 60000);

  it('helpers: cores less two, 1 to 4', () => {
    expect([1, 2, 4, 6, 8, 16].map((c) => helperCount(c))).toEqual([1, 1, 2, 4, 4, 4]);
  });
});
