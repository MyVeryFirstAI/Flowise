// The heath of the toll road (chapter 4), loaded only there: high open country in grey windy light, heather and hair grass, gorse, juniper,
// outcrops, a few pines and birches bent by the wind, the worn cobbles of the old road, ridge behind ridge far off; at the end the bare
// pass. What such a module may export: first lines of worldForest.js, `wood` in world.js. Ground, plants of fen.webp and air: worldOpen.js.
import { item, KINDS, makeRandom, noise, smooth } from './worldScatter.js';
import { dress, FINE, FULL, growDead, HALF, things as scattered, wayOf as wayThrough } from './worldForest.js';
import { createAir, fenMaterial, Field, joinGround, loadFen, openGround, plantCrowd, tuft } from './worldOpen.js';

const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, WIND_YAW = Math.atan2(0.51, 0.86);          // the wind of the shaders blows along (0.86, -0.51)
export const STYLE = 'heath', BIRDS = true, DAWN = 0;
export { joinGround };
export const load = loadFen, wayOf = wayThrough, MIST = [14, 120];

// ───────────────────────────────────────────── the country ─────────────────────────────────────────────

const ARENA = [[160, 92, 15], [138, 180, 18], [226, 250, 18], [240, 262, 7], [228, 344, 18], [152, 418, 17], [176, 488, 22], [224, 608, 12], [86, 154, 9], [104, 440, 9]];
/** Places where rock stands out of the heath. */
const crag = (x, z) => smooth(0.62, 0.74, noise(x / 38, z / 38, 91));
/** Height that is left of the walls beyond the rim; behind the camp and at the pass the land falls away and leaves the view. */
const walls = (x, z, e) => { const pass = smooth(536, 566, z), far = smooth(4, 26, e); return mix(mix(0.20 + 0.10 * noise(x / 21, z / 21, 92), 0.52, crag(x, z)), mix(0.10, -0.55, far) + 0.34 * crag(x, z) * (1 - far), pass); };
export const prepare = (level) => openGround(level, { flat: walls });
export const rocky = (x, z) => 0.92 - 0.62 * crag(x, z), soft = (x, z) => 0.85 * (1 - 0.8 * crag(x, z));
export const LAND = {
  special: true, stony: 1, herbs: 0.22, arena: ARENA, street: { width: 1.7, from: [190, 20], to: [202, 654], worn: (x, z) => smooth(0.40, 0.56, noise(x / 8, z / 8, 101) * 0.7 + noise(x / 2.6, z / 2.6, 102) * 0.3) },
  heather(x, z) { let k = 0.55 + 0.85 * smooth(0.34, 0.62, noise(x / 17, z / 17, 93) * 0.65 + noise(x / 6, z / 6, 94) * 0.35); for (const [a, b, r] of ARENA) k *= 1 - 0.30 * smooth(r, r - 5, Math.hypot(x - a, z - b)); return k; },
  /** Lines of sight of the films, of the title and of the lookouts. */
  views: [[[206, 24], [163, 94], 9, 13], [[188, 40], [180, 84], 7, 12], [[126, 178], [129, 186], 4, 4], [[242, 312], [246, 302], 6, 7], [[186, 372], [152, 416], 9, 14], [[172, 390], [152, 414], 8, 12], [[226, 246], [170, 214], 9, 22], [[228, 344], [186, 372], 8, 14], [[234, 594], [196, 684], 10, 40], [[216, 614], [224, 606], 5, 5]],
  /** Short sheep turf, bent grass, last year's stalks. */
  turf(x, z, h, edge, b, c) { const old = noise(x / 9, z / 9, 95); return edge > 0.3 + 0.4 * c ? [3, 0.7] : c < 0.35 + 0.7 * (old - 0.4) ? [2, 0.9] : c < 0.62 ? [1, 0.72] : [3, 0.85]; },
};

// ───────────────────────────────────────────── light ─────────────────────────────────────────────

