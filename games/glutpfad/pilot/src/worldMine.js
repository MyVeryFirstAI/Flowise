// The country of chapter 5: a dwarven mine. No sky, no sun, no plants: the shape of the rock comes from worldCave.js, and what
// shines are flames, crystals and the daylight that falls in at the mouth, the shaft and the north end. A handful of real lights
// follows the hero (props/fire.js); everything else is worked out per corner of the meshes from the nearest twelve `glows`
// (U.uGlowAt, U.uGlowCol, see patch() in worldMaterials.js), which come and go with the lamps of the story.
// The rule for the light: the place decides (WAY2 over the length of the way, WAYLIT once the great forge burns); the script
// only takes over for the flight through the dark (`story` of the chapter in chapters.js).
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { propsOf } from './rewind.js';
import { CHUNK, planCave } from './worldCave.js';
import { hallAt, underGate, vaultOver } from './worldHalls.js';
import { clamp01, item, makeRandom, noise, smooth } from './worldScatter.js';
import { planBoulders } from './worldRock.js';
import { HASH, NO_ENV, patch, pick, SHINE, U } from './worldMaterials.js';

export const STYLE = 'mine';                                 // STYLE.land in worldMaterials.js: which look materials get that are made for this chapter
export const CAVE = true;                                    // world.js: no sky, trees, plants, cliffs, birds; the ground comes from here
export const LAND = { special: true, stony: 0 };
export const NIGHT = {                                        // laid over REAL_ENV
  sunColor: 0x000000, sunIntensity: 0, sunDisc: 0, sunDir: [0.2, 0.9, 0.2], ambientSky: 0x8c96a6, ambientGround: 0x5e5145, ambientIntensity: 0.85,
  fogColor: 0x14161a, fogDensity: 0.016, exposure: 1.78, contrast: 1.08, saturation: 0.96, vignette: 0.40, lift: 0.004, bloom: 0.62,
};
export const MIST = [400, 500], SETTLES = [0.02, 0.02, 0.021], SHINING = 0.5;

const M = (o) => ({ sky: [1, 0, 0], stars: 0, ash: 0, mist: 0.1, ...o });
export const MOODS2 = {
  mund: M({ ambientSky: 0xa2afc4, ambientGround: 0x5a606a, ambientIntensity: 1.35, fogColor: 0x2a3038, fogDensity: 0.014, exposure: 1.55 }),
  stollen: M({ ambientIntensity: 1.20, fogColor: 0x121316, fogDensity: 0.020 }),
  weiche: M({ ambientIntensity: 1.25, ambientSky: 0x8e8f98, ambientGround: 0x6a5440, fogColor: 0x1b1613, fogDensity: 0.016 }),
  schmelze: M({ ambientIntensity: 2.3, exposure: 2.05, ambientSky: 0x7f8fa6, ambientGround: 0x34383f, fogColor: 0x171c23, fogDensity: 0.015 }),
  tor: M({ ambientIntensity: 2.0, ambientSky: 0x7e93b4, ambientGround: 0x34383f, fogColor: 0x141a22, fogDensity: 0.016 }),
  kaue: M({ ambientIntensity: 0.95, ambientSky: 0x7c88a0, ambientGround: 0x302e33, fogColor: 0x15151a, fogDensity: 0.015 }),
  flucht: M({ ambientIntensity: 0.72, ambientSky: 0x6c7a9a, ambientGround: 0x3a3a42, fogColor: 0x07080c, fogDensity: 0.030, exposure: 1.66, saturation: 0.82, vignette: 0.52 }),
  kammer: M({ ambientIntensity: 0.95, ambientSky: 0x8c8a96, ambientGround: 0x4a382a, fogColor: 0x1f1712, fogDensity: 0.015 }),
  licht: M({ ambientIntensity: 1.40, ambientSky: 0xb49a82, ambientGround: 0x7e5c40, fogColor: 0x2c2018, fogDensity: 0.013 }),          // all lamps of the shift burn again
  schacht: M({ ambientIntensity: 1.4, ambientSky: 0x9fb2cc, ambientGround: 0x5c626c, fogColor: 0x28313d, fogDensity: 0.013, exposure: 1.56 }),
  glutgang: M({ ambientIntensity: 1.5, ambientSky: 0x92807a, ambientGround: 0x7a4c30, fogColor: 0x1f110b, fogDensity: 0.018 }),
  halle: M({ ambientIntensity: 1.70, ambientSky: 0x7f86a0, ambientGround: 0x4a2a1e, fogColor: 0x26140e, fogDensity: 0.0110, exposure: 1.74, bloom: 0.70 }),
  esse: M({ ambientIntensity: 2.45, ambientSky: 0xc8a688, ambientGround: 0x9a6038, fogColor: 0x54301a, fogDensity: 0.0085, exposure: 1.52, saturation: 1.04, bloom: 0.75, vignette: 0.30 }),
  nord: M({ ambientIntensity: 1.02, ambientSky: 0xa2b2c8, ambientGround: 0x5e6066, fogColor: 0x2c343e, fogDensity: 0.015 }),
  grotte: M({ ambientIntensity: 0.80, ambientSky: 0x8a90c4, ambientGround: 0x4c5474, fogColor: 0x141828, fogDensity: 0.015, saturation: 1.05 }),
  nische: M({ ambientIntensity: 0.90, ambientSky: 0x8692b8, ambientGround: 0x505468, fogColor: 0x141722, fogDensity: 0.018 }),
};
MOODS2.title = MOODS2.mund;
/** Moods by metres of way (see wayOf): the two side ways lie behind 1000 and 2000. */
const SIDE = [[1000, 'weiche'], [1052, 'grotte'], [2000, 'schacht'], [2045, 'nische']];
export const WAY2 = [[0, 'mund'], [40, 'stollen'], [82, 'weiche'], [130, 'stollen'], [172, 'schmelze'], [212, 'tor'], [240, 'kaue'], [325, 'kaue'], [352, 'kammer'], [392, 'stollen'], [424, 'schacht'], [470, 'glutgang'], [508, 'glutgang'], [536, 'halle'], [580, 'halle'], [606, 'nord'], ...SIDE];
export const WAYLIT = [...WAY2.filter(([d]) => d < 460).map(([d, name]) => [d, name === 'kaue' || name === 'kammer' ? 'licht' : name]), [470, 'glutgang'], [500, 'halle'], [524, 'esse'], [582, 'esse'], [610, 'nord'], ...SIDE];
export const NAMES2 = { title: 'mund', start: 'mund' };

