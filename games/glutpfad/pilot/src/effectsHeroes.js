// What the three heroes and Milo do to the place, each ability as a thing of its own: Hilka breaks the ground open and burns lamp signs into it,
// Sylwen calls briars and dew, Kael's thrust drives fire over the ground, Milo's ember rolls outward. effects.js owns the particles and asks first:
//   const heroes = createHeroEffects(kit);   kit = the brushes of effects.js and `foes` (effectsFoes.js: slabs, slam)
//   heroes.setActive(on)                     knows which ability runs (wraps ABILITIES[…].use, HEAVY_STRIKES and the timers they start), gives all back
//   heroes.burst(type, at, scale, n, opts)   true = drawn here   ·   heroes.ring(at, r1, dur, colour) likewise
//   heroes.update(dt, camera)                once per picture, dt = game time
// Draws while they are seen: 1 rune wall · 1 briars. Nothing is allocated per picture.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { ABILITIES, HEAVY_STRIKES } from '../../src/combat/abilities.js';
import { getNoiseTexture } from '../../src/render/materials.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DUST = [0.60, 0.51, 0.39], SOIL = [0.20, 0.165, 0.11], SOD = [0.42, 0.36, 0.26], MIST = [0.52, 0.57, 0.55];
const EMBER = [9, 2.6, 0.42], RUNE = [2.2, 5.2, 9], DROP = [1.5, 1.9, 1.8], POLLEN = [2.6, 2.5, 1.2], DAWN = [2.6, 3.9, 1.7];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);

