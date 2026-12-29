// The chapters in the realistic look (chapters.js): the real game with its title, choice of hero, story, saves and defeat, played in the new
// world with the new figures. Page: kapitel1.html. What is said and shown around it is in frontdoor.js; who is loaded when in
// cast.js; the light of the way in mood.js; the camera's eye in director.js; the tiers in quality.js.
//   URL: ?hero=elf|dwarf|human   start at once, without title   &at=<poi|checkpoint|x,z>   there   &beat=<n>   at that step of the script   &chapter=2
//        &quality=low|medium|high|ultra|auto   this visit only   &difficulty=story|normal|hard   ?touch=1   ?assets=<dir>   figures from another folder
//        ?hooks=1   window.__pilot for the tools (hooks.js); a body without file is played by the old figure then, unless &strict=1
import { G } from '../../src/core/ctx.js';
import { QUALITY_MODES, FADE_OUT, FADE_IN } from '../../src/core/config.js';
import { isTouchFirst } from '../../src/core/stage.js';
import { buildLevel } from '../../src/world/level.js';
import { warmUp } from '../../src/render/warmup.js';
import { getChapter } from '../../src/story/chapters/index.js';
import * as THREE from '../../src/three.js';
import { SCENES as CH01 } from './shots.js';
import { SCENES as CH02 } from './shots2.js';
import { SCENES as CH03 } from './shots3.js';
import { SCENES as CH04 } from './shots4.js';
import { SCENES as CH05 } from './shots5.js';
import { CHAPTERS, chapterInfo, setCurrent } from './chapters.js';
import { createEngine, mb, prepareFiles, skyEnvironment, sleep, watchDownload } from './engine.js';
import { countFetches, loadAsset, loadedBytes, onLoadProgress, setFineTextures } from './glb.js';
import { isUltra, prepareTier } from './tier.js';
import { installPost } from './post.js';
import { BODIES, updateBodies } from './realCharacter.js';
import { richHeroes } from './realMaterials.js';
import { createFinish } from './finish.js';
import { createQuality } from './quality.js';
import { createNotes } from './notes.js';
import { createCast } from './cast.js';
import { createDirector } from './director.js';
import { createMood } from './mood.js';
import { createFrontdoor } from './frontdoor.js';
import { linkFlames } from './flames.js';
import { createPress } from './squeeze.js';
import { createReach } from './reach.js';
import { createEaves } from './eaves.js';
import { installThings } from './things.js';
import { installManners } from './manners.js';
import { U as WORLD } from './worldMaterials.js';
import { remember } from './rewind.js';

const params = new URLSearchParams(location.search);
/** Index of the chapter that is on: tools name it (?chapter=2), players come to it through the title or the end of the one before. */
let CHAPTER = Math.max(0, Math.min(CHAPTERS.length - 1, (Number(params.get('chapter')) || 1) - 1));
setCurrent(CHAPTER);
function enter(index) { CHAPTER = CHAPTERS[index] ? index : 0; return setCurrent(CHAPTER); }
const CALM = { low: 210e3, medium: 240e3, high: 550e3, ultra: 550e3 };     // see wrapView
const noop = () => {};
const boot = (text, share, detail = '') => window.__pilotBoot?.(text, share, detail);

/** Current state of the page. The tools read it as window.__pilot.pilot. */
const page = {
  look: 'real', ready: false, busy: false, split: false, frozen: false, world: null, finish: null, post: null, quality: null, cast: null, director: null, mood: null, notes: null, door: null,
  closeup: { active: false, stop: noop, reveal: noop }, level: null, used: false, held: false, warmed: new Set(), missing: [],
};

// ───────────────────────────────────────────── start ─────────────────────────────────────────────

