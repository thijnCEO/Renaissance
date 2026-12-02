import { chromium } from 'playwright-core';
const out = process.argv[2];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 1 });
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message)); pg.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log('ERR', m.text().slice(0, 400)));
await pg.goto('http://localhost:1420'); await pg.waitForFunction(() => window.__renaissance?.store && window.__renaissance.camera);
const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
const pos = (id) => ev((id) => window.__renaissance.store.getState().project.nodes[id]?.position, id);
const name = (id) => ev((id) => window.__renaissance.store.getState().project.nodes[id]?.name, id);
const ok = (l, c, x = '') => console.log(c ? 'ok  ' : 'FAIL', l, x);
// screen position of a world point
const toScreen = (w) => ev((w) => { const { camera, size } = window.__renaissance; camera.updateMatrixWorld(); const v = camera.position.clone().set(...w).project(camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * size.width, r.top + (1 - v.y) / 2 * size.height]; }, w);
await ev(async () => { const { bladedRotorExample } = await import('/src/app/examples.ts'); const s = window.__renaissance.store.getState(); s.loadProject(bladedRotorExample()); s.requestCamera({ kind: 'frame' }); });
await wait(1200); await pg.screenshot({ path: `${out}/1-framed.png` });
// rename in the list
await pg.locator('.row-name', { hasText: /^Blade 3$/ }).dblclick(); await pg.keyboard.type('Long blade'); await pg.keyboard.press('Enter'); await wait(60);
ok('rename in list', await name('blade2') === 'Long blade', await name('blade2'));
await pg.locator('.row-name', { hasText: /^Blade 4$/ }).dblclick(); await pg.keyboard.type('nope'); await pg.keyboard.press('Escape'); await wait(60);
ok('escape keeps name', await name('blade3') === 'Blade 4');
// rename in inspector, one undo step
await pg.locator('.row-name', { hasText: /^Post|Stand post$/ }).click(); const past0 = await ev(() => window.__renaissance.store.getState().past.length);
await pg.locator('.name-input').click(); await pg.keyboard.type('Tower'); await pg.keyboard.press('Enter'); await wait(60);
ok('rename in inspector, one undo step', await name('post') === 'Tower' && await ev(() => window.__renaissance.store.getState().past.length) === past0 + 1);
// drag the X arrow of the gizmo
await pg.keyboard.press('3'); await wait(900);
await pg.screenshot({ path: `${out}/2-side.png` });
const p0 = await pos('post'); const c = await toScreen(p0);
await pg.mouse.move(c[0] + 70, c[1]); await wait(80); await pg.mouse.down(); for (let i = 1; i <= 20; i++) { await pg.mouse.move(c[0] + 70 + i * 4, c[1]); await wait(10); }
await pg.screenshot({ path: `${out}/3-drag.png` }); await pg.mouse.up(); await wait(150); const p1 = await pos('post');
ok('drag along X (stops at the shaft’s stopper, 5.5 mm on)', Math.abs(p1[0] - p0[0] - 5.5) < 0.2 && p1[1] === p0[1], JSON.stringify([p0, p1]));
await pg.keyboard.press('Meta+z'); await wait(100); ok('undo drag', JSON.stringify(await pos('post')) === JSON.stringify(p0));
// orbit (drag empty space) redraws
const cam0 = await ev(() => window.__renaissance.camera.position.toArray()); await pg.mouse.move(1000, 620); await pg.mouse.down(); for (let i = 0; i < 10; i++) { await pg.mouse.move(1000 + i * 10, 620); await wait(16); } await pg.mouse.up(); await wait(500);
ok('orbit', JSON.stringify(cam0) !== JSON.stringify(await ev(() => window.__renaissance.camera.position.toArray())));
// play / reset
await pg.keyboard.press('0'); await wait(800); await pg.keyboard.press('Escape'); const still = await pg.screenshot();
await pg.keyboard.press('Space'); await wait(Number(process.env.PLAY ?? 6000)); console.log('play bar:', (await pg.locator('.playbar').innerText()).replace(/\n/g, ' ')); await pg.screenshot({ path: `${out}/4-play.png` });
await pg.keyboard.press('Shift+Space'); await wait(600); await pg.mouse.move(760, 845); await wait(100); await pg.screenshot({ path: `${out}/5-reset.png` });
const moved = await ev(() => 0); void moved; void still;
const idle = await ev(async () => { const g = window.__renaissance.gl, f = g.info.render.frame; await new Promise((r) => setTimeout(r, 1000)); return g.info.render.frame - f; }); ok('idle draws nothing', idle === 0, idle);
if (process.env.EXTRA) { const m = await import(process.env.EXTRA); await m.default({ pg, ev, wait, pos, name, ok, toScreen, out }); }
await b.close();
