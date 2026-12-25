// End-to-end check of the game shell through the real UI and real input devices:
// title → new game → class select → loading → sandbox → intro → move/attack → HUD → pause/resume → auto-pause →
// death → retry from checkpoint → reload page → continue → Milo lost → chapter complete → credits → title.
//   node tools/dev-core-flow.mjs [--mobile] [--quality low] [--class dwarf]
// Screenshots go to dev/out/core-flow-<d|m>-*.png. Exit code 1 when a check fails or the console shows an error.
import { parseArgs, startServer, openBrowser, outPath } from './dev-core-lib.mjs';

const args = parseArgs();
const mobile = !!args.mobile;
const tag = mobile ? 'm' : 'd';
const classId = args.class ?? 'dwarf';
const server = await startServer();
const session = await openBrowser({ mobile });
const { page, errors, warnings } = session;
const failed = [];
const check = (ok, text) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed.push(text); };
const shot = (name) => page.screenshot({ path: outPath(`dev/out/core-flow-${tag}-${name}.png`) });
const glut = (fn, arg) => page.evaluate(fn, arg);
const state = () => glut(() => window.__glut.state());
const press = async (selector) => {
  const target = page.locator(selector).first();
  await target.waitFor({ state: 'visible', timeout: 20000 });
  if (mobile) await target.tap(); else await target.click();
};
const waitState = (wanted, timeout = 90000) => page.waitForFunction(
  (list) => list.includes(window.__glut.G.state) && !window.__glut.G.game.loading, [].concat(wanted), { timeout });
const url = `${server.base}index.html?debug=1&mute=1&quality=${args.quality ?? 'low'}`;

async function boot() {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__glut, null, { timeout: 60000 });
  await glut(() => window.__glut.ready.then(() => true));
}

/** Get through the title card, the opening cutscene and the dialogue with the real skip input. */
async function skipIntro() {
  for (let i = 0; i < 60; i++) {
    const st = await state();
    if (st.state === 'playing' && st.beatType !== 'title') return st;
    if (st.state === 'dialogue' || st.state === 'cutscene') {
      if (mobile) await page.touchscreen.tap(422, 190); else await page.keyboard.press('Enter');
    }
    await page.waitForTimeout(500);
  }
  return state();
}

