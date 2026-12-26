// Level assembly: terrain + water + props + collision + navigation behind the `G.level` API of the architecture contract.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp, makeRng } from '../core/util.js';
import { createTerrain, resolvePoint } from './terrain.js';
import { prepareGround } from '../render/materials.js';
import { CollisionWorld } from './collision.js';
import { NavGrid } from './nav.js';
import { buildWater } from './water.js';
import { buildProps } from './props.js';

const EYE_HEIGHT = 1.5;
const warn = (msg) => console.warn(`[level] ${msg}`);
const nextTick = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * One loaded chapter world. Created by buildLevel(); see docs/ARCHITECTURE.md §8.
 */
export class Level {
  /**
   * @param {object} chapterDef
   * @param {import('./terrain.js').Terrain} terrain
   */
  constructor(chapterDef, terrain) {
    this.chapter = chapterDef;
    this.terrain = terrain;
    /** [width, depth] in metres */
    this.size = terrain.size;
    this.biome = terrain.biome;
    /** global water level of the chapter, or null */
    this.waterLevel = terrain.waterLevel;
    /** seeded generator shared by world decoration (deterministic per chapter) */
    this.rng = makeRng((terrain.seed * 7919 + 13) >>> 0);
    /** main route as [{x,z}] */
    this.pathPoints = terrain.spec.path.map((p) => ({ x: p.x, z: p.z }));
    /** side routes as [[{x,z}]] */
    this.branches = terrain.spec.branches.map((b) => b.map((p) => ({ x: p.x, z: p.z })));
    /** half-width of the walkable band around the main path */
    this.corridorWidth = terrain.spec.width;
    this.root = new THREE.Group();
    this.root.name = `level:${chapterDef?.id ?? 'unnamed'}`;
    this.collision = new CollisionWorld(terrain);
    this.nav = new NavGrid(terrain, this.collision);
    this.collision.onChange = (x0, z0, x1, z1) => this.nav.updateRegion(x0, z0, x1, z1);
    this.water = null;
    this.props = null;
    /** interactive objects by id (from the props module) */
    this.objects = {};
    /** {x,z,y} per poi name */
    this.pois = {};
    this.stats = { buildMs: 0, terrainMs: 0, meshMs: 0, propsMs: 0, navMs: 0, triangles: 0, chunks: 0, colliders: 0 };
    this._surfaces = [];
    this._mounds = [];                      // snowdrifts: soft heaps that ground markers must lie on top of
    this._hit = { dist: 0, point: new THREE.Vector3(), normal: new THREE.Vector3() };
    this._dir = new THREE.Vector3();
    this._offQuality = null;
    this._disposed = false;

    for (const [name, raw] of Object.entries(chapterDef?.pois ?? {})) {
      const p = resolvePoint(raw, null);
      if (!p) { warn(`poi "${name}" is not a valid [x,z] position, ignored`); continue; }
      const x = clamp(p.x, 0, this.size[0]), z = clamp(p.z, 0, this.size[1]);
      if (terrain.blockAt(x, z) >= 0) warn(`poi "${name}" [${p.x}, ${p.z}] lies on ground that cannot be walked`);
      this.pois[name] = { x, z, y: terrain.heightAt(x, z) };
    }
  }

  /** Whether snow covers the ground of this level. */
  get snowy() { return this.terrain?.style?.snow === true; }

  /** A snowdrift prop (sizes as in props/rocks.js) at (x,z); `double` ones have a second heap beside the first. */
  addMound(x, z, yaw, scale, double) {
    const T = this.terrain, gx = (T.heightAt(x + 1, z) - T.heightAt(x - 1, z)) / 2, gz = (T.heightAt(x, z + 1) - T.heightAt(x, z - 1)) / 2;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const heap = (lx, rx, rz, h) => {
      const dx = lx * cos * scale, dz = -lx * sin * scale;
      this._mounds.push({ x: x + dx, z: z + dz, y: T.heightAt(x, z) + dx * gx + dz * gz, gx, gz, cos, sin, rx: rx * scale, rz: rz * scale, h: h * scale });
    };
    heap(0, 3.5, 2.3, 0.5);
    if (double) heap(1.8, 1.9, 2.1, 0.32);
  }