const toLine = (x, z, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez), t = clamp01(((x - a[0]) * ex + (z - a[1]) * ez) / (l * l || 1)); return [Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t), l * t, l]; };
/** Metres along the way from the mouth; side ways count from 1000 and 2000. */
export function wayOf(level) {
  const { path, branches = [] } = level.chapter.terrain, lines = [[0, path], ...branches.map((b, i) => [1000 * (i + 1), b])];
  return (x, z) => {
    let best = 1e9, way = 0;
    lines.forEach(([from, line], n) => { let run = from; for (let i = 1; i < line.length; i++) { const [d, t, l] = toLine(x, z, line[i - 1], line[i]); if (d + (n ? 0.5 : 0) < best) { best = d + (n ? 0.5 : 0); way = run + t; } run += l; } });
    return way;
  };
}

/** Rooms [x, z, radius, height], ways into the open [x, z, x, z, half width] and the shaft. */
export const PLAN = {
  tunnel: 5.35, rooms: [[126, 110, 17, 12.5], [150, 378, 19, 14], [62, 146, 11, 8.5], [208, 418, 9, 6.0]],
  mouths: [[150, 30, 150, 4, 0.7], [164, 560, 164, 592, 0.9]], shaft: { x: 153, z: 374, r: 4.6, top: 38 }, hall: (x, z) => hallAt(x, z).k, vault: vaultOver, low: underGate,
};
/** Daylight: cards that hang where the rock ends, and the light they throw into the mine. */
const DAY = [
  { at: [150, 6], y: 2.6, w: 14, h: 12, yaw: 0, glow: [[150, 15, 3.4, 2.6, 26], [150, 26, 3.6, 0.9, 20]], look: 0 },
  { at: [164, 588], y: 2.6, w: 14, h: 12, yaw: Math.PI, glow: [[164, 578, 3.4, 2.6, 26], [164, 566, 3.6, 1.0, 22]], look: 1 },
];
const COLD = [0.62, 0.78, 1.0], AMBER = [1.0, 0.50, 0.17], GLOWS = 12;

/** No trees, no plants: only the footprints of things matter for the painted map. */
export const plantWood = () => [];
/** Nothing is scattered by the world itself; stones that the level laid: scree and boulders with their places (props.js, scatter). */
export function stones(level, parts, place) {
  const T = level.terrain, m = new THREE.Matrix4(), rnd = makeRandom(55), big = [], small = [];
  for (const pool of propsOf(level)?.batch?._pools ?? []) {
    if (!/^rock:/.test(pool.key ?? '')) continue;
    for (let i = 0; i < pool.matrices.length; i += 16) {
      const e = m.fromArray(pool.matrices, i).elements, x = e[12], z = e[14], s = Math.hypot(e[0], e[1], e[2]);
      if (!/:s$/.test(pool.key)) big.push([x, z]);          // the small ones: worldThings5.js
    }
  }
  return { boulders: big.length ? planBoulders(level, parts, place, big) : { boulders: [], small: [] }, small };
}

// ───────────────────────────────────────────── rock and floor ─────────────────────────────────────────────

