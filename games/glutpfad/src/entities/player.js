// The player-controlled protector: third-person controller, weapon kits, abilities, targeting, interaction.
// Gameplay timing runs on own timers (never on animation callbacks); animations only follow.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp, clamp01, lerp, damp, dampAngle, angleDiff, yawOf } from '../core/util.js';
import { Actor } from './actor.js';
import { CLASSES, computeStats } from '../combat/classes.js';
import { ABILITIES, HEAVY_STRIKES, createAbilityRuntime } from '../combat/abilities.js';

const SLOTS = ['ability1', 'ability2', 'ability3'];
const HEAVY_HOLD = 0.35;        // s of holding attack that turns it into the heavy / charged attack
const BUFFER_TIME = 0.32;       // s an early button press is remembered
const COMBO_GRACE = 0.5;        // s after a swing in which the combo continues
const REVIVE_TIME = 2.5;
const POTION_TIME = 1.2;
const POTION_HEAL = 0.45;       // fraction of max hp per potion
const POTION_COOLDOWN = 1.5;
const STAMINA_DELAY = 0.7;      // s after spending stamina before it regenerates
const LOCK_RANGE = 24;
const GUARD_RANGE = 7;           // a raised guard turns toward threats within this distance
const LOCK_STRAFE_RANGE = 12;   // within this distance a locked-on hero keeps facing the target
const MELEE_CONE = 1.4;         // half angle (rad) of the melee aim assist
const RANGED_CONE = 1.25;
const FAIL_DELAY = 1.6;         // s between death and the game-over screen
const DEFAULT_PROFILE = { level: 1, skills: {}, equipment: {}, potions: 0 };

const fwd = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
const thornInfo = { amount: 0, kind: 'phys', raw: true, canBlock: false, ranged: true };

/** The hero. Create through createPlayer(classId). */
export class Player extends Actor {
  /**
   * @param {'elf'|'dwarf'|'human'} classId
   * @param {{x?:number, z?:number, yaw?:number, visual?:object}} [o]
   */
  constructor(classId, o = {}) {
    const cls = CLASSES[classId] ?? CLASSES.human;
    super({
      id: 'player', typeId: cls.id, name: cls.name, faction: 'hero', isPlayer: true, model: o.visual ? undefined : cls.id,
      visual: o.visual, x: o.x, z: o.z, yaw: o.yaw, autoRemove: false, hitSfx: 'hit_flesh',
    });
    this.classId = cls.id;
    this.classDef = cls;
    /** Ability definitions in slot order (ability1..3). */
    this.abilityDefs = cls.abilities.map((id) => ABILITIES[id]);
    /** Cooldown state per slot: {left, total} in seconds. */
    this.cooldowns = { ability1: { left: 0, total: 1 }, ability2: { left: 0, total: 1 }, ability3: { left: 0, total: 1 } };
    this.runtime = createAbilityRuntime();
    /** Result of computeStats() for the current profile. */
    this.derived = null;
    this._localProfile = { ...DEFAULT_PROFILE, classId: cls.id };

    this.wish = { x: 0, z: 0, mag: 0 };   // camera-relative movement intent (world space)
    this.mv = { x: 0, z: 0 };             // smoothed walking velocity
    this.camYaw = this.yaw;
    this._act = { type: '', t: 0, dur: 0, def: null, hitDone: false, stepSpeed: 0, stepTime: 0, dirX: 0, dirZ: 1, index: 0, ability: null, slot: '', dist: 0 };
    /** Current committed action or null: light | heavy | draw | shot | cast | dodge | interact | revive. */
    this.act = null;
    this.aim = { target: null, x: 0, y: 0, z: 0, yaw: 0 };
    this.buffer = { action: null, t: 0, draw: false };
    this.comboIndex = 0; this.comboTimer = 0;
    this.attackDown = false; this.attackHeldT = 0; this.heavyUsed = false; this.heavyQueued = 0;
    this.wantBlock = false; this.guard = false; this.guardDownT = 1;
    /** True while Sylwen steadies her aim (block button). */
    this.aiming = false;
    /** Bow charge 0..1 while drawing (HUD). */
    this.charge01 = 0;
    this._chargeCue = false;

    /** Locked target (action 'target') and the soft target chosen by aim assist. */
    this.lockTarget = null; this.softTarget = null; this._softT = 0;
    /** Nearest thing the interact button would use: InteractiveObject, NPC or downed Milo. */
    this.interactTarget = null;
    /** 0..1 while Milo is being helped up (the HUD shows it). */
    this.reviveProgress = 0;
    this._reviveT = 0; this._scanT = 0; this._prompt = null;

    this.flame = { t: 0, bonus: 0, trail: null, status: { id: 'burn', dur: 3, power: 1 } };
    this.retaliateT = 0; this.retaliateBonus = 0;
    this._potionLeft = 0; this._potionRate = 0; this._potionTick = 0; this._potionCd = 0;
    this._staminaDelay = 0; this._regenT = 0; this._hintT = 0; this._stepDist = 0;
    this._secondWindUsed = false;
    this._deathT = 0; this._failed = false;
    this._clip = null; this._blockHitT = 0;
    this._clock = 0; this._softStamp = -1;

    this.applyStats(true);
  }

  /** Healing potions left (lives in the profile). */
  get potions() { return this._profile().potions ?? 0; }
  set potions(n) { this._profile().potions = Math.max(0, n | 0); }
  /** Lock target, else the current soft target. */
  get target() { return this.lockTarget ?? this.softTarget; }

  /** Summed modifier value for a key (skills, passives, items). */
  mod(key) { return this.derived.mods[key] ?? 0; }

  _profile() {
    const p = G.profile;
    return p && p.classId === this.classId ? p : this._localProfile;
  }

