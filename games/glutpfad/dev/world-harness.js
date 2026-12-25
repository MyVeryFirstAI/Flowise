// Harness for the [world] module. URL params:
//   biome=<id>      rebuild the sandbox layout with another biome (meadow … citadel)
//   big=1           use a 320x420 map (timing test)
//   bare=1          leave out all props: the terrain checks need the closed gate and the raised bridge gone
//   garbage=1       skip the normal level; window.__world.runGarbage() builds odd chapter data instead
// dev/world-mock.html loads the same harness with materials.js swapped for a null-texture mock (import map).
//   view=top|chase  initial camera; at=<poi>; yaw=<rad>
import * as THREE from '../src/three.js';
import { G } from '../src/core/ctx.js';
import { buildLevel } from '../src/world/level.js';
import sandbox from '../src/story/chapters/ch00_sandbox.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c');
const hud = document.getElementById('hud');

const ENVS = {
  meadow:   { sky: 0x6b5a58, fog: 0x4a4350, density: 0.011, sun: 0xffb27a, sunI: 2.6, sunDir: [-0.55, 0.42, -0.4], hemiSky: 0x7a86a8, hemiGround: 0x3a3028, hemiI: 0.9 },
  forest:   { sky: 0x1a2430, fog: 0x141c26, density: 0.02, sun: 0x9db8ff, sunI: 1.5, sunDir: [0.3, 0.8, 0.2], hemiSky: 0x44557a, hemiGround: 0x1a1c18, hemiI: 0.8 },
  marsh:    { sky: 0x67706a, fog: 0x59625c, density: 0.028, sun: 0xd8dccb, sunI: 1.3, sunDir: [0.2, 0.7, 0.4], hemiSky: 0x9aa6a0, hemiGround: 0x3a3a2c, hemiI: 1.1 },
  highland: { sky: 0x8a8f98, fog: 0x7a808a, density: 0.009, sun: 0xfff0d8, sunI: 2.4, sunDir: [0.5, 0.6, -0.3], hemiSky: 0xa8b4c8, hemiGround: 0x4a4436, hemiI: 1.0 },
  mine:     { sky: 0x050506, fog: 0x0a0a0d, density: 0.02, sun: 0x8090b0, sunI: 0.0, sunDir: [0.2, 1, 0.1], hemiSky: 0x566078, hemiGround: 0x3a2c20, hemiI: 1.1 },
  mountain: { sky: 0x59616e, fog: 0x555d6a, density: 0.012, sun: 0xdfe8ff, sunI: 2.0, sunDir: [-0.4, 0.5, 0.5], hemiSky: 0x9aa8c0, hemiGround: 0x3c3c40, hemiI: 1.0 },
  ruins:    { sky: 0x5c5456, fog: 0x4c4648, density: 0.014, sun: 0xffc9a0, sunI: 2.0, sunDir: [0.6, 0.35, 0.2], hemiSky: 0x8a8a9a, hemiGround: 0x3a3430, hemiI: 0.9 },
  grove:    { sky: 0x1c2a3a, fog: 0x1a2a34, density: 0.014, sun: 0xa8d0ff, sunI: 1.7, sunDir: [-0.3, 0.75, 0.3], hemiSky: 0x5a7a9a, hemiGround: 0x1c2a22, hemiI: 0.9 },
  waste:    { sky: 0xa9b4c2, fog: 0x9aa6b6, density: 0.016, sun: 0xeef4ff, sunI: 1.8, sunDir: [0.4, 0.45, -0.5], hemiSky: 0xc0ccdc, hemiGround: 0x6a7482, hemiI: 1.1 },
  citadel:  { sky: 0x2a2026, fog: 0x241c22, density: 0.013, sun: 0xff9a6a, sunI: 2.2, sunDir: [0.5, 0.25, 0.6], hemiSky: 0x6a5a6a, hemiGround: 0x2a2224, hemiI: 0.8 },
};

