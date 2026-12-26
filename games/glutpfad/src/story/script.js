// Story director: runs a chapter's beat list (contract §12) as sequential threads driven by update(dt).
// All waiting is simulation time, so pause, headless stepping and checkpoint replay behave identically.
// The runner talks to the rest of the game only through G.* (see docs/ARCHITECTURE.md).
import { G } from '../core/ctx.js';
import { TAU, clamp, distSq2D, makeRng, resolveText, yawOf } from '../core/util.js';
import { Things } from '../world/things.js';
import { BOSS_SPEAKERS, HERO_NAMES } from './schema.js';
import { HANDLERS } from './beats/index.js';
import { noop } from './beats/helpers.js';
import { Conversation } from './converse.js';
import { rewardLines } from '../combat/items.js';

/** Sound of an interactive object that changes state silently; all other types play their own in setState(). */
const OBJECT_SFX = { beacon: 'beacon_ignite', brazier: 'spell_fire', campfire: 'spell_fire', shrine: 'heal' };

/** Track that plays from the moment a beacon burns until the next 'music' beat. */
const BEACON_MUSIC = 'hope';
/** Seconds after the start in which object changes are scene dressing: no sound, no music. */
const SCENE_SETUP = 0.5;

/** Instant beats one thread may chain within a single update before yielding to the next frame. */
const BEATS_PER_UPDATE = 64;
const MUSIC_FADE = { fade: 2 };
const PARTY_HEAL = 0.6;
const BARK_GAP = 0.25;
/** The camera turns to a speaker who stands within this distance of the hero (m). */
const SPEAKER_RANGE = 20;
const EMBER_FX_OPTS = { count: 16, scale: 1 };

const barkDuration = (text) => clamp(1.4 + text.length * 0.06, 2.2, 7);
const round1 = (v) => Math.round(v * 10) / 10;

/** Beats that may stand between the cutscenes of one scene: skipping the scene passes over them. */
const SCENERY = new Set(['cutscene', 'npc', 'npcMove', 'object', 'env', 'weather', 'music', 'sfx', 'milo', 'teleport', 'flag', 'if', 'ember', 'thing']);

/** One sequential strand of beats: the main script, a trigger body or a penalty sequence. */
class Thread {
  constructor(runner, name, beats, basePath, isMain) {
    this.runner = runner; this.name = name; this.isMain = isMain;
    this.frames = [{ beats: Array.isArray(beats) ? beats : [], i: 0, path: basePath }];
    this.cur = null; this.done = false; this.objective = null; this.trigger = null;
    /** The player skipped a cutscene: those that follow directly belong to the same scene and are skipped, too. */
    this.skipping = false;
  }

  update(dt) {
    const R = this.runner;
    for (let budget = BEATS_PER_UPDATE; budget > 0 && !this.done && !R.outcome; budget--) {
      if (!this.cur && !this.next()) return;
      const b = this.cur;
      if (!b.done && b.handler.update) {
        try { b.handler.update(b, dt, R); } catch (err) { R.fault(b, err); }
        dt = 0;
      }
      if (!b.done) return;
      this.finish(b);
    }
  }

  /** Enter the next beat of the innermost frame; returns false when the thread has run out of beats. */
  next() {
    const R = this.runner;
    for (;;) {
      const f = this.frames[this.frames.length - 1];
      if (!f) { this.done = true; return false; }
      if (f.i >= f.beats.length) { this.frames.pop(); continue; }
      const index = f.i++, def = f.beats[index], path = f.path + index;
      if (this.isMain && this.frames.length === 1) R.beatIndex = index;
      const handler = HANDLERS[def?.do];
      if (!handler) { R.warn(path, `unknown beat type "${def?.do}" skipped`); continue; }
      const b = { def, type: def.do, path, thread: this, handler, done: false, alive: true, sub: null, subTag: 'sub' };
      this.cur = b;
      if (this.skipping && !SCENERY.has(def.do)) this.skipping = false;
      try { handler.enter(b, R); } catch (err) { R.fault(b, err); }
      return true;
    }
  }

  finish(b) {
    const R = this.runner;
    b.alive = false;
    try { b.handler.exit?.(b, R, false); } catch (err) { R.fault(b, err); }
    this.cur = null;
    R.clearObjective(this);
    if (Array.isArray(b.sub) && b.sub.length) this.frames.push({ beats: b.sub, i: 0, path: `${b.path}.${b.subTag}.` });
  }

  /** Stop without completing: the current beat cleans up after itself, nothing else runs. */
  abort() {
    const b = this.cur, R = this.runner;
    if (b) {
      b.alive = false;
      try { b.handler.exit?.(b, R, true); } catch (err) { R.fault(b, err); }
      this.cur = null;
    }
    this.frames.length = 0;
    this.objective = null;
    this.done = true;
  }

  describe() {
    const b = this.cur;
    if (!b) return `${this.name}: idle`;
    const status = b.handler.status?.(b);
    const where = this.isMain ? `${b.path}/${this.runner.chapter.script.length}` : b.path;
    return `${this.name} ${where} ${b.type}${status ? ` (${status})` : ''}`;
  }
}