async function main() {
  if (window.__glutNoWebGL) return;
  if (params.get('hooks')) (await import('./hooks.js')).installHooks({ page, params, chapter: () => CHAPTER, begin, go, run });
  boot(`${chapterInfo().place} wird vorbereitet …`, 0.03);
  prepareFiles({ quality: params.get('quality'), assets: params.get('assets') });
  countFetches('pilot/assets/world/'); countFetches('pilot/assets/ultra/');
  if (!QUALITY_MODES.includes('ultra')) QUALITY_MODES.push('ultra');       // the chapter's settings know the fourth tier, too
  const start = directStart();
  playedBy(start?.hero);
  const early = fetchFirst(start);                                         // the big files travel while the place is being built
  const unwatch = watchDownload(early, (share, detail) => boot(chapterInfo().loading, share * 0.9, detail));
  let first = false;
  createEngine({ namespace: params.get('hooks') ? 'kapitel1.test' : 'kapitel1', tune: () => {
    first = !localStorageHas();
    if (first) G.settings.quality = isTouchFirst() ? 'high' : 'auto';
  } });
  if (params.get('hooks')) { G.renderer.three.debug.checkShaderErrors = true; G.settings.seenControls = true; }
  page.post = installPost(G.renderer);
  page.manners = installManners();
  page.notes = createNotes(document.getElementById('pilot'), { calm: () => !page.busy && page.manners.calm() });
  page.cast = createCast({ failed: castFailed, lenient: lenient() });
  // whoever arrives while somebody plays is made ready long before he is seen
  page.cast.arrived = (id) => { if (G.game.loading || !G.player) return; const figure = page.cast.keep(id); if (figure) return page.post.warm(figure.group, page.press.now).then(() => rehearse([figure])).then(page.press.later).catch((err) => console.warn(`[kapitel1] ${id}: ${err?.message ?? err}`)); };
  page.director = createDirector({ post: () => page.post, onCut: () => page.mood?.cut() });
  page.reach = createReach();
  page.press = createPress({ renderer: () => G.renderer.three, root: () => G.scene, more: [WORLD], on: (params.get('squeeze') ?? (isTouchFirst() ? '1' : '0')) === '1' });      // pictures of phones take a quarter of the memory
  page.mood = createMood({ world: () => page.world });
  page.quality = createQuality({
    owns: false, set: (tier) => setTier(tier), parts: () => page, active: () => !!page.world, note: page.notes.note, loading: page.notes.loading, curtain: page.notes.curtain, run, warm: warmShaders,
    show: (mode) => { if (page.level && !params.get('quality') && G.settings.quality !== mode) { G.settings.quality = mode; G.save.saveSettings(); } page.door?.paintQuality(); }, before: () => {},
    still: () => G.state === 'paused' || G.state === 'menu' || G.state === 'title' || G.game.loading || page.frozen,
    offers: () => !page.busy && !page.notes.waiting && page.manners.calm() && page.post.canUltra && !params.get('quality') && !G.settings.askedUltra,
    changed: () => page.press.later(), stepped: (tier) => { G.settings.autoTier = tier; G.save.saveSettings(); },
  });
  wrapEngine();
  page.playedBy = playedBy;
  page.door = createFrontdoor(page, { run, first, enter });
  chooseFirstTier();
  shell();
  await early.catch(() => {});
  if (page.missing.length) await askAgain();
  unwatch();
  if (page.quality.state.tier === 'ultra' && !(await page.quality.ready('ultra'))) await withoutUltra();
  boot(`${chapterInfo().place} wird aufgebaut …`, 0.92);
  await sleep(20);
  if (start) { G.game.showBackdrop = async () => {}; const flow = G.game.titleFlow; G.game.titleFlow = async () => {}; await G.game.boot(); G.game.titleFlow = flow; delete G.game.showBackdrop; shellBackdrop(); await begin(start); }
  else await G.game.boot();
  page.quality.start();
  page.ready = true;
  window.__glutReady?.();
}

const localStorageHas = () => { try { return !!localStorage.getItem(`glutpfad.settings.v1.${params.get('hooks') ? 'kapitel1.test' : 'kapitel1'}`); } catch { return false; } };

/** ?hero=… starts without title: {hero, at, beat, difficulty} or null. */
function directStart() {
  const hero = params.get('hero');
  if (!hero && !params.get('at') && !params.get('beat')) return null;
  return { hero: ['elf', 'dwarf', 'human'].includes(hero) ? hero : 'human', at: params.get('at'), beat: params.has('beat') ? Number(params.get('beat')) : null, difficulty: params.get('difficulty') ?? (params.get('hooks') ? 'story' : 'normal') };
}

