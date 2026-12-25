// Drives dev/render.html with Playwright and writes screenshots to dev/out/.
//   node tools/dev-render.mjs [env|weather|fx|materials|biomes|perf|all] [--port 8102] [--quality medium]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// playwright is installed globally (resolved through NODE_PATH, which only CommonJS honours)
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dev', 'out');
fs.mkdirSync(out, { recursive: true });
const args = process.argv.slice(2);
const what = args.find((a) => !a.startsWith('--')) ?? 'all';
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const port = opt('port', '8102'), quality = opt('quality', 'medium');
const only = opt('only', null)?.split(',') ?? null;
const want = (group) => what === 'all' || what === group;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const problems = [];
page.on('console', (m) => {
  if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('ReadPixels')) problems.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));

await page.goto(`http://localhost:${port}/dev/render.html?manual=1&hud=0&quality=${quality}`);
await page.waitForFunction(() => window.__r?.ready === true, null, { timeout: 120000 });

const shot = async (name) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: path.join(out, `render-${name}.png`) });
};
const run = (fn, arg) => page.evaluate(fn, arg);
const lists = await run(() => ({ env: __r.ENV_PRESETS, weather: __r.WEATHER, fx: __r.FX_TYPES, biomes: __r.BIOMES }));
const pick = (list) => (only ? list.filter((x) => only.includes(x)) : list);

if (want('env')) {
  for (const env of pick(lists.env)) {
    await run((e) => { __r.setEnv(e); __r.setWeather('none'); __r.faceSun(22); __r.step(3); }, env);
    await shot(`env-${env}`);
    await run(() => { __r.faceSun(165, 5.4, 0.2); __r.step(2); });
    await shot(`env-${env}-back`);
  }
}

if (want('weather')) {
  const envFor = { ash: 'dusk', rain: 'storm', snow: 'overcast', blizzard: 'blizzard', fireflies: 'night', mist: 'fogday',
    embers: 'gloom', leaves: 'dawn', spores: 'twilight', none: 'dusk' };
  for (const kind of pick(lists.weather)) {
    if (kind === 'none') continue;
    await run(({ kind, env }) => { __r.setEnv(env); __r.setWeather(kind, 1); __r.faceSun(60, 5.4, 0.14); __r.step(120, 1 / 30); }, { kind, env: envFor[kind] });
    await shot(`weather-${kind}`);
  }
  await run(() => { __r.setWeather('none'); __r.step(150, 1 / 30); });
}

if (want('fx')) {
  await run(() => { __r.setEnv('moonlit'); __r.setWeather('none'); __r.look(200, 4.0, 0.16); __r.fx.clear(); __r.step(2); });
  for (const type of pick(lists.fx)) {
    await run((t) => { __r.fx.clear(); __r.burst(t); __r.step(5, 1 / 30); }, type);
    await shot(`fx-${type}`);
  }
  if (!only) {
    // telegraphs at three stages, ring, beam, trail, flash
    await run(() => {
      const { fx, hero } = __r, p = hero.position;
      fx.clear();
      fx.telegraph({ x: p.x + 4.5, z: p.z - 4, r: 2.6, dur: 2, shape: 'circle' });
      fx.telegraph({ x: p.x, z: p.z, r: 5, dur: 2, shape: 'cone', yaw: 3.5, arc: 1.2, color: 0xffb030 });
      fx.telegraph({ x: p.x - 3, z: p.z + 1, dur: 2, shape: 'line', yaw: 3.0, width: 1.6, length: 9, color: 0x9a6cff });
      __r.look(190, 8.5, 0.7); __r.step(36, 1 / 30);
    });
    await shot('fx-telegraph-mid');
    await run(() => { __r.step(26, 1 / 30); });
    await shot('fx-telegraph-flash');
    await run(() => {
      const { fx, hero, THREE } = __r, p = hero.position;
      fx.clear();
      fx.ring(new THREE.Vector3(p.x, p.y, p.z - 3), { r0: 0.3, r1: 4, dur: 0.8, color: 0xffd890 });
      fx.beam(new THREE.Vector3(p.x - 4, p.y + 1.2, p.z - 1), new THREE.Vector3(p.x + 3, p.y + 2.4, p.z - 6), { dur: 0.6, color: 0x9ad0ff, width: 0.4, jag: 0.5 });
      fx.beam(new THREE.Vector3(p.x + 3, p.y + 1.2, p.z - 1), new THREE.Vector3(p.x + 5, p.y + 1.6, p.z - 8), { dur: 0.6, color: 0xff8040, width: 0.3 });
      fx.light(new THREE.Vector3(p.x, p.y + 1, p.z - 3), { color: 0xffc070, intensity: 30, dist: 12, dur: 1.2 });
      __r.step(9, 1 / 30);
    });
    await shot('fx-ring-beam-light');
    await run(() => {
      const { fx, hero } = __r;
      fx.clear();
      const blade = hero.getObjectByName('blade');
      const handle = fx.trail(blade, { color: 0xffd9a0, life: 0.3 });
      __r.look(200, 3.2, 0.2);
      for (let i = 0; i < 14; i++) { hero.rotation.y = 1.6 + i * 0.2; blade.rotation.z = -0.8 + i * 0.09; __r.step(1, 1 / 60); }
      handle.stop();
      __r.step(1, 1 / 60);
    });
    await shot('fx-trail');
    await run(() => { __r.hero.rotation.y = 0; __r.fx.clear(); __r.fx.flash(0xffe0a0, 0.5); __r.step(3, 1 / 30); });
    await shot('fx-flash');
    await run(() => { __r.fx.clear(); __r.step(2); });
  }
}

if (want('biomes')) {
  await run(() => { __r.setEnv('overcast'); __r.setWeather('none'); __r.fx.clear(); });
  for (const biome of pick(lists.biomes)) {
    await run((b) => { __r.setBiome(b); __r.look(-48, 6.5, 0.42); __r.step(2); }, biome);
    await shot(`biome-${biome}`);
  }
  await run(() => { __r.setBiome('meadow'); });
}

if (want('materials')) {
  await run(() => { __r.setEnv('overcast'); __r.setWeather('none'); __r.look(180, 3.6, 0.35); __r.hero.visible = false; __r.halfling.visible = false; __r.step(2); });
  await shot('materials-row');
  await run(() => { __r.hero.visible = true; __r.halfling.visible = true; __r.look(55, 9, 0.2); __r.step(2); });
  await shot('materials-hut');
}

if (want('perf')) {
  for (const tier of ['low', 'medium', 'high']) {
    const r = await run((t) => {
      __r.setQuality(t); __r.setEnv('dusk'); __r.setWeather('ash'); __r.faceSun(22); __r.step(3);
      __r.burst('fire'); __r.burst('levelup');
      const ms = __r.timeFrames(12);
      const s = __r.renderer.stats;
      return { tier: t, ms: Math.round(ms), calls: s.calls, triangles: s.triangles, size: `${s.width}x${s.height}`, fx: { ...__r.fx.stats } };
    }, tier);
    console.log(JSON.stringify(r));
  }
}

const pageErrors = await run(() => __r.errors);
for (const e of pageErrors) problems.push(`[window] ${e}`);
console.log(problems.length ? `PROBLEMS (${problems.length}):\n${[...new Set(problems)].join('\n')}` : 'no console errors');
await browser.close();
