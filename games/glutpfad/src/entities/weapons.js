// Procedural weapons and gear. Every model is authored in its own space: grip at the origin, length along +Y,
// edge / front towards +Z (shields: face towards +Z, projectiles: flight direction +Z).
// The same emitter is used for standalone meshes (buildWeapon) and for parts embedded into a character's skinned mesh
// (weaponAttachment → humanoid spec.attachments), so an armed character still is a single draw call.
import * as THREE from '../three.js';
import { Sculpt, makeBlueprint, Rig, createRigMaterial, shade } from './rig.js';
import { TAU, clamp01, lerp } from '../core/util.js';

const STEEL = 0xb4bac4, WOOD = 0x5c4026, DARKWOOD = 0x3a2a1c, BRASS = 0xb08a3c, LEATHER = 0x3a2a20;

/**
 * Weapon definitions: id -> { emit(sculpt, opts), bones?(opts), tip?(opts), sockets?(opts), control?(parts), hold, slot, stow, tilt? }.
 * tilt = how far (rad) a hand-held weapon leans away from the forearm's perpendicular (relaxed grip of swung weapons);
 * rot = full default attachment rotation [x,y,z] (kite shield hangs upright, crossbow points along the forearm).
 * hold = name of the arm pose in anim.js HOLDS; slot = default humanoid slot; stow = where it goes when sheathed.
 */
export const WEAPONS = {};

/** Register an additional weapon / gear model. */
export function registerWeapon(id, def) { WEAPONS[id] = def; }

function blade(s, y0, L, w, o = {}) {
  const col = o.color ?? STEEL;
  s.tube({ seg: 4, mat: o.mat ?? 'steel', color: col, cap: ['flat', 'flat'], noise: 0.03,
    rings: [
      { p: [0, y0, 0], rx: 0.0075, rz: w * 0.92, c: shade(col, 0.8) },
      { p: [0, y0 + L * 0.12, 0], rx: 0.008, rz: w },
      { p: [0, y0 + L * 0.72, 0], rx: 0.0065, rz: w * (o.belly ?? 0.86) },
      { p: [0, y0 + L * 0.92, 0], rx: 0.004, rz: w * 0.52, c: shade(col, 1.15) },
      { p: [0, y0 + L, 0], rx: 0.001, rz: 0.003, c: shade(col, 1.25) },
    ] });
  if (o.rune != null) {
    for (const sd of [1, -1]) {
      for (let i = 0; i < 3; i++) s.slab([sd * 0.0085, y0 + L * (0.14 + i * 0.16), 0], [sd * 0.0085, y0 + L * (0.22 + i * 0.16), 0], 0.002, w * 0.26, { color: o.rune, mat: 'glow', noise: 0, seg: 4 });
    }
  }
}

registerWeapon('sword', {
  tilt: 0.5,
  hold: 'sword', slot: 'handR', stow: { slot: 'back', pos: [0.16, 0.12, 0.03], rot: [0, 0, 2.5] },
  tip: (o) => [0, 0.1 + (o.length ?? 0.86), 0],
  emit(s, o) {
    const L = o.length ?? 0.86, w = 0.029 * (o.width ?? 1), g = o.guard ?? BRASS;
    s.rod([0, -0.1, 0], [0, 0.088, 0], 0.0145, 0.013, { color: o.grip ?? LEATHER, mat: 'leather', seg: 6, cap: ['none', 'none'] });
    s.ball([0, -0.116, 0], [0.022, 0.024, 0.022], { color: g, mat: 'gold', seg: 6, rows: 5 });
    s.slab([0, 0.097, -0.09 * (o.guardWidth ?? 1)], [0, 0.097, 0.09 * (o.guardWidth ?? 1)], 0.012, 0.013, { color: g, mat: 'gold', sq: 3 });
    blade(s, 0.105, L, w, o);
  },
});

registerWeapon('dagger', {
  tilt: 0.5,
  hold: 'sword', slot: 'handR', stow: { slot: 'hipR', pos: [0, -0.02, 0], rot: [Math.PI, 0, 0.2] },
  tip: (o) => [0, 0.07 + (o.length ?? 0.26), 0],
  emit(s, o) {
    const g = o.guard ?? 0x6a6a70;
    s.rod([0, -0.075, 0], [0, 0.058, 0], 0.013, 0.012, { color: o.grip ?? LEATHER, mat: 'leather', seg: 6 });
    s.slab([0, 0.064, -0.04], [0, 0.064, 0.04], 0.009, 0.009, { color: g, mat: 'metal', sq: 3 });
    blade(s, 0.07, o.length ?? 0.26, 0.02 * (o.width ?? 1), o);
  },
});