/** Only for tools: the page also runs while files are still being made. */
const lenient = () => !!params.get('hooks') && !params.get('strict');
let worldModule = null;
/** What the first picture needs: the land, Milo and, when the way is already clear, the hero. */
async function fetchFirst(start) {
  page.missing = [];
  const { prepareCharacter } = await import('./realCharacter.js');
  const people = ['halfling', ...(start ? [start.hero] : [])];
  const jobs = people.map((id) => prepareCharacter(id).then((ok) => { if (!ok) page.missing.push(id); }));
  // recorded movements, Veit's hat: small files, but without them the old look would come through
  for (const f of ['motion.json', 'motion.bin', 'things.glb']) jobs.push(loadAsset(`pilot/assets/${f}`).catch((err) => { page.missing.push(f); console.warn(`[kapitel1] ${err?.message ?? err}`); }));
  page.things ??= installThings();
  jobs.push(import('./world.js').then(async (m) => { worldModule = m; try { await m.preloadRealWorld(undefined, { whole: true, chapter: chapterInfo().id }); } catch (err) { if (!lenient()) throw err; console.warn(`[kapitel1] houses or things are missing: ${err?.message ?? err}`); await m.preloadRealWorld(undefined, { whole: false, chapter: chapterInfo().id }); } }).catch((err) => { page.missing.push('world'); console.warn(`[kapitel1] no world: ${err?.message ?? err}`); }));
  await Promise.all(jobs);
}
/** Something did not arrive: without the land there is no chapter, so ask and try again until it is here. */
async function askAgain() {
  while (page.missing.length && !(lenient() && !page.missing.includes('world') && !page.missing.includes('halfling'))) {
    await window.__pilotAgain?.('Die Verbindung ist abgebrochen, ein Teil der Bilder fehlt noch.');
    await fetchFirst(directStart());
  }
}
/** Only this hero's finer figure is fetched for ultra. */
function playedBy(id) { richHeroes(BODIES[id] ? [BODIES[id].file.split('/').pop().replace('.glb', '')] : []); }
/** Files of ultra are missing: the calmer tier it is, with a word and another try as soon as there is a quiet moment. */
async function withoutUltra() { const q = page.quality.state; q.tier = q.mode = 'high'; await setFineTextures(false).catch(noop); page.quality.refuse(); }
function castFailed() { page.notes.note('Einige Figuren konnten noch nicht geladen werden. Prüfe bitte die Verbindung – es wird weiter versucht.'); }

function chooseFirstTier() {
  const mode = params.get('quality') ?? G.settings.quality, q = page.quality.state;
  q.mode = mode;
  q.tier = mode !== 'auto' ? mode : ['low', 'medium', 'high'].includes(G.settings.autoTier) ? G.settings.autoTier : isTouchFirst() ? 'high' : 'high';
  if (q.tier === 'ultra' && !page.post.canUltra) q.tier = 'high';
}

// ───────────────────────────────────────────── the place ─────────────────────────────────────────────

