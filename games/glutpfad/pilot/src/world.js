// The realistic world of the graphics pilot: dresses the finished level (height field, colliders and gameplay stay as they
// are) with scanned ground, plants, trees, houses and a scanned evening sky.
//   await preloadRealWorld(onProgress);  const w = await createRealWorld(G.level, { renderer: G.renderer, scene: G.scene, quality: 'medium' });
//   w.update(dt, camera) right before each picture (after level.prepareView); w.setActive(false) shows the old world again.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { isTouchFirst } from '../../src/core/stage.js';
import { QUALITY_TIERS } from '../../src/render/renderer.js';
import { beforeTier, FEATURES } from './tier.js';
import { ROOMY } from './glb.js';
import { fetchWorld, loadModels, loadTextures, loadUltra, WORLD_FILES } from './worldAssets.js';
import { forestMaterial, groundMaterial, leafMaterial, rockMaterial, shadowMaterial, skyMaterial, solidMaterial, U } from './worldMaterials.js';
import { createLife } from './worldLife.js';
import { planBoulders, planRock, Quarry } from './worldRock.js';
import { together, baseGeometry, clearance, Crowd, item, makeRandom, Merge, noise, paintMaps, plantCover, plantTrees, smooth } from './worldScatter.js';

export { WORLD_FILES };
export const preloadRealWorld = fetchWorld;

/** Light, haze and grading that fit the scanned sky; laid over the chapter's own env. */
export const REAL_ENV = {
  sunDir: [-0.36, 0.165, 0.92], sunColor: 0xffb074, sunIntensity: 3.1, sunDisc: 1,
  ambientSky: 0x8490a4, ambientGround: 0x4a3f35, ambientIntensity: 1.25,
  fogColor: 0x5f6675, fogDensity: 0.0086, exposure: 1.50, tint: [1.0, 1.0, 1.0], contrast: 1.10, saturation: 0.96, vignette: 0.34, lift: 0.006, bloom: 0.5, ridges: 0,
};
const SUN_U = 0.604;                    // where the sun stands in sky.webp

/** Reach (m) per tier. fine: finest trees and cliffs · near, mid: trees · far: pictures of trees · grass, cover: small plants · blades: real blades of grass
 *  shade: shadows of trees · house: detailed houses · thin: share of the tufts · litter: leaves and twigs on the ground */
const TIERS = {
  low: { fine: 0, near: 6, mid: 14, far: 120, grass: 32, cover: 20, blades: 0, shade: 13, house: 16, thin: 0.32, litter: 5, rock: 8 },
  medium: { fine: 0, near: 11, mid: 23, far: 150, grass: 54, cover: 36, blades: 0, shade: 20, house: 26, thin: 0.70, litter: 14, rock: 26 },
  high: { fine: 0, near: 19, mid: 50, far: 190, grass: 75, cover: 55, blades: 0, shade: 38, house: 45, thin: 1, litter: 22, rock: 48 },
  ultra: { fine: 16, near: 29, mid: 64, far: 210, grass: 95, cover: 70, blades: 9, shade: 46, house: 60, thin: 1, litter: 30, rock: 95 },
};
const KINDS = ['fir_a', 'fir_b', 'fir_c', 'broad', 'oak', 'elder'];
const HOUSE_SIZE = [[6.2, 5.0], [7.0, 5.4]];
const HIDE_LAYER = 31;

const m4 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const place = (x, y, z, yaw = 0, s = 1) => m4.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s)).clone();