registerWeapon('sabre', {
  tilt: 0.5,
  hold: 'sword', slot: 'handR', stow: { slot: 'hipL', pos: [0, 0, 0], rot: [2.6, 0, 0] },
  tip: (o) => [0, 0.1 + (o.length ?? 0.74), 0.11],
  emit(s, o) {
    const L = o.length ?? 0.74, col = o.color ?? 0x9aa0a8, rings = [];
    s.rod([0, -0.1, 0], [0, 0.088, 0], 0.0145, 0.013, { color: o.grip ?? 0x2a2420, mat: 'leather', seg: 6 });
    s.slab([0, 0.097, -0.05], [0, 0.097, 0.07], 0.011, 0.012, { color: o.guard ?? 0x55504a, mat: 'metal', sq: 3 });
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      rings.push({ p: [0, 0.105 + L * t, 0.11 * t * t], rx: 0.007 * (1 - 0.7 * t), rz: 0.026 * (1 + 0.5 * Math.sin(t * Math.PI) - 0.9 * Math.pow(t, 6)) + 0.002, c: shade(col, 0.85 + 0.35 * t) });
    }
    s.tube({ seg: 4, mat: 'steel', color: col, cap: ['flat', 'flat'], rings, noise: 0.03 });
  },
});

registerWeapon('axe', {
  tilt: 0.5,
  hold: 'axe', slot: 'handR', stow: { slot: 'back', pos: [0.14, 0.1, 0.03], rot: [0, 0, 2.6] },
  tip: (o) => [0, 0.5 * (o.length ?? 1), 0.17],
  emit(s, o) {
    const k = o.length ?? 1, col = o.color ?? 0x9ea4ac, hy = 0.5 * k;
    s.rod([0, -0.24 * k, 0], [0, hy + 0.075, 0], 0.0175, 0.0155, { color: o.haft ?? WOOD, mat: 'wood', seg: 6, grad: [0.8, 1.1] });
    s.rod([0, -0.1, 0], [0, 0.07, 0], 0.0205, 0.02, { color: o.grip ?? LEATHER, mat: 'leather', seg: 6, cap: ['flat', 'flat'] });
    s.ball([0, -0.245 * k, 0], 0.024, { color: BRASS, mat: 'gold', seg: 6, rows: 4 });
    const h = o.head ?? 1;
    s.tube({ seg: 8, axes: 'xy', mat: 'steel', color: col, cap: ['flat', 'flat'], noise: 0.04, sq: 2.6,
      rings: [
        { p: [0, hy, -0.055 * h], rx: 0.016, rz: 0.03 * h },
        { p: [0, hy, -0.01], rx: 0.026, rz: 0.048 * h },
        { p: [0, hy - 0.008 * h, 0.06 * h], rx: 0.015, rz: 0.058 * h },
        { p: [0, hy - 0.04 * h, 0.14 * h], rx: 0.007, rz: 0.112 * h },
        { p: [0, hy - 0.052 * h, 0.178 * h], rx: 0.0012, rz: 0.134 * h, c: shade(col, 1.35) },
      ] });
    s.ball([0, hy + 0.08, 0], [0.02, 0.024, 0.02], { color: BRASS, mat: 'gold', seg: 6, rows: 4 });
    if (o.rune != null) {
      for (const sd of [1, -1]) {
        s.slab([sd * 0.0125, hy - 0.07 * h, 0.115 * h], [sd * 0.0165, hy - 0.018 * h, 0.06 * h], 0.003, 0.008, { color: o.rune, mat: 'glow', noise: 0, seg: 4, axes: 'xy' });
        s.slab([sd * 0.0165, hy - 0.018 * h, 0.06 * h], [sd * 0.0125, hy + 0.02 * h, 0.115 * h], 0.003, 0.008, { color: o.rune, mat: 'glow', noise: 0, seg: 4, axes: 'xy' });
      }
    }
  },
});

registerWeapon('hammer', {
  tilt: 0.5,
  hold: 'axe', slot: 'handR', stow: { slot: 'back', pos: [0.14, 0.1, 0.03], rot: [0, 0, 2.6] },
  tip: () => [0, 0.52, 0.1],
  emit(s, o) {
    const col = o.color ?? 0x7d8088;
    s.rod([0, -0.24, 0], [0, 0.56, 0], 0.018, 0.016, { color: o.haft ?? WOOD, mat: 'wood', seg: 6 });
    s.slab([0, 0.52, -0.1], [0, 0.52, 0.1], 0.05 * (o.head ?? 1), 0.055 * (o.head ?? 1), { color: col, mat: 'metal', sq: 5, grad: [0.85, 1.15] });
    s.slab([0, 0.52, -0.02], [0, 0.52, 0.02], 0.056 * (o.head ?? 1), 0.061 * (o.head ?? 1), { color: o.band ?? BRASS, mat: 'gold', sq: 5 });
  },
});

