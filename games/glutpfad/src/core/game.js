// Game shell (G.game): boot and title flow, state machine, main loop, chapter load/unload, party and actor
// bookkeeping, checkpoints, fail/retry and chapter completion. See docs/ARCHITECTURE.md §4.
import * as THREE from '../three.js';
import { G } from './ctx.js';
import { damp, yawOf } from './util.js';
import { isTouchFirst } from './stage.js';
import {
  MAX_DT, MAX_FRAME, STEP_BUDGET, MIN_FRAME_MS, MENU_FRAME_MS, GRAPHICS_WAIT, FAIL_TIME_WARP, FAIL_SLOWMO_TIME, WARP_RECOVERY, AUTOSAVE_INTERVAL, CHECKPOINT_HEAL, CHECKPOINT_POTIONS,
  MILO_OFFSET, FADE_OUT, FADE_IN, TITLE_CHAPTER, TITLE_ORBIT,
} from './config.js';
import { buildLevel } from '../world/level.js';
import { createPickup } from '../world/props.js';
import { warmUp } from '../render/warmup.js';
import { createPlayer } from '../entities/player.js';
import { createHalfling } from '../entities/halfling.js';
import { createEnemy } from '../entities/enemy.js';
import { createBoss } from '../entities/bosses.js';
import { createNpc } from '../entities/npc.js';
import { buildCharacter } from '../entities/characters.js';
import { CLASSES, getSkill } from '../combat/classes.js';
import { ITEMS, canEquip, giveItem, grantItem, MAX_POTIONS } from '../combat/items.js';
import { CHAPTERS, getChapter } from '../story/chapters/index.js';

/** Seconds between two choices of which characters cast a shadow. */
const SHADOW_INTERVAL = 0.4;
const SIM_STATES = { playing: true, cutscene: true };
/** States the pause menu can be opened from; also the states whose time counts as play time. */
const CLOCK_STATES = { playing: true, cutscene: true, dialogue: true };
const LANTERN = { color: 0xffb060, intensity: 15, range: 14, decay: 1.6 };
const SECRET_TYPES = { chest: 'open', lorestone: 'read' };
const noop = () => {};
const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 30));
const breathe = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Create the game shell. All engine systems must already be registered in G (see main.js).
 * @returns {Game}
 */
export function createGame() {
  return new Game();
}

class Game {
  constructor() {
    /** When true the animation-frame loop idles and frames are driven through step() (tests, autoplay). */
    this.manual = false;
    /** Pause automatically when the page loses focus or is hidden. */
    this.autoPause = true;
    /** True while a chapter or the title diorama is being built. */
    this.loading = false;
    /** Story index of the running chapter, or null for chapters outside the story (sandbox). */
    this.chapterIndex = null;
    /** Statistics of the running chapter: {time, kills, xp, gold, items, deaths}. */
    this.run = null;

    this.chapterRef = null;         // what loadChapter was called with (retry)
    this.failing = null;            // {reason, t, shown} while the fail sequence runs
    this.ending = false;            // chapter completion in progress
    this.warp = 1;                  // the shell's own time warp (slow motion), multiplied onto G.timeScale
    this.warpTo = 1; this.warpHold = 0;
    this.resumeTo = 'playing';      // state the pause returns to
    this.title = null;              // {level, milo, light, angle, x, y, z} while the title diorama exists
    this.token = 0;                 // bumped by every flow change; stale async flows compare and stop
    this.raf = 0; this.lastNow = 0; this.saveT = 0;
    this.stepMs = 0;                // smoothed cost of one simulation step (milliseconds)
    this.hadFullscreen = false;     // fullscreen worked in this visit
    this.graphicsT = 0;             // timer of the reload offer after the graphics were lost
    this.warm = null;               // models and effects prepared for the chapter, see render/warmup.js
    this.warming = false;           // shaders are being linked: a picture now would wait for all of them
    this.scratch = [];
    this.focus = new THREE.Vector3();
    this.errors = new Map();
    this.offs = [];
  }

  // ───────────────────────────────────────────── boot & title ─────────────────────────────────────────────

  /** Start the loop, build the title diorama and open the title menu. Resolves once the title is on screen. */
  async boot() {
    this.bind();
    this.lastNow = performance.now();
    const touch = isTouchFirst();
    let drawn = 0;
    const tick = (now) => {
      this.raf = requestAnimationFrame(tick);
      if (this.manual) { this.lastNow = now; return; }
      if (touch && now - this.lastNow < MIN_FRAME_MS && now >= this.lastNow) return;       // 120 Hz: every second frame
      const rdt = Math.min(MAX_FRAME, Math.max(0, (now - this.lastNow) / 1000));
      this.lastNow = now;
      const due = this.warming ? false : !this.covered() || now - drawn >= MENU_FRAME_MS;
      if (due) drawn = now;
      const split = rdt > MAX_DT && this.stepMs < STEP_BUDGET;       // slow picture, cheap world: two steps keep real time
      if (split) this.frame(rdt / 2, false);
      this.frame(split ? rdt / 2 : Math.min(MAX_DT, rdt), due);
    };
    this.raf = requestAnimationFrame(tick);
    await this.showBackdrop();
    this.runFlow(this.titleFlow());
  }

  /** Whether a menu lies over the whole picture, so that a few pictures per second are enough. */
  covered() {
    return G.state === 'paused' || (!this.title && !this.loading && (G.state === 'menu' || G.state === 'chapterEnd'));
  }

