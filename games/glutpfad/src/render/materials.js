// Procedural textures and shared materials. Everything is generated on canvases at first use:
// getMaterial(name) → cached MeshStandardMaterial, groundTextures(biome) → tileable terrain texture set.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp01, lerp, smoothstep, TAU } from '../core/util.js';

// ---------------------------------------------------------------------------------------------
// Tileable noise (all frequencies are integers, so every pattern wraps seamlessly at u,v = 0/1)
// ---------------------------------------------------------------------------------------------

function hash2(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const wrap = (i, period) => ((i % period) + period) % period;

/** Periodic value noise in [0,1]; x/y in lattice units, px/py integer periods. */
function pnoise(x, y, px, py, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const xa = wrap(x0, px), xb = (xa + 1) % px, ya = wrap(y0, py), yb = (ya + 1) % py;
  const a = hash2(xa, ya, seed), b = hash2(xb, ya, seed), c = hash2(xa, yb, seed), d = hash2(xb, yb, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

/** Periodic fractal noise in [0,1] over u,v ∈ [0,1); fu/fv are the base lattice frequencies. */
function fbm(u, v, fu, fv, octaves, seed, gain = 0.5) {
  let amp = 0.5, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * pnoise(u * fu, v * fv, fu, fv, seed + i * 17);
    norm += amp; amp *= gain; fu *= 2; fv *= 2;
  }
  return sum / norm;
}

const W = { f1: 0, f2: 0, id: 0 };
/** Periodic cellular noise: writes nearest (f1), second nearest (f2) distance and the cell id into W. */
function worley(u, v, freq, seed) {
  const x = u * freq, y = v * freq;
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j;
      const wx = wrap(cx, freq), wy = wrap(cy, freq);
      const dx = cx + hash2(wx, wy, seed) - x, dy = cy + hash2(wx, wy, seed + 53) - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; id = hash2(wx, wy, seed + 101); } else if (d < f2) f2 = d;
    }
  }
  W.f1 = f1; W.f2 = f2; W.id = id;
}

/** Stretches the narrow value range of fbm to roughly 0..1. */
const spread = (x) => clamp01((x - 0.5) * 2.3 + 0.5);
const ridge = (x) => 1 - Math.abs(x * 2 - 1);
const rgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

function mixInto(o, a, b, t) {
  o.r = a[0] + (b[0] - a[0]) * t; o.g = a[1] + (b[1] - a[1]) * t; o.b = a[2] + (b[2] - a[2]) * t;
}
/** Three-stop colour ramp dark → mid → light. */
function ramp3(o, d, m, l, t) {
  if (t < 0.5) mixInto(o, d, m, t * 2); else mixInto(o, m, l, (t - 0.5) * 2);
}
function tintToward(o, c, t) {
  o.r += (c[0] - o.r) * t; o.g += (c[1] - o.g) * t; o.b += (c[2] - o.b) * t;
}
function scale(o, k) { o.r *= k; o.g *= k; o.b *= k; }

// ---------------------------------------------------------------------------------------------
// Pattern generators. Each returns fn(u, v, o) that writes sRGB colour o.r/g/b and height o.h (0..1).
// ---------------------------------------------------------------------------------------------

/** Mottled earth / litter. `streak` adds needle- or fibre-like strokes. */
function soil({ dark, mid, light, freq = 6, grain = 0.35, streak = 0, seed = 1 }) {
  const D = rgb(dark), M = rgb(mid), L = rgb(light);
  return (u, v, o) => {
    const big = spread(fbm(u, v, freq, freq, 4, seed));
    const g = fbm(u, v, 64, 64, 2, seed + 5);
    let h = big * (1 - grain) + g * grain;
    if (streak) {
      const s1 = ridge(fbm(u + big * 0.05, v, 96, 8, 1, seed + 9));
      const s2 = ridge(fbm(u, v + big * 0.05, 8, 96, 1, seed + 11));
      const s3 = ridge(fbm(u + v, v, 80, 10, 1, seed + 13));
      h += (Math.max(s1, s2, s3) - 0.72) * streak;
    }
    h = clamp01(h);
    ramp3(o, D, M, L, h);
    o.h = h;
  };
}

/** Grass seen from above: soft clumps with short blade strokes in three sheared directions, optional dry patches. */
function grass({ dark, mid, light, dry = null, dryAmount = 0.5, seed = 1 }) {
  const D = rgb(dark), M = rgb(mid), L = rgb(light), Y = dry === null ? null : rgb(dry);
  return (u, v, o) => {
    const clump = spread(fbm(u, v, 6, 6, 4, seed));
    const wx = (fbm(u, v, 12, 12, 2, seed + 3) - 0.5) * 0.09, wy = (fbm(u, v, 12, 12, 2, seed + 4) - 0.5) * 0.09;
    const b1 = fbm(u + wx, v + wy, 72, 26, 2, seed + 7);
    const b2 = fbm(u + v + wx, v - wy, 60, 30, 2, seed + 8);
    const b3 = fbm(u - v - wy, v + wx, 60, 30, 2, seed + 9);
    const blades = spread((b1 + b2 + b3) / 3 + (Math.max(b1, b2, b3) - 0.6) * 0.5);
    const h = clamp01(clump * 0.5 + blades * 0.5);
    ramp3(o, D, M, L, h);
    if (Y) tintToward(o, Y, smoothstep(0.5, 0.7, fbm(u, v, 3, 3, 3, seed + 21)) * dryAmount * (0.5 + blades * 0.5));
    o.h = h;
  };
}