registerWeapon('club', {
  tilt: 0.5,
  hold: 'club', slot: 'handR', stow: { slot: 'back', pos: [0.14, 0.1, 0.03], rot: [0, 0, 2.6] },
  tip: (o) => [0, 0.6 * (o.length ?? 1), 0],
  emit(s, o) {
    const k = o.length ?? 1, col = o.color ?? DARKWOOD;
    s.tube({ seg: 7, mat: o.mat ?? 'wood', color: col, grad: [0.8, 1.15], noise: 0.09,
      rings: [
        { p: [0, -0.14, 0], r: 0.02 }, { p: [0, 0.08, 0], r: 0.019 }, { p: [0, 0.34 * k, 0.004], r: 0.034 * (o.thick ?? 1) },
        { p: [0, 0.52 * k, 0], r: 0.052 * (o.thick ?? 1) }, { p: [0, 0.62 * k, -0.004], r: 0.046 * (o.thick ?? 1) },
      ] });
    if (o.spikes) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + (i % 2) * 0.5, y = (0.46 + (i % 3) * 0.06) * k, r = 0.045 * (o.thick ?? 1);
        s.rod([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * (r + 0.045), y + 0.01, Math.sin(a) * (r + 0.045)], 0.011, 0.001,
          { color: o.spikeColor ?? 0xb9b2a0, mat: 'bone', seg: 4, axes: Math.abs(Math.cos(a)) > 0.7 ? 'zy' : 'xy', cap: ['none', 'round'] });
      }
    }
    if (o.band != null) s.rod([0, 0.4 * k, 0], [0, 0.44 * k, 0], 0.046 * (o.thick ?? 1), 0.05 * (o.thick ?? 1), { color: o.band, mat: 'metal', seg: 7, cap: ['flat', 'flat'] });
  },
});

registerWeapon('spear', {
  hold: 'spear', slot: 'handR', stow: { slot: 'back', pos: [0.1, 0.1, 0.03], rot: [0, 0, 2.9] },
  tip: (o) => [0, (o.length ?? 1.9) * 0.56 + 0.26, 0],
  emit(s, o) {
    const L = o.length ?? 1.9, top = L * 0.56, col = o.color ?? 0xa9aeb6;
    s.rod([0, top - L, 0], [0, top, 0], 0.014, 0.013, { color: o.haft ?? WOOD, mat: 'wood', seg: 6, grad: [0.8, 1.1] });
    s.ball([0, top, 0], [0.019, 0.026, 0.019], { color: o.collar ?? BRASS, mat: 'gold', seg: 6, rows: 4 });
    s.tube({ seg: 4, mat: o.mat ?? 'steel', color: col, cap: ['flat', 'flat'],
      rings: [{ p: [0, top + 0.01, 0], rx: 0.008, rz: 0.012 }, { p: [0, top + 0.08, 0], rx: 0.009, rz: 0.034 }, { p: [0, top + 0.26, 0], rx: 0.001, rz: 0.002, c: shade(col, 1.3) }] });
    if (o.tassel != null) s.rod([0, top - 0.02, 0.016], [0, top - 0.16, 0.03], 0.012, 0.003, { color: o.tassel, mat: 'cloth', seg: 5 });
  },
});

registerWeapon('staff', {
  hold: 'staff', slot: 'handR', stow: { slot: 'back', pos: [0.1, 0.05, 0.03], rot: [0, 0, 2.95] },
  tip: (o) => [0, (o.length ?? 1.7) * 0.6 + 0.1, 0],
  sockets: (o) => ({ focus: { pos: [0, (o.length ?? 1.7) * 0.6 + 0.1, 0] } }),
  emit(s, o) {
    const L = o.length ?? 1.7, top = L * 0.6, col = o.color ?? DARKWOOD, glow = o.glow ?? 0x9fe0ff;
    s.tube({ seg: 6, mat: 'wood', color: col, grad: [0.8, 1.15], noise: 0.08,
      rings: [{ p: [0, top - L, 0], r: 0.014 }, { p: [0, -0.2, 0.004], r: 0.018 }, { p: [0, 0.3, -0.004], r: 0.017 }, { p: [0, top, 0], r: 0.02 }] });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.4;
      s.tube({ seg: 5, mat: 'wood', color: shade(col, 1.15), cap: ['none', 'round'], axes: Math.abs(Math.cos(a)) > 0.7 ? 'zy' : 'xy',
        rings: [
          { p: [Math.cos(a) * 0.012, top - 0.01, Math.sin(a) * 0.012], r: 0.011 },
          { p: [Math.cos(a) * 0.06, top + 0.07, Math.sin(a) * 0.06], r: 0.009 },
          { p: [Math.cos(a) * 0.05, top + 0.16, Math.sin(a) * 0.05], r: 0.005 },
        ] });
    }
    s.ball([0, top + 0.1, 0], [0.034, 0.044, 0.034], { color: glow, mat: 'glass', seg: 6, rows: 4, noise: 0 });
  },
});

