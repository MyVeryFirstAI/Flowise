// Spatial batching of props.
//  · Static geometry is merged per (cell, material); cells beyond the fog distance are hidden.
//  · Instanced models get ONE InstancedMesh per model for the whole level. Their instances are stored per cell, and the
//    instance buffer is refilled with the cells in range whenever that set changes (a few times per minute), so the
//    number of draw calls equals the number of distinct models in range - no matter how large the level is.
//  · Cells behind the camera are left out as well (cull() gets the view sector), except those right around it, whose
//    shadows may fall into the picture.
//  · Tiers limit the range: 'near' (grass), 'mid' (small plants, pebbles) and 'far' (to the fog). Far models may name
//    a shared low-detail model that takes over at a distance.
import * as THREE from '../../three.js';
import { mergeChunks, toGeometry } from './geo.js';
import { propMaterial } from './mats.js';

/** Edge length of a cell of merged static geometry in metres. */
const CELL_SIZE = 48;
/** Cell sizes of the instancing tiers: the smaller, the tighter the range limit (and the more often buffers refill). */
const TIER_CELL = { far: 16, mid: 32, near: 16 };
/** Metres of hysteresis around every range limit, so a camera on a boundary does not cause refills. */
const HYSTERESIS = 3;

/** Materials whose few, scattered triangles are merged level-wide instead of per cell. */
const GLOBAL_MATERIALS = new Set(['metal', 'glow', 'ember', 'cloth', 'crystal', 'ice', 'snow']);
/** Materials that never cast shadows. */
const NO_SHADOW = new Set(['glow', 'ember', 'crystal']);
/** Static cell buckets smaller than this are folded into the level-wide mesh of their material. */
const MIN_CELL_VERTS = 2500;

/** Cells nearer than this are drawn even behind the camera: their trees and rocks cast shadows into the picture. */
const ALWAYS_NEAR = 8;
const SMALL_TIERS = ['mid', 'near'];
/** From this share of their range on, grass and flowers stand thinner: THIN × the usual density. */
const THIN_FROM = 0.5, THIN = 0.55;

const _m = new THREE.Matrix4();
const _c = new THREE.Color();

/**
 * Collects prop geometry during level build and turns it into few draw calls.
 */
export class Batcher {
  /** @param {number[]} size level size [w, d] */
  constructor(size) {
    this.size = size;
    this.group = new THREE.Group();
    this.group.name = 'props';
    /** static cells: key → {group, x0, z0, size, pad} */
    this.cells = new Map();
    /** instancing cells per tier: key → {x0, z0, size, pad, range, state}; 0 hidden · 1 far · 2 low detail · 3 full detail; `range` is
     *  what the distance asks for, `state` what is drawn after leaving out cells outside the view */
    this.tiers = { far: new Map(), mid: new Map(), near: new Map() };
    this._static = new Map();        // `${cell}|${mat}` → {cell, mat, chunks, verts}
    this._models = new Map();        // model key → model record (see model())
    this._pools = [];                // finalized models: {mesh, tier, ranges, matrices, colors, sources, density, shadow}
    this._geometries = [];
    this.stats = { staticMeshes: 0, instancedMeshes: 0, instances: 0, triangles: 0 };
    this._density = 1;
    this._dirty = { far: true, mid: true, near: true };
  }

  _cellKey(x, z, size = CELL_SIZE) {
    const cx = Math.max(0, Math.floor(x / size)), cz = Math.max(0, Math.floor(z / size));
    return cx * 1000 + cz;
  }

  _cell(map, key, size) {
    let cell = map.get(key);
    if (!cell) {
      cell = { group: null, x0: Math.floor(key / 1000) * size, z0: (key % 1000) * size, size, pad: 0, state: 0, range: 0 };
      map.set(key, cell);
    }
    return cell;
  }

  /**
   * Add static geometry (world matrix applied at finalize).
   * @param {string} mat prop material key
   * @param {import('./geo.js').GeoData} data
   * @param {THREE.Matrix4} matrix
   * @param {boolean} [keep] always keep the cell apart from the level-wide mesh, so that it vanishes beyond the view distance
   */
  addStatic(mat, data, matrix, keep = false) {
    if (!data || !data.count) return;
    const e = matrix.elements;
    const cell = GLOBAL_MATERIALS.has(mat) && !keep ? -1 : this._cellKey(e[12], e[14]);
    const key = `${cell}|${mat}`;
    let bucket = this._static.get(key);
    if (!bucket) { bucket = { cell, mat, chunks: [], verts: 0, keep: false }; this._static.set(key, bucket); }
    bucket.keep ||= keep;
    bucket.chunks.push({ data, matrix: matrix.clone() });
    bucket.verts += data.count;
  }

