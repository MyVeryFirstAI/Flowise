// The fen of Moorwacht (chapter 3), loaded only there: flat peat land under a low grey sky, dark still water, sedge, reeds, cotton grass,
// thickets of alder, willow and birch, dead trunks, fog that opens and closes as the story says. What such a module may export: first
// lines of worldForest.js, `wood` in world.js. Planks, plants of fen.webp and the air come from worldOpen.js.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { HASH, MIRROR, pick, SKY_LOOK, U } from './worldMaterials.js';
import { item, KINDS, makeRandom, noise, smooth } from './worldScatter.js';
import { dress, FINE, FULL, growDead, HALF, things as scattered, wayOf as wayThrough } from './worldForest.js';
import { AIR, createAir, fenMaterial, Field, loadFen, openGround, plantCrowd, tuft } from './worldOpen.js';

const SEDGE = [1.26, 1.28, 1.04], TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t;
export const STYLE = 'marsh', BIRDS = true, DAWN = 0;
/** Height of all water. The game says -0.4 and calls cuts of 0.4 m ankle-deep: 15 cm lower they are. */
export const WATER = -0.55;
export const load = loadFen;
export const prepare = (level) => openGround(level, { water: WATER, flat: 0.30 });

// ───────────────────────────────────────────── the country ─────────────────────────────────────────────

const ARENA = [[216, 96, 15], [200, 208, 17], [116, 297, 14], [148, 366, 15], [256, 362, 11], [280, 320, 14], [274, 261, 22], [164, 122, 8], [288, 166, 10]];
const shoreOf = (T) => T.groundAt ?? T.heightAt.bind(T);
export const rocky = () => 9, soft = () => 1;                  // no walls of rock, no broken beds on the banks
export const LAND = {
  special: true, stony: 0, herbs: 0, sheet: WATER, arena: ARENA, heather: [[256, 362, 13], [250, 214, 12], [292, 166, 9]],
  /** Lines of sight of the films and to the tower. */
  views: [[[216, 14], [194, 60], 7, 12], [[205, 213], [232, 283], 7, 16], [[214, 224], [232, 283], 8, 16], [[192, 246], [162, 276], 8, 16], [[178, 268], [178, 320], 8, 16], [[152, 289], [112, 298], 7, 14], [[250, 374], [232, 283], 9, 22], [[286, 272], [232, 283], 8, 16], [[280, 250], [232, 283], 9, 16], [[184, 257], [128, 291], 8, 18], [[200, 18], [196, 60], 7, 12]],
  /** Picks the kind of grass (number in GRASS of worldScatter.js) and its size: last year's stalks and seed heads, short turf where people walk. h: height over the water */
  turf(x, z, h, edge, b, c) { const old = noise(x / 6, z / 6, 19), wet = smooth(0.5, 0.15, h); return edge > 0.3 + 0.4 * c ? [3, 0.8] : c < 0.42 + 0.5 * (old - 0.5) + 0.2 * wet ? [2, 1.0] : c < 0.80 ? [1, 0.92] : [3, 0.9]; },
  /** Belts of reeds along the shores, with gaps; none where people fight or look out. */
  reedy: (land, x, z, deep) => { let a = 0; for (const [ax, az, r] of ARENA) a = Math.max(a, smooth(r + 1, r - 3, Math.hypot(x - ax, z - az))); return (1 - a) * smooth(-0.34, -0.10, deep) * smooth(0.34, 0.50, noise(x / 11, z / 11, 41)) * (1 - 0.8 * land.open(x, z)); },
};

// ───────────────────────────────────────────── light ─────────────────────────────────────────────

