// Balance gauntlet: the autopilot fights every boss (and every enemy type) with every class in the arena of the boss's
// chapter, with the level and equipment expected there. Checks that each fight shows what it should and prints a table.
//   node tools/dev-gauntlet.mjs [--boss vhar,varga] [--class elf,dwarf] [--difficulty normal|story|hard] [--runs 1] [--seed 1]
//                               [--only rules,boss,mob] [--type wicht,schrat] [--workers 4] [--json]
// rules: every attack is announced long enough; walled-in enemies and a walled-in or left-behind Milo find their way back;
// nothing hangs in the air or stays on the ground after its death; a hero who overlaps an enemy is attacked as well.
// Asserted per boss fight: every phase entered, its reinforcements called, its special mechanic seen, the boss dies and
// the hero survives (the last one not on 'hard'). Exit code 1 when an assertion fails or the game reports an error.
import os from 'node:os';
import { parseArgs, startServer, openBrowser, openGame } from './dev-core-lib.mjs';

const args = parseArgs();
const list = (value, fallback) => (typeof value === 'string' ? value.split(',') : fallback);
const difficulty = args.difficulty ?? 'normal';
const runs = Number(args.runs ?? 1), seed = Number(args.seed ?? 1);
const only = list(args.only, ['rules', 'boss', 'mob']);
const classes = list(args.class, ['human', 'dwarf', 'elf']);
const MAX_FIGHT = 600;                                   // simulated seconds before a fight counts as endless

/**
 * What each boss has to show: chapter (story index), adds (enemy types it calls) and special (patterns that carry its
 * signature mechanic; `flag` = something the page script watches instead).
 */
const BOSS_CHECKS = {
  haeuptling: { chapter: 0, adds: ['wicht'], special: ['schaedelsprung'] },
  grauzahn: { chapter: 1, adds: ['fahlwolf'], special: ['hinterhalt', 'doppelsprung'] },
  moormutter: { chapter: 2, adds: ['moorkriecher', 'irrlicht'], special: ['sog', 'umschlingen'] },
  varga: { chapter: 3, adds: [], special: ['rauchbombe', 'armbrustsalve'], flag: 'guarded' },
  schlackenwaechter: { chapter: 4, adds: [], special: ['ueberhitzt', 'schlackenregen'] },
  kreischwind: { chapter: 5, adds: ['harpyie'], special: ['orkan'], flag: 'landed' },
  aschenvogt: { chapter: 6, adds: ['russling', 'aschenritter'], special: ['aschewelle', 'aschesturm'] },
  nachtweberin: { chapter: 7, adds: ['schattenalb'], special: ['fadenfessel'], flag: 'boundMilo' },
  frostkoloss: { chapter: 8, adds: ['eisbrut'], special: ['eisstern'], flag: 'envChanged' },
  vhar: { chapter: 9, adds: [], special: ['finsternis', 'daemmerteiche'] },
};
/** Enemy types with the story chapter (index) in which they are measured. */
const MOB_CHAPTERS = {
  wicht: 0, wicht_speer: 0, fahlwolf: 1, irrlicht: 1, wicht_schamane: 1, moorkriecher: 2, schrat: 2, raeuber: 3, raeuber_schuetze: 3,
  raeuber_schlaeger: 3, russling: 4, steinling: 4, harpyie: 5, frostgaenger: 5, eisbrut: 5, aschenritter: 6, aschenschuetze: 6,
  aschenmagier: 6, schattenalb: 7, daemmergarde: 9,
};
/** Hero level at the end of each chapter, where its boss waits (docs/STORY.md). */
const BOSS_LEVELS = [2, 4, 5, 7, 9, 11, 13, 15, 17, 19];

