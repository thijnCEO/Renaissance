export default async ({ pg, ev, wait, ok, out }) => {
  const g = (f) => ev(`(${f})(window.__renaissance.store.getState())`), play = (f) => ev(`(${f})(window.__renaissance.sim.usePlay.getState())`);
  await g((s) => { s.newProject(); s.select([]); }); await wait(200);
  await pg.locator('[title^="Components: real"]').click(); await wait(200); await pg.screenshot({ path: `${out}/p1.png` });
  await pg.locator('.components .search').fill('servo'); await wait(100); ok('search finds both servos', await pg.locator('.component').count() === 2);
  await pg.locator('.component', { hasText: 'SG90' }).click(); await wait(900); ok('SG90 placed as a group with its device', await g((s) => s.project.devices.length === 1 && s.project.nodes[s.selection[0]].component === 'sg90'));
  await pg.mouse.move(900, 600); await pg.locator('.components .icon-button').click(); await wait(200); await pg.screenshot({ path: `${out}/p2.png` }); ok('its data sheet in the inspector', (await pg.locator('.panel-section', { hasText: 'Numbers from' }).innerText()).includes('1.8 kg·cm'));
  await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject(window.__renaissance.examples.find((e) => e.id === 'components').build()); s.requestCamera({ kind: 'home' }); }); await wait(900);
  await pg.mouse.click(1120, 330); await pg.keyboard.press('Escape'); await pg.keyboard.press('Space'); await pg.waitForFunction(() => window.__renaissance.sim.usePlay.getState().status === 'playing'); await wait(1500);
  let r = await play((s) => s.drives.map((d) => [Math.round(d.angle * 10) / 10, Math.round(d.rpm)])); ok('servo holds near 40°, motor at half speed', Math.abs(r[0][0] - 39.3) < 1 && Math.abs(r[1][1] - 110) < 3, JSON.stringify(r)); await pg.screenshot({ path: `${out}/p3.png` });
  const sl = pg.locator('.drive input[type=range]').first(); const bb = await sl.boundingBox(), at = (d) => bb.x + 8 + ((bb.width - 16) * (d + 60)) / 120; await pg.mouse.move(at(40), bb.y + bb.height / 2); await pg.mouse.down(); await pg.mouse.move(at(-30), bb.y + bb.height / 2, { steps: 12 }); await pg.mouse.up(); await wait(1500); r = await play((s) => s.drives[0].angle); ok('slider moves the servo', r < -25 && r > -35, r); ok('nothing in the model changed', await g((s) => s.project.devices[0].set) === 40);
  r = await play((s) => s.drives.filter((d) => d.rates).map((d) => d.rates.map((v) => Math.round(v))));
  const rpm = await play((s) => s.drives[1].rpm); ok('gyro on the wheel reads its speed: rpm × 6 °/s about Z', Math.abs(Math.abs(r[0][2]) - Math.abs(rpm) * 6) < 8 && Math.abs(r[0][0]) < 2, JSON.stringify(r)); ok('gyro readouts shown', (await pg.locator('.gyro-now').count()) === 2);
  await pg.locator('.drive', { hasText: 'Pololu' }).locator('.link').click(); await wait(1500); ok('switched off: the motor runs down', Math.abs(await play((s) => s.drives[1].rpm)) < 60, await play((s) => s.drives[1].rpm));
};
