// Status effects: definitions, stacking rules, tick logic and a per-actor container.
// The container keeps one preallocated slot per status id, so adding/refreshing never allocates.
import { G } from '../core/ctx.js';
import { clamp } from '../core/util.js';

/**
 * Status registry. `power` meaning per status:
 *  burn/bleed: damage per second (bleed: per stack) · regen: healing per second · slow/weaken/haste/marked: fraction ·
 *  shield: absorb pool in hit points · root/stun/frozen: unused.
 * `stack`: 'max' = keep the longer duration and the higher power, 'add' = additionally count stacks up to maxStacks.
 */
export const STATUS_DEFS = {
  burn:   { id: 'burn',   name: 'Brennend',   debuff: true,  dur: 4,   power: 4,    tick: 0.5, dmgKind: 'fire', fx: 'fire',         color: 0xff7a2a, stack: 'max' },
  slow:   { id: 'slow',   name: 'Verlangsamt', debuff: true, dur: 3,   power: 0.35, fx: 'frost',        color: 0x9fd4ff, stack: 'max' },
  root:   { id: 'root',   name: 'Verwurzelt', debuff: true,  dur: 2,   power: 0,    fx: 'magic_nature', color: 0x7fc46a, stack: 'max', cc: true },
  stun:   { id: 'stun',   name: 'Betäubt',    debuff: true,  dur: 1.2, power: 0,    fx: 'sparks',       color: 0xffe9a0, stack: 'max', cc: true, hard: true },
  bleed:  { id: 'bleed',  name: 'Blutend',    debuff: true,  dur: 5,   power: 3,    tick: 1,   dmgKind: 'phys', fx: 'hit',          color: 0xb3261e, stack: 'add', maxStacks: 5 },
  weaken: { id: 'weaken', name: 'Geschwächt', debuff: true,  dur: 5,   power: 0.3,  fx: 'shadow',       color: 0x8a6fb0, stack: 'max' },
  haste:  { id: 'haste',  name: 'Beflügelt',  debuff: false, dur: 5,   power: 0.3,  fx: 'leaves',       color: 0xcfe88a, stack: 'max' },
  shield: { id: 'shield', name: 'Schutzschild', debuff: false, dur: 8, power: 30,   fx: 'magic_rune',   color: 0x7fd0ff, stack: 'max' },
  regen:  { id: 'regen',  name: 'Regeneration', debuff: false, dur: 5, power: 5,    tick: 0.5, fx: 'heal',         color: 0x9fe07a, stack: 'max' },
  frozen: { id: 'frozen', name: 'Gefroren',   debuff: true,  dur: 2,   power: 0,    fx: 'frost',        color: 0xbfe6ff, stack: 'max', cc: true, hard: true },
  marked: { id: 'marked', name: 'Gezeichnet', debuff: true,  dur: 6,   power: 0.2,  fx: 'light',        color: 0xffd27a, stack: 'max' },
};
export const STATUS_IDS = Object.keys(STATUS_DEFS);

/** Seconds of hard crowd-control immunity granted after a stun/freeze ends (bosses and the player only). */
const CC_IMMUNITY = { boss: 4, player: 2.5 };

const fxPos = { x: 0, y: 0, z: 0 };
const dotInfo = { amount: 0, kind: 'phys', source: null, dot: true, canBlock: false, raw: true };

/** Per-actor status container. */
export class StatusContainer {
  /** @param {object} owner the Actor these statuses belong to */
  constructor(owner) {
    this.owner = owner;
    this.slots = {};
    for (const id of STATUS_IDS) {
      this.slots[id] = { id, def: STATUS_DEFS[id], active: false, left: 0, dur: 0, power: 0, stacks: 0, source: null, tickT: 0 };
    }
    /** Active entries (for HUD icons): {id, def, left, dur, power, stacks}. */
    this.list = [];
    this.speedMul = 1; this.atkMul = 1; this.takenMul = 1;
    this.rooted = false; this.stunned = false;
    /** True after any change; the actor recomputes its final stats and clears it. */
    this.dirty = false;
    this.ccImmune = 0;
  }