  bind() {
    const ev = G.events;
    this.offs.push(
      ev.on('graphics:lost', () => this.onGraphicsLost()),
      ev.on('graphics:restored', () => this.onGraphicsRestored()),
      ev.on('actor:died', (e) => this.onActorDied(e)),
      ev.on('player:xp', (e) => { if (this.run) this.run.xp += e?.amount ?? 0; }),
      ev.on('item:picked', (e) => {
        const id = e?.item?.id ?? e?.item;
        if (this.run && typeof id === 'string' && !this.run.items.includes(id)) this.run.items.push(id);
      }),
    );
    const hidden = () => { this.noteFound(); G.save?.flush?.(); if (this.autoPause && SIM_STATES[G.state]) this.pause(); };
    const onVisibility = () => { if (document.hidden) hidden(); else this.lastNow = performance.now(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', hidden);
    window.addEventListener('pagehide', hidden);
    const firstTap = (e) => {
      window.removeEventListener('click', firstTap, true);
      G.audio?.unlock?.();
      const touch = e.pointerType === 'touch' || G.input?.isTouch || matchMedia('(pointer: coarse)').matches;
      if (touch) this.enterFullscreen();
    };
    const onFullscreen = () => { if (document.fullscreenElement) this.hadFullscreen = true; };
    document.addEventListener('fullscreenchange', onFullscreen);
    window.addEventListener('click', firstTap, true);
    this.offs.push(
      () => document.removeEventListener('visibilitychange', onVisibility),
      () => window.removeEventListener('blur', hidden),
      () => window.removeEventListener('pagehide', hidden),
      () => window.removeEventListener('click', firstTap, true),
      () => document.removeEventListener('fullscreenchange', onFullscreen),
    );
  }

  /** The browser took the graphics away: freeze the world, say so, and offer a reload when they do not come back. */
  onGraphicsLost() {
    this.pause();
    globalThis.__glutNote?.('Die Grafik wird wiederhergestellt …');
    clearTimeout(this.graphicsT);
    this.graphicsT = setTimeout(() => {
      this.noteFound();
      G.save?.flush?.();
      globalThis.__glutNote?.('Die Grafik kommt nicht zurück. Dein Spielstand ist gesichert – bitte lade die Seite neu.', true);
    }, GRAPHICS_WAIT * 1000);
  }

  /** Graphics are back: draw one frame behind the notice, then show the pause menu again. */
  onGraphicsRestored() {
    clearTimeout(this.graphicsT);
    requestAnimationFrame(() => {
      try { G.renderer.render(0); } catch (err) { this.report(err); }
      globalThis.__glutNote?.(null);
    });
  }

  /**
   * Ask for fullscreen and a landscape lock. Must run inside a tap handler; refusals are normal in frames. Where the page
   * stays upright the stage lies turned instead (core/stage.js).
   */
  enterFullscreen() {
    try {
      const root = document.documentElement;
      if (document.fullscreenElement || typeof root.requestFullscreen !== 'function') return;
      Promise.resolve(root.requestFullscreen({ navigationUI: 'hide' }))
        .then(() => screen.orientation?.lock?.('landscape'))
        .catch(noop);
    } catch { /* not allowed here */ }
  }

  /** Go back to fullscreen after it was left by a gesture or an app switch. Needs a tap, does nothing if it never worked. */
  renewFullscreen() {
    if (this.hadFullscreen) this.enterFullscreen();
  }

  /** Switch fullscreen by hand (settings). Leaving it that way is a decision: it is not asked for again. */
  toggleFullscreen(on) {
    if (on) { this.enterFullscreen(); return; }
    this.hadFullscreen = false;
    try { Promise.resolve(document.exitFullscreen?.()).catch(noop); } catch { /* not in fullscreen */ }
  }

  /** Run an async game flow; a failure is reported instead of leaving the game silently stuck. */
  runFlow(promise) {
    Promise.resolve(promise).catch((err) => this.fatal(err));
  }

  fatal(err) {
    console.error('[game]', err);
    this.loading = false;
    G.ui?.hideLoading?.();
    globalThis.__glutFail?.(err?.message ?? String(err));
  }

  /** Build the title diorama (once) and switch to the 'title' state. */
  async showBackdrop() {
    const token = ++this.token;
    if (!this.title) {
      this.loading = true;
      const level = await buildLevel(TITLE_CHAPTER);
      if (token !== this.token) { level.dispose(); return; }
      G.level = level;
      G.chapter = null;
      G.renderer.applyEnv(TITLE_CHAPTER.env, 0);
      G.weather?.set?.(TITLE_CHAPTER.env.weather, TITLE_CHAPTER.env.weatherIntensity);
      const c = level.pos('hill');
      const milo = buildCharacter('halfling');
      milo.group.position.set(c.x, c.y, c.z);
      milo.group.rotation.y = 2.5;
      milo.anim?.play?.('idle');
      const light = new THREE.PointLight(LANTERN.color, LANTERN.intensity, LANTERN.range, LANTERN.decay);
      (milo.sockets?.lantern ?? milo.group).add(light);
      G.scene.add(milo.group);
      this.title = { level, milo, light, angle: 0.7, x: c.x, y: c.y, z: c.z };
      this.loading = false;
    }
    G.audio?.setMusic?.('title', { fade: 2 });
    G.audio?.setAmbience?.('forest_night');
    this.setState('title');
    this.updateTitleCamera(0);
  }

  /** Title menu → continue, or class selection → new game. */
  async titleFlow() {
    const token = this.token;
    for (;;) {
      G.save?.adoptPending?.();
      this.setState('title');
      const res = await G.ui.showTitle();
      if (token !== this.token) return;
      const action = typeof res === 'string' ? res : res?.action;
      if (action === 'continue' || action === 'chapter') {
        this.renewFullscreen();
        if (!G.profile?.classId) G.save?.adoptPending?.();
        if (G.profile?.classId) {
          if (action === 'chapter') await this.playChapter(res.index); else await this.continueGame();
          return;
        }
      }
      const pick = await G.ui.showClassSelect({ allowBack: true });
      if (token !== this.token) return;
      if (pick?.classId) { await this.newGame(pick.classId, pick.difficulty); return; }
    }
  }

  /**
   * Start a fresh journey: new profile with starter gear, then chapter 1.
   * @param {'elf'|'dwarf'|'human'} classId @param {'story'|'normal'|'hard'} [difficulty]
   * @param {number|string} [chapter] story index or chapter id (tests)
   */
  async newGame(classId, difficulty = 'normal', chapter = 0) {
    const cls = CLASSES[classId] ?? CLASSES.human;
    G.save.clear();
    const profile = G.profile;
    profile.classId = cls.id;
    profile.difficulty = difficulty;
    G.save.stampNewGame(profile);
    for (const id of [cls.weapon, cls.armor]) if (id) grantItem(id, { silent: true });
    G.ui?.refresh?.();
    await this.loadChapter(chapter);
  }

  /** Continue the stored journey at its last checkpoint. */
  async continueGame() {
    const profile = G.profile;
    if (!profile?.classId) { this.runFlow(this.titleFlow()); return; }
    this.tidyProfile(profile);
    if (!(await this.returnToCamp())) return;
    await this.loadChapter(this.storyIndex(profile.chapterIndex), { fromCheckpoint: true });
  }

  /** The night camp before chapter `next`. @returns {Promise<boolean>} false when the flow was replaced meanwhile */
  async camp(next) {
    const token = this.token;
    G.nextChapter = next;
    G.audio?.setMusic?.('camp', { fade: 2 });
    G.audio?.setAmbience?.('fire');
    await G.ui.showCamp(next);
    if (token !== this.token) return false;
    G.profile.atCamp = false;
    G.save.saveProfile();
    return true;
  }

  /** The page was closed at the camp (or the summary before it): open it once more. Resolves like camp(). */
  async returnToCamp() {
    const { atCamp, parked, chapterIndex } = G.profile, next = getChapter(chapterIndex);
    return !atCamp || parked || !next ? true : this.camp(next);
  }

  /**
   * Play a finished chapter once more (chapter selection). The place reached in the story is parked and offered
   * again afterwards; choosing that chapter itself goes straight back to it.
   * @param {number} index story index
   */
  async playChapter(index) {
    const profile = G.profile, parked = profile.parked;
    this.tidyProfile(profile);
    if (parked?.chapterIndex === index) { await this.resumeJourney(); return; }
    if (!parked && index === profile.chapterIndex && !profile.flags.finished) { await this.continueGame(); return; }
    if (!parked && !profile.flags.finished) {
      profile.parked = { chapterIndex: profile.chapterIndex, checkpoint: profile.checkpoint, flags: { ...profile.flags } };
    }
    profile.checkpoint = null;
    await this.loadChapter(this.storyIndex(index));
  }

  /** Return from a repeated chapter to the place reached in the story. */
  async resumeJourney() {
    const profile = G.profile, { chapterIndex, checkpoint, flags } = profile.parked;
    if (flags) this.setFlags(flags);                       // what was decided in an unfinished repetition does not count
    profile.parked = null;
    profile.checkpoint = checkpoint;
    profile.chapterIndex = chapterIndex;
    if (!(await this.returnToCamp())) return;
    await this.loadChapter(this.storyIndex(chapterIndex), { fromCheckpoint: true });
  }

  /** Replace the story flags in place (G.flags is the same object). */
  setFlags(flags) {
    const own = G.profile.flags, next = { ...flags };
    for (const key of Object.keys(own)) delete own[key];
    Object.assign(own, next);
  }

  /** `index` as an existing chapter (the last one for saves from a longer story). */
  storyIndex(index) {
    return getChapter(index ?? 0) ? index ?? 0 : Math.max(0, CHAPTERS.length - 1);
  }

  /**
   * Drop items and skills this version of the game does not know. Their skill points are handed back, and nobody
   * travels without weapon and armour.
   */
  tidyProfile(profile) {
    profile.inventory = profile.inventory.filter((id) => ITEMS[id]);
    const cls = CLASSES[profile.classId], usable = (id, slot) => ITEMS[id]?.slot === slot && canEquip(id, cls.id);
    for (const slot of Object.keys(profile.equipment)) {
      const worn = profile.equipment[slot], owned = profile.inventory.find((id) => usable(id, slot));
      if (usable(worn, slot)) continue;
      profile.equipment[slot] = (worn && owned) || null;        // an empty slot may be the player's choice
      if (cls[slot] && !owned) grantItem(cls[slot], { silent: true });
    }
    for (const [id, rank] of Object.entries(profile.skills)) {
      const max = getSkill(profile.classId, id)?.maxRank ?? 0;
      if (rank <= max) continue;
      profile.skillPoints += rank - max;
      if (max) profile.skills[id] = max; else delete profile.skills[id];
    }
  }

  /** Leave the running chapter and return to the title screen. */
  async toTitle() {
    const token = ++this.token;
    this.noteFound();                                      // opened chests stay open when the journey is continued
    this.failing = null; this.ending = false;
    if (G.profile?.classId) G.save.saveProfile();
    this.setState('menu');
    await G.ui.fade(true, FADE_OUT);
    if (token !== this.token) return;
    G.ui.hidePause?.();
    this.unloadWorld();
    await this.showBackdrop();
    G.ui.fade(false, FADE_IN).catch(noop);
    this.runFlow(this.titleFlow());
  }

  // ───────────────────────────────────────────── state ─────────────────────────────────────────────

  /** Switch the game state and announce it (`state:changed {from, to}`). */
  setState(to) {
    const from = G.state;
    if (from === to) return;
    G.state = to;
    G.events.emit('state:changed', { from, to });
  }

  /** Freeze the game (world, cutscene or dialogue) and open the pause menu. */
  pause() {
    if (this.loading || this.failing || this.ending || !CLOCK_STATES[G.state]) return;
    this.resumeTo = G.state;
    this.setState('paused');
    G.ui.showPause();
  }

  /** Close the pause menu and continue. */
  resume() {
    if (G.state !== 'paused') return;
    G.ui.hidePause?.();
    this.renewFullscreen();
    this.setState(this.resumeTo);
    this.lastNow = performance.now();
  }

  // ───────────────────────────────────────────── main loop ─────────────────────────────────────────────

  /**
   * Advance the game by one frame of `rdt` real seconds.
   * @param {number} rdt @param {boolean} [render=true] draw the frame (headless stepping passes false)
   */
  frame(rdt, render = true) {
    const from = performance.now();
    try {
      this.advance(rdt);
    } catch (err) {
      this.report(err);
      G.input?.endFrame?.();
    }
    this.stepMs += (performance.now() - from - this.stepMs) * 0.1;
    if (render) G.renderer.render(rdt);
  }

  /** Advance simulated frames without rendering: step(1/30, 60) simulates two seconds. */
  step(dt = 1 / 30, n = 1) {
    for (let i = 0; i < n; i++) this.frame(Math.min(MAX_DT, dt), false);
  }

  /** Log a frame error once per message so a broken system cannot flood the console. */
  report(err) {
    const key = err?.message ?? String(err);
    const seen = this.errors.get(key) ?? 0;
    this.errors.set(key, seen + 1);
    if (seen === 0) console.error('[game] frame error:', err);
  }

  advance(rdt) {
    const input = G.input;
    G.debug?.beforeFrame?.(rdt);
    input.update(rdt);
    if (input.pressed('pause')) { if (G.state !== 'paused') this.pause(); else this.resume(); }

    const sim = SIM_STATES[G.state] === true && !this.loading;
    const dt = sim ? rdt * G.timeScale * this.updateWarp(rdt) : 0;
    G.dt = dt;

    if (sim) {
      G.time += dt;
      G.script.update(dt);
      if (SIM_STATES[G.state] && !this.loading) this.simulate(dt);
    }

    // World dressing, camera and presentation keep running while the simulation is frozen (dialogue, menus).
    const ambient = G.state === 'paused' ? 0 : sim ? dt : rdt;
    const focus = this.focusPos();
    G.level?.update(ambient);
    G.fx.update(ambient);
    G.sky.update(ambient, focus);
    G.weather.update(ambient, focus);
    G.script.talk?.sheathe();
    if (G.state === 'dialogue') G.script.talk?.update(rdt);
    if (this.title) this.updateTitleCamera(rdt);
    else if (G.player) G.cam.update(rdt);
    this.updateShadows(rdt);
    G.ui.update(rdt);
    G.audio.update(rdt);

    this.keepTime(rdt);
    if (this.failing) this.updateFail(rdt);
    G.debug?.afterFrame?.(rdt);
    input.endFrame();
  }

  /**
   * Slow the world down for a moment; it eases back to normal speed afterwards. Independent of G.timeScale, which
   * combat (hit-stop) and Milo's ember burst drive themselves.
   * @param {number} scale time factor 0..1 @param {number} seconds real seconds to hold it
   */
  slowMotion(scale, seconds) {
    this.warpTo = Math.min(1, Math.max(0.05, scale));
    this.warpHold = Math.max(this.warpHold, seconds);
    this.warp = Math.min(this.warp, this.warpTo);
  }

  updateWarp(rdt) {
    if (this.failing) this.warp = FAIL_TIME_WARP;
    else if (this.warpHold > 0) { this.warpHold -= rdt; this.warp = this.warpTo; }
    else if (this.warp < 1) { this.warp = damp(this.warp, 1, WARP_RECOVERY, rdt); if (this.warp > 0.99) this.warp = 1; }
    return this.warp;
  }

  simulate(dt) {
    const player = G.player, milo = G.halfling;
    if (G.state === 'cutscene') {             // nothing may hurt the party while the camera is away
      player?.setIFrames(0.25);
      milo?.setIFrames(0.25);
    }
    player?.update(dt);
    milo?.update(dt);
    const list = this.scratch;
    list.length = 0;
    for (let i = 0; i < G.actors.length; i++) list.push(G.actors[i]);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a === player || a === milo || a.removed) continue;
      a.update(dt);
    }
    list.length = 0;
    G.projectiles.update(dt);
    G.combat.update(dt);
  }

