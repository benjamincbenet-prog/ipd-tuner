// Runs the built app in Chromium against an emulated Quest 3.
// Usage: node test/e2e.cjs [live|manual]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), out = process.env.SHOTS;
(async () => {
  const srv = http.createServer((q, r) => { const f = q.url === '/' ? 'index.html' : q.url.slice(1), p = path.join(root, 'dist', path.basename(f));
    if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    r.setHeader('content-type', f.endsWith('js') ? 'text/javascript' : 'text/html'); r.end(fs.readFileSync(p)); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const run = async (moves) => {
    const p = await b.newPage({ viewport: { width: 1600, height: 800 } }), errs = []; p.setDefaultTimeout(10000);
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && errs.push(m.text()));
    await p.addInitScript({ path: path.join(root, 'node_modules/iwer/build/iwer.min.js') });
    await p.addInitScript(() => { window.dev = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); dev.stereoEnabled = true; dev.installRuntime({ forceInstall: true }); });
    await p.goto(`http://localhost:${srv.address().port}/`);
    if (out && moves) await p.screenshot({ path: out + '/landing.png' });
    await p.click('#go').catch(async e => { throw Error('no VR button: ' + await p.textContent('#status') + ' ' + errs.join('; ') + ' ' + e.message.split('\n')[0]); });
    if (out) await p.addStyleTag({ content: '#gl{display:block!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:9999!important}' });
    const S = () => p.evaluate(() => __ipd.s);
    const title = t => p.waitForFunction(t => __ipd.s.title?.includes(t), t);
    const ipd = async mm => { await p.evaluate(v => { dev.ipd = v / 1000; }, mm); if (moves) await p.waitForFunction(v => Math.abs(__ipd.s.live - v) < .05, mm); };
    const trigger = async () => { // a real emulated trigger pull, through the XR input path
      const c = v => p.evaluate(v => dev.controllers.right.updateButtonValue('trigger', v), v);
      await c(1); await p.waitForTimeout(400); await c(0); await p.waitForTimeout(400); };
    const shot = async n => { if (out && moves) { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${n}.png` }); } };
    await title('seat'); await shot('seat'); await trigger();
    for (const [i, v] of [64, 64.4, 63.8, 64.2].entries()) {
      await title(`Round ${i + 1} of 4`); if (moves) await ipd(i % 2 ? 71 : 58);
      await trigger(); await title('sharpest'); if (i === 0) await shot('chart');
      if (moves) await ipd(v); await trigger();
      if (!moves) { await title('What number'); if (out && i === 0) { await p.waitForTimeout(500); await p.screenshot({ path: out + '/manual.png' }); } assert.equal((await S()).manual, true); await p.evaluate(() => { __ipd.press(2); __ipd.press(0); }); }
    }
    await title('Your best setting'); const s = await S();
    if (moves) {
      assert.match(s.title, /64 mm/); assert.equal(s.manual, false); await ipd(61); await shot('result');
      await p.evaluate(() => __ipd.press(0)); await title('left eye'); await shot('left-eye');
      await p.evaluate(() => __ipd.press(0)); await title('right eye'); await p.evaluate(() => __ipd.press(1));
      
      await title('Is the grid'); await shot('grid'); await p.evaluate(() => __ipd.press(0));
      await title('How many lines'); await shot('lines'); await p.evaluate(() => __ipd.press(0));
      await title('right eye is blurry'); await p.evaluate(() => __ipd.press(0));
      for (const t of ['left eye', 'right eye sees', 'Is the grid', 'How many lines']) { await title(t); await p.evaluate(() => __ipd.press(0)); }
      await title('You are set');
    }
    assert.deepEqual(errs, []); console.log(moves ? 'live wheel: ok' : 'manual fallback: ok', s.title, s.picks); await p.close();
  };
  try { await run(process.argv[2] !== 'manual'); } finally { await b.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
