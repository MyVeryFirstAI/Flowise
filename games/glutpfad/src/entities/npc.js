// Non-player characters: villagers who idle, look at the hero, wander and walk where the story sends them, and
// allies (faction 'hero') who fight nearby enemies. Allies never die: they go down for a while and get up again.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp, clamp01, damp, dampAngle, yawOf } from '../core/util.js';
import { Actor } from './actor.js';
import { Navigator, burstAt } from './enemy.js';
import { LEVEL_SCALE } from './enemyTypes.js';

const LOOK_RADIUS = 6;
const WANDER_RADIUS = 4;
const ALLY_SENSE = 15, ALLY_LEASH = 20;
const ALLY_DOWN_TIME = 12;
const ARCHER_RANGE = [7, 13];

/** Fighting roles of the ally models; other models only fight when createNpc gets `ally`. */
const ALLY_ROLES = { elf_guard: 'archer', dwarf_guard: 'soldier', ranger: 'archer' };
const DEFAULT_ALLIES = { elf_guard: true, dwarf_guard: true };

const CATCH_UP_SPEED = 7, LOST_RANGE = 45;   // followers sprint after the party, and step to it when it got out of reach

/** Ally combat values at level 1 (they help, the hero decides the fight). */
const ROLE = {
  soldier: { hp: 150, atk: 20, def: 10, speed: 4.2, reach: 1.9, windup: 0.45, recover: 0.8, rest: 1.5, damage: 1, clips: ['attack1', 'attack2'] },
  archer: { hp: 110, atk: 18, def: 5, speed: 4.4, reach: 15, windup: 0.9, recover: 0.6, rest: 2.2, damage: 1 },
};

const tmpFrom = new THREE.Vector3(), tmpLook = new THREE.Vector3();
const arcOpts = { range: 1.9, arc: 1.6, damage: 0, kind: 'phys', knockback: 1.5, stagger: 8 };
const arrowOpts = { kind: 'arrow', from: null, dir: null, target: null, speed: 26, gravity: 3, damage: 0, faction: 'hero', source: null,
  stagger: 6, knockback: 1, lead: 0.5 };

let wanderSeed = 0;

/** A villager, quest giver or ally. Create through createNpc(). */
export class Npc extends Actor {
  /**
   * @param {string} npcId id used by the story (speaker id, npc beats)
   * @param {number} x @param {number} z
   * @param {{name?:string, model?:string, yaw?:number, wander?:boolean|number, ally?:boolean|'soldier'|'archer', faction?:string,
   *   level?:number, prompt?:string, onInteract?:Function, visual?:object, look?:object}} [o] look: options of
   *   buildCharacter (scale, colors, outfit, weapons, …)
   */
  constructor(npcId, x, z, o = {}) {
    const model = o.model ?? 'villager_m';
    const wantsAlly = o.ally ?? (o.faction === 'hero' || DEFAULT_ALLIES[model] === true);
    const role = wantsAlly ? (typeof o.ally === 'string' ? o.ally : ALLY_ROLES[model] ?? 'soldier') : null;
    const spec = role ? ROLE[role] : null;
    const level = Math.max(1, o.level ?? G.chapter?.enemyLevel ?? 1);
    const grow = (k) => Math.pow(k, level - 1);
    super({
      id: `npc_${npcId}`, typeId: model, name: o.name ?? '', faction: role ? 'hero' : 'neutral', x, z, yaw: o.yaw, level,
      model: o.visual ? undefined : model, visual: o.visual, visualOpts: o.look,
      hp: spec ? Math.round(spec.hp * grow(LEVEL_SCALE.hp)) : 50,
      stats: spec ? { atk: spec.atk * grow(LEVEL_SCALE.atk), def: spec.def * grow(LEVEL_SCALE.def), speed: spec.speed, poise: 30 }
        : { atk: 0, def: 0, speed: 3, poise: 30 },
      autoRemove: false,
    });
    /** Story id (dialogue speaker, npc beats). */
    this.npcId = npcId;
    /** Interaction prompt; the hero can talk to the NPC when prompt and onInteract are set. */
    this.prompt = o.prompt ?? null;
    this.onInteract = o.onInteract ?? null;
    this.interactRadius = 2.6;
    /** 'soldier' | 'archer' for allies, null for peaceful NPCs. */
    this.role = role;
    this.spec = spec;
    /** Allies: true while knocked down (enemies ignore them, they get up on their own). */
    this.downed = false;
    this.downedTimer = 0;
    /** 'hold' (stay around the post), 'follow' (stay near the hero) or 'guard' (stay near Milo). */
    this.order = 'hold';
    this.home = { x, z };
    this.homeYaw = this.yaw;
    this.wander = o.wander === true ? WANDER_RADIUS : typeof o.wander === 'number' ? o.wander : 0;
    this.nav = new Navigator(this);
    this.walk = null;                        // {pts, i, speed, resolve}
    this.target = null;
    this.wx = 0; this.wz = 0; this.mvx = 0; this.mvz = 0;
    this._clip = null; this._looking = false;
    /** Clip he rests in instead of standing ('sit', 'kneel', …), and his see-through and vanishing state (see dress). */
    this.pose = null; this.spirit = 1; this._gone = 0; this._goneDur = 0;
    this._senseT = Math.random() * 0.4; this._restT = 1; this._swing = null; this._swingT = 0; this._swingN = 0;
    this._wanderT = 3 + ((wanderSeed++ * 1.7) % 5); this._wanderTo = null;
    if (role) this.deathless = true;         // allies are never a fail condition
    else this.invulnerable = true;
  }

