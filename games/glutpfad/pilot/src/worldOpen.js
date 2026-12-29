// What the open countries share (chapter 3, fen: worldMarsh.js · chapter 4, heath: worldHeath.js), loaded only there: planks that carry,
// hills that can be lowered, tall plants of their own picture, the air (drifting veils, rain, flying leaves).
//   openGround(level, { water, flat })   once per level, before anything is built on it; see there what `level` can do afterwards
//   loadFen() → texture of assets/world/fen.webp (tools/world_fen.py) · tuft(tile, …) → part · new Field(…) sown and drawn by cells
//   createAir({ H, own, group, … }) → { update(dt, camera, fog, mist) } · AIR.uRain 0…1
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { leafMaterial, pick, U } from './worldMaterials.js';
import { baseGeometry, clamp01, Crowd, makeRandom, smooth } from './worldScatter.js';

const mix = (a, b, t) => a + (b - a) * t;

// ───────────────────────────────────────────── ground ─────────────────────────────────────────────

/** Neighbouring pieces of the ground (one north of the other) as one: half the draw calls where the view is wide. → [{ name, geometry }] */
export function joinGround(children, own) {
  const rows = new Map(), out = [];
  for (const c of children) if (c.name === 'terrainChunk') { const b = c.geometry.boundingBox ?? (c.geometry.computeBoundingBox(), c.geometry.boundingBox), k = Math.round(b.min.x); if (!rows.has(k)) rows.set(k, []); rows.get(k).push([b.min.z, c]); }
  for (const list of rows.values()) {
    list.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < list.length; i += 2) {
      const pair = list.slice(i, i + 2).map(([, c]) => c.geometry); if (pair.length < 2) { out.push(list[i][1]); continue; }
      const g = own(new THREE.BufferGeometry()), n = pair[0].attributes.position.count, index = [...pair[0].index.array, ...Array.from(pair[1].index.array, (v) => v + n)];
      for (const k in pair[0].attributes) { const [a, b] = pair.map((p) => p.attributes[k]), all = new a.array.constructor(a.array.length + b.array.length); all.set(a.array); all.set(b.array, a.array.length); g.setAttribute(k, new THREE.BufferAttribute(all, a.itemSize, a.normalized)); }
      g.setIndex(index); g.computeBoundingSphere(); g.computeBoundingBox(); out.push({ name: 'terrainChunk', geometry: g });
    }
  }
  return out;
}

/** For every corner of the ground the height of the nearest walkable one, smoothed: what the country would be like without its walls. */
function footOf({ nx, nz, heights: H, edge: E }) {
  const n = nx * nz, near = new Float32Array(n).fill(1e9), from = new Int32Array(n), D = Math.SQRT2, out = new Float32Array(n), tmp = new Float32Array(n);
  for (let k = 0; k < n; k++) if (E[k] <= 0.4) { near[k] = 0; from[k] = k; }
  const ask = (k, o, d) => { if (near[o] + d < near[k]) { near[k] = near[o] + d; from[k] = from[o]; } };
  for (let r = 0; r < 2; r++) {
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (i) ask(k, k - 1, 1); if (j) { ask(k, k - nx, 1); if (i) ask(k, k - nx - 1, D); if (i < nx - 1) ask(k, k - nx + 1, D); } }
    for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (i < nx - 1) ask(k, k + 1, 1); if (j < nz - 1) { ask(k, k + nx, 1); if (i < nx - 1) ask(k, k + nx + 1, D); if (i) ask(k, k + nx - 1, D); } }
  }
  for (let k = 0; k < n; k++) out[k] = H[from[k]];
  for (let r = 0; r < 14; r++) { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; tmp[k] = near[k] ? (out[k] * 2 + out[i ? k - 1 : k] + out[i < nx - 1 ? k + 1 : k] + out[j ? k - nx : k] + out[j < nz - 1 ? k + nx : k]) / 6 : out[k]; } out.set(tmp); }
  return out;
}

/**
 * The game lets people wade 0.3 m deep where planks lead over water; here they stand on the planks. After this call
 *   level.terrain.groundAt(x, z)  the ground (or bed) itself · level.heightAt(x, z)  where feet stand: top of the planks, else the ground
 *   level.decks = [{ type, from, to, half, y(t), on() }] · level.addDeck({ type, from, to, half, y })
 * A bridge carries only while it is down. `water`: height of all water (the game's own level is higher), `flat`: share that is left of the hills beyond the rim.
 * `flat` as a function (x, z, metres beyond the rim) → share, for a country that climbs: the hills then shrink towards the height of the nearest walkable ground; below 0 the land falls away.
 * Everything hangs on this one level (its terrain object), so it goes with it; a second call does nothing.
 */
