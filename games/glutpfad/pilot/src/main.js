// Grafik-Pilot: one small scene with the real game systems in two looks, "Bisher" (the finished game) and "Realistisch".
// Same place, same moment, same camera; only the look that is shown is updated and drawn. Nothing is saved.
//   URL: ?look=old  start in the old look   ?quality=low|medium|high|ultra  fixed tier   ?touch=1  touch controls
//        ?assets=<dir>  characters from another folder (tests)       ?hooks=1  window.__pilot for the tools
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { isTouchFirst } from '../../src/core/stage.js';
import { CLASSES } from '../../src/combat/classes.js';
import { grantItem } from '../../src/combat/items.js';
import { buildCharacter } from '../../src/entities/characters.js';
import { EXTRA_CHAPTERS } from '../../src/story/chapters/index.js';
import PILOT from './chapter.js';
import { createEngine, mb, prepareFiles, skyEnvironment, sleep, watchDownload } from './engine.js';
import { createQuality } from './quality.js';
import { createPress } from './squeeze.js';
import { U as WORLD } from './worldMaterials.js';
import { countFetches, loadedBytes, onLoadProgress, setFineTextures } from './glb.js';
import { isUltra, setPilotTier, TIER_NAMES } from './tier.js';
import { installPost } from './post.js';
import { prepareCharacter, dress, bodies, updateBodies, bodyStats } from './realCharacter.js';
import { createCloseup } from './closeup.js';
import { createPanel } from './panel.js';
import { createFinish } from './finish.js';
import { realPortrait } from './portrait.js';

const params = new URLSearchParams(location.search);
const WAITING = 3, MOST_FOES = 6, PEOPLE = ['human', 'halfling', 'wicht'];
const CALM = { low: 210e3, medium: 240e3, high: 550e3 };  // between 82 % and 100 % of the game's own goals

let tiers = null;                                         // quality.js: which tier runs
/** Current state of the page. */
const pilot = {
  look: 'old', busy: false, split: false, frozen: false, world: null, realReady: false, missing: [], warm: new Set(),
  quality: null, get fps() { return pilot.quality.fps; }, closeup: null, panel: null, finish: null, post: null, ready: false,
};

// ───────────────────────────────────────────── boot ─────────────────────────────────────────────

const progress = (text, share, detail = '') => window.__pilotBoot?.(text, share, detail);