  /**
   * Skinned characters cost as much in the shadow pass as on screen. Party and bosses always cast a shadow, of the
   * others only the nearest ones; how many depends on the quality tier.
   */
  updateShadows(rdt) {
    if ((this.shadowT = (this.shadowT ?? 0) - rdt) > 0) return;
    this.shadowT = SHADOW_INTERVAL;
    const list = this.scratch, focus = this.focusPos();
    list.length = 0;
    for (const a of G.actors) {
      if (!a.rig?.setShadow) continue;
      if (a.isPlayer || a.isHalfling || a.isBoss) { a.rig.setShadow(true); continue; }
      a.shadowRank = Math.hypot(a.pos.x - focus.x, a.pos.z - focus.z) - (a.shadowOn ? 1.5 : 0);
      list.push(a);
    }
    list.sort((a, b) => a.shadowRank - b.shadowRank);
    const max = G.renderer.tier?.actorShadows ?? 8;
    for (let i = 0; i < list.length; i++) { list[i].shadowOn = i < max; list[i].rig.setShadow(i < max); }
    list.length = 0;
  }

  focusPos() {
    const f = this.focus, t = this.title;
    if (t) f.set(t.x, t.y, t.z);
    else if (G.player) f.copy(G.player.pos);
    return f;
  }

