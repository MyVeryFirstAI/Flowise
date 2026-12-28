// The Flüsterwald (chapter 2), loaded only there: what is particular about this country, the light of its night, its old trees and the
// three landmarks, dead trees, glowing mushrooms, bones, the walls of the ravine, fireflies and mist. All shapes are grown here
// from rules and wear the scanned bark and leaves of the world; world.js asks for them at the few places where the chapters differ.
//   LAND → landOf(level, LAND) · NIGHT, MOODS2, WAY2, NAMES2: the light · MORE_KINDS, growKinds(parts, forest), growFine(more): trees
//   plantWood(level, houses, land) → trees · ravine(level, parts) → cliffs · things(level) → what the level scattered (mushrooms, logs, stumps)
//   createForest(ctx) → { crowds, arrange(camera, R), update(dt, camera), dispose() }
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { patch, pick, U, INSTANCE, FADE, HASH } from './worldMaterials.js';
import { baseGeometry, clamp01, Crowd, item, KINDS, makeRandom, noise, smooth, together } from './worldScatter.js';
import { propsOf } from './rewind.js';

const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ───────────────────────────────────────────── the country ─────────────────────────────────────────────

/** Glades: place, radius, how open they are (1 = meadow under the sky). */
const GLADES = [[186, 552, 27, 1], [244, 292, 14, 0.85], [222, 336, 19, 0.6], [160, 98, 15, 0.35], [100, 166, 15, 0.3], [172, 224, 15, 0.5], [186, 206, 17, 0.7], [178, 506, 11, 0.4], [70, 212, 11, 0.25], [178, 26, 11, 0.5], [178, 598, 12, 0.6]];
export const DAWN = 48 * Math.PI / 180, NAMES2 = { title: 'edge', start: 'edge' };
/** Threshold (0…1) above which the rim is rock: hardly any in the wood, much of it around the ravine. */
export const rocky = (x, z) => (z > 372 && z < 486 ? 0.24 : z > 340 && z < 372 ? 0.45 : 0.93);
const reaches = new Map();
/** Reach of a tier in the wood: four times as many trees stand near the way as in the open country, so they turn into simpler ones earlier. */
export const reach = (R, { x, z } = { x: 0, z: 0 }) => {                 // by the crooked tree, at the waystones and from the end of the ravine to the clearing the trees stand in the open and in many eyes at once: there they turn coarse a little sooner, most of all in the dell where the pack attacks
  if (!reaches.has(R)) reaches.set(R, [[0.84, 0.90, 1], [0.68, 0.76, 0.86], [0.50, 0.62, 0.66]].map(([mid, shade, near]) => ({ ...R, mid: R.mid * mid, shade: R.shade * shade, near: R.near * near, cover: R.cover * 0.92 })));
  return reaches.get(R)[z > 480 && z < 528 ? 2 : z > 440 || (z > 295 && z < 352) || (z > 165 && z < 212 && x < 145) ? 1 : 0];
};
/** How smooth the banks are: earth in the wood, broken rock at the ravine. */
export const soft = (x, z) => 0.50 * (1 - smooth(362, 378, z) * smooth(494, 480, z));
export const LAND = {
  special: true, forest: true,
  /** How deep in the wood: 0 = glade, 1 = under the crowns. */
  deep(x, z) { let k = 0; for (const [a, b, r, o] of GLADES) k = Math.max(k, o * smooth(r + 5, r - 5, Math.hypot(x - a, z - b))); return 1 - k; },
  arena: [[166, 101, 14], [101, 168, 14], [174, 226, 15], [70, 212, 11], [222, 337, 16], [186, 554, 26]],
  /** Lines of sight that stay free of trees that this world adds (from, to, half width at both ends): films, the camera behind the hero at the start, the pond. */
  views: [[[180, 8], [178, 44], 8, 6], [[186, 18], [172, 80], 6, 8], [[160, 219], [192, 205], 5, 11], [[178, 520], [190, 578], 6, 20], [[173, 377], [130, 428], 5, 7]],
  reeds: [[193, 212, 10], [195, 199, 8], [181, 196, 6], [186, 219, 6]],
};

/** The night: moon from above, blue-silver haze. Laid over the env of the chapter like REAL_ENV of chapter 1. */
export const NIGHT = {
  sunDir: [0.42, 0.72, 0.55], sunColor: 0xb4ccf4, sunIntensity: 3.2, sunDisc: 1,
  ambientSky: 0x5c78a4, ambientGround: 0x323c42, ambientIntensity: 2.2,
  fogColor: 0x1d2f43, fogDensity: 0.0135, exposure: 1.62, tint: [0.96, 1.0, 1.05], contrast: 1.08, saturation: 0.90, vignette: 0.36, lift: 0.008, bloom: 0.6, ridges: 0,
};
const sky = (top, low, haze = 0.7) => ({ sky: [0, 0, 1], skyTop: top, skyLow: low, skyHaze: haze });
/** Direction of the moon: turn from north towards +x (degrees), height above the horizon (degrees). */
const moonAt = (turn, up) => { const a = turn * Math.PI / 180, e = up * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; };
export const MOODS2 = {
  dusk: { ...sky([0.062, 0.080, 0.084], [0.20, 0.26, 0.28]), stars: 0.9, ash: 0.75, mist: 1, deep: 0 },
  edge: { sunDir: moonAt(28, 47), mist: 0.9, fogDensity: 0.0125, fogColor: 0x26394e, ambientIntensity: 2.8, exposure: 1.78 },
  split: { sunDir: moonAt(38, 50), mist: 1.0 },
  crooked: { sunDir: moonAt(56, 52), fogDensity: 0.0145, mist: 1.15 },
  pond: { sunDir: moonAt(108, 40), fogColor: 0x213549, fogDensity: 0.0120, mist: 1.2, sunIntensity: 3.5 },
  kiln: { sunDir: moonAt(62, 50), fogDensity: 0.0130, mist: 0.8 },
  waystone: { sunDir: moonAt(44, 48), mist: 1.0 },
  ravine: { sunDir: moonAt(24, 56), fogColor: 0x22374f, fogDensity: 0.0155, mist: 1.3, sunIntensity: 3.4, ambientIntensity: 1.95 },
  cache: { sunDir: moonAt(18, 46), mist: 1.0 },
  // ── the story
  voice: { sunDir: moonAt(128, 38), sunIntensity: 2.2, ambientSky: 0x55788a, ambientGround: 0x2c3a3c, ambientIntensity: 1.8, fogColor: 0x1e3238, fogDensity: 0.0165, saturation: 0.55, exposure: 1.56, tint: [0.93, 1.02, 1.03], vignette: 0.5, mist: 1.5, deep: 1, stars: 0.2 },
  camp: { sunDir: moonAt(62, 50), sunIntensity: 3.0, ambientSky: 0x64769c, ambientGround: 0x54443a, ambientIntensity: 1.9, fogColor: 0x263244, fogDensity: 0.0125, saturation: 0.98, exposure: 1.58, tint: [1.02, 1.0, 0.99], mist: 0.6 },
  moon: { ...sky([0.080, 0.102, 0.108], [0.30, 0.37, 0.40], 0.6), sunDir: moonAt(14, 23), sunColor: 0xd0def8, sunIntensity: 3.3, ambientSky: 0x6f86ac, ambientGround: 0x444e58, ambientIntensity: 1.75, fogColor: 0x2b3c50, fogDensity: 0.0074, exposure: 1.60, saturation: 0.72, contrast: 1.12, stars: 1, mist: 0.8, ash: 0.35, bloom: 0.7 },
  dawn: { sky: [0.25, 0.75, 0], skyTop: [0.55, 0.62, 0.86], skyLow: [1.05, 0.88, 0.90], skyHaze: 0.9, stars: 0.05, sunDir: moonAt(48, 14), sunColor: 0xffd2b4, sunIntensity: 2.9, ambientSky: 0x8c9ac0, ambientGround: 0x5a4e4c, ambientIntensity: 1.35, fogColor: 0x8a879c, fogDensity: 0.0105, exposure: 1.36, saturation: 0.94, tint: [1.02, 1.0, 1.0], contrast: 1.05, vignette: 0.3, mist: 1.7, ash: 0.55, moon: 0 },
};
MOODS2.title = { ...MOODS2.edge, fogDensity: 0.0100 };
/** Along the way the numbers are not simply "north": distance walked decides (metres on the path). */
export const WAY2 = [[20, 'edge'], [83, 'split'], [178, 'crooked'], [272, 'pond'], [379, 'kiln'], [429, 'waystone'], [530, 'ravine'], [610, 'ravine'], [655, 'cache'], [700, 'moon']];
/** How far along the path a point is. */
export function wayOf(level) {
  const path = level.chapter.terrain.path, sum = [0];
  for (let i = 1; i < path.length; i++) sum.push(sum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return (x, z) => { let best = 1e9, at = 0; for (let i = 1; i < path.length; i++) { const [ax, az] = path[i - 1], ex = path[i][0] - ax, ez = path[i][1] - az, t = clamp01(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)), d = Math.hypot(x - ax - ex * t, z - az - ez * t); if (d < best) { best = d; at = sum[i - 1] + t * (sum[i] - sum[i - 1]); } } return at; };
}

// ───────────────────────────────────────────── shapes ─────────────────────────────────────────────