  /**
   * Register an instanced model once.
   * @param {string} key unique model key
   * @param {() => import('./geo.js').GeoData} build geometry factory (called on first use)
   * @param {{mat:string, shadow?:boolean, tier?:'far'|'mid'|'near', density?:boolean, lod?:Lod, far?:Lod}} opts
   *   tier: how far the model is drawn (near: grass range, mid: small things, far: to the fog) · density: instance
   *   count follows the grass density setting · lod: low-detail
   *   model used beyond the lod distance · far: the coarsest one, beyond the far distance (Lod = {key, build})
   */
  model(key, build, opts) {
    let model = this._models.get(key);
    if (!model) {
      const geometry = toGeometry(build());
      this._geometries.push(geometry);
      model = { key, geometry, mat: opts.mat, shadow: !!opts.shadow, tier: opts.tier ?? 'far', density: !!opts.density,
        cells: new Map(), count: 0, low: null, far: null, sources: null };
      this._models.set(key, model);
      for (const [slot, lod] of [['low', opts.lod], ['far', opts.far]]) {
        if (!lod) continue;
        model[slot] = this.model(lod.key, lod.build, { mat: opts.mat });
        (model[slot].sources ??= []).push(model);
      }
    }
    return model;
  }

  /**
   * Add one instance of a registered model.
   * @param {string} key model key
   * @param {THREE.Matrix4} matrix world matrix
   * @param {number[]|null} [color] linear rgb tint
   */
  addInstance(key, matrix, color = null) {
    const model = this._models.get(key);
    if (!model) return;
    const e = matrix.elements;
    const size = TIER_CELL[model.tier], ck = this._cellKey(e[12], e[14], size);
    let bucket = model.cells.get(ck);
    if (!bucket) { bucket = { cell: this._cell(this.tiers[model.tier], ck, size), matrices: [], colors: [] }; model.cells.set(ck, bucket); }
    for (let k = 0; k < 16; k++) bucket.matrices.push(e[k]);
    if (color) bucket.colors.push(color[0], color[1], color[2]); else bucket.colors.push(1, 1, 1);
    model.count++;
    // instances may reach beyond their cell: remember the overhang for distance culling
    const cell = bucket.cell, s = model.geometry.boundingSphere;
    const reach = (Math.hypot(s.center.x, s.center.z) + s.radius) * Math.hypot(e[0], e[1], e[2]);
    cell.pad = Math.max(cell.pad, cell.x0 - e[12] + reach, e[12] + reach - cell.x0 - cell.size, cell.z0 - e[14] + reach, e[14] + reach - cell.z0 - cell.size);
  }

