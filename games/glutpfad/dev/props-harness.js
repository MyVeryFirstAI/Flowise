// Harness for the [props] module. URL params:
//   mode=level|zoo   level: the sandbox chapter through the real buildLevel · zoo: every prop type laid out in rows
//   biome=<id>       override the biome · env=<preset> (default dusk) · quality=low|medium|high · plain=1 (no sky/postfx)
// API: window.__props (see the bottom of this file). Driven by tools/dev-props.mjs.
import * as THREE from '../src/three.js';
import { G } from '../src/core/ctx.js';
import { PROP_TYPES, OBJECT_TYPES, SCATTER_TYPES, SINGLE_PROPS, LINE_PROPS, TREE_SPECIES, PICKUP_KINDS } from '../src/story/schema.js';
import { buildLevel } from '../src/world/level.js';
import { PROP_BUILDERS, createPickup } from '../src/world/props.js';
import { STRUCTURES } from '../src/world/props/structures.js';
import { createRenderer } from '../src/render/renderer.js';
import { createSky } from '../src/render/sky.js';
import { createFx } from '../src/render/particles.js';
import sandbox from '../src/story/chapters/ch00_sandbox.js';

const q = new URLSearchParams(location.search);
const hud = document.getElementById('hud');
const errors = [];
addEventListener('error', (e) => errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));

const mode = q.get('mode') ?? 'level';
const biome = q.get('biome');
G.settings = { quality: q.get('quality') ?? 'medium' };

