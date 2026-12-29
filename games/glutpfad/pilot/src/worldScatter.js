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
  /** Many ready copies at once: arrays of iA, iB (and iU), the first n of them. */
  block(A, B, tiles, n) {
    n = Math.min(n, this.cap - this.n);
    if (n <= 0) return;
    this.a.array.set(n * 4 === A.length ? A : A.subarray(0, n * 4), this.n * 4); this.b.array.set(n * 4 === B.length ? B : B.subarray(0, n * 4), this.n * 4);
    if (tiles && this.u) this.u.array.set(n * 2 === tiles.length ? tiles : tiles.subarray(0, n * 2), this.n * 2);
    this.n += n;
  }
  /** Copy number k of such arrays; nothing is allocated. */
  one(A, B, tiles, k) {
    if (this.n >= this.cap) return;
    const a = this.a.array, b = this.b.array; let q = k * 4, i = this.n * 4;
    a[i] = A[q]; b[i++] = B[q++]; a[i] = A[q]; b[i++] = B[q++]; a[i] = A[q]; b[i++] = B[q++]; a[i] = A[q]; b[i] = B[q];
    if (tiles && this.u) { this.u.array[this.n * 2] = tiles[k * 2]; this.u.array[this.n * 2 + 1] = tiles[k * 2 + 1]; }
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

/** A heap of cut hay, two metres long: a rounded back, ends laid across it, loose stalks standing off all round. `straw` brings the place of its picture in the atlas. */
export function hayPart(straw) {
  const u = straw.uv, pos = [], nor = [], uv = [], col = [], dat = [], index = [], rnd = makeRandom(260); let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
  for (let i = 0; i < u.length; i += 2) { u0 = Math.min(u0, u[i]); u1 = Math.max(u1, u[i]); v0 = Math.min(v0, u[i + 1]); v1 = Math.max(v1, u[i + 1]); }
  const back = (x, z) => 0.27 * Math.max(0, 1 - (x / 1.12) ** 4) ** 0.7 * Math.max(0, 1 - (z / 0.66) ** 2) ** 0.75;
  const put = (x, y, z, a, b, n, k) => { const l = Math.hypot(...n) || 1; pos.push(x, y, z); nor.push(n[0] / l, n[1] / l, n[2] / l); uv.push(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b); const c = Math.round(128 * k); col.push(c, c, c, 255); dat.push(0, 0, 0, 0); return pos.length / 3 - 1; };
  /** A piece of the picture laid over the back: middle, turn, half length and width, a little above it. */
  const lay = (cx, cz, turn, hl, hw, nx, nz, lift, tone, cut = [0, 1]) => {
    const c = Math.cos(turn), s = Math.sin(turn), first = pos.length / 3;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const p = i / nx * 2 - 1, q = (j / nz * 2 - 1) * (1 - 0.62 * Math.abs(p) ** 5), x = cx + p * hl * c - q * hw * s, z = cz + p * hl * s + q * hw * c, h = back(x, z), low = Math.max(Math.abs(p), Math.abs(q)) ** 3;
      put(x, h + 0.012 + lift * (1 - low) + 0.015 * Math.sin(x * 9 + z * 5) * (h > 0.05 ? 1 : 0) - (h > 0 ? 0 : 0.03), z, cut[0] + (cut[1] - cut[0]) * i / nx, j / nz, [x * 0.35, 1, z * 1.5], tone * (0.46 + 0.62 * clamp01(h / 0.2)));
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = first + i * (nz + 1) + j, b = a + nz + 1; index.push(a, a + 1, b + 1, a, b + 1, b); }
  };
  lay(0, 0, 0, 1.0, 0.70, 6, 6, 0, 1);
  lay(0.98, 0.04, 1.42, 0.62, 0.46, 3, 3, 0.03, 0.95, [0.05, 0.75]); lay(-0.98, -0.05, 1.72, 0.60, 0.48, 3, 3, 0.03, 0.92, [0.25, 0.95]); lay(0.12, 0, 0.62, 0.78, 0.44, 4, 2, 0.035, 1.08);
  for (let k = 0; k < 9; k++) {                                 // loose stalks: upright pieces whose upper edge is the ragged one
    const a = k / 9 * 6.283 + rnd() * 0.5, x = Math.cos(a) * 0.86 * (0.55 + 0.45 * rnd()), z = Math.sin(a) * 0.40, t = Math.atan2(Math.cos(a) * 0.4, -Math.sin(a) * 0.9) + (rnd() - 0.5) * 0.8, w = 0.34 + rnd() * 0.16, h = 0.17 + rnd() * 0.12, c = Math.cos(t) * w, s = Math.sin(t) * w, ox = Math.cos(a) * h * 1.1, oz = Math.sin(a) * h * 1.1, y = back(x, z) * 0.55, s0 = rnd() * 0.6, n = [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.6];
    const v = [put(x - c, y, z - s, s0, 0.42, n, 0.62), put(x + c, y, z + s, s0 + 0.38, 0.42, n, 0.62), put(x + c + ox, y + h, z + s + oz, s0 + 0.38, 0, n, 1.05), put(x - c + ox, y + h, z - s + oz, s0, 0, n, 1.05)];
    index.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), col: new Uint8Array(col), dat: new Uint8Array(dat), index: new Uint16Array(index), solid: false };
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

// ───────────────────────────────────────────── what grows and lies where ─────────────────────────────────────────────

/** Index of every kind of tree (names of the models). */
export const KINDS = ['fir_a', 'fir_b', 'fir_c', 'broad', 'oak', 'elder', 'birch', 'willow', 'apple', 'pine'];
const [FIR, FIR2, FIR3, BROAD, OAK, ELDER, BIRCH, WILLOW, APPLE, PINE] = KINDS.keys();
const TRUNK = { oak: 0.55, pine: 0.36, birch: 0.24, willow: 0.66 };      // radius of the colliders at scale 1 (src/world/props)
/** Radius of the foot of every kind at scale 1. */
const WIDE = [0.42, 0.42, 0.40, 0.50, 0.85, 0.62, 0.30, 0.95, 0.42, 0.42];
const inside = (x, z, [ax, az, r]) => smooth(r, r * 0.72, Math.hypot(x - ax, z - az));
const toLine = (x, z, list) => { let best = 1e9; for (let i = 1; i < list.length; i++) { const [ax, az] = list[i - 1], ex = list[i][0] - ax, ez = list[i][1] - az, t = clamp01(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)); best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t)); } return best; };

