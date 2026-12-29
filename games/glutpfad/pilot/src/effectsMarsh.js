// Effects of the marsh (chapter 3 only; effects.js fetches this file next to effectsForest.js, see `joined` there): mud and water that answer
// feet, claws and fists, bubbles that rise from below, roots that break out of the ground, the Moorkriecher, the Moorschrat, the Moormutter,
// and what is left of those who die here: they turn to peat and sink, the water closes over them.
//   burst(type, p, k, n) / ring(p, r1, dur, color) → true when it has drawn it · update(dt, camera) · clear() · setActive(on)
//   splash(x, z, k, vx, vz)   mud or water, whatever lies there     erupt(x, z, k)   something comes up     rootsAt(x, z, k, life)
// Reads the running actions of the foes and the game's own calls; sounds and rules stay with the game.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { getNoiseTexture } from '../../src/render/materials.js';
import { createPools, createWaves } from './pools.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + (b - a) * Math.random(), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const MUD = [0.105, 0.085, 0.062], SPRAY = [0.50, 0.53, 0.53], FOG = [0.50, 0.54, 0.52], SPORE = [0.40, 0.44, 0.24], DROP = [0.85, 0.95, 1.0], MIRE = [0.30, 0.25, 0.18], MOSS = [1.9, 2.6, 0.75], PALE = [2.4, 2.9, 1.5];
const _a = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
/** Creatures of this place by the id of their figure. */
const FEN = new Set(['moorkriecher', 'schrat', 'moormutter']);

// ── flat rings on the water, sheets of water thrown up, bubbles in the mud: one draw
const VERT = /* glsl */`
attribute vec4 iAt, iK; attribute vec3 iTone; varying vec2 vQ; varying vec4 vK; varying vec3 vTone; varying float vDist;
void main() {
  vec2 q = position.xy * 2.0; vQ = q; vK = iK; vTone = iTone; vec3 p = iAt.xyz;
  if (iK.x < 0.5) p += vec3(q.x, 0.0, q.y) * iAt.w;
  else { vec3 side = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); p += side * q.x * iAt.w + vec3(0.0, (q.y * 0.5 + 0.5) * iAt.w * (iK.x < 1.5 ? 1.15 : 1.0), 0.0); if (iK.x > 1.5) { vec3 to = normalize(cameraPosition - p); p += to * iAt.w * 0.3 - vec3(0.0, iAt.w * 0.12, 0.0); } }
  vec4 mv = viewMatrix * vec4(p, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;                 // second output of post.js, see effects.js
#define FX_MAIN main
uniform sampler2D tNoise; uniform float uTime, uFogDensity; uniform vec3 uShine; varying vec2 vQ; varying vec4 vK; varying vec3 vTone; varying float vDist;
void FX_MAIN() {
  float k = vK.y, a = 0.0; vec3 c = vec3(0.0);
  if (vK.x < 0.5) {                                          // rings run outwards: the slope towards the sky is bright, the other dark
    float r = length(vQ), an = atan(vQ.y, vQ.x), n = texture2D(tNoise, vQ * 0.12 + vK.z).r - 0.5, x = r + n * 0.05, front = 0.12 + 0.86 * (1.0 - pow(1.0 - k, 2.0));
    float w = sin((x - front) * 46.0), body = smoothstep(front, front - 0.05, x) * smoothstep(front - 0.42, front - 0.05, x), out_ = pow(1.0 - k, 1.4) * smoothstep(1.0, 0.86, r);
    float lit = w * 0.5 + 0.5; c = uShine * vec3(0.95, 1.0, 1.0) * lit * lit * 0.85; a = body * out_ * (0.16 + 0.44 * abs(w));
  } else if (vK.x < 1.5) {                                   // a torn sheet, thrown up and falling back
    float y = vQ.y * 0.5 + 0.5, x = vQ.x, up = 4.0 * k * (1.0 - k) * 0.95 + 0.04, lean = x * (0.72 - 0.30 * k);
    float n = texture2D(tNoise, vec2(x * 0.55 + vK.z, y * 0.10 - k * 0.22 + vK.z * 3.0)).r, m = texture2D(tNoise, vec2(x * 1.9 + vK.z * 2.0, y * 0.7 - k * 0.9)).g;
    float edge = up * (0.40 + 0.95 * n) * (1.0 - 0.75 * x * x), q = y - edge; a = smoothstep(0.05, -0.10, q) * smoothstep(0.98, 0.70, abs(x)) * smoothstep(0.0, 0.04, y + 0.02);
    float holes = smoothstep(0.30 + 0.42 * k, 0.62 + 0.25 * k, m * 0.65 + n * 0.45); a *= mix(1.0, holes, smoothstep(0.05, 0.5, k + y * 0.3)); a *= smoothstep(1.0, 0.75, k);
    float shine = smoothstep(-0.16, 0.0, q) * 0.8 + smoothstep(0.55, 0.8, m) * 0.6; c = vTone * uShine * (0.55 + 1.3 * shine) * (0.7 + 0.6 * y); a *= 0.82;
  } else {                                                   // a bubble swells, stands, bursts
    float g = smoothstep(0.0, 0.62, k), pop = smoothstep(0.86, 1.0, k), R = 0.80 * g * (1.0 + 0.18 * pop); vec2 p = vec2(vQ.x, vQ.y * 0.5 + 0.5); float r = length(vec2(p.x, p.y * 1.25)) / max(R, 0.001);
    float z = sqrt(max(0.0, 1.0 - r * r)); vec3 nn = normalize(vec3(p.x / max(R, 0.001), p.y * 1.25 / max(R, 0.001), z + 0.05)); float fres = pow(1.0 - z, 2.2), hi = pow(max(dot(nn, normalize(vec3(-0.35, 0.72, 0.55))), 0.0), 26.0);
    a = smoothstep(1.0, 0.94, r) * step(0.0, p.y) * (0.62 + 0.38 * fres) * (1.0 - pop); c = vTone * uShine * (0.5 + 0.8 * max(nn.y, 0.0)) + uShine * (fres * 0.38 + hi * 1.4);
  }
  a *= vK.w * exp(-uFogDensity * uFogDensity * vDist * vDist); if (a < 0.006) discard; gl_FragColor = vec4(c * a, a); fxExtra = vec4(0.0, 0.0, 0.0, a);
}`;
const MAX = 90, ROOTS = 44;