  /** Height of what lies on the ground at (x,z) for flat markers: the ground itself or the snowdrift on top of it. */
  coverAt(x, z) {
    let y = this.terrain.heightAt(x, z);
    for (const m of this._mounds) {
      const dx = x - m.x, dz = z - m.z;
      if (dx * dx + dz * dz > m.rx * m.rx) continue;
      const q = Math.hypot((dx * m.cos - dz * m.sin) / m.rx, (dx * m.sin + dz * m.cos) / m.rz);
      if (q >= 0.85) continue;
      y = Math.max(y, m.y + dx * m.gx + dz * m.gz + m.h * (q < 0.36 ? 1 - 0.75 * q : 0.73 * (0.85 - q) / 0.49));
    }
    return y;
  }

  /**
   * Resolve a poi name, [x,z], [x,yAboveGround,z] or {x,z} to a world position on the ground.
   * Unknown names fall back to the start of the path (with a warning) so callers never crash.
   * @returns {{x:number,y:number,z:number}}
   */
  pos(at) {
    if (typeof at === 'string') {
      const p = this.pois[at];
      if (p) return { x: p.x, y: p.y, z: p.z };
    }
    const q = resolvePoint(at, null);
    if (!q) {
      warn(`unknown position ${JSON.stringify(at)}, using the path start`);
      const s = this.pathPoints[0];
      return { x: s.x, y: this.terrain.heightAt(s.x, s.z), z: s.z };
    }
    const lift = Array.isArray(at) && at.length >= 3 && Number.isFinite(at[1]) ? at[1] : 0;
    return { x: q.x, y: this.terrain.heightAt(q.x, q.z) + lift, z: q.z };
  }

  /** Ground height at (x,z). */
  heightAt(x, z) { return this.terrain.heightAt(x, z); }

  /** Smooth ground normal at (x,z), written to out (a Vector3; created when omitted). */
  normalAt(x, z, out) { return this.terrain.normalAt(x, z, out); }

  /** Slope angle in radians. */
  slopeAt(x, z) { return this.terrain.slopeAt(x, z); }

  /** Water depth above the ground (0 on dry land). */
  waterDepthAt(x, z) { return this.terrain.waterDepthAt(x, z); }

  /** Footstep surface: 'grass'|'stone'|'snow'|'water'|'mud'|'wood'. */
  surfaceAt(x, z) {
    const zones = this._surfaces;
    for (let i = 0; i < zones.length; i++) if (CollisionWorld.distance(zones[i], x, z) <= 0) return zones[i].surface;
    return this.terrain.surfaceAt(x, z);
  }

  /**
   * Mark an area as a special footstep surface (e.g. a wooden bridge deck). Shapes like colliders.
   * @param {{x:number,z:number,r:number,surface:string}|{x1:number,z1:number,x2:number,z2:number,thick:number,surface:string}} zone
   */
  addSurface(zone) {
    if (!zone || typeof zone.surface !== 'string') { warn('surface zone without a surface name ignored'); return; }
    if (Number.isFinite(zone.x1) && Number.isFinite(zone.z1) && Number.isFinite(zone.x2) && Number.isFinite(zone.z2)) {
      const vx = zone.x2 - zone.x1, vz = zone.z2 - zone.z1, len2 = vx * vx + vz * vz;
      this._surfaces.push({ seg: true, x: 0, z: 0, r: Math.max(0.05, (zone.thick ?? 1) * 0.5), x1: zone.x1, z1: zone.z1, vx, vz,
        inv: len2 > 0 ? 1 / len2 : 0, surface: zone.surface });
    } else if (Number.isFinite(zone.x) && Number.isFinite(zone.z) && zone.r > 0) {
      this._surfaces.push({ seg: false, x: zone.x, z: zone.z, r: zone.r, surface: zone.surface });
    } else warn(`invalid surface zone ${JSON.stringify(zone)} ignored`);
  }

  /** True when a circle of the given radius can stand at (x,z). */
  isWalkable(x, z, radius = 0.4) {
    const T = this.terrain;
    if (!(T.blockAt(x, z) < 0)) return false;
    if (radius > 0.6) {
      const r = radius * 0.7;
      if (T.blockAt(x + r, z) >= 0 || T.blockAt(x - r, z) >= 0 || T.blockAt(x, z + r) >= 0 || T.blockAt(x, z - r) >= 0) return false;
    }
    return !this.collision.overlaps(x, z, radius);
  }