const TILE = 0.125, CARD = { broad: [[4, 0], [5, 0], [6, 0]], oak: [[7, 0], [0, 1]], elder: [[1, 1], [2, 1]], twig: [[1, 3]], willow: [[6, 4], [7, 4]], ivy: [[6, 1]], fern: [[5, 1]] };
/** Collects tubes, cards and turned bodies into the arrays that parts of world.glb have. */
class Shape {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.dat = []; this.index = []; }
  get n() { return this.pos.length / 3; }
  vert(p, n, u, v, shade = 1, layer = 0, wind = 0, glow = 0) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v);
    const s = typeof shade === 'number' ? [shade, shade, shade] : shade; this.col.push(...s.map((x) => Math.max(0, Math.min(255, 128 * x))), glow * 255); this.dat.push(layer, wind * 255, 0, 0); return this.n - 1;
  }
  /** A bent tube with bark. P: points, R: radii. form(t, a, y) → factor of the radius at share t and angle a · tone(t, a) → brightness (or rgb) · layerAt(t, a) · jag: the end is torn by so many metres · cap: closes the end */
  tube(P, R, sides, { layer = 8, bark = 1.5, form = null, tone = null, layerAt = null, jag = 0, cap = false, rnd = Math.random, glow = 0 } = {}) {
    const m = P.length, first = this.n, T = [], q = V(), ring = [], N = V(1, 0, 0), B = V(), C = V();
    for (let i = 0; i < m; i++) T.push(V().subVectors(P[Math.min(m - 1, i + 1)], P[Math.max(0, i - 1)]).normalize());
    if (Math.abs(T[0].x) > 0.9) N.set(0, 0, 1);
    const turns = Math.max(1, Math.round(TAU * R[0] * (form ? 1.2 : 1) / bark)); let run = 0;
    const V0 = rnd() * 3;
    for (let i = 0; i < m; i++) {
      N.addScaledVector(T[i], -N.dot(T[i])).normalize(); B.crossVectors(N, T[i]);
      if (i) run += P[i].distanceTo(P[i - 1]);
      const row = []; ring.push(row);
      for (let j = 0; j < sides; j++) {
        const a = j / sides * TAU, r = R[i] * (form ? form(i / (m - 1), a, P[i].y) : 1), p = V().copy(P[i]).addScaledVector(N, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r);
        if (jag && i === m - 1) p.addScaledVector(T[i], (rnd() - 0.35) * jag);
        row.push(p);
      }
      ring[i].v = V0 - run / bark;
    }
    for (let i = 0; i < m; i++) for (let j = 0; j <= sides; j++) {
      const k = j % sides, a = ring[i][(k + 1) % sides], b = ring[i][(k + sides - 1) % sides], c = ring[Math.min(m - 1, i + 1)][k], d = ring[Math.max(0, i - 1)][k];
      q.crossVectors(B.subVectors(c, d), C.subVectors(a, b)).normalize(); if (!(q.lengthSq() > 0.5)) q.copy(T[i]);
      const t = i / (m - 1), an = k / sides * TAU;
      this.vert(ring[i][k], q, j / sides * turns, ring[i].v, tone ? tone(t, an) : 1, layerAt ? layerAt(t, an) : layer, 0, glow);
    }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < sides; j++) { const a = first + i * (sides + 1) + j, b = a + sides + 1; this.index.push(a, b, b + 1, a, b + 1, a + 1); }
    if (cap) {                                                 // the end is closed with a dark hollow (jag) or a point
      const e = P[m - 1].clone().addScaledVector(T[m - 1], jag ? -R[m - 1] * 0.8 : R[m - 1] * 0.4), o = this.vert(e, T[m - 1], 0.5, 0.5, jag ? 0.22 : 0.9, layer), f = this.n;
      for (let j = 0; j <= sides; j++) this.vert(ring[m - 1][j % sides], T[m - 1], 0.5 + 0.3 * Math.cos(j / sides * TAU), 0.5 + 0.3 * Math.sin(j / sides * TAU), jag ? 0.55 : 0.9, jag ? 2 : layer);
      for (let j = 0; j < sides; j++) this.index.push(o, f + j + 1, f + j);
    }
    return this;
  }
  /** A picture of the plant atlas, a little bent: middle, direction it looks, direction of its upper edge, width and height. `hang`: the middle is that of the upper edge. */
  card(p, look, up, w, h, [ti, tj], { shade = 1, wind = 0.5, normal = null, bend = 0.18, hang = false, flip = false, thin = false } = {}) {
    const s = V().crossVectors(up, look).normalize(), u = V().crossVectors(look, s).normalize(), n = normal ?? look, u0 = ti * TILE + 0.002, v0 = tj * TILE + 0.002, d = TILE - 0.004, c = p.clone(), sx = flip ? -1 : 1;
    if (hang) c.addScaledVector(u, -h / 2);
    const at = (a, b, k) => V().copy(c).addScaledVector(s, a * w / 2).addScaledVector(u, b * h / 2).addScaledVector(look, k * bend * w), tone = (b) => (hang ? shade * (0.78 + 0.22 * b) : shade * (0.9 + 0.1 * b)), sway = (b) => (hang ? wind * (0.5 - 0.5 * b) : wind);
    const put = (a, b, k) => this.vert(at(a, b, k), n, u0 + d * (0.5 + 0.5 * a * sx), v0 + d * (0.5 - 0.5 * b), tone(b), 0, sway(b));
    if (thin) { const q = [put(-1, -1, 0), put(1, -1, 0), put(1, 1, 0), put(-1, 1, 0)]; this.index.push(q[0], q[1], q[2], q[0], q[2], q[3]); return this; }
    const q = [put(-1, -1, 0), put(1, -1, 0), put(1, 1, 0), put(-1, 1, 0), put(0, 0, 1)];
    for (let i = 0; i < 4; i++) this.index.push(q[i], q[(i + 1) % 4], q[4]);
    return this;
  }
  /** Turned body: profile [[radius, height]…] around the axis up at p. */
  lathe(p, up, profile, sides, { tone = null, layer = 8, glowAt = null } = {}) {
    const T = up.clone().normalize(), N = Math.abs(T.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0); N.addScaledVector(T, -N.dot(T)).normalize(); const B = V().crossVectors(N, T), first = this.n, m = profile.length;
    profile.forEach(([r, y], i) => {
      const [r1, y1] = profile[Math.min(m - 1, i + 1)], [r0, y0] = profile[Math.max(0, i - 1)], nr = (y1 - y0), ny = -(r1 - r0), l = Math.hypot(nr, ny) || 1;
      for (let j = 0; j <= sides; j++) { const a = j / sides * TAU, d = V().addScaledVector(N, Math.cos(a)).addScaledVector(B, Math.sin(a)); this.vert(V().copy(p).addScaledVector(d, r).addScaledVector(T, y), V().addScaledVector(d, nr / l).addScaledVector(T, ny / l), j / sides, y * 2, tone ? tone(i / (m - 1)) : 1, layer, 0, glowAt ? glowAt(i / (m - 1)) : 0); }
    });
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < sides; j++) { const a = first + i * (sides + 1) + j, b = a + sides + 1; this.index.push(a, b, b + 1, a, b + 1, a + 1); }
    return this;
  }
  part(solid = true) { return { pos: new Float32Array(this.pos), nor: new Float32Array(this.nor), uv: new Float32Array(this.uv), col: new Uint8Array(this.col), dat: new Uint8Array(this.dat), index: new (this.n > 65535 ? Uint32Array : Uint16Array)(this.index), tris: this.index.length / 3, ...(solid ? {} : { solid: false }) }; }
}

/** A limb that starts at p towards d and bends: `lift` pulls it up (or down), `wob` makes it knotty. */
function limb(rnd, p, d, L, r0, r1, n, { lift = 0, wob = 0.16 } = {}) {
  const P = [p.clone()], R = [r0], q = d.clone().normalize();
  for (let i = 1; i <= n; i++) { q.x += (rnd() - 0.5) * wob * 2; q.y += (rnd() - 0.5) * wob * 1.4 + lift / n; q.z += (rnd() - 0.5) * wob * 2; q.normalize(); P.push(P[i - 1].clone().addScaledVector(q, L / n)); R.push(mix(r0, r1, (i / n) ** 0.8)); }
  return { P, R };
}
const along = ({ P, R }, t) => { const x = Math.min(P.length - 1.001, t * (P.length - 1)), i = Math.floor(x); return { p: P[i].clone().lerp(P[i + 1], x - i), d: V().subVectors(P[i + 1], P[i]).normalize(), r: mix(R[i], R[i + 1], x - i) }; };
const round = (a, tilt) => V(Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt));
const every = (o, k) => { if (k < 2) return o; const P = [], R = []; for (let i = 0; i < o.P.length - 1; i += k) { P.push(o.P[i]); R.push(o.R[i]); } P.push(o.P.at(-1)); R.push(o.R.at(-1)); return { P, R }; };
/** Swelling of a foot into roots: angles of the roots, how far they reach out. */
const flare = (roots, H = 0.9, much = 0.9, flutes = 0.06) => (t, a, y) => { let k = 0; for (const r of roots) { const d = Math.abs(((a - r + Math.PI) % TAU + TAU) % TAU - Math.PI); k += Math.exp(-((d / 0.34) ** 2)); } const low = Math.exp(-Math.max(0, y) / H); return 1 + low * (0.18 + much * k) + flutes * (Math.sin(a * 5 + y * 0.35) + 0.6 * Math.sin(a * 9 - y * 0.6 + 2)); };

