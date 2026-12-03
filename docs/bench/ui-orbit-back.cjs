// The camera never stays stuck after a drag (owner: "when i press g and i exit out of it i cant move my mouse"): start a resize
// drag, press G mid-drag (the handles vanish), Esc, release; then an orbit drag on empty space must still turn the view.
const { chromium } = require('playwright');
(async () => {
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1512, height: 860 } });
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await pg.goto('http://localhost:1420'); await pg.waitForFunction(() => window.__renaissance?.store && window.__renaissance.camera, null, { timeout: 60000 });
const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
const toScreen = (w) => ev((w) => { const { camera } = window.__renaissance; camera.updateMatrixWorld(); const v = camera.position.clone().set(...w).project(camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, w);
const cam = () => ev(() => window.__renaissance.camera.position.toArray().map((x) => Math.round(x)));
await ev(() => { const s = window.__renaissance.store.getState(); s.newProject(); const a = s.addPart('box', { name: 'A', shape: { kind: 'box', width: 40, height: 40, depth: 40, fillet: 0 }, position: [0, 20, 0] }); s.select([a]); s.setView({ gizmo: 'size' }); s.requestCamera({ kind: 'view', dir: [0, 0.3, 1] }); });
await wait(1500);
const h = await toScreen([20, 20, 0]);
await pg.mouse.move(h[0], h[1]); await wait(200); await pg.mouse.down(); await pg.mouse.move(h[0] + 30, h[1]); await wait(100);
await pg.keyboard.press('g'); await wait(200); await pg.keyboard.press('Escape'); await wait(100);
await pg.mouse.up(); await wait(300);
const c0 = await cam();
await pg.mouse.move(800, 600); await pg.mouse.down(); for (let i = 1; i <= 10; i++) { await pg.mouse.move(800 + 20 * i, 600); await wait(20); } await pg.mouse.up(); await wait(600);
const c1 = await cam();
console.log(JSON.stringify(c0) !== JSON.stringify(c1) ? 'ok   view still turns after G mid-drag' : 'FAIL view stuck after G mid-drag', JSON.stringify(c0), JSON.stringify(c1));
await b.close();
})();
