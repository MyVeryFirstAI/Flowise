// Interactive objects (docs/ARCHITECTURE.md §8): beacon, gate, bridge, chest, lever, brazier, shrine, lorestone,
// barricade, campfire, pickup, cart, door. Static parts are merged into the level batches; only parts that move or
// change are separate meshes. setState() animates the visual and keeps the colliders in step.
import * as THREE from '../../three.js';
import { G } from '../../core/ctx.js';
import { TAU, clamp01, lerp, easeInOut, easeOutCubic, makeRng, resolveText } from '../../core/util.js';
import { PICKUP_KINDS, HERO_NAMES } from '../../story/schema.js';
import { Geo, mixColor } from './geo.js';
import { propMaterial } from './mats.js';
import { C } from './look.js';
import { dk } from './buildings.js';
import { rune } from './monuments.js';

/** State changes during the first moments of a level (checkpoint replay) are applied without animation. */
const WARMUP = 0.4;
const BELOW = { bottom: true };
const GOLD_FIRE = [1.0, 0.5, 0.14];
const _p = { x: 0, y: 0, z: 0 };

function hash(s) {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619);
  return (h >>> 0) % 100000 + 1;
}

/**
 * Base of every interactive object: `{ id, type, group, x, z, state, setState(patch), interactRadius, prompt, onInteract }`.
 */
class InteractiveObject {
  /**
   * @param {object} ctx prop context of props.js @param {object} def prop definition @param {object} state initial state
   */
  constructor(ctx, def, state) {
    this.ctx = ctx;
    this.def = def;
    this.type = def.type;
    this.id = def.id ?? `${def.type}_${++ctx._objectId}`;
    const p = ctx.level.pos(def.at);
    this.x = p.x; this.y = p.y; this.z = p.z;
    this.yaw = def.rot ?? 0;
    this.scale = def.scale ?? 1;
    this.group = new THREE.Group();
    this.group.name = `object:${this.id}`;
    this.group.position.set(p.x, p.y, p.z);
    this.group.rotation.y = this.yaw;
    this.group.scale.setScalar(this.scale);
    ctx.dynamic.add(this.group);
    this.state = state;
    this.interactRadius = 2.6;
    /** German prompt shown to the player, or null when the object cannot be used right now */
    this.prompt = null;
    /** called with the player when the prompt is confirmed */
    this.onInteract = null;
    this._cos = Math.cos(this.yaw); this._sin = Math.sin(this.yaw);
    this._channels = [];
    this._blocks = new Map();
    this._mats = [];
    this._apply = null;
  }

  /** World X of a local point. */
  wx(lx, lz) { return this.x + (lx * this._cos + lz * this._sin) * this.scale; }

  /** World Z of a local point. */
  wz(lx, lz) { return this.z + (-lx * this._sin + lz * this._cos) * this.scale; }

  /** Place a cached static model at the object (merged into the level batches). */
  model(key, build) {
    const model = this.ctx.model(key, build);
    return this.ctx.place(model, this.x, this.y, this.z, this.yaw, this.scale);
  }

  /** Mesh for a moving part, added to the object's group. */
  part(geo, mat, shadow = true) {
    const mesh = this.ctx.mesh(geo.data(), mat, shadow);
    this.group.add(mesh);
    return mesh;
  }

  /** Glowing part with its own brightness (0 hides it). */
  glowPart(geo) {
    const mesh = this.part(geo, 'glow', false);
    mesh.material = mesh.material.clone();
    this._mats.push(mesh.material);
    mesh.userData.boost = mesh.material.color.r;
    setGlow(mesh, 0);
    return mesh;
  }

  /**
   * Animated value: moves toward its target at `speed` per second and calls apply(value) on change.
   * @returns {{v:number, target:number, speed:number, apply:(v:number)=>void}}
   */
  channel(value, speed, apply) {
    const ch = { v: value, target: value, speed, apply };
    this._channels.push(ch);
    apply(value);
    return ch;
  }

  /** Send a channel to a target value (instantly when asked). */
  drive(ch, target, instant = false) {
    ch.target = target;
    if (instant) { ch.v = target; ch.apply(target); } else this.ctx.animating.add(this);
  }

  /** Advance running animations; false when all channels have arrived. */
  animate(dt) {
    let busy = false;
    for (const ch of this._channels) {
      if (ch.v === ch.target) continue;
      const step = ch.speed * dt;
      ch.v = Math.abs(ch.target - ch.v) <= step ? ch.target : ch.v + Math.sign(ch.target - ch.v) * step;
      ch.apply(ch.v);
      if (ch.v !== ch.target) busy = true;
    }
    return busy;
  }

  /**
   * Change state values; the visual animates and colliders follow.
   * @param {object} patch e.g. {open:true} @param {{instant?:boolean}} [opts] instant: no animation, sound or effects
   */
  setState(patch, opts) {
    if (!patch || typeof patch !== 'object') return this;
    const instant = opts?.instant === true || this.ctx.time < WARMUP;
    for (const key in patch) {
      if (this.state[key] === patch[key]) continue;
      this.state[key] = patch[key];
      this._apply?.(key, patch[key], instant);
    }
    return this;
  }

  /** Add (or replace) a blocking collider owned by this object; coordinates are local. */
  block(key, c) {
    const id = `${this.id}:${key}`;
    const def = c.r !== undefined
      ? { id, x: this.wx(c.x, c.z), z: this.wz(c.x, c.z), r: c.r * this.scale, h: c.h, sight: c.sight }
      : { id, x1: this.wx(c.x1, c.z1), z1: this.wz(c.x1, c.z1), x2: this.wx(c.x2, c.z2), z2: this.wz(c.x2, c.z2), thick: c.thick * this.scale, h: c.h, sight: c.sight };
    this._blocks.set(key, id);
    this.ctx.level.addCollider(def);
  }

  /** Remove a collider added with block(). */
  unblock(key) {
    const id = this._blocks.get(key);
    if (id === undefined) return;
    this._blocks.delete(key);
    this.ctx.level.removeCollider(id);
  }

  /** Positional sound. */
  sfx(name, vol = 1) {
    _p.x = this.x; _p.y = this.y + 1; _p.z = this.z;
    G.audio?.playSfx?.(name, { pos: _p, vol });
  }

  /** Particle burst at a local point. */
  fx(type, lx, ly, lz, opts) {
    _p.x = this.wx(lx, lz); _p.y = this.y + ly * this.scale; _p.z = this.wz(lx, lz);
    G.fx?.burst?.(type, _p, opts);
  }

  /** Free what the object owns beyond the level-wide pools. */
  dispose() {
    for (const m of this._mats) m.dispose();
    this._mats.length = 0;
    this.group.removeFromParent();
  }
}

function setGlow(mesh, k) {
  mesh.visible = k > 0.01;
  mesh.material.color.setScalar(mesh.userData.boost * k);
}

/**
 * Flame + halo + light candidate at a local point of an object, driven by one value.
 * @returns {{set:(k:number)=>void}}
 */
function fireOf(obj, lx, ly, lz, w, h, o = {}) {
  const fire = obj.ctx.fire, s = obj.scale;
  const x = obj.wx(lx, lz), y = obj.y + ly * s, z = obj.wz(lx, lz), color = o.color;
  const flame = fire.add({ kind: 'flame', x, y, z, w: w * s, h: h * s, color, amp: 0 });
  const glow = fire.add({ kind: 'glow', x, y: y + h * s * 0.4, z, w: w * s * (o.glow ?? 4.5), color, amp: 0 });
  const light = o.light === false ? null : fire.addLight({ x, y: y + h * s * 0.55, z, color: o.lightColor ?? 0xffa24a,
    intensity: o.intensity ?? 30, dist: o.dist ?? 15, priority: o.priority ?? 1, on: 0 });
  return {
    set(k) {
      fire.setAmp(flame, k > 0.02 ? 0.4 + 0.6 * k : 0);
      fire.setSize(flame, w * s * (0.55 + 0.45 * k), h * s * (0.3 + 0.7 * k));
      fire.setAmp(glow, (o.glowAmp ?? 0.3) * k);
      if (light) light.on = k;
    },
  };
}

/** Glowing coal bed (shared 'ember' material) shown while a fire burns. */
function emberBed(obj, r, y, z = 0) {
  const g = new Geo(3);
  g.uvS = 0.6;
  g.blob(r, r * 0.28, r, 1, { y, z, amp: 0.25, flat: true, floor: -r * 0.05 });
  const mesh = obj.part(g, 'ember', false);
  mesh.visible = false;
  return mesh;
}

function grantLoot(loot) {
  const reward = { xp: loot?.xp ?? 0, gold: loot?.gold ?? 0, potions: loot?.potions ?? 0, item: loot?.item ?? null };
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
    if (reward.item) G.events?.emit?.('item:picked', { item: reward.item });
  }
  const parts = [];
  if (reward.xp) parts.push(`+${reward.xp} EP`);
  if (reward.gold) parts.push(`+${reward.gold} Gold`);
  if (reward.potions) parts.push(reward.potions === 1 ? '+1 Heiltrank' : `+${reward.potions} Heiltränke`);
  if (reward.item) parts.push(`Erhalten: ${result?.itemName ?? result?.item?.name ?? 'ein neuer Gegenstand'}`);
  G.ui?.toast?.(parts.length ? `Truhe geöffnet · ${parts.join(' · ')}` : 'Die Truhe ist leer.');
}

// ---------------------------------------------------------------------------------------------
// Beacon
// ---------------------------------------------------------------------------------------------

const BEACON_TOP = 7.25;

