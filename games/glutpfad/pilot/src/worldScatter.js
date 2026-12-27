// What stands where in the realistic world: instanced crowds with distance and view culling, merged fixed things, the
// painted map of the ground and the scatter of trees and plants. All of it follows the height field and colliders of the level.
import * as THREE from '../../src/three.js';

export const makeRandom = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lattice = (x, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Value noise 0…1; `wrap` repeats after so many cells. */
export function noise(x, z, s = 0, wrap = 0) {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = (n) => (wrap ? ((n % wrap) + wrap) % wrap : n);
  const a = lattice(w(i), w(j), s), b = lattice(w(i + 1), w(j), s), c = lattice(w(i), w(j + 1), s), d = lattice(w(i + 1), w(j + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Vertex buffers of a part of world.glb. */
export function baseGeometry(part, Geo = THREE.InstancedBufferGeometry) {
  const g = new Geo(), n = part.pos.length / 3, layer = new Float32Array(n), wind = new Float32Array(n);
  for (let i = 0; i < n; i++) { layer[i] = part.dat[i * 4]; wind[i] = part.dat[i * 4 + 1] / 255; }
  g.setAttribute('position', new THREE.BufferAttribute(part.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(part.nor, 3));
  g.setAttribute('aUv', new THREE.BufferAttribute(part.uv, 2));
  g.setAttribute('aCol', new THREE.BufferAttribute(part.col, 4, true));
  if (part.solid !== false) g.setAttribute('aLayer', new THREE.BufferAttribute(layer, 1));
  g.setAttribute('aWind', new THREE.BufferAttribute(wind, 1));
  g.setIndex(new THREE.BufferAttribute(part.index, 1));
  return g;
}

/** One draw call for many copies: begin(), push(item, fade)…, end(). iA = x, y, z, scale; iB = cos, sin, tint, fade (or seed). */
export class Crowd {
  constructor(geometry, material, cap, name, tiles = false) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = geometry.index;
    for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.a); g.setAttribute('iB', this.b);
    if (tiles) { this.u = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); this.u.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iU', this.u); }      // another picture of the atlas on the same shape
    g.instanceCount = 0;
    this.cap = cap; this.n = 0;
    this.tris = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = `real:${name}`; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.mesh.receiveShadow = true;
  }
  /** Draw into the shadow map only. */
  shadowOnly(depth) {
    const { mesh } = this, g = mesh.geometry;
    mesh.castShadow = true; mesh.receiveShadow = false; mesh.customDepthMaterial = depth;
    mesh.onBeforeShadow = (r, o, camera, shadowCamera) => {      // `side`: distance of every copy (ascending) from the line that runs through `from` towards the sun; small shadow maps need the near ones only
      let n = this.n;
      const { side, from } = this;
      if (side && shadowCamera?.isOrthographicCamera) {
        const e = shadowCamera.matrixWorld.elements, lim = Math.abs((e[12] - from.x) * from.px + (e[14] - from.z) * from.pz) + (shadowCamera.right - shadowCamera.left) / 2 / (shadowCamera.zoom || 1) * 1.42 + 6;
        let a = 0; while (a < n) { const m = (a + n) >> 1; if (side[m] <= lim) a = m + 1; else n = m; }
      }
      g.instanceCount = n;
    };
    mesh.onAfterShadow = () => { g.instanceCount = 0; };
    this.hidden = true;
    return this;
  }
  begin() { this.n = 0; }
  push(p, fade, tile) {
    const i = this.n * 4, a = this.a.array, b = this.b.array;
    if (this.n >= this.cap) return;
    a[i] = p.x; a[i + 1] = p.y; a[i + 2] = p.z; a[i + 3] = p.s;
    b[i] = p.c; b[i + 1] = p.q; b[i + 2] = p.t; b[i + 3] = fade;
    if (tile) { this.u.array[this.n * 2] = tile[0]; this.u.array[this.n * 2 + 1] = tile[1]; }
    this.n++;
  }
  end() {
    const { mesh, n } = this;
    for (const at of [this.a, this.b]) { at.clearUpdateRanges(); if (n) { at.addUpdateRange(0, n * 4); at.needsUpdate = true; } }
    if (this.u && n) { this.u.clearUpdateRanges(); this.u.addUpdateRange(0, n * 2); this.u.needsUpdate = true; }
    mesh.geometry.instanceCount = this.hidden ? 0 : n;
    mesh.visible = n > 0;
  }
  dispose() { this.mesh.geometry.dispose(); }
}

const _n = new THREE.Vector3();
export const item = (x, y, z, yaw, s, t = 1, extra) => ({ x, y, z, s, c: Math.cos(yaw), q: Math.sin(yaw), t, ...extra });

/** Leaves and wood in one mesh for the middle distance: the wood borrows a plain brown spot of the plant atlas. */
export function together(leaf, wood, spot) {
  const n = leaf.pos.length / 3, m = wood.pos.length / 3, join = (a, b, T = a.constructor) => { const o = new T(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  const uv = new Float32Array(m * 2), col = new Uint8Array(m * 4), index = Uint32Array.from(wood.index, (i) => i + n);
  for (let i = 0; i < m; i++) { uv[i * 2] = spot[0] + (Math.abs((wood.uv[i * 2] * 2 + 100) % 2 - 1) - 0.5) * spot[5]; uv[i * 2 + 1] = spot[1] + (Math.abs((wood.uv[i * 2 + 1] + 100) % 2 - 1) - 0.5) * spot[6]; for (let k = 0; k < 4; k++) col[i * 4 + k] = wood.col[i * 4 + k] * (k < 3 ? spot[2 + k] : 1); }
  return { pos: join(leaf.pos, wood.pos), nor: join(leaf.nor, wood.nor), uv: join(leaf.uv, uv), col: join(leaf.col, col), dat: join(leaf.dat, new Uint8Array(m * 4)), index: join(leaf.index, index, n + m > 65535 ? Uint32Array : Uint16Array) };
}

/** Collects copies of parts into one fixed mesh. `warp(p)` may move the finished world positions (slopes). */
export class Merge {
  constructor() { this.list = []; this.nv = 0; this.ni = 0; }
  add(part, matrix, { warp, tint = 1, foot = false } = {}) { if (part) { this.list.push({ part, matrix: matrix.clone(), warp, tint, foot }); this.nv += part.pos.length / 3; this.ni += part.index.length; } return this; }
  /** @param pieces remember where every copy begins in the index (then `mesh.userData.pieces` = [[start, count]…]) */
  build(material, name, pieces = false) {
    const { nv } = this, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Uint8Array(nv * 4), dat = new Uint8Array(nv * 4), index = new (nv > 65535 ? Uint32Array : Uint16Array)(this.ni);
    let v = 0, k = 0;
    const spans = [];
    const p = new THREE.Vector3(), q = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const { part, matrix, warp, tint, foot } of this.list) {
      const n = part.pos.length / 3;
      spans.push([k, part.index.length]);
      nm.getNormalMatrix(matrix);
      for (let i = 0; i < n; i++) {
        p.fromArray(part.pos, i * 3); const ly = p.y, lz = p.z; p.applyMatrix4(matrix); warp?.(p, ly, lz);
        q.fromArray(part.nor, i * 3).applyMatrix3(nm).normalize();
        p.toArray(pos, (v + i) * 3); q.toArray(nor, (v + i) * 3);
        for (let c = 0; c < 3; c++) col[(v + i) * 4 + c] = Math.min(255, part.col[i * 4 + c] * (tint.length ? tint[c] * (1 + (tint[c + 3] - 1) * Math.max(0, q.y) ** 2) : tint));
        col[(v + i) * 4 + 3] = foot ? Math.min(255, Math.max(0, (p.y - matrix.elements[13]) * 63.75)) : part.col[i * 4 + 3];      // rocks: height above their foot
      }
      uv.set(part.uv, v * 2); dat.set(part.dat, v * 4);
      for (let i = 0; i < part.index.length; i++) index[k + i] = part.index[i] + v;
      v += n; k += part.index.length;
    }
    const g = baseGeometry({ pos, nor, uv, col, dat, index }, THREE.BufferGeometry);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = `real:${name}`; mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    if (pieces) mesh.userData.pieces = spans;
    return mesh;
  }
}

// ───────────────────────────────────────────── the painted map ─────────────────────────────────────────────

/** Two maps over the level: tMask (path, mud, forest litter, repeating noise) and tLit (light of windows, occlusion). */
export function paintMaps(level, { lamps, houses, trees, dirt }) {
  const [sx, sz] = level.size, res = 0.5, w = Math.round(sx / res), h = Math.round(sz / res);
  const mask = new Uint8Array(w * h * 4), lit = new Uint8Array(w * h * 4), ao = new Float32Array(w * h).fill(1), warm = new Float32Array(w * h), T = level.terrain;
  const each = (x, z, r, fn) => {
    for (let j = Math.max(0, Math.floor((z - r) / res)); j <= Math.min(h - 1, (z + r) / res); j++) for (let i = Math.max(0, Math.floor((x - r) / res)); i <= Math.min(w - 1, (x + r) / res); i++) fn(j * w + i, (i + 0.5) * res, (j + 0.5) * res);
  };
  for (const t of trees) each(t.x, t.z, 3.4 * t.s, (k, x, z) => { ao[k] *= 1 - (t.k < 3 ? 0.55 : 0.42) * smooth(3.4 * t.s, 0.2, Math.hypot(x - t.x, z - t.z)); });
  for (const o of houses) each(o.x, o.z, 8, (k, x, z) => {
    const dx = x - o.x, dz = z - o.z, lx = dx * o.c - dz * o.q, lz = dx * o.q + dz * o.c, d = Math.hypot(Math.max(0, Math.abs(lx) - o.w / 2), Math.max(0, Math.abs(lz) - o.d / 2));
    ao[k] *= 1 - 0.66 * smooth(2.4, 0, d);
  });
  for (const c of level.props.colliders) {
    if (c.r !== undefined) { if (c.h !== 6) each(c.x, c.z, c.r + 0.9, (k, x, z) => { ao[k] *= 1 - 0.5 * smooth(c.r + 0.9, c.r * 0.7, Math.hypot(x - c.x, z - c.z)); }); } else if (c.h < 6) {
      const ex = c.x2 - c.x1, ez = c.z2 - c.z1, l2 = ex * ex + ez * ez || 1, r = c.thick / 2 + (c.h > 1.2 ? 1.1 : 0.4);
      each((c.x1 + c.x2) / 2, (c.z1 + c.z2) / 2, Math.sqrt(l2) / 2 + r, (k, x, z) => { const t = clamp01(((x - c.x1) * ex + (z - c.z1) * ez) / l2), d = Math.hypot(x - c.x1 - ex * t, z - c.z1 - ez * t); ao[k] *= 1 - (c.h > 1.2 ? 0.55 : 0.18) * smooth(r, c.thick * 0.3, d); });
    }
  }
  for (const l of lamps) each(l.x, l.z, l.r, (k, x, z) => {
    const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz), f = l.nx === undefined ? 1 : clamp01(0.25 + (dx * l.nx + dz * l.nz) / (d + 0.3));
    warm[k] += l.k * f * f * smooth(l.r, 0, d) ** 1.5;
  });
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (i + 0.5) * res, z = (j + 0.5) * res, k = j * w + i, u = (i + 0.5) / w, v = (j + 0.5) / h;
    const e = T.edgeAt(x, z), pd = T.pathDistance(x, z);
    let path = smooth(2.5, 1.1, pd + (noise(x / 2.7, z / 2.7, 5) - 0.5) * 1.5) * 0.95;
    for (const d of dirt) path = Math.max(path, d.k * smooth(d.r, d.r * 0.45, Math.hypot(x - d.x, z - d.z) + (noise(x / 3.1, z / 3.1, 9) - 0.5) * d.r * 0.55));
    const rut = Math.exp(-(((Math.abs(pd + (noise(x / 9, z / 9, 21) - 0.5) * 0.5) - 0.78) / 0.24) ** 2)) * smooth(0.36, 0.62, noise(x / 5, z / 5, 31));
    let mud = Math.max(rut * 0.74, smooth(0.66, 0.82, noise(x / 6, z / 6, 41)) * path * 0.75);
    for (const o of houses) mud *= smooth(4.4, 6.2, Math.hypot(x - o.x, z - o.z));
    const litter = smooth(-3.2, 2.2, e + (noise(x / 4, z / 4, 51) - 0.5) * 4) * (0.65 + 0.5 * noise(x / 7, z / 7, 61));
    mask[k * 4] = path * 255; mask[k * 4 + 1] = clamp01(mud) * 255; mask[k * 4 + 2] = clamp01(litter) * 255;
    mask[k * 4 + 3] = clamp01(0.5 + (noise(u * 8, v * 8, 71, 8) * 0.55 + noise(u * 16, v * 16, 72, 16) * 0.28 + noise(u * 34, v * 34, 73, 34) * 0.17 - 0.5) * 1.9) * 255;
    lit[k * 4] = clamp01(warm[k]) * 255; lit[k * 4 + 1] = clamp01(ao[k] * (1 - 0.30 * smooth(0, 6, e))) * 255; lit[k * 4 + 3] = 255;
  }
  const tex = (data) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
  const at = (data, c) => (x, z) => data[(Math.min(h - 1, Math.max(0, Math.floor(z / res))) * w + Math.min(w - 1, Math.max(0, Math.floor(x / res)))) * 4 + c] / 255;
  return { mask: tex(mask), lit: tex(lit), path: at(mask, 0), mud: at(mask, 1), litter: at(mask, 2) };
}

// ───────────────────────────────────────────── scatter ─────────────────────────────────────────────

/** Distance to the nearest collider, for keeping plants out of things. */
export function clearance(level) {
  const cs = level.props.colliders;
  return (x, z) => {
    let best = 99;
    for (const c of cs) {
      let d;
      if (c.r !== undefined) d = Math.hypot(x - c.x, z - c.z) - Math.min(c.r, c.h === 6 ? 0.5 : c.r);
      else { const ex = c.x2 - c.x1, ez = c.z2 - c.z1, t = clamp01(((x - c.x1) * ex + (z - c.z1) * ez) / (ex * ex + ez * ez || 1)); d = Math.hypot(x - c.x1 - ex * t, z - c.z1 - ez * t) - c.thick / 2; }
      if (d < best) best = d;
    }
    return best;
  };
}

/** Trees: the ones of the level where they stand, and a real forest beyond the rim. k: 0, 1, 2 firs, 3 slender broadleaf, 4 low oak, 5 tall oak. */
export function plantTrees(level, houses) {
  const rnd = makeRandom(77), T = level.terrain, out = [], [sx, sz] = level.size;
  const nearHouse = (x, z, r) => houses.some((o) => Math.hypot(x - o.x, z - o.z) < r);
  const put = (x, z, k, s) => out.push(item(x, T.heightAt(x, z) - 0.06, z, rnd() * 6.283, s, 0.86 + rnd() * 0.28, { k, e: T.edgeAt(x, z) }));
  for (const c of level.props.colliders) {
    if (c.h !== 6) continue;
    const s = c.r / 0.62, fir = T.edgeAt(c.x, c.z) > 1.5 && noise(c.x / 14, c.z / 14, 3) > 0.42;
    const r = rnd();
    put(c.x, c.z, fir ? (r < 0.5 ? 0 : 1) : s > 1.02 ? (r < 0.5 ? 4 : 5) : r < 0.55 ? 3 : 5, (fir ? 0.86 : 0.92) * s * (0.92 + rnd() * 0.16));
  }
  const step = 3.3, fixed = out.length;
  for (let j = 1; j * step < sz; j++) for (let i = 1; i * step < sx; i++) {
    const x = (i + (rnd() - 0.5) * 0.9) * step, z = (j + (rnd() - 0.5) * 0.9) * step, e = T.edgeAt(x, z), r = rnd(), r2 = rnd();
    if (e < 2.4 || e > 52 || x < 1 || z < 1 || x > sx - 1 || z > sz - 1 || nearHouse(x, z, 7.5) || T.normalAt(x, z, _n).y < 0.60) continue;
    const dens = 0.30 + 0.95 * noise(x / 13, z / 13, 7) * smooth(1.5, 7, e);
    if (r > dens) continue;
    let ok = true;
    for (let n = 0; n < fixed && ok; n++) if (Math.hypot(out[n].x - x, out[n].z - z) < 2.6) ok = false;
    if (!ok) continue;
    const fir = noise(x / 17, z / 17, 3) + (e > 12 ? 0.25 : 0) > 0.40;
    put(x, z, fir ? (r2 < 0.42 ? 0 : r2 < 0.80 ? 1 : 2) : r2 < 0.50 ? 3 : r2 < 0.68 ? 4 : 5, fir ? 0.58 + rnd() * 0.60 : 0.66 + rnd() * 0.55);
  }
  return out;
}

const CELL = 8;
/** Ground cover: { grass: Map(cell → items), plants: items with kind }. */
export function plantCover(level, maps, clear, houses) {
  const rnd = makeRandom(991), T = level.terrain, [sx, sz] = level.size, cells = new Map(), plants = [], litter = [];
  const step = 0.33;
  const cellAt = (px, pz) => { const id = Math.floor(px / CELL) + Math.floor(pz / CELL) * 1000; if (!cells.has(id)) cells.set(id, { x: (Math.floor(px / CELL) + 0.5) * CELL, z: (Math.floor(pz / CELL) + 0.5) * CELL, y: T.heightAt(px, pz), list: [] }); return cells.get(id); };
  const tuft = (x, z, v, s) => cellAt(x, z).list.push(item(x, T.heightAt(x, z) - 0.03, z, rnd() * 6.283, s, 0.85 + rnd() * 0.3, { r: 0.12 + rnd() * 0.45, v }));
  for (let z = step; z < sz; z += step) for (let x = step; x < sx; x += step) {
    const e = T.edgeAt(x, z);
    if (e > 13) continue;
    const px = x + (rnd() - 0.5) * step, pz = z + (rnd() - 0.5) * step, a = rnd(), b = rnd(), c = rnd(), d = rnd();
    const p = maps.path(px, pz), m = maps.mud(px, pz), l = maps.litter(px, pz), clump = noise(px / 2.3, pz / 2.3, 13), patch = noise(px / 8, pz / 8, 14);
    const keep = (1 - smooth(0.10, 0.80, p)) * (1 - m) * (1 - 0.72 * l) * (0.62 + 0.8 * smooth(0.25, 0.7, clump * 0.6 + patch * 0.4));
    if (a > keep || clear(px, pz) < 0.12 || (e > 0 && T.normalAt(px, pz, _n).y < 0.76)) continue;
    // species grow in their own patches: high grass, last year's grass, short turf where people walk, clover, fresh grass between
    const high = noise(px / 11, pz / 11, 17), dry = noise(px / 9, pz / 9, 19), cl = noise(px / 3.4, pz / 3.4, 29), near = smooth(0.02, 0.30, p);
    let v = 0;
    if (near > 0.25 + 0.5 * c || patch < 0.26) v = 3; else if (cl > 0.77) v = 4; else if (high > 0.56 + 0.2 * (d - 0.5)) v = b < 0.45 ? 1 : 0; else if (dry > 0.67 + 0.3 * (d - 0.5)) v = 2; else if (d < 0.16) v = 3;
    const s = (v === 1 ? 0.62 + 0.42 * high : v === 2 ? 0.58 + 0.34 * patch : v === 3 ? 0.55 + 0.25 * (1 - b) : v === 4 ? 0.40 + 0.28 * cl : 0.62 + 0.36 * patch) * (0.78 + 0.44 * clump) * (1 - 0.40 * near);
    cellAt(px, pz).list.push(item(px, T.heightAt(px, pz) - 0.03, pz, c * 6.283, s, 0.78 + d * 0.40, { r: b * 0.999, v, far: v < 3 && a < 0.42 * keep }));
  }
  // single plants: kinds fern, bushA, bushB, weed0, weed1, dand0, dand1
  const put = (kind, x, z, s, t = 1) => { plants.push(item(x, T.heightAt(x, z) - 0.03, z, rnd() * 6.283, s, t * (0.85 + rnd() * 0.3), { kind })); };
  for (let z = 1; z < sz; z += 1.25) for (let x = 1; x < sx; x += 1.25) {
    const px = x + (rnd() - 0.5) * 1.2, pz = z + (rnd() - 0.5) * 1.2, e = T.edgeAt(px, pz), r = rnd(), r2 = rnd();
    if (e > 24 || T.normalAt(px, pz, _n).y < 0.80 || clear(px, pz) < 0.55 || houses.some((o) => Math.hypot(px - o.x, pz - o.z) < 5)) continue;
    const p = maps.path(px, pz), wood = noise(px / 6, pz / 6, 23);
    if (e > -2.2 && p < 0.2) {
      if (r < 0.34 * smooth(-2.2, 1.5, e) * smooth(0.32, 0.6, wood)) put('fern', px, pz, 0.7 + r2 * 0.65);
      else if (e > -0.6 && r > 0.90 - 0.10 * wood) put(r2 < 0.6 ? 'bushA' : 'bushB', px, pz, 0.45 + rnd() * 0.55, 0.9);
    }
    if (e < 3 && p < 0.72 && r2 < 0.42) { const q = rnd(); put(q < 0.32 ? 'weed0' : q < 0.6 ? 'weed1' : q < 0.82 ? 'dand0' : 'dand1', px + rnd() - 0.5, pz + rnd() - 0.5, 0.75 + rnd() * 0.6, 1); }
  }
  // flowers in drifts, nettles by walls and fences, fallen leaves under trees and twigs anywhere
  for (let z = 1; z < sz; z += 0.9) for (let x = 1; x < sx; x += 0.9) {
    const px = x + rnd() - 0.5, pz = z + rnd() - 0.5, e = T.edgeAt(px, pz), r = rnd(), r2 = rnd();
    if (e > 9 || T.normalAt(px, pz, _n).y < 0.86) continue;
    const p = maps.path(px, pz), m = maps.mud(px, pz), l = maps.litter(px, pz), room = clear(px, pz);
    if (room > 0.3 && p < 0.25 && e < 2) { const drift = noise(px / 7, pz / 7, 37); if (drift > 0.66 && r < 0.3) tuft(px, pz, 5, 0.62 + r2 * 0.4); else if (room < 1.3 && room > 0.35 && r < 0.42) tuft(px, pz, 6, 0.75 + r2 * 0.6); }
    if (room > 0.35 && _n.y > 0.965) { const want = 0.05 + 0.75 * l + 0.10 * noise(px / 5, pz / 5, 43); if (r2 < want * 0.75 && m < 0.4) litter.push(item(px, T.heightAt(px, pz) - 0.004, pz, rnd() * 6.283, 0.65 + rnd() * 0.6, 0.75 + rnd() * 0.4, { k: rnd() < 0.72 ? 0 : 1 })); }
  }
  return { cells: [...cells.values()], plants, litter };
}
