// Let the autopilot play a chapter headless and report how it went.
//   node tools/autoplay.mjs --chapter sandbox --class human [--difficulty normal] [--level N] [--god]
//                           [--choice N] [--secrets] [--seed N] [--fps 30] [--json]
//                           [--max 2400] [--shots] [--force] [--quality low] [--verbose]
//                           [--flags vargaSpared,ghostRested=false] [--checkpoint cp2]
// Simulates with __glut.step (no rendering). Prints the beat timeline with simulated time per beat, deaths and
// stuck reports. Exit code 0 = chapter completed without stuck report or error, 1 otherwise.
//   --choice   option taken in choice beats (0-based, default 0)     --secrets  also visit optional triggers, chests, lore stones
//   --seed     repeatable run                                        --fps      simulation steps per second
//   --force    complete a beat the bot is stuck on (reported, still exit 1) so the rest of the chapter gets tested
//   --flags    story flags set before the chapter starts             --checkpoint  resume at this checkpoint with a fresh hero
//   --json     print one JSON line instead of the report: totals plus beats [{beat, type, text, dur (sim s), damage, potions}].
//              Dialogue, choices and cutscenes are skipped by the bot, so `dur` is playing time without reading time.
import { parseArgs, parseFlags, startServer, openBrowser, openGame, outPath } from './dev-core-lib.mjs';

const args = parseArgs();
const chapter = args.chapter ?? 'sandbox';
const classId = args.class ?? 'human';
const maxSim = Number(args.max ?? 2400);          // simulated seconds before the run is abandoned
const fps = Number(args.fps ?? 30);
const STEP = 1 / fps, CHUNK = Math.round(3 * fps);   // 3 simulated seconds per round trip
const bot = { menus: false, choice: Number(args.choice ?? 0), secrets: !!args.secrets };
const log = (text) => { if (!args.json) console.log(text); };

const server = await startServer();
const session = await openBrowser();
const { page, errors } = session;
let exitCode = 0;
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`;

try {
  await openGame(page, server.base, { quality: args.quality ?? 'low' });
  const started = Date.now();
  await page.evaluate(([cls, ch, o]) => window.__glut.start(cls, ch, o), [classId, chapter, {
    difficulty: args.difficulty, level: args.level ? Number(args.level) : undefined, god: !!args.god, quality: args.quality ?? 'low',
    seed: args.seed === undefined ? undefined : Number(args.seed), flags: parseFlags(args.flags), checkpoint: args.checkpoint,
  }]);
  const engage = () => page.evaluate((o) => window.__glut.autopilot(true, o), bot);
  await engage();

  let state = null, forced = 0, deaths = 0, shot = 0, lastBeat = -1, lastStuckT = -1;
  for (;;) {
    state = await page.evaluate(([dt, n]) => window.__glut.step(dt, n), [STEP, CHUNK]);
    if (args.verbose) log(`  ${fmt(state.time)} ${state.state} ${state.script ?? ''}`);
    if (args.shots && state.beat !== lastBeat) {
      lastBeat = state.beat;
      await page.evaluate(() => window.__glut.render());
      await page.screenshot({ path: outPath(`dev/out/autoplay-${chapter}-${classId}-${String(shot++).padStart(2, '0')}.png`) });
    }
    if (state.state === 'chapterEnd') break;
    if (state.state === 'dead') {
      deaths++;
      if (deaths > 12) { log('too many deaths, giving up'); exitCode = 1; break; }
      await page.evaluate(() => window.__glut.G.ui.root.querySelector('.gp-over .gp-button--primary')?.click());
      await page.waitForFunction(() => window.__glut.G.state === 'playing' && !window.__glut.G.game.loading, null, { timeout: 60000 });
      await engage();
      continue;
    }
    if (state.stuck && state.stuck.t !== lastStuckT) {
      lastStuckT = state.stuck.t;
      exitCode = 1;
      log(`STUCK at ${fmt(state.stuck.t)} (${state.stuck.at.x}, ${state.stuck.at.z}): ${state.stuck.reason}\n      ${state.stuck.beat}`);
      if (!args.force) break;
      const type = await page.evaluate(() => { window.__glut.killAll(); return window.__glut.completeBeat(); });
      log(`      --force: completed beat "${type}"`);
      await engage();
      forced++;
    }
    if (state.time > maxSim) { log(`abandoned after ${maxSim} simulated seconds`); exitCode = 1; break; }
    if (errors.length) { exitCode = 1; break; }
  }

  const report = await page.evaluate(() => window.__glut.report());
  const completed = state.state === 'chapterEnd';
  const problems = [...new Set([...errors, ...report.errors, ...report.frameErrors])];
  if (problems.length || !completed) exitCode = 1;
  const beats = report.timeline.map((b, i) => {
    const next = report.timeline[i + 1], end = next?.metrics ?? report.metrics;
    return { beat: b.beat, type: b.type, text: b.text, t: b.t, dur: +((next?.t ?? report.time) - b.t).toFixed(1),
      damage: +(end.damage - b.metrics.damage).toFixed(2), potions: end.potions - b.metrics.potions };
  });
  const m = report.metrics;
  if (args.json) {
    console.log(JSON.stringify({ chapter, class: classId, difficulty: args.difficulty ?? 'normal', completed, simTime: report.time,
      deaths: report.deaths, stuck: report.stuck, forced, ...m, errors: problems, stats: report.complete?.stats ?? null, beats }));
  } else {
    console.log(`\nAutoplay · chapter "${chapter}" · ${classId} · ${args.difficulty ?? 'normal'}${args.god ? ' · god' : ''}`);
    console.log('  sim     dur   beat type        dmg  pot  text');
    for (const b of beats) {
      console.log(`  ${fmt(b.t)} ${b.dur.toFixed(1).padStart(6)}  ${String(b.beat).padStart(3)}  ${b.type.padEnd(10)} `
        + `${`${Math.round(b.damage * 100)}%`.padStart(4)} ${String(b.potions).padStart(3)}   ${b.text}`);
    }
    console.log(`\n  result: ${completed ? 'COMPLETED' : `ended in state "${state.state}"`}`);
    console.log(`  simulated ${fmt(report.time)} (${(report.time / 60).toFixed(1)} min) in ${((Date.now() - started) / 1000).toFixed(0)} s real time`);
    console.log(`  hero lost ${Math.round(m.damage * 100)} % of an HP bar, ${m.potions} potions · Milo lost ${Math.round(m.miloDamage * 100)} %, down ${m.miloDowns}× · ${m.kills} kills`);
    console.log(`  deaths: ${report.deaths.length}${report.deaths.map((d) => `\n    ${fmt(d.t)} ${d.reason} · ${d.beat}`).join('')}`);
    console.log(`  stuck reports: ${report.stuck.length}${forced ? ` (${forced} beats forced)` : ''}`);
    if (report.complete?.stats) console.log(`  stats: ${JSON.stringify(report.complete.stats)}`);
    if (problems.length) console.log(`  errors:\n    ${problems.join('\n    ')}`);
  }
} catch (err) {
  console.error('autoplay failed:', err.message);
  if (errors.length) console.error(errors.join('\n'));
  exitCode = 1;
} finally {
  await session.close();
  server.stop();
}
process.exit(exitCode);