function beaconModel(P, rng, look) {
  const st = P.m('stone'), mt = P.m('metal'), wd = P.m('wood'), gl = P.m('glow');
  const stone = mixColor(look.stone, 0xa39d90, 0.5), dark = dk(stone, 0.58);
  st.color(dark, stone);
  // three worn steps, a battered drum, a corbelled crown
  st.lathe([[3.35, -1.6], [3.35, 0.24], [3.0, 0.26], [3.0, 0.5], [2.66, 0.52], [2.66, 0.78], [2.4, 0.8]], 16);
  st.lathe([[2.4, 0.8], [2.2, 2.4], [2.05, 4.2], [2.0, 4.75], [2.42, 5.15], [2.48, 5.55], [2.2, 5.58]], 16);
  st.color(dk(stone, 0.65)).disc(2.22, 16, 0, 5.57, 0);
  for (let k = 0; k < 4; k++) {            // buttress fins on the diagonals
    const a = Math.PI / 4 + (k / 4) * TAU;
    st.at(Math.sin(a) * 2.45, 0.25, Math.cos(a) * 2.45, a);
    st.color(dark, stone).prismoid(0.75, 1.35, 0.6, 0.35, 3.5, 0, 0, 0, { oz: -0.5 });
    st.end();
  }
  for (let k = 0; k < 8; k++) {            // crown stones
    const a = (k / 8) * TAU + 0.2;
    st.at(Math.sin(a) * 2.3, 5.55, Math.cos(a) * 2.3, a);
    st.color(dk(stone, 0.45), stone).box(0.85, 0.5, 0.42, 0, 0, 0);
    st.end();
  }
  // doorway niche at the front with a lintel
  gl.color(0x030303).box(0.95, 1.95, 0.06, 0, 0.82, 2.33);
  st.color(dk(stone, 0.4), mixColor(stone, 0xd0c8b8, 0.2));
  st.box(0.24, 2.1, 0.3, -0.6, 0.8, 2.36); st.box(0.24, 2.1, 0.3, 0.6, 0.8, 2.36);
  st.prismoid(1.7, 0.34, 1.4, 0.3, 0.34, 0, 2.9, 2.34);
  for (let k = 0; k < 3; k++) {            // slits
    const a = 1.2 + k * 1.9;
    gl.at(Math.sin(a) * 2.13, 3.0, Math.cos(a) * 2.13, a, -0.1);
    gl.color(0x030303).box(0.16, 0.85, 0.04, 0, 0, 0);
    gl.end();
  }
  // four stone horns curve up and inward and carry the fire bowl
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU, sx = Math.sin(a), cz = Math.cos(a);
    st.color(dark, mixColor(stone, 0xd0c8b8, 0.2));
    st.tube([[sx * 2.05, 5.5, cz * 2.05, 0.3], [sx * 2.35, 6.2, cz * 2.35, 0.26], [sx * 2.15, 6.95, cz * 2.15, 0.2], [sx * 1.72, 7.3, cz * 1.72, 0.14]], 6, { cap: true });
  }
  mt.color(C.ironDark, dk(C.iron, 0.1));
  mt.lathe([[0.25, 6.2], [0.9, 6.32], [1.5, 6.72], [1.78, 7.2], [1.86, 7.32], [1.66, 7.32], [1.4, 6.95], [0.6, 6.62], [0, 6.6]], 16);
  mt.cyl(0.3, 0.42, 0.75, 8, { y: 5.55, cap: false });
  for (let k = 0; k < 8; k++) {            // logs stacked as a cone
    const a = (k / 8) * TAU + rng.range(-0.15, 0.15), r = rng.range(0.95, 1.2);
    wd.color(C.barkDark, C.bark).beam([Math.sin(a) * r, 6.85, Math.cos(a) * r], [Math.sin(a + 0.5) * 0.12, 8.5 + rng.range(-0.2, 0.2), Math.cos(a + 0.5) * 0.12], 0.2);
  }
  st.cap(0, look.cap, { min: 0.55, max: 0.95, strength: look.capK * 0.9, noise: 0.9, seed: 4 });
  st.groundShade(0, 0, 1.6, 0.3);
  P.circle(0, 0, 2.75, 7);
}

function beacon(ctx, def) {
  const o = new InteractiveObject(ctx, def, { lit: false });
  o.interactRadius = 4.6;
  o.model('beacon', (P) => beaconModel(P, makeRng(41), ctx.look));
  // rune band that wakes with the fire
  const band = new Geo(5), rr = makeRng(hash(o.id));
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * TAU + 0.1;
    band.at(Math.sin(a) * 2.11, 3.7, Math.cos(a) * 2.11, a, -0.09);
    rune(band, rr, 0, 0, 0.02, 0.42, [1.0, 0.62, 0.22]);
    band.end();
  }
  const runes = o.glowPart(band);
  const embers = emberBed(o, 1.45, 6.98);
  const fire = ctx.fire, s = o.scale, top = o.y + BEACON_TOP * s;
  const main = fire.add({ kind: 'flame', x: o.x, y: top - 0.25 * s, z: o.z, w: 4.2 * s, h: 7.2 * s, color: GOLD_FIRE, amp: 0 });
  const core = fire.add({ kind: 'flame', x: o.x, y: top - 0.1 * s, z: o.z, w: 2.5 * s, h: 4.6 * s, color: [1.0, 0.62, 0.24], amp: 0 });
  const side = [fire.add({ kind: 'flame', x: o.wx(0.95, 0.2), y: top - 0.15 * s, z: o.wz(0.95, 0.2), w: 2.0 * s, h: 3.6 * s, color: GOLD_FIRE, amp: 0 }),
    fire.add({ kind: 'flame', x: o.wx(-0.85, -0.3), y: top - 0.15 * s, z: o.wz(-0.85, -0.3), w: 1.9 * s, h: 3.2 * s, color: GOLD_FIRE, amp: 0 })];
  const halo = fire.add({ kind: 'glow', x: o.x, y: top + 2.2 * s, z: o.z, w: 17 * s, color: [1.0, 0.5, 0.16], amp: 0 });
  const aura = fire.add({ kind: 'glow', x: o.x, y: top + 5 * s, z: o.z, w: 46 * s, color: [1.0, 0.56, 0.24], amp: 0 });
  const pillar = fire.add({ kind: 'pillar', x: o.x, y: top + 1.5 * s, z: o.z, w: 8.5 * s, h: 1, color: [1.0, 0.66, 0.32], amp: 0 });
  const light = fire.addLight({ x: o.x, y: top + 1.6 * s, z: o.z, color: 0xffa648, intensity: 230, dist: 60, flicker: 0.1, priority: 3.2, on: 0 });
  const lit = o.channel(0, 1 / 3.2, (v) => {
    const k = easeOutCubic(v), rise = easeInOut(clamp01((v - 0.15) / 0.85));
    fire.setAmp(main, v > 0.01 ? 0.35 + 0.65 * k : 0);
    fire.setSize(main, 4.2 * s * (0.4 + 0.6 * k), 7.2 * s * (0.2 + 0.8 * k));
    fire.setAmp(core, v > 0.01 ? 0.5 + 0.6 * k : 0);
    fire.setSize(core, 2.5 * s * (0.5 + 0.5 * k), 4.6 * s * (0.25 + 0.75 * k));
    for (const f of side) fire.setAmp(f, k * 0.9);
    fire.setAmp(halo, 0.5 * k);
    fire.setAmp(aura, 0.13 * rise);
    fire.setAmp(pillar, 0.62 * rise);
    fire.setSize(pillar, 8.5 * s * (0.5 + 0.5 * rise), Math.max(1, 190 * s * rise));
    light.on = k;
    setGlow(runes, rise);
    embers.visible = v > 0.02;
  });
  let sparkT = 0;
  ctx.updaters.push({
    update(dt) {
      if (lit.v < 0.5) return;
      sparkT -= dt;
      if (sparkT > 0) return;
      sparkT = 0.3 + Math.random() * 0.3;
      const p = G.player?.pos ?? G.camera?.position;
      if (p && (p.x - o.x) ** 2 + (p.z - o.z) ** 2 > 70 * 70) return;
      o.fx('ember', (Math.random() - 0.5) * 1.6, BEACON_TOP + 1.5 + Math.random() * 2, (Math.random() - 0.5) * 1.6, SPARK_OPTS);
    },
  });
  o._apply = (key, value, instant) => {
    if (key !== 'lit') return;
    o.drive(lit, value ? 1 : 0, instant);
    if (!value || instant) return;
    o.fx('fire', 0, BEACON_TOP + 0.6, 0, IGNITE_FIRE);
    o.fx('sparks', 0, BEACON_TOP + 1.2, 0, IGNITE_SPARKS);
    _p.x = o.x; _p.y = o.y + 0.15; _p.z = o.z;
    G.fx?.ring?.(_p, IGNITE_RING);
  };
  if (def.lit) o.setState({ lit: true }, INSTANT);
  return o;
}

const INSTANT = Object.freeze({ instant: true });
const SPARK_OPTS = Object.freeze({ count: 3, scale: 1.5, plain: true });
const IGNITE_FIRE = Object.freeze({ count: 20, scale: 2.4 });
const IGNITE_SPARKS = Object.freeze({ count: 44, scale: 2, plain: true });
const IGNITE_RING = Object.freeze({ r0: 2, r1: 34, dur: 1.8, color: 0xffb060 });
const DUST = Object.freeze({ count: 12, scale: 1.3 });

// ---------------------------------------------------------------------------------------------
// Fires: brazier, campfire
// ---------------------------------------------------------------------------------------------