// ---- zoo chapter ---------------------------------------------------------------------------
/** Rows of the zoo: every prop type (and variant) once. Returns {chapter, rows:[{name, z, x0, x1}]}. */
function makeZoo() {
  const props = [], rows = [];
  const X0 = 26, X1 = 274, PATH = [140, 160];
  let z = 44;
  const row = (name, depth, items) => {
    let x = X0, first = x;
    const begin = z;
    for (const it of items) {
      const w = it.w ?? 6;
      if (x + w > X1) { rows.push({ name, z, x0: first, x1: x }); z += depth; x = X0; first = x; }
      if (x < PATH[1] && x + w > PATH[0]) x = PATH[1] + 2;        // keep the path free
      it.put(x + w / 2, z);
      x += w;
    }
    rows.push({ name, z, x0: first, x1: x });
    z += depth;
    return begin;
  };
  const single = (type, variant, w, extra = {}) => ({ w, put: (x, zz) => props.push({ type, at: [x, zz], variant, ...extra }) });

  const variantsOf = (type) => STRUCTURES[type]?.variants ?? 1;
  const all = (type, w) => Array.from({ length: variantsOf(type) }, (_, v) => single(type, v, w));

  row('buildings', 26, [...all('house', 15), ...all('hut', 10), ...all('barn', 16), ...all('windmill', 16), ...all('watchtower', 10), ...all('tower', 12)]);
  row('village', 14, [...all('well', 7), ...all('haystack', 6), ...all('market_stall', 7), ...all('signpost', 4), ...all('lantern_post', 4), ...all('torch', 3),
    ...all('banner', 4), ...all('tent', 7), ...all('crate', 4), ...all('barrel', 4), ...all('boat', 6), ...all('dock', 7)]);
  row('craft', 14, [...all('forge', 8), ...all('anvil', 4), ...all('mine_support', 8), ...all('mine_cart', 5), ...all('cage', 5), ...all('stairs', 9), ...all('bonepile', 5)]);
  row('monuments', 18, [...all('statue', 7), ...all('obelisk', 6), ...all('altar', 8), ...all('throne', 9), ...all('pillar', 5), ...all('ruin_pillar', 7),
    ...all('ruin_wall', 13), ...all('ruin_arch', 11)]);
  row('monuments2', 24, [...all('ruin_tower', 14), ...all('moonwell', 10), ...all('elven_platform', 15), ...all('ice_pillar', 7), single('rock', 0, 7), single('rock', 1, 7),
    single('elven_tree', 0, 26)]);
  row('trees', 22, TREE_SPECIES.flatMap((species) => [0, 1].map(() => ({ w: 14, put: (x, zz) => props.push({ type: 'tree', at: [x, zz], species }) }))));
  row('scatter', 24, SCATTER_TYPES.map((type) => ({ w: 22, put: (x, zz) => props.push({ type, at: [x, zz], r: type === 'forest' ? 10 : 8, density: type === 'forest' ? 1.4 : 1.6 }) })));
  row('lines', 16, LINE_PROPS.map((type) => ({ w: 26, put: (x, zz) => props.push({ type, from: [x - 10, zz], to: [x + 10, zz + (type === 'cliff' ? 0 : 3)] }) })));
  const objZ = row('objects', 22, [
    { w: 22, put: (x, zz) => props.push({ type: 'beacon', id: 'beacon', at: [x, zz] }) },
    { w: 20, put: (x, zz) => props.push({ type: 'gate', id: 'gate', at: [x, zz] }, { type: 'palisade', from: [x - 9, zz], to: [x - 4, zz] }, { type: 'palisade', from: [x + 4, zz], to: [x + 9, zz] }) },
    { w: 26, put: (x, zz) => props.push({ type: 'bridge', id: 'bridge', at: [x, zz], rot: Math.PI / 2 }) },
    { w: 8, put: (x, zz) => props.push({ type: 'door', id: 'door', at: [x, zz] }) },
    { w: 10, put: (x, zz) => props.push({ type: 'barricade', id: 'barricade', at: [x, zz] }) },
    { w: 5, put: (x, zz) => props.push({ type: 'chest', id: 'chest', at: [x, zz], loot: { gold: 20 } }) },
    { w: 5, put: (x, zz) => props.push({ type: 'chest', id: 'chest2', at: [x, zz], loot: { item: 'ring_glimmer' } }) },
    { w: 4, put: (x, zz) => props.push({ type: 'lever', id: 'lever', at: [x, zz] }) },
    { w: 4, put: (x, zz) => props.push({ type: 'brazier', id: 'brazier', at: [x, zz] }) },
    { w: 4, put: (x, zz) => props.push({ type: 'brazier', id: 'brazier2', at: [x, zz], variant: 1 }) },
    { w: 5, put: (x, zz) => props.push({ type: 'shrine', id: 'shrine', at: [x, zz] }) },
    { w: 6, put: (x, zz) => props.push({ type: 'lorestone', id: 'lore', at: [x, zz], text: 'Wer das Feuer hütet, hütet den Morgen.' }) },
    { w: 7, put: (x, zz) => props.push({ type: 'campfire', id: 'campfire', at: [x, zz], lit: false }) },
    ...[0, 1, 2].map((v) => ({ w: 7, put: (x, zz) => props.push({ type: 'cart', id: `cart${v}`, at: [x, zz], variant: v, rot: 0.9 }) })),
    ...PICKUP_KINDS.map((kind) => ({ w: 3, put: (x, zz) => props.push({ type: 'pickup', id: `pick_${kind}`, kind, at: [x, zz] }) })),
  ]);
  const size = [300, z + 30];
  const chapter = {
    id: 'zoo', index: -2, title: 'Zoo', env: { preset: q.get('env') ?? 'dusk' },
    terrain: { size, cell: 2, seed: 5, biome: biome ?? 'meadow', path: [[150, 18], [150, size[1] - 18]],
      corridor: { width: 256, wall: 10, roughness: 0 }, clearings: [], relief: 0,
      water: { level: -2, pools: [{ at: [48, objZ + 44], r: 9 }] } },
    pois: { start: [150, 24] },
    props,
  };
  // reeds want water: move the reeds patch to the pool
  for (const p of props) if (p.type === 'reeds') { p.at = [48, objZ + 44]; p.r = 13; }
  return { chapter, rows };
}

