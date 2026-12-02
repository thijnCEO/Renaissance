// How good is the lift of a wing, and how much does it depend on where the panels happen to fall? (REPORT=1)
import { it } from 'vitest';
import { wingTestExample } from '../app/examples';
import { modelFlow } from '../sim/airFaces';
import { initCuts } from '../core/cuts';
import type { Part, Project } from '../core/model';
import type { PanelMesh } from '../core/panel';
import type { Vec3 } from '../core/math';
const on = (globalThis as { process?: { env: Record<string, string> } }).process?.env.REPORT ? it : it.skip;
const a = (4 * Math.PI) / 180, d = [Math.cos(a), Math.sin(a), 0].map((x) => x * 20) as Vec3;
function measure(p: Project) {
  const f = modelFlow(p), l = f.load({ rho: 1.225, mu: 1.789e-5 }, d, [0, 0, 0], [0, 0, 0], [0, 0, 0]);
  return { CL: (-Math.sin(a) * l.F[0] + Math.cos(a) * l.F[1]) / 66.15, CD: (Math.cos(a) * l.F[0] + Math.sin(a) * l.F[1]) / 66.15, f: f as unknown as { mesh: PanelMesh; solveMs: number; rejected: number; bin: (d: number[], s: number[]) => { layout: { wakes: unknown[] } } } };
}
on('wing accuracy', { timeout: 600000 }, async () => {
  await initCuts();
  for (const [c, h] of [['0012', 0], ['2412', 0], [null, 0]] as const) {
    const t = performance.now(), m = measure(wingTestExample(c, 4, h)), g = m.f.mesh;
    const span = new Set(Array.from({ length: g.count }, (_, i) => Math.round(g.c[3 * i + 2] * 1000))).size;
    let asp = 0; for (let i = 0; i < g.count; i++) { const v = g.v, o = 9 * i, L = [0, 3, 6].map((k) => Math.hypot(v[o + k] - v[o + (k + 3) % 9], v[o + k + 1] - v[o + (k + 3) % 9 + 1], v[o + k + 2] - v[o + (k + 3) % 9 + 2])); asp += Math.max(...L) ** 2 / (2 * g.a[i]); }
    console.log('WING', c ?? 'flat', `CL ${m.CL.toFixed(3)} CD ${m.CD.toFixed(4)} panels ${g.count} spanwise places ${span} mean aspect ${(asp / g.count).toFixed(1)} wakes ${m.f.bin(d.map((x) => x / 20), [0, 0, 0]).layout.wakes.length} ${(performance.now() - t).toFixed(0)} ms (solve ${m.f.solveMs.toFixed(0)})`);
  }
  for (const h of [1, 2, 3]) {
    const r: number[] = [];
    for (const dx of [0, 0.5, 1, -1, 3, -2.3, 2.1]) { const p = wingTestExample('2412', 4, h); for (const n of Object.values(p.nodes) as Part[]) if (n.cutFrom) n.position = [n.position[0] + dx, n.position[1], n.position[2] + dx / 3]; r.push(measure(p).CL); }
    const mean = r.reduce((x, y) => x + y, 0) / r.length;
    console.log('WING', h, 'holes', r.map((x) => x.toFixed(3)).join(' '), `mean ${mean.toFixed(3)} spread ±${((100 * (Math.max(...r) - Math.min(...r))) / 2 / mean).toFixed(0)} %`);
  }
});