function brazierModel(P, variant, look) {
  const mt = P.m('metal');
  if (variant === 1) {                     // stone pedestal
    const st = P.m('stone');
    st.color(dk(look.stone, 0.55), look.stone);
    st.box(0.95, 1.0, 0.95, 0, -0.7, 0);
    st.prismoid(0.6, 0.6, 0.48, 0.48, 0.62, 0, 0.3, 0);
    st.prismoid(0.48, 0.48, 0.8, 0.8, 0.14, 0, 0.92, 0);
  } else {
    mt.color(C.ironDark, C.iron);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + 0.4;
      mt.beam([Math.sin(a) * 0.62, -0.3, Math.cos(a) * 0.62], [Math.sin(a) * 0.22, 1.0, Math.cos(a) * 0.22], 0.065);
      mt.beam([Math.sin(a) * 0.4, 0.42, Math.cos(a) * 0.4], [Math.sin(a + TAU / 3) * 0.4, 0.42, Math.cos(a + TAU / 3) * 0.4], 0.04);
    }
  }
  mt.color(C.ironDark, dk(C.iron, 0.1));
  mt.lathe([[0.1, 0.98], [0.38, 1.03], [0.6, 1.22], [0.66, 1.4], [0.58, 1.4], [0.5, 1.24], [0.2, 1.12], [0, 1.1]], 12);
  const wd = P.m('wood');
  wd.color(0x0c0a09, 0x2a221c);
  for (let k = 0; k < 5; k++) { const a = k * 1.3; wd.beam([Math.sin(a) * 0.4, 1.26, Math.cos(a) * 0.4], [Math.sin(a + 2.6) * 0.3, 1.42, Math.cos(a + 2.6) * 0.3], 0.1); }
  P.circle(0, 0, 0.6, 1.4);
}

function brazier(ctx, def) {
  const o = new InteractiveObject(ctx, def, { lit: false });
  const variant = (def.variant ?? 0) % 2;
  o.model(`brazier:${variant}`, (P) => brazierModel(P, variant, ctx.look));
  const f = fireOf(o, 0, 1.36, 0, 1.0, 1.7, { intensity: 46, dist: 17, priority: 1.2 });
  const lit = o.channel(0, 1 / 0.7, (v) => f.set(easeOutCubic(v)));
  o._apply = (key, value, instant) => {
    if (key !== 'lit') return;
    o.drive(lit, value ? 1 : 0, instant);
    if (value && !instant) o.fx('fire', 0, 1.5, 0, DUST);
  };
  if (def.lit) o.setState({ lit: true }, INSTANT);
  return o;
}

function campfireModel(P, rng, look) {
  const rk = P.m('rock'), wd = P.m('wood');
  rk.uvS = 0.6;
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + rng.range(-0.1, 0.1), r = rng.range(0.19, 0.28);
    rk.color(dk(look.rock, 0.6), dk(look.rock, 0.15)).blob(r, r * 0.75, r * 1.1, 0, { x: Math.sin(a) * 0.82, y: r * 0.3, z: Math.cos(a) * 0.82, amp: 0.3, seed: k, flat: true });
  }
  rk.color(0x0a0908, 0x1c1814).blob(0.72, 0.07, 0.72, 0, { y: 0.03, amp: 0.2 });        // ash and scorched earth
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + rng.range(-0.2, 0.2);
    wd.color(0x14100d, C.bark).beam([Math.sin(a) * 0.55, 0.05, Math.cos(a) * 0.55], [Math.sin(a + 0.4) * 0.07, 0.72 + rng.range(-0.08, 0.08), Math.cos(a + 0.4) * 0.07], 0.13);
  }
  // a log to sit on
  wd.at(1.9, 0.2, 0.4, 0.5, 0, Math.PI / 2);
  wd.color(C.barkDark, C.bark).cyl(0.2, 0.22, 1.7, 7, { y: -0.85, base: true });
  wd.end();
  P.circle(0, 0, 0.8, 0.6);
}

function campfire(ctx, def) {
  const o = new InteractiveObject(ctx, def, { lit: false });
  o.model('campfire', (P) => campfireModel(P, makeRng(61), ctx.look));
  const embers = emberBed(o, 0.5, 0.1);
  const f = fireOf(o, 0, 0.18, 0, 1.45, 2.1, { intensity: 58, dist: 20, priority: 1.4, glow: 5 });
  const f2 = fireOf(o, 0.22, 0.2, -0.12, 0.8, 1.2, { light: false, glowAmp: 0 });
  const lit = o.channel(0, 1 / 0.9, (v) => { const k = easeOutCubic(v); f.set(k); f2.set(k); embers.visible = v > 0.02; });
  let sparkT = 1;
  ctx.updaters.push({
    update(dt) {
      if (lit.v < 0.5 || (sparkT -= dt) > 0) return;
      sparkT = 1.2 + Math.random() * 2;
      const p = G.player?.pos;
      if (p && (p.x - o.x) ** 2 + (p.z - o.z) ** 2 < 30 * 30) o.fx('ember', 0, 1.2, 0, CAMP_SPARKS);
    },
  });
  o._apply = (key, value, instant) => {
    if (key !== 'lit') return;
    o.drive(lit, value ? 1 : 0, instant);
    if (value && !instant) o.fx('fire', 0, 0.5, 0, DUST);
  };
  if (def.lit ?? true) o.setState({ lit: true }, INSTANT);
  return o;
}
const CAMP_SPARKS = Object.freeze({ count: 2, scale: 0.9, plain: true });

// ---------------------------------------------------------------------------------------------
// Gate, door, bridge
// ---------------------------------------------------------------------------------------------

const GATE_HALF = 2.3;

function gateModel(P, rng, look) {
  const st = P.m('stone'), wd = P.m('wood'), th = P.m('thatch');
  for (const s of [-1, 1]) {
    const x = s * 3.2;
    st.color(dk(look.stone, 0.58), look.stone);
    st.prismoid(1.9, 1.9, 1.6, 1.6, 2.2, x, -1.4, 0);
    st.box(1.5, 3.9, 1.5, x, 0.8, 0);
    st.prismoid(1.5, 1.5, 1.8, 1.8, 0.3, x, 4.7, 0);
    wd.color(C.timberDark, C.timber).beam([s * 2.42, 3.0, 0.3], [s * 1.2, 4.95, 0.3], 0.2);         // knee braces
    wd.beam([s * 2.42, 3.0, -0.3], [s * 1.2, 4.95, -0.3], 0.2);
    P.rect(1.7, 1.7, x, 0, 6);
  }
  // timber walk over the passage with a small roof
  wd.color(C.timberDark, C.timber);
  wd.box(8.4, 0.34, 0.36, 0, 4.98, 0.62, BELOW); wd.box(8.4, 0.34, 0.36, 0, 4.98, -0.62, BELOW);
  wd.color(dk(C.plankOld, 0.4), C.plankOld).box(8.2, 0.1, 1.5, 0, 5.3, 0, BELOW);
  wd.color(C.timberDark, C.timber);
  for (const x of [-4, -2, 0, 2, 4]) for (const z of [-0.7, 0.7]) wd.box(0.14, 1.75, 0.14, x, 5.4, z);
  for (const z of [-0.7, 0.7]) wd.box(8.2, 0.1, 0.08, 0, 6.2, z);
  for (const side of [0, Math.PI]) {
    th.at(0, 7.95, 0, side, 0.72);
    th.color(C.thatchDark, C.thatch).box(9.2, 0.24, 1.75, 0, -0.24, 0.87, BELOW);
    th.end();
  }
  th.color(C.thatchOld, C.thatch).prismoid(9.3, 0.7, 9.3, 0.2, 0.28, 0, 7.85, 0);
  st.cap(0, look.cap, { min: 0.6, max: 0.95, strength: look.capK * 0.8, noise: 0.9, seed: 6 });
  P.flame(-3.2, 3.2, 0.95, 0.4, 0.7, { light: { intensity: 22, dist: 12 } });
  P.flame(3.2, 3.2, 0.95, 0.4, 0.7, { light: null });
  const mt = P.m('metal');
  for (const s of [-1, 1]) { mt.color(C.ironDark, C.iron).box(0.1, 0.3, 0.2, s * 3.2, 2.85, 0.8); mt.cyl(0.07, 0.11, 0.16, 6, { x: s * 3.2, y: 3.05, z: 0.95, cap: false }); }
}

/** Gate variant 1: two old trunks grown together over the way, roots as pillars, glowing moss instead of torches. */
function rootGateModel(P, rng, look) {
  const bark = P.m('wood'), dark = dk(C.timberDark, 0.55), mid = dk(C.timber, 0.35);
  for (const s of [-1, 1]) {
    const x = s * 3.35;
    // trunk: three leaning, twisting stages from a wide foot
    bark.color(dark, mid).prismoid(2.5, 2.3, 1.75, 1.7, 1.7, x, -1.4, 0);
    bark.beam([x, 0.1, 0], [s * 3.15, 2.3, 0.12], 1.5, 1.5);
    bark.beam([s * 3.2, 2.0, 0.1], [s * 2.75, 4.0, -0.1], 1.2, 1.2);
    bark.beam([s * 2.9, 3.6, -0.05], [s * 1.5, 5.05, 0.05], 0.95, 0.95);
    bark.beam([s * 3.2, 3.2, 0], [s * 4.5, 5.4, 0.5], 0.5, 0.5);                     // broken crown
    bark.beam([s * 4.4, 5.2, 0.5], [s * 4.3, 6.6, 0.1], 0.24, 0.24);
    for (let k = 0; k < 6; k++) {                                                     // roots gripping the ground
      const a = (k + 0.5) / 6 * Math.PI * 2, r0 = 0.8, r1 = rng.range(1.5, 2.1);
      const ex = x + Math.sin(a) * r1;
      if (Math.abs(ex) < GATE_HALF + 0.1) continue;
      bark.beam([x + Math.sin(a) * r0, 0.75, Math.cos(a) * r0], [ex, -0.2, Math.cos(a) * r1], 0.42, 0.34);
    }
    for (let k = 0; k < 3; k++) bark.beam([s * (2.75 + k * 0.3), 0.1, 0.78], [s * (2.95 - k * 0.12), 3.9, 0.6 - k * 0.12], 0.17, 0.17);
    P.rect(1.7, 1.7, x, 0, 6);
  }
  bark.color(dark, mid).beam([-1.75, 4.85, 0.05], [0.25, 5.45, -0.05], 0.85, 0.85);
  bark.beam([1.75, 4.85, 0.05], [-0.25, 5.45, 0.05], 0.8, 0.8);
  for (let k = 0; k < 7; k++) {                                                       // hanging root ends
    const x = -1.8 + k * 0.6 + rng.range(-0.12, 0.12), y = 5.0 - Math.abs(x) * 0.12;
    bark.beam([x, y, 0.3], [x + rng.range(-0.15, 0.15), y - rng.range(0.35, 0.85), 0.36], 0.09, 0.04);
  }
  bark.cap(0, 0x4c6234, { min: 0.45, max: 0.9, strength: 0.75, noise: 0.9, seed: 6 });
  const glow = P.m('glow');
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    const r = 0.075 + rng.range(0, 0.05);
    glow.color(0x58c8a0).blob(r, r, r, 0, { x: s * (2.62 + k * 0.17), y: 1.5 + k * 0.62, z: 0.8 - k * 0.05 });
  }
}