/** Level and realistic world of the chapter. The one that stands is played on: as it is when nothing happened in it yet (the title), else put back in order. */
async function openPlace(chapter, say = noop) {
  if (page.level?.chapter === chapter && (!page.used || page.rewind())) { page.used = false; G.level = page.level; return page.level; }
  closePlace();
  const level = await buildLevel(chapter, { onProgress: (p) => say('Gelände und Wege …', p * 0.5) });
  G.level = level;
  say('Häuser, Bäume und Himmel …', 0.55);
  await sleep(0);
  const o = { quality: page.quality.state.tier, scene: G.scene, renderer: G.renderer };
  page.packing = true;                                      // no frame while it is built: it would hand over every picture in full size at once
  try {
  try { page.world = await worldModule.createRealWorld(level, o); } catch (err) {
    console.warn(`[kapitel1] world with every kind of house failed (${err?.message ?? err}), trying the plain ones`);
    const props = chapter.props.map((p) => (p.type === 'house' ? { ...p, variant: (p.variant ?? 0) % 2 } : p));
    page.world = await worldModule.createRealWorld(Object.create(level, { chapter: { value: { ...chapter, props } } }), o);
  }
  if (page.world.group && !page.world.group.parent) G.scene.add(page.world.group);
  page.level = level; page.used = false; page.rewind = remember(level);
  if (!G.scene.environment) { G.scene.environment = skyEnvironment(); G.scene.environmentIntensity = 0.45; }
  wrapView(level);
  linkFlames(level, page.world);
  page.eaves = createEaves(level);
  await page.press.all(true);                               // before the people come, or both lie there in full size for a moment
  } finally { page.packing = false; }
  page.post.flames = page.world.flames ?? null;
  (page.finish ??= createFinish({ post: page.post })).setActive(true);
  page.post.setActive(true);
  if (isUltraWanted() && !(await page.quality.ready('ultra'))) await withoutUltra();       // now the land, too, can say what it needs
  page.quality.apply();
  page.mood.place(chapter, level);
  say('Licht und Schatten …', 0.7);
  await sleep(0);
  return level;
}

const isUltraWanted = () => page.quality.state.tier === 'ultra';
function closePlace() {
  if (!page.level) return;
  page.finish?.setActive(false);
  page.reach.off(); page.eaves?.off(); page.world?.dispose(); page.world = null;
  page.level.dispose(); page.level = null; page.used = false;
  page.warmed.clear();
}

/** Right before every picture: bodies follow their figures, and only the new world chooses what to draw. */
function wrapView(level) {
  const old = level.prepareView.bind(level);
  let last = performance.now();
  level.prepareView = (camera) => {
    const now = performance.now(), dt = page.stepDt ?? Math.min(0.1, (now - last) / 1000);
    last = now;
    // The old place draws less of itself when many triangles were drawn last (props.js, relieve); ours must not count for that.
    const { stats, quality } = G.renderer, drawn = stats.triangles;
    stats.triangles = CALM[quality] ?? CALM.medium;
    old(camera);
    stats.triangles = drawn;
    const calm = G.state === 'paused' || page.frozen ? 0 : dt, { clock } = page;       // clock: tools only (cpu.mjs), hears the end of every part
    clock?.('game view');
    updateBodies(); clock?.('bodies');
    page.director.update(dt);
    page.mood.update(calm, camera);
    page.finish?.update(camera); clock?.('effects');
    page.world?.update?.(calm, camera); clock?.('world');
    page.reach.update(camera, page.world?.group); clock?.('reach');
  };
}

// ───────────────────────────────────────────── the game's shell with other scenery ─────────────────────────────────────────────

let setTier = noop;
/** The renderer and the save keep to what this page decides. */
function wrapEngine() {
  const R = G.renderer, set = R.setQuality.bind(R);
  setTier = set;
  R.setQuality = noop;                                                     // the settings menu speaks to frontdoor.js, not to the renderer
  const render = R.render;
  R.render = (dt) => { if (page.packing || (page.frozen && !page.drawFrozen)) return; render(dt); page.quality.frame(); };
  G.events.on('actor:spawned', ({ actor }) => page.cast.dressActor(actor));
  let lostHidden = false;
  G.events.on('graphics:lost', () => { lostHidden = document.hidden || performance.now() - (page.shownAt ?? -1e9) < 3000; });       // phones take it from pages in the background
  document.addEventListener('visibilitychange', () => { if (!document.hidden) page.shownAt = performance.now(); });
  G.events.on('graphics:restored', () => {
    // Pictures were given away after they had reached the graphics card: only a new start brings them back.
    if (page.quality.state.tier === 'ultra' && !lostHidden) { G.settings.quality = 'high'; G.save.saveSettings(); }       // lost while it was being looked at: most likely too much, the next start is a calmer one
    G.game.noteFound?.(); G.save.flush?.();
    page.frozen = true;
    const say = window.__glutNote, line = 'Die Grafik wurde vom Gerät neu gestartet. Bitte lade die Seite neu – dein Spielstand ist gesichert.';
    window.__glutNote = () => say?.(line, true);                              // the game would take its own notice away a picture later
    window.__glutNote();
  });
}

