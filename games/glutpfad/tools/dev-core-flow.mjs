// End-to-end check of the game shell through the real UI and real input devices:
// title → class select → controls overview → chapter 1 → move/attack → HUD → pause/resume → auto-pause → phone turned
// upright and back (details: dev-turned.mjs) → pause during a dialogue → death → retry (rewards stay, none is paid twice) → reload → continue →
// Milo lost → chapter complete → camp (skills, equipment, merchant) → chapter selection → last chapter → credits → title.
//   node tools/dev-core-flow.mjs [--mobile] [--quality low] [--class dwarf]
// Screenshots go to dev/out/core-flow-<d|m>-*.png. Exit code 1 when a check fails or the console shows an error.
import { parseArgs, startServer, openBrowser, outPath, MOBILE } from './dev-core-lib.mjs';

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
const press = async (selector, hasText) => {
  const target = page.locator(selector, hasText ? { hasText } : undefined).first();
  await target.waitFor({ state: 'visible', timeout: 20000 });
  if (mobile) await target.tap(); else await target.click();
};
const LIVE = ['playing', 'cutscene', 'dialogue'];
const waitState = (wanted, timeout = 90000) => page.waitForFunction(
  (list) => list.includes(window.__glut.G.state) && !window.__glut.G.game.loading, [].concat(wanted), { timeout });
const sound = () => glut(() => `${window.__glut.G.audio.music}/${window.__glut.G.audio.ambience}/${window.__glut.G.audio.intensity}`);
const profile = () => glut(() => JSON.parse(JSON.stringify(window.__glut.G.profile)));
const url = `${server.base}index.html?debug=1&mute=1&quality=${args.quality ?? 'low'}`;

async function boot() {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__glut, null, { timeout: 60000 });
  await glut(() => window.__glut.ready.then(() => true));
  await page.waitForTimeout(1200);
}

/** Get through title card, cutscenes and dialogue with the real skip input until the hero can act. */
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

/** Let the bot play until `until(page state)` holds. */
async function bot(until, rounds = 160) {
  await glut(() => { window.__glut.god(true); window.__glut.autopilot(true, { menus: false }); });
  let st = null;
  for (let i = 0; i < rounds; i++) {
    st = await glut(() => window.__glut.step(1 / 30, 90));
    if (st.stuck || await until(st)) break;
  }
  await glut(() => { window.__glut.autopilot(false); window.__glut.god(false); window.__glut.run(); });
  return st;
}

async function kill(target) {
  await glut((who) => {
    const G = window.__glut.G, a = who === 'milo' ? G.halfling : G.player;
    a.deathless = false; a.hp = 1;
    G.combat.damage(null, a, { amount: 999, kind: 'phys', canBlock: false, raw: true });
  }, target);
}