  /**
   * Apply or refresh a status.
   * @param {string} id one of STATUS_IDS
   * @param {{dur?:number, power?:number, source?:object}} [o]
   * @returns {boolean} false when unknown, resisted or the owner is dead
   */
  add(id, o) {
    const slot = this.slots[id];
    const owner = this.owner;
    if (!slot || !owner.alive) return false;
    const def = slot.def;
    if (owner.statusImmune?.[id]) return false;
    let dur = o?.dur ?? def.dur;
    const power = o?.power ?? def.power;
    if (def.cc) {
      if (def.hard && this.ccImmune > 0) return false;
      dur *= 1 - clamp(owner.ccResist ?? 0, 0, 1);
      if (dur <= 0.05) return false;
    }
    if (id === 'burn' && this.slots.frozen.active) this.remove('frozen');
    if (id === 'frozen' && this.slots.burn.active) this.remove('burn');

    if (!slot.active) {
      slot.active = true; slot.left = dur; slot.dur = dur; slot.power = power; slot.stacks = 1; slot.tickT = def.tick ?? 0;
      this.list.push(slot);
      this._burst(def, 6);
    } else {
      if (dur > slot.left) { slot.left = dur; slot.dur = dur; }
      if (power > slot.power) slot.power = power;
      if (def.stack === 'add' && slot.stacks < def.maxStacks) slot.stacks++;
    }
    slot.source = o?.source ?? slot.source;
    this._recalc();
    return true;
  }

  /** @returns {boolean} whether the status is active */
  has(id) { return this.slots[id]?.active === true; }

  /** @returns {object|null} the live entry {left, dur, power, stacks, source} or null */
  get(id) { const s = this.slots[id]; return s?.active ? s : null; }

  /** Remove one status (no-op when inactive). */
  remove(id) {
    const slot = this.slots[id];
    if (!slot?.active) return;
    slot.active = false; slot.source = null; slot.stacks = 0;
    const i = this.list.indexOf(slot);
    if (i >= 0) this.list.splice(i, 1);
    if (slot.def.hard) {
      const o = this.owner;
      this.ccImmune = o.isBoss ? CC_IMMUNITY.boss : o.isPlayer ? CC_IMMUNITY.player : 0;
    }
    this._recalc();
  }

  /** Remove every debuff. @returns {number} how many were removed */
  cleanse() {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      if (s.def.debuff) { this.remove(s.id); n++; }
    }
    return n;
  }

  /** Remove everything (death, respawn). */
  clear() {
    for (let i = this.list.length - 1; i >= 0; i--) { const s = this.list[i]; s.active = false; s.source = null; s.stacks = 0; }
    this.list.length = 0;
    this.ccImmune = 0;
    this._recalc();
  }

  /**
   * Let an active shield soak damage.
   * @param {number} amount incoming damage
   * @returns {number} damage left after the shield
   */
  absorb(amount) {
    const s = this.slots.shield;
    if (!s.active || amount <= 0) return amount;
    if (s.power > amount) { s.power -= amount; return 0; }
    const rest = amount - s.power;
    this._burst(s.def, 10);
    this.remove('shield');
    return rest;
  }

  /** Advance timers, apply damage/heal ticks, expire. */
  update(dt) {
    if (this.ccImmune > 0) this.ccImmune -= dt;
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      if (!s?.active) continue;                 // a tick may have cleared the list (Milo going down)
      const def = s.def;
      s.left -= dt;
      if (def.tick) {
        s.tickT -= dt;
        if (s.tickT <= 0) {
          s.tickT += def.tick;
          this._tick(s, def);
          if (!this.owner.alive) return;
        }
      }
      if (s.active && s.left <= 0) this.remove(s.id);
    }
  }

  _tick(s, def) {
    const owner = this.owner;
    if (def.dmgKind) {
      dotInfo.amount = s.power * s.stacks * def.tick;
      dotInfo.kind = def.dmgKind;
      dotInfo.source = s.source;
      if (G.combat) G.combat.damage(s.source, owner, dotInfo); else owner.takeDamage(dotInfo);
      this._burst(def, 3);
    } else if (s.id === 'regen') {
      owner.heal(s.power * def.tick);
      this._burst(def, 2);
    }
  }

  _burst(def, count) {
    const fx = G.fx;
    if (!fx) return;
    const o = this.owner;
    fxPos.x = o.pos.x; fxPos.y = o.pos.y + o.height * 0.55; fxPos.z = o.pos.z;
    fx.burst?.(def.fx, fxPos, { count, scale: 0.6, color: def.color });
  }

  _recalc() {
    const sl = this.slots;
    let speed = 1;
    if (sl.slow.active) speed *= 1 - clamp(sl.slow.power, 0, 0.8);
    if (sl.haste.active) speed *= 1 + sl.haste.power;
    this.speedMul = speed;
    this.atkMul = sl.weaken.active ? 1 - clamp(sl.weaken.power, 0, 0.8) : 1;
    this.takenMul = (sl.marked.active ? 1 + sl.marked.power : 1) * (sl.frozen.active ? 1.2 : 1);
    this.stunned = sl.stun.active || sl.frozen.active;
    this.rooted = this.stunned || sl.root.active;
    this.dirty = true;
  }
}

/** Factory used by Actor. */
export function createStatuses(owner) { return new StatusContainer(owner); }
