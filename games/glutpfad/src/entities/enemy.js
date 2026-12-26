// Enemy AI: perception, target choice, attack tokens, steering, path following and the archetype behaviours.
//
// An attack (and a boss pattern, see bosses.js) is data. ATTACK_KINDS turns one definition into a timeline
// {steps:[{t, fn}], dur, tick?, end?, ready?}; the enemy plays a timeline step by step, so every attack is the same
// readable sequence: telegraph → strike → recovery. The archetype brains in BRAINS only decide where to move and
// when to start which attack.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { angleDiff, clamp, clamp01, damp, dampAngle, yawOf } from '../core/util.js';
import { Actor } from './actor.js';
import { CREATURE_DIMENSIONS } from './creatures/dims.js';
import { ENEMY_TYPES, ELITE, scaleStats, difficultyOf } from './enemyTypes.js';

const FAR_DIST = 45;              // beyond this distance to the player an enemy only thinks at ~5 Hz
const FAR_STEP = 0.2;
const TOKEN_HOLD = 2.5;           // s an attack slot stays reserved while its owner closes in
const PACK_ALERT_RADIUS = 12;
const MILO_SHARE = 0.4;           // at most this share of the hunting enemies goes for Milo
const STALL_TIME = 8;             // s a hunter may be unable to reach its target before it reappears near it
const AMBUSH_GAP = 5;             // s between two stabs from behind on the same target
const WALL_PROBE = 1.4;           // m an enemy looks ahead for walls while it circles or backs off
const WALL_TURNS = [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6];
const VOICE_GAP_MS = 450;
const SWING_CLIPS = ['attack1', 'attack2', 'attack3'];
const TELE_COLOR = 0xff4a3a;
const STAGGER_GRACE = 1.4;        // s after a stagger in which an enemy cannot be staggered again (no stun-lock)
const UTILITY = 1, COMBAT = 2;

const tmpFrom = new THREE.Vector3(), tmpDir = new THREE.Vector3(), tmpPos = new THREE.Vector3();
const sfxOpts = { pos: null };
const fxOpts = { count: 10, scale: 1 };
const ringOpts = { r0: 0.3, r1: 3, dur: 0.35, color: 0xffd0a0 };
const teleOpts = { x: 0, z: 0, r: 1, dur: 1, shape: 'circle', yaw: 0, arc: 1, width: 1, length: 1, color: TELE_COLOR };
const arcOpts = { range: 2, arc: 1.6, damage: 0, kind: 'phys', knockback: 0, stagger: 0, status: null, heavy: false };
const hitOpts = { amount: 0, kind: 'phys', knockback: 0, stagger: 0, status: null, dir: null, heavy: false, melee: true };
const aoeOpts = { x: 0, z: 0, r: 1, damage: 0, kind: 'phys', faction: 'enemy', source: null, delay: 0, telegraph: true, knockback: 0,
  stagger: 0, status: null, shape: 'circle', yaw: 0, arc: 1, width: 2, length: 2, heavy: true, color: undefined };
const shotOpts = { kind: 'arrow', from: null, dir: null, target: null, speed: 20, gravity: 0, damage: 0, dmgKind: undefined, faction: 'enemy',
  source: null, status: null, stagger: 0, knockback: 0, spread: 0, scale: 1, aoe: null, life: undefined, homing: 0, lead: 0 };

let lastPathAt = -1, lastVoiceMs = -1e9;
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// ───────────────────────────────────────────── navigation ─────────────────────────────────────────────

/**
 * Walks an actor toward a goal: straight while the ground in between is walkable, along G.level.findPath otherwise or
 * when the actor got stuck. A path is kept until its goal moves or the actor gets stuck; at most one search per frame
 * for everybody.
 */
export class Navigator {
  /** @param {object} actor */
  constructor(actor) {
    this.actor = actor;
    this.path = null; this.index = 0;
    this.timer = Math.random() * 0.5;
    /** Unit direction of the last steer() call. */
    this.dx = 0; this.dz = 0;
    /** True while the last search found no way to the goal. */
    this.blocked = false;
    /** Metres the owner tried to walk since the last check (owners add to it). */
    this.wanted = 0;
    this.lastX = actor.pos.x; this.lastZ = actor.pos.z;
    this.goal = { x: 0, z: 0 };
  }

  /** Forget the current path (after teleports). */
  reset() {
    this.path = null; this.wanted = 0; this.blocked = false; this.timer = 0;
    this.lastX = this.actor.pos.x; this.lastZ = this.actor.pos.z;
  }

  /**
   * Compute the direction to walk in (this.dx, this.dz) to reach (x, z).
   * @returns {number} straight-line distance to the goal
   */
  steer(x, z, dt) {
    const p = this.actor.pos, L = G.level, goal = this.goal;
    goal.x = x; goal.z = z;
    const dist = Math.hypot(x - p.x, z - p.z);
    this.timer -= dt;
    if (this.timer <= 0 && G.time !== lastPathAt) {
      this.timer = 0.5 + Math.random() * 0.1;
      const moved = Math.hypot(p.x - this.lastX, p.z - this.lastZ);
      const stuck = this.wanted > 0.8 && moved < this.wanted * 0.25;
      this.lastX = p.x; this.lastZ = p.z; this.wanted = 0;
      const clear = L?.walkableLine ? L.walkableLine(p, goal) : L?.hasLineOfSight?.(p, goal) !== false;
      const end = this.path?.[this.path.length - 1];
      const valid = !!end && !stuck && Math.hypot(end.x - x, end.z - z) < 1.5;       // the goal has hardly moved
      if (dist > 1.5 && (!clear || stuck) && !valid && L?.findPath) {
        lastPathAt = G.time;
        const path = L.findPath(p, goal);
        this.blocked = !path;
        if (path && path.length > 1) { this.path = path; this.index = 1; } else this.path = null;
      } else if (clear && !stuck) { this.path = null; this.blocked = false; }
    }
    let tx = x, tz = z;
    const path = this.path;
    if (path) {
      while (this.index < path.length - 1 && Math.hypot(path[this.index].x - p.x, path[this.index].z - p.z) < 0.8) this.index++;
      tx = path[this.index].x; tz = path[this.index].z;
    }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d > 1e-3) { this.dx = dx / d; this.dz = dz / d; } else { this.dx = 0; this.dz = 0; }
    return dist;
  }
}

// ───────────────────────────────────────────── attack tokens ─────────────────────────────────────────────

const tokens = new WeakMap();    // target actor → {melee: Enemy[], ranged: Enemy[]}

/** How many enemies may attack a target at once: two blades and one shot, two shots while nobody crosses blades with it. */
function tokenLimit(target, slot, rec) {
  const hard = G.profile?.difficulty === 'hard';
  if (slot === 'ranged') return hard || rec.melee.length < 2 ? 2 : 1;
  if (target.isHalfling) return 1;
  return hard ? 3 : 2;
}

/** Reserve one of the limited attack slots on `target`. @returns {boolean} whether the enemy may attack */
function acquireToken(e, target, slot) {
  let rec = tokens.get(target);
  if (!rec) { rec = { melee: [], ranged: [] }; tokens.set(target, rec); }
  const list = rec[slot];
  if (e.tokenList === list) { e.tokenT = TOKEN_HOLD; return true; }
  releaseToken(e);
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i];
    if (!h.alive || h.tokenList !== list || (h.act === null && h.tokenT <= 0)) { list.splice(i, 1); if (h.tokenList === list) h.tokenList = null; }
  }
  if (list.length >= tokenLimit(target, slot, rec)) return false;
  list.push(e);
  e.tokenList = list; e.tokenT = TOKEN_HOLD;
  return true;
}

function releaseToken(e) {
  const list = e.tokenList;
  if (!list) return;
  e.tokenList = null; e.tokenT = 0;
  const i = list.indexOf(e);
  if (i >= 0) list.splice(i, 1);
}

const releaseStep = (e) => releaseToken(e);

// ───────────────────────────────────────────── announced danger ─────────────────────────────────────────────

const MAX_THREATS = 32;
const threats = [];             // pooled {left, shape, x, z, r, yaw, arc, width, length}

/**
 * Remember a ground area an enemy has announced (the telegraph of a pending area attack) for `dur` seconds.
 * Milo reads these to get out of the way.
 */
export function noteThreat(shape, x, z, r, yaw, arc, width, length, dur) {
  let t = null;
  for (let i = 0; i < threats.length; i++) if (threats[i].left <= 0) { t = threats[i]; break; }
  if (!t) {
    if (threats.length < MAX_THREATS) { t = { left: 0 }; threats.push(t); }
    else { t = threats[0]; for (let i = 1; i < threats.length; i++) if (threats[i].left < t.left) t = threats[i]; }
  }
  t.left = dur; t.shape = shape; t.x = x; t.z = z; t.r = r; t.yaw = yaw; t.arc = arc; t.width = width; t.length = length;
}

/** Let the announced areas run out (called once per frame by Milo, who is in every chapter). */
export function ageThreats(dt) {
  for (let i = 0; i < threats.length; i++) if (threats[i].left > 0) threats[i].left -= dt;
}

/**
 * The announced area that covers a point, if any.
 * @param {number} x @param {number} z @param {number} [pad=0] extra margin in metres
 * @returns {{shape:string, x:number, z:number, r:number, yaw:number, width:number, length:number, left:number}|null}
 */