/** Cracked rock. `strata` (integer) adds horizontal sediment bands for cliffs. */
function rock({ dark, mid, light, freq = 4, strata = 0, cracks = 0.4, seed = 1 }) {
  const D = rgb(dark), M = rgb(mid), L = rgb(light);
  const cells = Math.max(2, Math.round(freq * 1.5));
  return (u, v, o) => {
    const w = fbm(u, v, freq, freq, 3, seed), w2 = fbm(u, v, freq * 2, freq * 2, 2, seed + 7);
    const base = spread(fbm(u + w * 0.12, v + w * 0.12, freq * 2, freq * 2, 4, seed + 2));
    worley(u + w * 0.22, v + w2 * 0.22, cells, seed + 4);          // strongly warped cells: fractures, not tiles
    const edge = W.f2 - W.f1;
    const crack = (1 - smoothstep(0, 0.05, edge)) * smoothstep(0.35, 0.6, w2 + base * 0.3);   // broken, intermittent cracks
    const facet = (W.id - 0.5) * 0.16;
    let h = base * 0.8 + smoothstep(0, 0.4, edge) * 0.2;
    if (strata) h = h * 0.68 + (0.5 + 0.5 * Math.sin((v * strata + w * 1.6) * TAU)) * 0.32;
    h = clamp01(h - crack * cracks * 0.55);
    ramp3(o, D, M, L, clamp01(h + facet));
    o.h = h;
  };
}

/** Rounded stones set in mortar / earth. */
function cobble({ stone, stoneB, mortar, freq = 6, round = 0.24, seed = 1 }) {
  const S = rgb(stone), SB = rgb(stoneB), MO = rgb(mortar);
  return (u, v, o) => {
    const w = fbm(u, v, 6, 6, 2, seed + 2) * 0.03;
    worley(u + w, v + w, freq, seed);
    const edge = W.f2 - W.f1, tone = W.id;
    const body = smoothstep(0.03, round, edge);
    const n = fbm(u, v, 40, 40, 2, seed + 4);
    mixInto(o, S, SB, tone);
    scale(o, 0.78 + n * 0.44);
    tintToward(o, MO, 1 - body);
    o.h = Math.pow(body, 0.6) * (0.72 + n * 0.28);
  };
}

/** Rectangular tiles or bricks (`offset` shifts every second row; use an even `ny` with an offset). */
function tiles({ stone, stoneB, gap, nx = 4, ny = 4, offset = 0, bevel = 0.07, wear = 0.5, seed = 1 }) {
  const S = rgb(stone), SB = rgb(stoneB), GA = rgb(gap);
  const aspect = ny / nx;
  return (u, v, o) => {
    const row = Math.floor(v * ny), fv = v * ny - row;
    const uu = u * nx + (row % 2) * offset, col = Math.floor(uu), fu = uu - col;
    const tone = hash2(wrap(col, nx), row, seed);
    const n = fbm(u, v, 24, 24, 3, seed + 3);
    const e = Math.min(Math.min(fu, 1 - fu) / aspect, Math.min(fv, 1 - fv)) - (n - 0.4) * wear * 0.09;
    const body = smoothstep(bevel * 0.25, bevel, e);
    const stain = spread(fbm(u, v, 3, 3, 3, seed + 6));
    mixInto(o, S, SB, tone);
    scale(o, (0.8 + n * 0.4) * (0.85 + stain * 0.2));
    tintToward(o, GA, 1 - body);
    o.h = body * (0.7 + n * 0.22 + tone * 0.08);
  };
}

/** Parallel boards with wood grain running along v. */
function planks({ dark, mid, light, n = 5, seed = 1 }) {
  const D = rgb(dark), M = rgb(mid), L = rgb(light);
  return (u, v, o) => {
    const col = Math.floor(u * n), fu = u * n - col;
    const id = hash2(col, 7, seed);
    const warp = fbm(u, v + id, 4, 3, 2, seed + 2) * 0.05;
    const grain = ridge(fbm(u + warp, v + id * 0.37, 56, 3, 3, seed + 3));
    const body = smoothstep(0.012, 0.06, Math.min(fu, 1 - fu));
    const h = clamp01(grain * 0.7 + id * 0.3);
    ramp3(o, D, M, L, clamp01(h * 0.8 + id * 0.25 - 0.05));
    scale(o, 0.35 + body * 0.65);
    o.h = body * (0.55 + grain * 0.45);
  };
}