/**
 * The script runner (`G.script`). Public API: start, stop/dispose, update, skip, debugCompleteBeat, describe,
 * fireTrigger, running, beatIndex, objective. Everything else is the service surface used by the beat handlers.
 */
class ScriptRunner {
  constructor() {
    /** True while a chapter script is being executed. */
    this.running = false;
    /** Index of the main thread's current top-level beat in chapter.script. */
    this.beatIndex = 0;
    /** Objective currently shown: {text, detail, progress}. */
    this.objective = { text: '', detail: '', progress: undefined };

    this.chapter = null; this.time = 0; this.rng = makeRng(1);
    this.classId = 'human'; this.heroName = HERO_NAMES.human;
    this.threads = []; this.main = null; this.triggers = [];
    this.squads = []; this.walks = []; this.barkQueue = []; this.barkT = 0;
    this.npcs = new Map(); this.npcNames = new Map();
    this.stage = null; this.outcome = null; this.talk = new Conversation(this); this.things = new Things();
    this.music = 'none'; this.env = {}; this.miloHitAt = -Infinity;
    this.anchor = null; this.replayFadedOut = false; this.resumedAt = -1;
    this.objSeq = 0; this.objDirty = false; this.topObjective = null; this.shownMarker = null; this.shownLabel = undefined;
    this.offs = [];
  }

  // ───────────────────────────────────────────── public API ─────────────────────────────────────────────

  /**
   * Start a chapter script. With `fromCheckpoint`, every beat before `G.profile.checkpoint.beat` is fast-forwarded
   * in replay mode (world state only), the party is placed at the checkpoint and the script continues there.
   */
  start(chapter, { fromCheckpoint = false } = {}) {
    this.stop();
    if (!chapter || !Array.isArray(chapter.script)) { console.error('[script] start(): chapter without script'); return; }
    this.chapter = chapter;
    this.time = 0; this.miloHitAt = -Infinity; this.outcome = null;
    this.rng = makeRng((chapter.terrain?.seed ?? 1) * 7919 + 13);
    this.classId = G.profile?.classId ?? G.player?.classDef?.id ?? 'human';
    this.heroName = HERO_NAMES[this.classId] ?? HERO_NAMES.human;
    this.music = chapter.music ?? 'none';
    this.env = { ...chapter.env };
    this.offs.push(
      G.events.on('actor:died', (e) => this.onActorDied(e)),
      G.events.on('actor:damaged', (e) => this.onActorDamaged(e)),
      G.events.on('dialogue:line', (e) => this.onLine(e)),
    );
    this.collectNpcNames(chapter.script);
    for (const t of chapter.triggers ?? []) this.collectNpcNames(t?.run);
    for (const def of chapter.npcs ?? []) this.applyNpc(def, 'npcs', true);

    const cp = fromCheckpoint ? this.usableCheckpoint(G.profile?.checkpoint) : null;
    const resume = cp ? Math.min(cp.beat, chapter.script.length) : 0;
    this.restoreFlags(cp ? cp.flags : null);
    this.triggers = (chapter.triggers ?? []).map((def) => this.makeTrigger(def)).filter(Boolean);
    this.resumedAt = resume > 0 ? resume : -1;
    if (resume > 0) this.fastForward(resume);

    this.main = new Thread(this, 'main', chapter.script, '', true);
    this.main.frames[0].i = resume;
    this.threads.push(this.main);
    this.beatIndex = resume;
    this.running = true;
    this.playMusic(this.music);
  }

  /** Stop the script and release everything it holds (called on chapter unload; safe to call twice). */
  stop() {
    if (!this.chapter) return;
    this.running = false;
    for (const t of this.threads) t.abort();
    this.threads.length = 0; this.main = null; this.triggers.length = 0;
    this.squads.length = 0; this.walks.length = 0; this.barkQueue.length = 0; this.barkT = 0;
    for (const off of this.offs) off();
    this.offs.length = 0;
    this.npcs.clear(); this.npcNames.clear();
    this.talk.end(); this.things.clear();
    this.stage = null; this.outcome = null; this.chapter = null;
    this.refreshObjective();
  }

  /** Alias of stop(). */
  dispose() { this.stop(); }

  /** Advance the script by dt seconds of simulation time. Only runs in the 'playing' and 'cutscene' states. */
  update(dt) {
    if (!this.running) return;
    if (G.state !== 'playing' && G.state !== 'cutscene') return;
    this.time += dt;
    this.updateTriggers();
    const threads = this.threads;
    for (let i = 0; i < threads.length && !this.outcome; i++) {
      threads[i].update(dt);
      if (G.state === 'dialogue') break;      // a modal just opened: the world is frozen from here on
    }
    for (let i = threads.length - 1; i >= 0; i--) {
      const t = threads[i];
      if (!t.done) continue;
      threads.splice(i, 1);
      if (t.trigger) t.trigger.thread = null;
      if (t === this.main) this.complete();
    }
    this.updateWalks(dt);
    this.updateBarks(dt);
    if (this.objDirty) this.refreshObjective();
    if (this.outcome) this.conclude();
  }

