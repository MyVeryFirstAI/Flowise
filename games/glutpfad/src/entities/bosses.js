// Bosses: a data-driven pattern engine on top of the enemy AI.
//
// A boss is an Enemy whose attack list changes with its phase. BOSSES[id] holds the stats and, per phase (entered
// when the hit points fall to `hpBelow`), a weighted list of patterns. Patterns are attack definitions (see
// enemyTypes.js) built from the shared primitives in ATTACK_KINDS: the regular enemy kinds (melee strings, lunge,
// charge, dive, shot, volley, slam, summon, blink) plus the boss kinds registered here:
//   leap     jump onto the target: r, air (s), dash (max m), wave? (shock ring), zone? (pool left behind)
//   fan      projectiles spread over an arc: projectile, count, arc, waves?, gap?
//   spiral   rotating emitter: projectile, arms, shots, gap, turn (rad per shot)
//   barrage  warning circles that follow or surround the target and strike after `warn` s; the boss keeps fighting:
//            count, gap, r, warn, mode 'track'|'random'|'ring', spread, visual? (falling projectile), zone?
//   lines    line strikes from the boss: count, fan (rad, ≥ 2π = all around), length, width, waves?, waveGap?
//   zone     persistent pools: zone {type, r, dur, dps}, count, at 'target'|'self'|'around', spread
//   beam     sweeping beam(s): count, fan (rad between beams), sweep (rad), dur, length, width, tick
//   gust     push everything away (mode 'push': force) or drag it in (mode 'pull': force, dur)
//   reel     drag one victim in on a thread until the boss took `breakDamage` (share of its hp): dur, force
//   rings    shock rings that run outward and must be dodged through: count, gap, r1, speed, width
//   eclipse  arena-wide burst that spares whoever stands in Milo's light: r
//   expose   the boss is helpless and takes `mul` × damage for `dur` s (overheating, exhaustion)
// Every pattern telegraphs (wind-up clip, ground marker) and ends in a recovery window.
// Extra pattern fields understood by bosses: when 'air'|'ground', aim 'milo', first (s before the first use in a
// phase), gain (points for the boss's meter), low (s the boss stays in reach after a dive), then (follow-up).
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { TAU, clamp, clamp01, damp, distToSegment, smoothstep } from '../core/util.js';
import { factionsHostile } from '../combat/combat.js';
import { PROJECTILE_KINDS } from './projectiles.js';
import { Enemy, ATTACK_KINDS, BRAINS, aimAct, addTelegraph, addAoe, shoot, burstAt, burstGround, shakeNear, summonRing, flipSide,
  noteThreat } from './enemy.js';
import { difficultyOf } from './enemyTypes.js';

const MAX_PATCHES = 20;           // pools + shock rings drawn by one instanced mesh
const MAX_ZONES = 14, MAX_RINGS = 6, MAX_BEAMS = 4, MAX_STRIKES = 24;
const ZONE_TICK = 0.5, ZONE_ARM = 0.6, ZONE_FADE = 0.8;
const DEBUT_WEIGHT = 12;           // how much more likely a pattern is while the fight has not shown it yet
const PHASE_TIME = 1.9;
const ANNOUNCE_DELAY = 0.4, HINT_DELAY = 7;

/** Looks and rules of the persistent pools. dps is given per pattern (× attack per second). */
const ZONE_TYPES = {
  fire: { color: 0xff5a14, tele: 0xff7a2a, kind: 'fire', fx: 'fire', status: { id: 'burn', dur: 2, mul: 0.12 } },
  frost: { color: 0x8fd8ff, tele: 0x9fd4ff, kind: 'frost', fx: 'frost', status: { id: 'slow', dur: 1.5, power: 0.4 } },
  shadow: { color: 0x8a4dff, tele: 0x8a4dff, kind: 'shadow', fx: 'shadow', status: { id: 'weaken', dur: 2, power: 0.2 } },
  spore: { color: 0x9fd24a, tele: 0xa8d85a, kind: 'nature', fx: 'magic_nature', status: { id: 'slow', dur: 1.5, power: 0.3 } },
  dusk: { color: 0x6f7cff, tele: 0x7f8cff, kind: 'shadow', fx: 'shadow', status: null, lightSafe: true },
};

const PATCH_VERT = /* glsl */`
attribute vec3 aColor;
attribute vec4 aParams;
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vParams;
void main() {
  vUv = position.xz;
  vColor = aColor;
  vParams = aParams;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const PATCH_FRAG = /* glsl */`
uniform float uTime;
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vParams;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float d = length(vUv);
  if (d > 1.0) discard;
  float a;
  vec3 col;
  if (vParams.z > 0.5) {                                   // shock ring: a bright band at the rim
    float inner = vParams.w;
    float band = smoothstep(inner, mix(inner, 1.0, 0.6), d) * (1.0 - smoothstep(0.93, 1.0, d));
    a = band;
    col = vColor * (0.8 + 1.6 * band);
  } else {                                                 // pool: slow swirl, glowing rim
    float ang = d * 2.6 - uTime * 0.35 + vParams.y;
    vec2 p = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * vUv;
    float n = noise(p * 3.2 + vParams.y) * 0.65 + noise(p * 7.5 - uTime * 0.2) * 0.35;
    float rim = smoothstep(0.74, 0.96, d) * (1.0 - smoothstep(0.96, 1.0, d));
    float body = (1.0 - smoothstep(0.5, 1.0, d)) * (0.3 + 0.55 * n);
    a = clamp(body + rim * 0.9, 0.0, 1.0);
    col = vColor * (0.45 + 1.1 * n * n + 1.5 * rim);
  }
  gl_FragColor = vec4(col, a * vParams.x);
}`;
const BEAM_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BEAM_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
void main() {
  float x = abs(vUv.x * 2.0 - 1.0);
  float core = pow(1.0 - x, 7.0) * 1.6;
  float halo = pow(1.0 - x, 2.0) * 0.7;
  float flick = 0.82 + 0.18 * sin(vUv.y * 46.0 - uTime * 34.0);
  float ends = smoothstep(0.0, 0.02, vUv.y) * (1.0 - smoothstep(0.9, 1.0, vUv.y));
  gl_FragColor = vec4(uColor * halo * flick + vec3(core), uOpacity * ends);
}`;

const tmpV = new THREE.Vector3(), tmpD = new THREE.Vector3();
const tmpColor = new THREE.Color();
const fxOpts = { count: 8, scale: 1 };
const sayOpts = { who: '', name: '', text: '' };
const zoneHit = { amount: 0, kind: 'fire', dot: true, canBlock: false, raw: true, status: null };
const ringHit = { amount: 0, kind: 'phys', knockback: 5, stagger: 20, status: null, canBlock: false, dir: null, heavy: true, ranged: true };
const beamHit = { amount: 0, kind: 'shadow', knockback: 0, stagger: 5, status: null, canBlock: false, ranged: true };
const plainHit = { amount: 0, kind: 'phys', knockback: 0, stagger: 0, status: null, canBlock: false, ranged: true, dir: null };
const dirXZ = { x: 0, z: 0 };
const bound = { id: 'root', dur: 4 };
const strikeOpts = { x: 0, z: 0, r: 2, damage: 0, kind: 'phys', faction: 'enemy', source: null, delay: 1, telegraph: true, knockback: 3,
  stagger: 16, status: null, shape: 'circle', color: undefined, heavy: false };
const flatShot = { kind: 'shadow', from: tmpV, dir: tmpD, target: null, speed: 9, gravity: 0, damage: 0, dmgKind: undefined, faction: 'enemy',
  source: null, status: null, stagger: 5, knockback: 1, life: 2, scale: 1 };
const dropShot = { kind: 'bolt', from: tmpV, dir: tmpD, speed: 30, gravity: 0, damage: 0, faction: 'enemy', visual: true, life: 2, scale: 1.4 };

const groundY = (x, z) => G.level?.heightAt?.(x, z) ?? 0;

// ───────────────────────────────────────────── hazards ─────────────────────────────────────────────

const liveHazards = new Set();

/**
 * The pool of a boss that covers a point, if any (Milo steps out of it).
 * @param {number} x @param {number} z @param {number} [pad=0] extra margin in metres
 * @returns {{x:number, z:number, r:number}|null}
 */
export function hazardAt(x, z, pad = 0) {
  for (const h of liveHazards) {
    const zones = h.zones;
    for (let i = 0; i < zones.length; i++) {
      const zn = zones[i];
      if (!zn.active || zn.left < ZONE_FADE) continue;
      const dx = x - zn.x, dz = z - zn.z, r = zn.r + pad;
      if (dx * dx + dz * dz < r * r) return zn;
    }
  }
  return null;
}

const beamHint = { d: 0, nx: 0, nz: 0 };

/**
 * The nearest live beam that covers a point.
 * @param {number} x @param {number} z @param {number} [pad=0] extra margin in metres
 * @returns {{d:number, nx:number, nz:number}|null} distance to the beam's axis and the unit direction away from it (shared object)
 */
export function beamAt(x, z, pad = 0) {
  let best = null;
  for (const h of liveHazards) {
    for (let i = 0; i < h.beams.length; i++) {
      const b = h.beams[i];
      if (!b?.on || !b.harmful) continue;
      const { position, rotation, scale } = b.mesh, fx = Math.sin(rotation.y), fz = Math.cos(rotation.y);
      const dx = x - position.x, dz = z - position.z, along = dx * fx + dz * fz;
      if (along < 0 || along > scale.z + pad) continue;
      const side = dx * fz - dz * fx, d = Math.abs(side);
      if (d > scale.x * 0.5 + pad || (best && d >= best.d)) continue;
      const sgn = side >= 0 ? 1 : -1;
      best = beamHint;
      best.d = d; best.nx = fz * sgn; best.nz = -fx * sgn;
    }
  }
  return best;
}

/** Seconds until the next shock ring sweeps over a point (Infinity when none is on its way). */
export function ringEta(x, z) {
  let eta = Infinity;
  for (const h of liveHazards) {
    for (let i = 0; i < h.rings.length; i++) {
      const rg = h.rings[i];
      const gap = rg.active ? Math.hypot(x - rg.x, z - rg.z) - rg.r : -1;
      if (gap >= 0 && rg.r + gap < rg.r1) eta = Math.min(eta, gap / rg.speed);
    }
  }
  return eta;
}

/** Everything a boss leaves in its arena: pools, shock rings, beams and delayed strikes. One instance per boss. */
class Hazards {
  /** @param {object} owner the boss */
  constructor(owner) {
    this.owner = owner;
    this.zones = []; this.rings = []; this.beams = []; this.strikes = [];
    this.mesh = null; this.colors = null; this.params = null; this.time = 0;
    liveHazards.add(this);
  }

  _scene() { return G.scene ?? this.owner?.group.parent ?? null; }

