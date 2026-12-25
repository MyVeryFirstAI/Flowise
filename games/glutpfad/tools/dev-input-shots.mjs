// Screenshots of the touch layout (dev/input.html) on a phone and a tablet viewport.
// Usage: node tools/dev-input-shots.mjs [port]   → dev/out/input-*.png
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');   // resolves the global install via NODE_PATH
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dev', 'out');
fs.mkdirSync(out, { recursive: true });
const port = Number(process.argv[2] || 8106);
const base = `http://localhost:${port}/dev/input.html`;

const SHOTS = [
  { name: 'phone-human', vp: [844, 390], q: 'nodbg=1&class=human&level=3&ember=35' },
  { name: 'phone-elf-full', vp: [844, 390], q: 'nodbg=1&class=elf&level=8&ember=100&prompt=1', press: ['ability1', 'ability2'] },
  { name: 'phone-dwarf-bright', vp: [844, 390], q: 'nodbg=1&class=dwarf&level=1&bright=1&ember=70', press: ['ability1'] },
  { name: 'phone-lefty', vp: [844, 390], q: 'nodbg=1&class=human&level=8&lefty=1&prompt=1&ember=60' },
  { name: 'tablet-human', vp: [1180, 820], q: 'nodbg=1&class=human&level=8&ember=100&prompt=1', press: ['ability2'] },
  { name: 'small-phone', vp: [667, 375], q: 'nodbg=1&class=dwarf&level=8&prompt=1&ember=50' },
  // camera framing (bright scene, deterministic steps)
  { name: 'cam-follow', vp: [844, 390], q: 'nodbg=1&class=human&level=8&bright=1', setup: 'place(60, 56, 0.5)' },
  { name: 'cam-wall', vp: [844, 390], q: 'nodbg=1&class=human&level=8&bright=1', setup: 'place(60, 70.2, Math.PI)' },
  { name: 'cam-lock', vp: [844, 390], q: 'nodbg=1&class=dwarf&level=8&bright=1', setup: 'place(60, 58, 0); G.cam.lockOn(G.actors[1]); T.step(1/60, 150)' },
  { name: 'cam-aim', vp: [844, 390], q: 'nodbg=1&class=elf&level=8&bright=1', setup: 'place(60, 56, 0.4); G.input.simulate("block", true); T.step(1/60, 90)' },
  { name: 'cam-hill', vp: [844, 390], q: 'nodbg=1&class=human&level=8&bright=1', setup: 'place(96, 30, 2.2); G.cam.pitch = -0.3; T.step(1/60, 30)' },
  { name: 'cam-cinematic', vp: [844, 390], q: 'nodbg=1&class=human&level=8&bright=1', setup: 'place(60, 60, 0); T.setState("cutscene"); G.cam.cinematic({from:[44,9,46], lookAt:[60,1,60], to:[50,5,50], dur:2}); T.step(1/60, 70)' },
];

const browser = await chromium.launch();
const errors = [];
for (const shot of SHOTS) {
  const ctx = await browser.newContext({ viewport: { width: shot.vp[0], height: shot.vp[1] }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${shot.name}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${shot.name}] ${e.message}`));
  await page.goto(`${base}?${shot.q}`);
  await page.waitForFunction(() => window.__t?.ready && window.__t.frames > 3);
  for (const a of shot.press ?? []) {
    await page.evaluate((action) => { const i = window.__t.G.input; i.simulate(action, true); setTimeout(() => i.simulate(action, false), 60); }, a);
  }
  if (shot.setup) {
    await page.evaluate((code) => {
      const T = window.__t, G = T.G;
      T.manual = true;
      const place = (x, z, yaw) => { G.player.pos.set(x, G.level.heightAt(x, z), z); G.player.yaw = yaw; G.cam.snapBehind(); T.step(1 / 60, 40); };
      new Function('T', 'G', 'place', code)(T, G, place);
      T.step(1 / 60, 1);
    }, shot.setup);
  }
  await page.waitForTimeout(shot.setup ? 400 : 1500);
  await page.screenshot({ path: path.join(out, `input-${shot.name}.png`) });
  await ctx.close();
}
await browser.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('ok', SHOTS.length, 'screenshots');