/** Bones of a tree: { trunk, limbs: [{P, R, rank}], roots, leaves: [[p, size, tile, shade, wind]] }. */
function growOld(seed, { H = 24, R = 0.62, first = 0.40, crown = 6.6, limbs = 11, leaves = 1 } = {}) {
  const rnd = makeRandom(seed), out = { limbs: [], roots: [], leaves: [], angles: [], R };
  const trunk = limb(rnd, V(0, -0.5, 0), V(0.02, 1, -0.015), H * 0.80, R, R * 0.20, 16, { wob: 0.035, lift: 0.1 }); out.trunk = trunk;
  const n = 6; for (let i = 0; i < n; i++) { const a = (i + (rnd() - 0.5) * 0.7) / n * TAU; out.angles.push(a); const o = R * 1.05, L = 1.5 + rnd() * 2.0; out.roots.push(limb(rnd, V(Math.cos(a) * o, 0.34, Math.sin(a) * o), V(Math.cos(a), -0.16, Math.sin(a)), L, R * 0.34, 0.05, 5, { wob: 0.13, lift: -0.18 })); }
  const mid = V(0, H * 0.66, 0), leaf = (p, s) => {
    const d = V().subVectors(p, mid); d.x /= crown; d.z /= crown; d.y /= H * 0.34; const far = Math.min(1.2, d.length());
    const dir = d.clone().normalize().add(V((rnd() - 0.5) * 1.2, 0.35 + rnd() * 0.5, (rnd() - 0.5) * 1.2)).normalize(), t = rnd() < 0.72 ? CARD.broad[Math.floor(rnd() * 3)] : CARD.elder[Math.floor(rnd() * 2)];
    out.leaves.push({ p, s, t, n: dir, a: rnd() * TAU, shade: (0.42 + 0.62 * smooth(0.25, 1.05, far)) * (0.78 + 0.34 * smooth(-0.8, 0.9, d.y)), wind: 0.25 + 0.5 * far });
  };
  for (let k = 0; k < limbs; k++) {
    const t = first + (0.985 - first) * (k / (limbs - 1)) ** 0.9, at = along(trunk, t), a = k * 2.4 + rnd() * 0.7, L = crown * (0.62 + 0.42 * Math.sin(Math.PI * clamp01((t - first) / (1 - first) * 0.75 + 0.25))) * (0.8 + rnd() * 0.35);
    const b = limb(rnd, at.p, round(a, 0.25 + 0.7 * (t - first)), L, at.r * 0.52, 0.045, 6, { lift: 0.35, wob: 0.20 }); out.limbs.push({ ...b, rank: 0 });
    for (let s = 0; s < 4; s++) { const u = 0.32 + 0.2 * s, c = along(b, u), a2 = a + (s % 2 ? 1 : -1) * (0.6 + rnd() * 0.6), sub = limb(rnd, c.p, round(a2, 0.15 + rnd() * 0.5), L * (0.42 - 0.05 * s), c.r * 0.6, 0.02, 3, { lift: 0.2, wob: 0.22 }); out.limbs.push({ ...sub, rank: 1 }); for (const v of [0.45, 0.8, 1]) for (let q = 0; q < 2 * leaves; q++) leaf(along(sub, v).p.add(V((rnd() - 0.5) * 1.5, (rnd() - 0.3) * 1.2, (rnd() - 0.5) * 1.5)), 1.75 + rnd() * 1.0); }
    for (let q = 0; q < 3 * leaves; q++) leaf(along(b, 0.7 + 0.3 * rnd()).p.add(V((rnd() - 0.5) * 1.3, rnd() * 1.1, (rnd() - 0.5) * 1.3)), 1.8 + rnd() * 1.0);
  }
  for (let k = 0; k < 4; k++) { const at = along(trunk, 0.16 + 0.07 * k + rnd() * 0.05); out.limbs.push({ ...limb(rnd, at.p, round(rnd() * TAU, 0.1), 0.6 + rnd() * 1.5, at.r * 0.2, 0.03, 3, { wob: 0.25 }), rank: 1, bare: true }); }      // dead stubs below the crown
  return out;
}
/** Dead tree: broken off above, a few bare limbs, twigs as pictures. */
function growDead(seed, { H = 12, R = 0.42, limbs = 8 } = {}) {
  const rnd = makeRandom(seed), out = { limbs: [], roots: [], leaves: [], angles: [], R, jag: 0.9 };
  out.trunk = limb(rnd, V(0, -0.4, 0), V(0.04, 1, 0.02), H, R, R * 0.36, 11, { wob: 0.07 });
  for (let i = 0; i < 5; i++) { const a = (i + (rnd() - 0.5) * 0.7) / 5 * TAU; out.angles.push(a); out.roots.push(limb(rnd, V(Math.cos(a) * R, 0.26, Math.sin(a) * R), V(Math.cos(a), -0.15, Math.sin(a)), 1.2 + rnd() * 1.2, R * 0.36, 0.04, 4, { wob: 0.15, lift: -0.18 })); }
  for (let k = 0; k < limbs; k++) {
    const t = 0.34 + 0.6 * k / (limbs - 1), at = along(out.trunk, t), a = k * 2.4 + rnd(), L = (1.6 + rnd() * 2.6) * (1.15 - 0.5 * t), b = limb(rnd, at.p, round(a, 0.3 + rnd() * 0.4), L, at.r * 0.42, 0.03, 5, { wob: 0.28, lift: 0.1 }); out.limbs.push({ ...b, rank: 0 });
    for (let s = 0; s < 3; s++) { const c = along(b, 0.4 + 0.25 * s), sub = limb(rnd, c.p, round(a + (s % 2 ? 1 : -1) * (0.5 + rnd()), rnd() * 0.8 - 0.1), L * 0.4, c.r * 0.6, 0.012, 3, { wob: 0.3 }); out.limbs.push({ ...sub, rank: 1 }); const e = along(sub, 0.8), dir = round(rnd() * TAU, rnd()); out.leaves.push({ p: e.p, s: 1.1 + rnd() * 0.6, t: CARD.twig[0], n: dir, a: rnd() * TAU, shade: 0.8, wind: 0.25 }); }
  }
  return out;
}
/** Flesh on the bones. d: { sides: [trunk, limb, twig], step: points left out, leaves: every n-th, size, thin } */
function dress(tree, d, look = {}) {
  const wood = new Shape(), leaf = new Shape(), rnd = makeRandom(3), form = flare(tree.angles, look.high ?? 0.9, look.much ?? 0.8), dark = look.tone ?? 1;
  const t0 = every(tree.trunk, d.step); wood.tube(t0.P, t0.R, d.sides[0], { form, rnd, bark: look.bark ?? 1.5, tone: (t) => dark * (0.62 + 0.38 * smooth(0, 0.12, t)) * (1 - 0.35 * smooth(0.55, 1, t)), jag: tree.jag ?? 0, cap: !!tree.jag, layer: look.layer ?? 8 });
  if (d.roots !== false) for (const r of tree.roots) { const o = every(r, d.step); wood.tube(o.P, o.R, Math.max(3, d.sides[1] - 1), { rnd, tone: () => dark * 0.72, layer: look.layer ?? 8 }); }
  for (const l of tree.limbs) { if (l.rank > d.rank) continue; const o = every(l, d.step); wood.tube(o.P, o.R, l.rank ? d.sides[2] : d.sides[1], { rnd, tone: () => dark * 0.8, layer: look.layer ?? 8 }); }
  tree.leaves.forEach((l, i) => { if (i % d.leaves) return; const up = V(Math.cos(l.a), 0.6, Math.sin(l.a)); leaf.card(l.p, l.n, up, l.s * d.size, l.s * d.size, l.t, { shade: l.shade * (look.leaf ?? 1), wind: l.wind, normal: V(l.n.x, l.n.y * 0.8 + 0.25, l.n.z).normalize(), thin: d.thin, flip: i % 2 === 0 }); });
  return { solid: wood.part(), leaf: leaf.part() };
}
const FULL = { sides: [14, 6, 4], step: 1, rank: 1, leaves: 1, size: 1 }, HALF = { sides: [8, 4, 3], step: 2, rank: 0, leaves: 3, size: 1.55, thin: true }, FINE = { sides: [26, 9, 5], step: 1, rank: 1, leaves: 1, size: 1 };
export const MORE_KINDS = ['old', 'dead'];
let bones = null;
const skeletons = () => (bones ??= { old: growOld(11), oldFine: growOld(11, { leaves: 2 }), dead: growDead(23) });
/** Adds the models of the kinds that only this chapter has. `forest`: pictures for far away (from forest2.webp; without it the most similar kind). */
export function growKinds(parts, forest) {
  const s = skeletons();
  parts.old_0 = dress(s.old, FULL); parts.old_1 = dress(s.old, HALF); parts.dead_0 = dress(s.dead, FULL, { tone: 1.15 }); parts.dead_1 = dress(s.dead, { ...HALF, leaves: 1, size: 1 }, { tone: 1.15 });
  forest.old ??= forest.broad.map((f) => ({ ...f, size: [f.size[0] * 2.2, f.size[1] * 2.3], off: f.off * 2 })); forest.dead ??= forest.fir_c.map((f) => ({ ...f, size: [f.size[0] * 0.7, f.size[1] * 0.75], off: f.off * 0.7 }));
}
export function growFine(more) { const s = skeletons(); more.old_u = dress(s.oldFine, { ...FINE, size: 0.86 }); more.dead_u = dress(s.dead, FINE, { tone: 1.15 }); }

// ───────────────────────────────────────────── the wood ─────────────────────────────────────────────

