// UI harness driver: screenshots of every UI screen at phone, desktop and tablet size plus a layout audit.
// Usage: node tools/dev-ui.mjs [sceneFilter|all] [sizeFilter m|d|t|all] [data real|fallback]
//        (server must run: node tools/serve.mjs 8107)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// playwright is installed globally (NODE_PATH); only CommonJS resolution honours NODE_PATH
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dev', 'out');
fs.mkdirSync(out, { recursive: true });
const base = 'http://localhost:8107/dev/ui.html';
const filter = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : null;
const sizeFilter = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3] : null;
const data = process.argv[4] ?? 'real';
const suffix = data === 'real' ? '' : '-fb';

const TABLET_SCENES = ['title', 'classSelect', 'hud', 'hudBoss', 'dialogue', 'pause', 'settings', 'camp', 'complete'];
const sizes = [
  { name: 'm', width: 844, height: 390, touch: true, deviceScaleFactor: 2 },
  { name: 'd', width: 1280, height: 720, touch: false, deviceScaleFactor: 1 },
  { name: 't', width: 1024, height: 768, touch: true, deviceScaleFactor: 1, only: TABLET_SCENES },
].filter((s) => !sizeFilter || s.name === sizeFilter);

const clickButton = (text) => [...document.querySelectorAll('#ui button')].find((b) => b.textContent.includes(text))?.click();