/** Leaf of the root gate: crooked roots woven into a lattice; same frame as leafGeo. */
function rootLeafGeo(w, h, seed) {
  const g = new Geo(seed), rng = makeRng(seed), dark = dk(C.timberDark, 0.5), mid = dk(C.timber, 0.25);
  g.uvS = 0.5;
  g.vary(0.12).color(dark, mid);
  g.beam([0.06, 0, 0], [0.1, h, 0], 0.22, 0.2);
  for (let k = 0; k < 6; k++) {
    const x = 0.3 + k * (w - 0.4) / 5, bend = rng.range(-0.16, 0.16);
    g.beam([x, 0, 0], [x + bend, h * 0.5, 0.05], 0.2, 0.17);
    g.beam([x + bend, h * 0.48, 0.05], [x + rng.range(-0.1, 0.1), h * rng.range(0.9, 1.02), 0], 0.17, 0.1);
  }
  for (let k = 0; k < 5; k++) {
    const y = 0.35 + k * h / 5.4, up = k % 2 ? 0.55 : -0.3;
    g.beam([0.05, y, 0.11], [w - 0.06, Math.min(h, y + up), 0.11], 0.13, 0.11);
  }
  return g;
}

/** One door leaf in its own frame: hinge on the Y axis at x = 0, leaf extending toward +X. */
function leafGeo(w, h, seed, bands = 3) {
  const g = new Geo(seed), rng = makeRng(seed);
  g.uvS = 0.5;
  g.vary(0.1);
  const n = Math.max(2, Math.round(w / 0.3)), pw = w / n;
  for (let k = 0; k < n; k++) g.color(dk(C.plankOld, 0.5), dk(C.plank, 0.15)).box(pw - 0.015, h + rng.range(-0.03, 0.03), 0.14, (k + 0.5) * pw, 0.05, 0, BELOW);
  g.vary(0.03).color(0x16171a, 0x33353b);
  for (let k = 0; k < bands; k++) {
    const y = 0.05 + h * (k + 0.5) / bands;
    g.box(w - 0.04, 0.13, 0.19, w / 2, y - 0.065, 0, BELOW);
    for (let j = 0; j < n; j++) g.box(0.06, 0.06, 0.24, (j + 0.5) * pw, y - 0.03, 0, BELOW);     // studs
  }
  g.beam([0.1, 0.25, 0.08], [w - 0.1, h - 0.2, 0.08], 0.11, 0.04);
  g.box(0.1, h + 0.1, 0.2, 0.0, 0.02, 0);                                                         // hinge post
  return g;
}

function gate(ctx, def) {
  const o = new InteractiveObject(ctx, def, { open: false });
  o.interactRadius = 4;
  const H = 3.95, roots = def.variant === 1, leaf = roots ? rootLeafGeo : leafGeo;
  o.model(roots ? 'rootgate' : 'gate', (P) => (roots ? rootGateModel : gateModel)(P, makeRng(71), ctx.look));
  const left = o.part(leaf(GATE_HALF, H, 11), 'wood'), right = o.part(leaf(GATE_HALF, H, 12), 'wood');
  left.position.set(-GATE_HALF, 0.02, 0);
  right.position.set(GATE_HALF, 0.02, 0);
  const swing = o.channel(0, 1 / 1.7, (v) => {
    const a = easeInOut(v) * 1.72;
    left.rotation.y = a;                   // both leaves swing to the back (−Z)
    right.rotation.y = Math.PI - a;
  });
  const closed = { x1: -GATE_HALF, z1: 0, x2: GATE_HALF, z2: 0, thick: 0.55, h: 4 };
  const apply = (open, instant) => {
    o.drive(swing, open ? 1 : 0, instant);
    if (open) {
      o.unblock('doors');
      o.block('leafL', { x1: -GATE_HALF, z1: -0.2, x2: -GATE_HALF - 0.3, z2: -GATE_HALF, thick: 0.35, h: 4 });
      o.block('leafR', { x1: GATE_HALF, z1: -0.2, x2: GATE_HALF + 0.3, z2: -GATE_HALF, thick: 0.35, h: 4 });
    } else {
      o.unblock('leafL'); o.unblock('leafR');
      o.block('doors', closed);
    }
    if (instant) return;
    o.sfx('gate');
    o.fx('dust', -1.2, 0.1, 0, DUST); o.fx('dust', 1.2, 0.1, 0, DUST);
  };
  o._apply = (key, value, instant) => { if (key === 'open') apply(!!value, instant); };
  o.block('doors', closed);
  if (def.open) o.setState({ open: true }, INSTANT);
  return o;
}

function doorModel(P, look) {
  const st = P.m('stone');
  st.color(dk(look.stone, 0.58), look.stone);
  for (const s of [-1, 1]) {
    st.box(1.2, 4.6, 0.8, s * 1.35, -1.4, 0);
    P.rect(1.2, 0.8, s * 1.35, 0, 3.2);
  }
  st.box(3.9, 0.9, 0.8, 0, 2.3, 0, BELOW);
  for (let k = 0; k < 5; k++) {            // arch stones over the opening
    const a = ((k + 0.5) / 5) * Math.PI;
    st.at(Math.cos(a) * 0.86, 1.95 + Math.sin(a) * 0.52, 0.03, 0, 0, a - Math.PI / 2);
    st.color(dk(look.stone, 0.4), mixColor(look.stone, 0xd0c8b8, 0.25)).box(0.36, 0.34, 0.9, 0, 0, 0, BELOW);
    st.end();
  }
  st.color(dk(look.stone, 0.5), look.stone).prismoid(4.1, 1.0, 3.7, 0.6, 0.3, 0, 3.2, 0);
  st.cap(0, look.cap, { min: 0.6, max: 0.95, strength: look.capK * 0.8, noise: 0.9, seed: 8 });
}

function door(ctx, def) {
  const o = new InteractiveObject(ctx, def, { open: false });
  o.model('door', (P) => doorModel(P, ctx.look));
  const leaf = o.part(leafGeo(1.5, 2.2, 21, 2), 'wood');
  leaf.position.set(-0.75, 0.02, 0);
  const swing = o.channel(0, 1 / 0.9, (v) => { leaf.rotation.y = easeInOut(v) * 1.65; });
  const closed = { x1: -0.75, z1: 0, x2: 0.75, z2: 0, thick: 0.5, h: 2.4 };
  const locked = def.locked === true;
  const refresh = () => { o.prompt = locked ? null : (o.state.open ? null : 'Tür öffnen'); };
  o._apply = (key, value, instant) => {
    if (key !== 'open') return;
    o.drive(swing, value ? 1 : 0, instant);
    if (value) o.unblock('door'); else o.block('door', closed);
    refresh();
    if (!instant) o.sfx('gate', 0.7);
  };
  o.onInteract = () => o.setState({ open: true });
  o.block('door', closed);
  refresh();
  if (def.open) o.setState({ open: true }, INSTANT);
  return o;
}

/** One bridge leaf: pivot at the origin, deck running toward +Z; gy(z) is the deck height relative to the pivot. */
function bridgeLeaf(len, w, gy, seed) {
  const g = new Geo(seed), rng = makeRng(seed);
  g.uvS = 0.5;
  g.vary(0.1);
  const planks = Math.max(2, Math.round(len / 0.36)), step = len / planks;
  for (let k = 0; k < planks; k++) {
    const z = (k + 0.5) * step;
    g.color(dk(C.plankOld, 0.5), dk(C.plank, 0.1)).box(w + rng.range(-0.08, 0.08), 0.09, step - 0.03, rng.range(-0.03, 0.03), gy(z) - 0.09, z, BELOW);
  }
  g.color(C.timberDark, C.timber);
  const segs = 4;
  for (let k = 0; k < segs; k++) {
    const z0 = (k / segs) * len, z1 = ((k + 1) / segs) * len;
    for (const s of [-1, 1]) {
      g.beam([s * (w / 2 - 0.25), gy(z0) - 0.24, z0], [s * (w / 2 - 0.25), gy(z1) - 0.24, z1 + 0.02], 0.2, 0.26);       // stringers
      g.beam([s * (w / 2 - 0.06), gy(z0) + 0.95, z0], [s * (w / 2 - 0.06), gy(z1) + 0.95, z1 + 0.02], 0.1);             // hand rail
    }
  }
  for (let k = 0; k <= segs; k++) {
    const z = Math.min(len - 0.08, (k / segs) * len + 0.08);
    for (const s of [-1, 1]) g.box(0.12, 1.05, 0.12, s * (w / 2 - 0.06), gy(z) - 0.08, z);
  }
  return g;
}

