// Things of chapter 5 "Tiefenhall": pit frames, rails and ore carts, the coal wagon, furnaces and crucibles, the rune door and its three
// shrines, the lamps of the shift (hundreds, in two crowds), forges, pillars, walls, the Große Esse; stone and crystal that grew there.
//   await loadThings5();  const t = await createThings5(ctx);      same contract as createObjects of worldObjects.js, whose fires (ctx.kit) burn here, too
// Every thing mirrors the state of its game object; places, logic, sound and colliders of the old one stay. Models: tools/world_things5.py.
// Besides `flames` (they join the game's few real lights) the things name `glows`: light without a light, see worldMine.js.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { lineEnds } from '../../src/world/props/lines.js';
import { propsOf } from './rewind.js';
import { loadModels } from './worldAssets.js';
import { createGreatFire, loadBlaze } from './worldBlaze.js';
import { bonePile, mushroomMaterial, mushroomPart } from './worldForest.js';
import { hearths } from './effects.js';
import { patch, pick, SHINE, solidMaterial, U } from './worldMaterials.js';
import { arcades, HIGH, piersOf, ribOf } from './worldHalls.js';
import { CHANNELS, EMBER, EMBER_LIGHT, mine, rockWork } from './worldMine.js';
import { Carving, frontOf, Mover, thingMaterial, withFx } from './worldObjects.js';
import { baseGeometry, clamp01, Crowd, item, makeRandom, Merge, noise, smooth } from './worldScatter.js';
import { FEATURES, pilotTier } from './tier.js';

let pack = null;
/** Tent, cage and broken pillar are those of the forest. */
export const loadThings5 = async () => { const [own, wood] = await Promise.all([loadModels('things5.glb'), loadModels('things2.glb'), loadBlaze().catch(() => null)]); pack = { ...own.parts, tent: wood.parts.tent, cage: wood.parts.cage, broken: wood.parts.pillar0 }; };

const TAU = Math.PI * 2, SNAP = 60, V = (x, y, z) => new THREE.Vector3(x, y, z), _m = new THREE.Matrix4(), _n = new THREE.Matrix4();
const hash = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const BLUE = [0.42, 0.62, 1.0], VIOLET = [0.50, 0.46, 1.0], TEAL = [0.24, 1.0, 0.86], AMBER = [1.0, 0.50, 0.17], GLUT = [1.0, 0.34, 0.08];

// ───────────────────────────── what grew ─────────────────────────────

/** Clusters of six-sided crystals, or spikes of ice: { pos, nor, t (height in the crystal, seed, 0, 0) }. Flat faces. */
function crystalPart(seed, n, ice = false) {
  const rnd = makeRandom(seed), pos = [], nor = [], t = [], index = [], a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0);
  const tri = (p, q, r, tp, tq, tr, s) => { const o = pos.length / 3; b.subVectors(q, p); c.subVectors(r, p); a.crossVectors(b, c).normalize(); for (const [v, k] of [[p, tp], [q, tq], [r, tr]]) { pos.push(v.x, v.y, v.z); nor.push(a.x, a.y, a.z); t.push(k * 255, s * 255, 0, 0); } index.push(o, o + 1, o + 2); };
  for (let k = 0; k < n; k++) {
    const an = k * 2.4 + rnd(), d = k ? 0.10 + 0.42 * Math.sqrt(k / n) : 0, h = (k ? 0.35 + 0.55 * rnd() : 1.25) * (ice ? 1.25 : 1), r = (ice ? 0.10 : 0.075) + 0.075 * h * (0.7 + 0.6 * rnd()), lean = (ice ? 0.10 : 0.55) * d / 0.5 + 0.1 * rnd(), s = rnd(), sides = ice ? 7 : 6;
    const up = V(Math.cos(an) * lean, 1, Math.sin(an) * lean).normalize(), x = V(-up.y, up.x, 0).normalize(), z = V().crossVectors(x, up), foot = V(Math.cos(an) * d, -0.14, Math.sin(an) * d);
    const ring = (y, q, w = 0) => Array.from({ length: sides }, (_, i) => { const e = i / sides * TAU + s * 6, m = q * (1 + (i % 2 ? 0.16 : -0.10) * (1 - w)); return foot.clone().addScaledVector(up, y).addScaledVector(x, Math.cos(e) * m).addScaledVector(z, Math.sin(e) * m); });
    const A = ring(0, r * (ice ? 1.2 : 0.86)), B = ring(h * (ice ? 0.45 : 0.76), r * (ice ? 0.62 : 1)), tip = foot.clone().addScaledVector(up, h).addScaledVector(x, r * (rnd() - 0.5) * (ice ? 0.2 : 0.9));
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, m = ice ? 0.45 : 0.76; tri(A[i], B[j], A[j], 0, m, 0, s); tri(A[i], B[i], B[j], 0, m, m, s); tri(B[i], tip, B[j], m, 1, m, s); }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), t: Uint8Array.from(t), index: new Uint32Array(index) };
}
function crystalMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  return patch(m, 'crystal', { ...pick('uTime') }, [
    ['#include <common>', '#include <common>\nattribute vec4 aK; varying vec4 vK; varying vec3 vW, vWN;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvK = aK; vW = position; vWN = normal;'],
  ], [
    ['#include <common>', '#include <common>\nvarying vec4 vK; varying vec3 vW, vWN; uniform sampler2D tMask; uniform float uTime;'],
    ['#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${SHINE}`],
    ['#include <map_fragment>', `float vein = texture2D(tMask, vec2(vW.x + vW.z, vW.y * 0.45) * 0.9).r; vec3 tint = vK.z > 0.5 ? vec3(0.55, 0.78, 1.0) : mix(vec3(0.34, 0.52, 0.92), vec3(0.54, 0.42, 0.90), smoothstep(0.35, 1.0, vK.y));
      diffuseColor.rgb = vK.z > 0.5 ? vec3(0.36, 0.46, 0.55) * (0.7 + 0.6 * vein) : tint * 0.11 * (0.5 + vein) + 0.02;`],
    ['#include <normal_fragment_maps>', '#include <normal_fragment_maps>\ngGloss = 0.10;'],
    ['#include <opaque_fragment>', `{ vec3 to = normalize(vViewPosition); float into = abs(dot(normal, to)), rim = pow(1.0 - into, 2.5), pulse = 0.90 + 0.10 * sin(uTime * 0.7 + vK.y * 20.0);
      if (vK.z > 0.5) outgoingLight += tint * (0.035 + 0.16 * rim) * (0.5 + 0.5 * vK.x); else outgoingLight += tint * tint * (0.02 + 0.34 * pow(vK.x, 2.2) * (0.35 + 0.65 * into) * (0.55 + 0.9 * vein) + 0.30 * rim) * pulse; }
      #include <opaque_fragment>`],
    ['#include <lights_fragment_maps>', ''], ['#include <envmap_fragment>', ''],
  ]);
}
/** A group of dripstones; `down` hangs it from a roof. Attributes of the cave's own rock (worldMine.js). */
function dripstone(seed, n, down) {
  const rnd = makeRandom(seed), pos = [], nor = [], k4 = [], index = [], sides = 7;
  for (let k = 0; k < n; k++) {
    const an = k * 2.4 + rnd() * 0.8, d = k ? 0.22 + 0.5 * rnd() : 0, h = (k ? 0.35 + 0.7 * rnd() : 1.45) * (down ? 1.15 : 1), r = (k ? 0.10 + 0.10 * rnd() : 0.30) * (down ? 0.72 : 1), x0 = Math.cos(an) * d, z0 = Math.sin(an) * d, steps = 5, o = pos.length / 3, seedK = rnd() * 50;
    for (let j = 0; j <= steps; j++) for (let i = 0; i <= sides; i++) {
      const v = j / steps, a = i / sides * TAU, q = r * ((1 - v) ** 0.75 * (1 - 0.16 * Math.sin(v * 16 + seedK)) + 0.03) * (1 + 0.24 * (noise(Math.cos(a) * 1.5 + seedK, Math.sin(a) * 1.5 + v * 3, seed) - 0.5)) * (1 + 0.9 * (1 - smooth(0, 0.16, v)));
      pos.push(x0 + Math.cos(a) * q, (down ? -1 : 1) * (v * h - 0.12), z0 + Math.sin(a) * q); const l = Math.hypot(1, 0.35); nor.push(Math.cos(a) / l, (down ? -0.35 : 0.35) / l, Math.sin(a) / l); k4.push(255 * (0.55 + 0.45 * v), down ? 255 : Math.min(255, v * h * 16), 200, 0);
    }
    for (let j = 0; j < steps; j++) for (let i = 0; i < sides; i++) { const a = o + j * (sides + 1) + i, b = a + 1, c = a + sides + 1, e = c + 1; if (down) index.push(a, b, e, a, e, c); else index.push(a, e, b, a, c, e); }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), t: Uint8Array.from(k4), index: new Uint32Array(index) };
}
/** A broken stone, one metre across. */
function stonePart(seed) {
  const pos = [], nor = [], k = [], index = [], n = 9, m = 6, p = (i, j) => { const a = (i % n) / n * TAU, b = j / m * Math.PI, d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)], r = 0.5 * (0.72 + 0.62 * noise(d[0] * 1.7 + seed, d[2] * 1.7 + d[1] * 2.3, seed)); return V(d[0] * r, Math.max(-0.12, d[1] * r * 0.72), d[2] * r * 1.2); };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (const t of [[p(i, j), p(i + 1, j + 1), p(i, j + 1)], [p(i, j), p(i + 1, j), p(i + 1, j + 1)]]) {
    const c = V().crossVectors(t[1].clone().sub(t[0]), t[2].clone().sub(t[0])); if (c.lengthSq() < 1e-9) continue; c.normalize(); const mid = V().add(t[0]).add(t[1]).add(t[2]).normalize(); if (c.dot(mid) < 0) { c.negate(); t.reverse(); } c.lerp(mid, 0.35).normalize(); const o = pos.length / 3;
    for (const q of t) { pos.push(q.x, q.y, q.z); nor.push(c.x, c.y, c.z); k.push(255 * (0.55 + 0.45 * clamp01(q.y * 3 + 0.4)), 200, 255, 0); } index.push(o, o + 1, o + 2);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), t: Uint8Array.from(k), index: new Uint32Array(index) };
}
/** A drift of snow, two metres and a half long. */
function driftPart() {
  const pos = [], nor = [], k = [], index = [], n = 16, m = 7;
  const at = (i, j) => { const a = i / n * TAU, v = j / m, r = 1 + 0.16 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 5 + 2.2); return [Math.cos(a) * v * 1.35 * r, 0.36 * (1 - v ** 2) ** 1.4 * (1 + 0.25 * v * Math.cos(a)) - 0.05, Math.sin(a) * v * 0.85 * r]; };
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const [x, y, z] = at(i, j), g = 0.95 * (j / m); pos.push(x, y, z); const l = Math.hypot(x * g, 1, z * g); nor.push(x * g / l, 1 / l, z * g / l); k.push(255, 255 * (1 - (j / m) ** 2.5), 255, 0); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; index.push(a, b, d, a, d, c); }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), t: Uint8Array.from(k), index: new Uint32Array(index) };
}
/** Many copies of such parts in one mesh. list: [{ part, m: matrix, extra? }] */
function gather(list, warp) {
  let nv = 0, ni = 0; for (const { part } of list) { nv += part.pos.length / 3; ni += part.index.length; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), t = new Uint8Array(nv * 4), index = new Uint32Array(ni), p = V(), nm = new THREE.Matrix3(); let v = 0, k = 0;
  for (const { part, m, extra } of list) {
    nm.getNormalMatrix(m); const n = part.pos.length / 3;
    for (let i = 0; i < n; i++) { p.fromArray(part.pos, i * 3).applyMatrix4(m); warp?.(p, part.pos[i * 3 + 1], m); p.toArray(pos, (v + i) * 3); p.fromArray(part.nor, i * 3).applyMatrix3(nm).normalize().toArray(nor, (v + i) * 3); }
    t.set(part.t, v * 4); if (extra !== undefined) for (let i = 0; i < n; i++) t[(v + i) * 4 + 2] = extra;
    for (let i = 0; i < part.index.length; i++) index[k + i] = part.index[i] + v;
    v += n; k += part.index.length;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aK', new THREE.BufferAttribute(t, 4, true)); g.setIndex(new THREE.BufferAttribute(index, 1)); g.computeBoundingSphere();
  return g;
}

/** In here nothing outshines the mushrooms: half their light is plenty. */
function dim(m) { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { was(s, r); s.fragmentShader = s.fragmentShader.replace('outgoingLight += tint * tint * vGlow', 'outgoingLight += 0.42 * tint * tint * vGlow'); }; m.customProgramCacheKey = () => `${key}Dim`; return m; }

/** What stands in the hall of the forge takes the red light of the troughs from below (emberLight, worldMine.js). */
function redden(m) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uEmber = EMBER; s.fragmentShader = s.fragmentShader.replace('void main() {', `${EMBER_LIGHT}void main() {`).replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * emberLight(vW) * (1.0 - 0.45 * normalize(vWN).y) * 3.4;\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => `${key}Red`; return m;
}