const sky = (mixed, top, low, haze) => ({ sky: mixed, skyTop: top, skyLow: low, skyHaze: haze });
/** A bright grey day with wind in it. */
export const NIGHT = {
  sunDir: [-0.52, 0.56, 0.38], sunColor: 0xf3ece0, sunIntensity: 1.9, sunDisc: 0,
  ambientSky: 0xb2bdc8, ambientGround: 0x6a6052, ambientIntensity: 1.85,
  fogColor: 0x99a4ae, fogDensity: 0.0052, exposure: 1.08, tint: [1.0, 1.0, 1.0], contrast: 1.10, saturation: 0.92, vignette: 0.28, lift: 0.004, bloom: 0.25, ridges: 0,
};
export const MOODS2 = {
  dusk: { ...sky([0.85, 0, 0.15], [1.55, 1.62, 1.70], [2.15, 2.15, 2.15], 0.72), stars: 0, ash: 0, mist: 0.35 },
  way: {},
  toll: { fogColor: 0x959fa8, saturation: 0.89 },
  terrace: { fogColor: 0x9da7af, sunIntensity: 2.1, fogDensity: 0.0048 },
  stones: { fogColor: 0x93989f, sunIntensity: 1.7 },
  ridge: { fogColor: 0x8e98a2, ambientSky: 0xa8b4c0, fogDensity: 0.0050 },
  // ── the story
  /** Late light under the cloud: cold violet grey above, a streak of dull gold low in the west. */
  dusk4: { ...sky([0.35, 0.65, 0], [0.80, 0.86, 1.02], [1.15, 1.02, 0.98], 0.85), sunDir: [-0.82, 0.20, 0.30], sunColor: 0xffc592, sunIntensity: 2.0, sunDisc: 0.25, ambientSky: 0x8f9bb4, ambientGround: 0x54493f, ambientIntensity: 1.60, fogColor: 0x7d7f8d, fogDensity: 0.0072, exposure: 1.22, saturation: 0.90, contrast: 1.10, tint: [1.0, 0.99, 1.02], mist: 0.8 },
  /** The yard: flat grey light, gusts, leaves. */
  court: { ...sky([1, 0, 0], [1.25, 1.32, 1.42], [1.80, 1.84, 1.88], 0.8), sunIntensity: 1.35, ambientSky: 0xa6b2be, ambientIntensity: 1.85, fogColor: 0x8a949e, fogDensity: 0.0064, exposure: 1.06, saturation: 0.84, contrast: 1.12, vignette: 0.33, mist: 0.4 },
  storm: { ...sky([1, 0, 0], [0.52, 0.57, 0.66], [0.80, 0.86, 0.94], 1.1), sunIntensity: 0.55, sunColor: 0xc4d0dc, ambientSky: 0x7f8d9e, ambientGround: 0x46443f, ambientIntensity: 1.55, fogColor: 0x56626e, fogDensity: 0.0125, exposure: 1.12, saturation: 0.72, contrast: 1.12, vignette: 0.40, mist: 1.0 },
  /** Night with a little rain; everything warm comes from one tiny fire. */
  night: { ...sky([0.6, 0, 0.4], [0.050, 0.062, 0.088], [0.13, 0.16, 0.22], 0.8), sunDir: [-0.40, 0.66, 0.42], sunColor: 0x9db4dc, sunIntensity: 1.25, sunDisc: 0, ambientSky: 0x51668c, ambientGround: 0x2b3038, ambientIntensity: 1.65, fogColor: 0x1a2432, fogDensity: 0.0125, exposure: 1.52, saturation: 0.86, contrast: 1.10, vignette: 0.44, bloom: 0.55, mist: 0.8 },
  /** Washed air, first sun over the shoulder of the pass, the mountain clear in the north. */
  dawn: { ...sky([0.45, 0.55, 0], [1.35, 1.50, 1.85], [1.75, 1.60, 1.52], 0.65), sunDir: [-0.80, 0.27, 0.38], sunColor: 0xffd9ac, sunIntensity: 3.1, sunDisc: 0.8, ambientSky: 0xa9badc, ambientGround: 0x6c5d4c, ambientIntensity: 1.85, fogColor: 0xb4bac8, fogDensity: 0.0036, exposure: 1.24, saturation: 1.0, contrast: 1.10, vignette: 0.24, stars: 0, mist: 0.5 },
};
MOODS2.title = { ...MOODS2.way, fogDensity: 0.0048 };
export const WAY2 = [[0, 'way'], [150, 'toll'], [270, 'terrace'], [390, 'stones'], [520, 'way'], [640, 'ridge']], NAMES2 = { title: 'title', start: 'way' };

// ───────────────────────────────────────────── trees ─────────────────────────────────────────────