  updateTitleCamera(rdt) {
    const t = this.title, o = TITLE_ORBIT, cam = G.camera;
    if (!t || !cam) return;
    t.angle += o.speed * rdt;
    t.milo.group.rotation.y = t.angle - 0.35;          // he keeps his face to the camera
    t.milo.anim?.update?.(rdt);
    const x = t.x + Math.sin(t.angle) * o.radius, z = t.z + Math.cos(t.angle) * o.radius;
    const ground = t.level.heightAt(x, z);
    const y = Math.max(t.y + o.height + Math.sin(t.angle * 1.7) * o.bob, ground + 0.9);
    cam.position.set(x, y, z);
    // Aim past the lantern so Milo sits left of the menu column instead of behind it.
    const side = o.radius * 0.36;
    cam.lookAt(t.x + Math.cos(t.angle) * side, t.y + o.lookHeight, t.z - Math.sin(t.angle) * side);
    if (cam.fov !== o.fov) { cam.fov = o.fov; cam.updateProjectionMatrix(); }
  }

  keepTime(rdt) {
    const profile = G.profile;
    if (!profile?.classId || !G.chapter || !CLOCK_STATES[G.state] || this.loading) return;
    profile.stats.playTime += rdt;
    if (this.run) this.run.time += rdt;
    this.saveT += rdt;
    if (this.saveT >= AUTOSAVE_INTERVAL && G.state === 'playing' && !G.combat.inCombat) {
      this.saveT = 0;
      this.noteFound();
      G.save.saveProfile();
    }
  }