/** Runes: cut deep, dark; cold light wakes in them. */
const RUNE_FRAG = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;
#define FX_MAIN main
uniform float uTime; varying vec3 vAt; varying float vK, vFog;
void FX_MAIN() {
  float d = abs(vAt.y), cut = smoothstep(0.46, 0.28, d), lip = smoothstep(0.66, 0.46, d) - cut, k = clamp(vK * 1.6 - vAt.z * 0.6, 0.0, 1.0) * (0.90 + 0.10 * sin(uTime * 1.7 + vAt.z * 9.0)), wide = exp(-d * d * 5.0) * k;
  vec3 c = mix(vec3(0.05, 0.22, 0.75), vec3(0.45, 0.85, 1.25), smoothstep(0.30, 0.0, d)) * cut * k * 1.25 + vec3(0.06, 0.20, 0.50) * wide * 0.35 + vec3(0.055) * lip * step(vAt.y, 0.0);
  float a = cut * 0.82; gl_FragColor = vec4(c * vFog, a * vFog); fxExtra = vec4(0.0, 0.0, 0.0, a * vFog);
}`;

// ───────────────────────────── together ─────────────────────────────

export async function createThings5(ctx) {
  const { level, def, place, dirt, group } = ctx, parts = pack, cave = mine(level), H = cave.floorAt, kit = ctx.kit;
  const own = ctx.own ?? ((o) => o), objects = level.objects ?? {}, pois = def.pois ?? {};
  let tier = ctx.tier?.() ?? pilotTier();
  const mats = [own(redden(thingMaterial(false))), own(redden(thingMaterial(true)))], mat = () => mats[(FEATURES[tier]?.rockDetail ?? 1) > 0 ? 0 : 1];
  const of = (type) => (def.props ?? []).filter((p) => p.type === type).map((p) => { const at = typeof p.at === 'string' ? pois[p.at] : p.at; return { ...p, x: at?.[0], z: at?.[at?.length === 3 ? 2 : 1], yaw: p.rot ?? 0, s: p.scale ?? 1 }; }), byId = (type) => Object.values(objects).filter((o) => o.type === type);
  const meshes = [], add = (mesh, dispose = true) => { group.add(mesh); meshes.push(mesh); if (dispose) own(mesh.geometry); return mesh; }, steps = [], movers = [], flames = [], glows = [], haze = [];
  const camAt = V(1e9, 0, 0), far = (o) => Math.hypot(o.x - camAt.x, o.z - camAt.z);
  const atOnce = (o, value) => { const c = o._channels?.[0]; return !c || Math.abs(c.v - (value ? 1 : 0)) < 0.02 || far(o) > SNAP; };
  const soil = (x, z, r, k) => dirt?.push({ x, z, r, k }), esse = objects.esse, burning = () => !!esse?.state?.lit;

  // ── what never moves: one mesh per 24 m (rock hides most of them)
  const cells = new Map(), cell = (x, z) => { const k = `${Math.floor(x / 24)}:${Math.floor(z / 24)}`; if (!cells.has(k)) cells.set(k, new Merge()); return cells.get(k); };
  const drape = (x, z, h = 0.3) => ({ warp: (q, ly) => { const k = 1 - smooth(h, h + 0.7, ly); if (k > 0) q.y += (H(q.x, q.z) - H(x, z)) * k; } });
  const stand = (name, x, z, yaw = 0, s = 1, opt = drape(x, z), dy = 0) => { const m = place(x, H(x, z) + dy, z, yaw, s); if (parts[name]) cell(x, z).add(parts[name].solid, m, opt); return m; };
  const out = (m, x, y, z) => V(x, y, z).applyMatrix4(m);
  const mover = (part, name, o, base, reach = 60) => { const m = new Mover([{ part }], mat(), name, base); add(m.mesh); m.o = o; m.reach = reach; movers.push(m); return m; };
  /** What glows by itself (coals, molten metal): strength 0…1 from `level()`. */
  function hot(name, o, base, strength, reach = 70, quick = 1.4) {
    const part = parts[name]?.solid; if (!part) return;
    const m = mover(part, name, o, base, reach), was = m.col.array.slice(); m.mesh.castShadow = false; let k = -1, shown = -1;
    steps.push((dt) => { const to = strength(); k = k < 0 || far(o) > SNAP ? to : k + (to - k) * Math.min(1, dt * quick); const key = Math.round(k * 50); if (key === shown) return; shown = key; for (let i = 0; i < m.n; i++) if (was[i * 4 + 3]) m.col.array[i * 4 + 3] = was[i * 4 + 3] * k; m.col.needsUpdate = true; });
  }

  // ── pit frames, rails, carts
  const LAMP = (x, y, z, k = 1, on = null) => glows.push({ x, y, z, r: 9, k: 1.25 * k, c: AMBER, on });
  const lampSpots = [];                                    // { x, y, z, yaw, s, on: 0 never … 1 always, 2 when the forge burns, chain }
  for (const p of of('mine_support')) {
    const v = p.variant ?? 0, m = stand(v === 1 ? 'support1' : 'support0', p.x, p.z, p.yaw, p.s, { ...drape(p.x, p.z), tint: 0.80 + 0.16 * hash(p.x + p.z) }); soil(p.x, p.z, 2, 0.4);
    if (v === 2) { const q = out(m, 1.15, 2.35, 0.12); lampSpots.push({ x: q.x, y: q.y, z: q.z, yaw: p.yaw, on: 1, chain: true }); LAMP(q.x, q.y + 0.1, q.z, 1.2); }
    if (p.z > 225 && p.z < 310) for (let i = 0; i < 9; i++) { const q = out(m, (i - 4) * 0.42, 3.52 + 0.06 * hash(i + p.x), 0.2); lampSpots.push({ x: q.x, y: q.y, z: q.z, yaw: p.yaw + hash(i) * 3, s: 1.05, on: 2, wait: hash(i * 7 + p.x) }); }
  }
  for (const p of of('rail')) {
    const [x1, z1] = p.from, [x2, z2] = p.to, len = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / len, uz = (z2 - z1) / len, yaw = Math.atan2(ux, uz), n = Math.round(len / 0.75), k = Math.round(len / 1.5);
    for (let i = 0; i <= n; i++) { const x = x1 + ux * len * i / n, z = z1 + uz * len * i / n, r = hash(i * 1.9 + x1); cell(x, z).add(parts[`sleeper${i % 2}`].solid, place(x, H(x, z) - 0.01, z, yaw + (r - 0.5) * 0.09, [0.95 + r * 0.1, 1, 1]), { warp: (q) => { q.y += H(q.x, q.z) - H(x, z); }, tint: 0.8 + 0.4 * r }); }
    for (let i = 0; i < k; i++) for (const s of [-1, 1]) { const x = x1 + ux * len * i / k + uz * 0.52 * s, z = z1 + uz * len * i / k - ux * 0.52 * s; cell(x, z).add(parts.rail.solid, place(x, 0, z, yaw, [1, 1, len / k + 0.004]), { warp: (q) => { q.y += H(q.x, q.z) + 0.084; } }); }
    for (let i = 0; i < len; i += 2) soil(x1 + ux * i, z1 + uz * i, 1.5, 0.7);
  }
  const railed = (x, z) => of('rail').some((p) => { const ex = p.to[0] - p.from[0], ez = p.to[1] - p.from[1], t = clamp01(((x - p.from[0]) * ex + (z - p.from[1]) * ez) / (ex * ex + ez * ez)); return Math.hypot(x - p.from[0] - ex * t, z - p.from[1] - ez * t) < 0.35; });
  for (const p of of('mine_cart')) stand(`minecart${(p.variant ?? 0) % 3}`, p.x, p.z, p.yaw, p.s, { warp: (q) => { q.y += (H(q.x, q.z) - H(p.x, p.z)) * 0.8; } }, railed(p.x, p.z) ? 0.18 : -0.02);
  for (const o of byId('cart')) {                          // the coal wagon runs on its rails; its wheels turn with the way
    const spot = () => { const e = 0.8, sx = Math.sin(o.yaw) * e, sz = Math.cos(o.yaw) * e, a = H(o.x + sx, o.z + sz), b = H(o.x - sx, o.z - sz); return new THREE.Matrix4().compose(V(o.x, (a + b) / 2 + 0.185, o.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan2(a - b, 2 * e), o.yaw, 0, 'YXZ')), V(1, 1, 1)); };
    const m = mover(parts.wagon.solid, `wagon:${o.id}`, o, spot(), 90).room(1); let x = 1e9, z = 0, yaw = 0, way = 0;
    steps.push(() => {
      if (Math.hypot(o.x - x, o.z - z) < 1e-4 && Math.abs(o.yaw - yaw) < 1e-4) return;
      if (x < 1e8) way += (o.x - x) * Math.sin(o.yaw) + (o.z - z) * Math.cos(o.yaw); x = o.x; z = o.z; yaw = o.yaw; m.base.copy(spot()); const shake = 0.004 * Math.sin(way * 9);
      m.pose((id) => { const q = id === 1 ? -0.75 : 0.75; return id === 1 || id === 2 ? _m.makeTranslation(0, 0.36, q).multiply(_n.makeRotationX(way / 0.355)).multiply(new THREE.Matrix4().makeTranslation(0, -0.36, -q)) : _m.makeTranslation(0, Math.abs(shake), 0).multiply(_n.makeRotationZ(shake)); });
      m.mesh.geometry.computeBoundingSphere();
    });
  }

  // ── furnaces and crucibles: braziers of the game that are far too large to be bowls
  const RING = (n, r, size) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * TAU + 0.7) * r, Math.cos(i / n * TAU + 0.7) * r, size * (0.86 + 0.28 * hash(i + 3)), 1, hash(i * 1.7 + 0.3)]);
  for (const o of byId('brazier')) {
    const s = o.scale ?? 1; if (s <= 1.2) continue;
    const pot = s > 2.3, name = pot ? 'crucible' : 'furnace', yaw = pot ? Math.atan2(pois.schmelze[0] - o.x, pois.schmelze[1] - o.z) : Math.atan2(pois.weiche[0] - o.x, pois.weiche[1] - o.z), k = pot ? 1 : s / 1.75, m = stand(name, o.x, o.z, yaw, k);
    soil(o.x, o.z, 4, 0.8); const lit = () => (o.state.lit ? 1 : 0); hot(`${name}_hot`, o, m, lit, 80, 0.9);
    const y = pot ? 2.9 : 4.2 * k, f = out(m, 0, pot ? 0.35 : 0.30, pot ? 1.05 : 1.25);
    kit?.hearth?.(o, y, pot ? 1.5 : 1.9, pot ? [[0, 0, 1.2, 0.7, 0], ...RING(7, 0.85, 0.95)] : [[0, 0, 1.4, 1.1, 0], ...RING(4, 0.30, 0.9)], { catch: 3, smoke: 0.7, embers: 1.2 });
    glows.push({ x: f.x, y: f.y + 0.4, z: f.z, r: 10, k: 2.0, c: GLUT, on: lit });
  }
  for (const o of byId('brazier')) if ((o.scale ?? 1) < 0.5) { const on = () => (o.state.lit ? 1 : 0); lampSpots.push({ x: o.x, y: o.y, z: o.z, yaw: 0.4, s: 1.35, on: 3, lit: on }); LAMP(o.x, o.y + 0.25, o.z, 1.3, on); flames.push({ x: o.x, y: o.y + 0.25, z: o.z, strength: 0.6, lit: on, glow: false }); }

  // ── forges, anvils, benches; pillars and walls
  for (const p of of('forge')) { const m = stand('forge', p.x, p.z, p.yaw, p.s), o = { x: p.x, z: p.z }, q = out(m, 0, 1.25, 0.5); hot('forge_hot', o, m, () => (burning() ? 1 : 0.42), 70, 0.5); glows.push({ x: q.x, y: q.y, z: q.z, r: 11, k: 2.4, c: GLUT, on: () => (burning() ? 1 : 0.42) }); soil(p.x, p.z, 3.4, 0.9); }
  for (const p of of('anvil')) { stand(`anvil${p.variant ? 1 : 0}`, p.x, p.z, p.yaw, p.s); soil(p.x, p.z, 1.8, 0.7); }
  // piers that carry the vault: foot, shaft and capital, and above it as many drums as it takes
  const shade = (over) => 1.22 - 0.92 * smooth(7, 21, over), tower = (x, z, yaw, s, sy) => { stand('column', x, z, yaw, [s, sy, s], drape(x, z, 0.5)); const y0 = H(x, z), top = cave.roofAt(x, z) - y0 + 0.6; for (let y = 8.4 * sy; y < top; y += 2) cell(x, z).add(parts.drum.solid, place(x, y0 + y, z, yaw, [s, 1, s]), { tint: shade(y) }); };
  for (const p of of('pillar')) tower(p.x, p.z, p.yaw, Math.min(1.12, 0.72 * p.s + 0.12), p.s > 1.2 ? 1.12 : 1);
  for (const p of of('ruin_pillar')) stand('broken', p.x, p.z, p.yaw + (p.variant ?? 0), p.s);
  for (const p of of('wall')) {
    const e = lineEnds(level, p); if (!e) continue;
    const dx = e.b.x - e.a.x, dz = e.b.z - e.a.z, L0 = Math.hypot(dx, dz), ux = dx / L0, uz = dz / L0, lead = (p.height ?? 3) > 6 ? 0.55 : 0, more = 4.7 + lead, len = L0 + more, n = Math.max(1, Math.round(len / 5.4)), k = len / n / 5.4, high = (p.height ?? 3) > 6 ? 1.20 : 1.08, yaw = Math.atan2(-uz, ux), ax = e.a.x - ux * lead, az = e.a.z - uz * lead;      // on into the rock at the far end
    for (let i = 0; i < n; i++) for (const f of [1, -1]) { const x = ax + ux * len * (i + 0.5) / n, z = az + uz * len * (i + 0.5) / n; cell(x, z).add(parts.bay.solid, place(x + Math.sin(yaw) * 0.30 * f, -0.15, z + Math.cos(yaw) * 0.30 * f, f > 0 ? yaw : yaw + Math.PI, [k, high, 1]), { ...{ warp: (q) => { q.y += H(q.x, q.z); } }, tint: 0.9 }); }
    if (!lead) { const x = ax + ux * 0.95, z = az + uz * 0.95; stand('column', x, z, yaw, [0.8, 1.05, 0.8], drape(x, z, 0.5)); }
  }

  {                                                        // what closes the cross walls above their gates
    const gates = of('wall').map((p) => ({ p, e: lineEnds(level, p) })).filter((q) => q.e), pair = (test) => gates.filter((q) => test(q.p.height ?? 3));
    const [a, b] = pair((h) => h > 6).map((q) => q.e.a); if (a && b) { const yaw = Math.atan2(-(b.z - a.z), b.x - a.x), n = 3, w = Math.hypot(b.x - a.x, b.z - a.z) + 1.6; for (let i = 0; i < n; i++) { const t = (i / n) * w - 0.8, l = w - 1.6, x = a.x + (b.x - a.x) * t / l, z = a.z + (b.z - a.z) * t / l; cell(x, z).add(parts.dressed0.solid, place(x, H((a.x + b.x) / 2, a.z) + 6.6, z, yaw, [w / n / 4, 1.02, 1.05]), { tint: 0.86 }); } }
    const [c, d] = pair((h) => h <= 6).map((q) => q.e.a); if (c && d) { const yaw = Math.atan2(-(d.z - c.z), d.x - c.x), w = Math.hypot(d.x - c.x, d.z - c.z), x = (c.x + d.x) / 2, z = (c.z + d.z) / 2; for (const f of [0, Math.PI]) cell(x, z).add(parts.arch.solid, place(x + Math.sin(yaw + f) * 0.25, H(x, z) - 0.1, z + Math.cos(yaw + f) * 0.25, yaw + f, [(w + 0.4) / 3.72, 1.03, 1]), { tint: 0.92 }); }
  }

  // ── the halls: arcades along every wall, ribs that go up into the dark, fire troughs, lamp racks, gear under the roof
  const cross = of('wall').map((p) => [p.from, p.to]), offLine = (x, z) => cross.every(([a, b]) => { const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez), t = ((x - a[0]) * ex + (z - a[1]) * ez) / l, d = Math.abs((x - a[0]) * ez - (z - a[1]) * ex) / l; return d > 1.5 || t < -2 || t > l + 7; });
  const bays = arcades(cave, level.terrain.size, (x, z) => z > 25.5 && offLine(x, z)), forges = of('forge'), racks = [];
  const inBay = (b, name, lx, y, lz, s = 1, opt = {}) => { const m = place(b.mid[0], H(...b.mid) + y, b.mid[1], b.yaw, s).multiply(new THREE.Matrix4().makeTranslation(lx, 0, lz)); cell(...b.mid).add(parts[name].solid, m, opt); return m; };
  bays.forEach((b, i) => {
    const sy = b.hall.spring / HIGH, sx = b.len / 5.2, [x, z] = b.mid, low = { ...drape(x, z, 0.5), tint: 0.94 }, fire = /^halle/.test(b.hall.name);
    inBay(b, 'arch', 0, 0, 0, [sx, sy, 1], { ...low, tint: 1.22 }); inBay(b, 'bay', 0, 0, -1.55, [sx * 1.06, sy, 1], { ...low, tint: 1.04 });
    if (fire && forges.every((p) => Math.hypot(p.x - x, p.z - z) > 4.2)) {
      const heap = i % 4 === 2; inBay(b, heap ? 'emberheap' : 'trough', 0, 0, heap ? 0.05 : -0.72, 1, drape(x, z, 0.4)); const q = out(place(x, H(x, z), z, b.yaw), 0, 1.0, 0.5);
      glows.push({ x: q.x, y: q.y, z: q.z, r: 9.5, k: heap ? 2.4 : 1.7, c: GLUT }); haze.push({ x: q.x, y: q.y + 1.6, z: q.z, w: 9, h: 6.5, k: 0.055, c: [1, 0.30, 0.08] });
    }
    if (b.hall.name === 'kaue') { const near = b.yaw, forty = Math.hypot(x - 126, z - 292) < 15 && cave.edge(x + 1, z + 1) < cave.edge(x - 1, z - 1); if (forty || i % 2) racks.push({ b, front: forty, near }); }
  });
  for (const p of piersOf(bays)) {
    const sy = p.hall.spring / HIGH; stand('column', p.x, p.z, p.yaw, [0.94, sy, 0.94], { ...drape(p.x, p.z, 0.5), tint: 1.24 });
    for (const q of ribOf(cave, p, H)) { _n.makeRotationX(q.pitch); cell(p.x, p.z).add(parts.rib.solid, place(q.x, q.y, q.z, q.yaw).multiply(_n).multiply(new THREE.Matrix4().makeScale(p.hall.top > 20 ? 1.25 : 1, p.hall.top > 20 ? 1.2 : 1, q.long * 1.02)), { tint: shade(q.over) }); }
  }
  const hangs = (x, z, y, s = 1) => { for (let q = H(x, z) + y; q < cave.roofAt(x, z) + 1; q += 6 * s) cell(x, z).add(parts.longchain.solid, place(x, q, z, hash(x + z) * 3, s), { tint: shade(q) }); };
  { const r = makeRandom(77); for (const [cx, cz, rad, n, low] of [[200, 172, 17, 9, 6.5], [150, 482, 23, 13, 7.5], [184, 238, 8, 3, 6], [150, 279, 8, 3, 6], [150, 48, 4, 2, 6]]) for (let i = 0; i < n; i++) { const a = (i + r() * 0.7) / n * TAU, d = rad * (0.35 + 0.65 * r()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (cave.edge(x, z) < 0.5 && Math.hypot(x - 144, z - 508) > 9) hangs(x, z, low + r() * 5); } }
  const heavy = (x, z, y) => { cell(x, z).add(parts.ladle.solid, place(x, H(x, z) + y, z, hash(x) * 3), {}); for (const e of [-0.9, 0.9]) { const a = hash(x) * 3; hangs(x + Math.cos(a) * e, z - Math.sin(a) * e, y - 0.5); } };
  heavy(201, 176, 10.2); heavy(160, 482, 12.0);
  for (const [x, z, tx, tz] of [[217, 163, 200, 170], [183, 168, 200, 170], [126, 476, 150, 484], [174, 474, 150, 484], [128, 500, 144, 508]]) stand('crane', x, z, Math.atan2(-(tz - z), tx - x), [1.15, 1.12, 1.15], undefined);

  // ── the rune door, the shrines, the runes on both
  const signs = new Carving(), fog = { value: 0 }, shrines = byId('shrine'), awake = (o) => !!(o?.state?.active ?? o?.state?.on ?? o?.state?.lit);
  const gate = (x, z, yaw, s, turn, leaves) => { const m = stand('gate_frame', x, z, yaw, s, undefined); soil(x, z, 5, 0.9); for (const [side, a, w] of leaves) cell(x, z).add(parts.gate_leaf.solid, m.clone().multiply(new THREE.Matrix4().makeTranslation(side * 1.51, 0, 0.1)).multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeScale(w, 1, 1))); return m; };
  gate(150, 20.5, 0, 0.92, 0, [[-1, -1.72, 0.5], [1, Math.PI + 1.72, 0.5]]);      // the mouth: both leaves stand open
  for (const o of byId('door')) {
    const m = gate(o.x, o.z, o.yaw, (o.scale ?? 2) / 2, 0, []), who = signs.n++, leaf = mover(parts.gate_leaf.solid, `door:${o.id}`, o, m, 90).room(3), at = V(); let was = null, t = 9;
    [7, 3, 0, 5, 2, 8, 4].forEach((k, i) => signs.sign(k, (i - 3) * 0.72, 4.72, 0.52, 0.036, i / 8, who, (x, y) => at.set(x, y, 0.868).applyMatrix4(m).toArray()));
    const set = (a, dip = 0) => leaf.pose(() => _m.makeTranslation(-1.51, 0.02 + dip, 0).multiply(_n.makeRotationY(a))), OPEN = 1.66;
    set(0);
    steps.push((dt) => {
      const on = !!o.state.open; if (on !== was) { if (was === null || atOnce(o, on)) { t = 9; set(on ? OPEN : 0); } else t = 0; was = on; }
      if (t < 2.6) { t += dt; const k = 0.03 * smooth(0, 0.18, t) + 0.97 * smooth(0.30, 2.1, t) ** 1.3; set((on ? k : 1 - k) * OPEN, 0.004 * Math.sin(t * 38) * Math.exp(-t * 1.6)); }
      const asleep = shrines.filter(awake).length / Math.max(1, shrines.length), to = on ? 1 : asleep * 0.62 + 0.10; signs.k.value[who] += (to - signs.k.value[who]) * Math.min(1, dt * 1.6);
    });
    glows.push({ x: out(m, 0, 4.8, 1.6).x, y: H(o.x, o.z) + 4.4, z: out(m, 0, 4.8, 1.6).z, r: 9, k: 1.4, c: BLUE, on: () => clamp01(signs.k.value[who]) });
  }
  const front = parts.runeshrine ? frontOf(parts.runeshrine.solid) : null;
  shrines.forEach((o, i) => {
    const m = stand('runeshrine', o.x, o.z, o.yaw, o.scale ?? 1), who = signs.n++, at = V(); soil(o.x, o.z, 1.9, 0.6);
    const skin = (x, y) => { const z = front(x, y); return at.set(x, y, (z > -1 ? z : 0.35) + 0.008).applyMatrix4(m).toArray(); }; signs.sign([1, 6, 9][i], 0, 0.46, 0.54, 0.034, 0, who, skin); for (const s of [-1, 1]) signs.line([[s * 0.30, 0.44], [s * 0.30, 1.02]], 0.014, 0.3, who, skin);
    const stone = mover(parts.runestone.solid, `rune:${o.id}`, o, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.42, 0.06)), 50), q = out(m, 0, 1.6, 0.6); let k = -1;
    steps.push((dt) => { const on = awake(o); if (k < 0) k = on ? 1 : 0; k = on ? Math.min(1, k + dt / 1.2) : Math.max(0, k - dt / 0.8); signs.k.value[who] = k + (!on && G.state === 'playing' && G.player?.interactTarget === o ? 0.16 : 0.06); stone.gone = !on && k <= 0; });
    glows.push({ x: q.x, y: q.y, z: q.z, r: 6, k: 1.6, c: BLUE, on: () => clamp01(k) });
  });
  const signMesh = signs.p.length ? add(signs.build(fog, { frag: RUNE_FRAG })) : null;

  // ── three rune stones on the crucibles, where the script lets one fetch them
  const cut = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 1.15, 1.9), toneMapped: false })), bar = own(new THREE.BoxGeometry(1, 1, 1));
  (def.script ?? def.beats ?? []).forEach((b, step) => {
    if (b?.do !== 'collect' || b.kind !== 'runenstein') return;
    (b.items ?? []).forEach((it, i) => {
      const [x, z] = it.at, o = { x, z }, m = mover(parts.runestone.solid, `stone:${i}`, o, place(x, H(x, z) + 0.05, z, i * 2.1, 1.7), 60), sign = new THREE.Group(); m.mesh.castShadow = false; sign.matrixAutoUpdate = false; group.add(sign); meshes.push(sign);
      for (const [a, c, d, e] of [[[0, 0, 0, 3], [0, 3, 1.6, 2], [0, 1.7, 1.5, 0.7]], [[0.8, 0, 0.8, 2], [0.8, 2, 0, 3], [0.8, 2, 1.6, 3]], [[0, 0, 1.6, 3], [0, 3, 1.6, 0]]][i % 3]) { const s = 0.052, r = new THREE.Mesh(bar, cut), l = Math.hypot(d - a, e - c) * s; r.position.set(((a + d) / 2 - 0.8) * s, 0.065 + (c + e) / 2 * s, 0.036); r.scale.set(0.011, l + 0.006, 0.010); r.rotation.z = -Math.atan2(d - a, e - c); sign.add(r); }
      let item0 = null, taken = false, gone = 0; const lit = { k: 1 }; glows.push({ x, y: H(x, z) + 0.7, z, r: 6, k: 1.5, c: BLUE, on: () => lit.k });
      steps.push((dt) => {
        const now = G.script?.beatIndex ?? 0;
        if (Math.abs(now - step) <= 1) for (const q of Object.values(objects)) if (q !== item0 && q.type === 'pickup' && q.kind === 'runenstein' && (!q.state.taken || !item0) && Math.hypot(q.x - x, q.z - z) < 0.8) { item0 = q; taken = false; q.group?.traverse((c) => c.layers.disableAll()); }
        if (item0?.state.taken) taken = true; else if (!item0) taken = now > step; else if (now < step) item0 = null;
        gone = taken ? Math.min(1, gone + dt / 0.5) : 0; lit.k = 1 - gone; m.gone = gone >= 1; sign.visible = !m.gone && far(o) < 60; if (m.gone || far(o) > 60) return;
        const t = U.uTime.value, e = Math.max(0.02, 1 - gone); m.pose(() => _m.makeTranslation(0, 0.30 + 0.035 * Math.sin(t * 1.8 + i) + 0.3 * gone, 0).multiply(_n.makeRotationY(t * 0.7)).multiply(new THREE.Matrix4().makeScale(e, e, e))); sign.matrix.copy(m.base).multiply(_m); sign.matrixWorldNeedsUpdate = true;
      });
    });
  });

  // ── the Große Esse
  const solid = [], blazes = [], CAMP = [[0, 0, 1.8, 1.05, 0], [0.13, -0.10, 1.4, 1, 0.41], ...RING(5, 0.34, 0.95)];
  if (esse) {
    const s = esse.scale ?? 1, m = stand('great_forge', esse.x, esse.z, esse.yaw, s); cell(esse.x, esse.z).add(parts.hood.solid, m, { tint: 0.80 });
    of('forge').slice(0, 5).forEach((p, i) => { const l = Math.hypot(p.x - esse.x, p.z - esse.z), e = 3.95 / l, f = 1.7 / l; CHANNELS.value[i].set(p.x + (esse.x - p.x) * f, p.z + (esse.z - p.z) * f, esse.x + (p.x - esse.x) * e, esse.z + (p.z - esse.z) * e); });
    { const f = out(m, 0, 0.35, 2.75), low = { x: f.x, y: f.y, z: f.z, scale: 1, state: { get lit() { return burning(); } } }; kit?.hearth?.(low, 0.1, 2.3, [[0, 0, 1.5, 1.1, 0], ...RING(5, 0.55, 0.95)], { catch: 5, smoke: 0.3, embers: 1.5 }); }
    let live = burning() ? 2.1 : 1.5; steps.push((dt) => { live += ((burning() ? 2.1 : 1.5) - live) * Math.min(1, dt * 0.7); EMBER.value.w = live * (0.94 + 0.06 * U.uFlick.value); });
    for (const [w, h, y, q] of [[36, 22, 9, 0.055], [18, 12, 12, 0.11], [46, 8, 3.5, 0.06]]) haze.push({ x: esse.x, y: esse.y + y, z: esse.z - 3, w, h, k: q, c: [1, 0.52, 0.20], on: () => (burning() ? clamp01(esse.blaze?.light ?? 1) : 0) }); soil(esse.x, esse.z, 7, 1);
    const blaze = createGreatFire({ x: esse.x, y: esse.y + 6.9 * s, z: esse.z, scale: s * 1.22, bend: 0.10, own }); group.add(blaze.group); blazes.push(blaze); esse.blaze = blaze;
    hot('great_forge_hot', esse, m, () => (burning() ? 1 : 0.10), 130, 0.35); let was = null; const mouth = out(m, 0, 1.4, 4.2), k = () => (burning() ? clamp01(blaze.light ?? 1) : 0);
    flames.push({ x: esse.x, y: esse.y + 9, z: esse.z, strength: 6, reach: 40, lit: () => burning() && blaze.light > 0, glow: false });
    glows.push({ x: esse.x, y: esse.y + 10.5, z: esse.z, r: 70, k: 62, c: [1, 0.56, 0.24], on: k }, { x: esse.x + 3, y: esse.y + 4, z: esse.z - 13, r: 42, k: 14, c: [1, 0.50, 0.19], on: k }, { x: mouth.x, y: mouth.y, z: mouth.z, r: 15, k: 4, c: GLUT, on: k });
    steps.push((dt, camera) => { const on = burning(); if (on !== was) { blaze.set(on, was === null || atOnce(esse, on)); was = on; } blaze.update(dt, camera); });
    for (const e of [-1, 1]) { const q = out(m, e * 4.6, 0, -4.4); if (cave.edge(q.x, q.z) < 3) stand('bellows', q.x, q.z, esse.yaw + (e > 0 ? Math.PI - 0.6 : 0.6), 1.1); solid.push(level.addCollider?.({ x: q.x, z: q.z, r: 1.5, h: 2.6 })); }
  }
  for (const o of byId('campfire')) { const me = Object.create(o, { scale: { value: 0.66 } }); soil(o.x, o.z, 3.4, 1); if (kit) { cell(o.x, o.z).add(kit.parts.fest.solid, place(o.x, o.y, o.z, o.yaw, 0.66), drape(o.x, o.z)); kit.burner(me, kit.parts.fest_burn.solid, `fire:${o.id}`, 45); } kit?.hearth?.(o, 0.16, 2.0, CAMP, { low: true, catch: 4, smoke: 0.7, embers: 1.2 }); }
  for (const p of of('torch')) { const m = stand('torch', p.x, p.z, p.yaw, p.s), o = { x: p.x, y: H(p.x, p.z), z: p.z, state: { lit: true }, scale: p.s }; hot('torch_hot', o, m, () => 1, 40); kit?.hearth?.(o, 1.84 * p.s, 0.75, [[0, 0, 0.75, 1.05, 0], [0.04, 0.03, 0.5, 1, 0.4]], { smoke: 0.25, embers: 0.4 }); }

  // only so many flames burn at once: Borgrim's fire comes first, and those behind rock need none
  { const ours = byId('campfire')[0], first = hearths.findIndex((h) => ours && Math.hypot(h.x - ours.x, h.z - ours.z) < 0.1); if (first > 0) hearths.unshift(...hearths.splice(first, 1)); for (const h of hearths) { const amp = h.amp; h.amp = () => { cave.look(G.camera.position.x, G.camera.position.z); return cave.sees(h.x, h.z, 1) ? amp() : 0; }; } hearths.version = (hearths.version ?? 0) + 1; }

  // ── gear of the shift
  for (const p of of('lantern_post')) { const m = stand('lamppost', p.x, p.z, p.yaw, p.s), q = out(m, 0, 2.62, 0.75); lampSpots.push({ x: q.x, y: q.y, z: q.z, yaw: p.yaw, s: 1.3, on: 1 }); LAMP(q.x, q.y + 0.15, q.z, 1.6); flames.push({ x: q.x, y: q.y + 0.2, z: q.z, strength: 0.7, glow: false }); }
  for (const p of of('watchtower')) { stand('headframe', p.x, p.z, p.yaw, p.s); soil(p.x, p.z, 3, 0.7); }
  for (const p of of('banner')) stand('banner', p.x, p.z, p.yaw, p.s, { ...drape(p.x, p.z), tint: 0.5 });
  for (const p of of('tent')) { stand('tent', p.x, p.z, p.yaw, p.s); soil(p.x, p.z, 3, 0.7); }
  for (const p of of('cage')) { stand('cage', p.x, p.z, p.yaw, p.s, undefined, p.variant ? 0.35 : 0); if (p.variant) for (let y = H(p.x, p.z) + 2.4; y < cave.roofAt(p.x, p.z) + 1; y += 3) cell(p.x, p.z).add(parts.chain.solid, place(p.x, y, p.z, p.yaw)); }
  const spoons = () => { for (const mesh of G.script?.things?.byId?.values?.() ?? []) if (mesh.userData.kind === 'spoon' && mesh.userData.real !== true) { mesh.userData.real = true; mesh.name = `real:${mesh.name}`; mesh.geometry = spoon; mesh.material = mat(); mesh.castShadow = mesh.receiveShadow = true; movers.push({ mesh, o: null }); } };
  const spoonParts = new Merge().add(parts.spoon.solid, place(0, 0.50, 0.0, 0, 1.55)), spoon = own(withFx(spoonParts.build(mat(), 'spoon').geometry)); steps.push(spoons);
  { const yaw = -0.5, m = stand('hookpost', 126.25 - Math.sin(yaw) * 0.12, 298.45 - Math.cos(yaw) * 0.12, yaw, 1, undefined);          // hook 41: free between four lamps, until a spoon hangs there; one lamp stands over it
    for (const i of [-2, -1, 1, 2]) { const q = out(m, i * 0.30, 1.965 - 0.37, 0.12); lampSpots.push({ x: q.x, y: q.y, z: q.z, yaw: i, s: 1, on: 2, wait: 0.3 + 0.1 * i }); }
    const q = out(m, 0, 2.085, 0); lampSpots.push({ x: q.x, y: q.y, z: q.z, yaw: 0.3, s: 1.15, on: 3, lit: () => (objects.l41?.state?.lit ? 1 : 0) }); }

  /** The first point from (x, z) towards a wall where nobody can walk any more. */
  const atWall = (x, z, a, s = 1.95) => { const dx = Math.sin(a), dz = Math.cos(a); for (let d = 0; d < 40; d += 0.2) if (cave.edge(x + dx * d, z + dz * d) > s) return [x + dx * d, z + dz * d, a + Math.PI]; return null; };
  // where the shift hung its lamps: racks in the bays of the lamp room, one unbroken row of them at hook 41, rails on chains; more over Borgrim's chamber
  const hangOn = (m, lx, ly, lz, h, yaw) => { const q = out(m, lx, ly - 0.385, lz); lampSpots.push({ x: q.x, y: q.y, z: q.z, yaw: yaw + (h - 0.5) * 0.9, s: 0.98 + h * 0.10, on: h > 0.985 ? 1 : 2, wait: h }); };
  for (const { b, front } of racks) {
    const m = inBay(b, 'lampwall', 0, 0, front ? 1.22 : -0.72, [b.len / 4.75 * (front ? 1 : 0.92), 1, 1], drape(...b.mid, 0.4));
    for (let r = 0; r < 4; r++) for (let i = 0; i < 12; i++) { const h = hash(i * 3.1 + r * 17 + b.mid[0]); if (h < 0.07 || !front && (i < 1 || i > 10)) continue; hangOn(m, -1.98 + i * 0.36, 1.30 + r * 0.65, 0.205, h, b.yaw); }
    const q = out(m, 0, 2, 1.2); glows.push({ x: q.x, y: q.y, z: q.z, r: 9.5, k: front ? 5 : 4.4, c: AMBER, on: () => shift }); haze.push({ x: q.x, y: q.y + 0.6, z: q.z, w: 8, h: 5, k: 0.05, c: [1, 0.55, 0.2], on: () => shift });
  }
  { const fx = 0.462, fz = -0.887, yaw = Math.atan2(-0.462, 0.887); let k = 0;          // rails behind hook 41, across the view of the one who hangs up the spoon
    for (const [far2, side, y] of [[1.9, -1.9, 2.80], [2.6, 2.1, 2.95], [4.3, 0.1, 3.05], [6.4, -2.2, 3.2], [6.9, 2.0, 3.1], [9.2, 0.3, 3.35], [12, -1.8, 3.5], [12.6, 2.4, 3.4]]) {
      const x = 126.25 + fx * far2 - fz * side, z = 298.45 + fz * far2 + fx * side; k++; if (cave.edge(x, z) > 0.6) continue; const m = place(x, H(x, z) + y, z, yaw); cell(x, z).add(parts.lamprail.solid, m);
      for (const e of [-1.6, 1.6]) { const q = out(m, e, 0.03, 0); hangs(q.x, q.z, q.y - H(q.x, q.z), 0.62); } for (let i = 0; i < 10; i++) { const h = hash(i * 2.3 + k * 9.1); if (h > 0.08) hangOn(m, -1.62 + i * 0.36, -0.08, 0.02, h, yaw); }
    } }
  { const rnd = makeRandom(41), [cx, cz] = pois.kammer; let n = 0;
    for (let i = 0; i < 900 && n < 210; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * 13.6, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (cave.edge(x, z) > 0.9 || Math.hypot(x - 110, z - 318) < 1.5) continue; const top = cave.roofAt(x, z) - H(x, z), y0 = Math.max(2.35, top - 4.7), y = y0 + rnd() ** 1.3 * Math.max(0.2, Math.min(top - 1, y0 + 2.6) - y0); lampSpots.push({ x, y: H(x, z) + y, z, yaw: rnd() * 6, s: 0.95 + rnd() * 0.2, on: rnd() < 0.13 ? 1 : 2, wait: rnd(), chain: true }); n++; }
    for (const [x, z] of [[107, 312], [118, 320], [109, 324], [115, 311]]) glows.push({ x, y: H(x, z) + 3.6, z, r: 11, k: 1.9, c: AMBER, on: () => 0.55 + 0.45 * shift }); }
  { const w = atWall(112, 317, -1.9, 1.3); if (w) stand('bench', w[0], w[1], w[2]); }
  let shift = burning() ? 1 : 0, since = burning() ? 9 : 0;
  const glowing = own(solidMaterial({ instanced: true, glow: true })), crowd = (name, chain) => { const c = new Crowd(own(baseGeometry(parts[name].solid)), glowing, 900, name); group.add(c.mesh); meshes.push(c.mesh); c.chain = chain; c.mesh.castShadow = false; c.mesh.geometry.boundingSphere = new THREE.Sphere(V(), 1e5); return c; };
  const lamps = { near: crowd('lamp'), nearOff: crowd('lamp_off'), hang: crowd('hang'), hangOff: crowd('hang_off'), far: crowd('hang_far'), farOff: crowd('hang_far_off'), small: crowd('lamp_far'), smallOff: crowd('lamp_far_off') };
  // the lamps of the lamp room follow the brazier that stands next to them: they wake with it and go out with it, one after the other
  { const bowls = byId('brazier').filter((o) => /^l\d+$/.test(o.id) && (o.scale ?? 1) > 0.5); for (const l of lampSpots) if (l.on === 2 && l.z > 212 && l.z < 306) { let d = 13; for (const o of bowls) { const q = Math.hypot(o.x - l.x, o.z - l.z); if (q < d) { d = q; l.bowl = o; } } l.k = 0; } }
  for (const l of lampSpots) Object.assign(l, item(l.x, l.y, l.z, l.yaw ?? 0, l.s ?? 1, 1));
  const eye = V(1e9, 0, 0); let shownLamps = -1;
  function hangLamps(dt, camera) {
    for (const l of lampSpots) if (l.bowl) l.k = clamp01(l.k + (l.bowl.state.lit ? dt : -dt * 1.6) / 1.5);
    const on = burning(); since = on ? since + dt : 0; if (on && since < 0.05 && far(esse) > 1e5) since = 9; if (on && far(esse) > 120) since = Math.max(since, 2.3); shift = on ? clamp01((since - 1.2) / 2.5) : 0;
    let key = Math.round(shift * 30); for (const l of lampSpots) { if (l.on === 3) key += 100 * l.lit(); if (l.bowl && l.k > l.wait) key += 1000; }
    if (camera.position.distanceToSquared(eye) < 0.36 && key === shownLamps) return;
    eye.copy(camera.position); shownLamps = key; for (const k in lamps) lamps[k].begin();
    for (const l of lampSpots) {
      const d = Math.hypot(l.x - eye.x, l.z - eye.z); if (d > 62 || !cave.sees(l.x, l.z, 0.5)) continue;
      const lit = l.on === 1 || l.on === 3 && l.lit() || l.on === 2 && (shift > (l.wait ?? 0) * 0.98 || l.bowl && l.k > l.wait * 0.95 + 0.02), near = d < (FEATURES[tier].rockDetail > 1 ? 14 : 7.5);
      lamps[l.chain ? (near ? (lit ? 'hang' : 'hangOff') : lit ? 'far' : 'farOff') : near ? (lit ? 'near' : 'nearOff') : lit ? 'small' : 'smallOff'].push(l, 1);
    }
    for (const k in lamps) lamps[k].end();
  }

  // ── what grew there: crystals, dripstone, ice, mushrooms, snow; places from the level's own scatter
  const grown = { crystals: [], stalagmites: [], icespikes: [], snowdrifts: [], mushrooms: [], rock: [] };
  for (const pool of propsOf(level)?.batch?._pools ?? []) {
    const kind = /^(\w+):/.exec(pool.key ?? '')?.[1]; if (!grown[kind] || kind === 'rock' && !/:s$/.test(pool.key)) continue;
    for (let i = 0; i < pool.matrices.length; i += 16) { const e = _m.fromArray(pool.matrices, i).elements; grown[kind].push({ x: e[12], z: e[14], yaw: Math.atan2(e[8], e[10]), s: Math.hypot(e[0], e[1], e[2]), v: i / 16 }); }
  }
  const work = rockWork(own), crystal = own(crystalMaterial()), at = (o, s, y = H(o.x, o.z) - 0.05) => place(o.x, y, o.z, o.yaw, s), stones = [];
  const lay = (list, material, name, warp) => { const bins = new Map(); for (const e of list) { const p = e.m.elements, k = `${Math.floor(p[12] / 24)}:${Math.floor(p[14] / 24)}`; if (!bins.has(k)) bins.set(k, []); bins.get(k).push(e); } for (const l of bins.values()) { const mesh = new THREE.Mesh(gather(l, warp), material); mesh.name = `real:${name}`; mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true; add(mesh); stones.push(mesh); } };
  const shard = [crystalPart(3, 9), crystalPart(8, 12), crystalPart(15, 7)], ice = [crystalPart(23, 5, true), crystalPart(29, 7, true)], drip = [0, 1, 2].map((k) => dripstone(40 + k, 4 + k, false)), hang = [0, 1, 2].map((k) => dripstone(60 + k, 5 + k, true)), clumps = new Map();
  const gemsOf = of('mine_cart').filter((p) => p.variant === 2).map((p) => ({ x: p.x, z: p.z, yaw: 0, s: 0.4, v: 1, y: 1.1 }));
  const seep = []; { const rnd = makeRandom(9); for (const [x, z, veins] of [[...pois.grotte, 13], [...pois.nische, 8]]) for (let k = 0; k < veins; k++) {          // veins in the walls: a few large ones, small ones around them
    const a = (k + 0.7 * rnd()) / veins * TAU, y = 0.2 + rnd() * 2.4, big = 0.9 + rnd() * 0.9;
    for (let i = 0; i < 4; i++) { const w = atWall(x, z, a + (rnd() - 0.5) * 0.22 * (i ? 1 : 0), 2.15); if (w && Math.hypot(w[0] - x, w[1] - z) < 19) { const at = { x: w[0], z: w[1], yaw: rnd() * 6, s: big * (i ? 0.35 + 0.35 * rnd() : 1), v: Math.floor(rnd() * 3), y: Math.max(0, y + (i ? (rnd() - 0.5) * 1.5 : 0)), a: w[2] }; seep.push(at); if (!i && k % 2) grown.crystals.push({ ...at, lamp: true }); } }
  } }
  lay([...grown.crystals.filter((o) => !o.lamp).map((o) => ({ part: shard[o.v % 3], m: at(o, o.s) })), ...gemsOf.map((o) => ({ part: shard[0], m: at(o, o.s, H(o.x, o.z) + o.y) })), ...seep.map((o) => ({ part: shard[o.v], m: new THREE.Matrix4().compose(V(o.x - Math.sin(o.a) * 0.18, H(o.x, o.z) + o.y, o.z - Math.cos(o.a) * 0.18), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(Math.sin(o.a), 0.25, Math.cos(o.a)).normalize()), V(o.s, o.s, o.s)) })), ...grown.icespikes.map((o) => ({ part: ice[o.v % 2], m: at(o, o.s), extra: 255 }))], crystal, 'crystals');
  for (const [list, r, k, c, h] of [[grown.crystals, 8.5, 1.5, VIOLET, 1.1], [grown.mushrooms, 5.5, 0.30, TEAL, 0.6]]) { clumps.clear(); for (const o of list) { const q = `${Math.floor(o.x / 7)}:${Math.floor(o.z / 7)}`; if (!clumps.has(q)) clumps.set(q, []); clumps.get(q).push(o); } for (const l of clumps.values()) { const x = l.reduce((s, o) => s + o.x, 0) / l.length, z = l.reduce((s, o) => s + o.z, 0) / l.length; glows.push({ x, y: H(x, z) + h, z, r, k: k * Math.min(1.5, 0.5 + 0.22 * l.length), c }); } }
  const rnd = makeRandom(31), drops = [];
  for (const o of grown.stalagmites) { for (let i = 0; i < 2; i++) drops.push({ x: o.x + (rnd() - 0.5) * 2.4 * i, z: o.z + (rnd() - 0.5) * 2.4 * i, yaw: rnd() * 6, s: o.s * (0.7 + rnd() * 0.5), v: Math.floor(rnd() * 3) }); }
  for (const [px, pz, r, n] of [[...pois.grotte, 12, 26], [...pois.nische, 9, 12], [...pois.schacht, 18, 16]]) for (let i = 0; i < n; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r, x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d; if (cave.edge(x, z) < 1.6 && !(Math.hypot(x - 145, z - 383) < 7)) drops.push({ x, z, yaw: rnd() * 6, s: 0.6 + rnd() * 0.9, v: Math.floor(rnd() * 3) }); }
  lay([...grown.stalagmites.map((o) => ({ part: drip[o.v % 3], m: at(o, o.s) })), ...drops.map((o) => ({ part: hang[o.v], m: at(o, o.s, cave.roofAt(o.x, o.z) + 0.95) }))], work.rock[0], 'dripstone');
  lay(grown.snowdrifts.map((o) => ({ part: drift, m: at(o, o.s, H(o.x, o.z)) })), work.floor[0], 'drift', (p, ly, m) => { p.y += H(p.x, p.z) - m.elements[13]; });
  const lumps = [1, 2, 3, 4].map(stonePart); lay(grown.rock.map((o) => ({ part: lumps[o.v % 4], m: at(o, o.s * 0.9, H(o.x, o.z) + 0.02) })), work.rock[0], 'stones');
  const shroom = own(dim(mushroomMaterial())), caps = [0, 1].map((k) => { const c = new Crowd(own(baseGeometry(mushroomPart(31 + k, 6 + k, 7))), shroom, 220, `shrooms${k}`); group.add(c.mesh); meshes.push(c.mesh); c.mesh.geometry.boundingSphere = new THREE.Sphere(V(), 1e5); return c; }), troops = grown.mushrooms.map((o) => ({ ...item(o.x, H(o.x, o.z) - 0.02, o.z, o.yaw, o.s * 0.62), v: o.v % 2 }));
  const bones = of('bonepile'); for (const p of bones) cell(p.x, p.z).add(bonePile(5, true), place(p.x, H(p.x, p.z) - 0.02, p.z, p.yaw, 1.1));

  // ── put the cells together
  const statics = [...cells.values()].map((m) => { const mesh = add(m.build(mat(), 'things5')); withFx(mesh.geometry); return mesh; });

  const seenAt = V(1e9, 0, 0);
  function update(dt, camera) {
    camAt.copy(camera.position); fog.value = G.scene?.fog?.density ?? 0;
    for (const f of steps) f(dt, camera);
    for (const m of movers) if (m.o) m.mesh.visible = !m.gone && far(m.o) < m.reach && cave.sees(m.o.x, m.o.z, 2.5);
    hangLamps(dt, camera);
    if (camera.position.distanceToSquared(seenAt) > 1) { seenAt.copy(camera.position); for (const c of caps) c.begin(); for (const o of troops) { const d = Math.hypot(o.x - camAt.x, o.z - camAt.z); if (d < 34 && cave.sees(o.x, o.z, 1)) caps[o.v].push(o, clamp01((34 - d) / 4) || 0.01); } for (const c of caps) c.end(); }
  }
  update(0, { position: V(1e6, 0, 0) });
  return {
    types: [], flames, glows, haze, update, movers, parts, blazes, lampSpots,
    setTier(name) { tier = name ?? pilotTier(); const m = mat(); for (const s of [...statics, ...movers.map((x) => x.mesh)]) s.material = m; for (const b of blazes) b.setTier?.(); eye.set(1e9, 0, 0); },
    dispose() { for (const id of solid) level.removeCollider?.(id); for (const m of meshes) m.removeFromParent(); for (const b of blazes) b.dispose?.(); },
  };
}
const drift = driftPart();
