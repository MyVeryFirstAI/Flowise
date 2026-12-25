// Functional checks for the render module on dev/render.html (server must run):
//   node tools/dev-render-checks.mjs [--port 8102]
// 1. draw-call / triangle overhead of sky + weather + fx + post per tier   2. adaptive resolution with a fake clock
// 3. env relay (renderer ↔ sky ↔ weather)   4. WebGL context loss and restore.   Exits non-zero on failure.
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const portAt = process.argv.indexOf('--port'), port = portAt >= 0 ? process.argv[portAt + 1] : '8102';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const problems = [];
page.on('console', (m) => {
  if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('ReadPixels')) problems.push(`[${m.type()}] ${m.text().slice(0, 300)}`);
});
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
await page.goto(`http://localhost:${port}/dev/render.html?manual=1&hud=0&quality=medium`);
await page.waitForFunction(() => window.__r?.ready === true, null, { timeout: 120000 });
const failures = [];
const expect = (ok, what) => { if (!ok) failures.push(what); };

// 1. overhead of the render module alone (harness geometry hidden)
const overhead = await page.evaluate(() => {
  const { G, renderer, fx } = __r;
  const hidden = G.scene.children.filter((c) => !['sky', 'weather', 'fx'].includes(c.name));
  for (const c of hidden) c.visible = false;
  const out = {};
  for (const tier of ['low', 'medium', 'high']) {
    __r.setQuality(tier); __r.setEnv('dusk'); __r.setWeather('ash'); fx.clear(); __r.step(60, 1 / 30);
    const idle = { ...renderer.stats };
    __r.burst('fire'); __r.burst('levelup'); fx.telegraph({ x: 0, z: 4, r: 3, dur: 2 }); __r.step(3, 1 / 30);
    out[tier] = { idleCalls: idle.calls, busyCalls: renderer.stats.calls, busyTriangles: renderer.stats.triangles };
  }
  for (const c of hidden) c.visible = true;
  __r.setQuality('medium'); __r.setWeather('none'); fx.clear();
  return out;
});
console.log('overhead', JSON.stringify(overhead));
expect(overhead.low.busyCalls <= 10 && overhead.high.busyCalls <= 20, 'render module overhead above 20 draw calls');

// 2. adaptive resolution: frame time improves with lower resolution, then sits inside the hysteresis band
const adaptive = await page.evaluate(() => {
  const { G, renderer } = __r;
  const log = [];
  const off = G.events.on('quality:changed', (p) => log.push(`event:${p.tier}`));
  const realNow = performance.now;
  let clock = realNow.call(performance);
  performance.now = () => clock;
  const run = (frames, msOf) => {
    let last = `${renderer.quality}@${renderer.scale}`;
    for (let i = 0; i < frames; i++) {
      const ms = msOf(renderer.scale);
      clock += ms; renderer.render(ms / 1000);
      const cur = `${renderer.quality}@${renderer.scale}`;
      if (cur !== last) { log.push(`f${i}:${cur}`); last = cur; }
    }
  };
  renderer.setQuality('auto');
  const start = renderer.quality;
  run(700, (scale) => 10 + 16 * scale * scale);      // 26 ms at full resolution, 19.2 ms at scale 0.76
  const settled = renderer.scale;
  run(400, () => 19);                                 // inside the band: nothing may change
  const held = renderer.scale;
  performance.now = realNow;
  off();
  const mode = renderer.mode;
  renderer.setQuality('medium');
  return { log, start, settled, held, mode };
});
console.log('adaptive', JSON.stringify(adaptive));
expect(adaptive.mode === 'auto', 'mode is not auto');
expect(adaptive.settled < 1 && adaptive.settled >= 0.6, 'resolution scale did not drop under load');
expect(adaptive.held === adaptive.settled, 'scale changed inside the hysteresis band');

// 3. env relay
const relay = await page.evaluate(() => {
  const { G, renderer, sky, weather } = __r;
  renderer.applyEnv({ preset: 'storm', weather: 'rain' });
  const a = { fog: G.scene.fog.density, sun: sky.sun.intensity, kind: weather.kind, lightning: sky.state.lightning };
  weather.set('snow');                                 // a later weather beat …
  sky.applyEnv({ preset: 'storm', weather: 'rain', fogDensity: 0.03 }, 2);   // … survives an unrelated env blend
  __r.step(2, 3);                                      // both blends finish
  const b = { fog: G.scene.fog.density, kind: weather.kind, exposure: renderer.postfx.params.exposure };
  sky.applyEnv({ preset: 'dusk', weather: 'ash' });
  const c = { kind: weather.kind, fog: G.scene.fog.density };
  weather.set('none'); __r.step(2);
  return { a, b, c };
});
console.log('relay', JSON.stringify(relay));
expect(relay.a.kind === 'rain' && relay.a.lightning === 1 && Math.abs(relay.a.fog - 0.0145) < 1e-6, 'renderer.applyEnv did not reach sky/weather');
expect(relay.b.kind === 'snow' && Math.abs(relay.b.fog - 0.03) < 1e-4, 'env blend overrode the weather beat or missed the fog target');
expect(relay.c.kind === 'ash', 'instant preset did not set its weather');

// 4. context loss and restore
await page.evaluate(() => { window.__ext = __r.renderer.three.getContext().getExtension('WEBGL_lose_context'); window.__ext.loseContext(); });
await page.waitForTimeout(200);
await page.evaluate(() => { __r.step(3); window.__ext.restoreContext(); });
await page.waitForTimeout(500);
const restored = await page.evaluate(() => {
  __r.setEnv('sunrise'); __r.faceSun(25); __r.burst('light');
  const s = __r.step(4);
  return { lost: __r.renderer.three.getContext().isContextLost(), calls: s.calls };
});
console.log('context', JSON.stringify(restored));
expect(!restored.lost && restored.calls > 20, 'rendering did not resume after context restore');
await page.screenshot({ path: 'dev/out/render-context-restored.png' });

for (const e of await page.evaluate(() => __r.errors)) problems.push(`[window] ${e}`);
if (problems.length) failures.push(...new Set(problems));
console.log(failures.length ? `FAILED:\n${failures.join('\n')}` : 'all render checks passed');
await browser.close();
process.exit(failures.length ? 1 : 0);
