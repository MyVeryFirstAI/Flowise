// Actor: base class of everything that lives, fights and dies (player, Milo, enemies, bosses, NPCs).
// Owns position/facing, hit points, mitigation, block, i-frames, poise/stagger, knockback, statuses and death.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp, angleDiff, dampAngle, yawOf } from '../core/util.js';
import { buildCharacter } from './characters.js';
import { createStatuses } from '../combat/status.js';

/** Armour constant: damage taken is multiplied by DEF_K / (DEF_K + def). */
export const DEF_K = 50;
const KNOCK_DAMPING = 7;
const MAX_BODY_RADIUS = 0.55;
const FLASH_TIME = 0.14;
const SINK_TIME = 1.1;

let nextActorId = 1;
const flashColor = new THREE.Color();

export class Actor {
  /**
   * @param {object} [o]
   * @param {string} [o.id] unique id (generated when omitted)
   * @param {string} [o.typeId] @param {string} [o.name]
   * @param {'hero'|'enemy'|'neutral'} [o.faction='enemy']
   * @param {boolean} [o.isPlayer] @param {boolean} [o.isHalfling] @param {boolean} [o.isBoss]
   * @param {number} [o.x] @param {number} [o.z] @param {number} [o.yaw]
   * @param {number} [o.radius] @param {number} [o.height] @param {number} [o.level=1]
   * @param {number} [o.hp] hit points (also the maximum unless hpMax is given) @param {number} [o.hpMax]
   * @param {number} [o.stamina] @param {number} [o.staminaMax]
   * @param {{atk?:number,def?:number,speed?:number,critChance?:number,critMult?:number,poise?:number}} [o.stats] base stats
   * @param {Object<string,number>} [o.resist] damage-taken multiplier per damage kind (1 = normal, 0.5 = resistant)
   * @param {string} [o.model] model id for buildCharacter @param {object} [o.visualOpts] options passed to buildCharacter
   * @param {object} [o.visual] ready-made visual {group, rig, anim, sockets, height, radius, dispose}
   * @param {number} [o.mass] weight used when actors push each other apart
   * @param {number} [o.knockResist] 0..1 @param {number} [o.ccResist] 0..1 shortens root/stun/freeze
   * @param {Object<string,boolean>} [o.statusImmune] @param {string} [o.hitSfx] sfx played when hit
   * @param {number} [o.staggerGrace] seconds of poise immunity after a stagger ends (prevents stun-locks)
   * @param {number} [o.corpseTime] seconds a corpse stays before it sinks away
   * @param {boolean} [o.autoRemove] remove from the game after the corpse sank (default: all but player and Milo)
   */
  constructor(o = {}) {
    this.id = o.id ?? `actor${nextActorId++}`;
    this.typeId = o.typeId ?? 'actor';
    this.name = o.name ?? '';
    this.faction = o.faction ?? 'enemy';
    this.isPlayer = !!o.isPlayer; this.isHalfling = !!o.isHalfling; this.isBoss = !!o.isBoss;
    this.level = o.level ?? 1;

    const visual = o.visual ?? (o.model ? buildCharacter(o.model, o.visualOpts) : null);
    this.visual = visual;
    this.group = visual?.group ?? new THREE.Group();
    this.rig = visual?.rig ?? null;
    this.anim = visual?.anim ?? null;
    this.sockets = visual?.sockets ?? null;
    this.radius = o.radius ?? visual?.radius ?? 0.4;
    this.height = o.height ?? visual?.height ?? 1.7;
    /** Radius used against walls and props: wide bodies still fit through every gap the path finder offers. */
    this.bodyRadius = Math.min(this.radius, MAX_BODY_RADIUS);
    // Bosses and bystanders are not shoved around by the crowd.
    this.mass = o.mass ?? this.radius * this.radius * this.height * (this.isBoss ? 30 : this.faction === 'neutral' ? 300 : 6);

    this.pos = new THREE.Vector3(o.x ?? 0, 0, o.z ?? 0);
    this.pos.y = o.y ?? G.level?.heightAt?.(this.pos.x, this.pos.z) ?? 0;
    this.vel = new THREE.Vector3();          // measured velocity (m/s), used for aim leading
    this.knock = new THREE.Vector3();        // knockback velocity, decays
    this.yaw = o.yaw ?? 0;
    this.yOffset = 0;                        // visual lift (flyers, hops); gameplay stays on the ground plane
    this._last = this.pos.clone();

    const s = o.stats ?? {};
    /** Base stats before status effects. */
    this.base = { atk: s.atk ?? 5, def: s.def ?? 0, speed: s.speed ?? 3, critChance: s.critChance ?? 0, critMult: s.critMult ?? 1.5, poise: s.poise ?? 10 };
    /** Final stats (base × status modifiers). */
    this.stats = { ...this.base };
    this.resist = { ...(o.resist ?? {}) };
    this.hpMax = o.hpMax ?? o.hp ?? 10;
    this.hp = o.hp ?? this.hpMax;
    this.staminaMax = o.staminaMax ?? o.stamina ?? 0;
    this.stamina = o.stamina ?? this.staminaMax;
    this.alive = true;
    this.invulnerable = false;
    this.deathless = false;                  // hp never drops below 1 (scripted survival)
    this.damageTakenMul = 1;
    this.lifesteal = 0;
    this.knockResist = o.knockResist ?? (this.isBoss ? 0.85 : 0);
    this.ccResist = o.ccResist ?? (this.isBoss ? 0.6 : 0);
    this.statusImmune = o.statusImmune ?? null;
    this.hitSfx = o.hitSfx ?? 'hit_flesh';
    this.noCollide = false;

    this.state = 'idle';
    this.statuses = createStatuses(this);
    this.iframes = 0;
    this.superArmor = false;                 // ignores poise damage while true
    this.poiseDmg = 0;
    this.staggerT = 0;
    this.staggerGrace = o.staggerGrace ?? (this.isPlayer || this.isHalfling ? 1.2 : this.isBoss ? 2.5 : 0.3);
    this._graceT = 0;

    // Blocking: the controller that owns this actor toggles `blocking`; blockTime restarts whenever the guard drops.
    this.blocking = false;
    this.blockTime = 0;                      // seconds since the block was raised
    this.blockArc = Math.PI * 0.8;           // full frontal arc
    this.blockPower = 0.7;                   // fraction of damage removed
    this.blockCost = 0.5;                    // stamina per point of pre-block damage
    this.perfectWindow = 0;                  // seconds after raising the block that count as a perfect block (0 = never)
    this.perfectStagger = 1;                 // stagger inflicted on a parried melee attacker

    this.deadT = 0;
    this.corpseTime = o.corpseTime ?? 2.6;
    this.autoRemove = o.autoRemove ?? !(this.isPlayer || this.isHalfling);
    this.removed = false;
    this._flashT = 0;
    this._flashMats = null;
    this._disposed = false;
    this._syncVisual();
  }

