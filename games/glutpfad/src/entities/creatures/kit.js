// Shared helpers for the creature models: palette of the Fahlen, a tiny channel/keyframe kit for non-humanoid
// skeletons, the character object wrapper (§11) for custom rigs and the humanoid registration wrapper.
import * as THREE from '../../three.js';
import { Rig } from '../rig.js';
import { Animator, HUMANOID } from '../anim.js';
import { buildHumanoid, registerModel } from '../characters.js';
import { easeInOut, easeOutCubic } from '../../core/util.js';
import { CREATURE_DIMENSIONS } from './dims.js';

export const DEG = Math.PI / 180;

/** Colours shared by the Fahlen (pale things of the long dusk). */
export const FAHL = {
  skin: 0x8e979d, skinDark: 0x596167, eye: 0xd6efff, crack: 0x9fcdf2, rag: 0x2b2729, ragLight: 0x4a4347, bone: 0xc8c0ac,
  ash: 0x5c5c61, ashDark: 0x2c2c30, ember: 0xff7a2e, violet: 0xb49cff, frost: 0xbfe2f2, frostDeep: 0x6f9db8,
};

/** Arm pose that carries a pole weapon upright beside the body (anim.js' own staff / spear holds lay it flat). */
export const POLE_HOLD = { sh: [0, 0, 0], arm: [-26, 0, 12], fore: [-56, 0, 0], hand: [4, 0, 0], runW: 0.8 };
/** Pole weapon levelled forward, ready to stab. */
export const SPEAR_HOLD = { sh: [0, 0, 0], arm: [-18, 0, 12], fore: [-50, 0, 0], hand: [22, 0, 0], runW: 0.7 };

const EASE = {
  lin: (t) => t, io: easeInOut, out: easeOutCubic, in: (t) => t * t * t,
  snap: (t) => 1 - Math.pow(1 - t, 4), soft: (t) => t * t * (3 - 2 * t),
};

/**
 * Channel helpers for a custom skeleton driven by the generic Animator: joints × 3 Euler angles (radians, YXZ)
 * followed by the root offset in metres and `extra` free channels (read by hooks, e.g. a swell factor).
 * Pose objects use degrees; joints whose name ends in 'R' mirror y and z ("outward" convention, like the humanoid).
 */
export function channelKit(jointNames, extra = 0) {
  const idx = {};
  jointNames.forEach((n, i) => { idx[n] = i; });
  const mirror = jointNames.map((n) => (/R$/.test(n) ? -1 : 1));
  const ROOT = jointNames.length * 3, EXTRA = ROOT + 3, NCH = EXTRA + extra;

  /** Compile {joint:[x,y,z]°, root:[x,y,z] m, extra:[…]} into a channel array. */
  const compile = (obj, out = new Float32Array(NCH)) => {
    out.fill(0);
    for (const key in obj) {
      const v = obj[key];
      if (key === 'root') { out[ROOT] = v[0]; out[ROOT + 1] = v[1]; out[ROOT + 2] = v[2]; continue; }
      if (key === 'extra') { for (let i = 0; i < extra; i++) out[EXTRA + i] = v[i] ?? 0; continue; }
      const j = idx[key];
      if (j === undefined) continue;
      out[j * 3] = v[0] * DEG; out[j * 3 + 1] = (v[1] ?? 0) * DEG * mirror[j]; out[j * 3 + 2] = (v[2] ?? 0) * DEG * mirror[j];
    }
    return out;
  };

  /** Keyframed clip function from [[t01, poseObject, ease?], …]; poses are compiled lazily. */
  const keyframes = (keys) => {
    let times = null, poses = null, eases = null;
    return (ch, t) => {
      if (!times) {
        times = keys.map((k) => k[0]);
        poses = keys.map((k) => compile(k[1]));
        eases = keys.map((k) => EASE[k[2] ?? 'io'] ?? EASE.io);
      }
      const n = times.length;
      if (t <= times[0]) { ch.set(poses[0]); return; }
      if (t >= times[n - 1]) { ch.set(poses[n - 1]); return; }
      let i = 0;
      while (i < n - 2 && t > times[i + 1]) i++;
      const u = eases[i + 1]((t - times[i]) / (times[i + 1] - times[i]));
      const a = poses[i], b = poses[i + 1];
      for (let c = 0; c < NCH; c++) ch[c] = a[c] + (b[c] - a[c]) * u;
    };
  };

  /** Set / add one joint in degrees (mirrored convention). */
  const set = (ch, name, x, y = 0, z = 0) => {
    const j = idx[name], m = mirror[j];
    ch[j * 3] = x * DEG; ch[j * 3 + 1] = y * DEG * m; ch[j * 3 + 2] = z * DEG * m;
  };
  const add = (ch, name, x, y = 0, z = 0) => {
    const j = idx[name], m = mirror[j];
    ch[j * 3] += x * DEG; ch[j * 3 + 1] += y * DEG * m; ch[j * 3 + 2] += z * DEG * m;
  };
  return { idx, ROOT, EXTRA, NCH, compile, keyframes, set, add };
}

/** Clip record for the generic Animator (same shape as the humanoid clips). */
export const clipDef = (dur, fn, o = {}) => ({ dur, fn, loop: false, after: 'idle', marks: {}, ...o });

/**
 * Stride phase 0..1 for procedural gaits of custom rigs (the Animator only advances its own phase for humanoids).
 * Safe to call several times per frame.
 */
