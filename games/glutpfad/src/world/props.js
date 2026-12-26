// Props of a level: scattered vegetation and rocks (one instanced mesh per model, refilled with what is in range),
// buildings and structures (merged per cell and material), line props (fences, walls, cliffs) and the interactive
// objects of the architecture contract.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { TAU, clamp, makeRng } from '../core/util.js';
import { OBJECT_TYPES, SCATTER_TYPES, SINGLE_PROPS, LINE_PROPS } from '../story/schema.js';
import { Batcher, placement, followSlope } from './props/batch.js';
import { FireSystem } from './props/fire.js';
import { propMaterial, propUniforms, NEAR_FADE_START, NEAR_FADE_END } from './props/mats.js';
import { aimSight } from '../render/sight.js';
import { toGeometry } from './props/geo.js';
import { Parts } from './props/model.js';
import { biomeLook } from './props/look.js';
import { TREES, buildTree, buildBush, buildGrass, buildReeds, buildFlowers, buildMushrooms, buildStump, buildLog } from './props/vegetation.js';
import { MINERALS, buildMineral, rockFootprint } from './props/rocks.js';
import { STRUCTURES } from './props/structures.js';
import { LINES, buildLine, lineEnds } from './props/lines.js';
import { createObject, createPickupObject } from './props/objects.js';

const warn = (msg) => console.warn(`[props] ${msg}`);
const nextTick = () => new Promise((resolve) => setTimeout(resolve, 0));

const GRASS_DENSITY = { low: 0.35, medium: 0.7, high: 1 };
const CULL_INTERVAL = 0.25;
/** The drawn sector is this much wider than the picture on either side (radians) … */
const VIEW_MARGIN = 0.45;
/** … and follows the camera once it has turned (radians) or moved (metres) this far since the last time. */
const VIEW_TURN = 0.2, VIEW_MOVE = 2;
/** Distance beyond which the moving parts of interactive objects are not drawn (their static parts still are). */
const OBJECT_DISTANCE = 130;
/** Distance at which trees switch to their low-detail geometry (and stop casting shadows), by quality tier. */
const LOD_DISTANCE = { low: 8, medium: 15, high: 26 };
/** Distance at which trees are reduced to their outline, by quality tier. */
const FAR_DISTANCE = { low: 30, medium: 42, high: 70 };
/** Distance at which small things (bushes, mushrooms, logs, stones) have faded out, by quality tier. */
const MID_DISTANCE = { low: 50, medium: 68, high: 68 };
/**
 * Dense chapters would blow the triangle budget: while a frame has more triangles than this (by quality tier), the
 * distances above shrink step by step down to RELIEF_MIN, and grow back once there is room again.
 */
const TRIANGLE_GOAL = { low: 230000, medium: 310000, high: 600000 };
const RELIEF_MIN = 0.45, RELIEF_DOWN = 0.05, RELIEF_UP = 0.02, RELIEF_BAND = 0.82;
/** Radius kept free of scatter around single props and objects, by type (default 2.5 m). */
const KEEP_OUT = { house: 6, barn: 7.5, hut: 4, windmill: 5, watchtower: 3.5, tower: 4.5, ruin_tower: 5, elven_tree: 7, elven_platform: 5.5,
  beacon: 4.5, gate: 6, bridge: 7, moonwell: 3.5, tent: 3.5, market_stall: 3.5, forge: 3.5, statue: 3, dock: 5, boat: 3, ruin_arch: 4, ruin_wall: 4,
  barricade: 4, stairs: 4, throne: 3.5, altar: 3, pickup: 1.2, torch: 1, signpost: 1.2, lantern_post: 1.2, crate: 1.2, barrel: 1.2 };

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = [1, 1, 1];

/**
 * Build-time and run-time state of the props of one level. Builders in PROP_BUILDERS receive it as `ctx`.
 */
class PropContext {
  constructor(level, chapterDef) {
    this.level = level;
    this.chapter = chapterDef;
    this.biome = level.biome ?? chapterDef?.terrain?.biome ?? 'meadow';
    this.look = biomeLook(this.biome);
    this.rng = typeof level.rng === 'function' ? level.rng : makeRng(7);
    this.size = level.size ?? [200, 200];
    this.batch = new Batcher(this.size);
    this.fire = new FireSystem();
    this.group = this.batch.group;
    this.group.add(this.fire.root);
    /** group for meshes that move (objects, sails) */
    this.dynamic = new THREE.Group();
    this.dynamic.name = 'props:dynamic';
    this.group.add(this.dynamic);
    this.colliders = [];
    this.surfaces = [];
    this.objects = {};
    /** things with update(dt) that run every frame */
    this.updaters = [];
    /** objects that are currently animating a state change */
    this.animating = new Set();
    this.keepOuts = [];
    this.models = new Map();
    this.geometries = [];
    this.time = 0;
    this._colliderId = 0;
    this._objectId = 0;
    this._pickupId = 0;
    this._cull = 0;
    /** camera position and drawn sector of the last culling pass, see prepareView() */
    this._view = { x: 0, z: 1, half: 7, px: 1e9, pz: 1e9 };
    this._dist = { view: 400, mid: MID_DISTANCE.medium + 4, near: NEAR_FADE_END + 4, lod: LOD_DISTANCE.medium, far: FAR_DISTANCE.medium };
    /** ranges at full reach (by quality tier) and the share of them in use, see relieve() */
    this._reach = { mid: MID_DISTANCE.medium, lod: LOD_DISTANCE.medium, far: FAR_DISTANCE.medium };
    this._relief = 1;
    this._off = null;
    this.disposed = false;
  }