export function openGround(level, { water = null, flat = 1, lift = 0.33 } = {}) {
  const T = level.terrain; if (T.groundAt) return;
  const { nx, nz, cell, heights: H, normals: N, edge: E } = T, ground = Object.getPrototypeOf(T).heightAt.bind(T), base = (water ?? 0) + 0.55;
  if (flat < 1 || flat.call) {
    const low = flat.call ? footOf(T) : null;
    for (let i = 0; i < H.length; i++) if (E[i] > 0.4) { const b = low ? low[i] : base; H[i] = b + (H[i] - b) * mix(1, low ? flat((i % nx) * cell, Math.floor(i / nx) * cell, E[i]) : flat, smooth(0.4, 4.5, E[i])); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, a = i ? k - 1 : k, b = i < nx - 1 ? k + 1 : k, c = j ? k - nx : k, d = j < nz - 1 ? k + nx : k, gx = (H[b] - H[a]) / ((b - a) * cell), gz = (H[d] - H[c]) / ((d - c) / nx * cell), l = 1 / Math.sqrt(1 + gx * gx + gz * gz); N[k * 3] = -gx * l; N[k * 3 + 1] = l; N[k * 3 + 2] = -gz * l; }
    for (const c of T.group.children) if (c.name === 'terrainChunk') {
      const p = c.geometry.attributes.position, n = c.geometry.attributes.normal;
      for (let v = 0; v < p.count; v++) { const k = Math.round(p.getZ(v) / cell) * nx + Math.round(p.getX(v) / cell); p.setY(v, H[k]); n.setXYZ(v, N[k * 3], N[k * 3 + 1], N[k * 3 + 2]); }
      p.needsUpdate = n.needsUpdate = true; c.geometry.computeBoundingSphere(); c.geometry.computeBoundingBox();
    }
  }
  if (water !== null) { for (let i = 0; i < H.length; i++) if (T.wetMask[i]) { T.waterY[i] = water; T.waterDepth[i] = water - H[i]; } T.waterLevel = level.waterLevel = water; }
  T.groundAt = ground;
  const cells = new Map(), key = (x, z) => (x >> 2) + (z >> 2) * 1024, decks = level.decks = [];
  const over = (x, z) => {                                           // → [height, how much of it] or null
    const list = cells.get(key(x, z)); if (!list) return null;
    let best = null;
    for (const d of list) {
      const dx = x - d.from[0], dz = z - d.from[1], s = (dx * d.ux + dz * d.uz) / d.len, q = Math.abs(dx * d.uz - dz * d.ux);
      if (s < 0 || s > 1 || q > d.half + 0.25 || !d.on()) continue;
      const k = smooth(d.half + 0.25, d.half, q), y = d.y(s); if (!best || k > best[1] || (k === best[1] && y > best[0])) best = [y, k];
    }
    return best;
  };
  T.heightAt = (x, z) => { const g = ground(x, z), d = over(x, z); return d && d[0] > g ? mix(g, d[0], d[1]) : g; };
  const deep = Object.getPrototypeOf(T).waterDepthAt.bind(T); T.waterDepthAt = (x, z) => { const d = over(x, z); return d && d[1] > 0.5 ? 0 : deep(x, z); };
  /** Metres to the nearest planks (99 = none near), whether a bridge is up or down. */
  level.toDeck = (x, z) => { let best = 99; for (const d of decks) { const dx = x - d.from[0], dz = z - d.from[1], s = clamp01((dx * d.ux + dz * d.uz) / d.len) * d.len; best = Math.min(best, Math.hypot(dx - d.ux * s, dz - d.uz * s) - d.half); } return best; };
  level.addDeck = ({ type = 'dock', from, to, half = 0.95, y, on = () => true }) => {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]), d = { type, from, to, half, on, len, ux: (to[0] - from[0]) / len, uz: (to[1] - from[1]) / len, y: typeof y === 'number' ? () => y : y };
    decks.push(d);
    const seen = new Set(); for (let s = 0; s <= len; s += 1) for (let q = -half - 1; q <= half + 1; q += 0.5) seen.add(key(from[0] + d.ux * s + d.uz * q, from[1] + d.uz * s - d.ux * q));
    for (const k of seen) { if (!cells.has(k)) cells.set(k, []); cells.get(k).push(d); }
    return d;
  };
  if (water === null) return;
  /** Height of planks along a line: over the ground and over the water, without steps. */
  const run = (from, to) => { const n = 24, h = Array.from({ length: n + 1 }, (_, i) => Math.max(ground(mix(from[0], to[0], i / n), mix(from[1], to[1], i / n)) + 0.06, water + lift)), s = h.map((v, i) => { let a = 0, w = 0; for (let k = -3; k <= 3; k++) { const j = Math.min(n, Math.max(0, i + k)); a += h[j]; w++; } return Math.max(v, a / w); }); return (t) => { const x = clamp01(t) * n, i = Math.min(n - 1, Math.floor(x)); return mix(s[i], s[i + 1], x - i); }; };
  for (const p of level.chapter.props ?? []) {
    if (p.type === 'rope_bridge') level.addDeck({ type: p.type, from: p.from, to: p.to, half: 0.95, y: run(p.from, p.to) });
    else if (p.type === 'bridge') { const a = typeof p.at === 'string' ? level.chapter.pois[p.at] : p.at, yaw = p.rot ?? 0, h = Math.max(6, p.length ?? 12) / 2, from = [a[0] - Math.sin(yaw) * h, a[1] - Math.cos(yaw) * h], to = [a[0] + Math.sin(yaw) * h, a[1] + Math.cos(yaw) * h]; level.addDeck({ type: p.type, from, to, half: Math.max(2.4, p.width ?? 3.4) / 2, y: run(from, to), on: () => level.objects?.[p.id]?.state?.down !== false }); }
  }
}