function makeChapter() {
  const ch = structuredClone(sandbox);
  if (params.get('bare')) ch.props = [];
  const biome = params.get('biome');
  if (biome) ch.terrain.biome = biome;
  if (biome === 'mountain') ch.terrain.relief = 7;
  if (params.get('big')) {
    const sx = 320 / 220, sz = 420 / 300;
    const scale = (p) => [Math.round(p[0] * sx), Math.round(p[1] * sz)];
    const t = ch.terrain;
    t.size = [320, 420];
    t.path = t.path.map(scale);
    t.branches = t.branches.map((b) => b.map(scale));
    t.water.pools.forEach((p) => { p.at = scale(p.at); });
    for (const k of Object.keys(ch.pois)) ch.pois[k] = scale(ch.pois[k]);
  }
  return ch;
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.2, 900);
G.scene = scene;
G.camera = camera;
G.renderer = { three: renderer, quality: params.get('quality') || 'medium' };

const chapter = makeChapter();
const env = ENVS[chapter.terrain.biome] ?? ENVS.meadow;
scene.background = new THREE.Color(env.sky);
scene.fog = new THREE.FogExp2(env.fog, env.density);
const hemi = new THREE.HemisphereLight(env.hemiSky, env.hemiGround, env.hemiI);
scene.add(hemi);
const sun = new THREE.DirectionalLight(env.sun, env.sunI);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = sun.shadow.camera.bottom = -40;
sun.shadow.camera.right = sun.shadow.camera.top = 40;
sun.shadow.camera.far = 260;
sun.shadow.bias = -0.0015;
scene.add(sun, sun.target);
const torch = new THREE.PointLight(0xffa860, chapter.terrain.biome === 'mine' ? 220 : 0, 70, 1.5);
scene.add(torch);

// Player proxy for scale.
const proxy = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.0, 4, 10), new THREE.MeshStandardMaterial({ color: 0xb9a070, roughness: 0.7 }));
proxy.castShadow = true;
scene.add(proxy);

const progressLog = [];
const level = await buildLevel(chapter, { onProgress: (p, label) => { progressLog.push([p, label]); hud.textContent = `${label} ${(p * 100) | 0} %`; } });
G.level = level;
G.chapter = chapter;

const focus = new THREE.Vector3();
const view = { mode: 'chase', yaw: 0, pitch: 0.3, dist: 6.5, height: 400 };
function setFocus(at) { const p = level.pos(at); focus.set(p.x, p.y, p.z); }
function setView(mode, opts = {}) {
  view.mode = mode;
  Object.assign(view, opts);
  if (opts.at !== undefined) setFocus(opts.at);
}
function applyCamera() {
  const sd = env.sunDir;
  sun.position.set(focus.x + sd[0] * 120, focus.y + sd[1] * 120, focus.z + sd[2] * 120);
  sun.target.position.copy(focus);
  proxy.position.set(focus.x, level.heightAt(focus.x, focus.z) + 0.9, focus.z);
  torch.position.set(focus.x + 1.2, proxy.position.y + 2.4, focus.z - 1.2);
  if (view.mode === 'top') {
    camera.fov = 40;
    camera.position.set(level.size[0] / 2, view.height, level.size[1] / 2 + 0.01);
    camera.up.set(0, 0, -1);
    camera.lookAt(level.size[0] / 2, 0, level.size[1] / 2);
    scene.fog.density = 0.0006;
  } else {
    camera.fov = 58;
    camera.up.set(0, 1, 0);
    scene.fog.density = env.density;
    const cp = Math.cos(view.pitch);
    const dir = new THREE.Vector3(Math.sin(view.yaw) * cp, -Math.sin(view.pitch), Math.cos(view.yaw) * cp);
    const target = new THREE.Vector3(focus.x, level.heightAt(focus.x, focus.z) + 1.5, focus.z);
    let dist = view.dist;
    const hit = level.raycast(target, dir.clone().negate(), dist + 0.4);
    if (hit) dist = Math.max(0.6, hit.dist - 0.4);
    camera.position.copy(target).addScaledVector(dir, -dist);
    const ground = level.heightAt(camera.position.x, camera.position.z) + 0.35;
    if (camera.position.y < ground) camera.position.y = ground;
    camera.lookAt(target);
  }
  camera.updateProjectionMatrix();
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
}
addEventListener('resize', resize);
resize();