  /** Ground height. */
  ground(x, z) { return this.level.heightAt(x, z); }

  /** Deterministic sub-generator, so one scatter does not shift the randomness of the next. */
  subRng() { return makeRng(Math.floor(this.rng() * 2147483647) + 1); }

  /** Register a static collider (returned to the level, which adds it). Returns its id. */
  collide(def) {
    const id = def.id ?? `prop${++this._colliderId}`;
    this.colliders.push({ ...def, id });
    return id;
  }

  /**
   * Cached static model.
   * @param {string} key @param {(P: Parts) => void} build @param {boolean} [dark] without any light or fire
   * @returns {import('./props/model.js').Model}
   */
  model(key, build, dark = false) {
    if (dark) key += ':dark';
    let model = this.models.get(key);
    if (!model) {
      const P = new Parts(hashString(dark ? key.slice(0, -5) : key), dark);
      build(P);
      model = P.build();
      this.models.set(key, model);
    }
    return model;
  }

  /**
   * Place a static model: merges its geometry into the cell batches and registers colliders, emitters and movers.
   * @returns {{sprites:number[], lights:object[]}} handles of the emitters created for this placement
   */
  place(model, x, y, z, yaw = 0, scale = 1, opts = {}) {
    const matrix = placement(x, y, z, yaw, scale, new THREE.Matrix4());
    if (opts.batch !== false) for (const part of model.parts) this.batch.addStatic(part.mat, part.data, matrix, opts.landmark);
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const wx = (lx, lz) => x + (lx * cs + lz * sn) * scale, wz = (lx, lz) => z + (-lx * sn + lz * cs) * scale;
    if (opts.colliders !== false) {
      for (const c of model.colliders) {
        if (c.r !== undefined) this.collide({ x: wx(c.x, c.z), z: wz(c.x, c.z), r: c.r * scale, h: c.h === undefined ? undefined : c.h * scale });
        else this.collide({ x1: wx(c.x1, c.z1), z1: wz(c.x1, c.z1), x2: wx(c.x2, c.z2), z2: wz(c.x2, c.z2), thick: c.thick * scale, h: c.h === undefined ? undefined : c.h * scale });
      }
    }
    const out = { sprites: [], lights: [] };
    for (const e of model.emitters) {
      const ex = wx(e.x, e.z), ey = y + e.y * scale, ez = wz(e.x, e.z);
      if (e.kind === 'light') out.lights.push(this.fire.addLight({ ...e, x: ex, y: ey, z: ez, dist: (e.dist ?? 16) * Math.max(1, scale), on: opts.on ?? 1 }));
      else out.sprites.push(this.fire.add({ kind: e.kind, x: ex, y: ey, z: ez, w: e.w * scale, h: e.h * scale, color: e.color, amp: (opts.on ?? 1) * e.amp }));
    }
    for (const mv of model.movers) {
      const mesh = this.mesh(mv.data, mv.mat);
      mesh.position.set(wx(mv.pivot[0], mv.pivot[2]), y + mv.pivot[1] * scale, wz(mv.pivot[0], mv.pivot[2]));
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = yaw;
      mesh.scale.setScalar(scale);
      this.dynamic.add(mesh);
      const speed = mv.speed * (0.8 + this.rng() * 0.4);
      this.updaters.push({ update: (dt) => { mesh.rotation[mv.axis] += speed * dt; } });
    }
    return out;
  }

