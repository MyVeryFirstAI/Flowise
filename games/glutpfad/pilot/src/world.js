// The realistic world: dresses the finished level (height field, colliders and gameplay stay as they are) with scanned ground,
// plants, trees, water and a scanned evening sky. Works for the small pilot scene and for the whole of chapter 1, whose
// buildings and things come from worldVillage.js and worldObjects.js (both may be missing).
//   await preloadRealWorld(onProgress);  const w = await createRealWorld(G.level, { renderer: G.renderer, scene: G.scene, quality: 'medium' });
//   w.update(dt, camera) right before each picture (after level.prepareView); w.setActive(false) shows the old world again.
//   w.setMood(name | values, seconds): light, haze, sky, ash (names: MOODS) · w.env: the values for where the player is now · w.flames
// For the writers of houses and things: `U.tMask` is a repeating noise (a soft, r and g finer), the painted map is `U.tMap`; the
// amount of ash is `U.uAsh` (0…1, the shaders of this world call it uAshes) or setAsh(k) of your module, called when it changes.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { isTouchFirst } from '../../src/core/stage.js';
import { QUALITY_TIERS } from '../../src/render/renderer.js';
import { beforeTier, FEATURES } from './tier.js';
import { ROOMY } from './glb.js';
import { fetchWorld, loadModels, loadTextures, loadUltra, WORLD_FILES, YARD_FILE } from './worldAssets.js';
import { createWater } from './worldWater.js';
import { forestMaterial, groundMaterial, leafMaterial, rockMaterial, shadowMaterial, skyMaterial, solidMaterial, STYLE, U } from './worldMaterials.js';
import { createLife } from './worldLife.js';
import { breakSlopes, planBoulders, planRock, Quarry, roundEnds } from './worldRock.js';
import { baseGeometry, CELL, clearance, Crowd, GRASS, hayPart, item, KINDS, landOf, makeRandom, Merge, noise, paintMaps, paintNoise, plantCover, plantTrees, smooth, together } from './worldScatter.js';

export { WORLD_FILES };
/** Fetch everything first. On the page of the chapter this includes the models of houses and things: a broken connection shows here, not as a village without houses. */
export const preloadRealWorld = (onProgress, { whole = /kapitel/.test(location.pathname), chapter = 'ch01' } = {}) => Promise.all([fetchWorld(onProgress, whole ? [] : [YARD_FILE]), ...(whole ? othersOf(chapter).map(([path, name]) => models(path)) : [])]);
const OTHERS = [['./worldVillage.js', 'houses'], ['./worldObjects.js', 'things']], OTHERS2 = [...OTHERS, ['./worldThings2.js', 'things2']];
/** Modules of a chapter: worldThings2.js (loadThings2, createThings2(ctx)) only in chapter 2, and it may be missing. */
const othersOf = (id) => (id === 'ch02' ? OTHERS2 : OTHERS);
/** Modules of the houses and of the things of the chapter: whatever they export as load…() fetches their models. */
async function models(path) { const m = await import(path); for (const k of Object.keys(m)) if (/^load[A-Z]/.test(k)) await m[k](); return m; }

/** Light, haze and grading that fit the scanned sky; laid over the chapter's own env. */
export const REAL_ENV = {
  sunDir: [-0.36, 0.165, 0.92], sunColor: 0xffb074, sunIntensity: 3.1, sunDisc: 1,
  ambientSky: 0x8490a4, ambientGround: 0x4a3f35, ambientIntensity: 1.25,
  fogColor: 0x5f6675, fogDensity: 0.0086, exposure: 1.50, tint: [1.0, 1.0, 1.0], contrast: 1.10, saturation: 0.96, vignette: 0.34, lift: 0.006, bloom: 0.5, ridges: 0,
};
/**
 * What the evening is like along the way, as differences from REAL_ENV; between two places everything runs over smoothly.
 * sky: share of the grey, the dusky and the clear sky; stars, ash 0…1; mist: banks in the valley; skyTop, skyLow: light of the
 * sky overhead and above the horizon; skyHaze: how much haze stands before it.
 */
export const MOODS = {
  dusk: { sky: [0, 1, 0], stars: 0, ash: 0, mist: 1, skyTop: [1, 1, 1], skyLow: [1, 1, 1], skyHaze: 1 },
  opening: { sunColor: 0xffb878, sunIntensity: 3.4, sunDisc: 0.9, ambientSky: 0x909ab0, ambientGround: 0x5a4e3e, ambientIntensity: 1.80, fogColor: 0x74646f, fogDensity: 0.0064, exposure: 1.48, contrast: 1.12, saturation: 0.99, vignette: 0.32, bloom: 0.44, sky: [0.22, 0.78, 0], stars: 0, ash: 0.55, mist: 1.1, skyTop: [0.70, 0.70, 0.77], skyLow: [1.0, 0.96, 0.92], skyHaze: 0.75 },
  brook: { sunColor: 0xffbb7e, sunIntensity: 3.2, sunDisc: 0.85, ambientSky: 0x8c99b2, ambientGround: 0x4e453b, ambientIntensity: 1.52, fogColor: 0x6b6673, fogDensity: 0.0062, exposure: 1.47, contrast: 1.12, saturation: 0.97, sky: [0.26, 0.74, 0], stars: 0, ash: 0.58, mist: 1.2, skyTop: [0.62, 0.64, 0.73], skyLow: [0.98, 0.93, 0.90], skyHaze: 0.65 },
  village: { sunColor: 0xffbb80, sunIntensity: 2.9, sunDisc: 0.8, ambientSky: 0x8796b0, ambientIntensity: 1.30, fogColor: 0x5f6777, fogDensity: 0.0060, exposure: 1.46, saturation: 0.95, sky: [0.30, 0.70, 0], stars: 0, ash: 0.80, mist: 0.9, skyTop: [0.58, 0.60, 0.70], skyLow: [0.95, 0.92, 0.90], skyHaze: 0.6 },
  lamp: { sunColor: 0xffac6c, sunIntensity: 2.9, fogColor: 0x5f5d64, fogDensity: 0.0058, exposure: 1.46, sky: [0.10, 0.90, 0], stars: 0, ash: 0.68, mist: 0.85, skyTop: [0.60, 0.62, 0.74], skyLow: [0.96, 0.90, 0.86], skyHaze: 0.6 },
  orchard: { sunColor: 0xffa874, sunIntensity: 2.5, ambientSky: 0x7482a8, ambientIntensity: 1.28, fogColor: 0x51566f, fogDensity: 0.0056, exposure: 1.50, sky: [0, 0.80, 0.20], stars: 0.15, ash: 0.55, mist: 1.0, skyTop: [0.50, 0.55, 0.74], skyLow: [0.92, 0.84, 0.82], skyHaze: 0.55 },
  hill: { sunColor: 0xff9458, sunIntensity: 2.0, ambientSky: 0x6474a6, ambientGround: 0x443a3a, ambientIntensity: 1.50, fogColor: 0x454b6a, fogDensity: 0.0050, exposure: 1.54, saturation: 1.0, sky: [0, 0.45, 0.55], stars: 0.6, ash: 0.42, mist: 0.85, skyTop: [0.34, 0.41, 0.66], skyLow: [0.84, 0.72, 0.72], skyHaze: 0.5 },
  final: { sunDir: [-0.36, 0.088, 0.92], sunColor: 0xff6a38, sunIntensity: 0.75, ambientSky: 0x5c6eaa, ambientGround: 0x4e3a34, ambientIntensity: 0.90, fogColor: 0x343852, fogDensity: 0.0042, exposure: 1.62, tint: [1.02, 1.0, 0.99], saturation: 1.05, bloom: 0.72, sky: [0, 0.14, 0.86], stars: 1, ash: 0.14, mist: 0.6, skyTop: [0.020, 0.034, 0.085], skyLow: [0.26, 0.155, 0.17], skyHaze: 0.36 },
};
/** Moods along the way of each chapter: how far north, and which. */
const WAYS = {
  ch01: [[60, 'opening'], [165, 'brook'], [232, 'village'], [290, 'lamp'], [392, 'orchard'], [465, 'hill']],
};
/** What only a chapter has (chapter 2: worldForest.js), loaded only there. */
const OWN = { ch02: () => import('./worldForest.js') };
const NAMES = { ch01: { title: 'orchard', start: 'opening' } };
const SUN_U = 0.604;                    // where the sun stands in sky.webp