function makeLevelChapter() {
  const ch = structuredClone(sandbox);
  if (biome) ch.terrain.biome = biome;
  if (q.get('env')) ch.env = { preset: q.get('env') };
  // extra dressing so the level views show more of the prop set than the bare fixture
  if (q.get('dress') !== '0') {
    ch.props.push(
      { type: 'house', at: [92, 40], rot: 1.2, variant: 0 }, { type: 'house', at: [128, 44], rot: -1.3, variant: 1 },
      { type: 'well', at: [114, 44] }, { type: 'lantern_post', at: [107, 34], rot: 1.5 }, { type: 'signpost', at: [113, 30] },
      { type: 'fence', from: [84, 50], to: [98, 52] }, { type: 'haystack', at: [86, 46] }, { type: 'crate', at: [120, 40], variant: 2 },
      { type: 'barrel', at: [96, 45], variant: 1 }, { type: 'banner', at: [97, 146], rot: 3.14 }, { type: 'banner', at: [107, 146], rot: 3.14, variant: 0 },
      { type: 'bushes', at: [95, 95], r: 26, density: 0.8 }, { type: 'flowers', at: [118, 70], r: 16, density: 0.8 },
      { type: 'grassfield', at: [118, 105], r: 34, density: 1 }, { type: 'grassfield', at: [105, 150], r: 30, density: 0.8 },
      { type: 'grassfield', at: [110, 235], r: 36, density: 0.8 }, { type: 'reeds', at: [80, 120], r: 17, density: 1 },
      { type: 'forest', at: [150, 190], r: 40, density: 0.8, species: 'birch' }, { type: 'forest', at: [60, 190], r: 40, density: 0.8, species: 'oak' },
      { type: 'forest', at: [110, 275], r: 45, density: 0.7, species: 'pine' }, { type: 'boulders', at: [130, 160], r: 30, density: 0.7 },
      { type: 'rocks', at: [100, 200], r: 30, density: 0.6 }, { type: 'mushrooms', at: [168, 150], r: 12, density: 1 },
      { type: 'deadwood', at: [150, 120], r: 30, density: 0.8 }, { type: 'stumps', at: [80, 80], r: 30, density: 0.7 },
      { type: 'ruin_pillar', at: [100, 252], variant: 0 }, { type: 'ruin_pillar', at: [122, 252], variant: 1 }, { type: 'ruin_wall', at: [128, 232], rot: 1.4 },
      { type: 'torch', at: [104, 196] }, { type: 'torch', at: [112, 196] }, { type: 'shrine', id: 'shrine1', at: [176, 164], rot: -2.2 },
    );
  }
  return { chapter: ch, rows: [] };
}

// ---- systems -------------------------------------------------------------------------------
const renderer = createRenderer();
renderer.init(document.getElementById('game'));
const sky = createSky();
const fx = createFx();
const scene = G.scene, camera = G.camera;
G.player = { pos: new THREE.Vector3() };
G.profile = { gold: 0, potions: 0, inventory: [] };
const toasts = [];
G.ui = { toast: (t) => toasts.push(t), bark: (l) => toasts.push(l.text) };

const { chapter, rows } = mode === 'zoo' ? makeZoo() : makeLevelChapter();
renderer.applyEnv(chapter.env ?? { preset: 'dusk' }, 0);
const t0 = performance.now();
let level = await buildLevel(chapter, { onProgress: (p, label) => { hud.textContent = `${label} ${(p * 100) | 0} %`; } });
const buildMs = performance.now() - t0;
G.level = level;
G.chapter = chapter;

