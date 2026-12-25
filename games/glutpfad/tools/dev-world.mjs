// Drives dev/world.html with Playwright: runs the automated world checks and takes screenshots into dev/out/.
//   node tools/dev-world.mjs [--port 8103] [--biome meadow] [--big] [--shots] [--tests] [--garbage] [--mock] [--name prefix]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Playwright is installed globally: ESM resolution may miss it, CommonJS resolution honours NODE_PATH.
const chromium = await import('playwright').then((m) => m.chromium, () => createRequire(import.meta.url)('playwright').chromium);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const port = opt('port', '8103');
const biome = opt('biome', '');
const name = opt('name', biome || 'sandbox');
const outDir = path.join(root, 'dev', 'out');
fs.mkdirSync(outDir, { recursive: true });

const query = new URLSearchParams();
if (biome) query.set('biome', biome);
if (flag('big')) query.set('big', '1');
if (flag('tests')) query.set('bare', '1');            // terrain, movement and path checks run without props
if (opt('quality', '')) query.set('quality', opt('quality'));
const page0 = flag('mock') ? 'world-mock.html' : 'world.html';
const url = `http://localhost:${port}/dev/${page0}?${query}`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const problems = [];
// The driver note says nothing about the game; the rest are warnings the checks provoke with deliberately bad input.
const EXPECTED = flag('garbage') ? /GPU stall due to ReadPixels|^\[(terrain|level)\] / : /GPU stall due to ReadPixels|unknown position "doesNotExist"|ignoring invalid collider/;
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !EXPECTED.test(m.text())) problems.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
await page.goto(url);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });

const shot = async (file, setup) => {
  await page.evaluate(setup);
  await page.evaluate(() => { for (let i = 0; i < 3; i++) window.__world.frame(0.3); });
  await page.screenshot({ path: path.join(outDir, `${name}-${file}.png`) });
};

if (flag('garbage')) {
  const report = await page.evaluate(() => window.__world.runGarbage());
  console.log(JSON.stringify(report, null, 1));
  if (Object.values(report).some((r) => r.ok === false) || report.leak.geometries > 0 || report.leak.textures > 0) process.exitCode = 1;
} else if (flag('tests') || !flag('shots')) {
  const report = await page.evaluate(() => window.__world.runTests());
  console.log(JSON.stringify(report, null, 1));
  if (!report.ok) process.exitCode = 1;
}
if (!flag('garbage') && (flag('shots') || !flag('tests'))) {
  const info = await page.evaluate(() => { const w = window.__world; return { pois: Object.keys(w.level.pois), size: w.level.size }; });
  await shot('top', () => window.__world.setView('top', { height: Math.max(window.__world.level.size[0], window.__world.level.size[1]) * 1.42 }));
  await page.evaluate(() => window.__world.drawNav(1.7));
  await page.screenshot({ path: path.join(outDir, `${name}-nav.png`) });
  await page.evaluate(() => { document.getElementById('nav').style.display = 'none'; });
  const views = [
    ['start', 'start', 0, 0.22, 6.5], ['arena', 'arena', 0.6, 0.3, 8], ['arena-back', 'arena', 3.4, 0.2, 7], ['pool', [101, 122], -1.4, 0.3, 8],
    ['hill', 'beaconHill', 0.2, 0.35, 9], ['secret', 'secret', -2.4, 0.25, 7], ['boss', 'bossArena', 3.0, 0.28, 9], ['exit', 'exit', 3.14, 0.12, 5],
  ];
  for (const [file, at, yaw, pitch, dist] of views) {
    if (typeof at === 'string' && !info.pois.includes(at)) continue;
    const frameInfo = await page.evaluate(([a, y, p, d, big]) => {
      const w = window.__world;
      const pos = Array.isArray(a) && big ? [a[0] * 320 / 220, a[1] * 420 / 300] : a;
      w.setView('chase', { at: pos, yaw: y, pitch: p, dist: d });
      return w.frame(0.016);
    }, [at, yaw, pitch, dist, flag('big')]);
    await shot(file, () => {});
    console.log(`${name}-${file}: ${frameInfo.calls} draw calls, ${frameInfo.triangles} triangles`);
  }
}
if (problems.length) { console.log('--- console problems ---'); for (const p of problems) console.log(p); process.exitCode = 1; }
else console.log('no console errors or warnings');
await browser.close();
