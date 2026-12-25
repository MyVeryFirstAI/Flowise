// Spatial batching of props: static geometry merged per (cell, material), instanced geometry per (cell, model).
// Cells are hidden beyond the fog distance; "near" buckets (grass and other small plants) much earlier.
import * as THREE from '../../three.js';
import { mergeChunks, toGeometry } from './geo.js';
import { propMaterial } from './mats.js';

/** Edge length of a batching cell in metres. */
export const CELL_SIZE = 48;

/** Materials whose few, scattered triangles are merged level-wide instead of per cell. */
const GLOBAL_MATERIALS = new Set(['metal', 'glow', 'ember', 'cloth', 'crystal', 'ice', 'snow']);
/** Materials that never cast shadows. */
const NO_SHADOW = new Set(['glow', 'ember', 'crystal']);
/** Static cell buckets smaller than this are folded into the level-wide mesh of their material. */
const MIN_CELL_VERTS = 500;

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
    /** cell key → {group, near, cx, cz} */
    this.cells = new Map();
    this._static = new Map();        // `${cell}|${mat}` → {cell, mat, chunks, verts}
    this._models = new Map();        // model key → {geometry, mat, shadow, near, density}
    this._inst = new Map();          // `${cell}|${model}` → {cell, model, matrices: number[], colors: number[]|null}
    this._densityMeshes = [];        // instanced meshes whose count follows the grass density
    this._geometries = [];
    this.stats = { staticMeshes: 0, instancedMeshes: 0, instances: 0, triangles: 0 };
    this._density = 1;
  }

  _cellKey(x, z) {
    const cx = Math.max(0, Math.floor(x / CELL_SIZE)), cz = Math.max(0, Math.floor(z / CELL_SIZE));
    return cx * 1000 + cz;
  }

  _cell(key) {
    let cell = this.cells.get(key);
    if (!cell) {
      const cx = Math.floor(key / 1000), cz = key % 1000;
      cell = { group: new THREE.Group(), near: null, cx, cz, x0: cx * CELL_SIZE, z0: cz * CELL_SIZE, pad: 0 };
      cell.group.name = `cell:${cx}:${cz}`;
      this.cells.set(key, cell);
      this.group.add(cell.group);
    }
    return cell;
  }

  /**
   * Add static geometry (world matrix applied at finalize).
   * @param {string} mat prop material key
   * @param {import('./geo.js').GeoData} data
   * @param {THREE.Matrix4} matrix
   */
  addStatic(mat, data, matrix) {
    if (!data || !data.count) return;
    const e = matrix.elements;
    const cell = GLOBAL_MATERIALS.has(mat) ? -1 : this._cellKey(e[12], e[14]);
    const key = `${cell}|${mat}`;
    let bucket = this._static.get(key);
    if (!bucket) { bucket = { cell, mat, chunks: [], verts: 0 }; this._static.set(key, bucket); }
    bucket.chunks.push({ data, matrix: matrix.clone() });
    bucket.verts += data.count;
  }

  /**
   * Register an instanced model once.
   * @param {string} key unique model key
   * @param {() => import('./geo.js').GeoData} build geometry factory (called on first use)
   * @param {{mat:string, shadow?:boolean, near?:boolean, density?:boolean}} opts
   *   near: only drawn close to the camera · density: instance count follows the grass density setting
   */
  model(key, build, opts) {
    let model = this._models.get(key);
    if (!model) {
      const geometry = toGeometry(build());
      this._geometries.push(geometry);
      model = { key, geometry, mat: opts.mat, shadow: !!opts.shadow, near: !!opts.near, density: !!opts.density };
      this._models.set(key, model);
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
    const cell = this._cellKey(e[12], e[14]);
    const bk = `${cell}|${key}`;
    let bucket = this._inst.get(bk);
    if (!bucket) { bucket = { cell, model, matrices: [], colors: [] }; this._inst.set(bk, bucket); }
    for (let k = 0; k < 16; k++) bucket.matrices.push(e[k]);
    if (color) bucket.colors.push(color[0], color[1], color[2]); else bucket.colors.push(1, 1, 1);
  }

  /** Create all meshes. Call once after every prop has been added. */
  finalize() {
    // fold tiny static buckets into the level-wide mesh of their material
    for (const [key, b] of [...this._static]) {
      if (b.cell < 0 || b.verts >= MIN_CELL_VERTS) continue;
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
        const cell = this._cell(b.cell), bb = geometry.boundingBox;
        cell.group.add(mesh);
        cell.pad = Math.max(cell.pad, cell.x0 - bb.min.x, bb.max.x - cell.x0 - CELL_SIZE, cell.z0 - bb.min.z, bb.max.z - cell.z0 - CELL_SIZE);
      }
      this.stats.staticMeshes++;
      this.stats.triangles += geometry.index.count / 3;
    }
    this._static.clear();

    for (const b of this._inst.values()) {
      const n = b.matrices.length / 16, model = b.model;
      const mesh = new THREE.InstancedMesh(model.geometry, propMaterial(model.mat), n);
      mesh.name = `inst:${model.key}`;
      mesh.instanceMatrix.array.set(b.matrices);
      let tinted = false;
      for (let k = 0; k < b.colors.length; k++) if (b.colors[k] !== 1) { tinted = true; break; }
      if (tinted) {
        for (let k = 0; k < n; k++) mesh.setColorAt(k, _c.setRGB(b.colors[k * 3], b.colors[k * 3 + 1], b.colors[k * 3 + 2]));
      }
      mesh.castShadow = model.shadow;
      mesh.receiveShadow = !model.near;
      mesh.matrixAutoUpdate = false;
      mesh.computeBoundingSphere();
      const cell = this._cell(b.cell);
      if (model.near) {
        if (!cell.near) { cell.near = new THREE.Group(); cell.near.name = 'near'; cell.group.add(cell.near); }
        cell.near.add(mesh);
      } else cell.group.add(mesh);
      // instances may reach beyond the cell: remember the overhang for distance culling
      const s = mesh.boundingSphere;
      cell.pad = Math.max(cell.pad, cell.x0 - (s.center.x - s.radius), s.center.x + s.radius - cell.x0 - CELL_SIZE,
        cell.z0 - (s.center.z - s.radius), s.center.z + s.radius - cell.z0 - CELL_SIZE, 0);
      if (model.density) { mesh.userData.full = n; this._densityMeshes.push(mesh); }
      this.stats.instancedMeshes++;
      this.stats.instances += n;
      this.stats.triangles += (model.geometry.index.count / 3) * n;
    }
    this._inst.clear();
    this.setDensity(this._density);
  }

  /** Share of density-controlled instances (grass) that is drawn, 0..1. */
  setDensity(k) {
    this._density = k;
    for (const mesh of this._densityMeshes) mesh.count = Math.max(1, Math.round(mesh.userData.full * k));
  }

  /**
   * Show only cells within range of the camera.
   * @param {{x:number, z:number}} cam @param {number} viewDist cells beyond are hidden @param {number} nearDist limit for near-only buckets
   */
  cull(cam, viewDist, nearDist) {
    for (const cell of this.cells.values()) {
      const dx = Math.max(cell.x0 - cam.x, 0, cam.x - cell.x0 - CELL_SIZE);
      const dz = Math.max(cell.z0 - cam.z, 0, cam.z - cell.z0 - CELL_SIZE);
      const d = Math.hypot(dx, dz) - cell.pad;
      cell.group.visible = d < viewDist;
      if (cell.near) cell.near.visible = d < nearDist;
    }
  }

  /** Free every geometry created by the batcher. */
  dispose() {
    for (const g of this._geometries) g.dispose();
    this._geometries.length = 0;
    this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    this.group.removeFromParent();
    this.group.clear();
    this.cells.clear();
    this._models.clear();
    this._densityMeshes.length = 0;
  }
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
