// Section lines in any direction (owner #113, #142), driven by the real mouse and keys.
// node docs/bench/ui-sections-any.cjs <shots dir>   with the dev server on 1420 (npx vite --port 1420).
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
const part = (id) => ev((id) => JSON.parse(JSON.stringify(window.__renaissance.store.getState().project.nodes[id] ?? null)), id);
const hover = () => ev(() => JSON.parse(JSON.stringify(window.__renaissance.useSplitHover?.getState().at ?? null)));
// the status bar's total: worked out from the real solid (the Inspector's Mass still reads the plain shape: kernel, engine track)
const mass = async () => { const t = await pg.locator('.statusbar span', { hasText: 'Mass' }).first().innerText(); return parseFloat(t.replace(/[^0-9.]/g, '')); };
const view = async (dir) => { await ev((d) => window.__renaissance.store.getState().requestCamera({ kind: 'view', dir: d }), dir); await wait(900); };
const putLine = () => pg.locator('button', { hasText: /^Put a line$/ }).click();

// a wheel Ø 80, 20 thick, lying flat (its axis up)
await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject({ version: 1, name: 'Lines any way', nodes: {}, children: { root: [] }, customMaterials: [], joints: [], environment: { altitude: 0, airspeed: 20, temperatureOffset: 0 } });
  s.addPart('cylinder', { id: 'wheel', parentId: null, position: [0, 10, 0] }); s.updateNode('wheel', { shape: { kind: 'cylinder', radius: 40, length: 20 } }); s.select(['wheel']); });
await view([0, 1, 0.001]);                                          // from above: face-on
const m0 = await mass();
await putLine(); await wait(200);
ok('Put a line → picking', await ev(() => window.__renaissance.store.getState().splitPick === 'wheel'));
let c = await toScreen([1.5, 20, 6]); await pg.mouse.move(c[0], c[1]); await wait(150); await pg.mouse.move(c[0] + 1, c[1]); await wait(250);
let h = await hover();
ok('face-on: the line runs across the face (a line in any direction), snapped to the middle', h && !h.native && Math.abs(h.dir[1]) < 1e-6 && Math.abs(h.x) < 1e-6 && h.snap === 'its middle', JSON.stringify(h));
await pg.screenshot({ path: `${out}/sa1-face-on-hover.png` });
await pg.mouse.click(c[0] + 1, c[1]); await wait(400);
let w = await part('wheel');
ok('click: one set, one line through the middle, the wheel itself unchanged', w.slices?.length === 1 && w.slices[0].at.length === 1 && Math.abs(w.slices[0].at[0]) < 1e-6 && Math.abs((await mass()) - m0) < 1e-6, JSON.stringify(w.slices));
const chip = async (set, k) => { const c = pg.locator('.slice-set').nth(set).locator('.chip').nth(k); if (!(await c.getAttribute('class')).includes(' on')) await c.click(); await wait(150); };
ok('the new line picks a section', await ev(() => window.__renaissance.store.getState().activeSlice?.i === 1));
await chip(0, 1);
await pg.locator('.slice-set button', { hasText: 'Delete section' }).click(); await wait(500);
const m1 = await mass();
ok('delete one half: a half-wheel, mass halves', Math.abs(m1 / m0 - 0.5) < 0.003, `${m0} → ${m1}`);
await pg.screenshot({ path: `${out}/sa2-half-wheel.png` });
await pg.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z'); await wait(400);
ok('undo: the whole wheel again', Math.abs((await mass()) - m0) < 1e-6);