/** Layered straw. */
function thatch({ dark, mid, light, rows = 4, seed = 1 }) {
  const D = rgb(dark), M = rgb(mid), L = rgb(light);
  return (u, v, o) => {
    const fr = (v * rows) % 1;
    const strand = ridge(fbm(u, v, 110, 4, 2, seed));
    const strand2 = ridge(fbm(u + v, v, 90, 5, 1, seed + 4));
    const s = Math.max(strand, strand2 * 0.9);
    const shade = 0.45 + 0.55 * smoothstep(0, 0.35, fr);
    const h = clamp01(s * 0.75 + fr * 0.25);
    ramp3(o, D, M, L, h);
    scale(o, shade);
    o.h = h * shade;
  };
}

/** Wind-packed snow with soft drifts and a few ice glints. */
function snow({ white, shade, seed = 1 }) {
  const WH = rgb(white), SH = rgb(shade);
  return (u, v, o) => {
    const drift = spread(fbm(u, v, 4, 4, 4, seed));
    const g = fbm(u, v, 90, 90, 1, seed + 3);
    const h = drift * 0.86 + g * 0.14;
    mixInto(o, SH, WH, smoothstep(0.12, 0.8, h));
    if (g > 0.84) scale(o, 1.06);
    o.h = h;
  };
}

/** Ice sheet with fracture lines. */
function ice({ base, deep, crack, freq = 5, seed = 1 }) {
  const B = rgb(base), DP = rgb(deep), CR = rgb(crack);
  return (u, v, o) => {
    const w = fbm(u, v, 3, 3, 3, seed);
    worley(u + w * 0.1, v + w * 0.1, freq, seed + 1);
    const c1 = 1 - smoothstep(0, 0.04, W.f2 - W.f1);
    worley(u - w * 0.05, v + w * 0.05, freq * 3, seed + 2);
    const c2 = (1 - smoothstep(0, 0.06, W.f2 - W.f1)) * 0.45;
    const c = Math.max(c1, c2);
    const depth = spread(fbm(u, v, 6, 6, 3, seed + 5));
    mixInto(o, DP, B, depth);
    tintToward(o, CR, c * 0.85);
    o.h = clamp01(0.62 + depth * 0.12 - c * 0.5);
  };
}

/** Overlay `fb` on `fa` in noise-shaped patches; `settle` pulls the overlay into low (<0) or high (>0) spots of `fa`. */
function blend(fa, fb, { freq = 4, lo = 0.46, hi = 0.58, settle = 0, seed = 1 }) {
  const pa = { r: 0, g: 0, b: 0, h: 0 }, pb = { r: 0, g: 0, b: 0, h: 0 };
  return (u, v, o) => {
    fa(u, v, pa); fb(u, v, pb);
    const m = fbm(u, v, freq, freq, 4, seed) + (pa.h - 0.5) * settle;
    const t = smoothstep(lo, hi, m);
    o.r = lerp(pa.r, pb.r, t); o.g = lerp(pa.g, pb.g, t); o.b = lerp(pa.b, pb.b, t); o.h = lerp(pa.h, pb.h, t);
  };
}

/** Snow that has settled on the ledges of a rock face: broken horizontal bands instead of spots. */
function ledges(fa, fb, { strata = 4, cover = 0.5, seed = 1 }) {
  const pa = { r: 0, g: 0, b: 0, h: 0 }, pb = { r: 0, g: 0, b: 0, h: 0 };
  return (u, v, o) => {
    fa(u, v, pa); fb(u, v, pb);
    const band = 0.5 + 0.5 * Math.sin((v * strata + fbm(u, v, 2, 2, 3, seed) * 1.2) * TAU);
    const patch = fbm(u, v, 4, 9, 4, seed + 5), keep = smoothstep(0.36, 0.6, fbm(u, v, 3, 3, 2, seed + 9));   // ledges break off and end
    const t = smoothstep(0.5, 0.74, (band * 0.3 + patch * 0.8) * (0.62 + 0.42 * keep) + (cover - 0.5) * 0.5) * 0.8;
    o.r = lerp(pa.r, pb.r, t); o.g = lerp(pa.g, pb.g, t); o.b = lerp(pa.b, pb.b, t); o.h = lerp(pa.h, pb.h, t);
  };
}

// ---------------------------------------------------------------------------------------------
// Baking: pattern → canvas textures (albedo + optional normal map from the height field)
// ---------------------------------------------------------------------------------------------

function canvasFrom(size, pixels) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.putImageData(new ImageData(pixels, size, size), 0, 0);
  return canvas;
}

// Anisotropic filtering sharpens the ground at grazing angles, but it multiplies the cost of every texture lookup
// and the ground fills most of the screen: 4 → 1 took a third off the whole frame in the software-GL measurement.
const ANISOTROPY = { low: 1, medium: 2, high: 4 };
const bakedTextures = new Set();
let offQuality = null;

function anisotropyFor(tier) {
  const max = G.renderer?.three?.capabilities.getMaxAnisotropy() ?? 4;
  return Math.max(1, Math.min(ANISOTROPY[tier] ?? ANISOTROPY.medium, max));
}

/** Follow quality changes (subscribed with the first baked texture, so importing this module has no side effects). */
function watchQuality() {
  if (offQuality || !G.events) return;
  offQuality = G.events.on('quality:changed', ({ tier } = {}) => {
    const level = anisotropyFor(tier);
    for (const tex of bakedTextures) {
      if (tex.anisotropy === level) continue;
      tex.anisotropy = level;
      tex.needsUpdate = true;
    }
  });
}

