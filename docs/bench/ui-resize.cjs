// Resize stops where parts touch (owner #141): two boxes 30 mm apart, drag the first one's right-hand width handle far past
// the second with the real mouse; its right face must stop at the second's left face. node ui-resize.cjs <shots dir>
const { chromium } = require('playwright');
(async () => {
const out = process.argv[2];
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 1 });
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await pg.goto('http://localhost:1420'); await pg.waitForFunction(() => window.__renaissance?.store && window.__renaissance.camera, null, { timeout: 60000 });
const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
const ok = (l, c, x = '') => console.log(c ? 'ok  ' : 'FAIL', l, x);
const toScreen = (w) => ev((w) => { const { camera } = window.__renaissance; camera.updateMatrixWorld(); const v = camera.position.clone().set(...w).project(camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, w);
await ev(() => { const s = window.__renaissance.store.getState(); s.newProject();
  const a = s.addPart('box', { name: 'A', shape: { kind: 'box', width: 40, height: 40, depth: 40, fillet: 0 }, position: [0, 20, 0] });
  s.addPart('box', { name: 'B', shape: { kind: 'box', width: 40, height: 40, depth: 40, fillet: 0 }, position: [90, 20, 0] });
  s.select([a]); s.setView({ gizmo: 'size' }); s.requestCamera({ kind: 'view', dir: [0, 0.3, 1] }); });
await wait(1500);
const a = await ev(() => Object.values(window.__renaissance.store.getState().project.nodes).find((n) => n.name === 'A').id);
const h = await toScreen([20, 20, 0]), far = await toScreen([200, 20, 0]);
await pg.mouse.move(h[0], h[1]); await wait(200); await pg.mouse.down();
for (let i = 1; i <= 20; i++) { await pg.mouse.move(h[0] + ((far[0] - h[0]) * i) / 20, h[1] + ((far[1] - h[1]) * i) / 20); await wait(30); }
await pg.screenshot({ path: `${out}/resize-dragging.png` });
await pg.mouse.up(); await wait(300);
const n = await ev((a) => window.__renaissance.store.getState().project.nodes[a], a);
const right = n.position[0] + n.shape.width / 2;
ok('right face stopped at B (x = 70)', Math.abs(right - 70) < 0.2, `width ${n.shape.width}, right face at ${right.toFixed(2)}`);
await b.close();
})();