  /**
   * Recompute all stats from the profile (level, skills, equipment). Call after anything in the profile changed. Life and
   * stamina keep their share of the maximum, so changing gear back and forth neither heals nor hurts.
   * @param {boolean} [full] also refill hp and stamina
   */
  applyStats(full = false) {
    const d = this.derived = computeStats(this._profile());
    const cls = this.classDef, blk = cls.block;
    this.level = d.level;
    const hpShare = full || !(this.hpMax > 0) ? 1 : this.hp / this.hpMax;
    const stShare = full || !(this.staminaMax > 0) ? 1 : this.stamina / this.staminaMax;
    this.hpMax = d.hpMax; this.staminaMax = d.staminaMax;
    this.hp = Math.min(d.hpMax, hpShare * d.hpMax);
    this.stamina = Math.min(d.staminaMax, stShare * d.staminaMax);
    const b = this.base;
    b.atk = d.atk; b.def = d.def; b.speed = d.speed; b.critChance = d.critChance; b.critMult = d.critMult; b.poise = d.poise;
    Object.assign(this.resist, d.resist);
    this.lifesteal = d.lifesteal;
    this.knockResist = d.knockResist;
    if (blk.type !== 'aim') {
      this.blockPower = blk.power; this.blockArc = blk.arc; this.blockCost = blk.cost * d.blockCostMul;
      this.perfectWindow = blk.perfect + this.mod('perfectWindow'); this.perfectStagger = blk.perfectStagger;
    }
    for (let i = 0; i < SLOTS.length; i++) this.cooldowns[SLOTS[i]].total = this.abilityDefs[i].cooldown * d.cooldownMul;
    this.refreshStats();
  }

  /** World position arrows and thrown weapons start from. */
  muzzle(out) {
    return out.set(this.pos.x + Math.sin(this.yaw) * 0.5, this.pos.y + this.height * 0.72, this.pos.z + Math.cos(this.yaw) * 0.5);
  }

  /** World position of the weapon hand (falls back to the muzzle point). */
  handPos(out) {
    const h = this.sockets?.handR;
    if (h?.getWorldPosition) { h.getWorldPosition(out); if (out.lengthSq() > 0) return out; }
    return this.muzzle(out);
  }

  /** Show/hide a weapon embedded in the hero's model (no-op when the model has no such weapon). */
  showWeapon(name, visible) {
    if (this.visual?.weapons?.[name]) this.visual.setWeaponVisible?.(name, visible);
  }

  /** Enchant the weapon with fire (Flammenklinge). */
  setFlameBlade(dur, bonus) {
    const f = this.flame;
    f.t = dur; f.bonus = bonus;
    f.trail?.stop?.();
    const hand = this.sockets?.handR, tip = this.sockets?.weaponTip ?? hand;
    // the flames follow the blade from its tip most of the way down to the hand
    const from = tip && tip !== hand && hand ? tip.worldToLocal(hand.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.7).toArray() : null;
    f.trail = tip ? G.fx?.trail?.(tip, { color: 0xff7a2a, width: 0.5, life: 0.26, ...(from && { from, to: [0, 0, 0] }) }) ?? null : null;
  }

  // ───────────────────────────── frame ─────────────────────────────

  update(dt) {
    if (!this.alive) {
      this._deathT += dt;
      if (!this._failed && this._deathT >= FAIL_DELAY) { this._failed = true; G.game?.failChapter?.('hero'); }
      super.update(dt);
      return;
    }
    const control = G.state === 'playing' && !!G.input;
    this._tick(dt);
    this.runtime.update(dt);
    if (!this.canAct) {
      this._cancelAct();
      this.buffer.action = null; this.heavyQueued = 0;
      this.attackHeldT = 0; this.heavyUsed = false;       // a hold that survives the stun starts charging anew
      this._setGuard(false);
      this.wish.mag = 0;
    } else {
      if (control) this._readInput(dt); else this._noInput();
      this._consumeBuffer();
      this._updateGuard();
      this._updateAct(dt);
    }
    this._move(dt);
    this._updateTargets(dt);
    this._updateInteract(dt, control);
    this._animate();
    super.update(dt);
  }