async function main() {
  if (window.__glutNoWebGL) return;
  progress('Die Szene wird gebaut …', 0.03);
  prepareFiles({ quality: params.get('quality'), assets: params.get('assets') });
  countFetches('pilot/assets/world/'); countFetches('pilot/assets/ultra/');
  const wantsReal = params.get('look') !== 'old';
  const early = wantsReal ? fetchReal() : null;             // the big files travel while the scene is being built
  const unwatch = wantsReal ? watchDownload(early, (share, detail) => progress('Die realistische Grafik wird geladen …', share, detail)) : null;

  // The save works on its own keys and never writes.
  createEngine({ namespace: 'pilot', onSave: () => Object.assign(G.save, { saveProfile: () => false, saveSettings: () => false, flush: () => {}, hasSave: async () => false }) });
  G.settings.seenControls = true;
  pilot.post = installPost(G.renderer);
  pilot.press = createPress({ renderer: () => G.renderer.three, root: () => G.scene, more: [WORLD], on: (params.get('squeeze') ?? (isTouchFirst() ? '1' : '0')) === '1' });
  if (params.get('hooks')) G.renderer.three.debug.checkShaderErrors = true;
  tameGame();
  tiers = createQuality({
    parts: () => pilot, active: () => pilot.look === 'real', run, warm: warmShaders, changed: () => pilot.press.all(),
    note: (...a) => pilot.panel.note(...a), loading: (...a) => pilot.panel.loading(...a), curtain: (on) => pilot.panel.curtain(on), show: (mode, tier) => pilot.panel.quality(mode, tier),
    still: () => (pilot.frozen ? 'eingefroren' : G.state === 'paused'), numbers: (state) => pilot.panel.stats(numbers(state)),
    offers: () => !pilot.busy && !pilot.closeup.active && pilot.post.canUltra, before: () => { if (pilot.split) endSplit(); },
  });
  pilot.quality = tiers.state;

  pilot.quality.tier = params.get('quality') ?? G.renderer.quality;
  if (params.get('quality')) pilot.quality.mode = pilot.quality.tier;
  pilot.closeup = createCloseup({ onShow: (name) => pilot.panel.closeup(true, name), onEnd: () => pilot.panel.closeup(false), focus: (f) => { pilot.post.focus = f; }, foe: () => nearestFoe() ?? (livingFoes().length < MOST_FOES ? callFoes(1, 'idle')[0] : nearestFoe(Infinity)) });
  pilot.panel = createPanel(document.getElementById('pilot'), {
    look: (look) => run(() => (look === 'split' ? showSplit() : setLook(look))),
    foes: () => { if (!pilot.busy && !pilot.split) { callFoes(3, 'hunt'); } },
    closeup: () => { if (!pilot.busy && !pilot.split) pilot.closeup.start(); },
    next: () => pilot.closeup.next(),
    leave: () => pilot.closeup.stop(),
    zoom: () => pilot.closeup.toggleZoom(),
    drag: (dx, dy) => pilot.closeup.drag(dx, dy),
    quality: (mode) => run(() => tiers.choose(mode)),
  });

  EXTRA_CHAPTERS.push({ warm: ['wicht'], recap: '', triggers: [], npcs: [], ...PILOT, script: [{ do: 'wait', t: 1e9 }] });
  prepareHero();
  await G.game.boot();
  G.ui.fade(false, 0);
  await G.game.loadChapter(PILOT.id);
  if (!G.level) throw new Error('Die Szene konnte nicht gebaut werden.');
  pilot.warm.add('old');
  wrapView();
  G.ui.setObjective('');
  for (let i = 0; i < WAITING; i++) spawnFoe('wiese', i, 'idle');
  G.events.on('actor:spawned', ({ actor }) => { if (pilot.look === 'real') dressActor(actor); });

  if (wantsReal) {
    await early;
    unwatch();
    progress('Die Szene wird eingekleidet …', 1);
    await sleep(30);
    let short = !(await tiers.ready(pilot.quality.tier)) && pilot.quality.tier === 'ultra';
    if (short) { pilot.quality.tier = pilot.quality.mode = 'high'; await setFineTextures(false); }
    await setLook('real', { fade: false });
    if (pilot.quality.tier === 'ultra' && !(await tiers.ready('ultra'))) { short = true; await tiers.choose('high'); }          // the world has announced its own files only now
    if (short) setTimeout(tiers.refuse, 1500);
  } else pilot.panel.look('old');
  if (pilot.look === 'old') G.renderer.setQuality(params.get('quality') ?? 'auto');
  tiers.start();
  pilot.ready = true;
  pilot.panel.ready();
  window.__glutReady?.();
  G.ui.toast(isTouchFirst() ? 'Gegner warten auf der Wiese.' : 'Gegner warten auf der Wiese (WASD, Maus).', { dur: 4.5 });
}

/** The shell of the game without title, story, saving and defeat. */
function tameGame() {
  const game = G.game;
  game.showBackdrop = async () => {};
  game.titleFlow = async () => {};
  game.completeChapter = () => {};
  game.toTitle = async () => { G.ui.hidePause(); game.resume(); };
  game.retry = async () => { G.ui.hidePause(); if (G.state === 'paused') game.resume(); G.game.teleportParty(G.level.pois.start.x, G.level.pois.start.z); };
  game.failChapter = (reason) => (reason === 'milo' ? G.halfling?.revive() : reviveHero());
  const advance = game.advance.bind(game);
  game.advance = (rdt) => {
    if (pilot.frozen) { G.input.update(rdt); G.input.endFrame(); return; }
    if (pilot.closeup?.active) { pilot.closeup.frame(rdt); return; }
    advance(rdt);
    protect();
  };
  const render = G.renderer.render;
  G.renderer.render = (dt) => {
    if (pilot.frozen && !pilot.drawFrozen) return;
    render(dt);
    tiers.frame();
  };
  G.events.on('graphics:restored', () => {
    if (params.get('quality') === 'ultra') {               // most likely too much for this device: the next start is a calmer one
      params.set('quality', 'high');
      try { history.replaceState(null, '', `?${params}`); } catch { /* an embedded page may not change its address */ }
    }
    window.__glutNote?.('Die Grafik wurde vom Gerät neu gestartet. Bitte lade die Seite neu.', true);
  });
}

function prepareHero() {
  G.save.clear();
  const p = G.profile;
  p.classId = 'human'; p.difficulty = 'story'; p.level = 5; p.potions = 5;
  for (const id of [CLASSES.human.weapon, CLASSES.human.armor]) if (id) grantItem(id, { silent: true });
  G.ui.refresh();
}