const VERT = [
  ['#include <common>', '#include <common>\nattribute vec4 aK; varying vec3 vW, vWN; varying vec4 vK;'],
  ['#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWN = normal; vK = aK;'],
];
const PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray tGround, tGroundN; uniform sampler2D tMask, tMap; uniform vec4 uMask, uSnow[3]; uniform vec3 uEye; varying vec3 vW, vWN; varying vec4 vK;
uniform float uTime; uniform vec4 uChan[5]; float gWet = 0.0; vec3 gEmber = vec3(0.0);
`;
/** Hewn rock: two of three projections, dark where the pick went deep, seams of coal, water that runs down, soot under the roof. */
const ROCK = /* glsl */`
  vec3 gN = normalize(vWN), aN = abs(gN), dX = dFdx(vW), dY = dFdy(vW), flatN = normalize(cross(dX, dY)); if (dot(flatN, gN) < 0.0) flatN = -flatN;
  vec4 soft = texture2D(tMask, vec2(vW.x + vW.z * 0.8, vW.y * 1.3 - vW.z * 0.3) * 0.047), mids = texture2D(tMask, vec2(vW.x - vW.z, vW.y * 1.2 + vW.x * 0.2) * 0.21);
  vec3 bw = pow(aN + 0.0001, vec3(5.0)); bw /= bw.x + bw.y + bw.z;
  float hall = smoothstep(0.0, 0.7, vK.w), pit = smoothstep(25.0, 17.0, distance(vW.xz, vec2(150.0, 377.0))) * (1.0 - hall), glass = max(smoothstep(24.0, 17.0, distance(vW.xz, vec2(62.0, 146.0))), smoothstep(20.0, 14.0, distance(vW.xz, vec2(208.0, 418.0))));
  vec3 stone = vec3(0.0), nq = vec3(0.0); float S = 1.0 / mix(mix(3.1, 5.6, step(0.5, hall)), 7.3, step(0.5, max(pit, glass)));
  if (bw.x > 0.12) { vec3 q = vec3(vW.zy * S, 4.0); stone += textureGrad(tGround, q, dX.zy * S, dY.zy * S).rgb * bw.x; vec2 t = textureGrad(tGroundN, q, dX.zy * S, dY.zy * S).xy * 2.0 - 1.0; nq += vec3(0.0, t.y, t.x) * bw.x; }
  if (bw.y > 0.12) { vec3 q = vec3(vW.xz * S, 4.0); stone += textureGrad(tGround, q, dX.xz * S, dY.xz * S).rgb * bw.y; vec2 t = textureGrad(tGroundN, q, dX.xz * S, dY.xz * S).xy * 2.0 - 1.0; nq += vec3(t.x, 0.0, t.y) * bw.y; }
  if (bw.z > 0.12) { vec3 q = vec3(vW.xy * S, 4.0); stone += textureGrad(tGround, q, dX.xy * S, dY.xy * S).rgb * bw.z; vec2 t = textureGrad(tGroundN, q, dX.xy * S, dY.xy * S).xy * 2.0 - 1.0; nq += vec3(t.x, t.y, 0.0) * bw.z; }
  vec2 wall = vec2(aN.x > aN.z ? vW.z : vW.x, aN.y > 0.72 ? (aN.x > aN.z ? vW.x : vW.z) : vW.y);
  { vec3 plain = textureLod(tGround, vec3(vW.xz * 0.04, 4.0), 6.0).rgb; float grain = dot(texture(tGround, vec3(wall / 1.7, 2.0)).rgb, vec3(1.1)); stone = mix(stone, plain * (0.55 + 2.0 * grain), 0.62 * max(max(hall, 0.6 * glass), 0.30)); nq *= 1.0 - 0.45 * hall; }      // what was dressed has lost its cracks
  float grey = dot(stone, vec3(0.333)), dist = length(vViewPosition), close = smoothstep(16.0, 5.0, dist);
  // strokes of the pick, in bundles that lean this way and that
  vec2 lot = floor(wall / vec2(0.9, 0.7) + mids.a * 1.5); float lean = (ign(lot * 17.0) - 0.5) * 1.5, sw = sin(lean), cw = cos(lean), line = dot(wall, vec2(cw, sw)) * 34.0 + mids.g * 5.0, stroke = sin(line) * smoothstep(0.35, 0.65, ign(lot * 7.0 + 3.0)) * max(hall, 1.0 - smoothstep(0.6, 0.85, aN.y)) * mix(close, smoothstep(30.0, 9.0, dist), hall);
  float seam = smoothstep(0.80, 0.93, sin((vW.y + soft.a * 2.6 + (vW.x + vW.z) * 0.055) * 1.35) * 0.5 + 0.5 + (mids.r - 0.5) * 0.24) * smoothstep(0.42, 0.6, soft.g) * (1.0 - max(max(hall, pit), glass));
  float run = texture2D(tMask, vec2((vW.x - vW.z) * 0.085, vW.y * 0.012 + 0.4)).a, wet = smoothstep(0.50, 0.74, run + (mids.a - 0.5) * 0.22) * smoothstep(0.95, 0.45, aN.y) + 0.55 * smoothstep(0.62, 0.8, soft.r) * step(gN.y, -0.4);
  float over = vK.y * 15.94, under = vK.z * 10.2 - 2.0;
  stone = mix(vec3(grey), stone, 0.55) * mix(vec3(0.88, 0.96, 1.08), mix(vec3(1.14, 1.0, 0.82), vec3(0.98, 0.99, 1.0), max(hall, pit)), smoothstep(0.35, 0.75, soft.a * 0.7 + mids.b * 0.2 + 0.1)) * (0.62 + 0.62 * mids.a) * 0.92;
  stone *= 1.0 - (0.16 + 0.12 * hall) * stroke;
  if (pit > 0.01) {                                                 // the shaft goes through beds of pale slate; rime sits on every ledge
    float bed = vW.y + soft.a * 1.6 + (vW.x - vW.z) * 0.08, line2 = abs(fract(bed * 0.9) - 0.5) * 2.0; vec3 slate = mix(vec3(grey), stone, 0.3) * vec3(0.86, 0.98, 1.16) * (0.72 + 0.5 * fract(sin(floor(bed * 0.9)) * 43.7)) * (1.0 - 0.45 * smoothstep(0.86, 1.0, line2));
    float rime = smoothstep(0.05, 0.6, gN.y + (mids.a - 0.5) * 0.9 + (1.0 - under * 0.12) * 0.15) * smoothstep(9.0, 1.0, over) + 0.5 * smoothstep(0.62, 0.78, mids.r); stone = mix(stone, mix(slate, vec3(0.36, 0.41, 0.48), clamp(rime, 0.0, 0.85)), pit);
  }
  if (glass > 0.01) {                                               // the grotto: dark blue glass, smooth, with pale veins
    float vein2 = smoothstep(0.045, 0.0, abs(mids.a - 0.52)) * smoothstep(0.35, 0.65, soft.r); stone = mix(stone, mix(vec3(0.007, 0.030, 0.072), vec3(0.022, 0.090, 0.19), smoothstep(0.3, 0.75, soft.a * 0.5 + mids.g * 0.5)) * (0.7 + 2.2 * grey) + vec3(0.06, 0.15, 0.26) * vein2, glass * 0.98); nq *= 1.0 + 0.5 * glass;
  }
  stone = mix(stone, vec3(0.017, 0.018, 0.021) + grey * 0.09, seam);
  stone *= mix(1.0, 0.62, smoothstep(1.6, 0.1, over + (mids.a - 0.5) * 1.3));                       // coal dust and tread
  stone *= mix(1.0, 0.72, smoothstep(1.7, 0.2, under + (soft.a - 0.5) * 2.0));                      // soot
  stone *= 1.0 - 0.45 * clamp(wet, 0.0, 1.0);
  gWet = max(max(wet * (1.0 - 0.5 * hall), seam * 0.8), glass * 0.5);
  float ao = vK.x;
  diffuseColor.rgb = stone * ao;
  vec3 bent = normalize(gN * 0.50 + flatN * (0.72 - 0.42 * hall - 0.62 * glass) + nq * (0.85 - 0.3 * gWet) + vec3(cw, sw, cw) * cos(line) * stroke * 0.10);