registerWeapon('wand', {
  hold: 'sword', slot: 'handR', stow: { slot: 'hipR', pos: [0, 0, 0], rot: [Math.PI, 0, 0.2] },
  tip: () => [0, 0.36, 0],
  sockets: () => ({ focus: { pos: [0, 0.36, 0] } }),
  emit(s, o) {
    s.rod([0, -0.07, 0], [0, 0.33, 0], 0.012, 0.007, { color: o.color ?? DARKWOOD, mat: 'wood', seg: 6 });
    s.ball([0, 0.35, 0], 0.018, { color: o.glow ?? 0xffc070, mat: 'glass', seg: 6, rows: 4, noise: 0 });
  },
});

registerWeapon('torch', {
  hold: 'torch', slot: 'handL', stow: null,
  tip: () => [0, 0.6, 0],
  sockets: () => ({ flame: { pos: [0, 0.56, 0] } }),
  emit(s, o) {
    s.rod([0, -0.16, 0], [0, 0.42, 0], 0.015, 0.018, { color: o.color ?? WOOD, mat: 'wood', seg: 6 });
    s.rod([0, 0.4, 0], [0, 0.5, 0], 0.03, 0.034, { color: 0x1c1612, mat: 'cloth', seg: 7, noise: 0.12 });
    if (o.lit !== false) {
      s.tube({ seg: 6, mat: 'glass', color: o.flame ?? 0xff8a2a, noise: 0, cap: ['round', 'round'],
        rings: [{ p: [0, 0.5, 0], r: 0.03, c: 0xffd27a }, { p: [0, 0.56, 0.004], r: 0.036 }, { p: [0, 0.64, -0.004], r: 0.02 }, { p: [0, 0.7, 0], r: 0.004, c: 0xff5a1a }] });
    }
  },
});

registerWeapon('shield_round', {
  hold: 'shield', slot: 'armL', stow: { slot: 'back', pos: [0, -0.08, 0.05], rot: [0, 0, 0] },
  tip: () => [0, 0, 0.1],
  emit(s, o) {
    const R = o.radius ?? 0.33, face = o.color ?? 0x5a4632, rim = o.rim ?? 0x8a8f98, boss = o.boss ?? 0x9aa0a8, z0 = 0.012;
    s.tube({ seg: 16, axes: 'xy', mat: 'wood', color: face, cap: ['flat', 'flat'], noise: 0.07,
      rings: [
        { p: [0, 0, z0 - 0.022], r: R * 0.97, c: shade(face, 0.55) },
        { p: [0, 0, z0 - 0.008], r: R, c: rim, m: 'metal' },
        { p: [0, 0, z0 + 0.012], r: R * 0.985, c: rim, m: 'metal' },
        { p: [0, 0, z0 + 0.018], r: R * 0.89, c: shade(rim, 0.8), m: 'metal' },
        { p: [0, 0, z0 + 0.02], r: R * 0.87, c: shade(face, 0.8) },
        { p: [0, 0, z0 + 0.034], r: R * 0.55, c: face },
        { p: [0, 0, z0 + 0.04], r: R * 0.3, c: shade(face, 1.15) },
        { p: [0, 0, z0 + 0.042], r: R * 0.27, c: shade(boss, 0.7), m: 'steel' },
        { p: [0, 0, z0 + 0.075], r: R * 0.2, c: boss, m: 'steel' },
        { p: [0, 0, z0 + 0.1], r: R * 0.08, c: shade(boss, 1.25), m: 'steel' },
      ] });
    const n = o.runes ?? 8;
    if (o.rune !== null) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + 0.2, r0 = R * 0.62, r1 = R * 0.78, z = z0 + 0.03;
        const p0 = [Math.cos(a) * r0, Math.sin(a) * r0, z + 0.003], p1 = [Math.cos(a) * r1, Math.sin(a) * r1, z - 0.004];
        s.slab(p0, p1, 0.0045, 0.012 + 0.006 * (i % 2), { color: o.rune ?? 0x7fc8ff, mat: 'glow', noise: 0, seg: 4,
          axes: [[0, 0, 1], [-Math.sin(a), Math.cos(a), 0]] });
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.6;
      s.ball([Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93, z0 + 0.016], 0.013, { color: BRASS, mat: 'gold', seg: 5, rows: 3 });
    }
  },
});

