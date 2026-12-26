// Autoplay matrix: the autopilot plays many chapter runs in parallel pages of one browser and prints one line per run.
//   node tools/matrix.mjs [--set full|normal|hard|story|choices|flags|checkpoints] [--chapters ch01,ch08] [--classes elf,dwarf]
//                         [--seeds 1,2] [--workers 4] [--secrets] [--json dev/out/matrix.json]
// Sets (joined with commas; default normal): normal = chapters × classes · hard / story = every chapter once, classes in turn ·
//   choices = second and third option of every choice beat · flags = ch08 and ch10 with Varga spared, killed, and with all
//   earlier story decisions reversed · checkpoints = resume at every checkpoint with a fresh hero · full = all of them.
// `lost` is measured in hero HP bars, `Milo` in his. Exit code 1 when a run gets stuck, does not finish, reports an error,
// or the hero dies more than once on normal or story (three times on hard).
import fs from 'node:fs';
import { parseArgs, startServer, openBrowser, openGame, outPath } from './dev-core-lib.mjs';
import { CHAPTERS } from '../src/story/chapters/index.js';

const args = parseArgs();
const list = (value, fallback) => (typeof value === 'string' ? value.split(',') : fallback);
const chapters = list(args.chapters, CHAPTERS.map((c) => c.id));
const classes = list(args.classes, ['elf', 'dwarf', 'human']);
const seeds = list(args.seeds, ['1']).map(Number);
const MAX_SIM = 2400, STEP = 1 / 30, CHUNK = 90;
let sets = list(args.set, ['normal']);
if (sets.includes('full')) sets = ['normal', 'hard', 'story', 'choices', 'flags', 'checkpoints'];

/** Largest number of options in the choice beats of a beat list. */
function mostOptions(beats) {
  let n = 0;
  for (const b of beats ?? []) {
    if (b.do === 'choice') n = Math.max(n, b.options.length, ...b.options.map((o) => mostOptions(o.run)));
    n = Math.max(n, mostOptions(b.then), mostOptions(b.else));
  }
  return n;
}

/** Flags set anywhere in the story before chapter `index`, each with the last value the script would give it. */
function storyFlags(index) {
  const flags = {};
  const walk = (beats) => {
    for (const b of beats ?? []) {
      if (b.do === 'flag') Object.assign(flags, b.set);
      walk(b.then); walk(b.else);
      for (const o of b.options ?? []) { Object.assign(flags, o.set); walk(o.run); }
    }
  };
  for (const c of CHAPTERS) if (c.index < index) { walk(c.script); for (const t of c.triggers ?? []) walk(t.run); }
  return flags;
}

const jobs = [];
const add = (set, chapter, classId, o = {}) => { for (const seed of seeds) jobs.push({ set, chapter, classId, seed, difficulty: 'normal', choice: 0, ...o }); };
for (const id of chapters) {
  const def = CHAPTERS.find((c) => c.id === id);
  if (!def) throw new Error(`unknown chapter "${id}"`);
  const k = def.index;
  if (sets.includes('normal')) for (const c of classes) add('normal', id, c);
  if (sets.includes('hard')) add('hard', id, classes[k % classes.length], { difficulty: 'hard' });
  if (sets.includes('story')) add('story', id, classes[(k + 1) % classes.length], { difficulty: 'story' });
  if (sets.includes('choices')) {
    const most = Math.max(mostOptions(def.script), ...(def.triggers ?? []).map((t) => mostOptions(t.run)));
    for (let n = 1; n < most; n++) add('choice', id, classes[(k + n) % classes.length], { choice: n, secrets: true });
  }
  if (sets.includes('flags') && (id === 'ch08' || id === 'ch10')) {
    const all = storyFlags(k), off = Object.fromEntries(Object.entries(all).map(([key, v]) => [key, typeof v === 'boolean' ? false : v]));
    for (const c of classes) {
      add('spared', id, c, { flags: { ...all, vargaSpared: true } });
      add('killed', id, c, { flags: { ...all, vargaSpared: false } });
    }
    add('allfalse', id, classes[k % classes.length], { flags: off, choice: 1 });
  }
  if (sets.includes('checkpoints')) def.script.filter((b) => b.do === 'checkpoint').forEach((b, n) => add('resume', id, classes[(k + n) % classes.length], { checkpoint: b.id }));
}