function bridge(ctx, def) {
  const o = new InteractiveObject(ctx, def, { down: true });
  o.interactRadius = 5;
  const len = Math.max(6, def.length ?? 12), w = Math.max(2.4, def.width ?? 3.4), half = len / 2;
  const level = ctx.level, water = level.waterLevel === null ? -Infinity : level.waterLevel + 0.16;
  /** deck height (world) at local z: just above ground and water, so actors walking on the terrain stay close to it */
  const deck = (lz) => Math.max(level.heightAt(o.wx(0, lz), o.wz(0, lz)) + 0.1, water);
  const st = ctx.model(`bridge:abutment:${w}`, (P) => {
    const s = P.m('stone'), wd = P.m('wood');
    s.color(dk(ctx.look.stone, 0.58), ctx.look.stone);
    s.box(w + 2.2, 1.9, 1.6, 0, -1.8, 0);
    for (const sx of [-1, 1]) {
      s.prismoid(0.95, 1.7, 0.8, 1.5, 1.3, sx * (w / 2 + 0.55), 0.0, 0);
      wd.color(C.timberDark, C.timber).box(0.24, 2.3, 0.24, sx * (w / 2 + 0.55), 1.3, 0);
      wd.beam([sx * (w / 2 + 0.55), 3.2, 0], [sx * (w / 2 + 0.55), 3.6, 1.0], 0.12);
      P.circle(sx * (w / 2 + 0.55), 0, 0.6, 3);
    }
    s.cap(0, ctx.look.cap, { min: 0.6, max: 0.95, strength: ctx.look.capK * 0.8, noise: 0.9, seed: 9 });
  });
  const leaves = [];
  for (const dir of [1, -1]) {
    const pz = -dir * half, py = deck(pz);
    ctx.place(st, o.wx(0, pz), py - 0.05, o.wz(0, pz), o.yaw + (dir > 0 ? 0 : Math.PI), o.scale);
    const mesh = o.part(bridgeLeaf(half, w, (z) => deck(pz + dir * z) - py, 31 + dir), 'wood');
    mesh.position.set(0, (py - o.y) / o.scale, pz);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = dir > 0 ? 0 : Math.PI;
    leaves.push(mesh);
  }
  const lift = o.channel(0, 1 / 3.2, (v) => { const a = easeInOut(v) * 1.2; leaves[0].rotation.x = -a; leaves[1].rotation.x = -a; });
  ctx.surfaces.push({ x1: o.wx(0, -half), z1: o.wz(0, -half), x2: o.wx(0, half), z2: o.wz(0, half), thick: w * o.scale, surface: 'wood' });
  const apply = (down, instant) => {
    o.drive(lift, down ? 0 : 1, instant);
    if (down) { o.unblock('endA'); o.unblock('endB'); }
    else {
      o.block('endA', { x1: -w / 2 - 0.2, z1: -half + 0.5, x2: w / 2 + 0.2, z2: -half + 0.5, thick: 0.7, h: 4 });
      o.block('endB', { x1: -w / 2 - 0.2, z1: half - 0.5, x2: w / 2 + 0.2, z2: half - 0.5, thick: 0.7, h: 4 });
    }
    if (instant) return;
    o.sfx('bridge');
    if (down) setTimeout(() => { if (!ctx.disposed) { o.fx('dust', 0, 0.2, -0.5, DUST); o.fx('dust', 0, 0.2, 0.5, DUST); } }, 3000);
  };
  o._apply = (key, value, instant) => { if (key === 'down') apply(!!value, instant); };
  if (def.down === false) o.setState({ down: false }, INSTANT);
  return o;
}

// ---------------------------------------------------------------------------------------------
// Chest, lever, shrine, lorestone
// ---------------------------------------------------------------------------------------------