  // ───────────────────────────── appearance ─────────────────────────────

  /**
   * Take over the looks of an npc beat; fields that are missing stay as they are.
   * @param {{pose?:string|null, spirit?:number, glow?:number, aura?:number|null}} def pose: resting clip ·
   *   spirit: 0..1 how solid he is · glow: strength of his lights · aura: colour of light around him
   */
  dress(def) {
    if (def.pose !== undefined && def.pose !== this.pose) { this.pose = def.pose; this._clip = null; }
    if (def.spirit !== undefined) { this.spirit = clamp01(def.spirit); this.rig?.setOpacity?.(this.spirit); }
    if (def.glow !== undefined) this.visual?.setGlow?.(def.glow);
    if (def.aura !== undefined) this.rig?.setAura?.(def.aura);
  }

  /** Fade away within `dur` seconds and leave the scene. */
  vanish(dur) { this._gone = this._goneDur = Math.max(0.1, dur); }

  // ───────────────────────────── orders ─────────────────────────────

  /**
   * Walk to a point (around obstacles). Cancels a running walk (its promise resolves false).
   * @param {{x:number,z:number}} pos @param {number} [speed=1.6] m/s
   * @returns {Promise<boolean>} true on arrival
   */
  walkTo(pos, speed = 1.6) { return this.walkPath([pos], speed); }

  /**
   * Walk along points.
   * @param {{x:number,z:number}[]} points @param {number} [speed=1.6] m/s
   * @returns {Promise<boolean>} true at the last point, false when cancelled
   */
  walkPath(points, speed = 1.6) {
    this.cancelWalk();
    if (!points?.length || !this.alive) return Promise.resolve(false);
    return new Promise((resolve) => {
      this.walk = { pts: points.map((p) => ({ x: p.x, z: p.z })), i: 0, speed: Math.max(0.3, speed), resolve };
    });
  }

  /** Stop walking; the NPC makes the spot it stands on its new post. */
  cancelWalk() { this._endWalk(false); }

  _endWalk(ok) {
    const w = this.walk;
    if (!w) return;
    this.walk = null;
    this.home.x = this.pos.x; this.home.z = this.pos.z;
    this._wanderTo = null;
    w.resolve(ok);
  }

  /**
   * Simple standing order for allies and companions.
   * @param {'hold'|'follow'|'guard'} order @param {{x:number,z:number}} [pos] new post for 'hold'
   */
  setOrder(order, pos) {
    if (order !== 'hold' && order !== 'follow' && order !== 'guard') return;
    this.order = order;
    if (order === 'hold') { this.home.x = pos?.x ?? this.pos.x; this.home.z = pos?.z ?? this.pos.z; }
  }

