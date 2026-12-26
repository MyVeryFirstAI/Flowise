// Creature zoo driver: node tools/dev-creatures.mjs [task …]   (server: node tools/serve.mjs 8133, or PORT=<n>)
// Tasks: rows, info, smoke, audit (ground contact, snapping joints, sliding feet), row:<name>:<id,id,…>[:clip[:t[:camYaw[:dist]]]], strip:<id>:<clip>[:camYaw[:t,t,…]],
//        pose:<id>:<clip>:<t>[:camYaw[:dist[:phase]]], js:<name>:<script file>, live
//        designs:<name>[:<group,group,…>]  contact sheets of all models inside the real game (biome, sky, post effects):
//                                          close front, close three-quarter and game camera distance per group
//        (default: rows info smoke live)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openGame } from './dev-core-lib.mjs';

const chromium = await import('playwright').then((m) => m.chromium, () => {
  const req = createRequire(import.meta.url);
  try { return req('playwright').chromium; } catch { return req(path.join(path.dirname(process.execPath), '../lib/node_modules/playwright')).chromium; }
});

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dev/out');
fs.mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT || 8133);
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
  npc1: ['villager_m', 'villager_f', 'villager_elder', 'villager_eldress', 'merchant', 'ranger', 'prisoner'],
  npc2: ['elf_guard', 'elf_sage', 'dwarf_smith', 'dwarf_guard', 'ghost'],
};

/** Groups of the design sheets: the chapter whose biome and light the models are seen in, and `id[@phase][!elite]`. */
const SHEETS = {
  helden: ['ch01', ['elf', 'dwarf', 'human', 'halfling']],
  wichte: ['ch01', ['wicht', 'wicht!', 'wicht_speer', 'wicht_schamane', 'haeuptling']],
  woelfe: ['ch02', ['fahlwolf', 'fahlwolf!', 'grauzahn']],
  moor: ['ch03', ['moorkriecher', 'irrlicht', 'schrat', 'moormutter']],
  raeuber: ['ch04', ['raeuber', 'raeuber_schuetze', 'raeuber_schlaeger', 'varga']],
  mine: ['ch05', ['russling', 'steinling', 'schlackenwaechter']],
  berg: ['ch06', ['harpyie', 'kreischwind']],
  asche: ['ch07', ['aschenritter', 'aschenschuetze', 'aschenmagier', 'aschenvogt']],
  hain: ['ch08', ['schattenalb', 'nachtweberin']],
  eis: ['ch09', ['eisbrut', 'frostgaenger', 'frostkoloss']],
  zitadelle: ['ch10', ['daemmergarde', 'vhar', 'vhar@2', 'vhar@3']],
  volk: ['ch01', ['villager_m', 'villager_f', 'villager_elder', 'villager_eldress', 'merchant', 'ranger', 'prisoner']],
  wachen: ['ch08', ['elf_guard', 'elf_sage', 'dwarf_smith', 'dwarf_guard', 'ghost']],
};