// ---- camera --------------------------------------------------------------------------------
const focus = new THREE.Vector3();
function cam(px, py, pz, tx, ty, tz, relative = true) {
  const gy = relative ? level.heightAt(px, pz) : 0, ty0 = relative ? level.heightAt(tx, tz) : 0;
  camera.position.set(px, gy + py, pz);
  camera.lookAt(tx, ty0 + ty, tz);
  camera.updateMatrixWorld();
  focus.set(tx, ty0, tz);
  G.player.pos.copy(focus);
}
/** Orbit view: look at (x, ground + lift, z) from `dist` metres away; yaw is the viewing direction. */
function view(x, z, yaw = 0, pitch = 0.2, dist = 8, lift = 1.5) {
  const cp = Math.cos(pitch), gy = level.heightAt(x, z);
  let px = x - Math.sin(yaw) * cp * dist, pz = z - Math.cos(yaw) * cp * dist, py = gy + lift + Math.sin(pitch) * dist;
  py = Math.max(py, level.heightAt(px, pz) + 0.5);
  camera.position.set(px, py, pz);
  camera.lookAt(x, gy + lift, z);
  camera.updateMatrixWorld();
  focus.set(x, gy, z);
  G.player.pos.copy(focus);
}

function update(dt) {
  G.time += dt;
  sky.update(dt, focus);
  level.update(dt);
  fx.update(dt);
}
function frame(dt = 1 / 30, n = 1) {
  for (let i = 0; i < n - 1; i++) update(dt);
  update(dt);
  renderer.render(dt);
  const s = renderer.stats;
  if (q.get('hud') !== '0') hud.textContent = `${mode} ${chapter.terrain.biome} · ${s.calls} calls · ${(s.triangles / 1000).toFixed(1)}k tris`;
  return { calls: s.calls, triangles: s.triangles };
}

/** Draw calls and triangles caused by the props (difference with the props group hidden), with and without shadows. */
function propCost() {
  const group = level.props.group, three = renderer.three;
  const measure = () => { frame(1 / 60); const s = renderer.stats; return { calls: s.calls, triangles: s.triangles }; };
  const withProps = measure();
  group.visible = false;
  const without = measure();
  group.visible = true;
  three.shadowMap.enabled = false;
  const noShadow = measure();
  group.visible = false;
  const noShadowWithout = measure();
  group.visible = true;
  three.shadowMap.enabled = true;
  frame(1 / 60);
  return {
    total: withProps,
    props: { calls: withProps.calls - without.calls, triangles: withProps.triangles - without.triangles },
    propsMainPass: { calls: noShadow.calls - noShadowWithout.calls, triangles: noShadow.triangles - noShadowWithout.triangles },
  };
}

/** Walk a probe from a to b through level.resolveMove; returns the end position. */
function walk(ax, az, bx, bz, radius = 0.4, step = 0.12) {
  const pos = new THREE.Vector3(ax, level.heightAt(ax, az), az);
  const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / step);
  for (let i = 0; i < n; i++) level.resolveMove(pos, radius, (bx - ax) / n, (bz - az) / n);
  return { x: pos.x, z: pos.z, reached: Math.hypot(pos.x - bx, pos.z - bz) < 0.6 };
}

function settle(seconds) { for (let t = 0; t < seconds; t += 0.05) update(0.05); }