  _ensureMesh() {
    if (this.mesh) return;
    const scene = this._scene();
    if (!scene) return;
    const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.colors = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PATCHES * 3), 3);
    this.params = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PATCHES * 4), 4);
    this.colors.setUsage(THREE.DynamicDrawUsage); this.params.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aColor', this.colors);
    geo.setAttribute('aParams', this.params);
    const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: PATCH_VERT, fragmentShader: PATCH_FRAG,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_PATCHES);
    mesh.name = 'boss-hazards';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.renderOrder = 2; mesh.count = 0; mesh.visible = false;
    scene.add(mesh);
    this.mesh = mesh;
  }

  /**
   * Leave a pool on the ground.
   * @param {number} x @param {number} z
   * @param {{type:string, r?:number, dur?:number, dps?:number}} spec dps × the boss's attack per second
   */
  addZone(x, z, spec) {
    const zones = this.zones;
    let zn = null;
    for (let i = 0; i < zones.length; i++) if (!zones[i].active) { zn = zones[i]; break; }
    if (!zn) {
      if (zones.length < MAX_ZONES) { zn = { active: false, seed: Math.random() * 40 }; zones.push(zn); }
      else { zn = zones[0]; for (let i = 1; i < zones.length; i++) if (zones[i].left < zn.left) zn = zones[i]; }
    }
    const look = ZONE_TYPES[spec.type] ?? ZONE_TYPES.shadow, o = this.owner;
    zn.active = true; zn.x = x; zn.z = z; zn.y = groundY(x, z) + 0.07; zn.r = spec.r ?? 2.5;
    zn.look = look; zn.age = 0; zn.left = spec.dur ?? 8; zn.tick = ZONE_ARM;
    zn.dps = o.stats.atk * (spec.dps ?? 0.4);
    zn.status = o.statusSpec(look.status);
    this._ensureMesh();
  }

  /**
   * Send a shock ring outward. It hits whoever it passes; a dodge through it is safe.
   * @param {number} x @param {number} z
   * @param {{r0?:number, r1?:number, speed?:number, width?:number, damage?:number, dmgKind?:string, knockback?:number,
   *   stagger?:number, status?:object, color?:number}} spec damage × attack
   */
  addRing(x, z, spec) {
    const rings = this.rings;
    let rg = null;
    for (let i = 0; i < rings.length; i++) if (!rings[i].active) { rg = rings[i]; break; }
    if (!rg) {
      if (rings.length >= MAX_RINGS) return;
      rg = { active: false, hits: [] }; rings.push(rg);
    }
    const o = this.owner;
    rg.active = true; rg.x = x; rg.z = z; rg.y = groundY(x, z) + 0.09;
    rg.r = spec.r0 ?? 1; rg.r1 = spec.r1 ?? 12; rg.speed = spec.speed ?? 8; rg.width = spec.width ?? 1.3;
    rg.damage = o.stats.atk * (spec.damage ?? 1); rg.kind = spec.dmgKind ?? 'phys';
    rg.knockback = spec.knockback ?? 5; rg.stagger = spec.stagger ?? 20; rg.status = o.statusSpec(spec.status);
    rg.color = spec.color ?? 0xffc890;
    rg.hits.length = 0;
    this._ensureMesh();
  }

  /** Beam visual `i` (created on demand, at most MAX_BEAMS). The pattern moves it with setBeam. */
  _beam(i) {
    let b = this.beams[i];
    if (b || i >= MAX_BEAMS) return b ?? null;
    const scene = this._scene();
    if (!scene) return null;
    // Two crossed quads along +Z: x (and y) across the beam, z along it.
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      -0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1,
      0, -0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]);
    const mat = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color() }, uOpacity: { value: 0 }, uTime: { value: 0 } },
      vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'boss-beam'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 3;
    mesh.rotation.order = 'YXZ';
    scene.add(mesh);
    b = this.beams[i] = { mesh, on: false, harmful: true, alpha: 0 };
    return b;
  }

  /** Place beam `i` from (x, y, z) along `yaw`, tilted down by `pitch`; `harmful` false = a mere thread. */
  setBeam(i, x, y, z, yaw, length, width, color, pitch = 0, harmful = true) {
    const b = this._beam(i);
    if (!b) return;
    b.on = true; b.harmful = harmful;
    b.mesh.visible = true;
    b.mesh.position.set(x, y, z);
    b.mesh.rotation.set(pitch, yaw, 0);
    b.mesh.scale.set(width, width, length);
    b.mesh.material.uniforms.uColor.value.set(color);
  }

  /** Switch all beams off (they fade within a few frames). */
  beamsOff() { for (let i = 0; i < this.beams.length; i++) if (this.beams[i]) this.beams[i].on = false; }

  /**
   * Queue one strike of a barrage: after `delay` s a warning circle appears, `def.warn` s later it hits.
   * @param {number} delay @param {object} def barrage pattern @param {object|null} target @param {number} index
   */
  strike(delay, def, target, index) {
    const list = this.strikes;
    let s = null;
    for (let i = 0; i < list.length; i++) if (!list[i].active) { s = list[i]; break; }
    if (!s) {
      if (list.length >= MAX_STRIKES) return;
      s = { active: false }; list.push(s);
    }
    s.active = true; s.t = delay; s.def = def; s.target = target; s.index = index; s.placed = false;
  }

  _placeStrike(s) {
    const def = s.def, o = this.owner, t = s.target?.alive ? s.target : null;
    const mode = def.mode ?? 'track', spread = def.spread ?? 5;
    let x = t ? t.pos.x : o.pos.x, z = t ? t.pos.z : o.pos.z;
    if (mode === 'ring') {
      const ang = (s.index / Math.max(1, def.count ?? 1)) * TAU + o.yaw;
      x = o.pos.x + Math.sin(ang) * spread; z = o.pos.z + Math.cos(ang) * spread;
    } else if (mode === 'random' && s.index > 0) {
      const ang = Math.random() * TAU, rad = Math.sqrt(Math.random()) * spread;
      x += Math.sin(ang) * rad; z += Math.cos(ang) * rad;
    } else if (t) { x += t.vel.x * 0.35; z += t.vel.z * 0.35; }
    const warn = def.warn ?? 1.1, sp = strikeOpts;
    sp.x = x; sp.z = z; sp.r = def.r ?? 2; sp.damage = o.stats.atk * (def.damage ?? 1); sp.kind = def.dmgKind ?? 'phys';
    sp.faction = o.faction; sp.source = o; sp.delay = warn; sp.knockback = def.knockback ?? 3; sp.stagger = def.stagger ?? 16;
    sp.status = o.statusSpec(def.status); sp.color = def.color; sp.heavy = !!def.heavy;
    G.combat?.aoe(sp);
    noteThreat('circle', x, z, sp.r, 0, 0, 0, 0, warn);
    if (def.visual && G.projectiles) {                      // something falls from the sky and lands with the hit
      const speed = 30, d = dropShot;
      tmpV.set(x, groundY(x, z) + speed * warn, z); tmpD.set(0, -1, 0);
      d.kind = def.visual; d.speed = speed; d.life = warn + 0.1;
      G.projectiles.spawn(d);
    }
    s.placed = true; s.t = warn; s.x = x; s.z = z;
  }

  _landStrike(s) {
    const def = s.def;
    s.active = false;
    burstGround(s.x, s.z, def.fx ?? 'dust', 10, (def.r ?? 2) * 0.5, def.r ?? 2, def.ringColor);
    if (def.hitSfx) this.owner.sfx(def.hitSfx);
    if (def.zone) this.addZone(s.x, s.z, def.zone);
    s.def = null; s.target = null;
  }

  /** Advance pools, rings, strikes and beams. */
  update(dt) {
    this.time += dt;
    const o = this.owner, actors = G.actors, combat = G.combat, milo = G.halfling;
    const light = milo && !milo.downed ? milo.lightRadius ?? 0 : 0;

    const strikes = this.strikes;
    for (let i = 0; i < strikes.length; i++) {
      const s = strikes[i];
      if (!s.active) continue;
      s.t -= dt;
      if (s.t > 0) continue;
      if (!o.alive) { s.active = false; continue; }
      if (s.placed) this._landStrike(s); else this._placeStrike(s);
    }

    const zones = this.zones;
    for (let i = 0; i < zones.length; i++) {
      const zn = zones[i];
      if (!zn.active) continue;
      zn.age += dt; zn.left -= dt;
      // Milo's light burns dusk pools away.
      if (zn.look.lightSafe && light > 0 && zn.left > ZONE_FADE && Math.hypot(zn.x - milo.pos.x, zn.z - milo.pos.z) < light) zn.left = ZONE_FADE;
      if (zn.left <= 0) { zn.active = false; continue; }
      zn.tick -= dt;
      if (zn.tick > 0 || zn.left < ZONE_FADE * 0.5 || !combat) continue;
      zn.tick = ZONE_TICK;
      for (let k = 0; k < actors.length; k++) {
        const t = actors[k];
        if (!t.alive || !factionsHostile(o.faction, t.faction)) continue;
        const dx = t.pos.x - zn.x, dz = t.pos.z - zn.z, r = zn.r + t.radius * 0.5;
        if (dx * dx + dz * dz > r * r) continue;
        zoneHit.amount = zn.dps * ZONE_TICK; zoneHit.kind = zn.look.kind; zoneHit.status = zn.status;
        combat.damage(o, t, zoneHit);
      }
    }

    const rings = this.rings;
    for (let i = 0; i < rings.length; i++) {
      const rg = rings[i];
      if (!rg.active) continue;
      const before = rg.r;
      rg.r += rg.speed * dt;
      if (rg.r >= rg.r1) { rg.active = false; continue; }
      if (!combat) continue;
      for (let k = 0; k < actors.length; k++) {
        const t = actors[k];
        if (!t.alive || !factionsHostile(o.faction, t.faction) || rg.hits.includes(t)) continue;
        const dx = t.pos.x - rg.x, dz = t.pos.z - rg.z, d = Math.hypot(dx, dz);
        if (d + t.radius < before - rg.width * 0.5 || d - t.radius > rg.r) continue;       // not reached yet / already behind it
        rg.hits.push(t);
        if (d + t.radius < before - rg.width) continue;
        dirXZ.x = dx; dirXZ.z = dz;
        ringHit.amount = rg.damage; ringHit.kind = rg.kind; ringHit.knockback = rg.knockback; ringHit.stagger = rg.stagger;
        ringHit.status = rg.status; ringHit.dir = d > 1e-3 ? dirXZ : null;
        combat.damage(o, t, ringHit);
      }
    }

    for (let i = 0; i < this.beams.length; i++) {
      const b = this.beams[i];
      if (!b) continue;
      b.alpha = damp(b.alpha, b.on ? 1 : 0, b.on ? 14 : 9, dt);
      const u = b.mesh.material.uniforms;
      u.uOpacity.value = b.alpha; u.uTime.value = this.time;
      if (!b.on && b.alpha < 0.02) { b.alpha = 0; b.mesh.visible = false; }
    }
    this._sync();
  }

  // Write the live pools and rings into the instanced mesh.
  _sync() {
    const mesh = this.mesh;
    if (!mesh) return;
    const m = mesh.instanceMatrix.array, col = this.colors.array, par = this.params.array;
    let n = 0;
    const put = (x, y, z, r, color, alpha, seed, ring, inner) => {
      if (n >= MAX_PATCHES) return;
      const o = n * 16;
      m[o] = r; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0;
      m[o + 4] = 0; m[o + 5] = 1; m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = r; m[o + 11] = 0;
      m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
      tmpColor.set(color);
      col[n * 3] = tmpColor.r; col[n * 3 + 1] = tmpColor.g; col[n * 3 + 2] = tmpColor.b;
      par[n * 4] = alpha; par[n * 4 + 1] = seed; par[n * 4 + 2] = ring; par[n * 4 + 3] = inner;
      n++;
    };
    const zones = this.zones, rings = this.rings;
    for (let i = 0; i < zones.length; i++) {
      const zn = zones[i];
      if (!zn.active) continue;
      const grow = smoothstep(0, ZONE_ARM, zn.age);
      put(zn.x, zn.y, zn.z, zn.r * (0.35 + 0.65 * grow), zn.look.color, grow * clamp01(zn.left / ZONE_FADE), zn.seed, 0, 0);
    }
    for (let i = 0; i < rings.length; i++) {
      const rg = rings[i];
      if (!rg.active) continue;
      const k = rg.r / rg.r1;
      put(rg.x, rg.y, rg.z, rg.r, rg.color, clamp01((1 - k) * 4) * clamp01(rg.r), 0, 1, clamp01(1 - rg.width / Math.max(rg.width, rg.r)));
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n === 0) return;
    mesh.instanceMatrix.needsUpdate = true; this.colors.needsUpdate = true; this.params.needsUpdate = true;
    mesh.material.uniforms.uTime.value = this.time;
  }

  /** Let everything fade out (boss death, phase change with `clear`). */
  clear() {
    for (let i = 0; i < this.zones.length; i++) { const zn = this.zones[i]; if (zn.active && zn.left > ZONE_FADE) zn.left = ZONE_FADE; }
    for (let i = 0; i < this.rings.length; i++) this.rings[i].active = false;
    for (let i = 0; i < this.strikes.length; i++) { const s = this.strikes[i]; if (s.active && !s.placed) s.active = false; }
    this.beamsOff();
  }

  /** True while something is still visible or pending. */
  get busy() {
    for (let i = 0; i < this.zones.length; i++) if (this.zones[i].active) return true;
    for (let i = 0; i < this.strikes.length; i++) if (this.strikes[i].active) return true;
    for (let i = 0; i < this.beams.length; i++) if (this.beams[i]?.mesh.visible) return true;
    return false;
  }

  dispose() {
    liveHazards.delete(this);
    if (this.mesh) { this.mesh.parent?.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); this.mesh = null; }
    for (let i = 0; i < this.beams.length; i++) {
      const b = this.beams[i];
      if (!b) continue;
      b.mesh.parent?.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose();
    }
    this.beams.length = 0; this.zones.length = 0; this.rings.length = 0; this.strikes.length = 0;
  }
}

/** The meshes a boss creates during the fight, so that their shaders can be prepared while the chapter loads. */
export function createHazardPreview() {
  const h = new Hazards(null);
  h._ensureMesh();
  h._beam(0);
  return h;
}

// ───────────────────────────────────────────── pattern helpers ─────────────────────────────────────────────

/** Reusable scratch point `i` of a running action. */
function pointOf(a, i) {
  const list = a.pts ??= [];
  return list[i] ??= { x: 0, z: 0, yaw: 0 };
}

/** Launch a projectile level with the ground along `yaw` (spirals). */
function shootFlat(e, def, yaw, life) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw), o = flatShot;
  tmpV.set(e.pos.x + sin * (e.radius + 0.3), e.pos.y + 1.0, e.pos.z + cos * (e.radius + 0.3));
  tmpD.set(sin, 0, cos);
  o.kind = def.projectile ?? 'shadow'; o.speed = def.speed ?? 9; o.damage = e.stats.atk * (def.damage ?? 1); o.dmgKind = def.dmgKind;
  o.faction = e.faction; o.source = e; o.status = e.statusSpec(def.status); o.life = life; o.scale = def.scale ?? 1;
  G.projectiles?.spawn(o);
}

/** Particle bursts along a line on the ground. */
function burstLine(x, z, yaw, length, type, n = 4) {
  const fx = G.fx;
  if (!fx?.burst) return;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  fxOpts.count = 7; fxOpts.scale = 1.2;
  for (let i = 1; i <= n; i++) {
    const k = (i / n) * length;
    tmpV.set(x + sin * k, groundY(x + sin * k, z + cos * k) + 0.2, z + cos * k);
    fx.burst(type, tmpV, fxOpts);
  }
}

const byTime = (a, b) => a.t - b.t;

/** Milo as the victim of a pattern, when the boss may pick him. */
function miloVictim() {
  const m = G.halfling;
  return m && m.alive && !m.downed && !m.hidden ? m : null;
}

// ───────────────────────────────────────────── boss pattern kinds ─────────────────────────────────────────────

/** Jump onto the target's position, slam down; optional shock ring and pool. */
ATTACK_KINDS.leap = (def) => {
  const wind = def.windup ?? 0.9, air = def.air ?? 0.6, r = def.r ?? 3.5, recover = def.recover ?? 1.4, clip = def.clip ?? 'leap';
  const steps = [
    { t: 0, fn(e, a) {
      aimAct(e, a, def.lead ?? 0.3);
      const reach = clamp(a.dist - (def.short ?? 0.8), 0, def.dash ?? 12);
      a.sx = e.pos.x + a.dir.x * reach; a.sz = e.pos.z + a.dir.z * reach;
      e.yaw = a.yaw;
      addAoe(e, a, def, 'circle', a.sx, a.sz, r, wind + air);
      a.flag = e.playWind(clip, wind);
      if (!a.flag) e.playFit(clip, wind + air);
      e.voice();
    } },
    { t: wind, fn(e, a) {
      a.ox = e.pos.x; a.oz = e.pos.z; a.v = e.yOffset; a.left = 1;
      e.superArmor = true; e.noCollide = true;
      if (a.flag) e.launchClip(clip, air);
      e.sfx('swing_heavy');
    } },
    { t: wind + air, fn(e, a) {
      a.left = 0;
      e.moveBy(a.sx - e.pos.x, a.sz - e.pos.z);
      e.yOffset = a.v; e.noCollide = false; e.superArmor = false;
      burstGround(e.pos.x, e.pos.z, def.fx ?? 'rock_debris', 18, r * 0.5, r, def.ringColor);
      e.sfx(def.sfx ?? 'golem_stomp');
      shakeNear(e, def.shake ?? 0.6, 0.4);
      if (def.wave) e.hazards?.addRing(e.pos.x, e.pos.z, def.wave);
      if (def.zone) e.hazards?.addZone(e.pos.x, e.pos.z, def.zone);
    } },
  ];
  function tick(e, a) {
    if (a.left <= 0) return;
    const k = clamp01((a.t - wind) / air);
    e.moveBy(a.ox + (a.sx - a.ox) * k - e.pos.x, a.oz + (a.sz - a.oz) * k - e.pos.z);
    e.yOffset = a.v + Math.sin(k * Math.PI) * (def.height ?? 2.4);
  }
  return { steps, dur: wind + air + recover, tick, end(e, a) { if (a.left > 0) e.yOffset = a.v; e.noCollide = false; } };
};