const [, , , , , , BIRCH, , , PINE] = KINDS.keys(), DEAD = KINDS.length, PINE_B = DEAD + 1, BIRCH_B = DEAD + 2, BENT = new Set([DEAD, PINE_B, BIRCH_B]);
export const MORE_KINDS = ['dead', 'pineB', 'birchB'];
let bones = null; const dead = () => (bones ??= growDead(23));
/** A tree the wind has pushed over for eighty years: leans the further the higher, its lee side longer than its windward side, lower than its sisters. */
function bend(part, H, lean, low, wide = 0.45) {
  if (!part) return part;
  const pos = part.pos.slice();
  for (let i = 0; i < pos.length; i += 3) { const t = Math.max(0, pos[i + 1]) / H, x = pos[i], y = pos[i + 1]; pos[i] = (x > 0 ? x * (1 + wide * Math.min(1, t)) : x * (1 - 0.42 * Math.min(1, t))) + lean * H * t * t; pos[i + 1] = y * (1 - low * Math.min(1, t)) - 0.10 * lean * Math.max(0, x) * t; }
  return { ...part, pos };
}
/** Holes in a crown: whole clumps of leaves are missing, more on the windward side. */
function airy(leaf, share) {
  const { pos, index } = leaf, keep = [];
  for (let i = 0; i < index.length; i += 6) {
    let x = 0, y = 0, z = 0; const n = Math.min(6, index.length - i); for (let k = 0; k < n; k++) { const v = index[i + k] * 3; x += pos[v] / n; y += pos[v + 1] / n; z += pos[v + 2] / n; }
    if (noise(x * 1.15 + y * 0.83, z * 1.15 - y * 0.71, 103) > share + (x < 0 ? 0.07 : -0.03)) for (let k = 0; k < n; k++) keep.push(index[i + k]);
  }
  return { ...leaf, index: new index.constructor(keep), tris: keep.length / 3 };
}
const birchOf = (p) => { const o = bentOf(p, tall.birch, 0.26, 0.08, 0.10); return { ...o, leaf: airy(o.leaf, 0.46) }; };
const bentOf = (p, H, lean, low, wide) => ({ ...p, leaf: bend(p.leaf, H, lean, low, wide), solid: bend(p.solid, H, lean, low, wide) }), topOf = (p) => { let h = 1; for (const o of [p.leaf, p.solid]) if (o) for (let i = 1; i < o.pos.length; i += 3) h = Math.max(h, o.pos[i]); return h; };
let tall = null;
export function growKinds(parts, forest) {
  tall = { pine: topOf(parts.pine_0), birch: topOf(parts.birch_0), dead: 12 };
  for (const [l, look] of [['_0', FULL], ['_1', { ...HALF, leaves: 1, size: 1 }]]) { parts[`dead${l}`] = bentOf(dress(dead(), look, { tone: 1.3 }), 12, 0.20, 0.12); parts[`pineB${l}`] = bentOf(parts[`pine${l}`], tall.pine, 0.24, 0.22); parts[`birchB${l}`] = birchOf(parts[`birch${l}`]); }
  forest.dead ??= forest.fir_c.map((f) => ({ ...f, size: [f.size[0] * 0.7, f.size[1] * 0.75], off: f.off * 0.7 }));
  forest.pineB ??= forest.pine.map((f) => ({ ...f, size: [f.size[0] * 1.05, f.size[1] * 0.80] })); forest.birchB ??= forest.birch.map((f) => ({ ...f, size: [f.size[0] * 0.82, f.size[1] * 0.92] }));
}
export const growFine = (more) => { more.dead_u = bentOf(dress(dead(), FINE, { tone: 1.3 }), 12, 0.20, 0.12); more.pineB_u = bentOf(more.pine_u, tall.pine, 0.24, 0.22); more.birchB_u = birchOf(more.birch_u); };
export const things = scattered;
const reaches = new Map();
const camp = (z) => z > 392 && z < 512;
/** Around the camp and in the court eleven people, four tents, the gates and a fight are in the picture at once: there the country turns coarse sooner. */
export const reach = (R, { x, z } = { x: 0, z: 0 }) => {
  if (!reaches.has(R)) reaches.set(R, [{ ...R, mid: R.mid * 0.95, shade: R.shade * 0.9, grass: R.grass * 0.92 }, { ...R, near: R.near * 0.3, mid: R.mid * 0.45, shade: R.shade * 0.42, grass: R.grass * 0.56, cover: R.cover * 0.60, rock: 0, litter: 0 }, { ...R, near: R.near * 0.45, mid: R.mid * 0.55, shade: R.shade * 0.50, grass: R.grass * 0.62, cover: R.cover * 0.66, rock: 0, litter: 0 }]);
  return reaches.get(R)[!camp(z) ? 0 : z < 466 ? 1 : 2];
};