/** Nobody loses here: Kael gets up on the spot, Milo after a few seconds (or with Kael's help). */
function protect() {
  const hero = G.player, milo = G.halfling;
  if (hero) { hero.deathless = true; if (hero.hp <= 1.5) reviveHero(); }
  if (milo?.downed && milo.downedMax - milo.downedTimer > 5) milo.revive();
  if (G.profile.potions < 2) G.profile.potions = 5;
}
function reviveHero() {
  const hero = G.player;
  if (!hero) return;
  hero.hp = hero.hpMax; hero.stamina = hero.staminaMax;
  hero.setIFrames?.(2);
  G.fx?.burst?.('ember', hero.pos, { count: 24 });
  G.ui?.toast?.('Kael rafft sich wieder auf.', { dur: 3 });
}

// ───────────────────────────────────────────── foes ─────────────────────────────────────────────

const livingFoes = () => G.enemies.filter((e) => e.alive);
function nearestFoe(within = 60) {
  const p = G.player.pos;
  return livingFoes().sort((a, b) => a.distanceTo(p) - b.distanceTo(p)).find((e) => e.distanceTo(p) < within) ?? null;
}
function spawnFoe(at, i, aggro) {
  const c = typeof at === 'string' ? G.level.pos(at) : at, a = i * 2.4 + 0.5;
  const spot = G.level.nearestWalkable(c.x + Math.sin(a) * 3.2, c.z + Math.cos(a) * 3.2, 8) ?? c;
  return G.game.spawnEnemy('wicht', spot.x, spot.z, { aggro, yaw: Math.atan2(G.player.pos.x - spot.x, G.player.pos.z - spot.z) });
}
/** New Fahlwichte ahead of the camera, far enough away to see them come. */
function callFoes(n, aggro) {
  const room = MOST_FOES - livingFoes().length, made = [];
  if (room <= 0) { G.ui.toast('Es sind schon genug Fahlwichte da.', { dur: 3 }); return made; }
  const p = G.player.pos, yaw = G.cam.yaw, far = aggro === 'idle' ? 4 : 11;
  const c = G.level.nearestWalkable(p.x + Math.sin(yaw) * far, p.z + Math.cos(yaw) * far, 12) ?? p;
  for (let i = 0; i < Math.min(n, room); i++) { const e = spawnFoe(c, i, aggro); if (e) made.push(e); }
  if (aggro === 'hunt') G.audio?.playSfx?.('wicht_screech', { pos: c });
  return made;
}

// ───────────────────────────────────────────── looks ─────────────────────────────────────────────

let worldModule = null;
/** Bring the files of the realistic look (characters and the module of the world with what it asks for). */
async function fetchReal() {
  pilot.missing = [];
  const jobs = PEOPLE.map((id) => prepareCharacter(id).then((ok) => { if (!ok) pilot.missing.push(id); }));
  jobs.push(import('./world.js').then(async (m) => { worldModule = m; await m.preloadRealWorld(); })
    .catch((err) => { pilot.missing.push('world'); console.warn(`[pilot] no realistic world: ${err?.message ?? err}`); }));
  await Promise.all(jobs);
}

/** Half a new look under the old name would spoil the comparison: say what happened and offer another try. */
function refuseReal() {
  pilot.panel.look('old');
  pilot.panel.note('Ein Teil der realistischen Grafik konnte nicht geladen werden. Bitte noch einmal versuchen.', 'Nochmal laden', () => run(() => setLook('real')));
}

/** Everything a look may change in the scene besides its own objects, taken before and after the new world was made. */
function sceneState() {
  const shown = new Map();
  for (const root of [G.level.root, G.sky.root]) root.traverse((o) => shown.set(o, o.visible));
  return { shown, environment: G.scene.environment, background: G.scene.background, intensity: G.scene.environmentIntensity };
}
function restoreState(state) {
  G.scene.environment = state.environment; G.scene.background = state.background; G.scene.environmentIntensity = state.intensity;
  for (const [o, v] of state.shown) o.visible = v;
}

async function buildWorld() {
  if (pilot.world || !worldModule?.createRealWorld) return;
  pilot.oldState = sceneState();
  try {
    pilot.world = await worldModule.createRealWorld(G.level, { quality: pilot.quality.tier, scene: G.scene, renderer: G.renderer });
    if (pilot.world.group && !pilot.world.group.parent) G.scene.add(pilot.world.group);
  } catch (err) {
    console.error('[pilot] the realistic world failed, the old one stays', err);
    pilot.world = null; pilot.missing.push('world');
  }
  pilot.realState = sceneState();
}

function dressActor(actor) {
  if (!actor?.visual?.rig) return;
  dress(actor.visual)?.setActive(true);
}

