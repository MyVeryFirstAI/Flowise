// Procedural terrain: heightfield generated from chapter data (path corridor, clearings, pools, biome shaping),
// derived fields (normals, corridor edge distance, walk blocking) and chunked, splat-shaded meshes.
import * as THREE from '../three.js';
import { clamp, clamp01, lerp, smoothstep, fbm2, noise2, ridged2 } from '../core/util.js';
import { getNoiseTexture, groundTextures } from '../render/materials.js';

/** Steepest slope an actor can walk on. */
export const MAX_SLOPE_DEG = 40;
/** Water deeper than this blocks movement. */
export const MAX_WADE_DEPTH = 0.9;

const MAX_GRID = 400;        // max cells per axis (cell size is raised for larger maps)
const BOUND_MARGIN = 10;     // metres from the level bounds where the terrain is forced into a wall
const CHUNK_CELLS = 32;
/** Metres beyond the walkable ground from which smooth terrain is drawn with larger triangles. */
const COARSE_FROM = 5;
/** Metres beyond the walkable ground up to which open country is drawn. */
const DRAWN_BEYOND = 110;
const SEG_STRIDE = 8;        // ax, az, vx, vz, invLen2, alt0, alt1, kind

const SNOW = 0xc3cfdd;
/**
 * Per-biome shaping and surface style.
 * relief: multiplier on terrain.relief · sheer: vertical rock or masonry walls · wallK: wall height multiplier
 * cliffs: share of the rim that is a rock face (the rest are overgrown hillsides) · crag: ridged detail
 * terrace: stepped hillsides 0..1 · drop: default share of the rim that falls away instead of rising
 * blocks: wall heights change in square bastions · rise: default altitude gain per metre of path
 * tint: secondary ground colour (moss/snow), tintMax its strength.
 */
const BIOME_STYLE = {
  meadow:   { relief: 1,    sheer: false, wallK: 0.95, cliffs: 0.25, crag: 0.5,  terrace: 0,    drop: 0,    rise: 0,    surface: 'grass', pathSurface: 'grass', pathHalf: 1.7, tint: 0x2f3f1a, tintMax: 0.55, snow: false },
  forest:   { relief: 1,    sheer: false, wallK: 1,    cliffs: 0.3,  crag: 0.6,  terrace: 0,    drop: 0,    rise: 0,    surface: 'grass', pathSurface: 'grass', pathHalf: 1.5, tint: 0x1f3018, tintMax: 0.7,  snow: false },
  marsh:    { relief: 0.3,  sheer: false, wallK: 0.6,  cliffs: 0.12, crag: 0.3,  terrace: 0,    drop: 0,    rise: 0,    surface: 'mud',   pathSurface: 'mud',   pathHalf: 1.6, tint: 0x232a16, tintMax: 0.7,  snow: false, marsh: true },
  highland: { relief: 1.1,  sheer: false, wallK: 1.15, cliffs: 0.55, crag: 0.8,  terrace: 0.75, drop: 0.12, rise: 0.04, surface: 'grass', pathSurface: 'stone', pathHalf: 1.6, tint: 0x463148, tintMax: 0.6,  snow: false },
  mine:     { relief: 0.25, sheer: true,  wallK: 1,    cliffs: 1,    crag: 0.8,  terrace: 0,    drop: 0,    rise: 0,    surface: 'stone', pathSurface: 'stone', pathHalf: 2.1, tint: 0x1b1712, tintMax: 0.5,  snow: false, ceiling: true },
  mountain: { relief: 1,    sheer: false, wallK: 1.5,  cliffs: 0.8,  crag: 1,    terrace: 0,    drop: 0.45, rise: 0.14, surface: 'stone', pathSurface: 'stone', pathHalf: 1.5, tint: SNOW,     tintMax: 0.9,  snow: true },
  ruins:    { relief: 0.7,  sheer: false, wallK: 0.9,  cliffs: 0.45, crag: 0.7,  terrace: 0.3,  drop: 0,    rise: 0,    surface: 'grass', pathSurface: 'stone', pathHalf: 2.2, tint: 0x2c3322, tintMax: 0.6,  snow: false },
  grove:    { relief: 0.9,  sheer: false, wallK: 1,    cliffs: 0.25, crag: 0.5,  terrace: 0,    drop: 0,    rise: 0,    surface: 'grass', pathSurface: 'grass', pathHalf: 1.6, tint: 0x24483e, tintMax: 0.6,  snow: false },
  waste:    { relief: 0.8,  sheer: false, wallK: 1.05, cliffs: 0.6,  crag: 1,    terrace: 0,    drop: 0.1,  rise: 0,    surface: 'snow',  pathSurface: 'snow',  pathHalf: 1.8, tint: SNOW,     tintMax: 0.8,  snow: true, dunes: true },
  citadel:  { relief: 0.15, sheer: true,  wallK: 1.35, cliffs: 1,    crag: 0.3,  terrace: 0,    drop: 0,    rise: 0,    surface: 'stone', pathSurface: 'stone', pathHalf: 2.4, tint: 0x1c1922, tintMax: 0.45, snow: false, blocks: true },
};
/** Sheer biomes: the wall starts this far beyond the corridor rim, so the authored width is fully walkable. */
const SHEER_START = 1.4;

/** Ground colours used when materials.js supplies none (base, path, cliff). */
const FALLBACK_COLORS = {
  meadow:   [0x3d4a2c, 0x5a4a38, 0x4c4a48],
  forest:   [0x2c3a22, 0x44382a, 0x403f3c],
  marsh:    [0x353824, 0x3a3226, 0x3a3a34],
  highland: [0x4a4c30, 0x65594a, 0x55524e],
  mine:     [0x34302c, 0x4a433a, 0x2c2a2a],
  mountain: [0x4a4a46, 0x5c5650, 0x45464a],
  ruins:    [0x3f4430, 0x66625a, 0x4e4c48],
  grove:    [0x2e4a34, 0x4a4636, 0x3e4644],
  waste:    [0x8f9aa6, 0x77818c, 0x4a5058],
  citadel:  [0x2e2c2e, 0x45413f, 0x262528],
};

const warn = (msg) => console.warn(`[terrain] ${msg}`);
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);

/**
 * Resolve a position given as poi name, [x,z], [x,y,z] or {x,z} to {x,z}; null when it cannot be resolved.
 * @param {string|number[]|{x:number,z:number}} at
 * @param {Object<string,*>} [pois]
 */
export function resolvePoint(at, pois) {
  let v = at;
  if (typeof v === 'string') v = pois?.[v];
  if (Array.isArray(v)) {
    const x = v[0], z = v.length >= 3 ? v[2] : v[1];
    return Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null;
  }
  if (v && typeof v === 'object' && Number.isFinite(v.x) && Number.isFinite(v.z)) return { x: v.x, z: v.z };
  return null;
}

function cleanPolyline(raw, pois, w, d, label) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  const m = BOUND_MARGIN + 2;
  for (const p of raw) {
    const q = resolvePoint(p, pois);
    if (!q) { warn(`${label}: ignoring invalid point ${JSON.stringify(p)}`); continue; }
    const x = clamp(q.x, m, w - m), z = clamp(q.z, m, d - m);
    if (x !== q.x || z !== q.z) warn(`${label}: point [${q.x}, ${q.z}] moved inside the level bounds`);
    const last = out[out.length - 1];
    if (last && Math.hypot(last.x - x, last.z - z) < 0.5) continue;
    out.push({ x, z });
  }
  return out;
}

/**
 * Validate chapter terrain data and fill in defaults. Never throws; odd data is clamped and reported with a warning.
 * @param {object} chapterDef chapter definition (uses .terrain and .pois)
 * @returns {object} normalised terrain spec
 */