// ───────────────────────────── the rune wall: lamp signs burnt into the ground, their light in the dust above ─────────────────────────────
const WALL_VERT = /* glsl */`
attribute vec3 aAt;                                        // turn 0..1, metres outside of the ring or height, 0 ground 1 haze
uniform float uR; varying vec3 vAt; varying float vZ;
void main() { vAt = aAt; vec4 mv = viewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`;
const WALL_FRAG = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;                 // second output of post.js, see effects.js
#define FX_MAIN main
uniform sampler2D uGrain; uniform float uR, uShow, uTime, uBorn, uFogDensity, uCalm; uniform vec3 uFogColor;
varying vec3 vAt; varying float vZ;
float bar(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
/** The lamp sign: a flame within a flame over two strokes. */
float sign8(vec2 p) {
  p.x = abs(p.x);
  float d = min(bar(p, vec2(0.0, 0.42), vec2(0.18, 0.10)), bar(p, vec2(0.18, 0.10), vec2(0.0, -0.14)));
  d = min(d, min(bar(p, vec2(0.0, 0.22), vec2(0.07, 0.09)), bar(p, vec2(0.07, 0.09), vec2(0.0))));
  return min(d, min(bar(p, vec2(0.0, -0.24), vec2(0.16, -0.24)), bar(p, vec2(0.0, -0.34), vec2(0.09, -0.34))));
}
void FX_MAIN() {
  float cell = fract(vAt.x * 8.0) - 0.5, wide = 6.2831853 * uR / 8.0, id = floor(vAt.x * 8.0), beat = 0.80 + 0.20 * sin(uTime * 1.7 + id * 2.4) * sin(uTime * 0.9 + id);
  vec2 u = vec2(vAt.x * 6.2831853 * uR, vAt.y); float n = texture2D(uGrain, u * 0.23).r, m = texture2D(uGrain, u * 0.9 + 0.3).g, f = texture2D(uGrain, u * 2.7).b;
  float clear = exp(-uFogDensity * uFogDensity * vZ * vZ), a = 0.0; vec3 c = vec3(0.0);
  float lit = smoothstep(0.0, 0.10, uBorn * 1.15 - abs(fract(vAt.x + 0.5) - 0.5) * 2.0);          // it runs around the ring as it is cut
  if (vAt.z < 0.5) {
    vec2 p = vec2(cell * wide, vAt.y + 0.52) / vec2(1.45, 1.02); p += (vec2(n, m) - 0.5) * 0.035;
    float d = sign8(vec2(p.x, p.y)) * 1.02, ring = min(abs(vAt.y - 0.10 + (n - 0.5) * 0.05), abs(vAt.y - 0.20 + (n - 0.5) * 0.05) + 0.008);
    d = min(d, ring + 0.030 * smoothstep(0.35, 0.65, m));
    float core = smoothstep(0.030, 0.006, d) * (0.45 + 0.9 * f), warm = exp(-d * 13.0), spill = exp(-max(d, 0.0) * 3.2) * 0.05;
    a = (smoothstep(0.13, 0.0, d) * 0.62) * uShow * lit * smoothstep(0.35, 0.30, vAt.y);
    c = (mix(vec3(1.5, 2.9, 4.2), vec3(0.42, 1.25, 2.6), uCalm) * core + vec3(0.12, 0.38, 0.72) * warm * 0.42 + vec3(0.05, 0.20, 0.40) * spill) * beat * uShow * lit;
  } else {                                                 // dust that hangs over the lines catches their light: densest at the ground
    float h = vAt.y, up = texture2D(uGrain, vec2(u.x * 0.30 + h * 0.12, h * 0.22 - uTime * 0.05)).r * 0.6 + texture2D(uGrain, vec2(u.x * 0.95, h * 0.5 - uTime * 0.13)).g * 0.4;
    float fall = exp(-h * 2.6) * smoothstep(1.35, 0.7, h) * smoothstep(0.0, 0.05, h), d = sign8(vec2(cell * wide, h - 0.62) / 0.92);
    float shape = exp(-d * d * 260.0) * 0.55 + exp(-d * 8.0) * 0.20;
    c = (vec3(0.10, 0.40, 0.80) * fall * smoothstep(0.30, 0.75, up) * 0.42 + vec3(0.30, 0.66, 1.0) * shape * smoothstep(0.34, 0.66, up) * 0.9) * beat * uShow * lit;
  }
  gl_FragColor = vec4(mix(c, uFogColor * a, 1.0 - clear) * mix(1.0, step(0.001, a), 1.0 - clear), a);
  fxExtra = vec4(vAt.z > 0.5 ? smoothstep(0.35, 0.9, c.b) * 4.0 : 0.0, 0.0, 0.0, a);
}`;
const TURNS = 96, ACROSS = [-1.05, -0.75, -0.45, -0.15, 0.10, 0.34], HIGH = [0, 0.45, 0.9, 1.35];
function createWall({ foes, root, groundAt, spark, puff, bit, count, light, CHIP }) {
  const rows = ACROSS.length + HIGH.length, cols = TURNS + 1, pos = new Float32Array(rows * cols * 3), at = new Float32Array(rows * cols * 3), index = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const v = j * cols + i, up = j >= ACROSS.length; at[v * 3] = i / TURNS; at[v * 3 + 1] = up ? HIGH[j - ACROSS.length] : ACROSS[j]; at[v * 3 + 2] = up ? 1 : 0;
    if (i < TURNS && j < rows - 1 && j !== ACROSS.length - 1) index.push(v, v + cols, v + 1, v + 1, v + cols, v + cols + 1);
  }
  const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aAt', new THREE.BufferAttribute(at, 3));
  const u = { uGrain: { value: getNoiseTexture() }, uR: { value: 4.2 }, uShow: { value: 0 }, uTime: { value: 0 }, uBorn: { value: 0 }, uCalm: { value: 0 }, uFogDensity: { value: 0 }, uFogColor: { value: new THREE.Color() } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'real:wall', uniforms: u, vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.name = 'real:fx:runes'; root.add(mesh);
  let theirs = null, x = 0, z = 0, r = 0, on = false, drop = 0, glow = 0;
  function lay() {
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const v = (j * cols + i) * 3, up = j >= ACROSS.length, a = i / TURNS * TAU, q = r + (up ? 0 : ACROSS[j]), wx = x + Math.sin(a) * q, wz = z + Math.cos(a) * q;
      pos[v] = wx; pos[v + 1] = groundAt(wx, wz, 0) + (up ? HIGH[j - ACROSS.length] : 0.05); pos[v + 2] = wz;
    }
    g.attributes.position.needsUpdate = true;
  }
  return {
    /** Where the lines are cut, sparks and dust leave the ground. */
    cut() {
      for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + rnd(-0.1, 0.1), wx = x + Math.sin(a) * r, wz = z + Math.cos(a) * r, y = groundAt(wx, wz, 0); if (i % 3 === 0) puff(wx, y + 0.08, wz, Math.sin(a) * 0.5, 0.35, Math.cos(a) * 0.5, rnd(0.8, 1.3), 0.18, 0.7, DUST, 0.34); for (let k = count(1.6); k > 0; k--) spark(wx, y + 0.04, wz, rnd(-1, 1), rnd(0.8, 2.8), rnd(-1, 1), rnd(0.25, 0.7), rnd(0.005, 0.009), RUNE, 1, true); if (i % 2) bit(CHIP, wx, y + 0.04, wz, rnd(-0.8, 0.8), rnd(0.8, 2), rnd(-0.8, 0.8), 0.8, rnd(0.008, 0.02), 0.8, { fall: 9 }); }
    },
    update(dt) {
      theirs ??= G.scene?.getObjectByName('runeWall') ?? null; if (theirs && !theirs.parent) theirs = null;
      if (theirs && theirs.layers.mask) theirs.traverse((o) => { o.layers.mask = 0; });
      const live = !!theirs?.visible, ring = theirs?.children[1];
      if (live && ring) {
        if (!on || Math.abs(theirs.position.x - x) + Math.abs(theirs.position.z - z) > 0.01) { on = true; x = theirs.position.x; z = theirs.position.z; r = ring.scale.x; u.uR.value = r; u.uBorn.value = 0; u.uTime.value = Math.random() * 9; lay(); this.cut(); }
        u.uBorn.value = Math.min(1, u.uBorn.value + dt / 0.38); u.uShow.value = clamp(ring.material.opacity / 0.72, 0, 1.15);
        drop += dt * 9; while (drop > 1) { drop--; const a = rnd(0, TAU), wx = x + Math.sin(a) * r, wz = z + Math.cos(a) * r; spark(wx, groundAt(wx, wz, 0) + rnd(0.05, 0.3), wz, rnd(-0.1, 0.1), rnd(0.2, 0.7), rnd(-0.1, 0.1), rnd(0.7, 1.4), rnd(0.005, 0.008), RUNE, 0.7, false); }
        if ((glow -= dt) <= 0 && dt > 0) { glow = 0.55; const p = G.player?.pos; if (p) { const a = Math.atan2(p.x - x, p.z - z); light(_w.set(x + Math.sin(a) * r * 0.7, theirs.position.y + 0.7, z + Math.cos(a) * r * 0.7), { color: 0x6fb8ff, intensity: 3.2, dist: 6, dur: 1.1 }); } }
      } else { on = false; glow = 0; u.uShow.value = Math.max(0, u.uShow.value - dt * 4); }
      u.uTime.value += dt; u.uCalm.value = foes?.onShot ? 1 : 0; mesh.visible = u.uShow.value > 0.01;
      const fog = G.scene?.fog; if (fog) { u.uFogDensity.value = fog.density ?? 0; u.uFogColor.value.copy(fog.color); }
    },
    off() { if (theirs) theirs.traverse((o) => { o.layers.mask = 1; }); theirs = null; on = false; u.uShow.value = 0; mesh.visible = false; },
  };
}

// ───────────────────────────── briars: shoots with thorns that break out of the ground, hold and wither ─────────────────────────────
const BRIARS = 64;
/** The way of one shoot: up, over and down again (also written in GLSL below). */
const wayX = (u) => u * 0.95 + 0.10 * Math.sin(u * 5), wayY = (u) => Math.sin(u * 2.75) * (0.62 - 0.12 * u), wayZ = (u) => 0.10 * Math.sin(u * 7);
const WAY = /* glsl */`vec3 way(float u) { return vec3(u * 0.95 + 0.10 * sin(u * 5.0), sin(u * 2.75) * (0.62 - 0.12 * u), 0.10 * sin(u * 7.0)); }`;
function briarShape() {
  const P = [], N = [], C = [], U = [], A = [], idx = [], RINGS = 13, SIDES = 5;
  const add = (x, y, z, nx, ny, nz, c, u, ax, ay, az) => { P.push(x, y, z); N.push(nx, ny, nz); C.push(...c); U.push(u); A.push(ax, ay, az); return P.length / 3 - 1; };
  const frame = (u) => { const e = 0.01, t = _v.set(wayX(u + e) - wayX(u - e), wayY(u + e) - wayY(u - e), wayZ(u + e) - wayZ(u - e)).normalize().clone(), n = new THREE.Vector3(0, 0, 1).cross(t).normalize(), b = t.clone().cross(n); return { t, n, b, at: new THREE.Vector3(wayX(u), wayY(u), wayZ(u)) }; };
  for (let i = 0; i < RINGS; i++) {
    const u = i / (RINGS - 1), f = frame(u), r = 0.022 * (1 - 0.8 * u) + 0.002, bark = [0.045 + 0.02 * u, 0.034 + 0.034 * u, 0.018 + 0.008 * u];
    for (let k = 0; k < SIDES; k++) { const a = k / SIDES * TAU, n = f.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.b, Math.sin(a)); add(f.at.x + n.x * r, f.at.y + n.y * r, f.at.z + n.z * r, n.x, n.y, n.z, bark, u, f.at.x, f.at.y, f.at.z); }
    if (i) for (let k = 0; k < SIDES; k++) { const a = (i - 1) * SIDES + k, b = (i - 1) * SIDES + (k + 1) % SIDES, c = i * SIDES + k, d = i * SIDES + (k + 1) % SIDES; idx.push(a, b, c, b, d, c); }
  }
  for (let i = 0; i < 11; i++) {                           // thorns, bent back a little
    const u = 0.06 + i * 0.083, f = frame(u), a = i * 2.4, n = f.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.b, Math.sin(a)), r = 0.026 * (1 - 0.8 * u), tip = f.at.clone().addScaledVector(n, r + 0.055 * (1 - 0.4 * u)).addScaledVector(f.t, -0.022), s = f.t.clone().cross(n), q = [];
    for (let k = 0; k < 3; k++) { const c = k / 3 * TAU, o = f.at.clone().addScaledVector(n, r * 0.7).addScaledVector(f.t, Math.cos(c) * 0.010).addScaledVector(s, Math.sin(c) * 0.010); q.push(add(o.x, o.y, o.z, n.x, n.y, n.z, [0.07, 0.045, 0.025], u, f.at.x, f.at.y, f.at.z)); }
    const t = add(tip.x, tip.y, tip.z, n.x, n.y, n.z, [0.22, 0.17, 0.11], u, f.at.x, f.at.y, f.at.z); idx.push(q[0], q[1], t, q[1], q[2], t, q[2], q[0], t);
  }
  for (let i = 0; i < 8; i++) {                            // small leaves
    const u = 0.22 + i * 0.095, f = frame(u), a = i * 2.1 + 0.7, n = f.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.b, Math.sin(a)).addScaledVector(f.t, 0.5).normalize(), s = f.t.clone().cross(n).normalize(), up = s.clone().cross(n), L = 0.085 * (1 - 0.35 * u), g = [0.045, 0.075 + 0.02 * (i % 3), 0.024];
    const p = (l, w, h) => { const o = f.at.clone().addScaledVector(n, 0.012 + l * L).addScaledVector(s, w * L).addScaledVector(up, h * L); return add(o.x, o.y, o.z, up.x, up.y, up.z, g, u, f.at.x, f.at.y, f.at.z); };
    const b = p(0, 0, 0), l = p(0.45, 0.30, 0.10), r = p(0.45, -0.30, 0.10), m = p(0.5, 0, 0), e = p(1, 0, -0.12); idx.push(b, m, l, b, r, m, l, m, e, m, r, e);
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  for (const [n, a, k] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['aWay', U, 1], ['aMid', A, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
  return g;
}
function createBriars({ root, groundAt, bit, puff, count, dirt, CHIP, BLADE, LEAF }) {
  const g = briarShape(), grow = new THREE.InstancedBufferAttribute(new Float32Array(BRIARS), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iGrow', grow);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float aWay, iGrow; attribute vec3 aMid;\n${WAY}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = aWay > iGrow ? way(iGrow) : aMid + (position - aMid) * smoothstep(0.0, 0.22, iGrow - aWay + 0.02);');
  };
  const mesh = new THREE.InstancedMesh(g, m, BRIARS); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.visible = false; mesh.name = 'real:fx:briars'; root.add(mesh);
  const list = Array.from({ length: BRIARS }, () => ({ t: 1, life: 0, wait: 0, grow: 0.2 })); let next = 0;
  function shoot(x, z, yaw, size, life, wait = 0) {
    const i = next; next = (next + 1) % BRIARS; const s = list[i]; s.t = -wait; s.life = life; s.grow = rnd(0.16, 0.28);
    _q.setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(_v.set(1, 0, 0), rnd(-0.45, 0.45)));
    mesh.setMatrixAt(i, _m.compose(_v.set(x, groundAt(x, z, 0) - 0.05, z), _q, _s.set(size * rnd(0.85, 1.15), size * rnd(0.85, 1.25), size * (Math.random() < 0.5 ? -1 : 1)))); mesh.instanceMatrix.needsUpdate = true;
  }
  return {
    shoot,
    /** One place of the line: the ground bursts, shoots reach to all sides and over each other. */
    burst(x, z, yaw, k) {
      const y = groundAt(x, z, 0), bare = dirt(x, z);
      for (let i = 0; i < 7; i++) { const a = yaw + i / 7 * TAU + rnd(-0.4, 0.4), d = rnd(0.05, 0.65); shoot(x + Math.sin(a) * d, z + Math.cos(a) * d, a - Math.PI / 2 + rnd(-0.5, 0.5) + (i & 1 ? Math.PI : 0), rnd(0.75, 1.35), rnd(2.4, 3.1), rnd(0, 0.10)); }
      for (let i = count(7); i > 0; i--) bit(CHIP, x + rnd(-0.6, 0.6), y + 0.05, z + rnd(-0.6, 0.6), rnd(-1.3, 1.3), rnd(1.2, 3.4), rnd(-1.3, 1.3), rnd(0.6, 1.1), rnd(0.012, 0.038), 0.55, { fall: 9.5, drag: 0.5, turb: 0, bounce: 0.2 });
      for (let i = count(bare > 0.4 ? 2 : 6); i > 0; i--) bit(Math.random() < 0.7 ? BLADE : LEAF, x + rnd(-0.6, 0.6), y + 0.1, z + rnd(-0.6, 0.6), rnd(-1, 1), rnd(1, 2.8), rnd(-1, 1), rnd(0.8, 1.6), rnd(0.03, 0.06), 0.9, { fall: 3.4, drag: 1.8, turb: 2 });
      for (let i = 0; i < 2; i++) puff(x + rnd(-0.4, 0.4), y + 0.12, z + rnd(-0.4, 0.4), rnd(-0.6, 0.6), rnd(0.3, 0.8), rnd(-0.6, 0.6), rnd(0.7, 1.2), 0.22, rnd(0.7, 1.0), bare > 0.4 ? DUST : SOIL, 0.42, { drag: 2.6 });
    },
    update(dt) {
      let any = false;
      for (let i = 0; i < BRIARS; i++) {
        const s = list[i]; if (s.t >= s.life) { grow.array[i] = -1; continue; }
        s.t += dt; any = true; const k = clamp(s.t / s.grow, 0, 1), up = 1 - (1 - k) * (1 - k); grow.array[i] = s.t <= 0 ? -1 : (up * 1.02) * (1 - smooth(s.life - 0.7, s.life, s.t)) + 0.001;
      }
      mesh.visible = any; if (any) grow.needsUpdate = true;
    },
    clear() { for (const s of list) s.t = s.life; mesh.visible = false; },
  };
}

export function createHeroEffects(kit) {
  const { root, puff, bit, spark, blaze, lick, mote, mark, count, groundAt, dirt, light, foes, CHIP, FLAKE, BLADE, LEAF, SCORCH, CRACKS, WAVE, DUSTED } = kit;
  const wall = createWall(kit), briars = createBriars(kit);
  let active = false, now = null, ownSpawn = null, shotsOf = null; const kept = [];

  /** While an ability runs — also in what it does later through the timers of the game — `now` names it. */
  function know(table, id, aimAt) {
    const old = table[id]; if (typeof old !== 'function') return;
    kept.push([table, id, old]);
    table[id] = function (p, a, b) {
      const me = { id: aimAt, p, x: p.pos.x, z: p.pos.z, yaw: typeof b === 'number' ? b : a?.yaw ?? p.yaw, n: 0, def: a }, before = now, rt = p.runtime, after = rt?.after; now = me;
      if (after) rt.after = (delay, fn) => after(delay, () => { const was = now; now = me; try { fn(); } finally { now = was; } });
      try { return old.apply(this, arguments); } finally { if (after) rt.after = after; now = before; }
    };
  }

  /** Hilka's axe in the ground: it breaks open around her, a wave of earth and torn grass runs outward. No fire in it. */
  function quake(x, z, r) {
    const y = groundAt(x, z, 0);
    mark(CRACKS, x, z, r * 0.92, r * 0.92, rnd(0, TAU), 13, 0.85, { r: 0 }); mark(DUSTED, x, z, r * 0.98, r * 0.98, rnd(0, TAU), 11, 0.8);
    for (const [part, n, big, wait] of [[0.27, 10, 0.40, 0], [0.50, 14, 0.30, 0.06], [0.76, 15, 0.20, 0.13]]) for (let i = 0; i < n; i++) {
      const a = (i + rnd(-0.35, 0.35)) / n * TAU, d = r * part * rnd(0.88, 1.12), wx = x + Math.sin(a) * d, wz = z + Math.cos(a) * d;
      foes.slabs.stand(wx, groundAt(wx, wz, y), wz, a, -rnd(0.6, 1.15), big * rnd(0.7, 1.25), foes.soil(wx, wz).multiplyScalar(1.35), rnd(4.5, 7), wait);
    }
    const w = waves.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b)); w.x = x; w.z = z; w.r = r; w.t = 0; w.dur = 0.26; w.fire = false;
    for (let i = count(10); i > 0; i--) { const a = rnd(0, TAU), v = rnd(1.8, 5); foes.slabs.fling(_v.set(x + Math.sin(a) * 0.8, y + 0.12, z + Math.cos(a) * 0.8), _w.set(Math.sin(a) * v, rnd(2.2, 4.8), Math.cos(a) * v), rnd(0.03, 0.08), rnd(0.4, 0.8), foes.soil(x, z), rnd(2.5, 4), y); }
    for (let i = count(34); i > 0; i--) {
      const a = rnd(0, TAU), d = r * rnd(0.12, 0.85), v = rnd(1.5, 4.5), wx = x + Math.sin(a) * d, wz = z + Math.cos(a) * d, green = dirt(wx, wz) < 0.35 && Math.random() < 0.5;
      bit(green ? BLADE : CHIP, wx, groundAt(wx, wz, y) + 0.06, wz, Math.sin(a) * v, rnd(1.4, 4.2), Math.cos(a) * v, rnd(0.6, 1.3), green ? rnd(0.035, 0.06) : rnd(0.012, 0.04), 0.75, { fall: green ? 4 : 10, drag: green ? 1.8 : 0.6, turb: green ? 2 : 0, bounce: 0.25 });
    }
    for (let i = 0; i < 14; i++) { const a = (i + rnd(-0.3, 0.3)) / 14 * TAU, v = r * rnd(1.1, 1.8), d = r * 0.24; puff(x + Math.sin(a) * d, y + 0.14, z + Math.cos(a) * d, Math.sin(a) * v, rnd(0.1, 0.45), Math.cos(a) * v, rnd(1.1, 2.0), 0.60, rnd(1.7, 2.3), DUST, 0.46, { drag: 2.0, rise: 0.04 }); }
    for (let i = 0; i < 3; i++) puff(x + rnd(-0.4, 0.4), y + 0.2, z + rnd(-0.4, 0.4), rnd(-0.5, 0.5), rnd(0.7, 1.6), rnd(-0.5, 0.5), rnd(0.8, 1.3), 0.3, rnd(0.9, 1.2), DUST, 0.42);
    for (let i = count(9); i > 0; i--) { const a = now?.yaw ?? 0, s = spark(x + Math.sin(a) * 0.8, y + 0.08, z + Math.cos(a) * 0.8, rnd(-3, 3), rnd(1, 3.6), rnd(-3, 3), rnd(0.2, 0.5), rnd(0.005, 0.008), [14, 5.8, 1.35], 0.9, true); if (s < 0) break; }
  }
  /** The wave itself: where it passes, earth, stones and grass leap up. */
  const waves = Array.from({ length: 3 }, () => ({ x: 0, z: 0, r: 1, t: 1, dur: 0 }));
  function leap(x, z, a, k) {
    const y = groundAt(x, z, 0), si = Math.sin(a), co = Math.cos(a), green = dirt(x, z) < 0.35, v = rnd(0.4, 1.6);
    puff(x, y + 0.12, z, si * v * 1.5, rnd(0.6, 1.7) * k, co * v * 1.5, rnd(0.8, 1.5), 0.42, rnd(1.1, 1.7) * k, green ? SOD : DUST, 0.46, { drag: 2.8 });
    for (let i = count(5); i > 0; i--) { const g = green && Math.random() < 0.45, q = rnd(0.2, 1.8); bit(g ? BLADE : CHIP, x + rnd(-0.25, 0.25), y + 0.08, z + rnd(-0.25, 0.25), si * q + rnd(-0.5, 0.5), rnd(1.8, 4.8) * k, co * q + rnd(-0.5, 0.5), rnd(0.6, 1.2), g ? rnd(0.04, 0.07) : rnd(0.018, 0.055), 0.8, { fall: g ? 5 : 10, drag: g ? 1.6 : 0.5, turb: g ? 2 : 0, bounce: 0.25 }); }
  }
  /** Kael's ring: fire runs outward over the ground, tongue beside tongue, and leaves singed grass. */
  function burnRing(x, z, r) {
    const w = waves.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b)); w.x = x; w.z = z; w.r = r; w.t = 0; w.dur = 0.34; w.fire = true; w.turn = rnd(0, TAU);
    mark(SCORCH, x, z, r * 0.62, r * 0.62, rnd(0, TAU), 24, 0.7); mark(WAVE, x, z, r * 1.02, r * 1.02, 0, 0.95, 0.8, { r: 1.6, g: 0.55, size: r * 1.02 });
    for (let i = count(44); i > 0; i--) { const a = rnd(0, TAU), v = r * rnd(0.8, 2.4), s = Math.sin(a), c = Math.cos(a); spark(x + s * 0.7, groundAt(x, z, 0) + rnd(0.1, 0.6), z + c * 0.7, s * v, rnd(0.4, 2.6), c * v, rnd(0.6, 2.0), rnd(0.006, 0.012), EMBER, rnd(0.9, 1.6), false); }
    light(_w.set(x, groundAt(x, z, 0) + 0.8, z), { color: 0xff8434, intensity: 15, dist: 11, dur: 0.75 });
  }
  function flare(w, q, k) {
    w.turn += 2.399963; const a = w.turn + 0.22 * Math.sin(w.turn * 3 + w.x) + 0.13 * Math.sin(w.turn * 7 + w.z), s = Math.sin(a), c = Math.cos(a), wx = w.x + s * q, wz = w.z + c * q, y = groundAt(wx, wz, 0), v = w.r * rnd(0.5, 0.95);
    if (Math.hypot(wx - G.camera.position.x, wz - G.camera.position.z) < 3) return;   // not across the whole picture
    const high = Math.random() ** 2, side = rnd(0.2, 0.5) * (Math.random() < 0.5 ? 1 : -1);      // a few high ones over a low, unbroken band
    lick(wx, wz, y, (0.42 + 0.95 * high) * (1.1 - 0.3 * k), rnd(0.4, 0.8) + 0.4 * high);
    lick(wx + c * side, wz - s * side, y, rnd(0.24, 0.44), rnd(0.7, 1.4));
    if (Math.random() < 0.6) blaze(wx + s * 0.2, y + rnd(0.08, 0.3), wz + c * 0.2, s * v, rnd(0.2, 0.9), c * v, rnd(0.35, 0.65), 0.22, rnd(0.8, 1.25), 0.85, 0.4);
  }
  function roll(dt) {
    for (const w of waves) {
      if (w.t >= w.dur) continue;
      w.t += dt; const k = Math.min(1, w.t / w.dur), q = w.r * (0.22 + 0.70 * k); w.due = (w.due ?? 0) + dt * (w.fire ? 105 : 120);
      while (w.due > 1) { w.due--; if (w.fire) { flare(w, w.r * (0.20 + 0.76 * k) * rnd(0.86, 1.08), k); continue; } const a = rnd(0, TAU); leap(w.x + Math.sin(a) * q, w.z + Math.cos(a) * q, a, 1.05 - 0.45 * k); }
    }
  }
  /** Her cleave: the ground splits away from her, one step after the other. */
  function split(x, z, c) {
    const y = groundAt(x, z, 0), si = Math.sin(c.yaw), co = Math.cos(c.yaw), long = c.def?.waveLength ?? 5.5;
    if (!c.n++) { const d = 1.1 + long / 2; mark(CRACKS, c.x + si * d, c.z + co * d, 0.75, long * 0.62, c.yaw, 11, 0.95, { r: 0 }); }
    const k = 1 - c.n * 0.08;
    for (const side of [-1, 1]) for (let i = 0; i < 2; i++) { const u = rnd(-0.5, 0.5), w = side * rnd(0.12, 0.30), wx = x + co * w + si * u, wz = z - si * w + co * u; foes.slabs.stand(wx, groundAt(wx, wz, y), wz, c.yaw + side * Math.PI / 2 + rnd(-0.4, 0.4), -rnd(0.6, 1.2), rnd(0.20, 0.38) * k, foes.soil(wx, wz).multiplyScalar(1.35), rnd(4, 6)); }
    for (let i = count(9); i > 0; i--) { const s = Math.random() < 0.5 ? 1 : -1, v = rnd(0.5, 2.6), green = dirt(x, z) < 0.35 && Math.random() < 0.4; bit(green ? BLADE : CHIP, x, y + 0.06, z, co * v * s + si * rnd(0, 2), rnd(1.4, 4.2), -si * v * s + co * rnd(0, 2), rnd(0.6, 1.2), green ? 0.045 : rnd(0.012, 0.042), 0.75, { fall: green ? 4 : 10, drag: 0.7, turb: green ? 2 : 0, bounce: 0.25 }); }
    leap(x + rnd(-0.1, 0.1), z + rnd(-0.1, 0.1), c.yaw, 1.05);
    for (const side of [-1, 1]) puff(x + co * side * 0.15, y + 0.12, z - si * side * 0.15, co * side * rnd(1.0, 1.8) + si * 0.8, rnd(0.8, 1.8), -si * side * rnd(1.0, 1.8) + co * 0.8, rnd(0.7, 1.3), 0.24, rnd(0.8, 1.15), DUST, 0.75, { drag: 2.8 });
  }
  /** Kael's thrust: one tongue of fire along the blade's line that licks over the ground and dies. */
  function tongue(p, yaw, long) {
    const si = Math.sin(yaw), co = Math.cos(yaw), y = p.pos.y;
    for (let i = 0; i < 12; i++) {
      const u = i / 11, d = 0.9 + u * long * 0.45, v = long * (1.1 + 1.9 * u) * rnd(0.9, 1.1), w = rnd(-0.5, 0.5) * (0.3 + 0.7 * u), wx = p.pos.x + si * d, wz = p.pos.z + co * d;
      blaze(wx, y + 0.66 - 0.34 * u + rnd(-0.10, 0.08), wz, si * v + co * w, rnd(-0.7, 0.0) - 0.4 * u, co * v - si * w, rnd(0.30, 0.52), 0.18 + 0.10 * u, rnd(0.45, 0.68) + 0.30 * u, 1.0, 0.24);      // stays below the chest: the faces are above it
    }
    for (let i = 0; i < 9; i++) { const d = 1.2 + (i + rnd(0, 0.8)) / 9 * long, w = rnd(-0.35, 0.35); lick(p.pos.x + si * d + co * w, p.pos.z + co * d - si * w, y, i % 3 ? rnd(0.28, 0.55) : rnd(0.6, 0.85), rnd(0.5, 1.2), 0.04 + d * 0.035); }
    for (let i = count(26); i > 0; i--) { const u = Math.random(), v = long * rnd(0.8, 2.6), w = rnd(-1, 1); spark(p.pos.x + si * (1 + u * 1.5), y + rnd(0.6, 1.2), p.pos.z + co * (1 + u * 1.5), si * v + co * w, rnd(-0.6, 1.4), co * v - si * w, rnd(0.4, 1.4), rnd(0.006, 0.012), EMBER, rnd(0.9, 1.5), false); }
    mark(SCORCH, p.pos.x + si * (1 + long / 2), p.pos.z + co * (1 + long / 2), 0.62, long * 0.5, yaw, 18, 0.6);
    light(_w.set(p.pos.x + si * 2.2, y + 0.9, p.pos.z + co * 2.2), { color: 0xff8434, intensity: 13, dist: 9, dur: 0.55 });
  }
  /** Dew: drops fall out of the air around somebody, mist gathers at the feet, the light is that of a cool morning. */
  function dew(p, n, wide, high) {
    for (let i = count(n); i > 0; i--) { const a = rnd(0, TAU), d = wide * Math.sqrt(Math.random()); spark(p.x + Math.cos(a) * d, p.y + rnd(0.2, high), p.z + Math.sin(a) * d, rnd(-0.12, 0.12), rnd(-0.4, 0.2), rnd(-0.12, 0.12), rnd(0.35, 0.8), rnd(0.007, 0.012), DROP, rnd(1.0, 2.2), true); }
    for (let i = count(n * 0.5); i > 0; i--) { const a = rnd(0, TAU), d = wide * Math.sqrt(Math.random()); mote(p.x + Math.cos(a) * d, p.y + rnd(-0.5, 0.5) * high, p.z + Math.sin(a) * d, Math.sin(a) * 0.2, rnd(0.05, 0.4), -Math.cos(a) * 0.2, rnd(1.0, 2.2), rnd(0.005, 0.009), POLLEN, rnd(0.6, 1.1)); }
  }
  function mist(x, z, r) {
    const y = groundAt(x, z, 0);
    for (let i = 0; i < 11; i++) { const a = (i + rnd(-0.3, 0.3)) / 11 * TAU, v = r * rnd(0.5, 0.9); puff(x + Math.sin(a) * 0.4, y + 0.16, z + Math.cos(a) * 0.4, Math.sin(a) * v, rnd(0.0, 0.15), Math.cos(a) * v, rnd(1.8, 3.0), 0.4, rnd(1.0, 1.5), MIST, 0.50, { drag: 1.1, rise: 0.02, fade: 0.22 }); }
    for (let i = count(44); i > 0; i--) { const a = rnd(0, TAU), d = r * Math.sqrt(Math.random()), wx = x + Math.sin(a) * d, wz = z + Math.cos(a) * d; spark(wx, groundAt(wx, wz, y) + rnd(0.05, 0.4), wz, rnd(-0.2, 0.2), rnd(0.4, 1.5), rnd(-0.2, 0.2), rnd(0.3, 0.7), rnd(0.007, 0.012), DROP, rnd(1.0, 2.2), true); }
  }
  /** Milo's ember lets go: a front of heat over the ground, embers that ride on it and rise. */
  function glow(x, z, r, dur) {
    const y = groundAt(x, z, 0), v = r / dur;
    mark(WAVE, x, z, r * 1.04, r * 1.04, 0, dur * 2.1, 0.62, { r: 1.5, g: 0.66, size: r * 1.04 });
    for (let i = count(70); i > 0; i--) { const a = rnd(0, TAU), c = Math.cos(a), s = Math.sin(a), q = rnd(0.55, 1.05); spark(x + c * 0.5, y + rnd(0.15, 0.9), z + s * 0.5, c * v * q, rnd(0.1, 1.6), s * v * q, rnd(0.8, 2.4), rnd(0.006, 0.012), EMBER, rnd(0.9, 1.7), false); }
    for (let i = 0; i < 14; i++) { const a = (i + rnd(-0.35, 0.35)) / 14 * TAU, c = Math.cos(a), s = Math.sin(a), wx = x + c * 1.4, wz = z + s * 1.4; puff(wx, y + 0.12, wz, c * v * 0.55, rnd(0.05, 0.3), s * v * 0.55, rnd(0.9, 1.6), 0.35, rnd(1.0, 1.5), dirt(wx, wz) > 0.3 ? DUST : SOIL, 0.36, { drag: 1.5, rise: 0.04 }); }
  }

  return {
    wall, briars, quake, split, tongue, glow, mist,
    get now() { return now?.id ?? null; },
    setActive(on) {
      if (on === active) return; active = on;
      if (on) {
        for (const id in ABILITIES) know(ABILITIES[id], 'use', id);
        for (const id in HEAVY_STRIKES) know(HEAVY_STRIKES, id, id);
        shotsOf = G.projectiles; if (shotsOf?.spawn) { ownSpawn = shotsOf.spawn; shotsOf.spawn = (o) => { const p = ownSpawn.call(shotsOf, o); if (p && o.kind === 'thorn' && now?.id === 'dornenranken') { p.scale = 0; p.taken = p.born; } return p; }; }
      } else {
        while (kept.length) { const [t, k, f] = kept.pop(); t[k] = f; }
        if (ownSpawn) shotsOf.spawn = ownSpawn; ownSpawn = shotsOf = null; now = null; wall.off(); briars.clear();
      }
    },
    /** The game's bursts of an ability that has its own picture here. */
    burst(type, at, k, n, o) {
      const c = now, id = c?.id;
      if (id && !o.scale) {
        if (id === 'erdstoss' && (type === 'dust' || type === 'rock_debris')) return true;
        if (id === 'spaltschlag' && (type === 'dust' || type === 'rock_debris')) { split(at.x, at.z, c); return true; }
        if (id === 'flammenstoss' && type === 'fire') { if (!c.n++) tongue(c.p, c.yaw, c.def?.waveLength ?? 5); return true; }
        if (id === 'feuerring' && type === 'fire') return true;
        if (id === 'dornenranken' && type === 'magic_nature') { briars.burst(at.x, at.z, c.yaw, c.n++); return true; }
        if (id === 'runenwall' && type === 'magic_rune') { for (let i = count(14); i > 0; i--) spark(at.x + rnd(-0.4, 0.4), at.y + rnd(-0.4, 0.3), at.z + rnd(-0.4, 0.4), rnd(-0.8, 0.8), rnd(0.3, 1.8), rnd(-0.8, 0.8), rnd(0.5, 1.2), rnd(0.005, 0.009), RUNE, 0.9, false); return true; }
        if (id === 'heilender_tau' && type === 'heal') { dew(at, 56, 0.6, 1.3); light(_w.set(at.x, at.y + 0.5, at.z), { color: 0xd8ecd0, intensity: foes.onShot ? 6.5 : 3, dist: foes.onShot ? 6.5 : 5, dur: 0.9 });
          if (foes.onShot) for (let i = count(26); i > 0; i--) { const a = rnd(0, TAU), r = rnd(0.2, 1.1); mote(at.x + Math.sin(a) * r, at.y + rnd(-0.7, 0.9), at.z + Math.cos(a) * r, Math.cos(a) * 0.35, rnd(0.15, 0.7), -Math.sin(a) * 0.35, rnd(1.0, 2.2), rnd(0.007, 0.012), DAWN, rnd(0.7, 1.2)); }          // at night the drops carry their own light
          return true; }
      }
      if (type === 'heal' && o.scale === 0.6 && G.player?.classDef?.id === 'elf') { dew(at, 6, 0.4, 0.8); return true; }
      return false;
    },
    ring(at, r1, dur, hex) {
      const id = now?.id;
      if (id === 'erdstoss') { quake(at.x, at.z, r1); return true; }
      if (id === 'feuerring') { burnRing(at.x, at.z, r1); return true; }
      if (id === 'runenwall') return true;                 // the wall itself comes with the next picture
      if (id === 'heilender_tau') { mist(at.x, at.z, r1); return true; }
      if (hex === 0xffc46a) { glow(at.x, at.z, r1, dur); return true; }
      return hex === 0xfff0c0;
    },
    /** Briars that hold somebody who is bound. */
    hold(x, z, r) { for (let i = 0; i < 2; i++) { const a = rnd(0, TAU); briars.shoot(x + Math.sin(a) * r * 1.3, z + Math.cos(a) * r * 1.3, a + Math.PI / 2 + rnd(-0.5, 0.5), rnd(0.55, 0.8), 1.3); } },
    update(dt) { if (!active) return; wall.update(dt); briars.update(dt); roll(dt); },
    clear() { briars.clear(); wall.off(); },
  };
}
