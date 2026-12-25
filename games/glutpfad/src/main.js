// Entry point: creates every engine system in dependency order, fills the shared context G and boots the game.
import { G } from './core/ctx.js';
import { readUrlOptions } from './core/config.js';
import { createSave } from './core/save.js';
import { createGame } from './core/game.js';
import { createInput } from './core/input.js';
import { createCameraController } from './core/camera.js';
import { createRenderer } from './render/renderer.js';
import { createSky } from './render/sky.js';
import { createWeather } from './render/weather.js';
import { createFx } from './render/particles.js';
import { createAudio } from './audio/audio.js';
import { createUI } from './ui/ui.js';
import { createTouchControls } from './ui/touch.js';
import { createCombat } from './combat/combat.js';
import { createProgression } from './combat/progression.js';
import { CLASSES } from './combat/classes.js';
import { ABILITIES } from './combat/abilities.js';
import { ITEMS, MOD_LABELS } from './combat/items.js';
import { createProjectiles } from './entities/projectiles.js';
import { registerCreatures } from './entities/creatures.js';
import { ENEMY_TYPES } from './entities/enemyTypes.js';
import { BOSSES } from './entities/bosses.js';
import { createScript } from './story/script.js';

async function main() {
  if (window.__glutNoWebGL) return;            // index.html already explains the missing WebGL
  const opts = readUrlOptions();
  const canvas = document.getElementById('game');
  const uiRoot = document.getElementById('ui');

  // Persistence first: the renderer, audio and input read G.settings while they start.
  G.save = createSave({ namespace: opts.debug ? 'debug' : '' });
  G.save.init({ toast: (text) => G.ui?.toast?.(text, { icon: 'checkpoint', dur: 7 }) });
  await G.save.restoreHot();

  // Rendering: renderer → sky → weather → effects (each registers itself in G and shares G.scene).
  G.renderer = createRenderer();
  G.renderer.init(canvas);
  if (opts.quality) G.renderer.setQuality(opts.quality);        // ?quality= overrides the stored setting for this visit
  G.sky = createSky();
  G.weather = createWeather();
  G.fx = createFx();

  G.input = createInput(canvas);
  G.cam = createCameraController();
  G.audio = createAudio();
  G.audio.init();

  // Game data for menus and HUD, then the rule systems.
  G.classes = CLASSES; G.abilities = ABILITIES; G.items = ITEMS; G.modLabels = MOD_LABELS;
  G.enemyTypes = ENEMY_TYPES; G.bosses = BOSSES;
  G.combat = createCombat();
  G.projectiles = createProjectiles();
  G.progression = createProgression();
  registerCreatures();
  G.script = createScript();

  G.ui = createUI(uiRoot);
  G.ui.init();
  G.touch = createTouchControls(uiRoot, { abilities: ABILITIES });

  G.game = createGame();
  let debug = null;
  if (opts.debug) {
    const { installDebug } = await import('./debug/debug.js');
    debug = installDebug(opts);
  }
  await G.game.boot();
  window.__glutReady?.();
  debug?.onBooted();
}

main().catch((err) => {
  console.error('[boot]', err);
  window.__glutFail?.(err?.message ?? String(err));
});