function applyLook(look) {
  const real = look === 'real';
  pilot.look = look;
  pilot.closeup.reveal();
  if (pilot.world) {
    if (pilot.world.setActive) pilot.world.setActive(real);
    else { restoreState(real ? pilot.realState : pilot.oldState); pilot.world.group.visible = real; }
  }
  if (real && !G.scene.environment) { G.scene.environment = skyEnvironment(); G.scene.environmentIntensity = 0.45; pilot.ownEnv = true; }
  else if (!real && pilot.ownEnv) { G.scene.environment = null; G.scene.environmentIntensity = 1; pilot.ownEnv = false; }
  if (real) { for (const a of G.actors) dressActor(a); pilot.spare?.real?.setActive(true); }
  else for (const b of bodies) b.setActive(false);
  (pilot.finish ??= createFinish({ post: pilot.post })).setActive(real);
  pilot.post.setActive(real);
  if (real) tiers.apply(); else { setPilotTier('medium'); G.settings.quality = params.get('quality') ?? 'auto'; G.renderer.setQuality(G.settings.quality); }
  G.renderer.stats.triangles = CALM[G.renderer.quality] ?? CALM.medium;      // see wrapView: the last picture was the other look's
  G.renderer.three.shadowMap.needsUpdate = true;
  document.body.dataset.look = look;
}

/** Fade to the other look. The first time, its files are loaded and its shaders are built behind the curtain. */
async function setLook(look, { fade = true } = {}) {
  if (pilot.split) endSplit();
  if (look === pilot.look && pilot.warm.has(look)) { pilot.panel.look(look); return; }
  const { panel } = pilot;
  panel.look(look);
  if (look === 'real' && !pilot.realReady) {
    let job = null;
    if (fade) {
      job = fetchReal();
      let finished = false;
      const settle = job.then(() => { finished = true; });
      const off = onLoadProgress(({ loaded, total }) => { if (!finished) panel.loading(`${mb(loaded)}${total ? ` von ${mb(total)}` : ''} MB`, total ? loaded / total : 0); });
      await settle;                                         // the old look stays playable meanwhile
      off(); panel.loading(null);
    }
    if (pilot.missing.length) { refuseReal(); return; }
    if (fade) await panel.curtain(true);
    await buildWorld();
    if (pilot.missing.length) { refuseReal(); if (fade) await panel.curtain(false); return; }
    pilot.realReady = true;
  } else if (fade) await panel.curtain(true);
  applyLook(look);
  if (!pilot.warm.has(look)) {
    pilot.warm.add(look);
    if (look === 'real') {
      keepShaders(); panel.portrait(realPortrait('halfling'));
      await Promise.race([pilot.finish.ready, sleep(8000)]);        // the effects' pictures, so that nothing has to be uploaded in the first fight
    }
    await warmShaders();
  }
  tiers.reset();
  G.game.lastNow = performance.now();
  if (fade) { await sleep(40); await panel.curtain(false); }
}

/** All shaders of the look behind the curtain. Ultra changes geometries with its first picture, throws a shadow from the fire and has a lens for close-ups: once with all of that, and again. */
async function warmShaders() {
  const R = G.renderer, { cam } = G;
  G.game.warming = true;
  try {
    await R.warmUp();
    if (pilot.look !== 'real' || !isUltra()) return;
    const mode = cam.mode, { focus } = pilot.post, at = G.player.pos, fire = pilot.world?.fire ?? G.level.pos?.('hof'), before = G.camera.position.clone();
    for (const i of [0, 1]) { R.three.shadowMap.needsUpdate = true; R.render(0); if (i) await R.warmUp(); }
    cam.mode = 'closeup'; pilot.post.focus = { subject: G.player, dist: 2, deep: 0.2, open: 1, near: true };
    R.render(0);
    if (fire && at) { G.camera.position.set(fire.x + 4, G.level.heightAt(fire.x + 4, fire.z) + 1.7, fire.z); G.camera.updateMatrixWorld(); pilot.post.focus.near = false; R.render(0); R.render(0); }
    cam.mode = mode; pilot.post.focus = focus; G.camera.position.copy(before); G.camera.updateMatrixWorld();
  } finally { if (pilot.look === 'real') await pilot.press.all(); G.game.warming = false; }
}

/** One hidden Fahlwicht keeps the shaders of its kind alive while none is on the field, so the next one appears without a stutter. */
function keepShaders() {
  if (pilot.spare) return;
  pilot.spare = buildCharacter('wicht');
  pilot.spare.group.visible = false;
  pilot.spare.group.position.copy(G.player.pos);
  G.scene.add(pilot.spare.group);
  dress(pilot.spare)?.setActive(true);
}

