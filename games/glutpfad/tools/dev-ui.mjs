// UI harness driver: screenshots of every UI screen at phone and desktop size.
// Usage: node tools/dev-ui.mjs [sceneFilter] [sizeFilter]     (server must run: node tools/serve.mjs 8107)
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
const sizeFilter = process.argv[3] ?? null;

const sizes = [
  { name: 'm', width: 844, height: 390, touch: true, deviceScaleFactor: 2 },
  { name: 'd', width: 1280, height: 720, touch: false, deviceScaleFactor: 1 },
].filter((s) => !sizeFilter || s.name === sizeFilter);

// scene name → optional extra steps after the scene is up; several shots per scene are possible
const steps = {
  title: [{ shot: 'title' }],
  titleSave: [{ shot: 'title-save' }],
  classSelect: [{ shot: 'class' }, { run: () => document.querySelectorAll('.gp-class')[1].click(), shot: 'class-dwarf' }],
  loading: [{ shot: 'loading' }],
  rotate: [{ shot: 'rotate' }],
  hud: [{ wait: 350, shot: 'hud' }],
  hudBoss: [{ wait: 350, shot: 'hud-boss' }],
  hudDefend: [{ wait: 350, shot: 'hud-defend' }],
  hudAlarm: [{ wait: 600, shot: 'hud-alarm' }],
  banner: [{ wait: 1200, shot: 'banner' }],
  levelup: [{ wait: 900, shot: 'levelup' }],
  dialogue: [{ wait: 900, shot: 'dialogue-typing' }, { wait: 2500, shot: 'dialogue' },
    { run: () => { const d = document.querySelector('.gp-dlg'); d.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }, wait: 1800, shot: 'dialogue-hero' }],
  dialogueNarrator: [{ wait: 3200, shot: 'dialogue-narrator' }],
  cutscene: [{ wait: 900, shot: 'cutscene' }],
  choice: [{ wait: 400, shot: 'choice' }],
  pause: [{ wait: 400, shot: 'pause' }],
  settings: [{ wait: 400, shot: 'settings' },
    { run: () => [...document.querySelectorAll('.gp-btn')].find((b) => b.textContent.includes('Steuerungsübersicht')).click(), wait: 400, shot: 'controls' }],
  gameOver: [{ wait: 1400, shot: 'gameover' }],
  complete: [{ wait: 400, shot: 'complete' }],
  camp: [{ wait: 400, shot: 'camp-rest' },
    { run: () => document.querySelectorAll('.gp-tab')[1].click(), wait: 400, shot: 'camp-skills' },
    { run: () => document.querySelectorAll('.gp-tab')[2].click(), wait: 400, shot: 'camp-equip' },
    { run: () => document.querySelectorAll('.gp-item')[2]?.click(), wait: 300, shot: 'camp-equip-compare' },
    { run: () => document.querySelectorAll('.gp-tab')[3].click(), wait: 400, shot: 'camp-shop' }],
  credits: [{ wait: 2500, shot: 'credits' }, { wait: 9000, shot: 'credits-2' }],
};

const browser = await chromium.launch();
let failed = 0;
for (const size of sizes) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.deviceScaleFactor, hasTouch: size.touch });
  for (const [scene, list] of Object.entries(steps)) {
    if (filter && !filter.includes(scene)) continue;
    const page = await ctx.newPage();
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
    await page.goto(`${base}?scene=${scene}&touch=${size.touch ? 1 : 0}`);
    await page.waitForFunction(() => window.__ready === true);
    for (const step of list) {
      if (step.run) await page.evaluate(step.run);
      await page.waitForTimeout(step.wait ?? 500);
      await page.screenshot({ path: path.join(out, `ui-${size.name}-${step.shot}.png`) });
    }
    // layout audit: nothing interactive may leave the viewport or be smaller than a touch target
    const audit = await page.evaluate(() => {
      const issues = [];
      const vw = innerWidth, vh = innerHeight;
      for (const n of document.querySelectorAll('#ui button, #ui input')) {
        if (n.offsetParent === null) continue;
        if (getComputedStyle(n).visibility === 'hidden' || n.closest('.is-under')) continue;
        const r = n.getBoundingClientRect();
        const scrollable = n.closest('.gp-sheet__body, .gp-skills__scroll, .gp-equip__list, .gp-shop__list, .gp-camp__rail, .gp-pause__rail, .gp-done__panel');
        const label = (n.textContent || n.getAttribute('aria-label') || n.className).trim().slice(0, 30);
        if (!scrollable && (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1)) issues.push(`off-screen: ${label} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`);
        if (r.height < 47.5 || r.width < 47.5) issues.push(`small target: ${label} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      for (const n of document.querySelectorAll('#ui *')) {
        if (n.offsetParent === null || n.children.length > 0 || !n.textContent.trim()) continue;
        const fs = parseFloat(getComputedStyle(n).fontSize);
        if (fs < 11.95) issues.push(`font ${fs}px: ${n.className} "${n.textContent.trim().slice(0, 20)}"`);
      }
      return [...new Set(issues), ...window.__h.errors.map((e) => `[window error] ${e}`)];
    });
    for (const p of [...problems, ...audit]) { failed++; console.log(`${size.name}/${scene}: ${p}`); }
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(failed ? `${failed} problem(s)` : 'no console errors, no layout problems');
