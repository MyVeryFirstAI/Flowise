// Mineral scatter models: rocks, crystal clusters, stalagmites, ice spikes, snowdrifts, rubble and graves.
// Each builder returns one geometry for one material (see MINERALS for the material of each kind).
import { TAU, makeRng } from '../../core/util.js';
import { Geo, mixColor } from './geo.js';
import { C } from './look.js';

/** Faceted rock of unit size (radius about 1 m), sunk slightly into the ground, with a moss or snow cap. */
function rock(g, rng, variant, look) {
  g.uvS = 0.45;
  const sy = [0.62, 0.8, 0.5, 0.95][variant % 4], sx = rng.range(0.85, 1.15), sz = rng.range(0.8, 1.25);
  g.color(mixColor(look.rock, 0x000000, 0.25), look.rock);
  g.blob(sx, sy, sz, 1, { y: sy * 0.55, amp: 0.34, freq: 1.5, seed: variant * 13.7 + 2, flat: true, floor: -sy * 0.75 });
  if (variant % 2 === 1) {
    const r = rng.range(0.35, 0.5), a = rng() * TAU;
    g.blob(r, r * 0.7, r, 0, { x: Math.cos(a) * sx * 0.95, y: r * 0.4, z: Math.sin(a) * sz * 0.95, amp: 0.35, seed: variant * 5.1, flat: true });
  }
  g.cap(0, look.cap, { min: 0.45, max: 0.85, strength: look.capK, noise: 0.5, seed: variant + 11 });
}

/** Cluster of pointed hexagonal crystals growing from a rock foot. */
function crystals(g, rng, variant, look) {
  g.uvS = 0.6;
  const n = 4 + (variant % 3);
  const col = look.crystal, deep = mixColor(col, 0x101830, 0.6);
  for (let k = 0; k < n; k++) {
    const a = rng() * TAU, d = k === 0 ? 0 : rng.range(0.25, 0.6), h = (k === 0 ? rng.range(1.5, 2.3) : rng.range(0.5, 1.4)), r = h * rng.range(0.11, 0.16);
    g.at(Math.cos(a) * d, -0.1, Math.sin(a) * d, rng() * TAU, k === 0 ? rng.range(-0.1, 0.1) : rng.range(0.25, 0.6));
    g.glow = 0.55;
    g.color(deep, col).cyl(r, r * 0.92, h * 0.78, 6, { cap: false });
    g.glow = 1;
    g.color(col, mixColor(col, 0xffffff, 0.5)).cyl(r * 0.92, 0, h * 0.22, 6, { y: h * 0.78, cap: false });
    g.end();
  }
  g.glow = 0;
}

/** Group of tapering dripstone columns. */
function stalagmites(g, rng, variant, look) {
  g.uvS = 0.4;
  const n = 2 + (variant % 3);
  const base = mixColor(look.rock, 0x2a241e, 0.5), tip = mixColor(look.rock, 0xb8ae9a, 0.35);
  for (let k = 0; k < n; k++) {
    const a = rng() * TAU, d = k === 0 ? 0 : rng.range(0.5, 1.0), h = k === 0 ? rng.range(2.4, 3.6) : rng.range(0.8, 2.0), r = h * rng.range(0.14, 0.2);
    g.at(Math.cos(a) * d, -0.25, Math.sin(a) * d, rng() * TAU, rng.range(-0.08, 0.08));
    g.color(base, mixColor(base, tip, 0.5)).cyl(r * 1.5, r * 0.75, h * 0.4, 7, { cap: false, jag: 0.2 });
    g.color(mixColor(base, tip, 0.5), tip).cyl(r * 0.75, r * 0.3, h * 0.38, 7, { y: h * 0.4, cap: false });
    g.cyl(r * 0.3, 0, h * 0.22, 6, { y: h * 0.78, cap: false });
    g.end();
  }
}