async function runTests() {
  const out = { ok: true, checks: {} };
  const check = (name, pass, info) => { out.checks[name] = { pass: !!pass, info }; if (!pass) out.ok = false; };
  const o = level.objects;
  check('registry covers PROP_TYPES', PROP_TYPES.every((t) => typeof PROP_BUILDERS[t] === 'function'), PROP_TYPES.filter((t) => typeof PROP_BUILDERS[t] !== 'function'));
  check('object shape', Object.values(o).every((x) => x.id && x.type && x.group?.isObject3D && Number.isFinite(x.x) && Number.isFinite(x.z)
    && x.state && typeof x.setState === 'function' && x.interactRadius > 0 && 'prompt' in x && 'onInteract' in x), Object.keys(o).length);
  settle(0.6);            // leave the warm-up window so state changes animate
  const across = (obj, d = 5, along = false) => {
    const sx = along ? Math.cos(obj.yaw) : Math.sin(obj.yaw), sz = along ? -Math.sin(obj.yaw) : Math.cos(obj.yaw);
    return walk(obj.x - sx * d, obj.z - sz * d, obj.x + sx * d, obj.z + sz * d);
  };
  // in tunnel biomes the terrain keeps the corridor narrow: zoo objects then stand inside rock and cannot be walked
  const walkable = (obj) => obj && level.edgeDistance(obj.x, obj.z) < -4;
  const gate = o.gate ?? o.gate1;
  if (walkable(gate)) {
    gate.setState({ open: false }); settle(2.2);
    check('gate closed blocks', !across(gate).reached, across(gate));
    gate.setState({ open: true }); settle(2.2);
    check('gate open passes', across(gate).reached, across(gate));
    check('gate open: path found', !!level.findPath({ x: gate.x, z: gate.z - 6 }, { x: gate.x, z: gate.z + 6 }));
    gate.setState({ open: false }); settle(2.2);
    const path = level.findPath({ x: gate.x, z: gate.z - 6 }, { x: gate.x, z: gate.z + 6 });
    check('gate closed again blocks', !across(gate).reached, { pathLen: path?.length ?? null });
  }
  const bridge = o.bridge ?? o.bridge1;
  if (walkable(bridge)) {
    bridge.setState({ down: true }); settle(3.6);
    check('bridge down passes', across(bridge, 9).reached, across(bridge, 9));
    bridge.setState({ down: false }); settle(3.6);
    check('bridge raised blocks', !across(bridge, 9).reached, across(bridge, 9));
    bridge.setState({ down: true }); settle(3.6);
    check('bridge surface is wood', level.surfaceAt(bridge.x, bridge.z) === 'wood', level.surfaceAt(bridge.x, bridge.z));
  }
  if (o.door) {
    check('door closed blocks', !across(o.door, 3).reached);
    o.door.onInteract(G.player); settle(1.2);
    check('door open passes', across(o.door, 3).reached && o.door.state.open === true && o.door.prompt === null);
  }
  if (o.barricade) {
    check('barricade blocks', !across(o.barricade, 3).reached);
    o.barricade.setState({ broken: true }); settle(0.8);
    check('barricade broken passes', across(o.barricade, 3).reached);
  }
  const chest = o.chest ?? o.chest1;
  if (chest) {
    const gold = G.profile.gold;
    chest.onInteract(G.player); settle(1);
    check('chest opens and grants loot', chest.state.open && chest.prompt === null && G.profile.gold > gold, { gold: G.profile.gold, toast: toasts.at(-1) });
  }
  const lore = o.lore ?? o.lore1;
  if (lore) { lore.onInteract(G.player); settle(1.6); check('lorestone read shows text', lore.state.read && toasts.includes(lore.text), toasts.at(-1)); }
  for (const id of ['beacon', 'beacon1', 'brazier', 'br1', 'campfire', 'fire1', 'shrine', 'shrine1', 'lever', 'lever1']) {
    const x = o[id];
    if (!x) continue;
    const key = { beacon: 'lit', brazier: 'lit', campfire: 'lit', shrine: 'active', lever: 'on' }[x.type];
    x.setState({ [key]: true }); settle(3.6);
    check(`${id} ${key}`, x.state[key] === true);
  }
  // runtime pickup
  const spot = level.pos('start');
  const before = Object.keys(level.objects).length;
  const pick = createPickup(level, 'harz', spot.x + 3, spot.z + 3);
  check('createPickup registers', !!pick && level.objects[pick.id] === pick && pick.type === 'pickup' && pick.state.taken === false);
  G.player.pos.set(spot.x + 3, level.heightAt(spot.x + 3, spot.z + 3), spot.z + 3);
  settle(0.6);
  check('pickup taken on touch and removed', pick.taken === true && pick.state.taken === true && Object.keys(level.objects).length === before, { taken: pick.taken });
  // trees block, grass does not
  const stats = level.props.stats;
  check('stats', stats.instances > 0 && stats.colliders > 0, stats);
  check('no console errors', errors.length === 0, errors);
  return out;
}

