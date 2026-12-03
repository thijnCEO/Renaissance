// #149: Play on a page left open across a deploy. Serve a copy of the built site on 4190 (cp -r dist /tmp/site && cd /tmp/site && python3 -m http.server 4190),
// then: node docs/bench/play-stale.cjs /tmp/site remove   (old build's physics file gone: Play says why, not "unexpectedly")
//       node docs/bench/play-stale.cjs /tmp/site keep     (deploys keep the last builds' files: Play works)
const pw = require('playwright'); const fs = require('fs'); const path = require('path');
const dir = process.argv[2], removeOld = process.argv[3] === 'remove';
(async () => {
  const b = await pw.chromium.launch(); const pg = await b.newPage({ viewport: { width: 1400, height: 850 } });
  await pg.goto('http://localhost:4190/#bench'); await pg.waitForFunction(() => window.__renaissance?.store, null, { timeout: 60000 });
  // a deploy while the page is open: a new index.html (new script names); with the old policy the old files go
  const idx = path.join(dir, 'index.html'), html = fs.readFileSync(idx, 'utf8');
  fs.writeFileSync(idx, html.replace(/index-([\w-]+)\.js/, 'index-NEWBUILD.js'));
  const gone = [];
  if (removeOld) for (const f of fs.readdirSync(path.join(dir, 'assets'))) if (/^simWorker/.test(f)) { fs.renameSync(path.join(dir, 'assets', f), path.join(dir, 'assets', f + '.gone')); gone.push(f); }
  const r = await pg.evaluate(async () => {
    const R = window.__renaissance; R.store.getState().loadProject(R.examples.find((e) => e.id === 'pin-hinge').build());
    await new Promise((r) => setTimeout(r, 500)); await R.sim.play();
    const t0 = performance.now(); while (performance.now() - t0 < 6000) { await new Promise((r) => setTimeout(r, 200)); if (R.sim.usePlay.getState().error) break; }
    return { status: R.sim.usePlay.getState().status, error: R.sim.usePlay.getState().error, time: R.sim.activeSim()?.time };
  });
  console.log(removeOld ? 'old files removed:' : 'old files kept:', JSON.stringify(r));
  fs.writeFileSync(idx, html); for (const f of gone) fs.renameSync(path.join(dir, 'assets', f + '.gone'), path.join(dir, 'assets', f));
  await b.close();
})();