function shellBackdrop() {
  const game = G.game;
  /** The title is a view of the chapter's own place: Milo with his lantern at the road, the village below the evening sky. */
  game.showBackdrop = async () => {
    const token = ++game.token;
    if (!game.title) {
      if (!page.level) enter(params.get('chapter') ? CHAPTER : page.door.whereNext());           // later on the title keeps the place that stands
      const chapter = getChapter(CHAPTER);
      game.loading = true;
      const level = await openPlace(chapter, (text, share) => boot(text, 0.92 + share * 0.08));
      if (token !== game.token) return;
      G.level = level; G.chapter = null;
      G.weather?.set?.(...chapterInfo().weather);
      page.mood.at('title');
      game.title = page.door.backdrop(level);
      await warmScene('title');
      if (token !== game.token) return;
      game.loading = false;
    }
    G.audio?.setMusic?.('title', { fade: 2 });
    G.audio?.setAmbience?.('forest_night');
    game.setState('title');
    game.updateTitleCamera(0);
    page.post.cut();
  };
}

function shell() {
  const game = G.game;
  shellBackdrop();
  game.updateTitleCamera = (rdt) => page.door.titleCamera(rdt);
  game.titleFlow = () => page.door.titleFlow();
  game.finishChapter = () => page.door.finish();
  game.loadChapter = loadChapter;
  const unload = game.unloadWorld.bind(game);
  game.unloadWorld = () => {
    // the land itself stays: openPlace() decides whether it is still as it was
    const level = G.level;
    if (level) level.dispose = noop;
    page.cast.clear();
    page.post.focus = null;
    unload();
    for (let i = 0; i < 20 && document.querySelector('#ui .gp-dlg.is-on'); i++) G.ui.skipDialogue?.();       // whoever leaves in the middle of a talk does not find its box over the next beginning
    if (level) delete level.dispose;
  };
  const advance = game.advance.bind(game);
  game.advance = (rdt) => {
    if (page.frozen) { G.input.update(rdt); G.input.endFrame(); return; }
    if (G.chapter && !game.loading) {
      page.cast.update(); page.manners.update(); if (G.state === 'playing' && !G.combat.inCombat) page.press.one();
      hold(!!page.cast.waiting && (G.state === 'playing' || G.state === 'cutscene'));
      if (page.held) { G.input.update(rdt); G.input.endFrame(); G.ui.update(rdt); G.audio.update(rdt); return; }
    }
    advance(rdt);
  };
}
/** Somebody who should be here now is still on the way: the world waits, and says so. */
function hold(on) {
  if (on === page.held) return;
  page.held = on;
  if (!on) { page.off?.(); page.notes.loading(null); return; }
  const from = loadedBytes().loaded, show = ({ loaded, total }) => page.notes.loading(`die nächsten Figuren … ${mb(loaded - from)} MB`, total ? loaded / total : 0);
  show(loadedBytes());
  page.off = onLoadProgress(show);
}

