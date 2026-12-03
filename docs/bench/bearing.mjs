// Editing speed with the owner's case (#152/#156): a ball bearing of ~50 separate steel balls between two rings,
// every ball touching both rings, all in a group "Ball Bearing", inside a build with four other parts.
// Usage: node docs/bench/bearing.mjs 'http://localhost:4181/#bench' [profile.cpuprofile]   (TURNED=1: the owner's turned hollow Inlet Cone; TRACE=1: log the moves)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:4181/#bench', profOut = process.argv[3];
const N = +(process.env.BALLS ?? 50);

// --- the build (mm, Y up; bearing axis along Y) ---
const r = 4.9, outerR = 155, wall = 10, pitch = outerR - wall - r;  // balls touch the outer ring's inside and the inner ring's outside
const nodes = {}, children = { root: [] };
const part = (id, name, parentId, shape, pos, extra = {}) => { nodes[id] = { id, name, type: 'part', parentId, position: pos, rotation: [0, 0, 0], visible: true, shape, shell: { hollow: false, wall: 2, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...extra }; (children[parentId ?? 'root'] ??= []).push(id); };
nodes.bb = { id: 'bb', name: 'Ball Bearing', type: 'group', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, collapsed: false }; children.root.push('bb'); children.bb = [];
part('outer', 'Outer Ring', 'bb', { kind: 'cylinder', radius: outerR, length: 12 }, [0, 0, 0], { shell: { hollow: true, wall, openEnds: true }, materialId: 'steel-1018' });
part('inner', 'Inner Ring', 'bb', { kind: 'cylinder', radius: pitch - r, length: 12 }, [0, 0, 0], { shell: { hollow: true, wall, openEnds: true }, materialId: 'steel-1018' });
for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; part('ball' + i, 'Sphere ' + (i + 1), 'bb', { kind: 'sphere', radius: r }, [+(pitch * Math.cos(a)).toFixed(3), 0, +(pitch * Math.sin(a)).toFixed(3)], { materialId: 'steel-1018' }); }
part('body', 'Body A', null, { kind: 'cylinder', radius: 200, length: 300 }, [0, 0, 0], { shell: { hollow: true, wall: 3, openEnds: true } });
part('dome', 'Nose Dome', null, { kind: 'sphere', radius: 200 }, [0, 350, 0], { shell: { hollow: true, wall: 3, openEnds: false } });
if (process.env.TURNED) part('cone', 'Inlet Cone', null, { kind: 'turned', sections: [{ length: 780.5, bottom: 60, top: 180 }] }, [0, -100, 0], { shell: { hollow: true, wall: 4, openEnds: true } });
else part('cone', 'Inlet Cone', null, { kind: 'cone', radiusBottom: 120, radiusTop: 200, length: 120 }, [0, -210, 0], { shell: { hollow: true, wall: 3, openEnds: true } });
part('frame', 'Inlet Frame', null, { kind: 'box', width: 440, height: 20, depth: 440, fillet: 0 }, [0, -290, 0]);
const project = { version: 1, name: 'Bearing bench', nodes, children, customMaterials: [], joints: [], environment: { altitude: 0, airspeed: 20, temperatureOffset: 0 } };

const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 2 });
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message)); pg.on('console', (m) => m.type() === 'error' && console.log('ERR', m.text().slice(0, 300)));
await pg.goto(url); await pg.waitForFunction(() => window.__renaissance?.store && window.__renaissance.camera, null, { timeout: 30000 });
const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
await ev((p) => { const S = window.__renaissance.store.getState(); S.loadProject(p); S.setView?.({ contact: true }); S.requestCamera({ kind: 'frame' }); }, project);
await wait(2500);
const mass = await ev(() => { const n = window.__renaissance.store.getState().project.nodes; return Object.keys(n).length; });
console.log('nodes', mass, 'balls', N, 'pitch', pitch);