export function threatAt(x, z, pad = 0) {
  for (let i = 0; i < threats.length; i++) {
    const t = threats[i];
    if (t.left <= 0) continue;
    const dx = x - t.x, dz = z - t.z;
    if (t.shape === 'line') {
      const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw);
      const along = dx * fx + dz * fz;
      if (along >= -pad && along <= t.length + pad && Math.abs(dx * fz - dz * fx) <= t.width * 0.5 + pad) return t;
      continue;
    }
    const d = Math.hypot(dx, dz);
    if (d > t.r + pad) continue;
    if (t.shape !== 'cone' || d < 0.5 || Math.abs(angleDiff(t.yaw, yawOf(dx, dz))) <= t.arc * 0.5 + 0.2) return t;
  }
  return null;
}

// ───────────────────────────────────────────── attack helpers ─────────────────────────────────────────────

/** Aim the running action at its target: fills a.tx/tz, a.yaw and a.dir. `lead` (s) predicts the target's movement. */
export function aimAct(e, a, lead = 0) {
  const t = a.target;
  if (t) {
    a.tx = t.pos.x + (t.vel?.x ?? 0) * lead; a.tz = t.pos.z + (t.vel?.z ?? 0) * lead;
  } else { a.tx = e.pos.x + Math.sin(e.yaw) * 4; a.tz = e.pos.z + Math.cos(e.yaw) * 4; }
  const dx = a.tx - e.pos.x, dz = a.tz - e.pos.z, d = Math.hypot(dx, dz);
  a.dist = d;
  if (d > 1e-3) { a.dir.x = dx / d; a.dir.z = dz / d; a.yaw = yawOf(dx, dz); } else { a.dir.x = Math.sin(e.yaw); a.dir.z = Math.cos(e.yaw); a.yaw = e.yaw; }
}

/**
 * Ground warning without damage; cancelled automatically when the action is interrupted. `quiet` keeps it out of
 * the announced areas Milo runs from (markers that show where it is safe).
 */
export function addTelegraph(a, shape, x, z, yaw, dur, r, width, length, color, arc, quiet = false) {
  const o = teleOpts;
  o.shape = shape; o.x = x; o.z = z; o.yaw = yaw; o.dur = dur; o.r = r; o.width = width; o.length = length; o.arc = arc ?? 1;
  o.color = color ?? TELE_COLOR;
  if (!quiet) noteThreat(shape, x, z, r, yaw, o.arc, width, length, dur);
  const h = G.fx?.telegraph?.(o);
  if (h) a.handles.push(h);
}

/**
 * Delayed area attack through G.combat.aoe (it draws the telegraph and deals the damage); cancelled when the action
 * is interrupted. `spec` supplies damage (× atk), dmgKind, knockback, stagger, status, color.
 */
export function addAoe(e, a, spec, shape, x, z, r, delay, yaw = 0, arc = 1, width = 2, length = r) {
  const o = aoeOpts;
  o.x = x; o.z = z; o.r = r; o.delay = delay; o.shape = shape; o.yaw = yaw; o.arc = arc; o.width = width; o.length = length;
  o.damage = e.stats.atk * (spec.damage ?? 1); o.kind = spec.dmgKind ?? 'phys'; o.faction = e.faction; o.source = e;
  o.knockback = spec.knockback ?? 4; o.stagger = spec.stagger ?? 20; o.status = e.statusSpec(spec.status);
  o.telegraph = delay > 0; o.color = spec.color;
  if (delay > 0) noteThreat(shape, x, z, r, yaw, arc, width, length, delay);
  const h = G.combat?.aoe(o);
  if (h && delay > 0) a.handles.push(h);
}

/** Melee hit in front of the enemy. `h` overrides fields of `def` for one hit of a string. */
export function strikeArc(e, def, h, reach, arc) {
  const o = arcOpts;
  o.range = reach; o.arc = arc;
  o.damage = e.stats.atk * (h.damage ?? def.damage ?? 1);
  o.kind = h.dmgKind ?? def.dmgKind ?? 'phys';
  o.knockback = h.knockback ?? def.knockback ?? 1.5;
  o.stagger = h.stagger ?? def.stagger ?? 8;
  o.status = e.statusSpec(h.status ?? def.status);
  o.heavy = !!(h.heavy ?? def.heavy);
  return G.combat?.meleeArc(e, o);
}

/** Damage one actor touched during a dash. */
function strikeContact(e, a, def, t) {
  const o = hitOpts;
  o.amount = e.stats.atk * (def.damage ?? 1); o.kind = def.dmgKind ?? 'phys'; o.knockback = def.knockback ?? 3; o.stagger = def.stagger ?? 12;
  o.status = e.statusSpec(def.status); o.dir = a.dir; o.heavy = !!def.heavy;
  G.combat?.damage(e, t, o);
}

/**
 * Launch a projectile from the enemy. With `locked` it flies along the action's locked aim (dodgeable by stepping
 * aside), otherwise it is aimed at the target at this moment.
 */
export function shoot(e, a, def, locked, spread = 0, yawOffset = 0) {
  const o = shotOpts, t = a.target?.alive ? a.target : null;
  tmpFrom.set(e.pos.x + a.dir.x * 0.5, e.pos.y + e.yOffset + e.height * 0.7, e.pos.z + a.dir.z * 0.5);
  const speed = def.speed ?? 20, g = def.gravity ?? 0;
  if (locked || !t) {
    const ty = t ? t.pos.y + (t.yOffset ?? 0) + t.height * 0.55 : tmpFrom.y;
    let dx = a.tx - tmpFrom.x, dz = a.tz - tmpFrom.z;
    if (yawOffset !== 0) {
      const c = Math.cos(yawOffset), s = Math.sin(yawOffset), x = dx;
      dx = x * c + dz * s; dz = dz * c - x * s;
    }
    tmpDir.set(dx, ty - tmpFrom.y, dz);
    const time = tmpDir.length() / speed;
    tmpDir.y += 0.5 * g * time * time;
    o.dir = tmpDir; o.target = null;
  } else { o.dir = null; o.target = t; }
  o.kind = def.projectile ?? 'arrow'; o.from = tmpFrom; o.speed = speed; o.gravity = g;
  o.damage = e.stats.atk * (def.damage ?? 1); o.dmgKind = def.dmgKind; o.faction = e.faction; o.source = e;
  o.status = e.statusSpec(def.status); o.stagger = def.stagger ?? 6; o.knockback = def.knockback ?? 1;
  o.spread = spread; o.scale = def.scale ?? 1; o.aoe = def.aoe ?? null; o.life = def.life; o.homing = def.homing ?? 0; o.lead = def.lead ?? 0.3;
  G.projectiles?.spawn(o);
}

/** Particle burst at an actor's chest (or feet with `ground`). */
export function burstAt(actor, type, count = 10, scale = 1, ground = false) {
  if (!type || !G.fx?.burst) return;
  tmpPos.set(actor.pos.x, actor.pos.y + (ground ? 0.1 : (actor.yOffset ?? 0) + actor.height * 0.55), actor.pos.z);
  fxOpts.count = count; fxOpts.scale = scale;
  G.fx.burst(type, tmpPos, fxOpts);
}

/** Particle burst and optional shock ring on the ground at (x, z). */
export function burstGround(x, z, type, count = 12, scale = 1, ring = 0, color = 0xffd0a0) {
  const fx = G.fx;
  if (!fx) return;
  tmpPos.set(x, (G.level?.heightAt?.(x, z) ?? 0) + 0.1, z);
  if (type && fx.burst) { fxOpts.count = count; fxOpts.scale = scale; fx.burst(type, tmpPos, fxOpts); }
  if (ring > 0 && fx.ring) { ringOpts.r1 = ring; ringOpts.color = color; fx.ring(tmpPos, ringOpts); }
}

/** Camera shake that fades with the distance to the player. */
export function shakeNear(actor, strength, dur = 0.3) {
  const p = G.player;
  if (!p || !G.cam?.shake) return;
  const d = Math.hypot(p.pos.x - actor.pos.x, p.pos.z - actor.pos.z);
  if (d < 22) G.cam.shake(strength * (1 - d / 22), dur);
}

/**
 * Teleport an enemy relative to a target. mode: 'away' (same side, `dist` from the target), 'behind', 'flank' or
 * 'home'. Only walkable spots inside the enemy's arena are used.
 * @returns {boolean} whether a spot was found
 */
export function relocate(e, target, mode, dist) {
  const L = G.level;
  const tx = mode === 'home' || !target ? e.home.x : target.pos.x, tz = mode === 'home' || !target ? e.home.z : target.pos.z;
  let base = yawOf(e.pos.x - tx, e.pos.z - tz) + (Math.random() - 0.5) * 1.6;
  if (mode === 'behind') base = (target?.yaw ?? 0) + Math.PI;
  else if (mode === 'flank') base = (target?.yaw ?? 0) + (Math.random() < 0.5 ? 1 : -1) * Math.PI * 0.5;
  const reach = mode === 'home' ? 0 : dist;
  for (let i = 0; i < 9; i++) {
    const ang = base + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.7;
    const x = tx + Math.sin(ang) * reach, z = tz + Math.cos(ang) * reach;
    if (L?.isWalkable && !L.isWalkable(x, z, e.radius)) continue;
    if (e.arena > 0 && Math.hypot(x - e.home.x, z - e.home.z) > e.arena) continue;
    if (target && L?.walkableLine && !L.walkableLine(target.pos, { x, z }) && !L.findPath(target.pos, { x, z })) continue;
    e.teleport(x, z, target ? yawOf(target.pos.x - x, target.pos.z - z) : e.yaw);
    e.rig?.resetMotion?.();
    e.nav.reset();
    return true;
  }
  return false;
}