  _tick(dt) {
    const d = this.derived;
    this._clock += dt;
    for (let i = 0; i < SLOTS.length; i++) {
      const cd = this.cooldowns[SLOTS[i]];
      if (cd.left > 0) cd.left = Math.max(0, cd.left - dt);
    }
    if (this._staminaDelay > 0) this._staminaDelay -= dt;
    else if (this.stamina < this.staminaMax) {
      this.stamina = Math.min(this.staminaMax, this.stamina + d.staminaRegen * (this.guard ? 0.3 : 1) * dt);
    }
    if (d.hpRegen > 0) {
      this._regenT += dt;
      if (this._regenT >= 1) { this._regenT -= 1; if (this.hp < this.hpMax) this.heal(d.hpRegen); }
    }
    if (this._potionLeft > 0) {
      this._potionLeft -= dt; this._potionTick += dt;
      if (this._potionTick >= 0.2 || this._potionLeft <= 0) { this.heal(this._potionRate * this._potionTick); this._potionTick = 0; }
    }
    if (this._potionCd > 0) this._potionCd -= dt;
    const f = this.flame;
    if (f.t > 0) { f.t -= dt; if (f.t <= 0) { f.t = 0; f.trail?.stop?.(); f.trail = null; } }
    if (this.retaliateT > 0) this.retaliateT -= dt;
    if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) this.comboIndex = 0; }
    if (this.buffer.action) { this.buffer.t -= dt; if (this.buffer.t <= 0) this.buffer.action = null; }
    if (this.heavyQueued > 0) this.heavyQueued -= dt;
    if (this._hintT > 0) this._hintT -= dt;
    if (this._blockHitT > 0) this._blockHitT -= dt;
    if (!this.guard) this.guardDownT += dt;
  }

  // ───────────────────────────── input ─────────────────────────────

  _readInput(dt) {
    const inp = G.input;
    const cam = G.cam;
    if (cam?.forward) cam.forward(fwd);
    else { const y = cam?.yaw ?? 0; fwd.set(Math.sin(y), 0, Math.cos(y)); }
    const fl = Math.hypot(fwd.x, fwd.z) || 1;
    const fx = fwd.x / fl, fz = fwd.z / fl;
    this.camYaw = yawOf(fx, fz);
    const mx = inp.move.x, my = inp.move.y;
    const mag = Math.min(1, Math.hypot(mx, my));
    const w = this.wish;
    if (mag > 0.12) {
      const wx = fx * my - fz * mx, wz = fz * my + fx * mx;
      const l = Math.hypot(wx, wz) || 1;
      w.x = wx / l; w.z = wz / l; w.mag = mag;
    } else w.mag = 0;

    if (inp.pressed('dodge')) this._buffer('dodge');
    for (let i = 0; i < SLOTS.length; i++) if (inp.pressed(SLOTS[i])) this._buffer(SLOTS[i]);
    if (inp.pressed('potion')) this._usePotion();
    if (inp.pressed('target')) this._cycleLock();
    if (inp.pressed('ember') && (G.halfling?.ember ?? 0) >= 100) G.halfling.glutstoss?.();

    if (inp.pressed('attack')) {
      this.attackDown = true; this.attackHeldT = 0; this.heavyUsed = false;
      if (this.act?.type !== 'draw') this._buffer('attack');
    }
    if (this.attackDown) {
      if (inp.held('attack')) {
        this.attackHeldT += dt;
        if (!this.heavyUsed && this.attackHeldT >= HEAVY_HOLD) {
          this.heavyUsed = true;
          if (this.classDef.heavy) this.heavyQueued = 0.45;
          else if (this.act?.type !== 'draw') this._buffer('attack', true);
        }
      } else this.attackDown = false;
    }
    this.wantBlock = inp.held('block');
  }

  _noInput() {
    this.wish.mag = 0; this.wantBlock = false; this.attackDown = false;
    this.buffer.action = null; this.heavyQueued = 0;
    if (this.act?.type === 'draw' || this.act?.type === 'revive') this._cancelAct();
  }

  // Remember a press for a moment; `draw` marks a held bow attack that must draw even with an enemy adjacent.
  _buffer(action, draw = false) { this.buffer.action = action; this.buffer.t = BUFFER_TIME; this.buffer.draw = draw; }

  _consumeBuffer() {
    if (this.heavyQueued > 0 && this._canInterruptForAttack()) {
      this.heavyQueued = 0;
      const h = this.classDef.heavy;
      if (this.stamina >= h.cost * 0.5) { this.buffer.action = null; this._startHeavy(h); return; }
    }
    const action = this.buffer.action;
    if (!action) return;
    let used = false;
    if (action === 'dodge') used = this._tryDodge();
    else if (action === 'attack') used = this._tryAttack();
    else used = this._tryAbility(action);
    if (used) this.buffer.action = null;
  }

  // An attack/ability may start when nothing is committed or the current swing already connected.
  _canInterruptForAttack() {
    const a = this.act;
    if (!a) return true;
    if (a.type === 'light') return a.hitDone && a.t >= a.def.chain;
    return a.type === 'shot' && a.t >= a.dur * 0.6;
  }

  // ───────────────────────────── attacks ─────────────────────────────

  _tryAttack() {
    const basic = this.classDef.basic;
    const a = this.act;
    if (a && !this._canInterruptForAttack()) return false;
    if (basic.type === 'bow') {
      const dg = basic.dagger;
      const close = !this.aiming && !this.buffer.draw && G.combat?.nearestHostile(this, dg.trigger + this.radius);
      if (close) { this.softTarget = close; this._softT = 2.5; this._startLight(dg, 0); this.showWeapon('dagger', true); } else this._startDraw();
      return true;
    }
    const combo = basic.combo;
    let i = this.comboIndex;
    if (a?.type === 'light') {
      if (a.index + 1 >= combo.length) return false;       // finisher must play out
      i = a.index + 1;
    }
    this._startLight(combo[i], i);
    return true;
  }

  /**
   * Play a one-shot clip. With `at` (seconds) the clip is sped up or slowed down so that its mark (default the 'hit'
   * mark) lands exactly at that time; without, with `fit` the whole clip is stretched to that length.
   */
  _play(clip, at, fit, markName = 'hit') {
    const anim = this.anim;
    if (!anim) return;
    let speed = 1;
    const dur = anim.duration?.(clip) ?? 0;
    if (dur > 0) {
      if (at > 0) speed = dur * (anim.mark?.(clip, markName, 0.5) ?? 0.5) / at;
      else if (fit > 0) speed = dur / fit;
    }
    anim.play(clip, { fade: 0.07, loop: false, restart: true, speed: clamp(speed, 0.5, 4) });
  }

  _begin(type, dur, clip, state) {
    if (this.act) this._cancelAct();
    const a = this._act;
    a.type = type; a.t = 0; a.dur = dur; a.def = null; a.hitDone = false; a.stepSpeed = 0; a.stepTime = 0; a.ability = null; a.slot = '';
    this.act = a;
    this.state = state;
    this.superArmor = false;
    this._clip = null;
    if (this.guard && type !== 'draw' && type !== 'shot') this._setGuard(false);
    if (clip) this._play(clip);
    return a;
  }

  // Face the chosen target (or the stick direction) and work out the lunge toward it.
  _commitFacing(a, target, stepMax, reach) {
    const w = this.wish;
    let step = stepMax;
    if (target) {
      const dx = target.pos.x - this.pos.x, dz = target.pos.z - this.pos.z;
      this.yaw = yawOf(dx, dz);
      const gap = Math.hypot(dx, dz) - target.radius - this.radius - reach * 0.5;
      step = clamp(gap, 0, stepMax + 0.8);
    } else if (w.mag > 0.3) this.yaw = yawOf(w.x, w.z);
    else step *= 0.5;
    a.dirX = Math.sin(this.yaw); a.dirZ = Math.cos(this.yaw);
    return step;
  }

  _startLight(def, index) {
    const t = this._pick(def.range + def.step + 1.4, this.wish.mag > 0.3 ? yawOf(this.wish.x, this.wish.z) : this.yaw, MELEE_CONE, 3.6, false);
    const a = this._begin('light', def.dur, null, 'attack');
    this._play(def.clip, def.hit);
    a.def = def; a.index = index;
    const step = this._commitFacing(a, t, def.step, def.range);
    a.stepTime = def.hit; a.stepSpeed = step / def.hit;
    this.comboIndex = index; this.comboTimer = 0;
    G.audio?.playSfx?.(def.heavy ? 'swing_heavy' : 'swing', { pos: this.pos });
  }

  _startHeavy(h) {
    const t = this._pick(h.range + h.step + 2, this.wish.mag > 0.3 ? yawOf(this.wish.x, this.wish.z) : this.yaw, MELEE_CONE, 4, false);
    this._spendStamina(Math.min(this.stamina, h.cost));
    const a = this._begin('heavy', h.dur, null, 'heavy');
    this._play(h.clip, h.hit);
    a.def = h;
    const step = this._commitFacing(a, t, h.step, h.range);
    a.stepTime = h.hit; a.stepSpeed = step / h.hit;
    this.superArmor = true;
    this.comboIndex = 0; this.comboTimer = 0;
    G.audio?.playSfx?.('swing_heavy', { pos: this.pos });
    this.handPos(tmpA);
    G.fx?.burst?.(this.classId === 'human' ? 'fire' : 'sparks', tmpA, { count: 8 });
  }

  _meleeHit(def) {
    const hits = G.combat?.meleeArc(this, {
      range: def.range, arc: def.arc, damage: this.stats.atk * def.mult, kind: 'phys', knockback: def.knockback,
      stagger: def.stagger, heavy: def.heavy === true,
    });
    if (hits?.length && def.heavy) {
      const gain = this.mod('comboStamina');
      if (gain > 0) this.stamina = Math.min(this.staminaMax, this.stamina + gain);
      this.heal(this.hpMax * this.mod('comboHeal'));
    }
  }

  _startDraw() {
    this._begin('draw', 0, null, 'attack');
    this._play('bow_draw', 0, this.classDef.basic.minDraw + 0.06);
    this.charge01 = 0; this._chargeCue = false;
    G.audio?.playSfx?.('bow_draw', { pos: this.pos, vol: 0.6 });
  }

  _fireArrow(drawTime) {
    const basic = this.classDef.basic;
    const aimMode = this.aiming ? this.classDef.block : null;
    const target = this._pick(basic.range, this._rangedRefYaw(), RANGED_CONE, 12, true);
    const charged = drawTime >= basic.chargeMin;
    const c = charged ? clamp01((drawTime - basic.chargeMin) / (basic.chargeFull - basic.chargeMin)) : 0;
    const full = c >= 1;
    let mult = charged ? lerp(1.25, basic.chargedMult, c) * (1 + this.mod('charged.damage')) : basic.mult;
    if (aimMode) mult *= 1 + aimMode.dmgBonus;
    const crit = Math.random() < this.stats.critChance + (aimMode ? aimMode.critBonus : 0) + (full ? 0.1 : 0);
    if (target) this.yaw = yawOf(target.pos.x - this.pos.x, target.pos.z - this.pos.z);
    this.muzzle(tmpA);
    if (!target) tmpB.set(Math.sin(this.yaw), 0.03, Math.cos(this.yaw));
    const speed = basic.speed * (1 + 0.25 * c + (aimMode ? aimMode.speedBonus : 0));
    const shot = {
      kind: 'arrow', from: tmpA, dir: target ? null : tmpB, target, speed, damage: this.stats.atk * mult, dmgKind: 'phys',
      faction: this.faction, source: this, pierce: full ? basic.chargedPierce + Math.round(this.mod('charged.pierce')) : 0,
      stagger: charged ? lerp(basic.stagger, basic.chargedStagger, c) : basic.stagger, knockback: full ? 4 : 0.5, crit, heavy: full,
      gravity: charged ? 1 : 3, scale: full ? 1.6 : 1.2, lead: 1,
      status: full && this.mod('huntersMark') > 0 ? 'marked' : null,
    };
    G.projectiles?.spawn(shot);
    if (!charged && Math.random() < this.mod('basic.double')) {
      const dmg = this.stats.atk * mult * 0.6;
      this.runtime.after(0.09, () => {
        if (!this.alive) return;
        const t2 = target?.alive ? target : null;
        this.muzzle(tmpA);
        if (!t2) tmpB.set(Math.sin(this.yaw), 0.03, Math.cos(this.yaw));
        G.projectiles?.spawn({ kind: 'arrow', from: tmpA, dir: t2 ? null : tmpB, target: t2, speed, damage: dmg, dmgKind: 'phys', faction: this.faction, source: this, stagger: 4, scale: 1.1, lead: 1 });
        G.audio?.playSfx?.('bow_release', { pos: this.pos, vol: 0.5, pitch: 1.2 });
      });
    }
    G.audio?.playSfx?.('bow_release', { pos: this.pos, pitch: full ? 0.8 : 1 });
    if (full) G.cam?.fovKick?.(3, 0.25);
    this._begin('shot', basic.recover + (full ? 0.12 : 0), 'bow_release', 'attack');
    this.charge01 = 0;
  }

  _rangedRefYaw() {
    return this.wish.mag > 0.3 && !this.aiming ? yawOf(this.wish.x, this.wish.z) : this.aiming ? this.camYaw : this.yaw;
  }

  // ───────────────────────────── dodge / block ─────────────────────────────

  _tryDodge() {
    const dg = this.classDef.dodge;
    const a = this.act;
    if (a?.type === 'dodge' && a.t < a.dur * 0.8) return false;
    const cost = dg.cost * this.derived.dodgeCostMul;
    if (this.stamina < cost * 0.6) return true;                 // too exhausted: swallow the press
    this._cancelAct();
    this._spendStamina(Math.min(this.stamina, cost));
    const w = this.wish;
    const d = this._begin('dodge', dg.dur, null, 'dodge');
    this._play('dodge', 0, dg.dur * 1.25);
    if (w.mag > 0.2) { d.dirX = w.x; d.dirZ = w.z; this.yaw = yawOf(w.x, w.z); }
    else { d.dirX = -Math.sin(this.yaw); d.dirZ = -Math.cos(this.yaw); }      // neutral = backstep
    d.dist = dg.dist;
    this.setIFrames(dg.iframes);
    this.mv.x = 0; this.mv.z = 0;
    G.audio?.playSfx?.('dodge', { pos: this.pos });
    G.fx?.burst?.('dust', this.pos, { count: 6 });
    return true;
  }

  _spendStamina(n) {
    this.stamina = Math.max(0, this.stamina - n);
    this._staminaDelay = STAMINA_DELAY;
  }

  _setGuard(on) {
    if (on === this.guard) return;
    this.guard = on;
    const isAim = this.classDef.block.type === 'aim';
    if (on) {
      this.blockTime = this.guardDownT < 0.3 ? 99 : 0;         // no perfect-block window when mashing
      this.guardDownT = 0;
      if (!isAim) {
        this.blocking = true;
        // Snap the guard toward the most pressing threat so a raised shield actually faces the blow.
        const threat = this.lockTarget ?? this._pickThreat();
        if (threat) this.faceTowards(threat.pos.x, threat.pos.z);
      }
    } else this.blocking = false;
    this.aiming = on && isAim;          // the camera narrows its view while this is set
    this._clip = null;
  }

  _updateGuard() {
    const a = this.act;
    const isAim = this.classDef.block.type === 'aim';
    let allowed = this.wantBlock;
    if (allowed && a) {
      if (isAim) allowed = a.type === 'draw' || a.type === 'shot';
      else if (a.type === 'light' && a.hitDone) { this._endAct(); } else allowed = false;
    }
    this._setGuard(allowed);
    if (this.guard && !this.act) this.state = 'block';
    else if (!this.act && this.state === 'block') this.state = 'idle';
  }

  // ───────────────────────────── abilities ─────────────────────────────

  _hint(text) {
    if (this._hintT > 0) return;
    this._hintT = 1.5;
    G.ui?.toast?.(text, { dur: 1.2 });
    G.audio?.playSfx?.('ui_back', { vol: 0.5 });
  }

  _tryAbility(slot) {
    const i = SLOTS.indexOf(slot);
    const ab = this.abilityDefs[i], cd = this.cooldowns[slot];
    if (!ab) return true;
    if (this.level < ab.unlockLevel) { this._hint(`${ab.name} lernst du auf Stufe ${ab.unlockLevel}`); return true; }
    if (cd.left > 0) return cd.left > BUFFER_TIME;              // nearly ready: keep the press buffered
    const a = this.act;
    if (a && a.type !== 'draw' && !this._canInterruptForAttack()) return false;

    const aim = this.aim;
    const w = this.wish;
    const refYaw = w.mag > 0.3 ? yawOf(w.x, w.z) : this.yaw;
    const target = ab.range > 0 ? this._pick(ab.range, refYaw, 1.6, ab.range * 0.6, true) : null;
    if (ab.needsTarget && !target) { this._hint('Kein Ziel in Reichweite'); return true; }
    if (a) this._cancelAct();
    aim.target = target;
    if (target) this.yaw = yawOf(target.pos.x - this.pos.x, target.pos.z - this.pos.z);
    else if (ab.range > 0 && w.mag > 0.3) this.yaw = refYaw;
    aim.yaw = this.yaw;
    const act = this._begin('cast', ab.castTime, null, 'cast');
    this._play(ab.clip, ab.castPoint);
    act.ability = ab; act.slot = slot;
    if (ab.armor) this.superArmor = true;
    return true;
  }

  _fireAbility(a) {
    const ab = a.ability, aim = this.aim;
    const t = aim.target?.alive ? aim.target : null;
    aim.target = t;
    if (t) { aim.x = t.pos.x; aim.z = t.pos.z; aim.y = t.pos.y; aim.yaw = yawOf(t.pos.x - this.pos.x, t.pos.z - this.pos.z); }
    else {
      const reach = ab.reach ?? 0;
      aim.x = this.pos.x + Math.sin(aim.yaw) * reach; aim.z = this.pos.z + Math.cos(aim.yaw) * reach; aim.y = this.pos.y;
    }
    const cd = this.cooldowns[a.slot];
    cd.left = cd.total;
    if (ab.sfx) G.audio?.playSfx?.(ab.sfx, { pos: this.pos });
    ab.use(this, aim);
  }

  _usePotion() {
    if (this._potionCd > 0) return;
    const pr = this._profile();
    if ((pr.potions ?? 0) <= 0) { this._hint('Keine Heiltränke mehr'); return; }
    if (this.hp >= this.hpMax) return;
    pr.potions--;
    this._potionCd = POTION_COOLDOWN;
    this._potionLeft = POTION_TIME; this._potionTick = 0;
    this._potionRate = (this.hpMax * POTION_HEAL * this.derived.potionMul) / POTION_TIME;
    G.audio?.playSfx?.('potion', { pos: this.pos });
    tmpA.set(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z);
    G.fx?.burst?.('heal', tmpA, { count: 16 });
  }

  // ───────────────────────────── action timeline ─────────────────────────────

  _updateAct(dt) {
    const a = this.act;
    if (!a) return;
    a.t += dt;
    switch (a.type) {
      case 'light':
      case 'heavy': {
        if (a.t < a.stepTime && a.stepSpeed > 0 && this.canMove) this.moveBy(a.dirX * a.stepSpeed * dt, a.dirZ * a.stepSpeed * dt);
        if (!a.hitDone && a.t >= a.def.hit) {
          a.hitDone = true;
          if (a.type === 'heavy') { HEAVY_STRIKES[a.def.id]?.(this, a.def, this.yaw); this.superArmor = false; }
          else this._meleeHit(a.def);
        }
        if (a.t >= a.dur) this._endAct();
        else if (a.type === 'light' && a.t >= a.def.chain + 0.1 && this.wish.mag > 0.6) this._endAct();   // walk out of the recovery
        break;
      }
      case 'draw': {
        const basic = this.classDef.basic;
        this.charge01 = clamp01((a.t - basic.chargeMin) / (basic.chargeFull - basic.chargeMin));
        if (this.charge01 >= 1 && !this._chargeCue) {
          this._chargeCue = true;
          this.handPos(tmpA);
          G.fx?.burst?.('magic_nature', tmpA, { count: 10, scale: 0.7 });
          G.audio?.playSfx?.('ui_click', { pos: this.pos, pitch: 1.6, vol: 0.6 });
        }
        if (!this.attackDown && a.t >= basic.minDraw) this._fireArrow(a.t);
        break;
      }
      case 'shot':
      case 'interact':
        if (a.t >= a.dur) this._endAct();
        break;
      case 'cast':
        if (!a.hitDone && a.t >= a.ability.castPoint) { a.hitDone = true; this._fireAbility(a); this.superArmor = false; }
        if (a.t >= a.dur) this._endAct();
        break;
      case 'dodge': {
        const k = clamp01(a.t / a.dur);
        const sp = (2 * a.dist / a.dur) * (1 - k);
        if (this.canMove) this.moveBy(a.dirX * sp * dt, a.dirZ * sp * dt);      // rooted: i-frames only
        if (a.t >= a.dur) this._endAct();
        break;
      }
      default: break;      // 'revive' is driven by _updateInteract
    }
  }

  _endAct() {
    const a = this.act;
    if (!a) return;
    if (a.type === 'light' && this.classDef.basic.type === 'melee') {
      const n = this.classDef.basic.combo.length;
      this.comboIndex = a.index + 1 < n ? a.index + 1 : 0;
      this.comboTimer = this.comboIndex > 0 ? COMBO_GRACE : 0;
    }
    this._cancelAct();
  }

  _cancelAct() {
    const a = this.act;
    if (!a) return;
    if (a.type === 'revive') { this._reviveT = 0; this.reviveProgress = 0; }
    if (a.def === this.classDef.basic.dagger) this.showWeapon('dagger', false);
    this.act = null;
    this.superArmor = false;
    this.charge01 = 0;
    this._clip = null;
    if (this.state !== 'stagger') this.state = 'idle';
  }

  // ───────────────────────────── locomotion ─────────────────────────────

  _move(dt) {
    const a = this.act, w = this.wish;
    let mul = 1;
    if (a) {
      if (a.type === 'draw') mul = this.classDef.basic.drawMove;
      else if (a.type === 'shot') mul = 0.7;
      else if (a.type === 'cast' && a.ability.mobile) mul = 0.85;
      else mul = 0;
    }
    if (this.guard) mul *= this.classDef.block.moveMul;
    if (!this.canMove) mul = 0;
    const sp = this.stats.speed * mul * w.mag;
    const tx = w.x * sp, tz = w.z * sp;
    const lambda = sp > 0.01 ? 14 : 20;
    const mv = this.mv;
    mv.x = damp(mv.x, tx, lambda, dt); mv.z = damp(mv.z, tz, lambda, dt);
    const speed = Math.hypot(mv.x, mv.z);
    if (speed > 0.02) {
      this.moveBy(mv.x * dt, mv.z * dt);
      this._footsteps(speed * dt);
    } else { mv.x = 0; mv.z = 0; }

    // Facing: toward the target while aiming/guarding/drawing or locked on (strafing), else along the movement.
    const lock = this.lockTarget;
    if (this.guard || a?.type === 'draw' || a?.type === 'shot') {
      const t = this._facingTarget();
      if (t) this.faceTowards(t.pos.x, t.pos.z, dt, 16);
      else if (this.aiming || a?.type === 'draw') this.yaw = dampAngle(this.yaw, this.camYaw, 14, dt);
    } else if (a) return;
    else if (lock && this.distanceTo(lock) < LOCK_STRAFE_RANGE) this.faceTowards(lock.pos.x, lock.pos.z, dt, 12);
    else if (speed > 0.3) this.yaw = dampAngle(this.yaw, yawOf(mv.x, mv.z), 14, dt);
  }

  _facingTarget() {
    if (this.lockTarget) return this.lockTarget;
    const a = this.act;
    if (a?.type === 'draw' || a?.type === 'shot' || this.aiming) {
      if (this._clock - this._softStamp > 0.12 || !this.softTarget?.alive) {
        this._softStamp = this._clock;
        this._pick(this.classDef.basic.range ?? 20, this._rangedRefYaw(), RANGED_CONE, 12, true);
      }
      return this.softTarget;
    }
    if (this._clock - this._softStamp > 0.3) this._pickThreat();
    return this.softTarget?.alive && this.distanceTo(this.softTarget) < GUARD_RANGE + 2 ? this.softTarget : null;
  }

  // Whom to guard against: close enemies first, attackers in mid-swing before everyone else.
  _pickThreat() {
    this._softStamp = this._clock;
    const actors = G.actors;
    let best = null, bestScore = Infinity;
    for (let i = 0; i < actors.length; i++) {
      const t = actors[i];
      if (!this._hostile(t)) continue;
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz) - t.radius;
      if (d > GUARD_RANGE) continue;
      const swinging = t.state === 'attack' || t.state === 'heavy';
      const score = d + Math.abs(angleDiff(this.yaw, yawOf(dx, dz))) * 1.2 - (swinging ? 3 : 0);
      if (score < bestScore) { best = t; bestScore = score; }
    }
    if (best) { this.softTarget = best; this._softT = 2.5; }
    return best;
  }

  _footsteps(dist) {
    this._stepDist += dist;
    if (this._stepDist < 2.1) return;
    this._stepDist = 0;
    const surf = G.level?.surfaceAt?.(this.pos.x, this.pos.z) ?? 'grass';
    const name = surf === 'stone' ? 'step_stone' : surf === 'snow' ? 'step_snow' : surf === 'wood' ? 'step_wood'
      : surf === 'water' || surf === 'mud' ? 'step_water' : 'step_grass';
    G.audio?.playSfx?.(name, { pos: this.pos, vol: 0.5 });
  }

  /** Move the hero instantly (script teleports, checkpoints). */
  teleport(x, z, yaw) {
    super.teleport(x, z, yaw);
    this.mv.x = 0; this.mv.z = 0;
    this._cancelAct();
  }

  // ───────────────────────────── targeting ─────────────────────────────

  _hostile(t) {
    return t.alive && t !== this && (G.combat ? G.combat.isHostile(this, t) : t.faction === 'enemy');
  }

  /**
   * Aim assist: best hostile within `range`, preferring small angles to refYaw. Targets outside the cone only
   * count when closer than `fallback`. Remembers the result as the soft target.
   */
  _pick(range, refYaw, halfAngle, fallback, needSight) {
    const lock = this.lockTarget;
    if (lock && this._hostile(lock) && this.distanceTo(lock) - lock.radius <= range * 1.25) return lock;
    const actors = G.actors;
    let best = null, bestScore = Infinity;
    for (let i = 0; i < actors.length; i++) {
      const t = actors[i];
      if (!this._hostile(t)) continue;
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz) - t.radius;
      if (d > range) continue;
      const off = Math.abs(angleDiff(refYaw, yawOf(dx, dz)));
      if (off > halfAngle && d > fallback) continue;
      const score = d + off * (range > 6 ? 9 : 3) + (off > halfAngle ? 6 : 0);
      if (score >= bestScore) continue;
      if (needSight && d > 3 && G.level?.hasLineOfSight && !G.level.hasLineOfSight(this.pos, t.pos)) continue;
      best = t; bestScore = score;
    }
    if (best) { this.softTarget = best; this._softT = 2.5; }
    return best;
  }

  _cycleLock() {
    const list = [];
    const actors = G.actors;
    for (let i = 0; i < actors.length; i++) {
      const t = actors[i];
      if (!this._hostile(t) || this.distanceTo(t) > LOCK_RANGE) continue;
      list.push({ t, off: angleDiff(this.camYaw, yawOf(t.pos.x - this.pos.x, t.pos.z - this.pos.z)) });
    }
    let next = null;
    if (list.length) {
      if (!this.lockTarget) next = list.reduce((a, b) => (Math.abs(b.off) < Math.abs(a.off) ? b : a)).t;
      else {
        list.sort((a, b) => a.off - b.off);
        const i = list.findIndex((e) => e.t === this.lockTarget);
        next = list.length > 1 || i < 0 ? list[(i + 1) % list.length].t : null;
        if (next === this.lockTarget) next = null;
      }
    }
    this._setLock(next);
  }

  _setLock(t) {
    if (t === this.lockTarget) return;
    this.lockTarget = t;
    G.cam?.lockOn?.(t);
    if (t) G.audio?.playSfx?.('ui_click', { vol: 0.5 });
  }

  _updateTargets(dt) {
    const lock = this.lockTarget;
    if (lock && (!lock.alive || lock.removed || this.distanceTo(lock) > LOCK_RANGE + 8)) {
      // Slide the lock to the next threat so the player keeps fighting without re-targeting.
      const next = lock.alive ? null : G.combat?.nearestHostile(this, 12) ?? null;
      this._setLock(next);
    }
    if (this.softTarget) {
      this._softT -= dt;
      if (this._softT <= 0 || !this.softTarget.alive) this.softTarget = null;
    }
  }

  // ───────────────────────────── interaction ─────────────────────────────

  _scanInteract() {
    let best = null, bestD = Infinity, prompt = null;
    const x = this.pos.x, z = this.pos.z;
    const milo = G.halfling;
    if (milo?.downed && this.distanceTo(milo) <= 2.8) { best = milo; prompt = 'Milo aufhelfen (halten)'; bestD = -1; }
    if (!best) {
      const objects = G.level?.objects;
      if (objects) {
        for (const id in objects) {
          const o = objects[id];
          if (!o?.prompt) continue;
          const d = Math.hypot(o.x - x, o.z - z);
          if (d <= (o.interactRadius ?? 2.4) && d < bestD) { best = o; bestD = d; prompt = o.prompt; }
        }
      }
      const npcs = G.npcs;
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        const text = n.prompt ?? n.interactPrompt;
        if (!text || n.alive === false || typeof n.onInteract !== 'function') continue;
        const d = Math.hypot(n.pos.x - x, n.pos.z - z);
        if (d <= (n.interactRadius ?? 2.6) && d < bestD) { best = n; bestD = d; prompt = text; }
      }
    }
    this.interactTarget = best;
    this._showPrompt(prompt);
  }

  _showPrompt(text) {
    if (text === this._prompt) return;
    this._prompt = text;
    if (G.ui) G.ui.interactPrompt = text;
  }

  _updateInteract(dt, control) {
    if (!control || !this.canAct) {
      if (this.interactTarget) { this.interactTarget = null; this._showPrompt(null); }
      if (this.act?.type === 'revive') this._cancelAct();
      return;
    }
    this._scanT -= dt;
    if (this._scanT <= 0) { this._scanT = 0.12; this._scanInteract(); }
    const inp = G.input, target = this.interactTarget, a = this.act;
    const milo = G.halfling;

    if (target && target === milo && milo.downed) {
      if (inp.held('interact') && (!a || a.type === 'revive')) {
        if (!a) {
          this._begin('revive', 0, null, 'interact');
          this.anim?.play('revive', { fade: 0.15, loop: true });
          this.faceTowards(milo.pos.x, milo.pos.z);
        }
        this._reviveT += dt;
        this.reviveProgress = clamp01(this._reviveT / REVIVE_TIME);
        if (this._reviveT >= REVIVE_TIME) {
          this._cancelAct();
          milo.revive?.();
          G.audio?.playSfx?.('revive', { pos: milo.pos });
          tmpA.set(milo.pos.x, milo.pos.y + 0.5, milo.pos.z);
          G.fx?.burst?.('heal', tmpA, { count: 24 });
        }
      } else if (a?.type === 'revive') this._cancelAct();
      return;
    }
    if (a?.type === 'revive') this._cancelAct();
    if (target && !this.act && inp.pressed('interact')) {
      const tx = target.pos?.x ?? target.x, tz = target.pos?.z ?? target.z;
      this.faceTowards(tx, tz);
      this._begin('interact', 0.45, 'interact', 'interact');
      this.mv.x = 0; this.mv.z = 0;
      target.onInteract?.(this);
      G.events.emit('player:interact', { object: target });
    }
  }

  // ───────────────────────────── animation ─────────────────────────────

  _animate() {
    const anim = this.anim;
    if (!anim) return;
    const a = this.act;
    const mv = this.mv;
    const speed = Math.hypot(mv.x, mv.z);
    const speed01 = clamp01(speed / Math.max(0.1, this.base.speed));
    anim.setMoveBlend?.(speed01, speed);
    if (anim.setStrafe) {
      // Local movement direction (x = right, z = forward) so guarding/aiming heroes side-step instead of sliding.
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      if (speed > 0.3) anim.setStrafe(mv.z * sin - mv.x * cos, mv.x * sin + mv.z * cos); else anim.setStrafe(0, 1);
    }
    let clip = null;
    if (a) {
      if (a.type === 'draw' && a.t > 0.3) clip = 'bow_hold';
      else return;
    } else if (this.staggerT > 0) return;
    else if (this.statuses.stunned) clip = 'stagger';
    else if (this._blockHitT > 0) return;
    else if (this.guard) clip = this.aiming ? 'bow_hold' : 'block';
    else clip = speed01 > 0.62 ? 'run' : speed01 > 0.06 ? 'walk' : 'idle';
    if (clip !== this._clip) {
      this._clip = clip;
      anim.play(clip, { fade: 0.15, loop: true });
    }
  }

  // ───────────────────────────── combat hooks ─────────────────────────────

  /** Called by combat.damage for every hit this hero deals (before crit and armour). */
  modifyOutgoing(info, target) {
    const d = this.derived, m = d.mods;
    info.amount *= d.dmgMul[info.kind] ?? 1;
    const f = this.flame;
    if (f.t > 0 && info.melee) {
      info.amount *= 1 + f.bonus * d.dmgMul.fire;
      f.status.power = this.stats.atk * 0.2;
      info.addStatus = f.status;
    }
    if (this.retaliateT > 0) info.amount *= 1 + this.retaliateBonus;
    if (m.burnBonus && target.statuses?.has('burn')) info.amount *= 1 + m.burnBonus;
    if (m.fullHpDmgPct && target.hp >= target.hpMax) info.amount *= 1 + m.fullHpDmgPct;
    if (m.lowHpAtkPct && this.hp < this.hpMax * 0.35) info.amount *= 1 + m.lowHpAtkPct;
  }

  /** Called by combat.damage after a hit of this hero dealt damage. */
  onDealtDamage(info, target) {
    if (info.crit && this.mod('critBleed') > 0 && target.alive) {
      target.statuses.add('bleed', { dur: 4, power: this.stats.atk * 0.1, source: this });
    }
  }

  takeDamage(info) {
    // Aschenfeder: survive one lethal hit per chapter.
    const scripted = this.deathless;
    const feather = !scripted && this.mod('secondWind') > 0 && !this._secondWindUsed;
    if (feather) this.deathless = true;
    const dealt = super.takeDamage(info);
    this.deathless = scripted;
    if (feather && this.alive && dealt > 0 && this.hp <= 1) {
      this._secondWindUsed = true;
      this.heal(this.hpMax * 0.35);
      this.setIFrames(1.2);
      tmpA.set(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z);
      G.fx?.burst?.('ember', tmpA, { count: 40 });
      G.ui?.toast?.('Die Aschenfeder glüht auf – du stehst wieder!', { icon: 'item' });
    }
    return dealt;
  }

  onDamaged(info, dealt) {
    if (info.perfect) {
      this.stamina = Math.min(this.staminaMax, this.stamina + this.mod('perfectStamina'));
      const bonus = this.mod('retaliate');
      if (bonus > 0) { this.retaliateT = 4; this.retaliateBonus = bonus; }
    }
    if (info.blocked) {
      this._blockHitT = 0.22; this._clip = null;
      this.anim?.play('blockhit', { fade: 0.04, loop: false, restart: true });
      this._staminaDelay = STAMINA_DELAY;
    }
    if (dealt <= 0 || info.dot) return;
    const src = info.source;
    if (!src?.alive || info.ranged || this.distanceTo(src) > 4) return;
    if (this.mod('chillAura') > 0) src.statuses?.add('slow', { dur: 2, power: 0.3, source: this });
    const thorns = this.mod('thornsPct');
    if (thorns > 0 && G.combat) { thornInfo.amount = dealt * thorns; G.combat.damage(this, src, thornInfo); }
  }

  onStagger() {
    this._cancelAct();
    this._clip = null;
    this._setGuard(false);
    this.buffer.action = null; this.heavyQueued = 0;
    this.mv.x = 0; this.mv.z = 0;
  }

  onDeath() {
    this._cancelAct();
    this._setGuard(false);
    this._setLock(null);
    this.interactTarget = null; this._showPrompt(null);
    this.runtime.clear();
    this.flame.t = 0; this.flame.trail?.stop?.(); this.flame.trail = null;
    this._deathT = 0; this._failed = false;
    this.mv.x = 0; this.mv.z = 0;
  }

  /** Bring the hero back (retry without rebuilding the player). */
  resurrect(frac = 1) {
    this.alive = true; this.state = 'idle';
    this.hp = Math.max(1, this.hpMax * frac); this.stamina = this.staminaMax;
    this.statuses.clear(); this.knock.set(0, 0, 0);
    this.deadT = 0; this._deathT = 0; this._failed = false; this._secondWindUsed = false;
    this.iframes = 1; this._clip = null;
    for (let i = 0; i < SLOTS.length; i++) this.cooldowns[SLOTS[i]].left = 0;
  }

  dispose() {
    this.runtime.dispose();
    this.flame.trail?.stop?.(); this.flame.trail = null;
    this._showPrompt(null);
    if (this.lockTarget) G.cam?.lockOn?.(null);
    super.dispose();
  }
}

/**
 * Create the hero for a class.
 * @param {'elf'|'dwarf'|'human'} classId
 * @param {{x?:number, z?:number, yaw?:number, visual?:object}} [opts]
 * @returns {Player}
 */
export function createPlayer(classId, opts) {
  return new Player(classId, opts);
}
