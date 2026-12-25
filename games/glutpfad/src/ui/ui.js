// UI facade (G.ui): an HTML/CSS overlay inside #ui composed of the HUD, story presentation and menus.
// createUI() only builds the object; all DOM work starts in init().
import { G } from '../core/ctx.js';
import { clamp } from '../core/util.js';
import { el, isTouchDevice } from './kit.js';
import { createHud } from './hud.js';
import { createMenus } from './menus.js';
import { createDialogue } from './dialogue.js';
import { createMarkers } from './markers.js';

const HOST_TIMEOUT = 250;     // ms without a host update before the UI animates itself
// Footprint of the touch controls (ui/touch.js): they scale with the viewport relative to 844×390 and keep
// the stick within TOUCH_STICK_SPAN px of one side and the button cluster within TOUCH_CLUSTER_SPAN px of the
// other. styles.css mirrors these numbers for the subtitle column (.gp-hud__bc).
const TOUCH_REF_W = 844, TOUCH_REF_H = 390, TOUCH_SCALE_MIN = 0.86, TOUCH_SCALE_MAX = 1.3;
const TOUCH_STICK_SPAN = 184, TOUCH_CLUSTER_SPAN = 272;

/**
 * Create the UI system. Call `init()` once the page has a #ui element (it is created when missing).
 * @param {HTMLElement} [rootEl] overlay root, defaults to document.getElementById('ui')
 * @returns {object} the G.ui object (contract §13 plus a few extras documented on each member)
 */