/** Day under a closed sky. */
export const NIGHT = {
  sunDir: [0.42, 0.74, 0.30], sunColor: 0xe6e8e4, sunIntensity: 1.25, sunDisc: 0,
  ambientSky: 0xb4bfc2, ambientGround: 0x5d5a45, ambientIntensity: 2.05,
  fogColor: 0x8d9896, fogDensity: 0.0135, exposure: 1.06, tint: [0.985, 1.0, 0.985], contrast: 1.07, saturation: 0.86, vignette: 0.30, lift: 0.004, bloom: 0.25, ridges: 0,
};
const sky = (top, low, haze) => ({ sky: [1, 0, 0], skyTop: top, skyLow: low, skyHaze: haze });
export const MOODS2 = {
  dusk: { ...sky([1.45, 1.52, 1.52], [2.0, 2.05, 1.98], 1.3), stars: 0, ash: 0, mist: 1 },
  way: {},
  peat: { fogColor: 0x8b9590, ambientSky: 0xafbabb },
  ferry: { fogColor: 0x8f9b9c, ambientSky: 0xb6c2c8 },
  roofs: { fogColor: 0x8a9699, ambientSky: 0xacb9c0, saturation: 0.82 },
  dam: { fogColor: 0x7f8a88, ambientSky: 0xa0acae, ambientIntensity: 1.9, exposure: 1.04, saturation: 0.82, ...sky([1.15, 1.22, 1.24], [1.65, 1.72, 1.70], 1.2) },
  hill: { fogColor: 0x98a2a0, ambientSky: 0xbac4c4, ambientIntensity: 2.15 },
  lock: { fogColor: 0x8d9893 },
  shore: { fogColor: 0x86918f, ambientSky: 0xa8b4b6, ambientIntensity: 1.95 },
  /** The tower burns: the cloud grows thin, pale light, wide view. */
  final: { ...sky([1.75, 1.82, 1.88], [2.55, 2.45, 2.25], 0.75), sunDir: [0.50, 0.62, 0.28], sunColor: 0xfff0d6, sunIntensity: 2.3, ambientSky: 0xc4ccd0, ambientGround: 0x6a644c, ambientIntensity: 2.0, fogColor: 0xa9afab, fogDensity: 0.0050, exposure: 1.10, saturation: 0.96, contrast: 1.08, vignette: 0.24, mist: 0.5 },
};
MOODS2.title = { ...MOODS2.way, fogDensity: 0.0150 };
/** Metres walked → light of the place. */
export const WAY2 = [[0, 'way'], [90, 'peat'], [225, 'ferry'], [345, 'roofs'], [450, 'dam'], [560, 'dam'], [620, 'hill'], [690, 'lock'], [770, 'shore']], NAMES2 = { title: 'title', start: 'way' };
export const wayOf = wayThrough, MIST = [16, 90];

// ───────────────────────────────────────────── trees ─────────────────────────────────────────────

const [FIR, , , BROAD, , ALDER, BIRCH, WILLOW, , PINE] = KINDS.keys(), DEAD = KINDS.length;
export const MORE_KINDS = ['dead'];
let bones = null; const dead = () => (bones ??= growDead(23));
export function growKinds(parts, forest) { parts.dead_0 = dress(dead(), FULL, { tone: 1.25 }); parts.dead_1 = dress(dead(), { ...HALF, leaves: 1, size: 1 }, { tone: 1.25 }); forest.dead ??= forest.fir_c.map((f) => ({ ...f, size: [f.size[0] * 0.7, f.size[1] * 0.75], off: f.off * 0.7 })); }
export const growFine = (more) => { more.dead_u = dress(dead(), FINE, { tone: 1.25 }); };
export const things = scattered;
const reaches = new Map();
export const reach = (R) => { if (!reaches.has(R)) reaches.set(R, { ...R, mid: R.mid * 0.86, shade: R.shade * 0.9, grass: R.grass * 0.86 }); return reaches.get(R); };