  /** Turn a peaceful NPC into an ally (or back with `false`). @param {boolean|'soldier'|'archer'} role */
  setAlly(role) {
    const r = role === true ? ALLY_ROLES[this.typeId] ?? 'soldier' : role || null;
    if (r === this.role) return;
    this.role = r;
    this.spec = r ? ROLE[r] : null;
    this.faction = r ? 'hero' : 'neutral';
    this.deathless = !!r; this.invulnerable = !r;
    this.target = null;
    this._swing = null; this._hit = false;       // a blow begun in the old role has no numbers any more
    if (this.downed) { this.downed = false; this.superArmor = false; }
    if (this.state !== 'idle') { this.state = 'idle'; this._clip = null; }
    if (!r) return;
    const grow = (k) => Math.pow(k, this.level - 1);
    this.hpMax = Math.round(this.spec.hp * grow(LEVEL_SCALE.hp)); this.hp = this.hpMax;
    this.base.atk = this.spec.atk * grow(LEVEL_SCALE.atk); this.base.def = this.spec.def * grow(LEVEL_SCALE.def);
    this.base.speed = this.spec.speed;
    this.refreshStats();
  }

  // ───────────────────────────── frame ─────────────────────────────

  update(dt) {
    if (!this.alive) { super.update(dt); return; }
    if (this._gone > 0) {
      this._gone -= dt;
      this.rig?.setOpacity?.(this.spirit * clamp01(this._gone / this._goneDur));
      if (this._gone <= 0) { G.game?.removeActor?.(this); return; }
    }
    if (this.downed) this._updateDowned(dt);
    else {
      this.wx = 0; this.wz = 0;
      if (!this.canAct) this._swing = null;
      else if (this._swing) this._updateSwing(dt);
      else if (this.walk) this._updateWalk(dt);
      else if (this.role && this._fight(dt)) { /* fighting */ }
      else this._idle(dt);
      this._move(dt);
      this._animate();
    }
    super.update(dt);
  }

  _updateWalk(dt) {
    const w = this.walk, pt = w.pts[w.i];
    const d = this.nav.steer(pt.x, pt.z, dt);
    this.wx = this.nav.dx * w.speed; this.wz = this.nav.dz * w.speed;
    if (d < 0.6 && ++w.i >= w.pts.length) { this.wx = 0; this.wz = 0; this._endWalk(true); }
  }

  // Post for the current order.
  _anchor() {
    const a = this.order === 'follow' ? G.player : this.order === 'guard' ? G.halfling : null;
    return a?.alive ? a.pos : this.home;
  }

  _idle(dt) {
    const hero = G.player, anchor = this._anchor();
    const dHome = Math.hypot(anchor.x - this.pos.x, anchor.z - this.pos.z);
    const keep = this.order === 'hold' ? 0.7 : 3.2;
    if (this.order !== 'hold' && dHome > LOST_RANGE) {             // left far behind by the party
      const spot = G.level?.randomPointNear?.(anchor.x, anchor.z, 4) ?? anchor;
      this.teleport(spot.x, spot.z);
      this.nav.reset();
      return;
    }
    if (dHome > keep + (this._returning ? 0 : 0.8)) {
      this._returning = true;
      const sp = dHome > 12 ? Math.max(this.stats.speed, CATCH_UP_SPEED) : dHome > 7 ? this.stats.speed : 1.6;
      this.nav.steer(anchor.x, anchor.z, dt);
      this.wx = this.nav.dx * sp; this.wz = this.nav.dz * sp;
      this._look(null);
      return;
    }
    this._returning = false;
    const near = hero?.alive && this.distanceTo(hero) < LOOK_RADIUS;
    if (near) {
      this._look(hero);
      if (this.distanceTo(hero) < 3.2 && !this.pose) this.faceTowards(hero.pos.x, hero.pos.z, dt, 3);
      this._wanderTo = null;
      return;
    }
    this._look(null);
    if (this.wander > 0 && this.order === 'hold') this._stroll(dt);
    else if (this.order === 'hold' && dHome < 0.9) this.yaw = dampAngle(this.yaw, this.homeYaw, 2, dt);
  }