  /** Mesh for a moving part (geometry is disposed with the level). */
  mesh(data, mat, shadow = true) {
    const geometry = toGeometry(data);
    this.geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, propMaterial(mat));
    mesh.castShadow = shadow && mat !== 'glow';
    mesh.receiveShadow = mat !== 'glow';
    return mesh;
  }

  /** Keep scatter away from a circle. */
  keepOut(x, z, r) { this.keepOuts.push({ x, z, r, seg: false }); }

  /** Keep scatter away from a thick line. */
  keepOutLine(x1, z1, x2, z2, half) { this.keepOuts.push({ x: x1, z: z1, vx: x2 - x1, vz: z2 - z1, r: half, seg: true }); }

  /** True when (x,z) lies in a kept-free area. */
  isKeptFree(x, z, pad = 0) {
    const list = this.keepOuts;
    for (let k = 0; k < list.length; k++) {
      const c = list[k];
      let cx = c.x, cz = c.z;
      if (c.seg) {
        const len2 = c.vx * c.vx + c.vz * c.vz;
        const t = len2 > 0 ? clamp(((x - c.x) * c.vx + (z - c.z) * c.vz) / len2, 0, 1) : 0;
        cx += c.vx * t; cz += c.vz * t;
      }
      const r = c.r + pad;
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r) return true;
    }
    return false;
  }

  /** Add one tree instance (and its trunk collider when it stands where actors can walk). */
  tree(species, x, z, scale, yaw, rng) {
    const def = TREES[species] ?? TREES.oak, name = TREES[species] ? species : 'oak';
    const variant = variantOf(rng, def.variants, 2);
    const key = `tree:${name}:${variant}`;
    this.batch.model(key, () => buildTree(name, variant, this.look, false), {
      mat: 'veg', shadow: true, lod: { key: `${key}:low`, build: () => buildTree(name, variant, this.look, true) },
      far: { key: `${key}:far`, build: () => buildTree(name, variant, this.look, 2) },
    });
    const k = 0.84 + rng() * 0.3;
    _s[0] = _s[2] = scale * (0.92 + rng() * 0.16); _s[1] = scale * (0.9 + rng() * 0.2);      // same model, different build
    this.batch.addInstance(key, placement(x, this.ground(x, z) - 0.08, z, yaw, _s, _m), [k * (0.95 + rng() * 0.1), k, k * (0.95 + rng() * 0.1)]);
    if (this.level.edgeDistance(x, z) < 2) this.collide({ x, z, r: def.trunkR * scale, h: 6 });
  }

  /**
   * Add one instance of a mineral model (rock, crystal cluster …). `small` things are drawn at mid range only.
   */
  mineral(kind, x, z, scale, yaw, rng, small = false) {
    const def = MINERALS[kind];
    const variant = variantOf(rng, def.variants, small ? 2 : 3);
    const key = `${kind}:${variant}${small ? ':s' : ''}`;
    this.batch.model(key, () => buildMineral(kind, variant, this.look), small ? { mat: `${def.mat}Mid`, tier: 'mid' } : { mat: def.mat, shadow: def.shadow });
    const k = 0.85 + rng() * 0.3;
    let y = this.ground(x, z);
    if (kind === 'rock' && scale > 0.6) {                   // on a slope a big rock sinks in until its lower side touches
      const d = 0.75 * scale, low = Math.min(this.ground(x + d, z), this.ground(x - d, z), this.ground(x, z + d), this.ground(x, z - d));
      y -= clamp(y - low - 0.3 * scale, 0, 0.7 * scale);
    }
    placement(x, y, z, yaw, scale, _m);
    if (def.flat) followSlope(_m, (this.ground(x + 1, z) - this.ground(x - 1, z)) / 2, (this.ground(x, z + 1) - this.ground(x, z - 1)) / 2);
    this.batch.addInstance(key, _m, kind === 'crystals' ? null : [k, k, k]);
    if (kind === 'snowdrifts') this.level.addMound(x, z, yaw, scale, variant % 2 === 1);
    if (def.collide > 0 && def.collide * scale > 0.3 && this.level.edgeDistance(x, z) < 2 + scale) {
      if (kind === 'rock') {
        const f = rockFootprint(variant, this.look), a = _p.set(f.x1, 0, f.z1).applyMatrix4(_m), x1 = a.x, z1 = a.z, b = _p.set(f.x2, 0, f.z2).applyMatrix4(_m);
        this.collide({ x1, z1, x2: b.x, z2: b.z, thick: 2 * f.r * scale, h: f.h * scale });
      } else this.collide({ x, z, r: def.collide * scale, h: 2 * scale });
    }
    if (kind === 'crystals') {
      this.fire.add({ kind: 'glow', x, y: y + 0.9 * scale, z, w: 3.6 * scale, color: this.look.crystal, amp: 0.3 });
      this.fire.addLight({ x, y: y + 1.1 * scale, z, color: this.look.crystal, intensity: 16 * scale, dist: 10, flicker: 0.04 });
    }
  }

  /** Add one instance of a small-plant model. */
  plant(kind, build, variants, x, z, scale, rng, opts) {
    const variant = variantOf(rng, variants, 3);
    const key = `${kind}:${variant}`;
    this.batch.model(key, () => build(variant, this.look), opts);
    const k = 0.82 + rng() * 0.36;
    this.batch.addInstance(key, placement(x, this.ground(x, z), z, rng() * TAU, scale, _m), [k, k, k]);
  }

  /** Per-frame update of everything the props own. */
  update(dt) {
    this.time += dt;
    propUniforms.uTime.value = this.time;
    const cam = G.camera?.position ?? G.player?.pos ?? null;
    this._cull -= dt;
    this.fire.update(dt, G.player?.pos ?? cam);
    const ups = this.updaters;
    for (let k = 0; k < ups.length; k++) ups[k].update(dt);
    if (this.animating.size) for (const obj of this.animating) if (!obj.animate(dt)) this.animating.delete(obj);
  }

  /**
   * Choose what is drawn for a camera: by distance and by view sector. Call right before rendering; costs next to
   * nothing while the camera has barely moved.
   * @param {THREE.PerspectiveCamera} camera
   */
  prepareView(camera) {
    if (this.disposed || !camera) return;
    aimSight(camera, G.cam?.mode === 'follow' && G.state !== 'title' && G.player?.group?.visible !== false ? G.player : null);
    const last = this._view, pos = camera.position;
    const half = sectorOf(camera, _sector);
    const turned = half !== last.half && (half >= Math.PI || last.half >= Math.PI) || Math.abs(half - last.half) > 0.1
      || _sector.x * last.x + _sector.z * last.z < Math.cos(VIEW_TURN);
    if (this._cull > 0 && !turned && Math.hypot(pos.x - last.px, pos.z - last.pz) < VIEW_MOVE) return;
    if (this._cull <= 0) this.relieve();
    this._cull = CULL_INTERVAL;
    last.x = _sector.x; last.z = _sector.z; last.half = half; last.px = pos.x; last.pz = pos.z;
    const fog = G.scene?.fog;
    this._dist.view = clamp(fog ? (fog.isFogExp2 ? 1.9 / Math.max(fog.density, 1e-4) : (fog.far ?? 400)) : 400, 60, 420);
    this.batch.cull(pos, this._dist, half >= Math.PI ? null : last);
    const reach = Math.min(this._dist.view, OBJECT_DISTANCE);
    for (const id in this.objects) {
      const o = this.objects[id], dx = o.x - pos.x, dz = o.z - pos.z;
      o.group.visible = dx * dx + dz * dz < reach * reach;
    }
  }

  /** Adapt the draw distances to the triangle count of the last frame (four times a second at most). */
  relieve() {
    const tris = G.renderer?.stats?.triangles ?? 0, goal = TRIANGLE_GOAL[G.renderer?.quality] ?? TRIANGLE_GOAL.medium;
    const k = this._relief;
    if (tris > goal) this._relief = Math.max(RELIEF_MIN, k - (tris > goal * 1.15 ? 2 : 1) * RELIEF_DOWN);
    else if (tris < goal * RELIEF_BAND) this._relief = Math.min(1, k + RELIEF_UP);
    if (this._relief !== k) this.applyReach();
  }

  /** Set the draw distances in use from the reach of the quality tier and the current relief. */
  applyReach() {
    const { mid, lod, far } = this._reach, k = this._relief, end = mid * k;
    this._dist.lod = lod * k;
    this._dist.far = far * k;
    this._dist.mid = end + 4;
    this._dist.near = NEAR_FADE_END * (0.4 + 0.6 * k) + 4;
    propUniforms.uFadeMid.value.set(end - 16 * k, end, 8);
    propUniforms.uFadeNear.value.set(NEAR_FADE_START * (0.4 + 0.6 * k), NEAR_FADE_END * (0.4 + 0.6 * k), 8);
  }

  /** Free everything. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this._off?.();
    for (const id in this.objects) this.objects[id].dispose?.();
    this.fire.dispose();
    for (const g of this.geometries) g.dispose();
    this.geometries.length = 0;
    this.batch.dispose();
    this.updaters.length = 0;
    this.animating.clear();
    this.models.clear();
  }
}

const _sector = { x: 0, z: 1 };
const _corner = new THREE.Vector3();

/**
 * Horizontal view sector of a camera including a margin: writes the middle direction into `out` and returns half the
 * opening angle, or π when the camera looks so steeply up or down that every direction may be visible.
 */