  /**
   * Move pos by (dx,dz) with sliding along colliders, bounds, steep slopes and deep water; sets pos.y.
   * @param {THREE.Vector3} pos mutated
   */
  resolveMove(pos, radius, dx, dz) { this.collision.resolveMove(pos, radius, dx, dz); }

  /**
   * Ray against terrain (and cave ceiling) and static colliders.
   * @returns {{dist:number, point:THREE.Vector3, normal:THREE.Vector3}|null} shared record — copy what you keep
   */
  raycast(origin, dir, maxDist = 100) {
    const d = this._dir.set(dir.x, dir.y, dir.z);
    const len = d.length();
    if (!(len > 1e-8) || !(maxDist > 0) || !Number.isFinite(origin.x + origin.y + origin.z)) return null;
    d.multiplyScalar(1 / len);
    const T = this.terrain, hit = this._hit;
    const best = T.rayHit(origin.x, origin.y, origin.z, d.x, d.y, d.z, maxDist);
    const ch = this.collision.count ? this.collision.raycast(origin.x, origin.y, origin.z, d.x, d.y, d.z, best >= 0 ? best : maxDist) : null;
    if (ch) {
      hit.dist = ch.t;
      hit.point.set(origin.x + d.x * ch.t, origin.y + d.y * ch.t, origin.z + d.z * ch.t);
      hit.normal.set(ch.nx, 0, ch.nz);
      return hit;
    }
    if (best < 0) return null;
    hit.dist = best;
    hit.point.set(origin.x + d.x * best, origin.y + d.y * best, origin.z + d.z * best);
    if (hit.point.y > T.heightAt(hit.point.x, hit.point.z) + 1.5) hit.normal.set(0, -1, 0);
    else T.normalAt(hit.point.x, hit.point.z, hit.normal);
    return hit;
  }

  /**
   * True when nothing solid lies between two positions (feet positions; eye height is added to both).
   * @param {{x:number,y?:number,z:number}} a
   * @param {{x:number,y?:number,z:number}} b
   */
  hasLineOfSight(a, b) {
    const T = this.terrain;
    const ay = (Number.isFinite(a.y) ? a.y : T.heightAt(a.x, a.z)) + EYE_HEIGHT;
    const by = (Number.isFinite(b.y) ? b.y : T.heightAt(b.x, b.z)) + EYE_HEIGHT;
    const dx = b.x - a.x, dy = by - ay, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (!(len > 0.3)) return true;
    const ux = dx / len, uy = dy / len, uz = dz / len, reach = len - 0.3;
    if (T.rayHit(a.x, ay, a.z, ux, uy, uz, reach) >= 0) return false;
    return !(this.collision.count && this.collision.raycast(a.x, ay, a.z, ux, uy, uz, reach));
  }

  /**
   * Walkable route between two positions (grid A*, smoothed).
   * @returns {{x:number,z:number}[]|null} waypoints including start and goal, or null when unreachable
   */
  findPath(from, to) { return this.nav.findPath(from, to); }

  /** True when the straight line between two points is walkable for a default-sized agent. */
  walkableLine(a, b) { return this.nav.walkableLine(a.x, a.z, b.x, b.z); }

  /**
   * Add a static collider: circle {x,z,r} or thick segment {x1,z1,x2,z2,thick}; optional id, h, sight.
   * @returns {string|null} collider id
   */
  addCollider(def) { return this.collision.add(def); }

  /** Remove a collider by id. */
  removeCollider(id) { return this.collision.remove(id); }

  /** Interactive object by id, or null. */
  getObject(id) { return this.objects[id] ?? null; }

  /** Distance to the nearest main path or branch segment. */
  pathDistance(x, z) { return this.terrain.pathDistance(x, z); }

  /** Signed distance to the rim of the playable corridor (negative inside, positive in the surrounding hills). */
  edgeDistance(x, z) { return this.terrain.edgeAt(x, z); }

  /** True inside a clearing (margin grows/shrinks the radius). */
  inClearing(x, z, margin = 0) { return this.terrain.inClearing(x, z, margin); }

  /**
   * Nearest spot an actor can stand on, within maxDist metres.
   * @returns {{x:number,y:number,z:number}|null}
   */
  nearestWalkable(x, z, maxDist = 8) {
    const s = this.nav.nearestWalkable(x, z, maxDist);
    return s ? { x: s.x, y: this.terrain.heightAt(s.x, s.z), z: s.z } : null;
  }