const [FIR, FIR2, FIR3, BROAD, OAK, ELDER, BIRCH, WILLOW, , PINE] = KINDS.keys(), OLD = KINDS.length, DEAD = OLD + 1;
const TRUNK = { oak: 0.55, pine: 0.36, birch: 0.24, willow: 0.66, dead: 0.42 };
const WIDE = [0.42, 0.42, 0.40, 0.50, 0.85, 0.62, 0.30, 0.95, 0.42, 0.42, 0.95, 0.62];
/** The three old ones (and the other half of the split one): where the level has their trunks. */
const OLD_ONES = [[149, 106], [145.5, 102.5], [89, 172], [168, 210]];
const _n = V();
export function plantWood(level, houses, land) {
  const rnd = makeRandom(177), T = level.terrain, out = [], [sx, sz] = level.size, choose = (...list) => { let r = rnd(); for (const [k, p] of list) { r -= p; if (r <= 0) return k; } return list[0][0]; };
  const slope = (x, z) => { const y = Math.max(0.3, T.normalAt(x, z, _n).y); return Math.sqrt(1 - y * y) / y; };
  const put = (x, z, k, s) => out.push(item(x, T.heightAt(x, z) - 0.06 - Math.min(0.9, slope(x, z) * s * WIDE[k]), z, rnd() * TAU, s, 0.86 + rnd() * 0.28, { k, e: T.edgeAt(x, z) }));
  for (const c of level.props.colliders) {
    if (c.h !== 6 || c.r === undefined || OLD_ONES.some(([a, b]) => Math.hypot(c.x - a, c.z - b) < 0.8)) continue;
    const kind = land.species(c.x, c.z) ?? 'oak', s = c.r / (TRUNK[kind] ?? 0.5), v = 0.94 + rnd() * 0.14;
    if (kind === 'birch') put(c.x, c.z, BIRCH, (s < 0.75 ? 0.55 : 1.12 * s) * v);
    else if (kind === 'willow') put(c.x, c.z, WILLOW, 1.02 * Math.min(1.25, s) * v);
    else if (kind === 'dead') put(c.x, c.z, DEAD, 0.95 * s * v);
    else if (kind === 'pine') put(c.x, c.z, T.pathDistance(c.x, c.z) < 7 ? choose([PINE, 0.62], [DEAD, 0.08], [OLD, 0.30]) : choose([FIR, 0.42], [FIR2, 0.33], [PINE, 0.25]), 1.10 * s * v);
    else if (c.r > 0.75) put(c.x, c.z, OLD, 1.02 * s * 0.80 * v);
    else put(c.x, c.z, OLD, 0.90 * s * v);
  }
  const step = 3.4, cells = new Map(), key = (x, z) => Math.floor(x / 6) + Math.floor(z / 6) * 1000, note = (t) => { const k = key(t.x, t.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); };
  out.forEach(note);
  const near = (x, z, r) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) for (const t of cells.get(key(x + i * 6, z + j * 6)) ?? []) if (Math.hypot(t.x - x, t.z - z) < r) return true; return false; };
  for (let j = 1; j * step < sz; j++) for (let i = 1; i * step < sx; i++) {
    const x = (i + (rnd() - 0.5) * 0.9) * step, z = (j + (rnd() - 0.5) * 0.9) * step, e = T.edgeAt(x, z), r = rnd(), open = rnd();
    if (e < 2.0 || e > 46 || x < 1 || z < 1 || x > sx - 1 || z > sz - 1 || houses.some((o) => Math.hypot(x - o.x, z - o.z) < Math.max(o.w, o.d) * 0.6 + 3.6) || T.normalAt(x, z, _n).y < 0.56) continue;
    if (r > 0.60 + 0.60 * noise(x / 13, z / 13, 7) || land.toWater(x, z) < 1.2 || land.open(x, z) > open || near(x, z, 2.7)) continue;
    const zone = noise(x / 19, z / 19, 3), stand = noise(x / 11, z / 11, 27), wet = land.toWater(x, z); let k;
    if (z > 572) k = choose([BIRCH, 0.55], [OLD, 0.2], [FIR, 0.25]);
    else if (wet < 14) k = choose([WILLOW, 0.2], [OLD, 0.42], [DEAD, 0.16], [ELDER, 0.22]);
    else if (z > 370 && z < 520) k = choose([FIR, 0.42], [PINE, 0.26], [FIR2, 0.22], [DEAD, 0.10]);
    else if (stand > 0.72) k = choose([BIRCH, 0.6], [OLD, 0.4]);
    else if (zone > 0.52) k = choose([FIR, 0.44], [FIR2, 0.32], [PINE, 0.16], [DEAD, 0.08]);
    else k = choose([OLD, 0.62], [BROAD, 0.12], [ELDER, 0.18], [DEAD, 0.08]);
    const s = k === OLD ? 0.72 + rnd() * 0.42 : k === FIR || k === FIR2 || k === PINE ? 0.80 + rnd() * 0.52 : k === BIRCH ? 0.9 + rnd() * 0.45 : k === DEAD ? 0.7 + rnd() * 0.6 : 0.95 + rnd() * 0.5;
    put(x, z, k, s); note(out.at(-1));
  }
  return out;
}

/** Walls of the ravine: pieces of scanned cliff in front of the lines that the level calls cliffs. → [{ part, item }] like planRock() */
export function ravine(level, parts) {
  const T = level.terrain, rnd = makeRandom(61), out = [], size = {}, WALLS = ['cliff0', 'cliff1', 'cliff2', 'cliff3', 'cliff4'];
  for (const k of WALLS) { const p = parts[`${k}_1`].solid.pos; let w = 0, h = 0; const front = []; for (let i = 0; i < p.length; i += 3) { w = Math.max(w, Math.abs(p[i])); h = Math.max(h, p[i + 1]); } for (let i = 0; i < p.length; i += 3) if (p[i + 1] < h * 0.45) front.push(p[i + 2]); front.sort((a, b) => a - b); size[k] = { w, h, front: front[Math.floor(front.length * 0.96)] }; }
  let last = -1;
  for (const c of (level.chapter.props ?? []).filter((p) => p.type === 'cliff')) {
    const [ax, az] = c.from, [bx, bz] = c.to, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2, H = c.height ?? 9;
    const side = T.pathDistance(mx + uz * 5, mz - ux * 5) < T.pathDistance(mx - uz * 5, mz + ux * 5) ? 1 : -1, wide = T.edgeAt(mx - uz * 6 * side, mz + ux * 6 * side) < -2;
    for (const [way, off, high] of [[side, 1.7, 1.22], ...(wide ? [[-side, 1.4, 1.05]] : [])]) {
      const nx = uz * way, nz = -ux * way;
      for (let at = -1.0; at < L + 1;) {
        let k; do k = Math.floor(rnd() * WALLS.length); while (k === last); last = k;
        const m = size[WALLS[k]], s = H * high * (0.9 + rnd() * 0.3) / m.h, half = m.w * s, q = at + half * 0.75, x = ax + ux * q + nx * (off - m.front * s * 0.86), z = az + uz * q + nz * (off - m.front * s * 0.86), yaw = Math.atan2(nx, nz) + (rnd() - 0.5) * 0.25;
        let y = 1e9; for (const d of [-0.7, 0, 0.7]) y = Math.min(y, T.heightAt(ax + ux * (q + d * half) + nx * 2.2, az + uz * (q + d * half) + nz * 2.2));
        out.push({ part: WALLS[k], item: item(x, y - 0.7 - rnd() * 0.4, z, yaw, s, 0.86 + rnd() * 0.2, { r: m.w * s, h: m.h * s }) });
        at += half * 1.45;
      }
    }
  }
  return out;
}

/** Where the cold light of the mushrooms lies on the ground. */
export const glowsOf = (found) => (found.mushrooms ?? []).map((o) => ({ x: o.x, z: o.z, r: 1.5 + 1.1 * o.s, k: 0.40 + 0.18 * o.s }));
/** What the level itself has scattered: kind → [{ x, y, z, yaw, s }]. */
export function things(level) {
  const out = {}, m = new THREE.Matrix4();
  for (const pool of propsOf(level)?.batch?._pools ?? []) {
    const kind = /^(mushrooms|log|stump)\b/.exec(pool.key ?? '')?.[1]; if (!kind) continue;
    for (let i = 0; i < pool.matrices.length; i += 16) { m.fromArray(pool.matrices, i); const e = m.elements; (out[kind] ??= []).push({ x: e[12], y: e[13], z: e[14], yaw: Math.atan2(e[8], e[10]), s: Math.hypot(e[0], e[1], e[2]), v: Number(/:(\d)/.exec(pool.key)?.[1] ?? 0) }); }
  }
  return out;
}

// ───────────────────────────────────────────── the three old ones ─────────────────────────────────────────────

