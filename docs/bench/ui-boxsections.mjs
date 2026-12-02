export default async ({ pg, ev, wait, ok, toScreen, out }) => {
  const g = (f) => ev(`(${f})(window.__renaissance.store.getState())`), shape = () => g((s) => s.project.nodes.b.shape);
  await g((s) => { s.newProject(); s.addPart('box', { id: 'b', parentId: null, name: 'Block', shape: { kind: 'box', width: 120, height: 50, depth: 60, fillet: 0 } }); s.select([]); s.requestCamera({ kind: 'home' }); }); await wait(900);
  await pg.locator('.row-name', { hasText: /^Block$/ }).click(); await wait(100); await pg.locator('button', { hasText: 'Put a line' }).click();
  const c = await toScreen([20, 25, 10]); await pg.mouse.move(c[0] + 3, c[1]); await wait(60); await pg.mouse.move(c[0], c[1]); await wait(150); await pg.screenshot({ path: `${out}/b1.png` }); await pg.mouse.click(c[0], c[1]); await wait(250);
  let s = await shape(); ok('line across X at 80 mm', s.kind === 'stacked' && s.axis === 0 && Math.abs(s.sections[0].length - 80) < 1.1, JSON.stringify(s.sections.map((x) => x.length)));
  ok('the shorter section is picked', await ev(() => window.__renaissance.store.getState().activeSection.i) === 1);
  const f = (name) => pg.locator('.panel-section', { hasText: 'Sections' }).locator('.field', { hasText: name }).first().locator('input'), type = async (n, v) => { await f(n).click(); await f(n).fill(v); await f(n).press('Enter'); await wait(120); };
  await type('Y size', '20'); await pg.locator('.chip', { hasText: '−Y side' }).click(); await wait(150); s = await shape(); ok('step on the top only', s.sections[1].bottom.u === -15 || s.sections[1].bottom.v === -15, JSON.stringify(s.sections[1].bottom)); await pg.screenshot({ path: `${out}/b2.png` });
  await pg.locator('.chip', { hasText: 'a wedge' }).click(); await wait(200); await pg.screenshot({ path: `${out}/b3.png` });
  await pg.locator('button', { hasText: 'Cut off before it' }).click(); await wait(250); ok('cut off: a box and a wedge', await g((x) => x.project.nodes.b.shape.kind === 'box' && x.project.nodes[x.selection[0]].shape.kind === 'stacked'));
  // home
  await pg.mouse.move(1000, 600); await ev(() => { const c = window.__renaissance.camera; c.position.set(90000, 90000, 90000); window.__renaissance.invalidate(3); }); await pg.mouse.move(1010, 600); await wait(500);
  await pg.keyboard.down('d'); await wait(400); await pg.keyboard.up('d'); await wait(400); ok('lost: “Back to the model” appears', await pg.locator('.lost').count() === 1); await pg.keyboard.press('h'); await wait(1000); ok('H brings it back', await pg.locator('.lost').count() === 0 && (await ev(() => window.__renaissance.camera.position.length())) < 2000); await pg.screenshot({ path: `${out}/b4.png` });
};
