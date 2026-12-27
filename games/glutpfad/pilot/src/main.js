// Grafik-Pilot: one small scene with the real game systems in two looks, "Bisher" (the finished game) and "Realistisch".
// Same place, same moment, same camera; only the look that is shown is updated and drawn. Nothing is saved.
//   URL: ?look=old  start in the old look   ?quality=low|medium|high|ultra  fixed tier   ?touch=1  touch controls
//        ?assets=<dir>  characters from another folder (tests)       ?hooks=1  window.__pilot for the tools
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { isTouchFirst } from '../../src/core/stage.js';
import { createSave } from '../../src/core/save.js';
import { createGame } from '../../src/core/game.js';
import { createInput } from '../../src/core/input.js';
import { createCameraController } from '../../src/core/camera.js';
import { createRenderer } from '../../src/render/renderer.js';
import { createSky } from '../../src/render/sky.js';
import { createWeather } from '../../src/render/weather.js';
import { createFx } from '../../src/render/particles.js';
import { createAudio } from '../../src/audio/audio.js';
import { createUI } from '../../src/ui/ui.js';
import { createTouchControls } from '../../src/ui/touch.js';
import { createCombat } from '../../src/combat/combat.js';
import { createProgression } from '../../src/combat/progression.js';
import { CLASSES } from '../../src/combat/classes.js';
import { ABILITIES } from '../../src/combat/abilities.js';
import { ITEMS, MOD_LABELS, grantItem } from '../../src/combat/items.js';
import { createProjectiles } from '../../src/entities/projectiles.js';
import { registerCreatures } from '../../src/entities/creatures.js';
import { ENEMY_TYPES } from '../../src/entities/enemyTypes.js';
import { BOSSES } from '../../src/entities/bosses.js';
import { createScript } from '../../src/story/script.js';
import { buildCharacter } from '../../src/entities/characters.js';
import { EXTRA_CHAPTERS } from '../../src/story/chapters/index.js';
import PILOT from './chapter.js';
import { countFetches, loadedBytes, onLoadProgress, setFineTextures, setTextureLimit } from './glb.js';
import { feature, isUltra, prepareTier, setPilotTier, TIER_NAMES } from './tier.js';
import { installPost } from './post.js';
import { BODIES, prepareCharacter, dress, bodies, updateBodies, bodyStats } from './realCharacter.js';
import { createCloseup } from './closeup.js';
import { createPanel } from './panel.js';
import { createFinish } from './finish.js';
import { realPortrait } from './portrait.js';

const params = new URLSearchParams(location.search);
const TIERS = ['low', 'medium', 'high'];                  // what "auto" moves between; ultra is only ever chosen by hand
const WAITING = 3, MOST_FOES = 6;
const FPS_WINDOW = 3, FPS_FLOOR = 27, FPS_BAD = 17;       // seconds per average; below this the realistic look steps down
const FPS_FULL = 54, OFFER_AFTER = 7;                     // so many full windows in a row (~20 s) and the page mentions ultra, once
const SCALES = [1, 0.82, 0.68];                           // share of the resolution once the lowest tier is reached
const CALM = { low: 210e3, medium: 240e3, high: 550e3 };  // between 82 % and 100 % of the game's own goals
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const mb = (bytes) => (bytes / 1e6).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Current state of the page. */
const pilot = {
  look: 'old', busy: false, split: false, frozen: false, world: null, realReady: false, missing: [], warm: new Set(),
  quality: { mode: 'auto', tier: 'medium', step: 0 }, fps: 0, closeup: null, panel: null, finish: null, post: null, ready: false,
};

// ───────────────────────────────────────────── boot ─────────────────────────────────────────────

const progress = (text, share, detail = '') => window.__pilotBoot?.(text, share, detail);