/** Runs in the page: one fight against a boss or against `count` enemies of one type, one after another. */
async function fight(o) {
  const api = window.__glut, G = api.G, STEP = 1 / 30;
  await api.start(o.cls, o.chapter, { difficulty: o.difficulty, level: o.level, gear: o.chapter, seed: o.seed, quality: 'low' });
  await api.settle();
  const script = G.chapter.script, beat = script.find((b) => b.do === 'boss');
  const spot = beat ? G.level.pos(beat.at) : G.level.pos('start');
  G.script.stop();
  api.killAll();
  api.teleport(spot.x, spot.z - 9);
  const seen = { patterns: new Set(), adds: new Set(), phases: 0, flags: new Set() };
  const offs = [
    G.events.on('actor:spawned', (e) => { if (e.actor.faction === 'enemy' && !e.actor.isBoss) seen.adds.add(e.actor.typeId); }),
    G.events.on('boss:phase', () => { seen.phases++; }),
    G.events.on('actor:damaged', (e) => { if (e.target.isBoss && e.blocked) seen.flags.add('guarded'); }),
  ];
  const before = api.report().metrics, t0 = G.time, kills = [];
  api.autopilot(true, { menus: false, hunt: true });
  const run = async (foe, firstHit) => {
    let hitAt = 0;
    while (foe.alive && G.player.alive && G.state !== 'dead' && G.time - t0 < o.max) {
      await api.step(STEP, 6);
      if (foe.isBoss) {
        if (foe.act) seen.patterns.add(foe.act.def.id);
        if (foe.bossDef.flight && !foe.airborne) seen.flags.add('landed');
        if (foe.bound === G.halfling) seen.flags.add('boundMilo');
        if (foe._envChanged) seen.flags.add('envChanged');
      } else if (!hitAt && foe.hp < foe.hpMax) hitAt = G.time;
    }
    return G.time - (firstHit && hitAt ? hitAt : t0);
  };
  let boss = null, dur;
  if (o.boss) {
    boss = G.game.spawnBoss(o.boss, spot.x, spot.z);
    dur = await run(boss, false);
  } else {
    for (let i = 0; i < o.count && G.player.alive; i++) {
      const p = G.level.nearestWalkable(G.player.pos.x, G.player.pos.z + 8, 8) ?? spot;
      const foe = G.game.spawnEnemy(o.mob, p.x, p.z, { aggro: 'hunt' });
      const began = G.time;
      kills.push(Math.min(await run(foe, true), G.time - began));
      for (const e of G.enemies.slice()) if (e.alive) e.die(null);          // its reinforcements
      G.player.hp = G.player.hpMax;
      await api.step(STEP, 30);
    }
    dur = kills.reduce((a, b) => a + b, 0) / kills.length;
  }
  api.autopilot(false);
  for (const off of offs) off();
  const rep = api.report(), m = rep.metrics;
  return {
    dur, won: boss ? !boss.alive : G.player.alive, bossHp: boss?.alive ? boss.hp / boss.hpMax : 0,
    damage: m.damage - before.damage, potions: m.potions - before.potions, miloDamage: m.miloDamage - before.miloDamage,
    miloDowns: m.miloDowns - before.miloDowns, phases: seen.phases + 1, phaseCount: boss?.phaseCount ?? 1,
    patterns: [...seen.patterns], allPatterns: boss ? [...new Set(boss.bossDef.phases.flatMap((p) => p.patterns.map((x) => x.id)))] : [],
    adds: [...seen.adds], flags: [...seen.flags], stuck: rep.stuck.map((s) => s.reason), errors: [...rep.errors, ...rep.frameErrors],
  };
}