/** Trees that block the way stand where the level has them; of its thickets beyond the rim only a few remain, the heath is open. */
export function plantWood(level, houses, land) {
  const rnd = makeRandom(411), T = level.terrain, H = (x, z) => T.heightAt(x, z), out = [], [sx, sz] = level.size;
  const put = (x, z, k, s) => out.push(item(x, H(x, z) - 0.10, z, BENT.has(k) ? WIND_YAW + (rnd() - 0.5) * 0.7 : rnd() * TAU, s, 0.86 + rnd() * 0.28, { k, e: T.edgeAt(x, z) })), near = (x, z, r) => out.some((t) => Math.abs(t.x - x) < r && Math.abs(t.z - z) < r);
  for (const c of level.props.colliders) {
    if (c.h !== 6 || c.r === undefined) continue;
    const kind = land.species(c.x, c.z), v = 0.92 + rnd() * 0.16, r = rnd(), far = T.edgeAt(c.x, c.z) > 1.2;
    if (far && (r < 0.55 || land.open(c.x, c.z) > 0.3)) continue;                                  // nobody gets there: the view is worth more
    if (kind === 'birch') put(c.x, c.z, r < 0.8 ? BIRCH_B : BIRCH, Math.min(1, 0.80 * c.r / 0.24) * v); else if (kind === 'dead') put(c.x, c.z, DEAD, Math.min(0.85, 0.66 * c.r / 0.42) * v); else put(c.x, c.z, r > 0.93 ? DEAD : PINE_B, Math.min(1.15, 0.72 * c.r / 0.36) * v * (land.open(c.x, c.z) > 0.3 ? 0.55 : 1));
  }
  const step = 5.2;
  for (let j = 1; j * step < sz; j++) for (let i = 1; i * step < sx; i++) {
    const x = (i + (rnd() - 0.5) * 0.9) * step, z = (j + (rnd() - 0.5) * 0.9) * step, e = T.edgeAt(x, z), r = rnd(), q = rnd(), free = rnd();
    if (e < 3 || e > 58 || x < 1 || z < 1 || x > sx - 1 || z > sz - 1 || houses.some((o) => Math.hypot(x - o.x, z - o.z) < Math.max(o.w, o.d) * 0.6 + 4)) continue;
    const dens = (0.012 + 0.30 * smooth(0.60, 0.76, noise(x / 27, z / 27, 96))) * (1 - 0.85 * smooth(530, 560, z));
    if (r > dens || land.open(x, z) > free || near(x, z, 3.2)) continue;
    const k = noise(x / 31, z / 31, 97) > 0.52 ? (q < 0.78 ? PINE_B : DEAD) : q < 0.72 ? BIRCH_B : q < 0.88 ? PINE_B : DEAD; put(x, z, k, k === DEAD ? 0.40 + q * 0.35 : 0.50 + rnd() * 0.38);
  }
  return out;
}

// ───────────────────────────────────────────── plants and air ─────────────────────────────────────────────