registerWeapon('shield_kite', {
  rot: [0, 0, 1.4],
  hold: 'shield', slot: 'armL', stow: { slot: 'back', pos: [0, -0.1, 0.05], rot: [0, 0, 0] },
  tip: () => [0, 0, 0.06],
  emit(s, o) {
    const k = o.size ?? 1, face = o.color ?? 0x3c3f4a, rim = o.rim ?? 0x7e828c;
    s.tube({ seg: 10, sq: 2.6, mat: 'metal', color: face, cap: ['round', 'round'], noise: 0.05, capLen: 0.25,
      rings: [
        { p: [0, 0.34 * k, 0.012], rx: 0.13 * k, rz: 0.012, c: rim },
        { p: [0, 0.28 * k, 0.02], rx: 0.2 * k, rz: 0.018 },
        { p: [0, 0.08 * k, 0.03], rx: 0.215 * k, rz: 0.024 },
        { p: [0, -0.18 * k, 0.024], rx: 0.16 * k, rz: 0.02 },
        { p: [0, -0.42 * k, 0.014], rx: 0.065 * k, rz: 0.013 },
        { p: [0, -0.52 * k, 0.01], rx: 0.012 * k, rz: 0.007, c: rim },
      ] });
    if (o.emblem !== null) {
      const ec = o.emblem ?? 0xb08a3c, glow = o.emblemGlow ? 'glow' : 'gold';
      const ring = [];
      for (let i = 0; i <= 12; i++) { const a = (i / 12) * TAU; ring.push({ p: [Math.cos(a) * 0.085 * k, 0.1 * k + Math.sin(a) * 0.085 * k, 0.052], rx: 0.005, rz: 0.014 * k }); }
      s.tube({ seg: 4, sq: 3, axes: 'z', mat: glow, color: ec, rings: ring, cap: ['none', 'none'], noise: 0 });
      s.slab([0, -0.26 * k, 0.046], [0, 0.0, 0.056], 0.013 * k, 0.005, { color: ec, mat: glow, noise: 0 });
    }
  },
});

registerWeapon('crossbow', {
  rot: [Math.PI / 2, 0, 0],
  hold: 'crossbow', slot: 'handR', stow: { slot: 'back', pos: [0, 0.0, 0.05], rot: [0, 0, 2.2] },
  tip: () => [0, 0.48, -0.03],
  emit(s, o) {
    const col = o.color ?? DARKWOOD;
    s.slab([0, -0.14, 0.01], [0, 0.44, 0], 0.017, 0.026, { color: col, mat: 'wood', sq: 4, taper: 0.8 });
    const rings = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6 * 2 - 1;
      rings.push({ p: [t * 0.27, 0.42 - 0.11 * t * t, -0.016], r: 0.012 * (1 - 0.45 * Math.abs(t)) });
    }
    s.tube({ seg: 5, axes: 'zy', mat: 'metal', color: o.prod ?? 0x6c7078, rings });
    for (const sd of [1, -1]) s.tube({ seg: 3, mat: 'cloth', color: 0xd8d0b8, cap: ['none', 'none'], axes: 'zy', rings: [{ p: [sd * 0.27, 0.31, -0.016], r: 0.003 }, { p: [0, 0.2, -0.02], r: 0.003 }] });
    if (o.bolt !== false) {
      s.rod([0, 0.2, -0.032], [0, 0.46, -0.03], 0.0055, 0.0055, { color: 0x8a7350, mat: 'wood', seg: 4 });
      s.tube({ seg: 4, mat: 'steel', color: STEEL, cap: ['flat', 'flat'], rings: [{ p: [0, 0.46, -0.03], r: 0.011 }, { p: [0, 0.5, -0.03], r: 0.001 }] });
    }
  },
});

function arrowParts(s, z0, L, o = {}, bone) {
  const w = bone ? { w: bone } : {};
  const x = o.x ?? 0;
  s.tube({ seg: 4, axes: 'xy', mat: 'wood', color: o.shaft ?? 0x9a8460, cap: ['flat', 'none'], ...w, rings: [{ p: [x, 0, z0], r: 0.0048 }, { p: [x, 0, z0 + L], r: 0.0048 }] });
  s.tube({ seg: 4, axes: 'xy', mat: 'steel', color: o.head ?? STEEL, cap: ['flat', 'flat'], ...w,
    rings: [{ p: [x, 0, z0 + L - 0.005], rx: 0.004, rz: 0.006 }, { p: [x, 0, z0 + L + 0.012], rx: 0.004, rz: 0.014 }, { p: [x, 0, z0 + L + 0.06], rx: 0.0008, rz: 0.001 }] });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 2;
    s.tube({ seg: 4, mat: 'cloth', color: o.fletch ?? 0xd9d2bf, cap: ['flat', 'flat'], ...w, noise: 0.03,
      axes: [[Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0]],
      rings: [
        { p: [x + Math.cos(a) * 0.004, Math.sin(a) * 0.004, z0 + 0.012], rx: 0.004, rz: 0.001 },
        { p: [x + Math.cos(a) * 0.012, Math.sin(a) * 0.012, z0 + 0.04], rx: 0.013, rz: 0.001 },
        { p: [x + Math.cos(a) * 0.008, Math.sin(a) * 0.008, z0 + 0.11], rx: 0.007, rz: 0.001 },
      ] });
  }
}