  /** Create all meshes. Call once after every prop has been added. */
  finalize() {
    // fold tiny static buckets into the level-wide mesh of their material
    for (const [key, b] of [...this._static]) {
      if (b.cell < 0 || b.keep || b.verts >= MIN_CELL_VERTS) continue;
      const gk = `-1|${b.mat}`;
      let g = this._static.get(gk);
      if (!g) { g = { cell: -1, mat: b.mat, chunks: [], verts: 0 }; this._static.set(gk, g); }
      for (const ch of b.chunks) g.chunks.push(ch);
      g.verts += b.verts;
      this._static.delete(key);
    }
    for (const b of this._static.values()) {
      const geometry = mergeChunks(b.chunks);
      this._geometries.push(geometry);
      const mesh = new THREE.Mesh(geometry, propMaterial(b.mat));
      mesh.name = `static:${b.mat}`;
      mesh.castShadow = !NO_SHADOW.has(b.mat);
      mesh.receiveShadow = b.mat !== 'glow';
      mesh.matrixAutoUpdate = false;
      if (b.cell < 0) this.group.add(mesh);
      else {
        const cell = this._cell(this.cells, b.cell, CELL_SIZE), bb = geometry.boundingBox;
        if (!cell.group) { cell.group = new THREE.Group(); cell.group.name = `cell:${b.cell}`; cell.group.visible = false; this.group.add(cell.group); }
        cell.group.add(mesh);
        cell.pad = Math.max(cell.pad, cell.x0 - bb.min.x, bb.max.x - cell.x0 - cell.size, cell.z0 - bb.min.z, bb.max.z - cell.z0 - cell.size);
      }
      this.stats.staticMeshes++;
      this.stats.triangles += geometry.index.count / 3;
    }
    this._static.clear();

    for (const model of this._models.values()) {
      // capacity: own instances, or (low-detail models) those of every model that falls back to this one
      const capacity = model.count + (model.sources ? model.sources.reduce((n, m) => n + m.count, 0) : 0);
      if (!capacity) continue;
      const matrices = new Float32Array(model.count * 16), colors = new Float32Array(model.count * 3), ranges = [];
      let at = 0, tinted = false;
      for (const b of model.cells.values()) {
        const n = b.matrices.length / 16;
        matrices.set(b.matrices, at * 16);
        colors.set(b.colors, at * 3);
        ranges.push({ cell: b.cell, start: at, count: n });
        at += n;
      }
      for (let k = 0; k < colors.length && !tinted; k++) tinted = colors[k] !== 1;
      model.cells = null;
      model.matrices = matrices; model.colors = colors; model.ranges = ranges; model.tinted = tinted;
      const mesh = new THREE.InstancedMesh(model.geometry, propMaterial(model.mat), capacity);
      mesh.name = `inst:${model.key}`;
      mesh.count = 0;
      mesh.visible = false;
      mesh.castShadow = model.shadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;                        // cull() already leaves out what lies outside the view
      model.mesh = mesh;
      this.group.add(mesh);
      this._pools.push(model);
      this.stats.instancedMeshes++;
      this.stats.instances += model.count;
      this.stats.triangles += (model.geometry.index.count / 3) * model.count;
    }
    for (const model of this._pools) {
      const tinted = model.tinted || !!model.sources?.some((m) => m.tinted);
      if (tinted) model.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(model.mesh.instanceMatrix.count * 3).fill(1), 3);
    }
  }

  /** Share of density-controlled instances (grass) that is drawn, 0..1. */
  setDensity(k) {
    if (k === this._density) return;
    this._density = k;
    this._dirty.far = this._dirty.mid = this._dirty.near = true;
  }

  /**
   * Show only what lies within range of the camera and pick the level of detail.
   * @param {{x:number, z:number}} cam
   * @param {{view:number, mid:number, near:number, lod:number, far:number}} dist view: cells beyond are hidden · mid / near: limits
   *   of the 'mid' and 'near' tiers · lod / far: distances at which low-detail and
   *   far models take over
   * @param {{x:number, z:number, half:number}|null} [view] horizontal view direction (unit vector) and half opening angle
   *   of the sector to draw; null draws all around
   */
  cull(cam, dist, view = null) {
    const dirty = this._dirty;
    for (const cell of this.cells.values()) cell.group.visible = within(cellDistance(cell, cam), dist.view, cell.group.visible);
    for (const cell of this.tiers.far.values()) {
      const d = cellDistance(cell, cam);
      cell.range = !within(d, dist.view, cell.range > 0) ? 0 : within(d, dist.lod, cell.range === 3) ? 3 : within(d, dist.far, cell.range > 1) ? 2 : 1;
      const state = cell.range && (d < ALWAYS_NEAR || inSector(cell, cam, view)) ? cell.range : 0;
      if (state !== cell.state) { cell.state = state; dirty.far = true; }
    }
    for (const tier of SMALL_TIERS) {
      for (const cell of this.tiers[tier].values()) {
        const d = cellDistance(cell, cam);
        cell.range = !within(d, dist[tier], cell.range > 0) ? 0 : within(d, dist[tier] * THIN_FROM, cell.range === 3) ? 3 : 1;
        const state = cell.range && inSector(cell, cam, view) ? cell.range : 0;
        if (state !== cell.state) { cell.state = state; dirty[tier] = true; }
      }
    }
    if (!dirty.far && !dirty.mid && !dirty.near) return;
    for (const model of this._pools) if (dirty[model.tier]) this._fill(model);
    dirty.far = dirty.mid = dirty.near = false;
  }

  /** Refill the instance buffer of one model with the cells that are in range. */
  _fill(model) {
    const mesh = model.mesh;
    const out = mesh.instanceMatrix.array, outColor = mesh.instanceColor?.array ?? null;
    let n = 0;
    // own instances: at full detail (or at any detail when the model has no low-detail stand-in)
    const density = model.density ? this._density : 1;
    n = copyRanges(model, model.low ? 3 : 1, 3, density, model.density ? density * THIN : 1, out, outColor, n);
    if (model.sources) {
      for (const src of model.sources) {
        const lo = model === src.far ? 1 : src.far ? 2 : 1, hi = model === src.far ? 1 : 2;
        n = copyRanges(src, lo, hi, 1, 1, out, outColor, n);
      }
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, n * 16);
    mesh.instanceMatrix.needsUpdate = true;
    if (outColor) {
      mesh.instanceColor.clearUpdateRanges();
      mesh.instanceColor.addUpdateRange(0, n * 3);
      mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Free every geometry created by the batcher. */
  dispose() {
    for (const g of this._geometries) g.dispose();
    this._geometries.length = 0;
    for (const model of this._pools) model.mesh.dispose();
    this._pools.length = 0;
    this.group.removeFromParent();
    this.group.clear();
    this.cells.clear();
    for (const map of Object.values(this.tiers)) map.clear();
    this._models.clear();
  }
}

/** Range test with hysteresis: things already shown stay a little longer. */
function within(d, limit, shown) { return d < (shown ? limit + HYSTERESIS : limit - HYSTERESIS); }

/** Whether a cell (as a circle around its square and overhang) touches the view sector. */
function inSector(cell, cam, view) {
  if (!view) return true;
  const half = cell.size / 2, dx = cell.x0 + half - cam.x, dz = cell.z0 + half - cam.z, d = Math.hypot(dx, dz);
  const r = half * Math.SQRT2 + cell.pad;
  if (d <= r) return true;
  return Math.acos(Math.min(1, Math.max(-1, (dx * view.x + dz * view.z) / d))) - Math.asin(r / d) < view.half;
}

/**
 * Append the instances of `model` whose cell state lies in [lo, hi] to an instance buffer; returns the new count.
 * `density` is the share of instances drawn, `thin` the share in cells of state 1.
 */
function copyRanges(model, lo, hi, density, thin, out, outColor, n) {
  const ranges = model.ranges;
  for (let k = 0; k < ranges.length; k++) {
    const r = ranges[k], state = r.cell.state;
    if (state < lo || state > hi) continue;
    const share = state === 1 ? thin : density, count = share < 1 ? Math.ceil(r.count * share) : r.count;
    out.set(model.matrices.subarray(r.start * 16, (r.start + count) * 16), n * 16);
    if (outColor) outColor.set(model.colors.subarray(r.start * 3, (r.start + count) * 3), n * 3);
    n += count;
  }
  return n;
}

/** Horizontal distance from the camera to the content of a cell (0 inside). */
function cellDistance(cell, cam) {
  const dx = Math.max(cell.x0 - cam.x, 0, cam.x - cell.x0 - cell.size);
  const dz = Math.max(cell.z0 - cam.z, 0, cam.z - cell.z0 - cell.size);
  return Math.hypot(dx, dz) - cell.pad;
}

/**
 * Shear a placement matrix so that flat things follow sloping ground (up to about 24 degrees).
 * @param {THREE.Matrix4} m result of placement() @param {number} gx ground slope dy/dx @param {number} gz ground slope dy/dz
 */
export function followSlope(m, gx, gz) {
  const e = m.elements, steep = Math.max(1, Math.hypot(gx, gz) / 0.45);
  gx /= steep; gz /= steep;
  e[1] = e[0] * gx + e[2] * gz;
  e[9] = e[8] * gx + e[10] * gz;
  return m;
}

/** Compose a placement matrix: position, yaw and uniform or [x,y,z] scale. */
export function placement(x, y, z, yaw = 0, scale = 1, out = _m) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const sx = Array.isArray(scale) ? scale[0] : scale, sy = Array.isArray(scale) ? scale[1] : scale, sz = Array.isArray(scale) ? scale[2] : scale;
  const e = out.elements;
  e[0] = c * sx; e[1] = 0; e[2] = -s * sx; e[3] = 0;
  e[4] = 0; e[5] = sy; e[6] = 0; e[7] = 0;
  e[8] = s * sz; e[9] = 0; e[10] = c * sz; e[11] = 0;
  e[12] = x; e[13] = y; e[14] = z; e[15] = 1;
  return out;
}