  // ───────────────────────────────────────────── chapters ─────────────────────────────────────────────

  /**
   * Load a chapter: fade out, loading screen, dispose the old world, build the level, spawn the party, start
   * the script. With `fromCheckpoint` the journey resumes at the profile's checkpoint.
   * @param {number|string} ref story index or chapter id
   * @param {{fromCheckpoint?:boolean}} [opts]
   */
  async loadChapter(ref, { fromCheckpoint = false } = {}) {
    const chapter = getChapter(ref);
    if (!chapter) throw new Error(`Kapitel „${ref}“ wurde nicht gefunden.`);
    const token = ++this.token;
    const profile = G.profile;
    this.loading = true; this.failing = null; this.ending = false; this.warp = 1; this.warpHold = 0;
    this.setState('menu');
    await G.ui.fade(true, FADE_OUT);
    if (token !== this.token) return;
    G.ui.hidePause?.();
    const label = chapter.subtitle ? `${chapter.subtitle} · ${chapter.title}` : chapter.title;
    G.ui.showLoading(label, 0);
    await nextFrame();
    if (fromCheckpoint && G.chapter === chapter) this.noteFound();     // chests opened since the checkpoint stay open
    this.unloadWorld();

    const storyIndex = CHAPTERS.indexOf(chapter);
    this.chapterRef = ref;
    this.chapterIndex = storyIndex >= 0 ? storyIndex : typeof ref === 'number' ? ref : null;
    if (this.chapterIndex !== null) profile.chapterIndex = this.chapterIndex;
    const resume = fromCheckpoint && profile.checkpoint ? profile.checkpoint : null;
    if (resume) {
      this.setFlags(resume.flags);
      profile.potions = Math.max(profile.potions ?? 0, resume.potions ?? 0);
    } else {
      profile.checkpoint = { id: null, beat: 0, flags: { ...profile.flags }, potions: profile.potions ?? 0, found: [], granted: [] };
    }
    G.flags = profile.flags;

    const level = await buildLevel(chapter, { onProgress: (p, text) => G.ui.showLoading(text || label, p * 0.9) });
    if (token !== this.token) { level.dispose(); return; }
    G.level = level;
    G.chapter = chapter;
    G.nextChapter = this.chapterIndex !== null ? getChapter(this.chapterIndex + 1) : null;
    G.renderer.applyEnv(chapter.env ?? { preset: 'dusk' }, 0);
    G.weather.set(chapter.env?.weather ?? 'none', chapter.env?.weatherIntensity ?? 1);
    this.spawnParty();
    G.events.emit('chapter:loaded', { chapter });
    G.script.start(chapter, { fromCheckpoint: !!resume });
    for (const id of resume?.found ?? []) {
      const obj = level.getObject(id), key = SECRET_TYPES[obj?.type];
      if (key) obj.setState({ [key]: true }, { instant: true });
    }
    G.cam.setTarget(G.player);
    G.cam.snapBehind();
    if (!resume || !this.run || this.run.chapter !== chapter.id) {
      this.run = { chapter: chapter.id, time: 0, kills: 0, xp: 0, goldStart: profile.gold ?? 0, items: [], deaths: 0 };
    }
    G.save.saveProfile();
    this.saveT = 0;
    G.cam.update(0);
    this.warming = true;
    try {
      const warm = await warmUp(chapter, { step: async (share) => {
        G.ui.showLoading('Gestalten erwachen …', 0.9 + share * 0.1);
        await breathe();
        return token === this.token;
      } });
      if (token !== this.token) { warm.dispose(); return; }
      this.warm = warm;
    } catch (err) { this.report(err); } finally { if (token === this.token) this.warming = false; }
    if (token !== this.token) return;
    G.ui.showLoading(label, 1);
    if (!this.manual) G.renderer.render(0);
    await nextFrame();
    if (token !== this.token) return;
    G.ui.hideLoading();
    this.loading = false;
    this.lastNow = performance.now();
    this.setState('playing');
    G.events.emit('chapter:start', { chapter });
    if (!G.script.replayFadedOut) G.ui.fade(false, FADE_IN).catch(noop);
    if (!resume && chapter.script?.[0]?.do !== 'title') G.ui.banner(chapter.title, chapter.subtitle);
  }