export async function createRealWorld(level, { renderer, scene, quality, tier: wanted, env } = {}) {
  const three = renderer.three, touch = isTouchFirst(), name0 = wanted ?? quality ?? renderer.quality ?? 'medium';
  let tier = TIERS[name0] ? name0 : 'medium';
  await fetchWorld();
  const [{ parts, forest, tiles }, tex] = await Promise.all([loadModels(), loadTextures(tier, touch)]);
  const group = new THREE.Group(); group.name = 'real:world';
  const T = level.terrain, def = level.chapter, H = (x, z) => T.heightAt(x, z), bin = [];
  const own = (o) => { bin.push(o); return o; };
  Object.values(tex).forEach(own);

  // ── what stands where
  const of = (type) => (def.props ?? []).filter((p) => p.type === type);
  const houses = of('house').map((p) => { const yaw = p.rot ?? 0, v = p.variant ?? 0; return item(p.at[0], H(...p.at), p.at[1], yaw, 1, 1, { yaw, v, w: HOUSE_SIZE[v][0], d: HOUSE_SIZE[v][1] }); });
  const lamps = [], dirt = [];
  const local = (o, lx, lz) => [o.x + lx * o.c + lz * o.q, o.z - lx * o.q + lz * o.c];
  for (const o of houses) {
    const front = [[-1.75, 1], ...(o.v ? [[o.w / 2 - 1.25, 1]] : []), [1.22, 1.15]];
    for (const [lx, k] of front) { const [x, z] = local(o, lx, o.d / 2 + 0.3); lamps.push({ x, z, r: 4.6, k: 0.42 * k, nx: o.q, nz: o.c }); }
    const [dx, dz] = local(o, 0.4, o.d / 2 + 1.4); dirt.push({ x: dx, z: dz, r: 3.6, k: 0.95 });
  }
  for (const p of of('campfire')) dirt.push({ x: p.at[0], z: p.at[1], r: 4.4, k: 1 });
  for (const p of of('well')) dirt.push({ x: p.at[0], z: p.at[1], r: 3.2, k: 0.9 });
  if (def.pois?.hof) dirt.push({ x: def.pois.hof[0], z: def.pois.hof[1], r: 10, k: 0.62 });
  const trees = plantTrees(level, houses), maps = paintMaps(level, { lamps, houses, trees, dirt });
  own(maps.mask); own(maps.lit);
  const cover = plantCover(level, maps, clearance(level), houses);
  for (const c of cover.cells) for (const g of c.list) g.w = 1 - 0.86 * g.r ** 0.42;

  // ── shared values of the shaders
  const [sx, sz] = level.size;
  U.tSky.value = tex.sky; U.tPlants.value = tex.plants; U.tForest.value = tex.forest; U.tForestN.value = tex.forestN;
  U.tGround.value = tex.ground; U.tGroundN.value = tex.groundN; U.tSolid.value = tex.solid; U.tSolidN.value = tex.solidN;
  U.tRock.value = tex.rock; U.tRockN.value = tex.rockN; U.tMask.value = maps.mask; U.tLit.value = maps.lit; U.uMask.value.set(1 / sx, 1 / sz, 0, 0);
  const pics = KINDS.map(() => []);
  U.uRects.value = []; U.uPics.value = [];
  KINDS.forEach((k, i) => forest[k].forEach((f) => { pics[i].push(U.uRects.value.length); U.uRects.value.push(new THREE.Vector4(...f.rect)); U.uPics.value.push(new THREE.Vector4(f.size[0], f.size[1], f.off, 0)); }));

  const flames = [...of('campfire').map((p) => new THREE.Vector4(p.at[0], H(...p.at) + 0.55, p.at[1], 3.2)), ...lamps.map((l) => new THREE.Vector4(l.x, H(l.x, l.z) + 1.7, l.z, 0.9 * l.k))].slice(0, 4);
  flames.forEach((f, i) => U.uFires.value[i].copy(f));

  // ── materials (ground and stone in a full and a small version, so that a change of tier needs no new shaders)
  const mats = {};
  for (const low of [false, true]) mats[low ? 'low' : 'full'] = { ground: own(groundMaterial(low)), rock: own(rockMaterial({ low, instanced: false })), solid: own(solidMaterial({ low, glow: true })), solidI: own(solidMaterial({ low, instanced: true })) };
  mats.fine = { ...mats.full, ground: own(groundMaterial(false, true)) };
  const has = (key, name = tier) => FEATURES[name]?.[key];
  const M = () => mats[['low', 'full', 'fine'][has('rockDetail') ?? 1]];
  const crown = own(leafMaterial('tree', 0.30)), bush = own(leafMaterial('bush', 0.35)), blade = own(leafMaterial('grass', 0.28)), far = own(forestMaterial());
  const shadeLeaf = own(shadowMaterial(true)), shadeWood = own(shadowMaterial(false)), dome = own(skyMaterial());

  // ── ground: the level's own chunks under a new material
  const chunks = [];
  for (const c of T.group.children) {
    if (c.name !== 'terrainChunk') continue;
    const mesh = new THREE.Mesh(c.geometry, M().ground);
    mesh.name = 'real:ground'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = 2;      // after what stands on it: less is painted twice
    group.add(mesh); chunks.push(mesh);
  }

  // ── fixed things
  const statics = [], fixed = (mesh) => { group.add(mesh); statics.push(mesh); own(mesh.geometry); return mesh; };
  const homes = houses.map((o) => ({ o, near: fixed(new Merge().add(parts[`house${o.v}`].solid, place(o.x, o.y, o.z, o.yaw)).build(M().solid, 'house')), far: fixed(new Merge().add(parts[`house${o.v}_far`].solid, place(o.x, o.y, o.z, o.yaw)).build(M().solid, 'houseFar')) }));
  const rnd = makeRandom(5), zones = new Map();
  const zone = (z) => { const k = Math.floor(z / 45); if (!zones.has(k)) zones.set(k, new Merge()); return zones.get(k); };
  const stand = (part, p, opt) => zone(p.at[1]).add(parts[part].solid, place(p.at[0], H(...p.at) + (opt?.y ?? 0), p.at[1], p.rot ?? 0), opt);
  for (const p of of('well')) stand('well', p);
  for (const p of of('signpost')) stand('signpost', p);
  for (const p of of('campfire')) stand('campfire', p, { warp: (q) => { q.y += H(q.x, q.z) - H(...p.at) - 0.015; } });
  const low = (p) => { let y = 0; for (const a of [0, 1.57, 3.14, 4.71]) y = Math.min(y, H(p.at[0] + Math.cos(a) * 0.6, p.at[1] + Math.sin(a) * 0.6) - H(...p.at)); return { y }; };      // the lower side touches
  for (const p of of('barrel')) stand(`barrel${p.variant ? 1 : 0}`, p, low(p));
  for (const p of of('crate')) stand(`crate${p.variant ? 1 : 0}`, p, low(p));
  for (const p of of('fence')) {
    const [x1, z1] = p.from, [x2, z2] = p.to, len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 2.2)), yaw = Math.atan2(x2 - x1, z2 - z1);
    let last = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t, at = new THREE.Vector3(x, H(x, z), z);
      zone(z1).add(parts[`post${i % 2}`].solid, place(x, at.y, z, yaw + (rnd() - 0.5) * 0.5));
      if (last) for (const h of [0.44, 0.88]) {
        if (rnd() < 0.05) continue;                                   // a rail is missing here and there
        const a = last.clone(), b = at.clone(), side = 0.09 * (i % 2 ? 1 : -1);
        a.y += h + (rnd() - 0.5) * 0.08; b.y += h + (rnd() - 0.5) * 0.08; a.x += Math.cos(yaw) * side; b.x += Math.cos(yaw) * side; a.z -= Math.sin(yaw) * side; b.z -= Math.sin(yaw) * side;
        const dir = b.clone().sub(a), L = dir.length(), m = new THREE.Matrix4().compose(a.addScaledVector(dir, -0.06), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().divideScalar(L)), new THREE.Vector3(1.05, 1.05, L * 1.12));
        zone(z1).add(parts[`rail${Math.floor(rnd() * 3)}`].solid, m);
      }
      last = at;
    }
  }
  for (const p of of('wall')) {
    for (const [a, b] of [[p.from, p.to], [p.to, p.from]]) {                                    // tumbled ends
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ax = (a[0] - b[0]) / l, az = (a[1] - b[1]) / l;
      for (const [o, side, y, s] of [[0.10, 0.02, -0.02, 0.74], [0.42, 0.22, -0.10, 0.5], [0.45, -0.2, -0.08, 0.42], [0.0, 0.0, 0.40, 0.64], [-0.12, 0.0, 0.78, 0.5], [0.85, 0.1, -0.1, 0.3], [1.1, -0.35, -0.08, 0.22]]) { const x = a[0] + ax * o - az * side, z = a[1] + az * o + ax * side; zone(z).add(parts[`rock${Math.floor(rnd() * 4)}_1`].solid, place(x, H(x, z) + y, z, rnd() * 6.28, s)); }
    }
    const [x1, z1] = p.from, [x2, z2] = p.to, len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 2.4)), yaw = Math.atan2(x2 - x1, z2 - z1), k = len / n / 2.4, ux = (x2 - x1) / len, uz = (z2 - z1) / len;
    for (let i = 0; i < n; i++) zone(z1).add(parts[`wall${i % 3}`].solid, place(x1 + ux * len * i / n, 0, z1 + uz * len * i / n, yaw, [1, 1, k]), { warp: (q, ly, lz) => { const s = len * i / n + lz * k; q.y += H(x1 + ux * s, z1 + uz * s); } });
  }
  const clear = clearance(level), rocks = [], crag = planRock(level, parts, clear), stony = planBoulders(level, parts, place);
  const pieces = [...crag.cliffs.map(({ part, item: c }) => ({ part, matrix: place(c.x, c.y, c.z, Math.atan2(c.q, c.c), c.s), x: c.x, y: c.y + c.h / 2, z: c.z, r: c.r, h: Math.hypot(c.r, c.h / 2) + 1, tint: c.t })),
    ...stony.boulders.map((b) => ({ part: `bould${b.k}`, matrix: b.matrix, x: b.x, y: H(b.x, b.z) + 1, z: b.z, r: b.r, h: b.r + 1.5, tint: 1, small: true }))];
  const quarry = new Quarry(pieces, parts, ['1', '2'], M().rock, 'cliffs', M().rock); group.add(quarry.mesh, quarry.shade); own(quarry);
  rocks.push(...crag.scree, ...stony.small);
  for (let i = 0; i < 200; i++) {
    const x = 4 + rnd() * (sx - 8), z = 4 + rnd() * (sz - 8), e = T.edgeAt(x, z), big = e > 1.6, s = big ? 0.5 + rnd() * 1.5 : 0.16 + rnd() * 0.22;
    if (e > 30 || T.normalAt(x, z, _p).y < 0.78 || clear(x, z) < 0.5 || (!big && (noise(x / 9, z / 9, 83) < 0.42 || T.pathDistance(x, z) < 1.4)) || houses.some((o) => Math.hypot(x - o.x, z - o.z) < 6)) continue;
    rocks.push(item(x, H(x, z) - s * 0.12, z, rnd() * 6.28, s, 0.8 + rnd() * 0.35, { k: Math.floor(rnd() * 4), big }));
  }
  let wood = 0;
  for (let i = 0; i < 900 && wood < 11; i++) {
    const x = 10 + rnd() * (sx - 20), z = 24 + rnd() * (sz - 40), e = T.edgeAt(x, z);
    if (e < 0.9 || e > 3.6 || T.normalAt(x, z, _p).y < 0.90 || clear(x, z) < 1.4) continue;
    const trunk = wood % 4 === 1;
    zone(z).add(parts[trunk ? 'trunk' : 'stump'].solid, place(x, H(x, z) - (trunk ? 0.05 : 0.08), z, rnd() * 6.28, trunk ? 1 : 0.9 + rnd() * 0.5)); wood++;
  }
  const yards = [...zones].map(([k, m]) => ({ from: k * 45, mesh: fixed(m.build(M().solid, `yard${k}`)) })), throws = yards.map((y) => y.mesh.castShadow);

  // ── crowds
  const crowds = [], crowd = (part, mat, cap, name) => { const c = new Crowd(own(baseGeometry(part)), mat, cap, name); crowds.push(c); group.add(c.mesh); return c; };
  const barkAt = (k) => [tiles.barks[0] + tiles.barks[2] * (k.startsWith('fir') ? 0.75 : 0.25), tiles.barks[1] + tiles.barks[3] * 0.5, 1, 1, 1, tiles.barks[2] * 0.44, tiles.barks[3] * 0.92], middle = Object.fromEntries(KINDS.map((k) => [k, own(baseGeometry(together(parts[`${k}_1`].leaf, parts[`${k}_1`].solid, barkAt(k))))]));
  const crowdOf = (geometry, mat, cap, name, more) => { const c = new Crowd(geometry, mat, cap, name, more); crowds.push(c); group.add(c.mesh); return c; };
  const kinds = KINDS.map((k) => ({
    fine: null, cast: [],
    leaf: crowd(parts[`${k}_0`].leaf, crown, 40, `${k}:leaf`), wood: crowd(parts[`${k}_0`].solid, M().solidI, 40, `${k}:wood`),
    mid: crowdOf(middle[k], crown, 160, `${k}:mid`), shade: crowdOf(middle[k], crown, 90, `${k}:shade`).shadowOnly(shadeLeaf),
  }));
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); own(quad);
  const picture = new Crowd(quad, far, 1600, 'forest'); crowds.push(picture); group.add(picture.mesh);
  const stones = [0, 1, 2, 3].map((k) => [0, 1].map((l) => crowd(parts[`rock${k}_${l}`].solid, M().solidI, 90, `rock${k}_${l}`)));
  // one shape, many pictures: every kind of small plant is one draw call
  const shift = (names) => names.map((n) => { const a = tiles[names[0]], b = tiles[n]; return [b[0] - a[0], b[1] - a[1]]; });
  const GRASS = ['grass0', 'grass1', 'grass2', 'grass3', 'clover', 'flower', 'nettle'], ROSE = ['weed0', 'weed1', 'dand0', 'dand1'], tileOf = shift(GRASS), roseOf = shift(ROSE), leafOf = shift(['litter0', 'litter1']);
  const grass = crowdOf(own(baseGeometry(parts.grass0.leaf)), blade, 15000, 'grass', true), meadow = crowd(parts.grassFar.leaf, blade, 6000, 'grassFar');
  const plants = { fern: crowd(parts.fern.leaf, bush, 420, 'fern'), bushA: crowd(parts.bushA.leaf, bush, 420, 'bushA'), bushB: crowd(parts.bushB.leaf, bush, 420, 'bushB') };
  const roses = crowdOf(own(baseGeometry(parts.weed0.leaf)), bush, 900, 'rosettes', true), litter = crowdOf(own(baseGeometry(parts.litter0.leaf)), bush, 1200, 'litter', true);
  const ivies = [];
  for (const v of [0, 1]) { const list = houses.filter((o) => o.v === v); if (list.length) ivies.push([crowd(parts[`ivy${v}`].leaf, bush, 4, `ivy${v}`), list]); }
  /** Fine pieces that only the highest tier has; made when its files have arrived. */
  const fine = { ready: false, tufts: [] };
  function addFine(more) {
    KINDS.forEach((k, i) => { kinds[i].fine = [crowd(more[`${k}_u`].leaf, crown, 24, `${k}:leafFine`), crowd(more[`${k}_u`].solid, M().solidI, 24, `${k}:woodFine`)]; });
    fine.quarry = new Quarry(pieces, more, ['0'], M().rock, 'cliffsFine'); group.add(fine.quarry.mesh); own(fine.quarry);
    fine.tufts = [0, 1, 2].map((k) => crowd(more[`tuft${k}_u`].leaf, blade, 1400, `tuft${k}`));
    fine.ready = true; moved = true;
  }

  const sky = new THREE.Mesh(own(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))), dome);
  sky.name = 'real:sky'; sky.frustumCulled = false; sky.renderOrder = 1000; sky.matrixAutoUpdate = false;
  group.add(sky);
  // chimneys: see house() in world_models.py
  const life = createLife({ chimneys: houses.map((o) => { const ww = o.w + (o.v ? 0.5 : 0), dd = o.d + (o.v ? 0.5 : 0), [x, z] = local(o, ww * 0.24, -dd * 0.18); return { x, z, y: o.y + (o.v ? 5.47 : 3.0) + dd * 0.7 + 1.15 }; }), center: { x: sx / 2, z: sz / 2 }, floor: H(sx / 2, sz / 2) });
  group.add(life.group); own(life);
  scene.add(group);

  // ── reflections for characters (the world itself does without)
  const envScene = new THREE.Scene(), envDome = new THREE.Mesh(sky.geometry, dome); envScene.add(envDome); envDome.frustumCulled = false;
  const pmrem = new THREE.PMREMGenerator(three);
  let envRT = null;
  const envBefore = { map: scene.environment, k: scene.environmentIntensity };

  // ── old world on and off
  const hidden = [], hide = (o) => { if (o?.isMesh && o.layers.mask !== 1 << HIDE_LAYER) { hidden.push([o, o.layers.mask]); o.layers.set(HIDE_LAYER); } };
  function hideOld() {
    for (const c of T.group.children) hide(c);
    for (const c of level.props.group.children) if (!/^props:/.test(c.name)) c.traverse(hide);
    for (const p of of('campfire')) level.props.group.getObjectByName(`object:${p.id}`)?.traverse(hide);          // its bed of embers; ours glows itself
    const root = scene.getObjectByName('skyDome'); if (root) hide(root);
    const litter = scene.getObjectByName('groundLitter'); if (litter) hide(litter);
  }
  const baseEnv = env ?? def.env ?? {};
  let active = false, moved = true, time = 0, fading = false;
  const cam = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion() };
  const frustum = new THREE.Frustum(), ball = new THREE.Sphere(), pv = new THREE.Matrix4(), dir = new THREE.Vector3();
  const seen = (x, y, z, r) => { ball.center.set(x, y, z); ball.radius = r; return frustum.intersectsSphere(ball); };

  const near = [], sunAt = Math.hypot(REAL_ENV.sunDir[0], REAL_ENV.sunDir[2]), sunLine = { x: 0, z: 0, px: -REAL_ENV.sunDir[2] / sunAt, pz: REAL_ENV.sunDir[0] / sunAt };
  for (const k of kinds) { k.shade.side = new Float32Array(k.shade.cap); k.shade.from = sunLine; }
  /** Choose detail and visibility for this view. */
  function arrange(camera, step, jump) {
    fading = false;
    const R = TIERS[tier], cx = camera.position.x, cz = camera.position.z;
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    camera.getWorldDirection(dir);
    for (const c of crowds) c.begin();
    const fl = Math.hypot(dir.x, dir.z) || 1, fx = cx + dir.x / fl * (5 + R.shade * 0.45), fz = cz + dir.z / fl * (5 + R.shade * 0.45);
    sunLine.x = cx; sunLine.z = cz; for (const k of kinds) k.cast.length = 0;
    for (const t of trees) {
      const dx = t.x - cx, dz = t.z - cz, d = Math.hypot(dx, dz), k = kinds[t.k];
      if (t.e < 13 && Math.hypot(t.x - fx, t.z - fz) < R.shade * (t.e > 5 ? 0.75 : 1)) { t.side = Math.abs(dx * sunLine.px + dz * sunLine.pz); k.cast.push(t); }
      if (d > R.far || !seen(t.x, t.y + 5.5 * t.s, t.z, 6.6 * t.s)) continue;
      // the level changes with a little slack and fades over a third of a second, never with the distance: a view at rest is clean
      const slack = t.lod === undefined ? 0 : 1.2, up = t.e > 9 ? 0.5 : 1;      // trees up on the cliffs are half hidden
      const want = d < R.near * up + (t.lod === 0 ? slack : -slack) ? 0 : d < R.mid * (0.3 + 0.7 * up) + (t.lod === 2 ? -slack : slack) ? 1 : 2;
      if (t.lod === undefined || jump || time - t.seen > 0.4) { t.lod = want; t.f = 1; } else if (want !== t.lod && t.f >= 1) { t.old = t.lod; t.lod = want; t.f = 0; }
      t.seen = time;
      if (t.f < 1) { t.f = Math.min(1, t.f + step * 3); fading = true; }
      for (let pass = 0; pass < (t.f < 1 ? 2 : 1); pass++) {
        const l = pass ? t.old : t.lod, f = t.f >= 1 ? 1 : pass ? -Math.max(t.f, 0.001) : t.f;
        if (l < 2) {
          if (l === 0 && k.fine && d < R.fine && t.f >= 1) { k.fine[0].push(t, f); k.fine[1].push(t, f); } else if (l === 0) { k.leaf.push(t, f); k.wood.push(t, f); } else k.mid.push(t, f);
          continue;
        }
        const n = pics[t.k].length, a = Math.floor(((Math.atan2(dx, dz) - Math.atan2(t.q, t.c)) / 6.2832 + 2) * n + 0.5) % n, i = picture;
        if (i.n < i.cap) { const o = i.n * 4, A = i.a.array, B = i.b.array; A[o] = t.x; A[o + 1] = t.y; A[o + 2] = t.z; A[o + 3] = t.s; B[o] = pics[t.k][a]; B[o + 1] = t.c > 0 ? 1 : -1; B[o + 2] = t.t; B[o + 3] = f; i.n++; }
      }
    }
    for (const k of kinds) { k.cast.sort((a, b) => a.side - b.side); const c = k.shade; k.cast.forEach((t, i) => { if (i < c.cap) { c.side[i] = t.side; c.push(t, 0); } }); }
    quarry.begin(); fine.quarry?.begin();
    pieces.forEach((c, i) => {
      const d = Math.hypot(c.x - cx, c.z - cz) - c.r;
      if (Math.hypot(c.x - fx, c.z - fz) - c.r < R.shade * (c.small ? 1 : 1.3)) quarry.throws(i);
      if (d > R.far || !seen(c.x, c.y, c.z, c.h)) return;
      if (fine.quarry && d < R.fine * (c.small ? 1 : 0.8)) fine.quarry.push(i, 0); else quarry.push(i, d < R.rock ? 0 : 1);
    });
    quarry.end(); fine.quarry?.end();
    for (const r of rocks) { const d = Math.hypot(r.x - cx, r.z - cz); if (d < (r.big ? R.mid * 2 : R.cover * 0.6) && seen(r.x, r.y, r.z, r.s * 1.3)) stones[r.k][d < (has('rockDetail') > 1 ? 9 : 5) + r.s * 7 ? 0 : 1].push(r, 1); }
    U.uGrassFar.value = R.grass;
    const blades2 = fine.ready ? R.blades * R.blades : 0, spread = 24;
    near.length = 0;
    for (const c of cover.cells) { c.d = Math.hypot(c.x - cx, c.z - cz); if (c.d < R.grass + 7 && seen(c.x, c.y, c.z, 8)) near.push(c); }
    near.sort((a, b) => a.d - b.d);                                    // from front to back: hidden blades cost little
    for (const c of near) {
      for (const g of c.list) {
        if (g.r > R.thin) continue;
        const dx = g.x - cx, dz = g.z - cz, d2 = dx * dx + dz * dz, reach = R.grass * g.w + 1;
        if (d2 > reach * reach) continue;
        if (g.far && d2 > spread * spread) meadow.push(g, g.r); else grass.push(g, g.r, tileOf[g.v]);
        if (d2 < blades2 && g.v < 5 && g.r < 0.72) fine.tufts[g.v === 2 ? 2 : g.v === 1 ? 1 : 0].push(g, g.r);
      }
    }
    for (const l of cover.litter) { const d = Math.hypot(l.x - cx, l.z - cz); if (d < R.litter && seen(l.x, l.y, l.z, 0.7)) litter.push(l, clampF((R.litter - d) / 3) || 0.01, leafOf[l.k]); }
    for (const p of cover.plants) {
      const d = Math.hypot(p.x - cx, p.z - cz), rose = ROSE.indexOf(p.kind), reach = rose < 0 ? R.cover * 1.25 : R.cover * 0.55;
      if (d < reach && seen(p.x, p.y + 0.5, p.z, 1.6 * p.s)) { const f = clampF((reach - d) / 3) || 0.01; if (rose < 0) plants[p.kind].push(p, f); else roses.push(p, f, roseOf[rose]); }
    }
    for (const [c, list] of ivies) for (const o of list) if (Math.hypot(o.x - cx, o.z - cz) < R.mid * 1.5) c.push(o, 1);
    for (const c of crowds) c.end();
    for (const h of homes) { const near = Math.hypot(h.o.x - cx, h.o.z - cz) < R.house; h.near.visible = near; h.far.visible = !near; }
    yards.forEach((y, i) => { y.mesh.castShadow = throws[i] && (tier !== 'low' || cz > y.from - 14 && cz < y.from + 59); });          // the weakest phones: fences far away throw none
  }
  const clampF = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  const offBefore = beforeTier((name) => (has('fineTextures', name) ? world.loadFine() : null));
  const offRestored = G.events?.on('graphics:restored', () => { for (const t of Object.values(tex)) t.refill?.(); moved = true; if (active) { envRT?.dispose(); envRT = pmrem.fromScene(envScene, 0.03, 0.1, 10); scene.environment = envRT.texture; } });

  const noFine = (err) => console.warn(`[pilot] no fine world: ${err?.message ?? err}`);
  const world = {
    group, env: REAL_ENV,
    /** Triangles and pictures per kind that the last view chose (without shadows). */
    stats: {},
    /** Call once per frame before rendering, after level.prepareView. */
    update(dt, camera) {
      if (!active) return;
      time += dt; U.uTime.value = time % 3600;
      U.uFlick.value = 1 + 0.05 * Math.sin(time * 9.1) * Math.sin(time * 5.3) + 0.03 * Math.sin(time * 17.0);
      camera.updateMatrixWorld();
      U.uEye.value.copy(camera.position);
      const feet = U.uFeet.value; let nf = 0;
      for (const a of G.actors ?? []) if (nf < 8 && a.group?.visible && a.pos.distanceToSquared(camera.position) < 900) feet[nf++].set(a.pos.x, a.pos.y, a.pos.z, a === G.player || a === G.halfling ? 0.9 : 1.5);
      while (nf < 8) feet[nf++].w = 0;
      const s = scene.getObjectByName('sun') , fog = scene.fog, litter = scene.getObjectByName('groundLitter');
      if (litter && litter.layers.mask === 1) hide(litter);
      if (s) dome.uniforms.uSunCol.value.copy(s.color).multiplyScalar(s.intensity / Math.PI);
      if (fog) dome.uniforms.uFog.value.copy(fog.color);
      life.update(fog);
      if (moved || fading || camera.position.distanceToSquared(cam.p) > 0.01 || Math.abs(camera.quaternion.dot(cam.q)) < 0.99999) {
        arrange(camera, dt, moved || camera.position.distanceTo(cam.p) > 2.5); cam.p.copy(camera.position); cam.q.copy(camera.quaternion); moved = false;
        let tris = 0, calls = 0; for (const c of crowds) if (!c.hidden && c.n) { tris += c.n * c.tris; calls++; }
        for (const q of [quarry, fine.quarry]) if (q) { tris += q.tris || 0; calls++; }
        world.stats.kinds = Object.fromEntries(crowds.filter((c) => c.n).map((c) => [`${c.mesh.name.slice(5)}${c.hidden ? '*' : ''}`, Math.round(c.n * c.tris / 1000)])); world.stats.rock = [quarry, fine.quarry].map((q) => Math.round((q?.tris ?? 0) / 1000)); world.stats.crowdTris = tris; world.stats.crowds = calls;
      }
    },
    /** Show the realistic world (true) or put everything back as it was (false). */
    setActive(on) {
      if (on === active) return;
      active = on; group.visible = on;
      if (on) {
        hideOld();
        renderer.applyEnv({ ...baseEnv, ...REAL_ENV }, 0);
        const d = new THREE.Vector3(...REAL_ENV.sunDir).normalize();
        dome.uniforms.uSun.value.copy(d); U.uSunDir.value.copy(d); U.uSkyTurn.value = SUN_U - Math.atan2(d.x, d.z) / (2 * Math.PI);
        if (scene.fog) dome.uniforms.uFog.value.copy(scene.fog.color);
        dome.uniforms.uSunCol.value.set(REAL_ENV.sunColor).multiplyScalar(REAL_ENV.sunIntensity * 0.6);
        envRT ??= pmrem.fromScene(envScene, 0.03, 0.1, 10);
        scene.environment = envRT.texture; scene.environmentIntensity = 0.55;
        moved = true;
      } else {
        for (const [o, mask] of hidden) o.layers.mask = mask;
        hidden.length = 0;
        renderer.applyEnv(baseEnv, 0);
        scene.environment = envBefore.map; scene.environmentIntensity = envBefore.k;
      }
    },
    /** 'low' … 'ultra': reach, density and shader detail. The size of the basic pictures stays that of the first tier. */
    setQuality(name) {
      if (!TIERS[name]) return;
      if (has('fineTextures', name)) world.loadFine().catch(noFine);
      U.uSoft.value = (QUALITY_TIERS[name]?.samples ?? 0) > 0 ? 1 : 0;
      for (const m of [crown, bush, blade]) m.alphaToCoverage = U.uSoft.value > 0;
      if (name === tier) return;
      tier = name; moved = true;
      for (const c of chunks) c.material = M().ground;
      for (const s of statics) s.material = M().solid;
      for (const k of kinds) for (const c of [k.wood, k.fine?.[1]]) if (c) c.mesh.material = M().solidI;
      for (const s of stones) for (const c of s) c.mesh.material = M().solidI;
      quarry.mesh.material = M().rock; if (fine.quarry) fine.quarry.mesh.material = M().rock;
    },
    /** Files that only the highest tier needs: finer rock pictures, near trees, cliffs and blades of grass. The look works without them. */
    loadFine() {
      return (world.fineJob ??= loadUltra(ROOMY).then(({ parts: more, rock }) => {
        addFine(more);
        if (rock) { U.tRock.value = rock; own(rock); tex.rock.dispose(); tex.rock = rock; }
      }).catch((err) => { world.fineJob = null; throw err; }));
    },
    dispose() { world.setActive(false); offRestored?.(); offBefore(); envRT?.dispose(); group.removeFromParent(); for (const c of crowds) c.dispose(); for (const o of bin) o.dispose?.(); pmrem.dispose(); },
  };
  world.setQuality(tier);
  if (has('fineTextures')) await world.loadFine().catch(noFine);
  world.setActive(true);
  world.info = { trees: trees.length, grass: cover.cells.reduce((n, c) => n + c.list.length, 0), plants: cover.plants.length, rocks: rocks.length };
  return world;
}