function sectorOf(camera, out) {
  camera.updateMatrixWorld();
  const e = camera.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], flat = Math.hypot(fx, fz);
  const tv = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1), th = tv * camera.aspect;
  if (flat < 1e-3 || Math.asin(Math.min(1, Math.abs(fy))) + Math.atan(tv) > Math.PI / 2 - 0.1) return Math.PI;
  out.x = fx / flat; out.z = fz / flat;
  let half = 0;
  for (let k = 0; k < 4; k++) {
    _corner.set(k & 1 ? th : -th, k & 2 ? tv : -tv, -1).transformDirection(camera.matrixWorld);
    const l = Math.hypot(_corner.x, _corner.z);
    half = Math.max(half, l < 1e-3 ? Math.PI : Math.acos(clamp((_corner.x * out.x + _corner.z * out.z) / l, -1, 1)));
  }
  return Math.min(Math.PI, half + VIEW_MARGIN);
}

function hashString(s) {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619);
  return (h >>> 0) % 100000 + 1;
}

/** Random variant index. Every distinct model costs a draw call for the whole level, so scatter uses at most `cap`. */
function variantOf(rng, variants, cap) { return Math.floor(rng() * Math.min(variants, cap)); }

// ---------------------------------------------------------------------------------------------
// Scatter
// ---------------------------------------------------------------------------------------------