  // Wander: amble to a random spot near home, pause, repeat.
  _stroll(dt) {
    const to = this._wanderTo;
    if (to) {
      const d = this.nav.steer(to.x, to.z, dt);
      this.wx = this.nav.dx * 1.1; this.wz = this.nav.dz * 1.1;
      if (d < 0.5 || (this._wanderT -= dt) < -8) { this._wanderTo = null; this._wanderT = 3 + Math.random() * 6; }
      return;
    }
    if ((this._wanderT -= dt) > 0) return;
    const ang = Math.random() * Math.PI * 2, r = 1 + Math.random() * (this.wander - 1);
    const x = this.home.x + Math.sin(ang) * r, z = this.home.z + Math.cos(ang) * r;
    if (G.level?.isWalkable && !G.level.isWalkable(x, z, this.radius)) { this._wanderT = 1; return; }
    this._wanderTo = this._spot ??= { x: 0, z: 0 };
    this._wanderTo.x = x; this._wanderTo.z = z;
    this._wanderT = 0;
  }

  _look(who) {
    const on = !!who;
    if (!on && !this._looking) return;
    this._looking = on;
    if (!this.anim?.lookAt) return;
    this.anim.lookAt(on ? tmpLook.set(who.pos.x, who.pos.y + who.height * 0.9, who.pos.z) : null);
  }

  // ───────────────────────────── ally combat ─────────────────────────────