/** Projectiles spread over an arc (one or more waves; later waves fill the gaps of the one before). */
ATTACK_KINDS.fan = (def) => {
  const wind = def.windup ?? 0.8, lock = wind * (def.lock ?? 0.5), count = def.count ?? 5, arc = def.arc ?? 1;
  const waves = def.waves ?? 1, gap = def.gap ?? 0.5, recover = def.recover ?? 0.9;
  const steps = [
    { t: 0, fn(e, a) { a.track = lock; a.stepUntil = 0; e.playFit(def.clip ?? 'throw', wind); e.sfx(def.castSfx ?? 'spell_cast'); } },
    { t: lock, fn(e, a) {
      aimAct(e, a, def.lead ?? 0.15);
      e.yaw = a.yaw;
      addTelegraph(a, 'cone', e.pos.x, e.pos.z, a.yaw, wind - lock + (waves - 1) * gap, Math.min(def.range ?? 16, a.dist + 5), 1, 1,
        def.color ?? 0xffa040, arc + 0.25);
    } },
  ];
  for (let w = 0; w < waves; w++) {
    steps.push({ t: wind + w * gap, fn(e, a) {
      const n = w % 2 ? count - 1 : count;
      for (let i = 0; i < n; i++) shoot(e, a, def, true, 0, n > 1 ? (i / (n - 1) - 0.5) * arc * (w % 2 ? (count - 2) / (count - 1) : 1) : 0);
      e.sfx(def.sfx ?? 'throw');
    } });
  }
  return { steps, dur: wind + (waves - 1) * gap + recover, tick: trackTarget };
};

function trackTarget(e, a, dt) {
  const t = a.target;
  if (t?.alive && a.t < a.track) e.faceTowards(t.pos.x, t.pos.z, dt, 8);
}

/** A slowly turning emitter: `arms` projectiles per shot, each shot rotated by `turn`. */
ATTACK_KINDS.spiral = (def) => {
  const wind = def.windup ?? 1, arms = def.arms ?? 2, shots = def.shots ?? 14, gap = def.gap ?? 0.22, turn = def.turn ?? 0.4;
  const recover = def.recover ?? 1.2, kind = def.projectile ?? 'shadow';
  // Never keep more projectiles in the air than the pool of that kind holds.
  const life = def.life ?? Math.min(2.6, ((PROJECTILE_KINDS[kind]?.cap ?? 12) - 1) * gap / arms);
  const steps = [
    { t: 0, fn(e, a) {
      addTelegraph(a, 'circle', e.pos.x, e.pos.z, 0, wind, def.r ?? 4, 1, 1, def.color ?? 0x8a4dff);
      e.playFit(def.clip ?? 'cast', wind);
      e.sfx(def.castSfx ?? 'spell_cast');
      burstAt(e, def.fx ?? 'shadow', 14, 1.2);
    } },
    { t: wind, fn(e, a) { a.flag = true; a.n = 0; a.acc = gap; a.v = e.yaw; a.left = Math.random() < 0.5 ? 1 : -1; } },
  ];
  function tick(e, a, dt) {
    if (!a.flag) return;
    a.acc += dt;
    while (a.acc >= gap && a.n < shots) {
      a.acc -= gap;
      for (let i = 0; i < arms; i++) shootFlat(e, def, a.v + a.left * a.n * turn + (i / arms) * TAU, life);
      if (a.n % 3 === 0) e.sfx(def.sfx ?? 'spell_shadow');
      a.n++;
    }
  }
  return { steps, dur: wind + shots * gap + recover, tick };
};

/** Signal, then warning circles keep appearing around the target while the boss fights on. */
ATTACK_KINDS.barrage = (def) => {
  const wind = def.windup ?? 0.8, count = def.count ?? 5, gap = def.gap ?? 0.4;
  const steps = [
    { t: 0, fn(e) { e.playFit(def.clip ?? 'taunt', wind); e.sfx(def.castSfx ?? 'spell_cast'); e.voice(); } },
    { t: wind, fn(e, a) { for (let i = 0; i < count; i++) e.hazards?.strike(i * gap, def, a.target, i); } },
  ];
  return { steps, dur: wind + (def.recover ?? 0.5) };
};

/** Line strikes that start at the boss: a fan toward the target or a star all around. */
ATTACK_KINDS.lines = (def) => {
  const wind = def.windup ?? 1, count = def.count ?? 3, fan = def.fan ?? 0.8, gap = def.gap ?? 0, waves = def.waves ?? 1;
  const waveGap = def.waveGap ?? 0.9, length = def.length ?? 12, width = def.width ?? 1.6, recover = def.recover ?? 1.2;
  const full = fan >= TAU - 0.01;
  const steps = [{ t: 0, fn(e, a) { e.yaw = a.yaw; a.v = a.yaw; e.playFit(def.clip ?? 'slam', wind); e.voice(); } }];
  for (let w = 0; w < waves; w++) {
    for (let i = 0; i < count; i++) {
      const t0 = w * waveGap + i * gap, idx = w * count + i;
      const half = w % 2 ? 0.5 : 0;
      const off = full ? ((i + half) / count) * TAU : count > 1 ? ((i + half) / (count - 1 + half * 2) - 0.5) * fan : 0;
      steps.push({ t: t0, fn(e, a) {
        if (w > 0 && i === 0 && def.follow) { aimAct(e, a); a.v = a.yaw; e.yaw = a.yaw; }
        const p = pointOf(a, idx);
        p.x = e.pos.x; p.z = e.pos.z; p.yaw = a.v + off;
        addAoe(e, a, def, 'line', p.x, p.z, length, wind, p.yaw, 1, width, length);
      } });
      steps.push({ t: t0 + wind, fn(e, a) {
        const p = pointOf(a, idx);
        burstLine(p.x, p.z, p.yaw, length, def.fx ?? 'rock_debris');
        if (i === 0) { e.sfx(def.sfx ?? 'golem_stomp'); shakeNear(e, 0.35); }
      } });
    }
  }
  steps.sort(byTime);
  return { steps, dur: (waves - 1) * waveGap + (count - 1) * gap + wind + recover };
};

/** Mark spots, then leave pools there. */
ATTACK_KINDS.zone = (def) => {
  const wind = def.windup ?? 1, count = def.count ?? 1, spec = def.zone, look = ZONE_TYPES[spec.type] ?? ZONE_TYPES.shadow;
  const r = spec.r ?? 2.5, spread = def.spread ?? 4;
  const steps = [
    { t: 0, fn(e, a) {
      e.playFit(def.clip ?? 'cast', wind);
      e.sfx(def.castSfx ?? 'spell_cast');
      const t = a.target, base = Math.random() * TAU;
      for (let i = 0; i < count; i++) {
        const p = pointOf(a, i), ang = base + (i / count) * TAU;
        if (def.at === 'self') { p.x = e.pos.x; p.z = e.pos.z; }
        else if (def.at === 'around') { p.x = e.pos.x + Math.sin(ang) * spread; p.z = e.pos.z + Math.cos(ang) * spread; }
        else {
          const rad = i === 0 ? 0 : spread * (0.6 + 0.4 * Math.random());
          p.x = (t?.pos.x ?? e.pos.x) + Math.sin(ang) * rad; p.z = (t?.pos.z ?? e.pos.z) + Math.cos(ang) * rad;
        }
        addTelegraph(a, 'circle', p.x, p.z, 0, wind, r, 1, r, look.tele);
      }
    } },
    { t: wind, fn(e, a) {
      for (let i = 0; i < count; i++) {
        const p = pointOf(a, i);
        e.hazards?.addZone(p.x, p.z, spec);
        burstGround(p.x, p.z, look.fx, 10, r * 0.4);
      }
      e.sfx(def.sfx ?? 'spell_shadow');
    } },
  ];
  return { steps, dur: wind + (def.recover ?? 0.8) };
};

/** One or more beams that sweep across the arena. Standing still in one is what hurts. */
ATTACK_KINDS.beam = (def) => {
  const wind = def.windup ?? 1, dur = def.dur ?? 2.5, count = def.count ?? 1, fan = def.fan ?? TAU / count, sweep = def.sweep ?? 1.2;
  const length = def.length ?? 16, width = def.width ?? 0.8, gap = def.tick ?? 0.25, recover = def.recover ?? 1.2;
  const color = def.color ?? 0x9a6bff, height = def.height ?? 1.1;
  const yawOf = (a, i, k) => a.v + a.left * sweep * k + (i - (count - 1) * (fan < TAU / count - 0.01 ? 0.5 : 0)) * fan;
  const steps = [
    { t: 0, fn(e, a) {
      a.left = Math.random() < 0.5 ? 1 : -1;
      a.v = a.yaw - a.left * sweep * 0.5;
      e.yaw = a.yaw;
      for (let i = 0; i < count; i++) addTelegraph(a, 'line', e.pos.x, e.pos.z, yawOf(a, i, 0), wind, 1, width + 0.5, length, color);
      e.playFit(def.clip ?? 'cast', wind, def.mark ?? 'hit');
      e.sfx(def.castSfx ?? 'spell_cast');
    } },
    { t: wind, fn(e, a) { a.flag = true; a.acc = gap; e.sfx(def.sfx ?? 'spell_shadow'); } },
  ];
  function tick(e, a, dt) {
    if (!a.flag) return;
    const k = clamp01((a.t - wind) / dur), hz = e.hazards;
    if (k >= 1) { a.flag = false; hz?.beamsOff(); return; }
    const ease = smoothstep(0, 1, k), ox = e.pos.x, oz = e.pos.z, y = e.pos.y + height;
    for (let i = 0; i < count; i++) hz?.setBeam(i, ox, y, oz, yawOf(a, i, ease), length, width * 1.6, color);
    if (count === 1) e.yaw = yawOf(a, 0, ease);
    a.acc += dt;
    if (a.acc < gap || !G.combat) return;
    a.acc -= gap;
    const actors = G.actors;
    for (let n = 0; n < actors.length; n++) {
      const t = actors[n];
      if (!G.combat.isHostile(e, t)) continue;
      for (let i = 0; i < count; i++) {
        const yaw = yawOf(a, i, ease);
        if (distToSegment(t.pos.x, t.pos.z, ox, oz, ox + Math.sin(yaw) * length, oz + Math.cos(yaw) * length) > width * 0.5 + t.radius) continue;
        beamHit.amount = e.stats.atk * (def.damage ?? 0.5); beamHit.kind = def.dmgKind ?? 'shadow'; beamHit.status = e.statusSpec(def.status);
        G.combat.damage(e, t, beamHit);
        break;
      }
    }
  }
  return { steps, dur: wind + dur + recover, tick, end(e) { e.hazards?.beamsOff(); } };
};

/** Push everything away in one blast, or drag it toward the boss for a while (a dodge slips out). */
ATTACK_KINDS.gust = (def) => {
  const wind = def.windup ?? 0.9, pull = def.mode === 'pull', dur = pull ? def.dur ?? 2.5 : 0, r = def.r ?? 8, force = def.force ?? 6;
  const steps = [
    { t: 0, fn(e, a) {
      addTelegraph(a, 'circle', e.pos.x, e.pos.z, 0, wind, r, 1, r, def.color ?? (pull ? 0x9fd24a : 0xcfe2ff));
      e.playFit(def.clip ?? 'roar', wind);
      e.sfx(def.castSfx ?? 'wind_gust');
      e.voice();
    } },
    { t: wind, fn(e, a) {
      if (pull) { a.flag = true; a.acc = 0; return; }
      const actors = G.actors;
      for (let i = 0; i < actors.length; i++) {
        const t = actors[i];
        if (!G.combat?.isHostile(e, t) || t.downed) continue;
        const dx = t.pos.x - e.pos.x, dz = t.pos.z - e.pos.z, d = Math.hypot(dx, dz);
        if (d - t.radius > r) continue;
        dirXZ.x = d > 1e-3 ? dx / d : Math.sin(e.yaw); dirXZ.z = d > 1e-3 ? dz / d : Math.cos(e.yaw);
        if (def.damage) {
          plainHit.amount = e.stats.atk * def.damage; plainHit.kind = def.dmgKind ?? 'phys'; plainHit.stagger = def.stagger ?? 12;
          plainHit.knockback = 0; plainHit.status = e.statusSpec(def.status); plainHit.dir = dirXZ;
          G.combat.damage(e, t, plainHit);
        }
        t.push(dirXZ.x, dirXZ.z, force);
      }
      burstGround(e.pos.x, e.pos.z, def.fx ?? 'dust', 16, r * 0.3, r, 0xcfe2ff);
      shakeNear(e, 0.4);
    } },
  ];
  function tick(e, a, dt) {
    if (!a.flag) return;
    if (a.t >= wind + dur) { a.flag = false; return; }
    const actors = G.actors;
    a.acc += dt;
    const puff = a.acc >= 0.3;
    if (puff) a.acc = 0;
    for (let i = 0; i < actors.length; i++) {
      const t = actors[i];
      if (!G.combat?.isHostile(e, t) || t.downed || t.iframes > 0) continue;
      const dx = e.pos.x - t.pos.x, dz = e.pos.z - t.pos.z, d = Math.hypot(dx, dz);
      if (d - t.radius > r || d < e.radius + t.radius + 1.2) continue;
      t.moveBy((dx / d) * force * dt, (dz / d) * force * dt);
      if (puff) burstAt(t, def.fx ?? 'leaves', 4, 0.8, true);
    }
  }
  return { steps, dur: wind + dur + (def.recover ?? 0.8), tick };
};

/** Bind one victim with a thread and drag it in. Enough damage to the boss tears the thread. */
ATTACK_KINDS.reel = (def) => {
  const wind = def.windup ?? 1, dur = def.dur ?? 4, force = def.force ?? 2, gap = 0.5, color = def.color ?? 0xcbb8ff;
  const steps = [
    { t: 0, fn(e, a) {
      const t = a.target;
      e.playFit(def.clip ?? 'cast', wind);
      e.sfx('spell_shadow');
      if (t) addTelegraph(a, 'circle', t.pos.x, t.pos.z, 0, wind, 1.6, 1, 1, color);
    } },
    { t: wind, fn(e, a) {
      a.flag = true; a.acc = 0;
      e.breakLeft = e.hpMax * (def.breakDamage ?? 0.04);
      e.playLoop(def.loopClip ?? 'cast');
      bound.dur = dur;
      if (a.target) { G.combat?.applyStatus?.(a.target, bound, e); e.bound = a.target; }
      if (def.say) e.say(def.say);
    } },
  ];
  const release = (e) => {
    e.breakLeft = 0;
    e.bound?.statuses?.remove?.('root');
    e.bound = null;
    e.hazards?.beamsOff();
  };
  function tick(e, a, dt) {
    if (!a.flag) return;
    const t = a.target;
    if (!t?.alive || t.downed || a.t >= wind + dur) { a.flag = false; release(e); return; }
    const dx = e.pos.x - t.pos.x, dz = e.pos.z - t.pos.z, d = Math.hypot(dx, dz) || 1;
    e.faceTowards(t.pos.x, t.pos.z, dt, 8);
    if (d > e.radius + t.radius + 1.5 && t.iframes <= 0) t.moveBy((dx / d) * force * dt, (dz / d) * force * dt);
    const drop = e.pos.y + e.height * 0.55 - (t.pos.y + t.height * 0.6);
    e.hazards?.setBeam(0, e.pos.x, e.pos.y + e.height * 0.55, e.pos.z, Math.atan2(-dx, -dz), Math.hypot(d, drop), 0.35, color, Math.atan2(drop, d), false);
    a.acc += dt;
    if (a.acc < gap) return;
    a.acc -= gap;
    plainHit.amount = e.stats.atk * (def.damage ?? 0.4) * gap; plainHit.kind = def.dmgKind ?? 'shadow'; plainHit.stagger = 0;
    plainHit.knockback = 0; plainHit.status = null; plainHit.dir = null;
    G.combat?.damage(e, t, plainHit);
    burstAt(t, 'shadow', 5, 0.7);
  }
  return { steps, dur: wind + dur + (def.recover ?? 1), tick, end: release };
};