/** Spawn a reinforcement next to its summoner (no rewards, hunts at once). @returns {object|null} */
export function spawnAdd(e, typeId, x, z) {
  const opts = { level: e.level, aggro: 'hunt', group: e.pack, yaw: e.yaw };
  let add = null;
  if (G.game?.spawnEnemy) add = G.game.spawnEnemy(typeId, x, z, opts);
  else { add = createEnemy(typeId, x, z, opts); G.game?.addActor?.(add); }
  if (!add) return null;
  add.noReward = true;
  e.minions.push(add);
  burstAt(add, 'shadow', 12, 1);
  return add;
}

/** Spawn `count` reinforcements of a type on a ring around the summoner. */
export function summonRing(e, typeId, count, radius = 2.6) {
  const L = G.level, base = Math.random() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const ang = base + (i / count) * Math.PI * 2;
    let x = e.pos.x + Math.sin(ang) * (radius + e.radius), z = e.pos.z + Math.cos(ang) * (radius + e.radius);
    if (L?.isWalkable && !L.isWalkable(x, z, 0.5)) { x = e.pos.x; z = e.pos.z; }
    spawnAdd(e, typeId, x, z);
  }
}

// ───────────────────────────────────────────── attack kinds ─────────────────────────────────────────────

/** Attack slot an attack kind competes for (kinds without an entry are free: buffs, summons, blinks, bursts). */
const SLOT = { melee: 'melee', lunge: 'melee', charge: 'melee', dive: 'melee', slam: 'melee', backstab: 'melee', shot: 'ranged', volley: 'ranged' };

function trackTick(e, a, dt) {
  const t = a.target;
  if (t?.alive && a.t < a.track) e.faceTowards(t.pos.x, t.pos.z, dt, 9);
  if (a.t < a.stepUntil && e.canMove) {
    const gap = t ? e.distanceTo(t) - t.radius - e.radius : 0;
    if (gap > a.reach * 0.5) e.moveBy(Math.sin(e.yaw) * a.stepV * dt, Math.cos(e.yaw) * a.stepV * dt);
  }
}

/** Lunge (pounce on the target), charge (run a full line, knock everything aside) and dive (swoop from the air). */
function dashKind(mode) {
  return (def) => {
    const wind = def.windup ?? 0.6, dash = def.dash ?? 7, speed = def.speed ?? 14, width = def.width ?? 1.6;
    const run = dash / speed, recover = def.recover ?? 0.8, clip = def.clip ?? (mode === 'lunge' ? 'pounce' : mode === 'dive' ? 'dive' : 'attack1');
    const steps = [
      { t: 0, fn(e, a) {
        e.yaw = a.yaw;
        a.len = mode === 'charge' ? dash : mode === 'dive' ? Math.max(dash, a.dist + 3) : clamp(a.dist + 1.2, 3, dash);
        addTelegraph(a, 'line', e.pos.x, e.pos.z, a.yaw, wind, a.len, width, a.len + e.radius, def.color);
        // A clip with a 'start' mark holds its own wind-up; otherwise a wind-up pose, then the strike clip.
        a.flag = !def.runClip && e.playWind(clip, wind);
        if (!a.flag) { if (mode === 'charge') e.playFit(def.windClip ?? 'taunt', wind); else e.playLoop(def.windClip ?? (mode === 'dive' ? 'idle' : 'crouch')); }
        e.voice();
      } },
      { t: wind, fn(e, a) {
        a.left = a.len; a.v = e.yOffset;
        if (def.armor !== false) e.superArmor = true;
        const time = Math.max(0.2, a.len / speed);
        if (def.runClip) e.playLoop(def.runClip);
        else if (a.flag) e.launchClip(clip, time);
        else e.playFit(clip, time * 0.8);
        e.sfx(def.sfx ?? 'swing_heavy');
      } },
      { t: wind + run + Math.min(recover, 0.4), fn: releaseStep },
    ];
    function tick(e, a, dt) {
      if (a.left <= 0) return;
      const step = Math.min(a.left, speed * dt);
      const px = e.pos.x, pz = e.pos.z;
      if (e.canMove) e.moveBy(a.dir.x * step, a.dir.z * step);
      a.left -= step;
      const k = 1 - a.left / a.len;
      // A diver with `low` stays near the ground after the swoop (its brain keeps it there for a while).
      if (mode === 'dive') e.yOffset = Math.max(Math.min(0.25, a.v), a.v * (1 - Math.sin((def.low ? Math.min(k, 0.5) : k) * Math.PI)));
      else if (mode === 'lunge') e.yOffset = Math.sin(k * Math.PI) * (def.hop ?? 0.45);
      const actors = G.actors, combat = G.combat;
      for (let i = 0; i < actors.length; i++) {
        const t = actors[i];
        if (!combat?.isHostile(e, t) || a.hits.includes(t)) continue;
        if (Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) > e.radius + t.radius + (def.contact ?? 0.45)) continue;
        if (mode === 'dive' && e.yOffset > t.height + 0.4) continue;
        a.hits.push(t);
        strikeContact(e, a, def, t);
        if (mode === 'lunge') a.left = Math.min(a.left, 0.5);
      }
      const blocked = Math.hypot(e.pos.x - px, e.pos.z - pz) < step * 0.3 && step > 1e-4;
      if (a.left <= 0 || blocked) {
        a.left = 0;
        e.superArmor = false;
        if (mode === 'lunge') e.yOffset = 0;
        if (blocked && def.stumble && !a.hits.length) {       // ran into a wall: a long opening for the player
          burstAt(e, 'dust', 10, 1.2, true);
          e.sfx('hit_stone');
          e.stagger(def.stumble);
        }
      }
    }
    return { steps, dur: wind + run + recover, tick, end(e) { if (mode === 'lunge') e.yOffset = 0; } };
  };
}