  /** Reload the running chapter from its last checkpoint. */
  async retry() {
    if (this.chapterRef === null) return;
    await this.loadChapter(this.chapterRef, { fromCheckpoint: true });
  }

  /** Dispose everything that belongs to the loaded world: script, actors, projectiles, effects, level. */
  unloadWorld() {
    G.script.stop();
    const ui = G.ui;
    ui.bossBar?.(null); ui.progressBar?.(null); ui.setMarker?.(null); ui.cinematic?.(false); ui.setObjective?.('');
    ui.interactPrompt = null;
    G.cam.lockOn?.(null);
    G.cam.endCinematic?.();
    G.cam.setTarget(null);
    const actors = G.actors.slice();
    G.actors.length = 0; G.enemies.length = 0; G.npcs.length = 0;
    G.player = null; G.halfling = null;
    for (const actor of actors) {
      actor.removed = true;
      actor.group?.parent?.remove(actor.group);
      try { actor.dispose?.(); } catch (err) { console.warn('[game] actor dispose failed', err); }
    }
    G.projectiles.clear();
    G.combat.reset();
    G.fx.clear?.();
    if (this.title) {
      const t = this.title;
      this.title = null;
      t.light.parent?.remove(t.light);
      t.light.dispose?.();
      t.milo.group.parent?.remove(t.milo.group);
      t.milo.dispose?.();
    }
    this.warm?.dispose();
    this.warm = null; this.warming = false;
    G.level?.dispose();
    G.level = null; G.chapter = null;
    G.timeScale = 1;
  }

  spawnParty() {
    const level = G.level, path = level.pathPoints;
    const start = level.pois.start ?? path[0];
    let ahead = path[path.length - 1], best = Infinity;
    for (let i = 0; i < path.length; i++) {                    // first path point clearly ahead of the start
      const d = Math.hypot(path[i].x - start.x, path[i].z - start.z);
      if (d > 8 && i < best) { best = i; ahead = path[i]; }
    }
    const yaw = yawOf(ahead.x - start.x, ahead.z - start.z);
    const spot = this.groundSpot(start.x, start.z);
    const player = createPlayer(G.profile.classId, { x: spot.x, z: spot.z, yaw });
    G.player = player;
    this.addActor(player);
    const side = this.besideSpot(spot.x, spot.z, yaw);
    const milo = createHalfling(side.x, side.z, { yaw });
    G.halfling = milo;
    this.addActor(milo);
  }

  /** (x,z) itself when walkable, else the nearest walkable spot. */
  groundSpot(x, z) {
    const level = G.level;
    if (!level || level.isWalkable(x, z, 0.4)) return { x, z };
    const near = level.nearestWalkable?.(x, z, 10);
    return near ? { x: near.x, z: near.z } : { x, z };
  }

  /** A walkable spot next to (x,z): ahead on the right first (in view of the follow camera), then around the clock. */
  besideSpot(x, z, yaw) {
    const level = G.level;
    for (let i = 0; i < 8; i++) {
      const a = yaw - Math.PI * 0.3 - i * (Math.PI / 4);
      const cx = x + Math.sin(a) * MILO_OFFSET, cz = z + Math.cos(a) * MILO_OFFSET;
      if (!level || level.isWalkable(cx, cz, 0.4)) return { x: cx, z: cz };
    }
    return { x, z };
  }

  // ───────────────────────────────────────────── actors ─────────────────────────────────────────────

