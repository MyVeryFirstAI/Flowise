// Rig harness driver: node tools/dev-rig.mjs [task …]   (server: node tools/serve.mjs 8133, or PORT=…)
// Tasks: lineup, sides, strips, weapons, info, smoke, clip:<id>:<clip>, pose:<id>:<clip>:<t>[:camYaw]  (default: all)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Playwright is installed globally: ESM resolution may miss it, CommonJS resolution finds it via the global folder.
const chromium = await import('playwright').then((m) => m.chromium, () => {
  const req = createRequire(import.meta.url);
  try { return req('playwright').chromium; } catch { return req(path.join(path.dirname(process.execPath), '../lib/node_modules/playwright')).chromium; }
});

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dev/out');
fs.mkdirSync(out, { recursive: true });
const tasks = process.argv.slice(2);
const want = (t) => tasks.length === 0 || tasks.includes(t);
const HEROES = ['elf', 'dwarf', 'human', 'halfling'];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const problems = [];
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GPU stall')) problems.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => problems.push('[pageerror] ' + e.message + '\n' + (e.stack ?? '')));
await page.goto(`http://localhost:${process.env.PORT || 8133}/dev/rig.html?manual=1`);
await page.waitForFunction(() => window.__rigReady === true, null, { timeout: 30000 }).catch(() => {});
const shot = async (name) => { await page.screenshot({ path: path.join(out, `rig-${name}.png`) }); console.log('shot', name); };
const run = (fn, arg) => page.evaluate(fn, arg);