/** Builders: attack definition → timeline. bosses.js adds its pattern kinds to this table. */
export const ATTACK_KINDS = {
  /** One swing or a string of swings; the facing locks shortly before each hit. */
  melee(def) {
    const hits = def.hits ?? [def];
    const steps = [];
    let t = 0;
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const wind = h.windup ?? (i === 0 ? def.windup ?? 0.4 : def.gap ?? 0.45);
      const start = t, at = t + wind;
      const clip = h.clip ?? def.clip ?? SWING_CLIPS[i % 3];
      const reach = h.reach ?? def.reach ?? 1.9, arc = h.arc ?? def.arc ?? 1.7, step = h.step ?? def.step ?? 0.9;
      steps.push({ t: start, fn(e, a) {
        a.track = start + wind * 0.6; a.stepV = step / wind; a.stepUntil = at; a.reach = reach;
        e.playFit(clip, wind);
        e.sfx(h.sfx ?? def.sfx ?? (h.heavy ?? def.heavy ? 'swing_heavy' : 'swing'));
      } });
      if (!h.feint) steps.push({ t: at, fn(e) { strikeArc(e, def, h, reach, arc); } });
      t = at;
    }
    const recover = def.recover ?? 0.6;
    steps.push({ t: t + Math.min(recover, 0.45), fn: releaseStep });
    return { steps, dur: t + recover, tick: trackTick };
  },

  lunge: dashKind('lunge'),
  charge: dashKind('charge'),
  dive: dashKind('dive'),

  /** Aimed projectile(s): the aim follows the target, then locks and shows a line before the release. */
  shot(def) {
    const wind = def.windup ?? 0.8, lock = wind * (def.lock ?? 0.55), count = def.count ?? 1, gap = def.gap ?? 0.25;
    const recover = def.recover ?? 0.8, bow = !def.clip || def.clip === 'bow';
    const steps = [
      { t: 0, fn(e, a) {
        a.track = lock; a.stepUntil = 0;
        e.playFit(bow ? 'bow_draw' : def.clip, wind, bow ? 'ready' : 'hit');
        if (bow) e.sfx('bow_draw');
      } },
      { t: lock, fn(e, a) {
        aimAct(e, a, def.lead ?? 0.2);
        e.yaw = a.yaw;
        addTelegraph(a, 'line', e.pos.x, e.pos.z, a.yaw, wind - lock, 1, 0.4, Math.min(def.range ?? 16, a.dist + 3), 0xffa040);
      } },
    ];
    for (let i = 0; i < count; i++) {
      steps.push({ t: wind + i * gap, fn(e, a) {
        shoot(e, a, def, true, i > 0 ? 0.035 : 0);
        if (bow) e.anim?.play('bow_release', { fade: 0.05, loop: false, restart: true });
        e.sfx(def.sfx ?? 'bow_release');
      } });
    }
    const last = wind + (count - 1) * gap;
    steps.push({ t: last + Math.min(recover, 0.4), fn: releaseStep });
    return { steps, dur: last + recover, tick: trackTick };
  },

  /** Slow magic bolts that are aimed when they leave the hand (may home in a little). */
  volley(def) {
    const wind = def.windup ?? 0.8, count = def.count ?? 1, gap = def.gap ?? 0.3, recover = def.recover ?? 0.8;
    const steps = [{ t: 0, fn(e, a) {
      a.track = wind + count * gap; a.stepUntil = 0;
      e.playFit(def.clip ?? 'cast', wind);
      e.sfx(def.castSfx ?? 'spell_cast');
      burstAt(e, def.fx ?? 'shadow', 8, 0.7);
    } }];
    for (let i = 0; i < count; i++) {
      steps.push({ t: wind + i * gap, fn(e, a) {
        aimAct(e, a);
        shoot(e, a, def, false);
        e.sfx(def.sfx ?? 'spell_shadow');
      } });
    }
    const last = wind + (count - 1) * gap;
    steps.push({ t: last + Math.min(recover, 0.4), fn: releaseStep });
    return { steps, dur: last + recover, tick: trackTick };
  },

  /** Heavy area attack with a ground telegraph (circle or cone) and a long recovery. */
  slam(def) {
    const wind = def.windup ?? 1, off = def.offset ?? 0, r = def.r ?? 2.6, recover = def.recover ?? 1.3;
    const steps = [
      { t: 0, fn(e, a) {
        e.yaw = a.yaw;
        if (def.armor) e.superArmor = true;
        const reach = off > 0 ? off + e.radius : 0;
        a.sx = e.pos.x + a.dir.x * reach; a.sz = e.pos.z + a.dir.z * reach;
        addAoe(e, a, def, def.shape ?? 'circle', a.sx, a.sz, r, wind, a.yaw, def.arc);
        e.playFit(def.clip ?? 'heavy', wind);
        e.voice();
      } },
      { t: wind, fn(e, a) {
        burstGround(a.sx, a.sz, def.fx ?? 'rock_debris', 14, r * 0.45, def.shape === 'cone' ? 0 : r, def.ringColor);
        e.sfx(def.sfx ?? 'golem_stomp');
        shakeNear(e, def.shake ?? 0.4);
        e.superArmor = false;
        e.onSlam?.(def);
      } },
      { t: wind + Math.min(recover, 0.5), fn: releaseStep },
    ];
    return { steps, dur: wind + recover, end(e) { e.superArmor = false; } };
  },

  /** Swell, pulse faster and faster, burst. Killing the enemy in time prevents the explosion. */
  burst(def) {
    const wind = def.windup ?? 1.1, r = def.r ?? 3;
    const steps = [
      { t: 0, fn(e, a) {
        e.superArmor = true;
        addTelegraph(a, 'circle', e.pos.x, e.pos.z, 0, wind, r, 1, r, def.color);
        e.playFit(def.clip ?? 'explode', wind);
        e.sfx('ghost_wail');
      } },
      { t: wind, fn(e, a) {
        addAoe(e, a, def, 'circle', e.pos.x, e.pos.z, r, 0);
        burstAt(e, def.fx ?? 'light', 20, r * 0.32);
        burstGround(e.pos.x, e.pos.z, 'shadow', 12, r * 0.4, r, 0xcfe0ff);
        e.sfx(def.sfx ?? 'explosion');
        shakeNear(e, 0.35);
        e.noReward = true;
        e.die(null);
        e.group.visible = false;                // nothing is left of it
        e.corpseTime = 0;
      } },
    ];
    function tick(e, a) {
      const k = clamp01(a.t / wind);
      e.group.scale.setScalar(1 + 0.35 * k + 0.1 * Math.sin(k * k * 42));
      e.visual?.setGlow?.(1 + 3 * k);
    }
    return { steps, dur: wind + 0.2, tick, end(e) { e.group.scale.setScalar(1); e.superArmor = false; } };
  },

  /** Heal, shield or hasten nearby allies. */
  support(def) {
    const wind = def.windup ?? 1, r = def.r ?? 9, power = def.power ?? 0.25;
    const needs = (e, o) => o.alive && o !== e && e.distanceTo(o) <= r &&
      (def.effect === 'heal' ? o.hp < o.hpMax * 0.65 : def.effect === 'shield' ? !o.statuses.has('shield') : !o.statuses.has('haste'));
    const steps = [
      { t: 0, fn(e) { e.playFit(def.clip ?? 'cast', wind); e.sfx('spell_cast'); burstAt(e, 'heal', 8, 0.8); } },
      { t: wind, fn(e) {
        const list = G.enemies;
        for (let i = 0; i < list.length; i++) {
          const o = list[i];
          if (!needs(e, o)) continue;
          if (def.effect === 'heal') { o.heal(o.hpMax * power); burstAt(o, 'heal', 10, 1); }
          else if (def.effect === 'shield') o.statuses.add('shield', { dur: def.dur ?? 8, power: o.hpMax * power, source: e });
          else o.statuses.add('haste', { dur: def.dur ?? 6, power, source: e });
        }
        e.sfx('heal');
      } },
    ];
    return { steps, dur: wind + (def.recover ?? 0.6), ready(e) {
      const list = G.enemies;
      for (let i = 0; i < list.length; i++) if (needs(e, list[i])) return true;
      return false;
    } };
  },

  /** Call reinforcements (capped by `max` living ones per summoner). */
  summon(def) {
    const wind = def.windup ?? 1.2, max = def.max ?? 3;
    const steps = [
      { t: 0, fn(e) { e.playFit(def.clip ?? 'cast', wind); e.sfx(def.sfx ?? 'spell_shadow'); burstAt(e, 'shadow', 12, 1.1); if (def.armor) e.superArmor = true; } },
      { t: wind, fn(e) {
        e.superArmor = false;
        const types = def.types ?? [def.type];
        const n = Math.min(def.count ?? 2, max - e.minionCount());
        for (let i = 0; i < n; i++) {
          const ang = Math.random() * Math.PI * 2, rad = e.radius + 2 + Math.random() * 1.5;
          let x = e.pos.x + Math.sin(ang) * rad, z = e.pos.z + Math.cos(ang) * rad;
          if (G.level?.isWalkable && !G.level.isWalkable(x, z, 0.5)) { x = e.pos.x; z = e.pos.z; }
          spawnAdd(e, types[i % types.length], x, z);
        }
      } },
    ];
    return { steps, dur: wind + (def.recover ?? 0.8), ready: (e) => e.minionCount() < max, end(e) { e.superArmor = false; } };
  },

  /** Short teleport after a shimmer (cornered casters, vanishing stalkers, boss repositioning). */
  blink(def) {
    const wind = def.windup ?? 0.35;
    const steps = [
      { t: 0, fn(e) { e.fadeTo(0.1, wind); burstAt(e, def.fx ?? 'shadow', 12, 1); e.sfx(def.sfx ?? 'spell_shadow'); } },
      { t: wind, fn(e, a) {
        relocate(e, a.target, def.mode ?? 'away', def.dist ?? 9);
        e.fadeTo(1, 0.25);
        burstAt(e, def.fx ?? 'shadow', 12, 1);
      } },
    ];
    return { steps, dur: wind + (def.recover ?? 0.3), ready: (e, d) => d < (def.trigger ?? 4), end(e) { e.fadeTo(1, 0.2); } };
  },

  /** Fade out, reappear behind the target and stab after a short, visible wind-up. */
  backstab(def) {
    const fade = def.fade ?? 0.55, wind = def.windup ?? 0.45, reach = def.reach ?? 2, recover = def.recover ?? 1;
    const steps = [
      { t: 0, fn(e, a) {
        if (a.target) lastAmbush.set(a.target, G.time);
        e.fadeTo(0.1, fade); e.noCollide = true; burstAt(e, 'shadow', 14, 1); e.sfx('spell_shadow');
      } },
      { t: fade, fn(e, a) {
        const t = a.target;
        if (!t?.alive) { e.endAct(true); return; }
        if (!relocate(e, t, 'behind', t.radius + e.radius + 0.9)) relocate(e, t, 'flank', t.radius + e.radius + 0.9);
        e.noCollide = false;
        e.fadeTo(1, 0.2);
        aimAct(e, a);
        a.track = fade + wind * 0.5; a.stepUntil = 0;
        addTelegraph(a, 'cone', e.pos.x, e.pos.z, a.yaw, wind, reach + 0.6, 1, 1, 0x8a4dff, 1.6);
        burstAt(e, 'shadow', 10, 0.8);
        e.playFit(def.clip ?? 'attack3', wind);
        e.sfx('ghost_wail');
      } },
      { t: fade + wind, fn(e) { strikeArc(e, def, def, reach, 1.7); } },
      { t: fade + wind + 0.4, fn: releaseStep },
    ];
    return { steps, dur: fade + wind + recover, tick: trackTick, ready: (e) => e.isBoss || ambushReady(e),
      end(e) { e.noCollide = false; e.fadeTo(1, 0.2); } };
  },
};

const lastAmbush = new WeakMap();   // target → G.time of the last stab from behind that was started on it
/** Nobody is stabbed from behind twice in quick succession, however many stalkers are around. */
function ambushReady(e) {
  const at = lastAmbush.get(e.target);
  return at === undefined || G.time - at > AMBUSH_GAP || G.time < at;
}

const compiled = new WeakMap();