  /** Skip the dialogue box or cutscene that currently holds the stage. Returns true when something was skipped. */
  skip() {
    const b = this.stage;
    if (!this.running || !b?.handler.skip) return false;
    b.handler.skip(b, this);
    return true;
  }

  /** Test hook: force the main thread's current beat to complete. Returns the beat type or null. */
  debugCompleteBeat() {
    const b = this.main?.cur;
    if (!this.running || !b) return null;
    try { b.handler.force?.(b, this); } catch (err) { this.fault(b, err); }
    b.done = true;
    return b.type;
  }

  /** Test hook: run a chapter trigger now, regardless of the player's position. Returns true when it started. */
  fireTrigger(id) {
    const t = this.triggers.find((x) => x.id === id);
    if (!this.running || !t || t.thread) return false;
    this.runTrigger(t);
    return true;
  }

  /** Compact status line for debugging: chapter, state, every thread with beat index, type and progress. */
  describe() {
    if (!this.chapter) return '[script] idle';
    const o = this.objective;
    const threads = this.threads.map((t) => t.describe()).join(' | ') || 'no threads';
    return `[${this.chapter.id}] t=${this.time.toFixed(1)} state=${G.state} | ${threads} | objective="${o.text}"${o.detail ? ` [${o.detail}]` : ''}`;
  }

  // ───────────────────────────────────────────── lifecycle ─────────────────────────────────────────────

  /** Request chapter completion (applied at the end of the current update). */
  complete() { this.outcome ??= { kind: 'complete' }; }

  /** Request chapter failure (applied at the end of the current update). */
  fail(reason) { this.outcome ??= { kind: 'fail', reason }; }

  conclude() {
    const { kind, reason } = this.outcome;
    this.stop();
    if (kind === 'complete') G.game?.completeChapter?.(); else G.game?.failChapter?.(reason);
  }

  warn(path, msg) { console.warn(`[script] ${this.chapter?.id ?? '?'} beat ${path}: ${msg}`); }

  /** A handler threw: log it and complete the beat so the script can never dead-lock on an exception. */
  fault(b, err) {
    console.error(`[script] ${this.chapter?.id ?? '?'} beat ${b.path} (${b.type}) failed and was skipped:`, err);
    b.done = true;
  }

  onActorDied(e) {
    const actor = e?.actor;
    if (!actor) return;
    for (let i = this.squads.length - 1; i >= 0; i--) this.squads[i].onDied(actor);
  }

  onActorDamaged(e) {
    if (e && e.target === G.halfling && G.halfling && (e.amount ?? 1) > 0) this.miloHitAt = this.time;
  }

  // ───────────────────────────────────────────── threads & triggers ─────────────────────────────────────────────

  /** Run a beat list in parallel to the main thread (penalty sequences). */
  spawnThread(name, beats, basePath) {
    const t = new Thread(this, name, beats, basePath, false);
    this.threads.push(t);
    return t;
  }

  makeTrigger(def) {
    const p = def && Array.isArray(def.run) ? this.pos(def.at, `trigger:${def.id}`) : null;
    if (!p) { this.warn(`trigger:${def?.id}`, 'trigger without position or run list ignored'); return null; }
    const r = def.r ?? 8, once = def.once !== false, flag = `_t:${this.chapter.id}:${def.id}`;
    return { id: def.id, def, x: p.x, z: p.z, r2: r * r, out2: (r + 3) * (r + 3), once, flag, thread: null,
      armed: !(once && G.flags?.[flag]) };
  }

  updateTriggers() {
    const hero = G.player?.pos;
    if (!hero) return;
    for (let i = 0; i < this.triggers.length; i++) {
      const t = this.triggers[i];
      if (t.thread) continue;
      const d2 = distSq2D(hero.x, hero.z, t.x, t.z);
      if (t.armed) { if (d2 <= t.r2) this.runTrigger(t); } else if (!t.once && d2 > t.out2) t.armed = true;
    }
  }

  runTrigger(t) {
    t.armed = false;
    if (t.once) this.setFlags({ [t.flag]: true });
    t.thread = this.spawnThread(`trigger:${t.id}`, t.def.run, `trigger:${t.id}.`);
    t.thread.trigger = t;
  }

  // ───────────────────────────────────────────── checkpoints & replay ─────────────────────────────────────────────

  /** Reserved flag keys the runner manages for a chapter (choices taken, triggers fired, checkpoint position). */
  isOwnFlag(key) {
    const id = this.chapter.id;
    return key.startsWith(`_c:${id}:`) || key.startsWith(`_t:${id}:`) || key === `_cp:${id}`;
  }

