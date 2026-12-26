// The game on a page that stays upright (rotation lock, portrait-only app): the stage lies turned by 90 degrees and
// everything is driven with real touches given in picture coordinates. Covers the one-time note, title, slider, native
// scrolling in menus, class select, controls overview, dialogue, stick and camera directions, every touch button, markers,
// a fight, a choice, pause, camp, chapter summary, game over, credits, and turning the device in mid-game and
// in a dialogue. Tablet and phone sizes; the layout of each screen is checked by `dev-ui.mjs all upright`.
//   node tools/dev-turned.mjs [390,375,430,820,f390,f375] [--class human] [--dpr 2]
// Screenshots as they appear on the page: dev/out/turned-<size>-<name>.png. Exit code 1 when a check fails.
import { writeFileSync } from 'node:fs';
import { parseArgs, startServer, openBrowser, outPath } from './dev-core-lib.mjs';

const args = parseArgs();
const SIZES = [
  { name: '390', width: 390, height: 844, notch: true }, { name: '375', width: 375, height: 667 },
  { name: '430', width: 430, height: 932, notch: true }, { name: '820', width: 820, height: 1180 },
  { name: 'f390', width: 390, height: 664 }, { name: 'f375', width: 375, height: 553 },
].filter((s) => !args._[0] || args._[0] === 'all' || args._[0].split(',').includes(s.name));
const NONE = { left: 0, right: 0, top: 0, bottom: 0 };
const classId = args.class ?? 'human', dpr = Number(args.dpr ?? 1);

const server = await startServer();
const failed = [];
for (const size of SIZES) {
  console.log(`${size.width}x${size.height}${size.notch ? ' with notch' : ''}`);
  await run(size).catch((err) => { failed.push(`${size.name}: ${err.message}`); console.log(`  FAIL aborted: ${err.message}`); });
}
server.stop();
console.log(failed.length ? `\n${failed.length} FAILURE(S)` : '\nturned stage: all checks passed');
process.exit(failed.length ? 1 : 0);