try {
  if (want('lineup')) {
    await run(() => __rig.lineup(['elf', 'dwarf', 'human', 'halfling'], { dist: 5.6, camYaw: 0.25, ty: 0.95 }));
    await shot('lineup-front');
    await run(() => __rig.lineup(['elf', 'dwarf', 'human', 'halfling'], { dist: 5.6, camYaw: Math.PI - 0.5, ty: 0.95 }));
    await shot('lineup-back');
  }
  if (want('sides')) {
    for (const id of HEROES) {
      for (const [name, yaw] of [['front', 0.12], ['side', Math.PI / 2], ['q', -0.7]]) {
        await run(([id, yaw]) => { const ch = __rig.pose(id, 'idle', 0, { camYaw: yaw, dist: 1.5 + __rig.buildCharacter(id).height * 1.6 }); return ch.height; }, [id, yaw]);
        await shot(`${id}-${name}`);
      }
    }
  }
  if (want('faces')) {
    for (const id of HEROES) {
      await run((id) => { const ch = __rig.pose(id, 'idle', 0, { camYaw: 0.35, dist: 1.5 }); __rig.setView({ target: [0, ch.height * 0.86, 0], dist: 1.45, pitch: 0.05 }); __rig.render(); }, id);
      await shot(`${id}-face`);
    }
  }
  if (want('strips')) {
    const sets = [
      ['human', 'attack1', [0, 0.24, 0.36, 0.44, 0.6, 0.85]], ['human', 'attack2', [0, 0.22, 0.35, 0.44, 0.6, 0.85]],
      ['human', 'attack3', [0, 0.32, 0.44, 0.52, 0.7, 0.9]], ['dwarf', 'heavy', [0, 0.2, 0.46, 0.61, 0.68, 0.9]],
      ['elf', 'bow_draw', [0, 0.35, 0.7, 1]], ['elf', 'bow_release', [0, 0.1, 0.45, 0.9]],
      ['human', 'dodge', [0, 0.2, 0.42, 0.64, 0.82, 0.97]], ['dwarf', 'dodge', [0, 0.22, 0.5, 0.76, 0.97]],
      ['human', 'death', [0, 0.22, 0.42, 0.62, 0.8, 0.99]], ['human', 'cast', [0, 0.34, 0.54, 0.74, 0.95]],
      ['dwarf', 'block', [0, 0.5]], ['human', 'throw', [0, 0.3, 0.42, 0.5, 0.7, 0.95]],
      ['halfling', 'walk', [0, 0.25, 0.5, 0.75], { move: 0.42 }], ['human', 'run', [0, 0.25, 0.5, 0.75], { move: 1 }],
      ['elf', 'run', [0, 0.25, 0.5, 0.75], { move: 1 }], ['dwarf', 'walk', [0, 0.25, 0.5, 0.75], { move: 0.42 }],
      ['halfling', 'down', [0]], ['human', 'revive', [0]], ['halfling', 'cheer', [0, 0.14, 0.3, 0.62, 0.9]],
      ['human', 'stagger', [0, 0.16, 0.4, 0.7, 0.99]], ['dwarf', 'taunt', [0, 0.2, 0.36, 0.64, 0.9]],
      ['human', 'interact', [0, 0.3, 0.5, 0.9]], ['halfling', 'crouch', [0]], ['halfling', 'carry', [0], { move: 0.42 }],
    ];
    for (const [id, clip, times, o] of sets) {
      await run(([id, clip, times, o]) => __rig.strip(id, clip, times, { camYaw: 0.55, ...(o ?? {}) }), [id, clip, times, o]);
      await shot(`strip-${id}-${clip}`);
    }
  }
  for (const t of tasks.filter((x) => x.startsWith('clip:'))) {
    const [, id, clip, yaw] = t.split(':');
    await run(([id, clip, yaw]) => __rig.strip(id, clip, [0, 0.2, 0.4, 0.6, 0.8, 0.98], { camYaw: yaw ? Number(yaw) : 0.55 }), [id, clip, yaw]);
    await shot(`strip-${id}-${clip}`);
  }
  for (const t of tasks.filter((x) => x.startsWith('pose:'))) {
    const [, id, clip, time, yaw, move] = t.split(':');
    await run(([id, clip, time, yaw, move]) => { __rig.pose(id, clip, Number(time), { camYaw: yaw ? Number(yaw) : 0.5, move: move ? Number(move) : null }); }, [id, clip, time, yaw, move]);
    await shot(`pose-${id}-${clip}-${time}${yaw ? '-' + yaw : ''}`);
  }
  if (want('weapons')) {
    await run(() => __rig.weapons(['sword', 'dagger', 'sabre', 'axe', 'hammer', 'club', 'spear', 'staff'], { dist: 4.6, spacing: 0.5 }));
    await shot('weapons-1');
    await run(() => __rig.weapons(['wand', 'torch', 'lantern', 'bow', 'arrow', 'bolt', 'crossbow', 'quiver'], { dist: 4.2, spacing: 0.5, draw: 0.9 }));
    await shot('weapons-2');
    await run(() => __rig.weapons(['shield_round', 'shield_kite', 'lantern'], { dist: 2.6, spacing: 0.8, ry: 0.5 }));
    await shot('weapons-3');
  }
  if (want('info')) {
    const info = await run(() => { __rig.lineup(['elf', 'dwarf', 'human', 'halfling'], { dist: 5.6 }); return __rig.info(); });
    console.log('INFO', JSON.stringify(info));
  }
  if (want('smoke')) {
    const bad = await run(() => ['elf', 'dwarf', 'human', 'halfling', 'unknown_model_xyz'].flatMap((id) => __rig.smoke(id).map((b) => id + ' ' + b)));
    console.log('SMOKE', bad.length ? bad : 'all clips ok');
  }
} catch (e) {
  problems.push('[driver] ' + e.message);
}
const pageErrors = await page.evaluate(() => window.__rig?.errors ?? ['__rig missing']).catch((e) => [String(e)]);
for (const p of [...problems, ...pageErrors.map((e) => '[window] ' + e)]) console.log(p);
console.log(problems.length + pageErrors.length === 0 ? 'NO ERRORS' : `${problems.length + pageErrors.length} PROBLEMS`);
await browser.close();
