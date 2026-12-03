// Lines placed on their own (owner #136), driven by the real mouse: lay one down loose on the floor, pick it by clicking
// it, drag its loose end onto a part (tied there, the length kept), drag the other end past its reach (the tie holds, it
// stays 500 mm), untie, make it shorter, draw one tied at one end with its other end loose on the floor, then Play.
// node docs/bench/ui-loose-lines.cjs <shots dir>   with the dev server on 1420 (npx vite --port 1420).
const { chromium } = require('playwright');
(async () => {
const out = process.argv[2] || '.';
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 1 });
let errors = 0;
pg.on('pageerror', (e) => { errors++; console.log('PAGEERROR', e.message); }); pg.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log('ERR', m.text().slice(0, 300)));
await pg.goto('http://localhost:1420'); await pg.waitForFunction(() => window.__renaissance?.store && window.__renaissance.camera, null, { timeout: 60000 });
const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
let fails = 0;
const ok = (l, c, x = '') => { if (!c) fails++; console.log(c ? 'ok  ' : 'FAIL', l, x); };
const toScreen = (w) => ev((w) => { const { camera } = window.__renaissance; camera.updateMatrixWorld(); const v = camera.position.clone().set(...w).project(camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, w);
const lines = () => ev(() => JSON.parse(JSON.stringify(window.__renaissance.store.getState().project.lines ?? [])));
const len = (pts) => pts.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1], q[2] - pts[i][2]), 0);
const drag = async (from, to) => {
  const a = await toScreen(from), z = await toScreen(to);
  await pg.mouse.move(a[0], a[1]); await wait(120); await pg.mouse.down(); await wait(60);
  for (let k = 1; k <= 16; k++) { await pg.mouse.move(a[0] + ((z[0] - a[0]) * k) / 16, a[1] + ((z[1] - a[1]) * k) / 16); await wait(30); }
  await wait(120); await pg.mouse.up(); await wait(400);
};
const pickLineKind = async () => {
  await pg.locator('button', { hasText: /^Components$/ }).first().click(); await wait(300);
  await pg.locator('.component', { hasText: 'Dyneema' }).first().click(); await wait(300);
};

// a block (100 wide, 40 high) and a post 200 tall
await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject({ version: 1, name: 'Loose lines', nodes: {}, children: { root: [] }, customMaterials: [], joints: [], environment: { altitude: 0, airspeed: 20, temperatureOffset: 0 } });
  s.addPart('box', { id: 'block', parentId: null, position: [300, 20, 0] }); s.updateNode('block', { name: 'Block', shape: { kind: 'box', width: 100, height: 40, depth: 100, fillet: 0 } });
  s.addPart('cylinder', { id: 'post', parentId: null, position: [-250, 100, 0] }); s.updateNode('post', { name: 'Post', shape: { kind: 'cylinder', radius: 6, length: 200 } });
  s.select([]); s.requestCamera({ kind: 'view', dir: [0, 0.7, 1] }); });
await wait(900);
await ev(() => window.__renaissance.store.getState().requestCamera({ kind: 'frame' })); await wait(900);

// lay one down: Components → the line → a click on the floor
await pickLineKind();
let c = await toScreen([-150, 0, 120]); await pg.mouse.click(c[0], c[1]); await wait(500);
let L = await lines();
ok('a click on the floor lays the line down loose: both ends loose, 500 mm, on the floor', L.length === 1 && L[0].a.free && L[0].b.free && Math.abs(L[0].length - 500) < 0.1 && Math.abs(len(L[0].lay) - 500) < 0.1 && L[0].lay.every((q) => q[1] >= 0.99 && q[1] < 1.5), JSON.stringify(L[0]).slice(0, 300));
ok('…and it is picked: the panel shows the line', (await pg.locator('.inspector .section-title', { hasText: 'Dyneema' }).count()) > 0 && (await pg.locator('.inspector', { hasText: 'End A loose' }).count()) > 0);
await pg.screenshot({ path: `${out}/ll1-laid.png` });

// click empty floor: it is let go; click the line itself: picked again
c = await toScreen([0, 0, -300]); await pg.mouse.click(c[0], c[1]); await wait(300);
ok('click elsewhere: no line picked', (await pg.locator('.inspector', { hasText: 'End A loose' }).count()) === 0);
const mid = L[0].lay[12]; c = await toScreen(mid); await pg.mouse.click(c[0], c[1]); await wait(300);
ok('click the line: picked', (await pg.locator('.inspector', { hasText: 'End A loose' }).count()) > 0);