export function normalizeTerrain(chapterDef) {
  const t = chapterDef?.terrain ?? {};
  const pois = chapterDef?.pois ?? {};
  if (!chapterDef?.terrain) warn('chapter has no terrain block, using defaults');

  const w = clamp(num(t.size?.[0], 240), 80, 1600);
  const d = clamp(num(t.size?.[1], 320), 80, 1600);
  let cell = clamp(num(t.cell, 2), 1, 6);
  cell = Math.max(cell, Math.max(w, d) / MAX_GRID);
  let biome = t.biome;
  if (!BIOME_STYLE[biome]) { warn(`unknown biome "${biome}", using meadow`); biome = 'meadow'; }
  const style = BIOME_STYLE[biome];

  let path = cleanPolyline(t.path, pois, w, d, 'path');
  if (path.length < 2) {
    warn('path needs at least two points, using a straight line through the level');
    path = [{ x: w / 2, z: BOUND_MARGIN + 12 }, { x: w / 2, z: d - BOUND_MARGIN - 12 }];
  }
  const branches = [];
  for (const b of Array.isArray(t.branches) ? t.branches : []) {
    const pl = cleanPolyline(b, pois, w, d, 'branch');
    if (pl.length >= 2) branches.push(pl); else warn('branch with fewer than two valid points ignored');
  }

  const c = t.corridor ?? {};
  const width = clamp(num(c.width, 24), 6, 90);
  const clearings = [];
  for (const cl of Array.isArray(t.clearings) ? t.clearings : []) {
    const p = resolvePoint(cl?.at, pois);
    if (!p) { warn(`clearing at ${JSON.stringify(cl?.at)} cannot be resolved, ignored`); continue; }
    const r = clamp(num(cl.r, 14), 4, 90);
    clearings.push({ x: clamp(p.x, 0, w), z: clamp(p.z, 0, d), r, raise: clamp(num(cl.raise, 0), -r * 0.3, r * 0.3), h: 0 });
  }

  const wt = t.water ?? null;
  const pools = [];
  for (const pl of Array.isArray(wt?.pools) ? wt.pools : []) {
    const p = resolvePoint(pl?.at, pois);
    if (!p) { warn(`water pool at ${JSON.stringify(pl?.at)} cannot be resolved, ignored`); continue; }
    const r = clamp(num(pl.r, 10), 3, 120);
    pools.push({ x: p.x, z: p.z, r, depth: clamp(num(pl.depth, 2.2), 0.3, 8), level: Number.isFinite(pl.level) ? pl.level : null,
      bank: clamp(r * 0.4, 4, 8) });
  }

  let rise = null;
  if (Array.isArray(t.rise)) rise = t.rise.map((v) => num(v, 0));
  else if (Number.isFinite(t.rise)) rise = t.rise;

  return {
    size: [w, d], cell, nx: Math.floor(w / cell) + 1, nz: Math.floor(d / cell) + 1,
    seed: Math.floor(num(t.seed, 1)) | 0, biome, style,
    path, branches, clearings, pools,
    width, branchWidth: clamp(num(c.branchWidth, width * 0.55), Math.min(7, width), width),
    wall: clamp(num(c.wall, 20), 4, 90) * style.wallK,
    roughness: clamp01(num(c.roughness, 0.5)),
    drop: clamp01(num(c.drop, style.drop)),
    relief: clamp(num(t.relief, 5), 0, 16) * style.relief,
    rise,
    waterLevel: Number.isFinite(wt?.level) ? wt.level : null,
    ceiling: t.ceiling ?? !!style.ceiling,
    ceilingHeight: clamp(num(t.ceilingHeight, clamp(num(c.wall, 20) * 0.7, 9, 22)), 6, 40),
  };
}

/** Tileable greyscale grain used when materials.js has no ground textures (values centred on 0.5). */
function makeGrainTexture(seed) {
  const N = 128, P = 16;
  const periodic = (x, z, period, s) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    const x0 = ((ix % period) + period) % period, x1 = (x0 + 1) % period;
    const z0 = ((iz % period) + period) % period, z1 = (z0 + 1) % period;
    return lerp(lerp(hash2(x0, z0, s), hash2(x1, z0, s), ux), lerp(hash2(x0, z1, s), hash2(x1, z1, s), ux), uz);
  };
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = (i / N) * P, v = (j / N) * P;
      let g = 0.5 * periodic(u * 0.5, v * 0.5, P / 2, seed) + 0.28 * periodic(u, v, P, seed + 1)
        + 0.14 * periodic(u * 2, v * 2, P * 2, seed + 2) + 0.08 * periodic(u * 4, v * 4, P * 4, seed + 3);
      g = 0.5 + (g - 0.5) * 1.1 + (hash2(i, j, seed + 9) - 0.5) * 0.1;
      const b = Math.round(clamp01(g) * 255), o = (j * N + i) * 4;
      data[o] = b; data[o + 1] = b; data[o + 2] = b; data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Hash of a lattice cell in 0..1. */