function finishTexture(canvas, srgb) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropyFor(G.renderer?.quality);
  bakedTextures.add(tex);
  tex.addEventListener('dispose', () => bakedTextures.delete(tex));
  watchQuality();
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Tangent-space normal map (Sobel, wrapping) from a height field. */
function normalFromHeight(height, size, strength) {
  const out = new Uint8ClampedArray(size * size * 4);
  const at = (x, y) => height[wrap(y, size) * size + wrap(x, size)];
  const k = strength * size / 64;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      const nx = -dx * k * 0.25, ny = dy * k * 0.25;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const i = (y * size + x) * 4;
      out[i] = (nx * inv * 0.5 + 0.5) * 255; out[i + 1] = (ny * inv * 0.5 + 0.5) * 255; out[i + 2] = (inv * 0.5 + 0.5) * 255; out[i + 3] = 255;
    }
  }
  return out;
}

/**
 * Evaluate a pattern into textures.
 * @returns {{map: THREE.Texture, normalMap: THREE.Texture|null, average: THREE.Color}}
 */
function bake(size, fn, opts) { return finish(bakeRows(size, fn, opts)); }

/** Run a baking generator to its end at once. */
function finish(rows) {
  for (;;) { const r = rows.next(); if (r.done) return r.value; }
}

/** bake() as a generator that pauses after every few rows, so that loading can share the thread. */
function* bakeRows(size, fn, { normal = 0 } = {}) {
  const n = size * size;
  const pixels = new Uint8ClampedArray(n * 4);
  const height = normal > 0 ? new Float32Array(n) : null;
  const px = { r: 0, g: 0, b: 0, h: 0.5 };
  let ar = 0, ag = 0, ab = 0;
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      fn((x + 0.5) / size, v, px);
      const i = y * size + x;
      pixels[i * 4] = px.r * 255; pixels[i * 4 + 1] = px.g * 255; pixels[i * 4 + 2] = px.b * 255; pixels[i * 4 + 3] = 255;
      if (height) height[i] = px.h;
      ar += px.r ** 2.2; ag += px.g ** 2.2; ab += px.b ** 2.2;
    }
    if ((y & 7) === 7) yield;
  }
  const average = new THREE.Color(clamp01(ar / n), clamp01(ag / n), clamp01(ab / n));     // linear mean, as the shader sees it
  return {
    map: finishTexture(canvasFrom(size, pixels), true),
    normalMap: height ? finishTexture(canvasFrom(size, normalFromHeight(height, size, normal)), false) : null,
    average,
  };
}

/** Normal map only (for terrain detail). */
function* bakeNormalRows(size, fn, strength) {
  const height = new Float32Array(size * size);
  const px = { r: 0, g: 0, b: 0, h: 0.5 };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) { fn((x + 0.5) / size, (y + 0.5) / size, px); height[y * size + x] = px.h; }
    if ((y & 7) === 7) yield;
  }
  return finishTexture(canvasFrom(size, normalFromHeight(height, size, strength)), false);
}

let noiseTex = null;
/**
 * Shared tileable 128px noise texture (R: low-frequency fbm, G: finer fbm, B: cellular, A: 1) for shaders
 * (clouds, mist, smoke). Linear data, repeat wrapping, mipmapped.
 * @returns {THREE.DataTexture}
 */
export function getNoiseTexture() {
  if (noiseTex) return noiseTex;
  const size = 128, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = (y + 0.5) / size, i = (y * size + x) * 4;
      worley(u, v, 8, 17);
      data[i] = spread(fbm(u, v, 4, 4, 5, 11)) * 255;
      data[i + 1] = spread(fbm(u, v, 9, 9, 4, 13)) * 255;
      data[i + 2] = clamp01(W.f1) * 255;
      data[i + 3] = 255;
    }
  }
  noiseTex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.magFilter = THREE.LinearFilter;
  noiseTex.generateMipmaps = true;
  noiseTex.needsUpdate = true;
  return noiseTex;
}

// ---------------------------------------------------------------------------------------------
// Shared materials
// ---------------------------------------------------------------------------------------------

/** Near-white pattern for tintable materials: luminance `lo..1` from pattern height, mild warm/cool drift. */
function neutral(pattern, lo = 0.7, drift = 0.06, seed = 3) {
  return (u, v, o) => {
    pattern(u, v, o);
    const l = lo + (1 - lo) * o.h;
    const d = (fbm(u, v, 5, 5, 2, seed) - 0.5) * 2 * drift;
    o.r = clamp01(l * (1 + d)); o.g = clamp01(l); o.b = clamp01(l * (1 - d));
  };
}
const heightOnly = (hfn) => (u, v, o) => { o.h = clamp01(hfn(u, v)); };