`;
/** The floor: trodden grit, slabs of the rock itself, pebbles at the walls and under the rails, coal dust, water in the low spots, snow where it falls in. */
const FLOOR = /* glsl */`
  vec3 gN = normalize(vWN); vec2 P = vW.xz; vec4 mk = texture2D(tMap, P * uMask.xy), soft = texture2D(tMask, P * 0.031 + 0.2), mids = texture2D(tMask, P * 0.17 + 0.6), fine = texture2D(tMask, P * 0.61);
  float dist = length(vViewPosition), slab = smoothstep(0.50, 0.60, soft.a * 0.55 + mids.a * 0.45 + (fine.r - 0.5) * 0.16 - mk.r * 0.05), rubble = smoothstep(0.30, 0.62, (1.0 - vK.x) * 1.5 + (mids.r - 0.5) * 0.5 + (fine.a - 0.5) * 0.3);
  vec3 grit = texture(tGround, vec3(P / 1.9, 2.0)).rgb, rock = texture(tGround, vec3(P / 2.7, 4.0)).rgb, peb = texture(tGround, vec3(P / 1.5, 6.0)).rgb;
  vec3 stone = mix(vec3(dot(grit, vec3(0.333))), grit, 0.45) * vec3(0.95, 0.94, 0.95), nq = texture(tGroundN, vec3(P / 1.9, 2.0)).xyz * 2.0 - 1.0;
  if (slab > 0.01) { stone = mix(stone, mix(vec3(dot(rock, vec3(0.333))), rock, 0.5) * 0.86, slab); nq = mix(nq, texture(tGroundN, vec3(P / 2.7, 4.0)).xyz * 2.0 - 1.0, slab); }
  if (rubble > 0.01) { stone = mix(stone, mix(vec3(dot(peb, vec3(0.333))), peb, 0.4) * 0.72, rubble); nq = mix(nq, texture(tGroundN, vec3(P / 1.5, 6.0)).xyz * 2.0 - 1.0, rubble); }
  float bed = 1.0 - vK.z, hall = vK.w * (1.0 - smoothstep(0.35, 0.6, bed + (fine.a - 0.5) * 0.3)); vec3 tip = vec3(0.0);
  if (bed > 0.02) { float b = smoothstep(0.25, 0.6, bed + (fine.a - 0.5) * 0.5); stone = mix(stone, mix(vec3(dot(peb, vec3(0.333))), peb, 0.3) * 0.62, b); nq = mix(nq, (texture(tGroundN, vec3(P / 1.5, 6.0)).xyz * 2.0 - 1.0) * 1.3, b); }      // ballast
  if (hall > 0.02) {                                                // slabs, laid in rows, worn, sunk, here and there in pieces
    vec2 Q = P.y > 207.0 && P.y < 336.0 ? vec2(P.x + P.y, P.y - P.x) * 0.7071 : P; float row = floor(Q.y / 1.5), shift2 = ign(vec2(row * 7.0, 3.0)), qx = Q.x / 2.3 + row * 0.5 + shift2 * 0.4, col = floor(qx); vec2 lot = vec2(col, row), f = vec2(fract(qx) * 2.3, fract(Q.y / 1.5) * 1.5), size = vec2(2.3, 1.5);
    if (ign(lot * 5.0 + 2.0) > 0.62) { float h = step(1.05, f.x); f.x -= 1.05 * h; size.x = mix(1.05, 1.25, h); lot.x += h * 0.5; }
    vec2 e = min(f, size - f); float d = min(e.x, e.y) + (fine.r - 0.5) * 0.05 - 0.02 * smoothstep(0.4, 0.8, mids.g), wide = 0.012 + 0.7 * fwidth(Q.y), broken = smoothstep(0.60, 0.70, soft.r * 0.45 + mids.r * 0.35 + ign(lot * 3.0) * 0.22 + 0.22 * rubble), k = hall * (1.0 - broken);
    float joint = (1.0 - smoothstep(0.012, 0.012 + wide, d)) * min(1.0, 0.030 / wide), h1 = ign(lot * 11.0), h2 = ign(lot * 13.0 + 5.0);
    vec3 plain = textureLod(tGround, vec3(P * 0.04, 4.0), 6.0).rgb, face = textureGrad(tGround, vec3(P / 3.9 + lot * 0.37, 4.0), dFdx(P) / 3.9, dFdy(P) / 3.9).rgb; float grain = dot(grit, vec3(1.1));
    vec3 flag = mix(vec3(dot(face, vec3(0.333))), plain * vec3(0.95, 0.99, 1.05), 0.62) * (0.60 + 1.5 * grain) * (0.74 + 0.52 * h1) * mix(1.0, 1.16, mk.r); flag *= 1.0 - 0.30 * smoothstep(0.10, 0.0, d);
    stone = mix(stone, mix(flag, vec3(0.020, 0.019, 0.018), joint * 0.9), k); nq = mix(nq, (textureGrad(tGroundN, vec3(P / 3.9 + lot * 0.37, 4.0), dFdx(P) / 3.9, dFdy(P) / 3.9).xyz * 2.0 - 1.0) * 0.35, k); tip = vec3(h1 - 0.5, 0.0, h2 - 0.5) * 0.085 * k; vec2 dir = e.x < e.y ? vec2(f.x < size.x * 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, f.y < size.y * 0.5 ? -1.0 : 1.0); if (P.y > 207.0 && P.y < 336.0) dir = vec2(dir.x - dir.y, dir.x + dir.y) * 0.7071; tip.xz += dir * smoothstep(0.07, 0.01, d) * 0.45 * k * step(wide, 0.05);
    slab = mix(slab, 1.0, k); rubble *= 1.0 - k;
  }
  float dust = smoothstep(0.42, 0.72, soft.g * 0.6 + mids.g * 0.35 + fine.g * 0.15) * (1.0 - 0.5 * mk.r);
  stone *= mix(vec3(1.0), vec3(0.42, 0.43, 0.46), dust * 0.75) * (0.80 + 0.45 * mids.a);
  float pool = smoothstep(0.66, 0.76, soft.r * 0.62 + mids.a * 0.30 + (fine.a - 0.5) * 0.10 + mk.g * 0.18) * (1.0 - rubble);
  stone *= 1.0 - 0.55 * smoothstep(0.0, 0.7, pool); gWet = pool;
  float snow = 0.0; for (int i = 0; i < 3; i++) snow = max(snow, smoothstep(uSnow[i].z, uSnow[i].z * 0.35, distance(P, uSnow[i].xy) + (soft.a - 0.5) * 5.0 + (mids.a - 0.5) * 4.0 + (fine.r - 0.5) * 1.2) * uSnow[i].w);
  snow = smoothstep(0.10, 0.90, snow * 1.05 + (fine.a - 0.5) * 0.25 + (mids.r - 0.5) * 0.3) * (1.0 - 0.45 * mk.r * smoothstep(0.45, 0.75, mids.r)); snow = max(snow, smoothstep(0.30, 0.62, vK.y + (fine.a - 0.5) * 0.35 + (mids.r - 0.5) * 0.35)); stone = mix(stone, vec3(0.34, 0.375, 0.43) * (0.84 + 0.24 * fine.a), snow); gWet *= 1.0 - snow;
  diffuseColor.rgb = stone * vK.x;
  nq.xy *= (1.0 - 0.95 * smoothstep(0.3, 0.9, pool)) * (1.0 - 0.75 * snow);
  vec3 bent = normalize(gN + vec3(nq.x, 0.0, nq.y) * 1.15 + tip * (1.0 - pool));
  if (P.y > 455.0) for (int i = 0; i < 5; i++) {                    // channels of embers under iron gratings
    vec4 C = uChan[i]; vec2 along = C.zw - C.xy; float len = length(along); along /= len; float t = dot(P - C.xy, along), a = abs(dot(P - C.xy, vec2(-along.y, along.x))); if (t < 0.0 || t > len || a > 0.75) continue;
    float w = 0.8 * fwidth(t) + 0.004, soft2 = min(1.0, 0.035 / w), wa = 0.8 * fwidth(a) + 0.004, bars = max(smoothstep(0.022 + wa, 0.022, abs(a - 0.13)) * min(1.0, 0.05 / wa), smoothstep(0.035 + w, 0.035, abs(fract(t / 0.95) - 0.5) * 0.95) * soft2), kerb = smoothstep(0.34, 0.36, a) * smoothstep(0.62, 0.60, a), in2 = smoothstep(0.36, 0.34, a);
    vec4 q = texture2D(tMask, vec2(t * 0.55 - uTime * 0.012, a * 0.9 + float(i) * 0.37)); float live = smoothstep(0.30, 0.75, q.r * 0.7 + q.a * 0.5) * (0.8 + 0.2 * sin(uTime * 1.1 + t * 1.7));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.020), in2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.088, 0.095) * (0.7 + 0.6 * fine.g), kerb); gWet *= 1.0 - in2;
    gEmber += (vec3(1.0, 0.20, 0.022) * (0.22 + 1.9 * live * live) * in2 * (1.0 - bars) + vec3(1.0, 0.22, 0.03) * 0.10 * smoothstep(0.75, 0.35, a) * (diffuseColor.rgb * 9.0)) * uEmber.w;
  }