function hash2(ix, iz, seed) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const TERRAIN_PARS_VERT = /* glsl */`
varying vec3 vTerrPos;
varying vec3 vTerrN;
`;
const TERRAIN_PARS_FRAG = /* glsl */`
uniform sampler2D tBase;
uniform sampler2D tPath;
uniform sampler2D tCliff;
uniform sampler2D tControl;
uniform sampler2D tVary;
uniform vec3 uColBase;
uniform vec3 uColPath;
uniform vec3 uColCliff;
uniform vec3 uColTint;
uniform vec4 uScale;
uniform vec2 uInvSize;
uniform vec2 uCliffRange;
uniform float uTintMax;
uniform float uDamp;
uniform float uGrainNorm;
uniform float uCliffNorm;
#ifdef TERRAIN_DETAIL
uniform sampler2D tDetailN;
uniform float uDetail;
#endif
varying vec3 vTerrPos;
varying vec3 vTerrN;
`;
// Replaces <map_fragment>: control texture = (path, wetness, tint mask, macro shade). Path and cliff are sampled only
// where they show (explicit gradients, so the branches are safe): plain ground costs four texture reads (three on low).
const TERRAIN_MAP_FRAG = /* glsl */`
vec3 tN = normalize(vTerrN);
vec2 tUv = vTerrPos.xz;
vec4 tCtl = texture2D(tControl, tUv * uInvSize);
float tSlope = 1.0 - tN.y;
vec3 tDx = dFdx(vTerrPos), tDy = dFdy(vTerrPos);
#ifdef TERRAIN_FACET
vec3 tFace = normalize(cross(tDx, tDy));      // hewn walls: judge the slope per face, so no floor texture creeps up at the foot
float tFacet = smoothstep(0.25, 0.4, 1.0 - abs(tFace.y));
tN = normalize(mix(tN, tFace, tFacet));
tSlope = max(tSlope * (1.0 - tFacet), 1.0 - abs(tFace.y));
#endif
vec3 tBaseCol = texture2D(tBase, tUv * uScale.x).rgb;
float tGrain = clamp(tBaseCol.g * uGrainNorm, 0.0, 1.0);
float tFar = smoothstep(8.0, 70.0, length(vViewPosition));
#ifndef TERRAIN_LOW
tBaseCol = mix(tBaseCol, texture2D(tBase, tUv.yx * uScale.y).rgb, tFar * 0.7 + 0.2);
#endif
tBaseCol *= uColBase;
// patches a few steps wide: paler and darker, warmer and cooler, so open ground is not one even carpet
vec4 tVar = texture2D(tVary, tUv * 0.043 + tUv.yx * 0.011);
tBaseCol *= (0.7 + 0.6 * tVar.r) * (1.0 + (tVar.g - 0.5) * vec3(0.3, 0.06, -0.24));
float tRelief = 0.0;
float tTint = tCtl.b * uTintMax * smoothstep(0.5, 0.2, tSlope + (tGrain - 0.5) * 0.25);
vec3 tCol = mix(tBaseCol, uColTint * (0.72 + 0.56 * tGrain), tTint);
float tPathW = smoothstep(0.26, 0.62, tCtl.r + (tGrain - 0.5) * 0.36);
float tDamp = 0.0;
if (tPathW > 0.004) {
  vec3 tPathCol = textureGrad(tPath, tUv * uScale.z, tDx.xz * uScale.z, tDy.xz * uScale.z).rgb;
  tDamp = tPathW * smoothstep(0.58, 0.8, tVar.g + (0.5 - tVar.r) * 0.3) * uDamp;      // damp hollows: darker, and they mirror lights
  tRelief = tPathCol.g * tPathW;
  tCol = mix(tCol, tPathCol * uColPath * (0.8 + 0.4 * tVar.r) * (1.0 - 0.35 * tDamp), tPathW * 0.94);
}
float tCliffW = smoothstep(uCliffRange.x, uCliffRange.y, tSlope + (tGrain - 0.5) * 0.14 + (tCtl.a - 0.5) * 0.1);
if (tCliffW > 0.004) {
  float tWx = tN.x * tN.x, tWz = tN.z * tN.z;
  tWx = smoothstep(0.3, 0.7, tWx / max(tWx + tWz, 1e-4));
  vec3 tCliffCol = vec3(0.0);
  if (tWx > 0.004) tCliffCol += tWx * textureGrad(tCliff, vTerrPos.zy * uScale.w, tDx.zy * uScale.w, tDy.zy * uScale.w).rgb;
  if (tWx < 0.996) tCliffCol += (1.0 - tWx) * textureGrad(tCliff, vTerrPos.xy * uScale.w, tDx.xy * uScale.w, tDy.xy * uScale.w).rgb;
  // a second, much larger and skewed reading of the same rock breaks up the tiling and draws ledges and stains
  vec2 tBig = vec2(vTerrPos.x + vTerrPos.z + vTerrPos.y * 0.35, vTerrPos.y * 1.7 + (vTerrPos.x - vTerrPos.z) * 0.12) * uScale.w * 0.19;
  vec2 tBx = vec2(tDx.x + tDx.z, tDx.y) * uScale.w * 0.19, tBy = vec2(tDy.x + tDy.z, tDy.y) * uScale.w * 0.19;
  float tMass = clamp(textureGrad(tCliff, tBig, tBx, tBy).g * uCliffNorm, 0.0, 1.0);
  tCliffCol = mix(tCliffCol, vec3(tMass) / max(uCliffNorm, 1e-3), tFar * 0.55) * (0.5 + tMass);
  tRelief = mix(tRelief, tCliffCol.g, tCliffW);
  tCol = mix(tCol, tCliffCol * uColCliff, tCliffW);
}
tCol *= (0.5 + tCtl.a) * (1.0 - 0.5 * tCtl.g);
diffuseColor.rgb *= tCol;
`;
const TERRAIN_ROUGH_FRAG = /* glsl */`
roughnessFactor = mix(roughnessFactor, 0.32, tCtl.g * 0.85);
roughnessFactor = mix(roughnessFactor, 0.62, tDamp);
`;
const TERRAIN_NORMAL_FRAG = /* glsl */`
#ifdef TERRAIN_FACET
normal = normalize(mix(normal, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), tFacet * 0.5));
#endif
#ifdef TERRAIN_DETAIL
vec3 tDn = texture2D(tDetailN, tUv * uScale.x).xyz * 2.0 - 1.0;
float tDnW = uDetail * (1.0 - tPathW) * (1.0 - tCliffW) * (1.0 - smoothstep(14.0, 45.0, length(vViewPosition)));
normal = normalize(normal + (viewMatrix * vec4(tDn.x, 0.0, tDn.y, 0.0)).xyz * tDnW);
// paving stones and rock catch the light by the brightness of their own texture (derivatives, no further read)
float tRel = 0.075 * max(tPathW, tCliffW) * (1.0 - smoothstep(9.0, 26.0, length(vViewPosition)));
if (tRel > 0.002) {
  vec3 tSx = dFdx(vViewPosition), tSy = dFdy(vViewPosition), tR1 = cross(tSy, normal), tR2 = cross(normal, tSx);
  float tDet = dot(tSx, tR1);
  normal = normalize(abs(tDet) * normal - sign(tDet) * tRel * (clamp(dFdx(tRelief), -0.12, 0.12) * tR1 + clamp(dFdy(tRelief), -0.12, 0.12) * tR2));
}
#endif
`;

/**
 * Heightfield terrain of one level. Create with createTerrain(); all queries are allocation free.
 */
export class Terrain {
  /** @param {object} spec result of normalizeTerrain() */
  constructor(spec) {
    this.spec = spec;
    this.size = spec.size;
    this.cell = spec.cell;
    this.nx = spec.nx;
    this.nz = spec.nz;
    this.biome = spec.biome;
    this.style = spec.style;
    this.seed = spec.seed;
    const n = this.nx * this.nz;
    /** vertex heights, row major (index = iz * nx + ix) */
    this.heights = new Float32Array(n);
    this.normals = new Float32Array(n * 3);
    /** signed distance to the corridor rim (negative inside the playable band) */
    this.edge = new Float32Array(n);
    /** walk blocking field: >= 0 means not walkable */
    this.block = new Float32Array(n);
    /** 1 where a vertex belongs to a pool or marsh water table */
    this.wetMask = new Uint8Array(n);
    /** water surface height per vertex (only meaningful where wetMask is set) */
    this.waterY = new Float32Array(n);
    /** water surface minus ground for wet vertices (may be negative on banks), -1 for dry ones */
    this.waterDepth = new Float32Array(n).fill(-1);
    /** distance to the nearest path or branch segment per vertex */
    this.pathDist = new Float32Array(n);
    this.ceiling = spec.ceiling ? new Float32Array(n) : null;
    this.hasWater = false;
    /** global water level of the chapter (null when there is none) */
    this.waterLevel = spec.waterLevel;
    this.edgeLimit = spec.style.sheer ? 0.5 : 2;
    this.minHeight = 0;
    this.maxHeight = 0;
    this.group = null;
    this.triangles = 0;
    this._material = null;
    this._ceilingMaterial = null;
    this._ownTextures = [];
    this._control = null;
    this._o = { dMain: 0, dBranch: 0, alt: 0 };
    this._buildSegments();
  }

  // ------------------------------------------------------------------ generation

  _buildSegments() {
    const { path, branches, rise, style } = this.spec;
    const cum = [0];
    for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
    const total = cum[cum.length - 1] || 1;
    this.pathLength = total;
    const totalRise = Array.isArray(rise) ? 0 : (rise ?? (style.rise ? clamp(style.rise * total, 0, 90) : 0));
    const alt = [];
    for (let i = 0; i < path.length; i++) {
      let a = Array.isArray(rise) ? num(rise[Math.min(i, rise.length - 1)], 0) : totalRise * (cum[i] / total);
      if (i > 0) {
        const maxStep = (cum[i] - cum[i - 1]) * 0.42;
        const lim = clamp(a, alt[i - 1] - maxStep, alt[i - 1] + maxStep);
        if (lim !== a) warn(`path gradient at point ${i} is too steep, altitude limited to ${lim.toFixed(1)} m`);
        a = lim;
      }
      alt.push(a);
    }
    this.pathAlt = alt;
    const segs = [];
    const push = (a, b, alt0, alt1, kind) => {
      const vx = b.x - a.x, vz = b.z - a.z, l2 = vx * vx + vz * vz;
      segs.push(a.x, a.z, vx, vz, l2 > 0 ? 1 / l2 : 0, alt0, alt1, kind);
    };
    for (let i = 0; i < path.length - 1; i++) push(path[i], path[i + 1], alt[i], alt[i + 1], 0);
    this._mainSegCount = path.length - 1;
    this.segs = new Float64Array(segs);
    for (const br of branches) {
      this._sample(br[0].x, br[0].z);
      const a0 = this._o.alt;
      if (this._o.dMain > this.spec.width) warn(`branch starting at [${br[0].x}, ${br[0].z}] is not connected to the main path`);
      for (let i = 0; i < br.length - 1; i++) push(br[i], br[i + 1], a0, a0, 1);
    }
    this.segs = new Float64Array(segs);
  }

