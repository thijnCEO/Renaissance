import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:1420', shot = process.argv[3];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 2 });
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message)); pg.on('console', (m) => m.type() === 'error' && console.log('ERR', m.text().slice(0, 300)));
await pg.goto(url); await pg.waitForFunction(() => window.__renaissance?.store && window.__renaissance.camera, null, { timeout: 30000 });
console.log('gpu', await pg.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
const res = await pg.evaluate(async () => {
  const { bladedRotorExample } = await import('/src/app/examples.ts');
  const S = window.__renaissance.store, st = () => S.getState();
  st().loadProject(bladedRotorExample());
  st().select(Object.keys(st().project.nodes)); st().pattern(st().selection, 3, { kind: 'linear', step: [0, 0, 600] });
  st().select([]); st().requestCamera({ kind: 'frame' });
  await new Promise((r) => setTimeout(r, 2500));
  const settle = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  // busy time, not waiting time: sync work + React commits + the next drawn frame's script
  const time = async (f, n = 10) => { const a = []; for (let i = 0; i < n; i++) { await new Promise((r) => requestAnimationFrame(r)); const t = performance.now(); f(i); await new Promise((r) => setTimeout(r, 0)); a.push(performance.now() - t); } a.sort((x, y) => x - y); return +a[n >> 1].toFixed(1); };
  const frames = async (n, f) => { const fr = []; let last = performance.now(); for (let i = 0; i < n; i++) { f?.(i); await new Promise(requestAnimationFrame); const t = performance.now(); fr.push(t - last); last = t; } fr.sort((a, b) => a - b); return `median ${fr[n >> 1].toFixed(0)} p95 ${fr[Math.floor(n * 0.95)].toFixed(0)} worst ${fr[n - 1].toFixed(0)}`; };
  const out = { parts: Object.keys(st().project.nodes).length };
  st().select(['blade0']); await settle();
  out.rename_ms = await time((i) => st().updateNode('blade1', { name: 'B' + i }));
  out.dragStep_ms = await time(() => st().live((p) => { p.nodes.blade0.position[0] += 0.5; }));
  out.resizeStep_ms = await time(() => st().live((p) => { p.nodes.blade0.shape.height += 0.5; }));
  out.select_ms = await time((i) => st().select(['blade' + (i % 9 + 1)]));
  out.selectCone_ms = await time((i) => st().select([i % 2 ? 'cone' : 'blade2']));
  out.hover_ms = await time((i) => st().setHoverBody(i % 2 ? 'blade3' : 'blade4'));
  out.hide_ms = await time((i) => st().updateNode('blade5', { visible: !!(i % 2) }));
  st().select(['blade0']); await settle();
  out.dragFrames = await frames(60, () => st().live((p) => { p.nodes.blade0.position[0] += 0.2; }));
  const cam = window.__renaissance.camera;
  out.orbitFrames = await frames(90, () => { cam.position.x += 2; window.__renaissance.invalidate?.(); });
  out.idleFrames = await frames(60); const g = window.__renaissance.gl; if (g) { const f0 = g.info.render.frame; await new Promise((r) => setTimeout(r, 1000)); out.drawnPerIdleSecond = g.info.render.frame - f0; }
  return out;
});
console.log(JSON.stringify(res, null, 1));
if (shot) await pg.screenshot({ path: shot });
// play
const play = await pg.evaluate(async () => {
  const { play, usePlay, activeSim, reset } = window.__renaissance.sim;
  const S = window.__renaissance.store; S.getState().select([]);
  const once = async () => {
    // the page's own frames, from pressing Play until 6 s after it runs
    const fr = []; let last = performance.now(), start = null; const t0 = last; play();
    while (start === null || performance.now() - start < 6000) { await new Promise(requestAnimationFrame); const t = performance.now(); fr.push(t - last); last = t; if (start === null && activeSim()) start = t; if (t - t0 > 90000) break; }
    const s = [...fr].sort((a, b) => a - b), r = { prepareMs: Math.round(start - t0), simTimeAfter6s: +(activeSim()?.time ?? 0).toFixed(2), pace: usePlay.getState().pace, medianFrame: +s[s.length >> 1].toFixed(1), worstFrame: Math.round(s.at(-1)), error: usePlay.getState().error };
    reset(); await new Promise((r) => setTimeout(r, 300)); return r;
  };
  return [await once(), await once()];
});
console.log('play', JSON.stringify(play));
await b.close();