export function gaitPhase(A, cadence) {
  const dt = Math.min(0.1, Math.max(0, A.time - (A._gaitT ?? A.time)));
  A._gaitT = A.time;
  A.gait = ((A.gait ?? A.seed) + cadence * dt) % 1;
  return A.gait;
}

const frac = (v) => v - Math.floor(v);
/** Phase helper: value in 0..1 shifted by an offset. */
export const shiftPhase = (p, o) => frac(p + o);

/** Keep a translucent rig translucent: later rig.setOpacity(a) calls are multiplied by `base`. */
export function setBaseOpacity(rig, base) {
  const original = rig.setOpacity.bind(rig);
  rig.setOpacity = (a) => {
    original(a * base);
    rig.material.depthWrite = a * base > 0.85;
  };
  rig.setOpacity(1);
}

/** Report the collision footprint from CREATURE_DIMENSIONS on a built character (scaled). */
export function applyDimensions(ch, id, scale = 1) {
  const d = CREATURE_DIMENSIONS[id];
  if (d) { ch.height = d.height * scale; ch.radius = d.radius * scale; }
  return ch;
}

/**
 * Wrap a custom Rig + Animator into the character object of §11 (same members as buildHumanoid's result).
 * o: { id, scale, dimScale (caller's scale for the dimension table), clips, aliases, extraChannels, runSpeed, hooks:[fn(anim, dt)], seed }
 */
export function makeCreature(bp, o = {}) {
  const rig = new Rig(bp, { seed: o.seed });
  const scale = o.scale ?? 1;
  const group = new THREE.Group();
  group.name = 'character:' + (o.id ?? 'creature');
  rig.group.scale.setScalar(scale);
  group.add(rig.group);
  const anim = new Animator(rig, { clips: o.clips, aliases: o.aliases, humanoid: false, runSpeed: o.runSpeed, extraChannels: o.extraChannels ?? 0 });
  for (const hook of o.hooks ?? []) anim.addHook(hook);
  // §11 promises these five sockets on every model; creatures map them onto their closest body part.
  const sockets = rig.sockets;
  for (const [name, alt] of [['handR', 'head'], ['handL', 'head'], ['back', 'head'], ['lantern', 'head'], ['chest', 'back'], ['weaponTip', 'handR']]) {
    if (!sockets[name] && sockets[alt]) sockets[name] = sockets[alt];
  }
  return applyDimensions({
    id: o.id ?? 'creature', group, rig, anim, sockets,
    height: bp.height * scale, radius: bp.radius * scale,
    weapons: rig.weapons, bow: null,
    setWeaponVisible(a, b) { rig.setWeaponVisible(a, b); },
    stowWeapon() {},
    setGlow(v) { rig.setGlow(v); },
    flash(color, strength, dur) { rig.flash(color, strength, dur); },
    dispose() { rig.dispose(); group.removeFromParent(); },
  }, o.id, o.dimScale ?? 1);
}

// --- blueprint cache for custom rigs ---------------------------------------------------------------------------------
const blueprints = new Map();
/** Get or build a cached blueprint (geometry is shared between all instances of a model). */
export function cachedBlueprint(key, build) {
  let bp = blueprints.get(key);
  if (!bp) { bp = build(); bp.cached = true; blueprints.set(key, bp); }
  return bp;
}
/** Dispose the cached geometries of all custom creature rigs (call when none is alive). */
export function disposeCreatureCache() {
  for (const bp of blueprints.values()) { bp.cached = false; if (bp.refs <= 0) bp.geometry.dispose(); }
  blueprints.clear();
}

// --- humanoid registration -------------------------------------------------------------------------------------------
const OVERRIDE_FIELDS = ['colors', 'face', 'hair', 'beard', 'weapons', 'outfit', 'posture', 'holds', 'height', 'bulk', 'headScale'];

/** Merge buildCharacter overrides into a spec (same fields as characters.js) and derive a cache key. */
export function mergeOverrides(spec, opts, id) {
  const out = { ...spec }, used = {};
  for (const f of OVERRIDE_FIELDS) {
    if (opts[f] === undefined) continue;
    out[f] = (f === 'colors' || f === 'face') ? { ...(spec[f] ?? {}), ...opts[f] } : opts[f];
    used[f] = opts[f];
  }
  return { spec: out, cacheKey: id + '|' + (Object.keys(used).length ? JSON.stringify(used) : '') };
}

/**
 * Register a humanoid-skeleton model.
 * def: { spec | spec(opts) -> spec, clips?: {name: clip}, aliases?: {name: clipName}, setup?(character, opts, spec) }
 * clips are merged over the humanoid clip set; setup may add hooks, opacity, phases …
 */
export function registerCreatureHumanoid(id, def) {
  const clips = def.clips ? { ...HUMANOID, ...def.clips } : null;
  registerModel(id, (opts = {}) => {
    const base = typeof def.spec === 'function' ? def.spec(opts) : def.spec;
    const variant = typeof def.spec === 'function' ? (opts.variant ?? opts.phase ?? '') : '';
    const { spec, cacheKey } = mergeOverrides(base, opts, id + (variant !== '' ? '#' + variant : ''));
    const ch = buildHumanoid(spec, { ...opts, id, cacheKey });
    if (clips) ch.anim.clips = clips;
    if (def.aliases) Object.assign(ch.anim.aliases, def.aliases);
    if (def.setup) def.setup(ch, opts, spec);
    applyDimensions(ch, id, opts.scale ?? 1);
    ch.anim.play('idle', { fade: 0, restart: true });
    return ch;
  });
}