  /** Distances to main path / branches and the blended path altitude at (x,z); result in this._o. */
  _sample(x, z) {
    const s = this.segs, n = s.length, o = this._o;
    let dMain = 1e18, dBranch = 1e18, wSum = 0, aSum = 0;
    for (let i = 0; i < n; i += SEG_STRIDE) {
      const vx = s[i + 2], vz = s[i + 3];
      let t = ((x - s[i]) * vx + (z - s[i + 1]) * vz) * s[i + 4];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - (s[i] + vx * t), ez = z - (s[i + 1] + vz * t);
      const d2 = ex * ex + ez * ez;
      const w = 1 / (d2 * d2 + 1);
      wSum += w;
      aSum += w * (s[i + 5] + (s[i + 6] - s[i + 5]) * t);
      if (s[i + 7] === 0) { if (d2 < dMain) dMain = d2; } else if (d2 < dBranch) dBranch = d2;
    }
    o.dMain = Math.sqrt(dMain);
    o.dBranch = Math.sqrt(dBranch);
    o.alt = wSum > 0 ? aSum / wSum : 0;
    return o;
  }

  _relief(x, z) {
    const f = this._reliefFreq;
    return (fbm2(x * f, z * f, this.seed, 3, 2, 0.45) - 0.5) * 2.6 * this.spec.relief;
  }

  /** +1 where the rim rises into hills, -1 where it falls away into a chasm. */
  _dropSign(x, z) {
    const drop = this.spec.drop;
    if (drop <= 0) return 1;
    const n = fbm2(x / 140, z / 140, this.seed + 21, 2);
    const thr = 0.38 + 0.24 * drop;
    return smoothstep(thr - 0.03, thr + 0.03, n) * 2 - 1;
  }

  /** Height added outside the corridor (s = signed distance beyond the rim). */
  _wall(s, x, z) {
    if (s <= 0) return 0;
    const { wall: H, roughness: rough, style, seed } = this.spec;
    const sign = this._dropSign(x, z);
    const dir = sign >= 0 ? sign : sign * 1.3;
    if (style.sheer) {
      const p = smoothstep(SHEER_START, SHEER_START + 1.8, s);
      if (p <= 0) return 0;
      if (style.blocks) {                        // bastions: square blocks of different height, stepping back
        const amp = 0.7 + 0.55 * hash2(Math.floor(x / 14), Math.floor(z / 14), seed + 11);
        return (H * p * amp * (0.62 + 0.38 * smoothstep(5, 7, s)) + clamp(s - 7, 0, 60) * 0.1) * dir;
      }
      const amp = 0.85 + 0.3 * fbm2(x / 40, z / 40, seed + 11, 2);
      const crag = (ridged2(x / 11, z / 11, seed + 13, 2) - 0.3) * 0.22 * rough * style.crag;
      return (H * p * (amp + crag) + clamp(s, 0, 60) * 0.08) * dir;
    }
    // spurs and gullies: the foot of the hills runs in and out instead of following the path like a kerb
    const spur = (fbm2(x / 21, z / 21, seed + 17, 2) - 0.5) * 9 * smoothstep(1.5, 9, s);
    const d = Math.max(0, s + spur);
    const face = style.cliffs >= 1 ? 1 : smoothstep(0.62 - 0.3 * style.cliffs, 0.7 - 0.3 * style.cliffs, fbm2(x / 46, z / 46, seed + 19, 2) + style.cliffs * 0.12);
    const amp = 0.5 + 0.9 * fbm2(x / 95, z / 95, seed + 11, 2);
    const ridge = ridged2(x / 34, z / 34, seed + 12, 3);
    const bank = Math.min(2.4, H * 0.16) * smoothstep(0, 3.6, s);          // a visible step where the walkable ground ends
    const hill = smoothstep(1, clamp(H * 1.9, 20, 56), d) * (0.75 + 0.5 * ridge);
    const cliff = smoothstep(1.5, clamp(H * 0.42, 6, 13), d) * (0.72 + 0.4 * ridge) + smoothstep(12, 48, d) * 0.3;
    const crag = rough * style.crag * 0.5 * (ridged2(x / 17, z / 17, seed + 13, 3) - 0.35) * smoothstep(3, 14, d) * (0.35 + 0.65 * face);
    let h = bank + H * (amp * lerp(hill, cliff, face) + crag) + clamp(d - 40, 0, 90) * 0.12;
    if (style.terrace > 0) {
      const step = clamp(H * 0.2, 2.5, 5);
      const q = Math.floor(h / step);
      const f = h / step - q;
      h = lerp(h, (q + smoothstep(0.6, 1, f)) * step, style.terrace * smoothstep(1.5, 12, d));
    }
    if (style.snow) h += rough * 2.2 * (ridged2(x / 6.5, z / 6.5, seed + 15, 2) - 0.3) * smoothstep(3, 12, d);
    return h * dir;
  }

