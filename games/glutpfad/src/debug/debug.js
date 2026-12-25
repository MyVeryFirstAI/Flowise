// Test hooks (window.__glut) and the autopilot bot. Loaded only with ?debug=1 (dynamic import in main.js).
// The bot plays through the real input path (G.input.simulate / simulateMove), so everything it does a player
// could do too. See docs/ARCHITECTURE.md §15.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp } from '../core/util.js';
import { CLASSES } from '../combat/classes.js';
import { grantItem, tiersForChapter } from '../combat/items.js';
import { xpNeeded } from '../combat/progression.js';
import { threatAt } from '../entities/enemy.js';
import { hazardAt } from '../entities/bosses.js';
import { getChapter, CHAPTERS } from '../story/chapters/index.js';

const HUNT_BEATS = { fight: true, boss: true, defend: true, survive: true };
const FREE_INTERACT = { chest: 'open', lorestone: 'read' };
const STUCK_AFTER = 25;          // s of simulated play without progress before a stuck report
const UNSTICK_AFTER = 7;         // s without progress before the bot starts wriggling
const fwd = new THREE.Vector3(), right = new THREE.Vector3();

const round1 = (v) => Math.round(v * 10) / 10;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Is this beat a presentation (title card, cutscene, dialogue box) that takes the controls — or is the script between beats? */
const presenting = (beat) => !beat || (beat.type === 'title' || beat.type === 'cutscene'
  || (beat.type === 'say' && (beat.def?.mode ?? 'box') === 'box' && !beat.def?.async));

let channel = null;
/** Yield to the event loop (timers, promise chains) faster than setTimeout allows. */
function yieldTask() {
  channel ??= new MessageChannel();
  return new Promise((resolve) => {
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(0);
  });
}

// ───────────────────────────────────────────── autopilot ─────────────────────────────────────────────

/** Bot that reads the script's objective and plays the chapter through simulated input. */
class Autopilot {
  constructor() {
    this.enabled = false;
    /** Click through game-over, chapter-complete and camp screens on its own. */
    this.menus = true;
    /** Last stuck report {t, at, beat, reason} or null. */
    this.stuck = null;
    this.stuckLog = [];
    this.held = {};                 // action → frames left of a simulated tap / hold flag
    this.route = { pts: null, i: 0, gx: 0, gz: 0, t: 0, failed: false };
    this.target = null;
    this.clock = 0; this.uiT = 0; this.dodgeT = 0; this.potionT = 0; this.shotT = 0; this.swingT = 0; this.nudgeT = 0;
    this.wriggleT = 0; this.wriggleDir = 1; this.reactTo = null;
    this.prog = { sig: '', t: 0, ax: 0, az: 0, why: '' };
  }

  set(on) {
    this.enabled = !!on;
    this.stuck = null;
    this.prog.t = 0;
    if (!on) this.release();
  }

  release() {
    const input = G.input;
    if (!input) return;
    for (const action of Object.keys(this.held)) input.simulate(action, false);
    this.held = {};
    input.simulateMove(0, 0);
  }

  /** Press an action for `frames` frames (released automatically). */
  tap(action, frames = 2) {
    if (!(this.held[action] > 0)) G.input.simulate(action, true);
    this.held[action] = Math.max(this.held[action] ?? 0, frames);
  }

  hold(action, down) {
    if (down) { if (!this.held[action]) G.input.simulate(action, true); this.held[action] = Infinity; }
    else if (this.held[action]) { G.input.simulate(action, false); delete this.held[action]; }
  }

  tickTaps() {
    for (const action of Object.keys(this.held)) {
      if (this.held[action] === Infinity) continue;
      if (--this.held[action] <= 0) { G.input.simulate(action, false); delete this.held[action]; }
    }
  }