function chestModel(P, variant) {
  const wd = P.m('wood'), mt = P.m('metal');
  const trim = variant === 1 ? [dk(C.brass, 0.5), C.brass] : [C.ironDark, C.iron];
  wd.color(dk(C.plank, 0.55), dk(C.plank, 0.1)).box(1.1, 0.5, 0.68, 0, 0.06, 0, { top: false });
  wd.color(0x0a0807).box(1.0, 0.02, 0.58, 0, 0.2, 0);
  mt.color(trim[0], trim[1]);
  for (const x of [-0.42, 0, 0.42]) { mt.box(0.1, 0.52, 0.71, x, 0.05, 0, { top: false }); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mt.box(0.12, 0.1, 0.12, sx * 0.5, -0.03, sz * 0.3);
  mt.box(0.16, 0.18, 0.05, 0, 0.36, 0.36);
  P.rect(1.15, 0.72, 0, 0, 0.9);
}

function chest(ctx, def) {
  const o = new InteractiveObject(ctx, def, { open: false });
  o.interactRadius = 2.4;
  const variant = def.variant === 1 || def.loot?.item ? 1 : 0;
  o.model(`chest:${variant}`, (P) => chestModel(P, variant));
  // lid: hinge at the back edge, built around the hinge line
  const g = new Geo(7);
  g.uvS = 0.5;
  g.vary(0.08);
  g.color(dk(C.plank, 0.5), dk(C.plank, 0.05));
  for (let k = 0; k < 5; k++) {
    const a0 = (k / 5) * Math.PI, a1 = ((k + 1) / 5) * Math.PI;
    const p = (a) => [0.34 - Math.cos(a) * 0.34, Math.sin(a) * 0.26];        // arched cross-section, z from 0 (hinge) to 0.68
    const [z0, y0] = p(a0), [z1, y1] = p(a1);
    g.quad([-0.55, y0, z0], [-0.55, y1, z1], [0.55, y1, z1], [0.55, y0, z0]);
    g.quad([-0.55, y1 - 0.02, z1], [-0.55, y0 - 0.02, z0], [0.55, y0 - 0.02, z0], [0.55, y1 - 0.02, z1]);
    for (const sx of [-1, 1]) {
      const a = [sx * 0.55, 0, z0], b = [sx * 0.55, y0, z0], c = [sx * 0.55, y1, z1], d = [sx * 0.55, 0, z1];
      if (sx > 0) g.quad(d, a, b, c); else g.quad(a, d, c, b);
    }
  }
  g.vary(0.03).color(...(variant === 1 ? [dk(C.brass, 0.5), C.brass] : [0x16171a, 0x33353b]));
  for (const x of [-0.42, 0, 0.42]) {
    for (let k = 0; k < 5; k++) {
      const a0 = (k / 5) * Math.PI, a1 = ((k + 1) / 5) * Math.PI;
      g.quad([x - 0.05, Math.sin(a0) * 0.26 + 0.012, 0.34 - Math.cos(a0) * 0.35], [x - 0.05, Math.sin(a1) * 0.26 + 0.012, 0.34 - Math.cos(a1) * 0.35],
        [x + 0.05, Math.sin(a1) * 0.26 + 0.012, 0.34 - Math.cos(a1) * 0.35], [x + 0.05, Math.sin(a0) * 0.26 + 0.012, 0.34 - Math.cos(a0) * 0.35]);
    }
  }
  const lid = o.part(g, 'wood');
  lid.position.set(0, 0.56, -0.34);
  const shine = new Geo(8);
  shine.color(dk(C.gold, 0.25), C.gold).quad([-0.5, 0.42, 0.29], [0.5, 0.42, 0.29], [0.5, 0.42, -0.29], [-0.5, 0.42, -0.29]);
  const glow = o.glowPart(shine);
  const fire = ctx.fire, halo = fire.add({ kind: 'glow', x: o.x, y: o.y + 0.7 * o.scale, z: o.z, w: 2.6 * o.scale, color: [1.0, 0.72, 0.3], amp: 0 });
  const light = fire.addLight({ x: o.x, y: o.y + 0.9, z: o.z, color: 0xffc860, intensity: 12, dist: 7, flicker: 0.04, on: 0 });
  const open = o.channel(0, 1 / 0.8, (v) => {
    lid.rotation.x = -easeOutCubic(v) * 1.85;
    setGlow(glow, v);
    fire.setAmp(halo, 0.5 * v);
    light.on = v;
  });
  o._apply = (key, value, instant) => {
    if (key !== 'open') return;
    o.drive(open, value ? 1 : 0, instant);
    o.prompt = value ? null : 'Truhe öffnen';
    if (value && !instant) o.fx('sparks', 0, 0.7, 0, CHEST_SPARKS);
  };
  /** loot granted when the player opens the chest himself: {gold?, potions?, xp?, item?} */
  o.loot = def.loot ?? null;
  o.prompt = 'Truhe öffnen';
  o.onInteract = () => {
    if (o.state.open) return;
    o.setState({ open: true });
    o.sfx('chest_open');
    grantLoot(o.loot);
    o.loot = null;
  };
  if (def.open) o.setState({ open: true }, INSTANT);
  return o;
}
const CHEST_SPARKS = Object.freeze({ count: 14, scale: 0.8, color: 0xffd060, plain: true });

function leverModel(P, look) {
  const st = P.m('stone'), mt = P.m('metal');
  st.color(dk(look.stone, 0.58), look.stone);
  st.prismoid(0.9, 0.8, 0.7, 0.6, 1.0, 0, -0.55, 0);
  mt.color(C.ironDark, C.iron);
  mt.box(0.4, 0.05, 0.5, 0, 0.45, 0, BELOW);
  for (const s of [-1, 1]) mt.prismoid(0.05, 0.3, 0.05, 0.14, 0.26, s * 0.1, 0.5, 0);
  P.circle(0, 0, 0.5, 1.2);
}

function lever(ctx, def) {
  const o = new InteractiveObject(ctx, def, { on: false });
  o.model('lever', (P) => leverModel(P, ctx.look));
  const g = new Geo(9);
  g.vary(0.04);
  g.color(0x16171a, 0x3a3c42).box(0.06, 1.05, 0.06, 0, 0, 0, BELOW);
  g.color(C.timberDark, C.plank).cyl(0.055, 0.065, 0.3, 6, { y: 1.0 });
  g.color(0x16171a, 0x33353b).cyl(0.09, 0.09, 0.1, 6, { y: -0.05, base: true });
  const arm = o.part(g, 'wood');
  arm.position.set(0, 0.62, 0);
  const gem = new Geo(10);
  gem.color(dk(0x6aff9a, 0.2), 0x9affc0).prismoid(0.12, 0.12, 0, 0, 0.1, 0, 0.5, 0.2);
  const glow = o.glowPart(gem);
  const tilt = o.channel(0, 1 / 0.45, (v) => { arm.rotation.x = lerp(-0.62, 0.62, easeInOut(v)); setGlow(glow, v); });
  o._apply = (key, value, instant) => { if (key === 'on') o.drive(tilt, value ? 1 : 0, instant); };
  o.prompt = def.locked ? null : 'Hebel umlegen';
  /** optional `target`: id of an object that is switched together with the lever */
  o.onInteract = () => {
    const on = !o.state.on;
    o.setState({ on });
    o.sfx('lever');
    const target = def.target ? ctx.objects[def.target] : null;
    if (target) target.setState({ [ACTIVE_KEY[target.type] ?? 'on']: on });
  };
  if (def.on) o.setState({ on: true }, INSTANT);
  return o;
}

/** State key that means "activated" per object type. */
const ACTIVE_KEY = { beacon: 'lit', brazier: 'lit', campfire: 'lit', lever: 'on', shrine: 'active', lorestone: 'read',
  gate: 'open', door: 'open', chest: 'open', bridge: 'down', barricade: 'broken', pickup: 'taken' };

function shrineModel(P, look) {
  const st = P.m('stone'), rk = P.m('rock');
  const stone = mixColor(look.stone, 0xb0aa9c, 0.4);
  st.color(dk(stone, 0.58), stone);
  st.box(1.3, 1.6, 1.1, 0, -1.3, 0);
  st.prismoid(1.0, 0.85, 0.85, 0.72, 0.9, 0, 0.3, 0);
  // niche: back wall, two cheeks, a gabled stone roof
  st.box(0.85, 0.95, 0.14, 0, 1.2, -0.29);
  st.box(0.14, 0.95, 0.72, -0.36, 1.2, 0); st.box(0.14, 0.95, 0.72, 0.36, 1.2, 0);
  for (const side of [-1, 1]) {
    st.at(0, 2.62, 0, 0, 0, side * 0.72);
    st.color(dk(stone, 0.45), mixColor(stone, 0xd0c8b8, 0.2)).box(0.82, 0.13, 0.95, side * -0.41, -0.13, 0, BELOW);
    st.end();
  }
  st.color(dk(stone, 0.5), stone).tri([-0.43, 2.15, 0.36], [0.43, 2.15, 0.36], [0, 2.56, 0.36]);
  P.m('glow').color(0x040404).box(0.6, 0.93, 0.02, 0, 1.2, -0.2);
  // carved bowl in the niche
  rk.uvS = 0.6;
  rk.color(dk(look.rock, 0.5), mixColor(look.rock, 0xb8b0a0, 0.4)).lathe([[0.07, 1.2], [0.09, 1.38], [0.2, 1.46], [0.24, 1.56], [0.18, 1.56], [0.08, 1.48]], 8);
  st.cap(0, look.cap, { min: 0.6, max: 0.95, strength: look.capK, noise: 0.9, seed: 12 });
  P.circle(0, 0, 0.75, 2.6);
}

function shrine(ctx, def) {
  const o = new InteractiveObject(ctx, def, { active: false });
  o.model('shrine', (P) => shrineModel(P, ctx.look));
  const g = new Geo(13);
  g.color(dk(C.gold, 0.2), 0xffe6a0).lathe([[0.1, 1.56], [0.13, 1.66], [0.08, 1.82], [0.02, 1.96], [0, 2.0]], 6);
  const rr = makeRng(hash(o.id));
  g.at(0, 0, 0.41, 0);
  for (let k = 0; k < 3; k++) rune(g, rr, -0.26 + k * 0.26, 0.62, 0, 0.2, dk(C.gold, 0.1));
  g.end();
  const glow = o.glowPart(g);
  const f = fireOf(o, 0, 1.55, 0.02, 0.34, 0.6, { color: [1.0, 0.78, 0.4], lightColor: 0xffd890, intensity: 22, dist: 12, glow: 7, glowAmp: 0.35 });
  const active = o.channel(0, 1 / 1.2, (v) => { f.set(easeOutCubic(v)); setGlow(glow, v); });
  o._apply = (key, value, instant) => {
    if (key !== 'active') return;
    o.drive(active, value ? 1 : 0, instant);
    if (value && !instant) o.fx('heal', 0, 1.4, 0.3, DUST);
  };
  if (def.active) o.setState({ active: true }, INSTANT);
  return o;
}

function lorestone(ctx, def) {
  const o = new InteractiveObject(ctx, def, { read: false });
  const seed = hash(o.id), variant = seed % 3;
  const tilt = [0.05, -0.07, 0.03][variant];
  /** carve the same strokes twice: dark grooves in the stone, glowing fill on top */
  const carve = (g, color, z) => {
    const rr = makeRng(seed);
    for (let row = 0; row < 3; row++) {
      const y = 1.12 - row * 0.32, n = 3 + (row % 2);
      for (let k = 0; k < n; k++) rune(g, rr, (k - (n - 1) / 2) * 0.23, y, z, 0.2, color);
    }
    for (let k = 0; k < 16; k++) {           // ring around the old flame sign in the arch
      const a0 = (k / 16) * TAU, a1 = ((k + 0.72) / 16) * TAU;
      g.beam([Math.cos(a0) * 0.2, 1.62 + Math.sin(a0) * 0.2, z], [Math.cos(a1) * 0.2, 1.62 + Math.sin(a1) * 0.2, z], 0.035, 0.01);
    }
    g.beam([0, 1.52, z], [0, 1.75, z], 0.05, 0.01);
  };
  o.model(`lorestone:${seed}`, (P) => {
    const st = P.m('rock'), look = ctx.look;
    const stone = mixColor(look.rock, 0xb8b2a4, 0.5), edge = mixColor(stone, 0xffffff, 0.12);
    st.uvS = 0.4;
    st.color(dk(stone, 0.3), dk(stone, 0.12));
    st.prismoid(1.75, 0.95, 1.6, 0.8, 0.5, 0, -0.32, 0);           // plinth
    st.at(0, 0, 0, 0, -0.06, tilt);
    st.color(dk(stone, 0.25), stone).prismoid(1.12, 0.36, 1.04, 0.32, 1.42, 0, 0.1, 0);
    st.color(stone).at(0, 1.5, 0, 0, Math.PI / 2).cyl(0.52, 0.52, 0.32, 14, { y: -0.16, base: true }).end();
    st.color(dk(stone, 0.2), edge);          // raised rim: two posts and an arch
    for (const sx of [-1, 1]) st.prismoid(0.13, 0.46, 0.12, 0.42, 1.36, sx * 0.56, 0.14, 0);
    st.color(edge);
    for (let k = 0; k < 9; k++) {
      const a0 = (k / 9) * Math.PI, a1 = ((k + 1) / 9) * Math.PI;
      st.beam([Math.cos(a0) * 0.56, 1.5 + Math.sin(a0) * 0.56, 0], [Math.cos(a1) * 0.56, 1.5 + Math.sin(a1) * 0.56, 0], 0.12, 0.42);
    }
    carve(st, dk(stone, 0.7), 0.185);
    st.end();
    st.cap(0, look.cap, { min: 0.5, max: 0.92, strength: look.capK, noise: 0.9, seed: 14 + variant });
    P.rect(1.5, 0.7, 0, 0, 2.1);
  });
  const g = new Geo(15);
  g.at(0, 0, 0, 0, -0.06, tilt);
  carve(g, dk(C.rune, 0.1), 0.195);
  g.end();
  const glow = o.glowPart(g);
  const fire = ctx.fire;
  const halo = fire.add({ kind: 'glow', x: o.wx(0, 0.3), y: o.y + 1.2 * o.scale, z: o.wz(0, 0.3), w: 3.4 * o.scale, color: C.rune, amp: 0 });
  const light = fire.addLight({ x: o.wx(0, 0.8), y: o.y + 1.5, z: o.wz(0, 0.8), color: C.rune, intensity: 14, dist: 9, flicker: 0.05, on: 0 });
  const read = o.channel(0, 1 / 1.4, (v) => { setGlow(glow, 0.12 + 0.88 * v); fire.setAmp(halo, 0.3 * v); light.on = v; });
  /** German inscription (a string or class variants) */
  const inscription = () => resolveText(def.text ?? '', G.profile?.classId, HERO_NAMES[G.profile?.classId]);
  Object.defineProperty(o, 'text', { get: inscription });
  o._apply = (key, value, instant) => {
    if (key !== 'read') return;
    o.drive(read, value ? 1 : 0, instant);
    if (o.onInteract === recite) o.prompt = value ? 'Erneut lesen' : 'Inschrift lesen';
    if (value && !instant) o.fx('magic_rune', 0, 1.5, 0.4, DUST);
  };
  const recite = () => {
    if (!o.state.read) o.sfx('spell_rune', 0.7);
    o.setState({ read: true });
    const text = inscription();
    if (!text) return;
    if (G.ui?.bark) G.ui.bark({ who: 'narrator', text, dur: Math.max(4, text.length * 0.07) });
    else G.ui?.toast?.(text, { dur: 6 });
  };
  o.prompt = 'Inschrift lesen';
  o.onInteract = recite;
  if (def.read) o.setState({ read: true }, INSTANT);
  return o;
}

// ---------------------------------------------------------------------------------------------
// Barricade, cart
// ---------------------------------------------------------------------------------------------

/** Spoked wooden wheel in the local XY plane, centred on the origin. */
function spokedWheel(g, r) {
  g.color(C.timberDark, C.timber);
  for (let k = 0; k < 10; k++) {
    const a0 = (k / 10) * TAU, a1 = ((k + 1) / 10) * TAU;
    g.beam([Math.cos(a0) * r, Math.sin(a0) * r, 0], [Math.cos(a1) * r, Math.sin(a1) * r, 0], 0.1, 0.08);
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI;
    g.beam([Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97, 0], [-Math.cos(a) * r * 0.97, -Math.sin(a) * r * 0.97, 0], 0.06);
  }
  g.at(0, 0, 0, 0, Math.PI / 2); g.cyl(0.12, 0.12, 0.16, 6, { y: -0.08, base: true }); g.end();
}

function barricade(ctx, def) {
  const o = new InteractiveObject(ctx, def, { broken: false });
  const w = Math.max(3, def.width ?? 6), rng = makeRng(hash(o.id));
  const g = new Geo(17);
  g.uvS = 0.5;
  g.vary(0.12);
  // two trestle beams bristling with sharpened stakes, boards nailed across, a wheel and crates thrown in
  for (const [z, y] of [[0.25, 1.0], [-0.35, 0.75]]) {
    g.color(C.timberDark, C.timber).beam([-w / 2, y + rng.range(-0.1, 0.1), z], [w / 2, y + rng.range(-0.1, 0.1), z], 0.22);
    const n = Math.round(w / 0.55);
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + (k + 0.5) * (w / n), dir = k % 2 ? 1 : -1, lean = rng.range(0.5, 0.8);
      const a = [x, -0.25, z - dir * 0.75], b = [x + rng.range(-0.15, 0.15), y + lean, z + dir * rng.range(0.7, 1.0)];
      g.color(0x2a2019, C.plankOld).beam(a, b, 0.11);
      g.color(C.plankOld, C.plankLight).beam(b, [b[0], b[1] + 0.26, b[2] + dir * 0.2], 0.1, 0.03);        // pale sharpened tip
    }
  }
  for (let k = 0; k < 4; k++) {
    const x0 = rng.range(-w / 2, 0), y = rng.range(0.3, 1.3);
    g.color(dk(C.plankOld, 0.4), C.plankOld).beam([x0, y, 0.42], [x0 + rng.range(1.6, 2.6), y + rng.range(-0.35, 0.35), 0.4], 0.2, 0.05);
  }
  g.color(dk(C.plank, 0.4), C.plank).box(0.8, 0.8, 0.8, -w * 0.28, -0.05, -0.9, BELOW);
  g.at(w * 0.25, 0.55, -0.85, 0.3, 0.35);
  spokedWheel(g, 0.55);
  g.end();
  g.groundShade(0, 0, 0.8, 0.35);
  const intact = o.part(g, 'wood');
  const d = new Geo(18);
  d.uvS = 0.5;
  d.vary(0.14);
  for (let k = 0; k < 22; k++) {
    const x = rng.range(-w / 2 - 0.8, w / 2 + 0.8), z = rng.range(-1.8, 1.8), a = rng() * TAU, l = rng.range(0.5, 1.6);
    d.color(dk(C.plankOld, 0.5), C.plankOld).beam([x, 0.05 + rng() * 0.12, z], [x + Math.cos(a) * l, 0.06 + rng() * 0.3, z + Math.sin(a) * l], rng.range(0.08, 0.18), 0.06);
  }
  const debris = o.part(d, 'wood', false);
  const collapse = o.channel(0, 1 / 0.45, (v) => {
    intact.visible = v < 0.98;
    intact.scale.y = 1 - 0.92 * easeOutCubic(v);
    intact.rotation.x = v * 0.25;
    debris.visible = v > 0.05;
    debris.scale.y = 0.2 + 0.8 * v;
  });
  const wall = { x1: -w / 2 + 0.3, z1: 0, x2: w / 2 - 0.3, z2: 0, thick: 1.5, h: 1.9 };
  o._apply = (key, value, instant) => {
    if (key !== 'broken') return;
    o.drive(collapse, value ? 1 : 0, instant);
    if (value) o.unblock('wall'); else o.block('wall', wall);
    if (instant || !value) return;
    o.sfx('hit_stone');
    for (const x of [-w * 0.3, 0, w * 0.3]) { o.fx('dust', x, 0.6, 0, BREAK_DUST); o.fx('rock_debris', x, 0.8, 0, DUST); }
  };
  o.block('wall', wall);
  if (def.broken) o.setState({ broken: true }, INSTANT);
  return o;
}
const BREAK_DUST = Object.freeze({ count: 22, scale: 2 });