/** The trees of the level where they block the way, thickets on the low swells beyond it, single ones between. */
export function plantWood(level, houses, land) {
  const rnd = makeRandom(311), T = level.terrain, H = shoreOf(T), out = [], [sx, sz] = level.size, choose = (...list) => { let r = rnd(); for (const [k, p] of list) { r -= p; if (r <= 0) return k; } return list[0][0]; };
  const put = (x, z, k, s) => out.push(item(x, H(x, z) - 0.08, z, rnd() * TAU, s, 0.86 + rnd() * 0.28, { k, e: T.edgeAt(x, z) }));
  for (const c of level.props.colliders) {
    if (c.h !== 6 || c.r === undefined) continue;
    const kind = land.species(c.x, c.z), v = 0.94 + rnd() * 0.14;
    if (kind === 'dead') put(c.x, c.z, DEAD, Math.min(1.1, 0.72 * c.r / 0.42) * v); else if (rnd() < 0.55 || c.r > 0.7) put(c.x, c.z, WILLOW, Math.min(1.35, 0.94 * c.r / 0.66) * v); else put(c.x, c.z, ALDER, 0.80 * v);
  }
  const step = 3.6, near = (x, z, r) => out.some((t) => Math.abs(t.x - x) < r && Math.abs(t.z - z) < r);
  for (let j = 1; j * step < sz; j++) for (let i = 1; i * step < sx; i++) {
    const x = (i + (rnd() - 0.5) * 0.9) * step, z = (j + (rnd() - 0.5) * 0.9) * step, e = T.edgeAt(x, z), r = rnd(), free = rnd();
    if (e < 1.6 || e > 60 || x < 1 || z < 1 || x > sx - 1 || z > sz - 1 || H(x, z) < WATER + 0.12 || houses.some((o) => Math.hypot(x - o.x, z - o.z) < Math.max(o.w, o.d) * 0.6 + 3)) continue;
    const thick = noise(x / 23, z / 23, 7) * 0.7 + noise(x / 9, z / 9, 8) * 0.3, dens = 0.03 + 0.62 * smooth(0.46, 0.66, thick) * smooth(1, 6, e);
    if (r > dens || land.open(x, z) > free || near(x, z, 2.2) || level.toDeck(x, z) < 6.5) continue;
    const zone = noise(x / 17, z / 17, 3), k = zone > 0.62 ? choose([BIRCH, 0.62], [DEAD, 0.16], [ALDER, 0.22]) : zone < 0.36 ? choose([WILLOW, 0.42], [ALDER, 0.40], [DEAD, 0.18]) : choose([ALDER, 0.44], [BIRCH, 0.24], [BROAD, 0.10], [WILLOW, 0.14], [DEAD, 0.08]);
    put(x, z, k, k === DEAD ? 0.45 + rnd() * 0.55 : k === BIRCH ? 0.55 + rnd() * 0.45 : 0.45 + rnd() * 0.50);
  }
  return out;
}

// ───────────────────────────────────────────── plants and air ─────────────────────────────────────────────