/** What is particular about the country of chapter 1 (map coordinates). Everything else follows from the level itself. */
const DISTELGRUND = {
  stubble: [[156, 97, 25], [147, 92, 19], [170, 104, 15]],                // the hay field, abandoned in the middle of the harvest
  heather: [[172, 462, 34], [158, 444, 22], [190, 446, 22], [174, 492, 24]],
  paving: [[176, 236, 21], [181, 241, 15], [170, 230, 14]], street: { width: 2.3, from: [146, 201], to: [193, 279] },
  /** Places where people fight: what grows there stays low and thin, so that feet, foes and warnings on the ground show. */
  arena: [[172, 462, 36], [152, 456, 20], [190, 474, 20], [175, 486, 20], [127, 152, 24], [158, 96, 20]],
  /** Puddles of the first road: x, z, size. */
  puddles: [[178.4, 33, 2.3], [176.3, 38.5, 1.5], [180.6, 44, 2.6], [178.2, 52, 1.9], [181.6, 58, 2.4], [176.6, 66, 2.0], [173, 76, 1.8], [131, 143, 1.6]],
  orchard: [[110, 392, 34]], pines: [[204, 500, 60], [138, 500, 60], [170, 556, 70]],
  /** Lines of sight that stay free of trees and cliffs: from, to, half width at both ends. */
  views: [[[109.6, 396], [207, 291], 5, 13], [[172, 470], [176, 250], 9, 30], [[176, 214], [172, 462], 7, 16], [[157, 444], [172, 480], 6, 12], [[180, 70], [72, 128], 7, 9]],
  streams: [{ line: [[177, 157], [171, 161], [165, 160], [157, 159]], w: 1.5 }, { line: [[147, 159], [138, 160.5], [131, 160], [125, 163]], w: 2.6 }],
  reeds: [[104, 166, 14], [98, 168, 14], [150, 158, 13], [152, 158, 13], [110, 164, 7], [118, 172, 5]],
  /** Ground that people keep clear of ash. */
  swept: [[196, 284, 9], [184, 240, 5]],
};
/** Description of the country around a level: masks as functions 0…1. */
export function landOf(level, given = null) {          // given: description of another chapter (worldForest.js)
  const def = level.chapter, pois = def.pois ?? {}, own = given ?? (pois.heuacker && pois.feuerhuegel ? DISTELGRUND : {}), T = level.terrain, water = def.terrain?.water;
  const most = (list) => (list?.length ? (x, z) => { let k = 0; for (const c of list) k = Math.max(k, inside(x, z, c)); return k; } : () => 0);
  const path = def.terrain?.path ?? [], street = own.street;
  const spans = (def.props ?? []).filter((p) => p.type === 'bridge').map((p) => { const a = typeof p.at === 'string' ? pois[p.at] : p.at, yaw = p.rot ?? 0; return { x: a[0], z: a[1], c: Math.cos(yaw), q: Math.sin(yaw), hw: Math.max(2.4, p.width ?? 3.4) / 2, hl: Math.max(6, p.length ?? 12) / 2 }; });
  // the level lays its water over the ground that people walk on; here it stands below the planks of the bridge
  const lower = own.sheet ?? Math.min(99, ...spans.map((b) => Math.min(...[-3, -1.5, 0, 1.5, 3].map((d) => T.heightAt(b.x + b.q * d, b.z + b.c * d))) - 0.10));
  const pools = (water?.pools ?? []).map((p) => ({ x: p.at[0], z: p.at[1], r: p.r, y: Math.min(p.level ?? water.level ?? 0, lower) })), views = own.views ?? [];
  /** Under a bridge the ground is taken away (feet walk on the planks): how much. */
  const ground = T.groundAt ?? ((x, z) => T.heightAt(x, z)), dug = (x, z) => { if (own.sheet !== undefined) return 0; let k = 0; for (const b of spans) { const dx = x - b.x, dz = z - b.z, lx = Math.abs(dx * b.c - dz * b.q), lz = Math.abs(dx * b.q + dz * b.c); if (lx < b.hw && lz < b.hl) k = Math.max(k, smooth(b.hl, b.hl - 2.6, lz)); } return k * 0.75; };
  const props = (type) => (def.props ?? []).filter((p) => p.type === type);
  const spots = (type) => props(type).map((p) => [...(typeof p.at === 'string' ? pois[p.at] : p.at), p.r ?? 8, p.density ?? 0.5]);
  const flowers = spots('flowers'), graves = spots('graves'), fields = spots('grassfield'), bushes = spots('bushes');
  const dense = (list, x, z) => { let k = 0; for (const [a, b, r, d] of list) k = Math.max(k, d * smooth(r, r * 0.6, Math.hypot(x - a, z - b))); return k; };
  const stubble = most(own.stubble), square = most(own.paving);
  return {
    special: !!own.stubble || !!own.special, /** Height of one sheet of water over the whole country (chapter 3). */ sheet: own.sheet, /** Share of the loose stones. */ stony: own.stony ?? 1, turf: own.turf ?? null, reedy: own.reedy ?? null, /** Share of flowers in drifts and of nettles. */ herbs: own.herbs ?? 1, /** Chapter 2: how deep in the wood a point is, 0…1. */ deep: own.deep ?? null, pools, streams: own.streams ?? [], stubble, heather: typeof own.heather === 'function' ? own.heather : most(own.heather), orchard: most(own.orchard), pines: most(own.pines), reeds: most(own.reeds), swept: most(own.swept), arena: most(own.arena), puddles: own.puddles ?? [],
    flowers: (x, z) => dense(flowers, x, z), meadow: (x, z) => dense(fields, x, z), bushes: (x, z) => dense(bushes, x, z), graves,
    paving(x, z) {
      let k = square(x, z);
      if (street && z > street.from[1] - 3 && z < street.to[1] + 3) k = Math.max(k, smooth(street.width + 0.9, street.width - 0.5, T.pathDistance(x, z)) * smooth(street.from[1] - 2, street.from[1] + 4, z) * smooth(street.to[1] + 3, street.to[1] - 6, z) * (street.worn?.(x, z) ?? 1));
      return k;
    },
    /** 1 where nothing may stand in the way of a view. */
    open(x, z) {
      let k = 0;
      for (const [a, b, ra, rb] of views) { const ex = b[0] - a[0], ez = b[1] - a[1], t = clamp01(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)), r = ra + (rb - ra) * t, d = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); if (d < r + 2) k = Math.max(k, smooth(r + 2, r - 1, d)); }
      return k;
    },
    /** Distance to running or standing water (0 = in it), only near the pools. */
    toWater(x, z) { if (own.sheet !== undefined) return Math.min(99, Math.max(0, (ground(x, z) - own.sheet - 0.02) * 9)); let d = 99; for (const p of pools) d = Math.min(d, Math.hypot(x - p.x, z - p.z) - p.r); for (const s of own.streams ?? []) d = Math.min(d, toLine(x, z, s.line) - s.w * 0.6); return Math.max(d, 0); },
    /** Height of the water over a point, −99 where there is none. */
    waterAt(x, z) {
      if (own.sheet !== undefined) return ground(x, z) < own.sheet ? own.sheet : -99;
      let y = -99;
      const h = T.heightAt(x, z) - dug(x, z);
      for (const p of pools) if (h < p.y && Math.hypot(x - p.x, z - p.z) < p.r + 9) y = Math.max(y, p.y);
      for (const s of own.streams ?? []) { const d = toLine(x, z, s.line) + (noise(x / 1.9, z / 1.9, 91) - 0.5) * s.w * 0.7, k = s.w - d; if (k > 0) y = Math.max(y, h + 0.07 * smooth(0, s.w * 0.55, k) - 0.01); }
      return y;
    },
    /** What a tree of the level is: species of the nearest tree or wood that was asked for there. */
    species: (() => {
      const all = [...props('tree').map((p) => [p.at[0], p.at[1], 1.2, p.species ?? 'oak', 0]), ...props('forest').map((p) => [p.at[0], p.at[1], p.r, p.species ?? 'oak', 1])];
      return (x, z) => { let best = null, most2 = 1e9; for (const [a, b, r, s, wide] of all) { const d = Math.hypot(x - a, z - b) / r + wide; if (d < most2 && d < 1.06 + wide) { most2 = d; best = s; } } return best; };
    })(),
    path, dug, spans, /** Ground as it is seen: H, dug out under bridges. */ bed: (x, z) => ground(x, z) - dug(x, z),
  };
}