/** One root: bent cone with knots, growing along +y, tip bent over to +z; length 1. */
function rootShape() {
  const rings = 11, sides = 7, pos = [], nor = [], col = [], idx = [];
  const at = (t) => [0.05 * Math.sin(t * 6), Math.sin(Math.min(t * 1.45, 1.75)) * 0.95, 0.06 + 0.62 * t * t], rad = (t) => 0.085 * Math.pow(1 - t, 0.8) * (1 + 0.20 * Math.sin(t * 19)) + 0.004;
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++) {
    const t = i / rings, a = j / sides * TAU, c = at(t), n = at(Math.min(1, t + 0.02)), y = [n[0] - c[0], n[1] - c[1], n[2] - c[2]], l = Math.hypot(...y) || 1, u = [1, 0, 0], v = [0, -y[2] / l, y[1] / l], r = rad(t) * (1 + 0.22 * Math.sin(a * 3 + t * 9));
    const d = [u[0] * Math.cos(a) + v[0] * Math.sin(a), u[1] * Math.cos(a) + v[1] * Math.sin(a), u[2] * Math.cos(a) + v[2] * Math.sin(a)], s = (0.6 + 0.5 * Math.sin(a * 3 + t * 9)) * (0.75 + 0.35 * Math.sin(t * 31 + a));
    pos.push(c[0] + d[0] * r, c[1] + d[1] * r - 0.12, c[2] + d[2] * r); nor.push(...d); col.push(0.052 * s + 0.010, 0.038 * s + 0.008, 0.024 * s + 0.006);
    if (i < rings && j < sides) { const o = i * (sides + 1) + j; idx.push(o, o + sides + 1, o + 1, o + 1, o + sides + 1, o + sides + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

/** Her pools: green scum that turns slowly, seeds of light in it, foam at the edge. */
const SCUM = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;                 // second output of post.js, see effects.js
#define FX_MAIN main
uniform sampler2D tNoise; uniform float uTime, uFogDensity; uniform vec3 uShine; varying vec2 vQ; varying vec4 vK; varying float vDist;
void FX_MAIN() {
  float r = length(vQ), an = atan(vQ.y, vQ.x), k = vK.x; vec2 d = vec2(vK.y * 5.0, vK.y * 9.0), w = vQ * vK.w * 0.15;
  float turn = uTime * 0.10 * (1.0 - 0.6 * r) + vK.y * 6.0, c = cos(turn), s = sin(turn); vec2 q = mat2(c, -s, s, c) * w + d;
  float lobe = texture2D(tNoise, vec2(cos(an), sin(an)) * 0.11 + d).r, edge = 0.72 + 0.40 * (lobe - 0.4); edge *= smoothstep(0.0, 0.10, k) * smoothstep(1.0, 0.80, k);
  float in_ = smoothstep(edge, edge - 0.10, r); if (in_ < 0.01) discard;
  float n1 = texture2D(tNoise, q).r, n2 = texture2D(tNoise, q * 3.1 + n1 * 0.2).g, n3 = texture2D(tNoise, q * 9.0).b, mat_ = smoothstep(0.34, 0.60, n1 * 0.6 + n2 * 0.4), rim = smoothstep(edge - 0.16, edge - 0.03, r);
  vec3 scum = mix(vec3(0.05, 0.075, 0.018), vec3(0.20, 0.25, 0.05), n3 * mat_) * uShine * 2.4 + vec3(0.55, 0.62, 0.42) * uShine * rim * smoothstep(0.35, 0.7, n3) * 1.6;
  float seeds = pow(smoothstep(0.62, 0.86, n3 * 0.6 + n2 * 0.5), 2.0) * (0.5 + 0.5 * sin(uTime * 2.2 + n1 * 30.0)); vec3 glow = vec3(0.42, 0.62, 0.15) * (seeds * 0.75 + 0.03 * mat_ + 0.16 * rim);
  float f = exp(-uFogDensity * uFogDensity * vDist * vDist), a = in_ * (0.50 + 0.42 * mat_); gl_FragColor = vec4((scum * a + glow * in_) * f, a * f); fxExtra = vec4(0.0, 0.0, 0.0, a * f);
}`;

export function createMarshEffects(kit) {
  const { root, puff, bit, spark, gleam, mote, mark, count, groundAt } = kit, seen = new WeakMap(), things = [], roots = [], later = [];
  let active = false, time = 0, lampT = 0, bubbleT = 1;

  const g = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1); g.index = plane.index; g.setAttribute('position', plane.attributes.position);
  const [tAt, tK, tTone] = [['iAt', 4], ['iK', 4], ['iTone', 3]].map(([n, s]) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; }); g.instanceCount = 0;
  const U = { uTime: { value: 0 }, uFogDensity: { value: 0 }, uShine: { value: new THREE.Color(0.4, 0.42, 0.42) }, tNoise: { value: getNoiseTexture() } };
  const quads = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'real:marsh', uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  quads.frustumCulled = false; quads.matrixAutoUpdate = false; quads.renderOrder = 11; quads.name = 'real:fx:marsh'; quads.visible = false;
  const scum = createPools({ max: 12, fragment: SCUM, uniforms: U, groundAt, name: 'scum' });
  const waves = createWaves({ uniforms: U, groundAt, name: 'wave', water: 1, high: 0.75 }); let rings = [];
  const wood = new THREE.InstancedMesh(rootShape(), new THREE.MeshStandardMaterial({ name: 'real:roots', vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }), ROOTS); wood.count = 0; wood.visible = false; wood.frustumCulled = false; wood.castShadow = false; wood.receiveShadow = true; wood.name = 'real:fx:roots';

  // ── small words
  const light = (x, y, z, color, intensity, dist, dur) => kit.light(_a.set(x, y, z), { color, intensity, dist, dur });
  const floor = (x, z, y = 0) => { const h = G.level?.heightAt?.(x, z); return Number.isFinite(h) ? h : y; };
  /** How deep the water stands here (0 = none), and how soft the ground is. */
  const depth = (x, z) => { const T = G.level?.terrain, d = T?.waterDepthAt?.(x, z) ?? 0; return d > 0 && G.level?.surfaceAt?.(x, z) !== 'wood' ? d : 0; };
  const soft = (x, z) => { const s = G.level?.surfaceAt?.(x, z); return s === 'wood' || s === 'stone' ? 0 : s === 'mud' || s === 'water' ? 1 : 0.55; };
  const bone = (a, ...names) => { const own = a.visual?.real?.bones, drv = a.visual?.rig?.bones; for (const n of names) { const b = own?.[n] ?? drv?.[n]; if (b) return b.matrixWorld.elements; } return null; };
  const thing = (kind, x, y, z, size, life, strength = 1, tone = MIRE, wait = 0) => { if (things.length >= MAX) things.shift(); things.push({ kind, x, y, z, size, life, strength, tone, t: -wait, seed: Math.random() }); };
  const ripple = (x, z, size, life = 1.4, strength = 0.8, wait = 0) => { const d = depth(x, z); if (d > 0.02 || soft(x, z) > 0.9) thing(0, x, groundAt(x, z, 0) + 0.025, z, size, life, d > 0.02 ? strength : strength * 0.45, MIRE, wait); };
  const drops = (x, y, z, n, v, up, vx = 0, vz = 0) => { for (let i = count(n); i > 0; i--) { const a = rnd(0, TAU), s = v * Math.sqrt(Math.random()), l = U.uShine.value.r * 1.1; spark(x + Math.cos(a) * 0.08, y, z + Math.sin(a) * 0.08, Math.cos(a) * s + vx, rnd(0.35, 1) * up, Math.sin(a) * s + vz, rnd(0.35, 0.9), rnd(0.005, 0.012), [DROP[0] * l, DROP[1] * l, DROP[2] * l], rnd(0.7, 1.4), true); } };
  const clods = (x, y, z, n, vx, vz, up, wide = 0.15) => { for (let i = count(n); i > 0; i--) bit(kit.CHIP, x + rnd(-wide, wide), y + 0.04, z + rnd(-wide, wide), vx * rnd(0.2, 1) + rnd(-1, 1), rnd(0.35, 1) * up, vz * rnd(0.2, 1) + rnd(-1, 1), rnd(0.6, 1.4), rnd(0.014, 0.050), 0.24, { fall: 10, drag: 0.4, turb: 0, bounce: 0.03 }); };
  const greens = (x, y, z, n, vx, vz, up, wide = 0.3) => { for (let i = count(n); i > 0; i--) bit(Math.random() < 0.6 ? kit.BLADE : kit.LEAF, x + rnd(-wide, wide), y + rnd(0.03, 0.2), z + rnd(-wide, wide), vx * rnd(0.3, 1.1) + rnd(-1, 1), rnd(0.4, 1) * up, vz * rnd(0.3, 1.1) + rnd(-1, 1), rnd(0.9, 1.8), rnd(0.04, 0.075), 0.7, { fall: 4, drag: 1.9, turb: 2.5 }); };
  const bark = (x, y, z, n, vx, vz, up) => { for (let i = count(n); i > 0; i--) bit(Math.random() < 0.6 ? kit.CHIP : kit.FLAKE, x + rnd(-0.1, 0.1), y + rnd(-0.1, 0.1), z + rnd(-0.1, 0.1), vx * rnd(0.3, 1.2) + rnd(-0.9, 0.9), rnd(-0.2, 1) * up, vz * rnd(0.3, 1.2) + rnd(-0.9, 0.9), rnd(0.7, 1.6), rnd(0.014, 0.045), 0.42, { fall: 8, drag: 0.9, turb: 1, bounce: 0.2 }); };
  const seeds = (x, y, z, n, wide, up, tone = MOSS, bright = 0.8) => { for (let i = count(n); i > 0; i--) { const a = rnd(0, TAU), r = wide * Math.sqrt(Math.random()); mote(x + Math.cos(a) * r, y + rnd(-0.15, 0.25), z + Math.sin(a) * r, Math.sin(a) * 0.25, rnd(0.25, 1) * up, -Math.cos(a) * 0.25, rnd(1.2, 2.8), rnd(0.005, 0.010), tone, rnd(0.5, 1) * bright); } };
  const muck = (x, y, z, n, vx, vz, size, alpha = 0.7) => { for (let i = count(n); i > 0; i--) puff(x + rnd(-0.2, 0.2) * size, y + 0.08, z + rnd(-0.2, 0.2) * size, vx * rnd(0.2, 0.8) + rnd(-0.6, 0.6), rnd(0.5, 1.5), vz * rnd(0.2, 0.8) + rnd(-0.6, 0.6), rnd(0.40, 0.75), 0.16 * size, rnd(0.45, 0.75) * size, MUD, alpha, { drag: 2.2, rise: -2.2 }); };

  /** Something heavy meets the ground: water where water stands, mud where it is soft, else grass and earth. */
  function splash(x, z, k = 1, vx = 0, vz = 0) {
    const d = depth(x, z), y = groundAt(x, z, 0), s = soft(x, z), r = Math.sqrt(k);
    if (d > 0.03) {
      thing(1, x, y - 0.03, z, 0.85 * r, 0.62 * Math.sqrt(r), 1, SPRAY); if (k > 0.8) thing(1, x + rnd(-0.2, 0.2), y - 0.03, z + rnd(-0.2, 0.2), 1.15 * r, 0.8 * Math.sqrt(r), 0.75, SPRAY, 0.05);
      drops(x, y + 0.05, z, 17 * k, 2.0 * r, 4.4 * r, vx * 0.3, vz * 0.3); ripple(x, z, 1.5 * r, 1.5); ripple(x, z, 2.2 * r, 2.2, 0.6, 0.14); clods(x, y, z, 4 * k, vx * 0.4, vz * 0.4, 3.0 * r);
      for (let i = 0; i < 2; i++) puff(x, y + 0.15, z, vx * 0.2 + rnd(-0.4, 0.4), rnd(0.4, 0.9), vz * 0.2 + rnd(-0.4, 0.4), rnd(0.6, 1.0), 0.2 * r, 0.75 * r, SPRAY, 0.20, { drag: 2.2 });
    } else if (s > 0) {
      if (s > 0.9 || k > 1.2) thing(1, x, y - 0.03, z, 0.62 * r * s, 0.5 * Math.sqrt(r), 0.95, MIRE);
      clods(x, y, z, 13 * k * s, vx * 0.5, vz * 0.5, 3.8 * r, 0.2 * r); drops(x, y + 0.05, z, 6 * k * s, 1.5 * r, 3.2 * r, vx * 0.3, vz * 0.3); muck(x, y, z, 2.2 * k * s, vx, vz, r); if (s < 0.9) greens(x, y, z, 6 * k, vx * 0.5, vz * 0.5, 2.6 * r);
      mark(kit.DUSTED, x, z, 0.55 * r, 0.55 * r, rnd(0, TAU), 9, 0.55);
    } else for (let i = count(4 * k); i > 0; i--) puff(x + rnd(-0.2, 0.2), y + 0.08, z + rnd(-0.2, 0.2), vx * 0.3 + rnd(-0.7, 0.7), rnd(0.1, 0.4), vz * 0.3 + rnd(-0.7, 0.7), rnd(0.7, 1.2), 0.2, 0.7 * r, FOG, 0.24, { drag: 2.6 });
  }
  /** Something comes up from below: bubbles first, then the ground opens. */
  function erupt(x, z, k = 1) {
    for (let i = 0; i < 5; i++) { const a = rnd(0, TAU), r = rnd(0.1, 0.55) * k; thing(2, x + Math.cos(a) * r, groundAt(x, z, 0) - 0.02, z + Math.sin(a) * r, rnd(0.08, 0.18) * k, rnd(0.35, 0.6), 1, MIRE, i * 0.05); }
    splash(x, z, 1.1 * k); later.push([0.16, () => { splash(x, z, 1.5 * k); const y = groundAt(x, z, 0); clods(x, y, z, 12 * k, 0, 0, 4.4, 0.4 * k); drops(x, y + 0.3, z, 14 * k, 1.8, 3.6); ripple(x, z, 2.6 * k, 2.2, 0.8, 0.1); }]);
  }
  function bubbles(x, z, n, wide, size = 1) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), r = wide * Math.sqrt(Math.random()), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (soft(px, pz) > 0.5) { const wait = rnd(0, 1.4), life = rnd(0.5, 1.1); thing(2, px, groundAt(px, pz, 0) - 0.015, pz, rnd(0.05, 0.13) * size, life, 1, MIRE, wait); if (i % 2) later.push([wait + life * 0.95, () => { ripple(px, pz, 0.35 * size, 0.8, 0.6); drops(px, groundAt(px, pz, 0) + 0.04, pz, 3, 0.4, 1.1); }]); } } }
  function rootsAt(x, z, k = 1, life = 1.6, yaw = rnd(0, TAU), wait = 0) { if (roots.length >= ROOTS) roots.shift(); roots.push({ x, z, y: floor(x, z), k, life, yaw, t: -wait, lean: rnd(-0.25, 0.25), seed: rnd(0, 9) }); }

  // ── what the creatures do ───────────────────────────────────────────────────────────────────────────────
  const state = (a) => { let s = seen.get(a); if (!s) seen.set(a, s = { x: a.pos.x, z: a.pos.z, act: null, t: 0, step: 0, drip: rnd(0, 1), sunk: false, up: [0, 0], met: false }); return s; };
  const passes = (s, t0, t) => s.was < t0 && t >= t0;

  function crawler(a, s, dt, near) {
    const { x, z } = a.pos, y = groundAt(x, z, a.pos.y), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), def = s.def, body = a.visual.real;
    body.onStep ??= (at, speed) => { const d = depth(at.x, at.z); if (near < 16 && (d > 0.02 || Math.random() < 0.5)) { ripple(at.x, at.z, 0.45, 0.9, 0.6); drops(at.x, groundAt(at.x, at.z, 0) + 0.03, at.z, d > 0.02 ? 3 : 1.2, 0.5, 1.2); if (speed > 2) clods(at.x, groundAt(at.x, at.z, 0), at.z, 1.2, -fx, -fz, 1.4, 0.04); } };
    if (def?.kind === 'lunge') {
      const wind = def.windup ?? 0.65;
      if (s.at < wind) { s.step += dt * (6 + 16 * s.at / wind); while (s.step > 1) { s.step--; clods(x - fx * 0.45, y, z - fz * 0.45, 1.4, -fx * 2.6, -fz * 2.6, 1.6, 0.3); if (Math.random() < 0.3) ripple(x + rnd(-0.4, 0.4), z + rnd(-0.4, 0.4), 0.7, 0.8, 0.7); } }
      if (passes(s, wind, s.at)) { splash(x - fx * 0.3, z - fz * 0.3, 1.2, -fx * 2.5, -fz * 2.5); s.fly = 1e-4; }
    } else if (def && passes(s, def.windup ?? 0.5, s.at)) { const px = x + fx * 0.85, pz = z + fz * 0.85; clods(px, y, pz, 5, fx * 1.5, fz * 1.5, 2.2); drops(px, y + 0.25, pz, 6, 1.4, 1.8, fx, fz); }
    if (s.fly) { s.fly += dt; drops(x, a.pos.y + (a.yOffset ?? 0) + 0.25, z, dt * 60, 0.6, 0.6, 0, 0); if (s.speed < 5 && s.fly > 0.08) { splash(x, z, 1.3, s.vx * 0.4, s.vz * 0.4); s.fly = 0; } else if (s.fly > 1.4) s.fly = 0; }
  }
  function feet(a, s, k) {                                   // heavy feet in the mud
    for (let i = 0; i < 2; i++) {
      const m = bone(a, i ? 'footR' : 'footL'); if (!m) return; const up = m[13] - floor(m[12], m[14], m[13]) - 0.10 * k;
      if (up > 0.10 * k) s.up[i] = 1; else if (s.up[i] && up < 0.06 * k) { s.up[i] = 0; splash(m[12], m[14], 0.55 * k, s.vx * 0.3, s.vz * 0.3); }
    }
  }
  function schrat(a, s, dt) {
    const { x, z } = a.pos, y = groundAt(x, z, a.pos.y), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), def = s.def, wind = def?.windup ?? 1; feet(a, s, 1.1);
    if (def?.kind === 'slam' && passes(s, wind, s.at)) {
      const px = x + fx * (def.offset ?? 1.6), pz = z + fz * (def.offset ?? 1.6); splash(px, pz, 3.2, fx, fz); clods(px, y, pz, 22, 0, 0, 5, 0.6); for (let i = 0; i < 5; i++) { const q = a.yaw + rnd(-1.4, 1.4); splash(px + Math.sin(q) * 1.1, pz + Math.cos(q) * 1.1, 0.8, Math.sin(q) * 2, Math.cos(q) * 2); } mark(kit.CRACKS, px, pz, 1.5, 1.5, rnd(0, 6), 0.01, 0); light(px, y + 0.4, pz, 0xb8c0a0, 1.5, 4, 0.12);
    }
    if (def?.kind === 'charge' && s.at > wind && s.speed > 4) { s.step += dt * s.speed; while (s.step > 0.75) { s.step -= 0.75; splash(x + rnd(-0.4, 0.4), z + rnd(-0.4, 0.4), 0.9, s.vx * 0.4, s.vz * 0.4); bark(x, y + 1.2, z, 2, -s.vx * 0.3, -s.vz * 0.3, 1.5); } }
    if (def && s.at < wind && Math.random() < dt * 14) for (const n of ['handL', 'handR']) { const m = bone(a, n); if (m) clods(m[12], m[13], m[14], 1.2, 0, 0, 0.4, 0.15); }       // mud falls from the lifted fists
  }
  function mother(a, s, dt, near) {
    const { x, z } = a.pos, y = groundAt(x, z, a.pos.y), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), def = s.def, wind = def?.windup ?? 1, k = def ? clamp(s.at / wind, 0, 1) : 0;
    const h = bone(a, 'sock_heart', 'chest');
    if (h && a.alive && near < 26) { if ((lampT -= dt) < 0) { lampT = 0.22; light(h[12] + fx * 0.5, h[13], h[14] + fz * 0.5, 0xcfe08a, 3.2 + 4 * k, 6 + 2 * k, 0.45); } gleam(h[12], h[13], h[14], 0.5 + 0.3 * k, MOSS, 0.03 + 0.05 * k, dt); }
    for (let i = 0; i < 3; i++) { const m = bone(a, `lure${i}_3`); if (m && near < 24 && a.alive && Math.random() < dt * 1.6) mote(m[12], m[13] - 0.4, m[14], rnd(-0.1, 0.1), -0.15, rnd(-0.1, 0.1), rnd(1.4, 2.6), rnd(0.006, 0.010), PALE, 0.8); }
    s.step += s.speed * dt; if (s.step > 0.55) { s.step = 0; for (let i = 0; i < 3; i++) splash(x + rnd(-0.7, 0.7), z + rnd(-0.7, 0.7), 0.35); ripple(x, z, 2.6, 2, 0.5); }
    if (!def) return;
    if (def.kind === 'lines') {                              // roots run under the ground towards you, then break out: see burst
      if (s.fresh || Math.random() < dt * 7) for (let i = 0; i < 2; i++) { const q = a.yaw + rnd(-0.5, 0.5), d = rnd(1, 2 + 10 * k); bubbles(x + Math.sin(q) * d, z + Math.cos(q) * d, 1, 0.3, 1.3); }
      if (passes(s, wind, s.at)) for (let i = 0; i < 6; i++) { const q = rnd(0, TAU), r = rnd(0.8, 1.3); rootsAt(x + Math.sin(q) * r, z + Math.cos(q) * r, 0.8, 1.5, q); splash(x + Math.sin(q) * r, z + Math.cos(q) * r, 0.6); }
    } else if (def.kind === 'melee') { if (passes(s, wind, s.at)) for (let i = 0; i < 9; i++) { const q = a.yaw + (i / 8 - 0.5) * (def.arc ?? 2.4), r = rnd(2, 3.6), px = x + Math.sin(q) * r, pz = z + Math.cos(q) * r; splash(px, pz, 0.6, Math.cos(q) * 3, -Math.sin(q) * 3); } }
    else if (def.kind === 'slam') { if (passes(s, wind, s.at)) { const r = def.r ?? 5; for (let i = 0; i < 16; i++) { const q = i / 16 * TAU + rnd(-0.15, 0.15), d = rnd(0.3, 0.92) * r; rootsAt(x + Math.sin(q) * d, z + Math.cos(q) * d, rnd(0.9, 1.7), 1.5, q + Math.PI, rnd(0, 0.12)); if (i % 2) splash(x + Math.sin(q) * d, z + Math.cos(q) * d, 1.2); } } }
    else if (def.kind === 'gust') { if (s.at > wind * 0.6) { const r = def.r ?? 14; for (let i = count(dt * 46); i > 0; i--) { const q = rnd(0, TAU), d = rnd(2.5, r); const px = x + Math.sin(q) * d, pz = z + Math.cos(q) * d, v = rnd(3, 6); const w = Math.random(); if (w < 0.35) puff(px, groundAt(px, pz, y) + 0.25, pz, -Math.sin(q) * v, 0.1, -Math.cos(q) * v, rnd(0.8, 1.3), 0.3, 1.0, FOG, 0.24, { drag: 0.6 }); else if (w < 0.8) drops(px, groundAt(px, pz, y) + 0.06, pz, 1.4, 0.2, 0.9, -Math.sin(q) * v, -Math.cos(q) * v); else greens(px, groundAt(px, pz, y), pz, 1, -Math.sin(q) * v, -Math.cos(q) * v, 1); if (Math.random() < 0.12) ripple(px, pz, 0.8, 0.9, 0.8); } } }        // everything runs towards her
    else if (def.kind === 'zone' || def.kind === 'summon') { const hd = bone(a, 'sock_head', 'head'); if (hd && s.at < wind + 0.5) for (let i = count(dt * 26); i > 0; i--) { const q = rnd(0, TAU), v = rnd(0.4, 1.6); puff(hd[12] + fx * 0.2, hd[13] - 0.15, hd[14] + fz * 0.2, fx * v * 1.6 + Math.sin(q) * 0.5, rnd(-0.3, 0.5), fz * v * 1.6 + Math.cos(q) * 0.5, rnd(0.9, 1.6), 0.15, rnd(0.6, 1.1), def.kind === 'zone' ? SPORE : FOG, 0.22, { drag: 1.5 }); if (i % 2) seeds(hd[12] + fx * 0.3, hd[13], hd[14] + fz * 0.3, 1, 0.3, 0.6); } if (passes(s, wind, s.at)) ripple(x, z, 6, 2.6, 0.7); }
    else if (def.kind === 'blink') { if (s.fresh) bubbles(x, z, 14, 1.4, 1.6); if (Math.random() < dt * 24) { const q = rnd(0, TAU); splash(x + Math.sin(q) * rnd(0.3, 1.1), z + Math.cos(q) * rnd(0.3, 1.1), 0.6); } if (passes(s, wind, s.at)) erupt(x, z, 1.7); }
  }
  /** Her pools of spores: a low veil that breathes, seeds of light over it. */
  function pools(a, dt) { const hz = a.hazards, own = hz?.mesh; if (own) own.visible = false; rings = hz.rings;      // the game's flat discs
    for (const zn of hz?.zones ?? []) { if (!zn.active) { if (zn.pool) { zn.pool.t = Math.max(zn.pool.t, zn.pool.life * 0.82); zn.pool = null; } continue; } if (!zn.pool || !scum.list.includes(zn.pool) || Math.hypot(zn.pool.x - zn.x, zn.pool.z - zn.z) > 0.3) zn.pool = scum.add(zn.x, zn.z, zn.r * 1.18, (zn.left ?? 8) + 1.2); const f = Math.min(1, zn.age * 2, zn.left); for (let i = count(dt * 13 * f); i > 0; i--) { const q = rnd(0, TAU), r = zn.r * Math.sqrt(Math.random()); puff(zn.x + Math.sin(q) * r, zn.y + rnd(0.05, 0.35), zn.z + Math.cos(q) * r, rnd(-0.15, 0.15), rnd(0.05, 0.22), rnd(-0.15, 0.15), rnd(1.4, 2.4), 0.4, rnd(0.9, 1.5), SPORE, 0.20 * f, { drag: 1 }); if (i % 2) seeds(zn.x + Math.sin(q) * r, zn.y + 0.2, zn.z + Math.cos(q) * r, 1, 0.3, 0.5, MOSS, 0.7); } } }

  /** They do not burn and do not crumble: water runs out of them, the ground takes them back. */
  function sink(a, s, dt) {
    const big = a.visual.id === 'moormutter' ? 2.2 : a.visual.id === 'schrat' ? 1.5 : 1, { x, z } = a.pos, at = a.corpseTime ?? 1.6, t = a.deadT ?? 0, m = bone(a, 'hips', 'body') ?? [], bx = m[12] ?? x, by = m[13] ?? a.pos.y, bz = m[14] ?? z;
    if (!s.sunk) {
      if (t > 0.25 && Math.random() < dt * 16) drops(bx + rnd(-0.3, 0.3) * big, by + rnd(0, 0.3) * big, bz + rnd(-0.3, 0.3) * big, 1.5, 0.3, 0.3);
      if (!s.fell && t > (a.visual.id === 'moorkriecher' ? 0.45 : 0.8)) { s.fell = true; splash(bx, bz, 1.6 * big); seeds(bx, by + 0.2, bz, 9 * big, 0.4 * big, 0.6); }
      if (t > at - 0.35) { s.sunk = true; bubbles(bx, bz, Math.round(9 * big), 0.7 * big, 1.1 * big); ripple(bx, bz, 1.6 * big, 2.4, 0.9); ripple(bx, bz, 2.3 * big, 3.2, 0.7, 0.5); later.push([1.0, () => { ripple(bx, bz, 1.4 * big, 2.6, 0.7); bubbles(bx, bz, 4, 0.4 * big, 0.9); }]); mark(kit.SCORCH, bx, bz, 0.8 * big, 0.8 * big, rnd(0, 6), 14, 0.5); seeds(bx, by + 0.1, bz, 12 * big, 0.5 * big, 0.9, PALE, 0.7); }
    } else if (t < at + 1.1) { if (Math.random() < dt * 9) drops(bx + rnd(-0.4, 0.4) * big, groundAt(bx, bz, 0) + 0.05, bz + rnd(-0.4, 0.4) * big, 2, 0.5, 1.4); if (Math.random() < dt * 6) muck(bx + rnd(-0.4, 0.4) * big, groundAt(bx, bz, 0), bz + rnd(-0.4, 0.4) * big, 1, 0, 0, 0.7 * big, 0.5); }
  }

  /** Far from any fight the bog still breathes: a bubble here, a ring there. */
  function breathe(dt, camera) {
    if ((bubbleT -= dt) > 0) return; bubbleT = rnd(0.25, 0.9); const p = G.player?.pos ?? camera.position, a = rnd(0, TAU), r = rnd(2.5, 11), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, d = depth(x, z);
    if (d > 0.03) { if (Math.random() < 0.55) bubbles(x, z, 1 + (Math.random() * 3 | 0), 0.25, 0.75); else ripple(x, z, rnd(0.3, 0.7), 1.6, 0.5); } else if (G.level?.surfaceAt?.(x, z) === 'mud') bubbles(x, z, 2, 0.2, 0.7);
  }

  function owner(p) { let best = null, near = 1.6; for (const a of G.actors ?? []) { const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - (a.radius ?? 0.4) * 0.5; if (d < near) { near = d; best = a; } } return best; }
  const boss = () => (G.enemies ?? []).find((e) => e.alive && e.visual?.id === 'moormutter') ?? null;

  function write(dt) {
    scum.update(dt); waves.draw(rings);
    let n = 0;
    for (let i = things.length - 1; i >= 0; i--) { const s = things[i]; s.t += dt; if (s.t >= s.life) { things.splice(i, 1); continue; } if (s.t < 0) continue; tAt.setXYZW(n, s.x, s.y, s.z, s.size); tK.setXYZW(n, s.kind, clamp(s.t / s.life, 0, 1), s.seed, s.strength); tTone.setXYZ(n, ...s.tone); n++; }
    g.instanceCount = n; quads.visible = n > 0; if (n) for (const t of [tAt, tK, tTone]) { t.clearUpdateRanges(); t.addUpdateRange(0, n * t.itemSize); t.needsUpdate = true; }
    let r = 0;
    for (let i = roots.length - 1; i >= 0; i--) {
      const s = roots[i]; s.t += dt; if (s.t >= s.life) { roots.splice(i, 1); continue; } if (s.t < 0) continue;
      const up = smooth(0, 0.13, s.t) * (1 + 0.12 * Math.sin(Math.min(s.t, 0.5) * 24) * Math.exp(-s.t * 7)) * smooth(s.life, s.life - 0.55, s.t), w = 0.05 * Math.sin(time * 3 + s.seed);
      _e.set(s.lean * 0.5 + w, s.yaw, s.lean, 'YXZ'); _m.compose(_a.set(s.x, s.y - 0.35 * s.k * (1 - up), s.z), _q.setFromEuler(_e), _s.set(s.k * (0.5 + 0.5 * up), s.k * Math.max(up, 0.02), s.k * (0.4 + 0.6 * up))); wood.setMatrixAt(r++, _m);
    }
    wood.count = r; wood.visible = r > 0; if (r) wood.instanceMatrix.needsUpdate = true;
  }

  return {
    quads, parts: [quads, wood, scum.mesh, waves.mesh], roots: wood, splash, erupt, bubbles, rootsAt,
    setActive(on) { if (on === active) return; active = on; kit.foes?.tone(on ? [0.52, 0.70, 0.42] : null, on ? 1 : 0); if (on) root.add(quads, wood, scum.mesh, waves.mesh); else { quads.removeFromParent(); wood.removeFromParent(); scum.mesh.removeFromParent(); waves.mesh.removeFromParent(); } },
    clear() { things.length = roots.length = later.length = 0; g.instanceCount = 0; wood.count = 0; quads.visible = wood.visible = false; scum.clear(); waves.clear(); },
    burst(type, p, k, n) {
      const who = owner(p), id = who?.visual?.id, ours = FEN.has(id);
      if (type === 'splash') { if (who && ours && !who.alive) return true; splash(p.x, p.z, clamp(k * 0.8, 0.3, 2.5)); return true; }
      if (type === 'shadow' && ours) { if (who.alive) { const s = state(who); if (!s.met) { s.met = true; erupt(p.x, p.z, id === 'moorkriecher' ? 1 : 1.6); } } return true; }                                   // somebody new comes up out of the bog
      if (type === 'magic_nature') { const b = boss(); if (b && b.act && /lines|summon/.test(b._act?.def?.kind) || who === b && b) { splash(p.x, p.z, 0.9); if (b._act?.def?.kind === 'lines') { rootsAt(p.x + rnd(-0.2, 0.2), p.z + rnd(-0.2, 0.2), rnd(0.9, 1.5), 1.7); rootsAt(p.x + rnd(-0.6, 0.6), p.z + rnd(-0.6, 0.6), rnd(0.5, 0.9), 1.4, rnd(0, TAU), 0.06); } return true; } return false; }
      if (type === 'hit' && ours) {                          // wood, shell and wet moss instead of ash
        const f = G.player, l = f ? Math.hypot(p.x - f.pos.x, p.z - f.pos.z) || 1 : 1, dx = f ? (p.x - f.pos.x) / l : 0, dz = f ? (p.z - f.pos.z) / l : 0, crit = n >= 12, r = (who.radius ?? 0.4) * 0.7, x = p.x - dx * r, z = p.z - dz * r;
        bark(x, p.y, z, crit ? 20 : 12, -dx * 1.6, -dz * 1.6, 2.6); drops(x, p.y, z, crit ? 16 : 9, 1.8, 1.8, -dx * 0.8, -dz * 0.8); clods(x, p.y, z, 5, dx, dz, 1.5); for (let i = 0; i < 2; i++) puff(x + rnd(-0.1, 0.1), p.y + rnd(-0.1, 0.1), z + rnd(-0.1, 0.1), rnd(-0.8, 0.8), rnd(-0.2, 0.6), rnd(-0.8, 0.8), rnd(0.35, 0.6), 0.14, 0.5, MIRE, 0.45, { drag: 3 });
        for (let i = count(crit ? 9 : 4); i > 0; i--) spark(x, p.y, z, -dx * 2 + rnd(-2, 2), rnd(0, 2.5), -dz * 2 + rnd(-2, 2), rnd(0.12, 0.3), 0.007, [9, 6, 2.6], 0.9, true); light(x, p.y + 0.1, z, 0xffd8a0, crit ? 3.5 : 2, 3.5, 0.12); return true;
      }
      if ((type === 'sparks' || type === 'ash_puff') && ours) { bark(p.x, p.y, p.z, n * 0.9, 0, 0, 2.4); drops(p.x, p.y, p.z, n * 0.5, 1.2, 1.4); return true; }
      return false;
    },
    ring(p, r1, dur, color) {
      const b = boss(); if (color !== 0x9fd24a && !(b && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 1.5)) { const who = owner(p); if (!who || !FEN.has(who.visual?.id)) return false; }
      const n = Math.round(clamp(r1 * 3, 6, 18)); for (let i = 0; i < n; i++) { const a = (i + rnd(-0.3, 0.3)) / n * TAU, d = r1 * 0.6; later.push([dur * 0.45, () => splash(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, 0.55, Math.sin(a) * 2.5, Math.cos(a) * 2.5)]); } ripple(p.x, p.z, r1 * 1.3, dur * 2.6, 0.9); return true;
    },
    update(dt, camera) {
      if (!active) return; time += dt; U.uTime.value = time;
      const sky = G.sky?.state, fog = G.scene?.fog; if (fog) U.uFogDensity.value = fog.density ?? 0;
      if (sky) { _c.copy(sky.ambientSky).multiplyScalar(sky.ambientIntensity * 0.40); U.uShine.value.copy(_c); _c.copy(sky.sunColor).multiplyScalar(sky.sunIntensity * 0.05); U.uShine.value.add(_c); }
      if (dt > 0) {
        rings = [];
        for (let i = later.length - 1; i >= 0; i--) if ((later[i][0] -= dt) <= 0) { const [, fn] = later[i]; later.splice(i, 1); fn(); }
        for (const a of G.actors ?? []) {
          const id = a.visual?.id; if (!FEN.has(id) || !a.visual.real?.active || !a.group?.visible) continue;
          const s = state(a), near = Math.hypot(a.pos.x - camera.position.x, a.pos.z - camera.position.z), act = a.act ? a._act : null, def = act?.def ?? null;
          s.vx = (a.pos.x - s.x) / dt; s.vz = (a.pos.z - s.z) / dt; s.speed = Math.min(16, Math.hypot(s.vx, s.vz)); s.x = a.pos.x; s.z = a.pos.z;
          s.fresh = !!def && (s.act !== def || act.t < s.t); s.was = s.fresh ? -1 : s.t; s.at = act?.t ?? 0; s.def = def; s.act = def; s.t = s.at;
          if (a.hazards) pools(a, dt); if (near > 38) continue; if (!a.alive) { sink(a, s, dt); continue; } s.sunk = s.fell = false;
          if (id === 'moorkriecher') crawler(a, s, dt, near); else if (id === 'schrat') schrat(a, s, dt); else mother(a, s, dt, near);
          if ((s.drip -= dt) < 0 && near < 14) { s.drip = id === 'moormutter' ? rnd(0.08, 0.25) : rnd(0.3, 0.9); const m = bone(a, ...(Math.random() < 0.5 ? ['handL', 'body'] : ['chest', 'body'])); if (m) drops(m[12] + rnd(-0.25, 0.25), m[13] - 0.05, m[14] + rnd(-0.25, 0.25), 1, 0.05, 0.05); }        // they are never dry
        }
        breathe(dt, camera);
      }
      write(dt);
    },
  };
}