/** @param c see createForest in worldForest.js */
export function createForest(c) {
  const { level, group, own, parts, clear, land } = c, T = level.terrain, H = (x, z) => T.heightAt(x, z), mat = fenMaterial(own, 0.25), crowds = [], woods = [];
  const K = (part, cap, name) => { const o = plantCrowd(own, group, part, mat, cap, name); crowds.push(o); return o; }, wood = (part, cap, name) => { const o = plantCrowd(own, group, part, c.solidI(), cap, name); crowds.push(o); woods.push(o); return o; };
  group.userData.crowd = 22;                                   // reach.js: people and things farther off throw no shadow on high
  const kinds = {
    bent: { near: K(tuft(7, 0.80, 0.62, 4, { rows: 2, out: 0.20, wind: 1.0, tint: [0.95, 0.98, 0.95] }), 520, 'bent'), far: K(tuft(7, 0.95, 0.62, 1, { rows: 1, out: 0, wind: 0.9, tint: [0.90, 0.94, 0.92], foot: 0.8 }), 2200, 'bentFar'), reach: 0.8, turn: 12, rare: true },
    gorse: { near: K(tuft(5, 1.55, 1.25, 5, { rows: 3, out: 0.10, wind: 0.22, tint: [1.65, 1.6, 1.4], foot: 0.6 }), 90, 'gorse'), far: K(tuft(5, 1.7, 1.25, 2, { rows: 1, out: 0, wind: 0.2, tint: [1.65, 1.6, 1.4], foot: 0.7 }), 420, 'gorseFar'), reach: 2.2, turn: 18 },
    juniper: { near: K(tuft(6, 1.25, 1.75, 5, { rows: 3, out: 0.08, wind: 0.25, tint: [1.9, 1.95, 1.7], foot: 0.6 }), 60, 'juniper'), far: K(tuft(6, 1.4, 1.75, 2, { rows: 1, out: 0, wind: 0.2, tint: [1.9, 1.95, 1.7], foot: 0.7 }), 300, 'juniperFar'), reach: 2.2, turn: 18, rare: true },
  };
  const plants = new Field({ level, kinds, size: 12, seed: 404, sow(x0, z0, size, rnd, put) {
    const free = clear.near(x0 + size / 2, z0 + size / 2, size);
    for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) {
      const x = x0 + i + rnd(), z = z0 + j + rnd(), r = rnd(), q = rnd(), s = rnd(), e = T.edgeAt(x, z), p = T.pathDistance(x, z); if (e > 26 || p < 2.2 || free(x, z) < 0.5) continue;
      let quiet = 1; for (const [ax, az, R] of ARENA) quiet = Math.min(quiet, smooth(R * 0.70, R, Math.hypot(x - ax, z - az)));
      const y = H(x, z) - 0.05, one = (name, k) => put(name, item(x, y, z, rnd() * TAU, k, 0.82 + 0.34 * rnd(), { far: s })), shrubs = smooth(0.56, 0.72, noise(x / 10, z / 10, 98)) * quiet * smooth(3.4, 6, p) * (1 - land.open(x, z)) * (1 - 0.8 * smooth(545, 570, z));
      if (r < 0.075 * shrubs && free(x, z) > 1) one(noise(x / 24, z / 24, 99) > 0.47 ? 'gorse' : 'juniper', 0.42 + 0.60 * q);
      else if (r > 1 - (0.05 + 0.40 * smooth(0.48, 0.70, noise(x / 7, z / 7, 100))) * (0.35 + 0.65 * quiet)) one('bent', 0.62 + 0.55 * q);
    }
  } });
  const heap = [[(c.found.log ?? []).map((o) => item(o.x, H(o.x, o.z) - 0.10, o.z, o.yaw, 1.05 * o.s, 0.95)), wood(parts.trunk.solid, 16, 'logs')], [(c.found.stump ?? []).map((o) => item(o.x, H(o.x, o.z) - 0.05, o.z, o.yaw, 0.95 * o.s, 0.95)), wood(parts.stump.solid, 24, 'stumps')]];
  const air = createAir({ H, own, group, veil: [24, 4.5, 16, 80], veils: 14, wind: [5.2, -3.1], leaves: true, on: (kind, much, mist) => ({ veil: Math.max(0, mist - 0.35) * 0.55, rain: kind === 'rain' ? Math.min(1, 0.25 + 0.65 * much) : 0, leaves: kind === 'leaves' ? 0.4 + 0.6 * much : 0 }) });
  return {
    crowds, loadFine() {}, setSolid(m) { for (const w of woods) w.mesh.material = m; },
    arrange(camera, R, seen, fine, patience) {
      const cx = camera.position.x, cz = camera.position.z;
      if (!camp(cz) || fine) for (const [list, o] of heap) for (const p of list) { const d = Math.hypot(p.x - cx, p.z - cz); if (d < R.mid && seen(p.x, p.y, p.z, 3)) o.push(p, 1); }
      return plants.arrange(camera, R.cover, seen, patience, camp(cz) && !fine);
    },
    update(dt, camera, fog, mist) { air.update(dt, camera, fog, mist); },
  };
}