export function createUI(rootEl) {
  const view = { w: 1, h: 1, padL: 64, padR: 64 };
  const objective = { text: '', detail: '', progress: null };
  let root = null, hud = null, menus = null, dialogue = null, markers = null;
  let lastNow = 0, lastHost = 0, lastState = null, raf = 0;
  let cinematic = false;
  let portraitQuery = null;
  let layers = [];
  let safe = null;              // spans the width between the side safe areas (notch)
  const offs = [];

  function measure() {
    view.w = root.clientWidth || window.innerWidth || 1;
    view.h = root.clientHeight || window.innerHeight || 1;
    // Side insets for edge-clamped markers: on touch they stay between the stick and the button cluster.
    if (isTouchDevice()) {
      const u = clamp(Math.min(view.w / TOUCH_REF_W, view.h / TOUCH_REF_H), TOUCH_SCALE_MIN, TOUCH_SCALE_MAX);
      const stick = TOUCH_STICK_SPAN * u, cluster = TOUCH_CLUSTER_SPAN * u;
      view.padL = safe.offsetLeft + (G.settings?.lefty ? cluster : stick);
      view.padR = view.w - safe.offsetLeft - safe.offsetWidth + (G.settings?.lefty ? stick : cluster);
    } else {
      view.padL = view.padR = Math.min(64, view.w * 0.08);
    }
    hud.resize();
  }

  function tick(dt) {
    if (G.state !== lastState) {
      lastState = G.state;
      root.dataset.state = G.state;
    }
    dialogue.update(dt);
    hud.update(dt, view);
    view.barks = dialogue.barkHeight;
    markers.update(view, G.state === 'playing' && !cinematic);
  }

  /** Keeps typewriter, toasts and banners alive while the game loop is not calling update(). */
  function watchdog() {
    raf = requestAnimationFrame(watchdog);
    const now = performance.now();
    if (now - lastHost < HOST_TIMEOUT) return;
    const dt = Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;
    tick(dt);
  }

  function onKeyDown(e) {
    let handled = menus.handleKey(e);
    if (!handled && dialogue.handleKey(e)) {
      handled = document.activeElement?.closest?.('button') && (e.key === 'Enter' || e.key === ' ') ? 2 : 1;
    }
    if (!handled) return;
    e.stopImmediatePropagation();
    if (handled === 1) e.preventDefault();
  }

  function applySettings() {
    root.classList.toggle('is-lefty', !!G.settings?.lefty);
    hud.refresh();
    measure();
  }

  /** A phone held upright freezes the game behind the rotate hint; turning it back continues where it stopped. */
  function onPortraitChange() {
    const on = portraitQuery.matches;
    menus.showRotateHint(on);
    if (on) G.game?.pause?.({ portrait: true });
    else if (G.game?.portrait) G.game.resume();
  }

  function bindEvents() {
    const on = (name, fn) => offs.push(G.events.on(name, fn));
    on('objective:changed', (p) => ui.setObjective(p?.text, p?.detail, p?.progress));
    on('player:levelup', (p) => hud.levelUp(p?.level));
    on('actor:damaged', (p) => {
      if (!p || p.target !== G.player || !(p.amount > 0)) return;
      const max = G.player?.hpMax || 100;
      hud.hitFlash(Math.min(1, 0.3 + (p.amount / max) * 3));
      if (G.settings?.vibration !== false && !p.blocked) navigator.vibrate?.(25);
    });
    on('halfling:downed', () => { if (G.settings?.vibration !== false) navigator.vibrate?.([60, 40, 60]); });
    on('boss:start', (p) => hud.bossBar(p?.actor ?? null, p?.name, p?.title));
    on('boss:phase', (p) => hud.setBossPhase(p?.phase ?? 0));
    on('boss:end', () => hud.bossBar(null));
    on('settings:changed', applySettings);
    on('input:device', applySettings);
    on('chapter:loaded', () => { hud.reset(); markers.set(null); dialogue.clearBarks(); ui.setObjective(''); });
    on('state:changed', (p) => {
      if (p?.from === 'paused' || p?.to === 'playing') menus.hidePause();
      if (p?.to === 'playing' && portraitQuery.matches) queueMicrotask(onPortraitChange);     // loaded while held upright
    });
  }

  const ui = {
    /** Overlay root element (set by init). */
    root: null,

    /** Build the overlay DOM, subscribe to game events and start listening for keys. Idempotent. */
    init() {
      if (root) return;
      root = rootEl ?? document.getElementById('ui');
      if (!root) {
        root = el('div');
        root.id = 'ui';
        document.body.append(root);
      }
      root.classList.add('gp-ui');
      ui.root = root;
      safe = el('i', 'gp-safe');
      const hudLayer = el('div', 'gp-layer gp-layer--hud', safe);
      const storyLayer = el('div', 'gp-layer gp-layer--story');
      const menuLayer = el('div', 'gp-layer gp-layer--menu');
      layers = [hudLayer, storyLayer, menuLayer];
      root.append(...layers);
      markers = createMarkers(hudLayer);
      hud = createHud(hudLayer, markers, root);
      dialogue = createDialogue(storyLayer, hud.bottomStack, root);
      menus = createMenus(menuLayer, root);

      const ro = new ResizeObserver(measure);
      ro.observe(root);
      offs.push(() => ro.disconnect());
      window.addEventListener('keydown', onKeyDown, true);
      offs.push(() => window.removeEventListener('keydown', onKeyDown, true));
      portraitQuery = matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 900px)');
      portraitQuery.addEventListener('change', onPortraitChange);
      offs.push(() => portraitQuery.removeEventListener('change', onPortraitChange));

      bindEvents();
      measure();
      applySettings();
      if (portraitQuery.matches) menus.showRotateHint(true);
      lastNow = performance.now();
      raf = requestAnimationFrame(watchdog);
    },

    /**
     * Per-frame update from the game loop. The UI clock is max(dt, real frame time) so it keeps running while
     * the simulation is frozen or slowed, and still advances in headless stepping.
     * @param {number} dt
     */
    update(dt) {
      if (!root) return;
      const now = performance.now();
      const real = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      lastHost = now;
      tick(Math.max(dt || 0, real));
    },

    /** Remove listeners and the overlay DOM (tests / hot reload). */
    destroy() {
      if (!root) return;
      cancelAnimationFrame(raf);
      for (const off of offs) off();
      offs.length = 0;
      menus.hideLoading();
      for (const layer of layers) layer.remove();       // other modules (touch controls) keep their own nodes
      layers = [];
      root.classList.remove('gp-ui', 'is-touch', 'is-lefty', 'is-dialogue', 'is-cinematic', 'has-menu', 'has-prompt');
      root = null; ui.root = null;
    },

    // ------------------------------------------------------------ menus
    showTitle: () => menus.showTitle(),
    showClassSelect: (opts) => menus.showClassSelect(opts),
    showLoading: (text, progress01) => menus.showLoading(text, progress01),
    hideLoading: () => menus.hideLoading(),
    showPause: () => menus.showPause(),
    /** Close the pause menu without calling G.game.resume(). */
    hidePause: () => menus.hidePause(),
    showGameOver: (reason) => menus.showGameOver(reason),
    showChapterComplete: (stats) => menus.showChapterComplete(stats),
    showCamp: (nextChapter) => menus.showCamp(nextChapter),
    showCredits: (opts) => menus.showCredits(opts),
    showSettings: () => menus.showSettings(),
    showRotateHint: (on) => menus.showRotateHint(!!on),
    /** True while a menu screen is open. */
    get menuOpen() { return menus?.open ?? false; },

    // ------------------------------------------------------------ HUD
    banner: (title, subtitle) => hud.banner(title, subtitle),
    toast: (text, opts) => hud.toast(text, opts),
    setObjective(text, detail, progress01) {
      objective.text = text ?? '';
      objective.detail = detail ?? '';
      objective.progress = typeof progress01 === 'number' ? progress01 : null;
      hud.setObjective(objective.text, objective.detail, objective.progress ?? undefined);
    },
    /** Last objective passed to setObjective: {text, detail, progress}. */
    objective,
    bossBar: (actor, name, title) => hud.bossBar(actor, name, title),
    progressBar: (label, value01, opts) => hud.progressBar(label, value01, opts),
    /** Control hint card {touch, keys, action?, dur?}; null removes it. */
    hint: (spec) => hud.hint(spec),
    /** End the running hint: with a check mark when the player followed it, at once otherwise. */
    hintDone: (followed) => hud.hintDone(followed),
    get interactPrompt() { return hud?.interactPrompt ?? null; },
    set interactPrompt(text) { hud?.setInteractPrompt(text); },
    damageNumber: (worldPos, amount, opts) => hud.damageNumber(worldPos, amount, opts),
    setMarker: (worldPos, label) => markers.set(worldPos, label),
    /** Level-up flourish (also triggered by the `player:levelup` event). */
    levelUp: (level) => hud.levelUp(level),
    /** Red hit vignette, strength 0..1 (also triggered by `actor:damaged` on the player). */
    hitFlash: (strength) => hud.hitFlash(strength),
    /** Revive progress 0..1 for the Milo alarm; negative = read G.player.reviveProgress instead. */
    setRevive: (progress01) => hud.setRevive(progress01),
    /** Re-read class / input mode / settings (after the profile changed). */
    refresh: () => applySettings(),

    // ------------------------------------------------------------ story presentation
    dialogue: (lines, opts) => dialogue.dialogue(lines, opts),
    bark: (line) => dialogue.bark(line),
    choice: (prompt, options) => dialogue.choice(prompt, options),
    cinematic(on) {
      cinematic = !!on;
      hud.setCinematic(cinematic);
      dialogue.cinematic(cinematic);
    },
    fade: (out, dur) => dialogue.fade(out, dur),
    /** Skip the running box dialogue completely; an open choice resolves with its first option. */
    skipDialogue: () => dialogue.skip(),
    /** True while a dialogue box or choice is on screen. */
    get dialogueActive() { return dialogue?.active ?? false; },
  };
  return ui;
}