`;
function caveMaterial(floor, low) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  if (low) m.defines = { REAL_LOW: 1 };
  return patch(m, `cave${floor ? 'Floor' : ''}${low ? 'Low' : ''}`, { ...pick('tGround', 'tGroundN', 'tMap', 'uMask', 'uTime'), uSnow: { value: SNOWY }, uEmber: EMBER, uChan: CHANNELS }, VERT, [
    ['#include <common>', `#include <common>\n${PARS}${EMBER_LIGHT}${HASH}`],
    ['#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${SHINE.replace('6.0 + gGloss * 90.0', '8.0 + 70.0 * gWet')}`],
    ['#include <map_fragment>', floor ? FLOOR : ROCK],
    ['#include <normal_fragment_maps>', `{ vec3 vb = normalize((viewMatrix * vec4(bent, 0.0)).xyz); normal = vb; gGloss = ${floor ? '0.006 + 0.030' : '0.004 + 0.045'} * clamp(gWet, 0.0, 1.0); }`],
    ['#include <opaque_fragment>', `
      ${floor ? `if (gWet > 0.02) {                                     // still water: the lamps stand in it on their heads
        vec3 vDir = normalize(vW - uEye), rd = reflect(vDir, normalize(vec3((fine.rg - 0.5) * 0.035, 1.0).xzy)), shine = vec3(0.0);
        for (int i = 0; i < 12; i++) { vec3 L = uGlowAt[i].xyz - vW; float al = dot(L, rd); if (al > 0.0) { vec3 o = L - rd * al; o.y *= 0.35; shine += uGlowCol[i] * exp(-dot(o, o) * 9.0) * smoothstep(uGlowAt[i].w * 1.6, 2.0, al); } }
        outgoingLight = mix(outgoingLight, outgoingLight * 0.55 + shine * 0.42 + fogColor * 0.35, gWet * (0.10 + 0.80 * pow(1.0 - clamp(-vDir.y, 0.0, 1.0), 3.0)));
      }` : ''}
      outgoingLight += diffuseColor.rgb * emberLight(vW) * 3.2 + gEmber;
      if (!(dot(outgoingLight, vec3(1.0)) < 1.0e5)) outgoingLight = vec3(0.02);
      #include <opaque_fragment>`], ...NO_ENV,
  ]);
}
const SNOWY = [new THREE.Vector4(150, 14, 15, 1), new THREE.Vector4(164, 580, 22, 1), new THREE.Vector4(151, 376, 9.5, 1)];

/** Ballast under the rails and the slabs of the halls, as shares of 0…1. */
function marksOf(level) {
  const rails = (level.chapter.props ?? []).filter((p) => p.type === 'rail').map((p) => [p.from, p.to]);
  return (x, z) => { let d = 9; for (const [a, b] of rails) d = Math.min(d, toLine(x, z, a, b)[0]); return [smooth(1.9, 0.9, d), hallAt(x, z).k]; };
}
/** The embers in the hall of the forge: middle and radius of the ring of troughs, how strong; the channels under the gratings (from, to). */
export const EMBER = { value: new THREE.Vector4(150, 486, 30.5, 1.5) }, CHANNELS = { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, -99, 0, -98)) };
export const EMBER_LIGHT = /* glsl */`
uniform vec4 uEmber;
vec3 emberLight(vec3 w) { float d = distance(w.xz, uEmber.xy), a = atan(w.x - uEmber.x, w.z - uEmber.y); return vec3(1.0, 0.25, 0.045) * uEmber.w * exp(-max(uEmber.z - d, 0.0) / 6.0 - max(w.y, 0.0) / 2.7) * smoothstep(uEmber.z + 9.0, uEmber.z + 4.0, d) * (0.62 + 0.38 * sin(a * 18.0 + 0.8)) * smoothstep(-0.2, 1.2, w.z - 448.0 - (w.x - 161.0) * 0.265); }
`;