try {
  // ── title ──
  console.log(`flow (${mobile ? 'mobile 844x390 touch' : 'desktop 960x540'})`);
  await boot();
  let st = await state();
  check(st.state === 'title', `title is up (${st.drawCalls} draw calls, ${Math.round(st.triangles / 1000)}k triangles)`);
  check((await sound()) === 'title/forest_night/0', `title sound: ${await sound()}`);
  check(await glut(() => document.getElementById('boot').hidden), 'boot overlay hidden');
  const titleButtons = () => glut(() => [...document.querySelectorAll('.gp-title__menu .gp-button')].filter((b) => !b.hidden).map((b) => b.textContent));
  check((await titleButtons()).join() === 'Neues Spiel', 'without a save the title offers only "Neues Spiel"');
  await shot('1-title');

  // ── new game → class select → controls overview ──
  await press('.gp-title__menu .gp-button:not([hidden])');
  await page.waitForSelector('.gp-select__cards', { timeout: 10000 });
  await page.waitForTimeout(700);
  await shot('2-select');
  const card = page.locator('.gp-select__cards > *').nth(Math.max(0, ['elf', 'dwarf', 'human'].indexOf(classId)));
  if (mobile) await card.tap(); else await card.click();
  await page.waitForTimeout(300);
  await press('.gp-select__foot .gp-button--primary');
  await page.waitForSelector('.gp-sheet--first', { timeout: 5000 });
  await page.waitForTimeout(400);
  await shot('3-controls');
  await press('.gp-sheet--first .gp-button--primary');
  await waitState(LIVE);
  st = await state();
  const first = st.chapter;
  check(first === 'ch01' && st.player?.alive && st.milo, `chapter "${first}" loaded: hero ${st.player?.hp} hp, Milo ${st.milo?.hp} hp`);
  check(await glut((c) => window.__glut.G.profile.classId === c && window.__glut.G.settings.seenControls === true, classId), `profile class is ${classId}, controls overview counts as seen`);
  st = await skipIntro();
  check((await sound()).startsWith('village/'), `chapter sound: ${await sound()}`);
  check(st.state === 'playing', `intro skipped with real input → ${st.script}`);
  await page.waitForTimeout(600);
  await shot('4-playing');

  // ── movement, attack, HUD ──
  const before = st.player;
  const cdp = mobile ? await page.context().newCDPSession(page) : null;
  const point = (x, y) => ({ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 });
  if (mobile) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(140, 280)] });
    await page.waitForTimeout(100);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(140, 205)] });
    await page.waitForTimeout(3500);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.keyboard.down('w');
    await page.waitForTimeout(3500);
    await page.keyboard.up('w');
  }
  st = await state();
  const moved = Math.hypot(st.player.x - before.x, st.player.z - before.z);
  check(moved > 2, `hero moved ${moved.toFixed(1)} m by ${mobile ? 'touch stick' : 'keyboard'} (${st.fps} fps, ${st.drawCalls} calls, ${Math.round(st.triangles / 1000)}k tris)`);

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
  await shot('5-pause');
  await page.waitForTimeout(600);
  check((await state()).time === frozen, 'simulation is frozen while paused');
  await press('.gp-pause .gp-button--primary');
  await page.waitForTimeout(500);
  check((await state()).state === 'playing', 'resume returns to play');
  await glut(() => { window.__glut.G.game.autoPause = true; window.dispatchEvent(new Event('blur')); });
  await page.waitForTimeout(300);
  check((await state()).state === 'paused', 'losing focus pauses the game');
  await glut(() => { window.__glut.G.game.resume(); window.__glut.G.game.autoPause = false; });

  // ── phone held upright and back ──
  if (mobile) {
    // Through the protocol, because the game went fullscreen with the first tap and windows then refuse to resize.
    const turn = (upright) => cdp.send('Emulation.setDeviceMetricsOverride', { mobile: true, deviceScaleFactor: 1,
      width: upright ? MOBILE.height : MOBILE.width, height: upright ? MOBILE.width : MOBILE.height });
    await turn(true);
    await page.waitForTimeout(500);
    check(await glut(() => window.__glut.G.state === 'playing' && document.documentElement.classList.contains('is-turned') && !document.querySelector('.gp-pause')),
      'upright phone: the stage turns and the game goes on');
    await turn(false);
    await page.waitForTimeout(500);
    check(await glut(() => window.__glut.G.state === 'playing' && !document.documentElement.classList.contains('is-turned')), 'turned back: the stage lies straight, the game goes on');
    await page.locator('.gp-touch [data-action="pause"]').first().tap();
    await page.waitForTimeout(300);
    await turn(true);
    await page.waitForTimeout(400);
    await turn(false);
    await page.waitForTimeout(400);
    check((await state()).state === 'paused', 'a pause made by the player outlasts turning the phone');
    await press('.gp-pause .gp-button--primary');
    await page.waitForTimeout(300);
  }

  // ── pause during a dialogue ──
  await glut(() => { window.__flowTalk = false; window.__glut.G.ui.dialogue([{ who: 'milo', text: 'Hörst du das? Der Wind hat sich gedreht, und es riecht nach kalter Asche.' }]).then(() => { window.__flowTalk = true; }); });
  await page.waitForTimeout(400);
  if (mobile) await press('.gp-storypause'); else await page.keyboard.press('p');
  await page.waitForSelector('.gp-pause', { timeout: 5000 });
  await page.waitForTimeout(400);
  const typed = () => glut(() => document.querySelector('.gp-dlg__shown').textContent.length);
  const chars = await typed();
  await shot('6-pause-dialogue');
  await page.waitForTimeout(700);
  check((await typed()) === chars, 'the dialogue stands still behind the pause menu');
  await press('.gp-pause .gp-button--primary');
  await page.waitForTimeout(500);
  check((await state()).state === 'dialogue' && !(await glut(() => window.__flowTalk)), 'resume returns to the dialogue');
  await glut(() => window.__glut.G.ui.skipDialogue());
  await page.waitForTimeout(300);
  check((await state()).state === 'playing' && await glut(() => window.__flowTalk), 'and the dialogue returns to play');

  // ── checkpoint → reward → death → retry ──
  st = await bot(async () => (await profile()).checkpoint?.id);
  const cp = (await profile()).checkpoint;
  check(!!cp?.id, `the bot reaches checkpoint "${cp?.id}" (beat ${cp?.beat}, ${st.time} s)`);
  const pay = () => glut(() => { const G = window.__glut.G; G.script.grant({ gold: 40 }, '900'); return G.profile.gold; });
  const gold = await pay();
  await kill('hero');
  await waitState('dead', 20000);
  await page.waitForSelector('.gp-over', { timeout: 8000 });
  await page.waitForTimeout(900);
  await shot('7-gameover');
  await press('.gp-over .gp-button--primary');
  await waitState(LIVE);
  st = await state();
  check(st.beat >= cp.beat && st.player.alive && st.player.hp > 1, `retry resumes at the checkpoint: beat ${st.beat} (${st.beatType}), hero ${st.player.hp}/${st.player.hpMax} hp`);
  check((await profile()).gold === gold && (await pay()) === gold, `a reward is paid once: ${gold} gold before and after the retry`);
  check((await profile()).stats.deaths === 1, 'death counted in the profile');

  // ── reload → continue ──
  await boot();
  check((await titleButtons()).includes('Fortsetzen'), 'title offers "Fortsetzen" after a reload');
  await shot('8-title-save');
  await press('.gp-title__menu .gp-button', 'Neues Spiel');
  await page.waitForTimeout(400);
  check(await glut(() => !!document.querySelector('.gp-modal')), '"Neues Spiel" asks before it replaces the save');
  await press('.gp-modal .gp-button', 'Abbrechen');
  await press('.gp-title__menu .gp-button', 'Fortsetzen');
  await waitState(LIVE);
  st = await state();
  check(st.chapter === first && st.beat >= cp.beat, `continue resumes at beat ${st.beat} (${st.beatType}), level ${st.player.level}`);

  // ── Milo lost ──
  await skipIntro();
  await kill('milo');
  const timer = await glut(() => (window.__glut.G.halfling.downed ? window.__glut.G.halfling.downedTimer : 0));
  check(timer > 0, `Milo goes down instead of dying (${timer.toFixed(1)} s to help him)`);
  await page.waitForTimeout(1200);
  await shot('9-milo-down');
  await glut((n) => window.__glut.step(1 / 30, n), Math.ceil((timer + 4) * 30));
  await glut(() => window.__glut.run());
  await waitState('dead', 20000);
  const reason = await glut(() => window.__glut.report().deaths.at(-1)?.reason);
  check(reason === 'milo', `the chapter fails when nobody helps Milo (reason "${reason}")`);
  await press('.gp-over .gp-button--primary');
  await waitState(LIVE);

  // ── finish the chapter → summary → camp ──
  st = await bot((s) => s.state === 'chapterEnd');
  check(st.state === 'chapterEnd', `the bot finishes the chapter (${st.time} s simulated${st.stuck ? `, stuck: ${st.stuck.reason}` : ''})`);
  await page.waitForSelector('.gp-done', { timeout: 8000 });
  await page.waitForTimeout(900);
  await shot('10-complete');
  await press('.gp-done .gp-button--primary');
  await page.waitForSelector('.gp-camp', { timeout: 8000 });
  check((await sound()) === 'camp/fire/0', `camp sound: ${await sound()}`);
  check(await glut(() => /1 von 7/.test(document.querySelector('.gp-rest__stats').textContent)), 'camp overview counts the first Wachfeuer');
  await glut(() => { const G = window.__glut.G; G.profile.skillPoints = 2; G.profile.gold = 500; G.profile.potions = 1; });

  await press('.gp-tab', 'Fähigkeiten');
  await press('.gp-tree .gp-node.is-open');
  await press('.gp-detail__action .gp-button--primary');
  let p = await profile();
  check(p.skillPoints === 1 && Object.values(p.skills).reduce((n, r) => n + r, 0) > 0, 'skill point spent by touch or click');
  await press('.gp-skills__reset');
  await page.waitForTimeout(300);
  if (await glut(() => !!document.querySelector('.gp-modal'))) await press('.gp-modal .gp-button--primary');
  check((await profile()).skillPoints === 2, 'talents can be redistributed in the camp');
  await press('.gp-tree .gp-node.is-open');
  await press('.gp-detail__action .gp-button--primary');
  p = await profile();
  const learned = JSON.stringify(p.skills);
  await shot('11-camp-skills');
  await press('.gp-tab', 'Händler');
  await press('.gp-detail__action .gp-button--primary');
  p = await profile();
  check(p.potions === 2 && p.gold < 500, `potion bought (${500 - p.gold} gold)`);
  const gear = p.inventory.length;
  await press('.gp-item--shop:not(.is-owned):not(.is-poor) >> nth=1');
  await shot('12-camp-shop');
  await press('.gp-detail__action .gp-button--primary');
  p = await profile();
  const bought = p.inventory.at(-1);
  const auto = JSON.stringify(p.equipment);
  check(p.inventory.length === gear + 1, `item bought: ${bought} (now wearing ${auto})`);
  await press('.gp-tab', 'Ausrüstung');
  await press('.gp-item:not(.is-worn)');
  await press('.gp-detail__action .gp-button--primary');
  await shot('13-camp-equip');
  p = await profile();
  const worn = JSON.stringify(p.equipment);
  check(worn !== auto, `another item equipped: ${worn}`);
  await boot();
  await press('.gp-title__menu .gp-button', 'Fortsetzen');
  await page.waitForSelector('.gp-camp', { timeout: 15000 });
  check((await profile()).atCamp === true, 'after a reload at the camp the camp opens again');
  await press('.gp-camp__rail .gp-button--primary');
  await waitState(LIVE);
  p = await profile();
  st = await state();
  check(st.chapter === 'ch02' && JSON.stringify(p.skills) === learned && JSON.stringify(p.equipment) === worn && p.potions >= 2,
    `after a reload the journey goes on in "${st.chapter}" with skills and gear intact`);

  // ── chapter selection ──
  await glut(() => window.__glut.G.game.toTitle());
  await waitState('title', 30000);
  await press('.gp-title__menu .gp-button', 'Kapitelauswahl');
  await page.waitForTimeout(400);
  await shot('14-chapters');
  check(await glut(() => document.querySelectorAll('.gp-chapters .gp-node').length) === 2, 'chapter selection lists the finished chapter and the current one');
  await press('.gp-chapters .gp-node.is-learned');
  await waitState(LIVE);
  p = await profile();
  check((await state()).chapter === first && p.parked?.chapterIndex === 1, 'a finished chapter can be played again, the place in the story is kept');

  // ── the last chapter → credits → title ──
  await glut(() => {
    const G = window.__glut.G;
    Object.assign(G.profile, { parked: null, completed: [0, 1, 2, 3, 4, 5, 6, 7, 8], chapterIndex: 9 });
    G.game.loadChapter(9);
  });
  await page.waitForFunction(() => window.__glut.G.chapter?.id === 'ch10' && !window.__glut.G.game.loading, null, { timeout: 90000 });
  await glut(() => window.__glut.G.game.completeChapter());
  await page.waitForSelector('.gp-done', { timeout: 8000 });
  await press('.gp-done .gp-button--primary');
  await page.waitForSelector('.gp-credits', { timeout: 8000 });
  await page.waitForTimeout(1500);
  await shot('15-credits');
  check((await sound()) === 'credits/none/0', `credits sound: ${await sound()}`);
  await press('.gp-credits__skip');
  await waitState('title', 30000);
  await page.waitForTimeout(1500);
  st = await state();
  check(st.state === 'title' && st.chapter === null && st.actors === 0, 'back at the title screen with the world unloaded');
  check((await titleButtons()).join() === 'Kapitelauswahl,Neues Spiel', `finished game: ${(await titleButtons()).join(', ')}`);
  await shot('16-title-finished');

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
