export default async ({ pg, ev, wait, ok, out }) => {
  const g = (f) => ev(`(${f})(window.__renaissance.store.getState())`);
  await ev(async () => { const { bladedRotorExample } = await import('/src/app/examples.ts'); const s = window.__renaissance.store.getState(); s.loadProject(bladedRotorExample({ joined: false })); s.requestCamera({ kind: 'frame' }); }); await wait(900);
  await pg.keyboard.press('Escape'); await wait(60); await pg.screenshot({ path: `${out}/m0.png` });
  await pg.locator('.row-name', { hasText: /^Cone$/ }).click(); await pg.locator('.row-name', { hasText: /^Blade 30$/ }).click({ modifiers: ['Shift'] }); await wait(400);
  ok('cone + hole + 30 blades selected', await g((s) => s.selection.length) === 32); await pg.screenshot({ path: `${out}/m1.png` });
  ok('guesses the cone as what to join to', await pg.locator('.panel-section', { hasText: 'Join to' }).locator('select').first().evaluate((e) => e.selectedOptions[0].text) === 'Cone');
  await pg.locator('button.primary', { hasText: /Join all 30 to Cone/ }).click(); await wait(200); ok('30 joined', await g((s) => s.project.joints.length) === 30); console.log('notice:', await g((s) => s.notice));
  await pg.locator('.chip', { hasText: '30 boxes' }).first().click(); await wait(200);
  ok('only blades selected: says they are joined to the cone', await pg.locator('button.primary', { hasText: 'All 30 joined to Cone' }).count() === 1);
  const f = pg.locator('.field', { hasText: 'Height (Y)' }).locator('input'); await f.click(); await f.fill('+25'); await f.press('Enter'); await wait(150); ok('+25 makes every blade 25 taller', await g((s) => Object.values(s.project.nodes).filter((n) => n.shape?.height === 125).length) === 30);
  await f.click(); await f.press('ArrowUp'); await wait(80); ok('arrow: +1 each, field follows', await f.inputValue() === '126', await f.inputValue()); await f.press('Escape');
  await f.click(); await f.fill('999'); await f.press('Escape'); await wait(80); ok('Escape changes nothing', await g((s) => s.project.nodes.blade0.shape.height) === 126);
  await wait(300); await pg.screenshot({ path: `${out}/m2.png` });
  await pg.locator('.row-name', { hasText: /^Blade 4$/ }).click(); await wait(250); ok('select alike', await pg.locator('.alike').innerText() === 'Select all 30 like this', await pg.locator('.alike').innerText());
};