/** Ground and rock of the whole mine. world.js hangs the meshes in. */
let plan = null;
/** The shape of the mine, worked out once per level: the things ask for it before the world hangs in the rock. */
export const mine = (level) => (plan?.level === level ? plan : (plan = { level, cave: planCave(level, { ...PLAN, mark: marksOf(level) }), mats: null })).cave;
/** Materials of rock and floor ([fine, plain] each); dripstone and drifts of snow take them, too. */
export const rockWork = (own) => (plan.mats ??= { rock: [false, true].map((l) => own(caveMaterial(false, l))), floor: [false, true].map((l) => own(caveMaterial(true, l))) });
export function createCave({ level, own, group, tier }) {
  const cave = mine(level), meshes = [], mats = rockWork(own);
  const mesh = (part, kind, u, v) => {
    if (!part) return;
    const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(part.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(part.nor, 3)); g.setAttribute('aK', new THREE.BufferAttribute(part.k, 4, true));
    g.setIndex(new THREE.BufferAttribute(part.pos.length / 3 > 65535 ? part.index : Uint16Array.from(part.index), 1)); g.computeBoundingSphere();
    const o = new THREE.Mesh(g, mats[kind][0]); o.name = kind === 'floor' ? 'real:ground' : 'real:rock'; o.receiveShadow = true; o.matrixAutoUpdate = false; o.renderOrder = kind === 'floor' ? 3 : 2; o.userData.kind = kind;
    group.add(o); meshes.push({ o, x: (u + 0.5) * CHUNK, z: (v + 0.5) * CHUNK, kind });
  };
  const fine = tier() === 'ultra';
  for (const [u, v] of cave.pieces) { mesh(cave.shell(u, v, fine ? 0.6 : 0.75), 'rock', u, v); mesh(cave.floorOf(u, v), 'floor', u, v); }
  return { ...cave, meshes, setLow(low) { for (const { o, kind } of meshes) o.material = mats[kind][low ? 1 : 0]; }, show() { for (const p of meshes) p.o.visible = cave.sees(p.x, p.z, CHUNK * 0.5); } };
}

/** What polished iron and gold mirror in here: a dark room with a few warm lights. */
export function mirrorRoom(own) {
  const s = new THREE.Scene(), box = own(new THREE.BoxGeometry(1, 1, 1)), put = (c, k, p, size, side = THREE.FrontSide) => { const m = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(k), side })); const o = new THREE.Mesh(box, m); o.position.set(...p); o.scale.set(...size); s.add(o); };
  put([0.10, 0.10, 0.11], 1, [0, 2, 0], [14, 8, 14], THREE.BackSide);
  for (const [a, k] of [[0.4, 9], [2.3, 7], [4.4, 8]]) put(AMBER, k, [Math.cos(a) * 5.5, 1.2, Math.sin(a) * 5.5], [0.9, 0.9, 0.9]);
  put(COLD, 1.6, [0, 5.7, 1], [3.5, 0.3, 3.5]);
  return s;
}

// ───────────────────────────────────────────── daylight, snow, dust ─────────────────────────────────────────────