  /** Fill every field from the spec. */
  generate() {
    const { nx, nz, cell, spec, seed } = this;
    const { style, clearings, pools, width: W, branchWidth: Wb, roughness: rough } = spec;
    const [sizeX, sizeZ] = this.size;
    const H = this.heights, E = this.edge, WY = this.waterY, WM = this.wetMask, o = this._o;
    this._reliefFreq = 1 / Math.max(48, spec.relief * 8);
    const marsh = !!style.marsh;
    const duneA = (seed % 7) * 0.4 + 0.3, duneC = Math.cos(duneA), duneS = Math.sin(duneA);

    // Marsh: the whole corridor sits just above one water table.
    let marshLevel = 0;
    if (marsh) {
      this._sample(spec.path[0].x, spec.path[0].z);
      marshLevel = spec.waterLevel ?? o.alt - 0.4;
      this.waterLevel = marshLevel;
    }
    for (const c of clearings) {
      this._sample(c.x, c.z);
      c.h = (marsh ? marshLevel + 0.5 : o.alt + this._relief(c.x, c.z) * 0.5) + c.raise;
    }
    for (const p of pools) {
      if (p.level === null) {
        this._sample(p.x, p.z);
        p.level = spec.waterLevel ?? (marsh ? marshLevel : o.alt - 1.2);
      }
      if (this.waterLevel === null) this.waterLevel = p.level;
    }

    for (let iz = 0; iz < nz; iz++) {
      const z = iz * cell;
      for (let ix = 0; ix < nx; ix++) {
        const x = ix * cell, i = iz * nx + ix;
        this._sample(x, z);
        const dMain = o.dMain, dBranch = o.dBranch, dPath = Math.min(dMain, dBranch);
        const base = marsh ? marshLevel + 0.45 : o.alt;

        // signed distance to the rim of the playable area
        const wob = 1 + (fbm2(x * 0.026, z * 0.026, seed + 5, 2) - 0.5) * 0.8 * rough;
        let s = Math.min(dMain - W * wob, dBranch - Wb * wob);
        let flat = 0, flatH = 0, flatW = 0;
        for (let k = 0; k < clearings.length; k++) {
          const c = clearings[k];
          const dc = Math.hypot(x - c.x, z - c.z);
          if (dc - c.r < s) s = dc - c.r;
          const f = smoothstep(c.r * 1.5 + 2, c.r * 0.85, dc);
          if (f > 0) { flatH += f * c.h; flatW += f; if (f > flat) flat = f; }
        }
        for (let k = 0; k < pools.length; k++) {
          const p = pools[k];
          const dp = Math.hypot(x - p.x, z - p.z) - p.r - 4;
          if (dp < s) s = dp;
        }
        const db = Math.min(x, z, sizeX - x, sizeZ - z);
        const sb = (BOUND_MARGIN - db) * 2.5;
        if (sb > s) s = sb;

        // interior ground
        let h = base + this._relief(x, z);
        h += (noise2(x / 7, z / 7, seed + 3) - 0.5) * 0.5 * rough * smoothstep(1.5, 5, dPath);
        h -= 0.28 * smoothstep(3.2, 1, dPath);
        if (style.dunes) h += (ridged2((x * duneC + z * duneS) / 34, (z * duneC - x * duneS) / 110, seed + 41, 2) - 0.4) * 1.6 * smoothstep(2, 7, dPath);
        if (flat > 0) h = lerp(h, flatH / flatW, flat);
        if (marsh) {
          const pool = smoothstep(0.51, 0.4, fbm2(x / 19, z / 19, seed + 9, 2)) * smoothstep(2.5, 5.5, dPath) * (1 - flat) * smoothstep(1, -3, s);
          h = lerp(h, marshLevel - 0.45, pool);
          h = lerp(h, Math.max(h, marshLevel + 0.18), smoothstep(4.5, 1.5, dPath));      // paths run on a low causeway
          if (s < 3) { h = Math.max(h, marshLevel - 0.55); WY[i] = marshLevel; WM[i] = 1; }
        }
        // open country: the hills sink toward the map border and the end of the drawn area instead of ending in a cut
        h += this._wall(s, x, z) * (style.sheer ? 1 : smoothstep(-6, 24, db) * smoothstep(DRAWN_BEYOND, DRAWN_BEYOND * 0.5, s));

        // authored pools: basin, bank and a shallow ford where a path crosses
        const dry = h;
        let bed = Infinity;                                       // lowest basin here: overlapping pools form one lake
        for (let k = 0; k < pools.length; k++) {
          const p = pools[k];
          const dp = Math.hypot(x - p.x, z - p.z);
          const bank = clamp((dry - p.level) * 3.6, p.bank, 18);   // wider shore where the ground is higher
          if (dp >= p.r + bank) continue;
          let target = dp <= p.r ? p.level - 0.02 - p.depth * smoothstep(p.r, p.r * 0.35, dp) : p.level + 0.5 * ((dp - p.r) / bank);
          const ford = smoothstep(4.5, 2, dPath);
          if (ford > 0) target = lerp(target, Math.max(target, p.level - 0.3), ford);
          if (dp <= p.r) bed = Math.min(bed, target);
          h = lerp(h, target, smoothstep(p.r + bank, p.r + bank * 0.3, dp));
          if (dp < p.r + cell * 1.5) { WY[i] = p.level; WM[i] = 1; }
        }
        if (bed < h) h = bed;

        H[i] = h;
        E[i] = s;
        this.pathDist[i] = dPath;
        if (this.ceiling) {
          const arch = 1 - 0.5 * smoothstep(-W * 0.9, 2, s);
          let cy = base + spec.ceilingHeight * arch - 3.2 * ridged2(x / 13, z / 13, seed + 31, 3) - 1.5 * noise2(x / 4.3, z / 4.3, seed + 33);
          if (s > 5) cy -= (s - 5) * 1.6;
          this.ceiling[i] = s < 1 ? Math.max(cy, h + 5) : cy;
        }
      }
    }
    this._finalize();
    this._ensurePathsWalkable();
    return this;
  }

