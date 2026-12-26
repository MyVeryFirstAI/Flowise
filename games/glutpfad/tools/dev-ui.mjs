// UI harness driver: screenshots of every UI screen at phone, tablet and desktop sizes plus a layout audit
// (clipping, overlaps, tiny text, small touch targets, notch and top-right corner kept free).
//   node tools/dev-ui.mjs [scene,scene|all] [size,size|all] [--data fallback] [--notch] [--lefty]
// Sizes: 568 667 844 932 (phones) 1180 (tablet) 1280 (desktop); p375 p390 p430 p820 the same devices held upright, where
// the stage lies turned (core/stage.js); f390 f375 f360 upright frames between browser bars. `upright` names all of
// these. --notch adds the safe-area insets of a phone with a camera cut-out. All positions are checked as seen in the
// picture. Screenshots go to dev/out/ui-<size>-<name>.png. Starts its own server; exit code 1 on problems.
import { parseArgs, startServer, openBrowser, outPath } from './dev-core-lib.mjs';

const args = parseArgs();
const pick = (value) => (value && value !== 'all' ? String(value).split(',') : null);
const filter = pick(args._[0]), sizeFilter = args._[1] === 'upright' ? ['p375', 'p390', 'p430', 'p820', 'f390', 'f375', 'f360'] : pick(args._[1]);
const data = args.data ?? 'real';
const suffix = (data === 'real' ? '' : '-fb') + (args.notch ? '-notch' : '') + (args.lefty ? '-lefty' : '');
/** The host app may draw its own buttons over the top-right corner of a phone screen (CSS px): twice as wide as high. */
const HOST_STRIP = 44;
/** Safe-area insets with --notch, on the page: device held sideways, device held upright. */
const NOTCH = { landscape: { left: 47, right: 47, bottom: 21 }, upright: { top: 47, bottom: 34 } };

const sizes = [
  { name: '568', width: 568, height: 320, phone: true }, { name: '667', width: 667, height: 375, phone: true },
  { name: '844', width: 844, height: 390, phone: true }, { name: '932', width: 932, height: 430, phone: true },
  { name: '1180', width: 1180, height: 820 }, { name: '1280', width: 1280, height: 720, mouse: true },
  { name: 'p375', width: 375, height: 667, phone: true }, { name: 'p390', width: 390, height: 844, phone: true },
  { name: 'p430', width: 430, height: 932, phone: true }, { name: 'p820', width: 820, height: 1180 },
  { name: 'f390', width: 390, height: 664, phone: true }, { name: 'f375', width: 375, height: 553, phone: true },
  { name: 'f360', width: 360, height: 480, phone: true },
].filter((s) => !sizeFilter || sizeFilter.includes(s.name));

const clickButton = (text) => [...document.querySelectorAll('#ui button')].find((b) => b.textContent.includes(text))?.click();

