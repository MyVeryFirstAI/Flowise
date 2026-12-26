// Test hooks (window.__glut) and the autopilot bot. Loaded only with ?debug=1 (dynamic import in main.js).
// The bot plays through the real input path (G.input.simulate / simulateMove), so everything it does a player
// could do too. See docs/ARCHITECTURE.md §15.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp, makeRng } from '../core/util.js';
import { CLASSES } from '../combat/classes.js';
import { grantItem, tiersForChapter } from '../combat/items.js';
import { xpNeeded } from '../combat/progression.js';
import { threatAt } from '../entities/enemy.js';
import { hazardAt, beamAt, ringEta } from '../entities/bosses.js';
import { getChapter, CHAPTERS } from '../story/chapters/index.js';

const HUNT_BEATS = { fight: true, boss: true, defend: true, survive: true };
/** Beats that run on their own: nothing the hero does makes them end sooner. */
const PASSIVE_BEATS = { title: true, say: true, wait: true, fade: true, teleport: true, npcMove: true, survive: true, cutscene: true };
const FREE_INTERACT = { chest: 'open', lorestone: 'read' };
/** Expected hero level when a chapter (story index 0–9) begins, from the table in docs/STORY.md. */
const HERO_LEVELS = [1, 3, 4, 6, 8, 10, 12, 14, 16, 18];
const STUCK_AFTER = 25;          // s of simulated play without progress before a stuck report
const STUCK_AFTER_PASSIVE = 100;
const UNSTICK_AFTER = 7;         // s without progress before the bot starts wriggling
const IGNORE_TIME = 9;           // s an enemy without a path to it is left alone
const SECRET_RANGE = 90, SECRET_TIME = 60;
const SECRET_RETRY = 12;         // s until a place without a way to it (closed gate, raised bridge) is tried again
/** The bot plays like an attentive but human player: it needs a moment and overlooks some warnings. */
const REACTION = 0.3, NOTICE = 0.88, REACT_SWING = 0.4, REACT_BOSS_SWING = 0.65;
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
    this.wriggleT = 0; this.wriggleDir = 1;
    this.swing = { key: null, t: 0, at: 0, answer: false };
    this.danger = { key: '', at: 0, missed: false };
    this.prog = { sig: '', t: 0, ax: 0, az: 0, why: '' };
    /** Option picked in choice beats (0-based, clamped to the options there are). */
    this.choice = 0;
    /** Also walk to optional triggers, chests and lore stones. */
    this.secrets = false;
    this.ignored = new WeakMap();   // enemy → clock time until which it is left alone
    this.detour = null; this.visited = new Set(); this.shut = new Map();
    /** Attack every enemy wherever it is, whatever the script says (tests that run without one). */
    this.hunt = false;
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
      this.hold('attack', false); this.hold('interact', false); this.hold('block', false);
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
      const options = G.ui.root?.querySelectorAll('.gp-choice.is-on .gp-choice__opt');
      if (options?.length) options[Math.min(this.choice, options.length - 1)].click();
      else if (!G.script.skip()) G.ui.skipDialogue?.();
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

  /** Whether the bot has become aware of an announced attack (after its reaction time; some it never sees). */
  notices(danger) {
    const d = this.danger;
    const key = `${danger.shape}|${round1(danger.x)}|${round1(danger.z)}`;
    if (key !== d.key) { d.key = key; d.at = this.clock; d.missed = danger.shape !== undefined && Math.random() > NOTICE; }
    return !d.missed && this.clock - d.at >= REACTION;
  }

  /** Get out of announced areas, pools, beams, shock rings and the eclipse. @returns {boolean} whether it is busy with that */
  avoid(player, milo, dt) {
    const p = player.pos;
    for (const e of G.enemies) {
      if (!e.alive || e.act?.def.kind !== 'eclipse' || !milo || milo.downed) continue;
      this.hold('attack', false);
      if (dist(milo.pos, p) > (milo.lightRadius ?? 5) * 0.5) this.walkTo(milo.pos.x, milo.pos.z, dt); else G.input.simulateMove(0, 0);
      return true;
    }
    const eta = ringEta(p.x, p.z);
    if (eta < 0.16 && this.dodgeT <= 0) { this.hold('attack', false); this.tap('dodge'); this.dodgeT = 0.6; return true; }
    const beam = beamAt(p.x, p.z, 1.6);
    if (beam) {                                                       // run ahead of the sweep, roll through when it catches up
      this.hold('attack', false);
      this.steer(beam.nx, beam.nz, 1);
      if (beam.d < 0.5 && this.dodgeT <= 0) { this.tap('dodge'); this.dodgeT = 0.9; }
      return true;
    }
    const danger = threatAt(p.x, p.z, 0.6) ?? hazardAt(p.x, p.z, 0.4);
    if (!danger || !this.notices(danger)) return false;
    let ax = p.x - danger.x, az = p.z - danger.z;
    if (danger.shape === 'line') { ax = Math.cos(danger.yaw); az = -Math.sin(danger.yaw); if ((p.x - danger.x) * ax + (p.z - danger.z) * az < 0) { ax = -ax; az = -az; } }
    const len = Math.hypot(ax, az);
    if (len < 0.2) { ax = Math.sin(player.yaw + 2); az = Math.cos(player.yaw + 2); } else { ax /= len; az /= len; }
    if (!G.level.isWalkable(p.x + ax * 1.5, p.z + az * 1.5, player.radius)) {        // a wall in the way: along it
      const side = G.level.isWalkable(p.x + az * 1.5, p.z - ax * 1.5, player.radius) ? 1 : -1;
      [ax, az] = [az * side, -ax * side];
    }
    this.hold('attack', false);
    this.steer(ax, az, 1);
    if (this.dodgeT <= 0 && (danger.left ?? 1) < 0.7) { this.tap('dodge'); this.dodgeT = 1.1; }
    return true;
  }

  act(player, milo, dt) {
    const p = player.pos;
    if (!this.target?.alive) this.hold('block', false);
    // 1. Leave dangerous ground.
    if (this.avoid(player, milo, dt)) return;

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
    if (beat === 'flee') return null;                 // run, do not brawl
    const hunt = this.hunt || HUNT_BEATS[beat] === true || G.script.threads?.some((t) => !t.isMain && HUNT_BEATS[t.cur?.type]);
    const reachMilo = beat === 'escort' ? 14 : 9;     // on an escort everything near Milo keeps him from walking on
    let best = null, bestScore = Infinity;
    for (const e of G.enemies) {
      if (!e.alive || this.ignored.get(e) > this.clock) continue;
      const d = dist(e.pos, player.pos);
      const dm = milo ? dist(e.pos, milo.pos) : Infinity;
      if (!hunt && d > 17 && dm > reachMilo) continue;
      let score = d;
      if (dm < 4.5) score -= 6;                     // somebody is on Milo
      if (e.isBoss) score += 5;                     // reinforcements first
      if (e.yOffset > 1.5 && player.classId !== 'elf') score += 8;   // out of reach for a blade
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
    if (this.dodgeSwing(player, foe, gap)) return;

    if (player.classId === 'elf') { this.fightRanged(player, foe, d, gap, dx, dz, dt); return; }
    const reach = (player.classDef.basic?.range ?? 2) + 0.2;
    if (gap > reach) {
      this.hold('attack', false);
      if (this.walkTo(f.x, f.z, dt, true) === false) this.ignored.set(foe, this.clock + IGNORE_TIME);
      return;
    }
    this.steer(dx, dz, 0.45);                                       // lean in: aims the swing and keeps contact
    if (this.swingT <= 0) { this.tap('attack', 2); this.swingT = 0.24; }
  }

  /** Answer a melee swing just before it lands: raise shield or blade, the elf rolls aside. @returns {boolean} busy */
  dodgeSwing(player, foe, gap) {
    const act = foe.act, swing = this.swing;
    if (act?.def.kind !== 'melee' || gap > 2.6) { swing.key = null; this.hold('block', false); return false; }
    if (swing.key !== act.def.id || act.t < swing.t) {
      swing.key = act.def.id;
      swing.answer = Math.random() < (foe.isBoss ? REACT_BOSS_SWING : REACT_SWING);
      swing.at = (act.def.windup ?? act.def.hits?.[0].windup ?? 0.5) - 0.1 - Math.random() * 0.2;
    }
    swing.t = act.t;
    if (!swing.answer || act.t < swing.at) return false;
    this.hold('attack', false);
    if (player.classId !== 'elf') {
      G.input.simulateMove(0, 0);
      this.hold('block', true);
      return true;
    }
    if (this.dodgeT > 0) return false;
    this.steer(foe.pos.z - player.pos.z, player.pos.x - foe.pos.x, 1);
    this.tap('dodge'); this.dodgeT = 1;
    swing.answer = false;
    return true;
  }

  fightRanged(player, foe, d, gap, dx, dz, dt) {
    const range = (player.classDef.basic?.range ?? 20) * 0.6;
    const sight = G.level.hasLineOfSight?.(player.pos, foe.pos) !== false;
    if (d > range || !sight) {
      this.hold('attack', false);
      if (this.walkTo(foe.pos.x, foe.pos.z, dt, true) === false) this.ignored.set(foe, this.clock + IGNORE_TIME);
      return;
    }
    if (gap < 3 && this.dodgeT <= 0 && player.stamina > 30) {         // too close: tumble away, then shoot again
      this.hold('attack', false);
      this.steer(-dx, -dz, 1);
      this.tap('dodge'); this.dodgeT = 1.6; this.nudgeT = 0;
      return;
    }
    const back = 1.5 / Math.max(0.1, d);
    if (gap < 5 && G.level.isWalkable(player.pos.x - dx * back, player.pos.z - dz * back, player.radius)) this.steer(-dx, -dz, 0.8);   // give ground
    else if (this.nudgeT <= 0) { this.nudgeT = 0.7; this.steer(dx, dz, 0.4); } else G.input.simulateMove(0, 0);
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

    // Objects the script waits for: those of the main script first, then those of triggers that are running.
    for (const t of [G.script.main, ...G.script.threads.filter((x) => !x.isMain)]) {
      const c = t?.cur;
      if (c?.type === 'puzzle' && c.objs && !c.solved) want = c.objs[c.def.order[c.step]];
      else if (c?.type === 'interact' && c.obj && !c.used) want = c.obj;
      if (want) break;
    }
    if (want) {
      if (prompt && it === want) { G.input.simulateMove(0, 0); this.tap('interact'); return; }
      goal = want;
    } else if (prompt && it && FREE_INTERACT[it.type] && !it.state?.[FREE_INTERACT[it.type]] && this.swingT <= 0) {
      this.tap('interact'); this.swingT = 0.8;                       // chests and lore stones on the way
    }

    if (!goal && this.secrets && !HUNT_BEATS[b?.type] && b?.type !== 'escort' && b?.type !== 'flee') goal = this.pickDetour(p);
    if (!goal && milo && b?.type === 'escort') goal = milo.pos;       // he only walks while the hero stays close
    goal ??= G.script.shownMarker;
    if (!goal && milo && (b?.type === 'defend' || dist(milo.pos, p) > 9)) goal = milo.pos;
    if (!goal) { G.input.simulateMove(0, 0); this.prog.why = `kein Ziel (Beat ${b?.type ?? 'keiner'})`; return; }
    const gx = goal.x, gz = goal.z;
    const stop = want ? 1.2 : b?.type === 'escort' || goal === milo?.pos ? 3 : 0.8;
    if (Math.hypot(gx - p.x, gz - p.z) <= stop) { G.input.simulateMove(0, 0); this.prog.why = `am Ziel, wartet (Beat ${b?.type ?? 'keiner'})`; return; }
    this.walkTo(gx, gz, dt);
  }

  /** Optional places (triggers not fired yet, closed chests, unread lore stones) within reach of the route, one at a time. */
  pickDetour(p) {
    if (this.places !== G.level) { this.places = G.level; this.detour = null; this.visited.clear(); this.shut.clear(); }   // ids repeat from chapter to chapter
    const cur = this.detour;
    if (cur) {
      const obj = cur.obj, open = obj ? !obj.state?.[FREE_INTERACT[obj.type]] : cur.trigger.armed;
      if (open && this.clock < cur.until) return cur;
      this.detour = null;
    }
    const spots = [];
    for (const t of G.script.triggers) if (t.armed) spots.push({ key: `trigger ${t.id}`, x: t.x, z: t.z, trigger: t });
    for (const o of Object.values(G.level.objects)) {
      if (FREE_INTERACT[o.type] && o.prompt && !o.state?.[FREE_INTERACT[o.type]]) spots.push({ key: `object ${o.id}`, x: o.x, z: o.z, obj: o });
    }
    let best = null, bestD = SECRET_RANGE;
    for (const s of spots) {
      const d = dist(s, p);
      if (d < bestD && !this.visited.has(s.key) && !(this.shut.get(s.key) > this.clock)) { bestD = d; best = s; }
    }
    if (!best) return null;
    if (!G.level.findPath(p, best)) { this.shut.set(best.key, this.clock + SECRET_RETRY); return null; }
    this.visited.add(best.key);
    best.until = this.clock + SECRET_TIME;
    return (this.detour = best);
  }

  /**
   * Walk to a point along the nav path; `direct` skips path finding when the way is clear.
   * @returns {boolean} false when there is no way to the point
   */
  walkTo(x, z, dt, direct = false) {
    const p = G.player.pos, r = this.route, level = G.level;
    const d = Math.hypot(x - p.x, z - p.z);
    this.prog.why = `unterwegs nach (${round1(x)}, ${round1(z)})`;
    if (this.wriggleT > 0) {                                           // unstick: slide sideways for a moment
      this.steer((z - p.z) * this.wriggleDir, -(x - p.x) * this.wriggleDir, 1);
      return true;
    }
    if (d < 2.5 || (direct && level.walkableLine?.(p, { x, z }))) { this.steer(x - p.x, z - p.z, 1); r.pts = null; r.failed = false; return true; }
    r.t -= dt;
    if (!r.pts || r.t <= 0 || Math.hypot(r.gx - x, r.gz - z) > 2.5) {
      r.pts = level.findPath(p, { x, z });
      r.i = 1; r.gx = x; r.gz = z; r.t = clamp(d / 40, 1.2, 4);      // long routes are searched less often
      r.failed = !r.pts;
    }
    if (r.failed) this.prog.why = `kein Pfad nach (${round1(x)}, ${round1(z)})`;
    const pts = r.pts;
    if (!pts || pts.length < 2) { this.steer(x - p.x, z - p.z, 1); return !r.failed; }
    while (r.i < pts.length - 1 && Math.hypot(pts[r.i].x - p.x, pts[r.i].z - p.z) < 1.3) r.i++;
    const w = pts[Math.min(r.i, pts.length - 1)];
    this.steer(w.x - p.x, w.z - p.z, 1);
    return true;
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
    const o = s.objective ?? {}, beat = s.main?.cur;
    const limit = PASSIVE_BEATS[beat?.type] ? STUCK_AFTER_PASSIVE : STUCK_AFTER;
    const sig = `${s.beatIndex}|${beat?.path}|${Math.round((o.progress ?? 0) * 50)}|${alive}|${Math.round(hp / 4)}|${G.halfling?.downed}`;
    const moved = Math.hypot(p.x - pr.ax, p.z - pr.az) > 3;
    if (sig !== pr.sig || moved) {
      pr.sig = sig; pr.t = 0; pr.ax = p.x; pr.az = p.z;
      if (this.stuck) this.stuck = null;
      return;
    }
    pr.t += dt;
    if (pr.t > UNSTICK_AFTER && this.wriggleT < -2.5) { this.wriggleT = 0.9; this.wriggleDir = -this.wriggleDir; this.route.pts = null; }
    if (pr.t > limit && !this.stuck) {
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
  if (G.renderer?.three) G.renderer.three.debug.checkShaderErrors = true;      // slow, but broken shaders show up in the tools
  const bot = new Autopilot();
  const timeline = [];
  const report = { deaths: [], complete: null, errors: [] };
  const metrics = { damage: 0, potions: 0, miloDamage: 0, miloDowns: 0, kills: 0 };
  const systemRandom = Math.random;
  let godMode = false, lastBeat = '', lastPotions = 0, frames = 0, fps = 0, fpsT = performance.now();
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  let overlay = null, overlayT = 0;

  game.autoPause = false;

  G.events.on('chapter:failed', (e) => report.deaths.push({ t: round1(G.time), reason: e?.reason, beat: G.script.describe() }));
  G.events.on('chapter:complete', (e) => { report.complete = { t: round1(G.time), stats: e?.stats ?? null }; });
  G.events.on('chapter:loaded', () => { lastBeat = ''; });
  G.events.on('actor:damaged', (e) => {
    if (e.target === G.player) metrics.damage += e.amount / G.player.hpMax;
    else if (e.target === G.halfling) metrics.miloDamage += e.amount / G.halfling.hpMax;
  });
  G.events.on('actor:died', (e) => { if (e.actor.faction === 'enemy') metrics.kills++; });
  G.events.on('halfling:downed', () => { metrics.miloDowns++; });
  window.addEventListener('error', (e) => report.errors.push(e.message));
  window.addEventListener('unhandledrejection', (e) => report.errors.push(String(e.reason?.message ?? e.reason)));

  function noteBeat() {
    const s = G.script;
    if (!s?.running) return;
    const cur = s.main?.cur;
    const key = `${s.chapter?.id}:${s.beatIndex}:${cur?.type}`;
    if (key === lastBeat || !cur) return;
    lastBeat = key;
    timeline.push({ t: round1(G.time), chapter: s.chapter?.id, beat: s.beatIndex, type: cur.type, text: cur.def?.text ?? cur.def?.id ?? '',
      metrics: readMetrics() });
  }

  /** Running totals; the damage of hero and Milo in shares of a full hit point bar. */
  function readMetrics() {
    const round2 = (v) => Math.round(v * 100) / 100;
    return { ...metrics, damage: round2(metrics.damage), miloDamage: round2(metrics.miloDamage) };
  }

  function countPotions() {
    const n = G.player?.potions ?? 0;
    if (n < lastPotions) metrics.potions += lastPotions - n;
    lastPotions = n;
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
      countPotions();
      noteBeat();
      drawOverlay(now);
    },
  };

  /** Put a fresh profile for `classId` in place, with the level and equipment expected at the start of the chapter. */
  function prepareProfile(classId, chapter, o) {
    const cls = CLASSES[classId] ?? CLASSES.human;
    G.save.clear();
    const profile = G.profile;
    profile.classId = cls.id;
    profile.difficulty = o.difficulty ?? opts.difficulty ?? 'normal';
    G.save.stampNewGame(profile);
    for (const id of [cls.weapon, cls.armor]) if (id) grantItem(id, { silent: true });
    const story = CHAPTERS.indexOf(chapter);
    const level = clamp(Math.round(o.level ?? HERO_LEVELS[story] ?? 1), 1, 20);
    profile.level = level;
    profile.xp = 0;
    profile.skillPoints = level - 1;
    for (let guard = 0; profile.skillPoints > 0 && guard < 60; guard++) {      // spend points top-down through the tree
      const node = cls.skillTree.find((n) => G.progression.canSpend(n.id));
      if (!node) break;
      profile.skills[node.id] = (profile.skills[node.id] ?? 0) + 1;
      profile.skillPoints--;
    }
    // Gear of a normal playthrough: what the chapters before this one handed out.
    // (chest and script rewards of this chapter itself are still missing, or finding them would count as duplicates)
    const index = o.gear ?? (story >= 0 ? story : HERO_LEVELS.findLastIndex((l) => l <= level));
    if (index > 0) {
      const tiers = { ...tiersForChapter(index) };
      if (o.gear === undefined && story >= 0) {
        for (const [, slot, tier] of JSON.stringify([chapter.props, chapter.script, chapter.triggers]).matchAll(/"(weapon|armor)_t(\d)"/g)) {
          tiers[slot] = Math.max(1, Math.min(tiers[slot], Number(tier) - 1));
        }
      }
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
     * @param {{quality?:string, difficulty?:string, level?:number, gear?:number, potions?:number, god?:boolean,
     *   autopilot?:boolean, fromCheckpoint?:boolean, checkpoint?:string, flags?:object, seed?:number}} [o] gear: story index
     *   (0–9) whose usual equipment the hero wears; checkpoint: id of a checkpoint of the chapter to resume at with a
     *   fresh hero; flags: story flags set beforehand; seed: makes the run repeatable by replacing Math.random
     */
    async start(classId = 'human', chapter = 0, o = {}) {
      const ref = typeof chapter === 'string' && /^\d+$/.test(chapter) ? Number(chapter) : chapter;
      const def = getChapter(ref);
      if (!def) throw new Error(`unknown chapter "${chapter}"`);
      if (o.quality) { G.settings.quality = o.quality; G.renderer.setQuality(o.quality); }
      Math.random = o.seed === undefined ? systemRandom : makeRng(o.seed);
      bot.set(false);
      timeline.length = 0; report.deaths.length = 0; report.complete = null; bot.stuckLog.length = 0; bot.visited.clear(); bot.shut.clear();
      for (const key in metrics) metrics[key] = 0;
      G.time = 0; lastPotions = 0; report.errors.length = 0; game.errors.clear();
      game.token++;                          // abandon the title flow that is waiting for a menu choice
      G.ui.destroy();                        // … and take its open screens down with it
      G.ui.init();
      if (!o.fromCheckpoint || !G.profile?.classId) prepareProfile(classId, def, o);
      Object.assign(G.profile.flags, o.flags);
      if (o.checkpoint) {
        const beat = def.script.findIndex((b) => b.do === 'checkpoint' && b.id === o.checkpoint);
        if (beat < 0) throw new Error(`chapter "${def.id}" has no checkpoint "${o.checkpoint}"`);
        G.profile.checkpoint = { id: o.checkpoint, beat, flags: { ...o.flags } };
      }
      await game.loadChapter(ref, { fromCheckpoint: !!o.fromCheckpoint || !!o.checkpoint });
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

    /** Finish running changes of light, sky and fog; stepping without drawing leaves them where they began. */
    finishEnv() {
      if (!G.script?.running) return;
      G.renderer.applyEnv?.(G.script.env, 0);
      G.sky?.applyEnv?.(G.script.env, 0);
    },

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
      const roofs = [];                      // a cave is looked at without its ceiling
      G.level?.root.traverse((m) => { if (m.name === 'terrainCeiling' && m.visible) { m.visible = false; roofs.push(m); } });
      if (roofs.length && fog && density !== undefined) fog.density = 0.4 / h;
      const lamp = roofs.length ? new THREE.AmbientLight(0xffffff, 3) : null;
      if (lamp) G.scene.add(lamp);
      G.renderer.render(0);
      for (const m of roofs) m.visible = true;
      if (lamp) G.scene.remove(lamp);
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

    /**
     * Switch the bot on or off.
     * @param {boolean} [on] @param {{menus?:boolean, choice?:number, secrets?:boolean, hunt?:boolean}} [o] menus:false keeps it
     *   from clicking through end-of-chapter screens; the rest see the fields of Autopilot
     */
    autopilot(on = true, o = {}) {
      for (const key of ['menus', 'choice', 'secrets', 'hunt']) if (o[key] !== undefined) bot[key] = o[key];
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

    /** Everything a test run wants at the end: beat timeline, deaths, stuck reports, completion, totals, errors. */
    report() {
      return { timeline: timeline.slice(), deaths: report.deaths.slice(), stuck: bot.stuckLog.slice(), complete: report.complete,
        metrics: readMetrics(),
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