/** Reach (m) per tier. fine: finest trees and cliffs · near, mid: trees · far: pictures of trees · grass, cover: small plants · blades: real blades of grass
 *  shade: shadows of trees · house: detailed houses · thin: share of the tufts · litter: leaves and twigs on the ground */
const TIERS = {
  low: { fine: 0, near: 6, mid: 14, far: 120, grass: 32, cover: 20, blades: 0, shade: 13, house: 16, thin: 0.32, litter: 5, rock: 8 },
  medium: { fine: 0, near: 11, mid: 23, far: 150, grass: 54, cover: 36, blades: 0, shade: 20, house: 26, thin: 0.70, litter: 14, rock: 26 },
  high: { fine: 0, near: 19, mid: 50, far: 190, grass: 75, cover: 55, blades: 0, shade: 38, house: 45, thin: 1, litter: 22, rock: 48 },
  ultra: { fine: 16, near: 29, mid: 64, far: 210, grass: 95, cover: 70, blades: 9, shade: 46, house: 60, thin: 1, litter: 30, rock: 95 },
};
const HOUSE_SIZE = [[6.2, 5.0], [7.0, 5.4], [7.0, 5.4]];
const HIDE_LAYER = 31;

const mix = (a, b, t) => a + (b - a) * t, _ca = new THREE.Color(), _cb = new THREE.Color();
/** Values between two moods; colours, lists and numbers. */
function between(a, b, t, base = REAL_ENV, still = MOODS.dusk) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k] ?? base[k] ?? still[k], y = b[k] ?? base[k] ?? still[k];
    out[k] = Array.isArray(x) ? x.map((v, i) => mix(v, y[i], t)) : /Color|^ambient(Sky|Ground)$/.test(k) ? _ca.set(x).lerp(_cb.set(y), t).getHex() : mix(x, y, t);
  }
  return out;
}
const others = (id) => Promise.all(othersOf(id).map(([path, name]) => models(path).catch((err) => { console.warn(`[world] without ${name}: ${err?.message ?? err}`); return null; })));

const m4 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const place = (x, y, z, yaw = 0, s = 1) => m4.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s)).clone();

/**
 * Rock that leans out over ground one can walk on would swallow the feet: the corners that hang there are pressed down.
 * @returns {Map<object, [number, number][]>} chunk of the level → corners with their new height
 */
function clearFeet(level, H) {
  const out = new Map(), high = new Map(), pins = [], chunks = level.terrain.group.children.filter((c) => c.name === 'terrainChunk'), GAP = 0.5;
  const key = (P, i) => `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`;      // neighbours share their border
  for (const c of chunks) {
    const P = c.geometry.attributes.position.array, I = c.geometry.index.array;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], d = I[t + 2], ya = P[a * 3 + 1], yb = P[b * 3 + 1], yd = P[d * 3 + 1];
      if (Math.max(ya, yb, yd) - Math.min(ya, yb, yd) < 0.35) continue;
      const ax = P[a * 3], az = P[a * 3 + 2], bx = P[b * 3], bz = P[b * 3 + 2], dx = P[d * 3], dz = P[d * 3 + 2], area = (bx - ax) * (dz - az) - (dx - ax) * (bz - az);
      if (Math.abs(area) < 1e-4) continue;
      for (let z = Math.ceil(Math.min(az, bz, dz) / GAP) * GAP; z <= Math.max(az, bz, dz); z += GAP) for (let x = Math.ceil(Math.min(ax, bx, dx) / GAP) * GAP; x <= Math.max(ax, bx, dx); x += GAP) {
        const wb = ((x - ax) * (dz - az) - (dx - ax) * (z - az)) / area, wd = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area, wa = 1 - wb - wd;
        if (wa < 0 || wb < 0 || wd < 0) continue;
        const h = H(x, z), y = wa * ya + wb * yb + wd * yd;
        if (y - h < 0.15 || y - h > 2.6 || !level.isWalkable(x, z, 0.4)) continue;
        const k = [key(P, a), key(P, b), key(P, d)]; high.set(k[0], ya); high.set(k[1], yb); high.set(k[2], yd);
        pins.push({ k, w: [wa, wb, wd], y: h + 0.05 });
      }
    }
  }
  for (let n = 0; n < 8; n++) for (const p of pins) {
    const ys = p.k.map((k) => high.get(k)), over = p.w[0] * ys[0] + p.w[1] * ys[1] + p.w[2] * ys[2] - p.y; if (over <= 0) continue;
    let sum = 0; for (let i = 0; i < 3; i++) if (ys[i] > p.y) sum += p.w[i] * p.w[i];
    if (sum > 1e-5) for (let i = 0; i < 3; i++) if (ys[i] > p.y) high.set(p.k[i], Math.max(p.y - 0.1, ys[i] - over * p.w[i] / sum));
  }
  if (pins.length) for (const c of chunks) {
    const P = c.geometry.attributes.position.array, list = [];
    for (let i = 0; i < P.length / 3; i++) { const y = high.get(key(P, i)); if (y !== undefined && y < P[i * 3 + 1] - 1e-3) list.push([i, y]); }
    if (list.length) out.set(c, list);
  }
  return out;
}