function cart(ctx, def) {
  const o = new InteractiveObject(ctx, def, {});
  const variant = ((def.variant ?? 0) % 3 + 3) % 3;
  const g = new Geo(23), load = new Geo(24);
  g.uvS = 0.5;
  g.vary(0.1);
  const tilt = variant === 2 ? 0.16 : 0;      // variant 2 has lost a wheel and sags
  g.at(0, variant === 2 ? -0.12 : 0, 0, 0, 0, tilt);
  load.at(0, variant === 2 ? -0.12 : 0, 0, 0, 0, tilt);
  g.color(dk(C.plankOld, 0.5), dk(C.plank, 0.1));
  g.box(1.5, 0.1, 2.7, 0, 0.78, 0, BELOW);
  for (const s of [-1, 1]) {
    g.box(0.07, 0.5, 2.7, s * 0.74, 0.88, 0);
    g.color(C.timberDark, C.timber);
    for (const z of [-1.2, -0.4, 0.4, 1.2]) g.box(0.09, 0.66, 0.09, s * 0.8, 0.8, z);
    g.beam([s * 0.55, 0.74, 1.3], [s * 0.42, 0.3, 3.3], 0.09);          // shafts resting on the ground
    g.color(dk(C.plankOld, 0.5), dk(C.plank, 0.1));
  }
  g.box(1.5, 0.5, 0.07, 0, 0.88, -1.33);
  g.color(C.timberDark, C.timber);
  g.at(0, 0.62, -0.2, 0, 0, Math.PI / 2); g.cyl(0.07, 0.07, 2.1, 6, { y: -1.05, base: true }); g.end();        // axle
  for (const s of [-1, 1]) {
    if (variant === 2 && s > 0) continue;
    g.at(s * 0.98, 0.62, -0.2, Math.PI / 2);
    spokedWheel(g, 0.6);
    g.end();
  }
  if (variant === 2) {                        // the lost wheel lies beside the cart
    g.at(1.9, 0.14, 0.6, 0.4, Math.PI / 2 - 0.12);
    spokedWheel(g, 0.6);
    g.end();
  }
  g.end();
  if (variant === 1) {                        // canvas cover on hoops
    load.color(dk(C.canvas, 0.4), C.canvas);
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI, a1 = ((k + 1) / 6) * Math.PI;
      load.quad([Math.cos(a0) * 0.8, 1.35 + Math.sin(a0) * 0.95, -1.3], [Math.cos(a0) * 0.8, 1.35 + Math.sin(a0) * 0.95, 1.3],
        [Math.cos(a1) * 0.8, 1.35 + Math.sin(a1) * 0.95, 1.3], [Math.cos(a1) * 0.8, 1.35 + Math.sin(a1) * 0.95, -1.3]);
    }
  } else {
    load.uvS = 0.4;
    load.color(C.thatchDark, C.thatch).blob(0.72, 0.6, 1.25, 1, { y: 1.15, amp: 0.25, floor: -0.25 });
  }
  load.end();
  const body = o.part(g, 'wood');
  o.part(load, variant === 1 ? 'cloth' : 'thatch');
  body.castShadow = true;
  const place = () => {
    o._cos = Math.cos(o.yaw); o._sin = Math.sin(o.yaw);
    o.block('body', { x1: 0, z1: -0.9, x2: 0, z2: 0.9, thick: 1.8, h: 1.8 });
  };
  // setState({at:[x,z]|poi, rot?}) rolls the cart to a new place
  const from = { x: o.x, z: o.z, yaw: o.yaw }, to = { x: o.x, z: o.z, yaw: o.yaw };
  const roll = o.channel(1, 1, (v) => {
    const k = easeInOut(v);
    o.x = lerp(from.x, to.x, k); o.z = lerp(from.z, to.z, k); o.yaw = lerp(from.yaw, to.yaw, k);
    o.y = ctx.ground(o.x, o.z);
    o.group.position.set(o.x, o.y, o.z);
    o.group.rotation.y = o.yaw;
    if (v === 1) place();
  });
  o._apply = (key, value, instant) => {
    if (key !== 'at' && key !== 'rot') return;
    from.x = o.x; from.z = o.z; from.yaw = o.yaw;
    if (key === 'at') { const p = ctx.level.pos(value); to.x = p.x; to.z = p.z; } else to.yaw = value;
    roll.speed = 1.6 / Math.max(1.6, Math.hypot(to.x - from.x, to.z - from.z));
    roll.v = 0;
    o.unblock('body');
    o.drive(roll, 1, instant);
  };
  return o;
}

// ---------------------------------------------------------------------------------------------
// Pickups
// ---------------------------------------------------------------------------------------------

