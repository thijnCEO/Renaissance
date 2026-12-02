export default async ({ pg, ev, wait, ok, toScreen, out }) => {
  const g = (f) => ev(`(${f})(window.__renaissance.store.getState())`);
  await g((s) => { s.newProject(); const solid = { hollow: false, wall: 1, openEnds: false };
    s.addPart('cylinder', { id: 'pole', parentId: null, name: 'Pole', shape: { kind: 'cylinder', radius: 10, length: 160 }, shell: solid, position: [-70, 20, 0] });
    s.addPart('cylinder', { id: 'tube', parentId: null, name: 'Tube', shape: { kind: 'cylinder', radius: 30, length: 100 }, shell: { hollow: true, wall: 3, openEnds: true }, position: [0, 0, 0], rotation: [0, 0, 20] });
    s.addPart('box', { id: 'wall', parentId: null, name: 'Wall', shape: { kind: 'box', width: 10, height: 120, depth: 80, fillet: 0 }, position: [140, 0, 0] });
    s.select([]); s.requestCamera({ kind: 'view', dir: [0, 0.15, 1] }); }); await wait(1000);
  await pg.locator('.row-name', { hasText: /^Pole$/ }).click(); await pg.locator('.row-name', { hasText: /^Tube$/ }).click({ modifiers: ['Meta'] }); await wait(250);
  console.log('status:', await pg.locator('.panel-section', { hasText: 'Fit inside' }).locator('[role=status]').innerText()); await pg.screenshot({ path: `${out}/f1.png` });
  const f = pg.locator('.field', { hasText: 'Gap all round' }).locator('input'); await f.click(); await f.fill('4'); await f.press('Enter'); await pg.locator('button.primary', { hasText: 'Put Pole in Tube' }).click(); await wait(300);
  console.log('status:', await pg.locator('.panel-section', { hasText: 'Fit inside' }).locator('[role=status]').innerText(), '| notice:', await g((s) => s.notice)); await pg.screenshot({ path: `${out}/f2.png` });
  ok('tube Ø34 = 20 + 2×4 + 2×3 wall', await g((s) => s.project.nodes.tube.shape.radius) === 17);
  // drag the tube's X arrow into the wall
  await g((s) => { s.deleteNodes(['pole']); s.updateNode('tube', { rotation: [0, 0, 0] }); s.select([]); s.requestCamera({ kind: 'view', dir: [0, 0, 1] }); }); await wait(900); await g((s) => s.select(['tube'])); await wait(100);
  const drag = async (dx, meta) => { const p = await g((s) => s.project.nodes.tube.position); const c = await toScreen(p); if (meta) await pg.keyboard.down('Meta'); await pg.mouse.move(c[0] + 70, c[1]); await wait(80); await pg.mouse.down(); const px = (await toScreen([p[0] + 100, p[1], p[2]]))[0] - c[0]; for (let i = 1; i <= 25; i++) { await pg.mouse.move(c[0] + 70 + (px * dx / 100) * i / 25, c[1]); await wait(12); } await wait(60); await pg.screenshot({ path: `${out}/f3${meta ? 'm' : ''}.png` }); const label = await pg.locator('.gizmo-readout').allInnerTexts(); await pg.mouse.up(); if (meta) await pg.keyboard.up('Meta'); await wait(120); return [await g((s) => s.project.nodes.tube.position[0]), label.join()]; };
  const a = await drag(190, false); ok('stops flush against the wall (135 − 17 = 118)', Math.abs(a[0] - 118) < 0.06, a);
  const b = await drag(60, false); ok('next drag is blocked too', Math.abs(b[0] - 118) < 0.06, b);
  const c = await drag(60, true); ok('⌘ goes through', c[0] > 160, c);
};