const leafy = (S, rnd, p, s, n, tile, o = {}) => S.card(p, n, V(rnd() - 0.5, 0.7, rnd() - 0.5), s, s, tile, { normal: V(n.x, n.y * 0.7 + 0.3, n.z).normalize(), ...o });
/** Roots that run over the ground and over whatever lies there. top(x, z) → height. */
function creep(rnd, top, x, z, a, L, r0, n = 9, wob = 0.5, start = 0.5) { const P = [], R = []; let q = a; for (let i = 0; i <= n; i++) { const r = mix(r0, 0.05, (i / n) ** 0.8); P.push(V(x, top(x, z) + mix(start, -0.10, smooth(0, 0.5, i / n)) + r * 0.25, z)); R.push(r); q += (rnd() - 0.5) * wob; x += Math.cos(q) * L / n; z += Math.sin(q) * L / n; } return { P, R }; }
/** A crown of heavy limbs with leaves. */
function crownOn(rnd, wood, leaf, trunk, { from, limbs, L, r, turn = 0, spread = TAU, lift = 0.3, tilt = 0.35, tiles, size = 2.3, d, mid, reach, per = 3, shade = 1 }) {
  for (let k = 0; k < limbs; k++) {
    const t = from + (0.98 - from) * k / Math.max(1, limbs - 1), at = along(trunk, t), a = turn + (spread >= TAU ? k * 2.4 : (((k * 0.618) % 1) - 0.5) * spread) + (rnd() - 0.5) * 0.4, len = L * (0.75 + 0.4 * rnd()) * (1.1 - 0.35 * t), b = limb(rnd, at.p, round(a, tilt + 0.4 * rnd()), len, Math.min(at.r * 0.62, r), 0.06, 8, { lift, wob: 0.24 });
    wood.tube(b.P, b.R, d.sides[1], { rnd, tone: () => 0.8 });
    for (let s = 0; s < 6; s++) {
      const c = along(b, 0.28 + 0.13 * s), sub = limb(rnd, c.p, round(a + (s % 2 ? 1 : -1) * (0.5 + rnd() * 0.7), 0.1 + rnd() * 0.6), len * (0.44 - 0.03 * s), c.r * 0.55, 0.025, 4, { lift: 0.2, wob: 0.26 });
      if (d.rank) wood.tube(sub.P, sub.R, d.sides[2], { rnd, tone: () => 0.75 });
      for (const v of [0.35, 0.65, 0.9, 1]) for (let q = 0; q < per; q++) { const p = along(sub, v).p.add(V((rnd() - 0.5) * 1.9, (rnd() - 0.3) * 1.5, (rnd() - 0.5) * 1.9)), o = V().subVectors(p, mid).divide(reach), far = Math.min(1.2, o.length()), keep = rnd(); if (keep < d.share) leafy(leaf, rnd, p, (size * (0.8 + rnd() * 0.5)) * d.size, o.normalize().add(V((rnd() - 0.5), 0.3 + rnd() * 0.5, (rnd() - 0.5))).normalize(), tiles[Math.floor(rnd() * tiles.length)], { shade: shade * (0.42 + 0.6 * smooth(0.25, 1.05, far)), wind: 0.25 + 0.45 * far, thin: d.thin }); }
    }
  }
}
const DETAIL = [{ sides: [30, 9, 5], rank: 1, share: 1, size: 0.95, step: 1 }, { sides: [22, 7, 4], rank: 1, share: 0.62, size: 1.16, step: 1, thin: true }, { sides: [9, 4, 3], rank: 0, share: 0.20, size: 1.9, step: 2, thin: true }];

/** Split by lightning: two halves that lean away from each other, charred and torn where they were one; one is dead, the other goes on growing. */
function splitTree(d, H) {
  const rnd = makeRandom(401), wood = new Shape(), leaf = new Shape(), C = V(147.2, 0, 104.2), y0 = H(C.x, C.z), top = (x, z) => H(x + C.x, z + C.z) - y0;
  const half = (px, pz, R, inner, lean, height, alive) => {
    const x = px - C.x, z = pz - C.z, b = top(x, z), dx = -Math.cos(inner), dz = -Math.sin(inner), n = alive ? 15 : 12, P = [], Rs = [], roots = [];
    for (let i = 0; i < 5; i++) roots.push(inner + Math.PI + (i - 2) * 0.62 + (rnd() - 0.5) * 0.25);
    for (let i = 0; i <= n; i++) { const t = i / n, bow = alive ? lean * Math.sin(t * 2.3) : lean * t ** 1.3; P.push(V(x + dx * bow + Math.sin(t * 7 + x) * 0.16 * t, b - 0.5 + t * (height + 0.5), z + dz * bow + Math.cos(t * 6 + z) * 0.16 * t)); Rs.push(R * (alive ? mix(1, 0.30, t ** 0.9) : mix(1, 0.50, t))); }
    const f = flare(roots, 1.1, 0.75, 0.05), far = (a) => Math.cos(a - inner);
    // the inner side is torn flat up to the height where the bolt let go of it
    const torn = (t) => (alive ? smooth(0.62, 0.30, t) : 1), form = (t, a, y) => { const k = far(a), cut = torn(t) * smooth(0.10, 0.55, k); return f(t, a, y - b) * mix(1.05, 0.50 / Math.max(0.42, k) * (1 + 0.10 * Math.sin(y * 3.1 + a * 7) + 0.07 * Math.sin(y * 7.3)), cut); };
    const o = every({ P, R: Rs }, d.step);
    wood.tube(o.P, o.R, d.sides[0], { rnd, bark: 1.7, form, layerAt: (t, a) => (torn(t) * smooth(0.10, 0.55, far(a)) > 0.45 ? 2 : 8), tone: (t, a) => { const k = torn(t) * smooth(0.10, 0.50, far(a)); return mix((alive ? 0.95 : 1.12) * (0.62 + 0.38 * smooth(0, 0.15, t)), 0.20 + 0.34 * smooth(0.35, 0.9, t + 0.12 * Math.sin(a * 9)), k); }, jag: alive ? 0 : 2.6, cap: !alive });
    if (d.rank) for (const a of roots) { const r = creep(rnd, top, x + Math.cos(a) * R * 1.25, z + Math.sin(a) * R * 1.25, a, 3 + rnd() * 3.4, R * 0.30, 8, 0.4, 0.40); wood.tube(r.P, r.R, d.sides[2] + 2, { rnd, tone: () => 0.7 }); }
    return { P, R: Rs };
  };
  const toLive = Math.atan2(102.5 - 106, 145.5 - 149), dead = half(149, 106, 1.28, toLive, 2.4, 10.5, false), live = half(145.5, 102.5, 1.14, toLive + Math.PI, 3.6, 21, true);
  for (let k = 0; k < 6; k++) { const at = along(dead, 0.42 + 0.09 * k), b = limb(rnd, at.p, round(toLive + Math.PI + (((k * 0.618) % 1) - 0.5) * 3.4, 0.25 + rnd() * 0.5), 2.2 + rnd() * 3, at.r * 0.36, 0.04, 6, { wob: 0.32 }); wood.tube(b.P, b.R, d.sides[1], { rnd, tone: () => 0.95, jag: 0.3 }); if (d.rank) for (let s = 0; s < 3; s++) { const c = along(b, 0.4 + 0.25 * s), q = limb(rnd, c.p, round(rnd() * TAU, 0.4), 0.9 + rnd(), c.r * 0.5, 0.015, 3, { wob: 0.35 }); wood.tube(q.P, q.R, d.sides[2], { rnd, tone: () => 0.9 }); leafy(leaf, rnd, q.P.at(-1), 1.3, round(rnd() * TAU, 0.6), CARD.twig[0], { shade: 0.8, wind: 0.2, thin: true }); } }
  if (d.rank) for (let k = 0; k < 9; k++) { const a = rnd() * TAU, r = rnd() * 0.9, x = r * Math.cos(a), z = r * Math.sin(a), h = 0.18 + rnd() * 0.42; wood.tube([V(x, top(x, z) - 0.2, z), V(x + (rnd() - 0.5) * 0.2, top(x, z) + h, z + (rnd() - 0.5) * 0.2)], [0.16 + rnd() * 0.12, 0.03], 4, { rnd, layer: 2, tone: () => 0.35 }); }        // splinters where the heart of the tree was
  const mid = along(live, 0.95).p.add(V(0, 0.5, 0));
  crownOn(rnd, wood, leaf, live, { from: 0.50, limbs: 11, L: 8.6, r: 0.42, turn: toLive, spread: 4.6, tiles: [...CARD.oak, ...CARD.elder, CARD.broad[1]], d, mid, reach: V(9.5, 7, 9.5) });
  return { at: [C.x, y0, C.z], solid: wood.part(), leaf: leaf.part(), r: 13, h: 26 };
}

/** Grown around a boulder: the trunk leans over it, bends upwards behind it, and roots as thick as a man hold the stone. */
function crookedTree(d, H, stone) {
  const rnd = makeRandom(577), wood = new Shape(), leaf = new Shape(), C = V(89, 0, 172), y0 = H(C.x, C.z), top = (x, z) => Math.max(H(x + C.x, z + C.z), stone(x + C.x, z + C.z)) - y0, bx = 1.5, bz = -4.5, peak = Math.max(1.6, top(bx, bz));
  const way = [[0, -0.6, 0, 1.55], [0.02, 0.6, -0.02, 1.45], [0.1, 1.7, -0.45, 1.36], [0.35, peak + 0.35, -1.5, 1.28], [0.75, peak + 1.15, -2.9, 1.22], [1.2, peak + 1.9, -4.2, 1.14], [1.5, peak + 3.3, -5.0, 1.02], [1.45, peak + 5.2, -5.0, 0.90], [1.1, peak + 7.4, -4.5, 0.78], [0.9, peak + 9.8, -4.1, 0.64], [1.1, peak + 12.2, -4.0, 0.48], [1.3, peak + 14.2, -4.2, 0.30]];
  const curve = (k) => new THREE.CatmullRomCurve3(way.map((p) => V(p[0], p[1], p[2]))).getPoint(k), n = 26, P = [], R = []; for (let i = 0; i <= n; i++) { const t = i / n, q = t * (way.length - 1), j = Math.min(way.length - 2, Math.floor(q)); P.push(curve(t)); R.push(mix(way[j][3], way[j + 1][3], q - j)); }
  const roots = [0.3, 1.25, 2.1, 3.0, 3.9, 5.6], f = flare(roots, 0.9, 0.7, 0.09), trunk = { P, R }, o = every(trunk, d.step);
  wood.tube(o.P, o.R, d.sides[0], { rnd, bark: 1.7, form: (t, a, y) => (t < 0.16 ? f(t, a, y) : 1 + 0.10 * Math.sin(a * 4 + y * 0.9) + 0.06 * Math.sin(a * 9 - y * 1.3)), tone: (t) => 0.62 + 0.36 * smooth(0, 0.12, t) });
  for (const a of roots) { const r = creep(rnd, top, Math.cos(a) * 1.8, Math.sin(a) * 1.8, a, 4 + rnd() * 3, 0.46, 9, 0.45, 0.55); if (d.rank || rnd() < 0.5) wood.tube(r.P, r.R, d.sides[2] + 3, { rnd, tone: () => 0.72 }); }
  // the holding roots: from the bend down over the stone into the earth on its far side
  for (const [t, a, L, r] of [[0.36, -1.25, 5.4, 0.42], [0.40, -0.55, 5.0, 0.36], [0.38, -2.2, 5.2, 0.38], [0.45, -1.7, 4.6, 0.30], [0.33, 0.2, 4.4, 0.32], [0.42, -2.9, 4.8, 0.30], [0.47, -0.95, 4.2, 0.24]]) {
    const at = along(trunk, t).p, Q = [at.clone()], S = [r * 1.35]; let x = at.x + Math.cos(a) * 0.9, z = at.z + Math.sin(a) * 0.9, q = a;
    for (let i = 1; i <= 11; i++) { const k = i / 11, h = top(x, z), y = i < 3 ? Math.max(h + r * 0.5, mix(at.y, h, i / 3)) : h + r * mix(0.45, -0.3, k); Q.push(V(x, y, z)); S.push(mix(r, 0.09, k)); q += (rnd() - 0.5) * 0.5; x += Math.cos(q) * L / 11; z += Math.sin(q) * L / 11; }
    wood.tube(Q, S, d.sides[2] + 3, { rnd, tone: (k) => 0.92 - 0.25 * k });
  }
  crownOn(rnd, wood, leaf, trunk, { from: 0.60, limbs: 12, L: 8.8, r: 0.44, tiles: [...CARD.elder, ...CARD.broad], d, mid: V(1.2, peak + 11, -4.2), reach: V(9.5, 6.5, 9.5), tilt: 0.2 });
  return { at: [C.x, y0, C.z], solid: wood.part(), leaf: leaf.part(), r: 13, h: 22 };
}

