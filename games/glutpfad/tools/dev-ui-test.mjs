// Functional checks of the UI module against dev/ui.html (server must run: node tools/serve.mjs 8107).
import { createRequire } from 'node:module';

// playwright is installed globally (NODE_PATH); only CommonJS resolution honours NODE_PATH
const { chromium } = createRequire(import.meta.url)('playwright');
const base = 'http://localhost:8107/dev/ui.html';
const browser = await chromium.launch();
let failures = 0;
const problems = [];

function check(name, ok, info = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ` — ${info}` : ''}`);
}

async function open(query, viewport = { width: 960, height: 540 }, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
  await page.goto(`${base}?${query}`);
  await page.waitForFunction(() => window.__ready === true);
  return page;
}
const clickText = (page, text) => page.locator('#ui button', { hasText: text }).first().click();
const log = (page) => page.evaluate(() => window.__h.log.slice());

// ---------------------------------------------------------------- title + class select
{
  const page = await open('scene=titleSave&touch=0');
  await page.waitForTimeout(200);
  check('title: continue visible with save', await page.locator('#ui button', { hasText: 'Fortsetzen' }).isVisible());
  await clickText(page, 'Neues Spiel');
  check('title: overwrite confirm shown', await page.locator('.gp-modal').isVisible());
  await page.keyboard.press('Escape');
  check('title: Escape cancels confirm', !(await page.locator('.gp-modal').count()));
  await clickText(page, 'Neues Spiel');
  await clickText(page, 'Neu beginnen');
  check('title: resolves action new', (await log(page)).includes('title:new'));
  check('title: closed', !(await page.locator('.gp-title').count()));

  await page.evaluate(() => window.__h.scenes.classSelect());
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await clickText(page, 'Heldenmut');
  await clickText(page, 'aufbrechen');
  check('class select: keyboard pick + difficulty', (await log(page)).includes('class:dwarf:hard'), (await log(page)).filter((l) => l.startsWith('class')).join());
  check('class select: state menu', await page.evaluate(() => window.__h.G.state === 'menu'));
  await page.close();
}

// ---------------------------------------------------------------- dialogue, barks, choice, fade
{
  const page = await open('scene=dialogue&touch=0');
  check('dialogue: state dialogue', await page.evaluate(() => window.__h.G.state === 'dialogue'));
  await page.waitForTimeout(250);
  const partial = await page.locator('.gp-dlg__shown').textContent();
  check('dialogue: typewriter in progress', partial.length > 3 && partial.length < 100, `${partial.length} chars`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  check('dialogue: Enter completes line', (await page.locator('.gp-dlg__shown').textContent()).endsWith('gestorben.'));
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  check('dialogue: Space advances to hero', (await page.locator('.gp-dlg__name').textContent()) === 'Sylwen');
  await page.locator('.gp-dlg').click({ position: { x: 100, y: 100 } });
  await page.waitForTimeout(200);
  await page.locator('.gp-dlg').click({ position: { x: 100, y: 100 } });
  await page.waitForTimeout(200);
  check('dialogue: tap advances to Milo, {hero} resolved', (await page.locator('.gp-dlg__name').textContent()) === 'Milo'
    && (await page.locator('.gp-dlg__text').textContent()).includes('Sylwen'));
  await clickText(page, 'Überspringen');
  await page.waitForTimeout(100);
  check('dialogue: skip resolves promise + restores state', (await log(page)).includes('dialogue:done')
    && await page.evaluate(() => window.__h.G.state === 'playing'));

  const bark = await page.evaluate(async () => {
    const t0 = performance.now();
    await window.__h.ui.bark({ who: 'milo', text: 'Kurz.', dur: 0.6 });
    return performance.now() - t0;
  });
  check('bark: promise resolves after duration', bark > 450 && bark < 1500, `${Math.round(bark)} ms`);

  await page.evaluate(() => window.__h.scenes.choice());
  await page.keyboard.press('2');
  await page.waitForTimeout(100);
  check('choice: digit key picks option', (await log(page)).includes('choice:1'));

  const fade = await page.evaluate(async () => {
    const t0 = performance.now();
    await window.__h.ui.fade(true, 0.3);
    const on = getComputedStyle(document.querySelector('.gp-fade')).opacity;
    await window.__h.ui.fade(false, 0.2);
    return { ms: performance.now() - t0, on };
  });
  check('fade: out + in', fade.on === '1' && fade.ms > 450 && fade.ms < 1500, JSON.stringify(fade));

  const auto = await page.evaluate(async () => {
    const t0 = performance.now();
    await window.__h.ui.dialogue([{ who: 'narrator', text: 'Eins.', dur: 0.4 }, { who: 'milo', text: 'Zwei.', dur: 0.4 }], { auto: true });
    return performance.now() - t0;
  });
  check('dialogue: auto mode advances by itself', auto > 700 && auto < 3000, `${Math.round(auto)} ms`);
  await page.close();
}

// ---------------------------------------------------------------- pause, character screen, settings
{
  const page = await open('scene=pause&touch=0');
  check('pause: state paused', await page.evaluate(() => window.__h.G.state === 'paused'));
  await page.keyboard.press('ArrowDown');
  check('pause: arrow moves focus', (await page.evaluate(() => document.activeElement.textContent)) === 'Fähigkeiten');
  await page.keyboard.press('Enter');
  check('pause: skills screen opens', await page.locator('.gp-skills').isVisible());
  await page.locator('.gp-node', { hasText: 'Langer Atem' }).click();
  await clickText(page, 'Erlernen');
  const prof = await page.evaluate(() => ({ r: window.__h.G.profile.skills.breath, p: window.__h.G.profile.skillPoints }));
  check('skills: learn spends a point', prof.r === 1 && prof.p === 1, JSON.stringify(prof));
  check('skills: profile saved', (await log(page)).includes('saveProfile'));
  await page.locator('.gp-node', { hasText: 'Glutband' }).click();
  check('skills: locked talent cannot be learned', await page.locator('.gp-detail__action button').isDisabled());
  await page.keyboard.press('Escape');
  check('pause: Escape returns to pause', await page.locator('.gp-pause').isVisible() && !(await page.locator('.gp-camp').count()));

  await clickText(page, 'Einstellungen');
  await page.locator('.gp-row--toggle', { hasText: 'Linkshänder' }).click();
  await clickText(page, 'Niedrig');
  await page.locator('.gp-slider').first().focus();
  await page.keyboard.press('ArrowLeft');
  const st = await page.evaluate(() => ({ ...window.__h.G.settings, lefty: window.__h.G.settings.lefty, cls: document.getElementById('ui').classList.contains('is-lefty') }));
  check('settings: toggle, quality and slider applied', st.lefty === true && st.quality === 'low' && Math.abs(st.music - 0.65) < 1e-6 && st.cls, JSON.stringify(st));
  check('settings: persisted', (await log(page)).includes('saveSettings'));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  check('pause: Escape resumes', (await log(page)).includes('pause:resume') && await page.evaluate(() => window.__h.G.state === 'playing' && !window.__h.ui.menuOpen));

  await page.evaluate(() => { window.__h.ui.showPause().then((r) => window.__h.log.push(`pause2:${r}`)); });
  await clickText(page, 'Zum Titel');
  await page.locator('.gp-modal button', { hasText: 'Zum Titel' }).click();
  await page.waitForTimeout(100);
  check('pause: quit to title resolves', (await log(page)).includes('pause2:title'), (await log(page)).filter((l) => l.startsWith('pause')).join());
  await page.close();
}

// ---------------------------------------------------------------- camp, game over, chapter complete, credits
{
  const page = await open('scene=camp&touch=0');
  await clickText(page, 'Ausrüstung');
  await page.locator('.gp-item', { hasText: 'Kettenhemd' }).click();
  await clickText(page, 'Anlegen');
  check('equip: armour equipped', await page.evaluate(() => window.__h.G.profile.equipment.armor === 'armor_mail'));
  await clickText(page, 'Händler');
  await clickText(page, 'Kaufen');
  const shop = await page.evaluate(() => ({ gold: window.__h.G.profile.gold, potions: window.__h.G.profile.potions }));
  check('shop: potion bought', shop.gold === 105 && shop.potions === 3, JSON.stringify(shop));
  await page.locator('.gp-item', { hasText: 'Funkenamulett' }).click();
  check('shop: unaffordable item blocked', await page.locator('.gp-detail__action button').isDisabled());
  check('shop: header gold updated', (await page.locator('.gp-camp__purse .gp-chip').first().textContent()) === '105');
  await clickText(page, 'Weiterreisen');
  check('camp: resolves', (await log(page)).includes('camp:done'));

  await page.evaluate(() => window.__h.scenes.gameOver());
  await clickText(page, 'Erneut versuchen');
  check('game over: retry', (await log(page)).includes('over:retry'));
  const reasons = await page.evaluate(() => {
    const out = [];
    for (const r of ['hero', 'time', 'Ein eigener Grund für {hero}.']) {
      window.__h.ui.showGameOver(r);
      out.push(document.querySelector('.gp-over__reason').textContent);
      [...document.querySelectorAll('.gp-over button')].find((b) => b.textContent.includes('Zum Titel')).click();
    }
    return out;
  });
  check('game over: reason texts', reasons[0].startsWith('Sylwen ist gefallen') && reasons[1].startsWith('Die Zeit') && reasons[2] === 'Ein eigener Grund für Sylwen.', reasons.join(' | '));

  await page.evaluate(() => window.__h.scenes.complete());
  await clickText(page, 'Weiter');
  check('chapter complete: resolves', (await log(page)).includes('complete:done'));

  await page.evaluate(() => window.__h.scenes.credits());
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  check('credits: Escape closes', (await log(page)).includes('credits:done'));
  check('menus: all closed', await page.evaluate(() => !window.__h.ui.menuOpen && !document.getElementById('ui').classList.contains('has-menu')));
  await page.close();
}

// ---------------------------------------------------------------- HUD behaviour + performance
{
  const page = await open('scene=hud&touch=0');
  await page.waitForTimeout(400);
  const hud = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    return {
      on: q('.gp-hud').classList.contains('is-on'),
      hp: q('.gp-hero__hp').textContent,
      marker: q('.gp-marker__dist').textContent,
      reticle: q('.gp-reticle').classList.contains('is-on'),
      dmg: [...document.querySelectorAll('.gp-dmg')].filter((n) => Number(n.style.opacity) > 0).length,
      toasts: document.querySelectorAll('.gp-toast.is-on').length,
      prompt: window.__h.ui.interactPrompt,
    };
  });
  check('hud: visible with state', hud.on && hud.hp === '124 / 190' && hud.marker === '31 m' && hud.reticle && hud.dmg >= 3 && hud.toasts === 3 && hud.prompt === 'Truhe öffnen', JSON.stringify(hud));

  const marker = await page.evaluate(async () => {
    const { ui } = window.__h;
    const read = () => { const m = document.querySelector('.gp-marker'); const r = /translate3d\(([-\d.]+)px,\s*([-\d.]+)px/.exec(m.style.transform); return { x: +r[1], y: +r[2], off: m.classList.contains('is-off') }; };
    const wait = () => new Promise((r) => setTimeout(r, 80));
    ui.setMarker({ x: 100, y: 0, z: 60 }); await wait(); const behind = read();
    ui.setMarker({ x: 160, y: 0, z: 110 }); await wait(); const right = read();
    ui.setMarker({ x: 30, y: 0, z: 110 }); await wait(); const left = read();
    ui.setMarker([100, 120]); await wait(); const front = read();
    return { behind, right, left, front, w: innerWidth, h: innerHeight };
  });
  check('marker: clamps to screen edges', marker.behind.off && marker.behind.y > marker.h * 0.6 && marker.right.off && marker.right.x > marker.w * 0.8
    && marker.left.off && marker.left.x < marker.w * 0.2 && !marker.front.off && Math.abs(marker.front.x - marker.w / 2) < 5, JSON.stringify(marker));

  await page.waitForTimeout(3600);
  const later = await page.evaluate(() => ({
    toasts: document.querySelectorAll('.gp-toast.is-on').length,
    dmg: [...document.querySelectorAll('.gp-dmg')].filter((n) => Number(n.style.opacity) > 0).length,
  }));
  check('hud: toasts and damage numbers expire', later.toasts === 0 && later.dmg === 0, JSON.stringify(later));

  const events = await page.evaluate(async () => {
    const { G, ui, bossActor } = window.__h;
    G.events.emit('objective:changed', { text: 'Neues Ziel', detail: 'Detail', progress: 0.5 });
    G.events.emit('boss:start', { actor: bossActor, name: 'Grauzahn' });
    G.events.emit('actor:damaged', { target: G.player, amount: 30 });
    G.settings.damageNumbers = false;
    ui.damageNumber({ x: 100, y: 1, z: 104 }, 50, {});
    await new Promise((r) => setTimeout(r, 120));
    const out = {
      obj: document.querySelector('.gp-obj__text').textContent,
      boss: getComputedStyle(document.querySelector('.gp-boss')).display,
      pips: document.querySelectorAll('.gp-boss__pips i').length,
      spent: document.querySelectorAll('.gp-boss__pips i.is-spent').length,
      vignette: Number(document.querySelector('.gp-vignette').style.opacity),
      dmg: [...document.querySelectorAll('.gp-dmg')].filter((n) => Number(n.style.opacity) > 0).length,
      objective: ui.objective.text,
    };
    G.events.emit('boss:end', {});
    G.game.setState('cutscene');
    await new Promise((r) => setTimeout(r, 500));
    out.hiddenInCutscene = getComputedStyle(document.querySelector('.gp-hud')).visibility === 'hidden';
    out.bossAfter = getComputedStyle(document.querySelector('.gp-boss')).display;
    return out;
  });
  check('hud: reacts to events', events.obj === 'Neues Ziel' && events.boss === 'flex' && events.pips === 3 && events.spent === 1 && events.vignette > 0.2
    && events.dmg === 0 && events.objective === 'Neues Ziel' && events.hiddenInCutscene && events.bossAfter === 'none', JSON.stringify(events));

  const perf = await page.evaluate(() => {
    const { G, ui, scenes, setPaused } = window.__h;
    setPaused(true);
    scenes.hud();
    ui.update(0.016);
    const N = 3000;
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      G.player.hp = 60 + (i % 100); G.player.stamina = 20 + (i % 90); G.halfling.ember = i % 100;
      G.player.cooldowns.ability2.left = 16 - (i % 160) / 10;
      if (i % 20 === 0) ui.damageNumber({ x: 101, y: 1, z: 104 }, i, { crit: i % 40 === 0 });
      ui.update(0.016);
    }
    const ms = (performance.now() - t0) / N;
    setPaused(false);
    return ms;
  });
  check('hud: update cost per frame', perf < 0.5, `${perf.toFixed(3)} ms`);
  await page.close();
}

// ---------------------------------------------------------------- touch + portrait
{
  const page = await open('scene=hud&touch=1', { width: 844, height: 390 }, { hasTouch: true, isMobile: true });
  await page.waitForTimeout(300);
  const t = await page.evaluate(() => ({
    touch: document.getElementById('ui').classList.contains('is-touch'),
    abilities: getComputedStyle(document.querySelector('.gp-abilities')).display,
    key: getComputedStyle(document.querySelector('.gp-prompt .gp-key')).display,
  }));
  check('touch: ability row and key cap hidden', t.touch && t.abilities === 'none' && t.key === 'none', JSON.stringify(t));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const rot = await page.evaluate(() => ({ hint: !!document.querySelector('.gp-rotate'), paused: !!document.querySelector('.gp-pause') }));
  check('portrait: rotate hint shown and game paused', rot.hint && rot.paused, JSON.stringify(rot));
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  check('landscape: rotate hint removed', await page.evaluate(() => !document.querySelector('.gp-rotate')));
  await page.close();
}

await browser.close();
for (const p of problems) { failures++; console.log(`console: ${p}`); }
console.log(failures ? `${failures} FAILURE(S)` : 'all UI checks passed');
process.exit(failures ? 1 : 0);