/** Jagged ice shards leaning out of the ground. */
function iceSpikes(g, rng, variant) {
  g.uvS = 0.3;
  const n = 3 + (variant % 3);
  for (let k = 0; k < n; k++) {
    const a = rng() * TAU, d = k === 0 ? 0 : rng.range(0.4, 0.9), h = k === 0 ? rng.range(2.2, 3.4) : rng.range(0.8, 1.9), r = h * rng.range(0.1, 0.16);
    g.at(Math.cos(a) * d, -0.2, Math.sin(a) * d, rng() * TAU, k === 0 ? rng.range(-0.12, 0.12) : rng.range(0.2, 0.55));
    g.color(0x6f9fc0, 0xd6eefa).cyl(r * 1.3, r * 0.6, h * 0.55, 5, { cap: false, jag: 0.25 });
    g.color(0xd6eefa, 0xffffff).cyl(r * 0.6, 0, h * 0.45, 5, { y: h * 0.55, cap: false });
    g.end();
  }
  g.color(C.snow).blob(1.1, 0.25, 1.0, 0, { y: 0.02, amp: 0.3, seed: variant });
}

const DRIFT_PROFILE = [[1, -0.3], [0.82, -0.02], [0.6, 0.3], [0.36, 0.72], [0.16, 0.95], [0, 1]];

/** Wind-shaped snow drift. */
function snowdrift(g, rng, variant) {
  g.uvS = 0.25;
  g.color(0xe6e9ee, 0xffffff);
  const heap = (x, z, sx, h, sz) => {      // bell-shaped, so its rim runs out into the ground without an edge
    g.at(x, 0, z, rng.range(-0.3, 0.3), 0, 0, [sx, h, sz]).lathe(DRIFT_PROFILE, 14).end();
  };
  heap(0, 0, rng.range(2.6, 3.4), rng.range(0.36, 0.5), rng.range(1.7, 2.2));
  if (variant % 2) heap(rng.range(1.5, 2.1), rng.range(-0.8, 0.8), 1.7, 0.3, 1.3);
  for (let k = 0; k < g.count; k++) { g.t[k * 2] = g.p[k * 3] * g.uvS; g.t[k * 2 + 1] = g.p[k * 3 + 2] * g.uvS; }      // draped from above
}

/** Pile of broken masonry. */
function rubble(g, rng, variant, look) {
  g.uvS = 0.5;
  g.vary(0.12);
  const n = 5 + (variant % 3);
  for (let k = 0; k < n; k++) {
    const a = rng() * TAU, d = Math.sqrt(rng()) * 1.1, w = rng.range(0.3, 0.75), h = rng.range(0.22, 0.45), dd = rng.range(0.3, 0.6);
    g.at(Math.cos(a) * d, k < 2 ? 0.3 : -0.05, Math.sin(a) * d, rng() * TAU, rng.range(-0.4, 0.4), rng.range(-0.4, 0.4));
    g.color(mixColor(look.stone, 0x000000, 0.2), look.stone).box(w, h, dd, 0, 0, 0, { bottom: true });
    g.end();
  }
  g.color(mixColor(look.stone, 0x000000, 0.4), mixColor(look.stone, 0x000000, 0.1)).blob(1.2, 0.3, 1.1, 0, { y: 0.02, amp: 0.4, seed: variant, flat: true });
  g.cap(0, look.cap, { min: 0.6, max: 0.95, strength: look.capK * 0.7, noise: 0.7, seed: variant });
}