// ───────────────────────────────────────────── the painted map ─────────────────────────────────────────────

const mapTexture = (data, w, h) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
/** Repeating noise, 48 periods of detail: a = the general one, r and g = two finer ones, b = scattered spots. */
export function paintNoise(size = 256) {
  const d = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size, v = j / size, k = (j * size + i) * 4, soft = (o, s) => clamp01(0.5 + (noise(u * o, v * o, s, o) * 0.55 + noise(u * o * 2, v * o * 2, s + 1, o * 2) * 0.28 + noise(u * o * 4, v * o * 4, s + 2, o * 4) * 0.17 - 0.5) * 1.9) * 255;
    d[k] = soft(16, 80); d[k + 1] = soft(32, 84); d[k + 2] = lattice(i, j, 88) * 255; d[k + 3] = soft(8, 71);
  }
  return mapTexture(d, size, size);
}

/** Two maps over the level at half a metre: tMask (path, mud, forest litter, paving) and tLit (light of windows, occlusion,
 *  open sky = where ash settles, field: above one half stubble, below it heather). The path is a distance, not a picture: its edge is cut in the shader. */
export function paintMaps(level, { lamps, houses, trees, dirt, land, glows = [] }) {
  const [sx, sz] = level.size, res = 0.5, w = Math.round(sx / res), h = Math.round(sz / res);
  const mask = new Uint8Array(w * h * 4), lit = new Uint8Array(w * h * 4), ao = new Float32Array(w * h).fill(1), warm = new Float32Array(w * h), sky = new Float32Array(w * h).fill(1), bare = new Float32Array(w * h), T = level.terrain;
  const each = (x, z, r, fn) => {
    for (let j = Math.max(0, Math.floor((z - r) / res)); j <= Math.min(h - 1, (z + r) / res); j++) for (let i = Math.max(0, Math.floor((x - r) / res)); i <= Math.min(w - 1, (x + r) / res); i++) fn(j * w + i, (i + 0.5) * res, (j + 0.5) * res);
  };
  for (const t of trees) {
    if (t.e > 16) continue;
    const R = (t.k === WILLOW ? 4.6 : t.k === PINE || t.k === BIRCH ? 2.5 : 3.4) * t.s;
    each(t.x, t.z, R, (k, x, z) => { const q = smooth(R, 0.2, Math.hypot(x - t.x, z - t.z)); ao[k] *= 1 - (t.k < 3 ? 0.55 : 0.42) * q; sky[k] *= 1 - 0.6 * q; });
  }
  for (const o of houses) each(o.x, o.z, Math.max(o.w, o.d) * 0.75 + 3, (k, x, z) => {
    const dx = x - o.x, dz = z - o.z, lx = dx * o.c - dz * o.q, lz = dx * o.q + dz * o.c, d = Math.hypot(Math.max(0, Math.abs(lx) - o.w / 2), Math.max(0, Math.abs(lz) - o.d / 2));
    ao[k] *= 1 - 0.66 * smooth(2.4, 0, d); sky[k] *= smooth(0.1, 0.9, d);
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
  const cold = land.deep ? new Float32Array(w * h) : null;                 // chapter 2: light of the mushrooms, in the channel that says stubble or heather elsewhere
  if (cold) for (const g of glows) each(g.x, g.z, g.r, (k, x, z) => { cold[k] += g.k * smooth(g.r, 0, Math.hypot(x - g.x, z - g.z)) ** 1.6; });
  for (const d of dirt) each(d.x, d.z, d.r * 1.3, (k, x, z) => { bare[k] = Math.max(bare[k], d.k * smooth(d.r, d.r * 0.45, Math.hypot(x - d.x, z - d.z) + (noise(x / 3.1, z / 3.1, 9) - 0.5) * d.r * 0.55)); });
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (i + 0.5) * res, z = (j + 0.5) * res, k = j * w + i, q = k * 4, e = T.edgeAt(x, z);
    if (e > 19) { mask[q + 2] = 210; lit[q + 1] = clamp01(ao[k] * 0.7) * 255; lit[q + 2] = sky[k] * 210; lit[q + 3] = land.deep ? 0 : 128; continue; }      // the wooded slopes: nobody gets there
    const pd = T.pathDistance(x, z), pave = land.paving(x, z), deep = land.deep ? land.deep(x, z) : -1;
    let path = smooth(2.5, 1.1, pd + (noise(x / 2.7, z / 2.7, 5) - 0.5) * 1.5) * 0.95;
    path = Math.max(path, bare[k]);
    const rut = pd < 2.4 ? Math.exp(-(((Math.abs(pd + (noise(x / 9, z / 9, 21) - 0.5) * 0.5) - 0.78) / 0.24) ** 2)) * smooth(0.36, 0.62, noise(x / 5, z / 5, 31)) : 0;
    let mud = Math.max(rut * 0.50, path > 0.05 ? smooth(0.60, 0.86, noise(x / 6, z / 6, 41)) * path * 0.62 : 0);          // ruts are wet, water stands only where a puddle is
    for (const [a, b, r] of land.puddles) { const dx = x - a, dz = z - b, d = Math.hypot(dx * 1.25, dz * 0.85); if (d < r * 2.2) mud = Math.max(mud, 0.98 * smooth(r * 1.25, r * 0.30, d + ((noise(x / 1.5, z / 1.5, 48) - 0.5) * 1.35 + (noise(x / 0.7, z / 0.7, 49) - 0.5) * 0.5) * r * 0.75) * (0.35 + 0.65 * smooth(4.2, 2.4, pd))); }
    if (pave > 0) mud = Math.max(mud * (1 - 0.6 * pave), pave * smooth(0.70, 0.84, noise(x / 7.3, z / 7.3, 47)) * 0.72);
    for (const o of houses) if (Math.abs(x - o.x) < 7 && Math.abs(z - o.z) < 7) mud *= smooth(4.4, 6.2, Math.hypot(x - o.x, z - o.z));
    if (land.pools.length) { const d = land.toWater(x, z); if (d < 6) mud = Math.max(mud, 0.50 * smooth(3.0, 0.2, d + (noise(x / 3, z / 3, 45) - 0.5) * 2.4)); }
    const stubble = land.stubble(x, z), heath = land.heather(x, z), litter0 = smooth(-3.2, 2.2, e + (noise(x / 4, z / 4, 51) - 0.5) * 4) * (0.65 + 0.5 * noise(x / 7, z / 7, 61)) * (1 - 0.8 * stubble);
    let litter = litter0; if (deep >= 0) litter = deep * (0.42 + 0.75 * noise(x / 5, z / 5, 51)) + 0.35 * smooth(0, 3, e) * noise(x / 7, z / 7, 61);
    mask[q] = path * 255; mask[q + 1] = clamp01(mud) * 255; mask[q + 2] = clamp01(litter) * 255;
    mask[q + 3] = clamp01(pave * (0.55 + 0.9 * noise(x / 4.4, z / 4.4, 53))) * 255;
    lit[q] = clamp01(warm[k]) * 255; lit[q + 1] = clamp01(ao[k] * (1 - 0.30 * smooth(0, 6, e))) * 255;
    lit[q + 2] = clamp01(sky[k] * (1 - 0.55 * smooth(1.6, 0.5, pd)) * (1 - 0.8 * land.swept(x, z))) * 255;                 // walked and swept ground shows through
    const f = stubble * smooth(0.18, 0.5, stubble + (noise(x / 3.7, z / 3.7, 57) - 0.5) * 0.5) - heath * smooth(0.2, 0.55, heath + (noise(x / 5, z / 5, 59) - 0.5) * 0.7);
    lit[q + 3] = deep >= 0 ? (1 - Math.exp(-0.8 * cold[k])) * 255 : clamp01(0.5 + 0.5 * f) * 255;
  }
  const at = (data, c) => (x, z) => data[(Math.min(h - 1, Math.max(0, Math.floor(z / res))) * w + Math.min(w - 1, Math.max(0, Math.floor(x / res)))) * 4 + c] / 255;
  return { mask: mapTexture(mask, w, h), lit: mapTexture(lit, w, h), path: at(mask, 0), mud: at(mask, 1), litter: at(mask, 2), pave: at(mask, 3), field: land.deep ? () => 0.5 : at(lit, 3) };
}

// ───────────────────────────────────────────── scatter ─────────────────────────────────────────────

const farFrom = (c, x, z) => {
  if (c.r !== undefined) return Math.hypot(x - c.x, z - c.z) - Math.min(c.r, c.h === 6 ? 0.5 : c.r);
  const ex = c.x2 - c.x1, ez = c.z2 - c.z1, t = clamp01(((x - c.x1) * ex + (z - c.z1) * ez) / (ex * ex + ez * ez || 1));
  return Math.hypot(x - c.x1 - ex * t, z - c.z1 - ez * t) - c.thick / 2;
};
/** Distance to the nearest collider, for keeping plants out of things. `clear.near(x, z, r)`: the same for a small place, fast. */
export function clearance(level) {
  const cs = level.props.colliders, of = (list) => (x, z) => { let best = 99; for (const c of list) { const d = farFrom(c, x, z); if (d < best) best = d; } return best; };
  const planks = level.toDeck, with_ = (near) => (planks ? (x, z) => Math.min(near(x, z), planks(x, z)) : near), clear = with_(of(cs));          // nothing grows through planks
  clear.near = (x, z, r) => with_(of(cs.filter((c) => farFrom(c, x, z) < r)));
  return clear;
}

/** Trees: the ones of the level where they stand, in their kind, and a real wood beyond the rim, whose kinds change along the way. */
export function plantTrees(level, houses, land) {
  const rnd = makeRandom(77), T = level.terrain, out = [], [sx, sz] = level.size, pick = (...list) => { let r = rnd(); for (const [k, p] of list) { r -= p; if (r <= 0) return k; } return list[0][0]; };
  const put = (x, z, k, s) => out.push(item(x, T.heightAt(x, z) - 0.06 - Math.min(0.9, foot(x, z) * s * WIDE[k]), z, rnd() * 6.283, s, 0.86 + rnd() * 0.28, { k, e: T.edgeAt(x, z) }));
  /** On a slope the foot of a trunk goes down to where its lower side meets the ground: rise per metre. */
  function foot(x, z) { const y = Math.max(0.3, T.normalAt(x, z, _n).y); return Math.sqrt(1 - y * y) / y; }
  /** Size of a kind so that it is about as high as the others around it. */
  const usual = [0.88, 0.88, 0.8, 0.92, 0.92, 0.92, 0.86, 0.92, 1.05, 0.80];
  for (const c of level.props.colliders) {
    if (c.h !== 6) continue;
    const kind = land.species(c.x, c.z), v = 0.92 + rnd() * 0.16;
    if (!land.special || !kind) {
      const s = c.r / 0.62, fir = T.edgeAt(c.x, c.z) > 1.5 && noise(c.x / 14, c.z / 14, 3) > 0.42, r = rnd();
      put(c.x, c.z, fir ? (r < 0.5 ? FIR : FIR2) : s > 1.02 ? (r < 0.5 ? OAK : ELDER) : r < 0.55 ? BROAD : ELDER, (fir ? 0.86 : 0.92) * s * v); continue;
    }
    const s = c.r / TRUNK[kind];
    if (land.orchard(c.x, c.z) > 0.25 && T.edgeAt(c.x, c.z) < 1.5) put(c.x, c.z, APPLE, 1.12 * Math.sqrt(s) * v);
    else if (kind === 'birch') put(c.x, c.z, BIRCH, 0.80 * s * v);
    else if (kind === 'willow') put(c.x, c.z, WILLOW, (land.arena(c.x, c.z) > 0.05 ? 0.70 : 0.92) * Math.min(1.15, s) * v);          // smaller where people fight beneath them
    else if (kind === 'pine') put(c.x, c.z, rnd() < 0.82 ? PINE : FIR2, 0.76 * s * v);
    else put(c.x, c.z, s > 1.02 ? pick([OAK, 0.55], [ELDER, 0.45]) : pick([BROAD, 0.45], [ELDER, 0.3], [OAK, 0.25]), 0.92 * s * v);
  }
  const step = 3.3, fixed = out.length, cells = new Map(), key = (x, z) => Math.floor(x / 6) + Math.floor(z / 6) * 1000;
  for (const t of out) { const k = key(t.x, t.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
  const near = (x, z, r) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) for (const t of cells.get(key(x + i * 6, z + j * 6)) ?? []) if (Math.hypot(t.x - x, t.z - z) < r) return true; return false; };
  for (let j = 1; j * step < sz; j++) for (let i = 1; i * step < sx; i++) {
    const x = (i + (rnd() - 0.5) * 0.9) * step, z = (j + (rnd() - 0.5) * 0.9) * step, e = T.edgeAt(x, z), r = rnd(), open = rnd();
    if (e < 2.0 || e > 46 || x < 1 || z < 1 || x > sx - 1 || z > sz - 1 || houses.some((o) => Math.hypot(x - o.x, z - o.z) < Math.max(o.w, o.d) * 0.6 + 3.6) || T.normalAt(x, z, _n).y < 0.56) continue;
    const garden = land.orchard(x, z), pine = land.pines(x, z), wet = land.special ? land.toWater(x, z) : 99;
    const dens = (0.30 + 0.95 * noise(x / 13, z / 13, 7) * smooth(1.5, 7, e)) * (garden > 0.3 && e < 12 ? 0.55 : 1);
    if (r > dens || wet < 1.2 || land.open(x, z) > open || (land.arena(x, z) > 0.05 && e < 9) || near(x, z, 2.6)) continue;
    const zone = noise(x / 17, z / 17, 3), stand = noise(x / 11, z / 11, 27);
    if (!land.special) { const fir = zone + (e > 12 ? 0.25 : 0) > 0.40; put(x, z, fir ? pick([FIR, 0.42], [FIR2, 0.38], [FIR3, 0.2]) : pick([BROAD, 0.5], [OAK, 0.18], [ELDER, 0.32]), fir ? 0.58 + rnd() * 0.60 : 0.66 + rnd() * 0.55); continue; }
    let k;
    if (garden > 0.3 && e < 11) k = pick([APPLE, 0.75], [BIRCH, 0.25]);
    else if (pine > 0.1 || z > 425) k = pine > 0.1 && zone < 0.72 ? pick([PINE, 0.72], [FIR, 0.1], [FIR2, 0.1], [BIRCH, 0.08]) : pick([FIR, 0.3], [FIR2, 0.3], [PINE, 0.25], [BIRCH, 0.15]);
    else if (wet < 13) k = pick([WILLOW, 0.45], [BROAD, 0.3], [ELDER, 0.25]);
    else if (stand > 0.60) k = pick([BIRCH, 0.8], [BROAD, 0.2]);
    else if (e > 14 && zone > 0.55) k = pick([FIR, 0.4], [FIR2, 0.4], [PINE, 0.2]);
    else k = pick([BROAD, 0.42], [OAK, 0.22], [ELDER, 0.28], [BIRCH, 0.08]);
    put(x, z, k, usual[k] * (k < 3 || k === PINE ? 0.66 + rnd() * 0.62 : 0.74 + rnd() * 0.52));
  }
  return out;
}

export const CELL = 8;
/** Pictures on the shape of the grass tuft, in this order. */
export const GRASS = ['grass0', 'grass1', 'grass2', 'grass3', 'clover', 'flower', 'nettle', 'bloom', 'heather', 'stubble'];
const FLOWER = 5, NETTLE = 6, BLOOM = 7, HEATH = 8, STUB = 9;
/** Grass thins out with distance: share of the reach up to which a tuft of rank r stands (the shader shrinks it by the same rule). */
export const reachOf = (r) => 1 - 0.86 * r ** 0.42;

/**
 * Ground cover, made cell by cell when a cell comes near: `cover.at(i, j)` → { x, z, y, grass, far, tufts, plants, litter } or null.
 * Every cell has its own seed: it comes out the same each time. grass/far: { A, B, U, W, n } sorted by reach, ready to be copied into a crowd.
 */
export function plantCover(level, maps, clear, houses, land, tileOf) {
  const T = level.terrain, [sx, sz] = level.size, cells = new Map(), KEEP = 1000;
  let made = 0;
  const open = new Map();                                  // cells that are half sown
  const pack = (list) => {
    list.sort((a, b) => a.r - b.r);
    const n = list.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4), U = new Float32Array(n * 2), W = new Float32Array(n), V = new Uint8Array(n);
    list.forEach((g, i) => { A.set([g.x, g.y, g.z, g.s], i * 4); B.set([g.c, g.q, g.t, g.r], i * 4); U.set(tileOf[g.v], i * 2); W[i] = reachOf(g.r); V[i] = g.v; });
    return { A, B, U, W, V, n };
  };
  /** Works in small steps: a step ends at every `yield`, so that sowing never holds a picture up. */
  function* make(ci, cj) {
    const X = ci * CELL, Z = cj * CELL, mx = X + CELL / 2, mz = Z + CELL / 2, e0 = T.edgeAt(mx, mz);
    if (e0 > 13 + 6 || mx < 0 || mz < 0 || mx > sx || mz > sz) return null;
    const rnd = makeRandom((ci * 73856093) ^ (cj * 19349663) ^ 991), free = clear.near(mx, mz, 8), near = [], far = [], plants = [], litter = [], swathes = [], step = 0.33;
    const homes = houses.filter((o) => Math.hypot(mx - o.x, mz - o.z) < 16), low = land.pools.length > 0 && land.toWater(mx, mz) < 16, special = land.special;
    const H = (x, z) => T.heightAt(x, z), dry = (x, z) => !low || (land.waterAt(x, z) < H(x, z) && !land.dug(x, z));
    // slopes that look away from the low sun: what grows there must not shine while its ground lies in shade
    const forest = !!land.deep, sunny = (x, z) => { if (e0 < -3 || forest) return 1; const n = T.normalAt(x, z, _n); return 0.55 + 0.45 * smooth(-0.13, 0.02, n.x * -0.36 + n.y * 0.165 + n.z * 0.92); };
    const tuft = (x, z, v, s, r = 0.12 + rnd() * 0.45, t = 0.85 + rnd() * 0.3) => near.push(item(x, H(x, z) - 0.03, z, rnd() * 6.283, s, t, { r, v }));
    for (let z = Z + step / 2; z < Z + CELL; z += step) { yield; for (let x = X + step / 2; x < X + CELL; x += step) {
      const a = rnd(), b = rnd(), c = rnd(), d = rnd(), px = x + (rnd() - 0.5) * step, pz = z + (rnd() - 0.5) * step, e = T.edgeAt(px, pz);
      if (e > 13) continue;
      const p = maps.path(px, pz), m = maps.mud(px, pz), l = maps.litter(px, pz), pave = maps.pave(px, pz), field = maps.field(px, pz), clump = noise(px / 2.3, pz / 2.3, 13), patch = noise(px / 8, pz / 8, 14);
      const stub = Math.max(0, field * 2 - 1), heath = Math.max(0, 1 - field * 2);
      let keep = (1 - smooth(0.10, 0.80, p)) * (1 - smooth(0.20, 0.72, m)) * (1 - 0.72 * l) * (0.62 + 0.8 * smooth(0.25, 0.7, clump * 0.6 + patch * 0.4)) * (1 - 0.93 * smooth(0.12, 0.45, pave));
      if (stub > 0.35) { if (a < 0.62 * (1 - smooth(0.2, 0.8, p)) && free(px, pz) > 0.15) { if (e < 0 || T.normalAt(px, pz, _n).y > 0.88) tuft(px, pz, b < 0.86 ? STUB : 3, b < 0.86 ? 0.9 + 0.35 * c : 0.42 + 0.2 * c, d * 0.9); } continue; }
      if (forest) keep *= 0.12 + 0.88 * smooth(0.92, 0.45, land.deep(px, pz)) + 0.40 * smooth(0.66, 0.80, patch);
      const fight = heath > 0 ? land.arena(px, pz) * (1 - 0.6 * smooth(-3.5, -0.5, e)) : 0;          // towards the rim it may stand high again
      if (heath > 0.2) keep *= 0.55 + 0.45 * Math.max(1 - heath, fight);
      if (keep < 0.36) keep *= smooth(0.10, 0.36, keep);           // no lonely stars of grass on bare earth
      if (a > keep ** 0.74 || free(px, pz) < 0.12 || (e > 0 && T.normalAt(px, pz, _n).y < 0.80 + 0.06 * d) || (low && !dry(px, pz))) continue;
      // species grow in their own patches: high grass, last year's grass, short turf where people walk, clover, fresh grass between
      const high = noise(px / 11, pz / 11, 17), old = noise(px / 9, pz / 9, 19), cl = noise(px / 3.4, pz / 3.4, 29), edge = smooth(0.02, 0.30, p);
      let v = 0;
      if (edge > 0.25 + 0.5 * c || patch < 0.26 || pave > 0.15) v = cl > 0.70 && pave > 0.15 ? 4 : 3; else if (cl > 0.77) v = 4; else if (high > 0.56 + 0.2 * (d - 0.5)) v = b < 0.45 ? 1 : 0; else if (old > 0.67 + 0.3 * (d - 0.5)) v = 2; else if (d < 0.16) v = 3;
      if (land.turf && v !== 4) { const [kind, k] = land.turf(px, pz, H(px, pz) - (land.sheet ?? 0), edge, b, c); v = kind; keep *= k; }
      if (heath > 0.2) { if (d < (0.75 - 0.18 * fight) * heath * smooth(0.30, 0.62, noise(px / 3.8, pz / 3.8, 33) * 0.6 + heath * 0.5)) v = HEATH; else if (v < 2 || v === 4) v = c < 0.6 ? 3 : 2; }
      const s = (1 - 0.38 * fight) * (v === HEATH ? 0.50 + 0.38 * c : v === 1 ? 0.62 + 0.42 * high : v === 2 ? 0.58 + 0.34 * patch : v === 3 ? 0.55 + 0.25 * (1 - b) : v === 4 ? 0.40 + 0.28 * cl : 0.62 + 0.36 * patch) * (0.78 + 0.44 * clump) * (1 - 0.40 * edge) * (1 - 0.45 * smooth(0.10, 0.5, pave)) * (0.55 + 0.45 * smooth(0.08, 0.50, keep));
      (v < 3 && a < 0.42 * keep ? far : near).push(item(px, H(px, pz) - 0.03, pz, c * 6.283, s, (0.78 + d * 0.40) * sunny(px, pz), { r: b * 0.999, v }));
    } }
    // single plants: ferns, bushes, rosettes, reeds
    const put = (kind, x, z, s, t = 1, y = -0.03) => plants.push(item(x, H(x, z) + y, z, rnd() * 6.283, s, t * (0.85 + rnd() * 0.3) * sunny(x, z), { kind }));
    for (let z = Z + 0.6; z < Z + CELL; z += 1.25) { yield; for (let x = X + 0.6; x < X + CELL; x += 1.25) {
      const px = x + (rnd() - 0.5) * 1.2, pz = z + (rnd() - 0.5) * 1.2, e = T.edgeAt(px, pz), r = rnd(), r2 = rnd(), r3 = rnd(), q = rnd();
      if (e > 19 || T.normalAt(px, pz, _n).y < (forest ? 0.52 : 0.80) || free(px, pz) < 0.55 || homes.some((o) => Math.hypot(px - o.x, pz - o.z) < o.w * 0.75)) continue;
      const p = maps.path(px, pz), wood = noise(px / 6, pz / 6, 23), stub = maps.field(px, pz) > 0.62, wet = low && !dry(px, pz), shrubs = special ? land.bushes(px, pz) : 0;
      if (wet) continue;
      if (forest) {                                                  // fern in troops between the trunks, few and low bushes away from the way
        const deep = land.deep(px, pz), room = p < 0.12 && T.pathDistance(px, pz) > 2.8;
        if (room && r < (0.12 + 0.75 * smooth(0.36, 0.62, wood)) * (0.15 + 0.85 * deep) * (land.arena(px, pz) > 0.3 && e < -1 ? 0.35 : 1)) put('fern', px, pz, (0.75 + r2 * 0.85) * (_n.y < 0.8 ? 0.7 : 1), 0.62);
        else if (room && e > 0.4 && r > 0.955 && deep > 0.4 && land.open(px, pz) < 0.3) put(r2 < 0.6 ? 'bushA' : 'bushB', px, pz, 0.40 + r3 * 0.45, 0.42);
      } else if (e > -2.2 && p < 0.2 && !stub) {
        if (r < 0.34 * smooth(-2.2, 1.5, e) * smooth(0.32, 0.6, wood)) put('fern', px, pz, 0.7 + r2 * 0.65);
        else if (e > -0.6 && r > 0.90 - 0.10 * wood) put(r2 < 0.6 ? 'bushA' : 'bushB', px, pz, 0.45 + r3 * 0.55, 0.9);
      }
      if (shrubs > 0 && !forest && p < 0.12 && r > 1 - shrubs * 0.35) put(r2 < 0.45 ? 'bushA' : 'bushB', px, pz, 0.55 + r3 * 0.6, 0.95);
      if (e < 3 && p < 0.72 && r2 < 0.42 && !stub && maps.pave(px, pz) < 0.10) put(q < 0.32 ? 'weed0' : q < 0.6 ? 'weed1' : q < 0.82 ? 'dand0' : 'dand1', px, pz, 0.75 + r3 * 0.6, 1);
    } }
    if (low) for (let z = Z + 0.35; z < Z + CELL; z += 0.72) { yield; for (let x = X + 0.35; x < X + CELL; x += 0.72) {      // reeds stand in shallow water and on its edge; lilies lie on the quiet parts
      const px = x + (rnd() - 0.5) * 0.7, pz = z + (rnd() - 0.5) * 0.7, r = rnd(), r2 = rnd(), r3 = rnd(), h = H(px, pz), deep = land.sheet !== undefined ? land.sheet - h : Math.max(...land.pools.map((o) => (Math.hypot(px - o.x, pz - o.z) < o.r + 6 ? o.y - h : -9)));
      if (free(px, pz) < 0.6 || deep < -0.55) continue;
      const want = land.reedy ? land.reedy(land, px, pz, deep) : land.reeds(px, pz);
      const bed = noise(px / 3.1, pz / 3.1, 63), run = land.streams.some((s) => toLine(px, pz, s.line) < s.w * 0.9);
      if (deep < 0.42 && !run && T.pathDistance(px, pz) > 3.4 && (!forest || land.open(px, pz) < 0.4) && r < want * smooth(0.36, 0.60, bed) * 1.1) plants.push(item(px, Math.max(h, land.pools[0].y - 0.25) - 0.04, pz, r2 * 6.28, 0.72 + 0.50 * r3, 0.85 + r2 * 0.3, { kind: bed > 0.54 && r2 < 0.55 && T.pathDistance(px, pz) > 9 ? 'reed1' : 'reed0' }));
      else if (deep > (land.sheet !== undefined ? 0.22 : 0.45) && (land.sheet === undefined || deep < 2.2) && !run && noise(px / 4, pz / 4, 67) > (land.sheet !== undefined ? 0.66 : 0.56) && r < 0.42) litter.push(item(px, land.pools[0].y + 0.004, pz, r2 * 6.283, 0.75 + r3 * 0.6, 0.9 + r2 * 0.2, { k: 2 }));
    } }
    // flowers in drifts, nettles by walls and fences, fallen leaves under trees and twigs anywhere
    for (let z = Z + 0.45; z < Z + CELL; z += 0.9) { yield; for (let x = X + 0.45; x < X + CELL; x += 0.9) {
      const px = x + rnd() - 0.5, pz = z + rnd() - 0.5, e = T.edgeAt(px, pz), r = rnd(), r2 = rnd(), r3 = rnd();
      if (e > 9 || T.normalAt(px, pz, _n).y < 0.86) continue;
      const p = maps.path(px, pz), m = maps.mud(px, pz), l = maps.litter(px, pz), room = free(px, pz), pave = maps.pave(px, pz), field = maps.field(px, pz), wanted = special ? land.flowers(px, pz) : 0, wet = low && !dry(px, pz);
      if (room > 0.3 && p < 0.25 && e < 2 && !wet && pave < 0.25 && field < 0.6 && (land.herbs === 1 || r2 < land.herbs)) {
        const drift = noise(px / 7, pz / 7, 37), red = forest ? FLOWER : BLOOM;
        if (wanted > 0 && drift + wanted * 0.4 > 0.62 && r < 0.25 + 0.6 * wanted) { tuft(px, pz, red, 0.62 + r2 * 0.4, r3 * 0.5); if (wanted > 0.6 && r2 < 0.6) tuft(px + r3 - 0.5, pz + r - 0.5, r3 < 0.8 ? red : FLOWER, 0.55 + r2 * 0.5, r * 0.5); }
        else if (drift > (special ? 0.72 : 0.66) && r < 0.3 && (!forest || land.deep(px, pz) < 0.5)) tuft(px, pz, special && r2 < 0.5 ? red : FLOWER, 0.62 + r2 * 0.4, 0.12 + r3 * 0.45);
        else if (room < 1.3 && room > 0.35 && r < (forest ? 0.10 : 0.42)) tuft(px, pz, NETTLE, 0.75 + r2 * 0.6, 0.12 + r3 * 0.45);
      }
      if (room > 0.35 && !wet && _n.y > 0.965) { const want = (forest ? 0.75 * (1 - smooth(0.2, 0.6, p)) : 1) * (0.05 + 0.75 * l + 0.10 * noise(px / 5, pz / 5, 43)); if (r2 < want * 0.75 && m < 0.4) litter.push(item(px, H(px, pz) - 0.004, pz, rnd() * 6.283, 0.65 + r3 * 0.6, (0.75 + r * 0.4) * (forest ? 0.5 : 1), { k: rnd() < 0.72 ? 0 : 1 })); }
    } }
    // cut hay in rows across the field, left lying; where they start nobody has mown any more
    if (special && land.stubble(mx, mz) > 0) for (let row = Math.floor((X * 0.82 - (Z + CELL) * 0.57) / 3.1); row <= Math.ceil(((X + CELL) * 0.82 - Z * 0.57) / 3.1); row++) for (let t = Math.floor((X * 0.57 + Z * 0.82) / 1.75) - 1; t <= ((X + CELL) * 0.57 + (Z + CELL) * 0.82) / 1.75; t++) {
      const spot = (k) => { const u = row * 3.1 + (noise(k * 0.21, row * 7.3, 65) - 0.5) * 0.9, v = k * 1.75; return [u * 0.82 + v * 0.57, v * 0.82 - u * 0.57]; }, lies = (k) => { const [a, b] = spot(k); return land.stubble(a, b) >= 0.45 && noise(k * 0.16, row * 3.1, 69) >= 0.34 && maps.path(a, b) <= 0.30; };
      const [x, z] = spot(t);
      if (x < X || z < Z || x >= X + CELL || z >= Z + CELL || !lies(t) || free(x, z) < 0.9 || T.normalAt(x, z, _n).y < 0.93) continue;       // on a bank nobody has mown
      const end = !lies(t - 1) || !lies(t + 1);                        // where a row stops it runs out in a small heap
      const yaw = Math.atan2(-0.82, 0.57) + (noise(t * 0.3, row, 70) - 0.5) * 0.3 + (end ? (rnd() - 0.5) * 1.6 : 0) + (rnd() < 0.5 ? Math.PI : 0);
      const by = (a, b) => (H(x + a, z + b) - H(x - a, z - b)) / 1.8;      // it lies on the slope: rise per metre in x and z
      swathes.push(item(x, H(x, z) - 0.035, z, yaw, (end ? 0.66 : 0.98) + rnd() * 0.2, 0.86 + rnd() * 0.24, { tilt: [by(0.9, 0), by(0, 0.9)] }));
    }
    made++;
    return { i: ci, j: cj, x: mx, z: mz, y: H(mx, mz), grass: pack(near), far: pack(far), plants, litter, swathes, used: 0 };
  }
  let turn = 0, todo = null;
  return {
    cells,
    get made() { return made; },
    turn() { turn++; },
    /** Make one cell that is not there yet, the nearest along the way first; false when all are made. */
    ahead(z) {
      todo ??= Array.from({ length: Math.ceil(sx / CELL) * Math.ceil(sz / CELL) }, (_, k) => [k % Math.ceil(sx / CELL), Math.floor(k / Math.ceil(sx / CELL))]);
      let best = -1, most = 1e9;
      for (let k = 0; k < todo.length; k++) { const d = Math.abs((todo[k][1] + 0.5) * CELL - z); if (d < most) { most = d; best = k; } }
      while (best >= 0) { const [i, j] = todo[best]; todo[best] = todo[todo.length - 1]; todo.pop(); const id = i + j * 1000; if (!cells.has(id) && this.at(i, j, true, performance.now() + 1.2) === undefined) todo.push([i, j]); return true; }
      return false;
    },
    /** @param {boolean} build make it if it is not there yet, until the clock shows `until`; undefined = not yet made */
    at(i, j, build, until = Infinity) {
      const id = i + j * 1000;
      let c = cells.get(id);
      if (c === undefined && build) {
        const job = open.get(id) ?? make(i, j);
        for (;;) { const step = job.next(); if (step.done) { c = step.value; break; } if (performance.now() > until) { open.set(id, job); return undefined; } }
        open.delete(id); cells.set(id, c);
        if (cells.size > KEEP) for (const [k, o] of cells) if (o && turn - o.used > 40) { cells.delete(k); if (cells.size <= KEEP * 0.8) break; }
      }
      if (c) c.used = turn;
      return c;
    },
  };
}
