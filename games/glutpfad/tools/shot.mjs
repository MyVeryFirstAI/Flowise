// Screenshot of the running game.
//   node tools/shot.mjs --chapter sandbox --class elf --poi arena --out dev/out/x.png [--mobile] [--top]
// Options:
//   --chapter <id|index|title>  chapter to load (default sandbox); "title" captures the title screen
//                               (with --angle <rad> for the orbit position of its camera)
//   --class <elf|dwarf|human>   hero (default human)
//   --poi <name> | --at x,z     teleport the party there before the shot
//   --yaw <rad> --pitch <rad>   camera direction (yaw 0 looks toward +Z); default: behind the hero
//   --top [--height 70]         map view from above instead of the follow camera
//   --mobile                    844x390 touch context instead of 960x540 desktop
//   --quality <low|medium|high> render tier (default medium)   --wait <s> simulated seconds before the shot (default 1.5)
//   --nohud                     hide the HUD overlay           --autopilot <s> let the bot play that long first
// Starts its own server on a free port. Exit code 1 on console errors.
import { parseArgs, startServer, openBrowser, openGame, outPath } from './dev-core-lib.mjs';

const args = parseArgs();
const chapter = String(args.chapter ?? 'sandbox');
const out = outPath(typeof args.out === 'string' ? args.out : `dev/out/shot-${chapter}.png`);
const server = await startServer();
const session = await openBrowser({ mobile: !!args.mobile });
const { page, errors } = session;
let exitCode = 0;

/** Let the browser draw `n` real frames. */
const frames = (n) => page.evaluate((count) => new Promise((resolve) => {
  let left = count;
  const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
  requestAnimationFrame(tick);
}), n);

try {
  await openGame(page, server.base, { quality: args.quality ?? 'medium' });
  if (chapter === 'title') {
    if (args.angle !== undefined) await page.evaluate((a) => { window.__glut.G.game.title.angle = a; }, Number(args.angle));
    if (args.nohud) await page.evaluate(() => { document.getElementById('ui').style.opacity = '0'; });
    await page.waitForTimeout(Number(args.wait ?? 1.5) * 1000);
  } else {
    const ref = /^\d+$/.test(chapter) ? Number(chapter) : chapter;
    await page.evaluate(([cls, ch]) => window.__glut.start(cls, ch, { god: true }), [args.class ?? 'human', ref]);
    await page.evaluate(() => window.__glut.settle());
    if (args.autopilot) {
      await page.evaluate(() => window.__glut.autopilot(true, { menus: false }));
      await page.evaluate((n) => window.__glut.step(1 / 30, n), Math.round(Number(args.autopilot) * 30));
      await page.evaluate(() => window.__glut.autopilot(false));
    }
    if (args.poi || args.at) {
      const [x, z] = args.at ? String(args.at).split(',').map(Number) : [args.poi];
      await page.evaluate(([px, pz]) => window.__glut.teleport(px, pz), [x, z]);
    }
    if (args.yaw !== undefined) await page.evaluate(([y, p]) => window.__glut.look(y, p), [Number(args.yaw), Number(args.pitch ?? 0.3)]);
    await page.evaluate((n) => window.__glut.step(1 / 30, n), Math.max(1, Math.round(Number(args.wait ?? 1.5) * 30)));
    if (args.nohud || args.top) await page.evaluate(() => { document.getElementById('ui').style.opacity = '0'; });
    if (args.top) {
      await page.evaluate((h) => window.__glut.renderTop({ height: h }), Number(args.height ?? 70));
    } else {
      await page.evaluate(() => window.__glut.run());
      await frames(4);
    }
  }
  await frames(2);
  await page.screenshot({ path: out });
  const st = await page.evaluate(() => window.__glut.state());
  console.log(`${out}\n  ${st.state} · ${st.chapter ?? 'title'} · ${st.drawCalls} draw calls · ${Math.round(st.triangles / 1000)}k triangles · ${st.quality}`);
  if (errors.length) { exitCode = 1; console.log(`  errors:\n    ${[...new Set(errors)].join('\n    ')}`); }
} catch (err) {
  console.error('shot failed:', err.message);
  if (errors.length) console.error(errors.join('\n'));
  exitCode = 1;
} finally {
  await session.close();
  server.stop();
}
process.exit(exitCode);
