// Play speed with the air on the built site: an example from the list, Play, then simulated time against wall-clock time.
// Session 11 (owner #131, flow solves in other threads): the folded Humboldt dropping and swinging its wings out.
//   npm run build && npx vite preview --port 4179
//   node play-air.mjs http://localhost:4179 humboldt-folded 30
// Prints the simulated time every 2 s of wall time and the mean pace. On a Mac with Chrome it uses the real graphics chip;
// elsewhere the bundled Chromium (software drawing: compare runs on the same machine only).
import { createRequire } from 'module';
let pw; try { pw = await import('playwright-core'); } catch { pw = createRequire(import.meta.url)('playwright'); }   // the container's copy (NODE_PATH=$(npm root -g))
const mac = process.platform === 'darwin';
const b = await pw.chromium.launch(mac ? { channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] } : {});
const pg = await b.newPage({ viewport: { width: 1400, height: 850 } });
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
const [url, example = 'humboldt-folded', secs = '30'] = process.argv.slice(2);
await pg.goto(url); await pg.waitForSelector('canvas'); await pg.waitForTimeout(800);
await pg.selectOption('.examples', example); await pg.waitForTimeout(1500);
const t0 = Date.now();
await pg.keyboard.press('Space');
await pg.waitForSelector('.play-time', { timeout: 120000 });
const ready = (Date.now() - t0) / 1000, t1 = Date.now();
console.log(`${example}: Play ready after ${ready.toFixed(1)} s`);
const rows = [];
while ((Date.now() - t1) / 1000 < +secs) {
  await pg.waitForTimeout(2000);
  const sim = parseFloat(await pg.locator('.play-time').innerText());
  const wall = (Date.now() - t1) / 1000;
  rows.push([wall, sim]);
  console.log(`  wall ${wall.toFixed(1).padStart(5)} s   simulated ${sim.toFixed(2).padStart(6)} s`);
}
const [w, s] = rows.at(-1);
console.log(`mean pace ${(s / w).toFixed(3)}× real time; first 2 simulated s reached at ${(rows.find((r) => r[1] >= 2)?.[0] ?? NaN).toFixed(1)} s wall`);
if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT });
await b.close();