const res = await ev(async () => {
  const S = window.__renaissance.store, st = () => S.getState();
  const settle = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const time = async (f, n = 10) => { const a = []; for (let i = 0; i < n; i++) { await new Promise((r) => requestAnimationFrame(r)); const t = performance.now(); f(i); await new Promise((r) => setTimeout(r, 0)); a.push(performance.now() - t); } a.sort((x, y) => x - y); return +a[n >> 1].toFixed(1); };
  const frames = async (n, f) => { const fr = []; let last = performance.now(); for (let i = 0; i < n; i++) { f?.(i); await new Promise(requestAnimationFrame); const t = performance.now(); fr.push(t - last); last = t; } fr.sort((a, b) => a - b); return `median ${fr[n >> 1].toFixed(0)} p95 ${fr[Math.floor(n * 0.95)].toFixed(0)} worst ${fr[n - 1].toFixed(0)}`; };
  const out = {};
  // every task over 50 ms the page does, including work that runs a moment after a change (what follows a pause)
  const longs = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => longs.push(Math.round(e.duration)))).observe({ type: 'longtask' });
  const after = async (f) => { await new Promise((r) => setTimeout(r, 400)); longs.length = 0; f(); await new Promise((r) => setTimeout(r, 600)); return [...longs]; };
  out.hitches_selectGroup = await after(() => st().select(['bb']));
  out.hitches_selectBall = await after(() => st().select(['ball20']));
  out.hitches_selectBallAgain = await after(() => st().select(['ball21']));
  out.hitches_selectNone = await after(() => st().select([]));
  out.selectGroup_ms = await time((i) => st().select(i % 2 ? ['bb'] : ['ball3']), 6);
  st().select(['bb']); await settle();
  out.rename_ms = await time((i) => st().updateNode('ball1', { name: 'S' + i }));
  out.hide_ms = await time((i) => st().updateNode('ball5', { visible: !!(i % 2) }));
  out.dragGroupStep_ms = await time(() => st().live((p) => { p.nodes.bb.position[0] += 0.05; }));
  out.dragGroupFrames = await frames(40, () => st().live((p) => { p.nodes.bb.position[0] += 0.05; }));
  st().select(['ball0']); await settle();
  out.dragBallStep_ms = await time(() => st().live((p) => { p.nodes.ball0.position[1] += 0.05; }));
  out.resizeBallStep_ms = await time(() => st().live((p) => { p.nodes.ball0.shape.radius += 0.001; }));
  out.selectBall_ms = await time((i) => st().select(['ball' + (i % 9 + 1)]));
  // collision check (key I)
  out.collisionCheck_ms = await time(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', code: 'KeyI', bubbles: true })), 4);
  out.overlaps = st().interference?.length;
  st().setInterference(null);
  return out;
});
console.log(JSON.stringify(res, null, 1));

// --- a real mouse drag of the whole bearing by the gizmo's X arrow, side view ---
const toScreen = (w) => ev((w) => { const { camera, size } = window.__renaissance; camera.updateMatrixWorld(); const v = camera.position.clone().set(...w).project(camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * size.width, r.top + (1 - v.y) / 2 * size.height]; }, w);
for (const [label, sel] of (process.env.TURNED ? [['inlet cone', 'cone'], ['group', 'bb']] : [['group', 'bb'], ['one ball', 'ball12']])) {
  await ev((s) => { const S = window.__renaissance.store.getState(); S.select([s]); }, sel);
  await pg.keyboard.press('3'); await wait(1000);
  const p0 = await ev((s) => window.__renaissance.store.getState().project.nodes[s].position, sel);
  const piv = await ev((s) => { const st = window.__renaissance.store.getState(); if (s === 'bb') return [0, 0, 0]; return st.project.nodes[s].position; }, sel);
  const c = await toScreen(piv);
  await ev(() => {
    window.__busy = []; window.__fr = []; window.__run = true; window.__lts = []; window.__lt = new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lts.push([Math.round(e.startTime - window.__t0), Math.round(e.duration)]))); window.__lt.observe({ type: 'longtask' }); window.__t0 = performance.now();
    window.addEventListener('pointermove', () => { const t = performance.now(); setTimeout(() => window.__busy.push(performance.now() - t), 0); }, { capture: true });
    let last = performance.now(); const loop = () => { if (!window.__run) return; const t = performance.now(); window.__fr.push(t - last); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  });
  if (process.env.TRACE) await ev((s) => { window.__tr = []; let last = window.__renaissance.store.getState().project; window.__renaissance.store.subscribe((st) => { if (st.project !== last) { window.__tr.push([Math.round(performance.now()), JSON.stringify(st.project.nodes[s].position)]); last = st.project; } }); }, sel);
  const cdp = profOut ? await pg.context().newCDPSession(pg) : null;
  if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  const t0 = Date.now();
  await pg.mouse.move(c[0] + 70, c[1]); await wait(100); await pg.mouse.down();
  for (let i = 1; i <= 40; i++) { await pg.mouse.move(c[0] + 70 + i * 2, c[1]); await wait(16); }
  await pg.mouse.up(); await wait(200);
  const wall = Date.now() - t0;
  if (cdp) { const { profile } = await cdp.send('Profiler.stop'); fs.writeFileSync(profOut.replace('.cpuprofile', `-${sel}.cpuprofile`), JSON.stringify(profile)); }
  const d = await ev(() => { window.__run = false; window.__lt?.disconnect(); const s = (a) => [...a].sort((x, y) => x - y); const b = s(window.__busy), f = s(window.__fr); return { moves: b.length, stepMedian: +b[b.length >> 1]?.toFixed(1), stepP95: +b[Math.floor(b.length * 0.95)]?.toFixed(1), frames: f.length, frameMedian: +f[f.length >> 1].toFixed(1), frameP95: +f[Math.floor(f.length * 0.95)].toFixed(1), frameWorst: +f.at(-1).toFixed(1), longTasks: window.__lts }; });
  const p1 = await ev((s) => window.__renaissance.store.getState().project.nodes[s].position, sel);
  if (process.env.TRACE) console.log('trace', JSON.stringify(await ev(() => window.__tr)));
  console.log('real drag', label, JSON.stringify({ ...d, wallMs: wall, moved: [p0, p1] }));
  await pg.keyboard.press('Meta+z'); await wait(300);
}
await b.close();