/**
 * Scatter rules per type. area: square metres per item at density 1 · path: distance kept from paths · clearing: kept
 * out of clearings (margin in metres, null = allowed) · slope: maximum slope (radians) · water: 'no' | 'ok' | 'wet'
 * (prefers shallow water and shore) · spacing: minimum distance between items · max: cap per scatter.
 */
const SCATTER = {
  forest: { area: 26, path: 3.6, clearing: 1.5, slope: 0.95, water: 'no', spacing: 2.6, max: 1400 },
  bushes: { area: 16, path: 2.8, clearing: 0.5, slope: 0.9, water: 'no', spacing: 1.6, max: 700 },
  reeds: { area: 2.6, path: 1.6, clearing: null, slope: 0.6, water: 'wet', spacing: 0.7, max: 1500 },
  grassfield: { area: 1.7, path: 1.5, clearing: null, slope: 0.75, water: 'no', spacing: 0, max: 2600 },
  flowers: { area: 5, path: 1.5, clearing: null, slope: 0.7, water: 'no', spacing: 0.9, max: 900 },
  mushrooms: { area: 14, path: 1.8, clearing: null, slope: 0.9, water: 'no', spacing: 1.2, max: 400 },
  rocks: { area: 16, path: 2.2, clearing: 0, slope: 1.15, water: 'ok', spacing: 1.2, max: 700 },
  boulders: { area: 75, path: 4.5, clearing: 2, slope: 1.1, water: 'ok', spacing: 4.5, max: 220 },
  crystals: { area: 45, path: 3, clearing: 1, slope: 1.1, water: 'ok', spacing: 3, max: 120 },
  stalagmites: { area: 22, path: 3.2, clearing: 1.5, slope: 1.1, water: 'ok', spacing: 2.4, max: 400 },
  deadwood: { area: 60, path: 4, clearing: 1.5, slope: 0.6, water: 'no', spacing: 4, max: 200 },
  snowdrifts: { area: 34, path: 2.6, clearing: null, slope: 0.6, water: 'no', spacing: 3, max: 300 },
  icespikes: { area: 26, path: 3.4, clearing: 1.5, slope: 1.0, water: 'ok', spacing: 2.6, max: 300 },
  rubble: { area: 18, path: 2.6, clearing: 0.5, slope: 0.5, water: 'no', spacing: 2.2, max: 400 },
  graves: { area: 7, path: 2.4, clearing: null, slope: 0.5, water: 'no', spacing: 0, max: 300 },
  stumps: { area: 40, path: 2.8, clearing: 1, slope: 0.8, water: 'no', spacing: 2.4, max: 250 },
};

/** Check the scatter rules at a point. */
function allowed(ctx, rule, x, z, pad) {
  const level = ctx.level, size = ctx.size;
  if (x < 2 || z < 2 || x > size[0] - 2 || z > size[1] - 2) return false;
  if (level.pathDistance(x, z) < rule.path) return false;
  if (rule.clearing !== null && level.inClearing(x, z, rule.clearing)) return false;
  const depth = level.waterDepthAt(x, z);
  if (rule.water === 'no' && depth > 0.02) return false;
  if (rule.water === 'ok' && depth > 0.5) return false;
  if (rule.water === 'wet' && depth > 0.6) return false;
  if (level.slopeAt(x, z) > rule.slope) return false;
  return !ctx.isKeptFree(x, z, pad);
}

/**
 * Run a scatter definition: calls put(x, z, rng) for every accepted spot.
 * @param {PropContext} ctx @param {object} def scatter definition {type, at, r, density} @param {(x:number, z:number, rng:Function) => void} put
 */