/** Timeline of an attack definition (built once per definition). */
export function compileAttack(def) {
  let tl = compiled.get(def);
  if (!tl) {
    const build = ATTACK_KINDS[def.kind];
    if (!build) throw new Error(`unknown attack kind "${def.kind}"`);
    tl = build(def);
    compiled.set(def, tl);
  }
  return tl;
}

// ───────────────────────────────────────────── archetype brains ─────────────────────────────────────────────

const VANISH = { id: 'vanish', kind: 'blink', windup: 0.3, dist: 9, recover: 0.2 };
const REAPPEAR = { id: 'reappear', kind: 'blink', windup: 0.6, dist: 8, recover: 0.6 };
const ARCHER_PREF = [9, 14];

/** Now and then reverse the direction an enemy circles in. */
export function flipSide(b, dt) {
  if ((b.flip -= dt) > 0) return;
  b.flip = 2 + Math.random() * 2.5;
  if (Math.random() < 0.4) b.dir = -b.dir;
}

// Guarded melee fighters: guard up while closing in, strike in strings, step aside after an attack.
function guardedMelee(e, dt, t, d) {
  const b = e.b;
  e.setGuard(d < 7);
  b.dodgeT -= dt;
  if (b.s === 'side') {
    if ((b.t -= dt) > 0) { e.orbit(t, d + t.radius + e.radius, b.dir, 1.5); return; }
    b.s = '';
  }
  if (t.state === 'heavy' && d < 4 && b.dodgeT <= 0) {
    b.dodgeT = 3;
    if (Math.random() < 0.5) { b.s = 'side'; b.t = 0.4; b.dir = Math.random() < 0.5 ? 1 : -1; return; }
  }
  if (e.engage('melee')) {
    if (e.tryAttack(d, COMBAT)) return;
    e.goTo(t.pos.x, t.pos.z, 1);
  } else if (d > 4.2) e.goTo(t.pos.x, t.pos.z, 1);
  else e.orbit(t, t.radius + e.radius + 3.2, b.dir, 0.45);
}

/**
 * Archetype behaviours: brain(enemy, dt, target, gap) runs while the enemy hunts and is not in an attack.
 * `gap` is the edge-to-edge distance to the target. bosses.js registers 'boss'.
 */
export const BRAINS = {
  /** Small packs: take a slot on a ring around the target, dart in for a jab when an attack slot is free. */
  swarm(e, dt, t, d) {
    const b = e.b;
    if (b.s === 'flee') {
      e.fleeFrom(t, 1.1);
      if ((b.t -= dt) <= 0) b.s = '';
      return;
    }
    if (!b.fled && e.hp < e.hpMax * 0.35 && e.alliesNear(10) === 0) {     // alone and hurt: lose heart for a moment
      b.fled = true; b.s = 'flee'; b.t = 2.4;
      releaseToken(e);
      return;
    }
    if (e.engage('melee')) {
      if (!e.tryAttack(d, COMBAT)) e.goTo(t.pos.x, t.pos.z, 1);
      return;
    }
    b.ang += b.dir * 0.3 * dt;
    e.ringTo(t, t.radius + 2.6 + b.lane * 0.6, b.ang, 0.9);
  },

  /** Circle at pouncing distance, leap in a telegraphed line, back off. */
  lunger(e, dt, t, d) {
    const b = e.b;
    if (b.s === 'retreat') {
      if ((b.t -= dt) > 0 && d < 5.5) { e.fleeFrom(t, 1); return; }
      b.s = '';
    }
    if (e.engage('melee') && e.tryAttack(d, COMBAT)) return;
    flipSide(b, dt);
    e.orbit(t, t.radius + (e.def.pref ?? 6), b.dir, 0.75);
  },

  soldier: guardedMelee,
  knight: guardedMelee,

  /** Hold the preferred range, strafe, shoot along a telegraphed line, back off (or kick) when rushed. */
  archer(e, dt, t, d) {
    const b = e.b, pref = e.def.pref ?? ARCHER_PREF;
    flipSide(b, dt);
    if (d < 2 && e.tryAttack(d, COMBAT)) return;
    if (d < pref[0] * 0.5) { e.fleeFrom(t, 1); return; }
    if (e.los && e.engage('ranged') && e.tryAttack(d, COMBAT)) return;
    if (d > pref[1] || !e.los) e.goTo(t.pos.x, t.pos.z, 1);
    else if (d < pref[0]) e.orbit(t, t.radius + e.radius + pref[0] + 1, b.dir, 0.8);
    else e.orbit(t, d + t.radius + e.radius, b.dir, 0.5);
  },

  /** Slow advance, heavy slam with a ground telegraph, charge from mid range; long recoveries. */
  brute(e, dt, t, d) {
    if (e.engage('melee')) {
      if (!e.tryAttack(d, COMBAT)) e.goTo(t.pos.x, t.pos.z, 1);
    } else if (d > 4.5) e.goTo(t.pos.x, t.pos.z, 1);
    else e.orbit(t, t.radius + e.radius + 4, e.b.dir, 0.4);
  },

  /** Keep the distance, cast volleys, support allies or summon on cooldown, blink away when cornered. */
  caster(e, dt, t, d) {
    if (e.tryAttack(d, UTILITY)) return;
    BRAINS.archer(e, dt, t, d);
  },

  /** Hover out of reach, dive along a line, stay low for a moment afterwards. */
  flyer(e, dt, t, d) {
    const b = e.b;
    if (b.s === 'low') {
      e.hoverNow = 0.35;                       // out of breath, within reach of a blade
      if ((b.t -= dt) <= 0) b.s = '';
      e.orbit(t, t.radius + e.radius + 2, b.dir, 0.3);
      return;
    }
    e.hoverNow = e.hoverBase;
    if (e.yOffset > e.hoverBase * 0.7 && e.engage('melee') && e.tryAttack(d, COMBAT)) return;
    flipSide(b, dt);
    e.orbit(t, t.radius + (e.def.pref ?? 7), b.dir, 0.8);
  },

  /** Drift to the target and burst. */
  exploder(e, dt, t, d) {
    if (!e.tryAttack(d)) e.goTo(t.pos.x, t.pos.z, 1);
  },

  /** Half-visible at a distance; teleports behind the target, stabs, stands exposed, vanishes. */
  stalker(e, dt, t, d) {
    const b = e.b;
    if (b.s === 'exposed') {
      e.stop();
      if ((b.t -= dt) <= 0) { b.s = ''; e.startAct(VANISH, t, -1); }
      return;
    }
    e.fadeTo(d < 3 ? 1 : 0.4, 0.5);
    if (e.engage('melee') && e.tryAttack(d, COMBAT)) return;
    flipSide(b, dt);
    e.orbit(t, t.radius + (e.def.pref ?? 8), b.dir, 0.7);
  },
};

/** What an archetype does right after one of its attacks ended. */
const AFTER = {
  lunger(e) { e.b.s = 'retreat'; e.b.t = 0.8; },
  soldier(e) { e.guardRestT = 0.9; if (Math.random() < 0.5) { e.b.s = 'side'; e.b.t = 0.4; e.b.dir = -e.b.dir; } },
  knight(e) { e.guardRestT = 0.8; },
  flyer(e, def) { if (def.kind === 'dive') { e.b.s = 'low'; e.b.t = def.low ?? 1.3; } },
  stalker(e, def) { if (def.kind === 'backstab') { e.b.s = 'exposed'; e.b.t = 0.9; } },
};

// ───────────────────────────────────────────── the enemy actor ─────────────────────────────────────────────

let spawnCounter = 0;