/** kind → {name (German), color of the halo, build(g, rng)} — models are about 0.4 m, centred on the origin. */
const PICKUPS = {
  harz: { name: 'Harz', color: 0xffb030, build(g) {
    g.glow = 0.75;
    g.color(0xb86a10, 0xffc850).lathe([[0, -0.2], [0.13, -0.14], [0.17, -0.02], [0.12, 0.12], [0.04, 0.24], [0, 0.3]], 8);
  } },
  glutmoos: { name: 'Glutmoos', color: 0xff7a30, build(g, rng) {
    g.glow = 0.1;
    for (let k = 0; k < 4; k++) g.color(0x1e2a14, 0x4a5a26).blob(0.13, 0.1, 0.13, 0, { x: rng.range(-0.1, 0.1), y: rng.range(-0.1, 0), z: rng.range(-0.1, 0.1), amp: 0.4, seed: k });
    g.glow = 1;
    for (let k = 0; k < 9; k++) { const a = rng() * TAU, d = rng() * 0.16; g.color(0xff5a18, 0xffb050).cyl(0.025, 0, rng.range(0.1, 0.22), 4, { x: Math.cos(a) * d, y: 0, z: Math.sin(a) * d, cap: false }); }
  } },
  runenstein: { name: 'Runenstein', color: 0x6ac8ff, build(g, rng) {
    g.glow = 0;
    g.color(0x3a3c42, 0x7a7e86).blob(0.2, 0.26, 0.08, 1, { amp: 0.18, flat: true });
    g.glow = 1;
    for (const z of [0.075, -0.075]) rune(g, rng, 0, -0.13, z, 0.26, C.rune);
  } },
  mondblüte: { name: 'Mondblüte', color: 0xbfe0ff, build(g) {
    g.glow = 0.15;
    g.color(0x2a4a30, 0x4a7a50).cyl(0.015, 0.012, 0.3, 4, { y: -0.3 });
    g.glow = 0.85;
    for (let k = 0; k < 7; k++) {
      g.at(0, 0, 0, (k / 7) * TAU, -0.95);
      g.color(0x9ab8e8, 0xf0f8ff).strip(0.13, 0.26, { segs: 2, taper: 0.15, bend: 0.1 });
      g.end();
    }
    g.glow = 1;
    g.color(0xfff0b0).blob(0.05, 0.05, 0.05, 0, { y: 0.03, amp: 0 });
  } },
  'schlüssel': { name: 'Schlüssel', color: 0xffd070, build(g) {
    g.glow = 0.3;
    g.color(dk(C.brass, 0.4), C.gold);
    for (let k = 0; k < 10; k++) { const a0 = (k / 10) * TAU, a1 = ((k + 1) / 10) * TAU; g.beam([Math.cos(a0) * 0.09, 0.2 + Math.sin(a0) * 0.09, 0], [Math.cos(a1) * 0.09, 0.2 + Math.sin(a1) * 0.09, 0], 0.035); }
    g.box(0.04, 0.34, 0.04, 0, -0.23, 0, BELOW);
    g.box(0.11, 0.035, 0.035, 0.06, -0.21, 0, BELOW); g.box(0.08, 0.035, 0.035, 0.045, -0.13, 0, BELOW);
  } },
  vorrat: { name: 'Vorräte', color: 0xe8c890, build(g) {
    g.glow = 0.12;
    g.color(0x6a5638, 0xb8a078).lathe([[0, -0.22], [0.17, -0.18], [0.2, -0.02], [0.15, 0.12], [0.06, 0.18], [0.09, 0.26], [0, 0.25]], 8);
    g.color(0x4a3a24).cyl(0.07, 0.07, 0.03, 6, { y: 0.16, cap: false });
  } },
  erzbrocken: { name: 'Erzbrocken', color: 0xffa060, build(g, rng) {
    g.glow = 0;
    g.color(0x24242a, 0x565860).blob(0.2, 0.16, 0.18, 1, { amp: 0.4, flat: true, seed: 3 });
    g.glow = 0.9;
    for (let k = 0; k < 5; k++) { const a = rng() * TAU, b = rng.range(-0.5, 0.9); g.at(Math.cos(a) * 0.14, b * 0.12, Math.sin(a) * 0.14, rng() * TAU, rng() * 3); g.color(0xc86a20, 0xffc070).prismoid(0.07, 0.07, 0, 0, 0.09, 0, 0, 0, BELOW); g.end(); }
  } },
  schriftrolle: { name: 'Schriftrolle', color: 0xf0e0b0, build(g) {
    g.glow = 0.2;
    g.at(0, 0, 0, 0, 0, Math.PI / 2 - 0.3);
    g.color(0xa89868, 0xe8dcb4).cyl(0.07, 0.07, 0.42, 8, { y: -0.21, base: true });
    g.color(dk(C.red, 0.2), C.red).cyl(0.075, 0.075, 0.07, 8, { y: -0.035, cap: false });
    g.color(C.timberDark, C.timber).cyl(0.03, 0.03, 0.54, 6, { y: -0.27, base: true });
    g.end();
  } },
  frostkern: { name: 'Frostkern', color: 0x8fd8ff, build(g) {
    g.glow = 0.9;
    g.color(0x6fb0e0, 0xeaf8ff).cyl(0.16, 0, 0.26, 6, { cap: false });
    g.at(0, 0, 0, 0, Math.PI); g.color(0x4f8fc8, 0xbfe6ff).cyl(0.16, 0, 0.22, 6, { cap: false }); g.end();
    for (let k = 0; k < 3; k++) { g.at(0, 0, 0, (k / 3) * TAU, 1.2); g.color(0x9fd0f0, 0xffffff).cyl(0.045, 0, 0.26, 4, { cap: false }); g.end(); }
  } },
  sternsplitter: { name: 'Sternsplitter', color: 0xfff0b0, build(g, rng) {
    g.glow = 1;
    for (let k = 0; k < 7; k++) {
      g.at(0, 0, 0, rng() * TAU, k === 0 ? 0 : rng.range(0.3, 2.8));
      const l = k === 0 ? 0.36 : rng.range(0.14, 0.26);
      g.color(0xffe090, 0xffffff).cyl(0.045, 0, l, 4, { cap: false });
      g.end();
    }
    g.color(0xfff4c8).blob(0.07, 0.07, 0.07, 0, { amp: 0 });
  } },
};

const PICKUP_OPTS = Object.freeze({ count: 16, scale: 0.9 });

/**
 * Collectible that floats, turns and glows; taken when the player comes close (or via setState({taken:true})).
 * @param {object} ctx prop context @param {object} def {type:'pickup', kind, at, id?} @param {boolean} [runtime] spawned during play
 */
export function createPickupObject(ctx, def, runtime = false) {
  const kind = PICKUPS[def.kind] ? def.kind : PICKUP_KINDS[0];
  const spec = PICKUPS[kind];
  const o = new InteractiveObject(ctx, def, { taken: false });
  o.kind = kind;
  /** German display name of the item */
  o.name = spec.name;
  /** mirrors state.taken */
  o.taken = false;
  /** optional callback when the pickup has been collected by the player */
  o.onTaken = null;
  o.interactRadius = def.r ?? 1.5;
  let data = ctx.models.get(`pickup:${kind}`);
  if (!data) {
    const g = new Geo(hash(kind));
    spec.build(g, makeRng(hash(kind)));
    data = g.data();
    ctx.models.set(`pickup:${kind}`, data);
  }
  const mesh = ctx.mesh(data, 'item', false);
  mesh.scale.setScalar(1.45);
  o.group.add(mesh);
  o.group.rotation.y = 0;
  const fire = ctx.fire, base = 0.95, phase = (o.x * 1.7 + o.z * 2.3) % TAU;
  const halo = fire.add({ kind: 'glow', x: o.x, y: o.y + base, z: o.z, w: 1.9, color: spec.color, amp: 0.55 });
  const beam = fire.add({ kind: 'pillar', x: o.x, y: o.y + 0.05, z: o.z, w: 0.7, h: 4.5, color: spec.color, amp: 0.3 });
  const light = fire.addLight({ x: o.x, y: o.y + base, z: o.z, color: spec.color, intensity: 7, dist: 6, flicker: 0.05, priority: 0.7 });
  let t = 0, gone = false;
  const updater = {
    update(dt) {
      t += dt;
      const y = base + Math.sin(t * 2.1 + phase) * 0.11;
      mesh.position.y = y;
      mesh.rotation.y = t * 1.3 + phase;
      fire.setPos(halo, o.x, o.y + y, o.z);
      if (o.state.taken) return;
      const p = G.player?.pos;
      if (p && (p.x - o.x) ** 2 + (p.z - o.z) ** 2 < o.interactRadius * o.interactRadius && Math.abs((p.y ?? o.y) - o.y) < 3) {
        o.setState({ taken: true });
        o.onTaken?.(o);
      }
    },
  };
  ctx.updaters.push(updater);
  const remove = () => {
    if (gone) return;
    gone = true;
    fire.remove(halo); fire.remove(beam); fire.removeLight(light);
    const k = ctx.updaters.indexOf(updater);
    if (k >= 0) ctx.updaters.splice(k, 1);
    o.group.removeFromParent();
    if (runtime && ctx.objects[o.id] === o) delete ctx.objects[o.id];
  };
  const vanish = o.channel(1, 1 / 0.28, (v) => {
    mesh.scale.setScalar(1.45 * (v > 0.5 ? 1 + (1 - v) * 0.8 : v * 2.8));
    fire.setAmp(halo, 0.55 * v); fire.setAmp(beam, 0.3 * v); light.on = v;
    if (v === 0) remove();
  });
  o._apply = (key, value, instant) => {
    if (key !== 'taken' || !value) return;
    o.taken = true;
    o.drive(vanish, 0, instant);
    if (instant) return;
    o.fx('pickup', 0, base, 0, PICKUP_OPTS);
    o.sfx('pickup');
  };
  o.dispose = () => { remove(); InteractiveObject.prototype.dispose.call(o); };
  if (def.taken) o.setState({ taken: true }, INSTANT);
  return o;
}

/** type → factory (ctx, def) → InteractiveObject */
export const OBJECTS = { beacon, gate, bridge, chest, lever, brazier, shrine, lorestone, barricade, campfire, cart, door,
  pickup: (ctx, def) => createPickupObject(ctx, def, false) };

/**
 * Create the interactive object of a prop definition.
 * @param {object} ctx prop context @param {object} def {type, id?, at, rot?, scale?, variant?, …}
 */
export function createObject(ctx, def) {
  const make = OBJECTS[def.type];
  return make ? make(ctx, def) : null;
}