function scatter(ctx, def, put) {
  const rule = SCATTER[def.type];
  const c = ctx.level.pos(def.at), r = Math.max(1, def.r ?? 14), density = clamp(def.density ?? 1, 0, 4);
  const rng = ctx.subRng();
  const want = Math.min(rule.max, Math.round((Math.PI * r * r / rule.area) * density));
  const spacing = rule.spacing, taken = new Map();
  const near = (x, z) => {
    if (!spacing) return false;
    const gx = Math.floor(x / spacing), gz = Math.floor(z / spacing);
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const cell = taken.get((gx + i) * 4096 + gz + j);
        if (!cell) continue;
        for (let k = 0; k < cell.length; k += 2) if ((cell[k] - x) ** 2 + (cell[k + 1] - z) ** 2 < spacing * spacing) return true;
      }
    }
    return false;
  };
  let placed = 0;
  for (let tries = 0; tries < want * 3 && placed < want; tries++) {
    const a = rng() * TAU, d = Math.sqrt(rng()) * r;
    const x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
    if (d > r * 0.8 && rng() < (d / r - 0.8) * 4) continue;         // ragged, thinning edge
    if (!allowed(ctx, rule, x, z, 0) || near(x, z)) continue;
    if (spacing) {
      const key = Math.floor(x / spacing) * 4096 + Math.floor(z / spacing);
      const cell = taken.get(key);
      if (cell) cell.push(x, z); else taken.set(key, [x, z]);
    }
    put(x, z, rng);
    placed++;
  }
}

