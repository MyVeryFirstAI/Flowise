// Functional tests for [input]: touch controls (multi-touch via CDP), keyboard/mouse, camera controller.
// Usage: node tools/dev-input-test.mjs [port]     (needs `node tools/serve.mjs <port>` running)
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');   // resolves the global install via NODE_PATH
const port = Number(process.argv[2] || 8106);
const url = (q = '') => `http://localhost:${port}/dev/input.html?${q}`;

let failed = 0;
const errors = [];
function check(name, cond, info = '') {
  if (cond) console.log(`  ok   ${name}`);
  else { failed++; console.log(`  FAIL ${name} ${info}`); }
}
const near = (a, b, eps = 0.05) => Math.abs(a - b) <= eps;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(browser, ctxOpts, q, initScript) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  if (initScript) await page.addInitScript(initScript);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url(q));
  await page.waitForFunction(() => window.__t?.ready && window.__t.frames > 3);
  return { ctx, page };
}

const state = (page) => page.evaluate(() => {
  const { G, counts, heavy, light, frames } = window.__t;
  const i = G.input;
  return {
    move: { ...i.move }, yaw: G.cam.yaw, pitch: G.cam.pitch, dist: G.cam.distance, mode: G.cam.mode,
    held: Object.fromEntries(['attack', 'dodge', 'block', 'ability1', 'ability2', 'interact'].map((a) => [a, i.held(a)])),
    pressed: { ...counts.pressed }, released: { ...counts.released }, heavy, light, frames,
    pos: G.player.pos.toArray(), state: G.state, isTouch: i.isTouch, potions: G.player.potions,
    cd1: G.player.cooldowns.ability1.left, mode2: G.halfling.mode, lock: !!G.cam.lockTarget,
    touchVisible: window.__t.touch.visible, layerHidden: window.__t.touch.el.hidden,
  };
});

const centre = (page, action) => page.evaluate((a) => {
  const r = document.querySelector(`.gp-btn[data-action="${a}"]`).getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
}, action);

