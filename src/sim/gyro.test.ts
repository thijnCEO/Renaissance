// A spinning thing resists being tipped (owner #99: "gyros … ACTUALLY work like real life counterparts").
import { beforeAll, describe, expect, it } from 'vitest';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { initPhysics, Simulation } from './runtime';
import { buildSimScene } from './simScene';

beforeAll(async () => { await initPhysics(); });
const add = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'shape'>) => { p.nodes[x.id] = { name: x.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'ss-304', massOverride: null, ...x } as Part; p.children[ROOT].push(x.id); };
const free = (p: Project) => { const sc = buildSimScene(p); return { s: new Simulation(sc, { gravity: 0, ground: false, air: null }), b: sc.bodies[0] }; };

describe('spinning bodies in empty space', () => {
  it('a plate spun about its middle axis turns over, again and again, as in real life; about the other two it doesn’t', () => {
    const p = emptyProject(); add(p, { id: 'plate', shape: { kind: 'box', width: 100, height: 60, depth: 5, fillet: 0 } });
    // moments about x (long way) < y … here: x smallest, z largest, y in the middle
    const flips = (w: [number, number, number], ax: number) => { const { s, b } = free(p); s.spin(b.id, w); let n = 0, sign = 1; for (let i = 0; i < 300; i++) { s.advance(0.02); const r = s.bodyRotation(b.id), v = s.bodyState(b.id).omega, q = r.clone().invert(); const o = { x: v[0], y: v[1], z: v[2] }; const ix = q.w * o.x + q.y * o.z - q.z * o.y, iy = q.w * o.y + q.z * o.x - q.x * o.z, iz = q.w * o.z + q.x * o.y - q.y * o.x, iw = -q.x * o.x - q.y * o.y - q.z * o.z; const body = [ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y, iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z, iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x]; if (Math.sign(body[ax]) !== sign && Math.abs(body[ax]) > 5) { sign = Math.sign(body[ax]); n++; } } s.dispose(); return n; };
    expect(flips([0.05, 30, 0.05], 1)).toBeGreaterThan(3);
    expect(flips([30, 0.05, 0.05], 0)).toBe(0); expect(flips([0.05, 0.05, 30], 2)).toBe(0);
  });
  it('a tipped spinning disc wobbles at the textbook rate, and keeps its angular momentum', () => {
    const p = emptyProject(); add(p, { id: 'disc', shape: { kind: 'cylinder', radius: 40, length: 4 } });
    const { s, b } = free(p); s.spin(b.id, [2, 60, 0]);
    // L stays; the disc's axis goes round L at |L| / I⊥ (I⊥ = its smaller moment)
    const I = [...b.principal].sort((x, y) => x - y), Lx = I[0] * 2, Ly = I[2] * 60, L = Math.hypot(Lx, Ly), rate = L / I[0];
    let turned = 0, last: number | null = null;
    const T = 0.5, dt = 0.002;
    for (let t = 0; t < T - 1e-9; t += dt) {
      s.advance(dt);
      const q = s.bodyRotation(b.id), ax = [2 * (q.x * q.y - q.w * q.z), 1 - 2 * (q.x * q.x + q.z * q.z), 2 * (q.y * q.z + q.w * q.x)];
      // direction of the axis round L, seen along L
      const l = [Lx / L, Ly / L, 0], d = ax[0] * l[0] + ax[1] * l[1], e = [ax[0] - d * l[0], ax[1] - d * l[1], ax[2]], a = Math.atan2(e[2], e[0] * l[1] - e[1] * l[0]);
      if (last !== null) turned += Math.atan2(Math.sin(a - last), Math.cos(a - last));
      last = a;
    }
    expect(Math.abs(turned) / T / rate).toBeGreaterThan(0.97); expect(Math.abs(turned) / T / rate).toBeLessThan(1.03);
    s.dispose();
  });
});