  /** The profile checkpoint if it can be resumed in this chapter; a checkpoint saved in another chapter is ignored. */
  usableCheckpoint(cp) {
    if (!cp || !Number.isInteger(cp.beat) || cp.beat <= 0) return null;
    // The script may have changed since the save: the checkpoint's id finds its beat again.
    const script = this.chapter.script, named = cp.id ? script.findIndex((b) => b?.do === 'checkpoint' && b.id === cp.id) : -1;
    if (named < 0 && cp.beat >= script.length) return null;
    const places = Object.keys(cp.flags ?? {}).filter((key) => key.startsWith('_cp:'));
    if (places.length && !places.includes(`_cp:${this.chapter.id}`)) {
      console.warn(`[script] ${this.chapter.id}: checkpoint belongs to another chapter – starting from the beginning`);
      return null;
    }
    return named >= 0 && named !== cp.beat ? { ...cp, beat: named } : cp;
  }

  /** Drop this chapter's bookkeeping flags and, when resuming, bring every flag back to the checkpoint snapshot. */
  restoreFlags(snapshot) {
    const flags = G.flags;
    if (!flags) return;
    for (const key of Object.keys(flags)) {
      if (this.isOwnFlag(key) && !(snapshot && key in snapshot)) delete flags[key];
    }
    if (snapshot) Object.assign(flags, snapshot);
  }

  /** Replay beats [0, end) of the main script instantly, then place the party at the checkpoint. */
  fastForward(end) {
    this.anchor = null; this.replayFadedOut = false;
    this.replayList(this.chapter.script, '', end);
    for (const t of this.triggers) if (!t.armed && t.once) this.replayList(t.def.run, `trigger:${t.id}.`);
    const saved = G.flags?.[`_cp:${this.chapter.id}`];
    const at = Array.isArray(saved) ? { x: saved[0], z: saved[1] } : this.anchor ?? (this.chapter.pois?.start ? this.pos('start', 'replay') : null);
    if (at) this.placeParty(at.x, at.z);
    if (this.replayFadedOut) this.fade(true, 0);
  }

  /** Apply the replay effect of every beat in a list (object, env, weather, music, milo, flag, npc, teleport …). */
  replayList(beats, basePath, end = beats?.length ?? 0) {
    if (!Array.isArray(beats)) return;
    for (let i = 0; i < end && i < beats.length; i++) {
      const def = beats[i], path = basePath + i, handler = HANDLERS[def?.do];
      if (!handler) { this.warn(path, `unknown beat type "${def?.do}" skipped`); continue; }
      try { handler.replay?.(def, this, path); } catch (err) { this.warn(path, `replay of "${def.do}" failed: ${err?.message ?? err}`); }
    }
  }

  /** 'checkpoint' beat: remember where the party stands, let the game save, tell the player. */
  saveCheckpoint(b) {
    const top = this.beatIndex;
    if (b.thread.isMain && b.thread.frames.length === 1 && this.resumedAt === top) { this.resumedAt = -1; return; }
    const id = b.def.id ?? `cp${top}`;
    const at = b.def.at ? this.pos(b.def.at, b.path) : G.player?.pos;
    if (at) this.setFlags({ [`_cp:${this.chapter.id}`]: [round1(at.x), round1(at.z)] });
    if (G.game?.saveCheckpoint) G.game.saveCheckpoint(id, top);
    else this.saveCheckpointFallback(id, top);
    G.ui?.toast?.('Rastpunkt erreicht');
  }

  /** Local stand-in for G.game.saveCheckpoint: heal the party to 60 %, refill one potion, snapshot the flags. */
  saveCheckpointFallback(id, beat) {
    for (const a of [G.player, G.halfling]) {
      if (a && a.alive !== false && a.hp < a.hpMax * PARTY_HEAL) a.hp = Math.ceil(a.hpMax * PARTY_HEAL);
    }
    if (G.player && !G.player.potions) G.player.potions = 1;
    if (G.profile) {
      if (!G.profile.potions) G.profile.potions = 1;
      G.profile.checkpoint = { beat, flags: { ...G.flags } };
      G.save?.saveProfile?.();
    }
    this.sfx('checkpoint');
    G.events.emit('checkpoint', { id });
  }

  // ───────────────────────────────────────────── flags ─────────────────────────────────────────────

  setFlags(patch) {
    if (!patch || !G.flags) return;
    Object.assign(G.flags, patch);
    const persisted = G.profile?.flags;
    if (persisted && persisted !== G.flags) Object.assign(persisted, patch);
  }

  testFlag(flag, equals) {
    const v = G.flags?.[flag];
    return equals === undefined ? !!v : v === equals;
  }

  recordChoice(path, index) { this.setFlags({ [`_c:${this.chapter.id}:${path}`]: index }); }

  recordedChoice(path) { return G.flags?.[`_c:${this.chapter.id}:${path}`]; }

  // ───────────────────────────────────────────── positions & objects ─────────────────────────────────────────────