async function play(page, errors, job) {
  errors.length = 0;
  const secrets = !!args.secrets || !!job.secrets;
  await page.evaluate(([cls, ch, o]) => window.__glut.start(cls, ch, o), [job.classId, job.chapter,
    { difficulty: job.difficulty, quality: 'low', seed: job.seed, flags: job.flags, checkpoint: job.checkpoint }]);
  const engage = () => page.evaluate((o) => window.__glut.autopilot(true, o), { menus: false, choice: job.choice, secrets });
  await engage();
  let state, deaths = 0, why = '';
  for (;;) {
    state = await page.evaluate(([dt, n]) => window.__glut.step(dt, n), [STEP, CHUNK]);
    if (state.state === 'chapterEnd') break;
    if (state.state === 'dead') {
      if (++deaths > 8) { why = 'too many deaths'; break; }
      await page.evaluate(() => window.__glut.G.ui.root.querySelector('.gp-over .gp-button--primary')?.click());
      await page.waitForFunction(() => window.__glut.G.state === 'playing' && !window.__glut.G.game.loading, null, { timeout: 60000 });
      await engage();
      continue;
    }
    if (state.stuck) { why = 'stuck'; break; }
    if (state.time > MAX_SIM) { why = 'endless'; break; }
    if (errors.length) { why = 'error'; break; }
  }
  const report = await page.evaluate(() => window.__glut.report());
  return { ...job, done: state.state === 'chapterEnd', why, time: report.time, deaths: report.deaths, stuck: report.stuck, ...report.metrics,
    stats: report.complete?.stats ?? null, errors: [...new Set([...errors, ...report.errors, ...report.frameErrors])] };
}

const server = await startServer();
const session = await openBrowser();
const results = [];
let next = 0, bad = 0;
const pct = (v) => `${Math.round(v * 100)}%`.padStart(5);

async function worker() {
  const context = await session.browser.newContext({ viewport: { width: 640, height: 360 } });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await openGame(page, server.base, { quality: 'low' });
  while (next < jobs.length) {
    const job = jobs[next++];
    let r;
    try { r = await play(page, errors, job); } catch (err) { r = { ...job, done: false, why: `tool: ${err.message.split('\n')[0]}`, time: 0, deaths: [], stuck: [], damage: 0, potions: 0, miloDamage: 0, miloDowns: 0, kills: 0, errors: [...errors] }; }
    r.ok = r.done && !r.stuck.length && !r.errors.length && r.deaths.length <= (r.difficulty === 'hard' ? 3 : 1);
    if (!r.ok) bad++;
    results.push(r);
    const what = r.checkpoint ?? (r.set === 'choice' ? `choice ${r.choice}` : r.set);
    console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.chapter} ${r.classId.padEnd(5)} ${what.padEnd(9)} s${r.seed} ${(r.time / 60).toFixed(1).padStart(5)} min  deaths ${r.deaths.length}  lost ${pct(r.damage)}`
      + `  potions ${r.potions}  Milo ${pct(r.miloDamage)} down ${r.miloDowns}  kills ${String(r.kills).padStart(2)}  xp ${r.stats?.xp ?? '-'}  secrets ${r.stats ? `${r.stats.secrets}/${r.stats.secretsTotal}` : '-'}`
      + `${r.ok ? '' : `\n       ${r.why} ${r.stuck.map((s) => `${s.reason} @${s.at.x},${s.at.z} ${s.beat}`).join(' | ')} ${r.errors.slice(0, 2).join(' | ')}`}`
      + r.deaths.map((d) => `\n       died ${(d.t / 60).toFixed(1)} min ${d.reason} · ${d.beat}`).join(''));
  }
  await context.close();
}

try {
  await Promise.all(Array.from({ length: Math.min(Number(args.workers ?? 4), jobs.length) }, worker));
} finally {
  await session.close();
  server.stop();
}
for (const c of classes) {
  const rows = results.filter((r) => r.classId === c && r.set === 'normal');
  if (rows.length) console.log(`${c.padEnd(5)} normal: Ø lost ${pct(rows.reduce((s, r) => s + r.damage, 0) / rows.length)} per chapter, potions ${rows.reduce((s, r) => s + r.potions, 0)}, deaths ${rows.reduce((s, r) => s + r.deaths.length, 0)} in ${rows.length} runs`);
}
console.log(`${results.length} runs, ${bad} failed`);
if (typeof args.json === 'string') fs.writeFileSync(outPath(args.json), JSON.stringify(results));
process.exit(bad ? 1 : 0);