/** A hostile actor driven by an archetype brain. Create through createEnemy(). */
export class Enemy extends Actor {
  /**
   * @param {string|object} type id in ENEMY_TYPES or a definition object of the same shape (bosses)
   * @param {number} x @param {number} z
   * @param {{level?:number, elite?:boolean, yaw?:number, aggro?:'idle'|'alert'|'hunt', group?:string, leash?:number}} [o]
   */
  constructor(type, x, z, o = {}) {
    const def = typeof type === 'string' ? ENEMY_TYPES[type] : type;
    if (!def) throw new Error(`unknown enemy type "${type}"`);
    const level = Math.max(1, o.level ?? G.chapter?.enemyLevel ?? 1);
    const elite = !!o.elite;
    const diffId = G.profile?.difficulty;
    const st = scaleStats(def, level, elite, diffId);
    const scale = (def.scale ?? 1) * (elite ? ELITE.scale : 1);
    const model = def.model ?? def.id;
    super({
      typeId: def.id, name: def.name, faction: 'enemy', isBoss: !!def.boss, x, z, yaw: o.yaw, level,
      model, visualOpts: scale !== 1 ? { scale } : undefined,
      radius: CREATURE_DIMENSIONS[model].radius * scale, height: CREATURE_DIMENSIONS[model].height * scale,
      hp: st.hp, stamina: def.guard?.stamina ?? 0,
      stats: { atk: st.atk, def: st.def, speed: def.speed, poise: st.poise },
      resist: def.resist, statusImmune: def.statusImmune, hitSfx: def.hitSfx, knockResist: def.knockResist,
      corpseTime: def.corpseTime ?? 1.6, staggerGrace: def.boss ? undefined : def.grace ?? STAGGER_GRACE,
    });
    /** Type definition (stats, attacks, loot); the reward code reads def.gold / def.loot. */
    this.def = def;
    this.elite = elite;
    /** Experience this enemy is worth (before the level factors of the progression module). */
    this.xp = st.xp;
    this.noReward = false;
    /** Pack id (opts.group): packmates wake each other however far apart they stand. */
    this.pack = o.group ?? null;
    /** 'idle' (unaware), 'alert' (expecting trouble: wider senses) or 'hunt'. */
    this.aggro = o.aggro ?? 'idle';
    this.home = { x, z };
    this.leash = o.leash ?? (this.aggro === 'hunt' ? 0 : 38);
    /** Radius around home that teleports stay inside (0 = unlimited). */
    this.arena = def.arena ?? 0;
    this.target = null;
    this.returning = false;

    this.attacks = def.attacks ?? [];
    this.cd = new Float32Array(this.attacks.length);
    for (let i = 0; i < this.cd.length; i++) this.cd[i] = Math.random() * Math.min(2, this.attacks[i].cooldown ?? 0);
    this.restBase = (def.rest ?? 0.8) * difficultyOf(diffId).rest;
    this.restT = 0.4 + Math.random() * 0.8;
    this.lastAttack = -1;
    /** Running action (attack timeline) or null. */
    this.act = null;
    this._act = { def: null, tl: null, i: 0, t: 0, target: null, tx: 0, tz: 0, sx: 0, sz: 0, yaw: 0, dist: 0, dir: { x: 0, z: 1 },
      handles: [], hits: [], n: 0, v: 0, left: 0, len: 0, flag: false, track: 0, stepV: 0, stepUntil: 0, reach: 2,
      ox: 0, oz: 0, acc: 0, mark: 0, pts: null };
    this.tokenList = null; this.tokenT = 0;
    this.minions = [];

    const n = spawnCounter++;
    /** Scratch state of the archetype brain. */
    this.b = { s: '', t: 0, dir: n % 2 ? 1 : -1, ang: n * 2.39996, lane: n % 3, flip: 1 + Math.random() * 2, fled: false, dodgeT: 0 };
    this.nav = new Navigator(this);
    this.ix = 0; this.iz = 0; this.vx = 0; this.vz = 0;
    this.faceTarget = false;
    this.los = true;
    this.usesLos = def.ai === 'archer' || def.ai === 'caster';
    this.senseT = Math.random() * 0.3; this.alertT = 0; this.pauseT = 0; this.pauseLook = null;
    this.grudge = null; this.grudgeT = 0;
    this.guardRestT = 0; this._guardBreak = false; this.broken = false;
    this._stall = { t: 0, x, z };
    /** Flying height above the ground the brain asks for; the lift already built into the model's pose is subtracted. */
    this.hoverBase = Math.max(0, (def.hover ?? 0) - (this.visual?.hover ?? 0));
    this.hoverNow = this.hoverBase;
    this.yOffset = this.hoverNow;
    this.opacity = 1; this.opTarget = 1; this.opRate = 0;
    this._acc = 0; this._dt = 0; this._clip = null; this._age = Math.random() * 10;
    /** While true the locomotion clips leave the current pose alone (kneeling, exposed bosses). */
    this.holdPose = false;
    this._statusCache = new Map();

    const g = def.guard;
    if (g) { this.blockPower = g.power; this.blockArc = g.arc; this.blockCost = g.cost ?? 1.1; }
    if (elite) { this.visual?.setGlow?.(ELITE.glow); this.visual?.setElite?.(true); }
  }

  // ───────────────────────────── frame ─────────────────────────────

  update(dt) {
    if (!this.alive) { this._updateCorpse(dt); return; }
    if (!this.act && !this.isBoss && this._isFar()) {
      this._acc += dt;
      if (this._acc < FAR_STEP) return;
      dt = this._acc;
    }
    this._acc = 0; this._dt = dt; this._age += dt;
    this._timers(dt);
    if (!this.canAct) {
      if (this.act) this.endAct(true);
      this._brake(dt);
    } else if (this.pauseT > 0) {
      this.pauseT -= dt;
      this._brake(dt);
      if (this.pauseLook?.pos) this.faceTowards(this.pauseLook.pos.x, this.pauseLook.pos.z, dt, 8);
    } else if (this.act) this._runAct(dt);
    else {
      this._perceive(dt);
      this._behave(dt);
      if (!this.act) this._move(dt);
    }
    this._hover(dt);
    this._animate();
    if (this.opacity !== this.opTarget) this._fade(dt);
    super.update(dt);
  }

  _isFar() {
    const p = G.player;
    if (!p) return false;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
    return dx * dx + dz * dz > FAR_DIST * FAR_DIST;
  }

  _timers(dt) {
    const cd = this.cd;
    for (let i = 0; i < cd.length; i++) if (cd[i] > 0) cd[i] -= dt;
    if (this.restT > 0) this.restT -= dt;
    if (this.alertT > 0) this.alertT -= dt;
    if (this.grudgeT > 0) this.grudgeT -= dt;
    if (this.guardRestT > 0) this.guardRestT -= dt;
    if (this.tokenList && !this.act) {
      this.tokenT -= dt;
      if (this.tokenT <= 0) { releaseToken(this); this.restT = Math.max(this.restT, 0.5); }
    }
    if (this.staminaMax > 0 && this.stamina < this.staminaMax && !this.broken) {
      this.stamina = Math.min(this.staminaMax, this.stamina + (this.blocking ? 3 : 12) * dt);
    }
  }

  _brake(dt) {
    this.ix = 0; this.iz = 0;
    this.vx = damp(this.vx, 0, 12, dt); this.vz = damp(this.vz, 0, 12, dt);
  }

  // ───────────────────────────── perception and targets ─────────────────────────────

  _targetable(t) {
    if (!t || !t.alive || t.removed || t.downed) return false;
    return !(t.isHalfling && t.hidden && this.distanceTo(t) > 3);
  }

  _perceive(dt) {
    this.senseT -= dt;
    if (this.senseT > 0 || this.returning) return;
    this.senseT = 0.3 + Math.random() * 0.1;
    if (this.aggro !== 'hunt') { this._lookOut(); return; }
    this._chooseTarget();
    const t = this.target;
    if (t) this.los = !G.level?.hasLineOfSight || G.level.hasLineOfSight(this.pos, t.pos);
  }

  // Unaware enemies notice the party inside their aggro radius (alert ones further and through cover).
  _lookOut() {
    const alert = this.aggro === 'alert';
    const r = (this.def.aggro ?? 14) * (alert ? 1.6 : 1);
    const hero = G.player, milo = G.halfling, L = G.level;
    for (let i = 0; i < 2; i++) {
      const c = i === 0 ? hero : milo;
      if (!this._targetable(c)) continue;
      const d = this.distanceTo(c);
      if (d > r) continue;
      if (alert || d < 4 || !L?.hasLineOfSight || L.hasLineOfSight(this.pos, c.pos)) { this.alertTo(c); return; }
    }
  }