// scene name → steps; every step may run code in the page, wait, and take a screenshot
const steps = {
  title: [{ shot: 'title' }],
  titleSave: [{ shot: 'title-save' }, { run: clickButton, arg: 'Neues Spiel', wait: 400, shot: 'title-confirm' }],
  titleChapters: [{ shot: 'title-chapters' }, { run: clickButton, arg: 'Kapitelauswahl', wait: 400, shot: 'chapters' }],
  classSelect: [{ shot: 'class' }, { run: () => document.querySelectorAll('.gp-class')[1].click(), shot: 'class-dwarf' },
    { run: () => document.querySelectorAll('.gp-class')[2].click(), shot: 'class-human' },
    { run: clickButton, arg: 'aufbrechen', wait: 400, shot: 'first-controls' }],
  loading: [{ shot: 'loading' }],
  turnNote: [{ shot: 'turnnote' }, { run: () => document.querySelector('.gp-turnnote button')?.click(), shot: 'turnnote-closed' }],
  hud: [{ wait: 350, shot: 'hud' }],
  hudBoss: [{ wait: 450, shot: 'hud-boss' }],
  hudBossAlarm: [{ wait: 600, shot: 'hud-boss-alarm' }],
  hudDefend: [{ wait: 350, shot: 'hud-defend' }],
  hudAlarm: [{ wait: 600, shot: 'hud-alarm' }],
  hudCrowded: [{ wait: 600, shot: 'hud-crowded' }],
  hudHint: [{ wait: 600, shot: 'hud-hint' }],
  banner: [{ wait: 1200, shot: 'banner' }],
  levelup: [{ wait: 900, shot: 'levelup' }],
  dialogue: [{ wait: 900, shot: 'dialogue-typing' }, { wait: 2500, shot: 'dialogue' },
    { run: () => { const d = document.querySelector('.gp-dlg'); d.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }, wait: 1800, shot: 'dialogue-hero' }],
  dialogueNarrator: [{ wait: 3200, shot: 'dialogue-narrator' }],
  cutscene: [{ wait: 2000, shot: 'cutscene' }],
  choice: [{ wait: 400, shot: 'choice' }],
  pause: [{ wait: 400, shot: 'pause' }, { run: clickButton, arg: 'Steuerung', wait: 400, shot: 'pause-controls' }],
  pauseSkills: [{ run: clickButton, arg: 'Fähigkeiten', wait: 400, shot: 'pause-skills' }],
  settings: [{ wait: 400, shot: 'settings' }],
  gameOver: [{ wait: 1400, shot: 'gameover' }],
  complete: [{ wait: 400, shot: 'complete' }],
  camp: [{ wait: 400, shot: 'camp-rest' },
    { run: () => document.querySelectorAll('.gp-tab')[1].click(), wait: 400, shot: 'camp-skills' },
    { run: () => document.querySelectorAll('.gp-node--ability')[2].click(), wait: 300, shot: 'camp-skills-ability' },
    { run: () => document.querySelectorAll('.gp-tab')[2].click(), wait: 400, shot: 'camp-equip' },
    { run: () => document.querySelectorAll('.gp-item')[1]?.click(), wait: 300, shot: 'camp-equip-compare' },
    { run: () => document.querySelectorAll('.gp-tab')[3].click(), wait: 400, shot: 'camp-shop' },
    { run: () => document.querySelectorAll('.gp-item--shop')[1]?.click(), wait: 300, shot: 'camp-shop-item' }],
  credits: [{ wait: 2500, shot: 'credits' }, { wait: 9000, shot: 'credits-2' }],
  creditsTitle: [{ wait: 6000, shot: 'credits-title' }],
};

/** Scenes composed here from the harness's building blocks (window.__h). */
async function addScenes(touch) {
  const { G, ui, scenes, bossActor, foe } = window.__h;
  const { stage, stageRect } = await import('/src/core/stage.js');
  Object.assign(window.__h, { stage, stageRect });
  scenes.turnNote = async () => {
    scenes.title();
    if (!stage.turned) return;
    const { showTurnNote } = await import('/src/ui/turnnote.js');
    showTurnNote(() => { window.__h.noteSeen = true; });
  };
  const place = (o) => Object.assign(G.profile, { flags: {}, parked: null, checkpoint: null, completed: [] }, o);
  scenes.titleChapters = () => { place({ completed: [0, 1, 2, 3], chapterIndex: 4, checkpoint: { beat: 3 } }); scenes.titleSave(); };
  scenes.pauseSkills = scenes.pause;
  scenes.hudCrowded = () => {
    ui.cinematic(false);
    G.game.setState('playing');
    ui.setObjective('Beschütze Milo, während er das Wachfeuer entzündet', 'Welle 2 von 3', 0.5);
    ui.bossBar(bossActor, 'Grauzahn', 'Der Rudelvater');
    ui.progressBar('Wachfeuer entzünden', 0.46);
    G.cam.lockTarget = foe;
    ui.setMarker({ x: 60, y: 0, z: 80 }, null);
    ui.toast('Bogen der Dämmerwacht erhalten', { icon: 'item' });
    ui.toast('+60 Erfahrung · +15 Gold', { icon: 'xp' });
    ui.toast('Rastpunkt erreicht', { icon: 'checkpoint' });
    ui.interactPrompt = 'Milo aufhelfen';
    ui.bark({ who: 'milo', text: 'Noch einen Augenblick! Das Harz fängt gleich Feuer.' });
    ui.bark({ who: 'hero', text: 'Keiner kommt an mir vorbei.' });
  };
  scenes.hudHint = () => {
    G.game.setState('playing');
    ui.setObjective('Erreiche das Wachfeuer im Flüsterwald', 'Bleib in Milos Nähe');
    ui.hint({ touch: 'Weiche im letzten Moment aus: Tippe auf die Taste mit dem Pfeil.', keys: 'Weiche im letzten Moment mit der Leertaste aus.', action: 'dodge', dur: 30 });
  };
  G.profile.completed = [0];
  if (!touch) return;
  const { createTouchControls } = await import('/src/ui/touch.js');      // the harness keeps its own instance private
  document.querySelector('.gp-touch')?.remove();
  G.touch = createTouchControls(ui.root);
}

