export default async ({ pg, ev, wait, ok, out }) => {
  const st = (f) => ev(`(${f})(window.__renaissance.store.getState())`), w = (sel) => pg.locator(sel).first().boundingBox().then((b) => b && Math.round(b.width));
  await ev(() => { const s = window.__renaissance.store.getState(); s.select(['blade0', 'blade1', 'cone']); s.groupSelection(); }); await wait(100);
  const c0 = await w('canvas'); await pg.mouse.click(1000, 500); await pg.keyboard.press('l'); await wait(150); const c1 = await w('canvas'); await pg.keyboard.press('p'); await wait(200); const c2 = await w('canvas');
  ok('L and P hide the panels, the view grows', c1 > c0 && c2 > c1, [c0, c1, c2]); await pg.screenshot({ path: `${out}/6-full.png` });
  await pg.keyboard.press('\\'); await wait(200); ok('\\ brings both back', await w('canvas') === c0);
  const s = await pg.locator('.splitter.left').boundingBox(); await pg.mouse.move(s.x + 3, 300); await pg.mouse.down(); await pg.mouse.move(s.x + 93, 300, { steps: 5 }); await pg.mouse.up(); await wait(100); ok('drag the edge: list 90 px wider', Math.abs(await w('.sidebar.left') - 338) < 3, await w('.sidebar.left'));
  await pg.locator('.row-name', { hasText: /^Blade 5$/ }).click(); await pg.locator('.row-name', { hasText: /^Blade 9$/ }).click({ modifiers: ['Shift'] }); ok('shift-click selects the range', await st((s) => s.selection.length) === 5); await wait(150);
  await pg.screenshot({ path: `${out}/7-range.png` });
  await pg.locator('.row-name', { hasText: /^Blade 6$/ }).click(); await pg.locator('.section-title', { hasText: /^Warp/ }).click(); await wait(60); ok('section folds', await pg.locator('button', { hasText: 'Add a warp point' }).count() === 0);
  await pg.locator('.row-name', { hasText: /^Blade 7$/ }).click(); await wait(60); ok('…and stays folded for the next part', await pg.locator('button', { hasText: 'Add a warp point' }).count() === 0);
  await pg.mouse.click(1000, 640); await st((s) => s.select(['blade1'])); await ev(() => window.__renaissance.store.getState().setAllCollapsed(true)); await wait(60);
  await pg.keyboard.press('Enter'); await wait(80); await pg.keyboard.type('Found me'); await pg.keyboard.press('Enter'); await wait(80); ok('Enter renames, opening its group', await st((s) => s.project.nodes.blade1.name) === 'Found me');
  await pg.locator('[title="Fold all groups"]').click(); await wait(60); ok('fold all', await pg.locator('.row-name', { hasText: 'Found me' }).count() === 0);
  await pg.locator('.attitude').hover(); await pg.locator('.attitude .fold').click(); await wait(100); await pg.screenshot({ path: `${out}/8-small.png` });
  await pg.reload(); await pg.waitForFunction(() => window.__renaissance?.camera); await wait(400); ok('layout remembered after reload', Math.abs(await w('.sidebar.left') - 338) < 3 && await pg.locator('.attitude.small').count() === 1);
};