  // Pick the nearest enemy around the post and fight it. @returns {boolean} whether there is something to fight
  _fight(dt) {
    if (this._restT > 0) this._restT -= dt;
    this._senseT -= dt;
    if (this._senseT <= 0) {
      this._senseT = 0.4;
      const anchor = this._anchor(), list = G.enemies;
      let best = null, bestD = ALLY_SENSE;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e.alive || e.faction !== 'enemy' || (e.aggro === 'idle' && !e.isBoss)) continue;
        if (Math.hypot(e.pos.x - anchor.x, e.pos.z - anchor.z) > ALLY_LEASH) continue;
        const d = this.distanceTo(e) * (e === this.target ? 0.7 : 1);
        if (d < bestD) { bestD = d; best = e; }
      }
      this.target = best;
    }
    const t = this.target;
    if (!t?.alive) { this.target = null; return false; }
    this._look(null);
    const s = this.spec, d = this.distanceTo(t), gap = d - t.radius - this.radius;
    this.faceTowards(t.pos.x, t.pos.z, dt, 8);
    if (this.role === 'archer') {
      // Shoot whenever ready, even with an enemy close by; gain distance only between two shots.
      if (gap > ARCHER_RANGE[1]) this._steer(t.pos.x, t.pos.z, s.speed, dt);
      else if (this._restT <= 0 && (!G.level?.hasLineOfSight || G.level.hasLineOfSight(this.pos, t.pos))) this._startSwing(t);
      else if (gap < ARCHER_RANGE[0] - 2) this._steer(this.pos.x * 2 - t.pos.x, this.pos.z * 2 - t.pos.z, s.speed * 0.8, dt);
    } else if (gap > s.reach * 0.75) this._steer(t.pos.x, t.pos.z, s.speed, dt);
    else if (this._restT <= 0) this._startSwing(t);
    return true;
  }

  _steer(x, z, speed, dt) {
    this.nav.steer(x, z, dt);
    this.wx = this.nav.dx * speed; this.wz = this.nav.dz * speed;
  }

  _startSwing(t) {
    const s = this.spec, anim = this.anim;
    this._swing = t; this._swingT = 0; this._hit = false;
    this.state = 'attack';
    this._clip = null;
    if (!anim) return;
    const clip = this.role === 'archer' ? 'bow_draw' : s.clips[this._swingN++ % s.clips.length];
    const mark = anim.mark?.(clip, this.role === 'archer' ? 'ready' : 'hit', 0.5) ?? 0.5;
    const dur = anim.duration?.(clip) ?? 0;
    anim.play(clip, { fade: 0.08, loop: false, restart: true, speed: dur > 0 ? clamp(dur * mark / s.windup, 0.3, 4) : 1 });
    if (this.role === 'archer') G.audio?.playSfx?.('bow_draw', { pos: this.pos, vol: 0.5 });
  }

  _updateSwing(dt) {
    const s = this.spec, t = this._swing;
    this._swingT += dt;
    if (t.alive && this._swingT < s.windup) this.faceTowards(t.pos.x, t.pos.z, dt, 9);
    if (!this._hit && this._swingT >= s.windup) {
      this._hit = true;
      if (this.role === 'archer') this._loose(t);
      else {
        arcOpts.range = s.reach; arcOpts.damage = this.stats.atk * s.damage;
        G.combat?.meleeArc(this, arcOpts);
        G.audio?.playSfx?.('swing', { pos: this.pos });
      }
    }
    if (this._swingT >= s.windup + s.recover) {
      this._swing = null;
      this.state = 'idle';
      this._restT = s.rest * (0.8 + Math.random() * 0.5);
    }
  }

  _loose(t) {
    const o = arrowOpts;
    o.from = tmpFrom.set(this.pos.x, this.pos.y + this.height * 0.75, this.pos.z);
    o.target = t.alive ? t : null;
    if (!o.target) return;
    o.source = this; o.damage = this.stats.atk * this.spec.damage;
    G.projectiles?.spawn(o);
    this.anim?.play('bow_release', { fade: 0.05, loop: false, restart: true });
    G.audio?.playSfx?.('bow_release', { pos: this.pos });
  }

  onDamaged(info, dealt) {
    if (!this.role || this.downed || dealt <= 0 || this.hp > 1.001) return;
    // Out of the fight for a while, never dead.
    this.downed = true;
    this.downedTimer = ALLY_DOWN_TIME;
    this.invulnerable = true; this.superArmor = true;
    this.statuses.clear();
    this._swing = null; this.target = null; this.state = 'down';
    this.wx = 0; this.wz = 0; this.mvx = 0; this.mvz = 0;
    this.anim?.play('down', { fade: 0.25, loop: true });
    this._clip = 'down';
  }

  _updateDowned(dt) {
    this.downedTimer -= dt;
    if (this.downedTimer > 0) return;
    this.downed = false;
    this.invulnerable = false; this.superArmor = false;
    this.hp = Math.max(this.hp, this.hpMax * 0.5);
    this.setIFrames(1.5);
    this.state = 'idle';
    this._clip = null; this._restT = 1.2;
    burstAt(this, 'heal', 8, 0.8);
  }

  // ───────────────────────────── movement and animation ─────────────────────────────

  _move(dt) {
    this.mvx = damp(this.mvx, this.wx, 8, dt); this.mvz = damp(this.mvz, this.wz, 8, dt);
    const speed = Math.hypot(this.mvx, this.mvz);
    if (speed < 0.05 || !this.canMove) return;
    this.moveBy(this.mvx * dt, this.mvz * dt);
    this.nav.wanted += speed * dt;
    if (speed > 0.3 && !this.target && !this._swing) this.yaw = dampAngle(this.yaw, yawOf(this.mvx, this.mvz), 8, dt);
  }

  _animate() {
    const anim = this.anim;
    if (!anim || this._swing || this.staggerT > 0) return;
    const speed = Math.hypot(this.mvx, this.mvz);
    const s01 = clamp01(speed / 4.4);
    anim.setMoveBlend?.(s01, speed);
    const clip = s01 > 0.6 ? 'run' : s01 > 0.05 ? 'walk' : this.pose ?? 'idle';
    if (clip !== this._clip) { this._clip = clip; anim.play(clip, { fade: 0.2, loop: true }); }
  }

  onStagger() { this._swing = null; this._clip = null; this.mvx = 0; this.mvz = 0; }

  dispose() {
    this._endWalk(false);
    this.onInteract = null; this.target = null;
    super.dispose();
  }
}

/**
 * Create an NPC. The caller adds it to the game with G.game.addActor.
 * @param {string} npcId story id
 * @param {number} x @param {number} z
 * @param {{name?:string, model?:string, yaw?:number, wander?:boolean|number, ally?:boolean|'soldier'|'archer', faction?:string,
 *   level?:number, prompt?:string, onInteract?:Function, look?:object}} [opts]
 * @returns {Npc}
 */
export function createNpc(npcId, x, z, opts) {
  return new Npc(npcId, x, z, opts);
}