/** @param c see createForest in worldForest.js */
export function createForest(c) {
  const { level, group, own, parts } = c, T = level.terrain, H = shoreOf(T), mat = fenMaterial(own), crowds = [], woods = [], K = (part, cap, name) => { const o = plantCrowd(own, group, part, mat, cap, name); crowds.push(o); return o; };
  const wood = (part, cap, name) => { const o = plantCrowd(own, group, part, c.solidI(), cap, name); crowds.push(o); woods.push(o); return o; };
  const kinds = {
    sedge: { near: K(tuft(0, 0.95, 0.66, 5, { rows: 3, out: 0.26, tint: SEDGE }), 260, 'sedge'), far: K(tuft(0, 1.05, 0.66, 2, { rows: 1, out: 0, tint: SEDGE, foot: 0.7 }), 1500, 'sedgeFar'), reach: 1.35, turn: 13 },
    spike: { near: K(tuft(1, 1.0, 0.88, 5, { rows: 3, out: 0.24, tint: SEDGE }), 160, 'spike'), far: K(tuft(1, 1.1, 0.88, 2, { rows: 1, out: 0, tint: SEDGE, foot: 0.7 }), 700, 'spikeFar'), reach: 1.25, turn: 13 },
    cotton: { near: K(tuft(2, 0.44, 0.42, 3, { rows: 2, out: 0.10, wind: 0.8 }), 420, 'cotton'), far: K(tuft(2, 0.46, 0.42, 1, { rows: 1, out: 0 }), 900, 'cottonFar'), reach: 0.95, turn: 11 },
    rush: { near: K(tuft(3, 0.85, 1.0, 4, { rows: 2, out: 0.12, wind: 0.4, tint: [1.5, 1.5, 1.2] }), 200, 'rush'), far: K(tuft(3, 0.95, 1.0, 2, { rows: 1, out: 0, tint: [1.5, 1.5, 1.2] }), 700, 'rushFar'), reach: 1.2, turn: 13 },
  };
  const clear = c.clear, plants = new Field({ level, kinds, size: 12, seed: 303, sow(x0, z0, size, rnd, put) {
    const free = clear.near(x0 + size / 2, z0 + size / 2, size);
    for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) {
      const x = x0 + i + rnd(), z = z0 + j + rnd(), r = rnd(), q = rnd(), s = rnd(), e = T.edgeAt(x, z); if (e > 24) continue;
      const h = H(x, z) - WATER, p = T.pathDistance(x, z); if (h < -0.42 || p < 2.4 || level.toDeck(x, z) < 0.7 || free(x, z) < 0.45) continue;
      let quiet = 1; for (const [ax, az, R] of ARENA) quiet = Math.min(quiet, smooth(R * 0.62, R * 0.95, Math.hypot(x - ax, z - az)) + (h < 0.12 ? 0.10 : 0));
      const shore = smooth(0.42, 0.12, Math.abs(h - 0.04)), patch = noise(x / 6.5, z / 6.5, 51), old = noise(x / 14, z / 14, 52), y = H(x, z) - 0.05, one = (name, k) => put(name, item(x, h < 0 ? Math.max(y, WATER - 0.22) : y, z, rnd() * TAU, k, 0.82 + 0.34 * rnd(), { far: s }));
      if (r < quiet * (0.05 + 0.34 * shore) * smooth(0.30, 0.62, patch) * 1.5) one(q < 0.6 ? 'sedge' : 'spike', 0.70 + 0.65 * s);
      else if (h > 0.05 && h < 1.4 && r > 1 - (0.35 + 0.65 * quiet) * 0.62 * smooth(0.56, 0.70, old) * smooth(0.28, 0.6, patch)) one('cotton', 0.72 + 0.5 * s);
      else if (r > 0.45 && r < 0.45 + 0.30 * quiet * smooth(0.62, 0.78, noise(x / 8, z / 8, 53)) * smooth(0.75, 0.2, h)) one('rush', 0.70 + 0.55 * s);
    }
  } });
  const heap = [[(c.found.log ?? []).map((o) => item(o.x, H(o.x, o.z) - 0.10, o.z, o.yaw, 1.05 * o.s, 0.85)), wood(parts.trunk.solid, 16, 'logs')], [(c.found.stump ?? []).map((o) => item(o.x, H(o.x, o.z) - 0.05, o.z, o.yaw, 0.95 * o.s, 0.85)), wood(parts.stump.solid, 24, 'stumps')]];
  const air = createAir({ H: (x, z) => Math.max(H(x, z), WATER), own, group, veil: [19, 3.6, 13, 62], veils: 20, on: (kind, much, mist) => ({ veil: Math.min(1, (kind === 'rain' ? 0.35 : kind === 'mist' ? 0.45 + 0.5 * much : 0.25) * mist), rain: kind === 'rain' ? 0.35 + 0.65 * much : 0 }) });
  return {
    crowds, loadFine() {}, setSolid(m) { for (const w of woods) w.mesh.material = m; },
    arrange(camera, R, seen, fine, patience) {
      const cx = camera.position.x, cz = camera.position.z;
      for (const [list, o] of heap) for (const p of list) { const d = Math.hypot(p.x - cx, p.z - cz); if (d < R.mid && seen(p.x, p.y, p.z, 3)) o.push(p, 1); }
      return plants.arrange(camera, R.cover, seen, patience);
    },
    update(dt, camera, fog, mist) { air.update(dt, camera, fog, mist); },
  };
}

// ───────────────────────────────────────────── water ─────────────────────────────────────────────