// ───────────────────────────────────────────── plants ─────────────────────────────────────────────

let picture = null;
export async function loadFen() {
  if (picture) return picture;
  const r = await fetch(new URL('../assets/world/fen.webp', import.meta.url).href); if (!r.ok) throw new Error(`fen.webp: ${r.status}`);
  const t = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (picture = t);
}
/** Crossing pictures of one plant. tile 0…7 of fen.webp; w, h in metres; cards: how many; rows: bends of a card; out: how far its top leans away. */
export function tuft(tile, w, h, cards, { rows = 2, out = 0.16, wind = 0.5, tint = [1, 1, 1], foot = 0.5, up = 0.8, side = 0 } = {}) {
  const pos = [], nor = [], uv = [], col = [], dat = [], index = [], u0 = (tile % 4) / 4 + 0.002, v0 = (tile >> 2) / 2 + 0.004, rnd = makeRandom(tile * 7 + cards);
  for (let c = 0; c < cards; c++) {
    const a = (c + (rnd() - 0.5) * 0.3) / cards * Math.PI * (cards > 2 ? 2 : 1), sx = Math.cos(a), sz = Math.sin(a), nx = -sz, nz = sx, k = 0.88 + rnd() * 0.24, off = cards > 2 ? side + 0.06 * w : 0;
    for (let j = 0; j <= rows; j++) for (let i = 0; i < 2; i++) {
      const t = j / rows, x = (i - 0.5) * w * k, lean = off + out * w * t * t;
      pos.push(sx * x + nx * lean, h * k * t * (1 - 0.10 * out * t), sz * x + nz * lean); const l = Math.hypot(nx * 0.6, up, nz * 0.6); nor.push(nx * 0.6 / l, up / l, nz * 0.6 / l);
      uv.push(u0 + (c % 2 ? 1 - i : i) * 0.246, v0 + (1 - t) * 0.492); const s = 128 * mix(foot, 1.08, t ** 0.7); col.push(...tint.map((q) => Math.min(255, s * q)), 255); dat.push(0, 255 * wind * t ** 1.4, 0, 0);
    }
    for (let j = 0; j < rows; j++) { const p = c * (rows + 1) * 2 + j * 2; index.push(p, p + 1, p + 3, p, p + 3, p + 2); }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), col: new Uint8Array(col), dat: new Uint8Array(dat), index: new Uint16Array(index), tris: index.length / 3, solid: false };
}
export const fenMaterial = (own, through = 0.3) => own(leafMaterial('bush', through, false, picture));