  /** False while rooted, stunned, staggered or dead. */
  get canMove() { return this.alive && this.staggerT <= 0 && !this.statuses.rooted; }
  /** False while stunned, frozen, staggered or dead. */
  get canAct() { return this.alive && this.staggerT <= 0 && !this.statuses.stunned; }
  get staggered() { return this.staggerT > 0; }
  get hp01() { return this.hpMax > 0 ? this.hp / this.hpMax : 0; }

  /** Recompute final stats from base stats and status modifiers. */
  refreshStats() {
    const b = this.base, s = this.stats, st = this.statuses;
    s.atk = b.atk * st.atkMul;
    s.def = b.def;
    s.speed = b.speed * st.speedMul;
    s.critChance = b.critChance; s.critMult = b.critMult; s.poise = b.poise;
    st.dirty = false;
  }

  /** Per-frame upkeep. Subclasses run their own logic first, then call super.update(dt). */
  update(dt) {
    if (!this.alive) { this._updateDead(dt); return; }
    this.statuses.update(dt);
    if (!this.alive) { this._updateDead(dt); return; }
    if (this.statuses.dirty) this.refreshStats();

    if (this.iframes > 0) this.iframes -= dt;
    if (this.blocking) this.blockTime += dt; else this.blockTime = 0;
    if (this.poiseDmg > 0) this.poiseDmg = Math.max(0, this.poiseDmg - this.stats.poise * 0.4 * dt);
    if (this._graceT > 0) this._graceT -= dt;
    if (this.staggerT > 0) {
      this.staggerT -= dt;
      if (this.staggerT <= 0) {
        this.staggerT = 0; this._graceT = this.staggerGrace;
        if (this.state === 'stagger') this.state = 'idle';
        this.onStaggerEnd?.();
      }
    }

    const k = this.knock;
    if (k.x !== 0 || k.z !== 0) {
      this.moveBy(k.x * dt, k.z * dt);
      const f = Math.exp(-KNOCK_DAMPING * dt);
      k.x *= f; k.z *= f;
      if (k.x * k.x + k.z * k.z < 0.04) k.set(0, 0, 0);
    }

    if (dt > 1e-5) {
      const inv = 1 / dt, l = this._last, p = this.pos;
      this.vel.set((p.x - l.x) * inv, (p.y - l.y) * inv, (p.z - l.z) * inv);
      l.copy(p);
    }
    if (this._flashT > 0) { this._flashT -= dt; this._applyFlash(Math.max(0, this._flashT / FLASH_TIME)); }
    this._syncVisual();
    this.anim?.update(dt);
  }