/** The giant willow: a leaning, hollow trunk that forks low, and curtains of twigs, long over the water, high where people walk. */
function willowTree(d, H, water) {
  const rnd = makeRandom(733), wood = new Shape(), leaf = new Shape(), C = V(168, 0, 210), y0 = H(C.x, C.z), top = (x, z) => H(x + C.x, z + C.z) - y0, lean = V(0.92, 0, -0.2);
  const P = [], R = []; for (let i = 0; i <= 12; i++) { const t = i / 12; P.push(V(lean.x * 1.5 * t * t + 0.1 * Math.sin(t * 6), -0.6 + 5.4 * t, lean.z * 1.5 * t * t)); R.push(mix(1.62, 1.36, smooth(0, 0.8, t))); }
  const roots = [0.1, 1.0, 2.0, 3.1, 4.2, 5.3], f = flare(roots, 1.0, 0.7, 0.10), hollow = 1.75, o = every({ P, R }, d.step);         // the hollow looks to the south-west, where the way comes along
  wood.tube(o.P, o.R, d.sides[0], { rnd, bark: 1.9, form: (t, a, y) => { const k = Math.max(0, Math.cos(a - hollow)) ** 6 * smooth(0.10, 0.2, t) * smooth(0.62, 0.42, t); return f(t, a, y) * (1 - 0.34 * k); }, tone: (t, a) => (0.66 + 0.34 * smooth(0, 0.15, t)) * (1 - 0.85 * Math.max(0, Math.cos(a - hollow)) ** 7 * smooth(0.10, 0.2, t) * smooth(0.62, 0.42, t)) });
  for (const a of roots) { const r = creep(rnd, top, Math.cos(a) * 1.9, Math.sin(a) * 1.9, a, 4 + rnd() * 3.5, 0.44, 9, 0.5, 0.5); if (d.rank || rnd() < 0.5) wood.tube(r.P, r.R, d.sides[2] + 3, { rnd, tone: () => 0.7 }); }
  const fork = P.at(-1), curtain = (p, s) => {
    const x = p.x + C.x, z = p.z + C.z, wet = Math.hypot(x - 186, z - 206) < 13.5, floor = (wet ? water + 0.25 + rnd() * 1.2 : H(x, z) + 3.0 + rnd() * 1.3) - y0, L = Math.min(p.y - floor, 3.2 + rnd() * 4.2); if (L < 0.9) return;
    const a = rnd() * TAU, side = V(Math.cos(a), 0, Math.sin(a)), out = V(p.x, 0, p.z).normalize(), parts = Math.max(1, Math.round(L / 3.0));
    for (let k = 0; k < parts; k++) leaf.card(p.clone().add(V((rnd() - 0.5) * 0.3, -L * k / parts + 0.15, (rnd() - 0.5) * 0.3)), side, V(0, 1, 0), s * (1 - 0.12 * k), L / parts * 1.18, CARD.willow[Math.floor(rnd() * 2)], { hang: true, normal: V(out.x * 0.8, 0.45, out.z * 0.8).normalize(), shade: (0.66 + 0.42 * rnd()) * (0.75 + 0.25 * smooth(4, 13, p.y)), wind: 0.55 + 0.35 * k / parts, thin: d.thin || k > 0, bend: 0.06 });
  };
  for (let k = 0; k < 7; k++) {
    const a = k * 0.898 + 0.3, b = limb(rnd, fork.clone().add(V(Math.cos(a) * 0.4, -0.5 - 0.25 * (k % 3), Math.sin(a) * 0.4)), round(a, 0.95 + 0.25 * (k % 2)), 9.5 + rnd() * 2.5, 0.62 - 0.03 * k, 0.12, 11, { wob: 0.18, lift: -0.55 }); wood.tube(b.P, b.R, d.sides[1] + 1, { rnd, tone: () => 0.85 });
    for (let s = 0; s < 8; s++) {
      const c = along(b, 0.30 + 0.088 * s), a2 = a + (s % 2 ? 1 : -1) * (0.35 + rnd() * 0.8), q = limb(rnd, c.p, round(a2, 0.35 + rnd() * 0.5), 3.6 + rnd() * 2.6, c.r * 0.5, 0.03, 6, { wob: 0.18, lift: -1.1 }); if (d.rank) wood.tube(q.P, q.R, d.sides[2], { rnd, tone: () => 0.8 });
      for (let v = 0; v < 9; v++) { const keep = rnd(), p = along(q, 0.25 + 0.75 * v / 8).p; if (keep < Math.min(1, d.share * 1.15)) curtain(p.add(V((rnd() - 0.5) * 0.9, 0.1, (rnd() - 0.5) * 0.9)), (1.7 + rnd() * 0.7) * (d.share < 0.3 ? 1.7 : d.share < 0.8 ? 1.15 : 1)); }
    }
  }
  return { at: [C.x, y0, C.z], solid: wood.part(), leaf: leaf.part(), r: 14, h: 17 };
}

// ───────────────────────────────────────────── mushrooms, bones, logs ─────────────────────────────────────────────

/** A troop of glowing mushrooms; `aCol.a` = how much a place shines. */
export function mushroomPart(seed, n, sides) {
  const S = new Shape(), rnd = makeRandom(seed);
  for (let k = 0; k < n; k++) {
    const a = rnd() * TAU, d = k ? 0.05 + rnd() * 0.24 : 0, h = (0.07 + rnd() * 0.11) * (k ? 1 : 1.5), r = h * (0.34 + rnd() * 0.24), x = Math.cos(a) * d, z = Math.sin(a) * d, tip = V(x + (rnd() - 0.5) * h * 0.5 + Math.cos(a) * h * 0.18, h, z + (rnd() - 0.5) * h * 0.5 + Math.sin(a) * h * 0.18), up = V((tip.x - x) * 0.8, h, (tip.z - z) * 0.8).normalize();
    S.tube([V(x, -0.04, z), V(mix(x, tip.x, 0.35), h * 0.5, mix(z, tip.z, 0.35)), tip], [r * 0.20, r * 0.13, r * 0.12], Math.max(3, sides - 4), { rnd, tone: (t) => [0.55 + 0.4 * t, 0.62 + 0.4 * t, 0.6 + 0.4 * t], layer: 5, glow: 0.14 });
    S.lathe(tip, up, [[r * 0.12, -r * 0.05], [r * 0.60, -r * 0.16], [r * 0.98, -r * 0.30]], sides, { layer: 1, tone: () => 1, glowAt: () => 1 });                    // gills: they shine
    S.lathe(tip, up, [[r, -r * 0.31], [r * 0.96, -r * 0.12], [r * 0.72, r * 0.18], [r * 0.38, r * 0.36], [0.001, r * 0.44]], sides, { layer: 0, tone: (t) => 0.75 + 0.25 * t, glowAt: (t) => 0.62 - 0.40 * t });
  }
  return S.part();
}
export function mushroomMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  return patch(m, 'shroom', { ...pick('uTime') }, [
    ['#include <common>', `#include <common>\nattribute vec4 aCol; attribute float aLayer; attribute vec2 aUv; varying vec3 vC; varying float vGlow; varying float vFade; varying float vSeed; varying vec2 vU; varying float vKind;\n${INSTANCE}`],
    ['#include <beginnormal_vertex>', 'vec3 objectNormal = turn(normal);'],
    ['#include <begin_vertex>', 'vec3 transformed = turn(position) * iA.w + iA.xyz; vC = aCol.rgb * 1.992; vGlow = aCol.a; vFade = iB.w; vSeed = fract(iA.x * 0.37 + iA.z * 0.61); vU = aUv; vKind = aLayer;'],
  ], [
    ['#include <common>', `#include <common>\nvarying vec3 vC; varying float vGlow; varying float vFade; varying float vSeed; varying vec2 vU; varying float vKind; uniform float uTime;\n${HASH}`],
    ['#include <clipping_planes_fragment>', `${FADE}#include <clipping_planes_fragment>`],
    ['#include <map_fragment>', `vec3 tint = mix(vec3(0.16, 0.92, 0.80), vec3(0.24, 0.62, 1.0), smoothstep(0.55, 0.95, vSeed)); float rib = vKind > 0.5 && vKind < 1.5 ? 0.62 + 0.38 * sin(vU.x * 150.0) : 1.0;
      diffuseColor.rgb = vC * mix(vec3(0.16, 0.19, 0.18), vec3(0.05, 0.13, 0.14), vGlow);`],
    ['#include <opaque_fragment>', `{ float beat = 0.86 + 0.14 * sin(uTime * 0.9 + vSeed * 40.0), edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
      outgoingLight += tint * tint * vGlow * rib * beat * (0.34 + 0.75 * edge) + vec3(0.45, 1.0, 0.9) * vGlow * vGlow * 0.10 * beat; }\n#include <opaque_fragment>`],
    ['#include <lights_fragment_maps>', ''], ['#include <envmap_fragment>', ''],
  ]);
}