/** Like Game.loadChapter, with the realistic place, its people and all their shaders behind the loading screen. */
async function loadChapter(ref, { fromCheckpoint = false } = {}) {
  const game = G.game, chapter = getChapter(ref), profile = G.profile, token = ++game.token, gone = () => token !== game.token;
  if (!chapter) throw new Error(`Kapitel „${ref}“ wurde nicht gefunden.`);
  game.loading = true; game.failing = null; game.ending = false; game.warp = 1; game.warpHold = 0;
  game.setState('menu');
  await G.ui.fade(true, FADE_OUT);
  if (gone()) return;
  G.ui.hidePause?.();
  const label = `${chapter.subtitle} · ${chapter.title}`, say = (text, share) => { if (!gone()) G.ui.showLoading(text || label, share); };
  say(label, 0);
  await sleep(30);
  if (fromCheckpoint && G.chapter === chapter) game.noteFound();
  game.unloadWorld();
  enter(Math.max(0, CHAPTERS.findIndex((c) => c.id === chapter.id)));
  page.cast.free(profile.classId, fromCheckpoint ? profile.checkpoint?.beat ?? 0 : 0); playedBy(profile.classId);
  game.chapterRef = ref; game.chapterIndex = CHAPTER; profile.chapterIndex = CHAPTER;
  const resume = fromCheckpoint && profile.checkpoint ? profile.checkpoint : null;
  if (resume) { game.setFlags(resume.flags); profile.potions = Math.max(profile.potions ?? 0, resume.potions ?? 0); }
  else profile.checkpoint = { id: null, beat: 0, flags: { ...profile.flags }, potions: profile.potions ?? 0, found: [], granted: [] };
  G.flags = profile.flags;

  // people first: they come over the network while the land is built
  const beat = resume?.beat ?? 0, first = ['halfling', profile.classId, ...page.cast.at(beat)];
  const people = bringPeople(first, say, gone);
  const level = await openPlace(chapter, (text, share) => { if (!page.fetching) say(text, 0.1 + share * 0.6); });
  if (gone()) return;
  if (!(await people) || gone()) return;
  page.used = true;
  G.level = level; G.chapter = chapter; G.nextChapter = null;
  page.mood.at('start', 0);
  G.renderer.applyEnv(chapter.env, 0);
  G.weather.set(chapter.env.weather, chapter.env.weatherIntensity);
  game.spawnParty();
  G.events.emit('chapter:loaded', { chapter });
  G.script.start(chapter, { fromCheckpoint: !!resume });
  for (const id of resume?.found ?? []) {
    const obj = level.getObject(id), key = { chest: 'open', lorestone: 'read' }[obj?.type];
    if (key) obj.setState({ [key]: true }, { instant: true });
  }
  G.cam.setTarget(G.player);
  G.cam.snapBehind();
  if (!resume || !game.run || game.run.chapter !== chapter.id) game.run = { chapter: chapter.id, time: 0, kills: 0, xp: 0, goldStart: profile.gold ?? 0, items: [], deaths: 0 };
  G.save.saveProfile();
  game.saveT = 0;
  G.cam.update(0);
  page.packing = true;
  try { await page.press.all(true); } finally { page.packing = false; }                 // each picture of theirs is packed before the next one is handed over
  if (gone()) return;
  game.warming = true;
  try {
    const warm = await warmUp(chapter, { step: async (share) => { hideModels(); say('Gestalten erwachen …', 0.75 + share * 0.15); await sleep(0); return !gone(); } });
    if (gone()) { warm.dispose(); return; }
    game.warm = warm;
    say('Gestalten erwachen …', 0.92);
    await warmScene('play');
  } catch (err) { game.report(err); } finally { if (!gone()) game.warming = false; }
  if (gone()) return;
  page.cast.plan(beat);
  say(label, 1);
  page.post.cut();
  if (!game.manual) G.renderer.render(0);
  await sleep(30);
  if (gone()) return;
  G.ui.hideLoading();
  game.loading = false;
  game.lastNow = performance.now();
  game.setState('playing');
  G.events.emit('chapter:start', { chapter });
  if (!G.script.replayFadedOut) G.ui.fade(false, FADE_IN).catch(noop);
}

/** The game prepares the old figures of the chapter: their shapes are what moves the new ones, their looks are not needed. */
function hideModels() { G.scene.getObjectByName('warmup')?.traverse((o) => { if (o.isMesh && o.isSkinnedMesh) o.layers.mask = 0; }); }

/** Bodies that must be here before the curtain rises. A failure is told in German and tried again. */
async function bringPeople(ids, say, gone) {
  for (;;) {
    page.fetching = true;
    const before = loadedBytes(), off = onLoadProgress(({ loaded, total }) => { const n = loaded - before.loaded, all = total - before.total; if (all > 0 && page.fetching) say(`Figuren laden … ${mb(n)} von ${mb(all)} MB`, 0.1 + 0.6 * n / all); });
    const missing = await page.cast.now(ids);
    off(); page.fetching = false;
    if (!missing.length) return true;
    if (gone()) return false;
    G.ui.hideLoading();
    await page.door.retry('Die Figuren konnten nicht geladen werden. Bitte prüfe die Verbindung.');
    if (gone()) return false;
    say('Noch ein Versuch …', 0.1);
  }
}