  /** Move on the ground plane through the level's collision. */
  moveBy(dx, dz) {
    const level = G.level;
    if (level?.resolveMove) level.resolveMove(this.pos, this.bodyRadius, dx, dz);
    else { this.pos.x += dx; this.pos.z += dz; }
  }

  /** Place the actor (no collision), snap to the ground and forget velocity. */
  teleport(x, z, yaw) {
    this.pos.x = x; this.pos.z = z;
    this.pos.y = G.level?.heightAt?.(x, z) ?? this.pos.y;
    if (yaw !== undefined) this.yaw = yaw;
    this._last.copy(this.pos); this.vel.set(0, 0, 0); this.knock.set(0, 0, 0);
    this._syncVisual();
  }

  /** Turn toward a point; with dt the turn is smoothed (rate = turn speed lambda), without it snaps. */
  faceTowards(x, z, dt, rate = 12) {
    const dx = x - this.pos.x, dz = z - this.pos.z;
    if (dx * dx + dz * dz < 1e-6) return;
    const target = yawOf(dx, dz);
    this.yaw = dt === undefined ? target : dampAngle(this.yaw, target, rate, dt);
  }

  /** Horizontal distance to an actor or a position {x,z}. */
  distanceTo(o) {
    const p = o.pos ?? o;
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
  }