/** Overlapping pointed leaves, one per lattice cell, stacked in random order; gaps stay dark. */
const leafPattern = heightOnly((u, v) => {
  const N = 9, x = u * N, y = v * N, xi = Math.floor(x), yi = Math.floor(y);
  let order = -1, h = 0.04;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j, wx = wrap(cx, N), wy = wrap(cy, N), rank = hash2(wx, wy, 35);
      if (rank < order) continue;
      const a = hash2(wx, wy, 33) * TAU, dx = x - cx - 0.2 - 0.6 * hash2(wx, wy, 31), dy = y - cy - 0.2 - 0.6 * hash2(wx, wy, 32);
      const along = (dx * Math.cos(a) + dy * Math.sin(a)) / 0.95, across = Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) / 0.42;
      const width = 1 - along * along;
      if (width <= 0 || across > width) continue;
      order = rank;
      h = (0.42 + 0.5 * rank) * (0.72 + 0.28 * along) * (0.7 + 0.3 * smoothstep(0, 0.12, across)) + 0.1 * (1 - across / width);
    }
  }
  return h;
});
const needlePattern = heightOnly((u, v) => {
  const a = ridge(fbm(u + v, v, 90, 8, 2, 41)), b = ridge(fbm(u - v, v, 90, 8, 2, 43));
  return Math.max(a, b) * 0.8 + spread(fbm(u, v, 6, 6, 3, 45)) * 0.2;
});
const weavePattern = heightOnly((u, v) => {
  const a = Math.abs(Math.sin(u * 48 * Math.PI)), b = Math.abs(Math.sin(v * 48 * Math.PI));
  const over = (Math.floor(u * 48) + Math.floor(v * 48)) % 2 === 0;
  return (over ? a : b) * 0.6 + 0.25 + fbm(u, v, 8, 8, 3, 51) * 0.3;
});
const leatherPattern = heightOnly((u, v) => {
  worley(u, v, 26, 61);
  return smoothstep(0, 0.22, W.f2 - W.f1) * 0.6 + spread(fbm(u, v, 5, 5, 3, 63)) * 0.4;
});
const skinPattern = heightOnly((u, v) => 0.55 + spread(fbm(u, v, 6, 6, 3, 71)) * 0.3 + fbm(u, v, 48, 48, 1, 73) * 0.15);
const brushedPattern = heightOnly((u, v) => {
  const streaks = fbm(u, v, 3, 120, 2, 81);
  const scratch = ridge(fbm(u + v, v, 6, 70, 1, 83)) > 0.97 ? 0.25 : 0;
  return clamp01(spread(streaks) * 0.75 + fbm(u, v, 4, 4, 3, 85) * 0.25 + scratch);
});
const mossPattern = heightOnly((u, v) => spread(fbm(u, v, 7, 7, 4, 91)) * 0.6 + fbm(u, v, 70, 70, 2, 93) * 0.4);
const facetPattern = heightOnly((u, v) => { worley(u, v, 5, 97); return 0.35 + W.id * 0.5 + smoothstep(0, 0.1, W.f2 - W.f1) * 0.15; });
const ripplePattern = heightOnly((u, v) => {
  const w = fbm(u, v, 4, 4, 2, 111) * 0.25;
  return 0.5 + 0.25 * Math.sin((u * 6 + w * 4) * TAU) * Math.sin((v * 5 + w * 3) * TAU) + (fbm(u, v, 16, 16, 2, 113) - 0.5) * 0.4;
});
/** Dark crust with glowing veins: colour is used as the emissive map. */
function emberPattern(u, v, o) {
  const w = fbm(u, v, 4, 4, 3, 121);
  worley(u + w * 0.12, v + w * 0.12, 7, 123);
  const vein = 1 - smoothstep(0, 0.16, W.f2 - W.f1);
  const heat = clamp01(vein * 1.1 + spread(fbm(u, v, 5, 5, 3, 125)) * 0.45 - 0.1);
  o.r = clamp01(0.1 + heat * 1.1); o.g = clamp01(0.02 + heat * heat * 0.62); o.b = clamp01(heat * heat * heat * 0.22);
  o.h = 1 - vein * 0.6;
}

