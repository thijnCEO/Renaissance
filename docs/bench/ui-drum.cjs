const { chromium } = require('playwright');
(async () => {
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1512, height: 860 } });
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await pg.goto('http://localhost:1420'); await pg.waitForFunction(() => window.__renaissance?.store && window.__renaissance.camera, null, { timeout: 60000 });
const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms), ok = (l, c, x = '') => console.log(c ? 'ok  ' : 'FAIL', l, x);
const toScreen = (w) => ev((w) => { const { camera } = window.__renaissance; camera.updateMatrixWorld(); const v = camera.position.clone().set(...w).project(camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, w);
await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject(window.__renaissance.examples.find((e) => e.id === 'lines').build()); s.requestCamera({ kind: 'frame' }); }); await wait(1500);
await pg.keyboard.press('Shift+N'); await wait(300); await pg.locator('.component', { hasText: 'Dyneema' }).click(); await wait(200);
let s = await toScreen([-300 + 631 * Math.sin(0.349), 1200 - 631 * Math.cos(0.349), 31]); await pg.mouse.click(s[0], s[1]); await wait(200);
s = await toScreen([100, 1160, 110]); await pg.keyboard.down('Shift'); await pg.mouse.click(s[0], s[1]); await pg.keyboard.up('Shift'); await wait(400);
const l = await ev(() => window.__renaissance.store.getState().project.lines.at(-1));
ok('line wound on a round part by ⇧-click', !!l.drum && l.b.part === 'post', JSON.stringify({ b: l.b.part, drum: l.drum && { r: Math.round(l.drum.radius * 10) / 10, side: l.drum.side }, length: l.length }));
await pg.screenshot({ path: process.argv[2] + '/d1.png' }); await b.close();
})();
