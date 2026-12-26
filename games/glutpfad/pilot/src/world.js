// The realistic world of the graphics pilot: dresses the finished level (height field, colliders and gameplay stay as they
// are) with scanned ground, plants, trees, houses and a scanned evening sky.
//   await preloadRealWorld(onProgress);  const w = await createRealWorld(G.level, { renderer: G.renderer, scene: G.scene, quality: 'medium' });
//   w.update(dt, camera) right before each picture (after level.prepareView); w.setActive(false) shows the old world again.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { isTouchFirst } from '../../src/core/stage.js';
import { fetchWorld, loadModels, loadTextures, WORLD_FILES } from './worldAssets.js';
import { forestMaterial, groundMaterial, leafMaterial, shadowMaterial, skyMaterial, solidMaterial, U } from './worldMaterials.js';
import { baseGeometry, clearance, Crowd, item, makeRandom, Merge, noise, paintMaps, plantCover, plantTrees, smooth } from './worldScatter.js';

export { WORLD_FILES };
export const preloadRealWorld = fetchWorld;

/** Light, haze and grading that fit the scanned sky; laid over the chapter's own env. */
export const REAL_ENV = {
  sunDir: [-0.62, 0.20, 0.76], sunColor: 0xffcfa6, sunIntensity: 2.15, sunDisc: 1,
  ambientSky: 0x9aa4b2, ambientGround: 0x645a4a, ambientIntensity: 1.62,
  fogColor: 0x7d7f86, fogDensity: 0.0080, exposure: 1.52, tint: [1.0, 1.0, 1.0], contrast: 1.08, saturation: 0.95, vignette: 0.30, lift: 0.008, bloom: 0.45, ridges: 0,
};
const SUN_U = 0.601;                    // where the sun stands in sky.webp

/** Reach (m) per tier: near and middle trees, pictures of trees, grass, small plants, shadows of trees. */
const TIERS = {
  low: { near: 7, mid: 20, far: 120, grass: 34, cover: 26, shade: 18, house: 18, thin: 0.55 },
  medium: { near: 11, mid: 30, far: 150, grass: 54, cover: 36, shade: 25, house: 26, thin: 0.85 },
  high: { near: 19, mid: 50, far: 190, grass: 75, cover: 55, shade: 38, house: 45, thin: 1 },
};
const KINDS = ['fir_a', 'fir_b', 'broad', 'oak'];
const HOUSE_SIZE = [[6.2, 5.0], [7.0, 5.4]];
const HIDE_LAYER = 31, FIR_TALL = 1.28;     // the scanned firs are saplings: stretched they stand like spruces

const m4 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const place = (x, y, z, yaw = 0, s = 1) => m4.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s)).clone();