/** Layout audit inside the page: off-screen or undersized controls, tiny fonts, clipped text, HUD/touch overlaps. */
function audit({ phone, strip, inset, upright }) {
  const issues = [], { stage } = window.__h;
  const box = window.__h.stageRect, small = 47.5 * Math.max(0.85, Math.min(1, stage.scale)) / stage.scale;
  if (stage.turned !== upright) issues.push(`stage ${stage.turned ? 'turned' : 'straight'} on a ${innerWidth}x${innerHeight} page`);
  const page = document.getElementById('stage').getBoundingClientRect();
  if (Math.abs(page.left) + Math.abs(page.top) + Math.abs(page.right - innerWidth) + Math.abs(page.bottom - innerHeight) > 0.5) issues.push(`the stage does not fill the page: ${JSON.stringify(page)}`);
  const underHost = (n) => { const r = n.getBoundingClientRect(); return phone && r.top < strip && r.right > innerWidth - strip * 2; };
  const lo = inset.left / stage.scale - 0.5, hi = stage.w - inset.right / stage.scale + 0.5;
  const over = (a, b) => a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2;
  const vw = stage.w, vh = stage.h;
  const shown = (n) => n.offsetParent !== null && getComputedStyle(n).visibility !== 'hidden' && !n.closest('.is-under');
  const label = (n) => (n.textContent || n.getAttribute('aria-label') || n.className).trim().slice(0, 30);
  const scrollers = '.gp-select__cards, .gp-rest, .gp-choice__panel, .gp-sheet__body, .gp-skills__scroll, .gp-equip__list, .gp-shop__list, .gp-camp__rail, .gp-pause__rail, .gp-done__panel, .gp-credits__view';
  for (const n of document.querySelectorAll('#ui .gp-layer button, #ui .gp-layer input')) {
    if (!shown(n)) continue;
    const r = box(n);
    if (!n.closest(scrollers) && (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1)) issues.push(`off-screen: ${label(n)} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (r.height < small || r.width < small) issues.push(`small target: ${label(n)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (n.closest(scrollers)) continue;
    const p = n.getBoundingClientRect(), hit = document.elementFromPoint((p.left + p.right) / 2, (p.top + p.bottom) / 2);
    if (n.closest('.gp-screen') && hit && !n.contains(hit) && !hit.contains(n) && !hit.closest('.gp-turnnote')) issues.push(`covered: ${label(n)} by ${hit.className?.baseVal ?? hit.className}`);
    if (underHost(n)) issues.push(`under the host buttons: ${label(n)}`);
    if (r.left < lo || r.right > hi) issues.push(`under the notch: ${label(n)}`);
  }
  for (const n of document.querySelectorAll('.gp-touch .gp-btn')) {
    if (n.closest('[hidden]') || getComputedStyle(n).visibility === 'hidden') continue;
    const r = box(n);
    if (r.height < small || r.width < small) issues.push(`small target: touch ${n.dataset.action} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (underHost(n)) issues.push(`under the host buttons: touch ${n.dataset.action}`);
    if (r.left < lo || r.right > hi) issues.push(`under the notch: touch ${n.dataset.action}`);
  }
  for (const n of document.querySelectorAll('#ui .gp-layer *')) {
    if (!shown(n) || n.children.length > 0 || !n.textContent.trim()) continue;
    const cs = getComputedStyle(n);
    if (Number(cs.opacity) === 0 || n.closest('.gp-dmg')) continue;
    if (parseFloat(cs.fontSize) < 11.95) issues.push(`font ${cs.fontSize}: ${n.className} "${label(n)}"`);
    if (n.scrollWidth > n.clientWidth + 1 && cs.overflowX !== 'visible' && cs.display !== 'inline') issues.push(`clipped text: ${n.className} "${label(n)}"`);
    const r = box(n);
    if (r.width > 0 && !n.closest(scrollers) && !n.closest('.gp-marker, .gp-compass, .gp-credits, .gp-floats')
      && (r.right > vw + 1 || r.left < -1 || r.bottom > vh + 1 || r.top < -1)) issues.push(`text off-screen: ${n.className} "${label(n)}"`);
  }
  // HUD blocks must not sit under the touch controls
  const hud = [...document.querySelectorAll('.gp-hero, .gp-milo, .gp-compass, .gp-obj, .gp-boss, .gp-channel, .gp-alarm, .gp-hint, .gp-toast.is-on, .gp-bark.is-on, .gp-prompt, .gp-abilities, .gp-cineskip')]
    .filter((n) => shown(n) && box(n).width > 0 && Number(getComputedStyle(n.closest('.gp-hud, .gp-hud__bc') ?? n).opacity) > 0);
  const touch = [...document.querySelectorAll('.gp-touch .gp-btn, .gp-touch .gp-stick')].filter((n) => {
    const cs = getComputedStyle(n);
    return n.offsetParent !== null && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && !n.closest('[hidden]');
  });
  for (const a of hud) {
    const ra = box(a);
    for (const b of touch) {
      const rb = box(b);
      if (over(ra, rb)) issues.push(`overlap: ${a.className.split(' ')[0]} × touch ${b.dataset.action ?? b.className}`);
    }
    for (const b of hud) if (a !== b && a.className < b.className && over(ra, box(b))) issues.push(`overlap: ${a.className.split(' ')[0]} × ${b.className.split(' ')[0]}`);
  }
  // nor may the detail strip of a menu cover what stands above it
  for (const strip of document.querySelectorAll('.gp-detail')) {
    if (!shown(strip)) continue;
    const covered = [...strip.parentElement.querySelectorAll('.gp-slotbtn')].filter((n) => over(box(n), box(strip)));
    if (covered.length) issues.push(`detail strip covers ${covered.length} slot(s)`);
  }
  return [...new Set(issues), ...window.__h.errors.map((e) => `[window error] ${e}`)];
}

const server = await startServer();
let failed = 0;
for (const size of sizes) {
  const upright = size.height > size.width;
  // what must stay free at the left and right end of the picture: notch and home bar, upright also the host's buttons
  const inset = upright ? { left: args.notch ? 47 : 44, right: args.notch ? 34 : 0 } : { left: args.notch ? 47 : 0, right: args.notch ? 47 : 0 };
  const { page, context, errors, warnings, close } = await openBrowser({ mobile: !size.mouse, viewport: { width: size.width, height: size.height } });
  if (args.notch) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: upright ? NOTCH.upright : NOTCH.landscape });
  }
  for (const [scene, list] of Object.entries(steps)) {
    if (filter && !filter.includes(scene)) continue;
    const problems = [];
    errors.length = warnings.length = 0;
    await page.goto(`${server.base}dev/ui.html?touch=${size.mouse ? 0 : 1}&data=${data}&lefty=${args.lefty ? 1 : 0}`);
    await page.waitForFunction(() => window.__ready === true);
    await page.evaluate(addScenes, !size.mouse);
    await page.evaluate((name) => { window.__h.scenes[name](); }, scene);
    for (const step of list) {
      if (step.run) await page.evaluate(step.run, step.arg);
      await page.waitForTimeout(step.wait ?? 500);
      if (!step.shot) continue;
      await page.screenshot({ path: outPath(`dev/out/ui-${size.name}-${step.shot}${suffix}.png`) });
      const found = await page.evaluate(audit, { phone: !!size.phone, strip: HOST_STRIP, inset, upright });
      for (const p of found) problems.push(`@${step.shot}: ${p}`);
    }
    for (const p of new Set([...problems, ...errors, ...warnings])) { failed++; console.log(`${size.name}/${scene}: ${p}`); }
  }
  await close();
}
server.stop();
console.log(failed ? `${failed} problem(s)` : 'no console errors, no layout problems');
process.exit(failed ? 1 : 0);