registerWeapon('arrow', {
  hold: null, slot: 'handR', stow: null,
  tip: (o) => [0, 0, (o.length ?? 0.74) / 2 + 0.06],
  emit(s, o) { const L = o.length ?? 0.74; arrowParts(s, -L / 2, L, o); },
});

registerWeapon('bolt', {
  hold: null, slot: 'handR', stow: null,
  tip: () => [0, 0, 0.22],
  emit(s, o) { arrowParts(s, -0.16, 0.32, { shaft: 0x5c4630, fletch: 0x6a2a22, ...o }); },
});

const BOW_NOCK_Z = -0.13;
registerWeapon('bow', {
  hold: 'bow', slot: 'handL', stow: { slot: 'back', pos: [-0.04, -0.06, 0.07], rot: [0, 0, 0.55] },
  tip: (o) => [0, (o.length ?? 1.5) / 2, BOW_NOCK_Z],
  bones: (o) => {
    const half = (o.length ?? 1.5) / 2;
    return [{ name: 'tipU', pos: [0, half * 0.42, -0.02] }, { name: 'tipL', pos: [0, -half * 0.42, -0.02] },
      { name: 'string', pos: [0, 0, BOW_NOCK_Z] }, { name: 'arrow', parent: 'string', pos: [0, 0, BOW_NOCK_Z] }];
  },
  sockets: () => ({ nock: { pos: [0, 0, BOW_NOCK_Z], bone: 'string' } }),
  emit(s, o) {
    const half = (o.length ?? 1.5) / 2, col = o.color ?? 0x4e3622, tipCol = o.tips ?? 0xcabf9e;
    s.rod([0, -0.075, 0], [0, 0.075, 0], 0.0195, 0.0195, { color: o.grip ?? 0x2a3324, mat: 'leather', seg: 6, cap: ['flat', 'flat'] });
    const limbZ = (t) => -0.19 * t * t + 0.06 * Math.pow(t, 6);
    for (const sd of [1, -1]) {
      const bone = sd > 0 ? 'tipU' : 'tipL', rings = [];
      for (let i = 0; i <= 7; i++) {
        const t = i / 7, w = clamp01((t - 0.25) / 0.45);
        rings.push({ p: [0, sd * (0.06 + t * (half - 0.06)), limbZ(t)], rx: lerp(0.017, 0.008, t), rz: lerp(0.013, 0.006, t),
          w: i === 0 ? null : { main: 1 - w, [bone]: w }, c: t > 0.9 ? tipCol : shade(col, 0.85 + 0.3 * t) });
      }
      rings[0].w = 'main';
      s.tube({ seg: 6, sq: 2.6, mat: 'wood', color: col, rings, cap: ['none', 'round'], noise: 0.06 });
      s.tube({ seg: 3, mat: 'cloth', color: o.string ?? 0xe6dfc8, cap: ['none', 'none'], noise: 0,
        rings: [{ p: [0, sd * half, limbZ(1) + 0.002], r: 0.003, w: bone }, { p: [0, 0, BOW_NOCK_Z], r: 0.003, w: 'string' }] });
    }
    if (o.charm != null) {   // drop of lantern glass on a cord below the grip
      s.rod([0.02, -0.075, 0.012], [0.026, -0.17, 0.02], 0.0035, 0.0035, { color: 0x2a2018, mat: 'cloth', seg: 3 });
      s.tube({ seg: 6, mat: 'glass', color: o.charm, noise: 0, cap: ['flat', 'flat'],
        rings: [{ p: [0.026, -0.165, 0.02], r: 0.006 }, { p: [0.026, -0.205, 0.02], r: 0.022 }, { p: [0.026, -0.225, 0.02], r: 0.017 }, { p: [0.026, -0.24, 0.02], r: 0.003 }] });
      s.rod([0.026, -0.17, 0.02], [0.026, -0.158, 0.02], 0.011, 0.007, { color: BRASS, mat: 'gold', seg: 6 });
    }
    arrowParts(s, BOW_NOCK_Z, o.arrowLength ?? 0.76, { x: 0.021, ...o.arrow }, 'arrow');
  },
  /** parts: {main, tipU, tipL, string, arrow} bones; quat: orientation of the weapon space relative to those bones. */
  control(parts, quat) {
    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(quat), axis = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
    const rest = parts.string.position.clone();
    const state = { draw: 0, arrow: false, pull: 0.56 };
    parts.arrow.scale.setScalar(0);
    return {
      state,
      /** Nock rest position in the bow bone's local space. */
      restNock: rest,
      /**
       * Bend the bow. d: draw amount 0..1; target (optional Vector3 in the bow bone's local space, e.g. the drawing
       * hand) pulls the nock towards it by blend 0..1.
       */
      setDraw(d, target, blend = 1) {
        d = clamp01(d);
        state.draw = d;
        const p = parts.string.position.copy(rest).addScaledVector(back, d * state.pull);
        if (target) p.lerp(target, blend);
        parts.tipU.quaternion.setFromAxisAngle(axis, -d * 0.2);
        parts.tipL.quaternion.setFromAxisAngle(axis, d * 0.2);
      },
      /** Show / hide the nocked arrow. */
      setArrow(v) {
        if (state.arrow === !!v) return;
        state.arrow = !!v;
        parts.arrow.scale.setScalar(v ? 1 : 0);
      },
    };
  },
});