function frame(dt = 0.016) {
  level.update(dt);
  applyCamera();
  renderer.render(scene, camera);
  const i = renderer.info.render;
  hud.textContent = `${chapter.terrain.biome} ${level.size.join('x')} · build ${level.stats.buildMs.toFixed(0)} ms · tris total ${level.stats.triangles}`
    + ` · frame: ${i.calls} calls, ${i.triangles} tris\nfocus ${focus.x.toFixed(1)}, ${focus.z.toFixed(1)} · surface ${level.surfaceAt(focus.x, focus.z)}`;
  return { calls: i.calls, triangles: i.triangles };
}

/** Draw the nav grid (walkable = green), path, pois and colliders to a 2D canvas for visual inspection. */
function drawNav(scale = 3) {
  const nav = level.nav, cv = document.getElementById('nav');
  cv.width = nav.cols; cv.height = nav.rows;
  cv.style.display = 'block';
  cv.style.width = `${nav.cols * scale}px`;
  cv.style.height = `${nav.rows * scale}px`;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(nav.cols, nav.rows);
  nav._components();
  for (let i = 0; i < nav.walk.length; i++) {
    const c = i % nav.cols, r = (i / nav.cols) | 0;
    const x = (c + 0.5) * nav.cell, z = (r + 0.5) * nav.cell;
    const h = level.heightAt(x, z), shade = Math.max(0, Math.min(255, 60 + h * 5));
    let col = [shade * 0.5, shade * 0.5, shade * 0.55];
    if (nav.walk[i]) col = nav.comp[i] === nav.componentAt(level.pathPoints[0].x, level.pathPoints[0].z) ? [40, 150 + shade * 0.3, 60] : [200, 60, 200];
    else if (nav.base[i]) col = [220, 150, 40];
    if (level.waterDepthAt(x, z) > 0.05) col = [40, 90, level.waterDepthAt(x, z) > 0.9 ? 255 : 170];
    img.data.set([col[0], col[1], col[2], 255], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
  for (const line of [level.pathPoints, ...level.branches]) {
    ctx.beginPath();
    line.forEach((p, k) => (k ? ctx.lineTo(p.x / nav.cell, p.z / nav.cell) : ctx.moveTo(p.x / nav.cell, p.z / nav.cell)));
    ctx.stroke();
  }
  ctx.fillStyle = '#ff0';
  for (const p of Object.values(level.pois)) ctx.fillRect(p.x / nav.cell - 1, p.z / nav.cell - 1, 3, 3);
}

/** Automated checks; returns a plain report object. */
function runTests() {
  const report = { ok: true, failures: [], timings: { ...level.stats }, progressSteps: progressLog.length };
  const fail = (msg) => { report.ok = false; report.failures.push(msg); };
  const T = level.terrain, start = level.pathPoints[0];

  // 1. whole path + branches + pois reachable
  const pathLen = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0), 0);
  let t0 = performance.now();
  const full = level.findPath(start, level.pathPoints.at(-1));
  report.fullPathMs = performance.now() - t0;
  if (!full) fail('main path start→end not reachable'); else report.fullPath = { points: full.length, length: +pathLen(full).toFixed(1) };
  for (let i = 1; i < level.pathPoints.length; i++) if (!level.findPath(start, level.pathPoints[i])) fail(`path point ${i} unreachable`);
  level.branches.forEach((b, k) => b.forEach((p, i) => { if (!level.findPath(start, p)) fail(`branch ${k} point ${i} unreachable`); }));
  for (const [name, p] of Object.entries(level.pois)) if (!level.findPath(start, p)) fail(`poi ${name} unreachable`);
  // every metre of every polyline must be walkable
  for (const line of [level.pathPoints, ...level.branches]) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
      for (let s = 0; s <= n; s++) {
        const x = a.x + (b.x - a.x) * s / n, z = a.z + (b.z - a.z) * s / n;
        if (!level.isWalkable(x, z)) { fail(`path sample ${x.toFixed(1)},${z.toFixed(1)} not walkable (block ${T.blockAt(x, z).toFixed(2)})`); break; }
      }
    }
  }
  // returned paths stay on walkable ground
  if (full) for (let i = 0; i < full.length - 1; i++) if (!level.nav.walkableLine(full[i].x, full[i].z, full[i + 1].x, full[i + 1].z)) fail('smoothed path crosses blocked cells');

  // 2. points outside the corridor are unreachable
  const rng = level.rng;
  let outside = 0, outsideReached = 0, nullMs = 0;
  for (let i = 0; i < 4000 && outside < 300; i++) {
    const x = rng() * level.size[0], z = rng() * level.size[1];
    if (level.edgeDistance(x, z) < 6) continue;
    outside++;
    t0 = performance.now();
    const p = level.findPath(start, { x, z });
    nullMs += performance.now() - t0;
    if (p) { const e = p.at(-1); if (level.edgeDistance(e.x, e.z) > 3) outsideReached++; }
    if (level.isWalkable(x, z)) outsideReached++;
  }
  report.outside = { tested: outside, reached: outsideReached, avgMs: +(nullMs / Math.max(1, outside)).toFixed(4) };
  if (outsideReached) fail(`${outsideReached} outside points reachable/walkable`);
  if (outside < 50) fail('too few outside samples');

  // 3. movement fuzz: random walkers never leave walkable ground, never enter colliders, never produce NaN
  const ids = [];
  for (let i = 0; i < 60; i++) {
    const p = level.randomPointNear(start.x, start.z, 60);
    ids.push(level.addCollider(i % 3 ? { x: p.x, z: p.z, r: 0.4 + rng() * 1.2 } : { x1: p.x, z1: p.z, x2: p.x + rng.range(-8, 8), z2: p.z + rng.range(-8, 8), thick: 0.5 }));
  }
  const pos = new THREE.Vector3();
  let fuzzSteps = 0, worstBlock = -Infinity, worstPen = 0, stuck = 0;
  t0 = performance.now();
  for (let a = 0; a < 150; a++) {
    const sp = level.randomPointNear(start.x + rng.range(-10, 10), start.z + rng.range(0, 120), 25);
    if (!level.isWalkable(sp.x, sp.z, 0.45)) continue;
    pos.set(sp.x, sp.y, sp.z);
    const radius = 0.45;
    let heading = rng() * Math.PI * 2, travelled = 0;
    for (let s = 0; s < 500; s++) {
      if (s % 40 === 0) heading = rng() * Math.PI * 2;
      const sp2 = s % 97 === 0 ? 6 : rng.range(0.05, 0.7);
      const px = pos.x, pz = pos.z;
      level.resolveMove(pos, radius, Math.sin(heading) * sp2, Math.cos(heading) * sp2);
      travelled += Math.hypot(pos.x - px, pos.z - pz);
      fuzzSteps++;
      if (!Number.isFinite(pos.x + pos.y + pos.z)) { fail('NaN position'); break; }
      const b = T.blockAt(pos.x, pos.z);
      if (b > worstBlock) worstBlock = b;
      level.collision.query(pos.x - 3, pos.z - 3, pos.x + 3, pos.z + 3, (c) => {
        const pen = radius - level.collision.constructor.distance(c, pos.x, pos.z);
        if (pen > worstPen) worstPen = pen;
      });
    }
    if (travelled < 5) stuck++;
  }
  report.fuzz = { steps: fuzzSteps, usPerStep: +((performance.now() - t0) * 1000 / Math.max(1, fuzzSteps)).toFixed(2), worstBlock: +worstBlock.toFixed(3), worstPenetration: +worstPen.toFixed(4), stuck };
  if (worstBlock >= 0) fail(`walker entered blocked terrain (block ${worstBlock.toFixed(3)})`);
  if (worstPen > 0.02) fail(`walker penetrated a collider by ${worstPen.toFixed(3)} m`);
  if (stuck > 3) fail(`${stuck} walkers got stuck`);

  for (const id of ids) level.removeCollider(id);

  // 4. sliding against the rim: no jitter (no backward motion along the wall), no escape
  const dirs = [[1, 0.35], [-1, 0.5], [0.8, -0.6], [-0.7, -0.7]];
  let maxBack = 0, escaped = 0, slideDist = 0;
  for (const mid of level.pathPoints.slice(1, -1)) {
    for (const [dx, dz] of dirs) {
      pos.set(mid.x, 0, mid.z);
      const l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
      let prevX = pos.x, prevZ = pos.z, lastMoveX = 0, lastMoveZ = 0;
      for (let s = 0; s < 900; s++) {
        level.resolveMove(pos, 0.45, ux * 0.1, uz * 0.1);
        const mx = pos.x - prevX, mz = pos.z - prevZ;
        if (s > 5) { const back = -(mx * lastMoveX + mz * lastMoveZ); if (back > maxBack) maxBack = back; }
        const ml = Math.hypot(mx, mz);
        if (ml > 1e-6) { lastMoveX = mx / ml; lastMoveZ = mz / ml; }
        slideDist += ml;
        prevX = pos.x; prevZ = pos.z;
      }
      if (T.blockAt(pos.x, pos.z) >= 0 || level.edgeDistance(pos.x, pos.z) > T.edgeLimit + 0.01) escaped++;
    }
  }
  report.slide = { maxBackward: +maxBack.toFixed(4), escaped, slideDist: +slideDist.toFixed(0) };
  if (maxBack > 0.02) fail(`jitter while sliding (${maxBack.toFixed(3)} m backwards)`);
  if (escaped) fail(`${escaped} sliders escaped the corridor`);

  // 5. stuck-inside recovery: actor placed in a wall drifts back out; actor inside a collider is pushed out
  let trapped = 0;
  for (let i = 0; i < 40; i++) {
    const x = rng() * level.size[0], z = rng() * level.size[1];
    const e = level.edgeDistance(x, z);
    if (e < T.edgeLimit + 0.5 || e > 12) continue;
    pos.set(x, 0, z);
    for (let s = 0; s < 400 && T.blockAt(pos.x, pos.z) >= 0; s++) level.resolveMove(pos, 0.45, 0, 0);
    if (T.blockAt(pos.x, pos.z) >= 0) trapped++;
  }
  const cid = level.addCollider({ x: start.x, z: start.z + 6, r: 1.5 });
  pos.set(start.x + 0.2, 0, start.z + 6.1);
  level.resolveMove(pos, 0.45, 0, 0);
  if (Math.hypot(pos.x - start.x, pos.z - start.z - 6) < 1.94) fail('actor inside a collider was not pushed out');
  pos.set(start.x, 0, start.z + 6);
  level.resolveMove(pos, 0.45, 0, 0);
  if (Math.hypot(pos.x - start.x, pos.z - start.z - 6) < 1.94) fail('actor exactly on a collider centre was not pushed out');
  level.removeCollider(cid);
  report.trapped = trapped;
  if (trapped) fail(`${trapped} actors stayed trapped in blocked terrain`);

  // 6. thin wall: no tunnelling at high speed, nav reacts to add/remove (gate)
  const mid = level.pathPoints[1], nxt = level.pathPoints[2];
  const ax = nxt.x - mid.x, az = nxt.z - mid.z, al = Math.hypot(ax, az), fx = ax / al, fz = az / al;
  const wx = mid.x + fx * 12, wz = mid.z + fz * 12;
  const wallId = level.addCollider({ id: 'testwall', x1: wx - fz * 90, z1: wz + fx * 90, x2: wx + fz * 90, z2: wz - fx * 90, thick: 0.3 });
  pos.set(mid.x, 0, mid.z);
  for (let s = 0; s < 200; s++) level.resolveMove(pos, 0.4, fx * 3.5, fz * 3.5);
  const along = (pos.x - wx) * fx + (pos.z - wz) * fz;
  if (along > -0.5) fail(`tunnelled through a thin wall (along ${along.toFixed(2)})`);
  if (level.findPath(start, level.pathPoints.at(-1))) fail('nav ignores a new wall across the corridor');
  if (level.hasLineOfSight({ x: mid.x, z: mid.z }, { x: wx + fx * 6, z: wz + fz * 6 })) fail('line of sight passes a wall');
  const rayFrom = new THREE.Vector3(mid.x, level.heightAt(mid.x, mid.z) + 1.5, mid.z);
  const rayDir = new THREE.Vector3(wx, level.heightAt(wx, wz) + 1.5, wz).sub(rayFrom).normalize();
  const rc = level.raycast(rayFrom, rayDir, 40);
  report.wallRay = rc ? +rc.dist.toFixed(2) : null;
  const flat = rc ? Math.hypot(rc.point.x - mid.x, rc.point.z - mid.z) : -1;
  if (!rc || Math.abs(flat - 11.85) > 0.6 || Math.abs(rc.normal.x * fx + rc.normal.z * fz + 1) > 0.05) fail(`raycast against wall wrong: ${rc?.dist}`);
  level.removeCollider(wallId);
  if (!level.findPath(start, level.pathPoints.at(-1))) fail('nav did not reopen after removing the wall');

  // 6b. A* around obstacles: a fence across the corridor with one gap, then the gap closed by a "gate"
  const gx0 = wx - fz * 90, gz0 = wz + fx * 90, gx1 = wx + fz * 90, gz1 = wz - fx * 90;
  const lerpP = (t) => [gx0 + (gx1 - gx0) * t, gz0 + (gz1 - gz0) * t];
  const [ax0, az0] = lerpP(0.47), [bx0, bz0] = lerpP(0.5);
  const fenceA = level.addCollider({ x1: gx0, z1: gz0, x2: ax0, z2: az0, thick: 0.4 });
  const fenceB = level.addCollider({ x1: bx0, z1: bz0, x2: gx1, z2: gz1, thick: 0.4 });
  t0 = performance.now();
  const around = level.findPath(start, level.pathPoints.at(-1));
  report.detour = { ms: +(performance.now() - t0).toFixed(2), points: around?.length ?? 0, length: around ? +pathLen(around).toFixed(1) : 0 };
  if (!around || around.length < 3) fail('no detour through the fence gap');
  else {
    for (let i = 0; i < around.length - 1; i++) if (!level.nav.walkableLine(around[i].x, around[i].z, around[i + 1].x, around[i + 1].z)) fail('detour crosses blocked cells');
    // walk the detour with resolveMove: an agent following the waypoints must arrive
    pos.set(around[0].x, 0, around[0].z);
    let wp = 1, guard = 0;
    while (wp < around.length && guard++ < 20000) {
      const dx = around[wp].x - pos.x, dz = around[wp].z - pos.z, dl = Math.hypot(dx, dz);
      if (dl < 0.5) { wp++; continue; }
      level.resolveMove(pos, 0.4, dx / dl * 0.15, dz / dl * 0.15);
    }
    if (wp < around.length) fail(`agent following the detour got stuck at waypoint ${wp}/${around.length}`);
  }
  level.addCollider({ id: 'gate', x1: ax0, z1: az0, x2: bx0, z2: bz0, thick: 0.4 });
  if (level.findPath(start, level.pathPoints.at(-1))) fail('closed gate does not block the route');
  level.removeCollider('gate');
  if (!level.findPath(start, level.pathPoints.at(-1))) fail('opened gate does not reopen the route');
  level.removeCollider(fenceA); level.removeCollider(fenceB);
  // hills block sight, open ground does not
  const far = level.pathPoints[2];
  report.los = { alongPath: level.hasLineOfSight(start, { x: start.x + 2, z: start.z + 6 }), acrossMap: level.hasLineOfSight(start, far) };
  if (!report.los.alongPath) fail('no line of sight on open ground');

  // 7. raycast against terrain + misc API robustness
  const drop = T.ceiling ? 3 : 30;
  const down = level.raycast(new THREE.Vector3(start.x, level.heightAt(start.x, start.z) + drop, start.z), new THREE.Vector3(0, -1, 0), 100);
  if (!down || Math.abs(down.dist - drop) > 0.2) fail(`downward terrain ray wrong: ${down?.dist}`);
  if (T.ceiling) {
    const up = level.raycast(new THREE.Vector3(start.x, level.heightAt(start.x, start.z) + 1.5, start.z), new THREE.Vector3(0, 1, 0), 80);
    report.ceilingAbove = up ? +up.dist.toFixed(1) : null;
    if (!up || up.normal.y > -0.5) fail('upward ray did not hit the cave ceiling');
  }
  if (level.raycast(new THREE.Vector3(start.x, level.heightAt(start.x, start.z) + 1.5, start.z), new THREE.Vector3(0, 1, 0), 3) && !T.ceiling) fail('upward ray hit something in the open');
  const bad = level.pos('doesNotExist');
  if (!Number.isFinite(bad.x + bad.y + bad.z)) fail('pos() of unknown poi not finite');
  if (level.addCollider({ x: NaN, z: 1, r: 2 }) !== null) fail('invalid collider accepted');
  level.resolveMove(pos.set(NaN, 0, NaN), 0.4, 1, 1);
  if (!Number.isFinite(pos.x + pos.y + pos.z)) fail('resolveMove did not recover from NaN');
  const surf = {};
  for (let i = 0; i < 3000; i++) { const p = level.randomPointNear(rng() * level.size[0], rng() * level.size[1], 30); const s = level.surfaceAt(p.x, p.z); surf[s] = (surf[s] ?? 0) + 1; }
  report.surfaces = surf;
  // rendered mesh and heightAt agree wherever somebody can stand (the hills beyond the corridor use a coarser mesh)
  const caster = new THREE.Raycaster();
  let meshErr = 0;
  for (let i = 0, n = 0; i < 6000 && n < 300; i++) {
    const x = 4 + rng() * (level.size[0] - 8), z = 4 + rng() * (level.size[1] - 8);
    if (level.edgeDistance(x, z) > 1.5) continue;
    n++;
    caster.set(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0));
    const hits = caster.intersectObjects(T.group.children.filter((m) => m.name === 'terrainChunk'), false);
    if (hits.length) meshErr = Math.max(meshErr, Math.abs(hits[0].point.y - level.heightAt(x, z)));
  }
  report.meshError = +meshErr.toFixed(5);
  if (meshErr > 0.01) fail(`heightAt differs from the mesh by ${meshErr.toFixed(3)} m`);
  report.heights = { min: +T.minHeight.toFixed(1), max: +T.maxHeight.toFixed(1) };
  report.grid = { nx: T.nx, nz: T.nz, nav: [level.nav.cols, level.nav.rows], chunks: level.stats.chunks };
  return report;
}