// scene name → steps; every step may run code in the page, wait, and take a screenshot
const steps = {
  title: [{ shot: 'title' }],
  titleSave: [{ shot: 'title-save' }, { run: clickButton, arg: 'Neues Spiel', wait: 400, shot: 'title-confirm' }],
  classSelect: [{ shot: 'class' }, { run: () => document.querySelectorAll('.gp-class')[1].click(), shot: 'class-dwarf' },
    { run: () => document.querySelectorAll('.gp-class')[2].click(), shot: 'class-human' }],
  loading: [{ shot: 'loading' }],
  rotate: [{ shot: 'rotate' }],
  hud: [{ wait: 350, shot: 'hud' }],
  hudBoss: [{ wait: 450, shot: 'hud-boss' }],
  hudBossAlarm: [{ wait: 600, shot: 'hud-boss-alarm' }],
  hudDefend: [{ wait: 350, shot: 'hud-defend' }],
  hudAlarm: [{ wait: 600, shot: 'hud-alarm' }],
  banner: [{ wait: 1200, shot: 'banner' }],
  levelup: [{ wait: 900, shot: 'levelup' }],
  dialogue: [{ wait: 900, shot: 'dialogue-typing' }, { wait: 2500, shot: 'dialogue' },
    { run: () => { const d = document.querySelector('.gp-dlg'); d.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }, wait: 1800, shot: 'dialogue-hero' }],
  dialogueNarrator: [{ wait: 3200, shot: 'dialogue-narrator' }],
  cutscene: [{ wait: 2000, shot: 'cutscene' }],
  choice: [{ wait: 400, shot: 'choice' }],
  pause: [{ wait: 400, shot: 'pause' }, { run: clickButton, arg: 'Fähigkeiten', wait: 400, shot: 'pause-skills' }],
  settings: [{ wait: 400, shot: 'settings' }, { run: clickButton, arg: 'Steuerungsübersicht', wait: 400, shot: 'controls' }],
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

/** Layout audit inside the page: off-screen or undersized controls, tiny fonts, clipped text, HUD/touch overlaps. */
function audit() {
  const issues = [];
  const vw = innerWidth, vh = innerHeight;
  const shown = (n) => n.offsetParent !== null && getComputedStyle(n).visibility !== 'hidden' && !n.closest('.is-under');
  const label = (n) => (n.textContent || n.getAttribute('aria-label') || n.className).trim().slice(0, 30);
  const scrollers = '.gp-sheet__body, .gp-skills__scroll, .gp-equip__list, .gp-shop__list, .gp-camp__rail, .gp-pause__rail, .gp-done__panel, .gp-credits__view';
  for (const n of document.querySelectorAll('#ui .gp-layer button, #ui .gp-layer input')) {
    if (!shown(n)) continue;
    const r = n.getBoundingClientRect();
    if (!n.closest(scrollers) && (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1)) issues.push(`off-screen: ${label(n)} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (r.height < 47.5 || r.width < 47.5) issues.push(`small target: ${label(n)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  for (const n of document.querySelectorAll('#ui .gp-layer *')) {
    if (!shown(n) || n.children.length > 0 || !n.textContent.trim()) continue;
    const cs = getComputedStyle(n);
    if (Number(cs.opacity) === 0 || n.closest('.gp-dmg')) continue;
    if (parseFloat(cs.fontSize) < 11.95) issues.push(`font ${cs.fontSize}: ${n.className} "${label(n)}"`);
    if (n.scrollWidth > n.clientWidth + 1 && cs.overflowX !== 'visible' && cs.display !== 'inline') issues.push(`clipped text: ${n.className} "${label(n)}"`);
    const r = n.getBoundingClientRect();
    if (r.width > 0 && !n.closest(scrollers) && !n.closest('.gp-marker, .gp-compass, .gp-credits, .gp-floats')
      && (r.right > vw + 1 || r.left < -1 || r.bottom > vh + 1 || r.top < -1)) issues.push(`text off-screen: ${n.className} "${label(n)}"`);
  }
  // HUD blocks must not sit under the touch controls
  const hud = [...document.querySelectorAll('.gp-hero, .gp-milo, .gp-compass, .gp-obj, .gp-boss, .gp-channel, .gp-alarm, .gp-toast.is-on, .gp-bark.is-on, .gp-prompt, .gp-abilities, .gp-cineskip')]
    .filter((n) => shown(n) && n.getBoundingClientRect().width > 0 && Number(getComputedStyle(n.closest('.gp-hud, .gp-hud__bc') ?? n).opacity) > 0);
  const touch = [...document.querySelectorAll('.gp-touch .gp-btn, .gp-touch .gp-stick')].filter((n) => {
    const cs = getComputedStyle(n);
    return n.offsetParent !== null && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && !n.closest('[hidden]');
  });
  for (const a of hud) {
    const ra = a.getBoundingClientRect();
    for (const b of touch) {
      const rb = b.getBoundingClientRect();
      if (ra.left < rb.right - 2 && ra.right > rb.left + 2 && ra.top < rb.bottom - 2 && ra.bottom > rb.top + 2) issues.push(`overlap: ${a.className.split(' ')[0]} × touch ${b.dataset.action ?? b.className}`);
    }
  }
  return [...new Set(issues), ...window.__h.errors.map((e) => `[window error] ${e}`)];
}

const browser = await chromium.launch();
let failed = 0;
for (const size of sizes) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.deviceScaleFactor, hasTouch: size.touch });
  for (const [scene, list] of Object.entries(steps)) {
    if (filter && !filter.includes(scene)) continue;
    if (size.only && !size.only.includes(scene)) continue;
    const page = await ctx.newPage();
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
    await page.goto(`${base}?scene=${scene}&touch=${size.touch ? 1 : 0}&data=${data}`);
    await page.waitForFunction(() => window.__ready === true);
    for (const step of list) {
      if (step.run) await page.evaluate(step.run, step.arg);
      await page.waitForTimeout(step.wait ?? 500);
      await page.screenshot({ path: path.join(out, `ui-${size.name}-${step.shot}${suffix}.png`) });
      for (const p of await page.evaluate(audit)) problems.push(`@${step.shot}: ${p}`);
    }
    for (const p of new Set(problems)) { failed++; console.log(`${size.name}/${scene}: ${p}`); }
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(failed ? `${failed} problem(s)` : 'no console errors, no layout problems');