/**
 * Plants of several kinds, sown cell by cell when a cell comes near. kinds: { name: { near: Crowd, far: Crowd, reach (share of the tier's `cover`), turn (metres where the coarse shape takes over) } }
 * sow(x0, z0, size, rnd, put(name, item)) fills one cell. arrange() returns true while cells are still missing.
 */
export class Field {
  constructor({ level, kinds, sow, size = 12, seed = 1 }) { Object.assign(this, { level, kinds, sow, size, seed }); this.cells = new Map(); this.crowds = [...new Set(Object.values(kinds).flatMap((k) => [k.near, k.far]))]; }
  cell(i, j) {
    const id = i + j * 1000; let c = this.cells.get(id); if (c) return c;
    const list = {}, rnd = makeRandom((i * 73856093) ^ (j * 19349663) ^ this.seed); let y = 0, n = 0;
    this.sow(i * this.size, j * this.size, this.size, rnd, (name, it) => { (list[name] ??= []).push(it); y += it.y; n++; });
    c = { list, n, y: n ? y / n : 0 }; this.cells.set(id, c); return c;
  }
  arrange(camera, cover, seen, patience = 4, coarse = false) {          // coarse: one shape only, half the draw calls
    const { size, kinds } = this, cx = camera.position.x, cz = camera.position.z, far = cover * Math.max(...Object.values(kinds).map((k) => k.reach)), span = Math.ceil(far / size), ci = Math.floor(cx / size), cj = Math.floor(cz / size), T = this.level.terrain, [sx, sz] = this.level.size, todo = [], until = performance.now() + patience;
    for (let j = -span; j <= span; j++) for (let i = -span; i <= span; i++) { const x = (ci + i + 0.5) * size, z = (cj + j + 0.5) * size, d = Math.hypot(x - cx, z - cz); if (d - size * 0.71 < far && x > 0 && z > 0 && x < sx && z < sz && T.edgeAt(x, z) < 26 && seen(x, T.heightAt(x, z) + 0.6, z, size * 0.75 + 1)) todo.push([d, ci + i, cj + j]); }
    todo.sort((a, b) => a[0] - b[0]); let late = false;
    for (const [, i, j] of todo) {
      if (!this.cells.has(i + j * 1000) && performance.now() > until) { late = true; continue; }
      const { list } = this.cell(i, j);
      for (const name in list) { const k = kinds[name]; if (coarse && k.rare) continue; const lim = cover * k.reach; for (const p of list[name]) { const d = Math.hypot(p.x - cx, p.z - cz) , r = lim * (0.55 + 0.45 * p.far); if (d < r) (d < k.turn && !coarse ? k.near : k.far).push(p, clamp01((r - d) / 4) || 0.01); } }
    }
    return late;
  }
}
/** A crowd for a plant part. */
export const plantCrowd = (own, group, part, mat, cap, name) => { const o = new Crowd(own(baseGeometry(part)), mat, cap, name); group.add(o.mesh); return o; };

// ───────────────────────────────────────────── air ─────────────────────────────────────────────

/** How much it rains now, 0…1 (water draws rings, the ground shines). */
export const AIR = { uRain: { value: 0 } };
const VEIL_VERT = /* glsl */`
attribute vec4 aHome; uniform float uTime; uniform vec3 uEye; uniform vec4 uSize; varying vec2 vQ; varying float vA; varying float vS;
void main() {
  vec3 to = uEye - aHome.xyz; float d = length(to.xz); vec3 n = vec3(to.x, 0.0, to.z) / max(d, 0.1), r = vec3(n.z, 0.0, -n.x);
  float s = 0.7 + 0.6 * fract(aHome.w * 7.3); vec3 p = aHome.xyz + r * position.x * uSize.x * s + vec3(0.0, (position.y + 0.5) * uSize.y * s - 0.3, 0.0);
  vQ = position.xy; vS = aHome.w; vA = smoothstep(uSize.z * 0.25, uSize.z, d) * smoothstep(uSize.w, uSize.w * 0.6, d);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const VEIL_FRAG = /* glsl */`