async function main() {
  if (window.__glutNoWebGL) return;
  progress('Die Szene wird gebaut …', 0.03);
  const uiRoot = document.getElementById('ui');
  if (params.get('assets')) for (const def of Object.values(BODIES)) def.file = `${params.get('assets')}/${def.file.split('/').pop()}`;
  // Phones and tablets: 1024 pixels are enough for everything but the heroes' skin; the weakest get 1024 there, too.
  if (isTouchFirst() || params.get('quality') === 'low' || (navigator.deviceMemory ?? 8) <= 4) setTextureLimit(1024, (navigator.deviceMemory ?? 8) <= 3 || params.get('quality') === 'low' ? 1024 : 2048);
  countFetches('pilot/assets/world/');
  const wantsReal = params.get('look') !== 'old';
  const early = wantsReal ? fetchReal() : null;             // the big files travel while the scene is being built
  const unwatch = wantsReal ? watchDownload(early) : null;

  // Same construction order as src/main.js. The save works on its own keys and never writes.
  G.save = createSave({ namespace: 'pilot' });
  Object.assign(G.save, { saveProfile: () => false, saveSettings: () => false, flush: () => {}, hasSave: async () => false });
  G.save.init();
  G.settings.seenControls = true;
  G.renderer = createRenderer();
  G.renderer.init(document.getElementById('game'));
  G.sky = createSky(); G.weather = createWeather(); G.fx = createFx();
  G.input = createInput(document.getElementById('game'));
  G.cam = createCameraController();
  G.audio = createAudio(); G.audio.init();
  G.classes = CLASSES; G.abilities = ABILITIES; G.items = ITEMS; G.modLabels = MOD_LABELS; G.enemyTypes = ENEMY_TYPES; G.bosses = BOSSES;
  G.combat = createCombat(); G.projectiles = createProjectiles(); G.progression = createProgression();
  registerCreatures();
  G.script = createScript();
  G.ui = createUI(uiRoot); G.ui.init();
  G.touch = createTouchControls(uiRoot, { abilities: ABILITIES });
  G.game = createGame();
  pilot.post = installPost(G.renderer);
  if (params.get('hooks')) G.renderer.three.debug.checkShaderErrors = true;
  tameGame();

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
    quality: (mode) => run(() => setQualityMode(mode)),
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
    let short = !(await readyTier(pilot.quality.tier)) && pilot.quality.tier === 'ultra';
    if (short) { pilot.quality.tier = pilot.quality.mode = 'high'; await setFineTextures(false); }
    await setLook('real', { fade: false });
    if (pilot.quality.tier === 'ultra' && !(await readyTier('ultra'))) { short = true; await setQualityMode('high'); }          // the world has announced its own files only now
    if (short) setTimeout(refuseUltra, 1500);
  } else pilot.panel.look('old');
  if (pilot.look === 'old') G.renderer.setQuality(params.get('quality') ?? 'auto');
  startMeter();
  pilot.ready = true;
  pilot.panel.ready();
  window.__glutReady?.();
  G.ui.toast(isTouchFirst() ? 'Gegner warten auf der Wiese.' : 'Gegner warten auf der Wiese (WASD, Maus).', { dur: 4.5 });
}

/** Show how much of the realistic graphics has arrived, in MB. @returns {() => void} stop */
function watchDownload(job) {
  let done = false, shown = 0;
  job.finally(() => { done = true; });
  const show = () => {
    if (done || performance.now() - shown < 80) return;
    shown = performance.now();
    const { loaded, total } = loadedBytes();
    progress('Die realistische Grafik wird geladen …', total ? loaded / total : 0, total ? `${mb(loaded)} von ${mb(total)} MB` : `${mb(loaded)} MB`);
  };
  return onLoadProgress(show);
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
    countFrame();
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
  const jobs = Object.keys(BODIES).map((id) => prepareCharacter(id).then((ok) => { if (!ok) pilot.missing.push(id); }));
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
  if (real) applyQuality(); else { setPilotTier('medium'); G.settings.quality = params.get('quality') ?? 'auto'; G.renderer.setQuality(G.settings.quality); }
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
  resetMeter();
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
  } finally { G.game.warming = false; }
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

