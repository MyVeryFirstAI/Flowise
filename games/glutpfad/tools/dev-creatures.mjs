// Creature zoo driver: node tools/dev-creatures.mjs [task …]   (server: node tools/serve.mjs 8110)
// Tasks: rows, info, smoke, row:<name>:<id,id,…>[:clip[:t[:camYaw[:dist]]]], strip:<id>:<clip>[:camYaw[:t,t,…]],
//        pose:<id>:<clip>:<t>[:camYaw[:dist[:phase]]], js:<name>:<script file>, live
//        (default: rows info smoke live)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const chromium = await import('playwright').then((m) => m.chromium, () => {
  const req = createRequire(import.meta.url);
  try { return req('playwright').chromium; } catch { return req(path.join(path.dirname(process.execPath), '../lib/node_modules/playwright')).chromium; }
});

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dev/out');
fs.mkdirSync(out, { recursive: true });
const tasks = process.argv.slice(2);
const want = (t) => tasks.length === 0 || tasks.includes(t);

const ROWS = {
  wichte: ['wicht', 'wicht_speer', 'wicht_schamane', 'russling', 'eisbrut', 'irrlicht'],
  raeuber: ['raeuber', 'raeuber_schuetze', 'raeuber_schlaeger', 'frostgaenger', 'schattenalb'],
  asche: ['aschenritter', 'aschenschuetze', 'aschenmagier', 'daemmergarde', 'steinling'],
  bestien: ['fahlwolf', 'moorkriecher', 'schrat', 'harpyie'],
  bosse1: ['haeuptling', 'grauzahn', 'varga', 'aschenvogt'],
  bosse2: ['moormutter', 'schlackenwaechter', 'kreischwind'],
  bosse3: ['nachtweberin', 'frostkoloss', 'vhar'],
  npc1: ['villager_m', 'villager_f', 'villager_elder', 'merchant', 'ranger', 'prisoner'],
  npc2: ['elf_guard', 'elf_sage', 'dwarf_smith', 'dwarf_guard', 'ghost'],
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const problems = [];
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GPU stall')) problems.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => problems.push('[pageerror] ' + e.message + '\n' + (e.stack ?? '')));
await page.goto('http://localhost:8110/dev/creatures.html?manual=1');
await page.waitForFunction(() => window.__zooReady === true, null, { timeout: 30000 }).catch(() => {});
const shot = async (name) => { await page.screenshot({ path: path.join(out, `creatures-${name}.png`) }); console.log('shot', name); };
const run = (fn, arg) => page.evaluate(fn, arg);

try {
  if (want('rows')) {
    for (const name in ROWS) {
      const dims = await run(([ids]) => __zoo.row(ids.filter((id) => __zoo.hasModel(id)), { camYaw: 0.35 }), [ROWS[name]]);
      console.log(name, JSON.stringify(dims));
      await shot('row-' + name);
    }
  }
  for (const t of tasks.filter((x) => x.startsWith('row:'))) {
    const [, name, ids, clip, time, yaw, dist] = t.split(':');
    const list = ROWS[ids] ?? ids.split(',');
    const dims = await run(([list, clip, time, yaw, dist]) => __zoo.row(list, { clip: clip || 'idle', t: Number(time || 0), camYaw: yaw ? Number(yaw) : 0.35, dist: dist ? Number(dist) : undefined }), [list, clip, time, yaw, dist]);
    console.log(name, JSON.stringify(dims));
    await shot('row-' + name);
  }
  for (const t of tasks.filter((x) => x.startsWith('strip:'))) {
    const [, id, clip, yaw, times, move] = t.split(':');
    const ts = times ? times.split(',').map(Number) : [0, 0.2, 0.4, 0.55, 0.7, 0.95];
    await run(([id, clip, yaw, ts, move]) => __zoo.strip(id, clip, ts, { camYaw: yaw ? Number(yaw) : 0.55, move: move ? Number(move) : null }), [id, clip, yaw, ts, move]);
    await shot(`strip-${id}-${clip}`);
  }
  for (const t of tasks.filter((x) => x.startsWith('pose:'))) {
    const [, id, clip, time, yaw, dist, phase] = t.split(':');
    const r = await run(([id, clip, time, yaw, dist, phase]) => __zoo.pose(id, clip, Number(time), { camYaw: yaw ? Number(yaw) : 0.45, dist: dist ? Number(dist) : undefined, phase: phase ? Number(phase) : 0 }), [id, clip, time, yaw, dist, phase]);
    console.log(id, JSON.stringify(r));
    await shot(`pose-${id}-${clip}-${time}${yaw ? '_' + yaw : ''}${phase ? '_p' + phase : ''}`);
  }
  for (const t of tasks.filter((x) => x.startsWith('js:'))) {
    // js:<name>:<file> evaluates a script file in the page (it may use __zoo) and takes a screenshot
    const [, name, file] = t.split(':');
    const r = await page.evaluate(fs.readFileSync(file, 'utf8'));
    if (r !== undefined) console.log(name, JSON.stringify(r));
    await shot('js-' + name);
  }
  if (want('info')) {
    const info = await run(() => __zoo.info(__zoo.MODELS));
    let worstCalls = 0;
    const heroes = ['human', 'elf', 'dwarf', 'halfling'], creature = (id) => !heroes.includes(id);
    for (const r of info) {
      worstCalls = Math.max(worstCalls, r.calls);
      const dimOk = r.dim && Math.abs(r.dim.height - r.height) < 0.011 && Math.abs(r.dim.radius - r.radius) < 0.011;
      console.log(`${r.id.padEnd(18)} calls ${r.calls}  tris ${String(r.tris).padStart(6)}  bones ${String(r.bones).padStart(3)}  h ${r.height.toFixed(2)}  r ${r.radius.toFixed(2)}  clips ${r.clips}` +
        `${r.registered ? '' : '  NOT REGISTERED'}${dimOk || !creature(r.id) ? '' : '  DIM MISMATCH ' + JSON.stringify(r.dim)}${r.missingSockets.length ? '  missing sockets ' + r.missingSockets : ''}`);
    }
    console.log('max draw calls per model:', worstCalls, '· unregistered:', info.filter((r) => !r.registered).map((r) => r.id).join(',') || 'none');
  }
  if (want('smoke')) {
    const bad = await run(() => __zoo.MODELS.flatMap((id) => __zoo.smoke(id)));
    console.log('SMOKE', bad.length ? bad : 'all clips ok');
  }
  if (want('live')) {
    // the interactive zoo: a turntable that cycles through every clip of a model
    for (const id of ['grauzahn', 'vhar', 'irrlicht']) {
      await page.goto(`http://localhost:8110/dev/creatures.html?c=${id}`);
      await page.waitForFunction(() => window.__zooReady === true, null, { timeout: 30000 });
      await page.click('#cycle');
      await page.click('#phase');
      await page.waitForTimeout(2500);
      const errs = await page.evaluate(() => window.__zoo.errors);
      for (const e of errs) problems.push(`[live ${id}] ${e}`);
      await shot('live-' + id);
    }
  }
} catch (e) {
  problems.push('[driver] ' + e.message);
}
const pageErrors = await page.evaluate(() => window.__zoo?.errors ?? ['__zoo missing']).catch((e) => [String(e)]);
for (const p of [...problems, ...pageErrors.map((e) => '[window] ' + e)]) console.log(p);
console.log(problems.length + pageErrors.length === 0 ? 'NO ERRORS' : `${problems.length + pageErrors.length} PROBLEMS`);
await browser.close();