/** name → { pattern, size, normal strength, material parameters } */
const MATERIAL_DEFS = {
  bark: {
    size: 256, normal: 2.2, params: { roughness: 0.96 },
    pattern: (u, v, o) => {
      const warp = fbm(u, v, 4, 4, 2, 201) * 0.1;
      const ridges = ridge(fbm(u + warp, v, 14, 2, 3, 203));
      const fine = fbm(u, v, 56, 10, 2, 205);
      const h = clamp01(ridges * 0.72 + fine * 0.28);
      ramp3(o, BARK[0], BARK[1], BARK[2], h);
      tintToward(o, BARK[3], smoothstep(0.56, 0.7, fbm(u, v, 3, 3, 3, 207)) * 0.35);
      o.h = h;
    },
  },
  leaf: { size: 256, pattern: neutral(leafPattern, 0.36, 0.1), params: { color: 0x3d5c30, roughness: 0.82, side: THREE.DoubleSide } },
  pine: { size: 256, pattern: neutral(needlePattern, 0.5, 0.07), params: { color: 0x27442e, roughness: 0.86, side: THREE.DoubleSide } },
  rock: { size: 256, normal: 1.3, pattern: rock({ dark: 0x514f4b, mid: 0x74726d, light: 0x94918a, cracks: 0.3, seed: 211 }), params: { roughness: 0.96 } },
  stone_wall: {
    size: 256, normal: 0.9, params: { roughness: 0.97 },
    pattern: tiles({ stone: 0x827e78, stoneB: 0x6c6965, gap: 0x46433f, nx: 4, ny: 8, offset: 0.5, bevel: 0.1, wear: 0.9, seed: 221 }),
  },
  wood: { size: 256, normal: 1.2, pattern: planks({ dark: 0x4a3826, mid: 0x755a40, light: 0x927454, seed: 231 }), params: { roughness: 0.86 } },
  thatch: { size: 256, normal: 1.8, pattern: thatch({ dark: 0x4a3c20, mid: 0x8a7444, light: 0xb09a62, seed: 241 }), params: { roughness: 0.97 } },
  metal: { size: 128, pattern: neutral(brushedPattern, 0.72, 0.03), params: { color: 0x9a9da3, roughness: 0.42, metalness: 0.6 } },
  dark_metal: { size: 128, pattern: neutral(brushedPattern, 0.6, 0.05, 9), params: { color: 0x3c3e45, roughness: 0.58, metalness: 0.55 } },
  cloth: { size: 128, pattern: neutral(weavePattern, 0.68, 0.04), params: { color: 0x5a4a44, roughness: 0.95, side: THREE.DoubleSide } },
  leather: { size: 128, pattern: neutral(leatherPattern, 0.62, 0.06), params: { color: 0x5c4028, roughness: 0.78 } },
  skin: { size: 128, pattern: neutral(skinPattern, 0.86, 0.05), params: { color: 0xc79a7a, roughness: 0.72 } },
  snow: { size: 256, pattern: snow({ white: 0xbec4cb, shade: 0x919dae, seed: 251 }), params: { roughness: 0.88 } },
  ice: {
    size: 256, normal: 1.2, pattern: ice({ base: 0xb5d6ea, deep: 0x6f9fc0, crack: 0xf2fbff, seed: 261 }),
    params: { roughness: 0.16, metalness: 0.1, emissive: 0x16303f, emissiveIntensity: 0.5 },
  },
  moss: { size: 256, pattern: neutral(mossPattern, 0.55, 0.1), params: { color: 0x4c5c34, roughness: 0.97 } },
  crystal: {
    size: 128, pattern: neutral(facetPattern, 0.6, 0.02),
    params: { color: 0x7fd0ff, roughness: 0.18, metalness: 0.1, emissive: 0x3aa0ff, emissiveIntensity: 2.2, flatShading: true },
  },
  ember: {
    size: 256, pattern: emberPattern, emissiveFromMap: true,
    params: { color: 0x241208, roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 3.2 },
  },
  water: {
    size: 256, normalOnly: 1.1, pattern: ripplePattern,
    params: { color: 0x1c333c, roughness: 0.3, metalness: 0.2, transparent: true, opacity: 0.84, depthWrite: false,
      normalScale: new THREE.Vector2(0.4, 0.4) },
  },
};
const BARK = [rgb(0x1f1711), rgb(0x4a3a2c), rgb(0x6d5a47), rgb(0x4d5540)];

const materials = new Map();
let warnedUnknown = false;

/** All material names understood by getMaterial(). */
export const MATERIAL_NAMES = Object.keys(MATERIAL_DEFS);

/**
 * Shared, cached MeshStandardMaterial for a named surface. Clone before changing colours.
 * @param {string} name one of MATERIAL_NAMES
 * @returns {THREE.MeshStandardMaterial}
 */
export function getMaterial(name) {
  let mat = materials.get(name);
  if (mat) return mat;
  const def = MATERIAL_DEFS[name];
  if (!def) {
    if (!warnedUnknown) { console.warn(`[materials] unknown material "${name}", using neutral grey`); warnedUnknown = true; }
    mat = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.9 });
  } else {
    mat = new THREE.MeshStandardMaterial(def.params);
    if (def.normalOnly) {
      mat.normalMap = finish(bakeNormalRows(def.size, def.pattern, def.normalOnly));
    } else {
      const tex = bake(def.size, def.pattern, { normal: def.normal ?? 0 });
      if (def.emissiveFromMap) mat.emissiveMap = tex.map; else mat.map = tex.map;
      if (tex.normalMap) mat.normalMap = tex.normalMap;
    }
  }
  mat.name = name;
  materials.set(name, mat);
  return mat;
}

// ---------------------------------------------------------------------------------------------
// Terrain texture sets per biome
// ---------------------------------------------------------------------------------------------

const moss = (seed) => soil({ dark: 0x1f2c16, mid: 0x3a4a24, light: 0x566a34, freq: 8, grain: 0.5, seed });
const gravel = (stone, stoneB, bed, seed, freq = 18) => cobble({ stone, stoneB, mortar: bed, freq, round: 0.3, seed });