/** Reflections of the evening sky for metal, eyes and leather, when the world brings no environment of its own. */
function skyEnvironment() {
  if (pilot.env) return pilot.env.texture;
  const s = G.sky.state, scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    uniforms: { uTop: { value: s.skyTop }, uHor: { value: s.skyHorizon }, uGround: { value: s.ambientGround }, uSun: { value: s.sunColor }, uDir: { value: s.sunDir } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uTop, uHor, uGround, uSun, uDir;
      void main() { vec3 d = normalize(vD); float sun = max(dot(d, normalize(uDir)), 0.0);
        vec3 c = mix(uHor * (0.35 + 0.65 * pow(sun, 2.0)), uTop, smoothstep(0.0, 0.5, d.y));
        c = mix(c, uGround * 0.25, smoothstep(0.02, -0.12, d.y));
        gl_FragColor = vec4(c + uSun * (pow(sun, 60.0) * 5.0 + pow(sun, 8.0) * 0.5), 1.0); }` });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), mat));
  const pmrem = new THREE.PMREMGenerator(G.renderer.three);
  pilot.env = pmrem.fromScene(scene, 0.02);
  pmrem.dispose(); mat.dispose();
  return pilot.env.texture;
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
  resetMeter();
  await panel.curtain(false);
}

function endSplit() {
  pilot.split = false; pilot.frozen = false;
  G.input.setEnabled(!pilot.closeup.active);
  pilot.panel.splitPicture(null);
  G.game.lastNow = performance.now();
}

// ───────────────────────────────────────────── quality & numbers ─────────────────────────────────────────────

/** Files and finer pictures a tier wants; the running picture stays as it is meanwhile. @returns {Promise<boolean>} everything there */
async function readyTier(tier) {
  const fine = tier === 'ultra' ? setFineTextures(true).then(() => 0, (err) => { console.warn('[pilot] pictures', err); return 1; }) : 0;
  const failed = await Promise.all([prepareTier(tier), fine]);
  return !(failed[0] + failed[1]);
}
/** Half of ultra would neither look nor run as promised: "hoch" it is, with a word and another try. */
function refuseUltra() {
  pilot.panel.note('Die Dateien für „Ultra“ konnten nicht ganz geladen werden. Es geht mit „hoch“ weiter.', 'Nochmal versuchen', () => run(() => setQualityMode('ultra')));
}

function applyQuality() {
  const { tier, step } = pilot.quality, R = G.renderer;
  setPilotTier(tier);
  G.settings.quality = tier;
  R.setQuality(tier);
  if (tier === 'ultra') G.sky.setQuality('high');          // the game's own shadow, in case the cascades of post.js cannot run
  if (step > 0) { R.scale = SCALES[step]; R.resize(); }
  if (tier === 'ultra') pilot.world?.setQuality?.('high');
  pilot.world?.setQuality?.(tier);
  pilot.finish?.tier();
  pilot.post.tier();
  pilot.panel.quality(pilot.quality.mode, tier);
}

/** A tier by hand. Ultra (and the way back) changes files, shaders and shadows: behind the curtain, with progress before. */
async function setQualityMode(mode) {
  const q = pilot.quality, was = q.tier, to = mode !== 'auto' ? mode : was === 'ultra' ? 'high' : was, { panel } = pilot;
  if (pilot.look !== 'real') { q.mode = mode; q.step = 0; q.tier = to; panel.quality(q.mode, q.tier); resetMeter(); return; }
  if (pilot.split) endSplit();
  const deep = to !== was && (to === 'ultra' || was === 'ultra');
  if (deep) {
    if (to === 'ultra') {
      const before = loadedBytes();
      const off = onLoadProgress(({ loaded, total }) => { const n = loaded - before.loaded, all = total - before.total; if (all > 0) panel.loading(`${mb(n)} von ${mb(all)} MB`, n / all); });
      panel.loading('feinere Bilder …', 0);
      let there = false;
      try { there = await readyTier(to); } finally { off(); panel.loading(null); }
      if (!there) {
        setFineTextures(false).catch((err) => console.warn('[pilot] pictures', err));
        await setQualityMode('high');
        refuseUltra();
        return;
      }
    }
    await panel.curtain(true);
  }
  q.mode = mode; q.step = 0; q.tier = to;
  applyQuality();
  if (deep) {
    await warmShaders();
    if (to !== 'ultra') setFineTextures(false).catch((err) => console.warn('[pilot] pictures', err));
  }
  resetMeter();
  meter.full = 0;
  if (deep) { G.game.lastNow = performance.now(); await sleep(40); await panel.curtain(false); }
}

/** The realistic look is too slow: less of it, and say so. */
function stepDown() {
  meter.offered = true;                                    // this device has shown its limit
  const q = pilot.quality, i = TIERS.indexOf(q.tier);
  if (i > 0) { q.tier = TIERS[i - 1]; pilot.panel.note(`Es ruckelte – die Qualität steht jetzt auf „${TIER_NAMES[q.tier]}“.`); }
  else if (q.step < SCALES.length - 1) { q.step++; pilot.panel.note('Es ruckelte – das Bild wird jetzt etwas gröber gezeichnet.'); }
  else return;
  applyQuality();
  resetMeter();
}

const meter = { from: 0, frames: 0, slow: 0, wait: 0, full: 0, offered: false };
function resetMeter() { meter.from = performance.now(); meter.frames = 0; meter.slow = 0; meter.wait = 2; }
function countFrame() { meter.frames++; }
function startMeter() {
  resetMeter();
  setInterval(() => {
    const now = performance.now(), t = (now - meter.from) / 1000;
    if (document.hidden || G.state === 'paused' || pilot.frozen || G.game.manual) { resetMeter(); pilot.panel.stats(numbers(pilot.frozen ? 'eingefroren' : null)); return; }
    if (meter.wait > 0) { meter.wait--; meter.from = now; meter.frames = 0; pilot.panel.stats(numbers(null)); return; }
    if (t < FPS_WINDOW) { if (t > 1) { pilot.fps = meter.frames / t; pilot.panel.stats(numbers()); } return; }
    pilot.fps = meter.frames / t;
    meter.from = now; meter.frames = 0;
    pilot.panel.stats(numbers());
    if (pilot.look !== 'real') { meter.slow = 0; return; }
    if (isUltra()) { adviseUltra(); return; }
    offerUltra();
    if (pilot.quality.mode !== 'auto') { meter.slow = 0; return; }
    meter.slow = pilot.fps < FPS_FLOOR ? meter.slow + 1 : 0;
    if (meter.slow >= 2 || (meter.slow && pilot.fps < FPS_BAD)) stepDown();
  }, 1000);
}

/** The picture stayed fluent for a while on "mittel" or "hoch": say once that there is more. */
function offerUltra() {
  if (meter.offered || pilot.busy || pilot.closeup.active || !pilot.post.canUltra) return;
  meter.full = pilot.fps >= FPS_FULL && TIERS.indexOf(pilot.quality.tier) > 0 && !pilot.quality.step ? meter.full + 1 : 0;
  if (meter.full < OFFER_AFTER) return;
  meter.offered = true;
  pilot.panel.note('Es läuft flüssig – dein Gerät schafft vielleicht noch mehr: „Ultra“ mit feinerem Licht, weichen Schatten und Dunst.', 'Ultra ausprobieren', () => run(() => setQualityMode('ultra')));
}
/** Ultra was wished for, so nothing is taken away unasked; but the way back is offered. */
function adviseUltra() {
  meter.slow = pilot.fps < FPS_FLOOR ? meter.slow + 1 : 0;
  if (meter.slow < 2 || meter.advised) return;
  meter.advised = true;
  pilot.panel.note(`Mit „Ultra“ sind es hier nur ${Math.round(pilot.fps)} Bilder pro Sekunde. „Hoch“ läuft flüssiger.`, 'Auf „Hoch“ stellen', () => run(() => setQualityMode('high')));
}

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
    setLook: (l) => run(() => (l === 'split' ? showSplit() : setLook(l))), setQuality: (mode) => run(() => setQualityMode(mode)),
    /** Simulate n steps without drawing; run() hands the loop back. */
    async step(dt = 1 / 30, n = 1) { G.game.manual = true; for (let i = 0; i < n; i++) { G.game.frame(dt, false); if (i % 8 === 7) await sleep(0); } },
    /** Draw n pictures; where pictures add up over time (ultra) enough of them for a finished one, unless `settle` says otherwise. */
    draw(n = 1, settle = pilot.look === 'real' ? pilot.post.settle : 0) { for (let i = 0; i < n + settle; i++) { G.renderer.three.shadowMap.needsUpdate = true; G.renderer.render(1 / 30); } return { ...G.renderer.stats }; },
    /** Let the bodies follow without a picture (cloth and feet need it between steps). */
    follow() { G.scene.updateMatrixWorld(); updateBodies(); },
    run() { G.game.manual = false; } };
}

main().catch((err) => { console.error('[pilot] boot', err); window.__glutFail?.(err?.message ?? String(err)); });