// ───────────────────────────────────────────── shaders ─────────────────────────────────────────────

/** Everything drawn once behind the curtain. */
async function warmShaders() {
  const R = G.renderer, { cam } = G, was = G.game.warming;
  G.game.warming = true;
  try {
    await R.warmUp();
    if (!isUltra()) return;
    const mode = cam.mode, { focus } = page.post;
    for (const i of [0, 1]) { R.three.shadowMap.needsUpdate = true; R.render(0); if (i) await R.warmUp(); }
    const who = G.player ?? G.halfling;
    if (who) { cam.mode = 'cinematic'; page.post.focus = { subject: who, dist: 2, deep: 0.2, open: 1, near: true }; R.render(0); R.render(0); }
    cam.mode = mode; page.post.focus = focus;
  } finally { await page.press.all(); G.game.warming = was; page.post.cut(); }
}
/** Hidden figures are drawn deep below the ground: their shapes reach the graphics card and every shader of theirs (shadows, too) is linked. @returns {() => void} hide them again */
function below(figures) {
  const kept = [];
  for (const { group } of figures) { group.visible = true; group.position.copy(G.player.pos).setY(G.player.pos.y - 25); group.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; kept.push(o); } }); }
  G.scene.updateMatrixWorld(true);
  return () => { for (const { group } of figures) group.visible = false; for (const o of kept) o.frustumCulled = true; };
}
/** The same while somebody plays, for a few pictures. */
async function rehearse(figures) {
  const list = figures.filter((f) => f.group.parent);
  if (!list.length || !G.player) return;
  // one part per picture, so that no picture has to wait long
  const done = below(list), parts = [];
  for (const { group } of list) group.traverse((o) => { if (o.isMesh && o.layers.mask) { parts.push([o, o.layers.mask]); o.layers.mask = 0; } });
  try { for (const [o, mask] of parts) { o.layers.mask = mask; await sleep(50); } await sleep(400); } finally { for (const [o, mask] of parts) o.layers.mask = mask; done(); }
}
/** The first scenes look from far off over the valley: what stands there reaches the graphics card behind the curtain, not in the first picture of the scene. */
function firstViews() {
  const { camera } = G, from = camera.position.clone(), turn = camera.quaternion.clone(), at = ([x, y, z]) => new THREE.Vector3(x, G.level.heightAt(x, z) + y, z);
  const scenes = [CH01, CH02, CH03, CH04, CH05][CHAPTER] ?? {};
  for (const shot of chapterInfo().films.flatMap((n) => [scenes[n]?.shots?.[0] ?? []].flat()).filter((s) => s.from)) {
    camera.position.copy(at(shot.from)); camera.lookAt(at(shot.look)); camera.updateMatrixWorld();
    G.renderer.three.shadowMap.needsUpdate = true; G.renderer.render(0);
  }
  camera.position.copy(from); camera.quaternion.copy(turn); camera.updateMatrixWorld(); page.post.cut();
}
async function warmScene(kind) {
  if (page.finish) await Promise.race([page.finish.ready, sleep(8000)]);          // first: whatever hangs in the scene now gets its shaders behind the curtain, the effects of the chapter, too
  const extras = kind === 'play' ? page.cast.absent(G.script?.beatIndex ?? 0).map((id) => page.cast.keep(id)).filter(Boolean) : [];
  if (isUltra() && await Promise.race([prepareTier('ultra'), sleep(20000).then(() => 0)])) { await withoutUltra(); page.quality.apply(); }                                  // the finer hero and chief are here before the curtain rises, not a moment later
  const hat = kind === 'play' && chapterInfo().hat ? (await Promise.race([page.things, sleep(3000)]))?.sample?.() : null;          // Veit's hat comes in the middle of a scene
  const held = kind === 'play' ? (await import('./speech.js')).handThings() : null;                               // so do the log and the flask in a hand
  if (held) { held.position.copy((G.player ?? G.halfling).group.position).setY((G.player ?? G.halfling).group.position.y + 1.5); G.scene.add(held); }
  if (hat) { hat.position.copy((G.player ?? G.halfling).group.position).setY(hat.position.y + 2.2); G.scene.add(hat); }
  G.scene.updateMatrixWorld(true);
  const done = below(extras);
  page.packing = true;
  try { try { await page.press.all(true); } finally { page.packing = false; } await warmShaders(); if (kind === 'play' && (G.script?.beatIndex ?? 0) < 8) firstViews(); G.renderer.render(0); } finally { done(); hat?.removeFromParent(); held?.removeFromParent(); }
  page.warmed.add(kind);
}