export async function createRealWorld(level, { renderer, scene, quality, tier: wanted, env } = {}) {
  const three = renderer.three, touch = isTouchFirst(), name0 = wanted ?? quality ?? renderer.quality ?? 'medium';
  let tier = TIERS[name0] ? name0 : 'medium';
  await fetchWorld();
  const [{ parts, forest }, tex] = await Promise.all([loadModels(), loadTextures(tier, touch)]);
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
  for (const k of ['fir_a_0', 'fir_a_1', 'fir_b_0', 'fir_b_1']) for (const p of Object.values(parts[k])) for (let i = 1; i < p.pos.length; i += 3) p.pos[i] *= FIR_TALL;

  // ── shared values of the shaders
  const [sx, sz] = level.size;
  U.tSky.value = tex.sky; U.tPlants.value = tex.plants; U.tForest.value = tex.forest; U.tForestN.value = tex.forestN;
  U.tGround.value = tex.ground; U.tGroundN.value = tex.groundN; U.tSolid.value = tex.solid; U.tSolidN.value = tex.solidN;
  U.tMask.value = maps.mask; U.tLit.value = maps.lit; U.uMask.value.set(1 / sx, 1 / sz, 0, 0);
  const pics = KINDS.map(() => []);
  U.uRects.value = []; U.uPics.value = [];
  KINDS.forEach((k, i) => forest[k].forEach((f) => { pics[i].push(U.uRects.value.length); U.uRects.value.push(new THREE.Vector4(...f.rect)); U.uPics.value.push(new THREE.Vector4(f.size[0], f.size[1] * (i < 2 ? FIR_TALL : 1), f.off, 0)); }));

  // ── materials (ground and stone in a full and a small version, so that a change of tier needs no new shaders)
  const mats = {};
  for (const low of [false, true]) mats[low ? 'low' : 'full'] = { ground: own(groundMaterial(low)), solid: own(solidMaterial({ low, glow: true })), solidI: own(solidMaterial({ low, instanced: true })) };
  const M = () => mats[tier === 'low' ? 'low' : 'full'];
  const crown = own(leafMaterial('tree', 0.42)), bush = own(leafMaterial('bush', 0.35)), blade = own(leafMaterial('grass', 0.36)), far = own(forestMaterial());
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
    for (const [x, z] of [p.from, p.to]) for (const [dx, dz, y, s] of [[0.25, 0.1, 0.1, 0.62], [-0.3, 0, 0.0, 0.55], [0.05, -0.1, 0.55, 0.52], [0.0, 0.05, 0.95, 0.4], [0.5, 0.35, -0.05, 0.3]]) zone(z).add(parts[`rock${Math.floor(rnd() * 4)}_1`].solid, place(x + dx, H(x, z) + y, z + dz, rnd() * 6.28, s));      // tumbled ends
    const [x1, z1] = p.from, [x2, z2] = p.to, len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 2.4)), yaw = Math.atan2(x2 - x1, z2 - z1), k = len / n / 2.4, ux = (x2 - x1) / len, uz = (z2 - z1) / len;
    for (let i = 0; i < n; i++) zone(z1).add(parts[`wall${i % 3}`].solid, place(x1 + ux * len * i / n, 0, z1 + uz * len * i / n, yaw, [1, 1, k]), { warp: (q, ly, lz) => { const s = len * i / n + lz * k; q.y += H(x1 + ux * s, z1 + uz * s); } });
  }
  // big stones where the level has its boulders (two crossed boxes), a dead trunk and stumps along the wood
  const crossed = level.props.colliders.filter((c) => c.r === undefined && c.h > 1.6 && c.h < 6 && c.h !== 2.3);
  for (const c of crossed) {
    const x = (c.x1 + c.x2) / 2, z = (c.z1 + c.z2) / 2, L = Math.hypot(c.x2 - c.x1, c.z2 - c.z1), yaw = Math.atan2(c.x2 - c.x1, c.z2 - c.z1);
    const b = parts.boulder.solid; let hx = 0, hy = 0, hz = 0; for (let i = 0; i < b.pos.length; i += 3) { hx = Math.max(hx, Math.abs(b.pos[i])); hy = Math.max(hy, b.pos[i + 1]); hz = Math.max(hz, Math.abs(b.pos[i + 2])); }
    zone(z).add(b, place(x, H(x, z) - 0.25, z, yaw, [(c.thick + 0.7) / 2 / hx, (c.h + 0.3) / hy, (L + 0.8) / 2 / hz]), { tint: [0.64, 0.80, 0.96, 0.92, 1.12, 0.74] });       // grey like the cliff, moss on top
  }
  const clear = clearance(level), rocks = [], rocksFar = [];
  for (let i = 0; i < 260; i++) {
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
  for (const [k, m] of zones) fixed(m.build(M().solid, `yard${k}`));

  // ── crowds
  const crowds = [], crowd = (part, mat, cap, name) => { const c = new Crowd(own(baseGeometry(part)), mat, cap, name); crowds.push(c); group.add(c.mesh); return c; };
  const kinds = KINDS.map((k) => ({
    leaf: [crowd(parts[`${k}_0`].leaf, crown, 40, `${k}:leaf`), crowd(parts[`${k}_1`].leaf, crown, 160, `${k}:leafMid`)],
    wood: [crowd(parts[`${k}_0`].solid, M().solidI, 40, `${k}:wood`), crowd(parts[`${k}_1`].solid, M().solidI, 160, `${k}:woodMid`)],
    shade: [crowd(parts[`${k}_1`].leaf, crown, 90, `${k}:shadeLeaf`).shadowOnly(shadeLeaf), crowd(parts[`${k}_1`].solid, M().solidI, 90, `${k}:shadeWood`).shadowOnly(shadeWood)],
  }));
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); own(quad);
  const picture = new Crowd(quad, far, 1600, 'forest'); crowds.push(picture); group.add(picture.mesh);
  const stones = [0, 1, 2, 3].map((k) => [0, 1].map((l) => crowd(parts[`rock${k}_${l}`].solid, M().solidI, 90, `rock${k}_${l}`)));
  const grass = [0, 1, 2].map((v) => crowd(parts[`grass${v}`].leaf, blade, 6500, `grass${v}`));
  const plantKinds = ['fern', 'bushA', 'bushB', 'weed0', 'weed1', 'dand0', 'dand1'], plants = Object.fromEntries(plantKinds.map((k) => [k, crowd(parts[k].leaf, bush, 420, k)]));

  const sky = new THREE.Mesh(own(new THREE.BoxGeometry(2, 2, 2)), dome);
  sky.name = 'real:sky'; sky.frustumCulled = false; sky.renderOrder = 1000; sky.matrixAutoUpdate = false;
  group.add(sky);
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

  /** Choose detail and visibility for this view. */
  function arrange(camera, step, jump) {
    fading = false;
    const R = TIERS[tier], cx = camera.position.x, cz = camera.position.z;
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    camera.getWorldDirection(dir);
    for (const c of crowds) c.begin();
    const fl = Math.hypot(dir.x, dir.z) || 1, fx = cx + dir.x / fl * (5 + R.shade * 0.45), fz = cz + dir.z / fl * (5 + R.shade * 0.45);
    for (const t of trees) {
      const dx = t.x - cx, dz = t.z - cz, d = Math.hypot(dx, dz), k = kinds[t.k];
      if (t.e < 15 && Math.hypot(t.x - fx, t.z - fz) < R.shade) { k.shade[0].push(t, 0); k.shade[1].push(t, 1); }
      if (d > R.far || !seen(t.x, t.y + 5.5 * t.s, t.z, 6.6 * t.s)) continue;
      // the level changes with a little slack and fades over a third of a second, never with the distance: a view at rest is clean
      const slack = t.lod === undefined ? 0 : 1.2, want = d < R.near + (t.lod === 0 ? slack : -slack) ? 0 : d < R.mid + (t.lod === 2 ? -slack : slack) ? 1 : 2;
      if (t.lod === undefined || jump || time - t.seen > 0.4) { t.lod = want; t.f = 1; } else if (want !== t.lod && t.f >= 1) { t.old = t.lod; t.lod = want; t.f = 0; }
      t.seen = time;
      if (t.f < 1) { t.f = Math.min(1, t.f + step * 3); fading = true; }
      for (let pass = 0; pass < (t.f < 1 ? 2 : 1); pass++) {
        const l = pass ? t.old : t.lod, f = t.f >= 1 ? 1 : pass ? -Math.max(t.f, 0.001) : t.f;
        if (l < 2) { k.leaf[l].push(t, f); k.wood[l].push(t, f); continue; }
        const n = pics[t.k].length, a = Math.floor(((Math.atan2(dx, dz) - Math.atan2(t.q, t.c)) / 6.2832 + 2) * n + 0.5) % n, i = picture;
        if (i.n < i.cap) { const o = i.n * 4, A = i.a.array, B = i.b.array; A[o] = t.x; A[o + 1] = t.y; A[o + 2] = t.z; A[o + 3] = t.s; B[o] = pics[t.k][a]; B[o + 1] = t.c > 0 ? 1 : -1; B[o + 2] = t.t; B[o + 3] = f; i.n++; }
      }
    }
    for (const r of rocks) { const d = Math.hypot(r.x - cx, r.z - cz); if (d < (r.big ? R.mid * 2 : R.cover) && seen(r.x, r.y, r.z, r.s * 1.3)) stones[r.k][d < 6 + r.s * 7 ? 0 : 1].push(r, 1); }
    U.uGrassFar.value = R.grass;
    for (const c of cover.cells) {
      if (Math.hypot(c.x - cx, c.z - cz) > R.grass + 7 || !seen(c.x, c.y, c.z, 8)) continue;
      for (const g of c.list) { if (g.r > R.thin) continue; const dx = g.x - cx, dz = g.z - cz, reach = R.grass * g.w + 1; if (dx * dx + dz * dz < reach * reach) grass[g.v].push(g, g.r); }
    }
    for (const p of cover.plants) {
      const d = Math.hypot(p.x - cx, p.z - cz), big = p.kind[0] === 'b' || p.kind === 'fern', reach = big ? R.cover * 1.25 : R.cover * 0.55;
      if (d < reach && seen(p.x, p.y + 0.5, p.z, 1.6 * p.s)) plants[p.kind].push(p, clampF((reach - d) / 3) || 0.01);
    }
    for (const c of crowds) c.end();
    for (const h of homes) { const near = Math.hypot(h.o.x - cx, h.o.z - cz) < R.house; h.near.visible = near; h.far.visible = !near; }
  }
  const clampF = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  const offRestored = G.events?.on('graphics:restored', () => { for (const t of Object.values(tex)) t.refill?.(); moved = true; if (active) { envRT?.dispose(); envRT = pmrem.fromScene(envScene, 0.03, 0.1, 10); scene.environment = envRT.texture; } });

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
      if (moved || fading || camera.position.distanceToSquared(cam.p) > 0.01 || Math.abs(camera.quaternion.dot(cam.q)) < 0.99999) {
        arrange(camera, dt, moved || camera.position.distanceTo(cam.p) > 2.5); cam.p.copy(camera.position); cam.q.copy(camera.quaternion); moved = false;
        let tris = 0, calls = 0; for (const c of crowds) if (!c.hidden && c.n) { tris += c.n * c.tris; calls++; }
        world.stats.crowdTris = tris; world.stats.crowds = calls;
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
        dome.uniforms.uSun.value.copy(d); U.uSkyTurn.value = SUN_U - Math.atan2(d.x, d.z) / (2 * Math.PI);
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
    /** 'low' | 'medium' | 'high': reach, density and shader detail. The size of the pictures stays that of the first tier. */
    setQuality(name) {
      if (!TIERS[name] || name === tier) return;
      tier = name; moved = true;
      for (const c of chunks) c.material = M().ground;
      for (const s of statics) s.material = M().solid;
      for (const k of kinds) for (const c of k.wood) c.mesh.material = M().solidI;
      for (const s of stones) for (const c of s) c.mesh.material = M().solidI;
    },
    dispose() { world.setActive(false); offRestored?.(); envRT?.dispose(); group.removeFromParent(); for (const c of crowds) c.dispose(); for (const o of bin) o.dispose?.(); pmrem.dispose(); },
  };
  world.setActive(true);
  world.info = { trees: trees.length, grass: cover.cells.reduce((n, c) => n + c.list.length, 0), plants: cover.plants.length, rocks: rocks.length };
  return world;
}