/** Runs in the page: fairness of all attack data and behaviour that no single fight shows. Returns the violations. */
async function rules() {
  const api = window.__glut, G = api.G, bad = [], STEP = 1 / 30;
  const { ENEMY_TYPES } = await import('/src/entities/enemyTypes.js');
  const { BOSSES } = await import('/src/entities/bosses.js');
  const AREA = { slam: true, leap: true, lines: true, rings: true, charge: true, gust: true, zone: true, eclipse: true, beam: true };
  const HARMLESS = { blink: true, support: true, summon: true, expose: true, barrage: true };         // barrages warn per impact
  const audit = (who, def) => {
    if (!def) return;
    const wind = (def.windup ?? 0.5) + (def.fade ?? 0), need = def.heavy || AREA[def.kind] ? 0.9 : 0.45, name = `${who}/${def.id}`;
    if (def.kind === 'melee' && def.hits) {
      let wait = 0;
      def.hits.forEach((h, i) => {
        wait += h.windup ?? (i ? def.gap ?? 0.5 : def.windup ?? 0.5);
        if (h.feint) return;
        const min = h.heavy && !i ? 0.9 : 0.45;
        if (wait < min - 1e-6) bad.push(`${name} hit ${i + 1}: ${wait.toFixed(2)} s warning, ${min} needed`);
        wait = 0;
      });
    } else if (!HARMLESS[def.kind] && wind < need - 1e-6) bad.push(`${name}: ${wind.toFixed(2)} s warning, ${need} needed`);
    if (def.kind === 'barrage' && (def.warn ?? 1) < 0.9) bad.push(`${name}: impacts are announced ${def.warn} s ahead`);
    if (!who.startsWith('boss') && def.projectile && def.range > 25) bad.push(`${name}: shoots from ${def.range} m`);
    if (def.then) audit(who, def.then);
  };
  for (const id in ENEMY_TYPES) for (const a of ENEMY_TYPES[id].attacks) audit(id, a);
  for (const id in BOSSES) for (const ph of BOSSES[id].phases) for (const a of ph.patterns) audit(`boss ${id}`, a);

  await api.start('human', 'sandbox', { quality: 'low', seed: 1, god: true });
  await api.settle();
  G.script.stop();
  api.killAll();
  const L = G.level, hero = G.player, milo = G.halfling, x = 111, z = 240;
  const wait = (s) => api.step(STEP, Math.round(s / STEP));
  const box = (cx, cz, r) => {
    const c = [[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]], ids = [];
    for (let i = 0; i < 4; i++) ids.push(L.addCollider({ x1: cx + c[i][0], z1: cz + c[i][1], x2: cx + c[i + 1][0], z2: cz + c[i + 1][1], thick: 0.6, h: 4 }));
    return () => ids.forEach((id) => L.removeCollider(id));
  };
  api.teleport(x, z);
  await wait(1);

  // An enemy that cannot get to the hero steps out of the shadows near him.
  let open = box(x + 14, z, 3);
  const foe = G.game.spawnEnemy('raeuber', x + 14, z, { aggro: 'hunt' });
  let t = 0;
  while (t < 20 && foe.distanceTo(hero) > 9) { await wait(0.5); t += 0.5; }
  if (t >= 20) bad.push('a walled-in enemy never reaches the hero'); else if (t < 7) bad.push(`a walled-in enemy already reappears after ${t} s`);
  open();
  api.killAll();
  await wait(4);

  // Milo: walled in, then left far behind.
  milo.setMode('follow');
  open = box(milo.pos.x, milo.pos.z, 2.2);
  api.teleport(x + 8, z + 8);
  milo.teleport(x, z);
  open(); open = box(x, z, 2.2);
  t = 0;
  while (t < 15 && milo.distanceTo(hero) > 5) { await wait(0.5); t += 0.5; }
  if (t > 9) bad.push(`a walled-in Milo needs ${t} s to catch up`);
  open();
  milo.teleport(x, z - 60);
  await wait(1);
  if (milo.distanceTo(hero) > 6) bad.push(`Milo stays ${Math.round(milo.distanceTo(hero))} m behind`);

  // Bodies: fliers come down, a burst leaves nothing.
  const bird = G.game.spawnEnemy('harpyie', x, z, { aggro: 'hunt' });
  await wait(2);
  bird.die(null);
  await wait(1);
  if (bird.yOffset > 0.01) bad.push(`a dead harpy hangs ${bird.yOffset.toFixed(1)} m in the air`);
  const light = G.game.spawnEnemy('irrlicht', hero.pos.x + 5, hero.pos.z, { aggro: 'hunt' });
  for (t = 0; t < 15 && light.alive; t += 0.1) await wait(0.1);
  if (light.alive) bad.push('a will-o-wisp never bursts'); else if (light.group.visible && light.group.parent) bad.push('a burst will-o-wisp leaves a body');

  // Standing right inside an enemy is no safe place.
  for (const id of new Set([...Object.keys(ENEMY_TYPES), ...Object.keys(BOSSES)])) {
    api.killAll();
    await wait(0.5);
    api.teleport(x, z);
    const e = BOSSES[id] ? G.game.spawnBoss(id, x + 0.3, z) : G.game.spawnEnemy(id, x + 0.3, z, { aggro: 'hunt' });
    for (t = 0; t < 12 && e.alive && !e.act; t += STEP) { hero.pos.x = e.pos.x + 0.3; hero.pos.z = e.pos.z; await api.step(STEP, 1); }
    if (e.alive && !e.act) bad.push(`${id} never attacks a hero who stands inside it`);
  }
  api.killAll();
  return bad;
}

function checkBoss(id, r) {
  const want = BOSS_CHECKS[id], bad = [];
  if (!r.won) bad.push(r.bossHp > 0 ? `lost with ${Math.round(r.bossHp * 100)} % boss hp left after ${Math.round(r.dur)} s` : 'lost');
  if (r.phases < r.phaseCount && r.won) bad.push(`phases ${r.phases}/${r.phaseCount}`);
  if (r.won) {
    for (const a of want.adds) if (!r.adds.includes(a)) bad.push(`no ${a}`);
    for (const p of want.special) if (!r.patterns.includes(p)) bad.push(`no ${p}`);
    if (want.flag && !r.flags.includes(want.flag)) bad.push(`not ${want.flag}`);
  }
  if (r.stuck.length) bad.push(`stuck: ${r.stuck[0]}`);
  return bad;
}

function table(rows) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const width = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c]).length)));
  const line = (cells) => cells.map((c, i) => (i < 2 ? String(c).padEnd(width[i]) : String(c).padStart(width[i]))).join('  ');
  console.log(line(cols));
  for (const r of rows) console.log(line(cols.map((c) => r[c])));
}

