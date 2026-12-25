// Drives dev/props.html with Playwright: screenshots into dev/out/ and automated checks.
//   node tools/dev-props.mjs zoo   [--biome b] [--env e] [--rows a,b] [--lit] [--quality q]
//   node tools/dev-props.mjs level [--biome b] [--env e] [--views a,b] [--lit]
//   node tools/dev-props.mjs tests [--mode level|zoo]      collider / object / pickup checks
//   node tools/dev-props.mjs perf  [--biome b]             draw calls, triangles, build time per view
//   node tools/dev-props.mjs life                          determinism + dispose leak check
//   node tools/dev-props.mjs shot --mode zoo --cam "x,z,yaw,pitch,dist,lift" --name foo [--lit]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Playwright is installed globally: ESM resolution may miss it, CommonJS resolution honours NODE_PATH.
const chromium = await import('playwright').then((m) => m.chromium, () => createRequire(import.meta.url)('playwright').chromium);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const what = args.find((a) => !a.startsWith('--')) ?? 'zoo';
const flag = (name) => args.includes(`--${name}`);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const port = opt('port', '8109');
const outDir = path.join(root, 'dev', 'out');
fs.mkdirSync(outDir, { recursive: true });

const mode = opt('mode', what === 'zoo' || what === 'level' ? what : 'level');
const query = new URLSearchParams({ mode, manual: '1', hud: '0', quality: opt('quality', 'medium') });
for (const k of ['biome', 'env', 'dress']) if (opt(k, '')) query.set(k, opt(k));
const tag = [mode, opt('biome', ''), opt('env', '')].filter(Boolean).join('-');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const problems = [];
page.on('console', (m) => {
  if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('ReadPixels')) problems.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
await page.goto(`http://localhost:${port}/dev/props.html?${query}`);
await page.waitForFunction(() => window.__props?.ready === true, null, { timeout: 180000 });

const shot = async (name, v, lit = flag('lit')) => {
  const info = await page.evaluate(([vv, on]) => {
    const p = window.__props;
    if (on) { p.activate(true); p.settle(4); }
    p.view(...vv);
    p.settle(0.5);
    return p.frame(1 / 30, 2);
  }, [v, lit]);
  await page.screenshot({ path: path.join(outDir, `props-${name}.png`) });
  console.log(`props-${name}.png  ${info.calls} calls, ${(info.triangles / 1000).toFixed(0)}k tris`);
};

if (what === 'zoo') {
  const rows = await page.evaluate(() => window.__props.rows);
  const only = opt('rows', '')?.split(',').filter(Boolean);
  const span = Number(opt('span', '34'));
  let n = 0;
  for (const r of rows) {
    if (only.length && !only.includes(r.name)) continue;
    for (let x = r.x0 + span / 2; x < r.x1 + span / 2 - 4; x += span) {
      const cx = Math.min(x, Math.max(r.x0 + span / 2, r.x1 - span / 2));
      await shot(`${tag}-${r.name}-${n++}`, [cx, r.z, Math.PI, Number(opt('pitch', '0.2')), Number(opt('dist', '24')), Number(opt('lift', '2.5'))]);
    }
  }
} else if (what === 'level') {
  const views = {
    start: [110, 34, 0.1, 0.12, 9, 1.6], camp: [106, 62, -0.5, 0.16, 9, 1.4], village: [110, 44, 3.3, 0.14, 13, 1.8], forest: [96, 84, -0.9, 0.1, 9, 1.8],
    arena: [125, 120, 0.5, 0.2, 14, 1.6], pool: [92, 120, -1.5, 0.16, 12, 1.4], gate: [102, 150, 0, 0.14, 13, 2.2], gateBack: [102, 150, 3.14, 0.14, 13, 2.2],
    hill: [100, 172, 0.15, 0.1, 17, 4], beacon: [100, 172, -0.7, 0.02, 26, 6], bridge: [108, 200, 0.35, 0.2, 12, 1.6], boss: [111, 240, 0, 0.16, 15, 1.8],
    statue: [111, 262, 0, 0.1, 8, 2.4], secret: [172, 160, -2.3, 0.18, 9, 1.4], lore: [165, 140, -1.2, 0.12, 6, 1.6], far: [110, 150, 0, 0.5, 70, 2],
  };
  const only = opt('views', '')?.split(',').filter(Boolean);
  for (const [name, v] of Object.entries(views)) if (!only.length || only.includes(name)) await shot(`${tag}-${name}`, v);
} else if (what === 'shot') {
  await shot(opt('name', 'shot'), opt('cam', '110,40,0,0.2,10,1.5').split(',').map(Number));
} else if (what === 'tests') {
  const report = await page.evaluate(() => window.__props.runTests());
  for (const [name, c] of Object.entries(report.checks)) console.log(`${c.pass ? 'ok  ' : 'FAIL'} ${name}${c.pass ? '' : ' ' + JSON.stringify(c.info)}`);
  if (!report.ok) process.exitCode = 1;
} else if (what === 'perf') {
  const stats = await page.evaluate(() => window.__props.stats());
  console.log(JSON.stringify(stats));
  const parts = await page.evaluate(() => window.__props.breakdown());
  for (const [k, v] of Object.entries(parts).sort((a, b) => b[1].tris - a[1].tris)) console.log(`  ${k.padEnd(22)} ${String(v.meshes).padStart(3)} meshes ${String(v.instances).padStart(6)} inst ${String(v.tris).padStart(8)} tris`);
  const spots = mode === 'zoo' ? [[150, 60, 0, 0.15, 10, 1.6], [150, 200, 0, 0.15, 10, 1.6]]
    : [[110, 30, 0, 0.12, 6, 1.5], [106, 62, 0.4, 0.14, 6, 1.5], [125, 120, 0.5, 0.16, 6, 1.5], [102, 144, 0, 0.14, 6, 1.5], [100, 172, 2.5, 0.14, 6, 1.5], [111, 240, 3.1, 0.14, 6, 1.5]];
  for (const v of spots) {
    const cost = await page.evaluate((vv) => { const p = window.__props; p.activate(true); p.settle(1); p.view(...vv); p.settle(0.5); return p.propCost(); }, v);
    if (flag('detail')) {
      const vis = await page.evaluate(() => window.__props.breakdown(true));
      for (const [k, x] of Object.entries(vis).sort((a, b) => b[1].tris - a[1].tris).slice(0, 40)) console.log(`    ${k.padEnd(22)} ${String(x.meshes).padStart(3)} meshes ${String(x.instances).padStart(6)} inst ${String(x.tris).padStart(8)} tris`);
    }
    console.log(`view ${v.slice(0, 3).join(',')}: total ${cost.total.calls} calls / ${(cost.total.triangles / 1000).toFixed(0)}k tris · props ${cost.props.calls} calls`
      + ` / ${(cost.props.triangles / 1000).toFixed(0)}k tris (main pass only: ${cost.propsMainPass.calls} calls / ${(cost.propsMainPass.triangles / 1000).toFixed(0)}k tris)`);
  }
} else if (what === 'life') {
  console.log(JSON.stringify(await page.evaluate(() => window.__props.runLifecycle()), null, 1));
}
const errors = await page.evaluate(() => window.__props.errors);
for (const e of errors) problems.push(`[window] ${e}`);
if (problems.length) { console.log('--- console problems ---'); for (const p of [...new Set(problems)].slice(0, 40)) console.log(p); process.exitCode = 1; }
else console.log('no console errors or warnings');
await browser.close();