const VERT = /* glsl */`
attribute vec2 aBed; uniform vec4 uFlood; varying vec3 vW; varying float vDeep; varying float vDist; varying float vFoam;          // aBed: height of the ground, metres along the way (-1 far from the road that is flooded)
void main() {
  vec3 p = position; vFoam = 0.0;
  if (uFlood.y > 0.001 && aBed.y >= 0.0) { float back = uFlood.x - aBed.y, k = smoothstep(-1.0, 7.0, back) * smoothstep(-6.0, 6.0, aBed.y - uFlood.z); p.y += uFlood.y * k * (1.0 + 0.10 * exp(-back * back * 0.05)); vFoam = k * exp(-max(back - 3.0, 0.0) * 0.16) * uFlood.w; }
  vW = p; vDeep = p.y - aBed.x; vec4 v = viewMatrix * vec4(p, 1.0); vDist = -v.z; gl_Position = projectionMatrix * v;
}`;
const FRAG = (fine) => /* glsl */`
precision highp sampler2DArray;
#define REAL_MARSH
${fine ? '#define REAL_RELIEF\nuniform sampler2D tLast; uniform highp sampler2D tLastZ; uniform highp mat4 uLastVP; uniform vec4 uLast;' : ''}
uniform sampler2DArray tSkies; uniform vec4 uSkyMix; uniform float uSkyTurn; uniform sampler2D tMask; uniform vec3 uEye; uniform float uTime; uniform vec3 uFog; uniform float uDensity; uniform vec3 uSunNear; uniform vec4 uFires[4]; uniform vec3 uWarm; uniform float uFlick; uniform vec4 uFeet[8]; uniform float uRain;
varying vec3 vW; varying float vDeep; varying float vDist; varying float vFoam;
${HASH}${SKY_LOOK}${MIRROR}
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** A ring that runs outwards from the middle of its cell: slope towards the middle. */
vec2 ring(vec2 p, float size, float every, float share, float wide, float seed) {
  vec2 c = floor(p / size); float h = h2(c + seed), t = uTime / every + h * 17.0, turn = floor(t), q = h2(c + turn * 1.7 + seed); if (q > share) return vec2(0.0);
  vec2 at = (c + 0.3 + 0.4 * vec2(h2(c + turn), h2(c - turn))) * size, d = p - at; float l = length(d), f = fract(t), r = f * wide, w = (l - r) / (0.035 + 0.05 * wide);
  return d / max(l, 0.001) * sin(w * 2.4) * exp(-w * w * 0.6) * (1.0 - f) * (1.0 - f) * smoothstep(0.0, 0.05, f);
}
void main() {
  float depth = vDeep; if (depth < 0.003) discard;
  vec2 p = vW.xz; vec4 slow = texture2D(tMask, p * 0.021 + uTime * vec2(0.0035, -0.0021)); float breeze = smoothstep(0.50, 0.80, slow.a), near = smoothstep(26.0, 9.0, vDist);
  vec2 rip = (texture2D(tMask, p * 0.33 + uTime * vec2(0.016, -0.009)).rg - 0.5) + 0.7 * (texture2D(tMask, p.yx * 0.91 + uTime * vec2(-0.021, 0.013)).gr - 0.5);
  vec2 g = rip * (0.010 + 0.055 * breeze + 0.10 * vFoam + 0.03 * uRain) / (1.0 + vDist * 0.05);
  if (near > 0.0) {
    for (int i = 0; i < 5; i++) { vec4 f = uFeet[i]; if (f.w > 0.0 && abs(f.y - vW.y) < 0.75) { vec2 d = p - f.xz; float l = length(d); g += d / max(l, 0.05) * sin(l * 11.0 - uTime * 6.5) * exp(-l * 1.25) * smoothstep(0.1, 0.45, l) * 0.075 * near; } }
    g += ring(p, 2.6, 5.5, 0.16, 0.9, 3.0) * 0.10 * near;                                      // bubbles that rise from the peat
    if (uRain > 0.01) { float k = 0.17 * uRain * smoothstep(17.0, 6.0, vDist); g += (ring(p, 0.55, 0.75, uRain, 0.24, 1.0) + ring(p + 0.31, 0.43, 0.62, uRain, 0.20, 7.0) + ring(p.yx + 0.7, 0.71, 0.9, uRain, 0.30, 11.0)) * k; }
  }
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y)), v = normalize(vW - uEye), rd = reflect(v, n); rd.y = max(rd.y, 0.012);
  float fr = 0.022 + 0.95 * pow(1.0 - clamp(dot(-v, n), 0.0, 1.0), 4.6), far = 1.0 - exp(-uDensity * uDensity * vDist * vDist);
  vec3 dusk = vec3(0.016, 0.019, 0.014) + uFog * (0.10 + 0.50 * smoothstep(10.0, 90.0, vDist)), m = mirrorAt(vW + vec3(0.0, 0.03, 0.0), rd, dusk, uFog);
  for (int i = 0; i < 4; i++) { vec3 tf = uFires[i].xyz - vW; float al = dot(tf, rd); if (al > 0.0 && uFires[i].w > 0.0) { vec3 off = tf - rd * al; off.y *= 0.36; m += uWarm * uFires[i].w * uFlick * exp(-dot(off, off) * 4.0) * 0.8; } }
  float keep = exp(-depth * 3.6); vec3 peat = vec3(0.0065, 0.0058, 0.0034) + uFog * vec3(0.022, 0.019, 0.012);
  float edge = smoothstep(0.0, 0.03, depth), a = 1.0 - (1.0 - fr) * keep; vec3 c = (m * fr + peat * (1.0 - fr) * (1.0 - keep)) / max(a, 0.001); a *= edge;
  // duckweed: a carpet of small leaves that the breeze has pushed into the quiet corners
  float quiet = smoothstep(1.7, 0.35, depth) * (1.0 - vFoam), field = texture2D(tMask, p * 0.043 + 0.19).a * 0.62 + texture2D(tMask, p * 0.21 + 0.4).r * 0.30 + 0.10 * texture2D(tMask, p * 0.93).g, cover = smoothstep(0.545, 0.665, field) * quiet;
  if (cover > 0.01) {
    vec2 q = p * 44.0 + (texture2D(tMask, p * 1.7).rg - 0.5) * 1.6; vec2 cell = floor(q); float h = h2(cell), leaf = smoothstep(0.50, 0.40, length(fract(q) - 0.5 - 0.22 * (vec2(h, fract(h * 7.0)) - 0.5))) * step(h, cover * 1.25), blur = clamp(max(fwidth(q.x), fwidth(q.y)) * 1.1 - 0.35, 0.0, 1.0);
    float on = mix(leaf, min(cover * 0.92, 0.9), blur); vec3 green = mix(vec3(0.040, 0.052, 0.012), vec3(0.082, 0.086, 0.024), mix(fract(h * 13.0), 0.5, blur)) * (0.75 + 0.5 * texture2D(tMask, p * 0.4).r);
    c = mix(c, green * (uFog * 2.6 + uSunNear * 0.8) + uFog * fr * 0.30, on); a = mix(a, 1.0, on * edge);
  }
  float line = smoothstep(0.060, 0.010, depth) * smoothstep(0.52, 0.72, texture2D(tMask, p * 1.9).r) * 0.22;                 // scum and bits of plants at the edge
  float foam = clamp(line + vFoam * smoothstep(0.36, 0.60, texture2D(tMask, p * 0.8 - uTime * vec2(0.22, 0.10)).r * 0.6 + texture2D(tMask, p * 2.7 + uTime * 0.17).g * 0.4 + vFoam * 0.12), 0.0, 1.0);
  c = mix(c, uFog * vec3(0.92, 0.90, 0.80), foam); a = mix(a, 0.85 * edge, foam);
  gl_FragColor = vec4(mix(c, uFog, far), mix(a, 1.0, far * edge));
}`;