try {
  // ── title ──
  console.log(`flow (${mobile ? 'mobile 844x390 touch' : 'desktop 960x540'})`);
  const t0 = Date.now();
  await boot();
  await page.waitForTimeout(1500);
  let st = await state();
  check(st.state === 'title', `title after ${Date.now() - t0} ms (${st.drawCalls} draw calls, ${Math.round(st.triangles / 1000)}k triangles)`);
  check(await glut(() => document.getElementById('boot').hidden), 'boot overlay hidden');
  check(!(await glut(() => [...document.querySelectorAll('.gp-title__menu .gp-button')].some((b) => !b.hidden && /Fortsetzen/.test(b.textContent)))),
    'no "Fortsetzen" without a save');
  await shot('1-title');

  // ── new game → class select ──
  await press('.gp-title__menu .gp-button:not([hidden])');
  await page.waitForSelector('.gp-select__cards', { timeout: 10000 });
  await page.waitForTimeout(700);
  await shot('2-select');
  const index = ['elf', 'dwarf', 'human'].indexOf(classId);
  const card = page.locator('.gp-select__cards > *').nth(Math.max(0, index));
  if (mobile) await card.tap(); else await card.click();
  await page.waitForTimeout(300);
  await press('.gp-select__foot .gp-button--primary');
  await page.waitForTimeout(650);
  await shot('3-loading');
  await waitState(['playing', 'cutscene', 'dialogue']);
  st = await state();
  check(st.chapter === 'sandbox' && st.player?.alive && st.milo, `chapter "${st.chapter}" loaded: hero ${st.player?.hp} hp, Milo ${st.milo?.hp} hp`);
  check(await glut((c) => window.__glut.G.profile.classId === c, classId), `profile class is ${classId}`);
  await page.waitForTimeout(1800);
  await shot('4-chapter');

  // ── intro ──
  st = await skipIntro();
  check(st.state === 'playing' && st.beatType === 'goto', `intro skipped with real input → ${st.script}`);
  await page.waitForTimeout(600);
  await shot('5-playing');

  // ── movement, attack, HUD ──
  const before = st.player;
  const cdp = mobile ? await page.context().newCDPSession(page) : null;
  const point = (x, y) => ({ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 });
  if (mobile) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(140, 280)] });
    await page.waitForTimeout(100);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(140, 205)] });
    await page.waitForTimeout(3500);
    await shot('6-moving');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.keyboard.down('w');
    await page.waitForTimeout(3500);
    await shot('6-moving');
    await page.keyboard.up('w');
  }
  st = await state();
  const moved = Math.hypot(st.player.x - before.x, st.player.z - before.z);
  check(moved > 3, `hero moved ${moved.toFixed(1)} m by ${mobile ? 'touch stick' : 'keyboard'} (${st.fps} fps, ${st.drawCalls} calls, ${Math.round(st.triangles / 1000)}k tris)`);

  await glut(() => { window.__flowSeen = {}; const G = window.__glut.G; window.__flowTimer = setInterval(() => { window.__flowSeen[G.player?.state] = true; }, 16); });
  if (mobile) await page.locator('.gp-touch [data-action="attack"]').first().tap();
  else await glut(() => { window.__glut.G.input.simulate('attack', true); setTimeout(() => window.__glut.G.input.simulate('attack', false), 80); });
  await page.waitForTimeout(900);
  const seen = await glut(() => { clearInterval(window.__flowTimer); return Object.keys(window.__flowSeen); });
  check(seen.includes('attack') || seen.includes('heavy') || seen.includes('aim'), `attack input reaches the hero (states seen: ${seen.join(', ')})`);

  const hud = await glut(() => {
    const G = window.__glut.G, text = () => document.querySelector('.gp-hero__hp')?.textContent ?? '';
    const was = text();
    G.combat.damage(null, G.player, { amount: 23, kind: 'phys', canBlock: false });
    return new Promise((resolve) => setTimeout(() => resolve({ was, now: text(), hp: Math.round(G.player.hp),
      name: document.querySelector('.gp-hero__name')?.textContent, objective: document.querySelector('.gp-obj__text')?.textContent }), 1500));
  });
  check(hud.was !== hud.now && Math.abs(parseInt(hud.now, 10) - hud.hp) <= 1, `HUD follows the hero: "${hud.name}" ${hud.was} → ${hud.now}; objective "${hud.objective}"`);

  // ── pause / resume / auto-pause ──
  if (mobile) await page.locator('.gp-touch [data-action="pause"]').first().tap(); else await page.keyboard.press('p');
  await page.waitForSelector('.gp-pause', { timeout: 5000 });
  await page.waitForTimeout(500);
  st = await state();
  check(st.state === 'paused', 'pause menu opens');
  const frozen = st.time;
  await shot('7-pause');
  await page.waitForTimeout(600);
  check((await state()).time === frozen, 'simulation is frozen while paused');
  await press('.gp-pause .gp-button--primary');
  await page.waitForTimeout(500);
  check((await state()).state === 'playing', 'resume returns to play');
  await glut(() => { window.__glut.G.game.autoPause = true; window.dispatchEvent(new Event('blur')); });
  await page.waitForTimeout(300);
  check((await state()).state === 'paused', 'losing focus pauses the game');
  await glut(() => { window.__glut.G.game.resume(); window.__glut.G.game.autoPause = false; });

  // ── death → retry from the checkpoint ──
  await glut(() => window.__glut.autopilot(true, { menus: false }));
  for (let i = 0; i < 60; i++) {
    st = await glut(() => window.__glut.step(1 / 30, 90));
    if (st.beat >= 7) break;
  }
  await glut(() => { window.__glut.autopilot(false); window.__glut.run(); });
  check(st.beat >= 7, `autopilot fought through the arena to the checkpoint (beat ${st.beat}, ${st.time} s)`);
  const cp = await glut(() => ({ ...window.__glut.G.profile.checkpoint, flags: undefined }));
  check(cp.beat === 6, `checkpoint beat stored (resume point ${cp.beat})`);
  await glut(() => { const G = window.__glut.G; G.player.deathless = false; G.player.hp = 1; G.combat.damage(null, G.player, { amount: 999, kind: 'phys', canBlock: false, raw: true }); });
  await waitState('dead', 20000);
  await page.waitForSelector('.gp-over', { timeout: 8000 });
  await page.waitForTimeout(900);
  await shot('8-gameover');
  check(true, 'hero death leads to the game-over screen');
  await press('.gp-over .gp-button--primary');
  await waitState(['playing', 'cutscene', 'dialogue']);
  st = await state();
  check(st.state === 'playing' && st.beat === 7 && st.player.alive && st.player.hp > 1,
    `retry resumes at the checkpoint: beat ${st.beat} (${st.beatType}), hero ${st.player.hp}/${st.player.hpMax} hp at (${st.player.x}, ${st.player.z})`);
  check(await glut(() => window.__glut.G.profile.stats.deaths === 1), 'death counted in the profile');
  await page.waitForTimeout(900);
  await shot('9-retry');

  // ── reload → continue ──
  await boot();
  await page.waitForTimeout(1200);
  const cont = page.locator('.gp-title__menu .gp-button:not([hidden])', { hasText: 'Fortsetzen' });
  check(await cont.count() === 1, 'title offers "Fortsetzen" after a reload');
  await shot('10-title-save');
  if (mobile) await cont.first().tap(); else await cont.first().click();
  await waitState(['playing', 'cutscene', 'dialogue']);
  st = await state();
  check(st.chapter === 'sandbox' && st.beat === 7 && st.player.level >= 1, `continue resumes at beat ${st.beat} (${st.beatType}), level ${st.player.level}`);

  // ── Milo lost ──
  const downed = await glut(() => {
    const G = window.__glut.G, m = G.halfling;
    G.combat.damage(null, m, { amount: 999, kind: 'phys', canBlock: false, raw: true });
    return { downed: !!m.downed, timer: m.downedTimer };
  });
  check(downed.downed && downed.timer > 0, `Milo goes down instead of dying (${downed.timer?.toFixed?.(1)} s to help him)`);
  await page.waitForTimeout(1200);
  await shot('11-milo-down');
  st = await glut(() => window.__glut.step(1 / 30, Math.ceil((window.__glut.G.halfling.downedTimer + 4) * 30)));
  await glut(() => window.__glut.run());
  await waitState('dead', 20000);
  const reason = await glut(() => window.__glut.report().deaths.at(-1)?.reason);
  check(reason === 'milo', `the chapter fails when nobody helps Milo (reason "${reason}")`);
  await press('.gp-over .gp-button--primary');
  await waitState(['playing', 'cutscene', 'dialogue']);

  // ── finish the chapter → summary → credits → title ──
  await glut(() => { window.__glut.god(true); window.__glut.autopilot(true, { menus: false }); });
  for (let i = 0; i < 160; i++) {
    st = await glut(() => window.__glut.step(1 / 30, 90));
    if (st.state === 'chapterEnd' || st.stuck) break;
  }
  await glut(() => { window.__glut.autopilot(false); window.__glut.run(); });
  check(st.state === 'chapterEnd', `autopilot finishes the chapter (${st.time} s simulated${st.stuck ? `, stuck: ${st.stuck.reason}` : ''})`);
  await page.waitForSelector('.gp-done', { timeout: 8000 });
  await page.waitForTimeout(900);
  await shot('12-complete');
  await press('.gp-done .gp-button--primary');
  await page.waitForSelector('.gp-credits', { timeout: 8000 });
  await page.waitForTimeout(1500);
  await shot('13-credits');
  check(true, 'after the last chapter the credits roll');
  await press('.gp-credits__skip');
  await waitState('title', 30000);
  await page.waitForTimeout(1500);
  st = await state();
  check(st.state === 'title' && st.chapter === null && st.actors === 0, 'back at the title screen with the world unloaded');
  await shot('14-title-again');

  const report = await glut(() => window.__glut.report());
  check(report.frameErrors.length === 0, `no frame errors${report.frameErrors.length ? `: ${report.frameErrors.join(' | ')}` : ''}`);
  check(errors.length === 0, `no console errors${errors.length ? `:\n       ${[...new Set(errors)].join('\n       ')}` : ''}`);
  const unique = [...new Set(warnings)];
  if (unique.length) console.log(`  warnings (${unique.length}):\n       ${unique.slice(0, 12).join('\n       ')}`);
} catch (err) {
  failed.push(err.message);
  console.error('flow aborted:', err.message);
  await shot('abort').catch(() => {});
  if (errors.length) console.error([...new Set(errors)].join('\n'));
} finally {
  await session.close();
  server.stop();
}
console.log(failed.length ? `\nFLOW FAILED (${failed.length})` : '\nflow passed');
process.exit(failed.length ? 1 : 0);