/** Shock rings that run outward from the boss, one after another. */
ATTACK_KINDS.rings = (def) => {
  const wind = def.windup ?? 1, count = def.count ?? 2, gap = def.gap ?? 0.8;
  const steps = [{ t: 0, fn(e, a) {
    addTelegraph(a, 'circle', e.pos.x, e.pos.z, 0, wind, def.r0 ?? 3, 1, 1, def.color);
    e.playFit(def.clip ?? 'slam', wind);
    e.voice();
  } }];
  for (let i = 0; i < count; i++) {
    steps.push({ t: wind + i * gap, fn(e) {
      e.hazards?.addRing(e.pos.x, e.pos.z, def);
      burstGround(e.pos.x, e.pos.z, def.fx ?? 'ash_puff', 16, 1.6);
      e.sfx(def.sfx ?? 'golem_stomp');
      shakeNear(e, 0.45);
      if (i > 0) e.playFit(def.againClip ?? 'stomp', 0.01);
    } });
  }
  return { steps, dur: wind + (count - 1) * gap + (def.recover ?? 1.3) };
};

/** The dusk swallows the arena; only Milo's lantern keeps a circle of it safe. */
ATTACK_KINDS.eclipse = (def) => {
  const wind = def.windup ?? 3, r = def.r ?? 30;
  const steps = [
    { t: 0, fn(e, a) {
      const milo = G.halfling;
      addTelegraph(a, 'circle', e.pos.x, e.pos.z, 0, wind, r, 1, r, 0x4a3a9a, 1, true);
      if (milo && !milo.downed) {
        addTelegraph(a, 'circle', milo.pos.x, milo.pos.z, 0, wind, milo.lightRadius ?? 5, 1, 1, 0xffc46a, 1, true);
        milo.callToLight?.();
      }
      e.superArmor = true;
      e.playFit(def.clip ?? 'summon', wind);
      e.sfx('boss_roar');
      burstAt(e, 'shadow', 24, 2);
    } },
    { t: wind, fn(e) {
      const milo = G.halfling, actors = G.actors, safeR = milo && !milo.downed ? milo.lightRadius ?? 0 : 0;
      for (let i = 0; i < actors.length; i++) {
        const t = actors[i];
        if (!G.combat?.isHostile(e, t) || e.distanceTo(t) - t.radius > r) continue;
        if (safeR > 0 && Math.hypot(t.pos.x - milo.pos.x, t.pos.z - milo.pos.z) <= safeR) { burstAt(t, 'light', 10, 1); continue; }
        plainHit.amount = e.stats.atk * (def.damage ?? 3); plainHit.kind = 'shadow'; plainHit.stagger = 30; plainHit.knockback = 3;
        plainHit.status = null; plainHit.dir = null;
        G.combat.damage(e, t, plainHit);
      }
      tmpV.set(e.pos.x, e.pos.y + 0.2, e.pos.z);
      G.fx?.ring?.(tmpV, { r0: 1, r1: r, dur: 0.7, color: 0x8a6bff });
      G.fx?.flash?.(0x1a1030, 0.5);
      e.sfx('explosion');
      shakeNear(e, 0.8, 0.6);
      e.superArmor = false;
    } },
  ];
  return { steps, dur: wind + (def.recover ?? 1.8) };
};

/** The boss is spent: it kneels, glows and takes extra damage until it recovers. */
ATTACK_KINDS.expose = (def) => {
  const dur = def.dur ?? 5;
  const steps = [{ t: 0, fn(e, a) {
    e.exposed = def.mul ?? 1.6;
    e.applyTaken?.();
    e.superArmor = true;                       // nothing shortens the opening
    e.holdPose = true;
    e.anim?.play(def.clip ?? 'stagger', { fade: 0.15, loop: false, restart: true, speed: 0.45 });
    e.visual?.setGlow?.(def.glow ?? 2.4);
    burstAt(e, def.fx ?? 'smoke', 20, 1.8);
    e.sfx(def.sfx ?? 'explosion');
    if (def.say) e.say(def.say);
    a.acc = 0;
  } }];
  function tick(e, a, dt) {
    a.acc += dt;
    if (a.acc < 0.45) return;
    a.acc = 0;
    burstAt(e, def.fx ?? 'smoke', 6, 1.2);
  }
  return { steps, dur, tick, end(e) { e.exposed = 0; e.holdPose = false; e.applyTaken?.(); e.visual?.setGlow?.(e.baseGlow ?? 1); e.meter = 0; } };
};

/** Phase change: a roar that throws everything back while the boss takes on its next form. */
ATTACK_KINDS.phase = () => ({
  steps: [
    { t: 0, fn(e) { e.superArmor = true; e.shiftPhase(); } },
    { t: PHASE_TIME * 0.3, fn(e) {
      const actors = G.actors;
      for (let i = 0; i < actors.length; i++) {
        const t = actors[i];
        if (!G.combat?.isHostile(e, t) || t.downed) continue;
        const dx = t.pos.x - e.pos.x, dz = t.pos.z - e.pos.z, d = Math.hypot(dx, dz);
        if (d < 7 && d > 1e-3) t.push(dx / d, dz / d, 9);
      }
      burstGround(e.pos.x, e.pos.z, e.def.deathFx ?? 'shadow', 20, 2, 7, 0xffffff);
      shakeNear(e, 0.7, 0.5);
    } },
  ],
  dur: PHASE_TIME,
  end(e) { e.shifting = false; e.applyTaken(); },
});

const PHASE_SHIFT = { id: 'phase', kind: 'phase' };

// ───────────────────────────────────────────── movement styles ─────────────────────────────────────────────

/** How a boss moves between two patterns. move(boss, dt, target, gap). */
const MOVES = {
  /** Walk straight at the target. */
  chase(e, dt, t, d) {
    if (d > e.closeRange) e.goTo(t.pos.x, t.pos.z, 1); else e.stop();
  },
  /** Prowl around the target at a distance. */
  circle(e, dt, t) {
    flipSide(e.b, dt);
    e.orbit(t, t.radius + e.radius + e.pref[0], e.b.dir, 0.8);
  },
  /** Duelist: guard up, close in, circle at sword's length while catching breath. */
  duel(e, dt, t, d) {
    e.setGuard(d < 6);
    flipSide(e.b, dt);
    if (e.restT > 0 && d < 4.5) e.orbit(t, t.radius + e.radius + 2.6, e.b.dir, 0.55);
    else if (d > e.closeRange) e.goTo(t.pos.x, t.pos.z, 1);
    else e.orbit(t, t.radius + e.radius + e.closeRange, e.b.dir, 0.35);
  },
  /** Rooted: shuffle a few metres around the post; surface closer when the target stays out of reach. */
  anchor(e, dt, t, d) {
    const post = e.post, roam = e.def.roam ?? 4;
    if (d > e.pref[1]) { if ((e.farT += dt) > 3.5 && e.startAct(e.def.resurface, t, -1)) { e.farT = 0; return; } } else e.farT = 0;
    let gx = t.pos.x - post.x, gz = t.pos.z - post.z;
    const l = Math.hypot(gx, gz);
    if (l > roam) { gx *= roam / l; gz *= roam / l; }
    const dist = Math.hypot(post.x + gx - e.pos.x, post.z + gz - e.pos.z);
    if (dist > 1 && d > e.closeRange) e.goTo(post.x + gx, post.z + gz, 1); else e.stop();
  },
  /** Keep a distance, circle, back off when rushed. */
  keepaway(e, dt, t, d) {
    const pref = e.pref;
    flipSide(e.b, dt);
    if (d < pref[0] * 0.5) e.fleeFrom(t, 1);
    else if (d > pref[1]) e.goTo(t.pos.x, t.pos.z, 1);
    else e.orbit(t, t.radius + e.radius + (pref[0] + pref[1]) * 0.5, e.b.dir, 0.6);
  },
};

BRAINS.boss = (e, dt, t, d) => e.think(dt, t, d);

// ───────────────────────────────────────────── the boss actor ─────────────────────────────────────────────

/** A boss. Create through createBoss(). */
export class Boss extends Enemy {
  /**
   * @param {object} def entry of BOSSES @param {number} x @param {number} z
   * @param {{level?:number, yaw?:number, aggro?:'idle'|'alert'|'hunt'}} [o]
   */
  constructor(def, x, z, o = {}) {
    super(def, x, z, { aggro: 'hunt', leash: 0, ...o, level: o.level ?? G.chapter?.enemyLevel ?? def.level ?? 1 });
    /** Boss id (key of BOSSES) and its definition; the HUD reads bossDef.phases for the phase marks. */
    this.bossId = def.id;
    this.bossDef = def;
    this.title = def.title;
    this.phaseCount = def.phases.length;
    /** Index of the current phase (0-based). */
    this.phase = 0;
    this.shifting = false;
    this.hazards = new Hazards(this);
    this.arena = def.arena ?? 24;
    this.post = { x, z };
    this.pref = [6, 10];
    this.closeRange = 2;
    this.farT = 0;
    /** Meter filled by patterns with `gain`; when full the boss plays def.meter.act (e.g. overheats). */
    this.meter = 0;
    /** Damage-taken multiplier while exposed (0 = not exposed). */
    this.exposed = 0;
    this.breakLeft = 0;
    /** Victim held by a thread (reel pattern). */
    this.bound = null;
    this.baseGlow = 1;
    const fl = def.flight;
    /** Flying bosses: in the air (out of melee reach) or down on the ground. */
    this.airborne = !!fl;
    this.groundT = 0; this.lowT = 0;
    this.guardOn = !!def.guard;
    this.stalk = 0;
    this.atk0 = this.base.atk;
    /** A boss cannot die before it has gone through all its phases. */
    this.deathless = def.phases.length > 1;
    this._fightT = 0; this._announced = false; this._selfAnnounced = false; this._hinted = !def.hint; this._taunted = false;
    this._envChanged = false;
    this._off = G.events.on('boss:start', (e) => { if (e?.actor === this) this._announced = true; });
    /** Ids of the patterns used so far. */
    this.shown = new Set();
    this._usePhase(def.phases[0]);
    this.applyTaken();
  }

  /** Say a line as a subtitle bark. */
  say(text) {
    sayOpts.who = this.typeId; sayOpts.name = this.name; sayOpts.text = text;
    G.ui?.bark?.(sayOpts);
  }

  /** Recompute how much damage the boss takes (phase armour × exposure). */
  applyTaken() {
    const ph = this.bossDef.phases[this.phase];
    this.damageTakenMul = this.shifting ? 0.25 : (ph.taken ?? this.def.taken ?? 1) * (this.exposed > 0 ? this.exposed : 1);
  }

