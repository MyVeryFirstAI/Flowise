// Shared math helpers, seeded RNG and value noise. Pure functions, no imports.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (a === b ? 0 : (v - a) / (b - a));
export const remap = (v, a, b, c, d) => lerp(c, d, clamp01(invLerp(a, b, v)));
export const smoothstep = (a, b, v) => { const t = clamp01(invLerp(a, b, v)); return t * t * (3 - 2 * t); };
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
/** Frame-rate independent exponential approach: damp(current, target, lambda, dt). */
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const angleDiff = (from, to) => wrapAngle(to - from);
export const dampAngle = (a, b, lambda, dt) => a + angleDiff(a, b) * (1 - Math.exp(-lambda * dt));
/** yaw (0 = +Z, positive toward +X) of the direction (dx, dz). */
export const yawOf = (dx, dz) => Math.atan2(dx, dz);
export const dist2D = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const distSq2D = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);

/** Distance from point p to segment a-b in 2D; optional out {t, x, z} receives the closest point. */
export function distToSegment(px, pz, ax, az, bx, bz, out) {
  const vx = bx - ax, vz = bz - az;
  const len2 = vx * vx + vz * vz;
  let t = len2 > 0 ? ((px - ax) * vx + (pz - az) * vz) / len2 : 0;
  t = clamp01(t);
  const cx = ax + vx * t, cz = az + vz * t;
  if (out) { out.t = t; out.x = cx; out.z = cz; }
  return Math.hypot(px - cx, pz - cz);
}

/** Seeded PRNG (mulberry32). Returns a function () => [0,1) with helpers. */
export function makeRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  const rng = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (a, b) => a + (b - a) * rng();
  rng.int = (a, b) => Math.floor(rng.range(a, b + 1));
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
  rng.chance = (p) => rng() < p;
  rng.sign = () => (rng() < 0.5 ? -1 : 1);
  return rng;
}

function hash2(ix, iz, seed) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** 2D value noise in [0,1], smooth interpolation. */
export function noise2(x, z, seed = 0) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}
/** Fractal noise in [0,1]. */
export function fbm2(x, z, seed = 0, octaves = 4, lacunarity = 2, gain = 0.5) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * freq, z * freq, seed + i * 17);
    norm += amp; amp *= gain; freq *= lacunarity;
  }
  return sum / norm;
}
/** Ridged noise in [0,1] (sharp crests), good for cliffs and mountains. */
export function ridged2(x, z, seed = 0, octaves = 4) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise2(x * freq, z * freq, seed + i * 31) * 2 - 1);
    sum += amp * n * n; norm += amp; amp *= 0.5; freq *= 2;
  }
  return sum / norm;
}
/** Resolve a text that may be a string or a {elf,dwarf,human,any} variant object; replaces {hero}. */
export function resolveText(text, classId, heroName) {
  let s = typeof text === 'string' ? text : (text?.[classId] ?? text?.any ?? '');
  return s.replaceAll('{hero}', heroName ?? '');
}