/** Bones that a big wolf leaves: ribs over a spine, long bones, a skull of a deer. */
export function bonePile(seed, big) {
  const S = new Shape(), rnd = makeRandom(seed), tone = () => { const k = 0.98 + rnd() * 0.3; return [k * 1.06, k, k * 0.86]; }, bone = (a, b, r) => { const c = tone(), m = a.clone().lerp(b, 0.5); m.y += 0.03; S.tube([a, a.clone().lerp(b, 0.08), a.clone().lerp(b, 0.18), m, b.clone().lerp(a, 0.18), b.clone().lerp(a, 0.08), b], [r * 1.1, r * 1.5, r * 0.8, r * 0.62, r * 0.8, r * 1.6, r * 1.0], 7, { layer: 5, bark: 0.9, tone: () => c, rnd, cap: true }); };
  for (let k = 0; k < (big ? 13 : 8); k++) { const a = rnd() * TAU, d = 0.2 + rnd() * 1.0, y = 0.04 + rnd() * 0.10, x = Math.cos(a) * d, z = Math.sin(a) * d, b = rnd() * TAU, l = 0.28 + rnd() * 0.42; bone(V(x, y, z), V(x + Math.cos(b) * l, y + rnd() * 0.16 * (d < 0.6 ? 1 : 0.2), z + Math.sin(b) * l), 0.020 + rnd() * 0.012); }
  const turn = rnd() * TAU, c = Math.cos(turn), s = Math.sin(turn), at = (x, y, z) => V(x * c + z * s + 0.35, y, z * c - x * s);
  const N = big ? 9 : 6; for (let k = 0; k < N; k++) { const z = (k - N / 2) * 0.13, g = tone(), h = 0.36 * (1 - 0.35 * Math.abs(k / N - 0.45)), P = []; S.lathe(at(0, 0.045, z), V(s, 0, c), [[0.001, -0.05], [0.045, -0.045], [0.032, 0], [0.045, 0.045], [0.001, 0.05]], 7, { layer: 5, tone: () => 1.1 }); for (const side of [-1, 1]) { if (rnd() < 0.15) continue; P.length = 0; for (let j = 0; j <= 7; j++) { const q = j / 7 * 2.7; P.push(at(side * Math.sin(q) * h * 0.72, 0.05 + (1 - Math.cos(q)) * h * 0.5, z + 0.10 * j / 7)); } S.tube(P, P.map((_, j) => 0.016 * (1 - 0.55 * j / 7)), 5, { layer: 5, tone: () => g, rnd }); } }
  if (big) {                                                   // skull: brain case, long muzzle, dark eyes, two antlers
    const p = V(-0.55, 0.13, 0.30), dir = V(-0.5, -0.10, 0.85).normalize(), g = [1.24, 1.16, 1.0];
    S.lathe(p, dir, [[0.001, -0.17], [0.075, -0.14], [0.105, -0.05], [0.098, 0.04], [0.066, 0.12], [0.050, 0.24], [0.040, 0.33], [0.001, 0.35]], 10, { layer: 5, tone: () => g });
    const right = V().crossVectors(dir, V(0, 1, 0)).normalize(), up = V().crossVectors(right, dir);
    for (const k of [-1, 1]) {
      S.lathe(p.clone().addScaledVector(dir, 0.05).addScaledVector(right, k * 0.072).addScaledVector(up, 0.035), right.clone().multiplyScalar(k), [[0.034, -0.01], [0.030, 0.012], [0.001, 0.004]], 8, { layer: 5, tone: () => 0.07 });
      const b = limb(rnd, p.clone().addScaledVector(dir, -0.06).addScaledVector(right, k * 0.05).addScaledVector(up, 0.08), up.clone().addScaledVector(right, k * 0.8).addScaledVector(dir, -0.5), 0.75, 0.022, 0.007, 7, { wob: 0.10, lift: 0.5 }); S.tube(b.P, b.R, 5, { layer: 5, tone: () => [0.72, 0.62, 0.50], rnd });
      for (const t of [0.3, 0.55, 0.8]) { const q = along(b, t), l = limb(rnd, q.p, q.d.clone().add(dir.clone().multiplyScalar(0.9)), 0.24, 0.013, 0.004, 3, { wob: 0.1, lift: 0.5 }); S.tube(l.P, l.R, 4, { layer: 5, tone: () => [0.72, 0.62, 0.50], rnd }); }
    }
  }
  return S.part();
}
/** A plain log for far away. */
function logPart() { const S = new Shape(), rnd = makeRandom(9); S.tube([V(-1.9, 0.12, 0), V(-0.7, 0.18, 0.06), V(0.6, 0.16, -0.05), V(2.0, 0.12, 0.04)], [0.36, 0.33, 0.30, 0.25], 6, { rnd, jag: 0.2, tone: () => 0.8 }); return S.part(); }
function stumpPart() { const S = new Shape(), rnd = makeRandom(10); S.tube([V(0, -0.2, 0), V(0, 0.1, 0), V(0, 0.36, 0)], [0.62, 0.50, 0.46], 7, { rnd, tone: () => 0.8, cap: true }); return S.part(); }

// ───────────────────────────────────────────── air ─────────────────────────────────────────────

const FLY_VERT = /* glsl */`
attribute vec4 aHome; uniform float uTime; uniform float uOn; uniform vec2 uView; varying vec2 vQ; varying float vA; varying vec3 vC;
void main() {
  float s = aHome.w * 6.2831853, t = uTime * (0.35 + 0.25 * fract(aHome.w * 7.0));
  vec3 p = aHome.xyz + vec3(sin(t + s) + 0.6 * sin(t * 2.3 + s * 3.0), 0.45 * sin(t * 1.4 + s * 2.0), cos(t * 0.9 + s) + 0.6 * cos(t * 1.9 + s * 5.0)) * 0.7;
  float beat = fract(uTime * (0.16 + 0.10 * fract(aHome.w * 13.0)) + aHome.w), glow = smoothstep(0.0, 0.10, beat) * smoothstep(0.62, 0.22, beat);
  vec4 v = viewMatrix * vec4(p, 1.0); float d = -v.z;
  vA = glow * uOn * smoothstep(1.4, 4.0, d) * smoothstep(34.0, 20.0, d); vQ = position.xy * 2.0;
  vC = mix(vec3(0.80, 1.0, 0.30), vec3(1.0, 0.82, 0.32), fract(aHome.w * 3.7));
  gl_Position = projectionMatrix * v;
  float size = max(0.085 / max(d, 0.1) * projectionMatrix[1][1], 7.0 / uView.y);          // never smaller than a few pixels, never a blur
  gl_Position.xy += position.xy * 2.0 * size * vec2(uView.y / uView.x, 1.0) * gl_Position.w * step(0.004, vA);
}`;
const FLY_FRAG = /* glsl */`
varying vec2 vQ; varying float vA; varying vec3 vC;
void main() { float r = dot(vQ, vQ); if (r > 1.0 || vA < 0.004) discard; float core = exp(-r * 34.0), halo = exp(-r * 5.0) * (1.0 - r); gl_FragColor = vec4((vC * halo * 0.42 + (vC * 0.5 + 0.5) * core * 4.5) * vA, 0.0); }`;
const VEIL_VERT = /* glsl */`
attribute vec4 aHome; uniform float uTime; uniform vec3 uEye; varying vec2 vQ; varying float vA; varying float vS; varying float vDist;
void main() {
  vec3 to = uEye - aHome.xyz; float d = length(to.xz); vec3 n = vec3(to.x, 0.0, to.z) / max(d, 0.1), r = vec3(n.z, 0.0, -n.x);
  vec3 p = aHome.xyz + r * position.x * 13.0 + vec3(0.0, (position.y + 0.5) * 2.9 - 0.25, 0.0);
  vQ = position.xy; vS = aHome.w; vDist = d; vA = smoothstep(5.0, 11.0, d) * smoothstep(40.0, 24.0, d);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const VEIL_FRAG = /* glsl */`