  // Take over the patterns and tuning of a phase.
  _usePhase(ph) {
    const def = this.def, list = ph.patterns;
    this.attacks = list;
    this.cd = new Float32Array(list.length);
    let close = Infinity;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      this.cd[i] = p.first ?? Math.random() * Math.min(1.5, p.cooldown ?? 0);
      if ((p.kind === 'melee' || p.kind === 'slam') && p.range < close) close = p.range;
    }
    this.lastAttack = -1;
    this.closeRange = close === Infinity ? 2 : close * 0.75;
    this.moveStyle = ph.move ?? def.move ?? 'chase';
    const pref = ph.pref ?? def.pref ?? 7;
    this.pref[0] = Array.isArray(pref) ? pref[0] : pref; this.pref[1] = Array.isArray(pref) ? pref[1] : pref + 6;
    this.base.speed = def.speed * (ph.speed ?? 1);
    this.base.atk = this.atk0 * (ph.atk ?? 1);
    this.refreshStats();
    this.restBase = (ph.rest ?? def.rest ?? 1.1) * difficultyOf(G.profile?.difficulty).rest;
    this.guardOn = !!def.guard && ph.guard !== false;
    if (!this.guardOn) this.setGuard(false);
    this.stalk = ph.stalk ?? 0;
    if (!this.stalk) this.fadeTo(1, 0.4);
  }

  // ───────────────────────────── frame ─────────────────────────────

  update(dt) {
    if (this.alive) this._bossTick(dt);
    super.update(dt);
    if (!this._disposed) this.hazards.update(dt);
  }

  _bossTick(dt) {
    const def = this.bossDef;
    if (this.target && G.state === 'playing') this._fightT += dt;
    if (!this._announced && this._fightT > ANNOUNCE_DELAY) {
      this._announced = true; this._selfAnnounced = true;
      G.events.emit('boss:start', { actor: this, name: this.name, title: this.title });
    }
    // Without a story dialogue in front of the fight the boss speaks its own opening line.
    if (!this._taunted && this._fightT > ANNOUNCE_DELAY + 0.6) {
      this._taunted = true;
      const line = this._selfAnnounced ? def.intro?.find((l) => l.who === def.id) : null;
      if (line) this.say(line.text);
    }
    if (!this._hinted && this._fightT > HINT_DELAY && G.state === 'playing') {
      this._hinted = true;
      const m = G.halfling;
      if (m && !m.downed) m.say?.(def.hint);
    }

    // Next phase: once the hit points reached its threshold and the boss is free to act.
    const next = def.phases[this.phase + 1];
    if (next && !this.shifting && this.hp <= this.hpMax * next.hpBelow + 0.5 && this.canAct && !(this.act && this.superArmor)) {
      if (this.act) this.endAct(true);
      this.shifting = true;
      this.startAct(PHASE_SHIFT, this.target, -1);
    }

    const fl = def.flight;
    if (fl) {
      if (this.lowT > 0) this.lowT -= dt;
      if (!this.airborne && !this.act && this.canAct && (this.groundT -= dt) <= 0) this._takeOff();
      this.hoverNow = this.airborne ? (this.lowT > 0 ? fl.low ?? 0.4 : this.hoverBase) : 0;
    }
    if (this.stalk > 0 && !this.act) {
      const t = this.target;
      this.fadeTo(t && this.distanceTo(t) < 4 ? 1 : this.stalk, 0.6);
    }
  }

  /** Called by the phase pattern: switch to the next phase and announce it. */
  shiftPhase() {
    const def = this.bossDef, index = this.phase + 1, ph = def.phases[index], en = ph.enter ?? {};
    this.phase = index;
    this.deathless = index < def.phases.length - 1;
    this.applyTaken();
    this._usePhase(ph);
    this.meter = 0;
    this.playFit(en.clip ?? 'roar', PHASE_TIME * 0.3);
    this.sfx('boss_roar');
    if (en.say) this.say(en.say);
    if (en.clear) this.hazards.clear();
    if (en.form) this.visual?.setPhase?.(en.form);
    if (en.glow) { this.baseGlow = en.glow; this.visual?.setGlow?.(en.glow); }
    if (en.summon) summonRing(this, en.summon.type, en.summon.count ?? 2, en.summon.radius ?? 4);
    if (en.env) {
      G.renderer?.applyEnv?.(en.env, 3);
      G.sky?.applyEnv?.(en.env, 3);
      if (en.env.weather) G.weather?.set?.(en.env.weather, en.env.weatherIntensity ?? 1);
      this._envChanged = true;
    }
    if (en.air !== undefined && def.flight) { if (en.air) this._takeOff(); else this._land(def.flight.groundTime ?? 8); }
    this.hoverBase = Math.max(0, (def.hover ?? 0) - (this.visual?.hover ?? 0));
    G.events.emit('boss:phase', { actor: this, phase: index, name: ph.name ?? '', id: def.id });
  }

  /** Brain: start a ready pattern, otherwise move in the style of the phase. */
  think(dt, t, d) {
    if (this.restT <= 0 && this.tryAttack(d)) return;
    const style = this.bossDef.flight ? (this.airborne ? 'circle' : 'chase') : this.moveStyle;
    MOVES[style](this, dt, t, d);
  }

  usable(def) {
    if (def.when === 'air' && !this.airborne) return false;
    if (def.when === 'ground' && this.airborne) return false;
    if (def.aim === 'milo' && !miloVictim()) return false;
    return true;
  }

  /**
   * Patterns the fight has not shown yet come first (those with a scheduled debut, `first`, above all), so every fight
   * presents its whole repertoire.
   */
  weightOf(def, i) { return super.weightOf(def, i) * (this.shown.has(def.id) ? 1 : def.first === undefined ? DEBUT_WEIGHT : 100); }

  startAct(def, target, index) {
    if (!def) return false;
    if (def.aim === 'milo') target = miloVictim() ?? target;
    if (!super.startAct(def, target, index)) return false;
    this.shown.add(def.id);
    return true;
  }

  /** A pattern cut short (stagger, phase change) before it took effect does not count: the boss soon tries it again. */
  endAct(interrupted) {
    const a = this.act, def = a?.def, cut = interrupted && a && a.t < a.tl.dur - (def.recover ?? 1);
    super.endAct(interrupted);
    if (!cut) return;
    this.shown.delete(def.id);
    const i = this.attacks.indexOf(def);
    if (i >= 0) this.cd[i] = Math.min(this.cd[i], 2);
  }

  /** After a pattern: stay low after a dive, fill the meter, land when tired. */
  onActEnd(def) {
    const bd = this.bossDef, fl = bd.flight, mt = bd.meter;
    if (def.low && this.airborne) this.lowT = def.low;
    if (def.rehome) { this.post.x = this.pos.x; this.post.z = this.pos.z; }
    if (!def.gain || !mt) return;
    this.meter += def.gain;
    if (mt.glow) this.visual?.setGlow?.(this.baseGlow + mt.glow * clamp01(this.meter / mt.max));
    if (this.meter < mt.max) return;
    this.meter = 0;
    if (mt.act) this.startAct(mt.act, this.target, -1);
    else if (fl && this.airborne) this._land(fl.groundTime ?? 8);
  }

  onSlam(def) {
    if (def.zone) {
      const a = this._act;
      this.hazards.addZone(a.sx, a.sz, def.zone);
    }
    if (def.wave) this.hazards.addRing(this._act.sx, this._act.sz, def.wave);
  }

  setGuard(on) { super.setGuard(on && this.guardOn && this.exposed === 0); }

  _land(time) {
    this.airborne = false;
    this.groundT = time;
    this.lowT = 0;
    burstAt(this, 'feathers', 12, 1.4);
  }

  _takeOff() {
    this.airborne = true;
    this.groundT = 0; this.meter = 0;
    burstGround(this.pos.x, this.pos.z, 'dust', 14, 1.6, 4, 0xcfe2ff);
    this.sfx('wind_gust');
    this.voice();
  }

  // ───────────────────────────── combat hooks ─────────────────────────────

  onDamaged(info, dealt) {
    super.onDamaged(info, dealt);
    // Phase gate: a phase cannot be skipped, the hit points wait at the threshold until the boss has changed.
    const next = this.bossDef.phases[this.phase + 1];
    if (next) {
      const floor = Math.max(1, this.hpMax * next.hpBelow * 0.98);
      if (this.hp < floor) this.hp = floor;
    }
    if (this.breakLeft > 0 && dealt > 0 && !info.dot && (this.breakLeft -= dealt) <= 0) {
      this.breakLeft = 0;
      this.endAct(true);
      this.stagger(1.4);
      burstAt(this, 'sparks', 16, 1.4);
    }
  }

  onStagger(dur) {
    super.onStagger(dur);
    this.hazards.beamsOff();
    const crash = this.bossDef.flight?.crash;
    if (!crash || !this.airborne) return;
    // Knocked out of the air: a long opening on the ground.
    this._land(crash.time ?? 6);
    this.staggerT = Math.max(this.staggerT, crash.stagger ?? 2.2);
    this.exposed = crash.mul ?? 1.3;
    this.applyTaken();
    burstAt(this, 'feathers', 24, 2);
    this.sfx('harpy_cry');
  }

  onStaggerEnd() {
    super.onStaggerEnd();
    if (this.bossDef.flight?.crash) this.exposed = 0;
    this.applyTaken();
  }

  onDeath(killer) {
    super.onDeath(killer);
    this.hazards.clear();
    this.opacity = this.opTarget = 1;
    this.rig?.setOpacity?.(1);
    const minions = this.minions;
    for (let i = 0; i < minions.length; i++) {
      const m = minions[i];
      if (m.alive) { m.noReward = true; m.die(null); }
    }
    if (this._envChanged) this._restoreEnv();
    if (this.bossDef.death) this.say(this.bossDef.death);
    burstAt(this, this.def.deathFx ?? 'shadow', 40, 3);
    shakeNear(this, 0.8, 0.7);
    G.combat?.hitStop?.(0.45, 0.2);
    if (this._selfAnnounced) G.events.emit('boss:end', { actor: this });
  }

  _restoreEnv() {
    this._envChanged = false;
    const env = G.script?.env ?? G.chapter?.env;
    if (!env) return;
    G.renderer?.applyEnv?.(env, 4);
    G.sky?.applyEnv?.(env, 4);
    G.weather?.set?.(env.weather ?? 'none', env.weatherIntensity ?? 1);
  }

  dispose() {
    this._off?.();
    this._off = null;
    if (this._envChanged) this._restoreEnv();
    this.hazards.dispose();
    super.dispose();
  }
}

// ───────────────────────────────────────────── boss definitions ─────────────────────────────────────────────

const BLEED = { id: 'bleed', dur: 5, mul: 0.12 };
const BURN = { id: 'burn', dur: 3, mul: 0.16 };
const CHILL = { id: 'slow', dur: 2.5, power: 0.4 };
const WEAK = { id: 'weaken', dur: 4, power: 0.25 };
const SNARE = { id: 'slow', dur: 2, power: 0.5 };

const FIRE_POOL = { type: 'fire', r: 2.3, dur: 7, dps: 0.45 };
const FROST_POOL = { type: 'frost', r: 2.5, dur: 8, dps: 0.35 };
const SHADOW_POOL = { type: 'shadow', r: 2.6, dur: 9, dps: 0.45 };
const SPORE_POOL = { type: 'spore', r: 2.9, dur: 9, dps: 0.4 };
const DUSK_POOL = { type: 'dusk', r: 3.2, dur: 16, dps: 0.6 };

// Patterns that several phases of one boss share.
const HK_HIEB = { id: 'keulenhieb', kind: 'melee', range: 2.3, reach: 3.1, arc: 1.9, windup: 0.9, gap: 0.75, recover: 1.1, cooldown: 1.5, step: 1.2,
  hits: [{ clip: 'attack1', damage: 1.1, heavy: true, stagger: 16, knockback: 3 }, { clip: 'sweep', damage: 0.9, arc: 2.6, knockback: 4 }] };
const HK_BRECHER = { id: 'knochenbrecher', kind: 'slam', range: 3.6, offset: 2.2, r: 2.9, windup: 1.15, recover: 1.5, damage: 1.7, heavy: true,
  stagger: 30, knockback: 6, clip: 'slam', cooldown: 4, weight: 1.2 };
const HK_LAUF = { id: 'sturmlauf', kind: 'charge', range: 15, weight: 0.45, dash: 15, speed: 13, width: 2.1, windup: 1.0, recover: 1.3, damage: 1.5,
  heavy: true, knockback: 8, stagger: 26, runClip: 'charge', stumble: 1.8, cooldown: 12 };
const HK_RUND = { id: 'rundschlag', kind: 'slam', range: 3, shape: 'cone', arc: 3.4, r: 4.2, windup: 1.0, recover: 1.3, damage: 1.2, knockback: 7,
  stagger: 22, clip: 'sweep', cooldown: 6, fx: 'dust' };

const GZ_BISS = { id: 'biss', kind: 'melee', range: 1.7, reach: 2.7, arc: 1.5, windup: 0.5, recover: 0.8, damage: 1, stagger: 10, clip: 'bite',
  status: BLEED, cooldown: 1.2, step: 1.4 };
const GZ_DOPPEL = { id: 'doppelbiss', kind: 'melee', range: 2, reach: 2.8, arc: 1.7, windup: 0.5, gap: 0.46, recover: 1, cooldown: 3.5, step: 1.5,
  hits: [{ clip: 'swipe', damage: 0.8 }, { clip: 'bite', damage: 1.2, status: BLEED, stagger: 16 }] };
const GZ_SPRUNG = { id: 'sprung', kind: 'lunge', range: 10, minRange: 3.5, dash: 11, speed: 17, width: 1.9, windup: 0.9, recover: 1.1, damage: 1.5,
  heavy: true, knockback: 6, stagger: 22, cooldown: 4.5, weight: 1.4 };

const MM_HIEB = { id: 'wurzelhieb', kind: 'melee', range: 3, reach: 4.2, arc: 2.5, windup: 0.9, recover: 1.2, damage: 1.2, heavy: true, knockback: 6,
  stagger: 20, clip: 'sweep', cooldown: 2.5, step: 0.4, dmgKind: 'nature' };
const MM_PEITSCHE = { id: 'wurzelpeitsche', kind: 'lines', range: 17, minRange: 2.5, count: 3, fan: 0.7, length: 15, width: 1.5, windup: 1.1,
  recover: 1.2, damage: 1.3, dmgKind: 'nature', status: SNARE, clip: 'roots', fx: 'magic_nature', color: 0x9fd24a, cooldown: 5, weight: 1.3 };
const MM_SPOREN = { id: 'sporenwolke', kind: 'zone', range: 18, zone: SPORE_POOL, count: 2, spread: 4.5, windup: 1.0, recover: 0.9, clip: 'spores',
  sfx: 'spell_nature', cooldown: 9 };
const MM_TAUCHEN = { id: 'abtauchen', kind: 'blink', windup: 0.9, mode: 'away', dist: 6.5, trigger: 99, recover: 0.9, fx: 'splash', sfx: 'step_water',
  rehome: true };

const VG_TANZ = { id: 'klingentanz', kind: 'melee', range: 2, reach: 2.6, arc: 1.7, windup: 0.5, gap: 0.46, recover: 0.9, cooldown: 2, step: 1.3,
  hits: [{ clip: 'attack1', damage: 0.8 }, { clip: 'twin', damage: 0.8 }, { clip: 'thrust', damage: 1.2, arc: 1, reach: 3, stagger: 16 }] };
const VG_FINTE = { id: 'finte', kind: 'melee', range: 2.4, reach: 2.9, arc: 1.4, recover: 1, cooldown: 5, vsBlock: 2.5, step: 1,
  hits: [{ clip: 'attack1', windup: 0.4, feint: true }, { clip: 'thrust', windup: 0.55, damage: 1.6, heavy: true, stagger: 24, knockback: 4 }] };
const VG_AUSFALL = { id: 'ausfall', kind: 'lunge', range: 9, minRange: 3.2, dash: 10, speed: 21, width: 1.3, windup: 0.55, recover: 1, damage: 1.4,
  clip: 'thrust', hop: 0.1, stagger: 16, knockback: 3, cooldown: 4 };
const VG_MESSER = { id: 'wurfmesser', kind: 'fan', range: 15, minRange: 5, projectile: 'bolt', speed: 24, count: 3, arc: 0.5, windup: 0.6,
  recover: 0.7, damage: 0.7, clip: 'throw', cooldown: 6 };
const VG_RAUCH = { id: 'rauchbombe', kind: 'backstab', range: 14, first: 4, fade: 0.6, windup: 0.5, reach: 2.9, recover: 1.1, damage: 1.7,
  clip: 'thrust', heavy: true, stagger: 24, cooldown: 9 };

const SW_FAUST = { id: 'hammerfaust', kind: 'slam', range: 3.8, offset: 2.5, r: 3.1, windup: 1.2, recover: 1.5, damage: 1.7, heavy: true, stagger: 34,
  knockback: 6, clip: 'slam', zone: FIRE_POOL, fx: 'fire', ringColor: 0xff8a3a, cooldown: 3.5, gain: 22, shake: 0.6 };
const SW_HIEB = { id: 'schlackenhieb', kind: 'melee', range: 3, reach: 4.1, arc: 2.6, windup: 0.9, recover: 1.2, damage: 1.2, heavy: true, knockback: 6,
  stagger: 22, clip: 'sweep', cooldown: 2.5, step: 0.8, gain: 12 };
const SW_ATEM = { id: 'glutatem', kind: 'slam', range: 7, minRange: 1.5, shape: 'cone', arc: 1.0, r: 8.5, windup: 1.3, recover: 1.5, damage: 1.4,
  dmgKind: 'fire', status: BURN, knockback: 2, stagger: 14, clip: 'breath', fx: 'fire', sfx: 'spell_fire', color: 0xff7a2a, cooldown: 8, gain: 28 };
const SW_WALZE = { id: 'walze', kind: 'charge', range: 16, weight: 0.45, dash: 17, speed: 11.5, width: 2.6, windup: 1.1, recover: 1.4, damage: 1.6,
  heavy: true, knockback: 8, stagger: 30, runClip: 'charge', stumble: 2, cooldown: 9, gain: 20 };