async function run(size) {
  const session = await openBrowser({ mobile: true, viewport: { width: size.width, height: size.height } });
  const { page, errors } = session;
  const cdp = await page.context().newCDPSession(page);
  const js = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  const check = (ok, text, info) => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}${ok || info === undefined ? '' : ` ${JSON.stringify(info)}`}`);
    if (!ok) failed.push(`${size.name}: ${text}`);
  };
  // straight from the browser: page.screenshot() would put its own (upright) page size back
  const shot = async (name) => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(outPath(`dev/out/turned-${size.name}-${name}.png`), Buffer.from(data, 'base64'));
  };

  // ── the device: upright or on its side ──
  let upright = true;
  async function hold(isUpright) {
    upright = isUpright;
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: !size.notch ? NONE : upright ? { ...NONE, top: 47, bottom: 34 } : { ...NONE, left: 47, right: 47, bottom: 21 } });
    await cdp.send('Emulation.setDeviceMetricsOverride', { mobile: true, deviceScaleFactor: dpr,
      width: upright ? size.width : size.height, height: upright ? size.height : size.width,
      screenOrientation: upright ? { type: 'portraitPrimary', angle: 0 } : { type: 'landscapePrimary', angle: 90 } });
    await wait(450);
  }

  // ── fingers, in picture coordinates (x to the right, y down, as the player sees it) ──
  const W = size.height, H = size.width;               // the picture has the same size either way
  const fingers = new Map();
  const toPage = (x, y) => (upright ? { x: size.width - y, y: x } : { x, y });
  const send = (type, lifted) => cdp.send('Input.dispatchTouchEvent', { type,
    touchPoints: lifted ?? [...fingers].map(([id, p]) => ({ id, ...toPage(p.x, p.y), radiusX: 5, radiusY: 5, force: 1 })) });
  const down = async (id, x, y) => { fingers.set(id, { x, y }); await send('touchStart'); };
  const move = async (id, x, y, steps = 8) => {
    const p = fingers.get(id), x0 = p.x, y0 = p.y;
    for (let i = 1; i <= steps; i++) { p.x = x0 + (x - x0) * i / steps; p.y = y0 + (y - y0) * i / steps; await send('touchMove'); await wait(16); }
  };
  const up = async (id) => { fingers.delete(id); await send(fingers.size ? 'touchMove' : 'touchEnd', fingers.size ? undefined : []); };
  const tapAt = async (x, y) => { await down(1, x, y); await wait(40); await up(1); await wait(60); };
  const swipe = async (x0, y0, x1, y1) => { await down(1, x0, y0); await move(1, x1, y1, 12); await wait(60); await up(1); await wait(350); };

  /** Centre and box of the first visible match in picture coordinates, computed from the page box alone. */
  const find = async (selector, text) => {
    const r = await js(([q, t]) => {
      const n = [...document.querySelectorAll(q)].find((e) => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.is-under') && (!t || e.textContent.includes(t)));
      const b = n?.getBoundingClientRect();
      return b && { l: b.left, t: b.top, r: b.right, b: b.bottom };
    }, [selector, text ?? null]);
    if (!r) return null;
    const box = upright ? { left: r.t, right: r.b, top: size.width - r.r, bottom: size.width - r.l } : { left: r.l, right: r.r, top: r.t, bottom: r.b };
    return { ...box, x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
  };
  const tap = async (selector, text) => {
    let at = null;
    for (let i = 0; i < 80 && !(at = await find(selector, text)); i++) await wait(100);
    if (!at) throw new Error(`nothing to tap: ${selector} ${text ?? ''}`);
    // below the edge of a scroller: bring it into view first
    await js(([q, t]) => [...document.querySelectorAll(q)].find((e) => e.offsetParent !== null && !e.closest('.is-under') && (!t || e.textContent.includes(t)))
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }), [selector, text ?? null]);
    await wait(200);
    at = await find(selector, text) ?? at;
    await tapAt(at.x, at.y);
    await wait(250);
  };
  const state = () => js(() => window.__glut.state());
  const waitFor = (fn, arg, timeout = 60000) => page.waitForFunction(fn, arg, { timeout });

  /** Stage, canvas and camera fit the page. */
  const geometry = async (what) => {
    const g = await js(() => {
      const { G } = window.__glut, c = document.getElementById('game'), box = (n) => { const r = n.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round).join(); };
      return { page: `0,0,${innerWidth},${innerHeight}`, stage: box(document.getElementById('stage')), canvas: box(c), ui: box(document.getElementById('ui')),
        cw: c.clientWidth, ch: c.clientHeight, ratio: c.width / c.height, aspect: G.camera.aspect, turned: document.documentElement.classList.contains('is-turned') };
    });
    check(g.stage === g.page && g.canvas === g.page && g.ui === g.page && g.turned === upright && g.cw > g.ch
      && Math.abs(g.ratio - g.cw / g.ch) < 0.01 && Math.abs(g.aspect - g.cw / g.ch) < 0.01, `${what}: picture fills the page, ${g.cw}x${g.ch}${g.turned ? ', turned' : ''}`, g);
  };
  /** Drag up inside a scroller: its content must follow the finger along the picture. */
  const scrolls = async (selector, what) => {
    const at = await find(selector);
    const read = () => js((q) => { const n = [...document.querySelectorAll(q)].find((e) => e.offsetParent !== null && !e.closest('.is-under')); return n && { top: n.scrollTop, max: n.scrollHeight - n.clientHeight }; }, selector);
    const before = await read();
    if (!at || !before) { check(false, `${what}: scroller found`); return; }
    if (before.max < 12) { console.log(`       ${what}: everything fits, nothing to scroll`); return; }
    const x = at.left + (at.right - at.left) * 0.08, far = Math.min(150, (at.bottom - at.top) * 0.6);
    await swipe(x, at.bottom - 20, x, at.bottom - 20 - far);
    const moved = (await read()).top;
    await swipe(x, at.top + 30, x + far, at.top + 30);
    const sideways = (await read()).top;
    check(moved > Math.min(before.max, far) * 0.5 && Math.abs(sideways - moved) < 8, `${what}: scrolls natively with the finger (${Math.round(moved)} of ${Math.round(before.max)} px)`, { before, moved, sideways });
  };

  try {
    // ── first start ──
    await hold(true);
    await page.goto(`${server.base}index.html?debug=1&mute=1&quality=low`, { waitUntil: 'load' });
    const boot = async () => { await waitFor(() => window.__glut); await js(() => window.__glut.ready.then(() => true)); await wait(900); await js(() => { window.__glut.G.game.autoPause = false; }); };
    await boot();
    await geometry('title');
    check(!!(await js(() => document.querySelector('.gp-turnnote'))), 'first start: note how to hold the device');
    await shot('title-note');
    await tap('.gp-title__minor .gp-button', 'Einstellungen');
    check(!!(await find('.gp-settings')) && !!(await js(() => document.querySelector('.gp-turnnote'))), 'the note does not block the menu');
    {
      const r = await js(() => { const b = document.querySelector('.gp-turnnote button').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
      await page.touchscreen.tap(r.x, r.y);
      await wait(200);
      check(await js(() => !document.querySelector('.gp-turnnote') && window.__glut.G.settings.seenTurnNote === true), 'the note closes with its button and counts as seen');
    }

    // ── settings: slider and scrolling ──
    const slider = await find('.gp-slider');
    const value = () => js(() => ({ dom: Number(document.querySelector('.gp-slider').value), set: window.__glut.G.settings.music }));
    const thumb = (v) => slider.left + 11 + (slider.right - slider.left - 22) * v;
    await down(1, thumb(0.7), slider.y);
    await move(1, thumb(0.3), slider.y + 6);
    await up(1);
    await wait(100);
    const v = await value();
    check(Math.abs(v.dom - 0.3) < 0.051 && v.set === v.dom, `slider follows the finger to ${v.dom}`, v);
    await tap('.gp-row--toggle', 'Schadenszahlen');
    check(await js(() => window.__glut.G.settings.damageNumbers === false), 'switch reacts to a tap');
    await shot('settings');
    await scrolls('.gp-sheet__body', 'settings');
    await tap('.gp-sheet__head .gp-button--icon');
    await tap('.gp-title__minor .gp-button', 'Mitwirkende');
    const roll = () => js(() => { const r = document.querySelector('.gp-credits__roll').getBoundingClientRect(); return { x: r.left, y: r.top }; });
    const r0 = await roll(); await wait(900); const r1 = await roll();
    check(upright && r1.x - r0.x > 10 && Math.abs(r1.y - r0.y) < 2, 'credits roll upwards in the picture', { r0, r1 });
    await shot('credits');
    await tap('.gp-credits__skip');

    // ── class select → controls overview → chapter 1 ──
    await tap('.gp-title__menu .gp-button', 'Neues Spiel');
    await tap('.gp-class', { elf: 'Sylwen', dwarf: 'Dagna', human: 'Kael' }[classId]);
    await wait(500);
    check(await js((id) => document.querySelectorAll('.gp-class')[['elf', 'dwarf', 'human'].indexOf(id)].getAttribute('aria-pressed') === 'true', classId), 'tap picks the class');
    await shot('class');
    await tap('.gp-select__foot .gp-button--primary');
    await waitFor(() => document.querySelector('.gp-sheet--first'));
    await wait(300);
    await shot('controls');
    await tap('.gp-sheet__go');
    await waitFor(() => ['playing', 'cutscene', 'dialogue'].includes(window.__glut.G.state) && !window.__glut.G.game.loading);
    let talked = false;
    for (let i = 0; i < 80; i++) {
      const st = await state();
      if (st.state === 'playing' && st.beatType !== 'title') break;
      if (st.state === 'dialogue' && !talked) { talked = true; await wait(700); await shot('dialogue'); }
      if (st.state !== 'playing') await tapAt(W * 0.5, H * 0.5);
      await wait(400);
    }
    check((await state()).state === 'playing', 'cutscenes and dialogues of the opening pass by tapping');

    // ── stick and camera, compared with the picture ──
    await js(() => { const { G } = window.__glut; window.__glut.god(true); G.script.stop(); });
    const pose = () => js(() => { const { G } = window.__glut; const f = { x: 0, z: 0 }; const e = G.camera.matrixWorld.elements; f.x = -e[8]; f.z = -e[10];
      const n = Math.hypot(f.x, f.z); return { x: G.player.pos.x, z: G.player.pos.z, fx: f.x / n, fz: f.z / n, yaw: G.cam.yaw, pitch: G.cam.pitch, mx: G.input.move.x, my: G.input.move.y }; });
    const stickAt = { x: Math.max(W * 0.2, 120), y: H * 0.62 };
    const walk = async (dx, dy) => {
      await down(1, stickAt.x, stickAt.y);
      const reach = Math.max(60, H * 0.13);             // the stick is larger on tablets
      await move(1, stickAt.x + dx * reach, stickAt.y + dy * reach, 4);
      const a = await pose(); await wait(700); const b = await pose();
      await up(1); await wait(200);
      const mx = b.x - a.x, mz = b.z - a.z;
      return { mx: b.mx, my: b.my, ahead: mx * a.fx + mz * a.fz, right: -mx * a.fz + mz * a.fx };
    };
    const directions = async (what) => {
      await js(() => { window.__glut.teleport('start'); window.__glut.look(window.__glut.G.cam.yaw, 0.2); });
      await wait(400);
      const u = await walk(0, -1), r = await walk(1, 0);
      check(u.my > 0.9 && Math.abs(u.mx) < 0.15 && u.ahead > 0.4 && r.mx > 0.9 && Math.abs(r.my) < 0.15 && r.right > 0.4, `${what}: stick up walks ahead, stick right walks right`, { u, r });
      const a = await pose();
      await swipe(W * 0.6, H * 0.4, W * 0.6 + 60, H * 0.4);
      const b = await pose();
      const turn = Math.atan2(Math.sin(a.yaw - b.yaw), Math.cos(a.yaw - b.yaw));      // > 0: to the right (yaw 0 faces +Z, grows toward +X)
      await swipe(W * 0.6, H * 0.3, W * 0.6, H * 0.3 + 50);
      const c = await pose();
      check(turn > 0.1 && Math.abs(b.pitch - a.pitch) < 0.05 && c.pitch - b.pitch > 0.05 && Math.abs(c.yaw - b.yaw) < 0.05,
        `${what}: swipe right looks right, swipe down looks down`, { a, b, c });
    };
    await geometry('chapter 1');
    await directions('upright');

    // ── every button ──
    const buttons = await js(() => [...document.querySelectorAll('.gp-touch .gp-btn')].map((n) => n.dataset.action).filter((a) => a !== 'interact'));
    const missed = [];
    await js(() => { const { G } = window.__glut; G.ui.interactPrompt = 'Truhe öffnen'; window.__got = []; const set = G.input.setAction; G.input.setAction = (a, on) => { if (on) window.__got.push(a); if (a !== 'pause') set(a, on); }; window.__restore = () => { G.input.setAction = set; }; });
    for (const a of buttons) {
      await js(() => { window.__got.length = 0; });
      const at = await find(`.gp-touch [data-action="${a}"]`);
      if (!at || at.left < -1 || at.top < -1 || at.right > W + 1 || at.bottom > H + 1) { missed.push(`${a} (off the picture)`); continue; }
      await tapAt(at.x, at.y);
      if ((await js(() => window.__got.join())) !== a) missed.push(a);
    }
    await js(() => window.__restore());
    check(missed.length === 0, `all ${buttons.length} touch buttons react where they are drawn`, missed);

    // ── objective marker ──
    const marker = async (what) => {
      await js(() => window.__glut.look(window.__glut.G.cam.yaw, 0.12));
      await wait(500);
      await js(() => { const { G } = window.__glut, e = G.camera.matrixWorld.elements, p = G.player.pos; G.ui.setMarker({ x: p.x - e[8] * 14 + e[0] * 3, y: p.y, z: p.z - e[10] * 14 + e[2] * 3 }, 'Wachfeuer'); });
      await wait(500);
      const want = await js(async () => { const T = await import('/src/three.js'); const { G } = window.__glut;
        const m = document.querySelector('.gp-marker__gem').getBoundingClientRect(); const e = G.camera.matrixWorld.elements, p = G.player.pos;
        const v = new T.Vector3(p.x - e[8] * 14 + e[0] * 3, p.y + 2.2, p.z - e[10] * 14 + e[2] * 3).project(G.camera);
        return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, mx: (m.left + m.right) / 2, my: (m.top + m.bottom) / 2 }; });
      const seen = upright ? { x: want.my, y: size.width - want.mx } : { x: want.mx, y: want.my };
      check(Math.abs(seen.x - want.x * W) < 14 && Math.abs(seen.y - Math.max(want.y * H, 0)) < 24, `${what}: marker sits on its place in the world`, { want: [want.x * W, want.y * H], seen });
    };
    await marker('upright');

    // ── a fight with real taps ──
    await js(() => { const { G } = window.__glut, e = G.camera.matrixWorld.elements, p = G.player.pos; window.__foes = [2.2, 3.2].map((d, i) => G.game.spawnEnemy('wicht', p.x - e[8] * d + e[0] * i, p.z - e[10] * d + e[2] * i, { level: 1 })); });
    const foes = () => js(() => window.__foes.reduce((n, f) => n + Math.max(0, f?.hp ?? 0), 0));
    const hp0 = await foes();
    const attack = await find('.gp-touch [data-action="attack"]');
    for (let i = 0; i < 30 && (await foes()) > 0; i++) { await tapAt(attack.x, attack.y); await wait(180); if (i === 3) await shot('fight'); }
    check(hp0 > 0 && (await foes()) < hp0, `fight: enemies lose life by tapping the attack button (${Math.round(hp0)} → ${Math.round(await foes())})`);

    // ── the device turns while the thumb is on the stick ──
    await down(1, stickAt.x, stickAt.y); await move(1, stickAt.x, stickAt.y - 60, 4);
    const time = (await state()).time;
    await hold(false);
    fingers.clear(); await send('touchEnd', []).catch(() => {});
    await wait(300);
    let st = await state(), p = await pose();
    check(st.state === 'playing' && st.time > time && p.mx === 0 && p.my === 0, 'turning the device in mid-game: the game goes on, the stick is let go', { state: st.state, p });
    await geometry('device on its side');
    await directions('on its side');
    await marker('on its side');
    await shot('side');
    await geometry('after the screenshot, still on its side');
    await hold(true);
    await geometry('upright again');
    st = await state();
    check(st.state === 'playing' && !(await js(() => document.querySelector('.gp-turnnote'))), 'upright again: still playing, no second note');
    await directions('upright again');

    // ── dialogue and choice, turning in between ──
    await js(() => { window.__talk = false; window.__glut.G.ui.dialogue([{ who: 'milo', text: 'Hörst du das? Der Wind hat sich gedreht.' }, { who: 'milo', text: 'Und es riecht nach kalter Asche.' }]).then(() => { window.__talk = true; }); });
    await wait(400);
    await hold(false); await wait(200); await hold(true);
    check((await state()).state === 'dialogue' && !(await js(() => window.__talk)), 'turning the device leaves a dialogue open');
    for (let i = 0; i < 8 && !(await js(() => window.__talk)); i++) { await tapAt(W * 0.5, H * 0.4); await wait(250); }
    check(await js(() => window.__talk), 'taps lead through the dialogue');
    await js(() => { window.__pick = null; window.__glut.G.ui.choice('Die Älteste bietet euch Hilfe an.', [{ text: 'Einen Heiltrank' }, { text: 'Etwas Gold' }, { text: 'Nur ihren Segen' }]).then((i) => { window.__pick = i; }); });
    await wait(500);
    await shot('choice');
    await tap('.gp-choice__opt', 'Etwas Gold');
    await wait(500);
    check((await js(() => window.__pick)) === 1, 'choice: the tapped answer is taken', await js(() => window.__pick));

    // ── pause, skills, equipment ──
    await js(() => window.__glut.G.game.setState('playing'));
    await wait(300);
    await tap('.gp-touch [data-action="pause"]');
    check((await state()).state === 'paused' && !!(await find('.gp-pause')), 'pause button opens the pause menu');
    await wait(300); await shot('pause');
    await tap('.gp-pause__menu .gp-button', 'Steuerung');
    await scrolls('.gp-sheet__body', 'controls');
    await tap('.gp-sheet__head .gp-button--icon');
    await tap('.gp-pause__menu .gp-button', 'Fähigkeiten');
    await wait(300); await shot('skills');
    await scrolls('.gp-skills__scroll', 'skills');
    await tap('.gp-camp__rail > .gp-button:last-child');
    await hold(false); await hold(true);
    check((await state()).state === 'paused' && !!(await find('.gp-pause')), 'the pause menu stays open while the device turns');
    await tap('.gp-pause__menu .gp-button--primary');
    check((await state()).state === 'playing', 'and leads back to the game');

    // ── summary, camp, game over ──
    await js(() => { const { G } = window.__glut; window.__done = false; G.profile.gold = 900; G.ui.showChapterComplete({ time: 700, kills: 12, secrets: 1, secretsTotal: 2, xp: 100, gold: 50, items: [] }).then(() => { window.__done = true; }); });
    await wait(500); await shot('complete');
    await tap('.gp-done .gp-button--primary');
    check(await js(() => window.__done), 'chapter summary closes by tap');
    await js(() => { const { G } = window.__glut; window.__camp = false; G.ui.showCamp({ title: 'Nebel über der Moorwacht', subtitle: 'Kapitel 3', recap: 'Ein langer Weg.' }).then(() => { window.__camp = true; }); });
    await wait(400);
    for (const [tab, name, scroller] of [['Händler', 'camp-shop', '.gp-shop__list'], ['Ausrüstung', 'camp-equip', null], ['Fähigkeiten', 'camp-skills', '.gp-skills__scroll']]) {
      await tap('.gp-tab', tab);
      await wait(300); await shot(name);
      if (scroller) await scrolls(scroller, tab);
    }
    await tap('.gp-camp__rail > .gp-button:last-child');
    check(await js(() => window.__camp), 'camp: tabs and travel button react');
    await js(() => { window.__over = null; window.__glut.G.ui.showGameOver('milo').then((r) => { window.__over = r; }); });
    await wait(1400); await shot('gameover');
    await tap('.gp-over .gp-button', 'Zum Titel');
    check((await js(() => window.__over)) === 'title', 'game over: buttons react');

    // ── the note comes only once ──
    await page.reload({ waitUntil: 'load' });
    await boot();
    check(await js(() => document.documentElement.classList.contains('is-turned') && !document.querySelector('.gp-turnnote')), 'second start: turned at once, without the note');
    const frameErrors = await js(() => window.__glut.report().frameErrors);
    check(errors.length === 0 && frameErrors.length === 0, 'no console errors', [...new Set([...errors, ...frameErrors])]);
  } catch (err) {
    await shot('abort').catch(() => {});
    if (errors.length) console.log([...new Set(errors)].join('\n'));
    throw err;
  } finally {
    await session.close();
  }
}