// turned: [ twice = 30°, a second set
await putLine(); await wait(150);
c = await toScreen([10, 20, -12]); await pg.mouse.move(c[0], c[1]); await wait(150);
await pg.keyboard.press('['); await pg.keyboard.press('['); await wait(250);
h = await hover();
ok('[ [ turns the line 30° while placing', h && !h.native && await ev(() => window.__renaissance.store.getState().splitTurn === 30), JSON.stringify(h));
await pg.screenshot({ path: `${out}/sa3-turned-30.png` });
await pg.mouse.click(c[0], c[1]); await wait(400);
w = await part('wheel');
ok('a second set at 30° to the first', w.slices?.length === 2 && Math.abs(Math.abs(w.slices[0].dir[0] * w.slices[1].dir[0] + w.slices[0].dir[2] * w.slices[1].dir[2]) - Math.cos(Math.PI / 6)) < 1e-4, JSON.stringify(w.slices.map((s) => s.dir)));
// type its angle
const angle = pg.locator('.slice-set').nth(1).locator('input').first();
await angle.fill('45'); await angle.press('Enter'); await wait(400);
w = await part('wheel');
ok('typed angle 45°: the lines turn', Math.abs(Math.abs(w.slices[0].dir[0] * w.slices[1].dir[0] + w.slices[0].dir[2] * w.slices[1].dir[2]) - Math.cos(Math.PI / 4)) < 1e-4, JSON.stringify(w.slices[1].dir));
// drag the round handle round the part: the lines turn, in 15° steps, one undo step
await chip(1, 0); await wait(300);
const lab = await pg.locator('.dim-label', { hasText: 'drag round to turn' }).boundingBox();
ok('the picked set shows a turn handle', !!lab);
if (lab) {
  // the other end's handle (this one may sit under the attitude panel): mirrored through the line's middle
  const w1 = (await part('wheel')).slices[1], [mx, my] = await toScreen([w1.dir[0] * w1.at[0], 20, w1.dir[2] * w1.at[0]]);
  let hx = lab.x - 14, hy = lab.y + 24; const [cx, cy] = await toScreen([0, 20, 0]);
  if (hx < 460 && hy > 540) { hx = 2 * mx - hx; hy = 2 * my - hy; }
  const a0 = Math.atan2(hy - cy, hx - cx), R = Math.hypot(hx - cx, hy - cy), before = (await part('wheel')).slices[1].dir, past = await ev(() => window.__renaissance.store.getState().past.length);
  await pg.mouse.move(hx, hy); await pg.mouse.down();
  for (let k = 1; k <= 10; k++) { const a = a0 + (k / 10) * (32 * Math.PI) / 180; await pg.mouse.move(cx + R * Math.cos(a), cy + R * Math.sin(a)); await wait(30); }
  await pg.mouse.up(); await wait(400);
  const after = (await part('wheel')).slices[1].dir, turned = (Math.acos(Math.min(1, Math.abs(before[0] * after[0] + before[2] * after[2]))) * 180) / Math.PI;
  ok('dragging the handle 32° turns the lines 30° (15° steps)', Math.abs(turned - 30) < 0.01, `${turned.toFixed(2)}°`);
  ok('…as one undo step', (await ev(() => window.__renaissance.store.getState().past.length)) === past + 1);
  await pg.screenshot({ path: `${out}/sa3b-dragged.png` });
  await pg.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z'); await wait(300);
}
// make its picked section 1.5× as long
await chip(1, 1);
const len = pg.locator('.slice-set').nth(1).locator('.field', { hasText: 'Length' }).locator('input');
const L0 = parseFloat(await len.inputValue());
await len.fill(String(+(L0 * 1.5).toFixed(3))); await len.press('Enter'); await wait(500);
ok('a section made 1.5× as long: the part gets heavier', (await mass()) > m0 * 1.05, `${L0} mm → ${L0 * 1.5}; ${m0} → ${await mass()}`);
await pg.screenshot({ path: `${out}/sa4-stretched.png` });

// from the side: a line across its length, as before (its own sections)
await ev(() => { const s = window.__renaissance.store.getState(); s.updateNode('wheel', { slices: undefined }); s.select(['wheel']); });
await view([0, 0.001, 1]); await wait(200);
await putLine(); await wait(150);
c = await toScreen([20, 13, 40]); await pg.mouse.move(c[0], c[1]); await wait(150); await pg.mouse.move(c[0] + 1, c[1]); await wait(250);
h = await hover();
ok('seen from the side: a line across its length (its own sections)', h && h.native, JSON.stringify(h));
await pg.mouse.click(c[0] + 1, c[1]); await wait(400);
w = await part('wheel');
ok('→ a turned part with 2 sections', w.shape.kind === 'turned' && w.shape.sections.length === 2, JSON.stringify(w.shape));

// any shape: a ball, sawn off at a slant
await ev(() => { const s = window.__renaissance.store.getState(); s.addPart('sphere', { id: 'ball', parentId: null, position: [150, 40, 0] }); s.select(['ball']); s.requestCamera({ kind: 'frame' }); }); await wait(900);
await putLine(); await wait(150);
c = await toScreen([150 + 15, 40, 40]); await pg.mouse.move(c[0], c[1]); await wait(150);
await pg.keyboard.press('Shift+['); await wait(200);
await pg.mouse.click(c[0], c[1]); await wait(400);
const ball = await part('ball');
ok('a ball takes a line too (turned 5°)', ball.slices?.length === 1, JSON.stringify(ball.slices));
await chip(0, 0);
const nBefore = await ev(() => Object.keys(window.__renaissance.store.getState().project.nodes).length);
await pg.locator('.slice-set button', { hasText: 'Cut off after it' }).click(); await wait(500);
const s5 = await ev(() => { const s = window.__renaissance.store.getState(); return { n: Object.keys(s.project.nodes).length, sel: s.selection }; });
const cutOff = await part(s5.sel[0]);
ok('Cut off after it: the ball is two parts, each keeping its own side', s5.n === nBefore + 1 && JSON.stringify(cutOff.slices[0].keep) === '[1,1]' && JSON.stringify((await part('ball')).slices[0].keep) === '[0,0]');
await pg.screenshot({ path: `${out}/sa5-ball-sawn.png` });
// Play: the cut pieces and the stretched/halved parts fall as what they are
await pg.locator('.hud-button', { hasText: 'Play' }).first().click(); await wait(3000);
const t = await ev(() => window.__renaissance.sim?.usePlay?.getState?.().time ?? null);
await pg.screenshot({ path: `${out}/sa6-play.png` });
await pg.keyboard.press('Space'); await wait(300);
ok('Play runs with them', errors === 0, `t = ${t}`);
ok('no page errors', errors === 0);
console.log(fails ? `${fails} FAILED` : 'all ok');
await b.close();
})();