const SW_HITZE = { id: 'ueberhitzt', kind: 'expose', dur: 5.5, mul: 2.8, fx: 'smoke', glow: 3.2 };

const KW_STURZ = { id: 'sturzflug', kind: 'dive', when: 'air', range: 17, minRange: 4, dash: 15, speed: 18, width: 2.2, windup: 0.9, recover: 0.9,
  damage: 1.5, heavy: true, knockback: 6, stagger: 22, cooldown: 4, low: 2.4, gain: 24, weight: 1.5 };
const KW_FEDERN = { id: 'federfaecher', kind: 'fan', when: 'air', range: 19, minRange: 4, projectile: 'thorn', speed: 20, count: 5, arc: 0.9,
  windup: 0.8, recover: 0.8, damage: 0.7, clip: 'gust', sfx: 'wind_gust', cooldown: 5, gain: 16 };
const KW_BOE = { id: 'sturmboe', kind: 'gust', range: 5, r: 9, force: 10, damage: 0.5, windup: 0.95, recover: 0.8, clip: 'gust', cooldown: 8,
  gain: 12, fx: 'feathers' };
const KW_KRALLEN = { id: 'krallenhieb', kind: 'melee', when: 'ground', range: 2.2, reach: 3.1, arc: 2, windup: 0.5, gap: 0.46, recover: 0.9,
  cooldown: 1.6, step: 1.2, hits: [{ clip: 'talon', damage: 0.9, status: BLEED }, { clip: 'talon', damage: 1.1, stagger: 14 }] };
const KW_KREISCHEN = { id: 'kreischen', kind: 'slam', when: 'ground', range: 4.5, r: 5.5, windup: 0.9, recover: 1.1, damage: 1, status: WEAK,
  knockback: 7, stagger: 20, clip: 'screech', sfx: 'harpy_cry', fx: 'feathers', ringColor: 0xcfe2ff, cooldown: 6 };

const AV_KOLBEN = { id: 'streitkolben', kind: 'melee', range: 2.6, reach: 3.3, arc: 2, windup: 0.9, gap: 0.7, recover: 1.1, cooldown: 1.8, step: 1.1,
  hits: [{ clip: 'attack1', damage: 1.2, heavy: true, stagger: 18 }, { clip: 'sweep', damage: 1, arc: 2.8, knockback: 5 }] };
const AV_STOSS = { id: 'vogtstoss', kind: 'melee', range: 3.6, minRange: 1.2, reach: 4.3, arc: 0.8, windup: 0.9, recover: 1.1, damage: 1.4, heavy: true,
  stagger: 22, knockback: 5, clip: 'thrust', cooldown: 4, step: 1.6 };
const AV_WELLE = { id: 'aschewelle', kind: 'rings', range: 13, count: 1, r0: 2.5, r1: 15, speed: 8.5, width: 1.4, windup: 1.1, recover: 1.3,
  damage: 1.2, dmgKind: 'fire', knockback: 5, stagger: 18, clip: 'slam', color: 0xd8b49a, fx: 'ash_puff', cooldown: 7, weight: 1.2 };

const NW_STICH = { id: 'fadenstich', kind: 'melee', range: 2.4, reach: 3.3, arc: 1.2, windup: 0.6, recover: 1, damage: 1.1, dmgKind: 'shadow',
  stagger: 14, knockback: 4, clip: 'thrust', cooldown: 2.5, step: 0.6 };
const NW_LANZEN = { id: 'schattenlanzen', kind: 'volley', range: 19, minRange: 3, projectile: 'shadow', speed: 12, count: 3, gap: 0.35, homing: 1.2,
  windup: 0.8, recover: 0.9, damage: 0.8, cooldown: 4, weight: 1.3 };
const NW_STRAHL = { id: 'webstrahl', kind: 'beam', range: 16, minRange: 2, count: 1, sweep: 1.4, dur: 2.2, length: 17, width: 0.9, windup: 1.0,
  recover: 1.2, damage: 0.42, status: WEAK, clip: 'web', mark: 'start', cooldown: 9 };
const NW_SCHLEIER = { id: 'schleier', kind: 'blink', windup: 0.35, mode: 'away', dist: 11, trigger: 4.2, recover: 0.3, range: 4.2, cooldown: 6 };
const NW_FESSEL = { id: 'fadenfessel', kind: 'reel', aim: 'milo', range: 40, windup: 1.1, dur: 5, force: 2.8, breakDamage: 0.035, damage: 0.32,
  recover: 1.2, clip: 'cast', cooldown: 20, first: 9, say: 'Komm, kleines Licht. In mein Netz.' };

const FK_FAUST = { id: 'eisfaust', kind: 'slam', range: 4, offset: 2.7, r: 3.3, windup: 1.25, recover: 1.6, damage: 1.8, heavy: true, stagger: 36,
  knockback: 7, clip: 'slam', zone: FROST_POOL, fx: 'frost', ringColor: 0xbfe6ff, cooldown: 3.5, shake: 0.7 };
const FK_SCHWUNG = { id: 'eisschwung', kind: 'melee', range: 3.2, reach: 4.5, arc: 2.6, windup: 0.95, recover: 1.3, damage: 1.2, heavy: true,
  knockback: 7, stagger: 22, clip: 'sweep', status: CHILL, cooldown: 2.5, step: 0.8 };
const FK_STAMPFER = { id: 'stampfer', kind: 'rings', range: 11, count: 1, r0: 3, r1: 14, speed: 7.5, width: 1.5, windup: 1.1, recover: 1.4, damage: 1.2,
  status: CHILL, knockback: 4, stagger: 18, clip: 'stomp', color: 0xbfe6ff, fx: 'snow_puff', cooldown: 7 };
const FK_STACHEL = { id: 'eisstachel', kind: 'lines', range: 17, minRange: 3, count: 3, fan: 0.6, length: 16, width: 1.6, windup: 1.1, recover: 1.3,
  damage: 1.4, dmgKind: 'frost', status: CHILL, clip: 'slam', fx: 'frost', sfx: 'spell_frost', color: 0x9fd4ff, cooldown: 6, weight: 1.2 };

const VH_FOLGE = { id: 'klingenfolge', kind: 'melee', range: 2.2, reach: 2.9, arc: 1.8, windup: 0.5, gap: 0.46, recover: 0.9, cooldown: 2, step: 1.3,
  hits: [{ clip: 'attack1', damage: 0.9 }, { clip: 'attack2', damage: 0.9 }, { clip: 'thrust', damage: 1.3, arc: 1, reach: 3.3, stagger: 18, dmgKind: 'shadow' }] };
const VH_FINTE = { id: 'truglicht', kind: 'melee', range: 2.6, reach: 3, arc: 1.5, recover: 1, cooldown: 6, vsBlock: 2.5, step: 1,
  hits: [{ clip: 'attack1', windup: 0.4, feint: true }, { clip: 'attack2', windup: 0.35, feint: true },
    { clip: 'thrust', windup: 0.55, damage: 1.7, heavy: true, stagger: 26, knockback: 5, dmgKind: 'shadow' }] };
const VH_STOSS = { id: 'daemmerstoss', kind: 'lunge', range: 10, minRange: 3.5, dash: 11, speed: 22, width: 1.4, windup: 0.6, recover: 1, damage: 1.5,
  dmgKind: 'shadow', clip: 'thrust', hop: 0.1, stagger: 18, knockback: 4, cooldown: 5 };
const VH_LANZE = { id: 'schattenlanze', kind: 'volley', range: 18, minRange: 5, projectile: 'shadow', speed: 14, count: 2, gap: 0.3, homing: 1,
  windup: 0.7, recover: 0.8, damage: 0.9, clip: 'lance', cooldown: 6 };
const VH_SCHRITT = { id: 'schattenschritt', kind: 'backstab', range: 15, minRange: 3, fade: 0.5, windup: 0.5, reach: 3, recover: 1.1, damage: 1.6,
  dmgKind: 'shadow', clip: 'thrust', heavy: true, stagger: 22, cooldown: 11 };
const VH_FLUCHT = { id: 'entrueckung', kind: 'blink', windup: 0.3, mode: 'away', dist: 12, trigger: 3.6, recover: 0.3, range: 3.6, cooldown: 7 };
const VH_SPIRALE = { id: 'daemmerspirale', kind: 'spiral', range: 20, projectile: 'shadow', speed: 8.5, arms: 3, shots: 14, gap: 0.24, turn: 0.42,
  windup: 1.0, recover: 1.3, damage: 0.8, clip: 'summon', cooldown: 11 };
const VH_TEICHE = { id: 'daemmerteiche', kind: 'zone', range: 22, zone: DUSK_POOL, count: 3, spread: 5, windup: 1.0, recover: 0.8, clip: 'lance',
  cooldown: 12 };

/**
 * Boss registry. Stats are level-1 values (scaled like enemies with the chapter's enemy level).
 * Fields beyond an enemy type: title, arena (m), move, pref, intro (lines for the dialogue before the fight; the
 * boss's own line doubles as its opening bark when no story announces the fight), hint (said by Milo), death, music, taken,
 * flight {low, groundTime, crash}, meter {max, act?, glow?}, resurface, phases:[{hpBelow, name, move?, pref?, speed?,
 * atk?, rest?, taken?, guard?, stalk?, enter?:{say, clip, form, glow, clear, summon, env, air}, patterns:[…]}].
 * @type {Object<string, object>}
 */