  /** Resolve a poi name, [x,z] pair or {x,z} object to a fresh {x,y,z} on the ground; null (logged) if unknown. */
  pos(ref, path) {
    const L = G.level;
    if (ref && typeof ref === 'object' && !Array.isArray(ref) && Number.isFinite(ref.x) && Number.isFinite(ref.z)) {
      return { x: ref.x, y: L?.heightAt?.(ref.x, ref.z) ?? ref.y ?? 0, z: ref.z };
    }
    if (typeof ref === 'string' || Array.isArray(ref)) {
      let p = null;
      try { p = L?.pos?.(ref) ?? null; } catch { p = null; }
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) return { x: p.x, y: p.y ?? L?.heightAt?.(p.x, p.z) ?? 0, z: p.z };
      const xz = Array.isArray(ref) ? ref : this.chapter?.pois?.[ref];
      if (Array.isArray(xz) && Number.isFinite(xz[0]) && Number.isFinite(xz[1])) return { x: xz[0], y: L?.heightAt?.(xz[0], xz[1]) ?? 0, z: xz[1] };
    }
    this.warn(path, `unknown position ${JSON.stringify(ref)}`);
    return null;
  }

  /** Camera point for cutscenes as [x,y,z]: [x, heightAboveGround, z], a poi name (+lift), or 'hero' / 'milo'. */
  camPoint(ref, lift, path) {
    if (Array.isArray(ref) && ref.length >= 3) {
      return [ref[0], (G.level?.heightAt?.(ref[0], ref[2]) ?? 0) + ref[1], ref[2]];
    }
    if ((ref === 'hero' || ref === 'milo') && !this.chapter?.pois?.[ref]) {
      const p = (ref === 'hero' ? G.player : G.halfling)?.pos;
      if (p) return [p.x, p.y + (ref === 'hero' ? 1.4 : 0.9), p.z];
    }
    const p = this.pos(ref, path);
    return p ? [p.x, p.y + lift, p.z] : null;
  }

  /** Interactive object by id; null (logged) if the level has none. */
  object(id, path) {
    const o = G.level?.getObject?.(id) ?? G.level?.objects?.[id] ?? null;
    if (!o) this.warn(path, `unknown object "${id}"`);
    return o;
  }

  setObject(id, patch, path) {
    const o = this.object(id, path);
    if (!o || !patch) return;
    o.setState?.(patch);
    if (o.type === 'beacon' && patch.lit) this.music = BEACON_MUSIC;
  }

  /**
   * Change an object in play: the new state, the sound of the types that have none of their own, and the hopeful
   * theme when a beacon starts to burn. Changes during the first moment of a chapter only dress the scene.
   */
  useObject(o, patch) {
    const changes = Object.keys(patch).some((key) => patch[key] && o.state?.[key] !== patch[key]);
    o.setState?.(patch);
    if (!changes || this.time < SCENE_SETUP) return;
    if (OBJECT_SFX[o.type]) G.audio?.playSfx?.(OBJECT_SFX[o.type], { pos: o });
    if (o.type === 'beacon' && patch.lit) this.setBaseMusic(BEACON_MUSIC);
  }

  // ───────────────────────────────────────────── text ─────────────────────────────────────────────

  /** Resolve class variants and {hero} in a text. */
  text(t) { return resolveText(t, this.classId, this.heroName); }

  speakerName(who) {
    if (!who || who === 'narrator') return '';
    if (who === 'milo') return 'Milo';
    if (who === 'hero') return this.heroName;
    return this.npcNames.get(who) ?? this.npcs.get(who)?.name ?? BOSS_SPEAKERS[who] ?? '';
  }

  /** Resolve dialogue lines to [{who, name, text, dur}]; `autoDur` fills in a reading time for barks. */
  lines(list, path, autoDur = true) {
    const out = [];
    for (const l of Array.isArray(list) ? list : []) {
      const text = this.text(l?.text);
      if (!text) { this.warn(path, 'dialogue line without text skipped'); continue; }
      out.push({ who: l.who ?? 'narrator', name: this.speakerName(l.who), text, dur: l.dur ?? (autoDur ? barkDuration(text) : undefined) });
    }
    return out;
  }

  /** Queue timed subtitle lines; they play one after another in simulation time. Returns a handle {done}. */
  playBarks(lines) {
    const h = { lines, i: 0, done: lines.length === 0 };
    if (!h.done) this.barkQueue.push(h);
    return h;
  }

  updateBarks(dt) {
    if (this.stage) return;
    this.barkT -= dt;
    const h = this.barkQueue[0];
    if (!h) { if (this.barkT < 0) this.barkT = 0; return; }
    if (this.barkT > 0) return;
    if (h.i >= h.lines.length) { h.done = true; this.barkQueue.shift(); return; }
    const line = h.lines[h.i++];
    G.ui?.bark?.(line);
    this.barkT = line.dur + BARK_GAP;
  }

  collectNpcNames(beats) {
    if (!Array.isArray(beats)) return;
    for (const def of beats) {
      if (!def) continue;
      if (def.do === 'npc' && def.id && def.name) this.npcNames.set(def.id, def.name);
      this.collectNpcNames(def.then); this.collectNpcNames(def.else);
      if (Array.isArray(def.options)) for (const o of def.options) this.collectNpcNames(o?.run);
    }
  }

  // ───────────────────────────────────────────── objective & stage ─────────────────────────────────────────────

  /** Set a thread's objective (shown when it is the most recently started one). */
  setObjective(thread, text, detail = '', progress = undefined) {
    let o = thread.objective;
    if (!o) o = thread.objective = { text: '', detail: '', progress: undefined, marker: null, label: undefined, seq: ++this.objSeq };
    o.text = text; o.detail = detail; o.progress = progress;
    this.objDirty = true;
  }

  setDetail(thread, detail, progress) {
    const o = thread.objective;
    if (!o) return;
    o.detail = detail;
    if (progress !== undefined) o.progress = progress;
    this.objDirty = true;
  }

  /** Continuous progress (channel bars): updates the objective value without re-rendering the objective text. */
  setProgress(thread, value) {
    const o = thread.objective;
    if (!o) return;
    o.progress = value;
    if (o === this.topObjective) this.objective.progress = value;
  }

  setMarker(thread, pos, label) {
    const o = thread.objective;
    if (!o || (o.marker === pos && o.label === label)) return;
    o.marker = pos; o.label = label;
    this.objDirty = true;
  }

  clearObjective(thread) {
    if (!thread.objective) return;
    thread.objective = null;
    this.objDirty = true;
  }

  refreshObjective() {
    this.objDirty = false;
    let top = null;
    for (let i = 0; i < this.threads.length; i++) {
      const o = this.threads[i].objective;
      if (o && (!top || o.seq > top.seq)) top = o;
    }
    this.topObjective = top;
    const cur = this.objective, text = top?.text ?? '', detail = top?.detail ?? '', progress = top?.progress;
    if (text !== cur.text || detail !== cur.detail || progress !== cur.progress) {
      const fresh = text !== '' && text !== cur.text;
      cur.text = text; cur.detail = detail; cur.progress = progress;
      G.ui?.setObjective?.(text, detail, progress);
      G.events.emit('objective:changed', { text, detail, progress });
      if (fresh) this.sfx('objective', 0.6);
    }
    const marker = top?.marker ?? null, label = top?.label;
    if (marker !== this.shownMarker || label !== this.shownLabel) {
      this.shownMarker = marker; this.shownLabel = label;
      G.ui?.setMarker?.(marker, label);
    }
  }

  /** Stage lock: only one dialogue box / choice / cutscene at a time across all threads. */
  acquireStage(b) {
    if (this.stage && this.stage !== b && this.stage.alive) return false;
    this.stage = b;
    return true;
  }

  releaseStage(b) { if (this.stage === b) this.stage = null; }

  /**
   * Position of someone or something to look at: an npc or boss on the scene, 'milo', a poi or [x,z]; null when absent.
   */
  whereIs(ref) {
    if (ref === undefined || ref === null || ref === 'narrator' || ref === 'hero') return null;
    if (ref === 'milo') return G.halfling?.pos ?? null;
    if (typeof ref !== 'string') return this.pos(ref, 'lookAt');
    const actor = this.npc(ref) ?? G.enemies?.find((e) => e.isBoss && e.alive && e.typeId === ref);
    return actor?.pos ?? (this.chapter?.pois?.[ref] ? this.pos(ref, 'lookAt') : null);
  }

  /** A dialogue box shows the next line: show who speaks, or at least turn the camera to where the voice comes from. */
  onLine(e) {
    const b = this.stage, hero = G.player?.pos;
    if (!b?.open || !hero || G.state !== 'dialogue') return;
    if (b.def.lookAt === undefined && Number.isInteger(e?.index) && b.lines?.[e.index] && this.talk.line(b.lines, e.index)) return;
    const wanted = b.def.lookAt, p = wanted !== undefined ? (b.looked ? null : this.whereIs(wanted)) : e?.who === 'milo' ? null : this.whereIs(e?.who);
    if (!p) return;
    b.looked = true;
    const d = Math.hypot(p.x - hero.x, p.z - hero.z);
    if (wanted !== undefined || (d < SPEAKER_RANGE && G.level?.hasLineOfSight?.(hero, p) !== false)) G.cam?.glanceAt?.(p);
  }

  setState(state) {
    if (G.state === state) return;
    if (G.game?.setState) { G.game.setState(state); return; }
    const from = G.state;
    G.state = state;
    G.events.emit('state:changed', { from, to: state });
  }

  // ───────────────────────────────────────────── presentation ─────────────────────────────────────────────

  sfx(name, vol, pitch) {
    if (vol === undefined && pitch === undefined) G.audio?.playSfx?.(name);
    else G.audio?.playSfx?.(name, { vol: vol ?? 1, pitch: pitch ?? 1 });
  }

  /** Play a track without changing the chapter's base track (fight / boss music). */
  playMusic(track) { if (track) G.audio?.setMusic?.(track, MUSIC_FADE); }

  /** 'music' beat: switch the base track that temporary fight music returns to. */
  setBaseMusic(track) { this.music = track ?? 'none'; this.playMusic(this.music); }

  fade(out, dur) {
    try { G.ui?.fade?.(out, dur)?.catch?.(noop); } catch (err) { this.warn('fade', err?.message ?? err); }
  }

  /** Merge an env patch (a patch with `preset` starts from that preset) and hand it to renderer, sky and weather. */
  applyEnv(patch, dur) {
    if (!patch) return;
    this.env = patch.preset ? { ...patch } : { ...this.env, ...patch };
    G.renderer?.applyEnv?.(this.env, dur);
    G.sky?.applyEnv?.(this.env, dur);
    if (patch.weather) G.weather?.set?.(patch.weather, patch.weatherIntensity ?? 1);
  }

  /** 'give' beat: hand the reward to the game and announce it. A retry does not pay a second time. */
  grant(def, path) {
    if (G.game?.claimReward?.(path) === false) {
      if (/\.o\d+\./.test(path)) G.ui?.toast?.('Diese Belohnung hast du schon erhalten.');
      return;
    }
    const reward = { xp: def.xp ?? 0, gold: def.gold ?? 0, potions: def.potions ?? 0, item: def.item ?? null };
    let result = null;
    if (G.game?.grant) result = G.game.grant(reward);
    else {
      const profile = G.profile;
      if (reward.xp) G.progression?.addXp?.(reward.xp);
      if (profile) {
        profile.gold = (profile.gold ?? 0) + reward.gold;
        profile.potions = (profile.potions ?? 0) + reward.potions;
        if (reward.item) (profile.inventory ??= []).push(reward.item);
      }
      if (reward.item) G.events.emit('item:picked', { item: reward.item });
    }
    const parts = rewardLines(reward, result);
    if (!parts.length) return;
    G.ui?.toast?.(parts.join(' · '));
    this.sfx(reward.item ? 'pickup' : 'gold');
  }

  // ───────────────────────────────────────────── actors ─────────────────────────────────────────────

  /** NPC actor by chapter npc id (spawned by this script or already present in G.npcs). */
  npc(id) {
    const known = this.npcs.get(id);
    if (known) return known;
    const list = Array.isArray(G.npcs) ? G.npcs : [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].npcId === id || list[i].id === id) { this.npcs.set(id, list[i]); return list[i]; }
    }
    return null;
  }

  /** Spawn, re-place or remove an NPC ('npc' beat and chapter.npcs). */
  applyNpc(def, path, instant) {
    if (!def?.id) { this.warn(path, 'npc without id skipped'); return; }
    const actor = this.npc(def.id);
    if (def.remove) {
      if (!actor) return;
      this.npcs.delete(def.id);
      if (!instant && def.fade > 0 && actor.vanish) { actor.vanish(def.fade); return; }
      if (!instant && actor.pos) G.fx?.burst?.('dust', actor.pos);
      if (G.game?.removeActor) G.game.removeActor(actor); else actor.alive = false;
      return;
    }
    if (def.name) this.npcNames.set(def.id, def.name);
    const p = actor && def.at === undefined ? actor.pos : this.pos(def.at, path);
    if (!p) return;
    if (actor) {
      if (def.at !== undefined) this.snapActor(actor, p.x, p.z);
      if (def.yaw !== undefined) actor.yaw = actor.homeYaw = def.yaw;
      if (def.ally !== undefined) actor.setAlly?.(def.ally);
      if (def.wander !== undefined) actor.wander = def.wander === true ? 4 : +def.wander;
      if (def.order) actor.setOrder?.(def.order);
      actor.dress?.(def);
      return;
    }
    let spawned = null;
    try { spawned = G.game?.spawnNpc?.(def.id, p.x, p.z, { name: def.name, model: def.model, yaw: def.yaw ?? 0, wander: def.wander, ally: def.ally, look: def.look }) ?? null; } catch (err) {
      this.warn(path, `spawnNpc("${def.id}") failed: ${err?.message ?? err}`);
    }
    if (!spawned) return;
    spawned.npcId ??= def.id;
    if (def.order) spawned.setOrder?.(def.order);
    spawned.dress?.(def);
    this.npcs.set(def.id, spawned);
  }

  /** 'thing' beat: put a small thing somewhere, into somebody's hand or on his head, or take it away. */
  applyThing(def, path) {
    if (def.on === undefined || def.remove) {
      const at = def.at ? this.pos([def.at[0], def.at[2]], path) : null;
      if (at) at.y += def.at[1];
      this.things.put(def, at, null);
      return;
    }
    const actor = def.on === 'hero' ? G.player : def.on === 'milo' ? G.halfling : this.npc(def.on);
    if (actor) this.things.put(def, null, actor); else this.warn(path, `thing: nobody called "${def.on}" is here`);
  }

  /** 'milo' beat: behaviour and, optionally, the strength of his lantern (`light`, 1 = normal). */
  setMilo(def, path) {
    const m = G.halfling;
    if (!m) return;
    if (def.light !== undefined) m.lightLevel = clamp(def.light, 0, 1.5);
    if (!def.mode) return;
    const p = def.at ? this.pos(def.at, path) : null;
    if (p) m.setMode(def.mode, p); else m.setMode(def.mode);
  }

  /** Put an actor on the ground at (x,z), or on a walkable spot `ring` metres around it. */
  snapActor(actor, x, z, ring = 0) {
    if (!actor?.pos) return;
    const L = G.level, hero = G.player?.pos;
    let px = x, pz = z;
    if (ring > 0) {
      const base = hero && hero !== actor.pos ? yawOf(hero.x - x, hero.z - z) : 0;
      for (let i = 0; i < 8; i++) {
        const a = base + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * (TAU / 8);
        const cx = x + Math.sin(a) * ring, cz = z + Math.cos(a) * ring;
        if (!L?.isWalkable || L.isWalkable(cx, cz, 0.4)) { px = cx; pz = cz; break; }
      }
    }
    actor.pos.x = px; actor.pos.z = pz;
    actor.pos.y = L?.heightAt?.(px, pz) ?? actor.pos.y;
    actor.vel?.set?.(0, 0, 0);
    actor.setOrder?.(actor.order);           // an NPC's post moves along, or he would walk back to the old one
  }

  /** Move hero and Milo to (x,z), looking along `yaw` when it is given. */
  placeParty(x, z, yaw) {
    if (G.game?.teleportParty) { G.game.teleportParty(x, z, yaw); return; }
    this.snapActor(G.player, x, z);
    this.snapActor(G.halfling, x, z, 1.4);
    G.cam?.snapBehind?.();
  }

  /** Bring a lagging Milo to the hero's side (anti-softlock). */
  pullMilo() {
    const m = G.halfling, hero = G.player?.pos;
    if (!m?.pos || !hero) return;
    this.snapActor(m, hero.x, hero.z, 1.6);
    if (m.mode === 'stay' || m.mode === 'hide') m.setMode?.('follow');
    G.fx?.burst?.('ember', m.pos, EMBER_FX_OPTS);
  }

  /** Let an actor walk to (x,z) along a nav path. Returns a walk handle {done}. */
  walkTo(actor, x, z, speed, snap) {
    const to = { x, z };
    let path = null;
    try { path = G.level?.findPath?.(actor.pos, to) ?? null; } catch { path = null; }
    return this.walkPath(actor, Array.isArray(path) && path.length ? path : [to], speed, snap);
  }

  /**
   * Let an actor walk along points [{x,z}]. Uses the actor's own walkPath when it has one, otherwise moves it
   * directly. With `snap`, the actor is placed at the end if it has not arrived within a generous time limit.
   */
  walkPath(actor, points, speed, snap) {
    const h = { actor, pts: points, i: 0, speed: Math.max(0.2, speed), snap, native: false, ended: false,
      cancelled: false, done: false, t: 0, limit: 0 };
    let len = 0, x = actor.pos.x, z = actor.pos.z;
    for (const p of points) { len += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; }
    h.limit = (len / h.speed) * 2.5 + 6;
    if (typeof actor.walkPath === 'function') {
      try {
        const promise = actor.walkPath(points, h.speed);
        h.native = true;
        Promise.resolve(promise).then(noop, noop).then(() => { h.ended = true; });
      } catch (err) { this.warn('walk', `walkPath failed, moving the actor directly: ${err?.message ?? err}`); }
    }
    this.walks.push(h);
    return h;
  }

  cancelWalk(h) { h.cancelled = true; }

  /** End a walk now with the actor at its destination. */
  finishWalk(h) {
    if (h.done) return;
    const last = h.pts[h.pts.length - 1];
    h.cancelled = true; h.done = true;
    this.snapActor(h.actor, last.x, last.z);
  }

  updateWalks(dt) {
    const walks = this.walks;
    for (let i = walks.length - 1; i >= 0; i--) {
      const h = walks[i];
      if (!h.cancelled && !h.ended) {
        h.t += dt;
        if (!h.native) this.stepWalk(h, dt);
        if (h.snap && h.t > h.limit) h.ended = true;
      }
      if (!h.cancelled && !h.ended) continue;
      if (h.ended && h.snap && !h.cancelled) {
        const last = h.pts[h.pts.length - 1];
        if (distSq2D(h.actor.pos.x, h.actor.pos.z, last.x, last.z) > 2.25) this.snapActor(h.actor, last.x, last.z);
      }
      h.done = true;
      walks.splice(i, 1);
    }
  }

  stepWalk(h, dt) {
    const a = h.actor, p = h.pts[h.i];
    const dx = p.x - a.pos.x, dz = p.z - a.pos.z, d = Math.hypot(dx, dz), step = h.speed * dt;
    if (d <= Math.max(step, 0.25)) {
      if (++h.i >= h.pts.length) h.ended = true;
      return;
    }
    const k = step / d;
    if (typeof a.moveBy === 'function') a.moveBy(dx * k, dz * k);
    else {
      a.pos.x += dx * k; a.pos.z += dz * k;
      a.pos.y = G.level?.heightAt?.(a.pos.x, a.pos.z) ?? a.pos.y;
    }
    a.yaw = yawOf(dx, dz);
  }
}

/** Create the story script runner (assigned to G.script by game.js). */
export function createScript() {
  return new ScriptRunner();
}