// drag end b onto the block's top: tied there, the line still 500 long, end a still loose
await drag(L[0].lay.at(-1), [300, 40, 0]);
L = await lines();
ok('drag the loose end onto the block: tied to it there', L[0].b.part === 'block' && !L[0].b.free && L[0].a.free && Math.abs(L[0].b.point[1] - 20) < 0.5, JSON.stringify(L[0].b));
ok('…and it is still 500 mm long', Math.abs(L[0].length - 500) < 0.5, L[0].length);
await pg.screenshot({ path: `${out}/ll2-tied.png` });

// drag end a far away (beyond 500 from the tie): the tie holds, the line lies straight toward the pull, 500 long
await drag(L[0].a.point, [-450, 1, 300]);
L = await lines();
const tie = [300 + L[0].b.point[0], 20 + L[0].b.point[1], L[0].b.point[2]];
ok('pull the other end past its reach: the tie holds and the line stays 500 mm, straight', L[0].b.part === 'block' && Math.abs(L[0].length - 500) < 0.5 && Math.abs(Math.hypot(L[0].a.point[0] - tie[0], L[0].a.point[1] - tie[1], L[0].a.point[2] - tie[2]) - 500) < 1, JSON.stringify([L[0].a.point, tie, L[0].length]));

// shorter: 300 mm, the loose end comes in
const field = pg.locator('.inspector .field', { hasText: 'Length' }).locator('input');
await field.fill('300'); await field.press('Enter'); await wait(400);
L = await lines();
ok('length 300: the loose end comes in, the tie stays', Math.abs(L[0].length - 300) < 0.5 && L[0].b.part === 'block' && Math.abs(Math.hypot(L[0].a.point[0] - tie[0], L[0].a.point[1] - tie[1], L[0].a.point[2] - tie[2]) - 300) < 1, L[0].length);
ok('…its own weight shown (Dyneema 1.8 g/m × 300 mm = 0.54 g)', (await pg.locator('.inspector .stat', { hasText: 'Weighs' }).innerText()).includes('0.54'));

// untie: loose where it was
await pg.locator('.inspector button', { hasText: 'Untie from Block' }).click(); await wait(400);
L = await lines();
ok('Untie: both ends loose, it lies where it was', L[0].a.free && L[0].b.free && Math.hypot(L[0].b.point[0] - tie[0], L[0].b.point[1] - tie[1], L[0].b.point[2] - tie[2]) < 0.5, JSON.stringify(L[0].b));
await pg.keyboard.press('Control+z'); await wait(300);
ok('undo: tied again', (await lines())[0].b.part === 'block');

// one tied at the top of the post, its other end loose on the floor
await pickLineKind();
c = await toScreen([-250, 195, 6]); await pg.mouse.click(c[0], c[1]); await wait(300);
c = await toScreen([-100, 0, 250]); await pg.mouse.click(c[0], c[1]); await wait(500);
L = await lines();
const l2 = L[1];
ok('tied to the post, the floor clicked: its other end lies loose there', l2 && l2.a.part === 'post' && l2.b.free && Math.abs(l2.b.point[1] - 1) < 0.5, JSON.stringify(l2 && [l2.a, l2.b, l2.length]));
await pg.screenshot({ path: `${out}/ll3-from-post.png` });

// Play: the loose lines fall and drape by their own weight
await pg.locator('.hud-button', { hasText: 'Play' }).first().click(); await wait(2500);
const sim = await ev(() => { const s = window.__renaissance.sim?.activeSim?.(); return s ? s.lines.map((r) => ({ id: r.id, n: r.path.length, first: r.path[0], lowest: Math.min(...r.path.map((q) => q[1])), broken: r.broken })) : null; });
await pg.screenshot({ path: `${out}/ll4-play.png` });
await pg.keyboard.press('Space'); await wait(300);
ok('Play runs them as lines with their own weight (chains), none snapped, none through the floor', !!sim && sim.length === 2 && sim.every((r) => r.n > 3 && !r.broken && r.lowest > -2), JSON.stringify(sim));
const hung = sim && sim.find((r) => r.id === l2.id);
ok('…the one from the post still starts at its tie (195 mm up) and hangs down to the floor', !!hung && Math.abs(hung.first[1] - 195) < 3 && hung.lowest < 3, JSON.stringify(hung));
ok('no page errors', errors === 0);
console.log(fails ? `${fails} FAILED` : 'all ok');
await b.close();
})();