registerWeapon('quiver', {
  hold: null, slot: 'back', stow: null,
  tip: () => [0, 0.3, 0],
  emit(s, o) {
    const col = o.color ?? 0x4a3524;
    s.tube({ seg: 8, mat: 'leather', color: col, cap: ['round', 'flat'], grad: [0.8, 1.1],
      rings: [{ p: [0, -0.26, 0], r: 0.036 }, { p: [0, 0, 0], r: 0.044 }, { p: [0, 0.24, 0], r: 0.048, c: o.rim ?? BRASS }] });
    for (let i = 0; i < (o.arrows ?? 5); i++) {
      const a = (i / 5) * TAU, x = Math.cos(a) * 0.022, z = Math.sin(a) * 0.022, top = 0.36 + (i % 3) * 0.02;
      s.rod([x, 0.22, z], [x * 1.4, top, z * 1.4], 0.005, 0.005, { color: 0x8a7350, mat: 'wood', seg: 4 });
      s.slab([x * 1.2, 0.29, z * 1.2], [x * 1.4, top, z * 1.4], 0.015, 0.004, { color: o.fletch ?? 0xcfc8b4, mat: 'cloth', seg: 4, sq: 2 });
    }
  },
});

registerWeapon('lantern', {
  hold: 'lantern', slot: 'lantern', stow: null,
  tip: (o) => [0, -0.13 * (o.size ?? 1), 0],
  sockets: (o) => ({ lantern: { pos: [0, -0.125 * (o.size ?? 1), 0] } }),
  /** Onion lamp of the lamp wardens: a glass bulb held by three brass sepals under a tall, bent chimney cap. */
  emit(s, o) {
    const k = o.size ?? 1, brass = o.color ?? 0xb28a3a, glass = o.glass ?? 0xffb054;
    const warm = o.dead ? [glass, glass] : [0xffd890, 0xffcc78];         // `dead`: the flame is out, only sooty glass
    const bail = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; bail.push({ p: [Math.cos(a) * 0.05 * k, (-0.075 + Math.sin(a) * 0.075) * k, 0], r: 0.0045 * k }); }
    s.tube({ seg: 4, axes: 'z', mat: 'gold', color: brass, rings: bail, cap: ['round', 'round'] });
    s.tube({ seg: 9, mat: 'gold', color: brass, cap: ['round', 'none'], noise: 0.04,
      rings: [{ p: [0.012 * k, -0.026 * k, 0], r: 0.009 * k, c: shade(brass, 1.25) }, { p: [0.004 * k, -0.046 * k, 0], r: 0.013 * k }, { p: [0, -0.066 * k, 0], r: 0.018 * k }, { p: [0, -0.08 * k, 0], r: 0.05 * k, c: shade(brass, 0.85) },
        { p: [0, -0.088 * k, 0], r: 0.054 * k, c: shade(brass, 1.2) }] });
    s.tube({ seg: 9, mat: o.dead ? 'metal' : 'glass', color: glass, cap: ['none', 'none'], noise: 0,
      rings: [{ p: [0, -0.084 * k, 0], r: 0.03 * k, c: shade(glass, 0.75) }, { p: [0, -0.115 * k, 0], r: 0.054 * k, c: warm[0] }, { p: [0, -0.145 * k, 0], r: 0.05 * k, c: warm[1] }, { p: [0, -0.18 * k, 0], r: 0.026 * k, c: shade(glass, 0.6) }] });
    for (let i = 0; i < 3; i++) {   // sepals curling up around the bulb
      const a = (i / 3) * TAU + Math.PI / 2, at = (r, y) => [Math.cos(a) * r * k, y * k, Math.sin(a) * r * k];
      s.tube({ seg: 4, mat: 'gold', color: brass, cap: ['none', 'round'], axes: [[-Math.sin(a), 0, Math.cos(a)], [Math.cos(a), 0, Math.sin(a)]],
        rings: [{ p: at(0.022, -0.186), rx: 0.022 * k, rz: 0.005 * k }, { p: at(0.056, -0.15), rx: 0.017 * k, rz: 0.004 * k }, { p: at(0.062, -0.112), rx: 0.008 * k, rz: 0.004 * k }, { p: at(0.05, -0.084), rx: 0.004 * k, rz: 0.004 * k }] });
    }
    s.tube({ seg: 9, mat: 'gold', color: brass, cap: ['none', 'round'],
      rings: [{ p: [0, -0.176 * k, 0], r: 0.036 * k }, { p: [0, -0.19 * k, 0], r: 0.03 * k, c: shade(brass, 0.7) }, { p: [0, -0.202 * k, 0], r: 0.012 * k }, { p: [0, -0.212 * k, 0], r: 0.014 * k }] });
  },
});

