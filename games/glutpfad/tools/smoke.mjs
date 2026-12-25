// Smoke test: boots to the title screen, then starts every class in the sandbox chapter, simulates 20 seconds with
// the autopilot and draws a frame. Fails (exit code 1) on any console error, page error or frame error.
//   node tools/smoke.mjs [--mobile] [--seconds 20] [--chapter sandbox] [--quality low]
import { parseArgs, startServer, openBrowser, openGame } from './dev-core-lib.mjs';

const args = parseArgs();
const seconds = Number(args.seconds ?? 20);
const chapter = /^\d+$/.test(String(args.chapter ?? '')) ? Number(args.chapter) : args.chapter ?? 'sandbox';
const server = await startServer();
const session = await openBrowser({ mobile: !!args.mobile });
const { page, errors } = session;
const problems = [];
const check = (ok, text) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) problems.push(text); };

try {
  await openGame(page, server.base, { quality: args.quality ?? 'low' });
  const title = await page.evaluate(() => ({
    state: window.__glut.G.state,
    menu: !!document.querySelector('#ui .gp-title'),
    boot: document.getElementById('boot').hidden,
    canvas: document.getElementById('game').width,
  }));
  console.log('title');
  check(title.state === 'title' && title.menu, `title screen is up (state "${title.state}")`);
  check(title.boot, 'boot overlay is hidden');
  check(title.canvas > 0, 'canvas has a size');

  for (const classId of ['elf', 'dwarf', 'human']) {
    console.log(classId);
    const start = await page.evaluate(([cls, ch]) => window.__glut.start(cls, ch, {}), [classId, chapter]);
    check(start.chapter !== null && start.player?.alive === true, `chapter "${start.chapter}" loaded with hero and Milo (${start.actors} actors)`);
    await page.evaluate(() => window.__glut.autopilot(true, { menus: false }));
    const st = await page.evaluate(([dt, n]) => window.__glut.step(dt, n), [1 / 30, Math.round(seconds * 30)]);
    await page.evaluate(() => { window.__glut.autopilot(false); window.__glut.render(); });
    const report = await page.evaluate(() => window.__glut.report());
    const simulated = Math.round((st.time - start.time) * 10) / 10;
    check(simulated >= seconds * 0.5, `simulated ${simulated} s, now "${st.state}" in beat ${st.beat} (${st.beatType})`);
    check(st.player !== null && st.milo !== null, `hero ${st.player?.hp}/${st.player?.hpMax} hp, Milo ${st.milo?.hp}/${st.milo?.hpMax} hp`);
    check(st.drawCalls > 0, `frame drawn: ${st.drawCalls} draw calls, ${Math.round(st.triangles / 1000)}k triangles`);
    check(report.frameErrors.length === 0 && report.errors.length === 0, `no frame errors${report.frameErrors.length ? `: ${report.frameErrors.join(' | ')}` : ''}`);
  }
  check(errors.length === 0, `no console errors${errors.length ? `:\n       ${[...new Set(errors)].join('\n       ')}` : ''}`);
} catch (err) {
  problems.push(err.message);
  console.error('smoke test aborted:', err.message);
  if (errors.length) console.error([...new Set(errors)].join('\n'));
} finally {
  await session.close();
  server.stop();
}
console.log(problems.length ? `\nSMOKE TEST FAILED (${problems.length})` : '\nsmoke test passed');
process.exit(problems.length ? 1 : 0);