const jobs = [];
if (only.includes('boss')) {
  for (const boss of list(args.boss, Object.keys(BOSS_CHECKS))) for (const cls of classes) for (let i = 0; i < runs; i++) {
    const chapter = BOSS_CHECKS[boss].chapter;
    jobs.push({ boss, cls, chapter, level: BOSS_LEVELS[chapter], difficulty, seed: seed + i, max: MAX_FIGHT });
  }
}
if (only.includes('mob')) {
  for (const mob of list(args.type, Object.keys(MOB_CHAPTERS))) for (const cls of classes) for (let i = 0; i < runs; i++) {
    const chapter = MOB_CHAPTERS[mob];
    jobs.push({ mob, cls, chapter, level: BOSS_LEVELS[chapter] - 1, difficulty, seed: seed + i, count: 4, max: MAX_FIGHT });
  }
}

const server = await startServer();
const results = new Array(jobs.length);
const problems = new Set();
const broken = [];
let next = 0, rulesRun = false;
async function worker() {
  const session = await openBrowser({ viewport: { width: 320, height: 180 } });
  try {
    await openGame(session.page, server.base, { quality: 'low' });
    if (only.includes('rules') && !rulesRun) {
      rulesRun = true;
      broken.push(...await session.page.evaluate(rules));
    }
    while (next < jobs.length) {
      const index = next++;
      results[index] = await session.page.evaluate(fight, jobs[index]);
    }
  } finally {
    for (const e of session.errors) problems.add(e);
    await session.close();
  }
}
try {
  await Promise.all(Array.from({ length: Math.min(jobs.length || 1, Number(args.workers ?? os.cpus().length)) }, worker));
} catch (err) { problems.add(`gauntlet aborted: ${err.message}`); } finally { server.stop(); }

/** The runs of one fight as one record: averages, and only what no run has shown counts as unseen. */
function merge(rs) {
  const mean = (key) => rs.reduce((sum, r) => sum + r[key], 0) / rs.length;
  return { ...rs[0], won: rs.every((r) => r.won), bossHp: Math.max(...rs.map((r) => r.bossHp)), phases: Math.min(...rs.map((r) => r.phases)),
    dur: mean('dur'), damage: mean('damage'), potions: mean('potions'), miloDamage: mean('miloDamage'), miloDowns: mean('miloDowns'),
    unseen: rs[0].allPatterns.filter((p) => !rs.some((r) => r.patterns.includes(p))) };
}

const pct = (v) => `${Math.round(v * 100)}%`;
let failed = broken.length;
const bossRows = [], mobRows = [], notes = broken.map((b) => `FAIL rule: ${b}`);
const one = (v) => (Math.round(v * 10) / 10).toString();
const fights = new Map();                                // "boss|class" → its runs
jobs.forEach((job, i) => {
  const r = results[i];
  if (!r) { failed++; return; }
  for (const e of r.errors) problems.add(e);
  const bad = job.boss ? checkBoss(job.boss, r) : r.won ? [] : ['lost'];
  const counted = difficulty === 'hard' ? bad.filter((b) => !b.startsWith('lost')) : bad;
  if (counted.length) { failed++; notes.push(`FAIL ${job.boss ?? job.mob} × ${job.cls} (seed ${job.seed}): ${counted.join(', ')}`); }
  const key = `${job.boss ?? job.mob}|${job.cls}`;
  if (!fights.has(key)) fights.set(key, { job, rs: [] });
  fights.get(key).rs.push(r);
});
for (const { job, rs } of fights.values()) {
  const r = merge(rs);
  if (job.boss) {
    bossRows.push({ boss: job.boss, class: job.cls, result: r.won ? 'won' : `LOST ${pct(r.bossHp)}`, 'time s': Math.round(r.dur), 'hero dmg': pct(r.damage),
      potions: one(r.potions), 'milo dmg': pct(r.miloDamage), downs: one(r.miloDowns), phases: `${r.phases}/${r.phaseCount}`, unseen: r.unseen.join(' ') || '-' });
  } else mobRows.push({ enemy: job.mob, class: job.cls, 'kill s': r.dur.toFixed(1), 'hero dmg': pct(r.damage / job.count), result: r.won ? 'ok' : 'hero died' });
}
if (args.json) console.log(JSON.stringify({ difficulty, rules: broken, jobs: jobs.map((job, i) => ({ ...job, ...results[i] })), failed, problems: [...problems] }));
else {
  console.log(`\nGauntlet · ${difficulty} · seed ${seed}\n`);
  table(bossRows);
  if (mobRows.length) { if (bossRows.length) console.log(''); table(mobRows); }
  console.log(`\n${notes.length ? `${notes.join('\n')}\n` : ''}${failed ? `${failed} checks failed` : 'all checks passed'}`);
  if (problems.size) console.log(`errors:\n  ${[...problems].join('\n  ')}`);
}
process.exit(failed || problems.size ? 1 : 0);