/** Weathered grave marker with a low mound; each variant has its own stone shape. */
function grave(g, rng, variant, look) {
  g.uvS = 0.6;
  const stone = mixColor(look.rock, 0x8a8a84, 0.4), dark = mixColor(stone, 0x000000, 0.5);
  const tilt = rng.range(-0.14, 0.14), lean = rng.range(-0.12, 0.12);
  g.at(0, -0.1, -0.5, 0, lean, tilt);
  g.color(dark, stone);
  if (variant % 3 === 0) {             // rounded slab
    g.box(0.62, 0.8, 0.16);
    g.at(0, 0.8, 0, 0, Math.PI / 2); g.cyl(0.31, 0.31, 0.16, 8, { y: -0.08, base: true }); g.end();
  } else if (variant % 3 === 1) {      // pointed stele with a ring
    g.prismoid(0.5, 0.18, 0.36, 0.14, 1.0);
    g.prismoid(0.36, 0.14, 0, 0, 0.3, 0, 1.0);
    g.at(0, 0.72, 0.09, 0, Math.PI / 2); g.color(dark).cyl(0.13, 0.13, 0.03, 8, { base: false }); g.end();
  } else {                             // squat block with a hollow for a candle
    g.box(0.55, 0.5, 0.3);
    g.box(0.68, 0.1, 0.4, 0, 0.5);
    g.color(dark).box(0.2, 0.05, 0.16, 0, 0.6);
  }
  g.end();
  g.color(mixColor(look.grass[0], 0x3a2e22, 0.6), mixColor(look.grass[0], 0x4a3c2a, 0.4)).blob(0.6, 0.2, 1.05, 0, { y: 0, z: 0.4, amp: 0.2, seed: variant, floor: -0.1 });
  g.cap(0, look.cap, { min: 0.55, max: 0.95, strength: look.capK * 0.8, noise: 0.8, seed: variant + 5 });
}

/**
 * kind → {mat, variants, build, shadow, collide: collider radius per unit scale (0 = none), flat: follows the slope of the ground}
 */
export const MINERALS = {
  rock: { mat: 'rock', variants: 4, build: rock, shadow: true, collide: 0.8 },
  crystals: { mat: 'crystal', variants: 3, build: crystals, shadow: false, collide: 0.6 },
  stalagmites: { mat: 'rock', variants: 3, build: stalagmites, shadow: true, collide: 0.7 },
  icespikes: { mat: 'ice', variants: 3, build: iceSpikes, shadow: true, collide: 0.7 },
  snowdrifts: { mat: 'snow', variants: 2, build: snowdrift, shadow: false, collide: 0, flat: true },
  rubble: { mat: 'rock', variants: 3, build: rubble, shadow: false, collide: 0, flat: true },
  graves: { mat: 'rock', variants: 3, build: grave, shadow: true, collide: 0.3 },
};

const footprints = new Map();

/**
 * Outline of a rock variant seen from above (unit size), fitted with a capsule: rocks are longish and off centre, so a
 * circle would let hero and camera into them.
 * @returns {{x1:number, z1:number, x2:number, z2:number, r:number, h:number}} end points, radius and height
 */
export function rockFootprint(variant, look) {
  if (footprints.has(variant)) return footprints.get(variant);
  const p = buildMineral('rock', variant, look).position, pts = [];
  let h = 0;
  for (let i = 0; i < p.length; i += 3) {
    if (p[i + 1] < 0) continue;
    h = Math.max(h, p[i + 1]);
    pts.push(p[i], p[i + 2]);
  }
  let best = null;
  for (let k = 0; k < 12; k++) {                          // the direction in which the rock is slimmest
    const a = k / 12 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let i = 0; i < pts.length; i += 2) {
      const u = pts[i] * c + pts[i + 1] * s, v = pts[i + 1] * c - pts[i] * s;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    if (best && v1 - v0 >= best.w) continue;
    const r = (v1 - v0) / 2, m = (v0 + v1) / 2, a0 = Math.min(u0 + r, (u0 + u1) / 2), a1 = Math.max(u1 - r, (u0 + u1) / 2);
    best = { w: v1 - v0, x1: a0 * c - m * s, z1: a0 * s + m * c, x2: a1 * c - m * s, z2: a1 * s + m * c, r: r * 0.92, h };
  }
  footprints.set(variant, best);
  return best;
}

/**
 * Geometry of one variant of a mineral kind.
 * @param {string} kind key of MINERALS @param {number} variant @param {object} look biome palette
 */
export function buildMineral(kind, variant, look) {
  const def = MINERALS[kind];
  const g = new Geo(2000 + variant * 91 + kind.length * 7);
  def.build(g, makeRng(kind.charCodeAt(0) * 97 + kind.length * 31 + variant * 613 + 9), variant, look);
  return g.data();
}