/** biome → { base, path, cliff } pattern factories (built lazily so unused biomes cost nothing). */
const BIOME_DEFS = {
  meadow: () => ({
    base: grass({ dark: 0x2a3818, mid: 0x445626, light: 0x637336, dry: 0x84773e, dryAmount: 0.55, seed: 301 }),
    path: blend(soil({ dark: 0x362a1e, mid: 0x5a4634, light: 0x77624a, freq: 6, seed: 303 }),
      gravel(0x7a7062, 0x5a5248, 0x3e3226, 305), { freq: 6, lo: 0.52, hi: 0.6, seed: 307 }),
    cliff: rock({ dark: 0x2c2823, mid: 0x5a5347, light: 0x7d7566, strata: 5, seed: 309 }),
  }),
  forest: () => ({
    base: blend(soil({ dark: 0x1c140d, mid: 0x3a2a1c, light: 0x5a452c, freq: 6, grain: 0.3, streak: 0.9, seed: 311 }),
      moss(313), { freq: 4, lo: 0.5, hi: 0.6, seed: 315 }),
    path: soil({ dark: 0x1e1711, mid: 0x3c2f23, light: 0x57483a, freq: 7, grain: 0.45, seed: 317 }),
    cliff: blend(rock({ dark: 0x1f1f1c, mid: 0x44443c, light: 0x64645a, strata: 4, seed: 319 }), moss(321),
      { freq: 5, lo: 0.5, hi: 0.62, settle: 0.5, seed: 323 }),
  }),
  marsh: () => ({
    base: blend(soil({ dark: 0x14160e, mid: 0x2c2d1c, light: 0x45442a, freq: 5, grain: 0.3, seed: 331 }),
      grass({ dark: 0x23281a, mid: 0x4a4a2a, light: 0x77703c, seed: 333 }), { freq: 5, lo: 0.47, hi: 0.6, settle: 0.6, seed: 335 }),
    path: soil({ dark: 0x2a251a, mid: 0x4a4030, light: 0x665a44, freq: 6, grain: 0.4, streak: 0.5, seed: 337 }),
    cliff: rock({ dark: 0x15181a, mid: 0x30363a, light: 0x4d5558, strata: 6, cracks: 0.8, seed: 339 }),
  }),
  highland: () => ({
    base: blend(grass({ dark: 0x2c2a1c, mid: 0x55512f, light: 0x7a7444, seed: 341 }),
      soil({ dark: 0x2a1f28, mid: 0x4f3a4a, light: 0x77586c, freq: 9, grain: 0.55, seed: 343 }), { freq: 5, lo: 0.46, hi: 0.56, seed: 345 }),
    path: blend(soil({ dark: 0x4a433e, mid: 0x6b625b, light: 0x887e75, freq: 7, grain: 0.5, seed: 346 }),
      gravel(0x8a8178, 0x777069, 0x625a53, 347, 22), { freq: 6, lo: 0.5, hi: 0.62, seed: 348 }),
    cliff: rock({ dark: 0x35332f, mid: 0x65625c, light: 0x8d8980, freq: 3, strata: 3, seed: 349 }),
  }),
  mine: () => ({
    base: rock({ dark: 0x26221f, mid: 0x46413c, light: 0x686058, freq: 5, cracks: 0.7, seed: 351 }),
    path: gravel(0x7a7064, 0x5a5148, 0x38302a, 353, 22),
    cliff: rock({ dark: 0x26221f, mid: 0x4c4642, light: 0x766c64, freq: 3, strata: 4, cracks: 0.9, seed: 355 }),
  }),
  mountain: () => ({
    base: snow({ white: 0xaab3bd, shade: 0x7b899c, seed: 361 }),
    path: blend(snow({ white: 0x919ba6, shade: 0x677483, seed: 363 }),
      rock({ dark: 0x35373a, mid: 0x5f6468, light: 0x868c90, freq: 5, seed: 365 }), { freq: 6, lo: 0.5, hi: 0.58, seed: 367 }),
    cliff: ledges(rock({ dark: 0x23262a, mid: 0x4a4f55, light: 0x70777e, freq: 3, strata: 4, seed: 369 }),
      snow({ white: 0xa9b1bb, shade: 0x828e9d, seed: 371 }), { strata: 4, cover: 0.52, seed: 373 }),
  }),
  ruins: () => ({
    base: blend(soil({ dark: 0x33353a, mid: 0x5c5f66, light: 0x868991, freq: 6, grain: 0.45, seed: 381 }),
      grass({ dark: 0x2e322f, mid: 0x51564f, light: 0x777b72, seed: 383 }), { freq: 5, lo: 0.52, hi: 0.62, seed: 385 }),
    path: cobble({ stone: 0x807c76, stoneB: 0x625e5a, mortar: 0x3a3733, freq: 11, seed: 387 }),
    cliff: blend(rock({ dark: 0x2a2824, mid: 0x55514a, light: 0x7a746a, freq: 3, strata: 5, cracks: 0.7, seed: 391 }),
      soil({ dark: 0x33353a, mid: 0x55585d, light: 0x7a7d83, freq: 6, grain: 0.45, seed: 389 }), { freq: 4, lo: 0.5, hi: 0.66, settle: 0.5, seed: 393 }),
  }),
  grove: () => ({
    base: grass({ dark: 0x2c3d3a, mid: 0x556c64, light: 0x86a096, dry: 0xaab4c2, dryAmount: 0.4, seed: 401 }),
    path: blend(cobble({ stone: 0x949a9a, stoneB: 0x747c7c, mortar: 0x46544c, freq: 10, seed: 403 }), moss(405),
      { freq: 6, lo: 0.5, hi: 0.6, settle: -0.9, seed: 407 }),
    cliff: blend(rock({ dark: 0x3d4244, mid: 0x777e80, light: 0xa4aaa8, freq: 3, strata: 3, seed: 409 }), moss(411),
      { freq: 5, lo: 0.52, hi: 0.62, seed: 413 }),
  }),
  waste: () => ({
    base: blend(soil({ dark: 0x444a52, mid: 0x6e757e, light: 0x8e959e, freq: 6, grain: 0.4, seed: 421 }),
      snow({ white: 0xb0b8c2, shade: 0x828e9e, seed: 423 }), { freq: 9, lo: 0.44, hi: 0.62, settle: -0.4, seed: 425 }),
    path: ice({ base: 0x88a6b8, deep: 0x4a6d86, crack: 0xcfdfe8, freq: 4, seed: 427 }),
    cliff: ledges(rock({ dark: 0x1c2027, mid: 0x3a424c, light: 0x5d6773, freq: 3, strata: 5, cracks: 0.9, seed: 429 }),
      snow({ white: 0xa9b7c6, shade: 0x7489a0, seed: 431 }), { strata: 5, cover: 0.42, seed: 433 }),
  }),
  citadel: () => ({
    base: tiles({ stone: 0x45434c, stoneB: 0x35333c, gap: 0x1a191f, nx: 4, ny: 4, bevel: 0.05, wear: 0.5, seed: 441 }),
    path: tiles({ stone: 0x5e5b66, stoneB: 0x4c4954, gap: 0x26242c, nx: 4, ny: 8, offset: 0.5, bevel: 0.06, wear: 0.8, seed: 443 }),
    cliff: tiles({ stone: 0x4a4752, stoneB: 0x35333c, gap: 0x18171d, nx: 3, ny: 6, offset: 0.5, bevel: 0.07, wear: 0.9, seed: 445 }),
  }),
};