  /**
   * Apply a hit. Handles i-frames, armour, resistances, block/perfect block, shields, poise and death.
   * @param {object} info {amount, kind='phys', source?, knockback?, stagger?, crit?, canBlock=true, dir?:{x,z} travel
   *   direction of the hit, dot?:boolean ignores armour/block/reactions, ranged?, heavy?}. The function sets
   *   info.blocked / info.perfect / info.evaded.
   * @returns {number} hit points actually removed
   */
  takeDamage(info) {
    info.blocked = false; info.perfect = false; info.evaded = false;
    if (!this.alive) return 0;
    if (this.invulnerable || this.iframes > 0) { info.evaded = true; return 0; }
    const kind = info.kind ?? 'phys';
    const src = info.source ?? null;
    const dot = info.dot === true;

    // Direction the hit travels in (attacker → target).
    let dx = 0, dz = 0;
    if (info.dir) { dx = info.dir.x; dz = info.dir.z; } else if (src?.pos) { dx = this.pos.x - src.pos.x; dz = this.pos.z - src.pos.z; }
    const len = Math.hypot(dx, dz);
    if (len > 1e-4) { dx /= len; dz /= len; } else { dx = -Math.sin(this.yaw); dz = -Math.cos(this.yaw); }

    let amt = Math.max(0, info.amount ?? 0);
    if (!dot) amt *= DEF_K / (DEF_K + Math.max(0, this.stats.def));
    amt *= (this.resist[kind] ?? 1) * this.statuses.takenMul * this.damageTakenMul;

    let guardBroken = false;
    if (this.blocking && info.canBlock !== false && !dot) {
      const off = Math.abs(angleDiff(this.yaw, yawOf(-dx, -dz)));
      if (off <= this.blockArc * 0.5) {
        info.blocked = true;
        if (this.perfectWindow > 0 && this.blockTime <= this.perfectWindow) {
          info.perfect = true; amt = 0;
        } else if (this.staminaMax > 0) {
          const cost = amt * this.blockCost;
          if (this.stamina >= cost) { this.stamina -= cost; amt *= 1 - this.blockPower; }
          else { this.stamina = 0; amt *= 1 - this.blockPower * 0.5; guardBroken = true; }
        } else amt *= 1 - this.blockPower;
      }
    }

    amt = this.statuses.absorb(amt);
    const before = this.hp;
    this.hp = Math.max(this.deathless ? Math.min(1, before) : 0, before - amt);
    const dealt = before - this.hp;

    let staggerDur = 0;
    if (!dot) {
      if (info.knockback) this.push(dx, dz, info.knockback * (info.blocked ? 0.3 : 1));
      if (info.stagger && !info.blocked && !this.superArmor && this._graceT <= 0 && this.staggerT <= 0) {
        this.poiseDmg += info.stagger;
        if (this.poiseDmg >= this.stats.poise) {
          staggerDur = clamp(0.35 + 0.25 * (info.stagger / Math.max(1, this.stats.poise)), 0.35, 0.9);
          this.poiseDmg = 0;
        }
      }
      if (dealt > 0) {
        this.flash();
        // Additive flinch in the direction of the blow (local space: x = right, z = forward).
        const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
        this.anim?.flinch?.(clamp(dealt / this.hpMax * 10, 0.4, 1.4), dz * sin - dx * cos, dx * sin + dz * cos);
      }
      if (info.perfect && src && !info.ranged) src.receiveParry?.(this);
    }
    if (kind === 'fire' && dealt > 0 && this.statuses.has('frozen')) this.statuses.remove('frozen');

    if (dealt > 0 || info.blocked) {
      G.events.emit('actor:damaged', {
        target: this, source: src, amount: dealt, kind, crit: !!info.crit, blocked: info.blocked,
        perfect: info.perfect, dot, heavy: !!info.heavy, killed: this.hp <= 0,
      });
    }
    this.onDamaged?.(info, dealt);
    if (this.hp <= 0) this.die(src);
    else if (guardBroken) { this.blocking = false; this.stagger(0.9); }
    else if (staggerDur > 0) this.stagger(staggerDur);
    return dealt;
  }

  /** Restore hit points. @returns {number} amount actually healed */
  heal(n) {
    if (!this.alive || n <= 0) return 0;
    const before = this.hp;
    this.hp = Math.min(this.hpMax, before + n);
    const healed = this.hp - before;
    if (healed > 0) G.events.emit('actor:healed', { target: this, amount: healed });
    return healed;
  }

  /** Kill the actor (idempotent). Emits actor:died. */
  die(killer = null) {
    if (!this.alive) return;
    this.alive = false; this.hp = 0;
    this.state = 'dead';
    this.blocking = false; this.staggerT = 0; this.iframes = 0;
    this.statuses.clear();
    this.knock.multiplyScalar(0.5);
    this.deadT = 0;
    this.anim?.play('death', { fade: 0.1, loop: false });
    G.audio?.playSfx?.(this.isBoss || this.radius > 0.8 ? 'death_big' : 'death_small', { pos: this.pos });
    this.onDeath?.(killer);
    G.events.emit('actor:died', { actor: this, killer });
  }