/** Line a group up in the running game in front of the camera and photograph it from three distances / angles. */
async function designSheet(browser, name, group) {
  const [chapter, ids] = SHEETS[group];
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  try {
    await openGame(page, `http://localhost:${PORT}/`, { quality: 'medium' });
    await page.evaluate(async ([ch, ids]) => {
      const g = window.__glut, G = g.G;
      await g.start('human', ch, { god: true });
      await g.settle();
      g.teleport('arena');
      await g.step(1 / 30, 45);
      g.killAll();
      await g.step(1 / 30, 90);
      g.killAll();
      await g.step(1 / 30, 90);
      document.getElementById('ui').style.opacity = '0';
      const { buildCharacter } = await import('/src/entities/characters.js');
      const c = G.level.pos('arena'), made = ids.map((ref) => {
        const [, id, phase, elite] = /^(\w+?)(?:@(\d))?(!)?$/.exec(ref);
        const m = buildCharacter(id);
        if (phase) m.setPhase?.(Number(phase));
        if (elite) m.setElite?.(true);
        return m;
      });
      const w = made.map((m) => Math.max(1.05, m.radius * 2 + 0.75)), total = w.reduce((a, b) => a + b, 0);
      let x = c.x + total / 2;
      made.forEach((m, i) => {
        x -= w[i] / 2;
        m.group.position.set(x, G.level.heightAt(x, c.z), c.z);
        m.group.rotation.y = Math.PI;
        x -= w[i] / 2;
        G.scene.add(m.group);
      });
      g.teleport(c.x + total * 0.25, c.z - 3.2);   // Milo's lantern lights the group as it would light a fight
      await g.step(1 / 30, 2);
      for (const a of G.actors) a.group.traverse((o) => { if (o.isMesh) o.visible = false; });
      for (let i = 0; i < 40; i++) for (const m of made) m.anim.update(1 / 30);
      const tall = Math.max(...made.map((m) => m.height + (m.height > 1.9 ? 0.45 : 0) + (m.phase >= 3 ? 1.3 : 0))), fov = G.camera.fov, y = G.level.heightAt(c.x, c.z);
      window.__sheet = (yaw, dist, pitch) => {
        const cam = G.camera, fit = Math.max(tall * 1.22 / (2 * Math.tan(fov * Math.PI / 360)), total * 1.12 / (2 * Math.tan(fov * Math.PI / 360) * cam.aspect));
        const d = dist || fit;
        for (const m of made) m.group.rotation.y = Math.PI - yaw;
        cam.position.set(c.x, y + tall * 0.5 + Math.sin(pitch) * d, c.z - Math.cos(pitch) * d);
        cam.position.y = Math.max(cam.position.y, G.level.heightAt(cam.position.x, cam.position.z) + 0.3);
        cam.lookAt(c.x, y + tall * 0.48, c.z);
        cam.updateMatrixWorld();
        for (let i = 0; i < 2; i++) { for (const m of made) m.anim.update(1 / 60); G.renderer.render(1 / 60); }
      };
    }, [chapter, ids]);
    const shots = [];
    for (const [yaw, dist, pitch] of [[0, 0, 0.06], [0.75, 0, 0.12], [2.5, 0, 0.12], [0.4, 10, 0.27]]) {
      await page.evaluate(([y, d, p]) => window.__sheet(y, d, p), [yaw, dist, pitch]);
      shots.push((await page.screenshot({ type: 'png' })).toString('base64'));
    }
    await page.setViewportSize({ width: 1688, height: 780 });
    await page.setContent(`<body style="margin:0;display:grid;grid-template-columns:844px 844px;background:#000">${shots.map((b) => `<img src="data:image/png;base64,${b}">`).join('')}</body>`);
    await page.screenshot({ path: path.join(out, `designs-${name}-${group}.png`) });
    console.log('sheet', `designs-${name}-${group}.png`, ids.join(' '));
  } finally { await page.close(); }
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const problems = [];
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GPU stall')) problems.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => problems.push('[pageerror] ' + e.message + '\n' + (e.stack ?? '')));
await page.goto(`http://localhost:${PORT}/dev/creatures.html?manual=1`);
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
  for (const t of tasks.filter((x) => x.startsWith('designs:'))) {
    const [, name, groups] = t.split(':');
    for (const group of groups ? groups.split(',') : Object.keys(SHEETS)) await designSheet(browser, name, group);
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
  if (tasks.includes('audit')) {
    const ids = await page.evaluate(() => __zoo.MODELS);
    for (const id of ids) console.log((await run((x) => __zoo.audit(x), id)).join('\n'));
  }
  if (want('live')) {
    // the interactive zoo: a turntable that cycles through every clip of a model
    for (const id of ['grauzahn', 'vhar', 'irrlicht']) {
      await page.goto(`http://localhost:${PORT}/dev/creatures.html?c=${id}`);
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