const groundCache = new Map();
const GROUND_CACHE_MAX = 2;

function disposeGroundSet(set) {
  set.base.dispose(); set.path.dispose(); set.cliff.dispose(); set.detailNormal.dispose();
}

/**
 * Tileable terrain textures for a biome (BIOMES in schema.js). Results are cached; at most two biomes stay in
 * memory (older sets are disposed — three.js re-uploads automatically should one still be in use).
 * @param {string} biome
 * @returns {{base: THREE.Texture, path: THREE.Texture, cliff: THREE.Texture, detailNormal: THREE.Texture,
 *            colors: {base: THREE.Color, path: THREE.Color, cliff: THREE.Color}}}
 */
export function groundTextures(biome) { return finish(groundRows(biome)); }

/**
 * groundTextures() in slices, for the loading step; the result waits in the cache.
 * @param {string} biome @param {(share:number)=>Promise<void>} pause awaited about every 40 ms with the share done (0…1)
 */
export async function prepareGround(biome, pause) {
  const rows = groundRows(biome);
  let at = performance.now();
  for (let r = rows.next(); !r.done; r = rows.next()) {
    if (performance.now() - at < 40) continue;
    await pause(r.value);
    at = performance.now();
  }
}

/** Yields the share of the work done so far; returns the set. */
function* groundRows(biome) {
  const key = BIOME_DEFS[biome] ? biome : 'meadow';
  let set = groundCache.get(key);
  if (set) { groundCache.delete(key); groundCache.set(key, set); return set; }   // refresh LRU order
  const def = BIOME_DEFS[key](), total = 512 * 512 + 3 * 256 * 256;
  let done = 0;
  function* part(rows, size) {
    for (;;) {
      const r = rows.next();
      if (r.done) return r.value;
      done += size * 8;
      yield done / total;
    }
  }
  const base = yield* part(bakeRows(512, def.base), 512);
  const path = yield* part(bakeRows(256, def.path), 256);
  const cliff = yield* part(bakeRows(256, def.cliff), 256);
  const detailNormal = yield* part(bakeNormalRows(256, def.base, 1.6), 256);
  set = {
    base: base.map, path: path.map, cliff: cliff.map, detailNormal,
    colors: { base: base.average, path: path.average, cliff: cliff.average },
  };
  groundCache.set(key, set);
  while (groundCache.size > GROUND_CACHE_MAX) {
    const oldest = groundCache.keys().next().value;
    disposeGroundSet(groundCache.get(oldest));
    groundCache.delete(oldest);
  }
  return set;
}

/** Free every cached texture and material (context teardown / tests). */
export function disposeMaterials() {
  for (const mat of materials.values()) {
    mat.map?.dispose(); mat.normalMap?.dispose(); mat.emissiveMap?.dispose(); mat.dispose();
  }
  materials.clear();
  for (const set of groundCache.values()) disposeGroundSet(set);
  groundCache.clear();
  noiseTex?.dispose();
  noiseTex = null;
}