  /** Interrupt the actor for `dur` seconds. @returns {boolean} false when immune */
  stagger(dur = 0.5) {
    if (!this.alive || this.superArmor) return false;
    this.staggerT = Math.max(this.staggerT, dur);
    this.state = 'stagger';
    this.blocking = false;
    this.anim?.play(dur > 0.6 ? 'stagger' : 'hit', { fade: 0.06, loop: false, restart: true });
    this.onStagger?.(dur);
    return true;
  }

  /** Reaction to having a melee attack perfectly blocked by `by`. Bosses only lose poise. */
  receiveParry(by) {
    if (this.isBoss) {
      this.poiseDmg += this.stats.poise * 0.5;
      if (this.poiseDmg >= this.stats.poise) { this.poiseDmg = 0; this.stagger(0.8); }
    } else this.stagger(by?.perfectStagger ?? 1);
  }

  /** Add a knockback impulse along (dx,dz) (normalised) with `force` m/s. */
  push(dx, dz, force) {
    const f = force * (1 - this.knockResist);
    if (f <= 0) return;
    this.knock.x += dx * f; this.knock.z += dz * f;
  }

  /** Grant invulnerability frames for `t` seconds. */
  setIFrames(t) { if (t > this.iframes) this.iframes = t; }

  /**
   * Brief hit flash on the visual (rig flash when the visual offers one, emissive pulse otherwise): white on enemies, a
   * faint red on the party, who are hit more often and must not turn into white silhouettes.
   */
  flash() {
    if (this.visual?.flash) this.visual.flash(this.faction === 'hero' ? 0xff6a50 : 0xffffff, this.faction === 'hero' ? 0.35 : 0.5, FLASH_TIME);
    else this._flashT = FLASH_TIME;
  }

  _applyFlash(v) {
    if (!this._flashMats) this._collectFlashMaterials();
    const mats = this._flashMats;
    flashColor.setScalar(v * 0.55);
    for (let i = 0; i < mats.length; i++) mats[i].emissive.copy(flashColor);
  }

  // Give this actor private copies of its non-glowing lit materials so a flash never bleeds onto other actors.
  _collectFlashMaterials() {
    const clones = new Map();
    const swap = (m) => {
      if (!m?.emissive || m.emissive.r + m.emissive.g + m.emissive.b > 0) return m;
      let c = clones.get(m);
      if (!c) { c = m.clone(); clones.set(m, c); }
      return c;
    };
    this.group.traverse((obj) => {
      if (!obj.isMesh || obj.isInstancedMesh) return;
      obj.material = Array.isArray(obj.material) ? obj.material.map(swap) : swap(obj.material);
    });
    this._flashMats = [...clones.values()];
  }

  _updateDead(dt) {
    this.deadT += dt;
    const k = this.knock;
    if (k.x !== 0 || k.z !== 0) {
      this.moveBy(k.x * dt, k.z * dt);
      const f = Math.exp(-KNOCK_DAMPING * dt);
      k.x *= f; k.z *= f;
      if (k.x * k.x + k.z * k.z < 0.04) k.set(0, 0, 0);
    }
    if (this._flashT > 0) { this._flashT -= dt; this._applyFlash(Math.max(0, this._flashT / FLASH_TIME)); }
    this.vel.set(0, 0, 0);
    if (this.autoRemove && this.deadT > this.corpseTime) {
      const sink = (this.deadT - this.corpseTime) / SINK_TIME;
      this.yOffset = -sink * (this.height * 0.6 + 0.4);
      if (sink >= 1 && !this.removed) {
        this.removed = true;
        G.game?.removeActor?.(this);
        this.dispose();
        return;
      }
    }
    this._syncVisual();
    this.anim?.update(dt);
  }

  _syncVisual() {
    const g = this.group, p = this.pos;
    g.position.set(p.x, p.y + this.yOffset, p.z);
    g.rotation.y = this.yaw;
  }

  /** Release visuals. Safe to call twice. */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.group.parent?.remove(this.group);
    if (this._flashMats) for (const m of this._flashMats) m.dispose();
    this.visual?.dispose?.();
  }
}

/** Convenience factory: `createActor(opts)` equals `new Actor(opts)`. */
export function createActor(opts) { return new Actor(opts); }