export async function createRealWorld(level, { renderer, scene, quality, tier: wanted, env } = {}) {
  const three = renderer.three, touch = isTouchFirst(), name0 = wanted ?? quality ?? renderer.quality ?? 'medium';
  let tier = TIERS[name0] ? name0 : 'medium';
  const wood = await OWN[level.chapter.id]?.() ?? null, BASE = wood ? { ...REAL_ENV, ...wood.NIGHT } : REAL_ENV, MOOD = wood ? { ...MOODS, ...wood.MOODS2 } : MOODS;        // wood: chapter 2
  STYLE.wood = !!wood; U.uAshCol.value.setRGB(...(wood ? [0.026, 0.046, 0.012] : [0.112, 0.109, 0.106]));          // what settles there on everything is not ash, it is moss
  await fetchWorld();
  const [{ parts, forest, tiles }, tex] = await Promise.all([loadModels(), loadTextures(tier, touch)]);
  const group = new THREE.Group(); group.name = 'real:world';
  if (wood) wood.growKinds(parts, forest);
  const land = landOf(level, wood?.LAND), kindList = wood ? [...KINDS, ...wood.MORE_KINDS] : KINDS, chapter = land.special;               // chapter: the large country with everything in it
  const [houseWork, thingWork, thingWork2] = chapter ? await others(level.chapter.id) : [];
  if (!houseWork || !thingWork) Object.assign(parts, (await loadModels(YARD_FILE)).parts);
  const T = level.terrain, def = level.chapter, H = (x, z) => T.heightAt(x, z), bin = [];
  const own = (o) => { bin.push(o); return o; };
  Object.values(tex).forEach(own);

  // ── what stands where
  const of = (type) => (def.props ?? []).filter((p) => p.type === type);
  const homely = !houseWork, yardly = !thingWork, houses = of('house').map((p) => { const yaw = p.rot ?? 0, v = homely ? Math.min(1, p.variant ?? 0) : p.variant ?? 0; return item(p.at[0], H(...p.at), p.at[1], yaw, 1, 1, { yaw, v, w: HOUSE_SIZE[v][0], d: HOUSE_SIZE[v][1] }); });
  const footprints = [...houses];                                   // everything that keeps the sky and plants out
  if (chapter) for (const [type, w, d] of [['barn', 11, 8], ['hut', 5, 4.4], ['tower', 7, 7], ['windmill', 6.5, 6.5], ['beacon', 6, 6]]) for (const p of of(type)) { const a = typeof p.at === 'string' ? def.pois[p.at] : p.at, yaw = p.rot ?? 0; footprints.push(item(a[0], H(...a), a[1], yaw, 1, 1, { yaw, w, d })); }
  const lamps = [], dirt = [];
  const local = (o, lx, lz) => [o.x + lx * o.c + lz * o.q, o.z - lx * o.q + lz * o.c];
  if (homely) for (const o of houses) {
    const front = [[-1.75, 1], ...(o.v ? [[o.w / 2 - 1.25, 1]] : []), [1.22, 1.15]];
    for (const [lx, k] of front) { const [x, z] = local(o, lx, o.d / 2 + 0.3); lamps.push({ x, z, r: 4.6, k: 0.42 * k, nx: o.q, nz: o.c }); }
    const [dx, dz] = local(o, 0.4, o.d / 2 + 1.4); dirt.push({ x: dx, z: dz, r: 3.6, k: 0.95 });
  }
  if (yardly) for (const p of of('campfire')) dirt.push({ x: p.at[0], z: p.at[1], r: 4.4, k: 1 });
  if (homely) for (const p of of('well')) dirt.push({ x: p.at[0], z: p.at[1], r: 3.2, k: 0.9 });
  if (def.pois?.hof) dirt.push({ x: def.pois.hof[0], z: def.pois.hof[1], r: 10, k: 0.62 });

  // ── shared values of the shaders
  const [sx, sz] = level.size;
  U.tSkies.value = tex.skies; U.tSky.value = tex.sky; U.tPlants.value = tex.plants; U.tForest.value = tex.forest; U.tForestN.value = tex.forestN;
  U.tGround.value = tex.ground; U.tGroundN.value = tex.groundN; U.tSolid.value = tex.solid; U.tSolidN.value = tex.solidN;
  U.tRock.value = tex.rock; U.tRockN.value = tex.rockN; U.tMask.value = own(paintNoise()); U.uMask.value.set(1 / sx, 1 / sz, 0, 0);
  const pics = kindList.map(() => []);
  U.uRects.value = []; U.uPics.value = [];
  kindList.forEach((k, i) => forest[k].forEach((f) => { pics[i].push(U.uRects.value.length); U.uRects.value.push(new THREE.Vector4(...f.rect)); U.uPics.value.push(new THREE.Vector4(f.size[0], f.size[1], f.off, 0)); }));

  const oldFlames = [...(yardly ? of('campfire') : []).map((p) => new THREE.Vector4(p.at[0], H(...p.at) + 0.55, p.at[1], 3.2)), ...(homely ? lamps : []).map((l) => new THREE.Vector4(l.x, H(l.x, l.z) + 1.7, l.z, 0.9 * l.k))].slice(0, 4);
  U.uFires.value.forEach((v, i) => (oldFlames[i] ? v.copy(oldFlames[i]) : v.set(0, 0, 0, 0)));

  // ── materials (ground and stone in a full and a small version, so that a change of tier needs no new shaders)
  const mats = {};
  for (const low of [false, true]) mats[low ? 'low' : 'full'] = { ground: own(groundMaterial(low)), rock: own(rockMaterial({ low, instanced: false })), solid: own(solidMaterial({ low, glow: true, ash: true })), solidI: own(solidMaterial({ low, instanced: true, ash: true })) };
  mats.fine = { ...mats.full, ground: own(groundMaterial(false, true)) };
  const has = (key, name = tier) => FEATURES[name]?.[key];
  const M = () => mats[['low', 'full', 'fine'][has('rockDetail') ?? 1]];
  const crown = own(leafMaterial('tree', 0.30)), bush = own(leafMaterial('bush', 0.35)), blade = own(leafMaterial('grass', 0.28)), far = own(forestMaterial()), hayMat = own(leafMaterial('bush', 0.22, true));
  const shadeLeaf = own(shadowMaterial(true)), shadeWood = own(shadowMaterial(false)), dome = own(skyMaterial());

  // ── houses and things of the chapter: they tell where lamps shine and people walk, before the ground is painted
  const statics = [], fixed = (mesh) => { group.add(mesh); statics.push(mesh); own(mesh.geometry); return mesh; };
  const rnd = makeRandom(5), zones = new Map();
  const zone = (z) => { const k = Math.floor(z / 45); if (!zones.has(k)) zones.set(k, new Merge()); return zones.get(k); };
  const ctx = { level, def, three, renderer, parts: () => parts, place, H, M, zone, own, group, U, tiles, lamps, dirt, blockers: footprints, tier: () => tier }, works = [];
  for (const [make, what] of [[houseWork?.createVillage, 'houses'], [thingWork?.createObjects, 'things'], [thingWork2?.createThings2, 'things2']]) if (make) try { const w = await make(ctx); if (w) works.push(w); } catch (err) { console.error(`[world] ${what} failed`, err); }
  const flames = works.flatMap((w) => w.flames ?? []), maps = {}, trees = wood ? wood.plantWood(level, footprints, land) : plantTrees(level, footprints, land), found = wood?.things(level);
  Object.assign(maps, paintMaps(level, { lamps, houses: footprints, trees, dirt, land, glows: wood?.glowsOf(found) }));
  own(maps.mask); own(maps.lit); U.tMap.value = maps.mask; U.tLit.value = maps.lit;

  // ── ground: the level's own chunks under a new material
  const chunks = [], sunk = wood ? clearFeet(level, H) : null;
  for (const c of T.group.children) {
    if (c.name !== 'terrainChunk') continue;
    let shape = c.geometry; const P0 = shape.attributes.position;
    if (land.spans.length || sunk?.has(c)) {                                         // the brook runs through under the bridge
      const P1 = P0.array.slice(); let cut = false;
      if (sunk?.has(c)) { for (const [i, y] of sunk.get(c)) P1[i * 3 + 1] = y; cut = true; }
      for (let i = 0; i < P1.length; i += 3) { const k = land.dug(P1[i], P1[i + 2]); if (k > 0) { P1[i + 1] -= k; cut = true; } }
      if (cut) { shape = own(new THREE.BufferGeometry()); for (const k in c.geometry.attributes) shape.setAttribute(k, c.geometry.attributes[k]); shape.setAttribute('position', new THREE.BufferAttribute(P1, 3)); shape.setIndex(c.geometry.index); shape.boundingSphere = c.geometry.boundingSphere; shape.boundingBox = c.geometry.boundingBox; }
    }
    const mesh = new THREE.Mesh(shape, M().ground);
    mesh.name = 'real:ground'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = 2;      // after what stands on it: less is painted twice
    group.add(mesh); chunks.push(mesh);
  }

  // ── fixed things
  const homes = (homely ? houses : []).map((o) => ({ o, near: fixed(new Merge().add(parts[`house${o.v}`].solid, place(o.x, o.y, o.z, o.yaw)).build(M().solid, 'house')), far: fixed(new Merge().add(parts[`house${o.v}_far`].solid, place(o.x, o.y, o.z, o.yaw)).build(M().solid, 'houseFar')) }));
  const stand = (part, p, opt) => zone(p.at[1]).add(parts[part].solid, place(p.at[0], H(...p.at) + (opt?.y ?? 0), p.at[1], p.rot ?? 0), opt);
  if (homely) for (const p of of('well')) stand('well', p);
  if (yardly) for (const p of of('signpost')) stand('signpost', p);
  if (yardly) for (const p of of('campfire')) stand('campfire', p, { warp: (q) => { q.y += H(q.x, q.z) - H(...p.at) - 0.015; } });
  const low = (p) => { let y = 0; for (const a of [0, 1.57, 3.14, 4.71]) y = Math.min(y, H(p.at[0] + Math.cos(a) * 0.6, p.at[1] + Math.sin(a) * 0.6) - H(...p.at)); return { y }; };      // the lower side touches
  if (yardly) for (const p of of('barrel')) stand(`barrel${p.variant ? 1 : 0}`, p, low(p));
  if (yardly) for (const p of of('crate')) stand(`crate${p.variant ? 1 : 0}`, p, low(p));
  if (yardly) for (const p of of('fence')) {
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
  if (homely) for (const p of of('wall')) {
    for (const [a, b] of [[p.from, p.to], [p.to, p.from]]) {                                    // tumbled ends
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ax = (a[0] - b[0]) / l, az = (a[1] - b[1]) / l;
      for (const [o, side, y, s] of [[0.10, 0.02, -0.02, 0.74], [0.42, 0.22, -0.10, 0.5], [0.45, -0.2, -0.08, 0.42], [0.0, 0.0, 0.40, 0.64], [-0.12, 0.0, 0.78, 0.5], [0.85, 0.1, -0.1, 0.3], [1.1, -0.35, -0.08, 0.22]]) { const x = a[0] + ax * o - az * side, z = a[1] + az * o + ax * side; zone(z).add(parts[`rock${Math.floor(rnd() * 4)}_1`].solid, place(x, H(x, z) + y, z, rnd() * 6.28, s)); }
    }
    const [x1, z1] = p.from, [x2, z2] = p.to, len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 2.4)), yaw = Math.atan2(x2 - x1, z2 - z1), k = len / n / 2.4, ux = (x2 - x1) / len, uz = (z2 - z1) / len;
    for (let i = 0; i < n; i++) zone(z1).add(parts[`wall${i % 3}`].solid, place(x1 + ux * len * i / n, 0, z1 + uz * len * i / n, yaw, [1, 1, k]), { warp: (q, ly, lz) => { const s = len * i / n + lz * k; q.y += H(x1 + ux * s, z1 + uz * s); } });
  }
  const clear = clearance(level), rocks = [], crag = planRock(level, parts, clear, chapter ? { seed: 77, rocky: (x, z, run) => noise(run / 34, 3.3, 77) > (wood ? wood.rocky(x, z) : z > 420 ? 0.30 : 0.38) && land.toWater(x, z) > 5, blocked: (x, z) => land.open(x, z) > 0.2 || footprints.some((o) => Math.hypot(x - o.x, z - o.z) < o.w * 0.6 + 4) } : undefined), stony = planBoulders(level, parts, place);
  if (wood) crag.cliffs.push(...wood.ravine(level, parts));
  const pieces = [...crag.cliffs.map(({ part, item: c }) => ({ part, matrix: place(c.x, c.y, c.z, Math.atan2(c.q, c.c), c.s), x: c.x, y: c.y + c.h / 2, z: c.z, r: c.r, h: Math.hypot(c.r, c.h / 2) + 1, tint: c.t })),
    ...stony.boulders.map((b) => ({ part: `bould${b.k}`, matrix: b.matrix, x: b.x, y: H(b.x, b.z) + 1, z: b.z, r: b.r, h: b.r + 1.5, tint: 1, small: true }))];
  const quarry = new Quarry(pieces, parts, ['1', '2'], M().rock, 'cliffs', M().rock); group.add(quarry.mesh, quarry.shade); own(quarry);
  rocks.push(...crag.scree, ...stony.small);
  // steep ground that no scanned piece covers is broken up into beds and ledges itself (near ones only, see arrange)
  const slopes = breakSlopes(chunks.map((c) => ({ geometry: c.geometry })), level, (x, z) => { let k = wood ? wood.soft(x, z) : 0; for (const { item: c } of crag.cliffs) k = Math.max(k, smooth(c.r * 0.95, c.r * 0.55, Math.hypot(c.x - x, c.z - z))); return k; });
  chunks.forEach((c, i) => { const s = c.geometry.boundingSphere; c.userData.shapes = [c.geometry, slopes[i] ? own(slopes[i]) : null]; c.userData.at = { x: s.center.x, z: s.center.z, r: s.radius }; });
  const near = [];                                                  // stones in and beside running water
  if (chapter) for (const s of land.streams) for (let q = 1; q < s.line.length; q++) {
    const [ax, az] = s.line[q - 1], [bx, bz] = s.line[q], l = Math.hypot(bx - ax, bz - az);
    for (let k = 0; k < l * 2.6; k++) { const t = rnd(), side = (rnd() - 0.5) * s.w * 2.7, x = ax + (bx - ax) * t - (bz - az) / l * side, z = az + (bz - az) * t + (bx - ax) / l * side, sz2 = 0.10 + 0.52 * rnd() ** 2.6; if (clear(x, z) < 0.4) continue; const o = item(x, H(x, z) - sz2 * 0.30, z, rnd() * 6.28, sz2, 0.62 + rnd() * 0.3, { k: Math.floor(rnd() * 4), big: sz2 > 0.4 }); rocks.push(o); near.push(o); }
  }
  if (chapter) for (const p of land.pools) for (let k = 0; k < p.r * 5; k++) { const a = rnd() * 6.283, d = p.r - 0.4 + rnd() * 3.4, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, s = 0.10 + 0.6 * rnd() ** 3; if (clear(x, z) < 0.5 || T.pathDistance(x, z) < 2.6 || T.normalAt(x, z, _p).y < 0.8) continue; const o = item(x, H(x, z) - s * 0.25, z, rnd() * 6.28, s, 0.66 + rnd() * 0.3, { k: Math.floor(rnd() * 4), big: s > 0.4 }); rocks.push(o); if (land.waterAt(x, z) > -90) near.push(o); }
  const water = createWater({ land, level, stones: near, step: touch ? 0.6 : 0.5 });
  if (water) { group.add(water.mesh); own(water); }
  for (let i = 0; i < (chapter ? 900 : 200); i++) {
    const x = 4 + rnd() * (sx - 8), z = 4 + rnd() * (sz - 8), e = T.edgeAt(x, z), big = e > 1.6, s = big ? 0.5 + rnd() * 1.5 : 0.16 + rnd() * 0.22;
    if (e > 30 || T.normalAt(x, z, _p).y < 0.78 || clear(x, z) < 0.5 || (!big && (noise(x / 9, z / 9, 83) < 0.42 - 0.3 * land.heather(x, z) || T.pathDistance(x, z) < 1.4)) || footprints.some((o) => Math.hypot(x - o.x, z - o.z) < 6) || land.paving(x, z) > 0.2 || land.stubble(x, z) > 0.4) continue;
    rocks.push(item(x, H(x, z) - s * 0.12, z, rnd() * 6.28, s, 0.8 + rnd() * 0.35, { k: Math.floor(rnd() * 4), big }));
  }
  let logs = 0;
  for (let i = 0; i < 5000 && logs < (chapter ? 34 : 11); i++) {
    const x = 10 + rnd() * (sx - 20), z = 24 + rnd() * (sz - 40), e = T.edgeAt(x, z);
    if (e < 0.9 || e > 3.6 || T.normalAt(x, z, _p).y < 0.90 || clear(x, z) < 1.4) continue;
    const trunk = logs % 4 === 1;
    zone(z).add(parts[trunk ? 'trunk' : 'stump'].solid, place(x, H(x, z) - (trunk ? 0.05 : 0.08), z, rnd() * 6.28, trunk ? 1 : 0.9 + rnd() * 0.5)); logs++;
  }
  const yards = [...zones].map(([k, m]) => ({ from: k * 45, mesh: fixed(m.build(M().solid, `yard${k}`)) })), throws = yards.map((y) => y.mesh.castShadow);

  // ── crowds
  const tileShift = (names) => names.map((n) => { const a = tiles[names[0]], b = tiles[n]; return [b[0] - a[0], b[1] - a[1]]; });
  const cover = plantCover(level, maps, clear, footprints, land, tileShift(GRASS));
  const crowds = [], crowd = (part, mat, cap, name) => { const c = new Crowd(own(baseGeometry(part)), mat, cap, name); crowds.push(c); group.add(c.mesh); return c; };
  const bk = (k) => (k === 'birch' || k === 'pine' ? tiles.barks2 : tiles.barks), barkAt = (k) => [bk(k)[0] + tiles.barks[2] * (k.startsWith('fir') || k === 'pine' ? 0.75 : 0.25), bk(k)[1] + tiles.barks[3] * 0.5, 1, 1, 1, tiles.barks[2] * 0.44, tiles.barks[3] * 0.92], middle = Object.fromEntries(kindList.map((k) => [k, own(baseGeometry(together(parts[`${k}_1`].leaf, parts[`${k}_1`].solid, barkAt(k))))]));
  const crowdOf = (geometry, mat, cap, name, more) => { const c = new Crowd(geometry, mat, cap, name, more); crowds.push(c); group.add(c.mesh); return c; };
  const kinds = kindList.map((k) => ({
    fine: null, cast: [],
    leaf: crowd(parts[`${k}_0`].leaf, crown, 40, `${k}:leaf`), wood: crowd(parts[`${k}_0`].solid, M().solidI, 40, `${k}:wood`),
    mid: crowdOf(middle[k], crown, 160, `${k}:mid`), shade: crowdOf(middle[k], crown, 90, `${k}:shade`).shadowOnly(shadeLeaf),
  }));
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); own(quad);
  const picture = new Crowd(quad, far, chapter ? 5200 : 1600, 'forest'); crowds.push(picture); group.add(picture.mesh);
  const stones = [0, 1, 2, 3].map((k) => [0, 1].map((l) => crowd(parts[`rock${k}_${l}`].solid, M().solidI, 90, `rock${k}_${l}`)));
  // one shape, many pictures: every kind of small plant is one draw call
  const ROSE = ['weed0', 'weed1', 'dand0', 'dand1'], tileOf = tileShift(GRASS), roseOf = tileShift(ROSE), leafOf = tileShift(['litter0', 'litter1', 'lily']), reedOf = tileShift(['reed0', 'reed1']);
  const grass = crowdOf(own(baseGeometry(parts.grass0.leaf)), blade, 17000, 'grass', true), meadow = crowd(parts.grassFar.leaf, blade, 6000, 'grassFar');
  const plants = { fern: crowd(parts.fern.leaf, bush, wood ? 1100 : 420, 'fern'), bushA: crowd(parts.bushA.leaf, bush, 420, 'bushA'), bushB: crowd(parts.bushB.leaf, bush, 420, 'bushB') };
  const roses = crowdOf(own(baseGeometry(parts.weed0.leaf)), bush, 900, 'rosettes', true), litter = crowdOf(own(baseGeometry(parts.litter0.leaf)), bush, 1400, 'litter', true);
  const reeds = crowdOf(own(baseGeometry(parts.reed.leaf)), bush, 700, 'reeds', true), reedsFar = crowdOf(own(baseGeometry(parts.reed_far.leaf)), bush, 900, 'reedsFar', true), hay = crowdOf(own(baseGeometry(hayPart(parts.swathe.leaf))), hayMat, 700, 'hay', true);
  const ivies = [];
  for (const v of [0, 1]) { const list = homely ? houses.filter((o) => o.v === v) : []; if (list.length) ivies.push([crowd(parts[`ivy${v}`].leaf, bush, 4, `ivy${v}`), list]); }
  const deep = wood?.createForest({ level, group, own, H, parts, crown, solidI: () => M().solidI, shadeLeaf, spot: barkAt('oak'), boulders: stony.boulders, found, water: land.pools[0]?.y ?? 0 }); if (deep) crowds.push(...deep.crowds);
  /** Fine pieces that only the highest tier has; made when its files have arrived. */
  const fine = { ready: false, tufts: [] };
  function addFine(more) {
    roundEnds(more); wood?.growFine(more); if (deep) { deep.loadFine(); for (const c of deep.crowds) if (!crowds.includes(c)) crowds.push(c); }
    kindList.forEach((k, i) => { kinds[i].fine = [crowd(more[`${k}_u`].leaf, crown, 24, `${k}:leafFine`), crowd(more[`${k}_u`].solid, M().solidI, 24, `${k}:woodFine`)]; });
    fine.quarry = new Quarry(pieces, more, ['0'], M().rock, 'cliffsFine'); group.add(fine.quarry.mesh); own(fine.quarry);
    fine.tufts = [0, 1, 2].map((k) => crowd(more[`tuft${k}_u`].leaf, blade, 1400, `tuft${k}`));
    fine.ready = true; moved = true;
  }

  const sky = new THREE.Mesh(own(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))), dome);
  sky.name = 'real:sky'; sky.frustumCulled = false; sky.renderOrder = 1000; sky.matrixAutoUpdate = false;
  group.add(sky);
  // chimneys: see house() in world_models.py
  const life = createLife({ chimneys: wood || works.some((w) => w.chimneys) ? works.flatMap((w) => w.chimneys ?? []) : houses.map((o) => { const ww = o.w + (o.v ? 0.5 : 0), dd = o.d + (o.v ? 0.5 : 0), [x, z] = local(o, ww * 0.24, -dd * 0.18); return { x, z, y: o.y + (o.v ? 5.47 : 3.0) + dd * 0.7 + 1.15 }; }), center: chapter ? { x: 176, z: 200 } : { x: sx / 2, z: sz / 2 }, floor: chapter ? H(176, 236) : H(sx / 2, sz / 2), H,
    flocks: chapter && !wood ? [{ x: 179, z: 47, r: 3.2, n: 6, near: 13, way: 0.9 }, { x: 160, z: 87, r: 4.5, n: 8, near: 15, way: -1.9 }, { x: 105, z: 385, r: 4.0, n: 6, near: 13, way: -2.2 }, { x: 171, z: 530, r: 3.5, n: 5, near: 14, way: 0.3 }] : [] });
  group.add(life.group); own(life); if (wood) { const b = life.group.getObjectByName('real:birds'); if (b) b.visible = false; }          // at night nothing circles
  scene.add(group);

  // ── reflections for characters (the world itself does without)
  const envScene = new THREE.Scene(), envDome = new THREE.Mesh(sky.geometry, dome); envScene.add(envDome); envDome.frustumCulled = false;
  const pmrem = new THREE.PMREMGenerator(three);
  let envRT = null;
  const envBefore = { map: scene.environment, k: scene.environmentIntensity };

  // ── old world on and off
  const hidden = [], hide = (o) => { if (o && (o.isMesh || o.isPoints || o.isSprite || o.isLine) && o.layers.mask !== 1 << HIDE_LAYER) { hidden.push([o, o.layers.mask]); o.layers.set(HIDE_LAYER); } };
  let hideWait = 0;
  function hideOld() {
    for (const c of T.group.children) hide(c);
    if (chapter) {
      // nothing of the old level stays: its things live on as movements and states only; the lights of its fires are not meshes
      level.props.group.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite || o.isLine) { if (o.name === 'sprites' && !thingWork) return; hide(o); } });
      for (const c of level.root?.children ?? []) if (c.name === 'water') c.traverse(hide);
    } else {
      for (const c of level.props.group.children) if (!/^props:/.test(c.name)) c.traverse(hide);
      for (const p of of('campfire')) level.props.group.getObjectByName(`object:${p.id}`)?.traverse(hide);          // its bed of embers; ours glows itself
    }
    const root = scene.getObjectByName('skyDome'); if (root) hide(root);
    const litter = scene.getObjectByName('groundLitter'); if (litter) hide(litter);
  }
  const baseEnv = env ?? def.env ?? {};
  let active = false, moved = true, time = 0, fading = false, growing = false, odd = false;
  const cam = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion() };
  const frustum = new THREE.Frustum(), ball = new THREE.Sphere(), pv = new THREE.Matrix4(), dir = new THREE.Vector3();
  const seen = (x, y, z, r) => { ball.center.set(x, y, z); ball.radius = r; return frustum.intersectsSphere(ball); };

  const field = [], sunAt = Math.hypot(BASE.sunDir[0], BASE.sunDir[2]), sunLine = { x: 0, z: 0, px: -BASE.sunDir[2] / sunAt, pz: BASE.sunDir[0] / sunAt };
  for (const k of kinds) { k.shade.side = new Float32Array(k.shade.cap); k.shade.from = sunLine; }
  // trees stand in cells: those far away are copied as a block, those out of sight are not looked at
  const GROVE = 18, groves = new Map();
  for (const t of trees) { const k = Math.floor(t.x / GROVE) + Math.floor(t.z / GROVE) * 1000; if (!groves.has(k)) groves.set(k, []); groves.get(k).push(t); }
  const woods = [...groves.values()].map((list) => {
    let x = 0, y = 0, z = 0, r = 0, e = 99; for (const t of list) { x += t.x / list.length; y += (t.y + 5) / list.length; z += t.z / list.length; e = Math.min(e, t.e); }
    const A = new Float32Array(list.length * 4), B = new Float32Array(list.length * 4);
    list.forEach((t, i) => { r = Math.max(r, Math.hypot(t.x - x, t.y + 5 - y, t.z - z) + 7 * t.s); A.set([t.x, t.y, t.z, t.s], i * 4); t.a = A.subarray(i * 4, i * 4 + 4); const share = ((Math.atan2(t.q, t.c) / 6.283185 + 1) % 1) * 0.9998; t.b = [pics[t.k][0] + share, pics[t.k].length * (t.c > 0 ? 1 : -1), t.t]; B.set([...t.b, 1], i * 4); });
    return { x, y, z, r, e, list, A, B, whole: false };
  });
  if (wood) for (const c of crowds) if (c.hidden) c.mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);      // copies stand everywhere: reach.js must not take the one shape at the origin for a small thing far away and switch its shadow off
  let toBuild = [], buildWait = 0;
  /** Choose detail and visibility for this view. */
  function arrange(camera, step, jump) {
    fading = false; growing = false;
    const R = wood ? wood.reach(TIERS[tier], camera.position) : TIERS[tier], cx = camera.position.x, cz = camera.position.z;
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    camera.getWorldDirection(dir);
    for (const c of crowds) c.begin();
    const fl = Math.hypot(dir.x, dir.z) || 1, fx = cx + dir.x / fl * (5 + R.shade * 0.45), fz = cz + dir.z / fl * (5 + R.shade * 0.45);
    if (wood) { const s = U.uSunDir.value, l = Math.hypot(s.x, s.z) || 1; sunLine.px = -s.z / l; sunLine.pz = s.x / l; }          // the moon wanders
    sunLine.x = cx; sunLine.z = cz; for (const k of kinds) k.cast.length = 0;
    for (const w of woods) {
      const wd = Math.hypot(w.x - cx, w.z - cz);
      const casts = w.e < 13 && Math.hypot(w.x - fx, w.z - fz) < R.shade + w.r, shown = wd - w.r < R.far && seen(w.x, w.y, w.z, w.r);
      if (!casts && !shown) { w.whole = false; continue; }
      if (!casts && wd - w.r > R.mid + 2 && !w.busy) { picture.block(w.A, w.B, null, w.list.length); w.whole = true; w.seen = time; continue; }
      const was = w.whole && time - w.seen < 0.4; w.whole = false; w.busy = false;
      for (const t of w.list) {
        const dx = t.x - cx, dz = t.z - cz, d = Math.hypot(dx, dz), k = kinds[t.k];
        if (casts && t.e < 13 && Math.hypot(t.x - fx, t.z - fz) < R.shade * (t.e > 5 ? 0.75 : 1)) { t.side = Math.abs(dx * sunLine.px + dz * sunLine.pz); k.cast.push(t); }
        if (!shown || d > R.far || !seen(t.x, t.y + 5.5 * t.s, t.z, 7.4 * t.s)) continue;
        if (was) { t.lod = 2; t.f = 1; t.seen = time; }
        // the level changes with a little slack and fades over a third of a second, never with the distance: a view at rest is clean
        const slack = t.lod === undefined ? 0 : 1.2, up = t.e > 9 ? 0.5 : 1;      // trees up on the slopes are half hidden
        const want = d < R.near * up + (t.lod === 0 ? slack : -slack) ? 0 : d < R.mid * (0.3 + 0.7 * up) + (t.lod === 2 ? -slack : slack) ? 1 : 2;
        if (t.lod === undefined || jump || time - t.seen > 0.4) { t.lod = want; t.f = 1; } else if (want !== t.lod && t.f >= 1) { t.old = t.lod; t.lod = want; t.f = 0; }
        t.seen = time;
        if (t.f < 1) { t.f = Math.min(1, t.f + step * 3); fading = true; w.busy = true; }
        for (let pass = 0; pass < (t.f < 1 ? 2 : 1); pass++) {
          const l = pass ? t.old : t.lod, f = t.f >= 1 ? 1 : pass ? -Math.max(t.f, 0.001) : t.f;
          if (l < 2) {
            if (l === 0 && k.fine && d < R.fine && t.f >= 1) { k.fine[0].push(t, f); k.fine[1].push(t, f); } else if (l === 0) { k.leaf.push(t, f); k.wood.push(t, f); } else k.mid.push(t, f);
            continue;
          }
          const i = picture;
          if (i.n < i.cap) { const o = i.n * 4, B = i.b.array; i.a.array.set(t.a, o); B[o] = t.b[0]; B[o + 1] = t.b[1]; B[o + 2] = t.b[2]; B[o + 3] = f; i.n++; }
        }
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
    for (const c of chunks) { const { shapes, at } = c.userData; if (shapes[1]) c.geometry = shapes[tier !== 'low' && Math.hypot(at.x - cx, at.z - cz) - at.r * 0.75 < R.far * 0.42 ? 1 : 0]; }
    for (const r of rocks) { const d = Math.hypot(r.x - cx, r.z - cz); if (d < (r.big ? R.mid * 2 : R.cover * 0.6) && seen(r.x, r.y, r.z, r.s * 1.3)) stones[r.k][d < (has('rockDetail') > 1 ? 9 : 5) + r.s * 7 ? 0 : 1].push(r, 1); }
    U.uGrassFar.value = R.grass;
    const blades2 = fine.ready ? R.blades * R.blades : 0, spread = 24, most = Math.max(R.grass, R.cover * 1.25, R.litter) + 6, span = Math.ceil(most / CELL), ci = Math.floor(cx / CELL), cj = Math.floor(cz / CELL);
    field.length = 0; cover.turn();
    for (let j = -span; j <= span; j++) for (let i = -span; i <= span; i++) {
      const x = (ci + i + 0.5) * CELL, z = (cj + j + 0.5) * CELL, d = Math.hypot(x - cx, z - cz);
      if (d > most || x < 0 || z < 0 || x > sx || z > sz || !seen(x, H(x, z), z, 9)) continue;
      field.push({ i: ci + i, j: cj + j, d });
    }
    field.sort((a, b) => a.d - b.d);                                    // from front to back: hidden blades cost little
    const until = performance.now() + (jump ? world.patience : 1.6); let late = false;
    for (const o of field) {
      const c = cover.at(o.i, o.j, !late, until);
      if (performance.now() > until) late = true;
      if (c === undefined) { late = true; continue; }
      if (!c) continue;
      const dmin = Math.max(0, o.d - 6.4), dmax = o.d + 6.4;
      if (dmin < R.grass) {
        // sorted by reach: the first n stand at this distance, the rest is thinned out
        const cutAt = (g) => { if (R.thin >= 1 && dmin < 1) return g.n; let a = 0, b = g.n; while (a < b) { const m = (a + b) >> 1; if (R.grass * g.W[m] + 1 > dmin && g.B[m * 4 + 3] <= R.thin) a = m + 1; else b = m; } return a; };
        const n = cutAt(c.grass), f = cutAt(c.far);
        grass.block(c.grass.A, c.grass.B, c.grass.U, n);
        if (dmin > spread) meadow.block(c.far.A, c.far.B, null, f);
        else if (dmax < spread) grass.block(c.far.A, c.far.B, c.far.U, f);
        else for (let k = 0; k < f; k++) { const q = k * 4, A = c.far.A, near = (A[q] - cx) ** 2 + (A[q + 2] - cz) ** 2 < spread * spread; (near ? grass : meadow).one(A, c.far.B, near ? c.far.U : null, k); }
        if (dmin * dmin < blades2) for (const g of [c.grass, c.far]) for (let k = 0; k < g.n; k++) {
          const q = k * 4, v = g.V[k];
          if (v < 5 && g.B[q + 3] < 0.72 && (g.A[q] - cx) ** 2 + (g.A[q + 2] - cz) ** 2 < blades2) fine.tufts[v === 2 ? 2 : v === 1 ? 1 : 0].one(g.A, g.B, null, k);
        }
      }
      if (dmin < R.litter * 2.4) for (const l of c.litter) { const d = Math.hypot(l.x - cx, l.z - cz), reach = l.k === 2 ? R.litter * 2.4 : R.litter; if (d < reach) litter.push(l, clampF((reach - d) / 3) || 0.01, leafOf[l.k]); }
      if (dmin < R.cover * 1.2) for (const h of c.swathes) { const d = Math.hypot(h.x - cx, h.z - cz), reach = R.cover * 1.2; if (d < reach) hay.push(h, clampF((reach - d) / 5) || 0.01, h.tilt); }
      for (const p of c.plants) {
        const d = Math.hypot(p.x - cx, p.z - cz), rose = ROSE.indexOf(p.kind), reed = p.kind === 'reed0' ? 0 : p.kind === 'reed1' ? 1 : -1, reach = reed >= 0 ? most : rose < 0 ? R.cover * 1.25 : R.cover * 0.55;
        if (d < reach) { const f = clampF((reach - d) / 3) || 0.01; if (reed >= 0) (d < R.near * 1.5 ? reeds : reedsFar).push(p, f, reedOf[reed]); else if (rose < 0) plants[p.kind].push(p, f); else roses.push(p, f, roseOf[rose]); }
      }
    }
    if (late) growing = true;
    for (const [c, list] of ivies) for (const o of list) if (Math.hypot(o.x - cx, o.z - cz) < R.mid * 1.5) c.push(o, 1);
    deep?.arrange(camera, R, seen, fine.ready && tier === 'ultra');
    for (const c of crowds) c.end();
    for (const h of homes) { const near = Math.hypot(h.o.x - cx, h.o.z - cz) < R.house; h.near.visible = near; h.far.visible = !near; }
    yards.forEach((y, i) => { y.mesh.castShadow = throws[i] && (tier !== 'low' || cz > y.from - 14 && cz < y.from + 59); });          // the weakest phones: fences far away throw none
  }
  const clampF = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  const offBefore = beforeTier((name) => (has('fineTextures', name) ? world.loadFine() : null));
  const offRestored = G.events?.on('graphics:restored', () => { for (const t of Object.values(tex)) t.refill?.(); moved = true; if (active) { reflect(true); scene.environment = envRT.texture; } });

  // ── the light along the way
  const lookOf = (mood) => ({ ...BASE, ...MOOD.dusk, ...mood }), walked = wood?.wayOf(level);
  const beacon = chapter ? (def.props ?? []).find((p) => p.type === 'beacon')?.id : null;
  const WAY = wood?.WAY2 ?? WAYS.ch01, names = wood?.NAMES2 ?? NAMES.ch01;
  function hereNow(at) {
    if (!chapter) return BASE;
    if (beacon && level.objects?.[beacon]?.state?.lit) return lookOf(MOODS.final);
    const p = at ? at : G.cam?.mode === 'cinematic' || !G.player?.pos ? G.camera?.position : G.player.pos, z = walked ? walked(p?.x ?? 0, p?.z ?? 0) : p?.z ?? 0;
    let i = 0; while (i < WAY.length - 1 && z > WAY[i + 1][0]) i++;
    const [za, a] = WAY[i], [zb, b] = WAY[Math.min(i + 1, WAY.length - 1)];
    return lookOf(between(MOOD[a], MOOD[b], zb > za ? smooth(za, zb, z) : 1, BASE, MOOD.dusk));
  }
  const LISTS = ['sky', 'skyTop', 'skyLow'], SINGLE = ['stars', 'ash', 'mist', 'skyHaze'], now = structuredClone(MOOD.dusk), from = structuredClone(now), to = structuredClone(now);
  let moodAt = 1, moodFor = 0, envAt = 1;
  function showMood() {
    U.uSkyMix.value.set(...now.sky, now.stars); U.uSkyDeep.value[0].set(...now.skyTop, 0); U.uSkyDeep.value[1].set(...now.skyLow, now.skyHaze); U.uAsh.value = now.ash; if (wood) { U.uMist.value.z = 9; U.uMist.value.w = 62; } else U.uMist.value.set(chapter ? 0.6 : 1.5, 0.30, chapter ? 26 : 22, chapter ? 120 : 95); mistK = now.mist;
    for (const w of works) w.setAsh?.(wood ? 0 : now.ash);
  }
  let mistK = 1;
  // Six views of the sky and their blur in one picture of the game: half the size is a quarter of that work and nobody sees it on cloth and skin; and a sky
  // that looks (nearly) as before is not asked again.
  let mirrored = null, hold = 0;                              // hold: pictures the reflections wait after a cut, which has enough to do with new shadows
  function reflect(always = false) {
    const look = [...LISTS, ...SINGLE].flatMap((k) => [now[k]].flat()).filter(Number.isFinite), change = mirrored ? Math.max(...look.map((x, i) => Math.abs(x - mirrored[i]) / (Math.abs(x) + Math.abs(mirrored[i]) + 0.05))) : 1;
    if (!always && envRT && change < 0.05) return;
    mirrored = look; world.stats.mirrors = (world.stats.mirrors ?? 0) + 1;
    const old = envRT; envRT = pmrem.fromScene(envScene, 0.03, 0.1, 10, { size: 128 }); old?.dispose(); if (active) scene.environment = envRT.texture;
  }
  /** Fade light, haze, grading, sky, stars and ash. @param mood name (MOODS, title, start) or values; what is missing comes from the place. */
  function setMood(mood, seconds = 0) {
    const v = typeof mood === 'string' ? lookOf(MOOD[mood] ?? MOOD[names[mood]] ?? {}) : { ...(chapter ? hereNow() : lookOf({})), ...mood };
    const { weather, weatherIntensity, ...light } = { ...baseEnv, ...BASE, ...v };
    if (active) renderer.applyEnv(light, seconds);
    for (const k of SINGLE) { from[k] = now[k]; to[k] = v[k] ?? now[k]; }
    for (const k of LISTS) { from[k] = [...now[k]]; to[k] = [...(v[k] ?? now[k])]; }
    moodAt = seconds > 0 ? 0 : 1; moodFor = seconds; envAt = 0;
    if (!(seconds > 0)) { hold = 2; Object.assign(now, structuredClone(to)); showMood(); }
  }
  function fadeMood(dt) {
    if (moodAt < 1) {
      moodAt = Math.min(1, moodAt + dt / moodFor);
      const t = smooth(0, 1, moodAt);
      for (const k of SINGLE) now[k] = mix(from[k], to[k], t);
      for (const k of LISTS) now[k] = from[k].map((x, i) => mix(x, to[k][i], t));
      showMood();
    }
    if (hold > 0 && envRT) { hold--; return; }
    if (envAt < 1 && (moodAt >= 1 || (moodAt > 0.5 && envAt < 0.5))) { envAt = moodAt >= 1 ? 1 : 0.5; if (moodFor > 0 || envRT) reflect(); }       // reflections follow twice per change
  }
  /** The four flames that matter most here show in water and haze. */
  let fireWait = 0;
  function chooseFires(p) {
    const best = [];
    for (const f of flames) { if (f.lit && !f.lit()) continue; const d = Math.hypot(f.x - p.x, f.z - p.z); if (d < 70) best.push([(f.strength ?? 1) / (6 + d), f]); }
    best.sort((a, b) => b[0] - a[0]);
    U.uFires.value.forEach((v, i) => { const f = best[i]?.[1]; if (f) v.set(f.x, f.y, f.z, 1.5 * (f.strength ?? 1)); else if (oldFlames[i]) v.copy(oldFlames[i]); else v.w = 0; });
  }

  const noFine = (err) => console.warn(`[pilot] no fine world: ${err?.message ?? err}`);
  const world = {
    group, flames, /** Values of the light for the place where the player (in a film: the camera) is now. */ get env() { return hereNow(); }, /** Milliseconds one picture may take to sow plants after a cut; the rest follows in the next pictures. */ patience: 16, envAt: hereNow, moods: MOOD, land, deep,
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
      for (const a of G.actors ?? []) if (nf < 8 && a.group?.visible && a.pos.distanceToSquared(camera.position) < 900) feet[nf++].set(a.pos.x, a.pos.y, a.pos.z, a === G.player || a === G.halfling ? 1.1 : 1.6);
      while (nf < 8) feet[nf++].w = 0;
      const s = scene.getObjectByName('sun') , fog = scene.fog, litter = scene.getObjectByName('groundLitter');
      if (litter && litter.layers.mask === 1) hide(litter);
      if (s) dome.uniforms.uSunCol.value.copy(s.color).multiplyScalar(s.intensity / Math.PI);
      if (fog) dome.uniforms.uFog.value.copy(fog.color);
      if (G.sky?.sunDirection) { dome.uniforms.uSun.value.copy(G.sky.sunDirection); U.uSunDir.value.copy(G.sky.sunDirection); }          // it sets while the great fire catches
      life.update(fog, dt, G.player?.pos, camera.position); water?.update(fog); fadeMood(dt);
      if (s) U.uSunNear.value.copy(s.color).multiplyScalar(s.intensity / Math.PI);
      if (fog) { fog.density && (U.uMist.value.y = 0.30 / Math.max(0.4, mistK)); }
      if (deep) { const at = G.cam?.mode === 'cinematic' || !G.player?.pos ? camera.position : G.player.pos, y = H(at.x, at.z) - 0.4, m = U.uMist.value; m.x = Math.abs(y - m.x) > 6 ? y : m.x + (y - m.x) * Math.min(1, dt * 0.7); deep.update(dt, camera, fog, now.mist); }          // the mist lies on the ground of the place, not at one height of the map
      if ((fireWait -= dt) < 0) { fireWait = 0.4; chooseFires(camera.position); }
      if (chapter && (hideWait -= dt) < 0) { hideWait = 1; hideOld(); }
      for (const w of works) w.update?.(dt, camera, seen);
      if (!growing && (odd = !odd)) cover.ahead(camera.position.z);          // while nothing else is to do, the plants of the country further on are sown
      if (moved || fading || growing || camera.position.distanceToSquared(cam.p) > 0.01 || Math.abs(camera.quaternion.dot(cam.q)) < 0.99999) {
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
        setMood({}, 0);
        const d = new THREE.Vector3(...BASE.sunDir).normalize();
        dome.uniforms.uSun.value.copy(d); U.uSunDir.value.copy(d); U.uSkyTurn.value = SUN_U - (wood ? wood.DAWN : Math.atan2(d.x, d.z)) / (2 * Math.PI);
        if (scene.fog) dome.uniforms.uFog.value.copy(scene.fog.color);
        dome.uniforms.uSunCol.value.set(BASE.sunColor).multiplyScalar(BASE.sunIntensity * 0.6);
        reflect(true); envAt = 1; scene.environmentIntensity = 0.55;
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
      for (const m of [crown, bush, blade, hayMat]) m.alphaToCoverage = U.uSoft.value > 0;
      if (name === tier) return;
      tier = name; moved = true; water?.setFine(has('rockDetail') > 1); for (const w of works) w.setTier?.(name);
      for (const c of chunks) c.material = M().ground;
      for (const s of statics) s.material = M().solid;
      for (const k of kinds) for (const c of [k.wood, k.fine?.[1]]) if (c) c.mesh.material = M().solidI;
      for (const s of stones) for (const c of s) c.mesh.material = M().solidI; deep?.setSolid(M().solidI);
      quarry.mesh.material = M().rock; if (fine.quarry) fine.quarry.mesh.material = M().rock;
    },
    /** Files that only the highest tier needs: finer rock pictures, near trees, cliffs and blades of grass. The look works without them. */
    loadFine() {
      return (world.fineJob ??= loadUltra(ROOMY).then(({ parts: more, rock }) => {
        addFine(more);
        if (rock) { U.tRock.value = rock; own(rock); tex.rock.dispose(); tex.rock = rock; }
      }).catch((err) => { world.fineJob = null; throw err; }));
    },
    setMood,
    dispose() { world.setActive(false); for (const w of works) w.dispose?.(); offRestored?.(); offBefore(); envRT?.dispose(); group.removeFromParent(); for (const c of crowds) c.dispose(); for (const o of bin) o.dispose?.(); pmrem.dispose(); },
  };
  world.setQuality(tier); water?.setFine(has('rockDetail') > 1);
  if (has('fineTextures')) await world.loadFine().catch(noFine);
  world.setActive(true);
  world.info = { trees: trees.length, cliffs: crag.cliffs.length, rocks: rocks.length, water: water?.tris ?? 0, cells: () => cover.made };
  return world;
}
