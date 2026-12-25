// Combat rules: damage resolution, melee arcs, delayed area attacks, target queries, combat state tracking,
// hit feedback (numbers, sparks, sound, hit-stop, camera shake) and soft actor-vs-actor separation.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { angleDiff, yawOf, clamp } from '../core/util.js';

const BACKSTAB_HERO = 1.3;
const BACKSTAB_OTHER = 1.1;
const COMBAT_LINGER = 3.5;        // seconds without threat before combat:end
const THREAT_RADIUS = 15;
const KIND_FX = { phys: 'hit', fire: 'fire', frost: 'frost', nature: 'magic_nature', shadow: 'shadow', light: 'light' };
const MAX_AOE = 48;
const NO_OPTS = {};

/** @returns {boolean} whether an attacker of faction `a` may hurt faction `b` */
export function factionsHostile(a, b) {
  return (a === 'hero' && b === 'enemy') || (a === 'enemy' && b === 'hero');
}

/**
 * Create the combat system (assign to G.combat).
 * @returns {object} see docs/ARCHITECTURE.md §9
 */
export function createCombat() {
  const tmp = new THREE.Vector3();
  const infoStack = [];
  let depth = 0;
  const aoePool = [];
  const sfxClock = new Map();
  let clock = 0;
  let hitStopLeft = 0, hitStopPrev = 1, hitStopSet = 1;
  let threatTimer = 0, threatCheck = 0, sinceDamage = 99;
  const offs = [];

  const combat = {
    /** True while enemies threaten the party. */
    inCombat: false,
    isHostile, damage, meleeArc, aoe, targetsInRange, nearestHostile, hitStop, update, reset, dispose,
    applyStatus,
  };

  offs.push(G.events.on('actor:damaged', onDamaged));
  offs.push(G.events.on('actor:healed', onHealed));

  /** @returns {boolean} true when a may attack b (both alive, opposing factions) */
  function isHostile(a, b) {
    return !!a && !!b && a !== b && a.alive !== false && b.alive === true && factionsHostile(a.faction, b.faction);
  }

  function acquireInfo() {
    let info = infoStack[depth];
    if (!info) info = infoStack[depth] = {};
    depth++;
    info.amount = 0; info.kind = 'phys'; info.source = null; info.knockback = 0; info.stagger = 0; info.crit = false;
    info.canBlock = true; info.dir = null; info.dot = false; info.ranged = false; info.heavy = false; info.melee = false;
    info.critBonus = 0; info.addStatus = null; info.backstab = false;
    info.blocked = false; info.perfect = false; info.evaded = false;
    return info;
  }

  /**
   * Resolve one hit.
   * @param {object|null} source attacking actor (may be null for hazards)
   * @param {object} target
   * @param {object} o {amount (absolute, pre-mitigation) | mult (× source atk), kind='phys', knockback=0, stagger=0,
   *   crit? (force/forbid; rolled from source stats when undefined), canBlock=true, status?, dir?, ranged?, heavy?,
   *   melee?, raw? (no crit/backstab/variance), dot? (also ignores armour and block)}
   * @returns {number} damage dealt
   */
  function damage(source, target, o) {
    if (!target || !target.alive) return 0;
    const info = acquireInfo();
    const atk = source?.stats?.atk ?? 0;
    info.amount = o.amount ?? (o.mult ?? 1) * atk;
    info.kind = o.kind ?? 'phys';
    info.source = source ?? null;
    info.knockback = o.knockback ?? 0;
    info.stagger = o.stagger ?? 0;
    info.canBlock = o.canBlock !== false;
    info.dir = o.dir ?? null;
    info.dot = o.dot === true;
    info.ranged = o.ranged === true;
    info.heavy = o.heavy === true;
    info.melee = o.melee === true;

    if (!o.raw && !info.dot) {
      source?.modifyOutgoing?.(info, target);
      let crit = o.crit;
      if (crit === undefined) crit = !!source && Math.random() < (source.stats?.critChance ?? 0) + info.critBonus;
      if (crit) { info.crit = true; info.amount *= source?.stats?.critMult ?? 1.5; }
      if (source?.pos && !info.ranged && isBehind(source, target)) {
        info.backstab = true;
        info.amount *= source.faction === 'hero' ? BACKSTAB_HERO : BACKSTAB_OTHER;
      }
      info.amount *= 0.94 + Math.random() * 0.12;
    }
    target.modifyIncoming?.(info, source);

    const dealt = target.takeDamage(info);
    if (!info.evaded && !info.perfect && target.alive) {
      if (o.status && passesGuard(info, o.status)) applyStatus(target, o.status, source);
      if (info.addStatus && passesGuard(info, info.addStatus)) applyStatus(target, info.addStatus, source);
    }
    if (dealt > 0 && !info.dot && source?.alive && source.lifesteal > 0) source.heal(dealt * source.lifesteal);
    if (dealt > 0) source?.onDealtDamage?.(info, target, dealt);
    depth--;
    return dealt;
  }

  /** A raised guard keeps wounds, fire and frost off; only the jolt of a shield bash gets through. */
  const passesGuard = (info, spec) => !info.blocked || (spec.id ?? spec) === 'stun';

  /**
   * Apply a status spec to an actor.
   * @param {object} target
   * @param {string|object|Array} spec id | {id, dur?, power?, chance?} | array of those
   */
  function applyStatus(target, spec, source) {
    if (Array.isArray(spec)) { for (let i = 0; i < spec.length; i++) applyStatus(target, spec[i], source); return; }
    if (typeof spec === 'string') { target.statuses?.add(spec, { source }); return; }
    if (spec.chance !== undefined && Math.random() >= spec.chance) return;
    statusOpts.dur = spec.dur; statusOpts.power = spec.power; statusOpts.source = source ?? null;
    target.statuses?.add(spec.id, statusOpts);
  }
  const statusOpts = { dur: undefined, power: undefined, source: null };

  function isBehind(source, target) {
    const toSrc = yawOf(source.pos.x - target.pos.x, source.pos.z - target.pos.z);
    return Math.abs(angleDiff(target.yaw, toSrc)) > 2.2;
  }

  /**
   * Hit every hostile in a frontal arc of the source.
   * @param {object} source
   * @param {object} o {range (from the source centre to the target's edge), arc (full angle, rad), damage, kind,
   *   knockback, stagger, maxTargets?, status?, yaw? (default source.yaw), crit?, heavy?}
   * @returns {object[]} actors that were hit (blocked hits count)
   */
  function meleeArc(source, o) {
    const hit = [];
    const actors = G.actors;
    const yaw = o.yaw ?? source.yaw;
    const half = (o.arc ?? Math.PI * 0.5) * 0.5;
    const max = o.maxTargets ?? 99;
    const sx = source.pos.x, sz = source.pos.z;
    for (let i = 0; i < actors.length && hit.length < max; i++) {
      const t = actors[i];
      if (!isHostile(source, t)) continue;
      const dx = t.pos.x - sx, dz = t.pos.z - sz;
      const d = Math.hypot(dx, dz);
      if (d - t.radius > o.range) continue;
      // Wide targets and point-blank targets are forgiving: widen the arc by the angular size of the target.
      const slack = d > 0.01 ? Math.atan2(t.radius, d) : Math.PI;
      if (Math.abs(angleDiff(yaw, yawOf(dx, dz))) > half + slack) continue;
      meleeOpts.amount = o.damage; meleeOpts.kind = o.kind; meleeOpts.knockback = o.knockback; meleeOpts.stagger = o.stagger;
      meleeOpts.status = o.status; meleeOpts.crit = o.crit; meleeOpts.heavy = o.heavy;
      damage(source, t, meleeOpts);
      hit.push(t);
    }
    return hit;
  }
  const meleeOpts = { amount: 0, kind: 'phys', knockback: 0, stagger: 0, status: null, crit: undefined, heavy: false, melee: true };

  /**
   * Area attack, optionally delayed with a ground telegraph.
   * @param {object} o {x, z, r, damage, kind, faction (attacker's), source?, delay=0, telegraph=true, knockback?,
   *   stagger?, status?, shape='circle'|'cone'|'line', yaw?, arc? (cone), width?, length? (line), color?, exclude?,
   *   canBlock=false, onHit?(target, dealt), onResolve?(hits:number)}
   * @returns {{cancel():void}} handle (cancelling a resolved attack is a no-op)
   */
  function aoe(o) {
    let a = null;
    for (let i = 0; i < aoePool.length; i++) if (!aoePool[i].active) { a = aoePool[i]; break; }
    if (!a) {
      if (aoePool.length >= MAX_AOE) return NOOP_HANDLE;
      a = { active: false, gen: 0, tele: null, handle: null };
      a.handle = { cancel: () => cancelAoe(a) };
      aoePool.push(a);
    }
    a.active = true;
    a.x = o.x; a.z = o.z; a.r = o.r ?? o.length ?? 1;
    a.damage = o.damage ?? 0; a.kind = o.kind ?? 'phys';
    a.source = o.source ?? null; a.faction = o.faction ?? a.source?.faction ?? 'enemy';
    a.knockback = o.knockback ?? 0; a.stagger = o.stagger ?? 0; a.status = o.status ?? null;
    a.shape = o.shape ?? 'circle'; a.yaw = o.yaw ?? 0; a.arc = o.arc ?? Math.PI * 0.5;
    a.width = o.width ?? 2; a.length = o.length ?? a.r;
    a.exclude = o.exclude ?? null; a.canBlock = o.canBlock === true;
    a.onHit = o.onHit ?? null; a.onResolve = o.onResolve ?? null;
    a.heavy = o.heavy === true;
    a.t = o.delay ?? 0;
    a.tele = null;
    if (a.t > 0 && o.telegraph !== false) {
      a.tele = G.fx?.telegraph?.({
        x: a.x, z: a.z, r: a.r, dur: a.t, shape: a.shape, yaw: a.yaw, arc: a.arc, width: a.width, length: a.length,
        color: o.color ?? (a.faction === 'hero' ? 0xffc46a : 0xff4a3a),
      }) ?? null;
    }
    if (a.t <= 0) resolveAoe(a);
    return a.handle;
  }
  const NOOP_HANDLE = { cancel() {} };

  function cancelAoe(a) {
    if (!a.active) return;
    a.active = false;
    a.tele?.cancel?.(); a.tele = null;
    a.source = null; a.onHit = null; a.onResolve = null; a.exclude = null; a.status = null;
  }

  function inShape(a, t) {
    const dx = t.pos.x - a.x, dz = t.pos.z - a.z;
    if (a.shape === 'line') {
      const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
      const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      return along >= -t.radius && along <= a.length + t.radius && side <= a.width * 0.5 + t.radius;
    }
    const d = Math.hypot(dx, dz);
    if (d - t.radius > a.r) return false;
    if (a.shape === 'cone') {
      const slack = d > 0.01 ? Math.atan2(t.radius, d) : Math.PI;
      return Math.abs(angleDiff(a.yaw, yawOf(dx, dz))) <= a.arc * 0.5 + slack;
    }
    return true;
  }

  function resolveAoe(a) {
    const actors = G.actors;
    let hits = 0;
    for (let i = 0; i < actors.length; i++) {
      const t = actors[i];
      if (!t.alive || t === a.exclude || !factionsHostile(a.faction, t.faction) || !inShape(a, t)) continue;
      // Knock away from the centre (line attacks push along their direction).
      let dx = t.pos.x - a.x, dz = t.pos.z - a.z;
      if (a.shape === 'line') { dx = Math.sin(a.yaw); dz = Math.cos(a.yaw); }
      aoeDir.x = dx; aoeDir.z = dz;
      aoeOpts.amount = a.damage; aoeOpts.kind = a.kind; aoeOpts.knockback = a.knockback; aoeOpts.stagger = a.stagger;
      aoeOpts.status = a.status; aoeOpts.canBlock = a.canBlock; aoeOpts.heavy = a.heavy;
      aoeOpts.dir = dx * dx + dz * dz > 1e-6 ? aoeDir : null;
      const dealt = damage(a.source, t, aoeOpts);
      hits++;
      a.onHit?.(t, dealt);
    }
    const done = a.onResolve;
    cancelAoe(a);
    done?.(hits);
  }
  const aoeDir = { x: 0, z: 0 };
  const aoeOpts = { amount: 0, kind: 'phys', knockback: 0, stagger: 0, status: null, canBlock: false, dir: null, heavy: false, ranged: true };

  /**
   * @param {{x:number,z:number}} pos centre @param {number} r radius @param {string} faction attacker's faction
   * @returns {object[]} living actors hostile to `faction` whose body overlaps the circle (new array)
   */
  function targetsInRange(pos, r, faction) {
    const out = [];
    const actors = G.actors;
    for (let i = 0; i < actors.length; i++) {
      const t = actors[i];
      if (!t.alive || !factionsHostile(faction, t.faction)) continue;
      const dx = t.pos.x - pos.x, dz = t.pos.z - pos.z;
      const rr = r + t.radius;
      if (dx * dx + dz * dz <= rr * rr) out.push(t);
    }
    return out;
  }

  /**
   * Nearest living hostile of `actor`.
   * @param {object} actor @param {number} maxDist
   * @param {{cone?:number, yaw?:number, exclude?:object[]|Set}} [o] cone = full angle (rad) around yaw (default actor.yaw)
   * @returns {object|null}
   */
  function nearestHostile(actor, maxDist, o = NO_OPTS) {
    const actors = G.actors;
    const yaw = o.yaw ?? actor.yaw;
    const half = o.cone !== undefined ? o.cone * 0.5 : Math.PI;
    const ex = o.exclude;
    let best = null, bestD = maxDist * maxDist;
    for (let i = 0; i < actors.length; i++) {
      const t = actors[i];
      if (!isHostile(actor, t)) continue;
      if (ex && (ex.has ? ex.has(t) : ex.includes(t))) continue;
      const dx = t.pos.x - actor.pos.x, dz = t.pos.z - actor.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= bestD) continue;
      if (half < Math.PI && d2 > 0.01 && Math.abs(angleDiff(yaw, yawOf(dx, dz))) > half) continue;
      best = t; bestD = d2;
    }
    return best;
  }

  /**
   * Freeze-frame: dip G.timeScale for `dur` real seconds. Skipped while another system already slows time, and the
   * old scale is only restored if nobody else changed it meanwhile.
   * @param {number} dur seconds (unscaled) @param {number} [scale=0.06]
   */
  function hitStop(dur, scale = 0.06) {
    if (hitStopLeft <= 0) {
      if (G.timeScale < 0.5) return;
      hitStopPrev = G.timeScale;
    } else if (G.timeScale !== hitStopSet) return;
    hitStopLeft = Math.max(hitStopLeft, dur);
    hitStopSet = Math.min(G.timeScale, scale);
    G.timeScale = hitStopSet;
  }

  function endHitStop() {
    hitStopLeft = 0;
    if (G.timeScale === hitStopSet) G.timeScale = hitStopPrev;
  }

  function sfx(name, pos, minGap = 0.05, opts) {
    const audio = G.audio;
    if (!audio?.playSfx) return;
    const last = sfxClock.get(name);
    if (last !== undefined && clock - last < minGap) return;
    sfxClock.set(name, clock);
    sfxOpts.pos = pos; sfxOpts.vol = opts?.vol; sfxOpts.pitch = opts?.pitch;
    audio.playSfx(name, sfxOpts);
  }
  const sfxOpts = { pos: null, vol: undefined, pitch: undefined };

  function onDamaged(e) {
    const t = e.target, src = e.source;
    if (!t?.pos) return;
    const heroInvolved = t.faction === 'hero' || src?.faction === 'hero';
    if (heroInvolved && (t.faction === 'enemy' || src?.faction === 'enemy')) sinceDamage = 0;

    tmp.set(t.pos.x, t.pos.y + t.height * 0.7, t.pos.z);
    if (e.blocked) {
      sfx(e.perfect ? 'parry' : 'block', t.pos);
      G.fx?.burst?.('sparks', tmp, e.perfect ? { count: 18, scale: 1.2 } : { count: 8 });
      if (e.perfect && t.isPlayer) { hitStop(0.12, 0.05); G.cam?.shake?.(0.3, 0.2); }
    }
    if (e.amount <= 0) return;

    if (!e.dot) {
      G.fx?.burst?.(KIND_FX[e.kind] ?? 'hit', tmp, e.crit ? { count: 14, scale: 1.2 } : { count: 7 });
      if (e.kind === 'phys') sfx(t.hitSfx ?? 'hit_flesh', t.pos);
      if (t.isPlayer) sfx('hurt', t.pos, 0.25); else if (t.isHalfling) sfx('hurt_milo', t.pos, 0.4);
    }
    if (G.settings?.damageNumbers !== false && G.ui?.damageNumber && (e.amount >= 0.5)) {
      tmp.y = t.pos.y + t.height + 0.15;
      G.ui.damageNumber(tmp.clone(), Math.max(1, Math.round(e.amount)), { kind: e.kind, crit: e.crit, heal: false });
    }
    if (e.dot) return;

    // Weighty feedback for big moments around the player.
    const share = e.amount / Math.max(1, t.hpMax);
    if (src?.isPlayer) {
      if (e.heavy || e.crit || e.killed) {
        hitStop(e.heavy ? 0.09 : 0.06);
        G.cam?.shake?.(e.heavy ? 0.35 : 0.2, 0.18);
      } else G.cam?.shake?.(0.08, 0.1);
    } else if (t.isPlayer && share > 0.04) {
      G.cam?.shake?.(clamp(share * 3, 0.2, 0.8), 0.25);
      if (share > 0.2) hitStop(0.07);
    }
  }

  function onHealed(e) {
    const t = e.target;
    if (!t?.pos || t.faction !== 'hero' || !G.ui?.damageNumber || G.settings?.damageNumbers === false) return;
    if (e.amount < t.hpMax * 0.04) return;
    tmp.set(t.pos.x, t.pos.y + t.height + 0.15, t.pos.z);
    G.ui.damageNumber(tmp.clone(), Math.round(e.amount), { kind: 'light', crit: false, heal: true });
  }

  function threatened() {
    if (sinceDamage < 4) return true;
    const p = G.player, m = G.halfling, list = G.enemies;
    if (!p?.alive) return false;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.faction !== 'enemy') continue;
      const near = e.aggro === 'idle' ? 0.5 : 1;
      const dp = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      if (dp < THREAT_RADIUS * near) return true;
      if (m?.alive && Math.hypot(e.pos.x - m.pos.x, e.pos.z - m.pos.z) < THREAT_RADIUS * 0.8 * near) return true;
    }
    return false;
  }

  // Soft push-apart so bodies never stack. Dodging actors (i-frames) slip through.
  function separate() {
    const actors = G.actors;
    const n = actors.length;
    for (let i = 0; i < n; i++) {
      const a = actors[i];
      if (!a.alive || a.noCollide || a.iframes > 0) continue;
      for (let j = i + 1; j < n; j++) {
        const b = actors[j];
        if (!b.alive || b.noCollide || b.iframes > 0) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        let d = Math.sqrt(d2), nx, nz;
        if (d < 1e-3) { nx = Math.cos(i * 2.4 + j); nz = Math.sin(i * 2.4 + j); d = 0; } else { nx = dx / d; nz = dz / d; }
        const push = (min - d) * 0.6;
        const wa = b.mass / (a.mass + b.mass), wb = 1 - wa;
        a.moveBy(-nx * push * wa, -nz * push * wa);
        b.moveBy(nx * push * wb, nz * push * wb);
      }
    }
  }

  /** Advance delayed attacks, hit-stop, combat state and body separation. */
  function update(dt) {
    const scale = G.timeScale > 1e-4 ? G.timeScale : 1;
    const real = dt / scale;
    clock += real;
    if (hitStopLeft > 0) {
      hitStopLeft -= real;
      if (hitStopLeft <= 0) endHitStop();
    }
    for (let i = 0; i < aoePool.length; i++) {
      const a = aoePool[i];
      if (!a.active) continue;
      a.t -= dt;
      if (a.t <= 0) resolveAoe(a);
    }
    separate();

    sinceDamage += dt;
    threatCheck -= dt;
    if (threatCheck <= 0) {
      threatCheck = 0.25;
      if (threatened()) {
        threatTimer = COMBAT_LINGER;
        if (!combat.inCombat) { combat.inCombat = true; G.events.emit('combat:start', {}); }
      }
    }
    if (combat.inCombat) {
      threatTimer -= dt;
      if (threatTimer <= 0) { combat.inCombat = false; G.events.emit('combat:end', {}); }
    }
  }

  /** Drop pending attacks and leave combat (chapter unload / retry). */
  function reset() {
    for (let i = 0; i < aoePool.length; i++) cancelAoe(aoePool[i]);
    if (hitStopLeft > 0) endHitStop();
    sinceDamage = 99; threatTimer = 0;
    if (combat.inCombat) { combat.inCombat = false; G.events.emit('combat:end', {}); }
  }

  /** Unsubscribe from the event bus. */
  function dispose() {
    reset();
    for (const off of offs) off();
    offs.length = 0;
  }

  return combat;
}