/** Ids of all registered weapon / gear models. */
export function weaponIds() { return Object.keys(WEAPONS); }

/**
 * Describe a weapon as an attachment for a humanoid spec (embedded into the character's single mesh).
 * o: { slot?, name?, opts?, hidden?, scale?, pos?, rot?, stow? (false to disable) }
 */
export function weaponAttachment(id, o = {}) {
  const def = WEAPONS[id] ?? WEAPONS.club;
  const opts = o.opts ?? {};
  return {
    id, name: o.name ?? id, slot: o.slot ?? def.slot, emit: def.emit, opts, hidden: !!o.hidden, scale: o.scale, pos: o.pos,
    rot: o.rot ?? def.rot ?? (def.tilt ? [def.tilt, 0, 0] : undefined),
    bones: def.bones ? def.bones(opts) : [], tip: def.tip ? def.tip(opts) : null, sockets: def.sockets ? def.sockets(opts) : null,
    stow: o.stow === false ? null : (o.stow ?? def.stow), meta: { hold: def.hold, control: def.control ?? null },
  };
}

/**
 * Build a standalone weapon / gear model (one draw call).
 * @returns {{group:THREE.Group, mesh:THREE.Mesh, material:THREE.Material, sockets:Object<string,THREE.Object3D>, control:object|null,
 *   setGlow:(v:number)=>void, dispose:()=>void}}  material is the emissive material (pulse it via setGlow, e.g. the lantern glass).
 */
export function buildWeapon(id, opts = {}) {
  const def = WEAPONS[id] ?? WEAPONS.club;
  const s = new Sculpt();
  s.bone('main');
  const subs = def.bones ? def.bones(opts) : [];
  def.emit(s, opts);
  const group = new THREE.Group();
  group.name = 'weapon:' + id;
  const sockets = {};
  const socketDefs = { ...(def.sockets ? def.sockets(opts) : {}) };
  if (def.tip) socketDefs.tip = { pos: def.tip(opts) };
  let mesh, material, control = null, rig = null;
  if (subs.length) {
    const bones = [{ name: 'root', parent: null, pos: [0, 0, 0] }, { name: 'main', parent: 'root', pos: [0, 0, 0] }];
    for (const b of subs) bones.push({ name: b.name, parent: b.parent ?? 'main', pos: b.pos });
    const bp = makeBlueprint({ sculpt: s, bones, sockets: Object.entries(socketDefs).map(([name, d]) => ({ name, bone: d.bone ?? 'main', pos: d.pos })), height: 1, radius: 0.5 });
    rig = new Rig(bp);
    mesh = rig.mesh; material = rig.material;
    mesh.boundingSphere.set(new THREE.Vector3(0, 0, 0), 1.2);
    group.add(rig.group);
    Object.assign(sockets, rig.sockets);
    if (def.control) control = def.control(rig.bones, new THREE.Quaternion());
  } else {
    const geometry = s.build();
    geometry.deleteAttribute('skinIndex');
    geometry.deleteAttribute('skinWeight');
    material = createRigMaterial();
    mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    group.add(mesh);
    for (const name in socketDefs) {
      const o = new THREE.Object3D();
      o.name = 'socket:' + name;
      o.position.fromArray(socketDefs[name].pos);
      group.add(o);
      sockets[name] = o;
    }
  }
  if (opts.scale) group.scale.setScalar(opts.scale);
  return {
    id, group, mesh, material, sockets, control, hold: def.hold,
    setGlow(v) { material.userData.uniforms.uGlow.value = v; },
    dispose() {
      group.removeFromParent();
      if (rig) rig.dispose(); else { mesh.geometry.dispose(); material.dispose(); }
    },
  };
}