  /**
   * Random walkable point within r metres of (x,z), connected to it when possible.
   * @param {() => number} [rng] defaults to level.rng
   * @returns {{x:number,y:number,z:number}}
   */
  randomPointNear(x, z, r, rng = this.rng) {
    const nav = this.nav;
    const home = nav.componentAt(x, z);
    for (let i = 0; i < 16; i++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * r;
      const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      if (!nav.isWalkable(px, pz) || (home && nav.componentAt(px, pz) !== home)) continue;
      return { x: px, y: this.terrain.heightAt(px, pz), z: pz };
    }
    return this.nearestWalkable(x, z, Math.max(8, r)) ?? { x, y: this.terrain.heightAt(x, z), z };
  }

  /** Per-frame update (water animation, prop animation). */
  update(dt) {
    this.water?.update(dt);
    this.props?.update?.(dt);
  }

  /** Choose what is drawn for a camera; the renderer calls this right before every frame. */
  prepareView(camera) { this.props?.prepareView?.(camera); }

  /** Remove the level from the scene and free everything it created. */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._offQuality?.();
    try { this.props?.dispose?.(); } catch (err) { warn(`props.dispose failed: ${err?.message ?? err}`); }
    this.water?.dispose();
    this.terrain.dispose();
    this.root.removeFromParent();
    this.root.clear();
    this.collision.onChange = null;
    this.objects = {};
  }
}

/**
 * Build the world of a chapter: terrain, water, props, colliders and navigation. Adds its root to G.scene.
 * Yields between the heavy steps so a loading bar can animate.
 * @param {object} chapterDef chapter data (see docs/ARCHITECTURE.md §12)
 * @param {{onProgress?:(progress01:number, label:string)=>void}} [opts]
 * @returns {Promise<Level>}
 */
export async function buildLevel(chapterDef, { onProgress } = {}) {
  const t0 = performance.now();
  const progress = async (p, label) => {
    try { onProgress?.(p, label); } catch (err) { warn(`onProgress failed: ${err?.message ?? err}`); }
    await nextTick();
  };
  await progress(0.02, 'Gelände formen …');
  const terrain = createTerrain(chapterDef);
  const level = new Level(chapterDef, terrain);
  const t1 = performance.now();

  await progress(0.35, 'Boden weben …');
  await prepareGround(terrain.biome, (share) => progress(0.35 + 0.17 * share, 'Boden weben …'));
  const quality = G.renderer?.quality;
  level.root.add(terrain.buildMeshes(quality === 'low' || quality === 'high' ? quality : 'medium'));
  level._offQuality = G.events?.on?.('quality:changed', (e) => terrain.setQuality(e?.tier)) ?? null;
  const t2 = performance.now();

  await progress(0.55, 'Wasser füllen …');
  level.water = buildWater(terrain, chapterDef?.env);
  if (level.water) level.root.add(level.water.mesh);

  await progress(0.62, 'Welt bevölkern …');
  level.nav.build();      // terrain-only grid first, so props can already ask for walkable spots and paths
  let props = null;
  try { props = await buildProps(level, chapterDef); } catch (err) { console.error('[level] buildProps failed, level continues without props', err); }
  level.props = props ?? null;
  if (props?.group?.isObject3D) level.root.add(props.group);
  for (const c of Array.isArray(props?.colliders) ? props.colliders : []) {
    if (c?.id === undefined || !level.collision.has(c.id)) level.collision.add(c);
  }
  for (const s of Array.isArray(props?.surfaces) ? props.surfaces : []) level.addSurface(s);
  level.objects = props?.objects && typeof props.objects === 'object' ? props.objects : {};
  const t3 = performance.now();

  await progress(0.88, 'Wege erkunden …');
  level.nav.build();
  const t4 = performance.now();

  G.scene?.add(level.root);
  Object.assign(level.stats, {
    buildMs: t4 - t0, terrainMs: t1 - t0, meshMs: t2 - t1, propsMs: t3 - t2, navMs: t4 - t3,
    triangles: terrain.triangles + (level.water?.triangles ?? 0), chunks: terrain.group.children.length, colliders: level.collision.count,
  });
  await progress(1, 'Bereit');
  return level;
}