  /** Register an actor: lists, scene graph, `actor:spawned`. @returns the actor */
  addActor(actor) {
    if (!actor || G.actors.includes(actor)) return actor;
    actor.removed = false;
    G.actors.push(actor);
    if (actor.faction === 'enemy') G.enemies.push(actor);
    else if (!actor.isPlayer && !actor.isHalfling) G.npcs.push(actor);
    if (actor.group && actor.group.parent !== G.scene) G.scene.add(actor.group);
    G.events.emit('actor:spawned', { actor });
    return actor;
  }

  /** Remove an actor from the game and release its visuals. */
  removeActor(actor) {
    if (!actor) return;
    for (const list of [G.actors, G.enemies, G.npcs]) {
      const i = list.indexOf(actor);
      if (i >= 0) list.splice(i, 1);
    }
    actor.removed = true;
    actor.group?.parent?.remove(actor.group);
    try { actor.dispose?.(); } catch (err) { console.warn('[game] actor dispose failed', err); }
  }

  /** Create and add an enemy (contract §4). Returns null for an unknown type. */
  spawnEnemy(typeId, x, z, opts) {
    return this.spawn(() => createEnemy(typeId, x, z, opts), x, z, `Gegner „${typeId}“`);
  }

  /** Create and add a boss. */
  spawnBoss(bossId, x, z, opts) {
    return this.spawn(() => createBoss(bossId, x, z, opts), x, z, `Boss „${bossId}“`);
  }

  /** Create and add an NPC; `npcId` is the chapter's npc id. */
  spawnNpc(npcId, x, z, opts) {
    const npc = this.spawn(() => createNpc(npcId, x, z, opts), x, z, `NPC „${npcId}“`);
    if (npc) npc.npcId = npcId;
    return npc;
  }

  spawn(create, x, z, what) {
    if (!G.level) return null;
    let actor = null;
    try { actor = create(); } catch (err) { console.warn(`[game] ${what} konnte nicht erzeugt werden:`, err); return null; }
    if (!G.level.isWalkable(x, z, Math.min(actor.radius ?? 0.4, 1))) {
      const spot = this.groundSpot(x, z);
      actor.teleport?.(spot.x, spot.z);
    }
    return this.addActor(actor);
  }

  /** Drop a glowing pickup; the returned object's `taken` flag flips when the hero collects it. */
  spawnPickup(kind, x, z) {
    return G.level ? createPickup(G.level, kind, x, z) : null;
  }

  /**
   * Hand out a reward without announcing it (the caller shows the toast, see rewardLines in combat/items.js).
   * @param {{xp?:number, gold?:number, potions?:number, item?:string|null}} reward
   * @returns {{item:object|null, itemName:string|null, potions:number, duplicateGold:number}} what was really given: potions
   *   that fitted into the bag, and the gold paid for an item the hero already owned (0 = the item is new)
   */
  grant(reward = {}) {
    const profile = G.profile;
    if (!profile) return { item: null, itemName: null, potions: 0, duplicateGold: 0 };
    if (reward.xp > 0) G.progression.addXp(reward.xp);
    if (reward.gold > 0) G.progression.addGold(reward.gold, false);
    const had = profile.potions ?? 0;
    if (reward.potions > 0) profile.potions = Math.max(had, Math.min(MAX_POTIONS, had + reward.potions));
    const given = reward.item ? giveItem(reward.item, { silent: true }) : null;
    return { item: given?.item ?? null, itemName: given?.item.name ?? null, potions: (profile.potions ?? 0) - had, duplicateGold: given?.duplicateGold ?? 0 };
  }

  /**
   * Note that the reward at a script position is being handed out. Rewards stay with the hero when he retries from a
   * checkpoint, so each position pays only once per visit of a chapter — for a choice, whichever option is taken.
   * @param {string} path beat path (`12`, `14.o1.0`, `trigger:cave.2`)
   * @returns {boolean} false when it was already paid
   */
  claimReward(path) {
    const cp = G.profile?.checkpoint;
    if (!cp) return true;
    const granted = cp.granted ??= [];
    if (granted.includes(path)) return false;
    for (const m of path.matchAll(/\.o\d+\./g)) {
      const choice = `${path.slice(0, m.index)}.o`, option = path.slice(0, m.index + m[0].length);
      if (granted.some((p) => p.startsWith(choice) && !p.startsWith(option))) return false;
    }
    granted.push(path);
    return true;
  }

  /** Save point: heal the party, guarantee a potion, snapshot the flags, persist. Emits `checkpoint {id}`. */
  saveCheckpoint(id, beat) {
    const profile = G.profile, milo = G.halfling;
    if (!profile) return;
    if (milo?.downed) milo.revive?.();
    for (const a of [G.player, milo]) {
      if (a?.alive && a.hp < a.hpMax * CHECKPOINT_HEAL) a.hp = Math.ceil(a.hpMax * CHECKPOINT_HEAL);
    }
    if ((profile.potions ?? 0) < CHECKPOINT_POTIONS) profile.potions = CHECKPOINT_POTIONS;
    const { found = [], granted = [] } = profile.checkpoint ?? {};
    profile.checkpoint = { id, beat, flags: { ...G.flags }, potions: profile.potions, found, granted };
    this.noteFound();
    G.save.saveProfile();
    this.saveT = 0;
    G.audio?.playSfx?.('checkpoint');
    G.events.emit('checkpoint', { id });
  }