/** The whole sheet of water on the grid of the ground, so that its edge is where the ground dips under it. Same contract as createWater of worldWater.js. */
export function createWater({ land, level }) {
  const T = level.terrain, { nx, nz, cell, heights: H, edge: E } = T, id = new Int32Array(nx * nz).fill(-1), pos = [], bed = [], index = [], way = wayThrough(level);
  const wet = (k) => H[k] < WATER + 0.01, road = new Float32Array(nx * nz).fill(-1);
  for (let k = 0; k < H.length; k++) { const x = (k % nx) * cell, z = Math.floor(k / nx) * cell; if (E[k] < 4 && x > 136 && x < 262 && z > 344 && z < 402) { const w = way(x, z); if (T.pathDistance(x, z) < 17) road[k] = w; } }
  const vertex = (k) => { if (id[k] < 0) { id[k] = pos.length / 3; pos.push((k % nx) * cell, WATER, Math.floor(k / nx) * cell); bed.push(H[k], road[k]); } return id[k]; };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + nx, c = b + 1, d = a + 1, all = [a, b, c, d]; if (!all.some((k) => T.wetMask[k] || road[k] >= 0) || !(all.some(wet) || all.some((k) => road[k] >= 0 && H[k] < WATER + 0.8))) continue;
    index.push(vertex(a), vertex(b), vertex(c), vertex(a), vertex(c), vertex(d));                    // the same halves as the ground
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aBed', new THREE.Float32BufferAttribute(bed, 2)); g.setIndex(index); g.computeBoundingSphere();
  const flood = new THREE.Vector4(0, 0, 0, 0), tone = { uFog: { value: new THREE.Color() }, uDensity: { value: 0.01 }, uFlood: { value: flood } };
  const make = (fine) => new THREE.ShaderMaterial({ name: `real:fen${fine ? 'Fine' : ''}`, transparent: true, depthWrite: false, toneMapped: false, vertexShader: VERT, fragmentShader: FRAG(fine), uniforms: { ...pick('tSkies', 'uSkyMix', 'uSkyDeep', 'uSkyTurn', 'tMask', 'uEye', 'uTime', 'uSunNear', 'uFires', 'uWarm', 'uFlick', 'uFeet', ...(fine ? ['tLast', 'tLastZ', 'uLastVP', 'uLast'] : [])), ...AIR, ...tone } });
  const plain = make(false), fine = make(true), mesh = new THREE.Mesh(g, plain); mesh.name = 'real:water'; mesh.matrixAutoUpdate = false; mesh.renderOrder = 900;
  const s = g.boundingSphere; U.uWater.value.set(WATER, s.center.x, s.center.z, s.radius + 60);
  // the dam has burst: behind the hero the water comes over the road, runs after them and falls again when they stand on the hill
  let front = -1, gone = 0;
  function run(dt) {
    const beat = G.script?.running ? level.chapter.script?.[G.script.beatIndex] : null, on = beat?.hazard === 'flood', p = G.player?.pos;
    if (on && p) { const at = way(p.x, p.z); if (front < 0) { front = way(148, 366) - 14; flood.set(front, 0, front, 1); } front = Math.max(front, Math.min(front + dt * 7.5, at - 2.6)); if (at - front > 26) front = at - 26; flood.x = front; flood.y += (0.72 - flood.y) * Math.min(1, dt * 0.8); flood.w = 1; gone = 0; }
    else if (front >= 0) { gone += dt; flood.w *= Math.exp(-dt * 0.5); flood.y *= Math.exp(-dt * 0.12); if (gone > 40 || G.script?.beatIndex < 46) { front = -1; flood.set(0, 0, 0, 0); } }
  }
  return {
    mesh, tris: index.length / 3, flood,
    update(fog, dt = 0) { if (fog) { tone.uFog.value.copy(fog.color); tone.uDensity.value = fog.density ?? 0.01; } run(dt); },
    setFine(on) { mesh.material = on ? fine : plain; },
    dispose() { g.dispose(); plain.dispose(); fine.dispose(); U.uWater.value.set(-99, 0, 0, 0); },
  };
}