uniform sampler2D tMask; uniform float uTime; uniform vec3 uFog; uniform vec3 uGlow; uniform float uOn; varying vec2 vQ; varying float vA; varying float vS;
void main() {
  float n = texture2D(tMask, vec2(vQ.x * 0.42 + vS * 5.0 + uTime * 0.012, vQ.y * 0.16 + vS)).a, m = texture2D(tMask, vec2(vQ.x * 0.95 + vS * 9.0 - uTime * 0.017, vQ.y * 0.34 + 0.4)).a;
  float a = smoothstep(0.34, 0.80, n * 0.62 + m * 0.38) * smoothstep(0.5, 0.12, abs(vQ.x)) * smoothstep(-0.5, -0.30, vQ.y) * smoothstep(0.5, -0.25, vQ.y) * vA * uOn;
  gl_FragColor = vec4(uFog * 1.12 + uGlow, a * 0.55);
}`;
const RAIN_VERT = /* glsl */`
attribute vec4 aHome; uniform float uTime; uniform vec3 uEye; uniform float uOn; uniform vec2 uView; uniform vec2 uWind; varying vec2 vQ; varying float vA;
void main() {
  vec3 box = vec3(14.0, 9.0, 14.0), fall = vec3(uWind.x, -11.0 - 3.0 * aHome.w, uWind.y);
  vec3 p = mod(aHome.xyz * box + fall * uTime - uEye, box) - box * 0.5; p += uEye + vec3(0.0, 1.0, 0.0);
  float len = 0.20 + 0.20 * fract(aHome.w * 5.0); vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.0), b = projectionMatrix * viewMatrix * vec4(p + normalize(fall) * len, 1.0);
  vec4 c = position.y > 0.0 ? a : b; vec2 dir = normalize((a.xy / max(a.w, 0.05) - b.xy / max(b.w, 0.05)) * vec2(uView.x / uView.y, 1.0) + vec2(0.0, 0.0001)), side = vec2(-dir.y * uView.y / uView.x, dir.x);
  float px = max(1.3 / uView.y, 0.0035 / max(c.w, 0.1) * projectionMatrix[1][1]);
  vQ = position.xy * 2.0; vA = step(aHome.w, uOn) * smoothstep(0.8, 2.0, a.w) * smoothstep(8.0, 5.0, a.w) * step(0.1, min(a.w, b.w));
  gl_Position = c; gl_Position.xy += side * position.x * 2.0 * px * c.w; if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const RAIN_FRAG = 'varying vec2 vQ; varying float vA; uniform vec3 uFog; void main() { gl_FragColor = vec4(uFog * 1.5 + 0.02, (1.0 - vQ.x * vQ.x) * (0.55 + 0.45 * vQ.y) * vA * 0.55); }';