export const BOSSES = {
  haeuptling: {
    id: 'haeuptling', typeId: 'haeuptling', name: 'Knochenknacker', title: 'Häuptling der Fahlwichte', model: 'haeuptling', ai: 'boss', boss: true, fahl: true,
    hp: 3300, atk: 9.5, def: 3, speed: 3.1, poise: 80, xp: 120, gold: 60, loot: ['weapon_t1', 'armor_t1'],
    arena: 22, move: 'chase', rest: 0.8, voice: 'brute_roar', deathFx: 'shadow', music: 'boss',
    intro: [{ who: 'haeuptling', text: 'Knochenknacker knackt euch! Knack, knack!' }],
    hint: 'Wenn er ausholt, weg da! Danach ist er langsam!',
    death: 'Knack …',
    phases: [
      { hpBelow: 1, name: 'Der Häuptling', patterns: [
        HK_HIEB, HK_BRECHER, HK_RUND, HK_LAUF,
        { id: 'wichtruf', kind: 'summon', range: 30, type: 'wicht', count: 2, max: 3, windup: 1.2, recover: 0.9, clip: 'summon', sfx: 'brute_roar',
          cooldown: 18, first: 7 },
      ] },
      { hpBelow: 0.5, name: 'Blutrausch', speed: 1.2, rest: 0.55, enter: { say: 'Knochenknacker zerbricht euch ALLE!', glow: 1.6 }, patterns: [
        HK_HIEB, HK_BRECHER, HK_RUND,
        { id: 'schaedelsprung', kind: 'leap', range: 13, r: 3.5, dash: 12, windup: 0.9, air: 0.6, recover: 1.6, damage: 1.8, heavy: true,
          stagger: 34, knockback: 7, cooldown: 8, first: 3, weight: 1.4 },
        { ...HK_LAUF, cooldown: 8 },
        { id: 'wichtruf', kind: 'summon', range: 30, types: ['wicht', 'wicht_speer'], count: 3, max: 4, windup: 1.1, recover: 0.9, clip: 'summon',
          sfx: 'brute_roar', cooldown: 18, first: 3 },
      ] },
    ],
  },

  grauzahn: {
    id: 'grauzahn', typeId: 'grauzahn', name: 'Grauzahn', title: 'Der Rudelvater', model: 'grauzahn', ai: 'boss', boss: true, fahl: true,
    hp: 4300, atk: 7.6, def: 2, speed: 6.6, poise: 70, xp: 150, gold: 70, loot: ['claw_alpha'],
    arena: 24, move: 'circle', pref: 5, rest: 0.75, voice: 'wolf_growl', deathFx: 'shadow', music: 'boss',
    intro: [{ who: 'milo', text: 'Das ist kein Wolf mehr. Das ist ein Albtraum mit Fell.' }],
    hint: 'Er springt immer in gerader Linie – weich zur Seite aus!',
    phases: [
      { hpBelow: 1, name: 'Der Rudelvater', patterns: [
        GZ_BISS, GZ_DOPPEL, GZ_SPRUNG,
        { id: 'geheul', kind: 'summon', range: 30, type: 'fahlwolf', count: 2, max: 2, windup: 1.3, recover: 0.8, clip: 'howl', sfx: 'howl',
          cooldown: 22, first: 9, armor: true },
      ] },
      { hpBelow: 0.6, name: 'Die Jagd', stalk: 0.3, rest: 0.65, enter: { say: null, clip: 'howl' }, patterns: [
        GZ_BISS, GZ_DOPPEL,
        { ...GZ_SPRUNG, id: 'doppelsprung', minRange: 1.5, first: 5, then: { ...GZ_SPRUNG, id: 'nachsprung', windup: 0.9 }, cooldown: 6 },
        { id: 'hinterhalt', kind: 'backstab', range: 16, minRange: 3, fade: 0.7, windup: 0.6, reach: 3, recover: 1.2, damage: 1.6, clip: 'bite',
          heavy: true, status: BLEED, stagger: 24, cooldown: 8, weight: 1.5 },
        { id: 'geheul', kind: 'summon', range: 30, type: 'fahlwolf', count: 2, max: 2, windup: 1.2, recover: 0.8, clip: 'howl', sfx: 'howl',
          cooldown: 24, first: 12, armor: true },
      ] },
      { hpBelow: 0.28, name: 'Blutmond', atk: 1.2, speed: 1.15, rest: 0.55, enter: { clip: 'howl', glow: 2 }, patterns: [
        GZ_BISS,
        { id: 'zerfleischen', kind: 'melee', range: 2, reach: 2.8, arc: 1.7, windup: 0.5, gap: 0.46, recover: 1.1, cooldown: 3, step: 1.5,
          hits: [{ clip: 'swipe', damage: 0.8 }, { clip: 'bite', damage: 0.9 }, { clip: 'swipe', damage: 0.8 }, { clip: 'bite', damage: 1.3, status: BLEED, stagger: 18 }] },
        { ...GZ_SPRUNG, cooldown: 3.5 },
        { id: 'raserei', kind: 'charge', range: 15, weight: 0.45, dash: 15, speed: 16, width: 2.2, windup: 0.95, recover: 1.2, damage: 1.5, heavy: true,
          knockback: 8, stagger: 24, runClip: 'charge', windClip: 'roar', stumble: 1.6, cooldown: 7 },
        { id: 'hinterhalt', kind: 'backstab', range: 16, minRange: 3, fade: 0.6, windup: 0.6, reach: 3, recover: 1.1, damage: 1.6, clip: 'bite',
          heavy: true, status: BLEED, stagger: 24, cooldown: 9 },
      ] },
    ],
  },

  moormutter: {
    id: 'moormutter', typeId: 'moormutter', name: 'Die Moormutter', title: 'Das Herz der Moorwacht', model: 'moormutter', ai: 'boss', boss: true,
    hp: 4600, atk: 10.2, def: 6, speed: 1.7, poise: 150, xp: 190, gold: 80, loot: ['weapon_t2', 'armor_t1'],
    arena: 22, move: 'anchor', roam: 3, pref: [0, 11], rest: 0.9, voice: 'brute_roar', deathFx: 'magic_nature', music: 'boss',
    resist: { fire: 1.4, nature: 0.5 }, statusImmune: { root: true }, knockResist: 0.95, resurface: MM_TAUCHEN,
    intro: [{ who: 'moormutter', text: 'Alles kehrt heim ins Moor. Auch ihr.' }],
    hint: 'Raus aus den Sporen! Und wenn sie zieht – lauf dagegen an!',
    phases: [
      { hpBelow: 1, name: 'Das Herz des Moors', patterns: [
        MM_HIEB, MM_PEITSCHE, MM_SPOREN,
        { id: 'moorbrut', kind: 'summon', range: 30, type: 'moorkriecher', count: 2, max: 3, windup: 1.2, recover: 0.9, clip: 'summon',
          sfx: 'spell_nature', cooldown: 20, first: 8 },
      ] },
      { hpBelow: 0.6, name: 'Der Sog', rest: 0.75, enter: { say: 'Kommt näher. Mir ist so kalt.' }, patterns: [
        MM_HIEB, MM_PEITSCHE, MM_SPOREN,
        { id: 'sog', kind: 'gust', mode: 'pull', range: 14, r: 14, force: 5.6, dur: 2.6, windup: 0.95, recover: 0.2, clip: 'summon',
          fx: 'leaves', cooldown: 13, first: 3, weight: 1.6,
          then: { id: 'umschlingen', kind: 'slam', r: 5, windup: 0.9, recover: 1.6, damage: 1.9, dmgKind: 'nature', heavy: true, stagger: 34,
            knockback: 8, clip: 'slam', fx: 'splash', ringColor: 0x9fd24a } },
        { id: 'irrlichter', kind: 'summon', range: 30, type: 'irrlicht', count: 2, max: 3, windup: 1.1, recover: 0.8, clip: 'summon',
          sfx: 'ghost_wail', cooldown: 16, first: 5 },
      ] },
      { hpBelow: 0.3, name: 'Fäulnis', rest: 0.6, atk: 1.1, enter: { say: 'NIE … WIEDER … KALT!', glow: 1.8 }, patterns: [
        MM_HIEB,
        { ...MM_PEITSCHE, id: 'wurzelsturm', count: 3, waves: 3, waveGap: 0.8, follow: true, cooldown: 7 },
        { id: 'wurzelstern', kind: 'lines', range: 12, count: 7, fan: TAU, length: 13, width: 1.5, waves: 2, waveGap: 1.0, windup: 1.2, recover: 1.4,
          damage: 1.4, dmgKind: 'nature', status: SNARE, clip: 'roots', fx: 'magic_nature', color: 0x9fd24a, cooldown: 9 },
        { ...MM_SPOREN, count: 3, cooldown: 8 },
        { id: 'sog', kind: 'gust', mode: 'pull', range: 14, r: 14, force: 6.2, dur: 2.6, windup: 0.95, recover: 0.2, clip: 'summon',
          fx: 'leaves', cooldown: 12, first: 3, weight: 1.4,
          then: { id: 'umschlingen', kind: 'slam', r: 5, windup: 0.9, recover: 1.5, damage: 1.9, dmgKind: 'nature', heavy: true, stagger: 34,
            knockback: 8, clip: 'slam', fx: 'splash', ringColor: 0x9fd24a } },
        { id: 'moorbrut', kind: 'summon', range: 30, types: ['moorkriecher', 'irrlicht'], count: 2, max: 3, windup: 1.1, recover: 0.8, clip: 'summon',
          sfx: 'spell_nature', cooldown: 20, first: 6 },
      ] },
    ],
  },

  varga: {
    id: 'varga', typeId: 'varga', name: 'Hauptfrau Varga Rotdorn', title: 'Herrin der Rotdorn-Bande', model: 'varga', ai: 'boss', boss: true,
    hp: 6700, atk: 7.2, def: 6, speed: 5.3, poise: 75, xp: 230, gold: 110, loot: ['band_blood'],
    arena: 22, move: 'duel', rest: 0.9, voice: null, deathFx: 'dust', music: 'boss',
    guard: { power: 0.75, arc: 2.4, stamina: 60, cost: 0.9 },
    intro: [{ who: 'varga', text: 'Schöne Laterne. Die nehm ich mir – und eure Köpfe dazu.' }],
    hint: 'Sie blockt fast alles! Warte, bis sie selbst zuschlägt!',
    death: 'Schluss. Ich hab genug.',
    phases: [
      { hpBelow: 1, name: 'Die Hauptfrau', patterns: [VG_TANZ, VG_FINTE, VG_AUSFALL, VG_MESSER] },
      { hpBelow: 0.62, name: 'Rauch und Stahl', rest: 0.8, enter: { say: 'Hanne! Ein Warnschuss. Oder zehn.', clip: 'roar' }, patterns: [
        VG_TANZ, VG_FINTE, VG_AUSFALL, VG_RAUCH,
        { id: 'armbrustsalve', kind: 'barrage', range: 30, count: 6, gap: 0.38, r: 1.7, warn: 1.0, mode: 'track', visual: 'bolt', damage: 1,
          stagger: 12, knockback: 2, windup: 0.6, recover: 0.4, clip: 'roar', hitSfx: 'arrow_hit', fx: 'dust', cooldown: 13, first: 2 },
      ] },
      { hpBelow: 0.3, name: 'Letztes Gefecht', guard: false, atk: 1.15, speed: 1.15, rest: 0.6, enter: { say: 'Dann eben ohne Deckung!', glow: 1.5 }, patterns: [
        { ...VG_TANZ, id: 'klingensturm', cooldown: 2.5,
          hits: [{ clip: 'attack1', damage: 0.8 }, { clip: 'twin', damage: 0.8 }, { clip: 'attack1', damage: 0.8 }, { clip: 'twin', damage: 0.8 },
            { clip: 'thrust', damage: 1.3, arc: 1, reach: 3, stagger: 18 }] },
        VG_FINTE, VG_AUSFALL,
        { ...VG_RAUCH, cooldown: 7, then: { ...VG_AUSFALL, id: 'nachsetzen', windup: 0.6 } },
        { id: 'todessprung', kind: 'leap', range: 12, minRange: 4, r: 3, dash: 11, windup: 0.9, air: 0.5, recover: 1.3, damage: 1.7, heavy: true,
          stagger: 28, knockback: 6, clip: 'leap', fx: 'dust', cooldown: 8 },
        { id: 'armbrustsalve', kind: 'barrage', range: 30, count: 8, gap: 0.32, r: 1.7, warn: 0.95, mode: 'track', visual: 'bolt', damage: 1,
          stagger: 12, knockback: 2, windup: 0.6, recover: 0.4, clip: 'roar', hitSfx: 'arrow_hit', fx: 'dust', cooldown: 12, first: 4 },
      ] },
    ],
  },

  schlackenwaechter: {
    id: 'schlackenwaechter', typeId: 'schlackenwaechter', name: 'Der Schlackenwächter', title: 'Hüter von Tiefenhall', model: 'schlackenwaechter', ai: 'boss', boss: true,
    hp: 3250, atk: 10.8, def: 12, speed: 2.5, poise: 220, xp: 270, gold: 120, loot: ['weapon_t3', 'armor_t2'],
    arena: 24, move: 'chase', rest: 0.9, voice: 'golem_stomp', hitSfx: 'hit_stone', deathFx: 'rock_debris', music: 'boss',
    resist: { fire: 0.3, frost: 1.5 }, statusImmune: { burn: true, bleed: true }, knockResist: 0.97,
    taken: 0.5, meter: { max: 100, act: SW_HITZE, glow: 1.6 },
    intro: [{ who: 'milo', text: 'Der Schlackenhaufen da … der hat sich gerade bewegt!' }],
    hint: 'Seine Schale ist zu hart! Aber er glüht immer heller – wenn er überhitzt, schlag zu!',
    phases: [
      { hpBelow: 1, name: 'Der Wächter', patterns: [SW_FAUST, SW_HIEB, SW_ATEM, SW_WALZE] },
      { hpBelow: 0.5, name: 'Kernschmelze', rest: 0.7, speed: 1.15, enter: { glow: 1.5, clip: 'roar' }, patterns: [
        SW_FAUST, SW_HIEB, SW_ATEM, SW_WALZE,
        { id: 'schlackenregen', kind: 'barrage', range: 30, count: 7, gap: 0.3, r: 2.2, warn: 1.3, mode: 'random', spread: 7, visual: 'fireball',
          damage: 1.2, dmgKind: 'fire', status: BURN, zone: { type: 'fire', r: 1.8, dur: 5, dps: 0.4 }, windup: 1.0, recover: 0.8, clip: 'roar',
          fx: 'fire', hitSfx: 'explosion', color: 0xff7a2a, cooldown: 12, first: 2, gain: 26 },
        { id: 'schmiedebeben', kind: 'rings', range: 11, count: 2, gap: 0.9, r0: 3, r1: 14, speed: 8, width: 1.5, windup: 1.1, recover: 1.4,
          damage: 1.2, dmgKind: 'fire', knockback: 5, stagger: 20, clip: 'stomp', color: 0xff8a3a, fx: 'fire', cooldown: 10, gain: 24 },
      ] },
    ],
  },

  kreischwind: {
    id: 'kreischwind', typeId: 'kreischwind', name: 'Kreischwind', title: 'Königin der Sturmharpyien', model: 'kreischwind', ai: 'boss', boss: true,
    hp: 2850, atk: 10, def: 3, speed: 6.6, poise: 85, xp: 310, gold: 130, loot: ['weapon_t3', 'armor_t2'],
    arena: 26, pref: 7, rest: 1.0, voice: 'harpy_cry', deathFx: 'feathers', music: 'boss', hover: 4.6,
    flight: { low: 0.5, groundTime: 9, crash: { time: 7, stagger: 2.4, mul: 1.4 } }, meter: { max: 100 },
    intro: [{ who: 'milo', text: 'Da oben! Oh nein, die ist ja riesig!' }],
    hint: 'Nach dem Sturzflug ist sie tief! Hol sie vom Himmel!',
    phases: [
      { hpBelow: 1, name: 'Die Königin', patterns: [KW_STURZ, KW_FEDERN, KW_BOE, KW_KRALLEN, KW_KREISCHEN] },
      { hpBelow: 0.6, name: 'Sturmbrut', rest: 0.9, enter: { clip: 'screech', air: true }, patterns: [
        { ...KW_STURZ, id: 'doppelsturz', then: { ...KW_STURZ, id: 'wendesturz', windup: 0.9 }, cooldown: 6 },
        KW_FEDERN, KW_BOE, KW_KRALLEN, KW_KREISCHEN,
        { id: 'sturmbrut', kind: 'summon', range: 40, type: 'harpyie', count: 2, max: 2, windup: 1.1, recover: 0.8, clip: 'screech',
          sfx: 'harpy_cry', cooldown: 24, first: 2 },
        { id: 'federregen', kind: 'barrage', when: 'air', range: 30, count: 8, gap: 0.28, r: 1.8, warn: 1.1, mode: 'random', spread: 6, visual: 'thorn',
          damage: 0.9, status: BLEED, windup: 0.8, recover: 0.6, clip: 'storm', fx: 'feathers', hitSfx: 'arrow_hit', cooldown: 11, gain: 20 },
      ] },
      { hpBelow: 0.3, name: 'Orkan', rest: 0.7, atk: 1.15, enter: { clip: 'screech', air: true, glow: 1.6 }, patterns: [
        { ...KW_STURZ, id: 'doppelsturz', then: { ...KW_STURZ, id: 'wendesturz', windup: 0.9 }, cooldown: 5 },
        KW_FEDERN, KW_BOE, KW_KRALLEN, KW_KREISCHEN,
        { id: 'orkan', kind: 'gust', mode: 'pull', when: 'air', range: 15, r: 15, force: 5.6, dur: 2.6, windup: 0.9, recover: 0.2, clip: 'storm',
          fx: 'feathers', color: 0xcfe2ff, cooldown: 13, first: 2, gain: 26,
          then: { id: 'federsturm', kind: 'barrage', count: 9, gap: 0.12, r: 2.1, warn: 1.0, mode: 'random', spread: 5.5, visual: 'thorn', damage: 0.9,
            status: BLEED, windup: 0.4, recover: 0.8, clip: 'screech', fx: 'feathers', hitSfx: 'arrow_hit' } },
        { id: 'federregen', kind: 'barrage', when: 'air', range: 30, count: 10, gap: 0.25, r: 1.8, warn: 1.0, mode: 'random', spread: 7, visual: 'thorn',
          damage: 0.9, status: BLEED, windup: 0.8, recover: 0.6, clip: 'storm', fx: 'feathers', hitSfx: 'arrow_hit', cooldown: 10, gain: 20 },
      ] },
    ],
  },

  aschenvogt: {
    id: 'aschenvogt', typeId: 'aschenvogt', name: 'Der Aschenvogt', title: 'Vogt von Aldenthal', model: 'aschenvogt', ai: 'boss', boss: true, fahl: true,
    hp: 6300, atk: 9, def: 9, speed: 3.5, poise: 150, xp: 360, gold: 150, loot: ['feather_ash'],
    arena: 24, move: 'chase', rest: 0.85, voice: 'brute_roar', hitSfx: 'hit_metal', deathFx: 'ash_puff', music: 'boss',
    resist: { fire: 0.5, light: 1.3 }, statusImmune: { burn: true }, knockResist: 0.9,
    intro: [{ who: 'aschenvogt', text: 'Aldenthal brannte, weil ich es befahl. Kniet in seiner Asche.' }],
    hint: 'Die Aschewellen – roll hindurch, nicht davor weg!',
    death: 'Endlich … erlischt … die Glut …',
    phases: [
      { hpBelow: 1, name: 'Der Vogt', patterns: [
        AV_KOLBEN, AV_STOSS, AV_WELLE,
        { id: 'erwecken', kind: 'summon', range: 30, type: 'russling', count: 3, max: 3, windup: 1.2, recover: 0.9, clip: 'summon', cooldown: 20,
          first: 9 },
      ] },
      { hpBelow: 0.6, name: 'Asche zu Asche', rest: 0.75, enter: { say: 'Erhebt euch, meine Getreuen!', summon: { type: 'aschenritter', count: 1, radius: 5 } }, patterns: [
        AV_KOLBEN, AV_STOSS,
        { ...AV_WELLE, id: 'aschesturm', count: 3, gap: 0.95, cooldown: 9 },
        { id: 'vogtsritt', kind: 'charge', range: 16, weight: 0.45, dash: 16, speed: 13.5, width: 2.2, windup: 1.0, recover: 1.3, damage: 1.6,
          heavy: true, knockback: 8, stagger: 28, runClip: 'charge', stumble: 1.8, cooldown: 10 },
        { id: 'glutasche', kind: 'zone', range: 14, zone: FIRE_POOL, count: 4, at: 'around', spread: 6, windup: 1.0, recover: 0.9, clip: 'summon',
          sfx: 'spell_fire', cooldown: 14 },
        { id: 'erwecken', kind: 'summon', range: 30, type: 'russling', count: 3, max: 4, windup: 1.2, recover: 0.9, clip: 'summon', cooldown: 22,
          first: 10 },
      ] },
      { hpBelow: 0.3, name: 'Letzte Glut', atk: 1.15, speed: 1.15, rest: 0.6, enter: { say: 'ICH BIN ALDENTHAL!', glow: 2.2 }, patterns: [
        AV_KOLBEN, AV_STOSS,
        { ...AV_WELLE, id: 'aschesturm', count: 4, gap: 0.8, cooldown: 8 },
        { id: 'richtspruch', kind: 'slam', range: 4.5, offset: 2.6, r: 3.6, windup: 1.1, recover: 1.5, damage: 2, heavy: true, stagger: 36, knockback: 7,
          clip: 'slam', zone: FIRE_POOL, wave: { r0: 2, r1: 11, speed: 9, damage: 1, dmgKind: 'fire', color: 0xd8b49a }, fx: 'ash_puff', cooldown: 6 },
        { id: 'vogtsritt', kind: 'charge', range: 16, weight: 0.45, dash: 16, speed: 14.5, width: 2.2, windup: 0.9, recover: 1.2, damage: 1.6,
          heavy: true, knockback: 8, stagger: 28, runClip: 'charge', stumble: 1.8, cooldown: 8 },
        { id: 'glutasche', kind: 'zone', range: 14, zone: FIRE_POOL, count: 5, at: 'around', spread: 6.5, windup: 0.9, recover: 0.8, clip: 'summon',
          sfx: 'spell_fire', cooldown: 12 },
      ] },
    ],
  },

  nachtweberin: {
    id: 'nachtweberin', typeId: 'nachtweberin', name: 'Die Nachtweberin', title: 'Spinnerin der Dämmerfäden', model: 'nachtweberin', ai: 'boss', boss: true, fahl: true,
    hp: 7000, atk: 10.6, def: 4, speed: 3.8, poise: 85, xp: 410, gold: 160, loot: ['weapon_t4', 'armor_t3'],
    arena: 24, move: 'keepaway', pref: [7, 12], rest: 0.95, voice: 'ghost_wail', deathFx: 'shadow', music: 'boss',
    resist: { shadow: 0.4, light: 1.5 },
    intro: [{ who: 'nachtweberin', text: 'Ein Licht, so klein … Ich webe es in meine Nacht.' }],
    hint: 'Sie will die Laterne! Wenn ihre Fäden mich haben, schlag auf sie ein!',
    death: 'Der Faden … reißt …',
    phases: [
      { hpBelow: 1, name: 'Die Spinnerin', patterns: [NW_STICH, NW_LANZEN, NW_STRAHL, NW_SCHLEIER, NW_FESSEL] },
      { hpBelow: 0.62, name: 'Das Netz', rest: 0.85, enter: { say: 'Dann spinne ich das Netz eben enger.' }, patterns: [
        NW_STICH, NW_LANZEN, NW_SCHLEIER, NW_FESSEL,
        { ...NW_STRAHL, id: 'doppelfaden', count: 2, fan: Math.PI, sweep: 2.2, dur: 3, cooldown: 11 },
        { id: 'schattenteiche', kind: 'zone', range: 20, zone: SHADOW_POOL, count: 3, spread: 4.5, windup: 0.9, recover: 0.8, clip: 'cast',
          cooldown: 10 },
        { id: 'albtraum', kind: 'summon', range: 30, type: 'schattenalb', count: 1, max: 2, windup: 1.1, recover: 0.8, clip: 'summon', cooldown: 24,
          first: 3 },
      ] },
      { hpBelow: 0.3, name: 'Zerrissene Fäden', rest: 0.65, atk: 1.15, enter: { say: 'LASST ES DOCH ENDLICH DUNKEL SEIN!', glow: 2 }, patterns: [
        NW_STICH, NW_LANZEN, { ...NW_FESSEL, cooldown: 16, first: 5, force: 3.2 },
        { ...NW_SCHLEIER, cooldown: 5, then: { id: 'nachtfaecher', kind: 'fan', projectile: 'shadow', speed: 12, count: 5, arc: 1.1, windup: 0.6,
          recover: 0.8, damage: 0.8, clip: 'cast', sfx: 'spell_shadow', color: 0x8a4dff } },
        { ...NW_STRAHL, id: 'netz', count: 3, fan: TAU / 3, sweep: 2.4, dur: 3.4, cooldown: 12 },
        { id: 'fadenwirbel', kind: 'spiral', range: 20, projectile: 'shadow', speed: 8, arms: 2, shots: 12, gap: 0.26, turn: 0.45, windup: 0.9,
          recover: 1.2, damage: 0.8, clip: 'summon', cooldown: 12 },
        { id: 'schattenteiche', kind: 'zone', range: 20, zone: SHADOW_POOL, count: 4, spread: 5, windup: 0.9, recover: 0.8, clip: 'cast',
          cooldown: 9 },
      ] },
    ],
  },

  frostkoloss: {
    id: 'frostkoloss', typeId: 'frostkoloss', name: 'Der Frostkoloss', title: 'Wächter der Fahlen Öde', model: 'frostkoloss', ai: 'boss', boss: true,
    hp: 6300, atk: 13, def: 11, speed: 2.4, poise: 260, xp: 470, gold: 180, loot: ['weapon_t4', 'armor_t3'],
    arena: 26, move: 'chase', rest: 0.95, voice: 'golem_stomp', hitSfx: 'hit_stone', deathFx: 'frost', music: 'boss',
    resist: { frost: 0.2, fire: 1.4 }, statusImmune: { slow: true, frozen: true }, knockResist: 0.97,
    intro: [{ who: 'milo', text: 'Sag mir bitte, dass der Eisberg nicht gerade aufgestanden ist.' }],
    hint: 'Er ist langsam! Bleib hinter ihm – und raus aus dem Eis!',
    phases: [
      { hpBelow: 1, name: 'Der Wächter', patterns: [FK_FAUST, FK_SCHWUNG, FK_STAMPFER, FK_STACHEL] },
      { hpBelow: 0.6, name: 'Schneesturm', rest: 0.85, enter: { clip: 'roar', env: { preset: 'blizzard', weather: 'blizzard' } }, patterns: [
        FK_FAUST, FK_SCHWUNG, FK_STAMPFER, FK_STACHEL,
        { id: 'frosthauch', kind: 'slam', range: 8, minRange: 1.5, shape: 'cone', arc: 1.1, r: 9.5, windup: 1.3, recover: 1.5, damage: 1.4,
          dmgKind: 'frost', status: { id: 'slow', dur: 4, power: 0.5 }, knockback: 2, stagger: 14, clip: 'breath', fx: 'frost', sfx: 'spell_frost',
          color: 0x9fd4ff, cooldown: 9 },
        { id: 'eisbrut', kind: 'summon', range: 30, type: 'eisbrut', count: 3, max: 3, windup: 1.2, recover: 0.9, clip: 'roar', sfx: 'spell_frost',
          cooldown: 22, first: 4 },
        { id: 'eisregen', kind: 'barrage', range: 30, count: 7, gap: 0.32, r: 2.2, warn: 1.3, mode: 'random', spread: 7, visual: 'frost', damage: 1.2,
          dmgKind: 'frost', status: CHILL, zone: { type: 'frost', r: 1.8, dur: 6, dps: 0.3 }, windup: 1.0, recover: 0.8, clip: 'roar', fx: 'frost',
          hitSfx: 'spell_frost', color: 0x9fd4ff, cooldown: 13 },
      ] },
      { hpBelow: 0.3, name: 'Kern aus Eis', rest: 0.7, atk: 1.15, speed: 1.2, enter: { clip: 'roar', glow: 2 }, patterns: [
        FK_FAUST, FK_SCHWUNG,
        { ...FK_STAMPFER, id: 'lawinentritt', count: 3, gap: 0.9, cooldown: 9 },
        { id: 'eisstern', kind: 'lines', range: 13, count: 8, fan: TAU, length: 14, width: 1.6, waves: 2, waveGap: 1.0, windup: 1.2, recover: 1.5,
          damage: 1.4, dmgKind: 'frost', status: CHILL, clip: 'slam', fx: 'frost', sfx: 'spell_frost', color: 0x9fd4ff, cooldown: 10, first: 3 },
        { id: 'gletscherlauf', kind: 'charge', range: 17, weight: 0.45, dash: 18, speed: 12.5, width: 2.8, windup: 1.1, recover: 1.4, damage: 1.7,
          heavy: true, knockback: 9, stagger: 30, runClip: 'charge', stumble: 2, cooldown: 9 },
        { id: 'eisregen', kind: 'barrage', range: 30, count: 9, gap: 0.28, r: 2.2, warn: 1.2, mode: 'random', spread: 8, visual: 'frost', damage: 1.2,
          dmgKind: 'frost', status: CHILL, zone: { type: 'frost', r: 1.8, dur: 6, dps: 0.3 }, windup: 1.0, recover: 0.8, clip: 'roar', fx: 'frost',
          hitSfx: 'spell_frost', color: 0x9fd4ff, cooldown: 12 },
      ] },
    ],
  },

  vhar: {
    id: 'vhar', typeId: 'vhar', name: 'Vhar', title: 'Der Dämmerfürst', model: 'vhar', ai: 'boss', boss: true, fahl: true,
    hp: 5500, atk: 12, def: 8, speed: 4.7, poise: 120, xp: 800, gold: 300, loot: ['heart_dusk'],
    arena: 28, move: 'duel', rest: 0.9, voice: null, hitSfx: 'hit_metal', deathFx: 'shadow', music: 'finale',
    resist: { shadow: 0.3, light: 1.4 }, statusImmune: { weaken: true }, knockResist: 0.9,
    guard: { power: 0.7, arc: 2.2, stamina: 70, cost: 0.9 },
    intro: [{ who: 'vhar', text: 'Ihr bringt mir die Herdglut selbst? Wie aufmerksam.' }],
    death: 'So … leise …',
    phases: [
      { hpBelow: 1, name: 'Der Fürst', patterns: [VH_FOLGE, VH_FINTE, VH_STOSS, VH_LANZE, VH_SCHRITT] },
      { hpBelow: 0.66, name: 'Die Finsternis', move: 'keepaway', pref: [6, 11], guard: false, rest: 0.85,
        enter: { say: 'Jedes Feuer, das ich hütete, hat mir jemanden genommen.', form: 2, clear: true, env: { preset: 'gloom' } }, patterns: [
          VH_FOLGE, VH_STOSS, VH_FLUCHT, VH_SPIRALE, VH_TEICHE,
          { id: 'finsternis', kind: 'eclipse', range: 60, r: 40, windup: 3.2, recover: 1.8, damage: 3.2, cooldown: 26, first: 6, weight: 3 },
          { id: 'daemmerstrahl', kind: 'beam', range: 18, minRange: 2, count: 2, fan: Math.PI, sweep: 2.1, dur: 3, length: 20, width: 1, windup: 1.0,
            recover: 1.2, damage: 0.45, clip: 'lance', color: 0x7f8cff, cooldown: 12 },
        ] },
      { hpBelow: 0.33, name: 'Letzte Dämmerung', move: 'keepaway', pref: [5, 10], guard: false, rest: 0.6, atk: 1.15, speed: 1.1,
        enter: { say: 'Nie wieder Feuer! Nirgends!', form: 3, glow: 2.2 }, patterns: [
          VH_FLUCHT, VH_TEICHE,
          { ...VH_FOLGE, id: 'klingenwirbel', cooldown: 3,
            hits: [{ clip: 'attack1', damage: 0.9 }, { clip: 'attack2', damage: 0.9 }, { clip: 'attack1', damage: 0.9 },
              { clip: 'thrust', damage: 1.4, arc: 1, reach: 3.3, stagger: 20, dmgKind: 'shadow' }] },
          { ...VH_SCHRITT, cooldown: 8, then: { ...VH_STOSS, id: 'nachstoss', windup: 0.6 } },
          { ...VH_SPIRALE, arms: 4, shots: 16, gap: 0.22, cooldown: 10 },
          { id: 'finsternis', kind: 'eclipse', range: 60, r: 40, windup: 2.8, recover: 1.6, damage: 3.2, cooldown: 21, first: 8, weight: 3 },
          { id: 'daemmerkreuz', kind: 'beam', range: 18, count: 4, fan: Math.PI / 2, sweep: 1.7, dur: 3.2, length: 20, width: 1, windup: 1.0,
            recover: 1.1, damage: 0.45, clip: 'lance', color: 0x7f8cff, cooldown: 12 },
          { id: 'schattenklingen', kind: 'lines', range: 14, count: 8, fan: TAU, length: 15, width: 1.3, waves: 2, waveGap: 0.9, windup: 1.0,
            recover: 1.2, damage: 1.3, dmgKind: 'shadow', clip: 'summon', fx: 'shadow', sfx: 'spell_shadow', color: 0x8a6bff, cooldown: 9 },
          { id: 'sternenfall', kind: 'barrage', range: 40, count: 10, gap: 0.25, r: 2, warn: 1.1, mode: 'random', spread: 8, visual: 'shadow',
            damage: 1.1, dmgKind: 'shadow', windup: 0.8, recover: 0.6, clip: 'summon', fx: 'shadow', hitSfx: 'spell_shadow', color: 0x8a6bff,
            cooldown: 11 },
        ] },
    ],
  },
};

/**
 * Create a boss. The caller adds it to the game with G.game.addActor.
 * @param {string} id id in BOSSES
 * @param {number} x @param {number} z
 * @param {{level?:number, yaw?:number, aggro?:'idle'|'alert'|'hunt'}} [opts]
 * @returns {Boss}
 */
export function createBoss(id, x, z, opts) {
  const def = BOSSES[id];
  if (!def) throw new Error(`unknown boss "${id}"`);
  return new Boss(def, x, z, opts);
}