  /** Called before input is sampled each frame. */
  update(rdt) {
    if (!this.enabled || !G.input) return;
    this.tickTaps();
    const state = G.state;
    if (state !== 'playing' || G.game.loading) {
      G.input.simulateMove(0, 0);
      this.hold('attack', false); this.hold('interact', false);
      this.prog.t = 0;
      this.present(rdt, state);
      return;
    }
    const dt = Math.min(0.05, rdt);
    this.clock += dt;
    this.dodgeT -= dt; this.potionT -= dt; this.swingT -= dt; this.nudgeT -= dt; this.wriggleT -= dt;
    const player = G.player, milo = G.halfling;
    if (!player?.alive) { G.input.simulateMove(0, 0); this.hold('attack', false); return; }
    this.survive(player, milo);
    this.act(player, milo, dt);
    this.watch(player, dt);
  }

  /** Dialogue, cutscenes and menus: advance them (first option, primary button). */
  present(rdt, state) {
    this.uiT -= rdt;
    if (this.uiT > 0) return;
    this.uiT = 0.25;
    if (state === 'dialogue' || state === 'cutscene') {
      if (!G.script.skip()) G.ui.skipDialogue?.();
      return;
    }
    if (!this.menus || G.game.loading) return;
    if (state === 'dead' || state === 'chapterEnd' || (state === 'menu' && G.chapter)) {
      const screens = G.ui.root?.querySelectorAll('.gp-layer--menu .gp-screen');
      const top = screens?.[screens.length - 1];
      const buttons = top ? [...top.querySelectorAll('.gp-button--primary:not([disabled])')] : [];
      buttons[buttons.length - 1]?.click();
      this.uiT = 0.6;
    }
  }

  /** Potion, ember burst and getting out of announced danger. */
  survive(player, milo) {
    if (player.hp01 < 0.42 && player.potions > 0 && this.potionT <= 0) { this.tap('potion'); this.potionT = 2.5; }
    if (milo && milo.ember >= 100 && !milo.downed) {
      let near = 0, boss = false;
      for (const e of G.enemies) {
        if (!e.alive || dist(e.pos, milo.pos) > 11) continue;
        near++; boss ||= e.isBoss;
      }
      if (near >= 2 || boss || (near >= 1 && (player.hp01 < 0.5 || milo.hp01 < 0.5))) this.tap('ember');
    }
  }

  act(player, milo, dt) {
    const p = player.pos;
    // 1. Leave telegraphed areas and boss pools.
    const danger = threatAt(p.x, p.z, 0.6) ?? hazardAt(p.x, p.z, 0.4);
    if (danger) {
      let ax = p.x - danger.x, az = p.z - danger.z;
      if (danger.shape === 'line') { ax = Math.cos(danger.yaw); az = -Math.sin(danger.yaw); if ((p.x - danger.x) * ax + (p.z - danger.z) * az < 0) { ax = -ax; az = -az; } }
      if (Math.hypot(ax, az) < 0.2) { ax = Math.sin(player.yaw + 2); az = Math.cos(player.yaw + 2); }
      this.hold('attack', false);
      this.steer(ax, az, 1);
      if (this.dodgeT <= 0 && (danger.left ?? 1) < 0.9) { this.tap('dodge'); this.dodgeT = 1.1; }
      return;
    }

    // 2. Milo is down: get to him and help him up, unless something is right on top of the hero.
    const foe = this.pickTarget(player, milo);
    this.target = foe;
    if (milo?.downed) {
      const close = foe && dist(foe.pos, p) < 2.6 && milo.downedTimer > 7;
      if (!close) {
        this.hold('attack', false);
        if (dist(milo.pos, p) > 1.7) { this.hold('interact', false); this.walkTo(milo.pos.x, milo.pos.z, dt); }
        else { G.input.simulateMove(0, 0); this.hold('interact', true); }
        return;
      }
    }
    this.hold('interact', false);

    // 3. Fight.
    if (foe) { this.fight(player, foe, dt); return; }
    this.hold('attack', false);

    // 4. Follow the objective.
    this.objective(player, milo, dt);
  }