/** Rebuild the level twice: same result (determinism) and no leaked GPU objects after dispose. */
async function runLifecycle() {
  const info = renderer.three.info.memory;
  const sig = (lv) => ({ colliders: lv.props.stats.colliders, instances: lv.props.stats.instances, tris: Math.round(lv.props.stats.triangles), first: lv.props.colliders[5] });
  const a = sig(level);
  level.dispose();
  frame(1 / 60);
  const afterDispose = { geometries: info.geometries, textures: info.textures };
  level = await buildLevel(chapter);
  G.level = level;
  const b = sig(level);
  frame(1 / 60);
  const rebuilt = { geometries: info.geometries, textures: info.textures };
  level.dispose();
  frame(1 / 60);
  const afterSecond = { geometries: info.geometries, textures: info.textures };
  level = await buildLevel(chapter);
  G.level = level;
  frame(1 / 60);
  return { deterministic: JSON.stringify(a) === JSON.stringify(b), a, b, afterDispose, rebuilt, afterSecond, leak: afterSecond.geometries - afterDispose.geometries };
}

/** Triangles and mesh counts per prop model: whole level, or only what the camera draws (`visibleOnly`). */
function breakdown(visibleOnly = false) {
  const out = {};
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  level.props.group.traverse((m) => {
    if (!m.isMesh) return;
    if (visibleOnly) {
      for (let p = m; p; p = p.parent) if (!p.visible) return;
      if (m.frustumCulled && !frustum.intersectsObject(m)) return;
    }
    const key = m.name.replace(/:\d+$/, '');
    const tris = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1);
    const e = out[key] ??= { meshes: 0, instances: 0, tris: 0 };
    e.meshes++; e.instances += m.isInstancedMesh ? m.count : 1; e.tris += Math.round(tris);
  });
  return out;
}

window.__props = {
  breakdown,
  G, THREE, errors, toasts, renderer, sky, fx, chapter, rows, mode, buildMs,
  get level() { return level; },
  cam, view, frame, update, settle, propCost, walk, runTests, runLifecycle,
  setState(id, patch) { level.objects[id]?.setState(patch); },
  /** Switch every interactive object on or off. */
  activate(on) {
    const key = { beacon: 'lit', brazier: 'lit', campfire: 'lit', lever: 'on', shrine: 'active', lorestone: 'read', gate: 'open', door: 'open', chest: 'open', barricade: 'broken' };
    for (const o of Object.values(level.objects)) if (key[o.type]) o.setState({ [key[o.type]]: on });
    if (level.objects.bridge) level.objects.bridge.setState({ down: !on });
  },
  setEnv(env) { renderer.applyEnv(typeof env === 'string' ? { preset: env } : env, 0); },
  stats() { return { ...level.props.stats, levelBuildMs: buildMs, level: level.stats }; },
  types: { PROP_TYPES, OBJECT_TYPES, SCATTER_TYPES, SINGLE_PROPS, LINE_PROPS },
};

const start = level.pos('start');
view(start.x, start.z + 10, 0, 0.15, 10);
if (q.get('manual') === '1') frame(1 / 30, 2);
else {
  let last = performance.now();
  const loop = (now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; frame(dt); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  // simple fly controls for manual inspection: WASD + QE, drag to look
  const keys = new Set();
  let yaw = 0, pitch = -0.1;
  addEventListener('keydown', (e) => keys.add(e.code));
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('mousemove', (e) => { if (e.buttons) { yaw -= e.movementX * 0.004; pitch = Math.max(-1.4, Math.min(1.4, pitch - e.movementY * 0.004)); } });
  setInterval(() => {
    const sp = keys.has('ShiftLeft') ? 1.2 : 0.3, f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), r = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const u = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    if (!f && !r && !u && !keys.size) return;
    camera.position.x += (Math.sin(yaw) * f - Math.cos(yaw) * r) * sp; camera.position.z += (Math.cos(yaw) * f + Math.sin(yaw) * r) * sp; camera.position.y += u * sp;
    camera.rotation.set(pitch, yaw + Math.PI, 0, 'YXZ');
    G.player.pos.copy(camera.position);
  }, 16);
}
window.__props.ready = true;