/** Build levels from deliberately broken chapter data: nothing may throw and every path must stay walkable. */
async function runGarbage() {
  const cases = {
    empty: {},
    noTerrain: { id: 'x', pois: { a: [10, 10] } },
    junk: { terrain: { size: ['a', -5], cell: 0, seed: 'q', biome: 'lava', path: [[NaN, 3], 'nowhere', [40, 40]], corridor: { width: -3, wall: 1e9, roughness: 7 },
      clearings: [{ at: 'missing', r: 5 }, { at: [50, 50] }, null], branches: [[[1, 1]], 'x'], water: { level: 'deep', pools: [{ at: null }, { at: [60, 60], r: -4 }] }, relief: 1e6, rise: [0, 1e5] },
      pois: { bad: 'text', nan: [NaN, 2], far: [9999, -50] } },
    outOfBounds: { terrain: { size: [200, 200], biome: 'forest', path: [[-50, -50], [100, 100], [400, 500]], branches: [[[100, 100], [100, 260]]] } },
    poolOnPath: { terrain: { size: [200, 260], biome: 'meadow', path: [[100, 20], [100, 240]], water: { level: 0, pools: [{ at: [100, 120], r: 22, depth: 6 }] }, relief: 3 } },
    steepRise: { terrain: { size: [200, 260], biome: 'mountain', path: [[100, 20], [60, 80], [140, 130], [100, 240]], rise: [0, 60, -40, 300], corridor: { width: 14, wall: 40, drop: 1 } } },
    switchback: { terrain: { size: [220, 220], biome: 'mountain', path: [[30, 30], [190, 40], [190, 70], [30, 80], [30, 110], [190, 120], [190, 190]], rise: 70, corridor: { width: 12, wall: 16 }, relief: 2 } },
    tightMine: { terrain: { size: [160, 200], biome: 'mine', cell: 1, path: [[80, 20], [60, 60], [100, 100], [80, 180]], corridor: { width: 6, wall: 12 }, clearings: [{ at: [100, 100], r: 12 }],
      branches: [[[60, 60], [30, 70], [30, 110]]] } },
    marshNoWater: { terrain: { size: [200, 240], biome: 'marsh', path: [[100, 20], [80, 120], [100, 220]], rise: 30 } },
    disconnectedBranch: { terrain: { size: [240, 240], biome: 'grove', path: [[40, 30], [40, 210]], branches: [[[180, 60], [200, 180]]] } },
    huge: { terrain: { size: [5000, 9000], cell: 0.1, biome: 'waste', path: [[200, 100], [900, 1500]] } },
  };
  const out = {};
  const base = {};
  // The first round fills the caches (biome ground textures stay loaded), only the second one is judged for leaks.
  for (const round of [1, 2]) {
  if (round === 2) Object.assign(base, { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures });
  for (const [name, def] of Object.entries(cases)) {
    const r = { ok: true };
    try {
      const t0 = performance.now();
      const lv = await buildLevel(def);
      r.ms = Math.round(performance.now() - t0);
      r.size = lv.size; r.grid = [lv.terrain.nx, lv.terrain.nz]; r.tris = lv.stats.triangles;
      const s = lv.pathPoints[0];
      const mainOk = !!lv.findPath(s, lv.pathPoints.at(-1));
      const branchOk = lv.branches.map((b) => !!lv.findPath(b[0], b.at(-1)));
      r.main = mainOk; r.branches = branchOk;
      if (!mainOk || branchOk.includes(false)) r.ok = false;
      const p = new THREE.Vector3(s.x, 0, s.z);
      for (let i = 0; i < 300; i++) lv.resolveMove(p, 0.4, Math.sin(i) * 0.4, Math.cos(i * 0.7) * 0.4);
      if (!Number.isFinite(p.x + p.y + p.z) || !lv.isWalkable(p.x, p.z, 0)) r.ok = false;
      renderer.render(scene, camera);
      lv.dispose();
    } catch (err) { r.ok = false; r.error = String(err?.stack ?? err); }
    out[name] = r;
  }
  }
  renderer.render(scene, camera);
  out.leak = { geometries: renderer.info.memory.geometries - base.geometries, textures: renderer.info.memory.textures - base.textures };
  return out;
}

window.__world = { level, G, THREE, setView, setFocus, frame, drawNav, runTests, runGarbage, renderer, view, focus, progressLog };
setView(params.get('view') || 'chase', { at: params.get('at') || 'start', yaw: Number(params.get('yaw') || 0) });
frame();
window.__ready = true;
if (params.get('loop')) { let last = performance.now(); const tick = (t) => { frame(Math.min(0.05, (t - last) / 1000)); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