// ------------------------------------------------------------------------------------------------ touch
async function touchTests(browser) {
  console.log('touch (844x390, multi-touch via CDP)');
  const { ctx, page } = await open(browser, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }, 'class=human&level=8');
  const cdp = await ctx.newCDPSession(page);
  const fingers = new Map();
  // CDP: touchStart/touchMove carry all active points; touchEnd names exactly the points that are lifted.
  const point = ([id, p]) => ({ id, x: p.x, y: p.y, radiusX: 6, radiusY: 6, force: 1 });
  const send = (type, lifted) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: lifted ?? [...fingers.entries()].map(point) });
  const down = async (id, x, y) => { fingers.set(id, { x, y }); await send('touchStart'); };
  const move = async (id, x, y, steps = 6) => {
    const p = fingers.get(id), x0 = p.x, y0 = p.y;
    for (let i = 1; i <= steps; i++) { p.x = x0 + (x - x0) * i / steps; p.y = y0 + (y - y0) * i / steps; await send('touchMove'); await sleep(16); }
  };
  const up = async (id) => { const lifted = [point([id, fingers.get(id)])]; fingers.delete(id); await send('touchEnd', lifted); };

  let s = await state(page);
  check('controls visible on touch device', s.isTouch && s.touchVisible && !s.layerHidden);

  const geometry = await page.evaluate(() => {
    const rects = [...document.querySelectorAll('.gp-btn')].filter((el) => el.dataset.action !== 'interact')
      .map((el) => ({ a: el.dataset.action, r: el.getBoundingClientRect() }));
    let minSize = 1e9, overlap = null, centreCovered = null, offscreen = null;
    const cx = innerWidth / 2, cy = innerHeight / 2;
    for (const { a, r } of rects) {
      minSize = Math.min(minSize, r.width, r.height);
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) offscreen = a;
      if (r.left < cx + innerWidth * 0.14 && r.right > cx - innerWidth * 0.14 && r.top < cy + innerHeight * 0.3 && r.bottom > cy - innerHeight * 0.3) centreCovered = a;
    }
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const A = rects[i].r, B = rects[j].r;
      const d = Math.hypot(A.x + A.width / 2 - B.x - B.width / 2, A.y + A.height / 2 - B.y - B.height / 2);
      if (d < (A.width + B.width) / 2 + 2) overlap = `${rects[i].a}/${rects[j].a}`;
    }
    return { minSize, overlap, centreCovered, offscreen, n: rects.length };
  });
  check('all touch targets ≥ 56px', geometry.minSize >= 56, JSON.stringify(geometry));
  check('buttons do not overlap, stay on screen, keep the centre free', !geometry.overlap && !geometry.offscreen && !geometry.centreCovered, JSON.stringify(geometry));

  // stick: forward
  const pos0 = s.pos;
  await down(1, 130, 280);
  await move(1, 130, 190);
  await sleep(350);
  s = await state(page);
  check('stick forward → move.y ≈ 1', near(s.move.y, 1, 0.05) && near(s.move.x, 0, 0.08), JSON.stringify(s.move));
  check('player walked along camera forward (+Z at yaw 0)', s.pos[2] - pos0[2] > 0.5 && Math.abs(s.pos[0] - pos0[0]) < 0.4, `${pos0} → ${s.pos}`);
  const stickActive = await page.evaluate(() => document.querySelector('.gp-stick').classList.contains('is-active'));
  check('stick visual active', stickActive);

  // dead zone
  await move(1, 130, 184, 2);   // base trails; go back toward the centre of the base
  const base = await page.evaluate(() => { const r = document.querySelector('.gp-stick').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await move(1, base.x + 3, base.y - 3, 3);
  await sleep(80);
  s = await state(page);
  check('dead zone → move = 0', s.move.x === 0 && s.move.y === 0, JSON.stringify(s.move));
  await move(1, base.x + 58, base.y, 4);
  await sleep(80);
  s = await state(page);
  check('stick right → move.x ≈ 1', near(s.move.x, 1, 0.05), JSON.stringify(s.move));
  await move(1, base.x, base.y - 58, 4);
  await sleep(60);

  // camera drag with a second finger while the stick is held
  const yaw0 = (await state(page)).yaw, pitch0 = (await state(page)).pitch;
  await down(2, 470, 150);
  await move(2, 570, 190, 10);
  await sleep(200);
  s = await state(page);
  check('camera drag right → yaw decreases (turn right)', s.yaw < yaw0 - 0.3, `${yaw0} → ${s.yaw}`);
  check('camera drag down → pitch increases', s.pitch > pitch0 + 0.05, `${pitch0} → ${s.pitch}`);
  check('stick still held during camera drag', near(s.move.y, 1, 0.08), JSON.stringify(s.move));

  // third finger: hold attack (heavy) while moving + looking
  const atk = await centre(page, 'attack');
  await down(3, atk.x, atk.y);
  await sleep(120);
  s = await state(page);
  check('attack held with 3 fingers down', s.held.attack && near(s.move.y, 1, 0.08));
  await move(2, 520, 170, 5);
  await sleep(450);
  const charged = await page.evaluate(() => document.querySelector('.gp-attack').classList.contains('is-charged'));
  check('hold ring completed (charged look)', charged);
  await up(3);
  await sleep(120);
  s = await state(page);
  check('long hold → heavy attack', s.heavy === 1 && s.light === 0 && !s.held.attack, `heavy ${s.heavy} light ${s.light}`);
  check('other fingers unaffected by releasing attack', near(s.move.y, 1, 0.08));

  // quick tap = light; fourth finger taps while others are down
  await down(3, atk.x, atk.y); await sleep(50); await up(3);
  await sleep(100);
  s = await state(page);
  check('tap → light attack', s.light === 1 && s.pressed.attack === 2 && s.released.attack === 2, JSON.stringify([s.light, s.pressed.attack]));

  const dodge = await centre(page, 'dodge'), ab1 = await centre(page, 'ability1');
  await down(3, dodge.x, dodge.y);
  await down(4, ab1.x, ab1.y);
  await sleep(80);
  s = await state(page);
  check('two buttons at once (dodge + ability1)', s.pressed.dodge === 1 && s.pressed.ability1 === 1 && s.held.dodge && s.held.ability1);
  await up(3); await up(4);
  await sleep(120);
  s = await state(page);
  const cdText = await page.evaluate(() => {
    const el = document.querySelector('.gp-btn[data-action="ability1"]');
    return { cooling: el.classList.contains('is-cooling'), text: el.querySelector('.gp-cdt').textContent };
  });
  check('ability cooldown shown on the button', s.cd1 > 4 && cdText.cooling && /^\d+$/.test(cdText.text), JSON.stringify(cdText));

  // release everything
  await up(2); await up(1);
  await sleep(120);
  s = await state(page);
  check('all fingers up → no movement, nothing held', s.move.x === 0 && s.move.y === 0 && !Object.values(s.held).some(Boolean));

  // drag from the attack button turns the camera (aim while charging)
  const yaw1 = s.yaw;
  await down(1, atk.x, atk.y);
  await move(1, atk.x - 90, atk.y - 10, 10);
  await sleep(150);
  s = await state(page);
  check('sliding the attack thumb turns the camera', s.yaw > yaw1 + 0.2 && s.held.attack, `${yaw1} → ${s.yaw}`);
  await up(1);

  // potion, command, target, interact
  for (const a of ['potion', 'command', 'target']) { const c = await centre(page, a); await down(1, c.x, c.y); await sleep(50); await up(1); await sleep(60); }
  s = await state(page);
  check('potion / command / target buttons', s.potions === 1 && s.mode2 === 'hide' && s.lock, JSON.stringify([s.potions, s.mode2, s.lock]));
  const ui = await page.evaluate(() => ({
    badge: document.querySelector('.gp-badge').textContent,
    cmdActive: document.querySelector('.gp-btn[data-action="command"]').classList.contains('is-active'),
    tgtActive: document.querySelector('.gp-btn[data-action="target"]').classList.contains('is-active'),
    interactShown: document.querySelector('.gp-interact').classList.contains('is-shown'),
  }));
  check('button visuals follow the game state', ui.badge === '1' && ui.cmdActive && ui.tgtActive && !ui.interactShown, JSON.stringify(ui));
  await page.evaluate(() => { window.__t.G.cam.lockOn(null); });

  // interact only with a prompt
  const hidden = await centre(page, 'interact');
  await down(1, hidden.x, hidden.y); await sleep(50); await up(1); await sleep(60);
  s = await state(page);
  check('hidden interact button is not pressable', s.pressed.interact === 0);
  await page.evaluate(() => { const p = window.__t.G.player.pos; p.x = 57; p.z = 64.5; });
  await sleep(350);
  const shown = await page.evaluate(() => ({ on: document.querySelector('.gp-interact').classList.contains('is-shown'), text: document.querySelector('.gp-interact .gp-label').textContent }));
  check('interact button appears with the prompt text', shown.on && shown.text === 'Hebel umlegen', JSON.stringify(shown));
  const ic = await centre(page, 'interact');
  await down(1, ic.x, ic.y); await sleep(50); await up(1); await sleep(80);
  s = await state(page);
  check('interact pressed', s.pressed.interact === 1);

  // ember: fill + full state
  await page.evaluate(() => { window.__t.G.halfling.ember = 100; });
  await sleep(120);
  const full = await page.evaluate(() => document.querySelector('.gp-ember').classList.contains('is-full'));
  const em = await centre(page, 'ember');
  await down(1, em.x, em.y); await sleep(50); await up(1); await sleep(100);
  const after = await page.evaluate(() => ({ ember: window.__t.G.halfling.ember, full: document.querySelector('.gp-ember').classList.contains('is-full') }));
  check('ember button pulses at 100 and fires', full && after.ember < 5 && !after.full, JSON.stringify(after));

  // hidden during dialogue; held input is released
  await down(1, 130, 280); await move(1, 130, 200, 3);
  await down(2, atk.x, atk.y);
  await sleep(60);
  await page.evaluate(() => window.__t.setState('dialogue'));
  await sleep(400);
  s = await state(page);
  check('hidden in dialogue, holds released', !s.touchVisible && s.layerHidden && s.move.y === 0 && !s.held.attack, JSON.stringify([s.touchVisible, s.layerHidden, s.move, s.held.attack]));
  await up(2); await up(1);
  await page.evaluate(() => window.__t.setState('playing'));
  await sleep(150);
  s = await state(page);
  check('visible again when playing', s.touchVisible && !s.layerHidden);

  // pause button
  const pc = await centre(page, 'pause');
  await down(1, pc.x, pc.y); await sleep(50); await up(1); await sleep(350);
  s = await state(page);
  check('pause button pauses and hides the controls', s.state === 'paused' && !s.touchVisible);
  await page.evaluate(() => window.__t.setState('playing'));
  await sleep(100);

  // lefty mirror
  await page.evaluate(() => { const G = window.__t.G; G.settings.lefty = true; G.events.emit('settings:changed', { settings: G.settings }); });
  await sleep(100);
  const la = await centre(page, 'attack');
  check('lefty: action cluster on the left', la.x < 200, JSON.stringify(la));
  await down(1, 700, 280); await move(1, 700, 190);
  await sleep(100);
  s = await state(page);
  check('lefty: stick on the right half', near(s.move.y, 1, 0.06), JSON.stringify(s.move));
  await up(1);
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ keyboard / mouse
async function desktopTests(browser) {
  console.log('keyboard + mouse (960x540)');
  const { ctx, page } = await open(browser, { viewport: { width: 960, height: 540 } }, 'class=dwarf');
  let s = await state(page);
  check('touch controls hidden on desktop', !s.isTouch && s.layerHidden);

  const p0 = s.pos;
  await page.keyboard.down('KeyW');
  await sleep(300);
  s = await state(page);
  check('W → forward', s.move.y === 1 && s.move.x === 0 && s.pos[2] > p0[2] + 0.4);
  await page.keyboard.down('KeyD');
  await sleep(80);
  s = await state(page);
  check('W+D → normalised diagonal', near(Math.hypot(s.move.x, s.move.y), 1, 0.01) && s.move.x > 0.6);
  await page.keyboard.up('KeyW'); await page.keyboard.up('KeyD');
  await sleep(60);
  s = await state(page);
  check('keys up → stop', s.move.x === 0 && s.move.y === 0);

  for (const k of ['Space', 'KeyQ', 'KeyE', 'KeyR', 'KeyH', 'KeyF', 'KeyG', 'Tab', 'KeyX', 'Enter']) { await page.keyboard.press(k, { delay: 40 }); await sleep(30); }
  s = await state(page);
  const want = ['dodge', 'ability1', 'ability2', 'ability3', 'potion', 'interact', 'command', 'target', 'ember', 'skip'];
  check('action keys (edges fire exactly once)', want.every((a) => s.pressed[a] === 1 && s.released[a] === 1), JSON.stringify(s.pressed));
  await page.evaluate(() => window.__t.G.cam.lockOn(null));

  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('ShiftRight');
  await sleep(60);
  await page.keyboard.up('ShiftLeft');
  await sleep(60);
  s = await state(page);
  check('two keys on one action: still held after one is released', s.held.block && s.pressed.block === 1);
  await page.keyboard.up('ShiftRight');
  await sleep(60);
  s = await state(page);
  check('block released', !s.held.block && s.released.block === 1);

  const yaw0 = s.yaw;
  await page.keyboard.down('ArrowRight'); await sleep(250); await page.keyboard.up('ArrowRight');
  s = await state(page);
  check('arrow keys turn the camera', s.yaw < yaw0 - 0.2);

  // mouse: the first clicks ask for pointer lock; afterwards either lock or drag-look must turn the camera
  await page.mouse.move(480, 270);
  await page.mouse.down(); await sleep(60); await page.mouse.up(); await sleep(200);
  await page.mouse.down(); await sleep(60); await page.mouse.up(); await sleep(200);
  const locked = await page.evaluate(() => window.__t.G.input.pointerLocked);
  const yaw1 = (await state(page)).yaw;
  const before = (await state(page)).pressed.attack;
  await page.mouse.down();
  await page.mouse.move(600, 300, { steps: 8 });
  await sleep(120);
  s = await state(page);
  check(`mouse look (${locked ? 'pointer lock' : 'drag fallback'}) + LMB attack`, s.yaw < yaw1 - 0.1 && s.held.attack && s.pressed.attack === before + 1, `${yaw1} → ${s.yaw} held ${s.held.attack}`);
  await page.mouse.up();
  await page.mouse.down({ button: 'right' }); await sleep(80);
  s = await state(page);
  check('RMB → block', s.held.block);
  await page.mouse.up({ button: 'right' });

  // blur drops everything
  await page.keyboard.down('KeyW'); await page.mouse.down();
  await sleep(80);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await sleep(80);
  s = await state(page);
  check('blur → all held state lost', s.move.y === 0 && !s.held.attack, JSON.stringify([s.move, s.held.attack]));
  await page.keyboard.up('KeyW'); await page.mouse.up();

  // simulate API + setEnabled
  const sim = await page.evaluate(() => {
    const T = window.__t, i = T.G.input;
    T.manual = true;
    const r = {};
    i.simulate('attack', true); i.simulateMove(0, 2);
    i.update(0.016);
    r.pressed = i.pressed('attack'); r.held = i.held('attack'); r.moveY = i.move.y;
    i.update(0.016);
    r.pressedNext = i.pressed('attack'); r.heldNext = i.held('attack');
    i.simulate('attack', false); i.update(0.016);
    r.released = i.released('attack'); r.heldAfter = i.held('attack');
    i.simulate('dodge', true); i.simulate('dodge', false); i.update(0.016);     // tap between two frames
    r.tap = i.pressed('dodge') && i.released('dodge');
    i.pulse('skip'); i.update(0.016); r.pulse = i.pressed('skip') && i.released('skip') && !i.held('target');
    i.simulateLook(0.2, 0.1); i.update(0.016); r.look = [i.look.dx, i.look.dy];
    T.G.settings.invertY = true; i.simulateLook(0, 0.1); i.update(0.016); r.inverted = i.look.dy; T.G.settings.invertY = false;
    i.endFrame(); r.lookCleared = i.look.dx === 0 && i.look.dy === 0;
    i.simulate('block', true); i.update(0.016);
    i.setEnabled(false); i.update(0.016);
    r.disabledRelease = i.released('block') && !i.held('block') && i.move.y === 0;
    i.simulate('attack', true); i.update(0.016); r.disabledIgnored = !i.held('attack');
    i.setEnabled(true); i.simulateMove(0, 0); i.update(0.016);
    r.unknown = i.pressed('nope') === false && i.held('nope') === false;
    T.manual = false;
    return r;
  });
  check('simulate(): pressed/held/released edges', sim.pressed && sim.held && !sim.pressedNext && sim.heldNext && sim.released && !sim.heldAfter && sim.tap && sim.pulse, JSON.stringify(sim));
  check('simulateMove() clamps to length 1, simulateLook + invertY', sim.moveY === 1 && near(sim.look[0], 0.2, 1e-6) && near(sim.look[1], 0.1, 1e-6) && near(sim.inverted, -0.1, 1e-6) && sim.lookCleared, JSON.stringify(sim));
  check('setEnabled(false) releases and ignores input', sim.disabledRelease && sim.disabledIgnored && sim.unknown, JSON.stringify(sim));

  // Esc → pause
  await page.keyboard.press('Escape', { delay: 40 });
  await sleep(100);
  s = await state(page);
  check('Esc → pause', s.state === 'paused');
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ sandbox (no pointer lock)
async function sandboxTests(browser) {
  console.log('sandboxed iframe behaviour (pointer lock refused)');
  const refuse = () => { Element.prototype.requestPointerLock = () => Promise.reject(new DOMException('blocked', 'SecurityError')); };
  const { ctx, page } = await open(browser, { viewport: { width: 960, height: 540 } }, 'class=human', refuse);
  await page.mouse.move(480, 270);
  for (let i = 0; i < 2; i++) { await page.mouse.down(); await sleep(50); await page.mouse.up(); await sleep(80); }
  let s = await state(page);
  check('lock attempts swallow at most two clicks', s.pressed.attack === 0);
  const yaw0 = s.yaw;
  await page.mouse.move(520, 270, { steps: 4 });
  await sleep(60);
  s = await state(page);
  check('no look without a held button when unlocked', s.yaw === yaw0);
  await page.mouse.down();
  await page.mouse.move(640, 300, { steps: 8 });
  await sleep(100);
  s = await state(page);
  check('drag-look fallback turns the camera; LMB still attacks', s.yaw < yaw0 - 0.15 && s.held.attack && s.pressed.attack === 1, `${yaw0} → ${s.yaw}`);
  await page.mouse.up();
  await sleep(60);
  s = await state(page);
  check('release ends the attack', !s.held.attack && s.released.attack === 1);
  await ctx.close();

  // synchronous throw must not break input either
  const thrower = () => { Element.prototype.requestPointerLock = () => { throw new DOMException('blocked', 'SecurityError'); }; };
  const b = await open(browser, { viewport: { width: 960, height: 540 } }, 'class=human', thrower);
  await b.page.mouse.move(480, 270);
  for (let i = 0; i < 3; i++) { await b.page.mouse.down(); await sleep(50); await b.page.mouse.up(); await sleep(80); }
  s = await state(b.page);
  check('throwing requestPointerLock is survived', s.pressed.attack === 1);
  await b.ctx.close();
}

// ------------------------------------------------------------------------------------------------ camera
async function cameraTests(browser) {
  console.log('camera (deterministic steps)');
  const { ctx, page } = await open(browser, { viewport: { width: 640, height: 360 } }, 'class=elf&nodbg=1');
  const r = await page.evaluate(async () => {
    const T = window.__t, G = T.G, cam = G.cam, P = G.player, out = {};
    const V = P.pos.constructor;
    T.manual = true;
    const place = (x, z, yaw) => { P.pos.set(x, G.level.heightAt(x, z), z); P.yaw = yaw; cam.snapBehind(); T.step(1 / 60, 30); };
    const camPos = () => G.camera.position.clone();

    // follow: behind the player, open ground
    place(60, 60, 0);
    out.openDist = cam.distance;
    const c = camPos();
    out.behind = c.z < P.pos.z - 3 && Math.abs(c.x - P.pos.x) < 1.2 && c.y > P.pos.y + 1.5;
    const f = cam.forward(new V()), rt = cam.right(new V());
    out.forward = [f.x, f.y, f.z]; out.right = [rt.x, rt.y, rt.z];

    // collision: wall (z 71.4..72.6) directly behind the camera when looking south from z = 70
    // (snapBehind itself would pick a free view direction here, so the view is turned by hand afterwards)
    place(60, 70.2, Math.PI);
    out.snapFree = cam.distance;
    cam.yaw = Math.PI; cam.snap(); T.step(1 / 60, 30);
    out.wallDist = cam.distance;
    // the camera rides up over the wall instead of zooming into the hero: free line from the shoulder to the lens
    const eye = new V(P.pos.x, P.pos.y + 1.5, P.pos.z), line = camPos().sub(eye), reach = line.length();
    out.wallClear = !G.level.raycast(eye, line.normalize(), reach);
    out.wallRise = camPos().y - P.pos.y;
    // walk away from the wall: the view sinks back to its normal height, slowly
    P.pos.set(60, 0, 64); T.step(1 / 60, 6);
    out.easeEarly = camPos().y - P.pos.y;
    T.step(1 / 60, 240);
    out.easeLate = camPos().y - P.pos.y; out.easeDist = cam.distance;

    // terrain clearance on the hills (camera low, looking up a slope)
    P.pos.set(96, G.level.heightAt(96, 30), 30); P.yaw = 0; cam.snapBehind(); cam.pitch = -0.4;
    let minClear = 1e9;
    for (let k = 0; k < 120; k++) {
      cam.yaw += 0.05; T.step(1 / 60, 1);
      const p = G.camera.position; minClear = Math.min(minClear, p.y - G.level.heightAt(p.x, p.z));
    }
    out.minClear = minClear;

    // pitch clamps
    place(60, 60, 0);
    G.input.simulateLook(0, 5); T.step(1 / 60, 1); G.input.simulateLook(0, 5); T.step(1 / 60, 1); G.input.simulateLook(0, 5); T.step(1 / 60, 1);
    out.pitchMax = cam.pitch;
    for (let k = 0; k < 6; k++) { G.input.simulateLook(0, -5); T.step(1 / 60, 1); }
    out.pitchMin = cam.pitch;

    // aim: elf + block → tighter
    place(60, 60, 0);
    G.input.simulate('block', true); T.step(1 / 60, 90);
    out.aimDist = cam.distance; out.aimFov = G.camera.fov;
    G.input.simulate('block', false); T.step(1 / 60, 200);
    out.restFov = G.camera.fov; out.restDist = cam.distance;

    // lock-on: yaw converges on the dummy, auto-release on death and distance
    const d = G.actors[1];
    place(60, 60, 0);
    cam.lockOn(d); T.step(1 / 60, 120);
    out.lockYawErr = Math.abs(Math.atan2(Math.sin(cam.yaw - Math.atan2(d.pos.x - P.pos.x, d.pos.z - P.pos.z)), Math.cos(cam.yaw - Math.atan2(d.pos.x - P.pos.x, d.pos.z - P.pos.z))));
    out.lockDist = cam.distance;
    d.alive = false; T.step(1 / 60, 2);
    out.releasedOnDeath = cam.lockTarget === null;
    d.alive = true;
    cam.lockOn(d); P.pos.set(20, 0, 20); T.step(1 / 60, 2);
    out.releasedOnDistance = cam.lockTarget === null;

    // auto-recentre (touch only): run sideways for a while without look input
    place(60, 60, 0);
    const wasTouch = G.input.isTouch;
    G.input.isTouch = true;
    for (let k = 0; k < 420; k++) { P.pos.x += 5 / 60; T.step(1 / 60, 1); }       // heading +X = yaw π/2
    out.recentreYaw = cam.yaw;
    G.input.isTouch = false;
    place(60, 60, 0);
    for (let k = 0; k < 420; k++) { P.pos.x += 5 / 60; T.step(1 / 60, 1); }
    out.noRecentreYaw = cam.yaw;
    G.input.isTouch = wasTouch;

    // shake + fov kick decay
    place(60, 60, 0);
    const q0 = G.camera.quaternion.clone();
    cam.shake(1, 0.5); T.step(1 / 60, 5);
    out.shakeAngle = q0.angleTo(G.camera.quaternion);
    T.step(1 / 60, 60);
    out.shakeAfter = q0.angleTo(G.camera.quaternion);
    const fov0 = G.camera.fov;
    cam.fovKick(8, 0.4); T.step(1 / 60, 2);
    out.kick = G.camera.fov - fov0;
    T.step(1 / 60, 40);
    out.kickAfter = G.camera.fov - fov0;

    // cinematic
    let resolved = false;
    const pr = cam.cinematic({ from: [40, 12, 40], lookAt: [60, 1, 60], to: [50, 6, 44], lookAtTo: [62, 1, 62], dur: 1 }).then(() => { resolved = true; });
    T.step(1 / 60, 1);
    out.cineMode = cam.mode;
    out.cineStart = camPos().toArray();
    T.step(1 / 60, 30); await Promise.resolve();
    out.cineMid = camPos().toArray(); out.resolvedEarly = resolved;
    T.step(1 / 60, 40); await pr;
    out.cineEnd = camPos().toArray(); out.resolved = resolved;
    T.step(1 / 60, 30);
    out.cineHold = camPos().toArray();
    let cut = false;
    cam.cinematic({ from: [0, 5, 0], lookAt: [1, 5, 1], dur: 5 }).then(() => { cut = true; });
    cam.endCinematic(); await Promise.resolve(); await Promise.resolve();
    out.cutResolved = cut; out.modeAfter = cam.mode;
    T.step(1 / 60, 10);
    const mid = camPos();
    T.step(1 / 60, 90);
    const end = camPos();
    out.blendMidDist = mid.distanceTo(end); out.backBehind = end.distanceTo(P.pos) < 6.5;
    T.manual = false;
    return out;
  });
  check('follow: behind the hero at ~4.6 m', r.behind && near(r.openDist, 4.63, 0.15), JSON.stringify([r.behind, r.openDist]));
  check('forward()/right() follow the yaw convention', near(r.forward[2], 1, 1e-6) && near(r.forward[0], 0, 1e-6) && near(r.right[0], -1, 1e-6), JSON.stringify([r.forward, r.right]));
  check('snapBehind avoids a start with the camera in a wall', r.snapFree > 3.5, JSON.stringify(r.snapFree));
  check('a wall behind the hero: the camera rises and sees him', r.wallClear && r.wallDist > 1.9, JSON.stringify([r.wallClear, r.wallDist, r.wallRise]));
  check('and sinks back slowly', r.easeEarly > r.wallRise * 0.7 && r.easeLate < r.wallRise * 0.7 && near(r.easeDist, 4.63, 0.2), JSON.stringify([r.wallRise, r.easeEarly, r.easeLate, r.easeDist]));
  check('camera stays above the terrain', r.minClear > 0.3, String(r.minClear));
  check('pitch clamped', near(r.pitchMax, 1.12, 1e-6) && near(r.pitchMin, -0.42, 1e-6), JSON.stringify([r.pitchMax, r.pitchMin]));
  check('aiming (elf + block): tighter boom, narrower FOV, then back', r.aimDist < 3.3 && r.aimFov < r.restFov - 5 && r.restDist > 4.3, JSON.stringify([r.aimDist, r.aimFov, r.restFov, r.restDist]));
  check('lock-on frames the target and widens', r.lockYawErr < 0.05 && r.lockDist > 5.2, JSON.stringify([r.lockYawErr, r.lockDist]));
  check('lock-on auto-release (death, distance)', r.releasedOnDeath && r.releasedOnDistance);
  check('auto-recentre on touch only', r.recentreYaw > 1.0 && Math.abs(r.noRecentreYaw) < 0.1, JSON.stringify([r.recentreYaw, r.noRecentreYaw]));
  check('shake perturbs and settles', r.shakeAngle > 0.004 && r.shakeAfter < 1e-4, JSON.stringify([r.shakeAngle, r.shakeAfter]));
  check('fovKick rises and decays', r.kick > 5 && Math.abs(r.kickAfter) < 0.05, JSON.stringify([r.kick, r.kickAfter]));
  check('cinematic: starts at from, eases, resolves at dur, holds', r.cineMode === 'cinematic' && near(r.cineStart[0], 40, 0.05) && r.cineMid[0] > 42 && r.cineMid[0] < 48 && !r.resolvedEarly && r.resolved && near(r.cineEnd[0], 50, 1e-3) && near(r.cineHold[1], 6, 1e-3), JSON.stringify(r));
  check('endCinematic: resolves pending shot, blends back to follow', r.cutResolved && r.modeAfter === 'follow' && r.blendMidDist > 1 && r.backBehind, JSON.stringify([r.cutResolved, r.modeAfter, r.blendMidDist, r.backBehind]));
  await ctx.close();
}

const browser = await chromium.launch();
try {
  await touchTests(browser);
  await desktopTests(browser);
  await sandboxTests(browser);
  await cameraTests(browser);
} finally {
  await browser.close();
}
if (errors.length) { failed++; console.log('console/page errors:\n' + [...new Set(errors)].join('\n')); }
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