const LEAF_FLY_VERT = /* glsl */`
attribute vec4 aHome; uniform float uTime; uniform vec3 uEye; uniform float uOn; uniform vec2 uWind; varying vec2 vQ; varying float vA; varying float vS; varying float vN;
void main() {
  vec3 box = vec3(20.0, 6.0, 20.0); float s = aHome.w * 6.2831853, t = uTime * (0.8 + 0.4 * fract(aHome.w * 9.0));
  vec3 p = aHome.xyz * box + vec3(uWind.x, -0.55, uWind.y) * uTime * (0.6 + 0.8 * fract(aHome.w * 5.0)) + vec3(sin(t * 1.7 + s), 0.8 * sin(t * 2.3 + s * 2.0), cos(t * 1.3 + s)) * 0.7;
  p = mod(p - uEye, box) - box * 0.5 + uEye + vec3(0.0, 1.2, 0.0);
  float a = t * 5.0 + s, b = t * 3.1 + s * 3.0; vec3 u = vec3(cos(a), sin(a) * 0.6, sin(a) * 0.8), w = normalize(cross(u, vec3(sin(b), cos(b), 0.3)));
  vec4 v = viewMatrix * vec4(p + (u * position.x + w * position.y * 0.6) * 0.15, 1.0); vQ = position.xy * 2.0; vS = aHome.w; vN = 0.6 + 0.4 * abs(cross(u, w).y);
  vA = step(aHome.w, uOn) * smoothstep(1.0, 2.2, -v.z) * smoothstep(10.0, 7.5, -v.z); gl_Position = projectionMatrix * v; if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const LEAF_FLY_FRAG = 'varying vec2 vQ; varying float vA; varying float vS; varying float vN; uniform vec3 uFog; void main() { float r = abs(vQ.y) / max(0.001, 1.0 - vQ.x * vQ.x); if (r > 0.9 || vA < 0.5) discard; vec3 c = mix(vec3(0.17, 0.075, 0.02), vec3(0.25, 0.17, 0.05), fract(vS * 13.0)) * (0.7 + 0.5 * smoothstep(0.0, 0.2, r)); gl_FragColor = vec4(c * (uFog * 1.7 + 0.06) * vN, 1.0); }';

/** @param o { H, own, group, veil: [width, height, from, to (metres)], veils: number, wind: [x, z] of the rain, leaves: bool }; on(kind, much, mist) → { veil, rain, leaves } 0…1 */
export function createAir({ H, own, group, veil = [15, 3.2, 12, 52], veils: many = 18, wind = [1.6, -0.9], leaves = false, on }) {
  const quad = own(new THREE.PlaneGeometry(1, 1)), rnd = makeRandom(5), tone = { uFog: { value: new THREE.Color() }, uView: { value: new THREE.Vector2(844, 390) }, uWind: { value: new THREE.Vector2(...wind) } };
  const make = (name, n, vertexShader, fragmentShader, uniforms, order, solid = false) => {
    const g = own(new THREE.InstancedBufferGeometry()), at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(() => rnd()), 4); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('aHome', at); g.instanceCount = n;
    const m = own(new THREE.ShaderMaterial({ name: `real:${name}`, transparent: !solid, depthWrite: solid, side: THREE.DoubleSide, toneMapped: false, vertexShader, fragmentShader, uniforms: { ...pick('uTime', 'uEye', 'tMask'), ...tone, uOn: { value: 0 }, ...uniforms } })), mesh = new THREE.Mesh(g, m);
    mesh.name = `real:${name}`; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = order; group.add(mesh); return { mesh, at, u: m.uniforms, home: at.array.slice() };
  };
  const fogs = make('veils', many, VEIL_VERT, VEIL_FRAG, { uGlow: { value: new THREE.Color() }, uSize: { value: new THREE.Vector4(...veil) } }, 1150), rain = make('rain', 3000, RAIN_VERT, RAIN_FRAG, {}, 1200), fly = leaves ? make('leaves', 420, LEAF_FLY_VERT, LEAF_FLY_FRAG, {}, 5, true) : null;
  const box = veil[3] * 1.7, go = (u, to, dt, rate) => { u.value += (to - u.value) * Math.min(1, dt * rate); if (Math.abs(to - u.value) < 0.002) u.value = to; };
  let first = true;
  return { update(dt, camera, fog, mist) {
    for (const c of G.weather?.root?.children ?? []) if (c.layers.mask !== 0) c.layers.mask = 0;                // the game's own soft sprites stay out
    const w = on(G.weather?.kind ?? 'none', G.weather?.intensity ?? 1, mist), k = first ? 1e9 : dt; first = false;
    go(fogs.u.uOn, w.veil ?? 0, k, 0.6); go(rain.u.uOn, w.rain ?? 0, k, 0.8); AIR.uRain.value = rain.u.uOn.value; if (fly) go(fly.u.uOn, w.leaves ?? 0, k, 0.6);
    fogs.mesh.visible = fogs.u.uOn.value > 0.01; rain.mesh.visible = rain.u.uOn.value > 0.01; if (fly) fly.mesh.visible = fly.u.uOn.value > 0.01;
    const v = G.renderer?.three?.domElement; if (v) tone.uView.value.set(v.width, v.height); if (fog) tone.uFog.value.copy(fog.color); fogs.u.uGlow.value.copy(U.uSunNear.value).multiplyScalar(0.03);
    if (!fogs.mesh.visible) return;
    const p = camera.position, a = fogs.at.array, h = fogs.home, drift = U.uTime.value * 0.35; let moved = false;                    // banks wander slowly with the wind; one that leaves comes in again on the other side, where it is thin
    for (let i = 0; i < a.length; i += 4) { const wx = h[i] * box + drift, wz = h[i + 1] * box - drift * 0.6, x = wx + Math.round((p.x - wx) / box) * box, z = wz + Math.round((p.z - wz) / box) * box; if (Math.abs(a[i] - x) > 0.02 || Math.abs(a[i + 2] - z) > 0.02) { a[i] = x; a[i + 2] = z; a[i + 1] = H(x, z) + 0.3 * h[i + 2]; a[i + 3] = h[i + 3]; moved = true; } }
    if (moved) fogs.at.needsUpdate = true;
  } };
}