  /** Recompute water depth, normals, walk blocking and height range from the heights. */
  _finalize() {
    const { nx, nz, cell, heights: H, normals: N, edge: E, block: B, waterY: WY, waterDepth: WD, wetMask: WM } = this;
    const [sizeX, sizeZ] = this.size;
    let lo = Infinity, hi = -Infinity, wet = false;
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const i = iz * nx + ix;
        const h = H[i];
        if (h < lo) lo = h;
        if (h > hi) hi = h;
        const x0 = ix > 0 ? i - 1 : i, x1 = ix < nx - 1 ? i + 1 : i;
        const z0 = iz > 0 ? i - nx : i, z1 = iz < nz - 1 ? i + nx : i;
        const gx = (H[x1] - H[x0]) / ((x1 - x0) * cell);
        const gz = (H[z1] - H[z0]) / (((z1 - z0) / nx) * cell);
        const inv = 1 / Math.sqrt(gx * gx + 1 + gz * gz);
        N[i * 3] = -gx * inv; N[i * 3 + 1] = inv; N[i * 3 + 2] = -gz * inv;

        let b = E[i] - this.edgeLimit;
        const slope = (Math.acos(inv) * 180 / Math.PI - MAX_SLOPE_DEG) / 6;
        if (slope > b) b = slope;
        if (WM[i]) {
          WD[i] = WY[i] - h;
          if (WD[i] > 0) wet = true;
          const wb = (WD[i] - MAX_WADE_DEPTH) * 3;
          if (wb > b) b = wb;
        }
        const x = ix * cell, z = iz * cell;
        const bb = 3 - Math.min(x, z, sizeX - x, sizeZ - z);
        if (bb > b) b = bb;
        B[i] = b;
      }
    }
    this.minHeight = lo;
    this.maxHeight = hi;
    this.hasWater = wet;
  }

  /** Guarantee the authored path and branches can be walked: smooth away accidental steps on them. */
  _ensurePathsWalkable() {
    const { nx, nz, cell, heights: H, edge: E, wetMask: WM, waterY: WY } = this;
    const lines = [this.spec.path, ...this.spec.branches];
    const reach = Math.ceil(4 / cell);
    for (let pass = 0; pass < 8; pass++) {
      let bad = 0;
      const touched = new Set();
      for (const line of lines) {
        for (let k = 0; k < line.length - 1; k++) {
          const a = line[k], b = line[k + 1];
          const len = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(len));
          for (let sIdx = 0; sIdx <= steps; sIdx++) {
            const x = lerp(a.x, b.x, sIdx / steps), z = lerp(a.z, b.z, sIdx / steps);
            if (this.blockAt(x, z) < -0.3) continue;
            bad++;
            const cx = Math.round(x / cell), cz = Math.round(z / cell);
            for (let jz = Math.max(1, cz - reach); jz <= Math.min(nz - 2, cz + reach); jz++) {
              for (let jx = Math.max(1, cx - reach); jx <= Math.min(nx - 2, cx + reach); jx++) touched.add(jz * nx + jx);
            }
          }
        }
      }
      if (!bad) return;
      for (let rep = 0; rep < 2; rep++) {
        for (const i of touched) {
          const avg = (H[i - 1] + H[i + 1] + H[i - nx] + H[i + nx] + H[i - nx - 1] + H[i - nx + 1] + H[i + nx - 1] + H[i + nx + 1]) / 8;
          H[i] = lerp(H[i], avg, 0.7);
          if (WM[i] && H[i] < WY[i] - 0.3) H[i] = WY[i] - 0.3;
          if (E[i] > this.edgeLimit - 1.5) E[i] = this.edgeLimit - 1.5;
        }
      }
      this._finalize();
      if (pass === 7) warn(`${bad} path samples are still blocked after smoothing (check path, pools and clearings)`);
    }
  }

  // ------------------------------------------------------------------ queries

  /** Ground height at (x,z); matches the rendered triangles exactly. */
  heightAt(x, z) {
    const { nx, nz, cell, heights: H } = this;
    let gx = x / cell, gz = z / cell;
    gx = gx < 0 ? 0 : gx > nx - 1 ? nx - 1 : gx;
    gz = gz < 0 ? 0 : gz > nz - 1 ? nz - 1 : gz;
    let ix = gx | 0, iz = gz | 0;
    if (ix > nx - 2) ix = nx - 2;
    if (iz > nz - 2) iz = nz - 2;
    const fx = gx - ix, fz = gz - iz, i = iz * nx + ix;
    const h00 = H[i], h11 = H[i + nx + 1];
    if (fx > fz) { const h10 = H[i + 1]; return h00 + fx * (h10 - h00) + fz * (h11 - h10); }
    const h01 = H[i + nx];
    return h00 + fz * (h01 - h00) + fx * (h11 - h01);
  }

  _bilinear(arr, x, z, outside) {
    const { nx, nz, cell } = this;
    const gx = x / cell, gz = z / cell;
    if (!(gx >= 0 && gz >= 0 && gx <= nx - 1 && gz <= nz - 1)) return outside;
    let ix = gx | 0, iz = gz | 0;
    if (ix > nx - 2) ix = nx - 2;
    if (iz > nz - 2) iz = nz - 2;
    const fx = gx - ix, fz = gz - iz, i = iz * nx + ix;
    const a = arr[i] + (arr[i + 1] - arr[i]) * fx;
    const b = arr[i + nx] + (arr[i + nx + 1] - arr[i + nx]) * fx;
    return a + (b - a) * fz;
  }

  /** Walk blocking field: values >= 0 are not walkable (rim, steep slope, deep water, level bounds). */
  blockAt(x, z) { return this._bilinear(this.block, x, z, 50); }

  /** Signed distance to the rim of the playable corridor (negative inside). */
  edgeAt(x, z) { return this._bilinear(this.edge, x, z, 50); }

  /** Depth of water above the ground at (x,z), 0 on dry land. */
  waterDepthAt(x, z) {
    if (!this.hasWater) return 0;
    const d = this._bilinear(this.waterDepth, x, z, -1);
    return d > 0 ? d : 0;
  }

  /** Underside of the cave ceiling at (x,z), Infinity when the level is open to the sky. */
  ceilingAt(x, z) { return this.ceiling ? this._bilinear(this.ceiling, x, z, Infinity) : Infinity; }

  /**
   * Smooth surface normal.
   * @param {THREE.Vector3} [out]
   */
  normalAt(x, z, out = new THREE.Vector3()) {
    const { nx, nz, cell, normals: N } = this;
    let gx = x / cell, gz = z / cell;
    gx = gx < 0 ? 0 : gx > nx - 1 ? nx - 1 : gx;
    gz = gz < 0 ? 0 : gz > nz - 1 ? nz - 1 : gz;
    let ix = gx | 0, iz = gz | 0;
    if (ix > nx - 2) ix = nx - 2;
    if (iz > nz - 2) iz = nz - 2;
    const fx = gx - ix, fz = gz - iz;
    const a = (iz * nx + ix) * 3, b = a + 3, c = a + nx * 3, d = c + 3;
    const w00 = (1 - fx) * (1 - fz), w10 = fx * (1 - fz), w01 = (1 - fx) * fz, w11 = fx * fz;
    const x_ = N[a] * w00 + N[b] * w10 + N[c] * w01 + N[d] * w11;
    const y_ = N[a + 1] * w00 + N[b + 1] * w10 + N[c + 1] * w01 + N[d + 1] * w11;
    const z_ = N[a + 2] * w00 + N[b + 2] * w10 + N[c + 2] * w01 + N[d + 2] * w11;
    const inv = 1 / (Math.hypot(x_, y_, z_) || 1);
    return out.set(x_ * inv, y_ * inv, z_ * inv);
  }

  /** Slope angle in radians at (x,z). */
  slopeAt(x, z) {
    const e = this.cell * 0.5;
    const gx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e);
    const gz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    return Math.atan(Math.hypot(gx, gz));
  }

  /** Distance to the nearest main path or branch segment. */
  pathDistance(x, z) {
    const o = this._sample(x, z);
    return Math.min(o.dMain, o.dBranch);
  }

  /** True when (x,z) lies inside a clearing (optionally shrunk/grown by margin metres). */
  inClearing(x, z, margin = 0) {
    const cs = this.spec.clearings;
    for (let k = 0; k < cs.length; k++) {
      const c = cs[k], dx = x - c.x, dz = z - c.z, r = c.r + margin;
      if (r > 0 && dx * dx + dz * dz <= r * r) return true;
    }
    return false;
  }

  /** Splat control value 0..1 at (x,z); channel 0 path, 1 wetness, 2 tint (moss/snow), 3 macro variation. */
  controlAt(x, z, channel) {
    const c = this._control;
    if (!c) return 0;
    const tx = clamp((x / this.size[0] * c.w) | 0, 0, c.w - 1), tz = clamp((z / this.size[1] * c.h) | 0, 0, c.h - 1);
    return c.data[(tz * c.w + tx) * 4 + channel] / 255;
  }

  /** Footstep surface at (x,z): one of SURFACES. */
  surfaceAt(x, z) {
    if (this.waterDepthAt(x, z) > 0.08) return 'water';
    const st = this.style;
    if (this.controlAt(x, z, 0) > 0.5) return st.pathSurface;
    if (st.snow) return this.controlAt(x, z, 2) > 0.45 ? 'snow' : st.surface;
    if (st.surface === 'grass' && this.slopeAt(x, z) > 0.62) return 'stone';
    if (st.marsh || this.controlAt(x, z, 1) > 0.6) return 'mud';
    return st.surface;
  }

  /**
   * March a ray against ground (and cave ceiling). Returns the hit distance or -1.
   * @param {number} maxDist ray length in metres
   */
  rayHit(ox, oy, oz, dx, dy, dz, maxDist) {
    const step = Math.min(0.75, this.cell * 0.5);
    let prevT = 0, prevG = oy - this.heightAt(ox, oz), prevC = this.ceiling ? this.ceilingAt(ox, oz) - oy : 1;
    if (prevG < 0 || prevC < 0) return 0;
    for (let t = step; ; t += step) {
      if (t > maxDist) t = maxDist;
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      const g = y - this.heightAt(x, z);
      const c = this.ceiling ? this.ceilingAt(x, z) - y : 1;
      if (g < 0) return prevT + (t - prevT) * (prevG / (prevG - g));
      if (c < 0) return prevT + (t - prevT) * (prevC / (prevC - c));
      if (t >= maxDist) return -1;
      prevT = t; prevG = g; prevC = c;
    }
  }

  // ------------------------------------------------------------------ rendering

  _tintAt(x, z, s, alt01) {
    const seed = this.seed;
    switch (this.biome) {
      case 'mountain': return clamp01(smoothstep(0.34, 0.6, fbm2(x / 31, z / 31, seed + 51, 2)) * 0.6 + alt01 * 0.9);
      case 'waste': return 0.72 + 0.28 * fbm2(x / 23, z / 23, seed + 51, 2);
      case 'forest': return clamp01(0.25 + smoothstep(0.42, 0.66, fbm2(x / 21, z / 21, seed + 51, 2)) * 0.6 + smoothstep(0, 12, s) * 0.3);
      case 'highland': return smoothstep(0.45, 0.63, fbm2(x / 17, z / 17, seed + 51, 2));
      case 'mine': case 'citadel': return smoothstep(0.5, 0.7, fbm2(x / 14, z / 14, seed + 51, 2));
      default: return clamp01(smoothstep(0.46, 0.68, fbm2(x / 23, z / 23, seed + 51, 2)) * 0.8 + smoothstep(0, 14, s) * 0.3);
    }
  }

  _buildControl() {
    const [sizeX, sizeZ] = this.size;
    const w = Math.min(512, Math.round(sizeX)), h = Math.min(512, Math.round(sizeZ));
    const data = new Uint8Array(w * h * 4);
    const { style, clearings } = this.spec;
    const seed = this.seed, o = this._o;
    const half = style.pathHalf, halfB = half * 0.65;
    let altMin = Infinity, altMax = -Infinity;
    for (const a of this.pathAlt) { if (a < altMin) altMin = a; if (a > altMax) altMax = a; }
    const altSpan = Math.max(12, altMax - altMin + this.spec.wall * 0.5);
    for (let tz = 0; tz < h; tz++) {
      const z = (tz + 0.5) / h * sizeZ;
      for (let tx = 0; tx < w; tx++) {
        const x = (tx + 0.5) / w * sizeX;
        const s = this.edgeAt(x, z);
        let pw = 0;
        if (this._bilinear(this.pathDist, x, z, 1e3) < half + 4) {      // exact distance only near the path
          this._sample(x, z);
          pw = Math.max(smoothstep(half + 1.5, half - 0.3, o.dMain), 0.9 * smoothstep(halfB + 1.2, halfB - 0.3, o.dBranch));
          pw *= 0.8 + 0.4 * noise2(x / 3.1, z / 3.1, seed + 61);
        }
        for (let k = 0; k < clearings.length; k++) {
          const c = clearings[k];
          const dc = Math.hypot(x - c.x, z - c.z);
          if (dc >= c.r) continue;
          const cw = smoothstep(c.r, c.r * 0.45, dc) * (0.08 + 0.7 * fbm2(x / 9, z / 9, seed + 63, 2));
          if (cw > pw) pw = cw;
        }
        const wd = this.hasWater ? this._bilinear(this.waterDepth, x, z, -1) : -1;
        const wet = smoothstep(-0.55, 0.15, wd);
        const tint = this._tintAt(x, z, s, clamp01((this.heightAt(x, z) - altMin) / altSpan)) * (1 - 0.6 * pw);
        // hollows and the feet of walls are darker, crests lighter: the shape of the land reads even in flat light
        const e = this.cell * 2, hollow = (this.heightAt(x + e, z) + this.heightAt(x - e, z) + this.heightAt(x, z + e) + this.heightAt(x, z - e)) / 4 - this.heightAt(x, z);
        const macro = clamp01((fbm2(x / 37, z / 37, seed + 77, 2) - 0.5) * 1.1 + 0.5 - clamp(hollow * 0.22, -0.2, 0.3));
        const i = (tz * w + tx) * 4;
        data[i] = pw * 255; data[i + 1] = wet * 255; data[i + 2] = clamp01(tint) * 255; data[i + 3] = macro * 255;
      }
    }
    this._control = { data, w, h };
    const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this._ownTextures.push(tex);
    return tex;
  }

  _createMaterial(tier) {
    let gt = null;
    try { gt = groundTextures(this.biome); } catch (err) { warn(`groundTextures("${this.biome}") failed: ${err?.message ?? err}`); }
    const fb = FALLBACK_COLORS[this.biome];
    let grain = null;
    const layer = (tex, color, fallbackHex) => {
      if (tex?.isTexture) {
        if (tex.wrapS !== THREE.RepeatWrapping || tex.wrapT !== THREE.RepeatWrapping) {
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
          tex.needsUpdate = true;
        }
        return { tex, color: new THREE.Color(1, 1, 1) };
      }
      if (!grain) { grain = makeGrainTexture(this.seed); this._ownTextures.push(grain); }
      const col = color?.isColor ? color.clone() : new THREE.Color(fallbackHex);
      return { tex: grain, color: col.multiplyScalar(2) };   // grain is centred on 0.5
    };
    const base = layer(gt?.base, gt?.colors?.base, fb[0]);
    const path = layer(gt?.path, gt?.colors?.path, fb[1]);
    const cliff = layer(gt?.cliff, gt?.colors?.cliff, fb[2]);
    const tintColor = gt?.colors?.tint?.isColor ? gt.colors.tint.clone() : new THREE.Color(this.style.tint);
    const detail = gt?.detailNormal?.isTexture ? gt.detailNormal : null;
    const tile = 4;      // world size of one base texture repeat in metres

    const uniforms = {
      tBase: { value: base.tex }, tPath: { value: path.tex }, tCliff: { value: cliff.tex },
      tControl: { value: this._buildControl() },
      uColBase: { value: base.color }, uColPath: { value: path.color }, uColCliff: { value: cliff.color },
      uColTint: { value: tintColor },
      uScale: { value: new THREE.Vector4(1 / tile, 1 / (tile * 5.3), 1 / (tile * 0.85), 1 / (tile * 1.3)) },
      uInvSize: { value: new THREE.Vector2(1 / this.size[0], 1 / this.size[1]) },
      uCliffRange: { value: new THREE.Vector2(0.2, 0.37) },
      uTintMax: { value: this.style.tintMax * (gt?.base?.isTexture ? 0.75 : 1) },
      uGrainNorm: { value: gt?.base?.isTexture && gt.colors?.base?.isColor ? 0.5 / Math.max(0.02, gt.colors.base.g) : 1 },
      uCliffNorm: { value: cliff.tex === grain ? 1 : 0.5 / Math.max(0.02, gt.colors?.cliff?.g ?? 0.5) },
      tDetailN: { value: detail },
      tVary: { value: getNoiseTexture() },
      uDamp: { value: this.style.snow || this.style.blocks ? 0 : 0.8 },
      uDetail: { value: 0.3 },
    };
    if (detail && (detail.wrapS !== THREE.RepeatWrapping || detail.wrapT !== THREE.RepeatWrapping)) {
      detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
      detail.needsUpdate = true;
    }
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0 });
    mat.name = 'terrain';
    mat.userData.uniforms = uniforms;
    mat.userData.cliff = cliff;
    mat.userData.hasDetail = !!detail;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${TERRAIN_PARS_VERT}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTerrN = normal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${TERRAIN_PARS_FRAG}`)
        .replace('#include <map_fragment>', TERRAIN_MAP_FRAG)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${TERRAIN_ROUGH_FRAG}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${TERRAIN_NORMAL_FRAG}`);
    };
    mat.customProgramCacheKey = () => `glut-terrain-${mat.defines.TERRAIN_LOW ? 'low' : 'hq'}-${mat.defines.TERRAIN_FACET ? 'f' : 's'}-${mat.defines.TERRAIN_DETAIL ? 'd' : 'n'}`;
    this._material = mat;
    this.setQuality(tier);
    return mat;
  }

  /** Switch shader detail: 'low' drops the second texture scale and the detail normal. */
  setQuality(tier) {
    const mat = this._material;
    if (!mat) return;
    const defines = { ...mat.defines };
    if (this.style.sheer) defines.TERRAIN_FACET = 1;
    delete defines.TERRAIN_LOW;
    delete defines.TERRAIN_DETAIL;
    if (tier === 'low') defines.TERRAIN_LOW = 1;
    else if (mat.userData.hasDetail) defines.TERRAIN_DETAIL = 1;
    mat.defines = defines;
    mat.needsUpdate = true;
  }

  /**
   * Blocks of 2x2 cells beyond the walkable area that are smooth enough to be drawn as one big cell.
   * @returns {(i:number, j:number) => boolean} lookup by the (even) grid index of the block's first vertex
   */
  _coarseBlocks(cullDist) {
    const { nx, nz, heights: H, edge: E } = this;
    const bw = nx >> 1, bh = nz >> 1, flags = new Uint8Array(bw * bh);
    for (let bj = 0; bj < bh; bj++) {
      for (let bi = 0; bi < bw; bi++) {
        const i = bi * 2, j = bj * 2, g = j * nx + i;
        if (i + 2 >= nx || j + 2 >= nz) continue;
        const near = Math.min(E[g], E[g + 2], E[g + 2 * nx], E[g + 2 * nx + 2]), far = Math.max(E[g], E[g + 2], E[g + 2 * nx], E[g + 2 * nx + 2]);
        if (near < COARSE_FROM || far > cullDist) continue;
        const a = H[g], b = H[g + 2], c = H[g + 2 * nx], d = H[g + 2 * nx + 2], tol = 0.08 + near * 0.006;
        const off = Math.max(Math.abs(H[g + 1] - (a + b) / 2), Math.abs(H[g + nx] - (a + c) / 2), Math.abs(H[g + nx + 1] - (a + d) / 2),
          Math.abs(H[g + nx + 2] - (b + d) / 2), Math.abs(H[g + 2 * nx + 1] - (c + d) / 2));
        if (off < tol) flags[bj * bw + bi] = 1;
      }
    }
    return (i, j) => i >= 0 && j >= 0 && i >> 1 < bw && j >> 1 < bh && flags[(j >> 1) * bw + (i >> 1)] === 1;
  }

  /**
   * Build the renderable chunk meshes (and the cave ceiling when the biome has one).
   * @param {string} [tier] quality tier ('low'|'medium'|'high')
   * @returns {THREE.Group}
   */
  buildMeshes(tier = 'medium') {
    const { nx, nz, cell, heights: H, normals: N, edge: E } = this;
    const group = new THREE.Group();
    group.name = 'terrain';
    const material = this._createMaterial(tier);
    const cullDist = this.ceiling ? 18 : this.style.sheer ? 45 : DRAWN_BEYOND;
    const coarse = this._coarseBlocks(cullDist);
    let tris = 0;
    for (let cz = 0; cz < nz - 1; cz += CHUNK_CELLS) {
      for (let cx = 0; cx < nx - 1; cx += CHUNK_CELLS) {
        const w = Math.min(CHUNK_CELLS, nx - 1 - cx), d = Math.min(CHUNK_CELLS, nz - 1 - cz);
        const vw = w + 1, count = vw * (d + 1);
        const index = [];
        const cellAt = (i, j) => {
          const g = (cz + j) * nx + cx + i;
          if (E[g] > cullDist && E[g + 1] > cullDist && E[g + nx] > cullDist && E[g + nx + 1] > cullDist) return;
          const a = j * vw + i, b = a + vw;
          index.push(a, b, b + 1, a, b + 1, a + 1);
        };
        for (let j = 0; j < d; j += 2) {
          for (let i = 0; i < w; i += 2) {
            const gi = cx + i, gj = cz + j;
            if (!coarse(gi, gj)) {
              cellAt(i, j);
              if (i + 1 < w) cellAt(i + 1, j);
              if (j + 1 < d) cellAt(i, j + 1);
              if (i + 1 < w && j + 1 < d) cellAt(i + 1, j + 1);
              continue;
            }
            const a = j * vw + i, b = a + 2 * vw;
            const west = coarse(gi - 2, gj), south = coarse(gi, gj + 2), east = coarse(gi + 2, gj), north = coarse(gi, gj - 2);
            if (west && south && east && north) { index.push(a, b, b + 2, a, b + 2, a + 2); continue; }
            const mid = a + vw + 1;                  // fan that meets finer neighbours at their edge vertices
            if (west) index.push(mid, a, b); else index.push(mid, a, a + vw, mid, a + vw, b);
            if (south) index.push(mid, b, b + 2); else index.push(mid, b, b + 1, mid, b + 1, b + 2);
            if (east) index.push(mid, b + 2, a + 2); else index.push(mid, b + 2, a + vw + 2, mid, a + vw + 2, a + 2);
            if (north) index.push(mid, a + 2, a); else index.push(mid, a + 2, a + 1, mid, a + 1, a);
          }
        }
        if (!index.length) continue;
        const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
        for (let j = 0; j <= d; j++) {
          for (let i = 0; i <= w; i++) {
            const g = (cz + j) * nx + cx + i, v = (j * vw + i) * 3;
            pos[v] = (cx + i) * cell; pos[v + 1] = H[g]; pos[v + 2] = (cz + j) * cell;
            nor[v] = N[g * 3]; nor[v + 1] = N[g * 3 + 1]; nor[v + 2] = N[g * 3 + 2];
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1));
        geo.computeBoundingSphere();
        geo.computeBoundingBox();
        const mesh = new THREE.Mesh(geo, material);
        mesh.name = 'terrainChunk';
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
        tris += index.length / 3;
      }
    }
    if (this.ceiling) tris += this._buildCeiling(group);
    this.triangles = tris;
    this.group = group;
    return group;
  }

  /** Dark rock ceiling for cave levels, built at half resolution in large chunks. */
  _buildCeiling(group) {
    const { nx, nz, cell, edge: E, ceiling: C } = this;
    const cliff = this._material.userData.cliff;
    const mat = new THREE.MeshStandardMaterial({ color: cliff.color.clone().multiplyScalar(0.55), map: cliff.tex, roughness: 1, metalness: 0 });
    mat.name = 'terrainCeiling';
    this._ceilingMaterial = mat;
    const stepC = 2, chunk = CHUNK_CELLS * 2, uvScale = 1 / 9;
    let tris = 0;
    for (let cz = 0; cz < nz - 1; cz += chunk) {
      for (let cx = 0; cx < nx - 1; cx += chunk) {
        const x1 = Math.min(cx + chunk, nx - 1), z1 = Math.min(cz + chunk, nz - 1);
        const cols = Math.ceil((x1 - cx) / stepC), rows = Math.ceil((z1 - cz) / stepC), vw = cols + 1;
        const gi = (i, j) => Math.min(cz + j * stepC, z1) * nx + Math.min(cx + i * stepC, x1);
        const index = [];
        for (let j = 0; j < rows; j++) {
          for (let i = 0; i < cols; i++) {
            if (Math.min(E[gi(i, j)], E[gi(i + 1, j)], E[gi(i, j + 1)], E[gi(i + 1, j + 1)]) > 9) continue;
            const a = j * vw + i, b = a + vw;
            index.push(a, b + 1, b, a, a + 1, b + 1);
          }
        }
        if (!index.length) continue;
        const count = vw * (rows + 1);
        const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
        for (let j = 0; j <= rows; j++) {
          for (let i = 0; i <= cols; i++) {
            const g = gi(i, j), gxI = g % nx, gzI = (g / nx) | 0, v = j * vw + i;
            pos[v * 3] = gxI * cell; pos[v * 3 + 1] = C[g]; pos[v * 3 + 2] = gzI * cell;
            const xa = gxI > 0 ? g - 1 : g, xb = gxI < nx - 1 ? g + 1 : g, za = gzI > 0 ? g - nx : g, zb = gzI < nz - 1 ? g + nx : g;
            const sx = (C[xb] - C[xa]) / ((xb - xa) * cell), sz = (C[zb] - C[za]) / (((zb - za) / nx) * cell);
            const inv = 1 / Math.sqrt(sx * sx + 1 + sz * sz);
            nor[v * 3] = sx * inv; nor[v * 3 + 1] = -inv; nor[v * 3 + 2] = sz * inv;
            uv[v * 2] = gxI * cell * uvScale; uv[v * 2 + 1] = gzI * cell * uvScale;
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1));
        geo.computeBoundingSphere();
        geo.computeBoundingBox();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = 'terrainCeiling';
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
        tris += index.length / 3;
      }
    }
    return tris;
  }

  /** Free every GPU resource this terrain created (shared ground textures stay alive). */
  dispose() {
    if (this.group) {
      this.group.traverse((o) => o.geometry?.dispose());
      this.group.removeFromParent();
      this.group = null;
    }
    this._material?.dispose();
    this._ceilingMaterial?.dispose();
    for (const t of this._ownTextures) t.dispose();
    this._ownTextures.length = 0;
    this._material = this._ceilingMaterial = null;
  }
}

/**
 * Generate the terrain data of a chapter (no meshes yet; call terrain.buildMeshes()).
 * @param {object} chapterDef
 * @returns {Terrain}
 */
export function createTerrain(chapterDef) {
  return new Terrain(normalizeTerrain(chapterDef)).generate();
}