/** Right before every picture: bodies follow their figures, only the world that is shown chooses what to draw. */
function wrapView() {
  const level = G.level, old = level.prepareView.bind(level);
  let last = performance.now();
  level.prepareView = (camera) => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // The old place draws less of itself when many triangles were drawn last (props.js, relieve). The new look's own must not count for that,
    // or "Bisher" would come back with half its meadow: a number in its calm band keeps everything as it was.
    const { stats, quality } = G.renderer, drawn = stats.triangles;
    if (pilot.look === 'real') stats.triangles = CALM[quality] ?? CALM.medium;
    old(camera);
    stats.triangles = drawn;
    if (pilot.look !== 'real') return;
    updateBodies();
    pilot.finish?.update(camera);
    pilot.world?.update?.(G.state === 'paused' || pilot.frozen ? 0 : dt, camera);
  };
}

// ───────────────────────────────────────────── split picture ─────────────────────────────────────────────

/** Freeze the moment, draw it once in each look, and lay the old picture over the new one with a line to drag. */
async function showSplit() {
  if (pilot.split) return;
  const { panel } = pilot;
  if (!pilot.realReady) { await setLook('real'); if (!pilot.realReady) return; }
  await panel.curtain(true);
  if (pilot.closeup.active) pilot.closeup.whole();
  pilot.frozen = true;
  G.input.setEnabled(false);
  const shot = (look) => {
    applyLook(look);
    const tier = pilot.quality.tier;
    if (look === 'old') G.renderer.setQuality(tier);        // the same tier on both sides
    pilot.drawFrozen = true;
    for (let i = 0; i < 2 + pilot.post.settle; i++) { G.renderer.three.shadowMap.needsUpdate = true; G.renderer.render(0); }
    pilot.drawFrozen = false;
  };
  pilot.lookBefore = pilot.look;
  shot('old');
  panel.splitPicture(G.renderer.three.domElement);
  shot('real');
  pilot.split = true;
  panel.look('split');
  tiers.reset();
  await panel.curtain(false);
}

function endSplit() {
  pilot.split = false; pilot.frozen = false;
  G.input.setEnabled(!pilot.closeup.active);
  pilot.panel.splitPicture(null);
  G.game.lastNow = performance.now();
}

// ───────────────────────────────────────────── quality & numbers ─────────────────────────────────────────────

function numbers(state) {
  const s = G.renderer.stats, R = G.renderer;
  return { fps: state === undefined ? Math.round(pilot.fps) : null, state, triangles: s.triangles, calls: s.calls, bytes: loadedBytes().loaded,
    gpu: pilot.look === 'real' ? pilot.post.gpuMs : 0,
    tier: TIER_NAMES[R.quality], width: s.width, height: s.height, look: pilot.look, auto: pilot.look === 'old' || pilot.quality.mode === 'auto' };
}

/** One action at a time; a failure is said, not swallowed. */
async function run(job) {
  if (pilot.busy || !pilot.ready) return;
  pilot.busy = true;
  try { await job(); } catch (err) { console.error('[pilot]', err); pilot.panel.note('Das hat nicht geklappt. Bitte lade die Seite neu.'); pilot.panel.curtain(false); } finally { pilot.busy = false; pilot.panel.look(pilot.split ? 'split' : pilot.look); }
}

if (params.get('hooks')) {
  window.__pilot = { G, THREE, pilot, bodies, bodyStats, loadedBytes, callFoes,
    setLook: (l) => run(() => (l === 'split' ? showSplit() : setLook(l))), setQuality: (mode) => run(() => tiers.choose(mode)),
    /** Simulate n steps without drawing; run() hands the loop back. */
    async step(dt = 1 / 30, n = 1) { G.game.manual = true; for (let i = 0; i < n; i++) { G.game.frame(dt, false); if (i % 8 === 7) await sleep(0); } },
    /** Draw n pictures; where pictures add up over time (ultra) enough of them for a finished one, unless `settle` says otherwise. */
    draw(n = 1, settle = pilot.look === 'real' ? pilot.post.settle : 0) { for (let i = 0; i < n + settle; i++) { G.renderer.three.shadowMap.needsUpdate = true; G.renderer.render(1 / 30); } return { ...G.renderer.stats }; },
    /** Let the bodies follow without a picture (cloth and feet need it between steps). */
    follow() { G.scene.updateMatrixWorld(); updateBodies(); },
    run() { G.game.manual = false; } };
}

main().catch((err) => { console.error('[pilot] boot', err); window.__glutFail?.(err?.message ?? String(err)); });