const CARD_FRAG = /* glsl */`
uniform sampler2D tMask; uniform float uTime, uLook; varying vec2 vQ;
void main() {
  float h = vQ.y, ridge = 0.40 + 0.16 * texture2D(tMask, vec2(vQ.x * 0.10 + uLook, 0.3)).a + 0.05 * texture2D(tMask, vec2(vQ.x * 0.45, 0.7)).a, near = 0.27 + 0.05 * texture2D(tMask, vec2(vQ.x * 0.23 + 0.4, 0.9)).a;
  vec3 c = mix(vec3(0.80, 0.86, 0.95), vec3(0.58, 0.67, 0.80), smoothstep(0.45, 1.0, h)) * (0.92 + 0.2 * texture2D(tMask, vQ * 0.09 + uTime * 0.002).a);
  c = mix(c, vec3(0.50, 0.58, 0.70), smoothstep(ridge + 0.012, ridge - 0.02, h) * 0.75); c = mix(c, vec3(0.78, 0.83, 0.91), smoothstep(near + 0.01, near - 0.03, h));
  float fl = smoothstep(0.80, 0.90, texture2D(tMask, vQ * vec2(1.3, 0.9) + vec2(uTime * 0.02, uTime * 0.11)).r); c += fl * 0.12;
  gl_FragColor = vec4(c * c * 1.25, 1.0);
}`;
const FLAKE_VERT = /* glsl */`
attribute vec4 aHome; uniform float uTime; uniform vec4 uAt; uniform float uHigh; varying float vA; varying vec2 vQ;
void main() {
  float f = fract(aHome.y - uTime * (0.050 + 0.028 * aHome.w)), r = sqrt(aHome.x) * uAt.w, a = aHome.z * 6.283 + sin(uTime * 0.3 + aHome.w * 9.0) * 0.25;
  vec3 c = uAt.xyz + vec3(cos(a) * r, f * uHigh, sin(a) * r); c.x += sin(uTime * 0.9 + aHome.w * 40.0) * 0.16;
  vec4 v = viewMatrix * vec4(c, 1.0); float s = min(0.022 + 0.022 * aHome.w, -v.z * 0.010); v.xy += position.xy * s; vQ = position.xy; vA = smoothstep(0.0, 0.04, f) * smoothstep(0.35, 1.2, -v.z);
  gl_Position = projectionMatrix * v;
}`;
const FLAKE_FRAG = /* glsl */`varying float vA; varying vec2 vQ; void main() { float d = 1.0 - dot(vQ, vQ) * 4.0; if (d < 0.0) discard; gl_FragColor = vec4(vec3(0.80, 0.90, 1.05) * d * vA * 0.85, 0.0); }`;
const BEAM_VERT = /* glsl */`varying vec3 vP; varying vec3 vN; varying float vH; void main() { vP = position; vN = normal; vH = uv.y; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const BEAM_FRAG = /* glsl */`
uniform sampler2D tMask; uniform float uTime; uniform vec3 uEye, uTone; varying vec3 vP; varying vec3 vN; varying float vH;
void main() {
  vec3 to = normalize(uEye - vP); float edge = pow(abs(dot(normalize(vN), to)), 1.8), n = texture2D(tMask, vec2(atan(vN.x, vN.z) * 0.5, vH * 0.25 - uTime * 0.004)).a;
  gl_FragColor = vec4(uTone * edge * (0.35 + 0.9 * n) * smoothstep(0.02, 0.45, vH) * smoothstep(0.6, 3.5, distance(uEye, vP)), 0.0);
}`;

const FUME_VERT = /* glsl */`
attribute vec4 aAt, aTone; varying vec2 vQ; varying vec3 vC; varying float vS;
void main() { vec4 v = viewMatrix * vec4(aAt.xyz, 1.0); vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; vQ = position.xy * 2.0; vS = aAt.x * 0.37 + aAt.z * 0.61; vC = aTone.rgb * smoothstep(3.0, 11.0, -v.z); v.xyz += vec3(1.0, 0.0, 0.0) * position.x * aAt.w + up * position.y * aTone.w; gl_Position = projectionMatrix * v; }`;
const FUME_FRAG = /* glsl */`
uniform sampler2D tMask; uniform float uTime; varying vec2 vQ; varying vec3 vC; varying float vS;
void main() { float d = 1.0 - dot(vQ, vQ); if (d <= 0.0) discard; float n = texture2D(tMask, vQ * vec2(0.13, 0.10) + vec2(vS, vS * 0.7 - uTime * 0.012)).a * 0.7 + texture2D(tMask, vQ * 0.29 + vec2(vS - uTime * 0.009, -uTime * 0.021)).r * 0.5; gl_FragColor = vec4(vC * d * d * smoothstep(0.25, 0.95, n), 0.0); }`;

/**
 * The living part of the mine, in the place world.js has for the plants of a forest: what is seen, what shines, what falls.
 * @param c { level, group, own, works, flames, cave }
 */
export function createForest(c) {
  const { group, own, cave, level } = c, T = level.terrain, ADD = { transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const cards = DAY.map((d) => {
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(d.w, d.h)), own(new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vQ; void main() { vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: CARD_FRAG, uniforms: { ...pick('tMask', 'uTime'), uLook: { value: d.look } }, side: THREE.DoubleSide, toneMapped: false })));
    m.position.set(d.at[0], cave.floorAt(...d.at) + d.y, d.at[1]); m.rotation.y = d.yaw; m.name = 'real:day'; group.add(m); return { o: m, x: d.at[0], z: d.at[1], r: 6 };
  });
  const { shaft } = PLAN, ground = cave.floorAt(shaft.x, shaft.z);
  const lid = new THREE.Mesh(own(new THREE.CircleGeometry(shaft.r + 3.4, 20).rotateX(Math.PI / 2)), own(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.72, 2.05), fog: false, toneMapped: false }))); lid.position.set(shaft.x, shaft.top - 1.6, shaft.z); lid.name = 'real:day'; group.add(lid);
  const quad = own(new THREE.InstancedBufferGeometry()), rnd = makeRandom(12), N = 420, home = new Float32Array(N * 4).map(() => rnd());
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); quad.setAttribute('aHome', new THREE.InstancedBufferAttribute(home, 4)); quad.instanceCount = N;
  const flakes = new THREE.Mesh(quad, own(new THREE.ShaderMaterial({ ...ADD, vertexShader: FLAKE_VERT, fragmentShader: FLAKE_FRAG, uniforms: { ...pick('uTime'), uAt: { value: new THREE.Vector4(shaft.x, ground, shaft.z, shaft.r) }, uHigh: { value: 19 } } })));
  flakes.name = 'real:snow'; flakes.frustumCulled = false; flakes.renderOrder = 1200; group.add(flakes);
  const beam = new THREE.Mesh(own(new THREE.CylinderGeometry(shaft.r * 0.86, shaft.r * 1.1, 24, 24, 1, true).translate(shaft.x, ground + 12, shaft.z)), own(new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, uniforms: { ...pick('tMask', 'uTime', 'uEye'), uTone: { value: new THREE.Color(0.10, 0.13, 0.175) } } })));
  beam.name = 'real:beam'; beam.renderOrder = 1190; group.add(beam);
  // two more holes in the mountain, narrow ones: over the smelting hall and over the lamp room
  const ray = (x, z, r0, r1, high, tone, lean = 0) => { const y = cave.floorAt(x, z), g = own(new THREE.CylinderGeometry(r0, r1, high, 18, 1, true).translate(0, high / 2, 0)); g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, lean, 0, 0, 0)); g.translate(x, y, z); const m = new THREE.Mesh(g, own(new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, uniforms: { ...pick('tMask', 'uTime', 'uEye'), uTone: { value: new THREE.Color(...tone) } } }))); m.name = 'real:beam'; m.renderOrder = 1190; group.add(m); return { o: m, x, z, r: 3 }; };
  const rays = [ray(203, 172, 0.9, 1.8, 21, [0.075, 0.10, 0.135], 0.10), ray(170, 251, 0.45, 1.0, 13, [0.045, 0.060, 0.085], 0.10)];
  // haze that takes the light of the fires: soft cards that turn to the eye, one draw
  const fumes = (c.works ?? []).flatMap((w) => w.haze ?? []), FUMES = 36, fg = own(new THREE.InstancedBufferGeometry()); fg.setAttribute('position', quad.attributes.position); fg.setIndex([0, 1, 2, 0, 2, 3]);
  const fAt = new THREE.InstancedBufferAttribute(new Float32Array(FUMES * 4), 4), fTone = new THREE.InstancedBufferAttribute(new Float32Array(FUMES * 4), 4); fg.setAttribute('aAt', fAt); fg.setAttribute('aTone', fTone); fg.instanceCount = 0;
  const fume = new THREE.Mesh(fg, own(new THREE.ShaderMaterial({ ...ADD, vertexShader: FUME_VERT, fragmentShader: FUME_FRAG, uniforms: pick('tMask', 'uTime') }))); fume.name = 'real:fume'; fume.frustumCulled = false; fume.renderOrder = 1180; group.add(fume);
  const smoulder = (eye) => { let n = 0; for (const f of fumes.map((f) => [f, Math.hypot(f.x - eye.x, f.z - eye.z)]).filter(([f, d]) => d < 95 && cave.sees(f.x, f.z, 2)).sort((a, b) => a[1] - b[1]).slice(0, FUMES)) { const [q] = f, k = q.k * (q.on ? q.on() : 1); if (k < 0.002) continue; fAt.setXYZW(n, q.x, q.y, q.z, q.w); fTone.setXYZW(n, q.c[0] * k, q.c[1] * k, q.c[2] * k, q.h); n++; } fg.instanceCount = n; fume.visible = n > 0; fAt.needsUpdate = fTone.needsUpdate = true; };
  const air = [...rays, { o: flakes, x: shaft.x, z: shaft.z, r: 5 }, { o: beam, x: shaft.x, z: shaft.z, r: 5 }, { o: lid, x: shaft.x, z: shaft.z, r: 5 }, ...cards];

  // ── what shines: { x, y, z, r: how far, k: how strong, c: colour, on(): 0…1 }
  const glows = [
    ...DAY.flatMap((d) => d.glow.map(([x, z, y, k, r]) => ({ x, y: cave.floorAt(x, z) + y, z, r, k, c: COLD }))),
    { x: shaft.x, y: ground + 13, z: shaft.z, r: 30, k: 9, c: COLD }, { x: shaft.x, y: ground + 3.5, z: shaft.z, r: 17, k: 0.9, c: COLD }, { x: 205, y: 5, z: 172, r: 15, k: 2.6, c: COLD }, { x: 171, y: 4.5, z: 251, r: 9, k: 1.3, c: COLD },
    ...(c.works ?? []).flatMap((w) => w.glows ?? []),
  ].map((g) => ({ ...g, now: 0 }));
  const known = new Set();
  const learn = () => { for (const f of c.flames ?? []) if (!known.has(f)) { known.add(f); if (f.glow === false) continue; const col = f.color ? new THREE.Color(f.color) : null; glows.push({ x: f.x, y: f.y + 0.25, z: f.z, r: (f.reach ?? 13) * 1.05, k: 3.4 * (f.strength ?? 1), c: col ? [col.r, col.g, col.b] : AMBER, on: f.lit ? () => Number(f.lit()) : null, flame: true, now: 0 }); } };
  const slots = Array.from({ length: GLOWS }, () => ({ g: null, v: 0 })), fire = propsOf(level)?.fire; let wait = 0, first = true;
  /** The strongest glows for this eye keep their place; those that go or come do so within half a second. */
  function shine(dt, eye) {
    learn();
    for (const g of glows) { const on = g.on ? g.on() : 1; g.now = first ? on : g.now + (on - g.now) * Math.min(1, dt * 3.5); }
    if ((wait -= dt) < 0) {
      wait = 0.15;
      for (const g of glows) { const d = Math.hypot(g.x - eye.x, g.z - eye.z); g.want = g.now > 0.01 && d < 90 && cave.sees(g.x, g.z, g.r * 0.45) ? g.k * g.now * g.r / (g.r * 0.35 + d) ** 1.5 * (d < g.r ? 1.6 : 1) : 0; }
      const best = glows.filter((g) => g.want > 0).sort((a, b) => b.want - a.want).slice(0, GLOWS), free = [];
      for (const s of slots) s.stay = best.includes(s.g);
      for (const g of best) if (!slots.some((s) => s.g === g)) free.push(g);
      for (const s of slots) if (!s.stay && free.length && s.v < 0.02) { s.g = free.shift(); s.v = 0; s.stay = true; }
    }
    slots.forEach((s, i) => {
      s.v = first && s.stay ? 1 : clamp01(s.v + (s.stay ? dt : -dt) * 3); const at = U.uGlowAt.value[i], col = U.uGlowCol.value[i], g = s.g; if (!g) { col.setRGB(0, 0, 0); return; }
      let k = g.k * g.now * s.v; if (g.flame) { k *= U.uFlick.value * (1 + 0.05 * Math.sin(U.uTime.value * 7.3 + g.x)); if (fire) for (const l of fire.lights) if (l.src && Math.hypot(l.src.x - g.x, l.src.z - g.z) < 1.5) k *= 1 - 0.55 * l.level; }
      at.set(g.x, g.y, g.z, g.r); col.setRGB(g.c[0] * k, g.c[1] * k, g.c[2] * k);
    });
    first = false;
  }
  let was = null; const dark = new THREE.Color();
  return {
    crowds: [], glows, cave,
    loadFine() {}, setSolid() {},
    arrange(camera) { cave.look(camera.position.x, camera.position.z); cave.show(); for (const a of air) a.o.visible = cave.sees(a.x, a.z, a.r); if (fumes.length) smoulder(camera.position); },
    update(dt, camera) {
      if (G.weather?.root) for (const w of G.weather.root.children) if (w.layers.mask !== 0) w.layers.mask = 0;          // snow falls in the shaft only
      if (G.scene.fog) G.scene.background = dark.copy(G.scene.fog.color);                         // behind the farthest rock: the same dark air
      const p = camera.position; if (!was || p.distanceTo(was) > 6) { first = true; wait = 0; cave.look(p.x, p.z); } was = (was ?? new THREE.Vector3()).copy(p);
      shine(dt, p);
    },
    dispose() { cave.restore(); plan = null; if (G.scene.background === dark) G.scene.background = null; },
  };
}