uniform sampler2D tMask; uniform float uTime; uniform vec3 uFog; uniform vec3 uGlow; uniform float uOn; varying vec2 vQ; varying float vA; varying float vS; varying float vDist;
void main() {
  float n = texture2D(tMask, vec2(vQ.x * 0.42 + vS * 5.0 + uTime * 0.010, vQ.y * 0.16 + vS)).a, m = texture2D(tMask, vec2(vQ.x * 0.95 + vS * 9.0 - uTime * 0.017, vQ.y * 0.34 + 0.4)).a;
  float a = smoothstep(0.30, 0.78, n * 0.62 + m * 0.38) * smoothstep(0.5, 0.18, abs(vQ.x)) * smoothstep(-0.5, -0.34, vQ.y) * smoothstep(0.5, -0.20, vQ.y) * vA * uOn;
  gl_FragColor = vec4(uFog * 1.35 + uGlow, a * 0.42);
}`;

/** Fireflies near the hero and veils of mist over the ground, instead of the game's soft sprites. */
function createAir(H, own, group) {
  const quad = own(new THREE.PlaneGeometry(1, 1)), rnd = makeRandom(5), make = (n, vert, frag, uniforms, add) => {
    const g = own(new THREE.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position); const at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aHome', at); g.instanceCount = n;
    const m = own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, vertexShader: vert, fragmentShader: frag, uniforms, ...(add ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : {}) })), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = add ? 1200 : 1150; mesh.name = add ? 'real:fireflies' : 'real:veils'; group.add(mesh); return { at, mesh, uniforms, home: Array.from({ length: n }, () => [rnd(), rnd(), rnd(), rnd()]) };
  };
  const flies = make(80, FLY_VERT, FLY_FRAG, { ...pick('uTime'), uOn: { value: 0 }, uView: { value: new THREE.Vector2(844, 390) } }, true), veils = make(16, VEIL_VERT, VEIL_FRAG, { ...pick('uTime', 'uEye', 'tMask'), uFog: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uOn: { value: 0 } }, false);
  const lay = (o, box, high, p) => { let moved = false; o.home.forEach((h, i) => { const x = Math.round((p.x - h[0] * box) / box) * box + h[0] * box, z = Math.round((p.z - h[1] * box) / box) * box + h[1] * box, k = i * 4, a = o.at.array; if (a[k] !== x || a[k + 2] !== z) { a[k] = x; a[k + 2] = z; a[k + 1] = H(x, z) + high * h[2]; a[k + 3] = h[3]; moved = true; } }); if (moved) o.at.needsUpdate = true; };
  return {
    update(dt, camera, fog, mist) {
      const kind = G.weather?.kind, much = G.weather?.intensity ?? 1, go = (u, to) => { u.value += (to - u.value) * Math.min(1, dt * 0.8); };
      if (G.weather?.root) for (const c of G.weather.root.children) if (c.layers.mask !== 0) c.layers.mask = 0;
      go(flies.uniforms.uOn, kind === 'fireflies' ? 0.55 + 0.45 * much : kind === 'mist' ? 0.25 : 0.12); go(veils.uniforms.uOn, (kind === 'mist' ? 0.55 + 0.6 * much : 0.40) * Math.min(1.5, mist));
      flies.mesh.visible = flies.uniforms.uOn.value > 0.01; veils.mesh.visible = veils.uniforms.uOn.value > 0.01;
      const v = G.renderer?.three?.domElement; if (v) flies.uniforms.uView.value.set(v.width, v.height); if (fog) veils.uniforms.uFog.value.copy(fog.color); veils.uniforms.uGlow.value.copy(U.uSunNear.value).multiplyScalar(0.05);
      lay(flies, 34, 2.4, camera.position); lay(veils, 64, 0.3, camera.position);
    },
  };
}

// ───────────────────────────────────────────── together ─────────────────────────────────────────────

/** Height of a stone's upper side over a point (−99 beside it), from the triangles of the boulder that the world lays there. */
export function stoneTops(boulders, parts) {
  const v = V(), tris = [];
  for (const b of boulders) { const s = parts[`bould${b.k}_1`].solid, P = []; for (let i = 0; i < s.pos.length; i += 3) P.push(v.fromArray(s.pos, i).applyMatrix4(b.matrix).toArray()); for (let i = 0; i < s.index.length; i += 3) tris.push([P[s.index[i]], P[s.index[i + 1]], P[s.index[i + 2]]]); }
  return (x, z) => { let y = -99; for (const [a, b, c] of tris) { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue; const p = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, q = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; if (p < 0 || q < 0 || p + q > 1) continue; y = Math.max(y, p * a[1] + q * b[1] + (1 - p - q) * c[1]); } return y; };
}

/**
 * @param c { level, group, own, H, parts, crown, solidI: () => material, shadeLeaf, spot, boulders, found (things()), water: height of the pond }
 * crowds are drawn like those of the world: begin() and end() are called by it.
 */
export function createForest(c) {
  const { group, own, H, parts } = c, crowds = [], woods = [], crowd = (part, mat, cap, name) => { const o = new Crowd(own(baseGeometry(part)), mat, cap, name); crowds.push(o); group.add(o.mesh); return o; }, wooden = (o) => { woods.push(o); return o; };
  // ── landmarks: a fine, a full and a coarse shape each
  const near = c.boulders.filter((b) => Math.hypot(b.x - 90.5, b.z - 167.5) < 1.5), stone = stoneTops(near, parts);
  const make = [(d) => splitTree(d, H), (d) => crookedTree(d, H, stone), (d) => willowTree(d, H, c.water)], marks = make.map((f, i) => {
    const full = f(DETAIL[1]), low = f(DETAIL[2]), p = item(...full.at, 0, 1);
    const shade = new Crowd(own(baseGeometry(together(low.leaf, low.solid, c.spot))), c.crown, 1, `mark${i}:shade`).shadowOnly(c.shadeLeaf); crowds.push(shade); group.add(shade.mesh);
    return { p, r: full.r, h: full.h, y: full.at[1], full: [crowd(full.leaf, c.crown, 1, `mark${i}:leaf`), wooden(crowd(full.solid, c.solidI(), 1, `mark${i}:wood`))], low: [crowd(low.leaf, c.crown, 1, `mark${i}:leafLow`), wooden(crowd(low.solid, c.solidI(), 1, `mark${i}:woodLow`))], fine: null, shade };
  });
  // ── mushrooms, logs, stumps
  const shroom = own(mushroomMaterial()), troops = c.found.mushrooms ?? [], caps = [0, 1].map((k) => [crowd(mushroomPart(31 + k, 6 + k, 11), shroom, 60, `shrooms${k}`), crowd(mushroomPart(31 + k, 6 + k, 5), shroom, 130, `shroomsFar${k}`)]);
  const lots = troops.map((o) => ({ ...item(o.x, H(o.x, o.z) - 0.02, o.z, o.yaw, o.s * 0.80), v: o.v % 2 }));
  const logs = (c.found.log ?? []).map((o) => { const q = o.yaw; return item(o.x, H(o.x, o.z) - 0.10, o.z, q, 1.05 * o.s, 0.9); }), stumps = (c.found.stump ?? []).map((o) => item(o.x, H(o.x, o.z) - 0.05, o.z, o.yaw, 0.95 * o.s, 0.95));
  const heap = [[logs, wooden(crowd(parts.trunk.solid, c.solidI(), 14, 'logs')), wooden(crowd(logPart(), c.solidI(), 14, 'logsFar'))], [stumps, wooden(crowd(parts.stump.solid, c.solidI(), 14, 'stumps')), wooden(crowd(stumpPart(), c.solidI(), 14, 'stumpsFar'))]];
  const piles = [true, false].map((big) => [c.level.chapter.props.filter((p) => p.type === 'bonepile' && !!p.variant === big).map((p) => { const a = typeof p.at === 'string' ? c.level.chapter.pois[p.at] : p.at; return item(a[0], H(...a) - 0.02, a[1], p.rot ?? 0, 1.15); }), big]).filter(([l]) => l.length).map(([l, big]) => [l, wooden(crowd(bonePile(big ? 5 : 8, big), c.solidI(), l.length, `bones${big ? 1 : 0}`))]);
  const air = createAir(H, own, group);
  return {
    crowds, marks,
    /** Finer shapes of the landmarks, once the files of the highest tier are there. */
    loadFine() { marks.forEach((m, i) => { if (m.fine) return; const f = make[i](DETAIL[0]); m.fine = [crowd(f.leaf, c.crown, 1, `mark${i}:leafFine`), wooden(crowd(f.solid, c.solidI(), 1, `mark${i}:woodFine`))]; }); },
    setSolid(mat) { for (const w of woods) w.mesh.material = mat; },
    /** Fill the crowds for this view. R: reach of the tier; fine: the highest tier runs. */
    arrange(camera, R, seen, fine) {
      const cx = camera.position.x, cz = camera.position.z;
      for (const m of marks) {
        const d = Math.hypot(m.p.x - cx, m.p.z - cz); if (d < R.shade + m.r * 0.6) m.shade.push(m.p, 0);
        if (d > R.far || !seen(m.p.x, m.y + m.h / 2, m.p.z, m.h * 0.62 + m.r * 0.4)) continue;
        for (const o of d > R.mid * 1.25 ? m.low : fine && m.fine && d < 36 ? m.fine : m.full) o.push(m.p, 1);
      }
      for (const o of lots) { const d = Math.hypot(o.x - cx, o.z - cz), far = R.cover * 1.5; if (d < far && seen(o.x, o.y, o.z, 1)) caps[o.v][d < R.near * 0.8 ? 0 : 1].push(o, clamp01((far - d) / 4) || 0.01); }
      for (const [list, o] of piles) for (const p of list) if (Math.hypot(p.x - cx, p.z - cz) < R.mid * 1.4 && seen(p.x, p.y, p.z, 2)) o.push(p, 1);
      for (const [list, a, b] of heap) for (const o of list) { const d = Math.hypot(o.x - cx, o.z - cz); if (d < R.mid * 1.6 && seen(o.x, o.y, o.z, 3)) (d < R.near * 1.4 ? a : b).push(o, 1); }
    },
    update(dt, camera, fog, mist) { air.update(dt, camera, fog, mist); },
  };
}
/** For the makers of other countries (worldOpen.js, worldMarsh.js, worldHeath.js): shapes from rules. */
export { Shape, limb, along, round, every, growDead, dress, FULL, HALF, FINE };
