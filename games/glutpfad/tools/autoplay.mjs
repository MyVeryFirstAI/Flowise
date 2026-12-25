// Let the autopilot play a chapter headless and report how it went.
//   node tools/autoplay.mjs --chapter sandbox --class human [--difficulty normal] [--level N] [--god]
//                           [--max 1500] [--shots] [--force] [--quality low] [--verbose]
// Simulates with __glut.step (no rendering). Prints the beat timeline with simulated time per beat, deaths and
// stuck reports. Exit code 0 = chapter completed without stuck report or error, 1 otherwise.
// --force completes a beat the bot is stuck on (reported, still exit 1) so the rest of the chapter gets tested.
import { parseArgs, startServer, openBrowser, openGame, outPath } from './dev-core-lib.mjs';

const args = parseArgs();
const chapter = args.chapter ?? 'sandbox';
const classId = args.class ?? 'human';
const maxSim = Number(args.max ?? 1500);          // simulated seconds before the run is abandoned
const STEP = 1 / 30, CHUNK = 90;                  // 3 simulated seconds per round trip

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
  }]);
  await page.evaluate(() => window.__glut.autopilot(true, { menus: false }));

  let state = null, forced = 0, deaths = 0, shot = 0, lastBeat = -1, lastStuckT = -1;
  for (;;) {
    state = await page.evaluate(([dt, n]) => window.__glut.step(dt, n), [STEP, CHUNK]);
    if (args.verbose) console.log(`  ${fmt(state.time)} ${state.state} ${state.script ?? ''}`);
    if (args.shots && state.beat !== lastBeat) {
      lastBeat = state.beat;
      await page.evaluate(() => window.__glut.render());
      await page.screenshot({ path: outPath(`dev/out/autoplay-${chapter}-${classId}-${String(shot++).padStart(2, '0')}.png`) });
    }
    if (state.state === 'chapterEnd') break;
    if (state.state === 'dead') {
      deaths++;
      if (deaths > 12) { console.log('too many deaths, giving up'); exitCode = 1; break; }
      await page.evaluate(() => window.__glut.G.ui.root.querySelector('.gp-over .gp-button--primary')?.click());
      await page.waitForFunction(() => window.__glut.G.state === 'playing' && !window.__glut.G.game.loading, null, { timeout: 60000 });
      await page.evaluate(() => window.__glut.autopilot(true, { menus: false }));
      continue;
    }
    if (state.stuck && state.stuck.t !== lastStuckT) {
      lastStuckT = state.stuck.t;
      exitCode = 1;
      console.log(`STUCK at ${fmt(state.stuck.t)} (${state.stuck.at.x}, ${state.stuck.at.z}): ${state.stuck.reason}\n      ${state.stuck.beat}`);
      if (!args.force) break;
      const type = await page.evaluate(() => { window.__glut.killAll(); return window.__glut.completeBeat(); });
      console.log(`      --force: completed beat "${type}"`);
      await page.evaluate(() => window.__glut.autopilot(true, { menus: false }));
      forced++;
    }
    if (state.time > maxSim) { console.log(`abandoned after ${maxSim} simulated seconds`); exitCode = 1; break; }
    if (errors.length) { exitCode = 1; break; }
  }

  const report = await page.evaluate(() => window.__glut.report());
  console.log(`\nAutoplay · chapter "${chapter}" · ${classId} · ${args.difficulty ?? 'normal'}${args.god ? ' · god' : ''}`);
  console.log('  sim     dur   beat type        text');
  report.timeline.forEach((b, i) => {
    const end = report.timeline[i + 1]?.t ?? report.time;
    console.log(`  ${fmt(b.t)} ${(end - b.t).toFixed(1).padStart(6)}  ${String(b.beat).padStart(3)}  ${b.type.padEnd(10)} ${b.text}`);
  });
  console.log(`\n  result: ${state.state === 'chapterEnd' ? 'COMPLETED' : `ended in state "${state.state}"`}`);
  console.log(`  simulated ${fmt(report.time)} (${(report.time / 60).toFixed(1)} min) in ${((Date.now() - started) / 1000).toFixed(0)} s real time`);
  console.log(`  deaths: ${report.deaths.length}${report.deaths.map((d) => `\n    ${fmt(d.t)} ${d.reason} · ${d.beat}`).join('')}`);
  console.log(`  stuck reports: ${report.stuck.length}${forced ? ` (${forced} beats forced)` : ''}`);
  if (report.complete?.stats) console.log(`  stats: ${JSON.stringify(report.complete.stats)}`);
  const problems = [...new Set([...errors, ...report.errors, ...report.frameErrors])];
  if (problems.length) { exitCode = 1; console.log(`  errors:\n    ${problems.join('\n    ')}`); }
  if (state.state !== 'chapterEnd') exitCode = 1;
} catch (err) {
  console.error('autoplay failed:', err.message);
  if (errors.length) console.error(errors.join('\n'));
  exitCode = 1;
} finally {
  await session.close();
  server.stop();
}
process.exit(exitCode);
