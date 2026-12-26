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
//   --enemies wicht:3,schrat:1  spawn enemies in front of the hero (after moving him)   --boss <id>  a boss fight there
//   --flags a,b=false            story flags set beforehand       --checkpoint <id> resume there instead of at the start
//   --beat <n>                  force the script forward to beat n (0-based index in chapter.script)
//   --nohud                     hide the HUD overlay           --autopilot <s> let the bot play that long first
// Starts its own server on a free port. Exit code 1 on console errors.
import { parseArgs, parseFlags, startServer, openBrowser, openGame, outPath } from './dev-core-lib.mjs';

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
    await page.evaluate(([cls, ch, o]) => window.__glut.start(cls, ch, { god: true, ...o }), [args.class ?? 'human', ref,
      { flags: parseFlags(args.flags), checkpoint: args.checkpoint }]);
    if (args.beat !== undefined) {
      const reached = await page.evaluate(async (n) => {
        const g = window.__glut;
        for (let i = 0; i < 4000 && g.G.script.running && g.G.script.beatIndex < n; i++) { g.killAll(); g.completeBeat(); await g.step(1 / 30, 2); }
        return g.G.script.beatIndex;
      }, Number(args.beat));
      console.log(`  at beat ${reached}`);
    } else await page.evaluate(() => window.__glut.settle());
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
    if (args.enemies || args.boss) {
      await page.evaluate(([list, boss]) => {
        const { G } = window.__glut, p = G.player.pos, yaw = G.cam.yaw;
        const spot = (side, ahead) => {
          const x = p.x + Math.sin(yaw) * ahead + Math.cos(yaw) * side, z = p.z + Math.cos(yaw) * ahead - Math.sin(yaw) * side;
          return G.level.nearestWalkable(x, z, 8) ?? { x, z };
        };
        const types = list.flatMap(([type, n]) => Array(n).fill(type));
        types.forEach((type, i) => { const s = spot((i - (types.length - 1) / 2) * 2.4, 6 + (i % 2) * 2.5); G.game.spawnEnemy(type, s.x, s.z, { aggro: 'hunt' }); });
        if (boss) { const s = spot(0, 8), b = G.game.spawnBoss(boss, s.x, s.z); G.ui.bossBar(b, b.name, b.title); }
      }, [String(args.enemies ?? '').split(',').filter((e) => e && e !== 'true').map((e) => { const [type, n] = e.split(':'); return [type, Number(n ?? 1)]; }), args.boss ?? null]);
    }
    await page.evaluate((n) => window.__glut.step(1 / 30, n), Math.max(1, Math.round(Number(args.wait ?? 1.5) * 30)));
    await page.evaluate(() => window.__glut.finishEnv());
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