  /** Nearest hostile worth fighting: close to the hero or to Milo, or anywhere while a fight beat runs. */
  pickTarget(player, milo) {
    const beat = G.script.main?.cur?.type;
    const hunt = HUNT_BEATS[beat] === true || G.script.threads?.some((t) => !t.isMain && HUNT_BEATS[t.cur?.type]);
    let best = null, bestScore = Infinity;
    for (const e of G.enemies) {
      if (!e.alive) continue;
      const d = dist(e.pos, player.pos);
      const dm = milo ? dist(e.pos, milo.pos) : Infinity;
      if (!hunt && d > 17 && dm > 9) continue;
      let score = d;
      if (dm < 4.5) score -= 6;                     // somebody is on Milo
      if (beat === 'defend' && dm > 22) score += 30; // do not abandon Milo while he works
      if (score < bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  fight(player, foe, dt) {
    const p = player.pos, f = foe.pos;
    const d = dist(p, f), gap = d - (foe.radius ?? 0.4) - (player.radius ?? 0.4);
    const dx = f.x - p.x, dz = f.z - p.z;
    this.useAbilities(player, d);
    const swinging = foe.state === 'attack' || foe.state === 'heavy';
    if (swinging && gap < 2.4 && this.reactTo !== foe.act && this.dodgeT <= 0) {
      this.reactTo = foe.act ?? foe;
      if (Math.random() < (foe.isBoss ? 0.8 : 0.4)) {              // roll sideways out of the swing
        this.hold('attack', false);
        this.steer(dz, -dx, 1);
        this.tap('dodge'); this.dodgeT = 1.2;
        return;
      }
    }
    if (!swinging) this.reactTo = null;

    if (player.classId === 'elf') { this.fightRanged(player, foe, d, gap, dx, dz, dt); return; }
    const reach = (player.classDef.basic?.range ?? 2) + 0.2;
    if (gap > reach) { this.hold('attack', false); this.walkTo(f.x, f.z, dt, true); return; }
    this.steer(dx, dz, 0.45);                                       // lean in: aims the swing and keeps contact
    if (this.swingT <= 0) { this.tap('attack', 2); this.swingT = 0.24; }
  }

  fightRanged(player, foe, d, gap, dx, dz, dt) {
    const range = (player.classDef.basic?.range ?? 20) * 0.6;
    const sight = G.level.hasLineOfSight?.(player.pos, foe.pos) !== false;
    if (d > range || !sight) { this.hold('attack', false); this.walkTo(foe.pos.x, foe.pos.z, dt, true); return; }
    if (gap < 3 && this.dodgeT <= 0 && player.stamina > 30) {         // too close: tumble away, then shoot again
      this.hold('attack', false);
      this.steer(-dx, -dz, 1);
      this.tap('dodge'); this.dodgeT = 1.6; this.nudgeT = 0;
      return;
    }
    if (this.nudgeT <= 0) { this.nudgeT = 0.7; this.steer(dx, dz, 0.4); } else G.input.simulateMove(0, 0);
    // Draw, hold for a charged shot, release.
    this.shotT += dt;
    const holdFor = gap < 5 ? 0.25 : 0.8;
    if (this.held.attack === Infinity) { if (this.shotT > holdFor) { this.hold('attack', false); this.shotT = -0.12; } }
    else if (this.shotT >= 0) { this.hold('attack', true); this.shotT = 0; }
  }

  useAbilities(player, d) {
    const level = G.profile?.level ?? 1;
    if (player.act) return;
    for (let i = 0; i < player.abilityDefs.length; i++) {
      const def = player.abilityDefs[i], slot = `ability${i + 1}`;
      if (!def || level < def.unlockLevel || player.cooldowns[slot].left > 0) continue;
      const heal = /heil/.test(def.id);
      const ok = heal ? player.hp01 < 0.6 : def.range > 0 ? d < def.range * 0.8 && d > 2 : d < 4;
      if (ok) { this.tap(slot); return; }
    }
  }

  /** No enemy around: do what the script's current beat asks for. */
  objective(player, milo, dt) {
    const p = player.pos;
    const b = G.script.main?.cur;
    const prompt = G.ui.interactPrompt, it = player.interactTarget;
    let goal = null, want = null;

    if (b?.type === 'puzzle' && b.objs && !b.solved) want = b.objs[b.def.order[b.step]];
    else if (b?.type === 'interact' && b.obj && !b.used) want = b.obj;
    if (want) {
      if (prompt && it === want) { G.input.simulateMove(0, 0); this.tap('interact'); return; }
      goal = want;
    } else if (prompt && it && FREE_INTERACT[it.type] && !it.state?.[FREE_INTERACT[it.type]] && this.swingT <= 0) {
      this.tap('interact'); this.swingT = 0.8;                       // chests and lore stones on the way
    }

    if (!goal && milo && b?.type === 'escort') goal = milo.pos;       // he only walks while the hero stays close
    goal ??= G.script.shownMarker;
    if (!goal && milo && (b?.type === 'defend' || dist(milo.pos, p) > 9)) goal = milo.pos;
    if (!goal) { G.input.simulateMove(0, 0); this.prog.why = `kein Ziel (Beat ${b?.type ?? 'keiner'})`; return; }
    const gx = goal.x, gz = goal.z;
    const stop = want ? 1.2 : b?.type === 'escort' || goal === milo?.pos ? 3 : 0.8;
    if (Math.hypot(gx - p.x, gz - p.z) <= stop) { G.input.simulateMove(0, 0); this.prog.why = `am Ziel, wartet (Beat ${b?.type ?? 'keiner'})`; return; }
    this.walkTo(gx, gz, dt);
  }

  /** Walk to a point along the nav path; `direct` skips path finding when the way is clear. */
  walkTo(x, z, dt, direct = false) {
    const p = G.player.pos, r = this.route, level = G.level;
    const d = Math.hypot(x - p.x, z - p.z);
    if (this.wriggleT > 0) {                                           // unstick: slide sideways for a moment
      this.steer((z - p.z) * this.wriggleDir, -(x - p.x) * this.wriggleDir, 1);
      return;
    }
    if (d < 2.5 || (direct && level.walkableLine?.(p, { x, z }))) { this.steer(x - p.x, z - p.z, 1); r.pts = null; return; }
    r.t -= dt;
    if (!r.pts || r.t <= 0 || Math.hypot(r.gx - x, r.gz - z) > 2.5) {
      r.pts = level.findPath(p, { x, z });
      r.i = 1; r.gx = x; r.gz = z; r.t = 1.2;
      r.failed = !r.pts;
      if (r.failed) this.prog.why = `kein Pfad nach (${round1(x)}, ${round1(z)})`;
    }
    const pts = r.pts;
    if (!pts || pts.length < 2) { this.steer(x - p.x, z - p.z, 1); return; }
    while (r.i < pts.length - 1 && Math.hypot(pts[r.i].x - p.x, pts[r.i].z - p.z) < 1.3) r.i++;
    const w = pts[Math.min(r.i, pts.length - 1)];
    this.steer(w.x - p.x, w.z - p.z, 1);
  }

  /** Push the stick toward a world direction (camera-relative, like a real player). */
  steer(dx, dz, strength) {
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) { G.input.simulateMove(0, 0); return; }
    dx /= len; dz /= len;
    G.cam.forward(fwd); G.cam.right(right);
    G.input.simulateMove((dx * right.x + dz * right.z) * strength, (dx * fwd.x + dz * fwd.z) * strength);
  }

  /** Progress watchdog: wriggles after a few seconds without progress, reports after STUCK_AFTER. */
  watch(player, dt) {
    const pr = this.prog, p = player.pos, s = G.script;
    let hp = 0, alive = 0;
    for (const e of G.enemies) if (e.alive) { alive++; hp += e.hp; }
    const o = s.objective ?? {};
    const sig = `${s.beatIndex}|${s.main?.cur?.type}|${Math.round((o.progress ?? 0) * 50)}|${alive}|${Math.round(hp / 4)}|${G.halfling?.downed}`;
    const moved = Math.hypot(p.x - pr.ax, p.z - pr.az) > 3;
    if (sig !== pr.sig || moved) {
      pr.sig = sig; pr.t = 0; pr.ax = p.x; pr.az = p.z;
      if (this.stuck) this.stuck = null;
      return;
    }
    pr.t += dt;
    if (pr.t > UNSTICK_AFTER && this.wriggleT < -2.5) { this.wriggleT = 0.9; this.wriggleDir = -this.wriggleDir; this.route.pts = null; }
    if (pr.t > STUCK_AFTER && !this.stuck) {
      const foe = this.target;
      const reason = foe ? `Gegner ${foe.typeId} bei (${round1(foe.pos.x)}, ${round1(foe.pos.z)}) wird nicht besiegt${this.route.failed ? ', kein Pfad' : ''}`
        : pr.why || 'kein Fortschritt';
      this.stuck = { t: round1(G.time), at: { x: round1(p.x), z: round1(p.z) }, beat: s.describe(), reason };
      this.stuckLog.push(this.stuck);
      console.warn('[autopilot] stuck:', JSON.stringify(this.stuck));
    }
  }
}

// ───────────────────────────────────────────── debug API ─────────────────────────────────────────────

/**
 * Install window.__glut and the per-frame debug hooks (G.debug).
 * @param {object} opts URL options from readUrlOptions()
 * @returns {{onBooted():void}}
 */
export function installDebug(opts = {}) {
  const game = G.game;
  const bot = new Autopilot();
  const timeline = [];
  const report = { deaths: [], complete: null, errors: [] };
  let godMode = false, lastBeat = '', frames = 0, fps = 0, fpsT = performance.now();
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  let overlay = null, overlayT = 0;

  game.autoPause = false;

  G.events.on('chapter:failed', (e) => report.deaths.push({ t: round1(G.time), reason: e?.reason, beat: G.script.describe() }));
  G.events.on('chapter:complete', (e) => { report.complete = { t: round1(G.time), stats: e?.stats ?? null }; });
  G.events.on('chapter:loaded', () => { lastBeat = ''; });
  window.addEventListener('error', (e) => report.errors.push(e.message));
  window.addEventListener('unhandledrejection', (e) => report.errors.push(String(e.reason?.message ?? e.reason)));

  function noteBeat() {
    const s = G.script;
    if (!s?.running) return;
    const cur = s.main?.cur;
    const key = `${s.chapter?.id}:${s.beatIndex}:${cur?.type}`;
    if (key === lastBeat || !cur) return;
    lastBeat = key;
    timeline.push({ t: round1(G.time), chapter: s.chapter?.id, beat: s.beatIndex, type: cur.type, text: cur.def?.text ?? cur.def?.id ?? '' });
  }

  function applyGod() {
    const p = G.player, m = G.halfling;
    if (p) { p.deathless = true; if (p.alive && p.hp < p.hpMax * 0.35) p.hp = p.hpMax; }
    if (m) { if (m.downed) m.revive?.(); else if (m.hp < m.hpMax * 0.5) m.hp = m.hpMax; }
  }

  function drawOverlay(now) {
    if (!overlay || overlay.hidden || now - overlayT < 400) return;
    overlayT = now;
    const st = api.state();
    overlay.textContent = `${st.fps} fps · ${st.drawCalls} calls · ${Math.round(st.triangles / 1000)}k tris · ${G.renderer.quality}\n` +
      `${st.state} · ${st.chapter ?? '-'} · beat ${st.beat ?? '-'} ${st.beatType ?? ''}\n` +
      `${st.objective?.text ?? ''} ${st.objective?.detail ?? ''}\n` +
      (st.player ? `hero ${st.player.x},${st.player.z} hp ${st.player.hp}/${st.player.hpMax}  milo ${st.milo?.hp}/${st.milo?.hpMax} ${st.milo?.mode}\n` : '') +
      `enemies ${st.enemies}${bot.enabled ? ' · autopilot' : ''}${st.stuck ? `\nSTUCK: ${st.stuck.reason}` : ''}`;
  }

  G.debug = {
    get god() { return godMode; },
    autopilot: bot,
    beforeFrame(rdt) { bot.update(rdt); },
    afterFrame() {
      frames++;
      const now = performance.now();
      if (now - fpsT >= 1000) { fps = Math.round((frames * 1000) / (now - fpsT)); frames = 0; fpsT = now; }
      if (godMode) applyGod();
      noteBeat();
      drawOverlay(now);
    },
  };

  /** Put a fresh profile for `classId` in place, levelled and equipped for the chapter. */
  function prepareProfile(classId, chapter, o) {
    const cls = CLASSES[classId] ?? CLASSES.human;
    G.save.clear();
    const profile = G.profile;
    profile.classId = cls.id;
    profile.difficulty = o.difficulty ?? opts.difficulty ?? 'normal';
    G.save.stampNewGame(profile);
    for (const id of [cls.weapon, cls.armor]) if (id) grantItem(id, { silent: true });
    const level = clamp(Math.round(o.level ?? chapter?.enemyLevel ?? 1), 1, 20);
    profile.level = level;
    profile.xp = 0;
    profile.skillPoints = level - 1;
    for (let guard = 0; profile.skillPoints > 0 && guard < 60; guard++) {      // spend points top-down through the tree
      const node = cls.skillTree.find((n) => G.progression.canSpend(n.id));
      if (!node) break;
      profile.skills[node.id] = (profile.skills[node.id] ?? 0) + 1;
      profile.skillPoints--;
    }
    const index = Math.max(0, CHAPTERS.indexOf(chapter));
    if (index > 0 || level > 2) {
      const tiers = tiersForChapter(index > 0 ? index : Math.floor(level / 2));
      grantItem(`weapon_t${tiers.weapon}`, { silent: true });
      grantItem(`armor_t${tiers.armor}`, { silent: true });
    }
    profile.potions = o.potions ?? 3;
    profile.gold = 0;
    G.ui.refresh?.();
    return profile;
  }

  const api = {
    G,
    /** Resolves when the game has booted (and a chapter requested by URL has loaded). */
    ready,
    timeline,
    /** XP needed per level, for balance scripts. */
    xpNeeded,

    /**
     * Start a chapter directly with a fresh hero.
     * @param {'elf'|'dwarf'|'human'} [classId] @param {number|string} [chapter] story index, chapter id or 'sandbox'
     * @param {{quality?:string, difficulty?:string, level?:number, potions?:number, god?:boolean, autopilot?:boolean,
     *   fromCheckpoint?:boolean}} [o]
     */
    async start(classId = 'human', chapter = 0, o = {}) {
      const ref = typeof chapter === 'string' && /^\d+$/.test(chapter) ? Number(chapter) : chapter;
      const def = getChapter(ref);
      if (!def) throw new Error(`unknown chapter "${chapter}"`);
      if (o.quality) { G.settings.quality = o.quality; G.renderer.setQuality(o.quality); }
      bot.set(false);
      timeline.length = 0; report.deaths.length = 0; report.complete = null; bot.stuckLog.length = 0;
      game.token++;                          // abandon the title flow that is waiting for a menu choice
      G.ui.destroy();                        // … and take its open screens down with it
      G.ui.init();
      if (!o.fromCheckpoint || !G.profile?.classId) prepareProfile(classId, def, o);
      await game.loadChapter(ref, { fromCheckpoint: !!o.fromCheckpoint });
      api.god(!!o.god);
      if (o.autopilot) api.autopilot(true);
      return api.state();
    },

    /**
     * Run `n` simulated frames of `dt` seconds without rendering. Switches the game to manual stepping
     * (call run() to hand the loop back to the browser).
     */
    async step(dt = 1 / 30, n = 1) {
      game.manual = true;
      for (let i = 0; i < n; i++) {
        game.frame(dt, false);
        if (i % 8 === 7) await yieldTask(); else await null;
      }
      await yieldTask();
      return api.state();
    },

    /**
     * Step (without rendering) until the hero can act: runs out the title card and skips cutscenes and dialogue.
     * @param {number} [maxSeconds] simulated seconds before giving up
     */
    async settle(maxSeconds = 30) {
      game.manual = true;
      const dt = 1 / 30;
      for (let i = 0; i * dt < maxSeconds; i++) {
        if (G.state === 'dialogue' || G.state === 'cutscene') { if (!G.script.skip()) G.ui.skipDialogue?.(); }
        else if (G.state === 'playing' && !game.loading && i > 0 && (!G.script.running || !presenting(G.script.main?.cur))) break;
        game.frame(dt, false);
        if (i % 8 === 7) await yieldTask(); else await null;
      }
      await yieldTask();
      return api.state();
    },

    /** Leave manual stepping: the animation-frame loop drives the game again. */
    run() { game.manual = false; game.lastNow = performance.now(); },

    /** Draw one frame now (screenshots while stepping manually). */
    render() {
      if (game.title) game.updateTitleCamera(0); else if (G.player) G.cam.update(0);
      G.renderer.render(1 / 60);
    },

    /**
     * Draw one frame from above (map overview for screenshots). Only meaningful while stepping manually, because
     * the follow camera takes over again with the next regular frame.
     * @param {{x?:number, z?:number, height?:number}} [o] centre (default: the hero) and camera height in metres
     */
    renderTop(o = {}) {
      const cam = G.camera, fog = G.scene.fog, focus = G.player?.pos ?? { x: 0, y: 0, z: 0 };
      const x = o.x ?? focus.x, z = o.z ?? focus.z, h = o.height ?? 70;
      const ground = G.level?.heightAt(x, z) ?? 0;
      const density = fog?.density, fov = cam.fov;
      cam.up.set(0, 0, 1);
      cam.position.set(x, ground + h, z);
      cam.lookAt(x, ground, z);
      cam.fov = 50;
      cam.updateProjectionMatrix();
      const grade = G.renderer.postfx?.params, exposure = grade?.exposure, vignette = grade?.vignette;
      if (fog && density !== undefined) fog.density = density * (4 / h);
      if (grade) { grade.exposure = exposure * 2.2; grade.vignette = 0; }
      G.renderer.render(0);
      if (fog && density !== undefined) fog.density = density;
      if (grade) { grade.exposure = exposure; grade.vignette = vignette; }
      cam.up.set(0, 1, 0);
      cam.fov = fov;
      cam.updateProjectionMatrix();
    },

    /** Hero cannot die and Milo cannot go down. */
    god(on = true) {
      godMode = !!on;
      if (!godMode && G.player) G.player.deathless = false;
      return godMode;
    },

    /** Kill every living enemy. @returns {number} how many */
    killAll() {
      let n = 0;
      for (const e of G.enemies.slice()) if (e.alive) { e.die(G.player); n++; }
      return n;
    },

    /** Move the party to (x, z) or to a poi name. */
    teleport(x, z) {
      if (!G.level) return false;
      const p = typeof x === 'string' ? G.level.pos(x) : { x, z };
      game.teleportParty(p.x, p.z);
      G.cam.snap?.();
      return true;
    },

    /** Point the follow camera: yaw (radians, 0 looks toward +Z) and pitch. */
    look(yaw, pitch = 0.3) {
      G.cam.yaw = yaw; G.cam.pitch = pitch;
      G.cam.snap?.();
    },

    /** Force the main script's current beat to complete. @returns {string|null} its type */
    completeBeat() { return G.script.debugCompleteBeat(); },

    /** Switch the bot on or off. `menus:false` keeps it from clicking through end-of-chapter screens. */
    autopilot(on = true, o = {}) {
      if (o.menus !== undefined) bot.menus = !!o.menus;
      bot.set(on);
      return bot.enabled;
    },

    /** JSON-able snapshot of the running game. */
    state() {
      const p = G.player, m = G.halfling, s = G.script, cur = s?.main?.cur;
      let enemies = 0;
      for (const e of G.enemies) if (e.alive) enemies++;
      const stats = G.renderer?.stats ?? {};
      return {
        state: G.state, loading: game.loading, time: round1(G.time),
        chapter: G.chapter?.id ?? null, chapterIndex: game.chapterIndex,
        beat: s?.running ? s.beatIndex : null, beatType: cur?.type ?? null, beats: G.chapter?.script?.length ?? 0,
        objective: s?.running ? { text: s.objective.text, detail: s.objective.detail, progress: s.objective.progress ?? null } : null,
        script: s?.running ? s.describe() : null,
        player: p ? { x: round1(p.pos.x), y: round1(p.pos.y), z: round1(p.pos.z), hp: Math.round(p.hp), hpMax: Math.round(p.hpMax),
          stamina: Math.round(p.stamina), level: G.profile?.level ?? 1, state: p.state, alive: p.alive, potions: p.potions } : null,
        milo: m ? { x: round1(m.pos.x), z: round1(m.pos.z), hp: Math.round(m.hp), hpMax: Math.round(m.hpMax), mode: m.mode,
          downed: !!m.downed, ember: Math.round(m.ember ?? 0) } : null,
        enemies, actors: G.actors.length,
        fps, drawCalls: stats.calls ?? 0, triangles: stats.triangles ?? 0, quality: G.renderer?.quality ?? null,
        autopilot: bot.enabled, god: godMode, stuck: bot.stuck,
        prompt: G.ui?.interactPrompt ?? null,
      };
    },

    /** Everything a test run wants at the end: beat timeline, deaths, stuck reports, completion, errors. */
    report() {
      return { timeline: timeline.slice(), deaths: report.deaths.slice(), stuck: bot.stuckLog.slice(), complete: report.complete,
        errors: report.errors.slice(), frameErrors: [...game.errors.keys()], time: round1(G.time) };
    },

    /** Toggle the on-screen readout (also F3). */
    overlay(on) {
      if (!overlay) {
        overlay = document.createElement('pre');
        overlay.style.cssText = 'position:fixed;right:8px;top:8px;z-index:90;margin:0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;' +
          'color:#e9dfc8;background:rgba(0,0,0,.6);pointer-events:none;white-space:pre-wrap;max-width:46vw';
        overlay.hidden = true;
        document.body.append(overlay);
      }
      overlay.hidden = on === undefined ? !overlay.hidden : !on;
      overlayT = 0;
      return !overlay.hidden;
    },
  };

  window.addEventListener('keydown', (e) => { if (e.key === 'F3') { e.preventDefault(); api.overlay(); } });
  window.__glut = api;

  return {
    /** Called by main.js once the title screen is up: honours ?class= / ?chapter= / ?god= / ?autopilot=. */
    onBooted() {
      const auto = opts.classId || opts.chapter !== null;
      if (!auto) { resolveReady(api); return; }
      const chapter = opts.chapter ?? 0;
      api.start(opts.classId ?? 'human', chapter, { god: opts.god, autopilot: opts.autopilot, fromCheckpoint: opts.checkpoint })
        .then(() => resolveReady(api))
        .catch((err) => { console.error('[debug] start failed', err); report.errors.push(String(err?.message ?? err)); resolveReady(api); });
    },
  };
}