/** One action at a time; a failure is said, not swallowed. */
async function run(job) {
  if (page.busy) return;
  page.busy = true;
  try { await job(); } catch (err) { console.error('[kapitel1]', err); page.notes.note('Das hat nicht geklappt. Bitte lade die Seite neu.'); page.notes.curtain(false); } finally { page.busy = false; }
}

// ───────────────────────────────────────────── direct start and tools ─────────────────────────────────────────────

/** Index of the beat with checkpoint `id`, or -1. */
const checkpointBeat = (id) => getChapter(CHAPTER).script.findIndex((b) => b.do === 'checkpoint' && b.id === id);

/** The step of the script that is on when somebody stands at a place for the first time. */
const beatNear = (at) => { const PLACE_BEAT = chapterInfo().places; if (at in PLACE_BEAT) return PLACE_BEAT[at]; const m = /^(-?[\d.]+),(-?[\d.]+)$/.exec(at); if (!m) return null; let best = 9; for (const [id, p] of Object.entries(getChapter(CHAPTER).pois)) if (id in PLACE_BEAT && Math.hypot(p[0] - m[1], p[1] - m[2]) < 60) best = Math.max(best, PLACE_BEAT[id]); return best; };

/** Start a fresh journey at a step of the script, a checkpoint, or simply stand somewhere. */
async function begin({ hero, at = null, beat = null, difficulty = 'normal' }) {
  const point = at ? checkpointBeat(at) : -1;
  const n = beat ?? (point >= 0 ? point : at ? beatNear(at) : null);
  if (n === null && !CHAPTER) { await G.game.newGame(hero, difficulty, CHAPTER); if (at) go(at); return; }
  const load = G.game.loadChapter;
  G.game.loadChapter = async () => {};
  await G.game.newGame(hero, difficulty, CHAPTER);
  G.game.loadChapter = load;
  if (n > 0) G.profile.checkpoint = { id: null, beat: n, flags: { ...G.profile.flags }, potions: 3, found: [], granted: [] };
  await G.game.loadChapter(CHAPTER, { fromCheckpoint: n > 0 });
  if (at && point < 0) go(at);
}
/** Party to a poi or "x,z". The scene that runs there is ended first, or it would hold the camera. */
function go(at, yaw) {
  for (let i = 0; i < 20 && G.script.skip(); i++) { /* one after the other */ }
  const p = /^-?[\d.]+,-?[\d.]+$/.test(at) ? { x: +at.split(',')[0], z: +at.split(',')[1] } : G.level.pos(at);
  G.cam.endCinematic(); G.ui.cinematic?.(false);
  G.game.teleportParty(p.x, p.z, yaw);
  for (const a of [G.player, G.halfling]) { a.pos.y = G.level.heightAt(a.pos.x, a.pos.z); }
  page.post.cut(); page.mood.cut();
}

main().catch((err) => { console.error('[kapitel1] boot', err); window.__glutFail?.(/this is not the file|HTTP|Failed to fetch|damaged|decoded/i.test(err?.message ?? '') ? 'Ein Teil der Bilder ist nicht richtig angekommen. Bitte prüfe die Verbindung und lade die Seite neu.' : 'Beim Aufbau der Welt ist etwas schiefgegangen. Bitte lade die Seite neu.'); });