  /**
   * Remember the chests and lore stones already used in this chapter in the checkpoint, so a retry or a later
   * visit does not hand out their contents twice. Once a chapter is over, the checkpoint already belongs to another one.
   */
  noteFound() {
    const cp = G.profile?.checkpoint;
    if (!cp || !G.level || !G.chapter || this.ending) return;
    if (this.chapterIndex !== null && G.profile.chapterIndex !== this.chapterIndex) return;
    const found = cp.found ??= [];
    for (const obj of Object.values(G.level.objects)) {
      const key = SECRET_TYPES[obj.type];
      if (key && obj.state?.[key] && !found.includes(obj.id)) found.push(obj.id);
    }
  }

  /** Move hero and Milo to (x,z), facing `yaw` when it is given, and put the camera behind them. */
  teleportParty(x, z, yaw) {
    const player = G.player, milo = G.halfling;
    const spot = this.groundSpot(x, z);
    if (player) { if (yaw !== undefined) player.yaw = yaw; player.teleport(spot.x, spot.z); player.rig?.resetMotion?.(); }
    if (milo) {
      const side = this.besideSpot(spot.x, spot.z, player?.yaw ?? 0);
      milo.teleport(side.x, side.z);
      milo.rig?.resetMotion?.();
    }
    G.cam.snapBehind();
  }

  onActorDied(e) {
    const actor = e?.actor;
    if (!actor || actor.faction !== 'enemy' || actor.dissolved || !this.run) return;
    this.run.kills++;
    if (G.profile?.stats) G.profile.stats.kills++;
  }

  // ───────────────────────────────────────────── fail / complete ─────────────────────────────────────────────

  /**
   * The chapter is lost: brief slow motion, then the game-over screen (retry from the checkpoint or title).
   * @param {'hero'|'milo'|'time'} [reason]
   */
  failChapter(reason = 'hero') {
    if (this.failing || this.ending || this.loading || !G.chapter) return;
    this.failing = { reason, t: FAIL_SLOWMO_TIME, shown: false };
    if (this.run) this.run.deaths++;
    if (G.profile?.stats) G.profile.stats.deaths++;
    G.cam.shake?.(0.5, 0.6);
    G.events.emit('chapter:failed', { reason });
  }

  updateFail(rdt) {
    const f = this.failing;
    if (f.shown) return;
    f.t -= rdt;
    if (f.t > 0) return;
    f.shown = true;
    this.runFlow(this.gameOver(f.reason));
  }

  async gameOver(reason) {
    const token = this.token;
    G.script.stop();
    const choice = await G.ui.showGameOver(reason);
    if (token !== this.token) return;
    if (choice === 'retry') await this.retry(); else await this.toTitle();
  }

  /** The chapter is won: summary, camp, next chapter — or the ending after the last one. */
  completeChapter() {
    if (this.ending || this.failing || this.loading || !G.chapter) return;
    this.ending = true;
    this.runFlow(this.finishChapter());
  }

  chapterStats() {
    const run = this.run ?? { time: 0, kills: 0, xp: 0, goldStart: G.profile?.gold ?? 0, items: [], deaths: 0 };
    let secrets = 0, secretsTotal = 0;
    for (const obj of Object.values(G.level?.objects ?? {})) {
      const key = SECRET_TYPES[obj.type];
      if (!key) continue;
      secretsTotal++;
      if (obj.state?.[key]) secrets++;
    }
    return { time: run.time, kills: run.kills, secrets, secretsTotal, xp: Math.round(run.xp),
      gold: Math.max(0, (G.profile?.gold ?? 0) - run.goldStart), items: run.items.slice(), deaths: run.deaths };
  }

  async finishChapter() {
    const token = this.token, profile = G.profile, index = this.chapterIndex;
    const stats = this.chapterStats();
    const parked = profile.parked, repeated = index !== null && profile.completed.includes(index);
    const nextIndex = index === null ? -1 : parked ? this.storyIndex(parked.chapterIndex) : profile.flags.finished ? -1 : index + 1;
    const next = nextIndex >= 0 ? getChapter(nextIndex) : null;
    profile.stats.secrets += stats.secrets;
    profile.checkpoint = null;
    const own = [`_cp:${G.chapter.id}`, `_c:${G.chapter.id}:`, `_t:${G.chapter.id}:`];     // the script's bookkeeping for this chapter
    for (const key of Object.keys(profile.flags)) if (own.some((prefix) => key.startsWith(prefix))) delete profile.flags[key];
    if (index !== null && !repeated) profile.completed.push(index);
    if (parked) {
      // Decisions made differently this time count from here on, also where the story waits at a checkpoint.
      const before = parked.flags, cp = parked.checkpoint;
      if (before && cp) for (const [key, value] of Object.entries(profile.flags)) if (key[0] !== '_' && before[key] !== value) cp.flags[key] = value;
      Object.assign(profile, { chapterIndex: nextIndex, checkpoint: cp, parked: null });
    } else if (next) profile.chapterIndex = nextIndex;
    else if (index !== null) profile.flags.finished = true;
    profile.atCamp = !!next;
    this.run = null;
    G.save.saveProfile();
    G.events.emit('chapter:complete', { stats });
    await G.ui.showChapterComplete(stats);
    if (token !== this.token) return;
    if (next) {
      if (!(await this.camp(next))) return;
      await this.loadChapter(nextIndex, { fromCheckpoint: !!parked });
      return;
    }
    if (index !== null && !repeated) {
      G.audio?.setAmbience?.('none');
      await G.ui.showCredits({ ending: true });
      if (token !== this.token) return;
    }
    await this.toTitle();
  }
}