  /**
   * Start hunting `who` after a short moment of surprise and wake the pack.
   * @param {object} who actor that was noticed @param {boolean} [spread=true] also alert packmates
   */
  alertTo(who, spread = true) {
    if (this.aggro === 'hunt' && this.target) return;
    this.aggro = 'hunt'; this.returning = false;
    this.target = this._targetable(who) ? who : null;
    this.alertT = 0.35 + Math.random() * 0.3;
    this.voice();
    if (!spread) return;
    const list = G.enemies;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o === this || !o.alive || o.aggro === 'hunt' || typeof o.alertTo !== 'function') continue;
      if ((this.pack && o.pack === this.pack) || this.distanceTo(o) < PACK_ALERT_RADIUS) o.alertTo(who, false);
    }
  }

  _score(c, weight) {
    let s = this.distanceTo(c) * weight;
    if (c === this.target) s *= 0.7;
    if (c === this.grudge && this.grudgeT > 0) s *= 0.45;
    return s;
  }

  // Milo may only be hunted by a limited share of the pack (unless he is already this enemy's target).
  _miloFree() {
    const milo = G.halfling;
    if (this.target === milo) return true;
    const list = G.enemies;
    let hunters = 0, onMilo = 0;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (!o.alive || o.aggro !== 'hunt') continue;
      hunters++;
      if (o.target === milo) onMilo++;
    }
    const cap = hunters >= 2 ? Math.max(1, Math.floor(hunters * MILO_SHARE)) : (this.def.miloBias ?? 1) >= 2 ? 1 : 0;
    return onMilo < cap;
  }

  _chooseTarget() {
    const hero = G.player, milo = G.halfling;
    let best = null, bestS = Infinity;
    if (this._targetable(hero)) { best = hero; bestS = this._score(hero, 1); }
    if (this._targetable(milo) && (this._miloFree() || !best)) {
      const s = this._score(milo, 0.85 / (this.def.miloBias ?? 1));
      if (s < bestS) { best = milo; bestS = s; }
    }
    const npcs = G.npcs;
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (n.faction !== 'hero' || !this._targetable(n) || this.distanceTo(n) > 16) continue;
      const s = this._score(n, 1.15);
      if (s < bestS) { best = n; bestS = s; }
    }
    if (best !== this.target) { releaseToken(this); this.target = best; }
  }

  /** Something harmless caught the enemy's attention: it stops what it does and looks at `by` for `dur` seconds. */
  distract(by, dur = 1.2) {
    if (this.isBoss || !this.alive) return;
    if (this.act && !this.superArmor) this.endAct(true);
    this.pauseT = Math.max(this.pauseT, dur);
    this.pauseLook = by ?? null;
  }

  // ───────────────────────────── behaviour ─────────────────────────────

  _behave(dt) {
    if (this.returning) { this._return(dt); return; }
    let t = this.target;
    if (t && !this._targetable(t)) { releaseToken(this); t = this.target = null; this.senseT = 0; }
    this.faceTarget = false;
    if (!t) { this.stop(); return; }
    if (this.leash > 0 && Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > this.leash) {
      this.returning = true; this.aggro = 'idle'; this.target = null;
      releaseToken(this);
      return;
    }
    const dist = this.distanceTo(t);
    if (this._stalled(dt, dist)) { this._reappear(t); return; }
    this.faceTarget = dist < 12;
    if (this.alertT > 0) { this.stop(); this.faceTarget = true; return; }
    // Bodies may overlap after a charge or a dodge: that is distance 0, or every attack would be out of its range.
    BRAINS[this.def.ai]?.(this, dt, t, Math.max(0, dist - t.radius - this.radius));
  }

  // Whether the enemy has been unable to get anywhere near its target for a while (no way there, wedged behind a prop).
  _stalled(dt, dist) {
    const s = this._stall, p = this.pos;
    const near = dist < (this.usesLos ? this.def.pref?.[1] ?? 14 : 7) && this.los;
    if (near || (!this.nav.blocked && Math.hypot(p.x - s.x, p.z - s.z) > 2.5)) { s.t = 0; s.x = p.x; s.z = p.z; return false; }
    return (s.t += dt) > STALL_TIME;
  }

  // Dissolve and step out of the shadows on the target's side of the obstacle.
  _reappear(t) {
    this._stall.t = STALL_TIME * 0.5;          // no spot found: try again soon
    if (!this.startAct(REAPPEAR, t, -1)) return;
    this._stall.t = 0;
  }

  // Leashed enemies walk home, recover and forget.
  _return(dt) {
    const d = this.goTo(this.home.x, this.home.z, 1);
    if (this.hp < this.hpMax) this.heal(this.hpMax * 0.12 * dt);
    if (this._stalled(dt, Infinity)) relocate(this, null, 'home', 0);
    if (d < 2) { this.returning = false; this.stop(); }
  }

  /** True when the enemy sees its target, holds (or just obtained) an attack slot on it and may close in. */
  engage(slot) {
    if (this.restT > 0) return false;
    if (this.isBoss) return true;
    if (!this.los) return false;               // nobody strikes or leaps through a wall
    if (this.tokenList) return true;
    const cd = this.cd;
    for (let i = 0; i < cd.length; i++) if (cd[i] <= 0) return acquireToken(this, this.target, slot);
    return false;
  }

  /**
   * Start a ready attack that fits the distance. filter: UTILITY = only free actions (buffs, summons, blinks),
   * COMBAT = only attacks that need a slot, omitted = any.
   * @returns {boolean} whether an attack started
   */
  tryAttack(d, filter = 0) {
    const list = this.attacks, cd = this.cd, blocking = this.target?.blocking === true;
    let pick = -1, total = 0;
    for (let i = 0; i < list.length; i++) {
      const def = list[i];
      if (cd[i] > 0 || d > def.range || d < (def.minRange ?? 0)) continue;
      const free = (def.slot === undefined ? SLOT[def.kind] : def.slot) == null;
      if (filter === UTILITY ? !free : filter === COMBAT ? free : false) continue;
      if (!this.usable(def)) continue;
      const tl = compileAttack(def);
      if (tl.ready && !tl.ready(this, d)) continue;
      let w = this.weightOf(def, i);
      if (blocking && def.vsBlock) w *= def.vsBlock;
      total += w;
      if (Math.random() * total < w) pick = i;
    }
    return pick >= 0 && this.startAct(list[pick], this.target, pick);
  }

  /** How likely a ready attack is picked: the same one rarely twice in a row. */
  weightOf(def, i) { return (def.weight ?? 1) * (i === this.lastAttack ? 0.4 : 1); }

  /** Extra condition for an attack definition (bosses restrict patterns to air / ground). */
  usable() { return true; }

  /**
   * Begin an attack timeline.
   * @param {object} def attack / pattern definition @param {object} target @param {number} index index in this.attacks or -1
   * @returns {boolean} false when no attack slot on the target is free
   */
  startAct(def, target, index) {
    const tl = compileAttack(def);
    const slot = def.slot === undefined ? SLOT[def.kind] : def.slot;
    if (slot && !this.isBoss && !acquireToken(this, target, slot)) return false;
    const a = this._act;
    a.def = def; a.tl = tl; a.i = 0; a.t = 0; a.target = target;
    a.handles.length = 0; a.hits.length = 0; a.n = 0; a.left = 0; a.flag = false; a.track = 0; a.stepUntil = 0; a.acc = 0;
    aimAct(this, a);
    this.act = a;
    if (index >= 0) { this.cd[index] = (def.cooldown ?? 0) + tl.dur; this.lastAttack = index; }
    this.state = def.heavy ? 'heavy' : 'attack';
    this.setGuard(false);
    this.ix = 0; this.iz = 0; this.vx = 0; this.vz = 0;
    return true;
  }

  _runAct(dt) {
    const a = this.act, tl = a.tl, steps = tl.steps;
    a.t += dt;
    while (this.act === a && a.i < steps.length && steps[a.i].t <= a.t) steps[a.i++].fn(this, a);
    if (this.act !== a) return;
    if (tl.tick) tl.tick(this, a, dt);
    if (this.act === a && a.t >= tl.dur) this.endAct(false);
  }

  /** Finish (or with `interrupted` abort) the running action: cancels pending telegraphs, frees the attack slot. */
  endAct(interrupted) {
    const a = this.act;
    if (!a) return;
    this.act = null;
    const hs = a.handles;
    if (interrupted) for (let i = 0; i < hs.length; i++) hs[i]?.cancel?.();
    hs.length = 0;
    const def = a.def;
    a.tl.end?.(this, a, interrupted);
    a.target = null;
    releaseToken(this);
    this.superArmor = false;
    if (this.state === 'attack' || this.state === 'heavy') this.state = 'idle';
    this.restT = interrupted ? 0.3 : this.restBase * (0.7 + Math.random() * 0.6);
    this._clip = null;
    if (interrupted || !this.alive) return;
    AFTER[this.def.ai]?.(this, def);
    this.onActEnd?.(def);
    if (def.then && !this.act && this.target) this.startAct(def.then, this.target, -1);
  }

  // ───────────────────────────── movement intents ─────────────────────────────

  /** Stand still. */
  stop() { this.ix = 0; this.iz = 0; }

  /** Walk toward a point (around obstacles when needed). @returns {number} distance to it */
  goTo(x, z, mul = 1) {
    const d = this.nav.steer(x, z, this._dt);
    this.ix = this.nav.dx * mul; this.iz = this.nav.dz * mul;
    return d;
  }

  /** Circle the target at `radius` (centre to centre); dir +1 / -1 picks the direction. */
  orbit(t, radius, dir, mul = 1) {
    const dx = this.pos.x - t.pos.x, dz = this.pos.z - t.pos.z, d = Math.hypot(dx, dz) || 1;
    if (d > radius + 5 || !this.los) { this.goTo(t.pos.x, t.pos.z, Math.max(mul, 0.9)); return; }
    const nx = dx / d, nz = dz / d;
    const radial = clamp((radius - d) * 0.8, -1, 1);
    let x = -nz * dir + nx * radial, z = nx * dir + nz * radial;
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    this.ix = x * mul; this.iz = z * mul;
    if (this._skirtWalls()) this.b.dir = -dir;
  }

  /** Move to the point at angle `ang` on a ring around the target (swarm slots). */
  ringTo(t, radius, ang, mul = 1) {
    const x = t.pos.x + Math.sin(ang) * radius, z = t.pos.z + Math.cos(ang) * radius;
    const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz);
    if (d > 8) { this.goTo(x, z, mul); return; }
    if (d < 0.25) { this.stop(); return; }
    const k = mul * Math.min(1, d / 1.2) / d;
    this.ix = dx * k; this.iz = dz * k;
    if (this._skirtWalls()) this.b.dir = -this.b.dir;
  }

  /** Run straight away from the target. */
  fleeFrom(t, mul = 1) {
    const dx = this.pos.x - t.pos.x, dz = this.pos.z - t.pos.z, d = Math.hypot(dx, dz) || 1;
    this.ix = (dx / d) * mul; this.iz = (dz / d) * mul;
    this._skirtWalls();
  }

  // Turn the movement intent away from walls and props right ahead. @returns {boolean} whether it had to turn back
  _skirtWalls() {
    const L = G.level, speed = Math.hypot(this.ix, this.iz);
    if (!L?.isWalkable || speed < 0.1) return false;
    const p = this.pos, r = this.bodyRadius, x = this.ix / speed, z = this.iz / speed;
    if (L.isWalkable(p.x + x * WALL_PROBE, p.z + z * WALL_PROBE, r)) return false;
    for (let i = 0; i < WALL_TURNS.length; i++) {
      const c = Math.cos(WALL_TURNS[i]), s = Math.sin(WALL_TURNS[i]), nx = x * c + z * s, nz = z * c - x * s;
      if (!L.isWalkable(p.x + nx * WALL_PROBE, p.z + nz * WALL_PROBE, r)) continue;
      this.ix = nx * speed; this.iz = nz * speed;
      return Math.abs(WALL_TURNS[i]) > 1.5;
    }
    this.stop();
    return true;
  }

  /** Number of living allies within `r` metres. */
  alliesNear(r) {
    const list = G.enemies;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o !== this && o.alive && this.distanceTo(o) < r) n++;
    }
    return n;
  }

  /** Living reinforcements this enemy summoned. */
  minionCount() {
    const m = this.minions;
    for (let i = m.length - 1; i >= 0; i--) if (!m[i].alive) m.splice(i, 1);
    return m.length;
  }

  // Apply the movement intent: speed, separation from other enemies, smoothing, facing.
  _move(dt) {
    const p = this.pos, list = G.enemies, sp = this.stats.speed;
    let sx = 0, sz = 0;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o === this || !o.alive) continue;
      const dx = p.x - o.pos.x, dz = p.z - o.pos.z;
      const R = this.radius + o.radius + 0.6, d2 = dx * dx + dz * dz;
      if (d2 >= R * R || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), k = (R - d) / (R * d);
      sx += dx * k; sz += dz * k;
    }
    this.vx = damp(this.vx, (this.ix + sx * 0.9) * sp, 9, dt);
    this.vz = damp(this.vz, (this.iz + sz * 0.9) * sp, 9, dt);
    const speed = Math.hypot(this.vx, this.vz);
    if (speed > 0.05 && this.canMove) {
      this.moveBy(this.vx * dt, this.vz * dt);
      this.nav.wanted += speed * dt;
    }
    const t = this.target;
    if (this.faceTarget && t) this.faceTowards(t.pos.x, t.pos.z, dt, 7);
    else if (speed > 0.4) this.yaw = dampAngle(this.yaw, yawOf(this.vx, this.vz), 9, dt);
  }

  _hover(dt) {
    if (!this.def.hover || this.act) return;
    const grounded = this.staggerT > 0 || this.statuses.stunned;
    const want = grounded ? Math.min(0.15, this.hoverNow) : Math.max(0, this.hoverNow + Math.sin(this._age * 2.1) * 0.12);
    this.yOffset = damp(this.yOffset, want, grounded ? 7 : 3, dt);
  }

  // ───────────────────────────── guard, visuals, sound ─────────────────────────────

  /** Raise or lower the guard (only types with a `guard` block; needs stamina). */
  setGuard(on) {
    if (!this.def.guard) return;
    const up = on && this.stamina > 4 && this.guardRestT <= 0 && this.staggerT <= 0;
    if (up === this.blocking) return;
    this.blocking = up;
    this._clip = null;
  }

  /** Fade the body toward an opacity over `time` seconds. */
  fadeTo(opacity, time) {
    if (opacity === this.opTarget) return;
    this.opTarget = opacity;
    this.opRate = Math.abs(opacity - this.opacity) / Math.max(0.01, time);
  }

  _fade(dt) {
    const step = this.opRate * dt, diff = this.opTarget - this.opacity;
    this.opacity = Math.abs(diff) <= step ? this.opTarget : this.opacity + Math.sign(diff) * step;
    this.rig?.setOpacity?.(this.opacity);
  }

  /** One-shot clip timed so that its mark (default 'hit') lands after `at` seconds. */
  playFit(clip, at, mark = 'hit') {
    const anim = this.anim;
    if (!anim) return;
    let speed = 1;
    const dur = anim.duration?.(clip) ?? 0;
    if (dur > 0 && at > 0) speed = clamp(dur * (anim.mark?.(clip, mark, 0.5) ?? 0.5) / at, 0.3, 4);
    anim.play(clip, { fade: 0.08, loop: false, restart: true, speed });
    this._clip = null;
  }

  /**
   * Start a clip that carries its own wind-up (a 'start' mark where the leap leaves the ground), stretched so the
   * mark lands after `wind` seconds. @returns {boolean} false when the clip has no such mark (nothing is played)
   */
  playWind(clip, wind) {
    const start = this.anim?.mark?.(clip, 'start', 0) ?? 0;
    if (!(start > 0.05)) return false;
    this.playFit(clip, wind, 'start');
    return true;
  }

  /** Second half of playWind: retime the running clip so its 'hit' mark lands `time` seconds from now. */
  launchClip(clip, time) {
    const anim = this.anim;
    if (!anim) return;
    const span = anim.mark(clip, 'hit', 1) - anim.mark(clip, 'start', 0);
    anim.speed = clamp(anim.duration(clip) * Math.max(0.05, span) / Math.max(0.1, time), 0.3, 5);
  }

  /** Looping clip (wind-up poses). */
  playLoop(clip) {
    this.anim?.play(clip, { fade: 0.12, loop: true });
    this._clip = null;
  }

  /** Positional sound effect. */
  sfx(name) {
    if (!name) return;
    sfxOpts.pos = this.pos;
    G.audio?.playSfx?.(name, sfxOpts);
  }

  /** The type's cry (rate limited across all enemies). */
  voice() {
    const name = this.def.voice;
    if (!name) return;
    const t = nowMs();
    if (t - lastVoiceMs < VOICE_GAP_MS) return;
    lastVoiceMs = t;
    this.sfx(name);
  }

  /** Resolve a status spec of an attack: `mul` scales the power with this enemy's attack. */
  statusSpec(spec) {
    if (!spec || spec.mul === undefined) return spec ?? null;
    let s = this._statusCache.get(spec);
    if (!s) { s = { id: spec.id, dur: spec.dur, power: this.base.atk * spec.mul, chance: spec.chance }; this._statusCache.set(spec, s); }
    return s;
  }

  _animate() {
    const anim = this.anim;
    if (!anim || this.act || this.staggerT > 0 || this.holdPose) return;
    const speed = Math.hypot(this.vx, this.vz);
    const s01 = clamp01(speed / Math.max(0.1, this.base.speed));
    anim.setMoveBlend?.(s01, speed);
    if (anim.setStrafe) {
      if (this.faceTarget && speed > 0.3) {
        const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
        anim.setStrafe(this.vz * sin - this.vx * cos, this.vx * sin + this.vz * cos);
      } else anim.setStrafe(0, 1);
    }
    const clip = this.blocking && s01 < 0.35 ? 'block' : s01 > 0.62 ? 'run' : s01 > 0.06 ? 'walk' : 'idle';
    if (clip !== this._clip) { this._clip = clip; anim.play(clip, { fade: 0.18, loop: true }); }
  }

  _updateCorpse(dt) {
    super.update(dt);
    if (this.removed) return;
    if (this.yOffset > 0) { this.yOffset = Math.max(0, this.yOffset - 9 * dt); this.group.position.y = this.pos.y + this.yOffset; }
    if (this.deadT > this.corpseTime) this.rig?.setOpacity?.(clamp01(1 - (this.deadT - this.corpseTime)));
  }

  // ───────────────────────────── combat hooks ─────────────────────────────

  /** Melee cannot reach an enemy that hovers high above the ground. */
  modifyIncoming(info) {
    if (info.melee && this.yOffset > 1.5) { info.amount = 0; info.stagger = 0; info.knockback = 0; }
  }

  onDamaged(info, dealt) {
    if (info.blocked && this.staminaMax > 0 && this.stamina <= 0) this._guardBreak = true;
    const src = info.source;
    if (!src || src.faction !== 'hero' || info.dot || !(dealt > 0 || info.blocked)) return;
    if (this.aggro !== 'hunt') this.alertTo(src);
    if (!src.isHalfling && src !== this.target) { this.grudge = src; this.grudgeT = 6; this.senseT = 0; }
  }

  onStagger() {
    this.endAct(true);
    this._clip = null;
    this.vx = 0; this.vz = 0;
    if (!this._guardBreak) return;
    // Guard broken: a long stagger in which the enemy takes extra damage.
    this._guardBreak = false; this.broken = true;
    this.staggerT = Math.max(this.staggerT, 1.6);
    this.damageTakenMul = 1.3;
    burstAt(this, 'sparks', 16, 1.2);
    this.sfx('parry');
  }

  onStaggerEnd() {
    if (!this.broken) return;
    this.broken = false;
    this.damageTakenMul = 1;
    this.stamina = this.staminaMax * 0.6;
    this.guardRestT = 0.5;
  }

  onDeath() {
    this.endAct(true);
    releaseToken(this);
    this.blocking = false;
    this.target = null;
    this.group.scale.setScalar(1);
    burstAt(this, this.def.deathFx ?? 'shadow', 16, clamp(this.radius * 2.2, 0.8, 3));
  }

  dispose() {
    releaseToken(this);
    this.target = null; this.grudge = null; this.pauseLook = null;
    this.minions.length = 0;
    super.dispose();
  }
}

/**
 * Create an enemy. The caller adds it to the game with G.game.addActor.
 * @param {string} typeId id in ENEMY_TYPES
 * @param {number} x @param {number} z
 * @param {{level?:number, elite?:boolean, yaw?:number, aggro?:'idle'|'alert'|'hunt', group?:string, leash?:number}} [opts]
 * @returns {Enemy}
 */
export function createEnemy(typeId, x, z, opts) {
  return new Enemy(typeId, x, z, opts);
}