const SCATTER_BUILDERS = {
  forest(ctx, def) {
    const species = TREES[def.species] ? def.species : (TREES[ctx.look.tree] ? ctx.look.tree : 'oak');
    const range = TREES[species].scale;
    scatter(ctx, def, (x, z, rng) => {
      ctx.tree(species, x, z, range[0] + rng() * (range[1] - range[0]), rng() * TAU, rng);
      if (species !== 'frostpine' && species !== 'dead' && rng() < 0.3) {      // undergrowth near the trunk
        const a = rng() * TAU, d = 1.4 + rng() * 2.2, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
        if (allowed(ctx, SCATTER.bushes, bx, bz, 0)) ctx.plant('bush', buildBush, 2, bx, bz, 0.8 + rng() * 0.7, rng, { mat: 'vegMid', tier: 'mid' });
      }
    });
  },
  bushes(ctx, def) { scatter(ctx, def, (x, z, rng) => ctx.plant('bush', buildBush, 2, x, z, 0.8 + rng() * 0.8, rng, { mat: 'vegMid', tier: 'mid' })); },
  reeds(ctx, def) {
    scatter(ctx, def, (x, z, rng) => {
      // reeds crowd the waterline: thin them out on dry ground far from water
      if (ctx.level.waterLevel !== null && ctx.level.waterDepthAt(x, z) <= 0 && rng() < 0.55) return;
      ctx.plant('reeds', buildReeds, 2, x, z, 0.8 + rng() * 0.6, rng, { mat: 'grass', tier: 'near', density: true });
    });
  },
  grassfield(ctx, def) { scatter(ctx, def, (x, z, rng) => ctx.plant('grass', buildGrass, 3, x, z, 0.85 + rng() * 0.7, rng, { mat: 'grass', tier: 'near', density: true })); },
  flowers(ctx, def) { scatter(ctx, def, (x, z, rng) => ctx.plant('flowers', buildFlowers, 2, x, z, 0.9 + rng() * 0.5, rng, { mat: 'grass', tier: 'near', density: true })); },
  mushrooms(ctx, def) {
    let n = 0;
    scatter(ctx, def, (x, z, rng) => {
      const s = 0.9 + rng() * 1.1, y = ctx.ground(x, z);
      ctx.plant('mushrooms', buildMushrooms, 2, x, z, s, rng, { mat: 'vegMid', tier: 'mid' });
      ctx.fire.add({ kind: 'glow', x, y: y + 0.25 * s, z, w: 1.5 * s, color: ctx.look.shroom, amp: 0.2 });
      if (n++ % 3 === 0) ctx.fire.addLight({ x, y: y + 0.5, z, color: ctx.look.shroom, intensity: 5, dist: 6, flicker: 0.03 });
    });
  },
  rocks(ctx, def) { scatter(ctx, def, (x, z, rng) => ctx.mineral('rock', x, z, 0.22 + rng() * rng() * 0.75, rng() * TAU, rng, true)); },
  boulders(ctx, def) { scatter(ctx, def, (x, z, rng) => ctx.mineral('rock', x, z, 1.2 + rng() * 1.4, rng() * TAU, rng)); },
  crystals(ctx, def) { scatter(ctx, def, (x, z, rng) => ctx.mineral('crystals', x, z, 0.7 + rng() * 0.8, rng() * TAU, rng)); },
  stalagmites(ctx, def) { scatter(ctx, def, (x, z, rng) => ctx.mineral('stalagmites', x, z, 0.7 + rng() * 0.8, rng() * TAU, rng)); },
  icespikes(ctx, def) { scatter(ctx, def, (x, z, rng) => ctx.mineral('icespikes', x, z, 0.7 + rng() * 0.9, rng() * TAU, rng)); },
  snowdrifts(ctx, def) { scatter(ctx, def, (x, z, rng) => ctx.mineral('snowdrifts', x, z, 0.7 + rng() * 0.9, rng() * TAU, rng)); },
  rubble(ctx, def) { scatter(ctx, def, (x, z, rng) => ctx.mineral('rubble', x, z, 0.7 + rng() * 0.7, rng() * TAU, rng, true)); },
  deadwood(ctx, def) { scatter(ctx, def, (x, z, rng) => ctx.plant('log', buildLog, 1, x, z, 0.8 + rng() * 0.5, rng, { mat: 'vegMid', tier: 'mid' })); },
  stumps(ctx, def) {
    scatter(ctx, def, (x, z, rng) => {
      const s = 0.8 + rng() * 0.6;
      ctx.plant('stump', buildStump, 1, x, z, s, rng, { mat: 'vegMid', tier: 'mid' });
      if (ctx.level.edgeDistance(x, z) < 2) ctx.collide({ x, z, r: 0.45 * s, h: 0.8 });
    });
  },
  graves(ctx, def) {
    // graves stand in loose rows facing one way, not at random
    const c = ctx.level.pos(def.at), r = Math.max(2, def.r ?? 10), density = clamp(def.density ?? 1, 0, 2);
    const rng = ctx.subRng(), yaw = def.rot ?? 0, cs = Math.cos(yaw), sn = Math.sin(yaw), rule = SCATTER.graves;
    for (let row = -r; row <= r; row += 3.0) {
      for (let col = -r; col <= r; col += 1.9) {
        if (rng() > 0.72 * density) continue;
        const lx = col + rng.range(-0.3, 0.3), lz = row + rng.range(-0.3, 0.3);
        if (lx * lx + lz * lz > r * r) continue;
        const x = c.x + lx * cs + lz * sn, z = c.z - lx * sn + lz * cs;
        if (!allowed(ctx, rule, x, z, 0)) continue;
        ctx.mineral('graves', x, z, 0.9 + rng() * 0.35, yaw + rng.range(-0.12, 0.12), rng);
      }
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Builders per prop type
// ---------------------------------------------------------------------------------------------

function buildSingle(ctx, def) {
  const p = ctx.level.pos(def.at), yaw = def.rot ?? 0, scale = def.scale ?? 1;
  if (def.type === 'tree') {
    const species = TREES[def.species] ? def.species : ctx.look.tree;
    ctx.tree(species, p.x, p.z, scale * (TREES[species].scale[1] * 0.92), yaw, ctx.subRng());
    return;
  }
  if (def.type === 'rock') {
    ctx.mineral('rock', p.x, p.z, 1.7 * scale, yaw, makeRng((def.variant ?? 0) * 31 + 5));
    return;
  }
  const spec = STRUCTURES[def.type];
  const variant = ((def.variant ?? 0) % spec.variants + spec.variants) % spec.variants;
  const model = ctx.model(`${def.type}:${variant}`, (P) => spec.build(P, makeRng(hashString(def.type) + variant * 101), variant, ctx.look), def.lit === false);
  ctx.place(model, p.x, p.y + (spec.sink ?? 0) * scale, p.z, yaw, scale, { landmark: !!def.landmark });
  if (spec.surface) ctx.surfaces.push({ x: p.x, z: p.z, r: spec.surface.r * scale, surface: spec.surface.name });
}

function buildObject(ctx, def) {
  const obj = createObject(ctx, def);
  if (!obj) return;
  if (ctx.objects[obj.id]) warn(`duplicate object id "${obj.id}", the later one wins`);
  ctx.objects[obj.id] = obj;
}

/**
 * Registry: prop type → builder (ctx, def). Covers every entry of PROP_TYPES.
 * @type {Record<string, (ctx: PropContext, def: object) => void>}
 */
export const PROP_BUILDERS = {};
for (const type of OBJECT_TYPES) PROP_BUILDERS[type] = buildObject;
for (const type of SCATTER_TYPES) PROP_BUILDERS[type] = SCATTER_BUILDERS[type];
for (const type of SINGLE_PROPS) PROP_BUILDERS[type] = buildSingle;
for (const type of LINE_PROPS) PROP_BUILDERS[type] = buildLine;

function point(level, at) {
  if (typeof at === 'string' && !level.pois?.[at]) return null;
  if (typeof at !== 'string' && !Array.isArray(at) && !(at && Number.isFinite(at.x) && Number.isFinite(at.z))) return null;
  return level.pos(at);
}

/** Validate a prop definition; returns false (with a warning) when it cannot be built. */
function valid(level, def, index) {
  if (!def || typeof def !== 'object' || !PROP_BUILDERS[def.type]) { warn(`prop #${index}: unknown type "${def?.type}"`); return false; }
  if (LINE_PROPS.includes(def.type)) {
    if (!point(level, def.from) || !point(level, def.to)) { warn(`prop #${index} (${def.type}): needs valid "from" and "to"`); return false; }
    return true;
  }
  if (!point(level, def.at)) { warn(`prop #${index} (${def.type}): invalid position ${JSON.stringify(def.at)}`); return false; }
  return true;
}

/**
 * Build all props of a chapter.
 * @param {import('./level.js').Level} level terrain, collision and nav grid already exist
 * @param {object} chapterDef chapter data (props: [...])
 * @returns {Promise<{group:THREE.Group, colliders:object[], objects:Record<string, object>, surfaces:object[],
 *   update:(dt:number)=>void, dispose:()=>void, addPickup:(kind:string, x:number, z:number)=>object, stats:object}>}
 */
export async function buildProps(level, chapterDef) {
  const t0 = performance.now();
  const ctx = new PropContext(level, chapterDef);
  const defs = (Array.isArray(chapterDef?.props) ? chapterDef.props : []).filter((def, k) => valid(level, def, k));
  const wind = chapterDef?.env?.wind;
  propUniforms.uWind.value = 0.35 + (Number.isFinite(wind) ? clamp(wind, 0, 1) : 0.4) * 0.9;

  // keep-out areas first, so scatter leaves room for structures, objects and points of interest
  for (const name in level.pois ?? {}) ctx.keepOut(level.pois[name].x, level.pois[name].z, 2.6);
  for (const def of defs) {
    if (SCATTER_TYPES.includes(def.type)) continue;
    if (LINE_PROPS.includes(def.type)) {
      const ends = lineEnds(level, def);
      if (ends) ctx.keepOutLine(ends.a.x, ends.a.z, ends.b.x, ends.b.z, LINES[def.type]?.keep ?? 1.5);
    } else {
      const p = level.pos(def.at);
      ctx.keepOut(p.x, p.z, (KEEP_OUT[def.type] ?? 2.5) * (def.scale ?? 1));
    }
  }

  let slice = performance.now();
  const run = async (list) => {
    for (const def of list) {
      try { PROP_BUILDERS[def.type](ctx, def); } catch (err) { console.error(`[props] building "${def.type}" failed`, err); }
      if (performance.now() - slice > 30) { await nextTick(); slice = performance.now(); }
    }
  };
  await run(defs.filter((d) => !SCATTER_TYPES.includes(d.type)));
  await run(defs.filter((d) => SCATTER_TYPES.includes(d.type)));
  ctx.batch.finalize();
  const applyQuality = () => {
    ctx.batch.setDensity(G.renderer?.tier?.grassDensity ?? GRASS_DENSITY[G.renderer?.quality] ?? 0.7);
    const tier = G.renderer?.quality in LOD_DISTANCE ? G.renderer.quality : 'medium';
    ctx._reach = { mid: MID_DISTANCE[tier], lod: LOD_DISTANCE[tier], far: FAR_DISTANCE[tier] };
    ctx._relief = 1;
    ctx._cull = 0;
    ctx.applyReach();
  };
  applyQuality();
  ctx._off = G.events?.on?.('quality:changed', applyQuality) ?? null;

  const stats = { ...ctx.batch.stats, buildMs: performance.now() - t0, colliders: ctx.colliders.length, objects: Object.keys(ctx.objects).length,
    sprites: ctx.fire.count, lightSources: ctx.fire.sources.length };
  return {
    group: ctx.group,
    colliders: ctx.colliders,
    objects: ctx.objects,
    surfaces: ctx.surfaces,
    stats,
    update: (dt) => ctx.update(dt),
    prepareView: (camera) => ctx.prepareView(camera),
    dispose: () => ctx.dispose(),
    addPickup: (kind, x, z) => spawnPickup(ctx, kind, x, z),
  };
}

function spawnPickup(ctx, kind, x, z) {
  const id = `pickup_${++ctx._pickupId}`;
  const obj = createPickupObject(ctx, { type: 'pickup', id, kind, at: [x, z] }, true);
  ctx.objects[id] = obj;
  return obj;
}

/**
 * Spawn a collectible at runtime (used by the game for `collect` beats and loot). The pickup floats, glows, is
 * taken when the player touches it (state.taken / .taken become true) and then removes itself.
 * @param {import('./level.js').Level} level @param {string} kind one of PICKUP_KINDS
 * @returns {object|null} InteractiveObject of type 'pickup', or null when the level has no props runtime
 */
export function createPickup(level, kind, x, z) {
  const props = level?.props;
  if (!props?.addPickup) { warn('createPickup: level has no props runtime'); return null; }
  const obj = props.addPickup(kind, x, z);
  if (level.objects && level.objects !== props.objects) level.objects[obj.id] = obj;
  return obj;
}
