// Effects of the Flüsterwald (chapter 2 only, effects.js fetches this file when that chapter runs): the wolves and Grauzahn, the
// Wichtschamane and his curses, the bursting Irrlicht, the cold light that leaves whatever dies here, Milo asking the trees for resin.
//   const forest = createForestEffects(kit);  forest.burst(type, p, k, n) / forest.ring(p, r1, dur, color) → true when it has drawn it
//   forest.shot(p, o) a projectile was launched · forest.update(dt, camera) · forest.clear() · forest.setActive(on)
// Reads the running actions of the foes and the game's own calls; sounds and rules stay with the game.
import * as THREE from '../../src/three.js';
import { chapterInfo } from './chapters.js';
import { G } from '../../src/core/ctx.js';
import { getNoiseTexture } from '../../src/render/materials.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + (b - a) * Math.random(), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const PALE = [0.42, 0.44, 0.48], ASH = [0.30, 0.30, 0.31], EARTH = [0.44, 0.40, 0.34], MISTY = [0.46, 0.53, 0.58], DARK = [0.075, 0.075, 0.095];
const TEAL = [1.1, 4.6, 3.7], FROST = [1.5, 3.4, 6.2], CURSE = [1.9, 2.4, 7.2], AMBER = [7.5, 3.3, 0.55], BLOOD = [6.5, 0.75, 0.42];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

const OUT = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;                 // second output of post.js, see effects.js
#define FX_MAIN main
`;
// One quad per thing, turned to the camera. kind 0 = a curse in flight (long axis along its way), 1 = the shell of light when an Irrlicht bursts
const VERT = /* glsl */`
attribute vec4 iAt, iWay, iK;                                // place + size, way + stretch, kind · age · seed · strength
varying vec2 vQ; varying vec4 vK; varying float vStretch, vDist, vHigh;
void main() {
  vec4 mv = viewMatrix * vec4(iAt.xyz, 1.0); vec2 q = position.xy * 2.0; vQ = q; vK = iK; vStretch = 1.0;
  if (iK.x < 0.5) {
    vec3 s = mat3(viewMatrix) * iWay.xyz; float l = length(s.xy); vec2 ax = l > 1e-4 ? s.xy / l : vec2(1.0, 0.0); vStretch = 1.0 + iWay.w * clamp(l, 0.0, 1.0);
    mv.xy += (ax * (q.x - (vStretch - 1.0) * 0.5 * (1.0 - q.x)) + vec2(-ax.y, ax.x) * q.y) * iAt.w;                  // the head stays where the thing is, the tail grows behind it
  } else mv.xy += q * iAt.w;
  vHigh = iK.x < 0.5 ? 1.0 : smoothstep(-0.05, 0.75, (inverse(viewMatrix) * mv).y - iWay.x);           // never a hard cut where it meets the ground
  vDist = -mv.z; gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`${OUT}
uniform sampler2D tNoise; uniform float uTime, uFogDensity; varying vec2 vQ; varying vec4 vK; varying float vStretch, vDist, vHigh;
void FX_MAIN() {
  vec3 c = vec3(0.0); float a = 0.0, t = uTime + vK.z * 31.0;
  if (vK.x < 0.5) {                                          // a coal of cold light in a rag of black smoke that is torn off it
    float len = 1.0 + (vStretch - 1.0) * 0.5, x = (vQ.x - (vStretch - 1.0) * 0.5 * (1.0 - vQ.x)), back = max(-x, 0.0) / (vStretch + 0.01);       // x = 0 at the coal, in its own size
    vec2 n = texture2D(tNoise, vec2(x * 0.16 + t * 1.3, vQ.y * 0.24 + vK.z)).rg - 0.5, m = texture2D(tNoise, vec2(x * 0.42 + t * 2.4, vQ.y * 0.6)).rg - 0.5;
    float y = vQ.y + (n.x * 0.9 + m.y * 0.35) * smoothstep(0.0, 0.5, back + 0.12), r = length(vec2(x, y));
    float smoke = smoothstep(0.62 - 0.40 * back, 0.05, abs(y)) * smoothstep(1.0, 0.25, back) * smoothstep(0.75, 0.2, x) * smoothstep(-0.28, 0.22, n.y + m.x * 0.6 + 0.12);
    float heart = exp(-r * r * 30.0), veil = exp(-r * r * 6.5), thread = exp(-y * y * (60.0 + 260.0 * back)) * smoothstep(0.92, 0.0, back) * step(x, 0.05) * (0.45 + 1.5 * max(m.x, 0.0));
    c = vec3(0.80, 0.86, 1.0) * heart * 1.7 + vec3(0.20, 0.25, 0.95) * veil * 0.42 + vec3(0.34, 0.40, 1.0) * thread * 0.95;
    a = clamp(smoke * 0.78, 0.0, 1.0); c += vec3(0.010, 0.010, 0.018) * a + vec3(0.05, 0.05, 0.16) * smoke * max(n.x + 0.2, 0.0); a *= 1.0 - heart;
    float edge = smoothstep(1.0, 0.75, abs(vQ.y)) * smoothstep(1.0, 0.8, abs(vQ.x)); c *= edge; a *= edge;
  } else {                                                   // the veils fly apart: a torn shell that thins out as it grows, the last of the heart inside
    float k = vK.y, r = length(vQ), an = atan(vQ.y, vQ.x); vec2 dir = vec2(cos(an), sin(an));
    float n = texture2D(tNoise, dir * 0.22 + vec2(vK.z, -k * 0.22)).r, m = texture2D(tNoise, dir * 1.10 + r * 0.35 - vec2(k * 0.5, vK.z)).g;
    float R = (0.16 + 0.74 * (1.0 - pow(1.0 - k, 3.0))) * (0.80 + 0.42 * n), w = 0.035 + 0.13 * k, q = (r - R) / w, shell = exp(-q * q * (r > R ? 1.0 : 0.45)) * smoothstep(0.18 + 0.30 * k, 0.85, texture2D(tNoise, vQ * 0.42 + vK.z - vec2(0.0, k * 0.15)).r * 0.6 + m * 0.4 + 0.10 * (1.0 - k));
    float rays = smoothstep(0.42 + 0.25 * k, 0.85, n * 0.55 + m * 0.5) * smoothstep(R, R * 0.35, r) * (1.0 - k), heart = exp(-r * r * (14.0 + 90.0 * k)) * pow(1.0 - k, 3.0), gone = pow(1.0 - k, 1.3);
    c = mix(vec3(0.03, 0.26, 0.34), vec3(0.24, 0.86, 0.70), 1.0 - k * 0.8) * shell * 0.95 * gone + vec3(0.34, 0.90, 0.76) * rays * 0.35 * gone + vec3(0.82, 1.0, 0.93) * heart * 2.2;
    a = clamp(shell * 0.22 * gone, 0.0, 1.0); c *= smoothstep(1.0, 0.86, r);
  }
  c *= vK.w * vHigh; a *= vK.w * vHigh; float lum = max(c.r, max(c.g, c.b)); if (max(lum, a) < 0.004) discard;
  if (lum > 1.7) c *= (1.7 + (lum - 1.7) * 0.35) / lum;
  c *= exp(-uFogDensity * uFogDensity * vDist * vDist * 0.6); gl_FragColor = vec4(c, a); fxExtra = vec4(smoothstep(0.2, 0.6, lum) * 8.0, 0.0, 0.0, a);
}`;

const MAX = 14;
export function createForestEffects(kit) {
  const { root, puff, bit, spark, gleam, mote, mark, count, groundAt, dirt } = kit;
  const seen = new WeakMap(), curses = [], novas = [], threads = [], later = [];
  let active = false, time = 0, lampT = 0, milo = { light: null, flare: 0, pray: 0 };

  // ── the quads
  const g = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1); g.index = plane.index; g.setAttribute('position', plane.attributes.position);
  const at = ['iAt', 'iWay', 'iK'].map((n) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; }); g.instanceCount = 0;
  const U = { uTime: { value: 0 }, uFogDensity: { value: 0 }, tNoise: { value: getNoiseTexture() } };
  const quads = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'real:forest', uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  quads.frustumCulled = false; quads.matrixAutoUpdate = false; quads.renderOrder = 12; quads.name = 'real:fx:forest'; quads.visible = false;

  // ── small words
  const light = (x, y, z, color, intensity, dist, dur) => kit.light(_c.set(x, y, z), { color, intensity, dist, dur });
  const cold = (x, y, z, v, up, life, size, tone, bright) => { const a = rnd(0, TAU), s = v * Math.sqrt(Math.random()); mote(x, y, z, Math.sin(a) * s, up, Math.cos(a) * s, life, size, tone, bright); };
  const bone = (a, ...names) => { const own = a.visual?.real?.bones, drv = a.visual?.rig?.bones; for (const n of names) { const b = own?.[n] ?? drv?.[n]; if (b) return b.matrixWorld.elements; } return null; };
  const isBeast = (a) => a?.visual?.id === 'fahlwolf' || a?.visual?.id === 'grauzahn';
  const greens = (x, y, z, n, vx, vz, up, wide = 0.3) => { for (let i = count(n * 1.7); i > 0; i--) bit(Math.random() < 0.45 ? kit.BLADE : kit.LEAF + (Math.random() < 0.5 ? 0 : 1), x + rnd(-wide, wide), y + rnd(0.03, 0.2), z + rnd(-wide, wide), vx * rnd(0.3, 1.1) + rnd(-1, 1), rnd(0.4, 1) * up, vz * rnd(0.3, 1.1) + rnd(-1, 1), rnd(0.9, 2.0), rnd(0.045, 0.085), 1.05, { fall: 3.2, drag: 1.9, turb: 3 }); };
  const clods = (x, y, z, n, vx, vz, up) => { for (let i = count(n); i > 0; i--) bit(kit.CHIP, x + rnd(-0.15, 0.15), y + 0.05, z + rnd(-0.15, 0.15), vx * rnd(0.2, 1) + rnd(-0.8, 0.8), rnd(0.4, 1) * up, vz * rnd(0.2, 1) + rnd(-0.8, 0.8), rnd(0.6, 1.3), rnd(0.014, 0.042), 0.9, { fall: 10, drag: 0.5, turb: 0, bounce: 0.25 }); };
  const dust = (x, y, z, n, vx, vz, size, alpha = 0.62) => { const bare = dirt(x, z), tone = bare > 0.25 ? EARTH : MISTY; for (let i = count(n); i > 0; i--) puff(x + rnd(-0.25, 0.25) * size, y + 0.1, z + rnd(-0.25, 0.25) * size, vx * rnd(0.2, 0.9) + rnd(-0.5, 0.5), rnd(0.15, 0.6), vz * rnd(0.2, 0.9) + rnd(-0.5, 0.5), rnd(0.9, 1.7), 0.28 * size, rnd(0.8, 1.25) * size, tone, bare > 0.25 ? alpha : alpha * 0.8, { drag: 2.6, rise: 0.03 }); };
  /** Ground torn up in a circle: a body comes down or pushes off. */
  function thump(x, z, k, vx = 0, vz = 0) {
    const y = groundAt(x, z, 0), n = Math.round(6 + 4 * k);
    for (let i = 0; i < n; i++) { const a = (i + rnd(-0.3, 0.3)) / n * TAU, c = Math.sin(a), s = Math.cos(a), v = rnd(1.4, 2.4) * k; dust(x + c * 0.3 * k, y, z + s * 0.3 * k, 1, c * v * 1.6 + vx * 0.4, s * v * 1.6 + vz * 0.4, 0.8 * k); }
    greens(x, y, z, dirt(x, z) > 0.4 ? 5 * k : 13 * k, vx * 0.5, vz * 0.5, 3.0 * Math.sqrt(k), 0.45 * k); clods(x, y, z, 9 * k, vx * 0.5, vz * 0.5, 3.6 * Math.sqrt(k));
    mark(kit.DUSTED, x, z, 0.75 * k, 0.75 * k, rnd(0, TAU), 7, 0.75);
  }

  // ── wolves ─────────────────────────────────────────────────────────────────────────────────────────────
  /** Breath in the cold: a plume out of the open mouth. */
  function breath(a, n, fast, size, alpha) {
    const m = bone(a, 'jaw', 'head'); if (!m) return; const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), r = (a.visual?.id === 'grauzahn' ? 0.42 : 0.26);
    for (let i = count(n); i > 0; i--) puff(m[12] + fx * r, m[13] + rnd(-0.02, 0.05), m[14] + fz * r, fx * fast * rnd(0.6, 1.1) + rnd(-0.12, 0.12), rnd(0.05, 0.35), fz * fast * rnd(0.6, 1.1) + rnd(-0.12, 0.12), rnd(0.8, 1.5), size * 0.35, size * rnd(0.9, 1.4), MISTY, alpha, { drag: 2.2, rise: 0.10, fade: 0.15 });
  }
  function howl(a, s, dt, k, strong) {                       // head thrown back: breath and cold light go up, leaves shiver away from him
    const m = bone(a, 'jaw', 'head'); if (!m) return;
    s.plume = (s.plume ?? 0) + dt * 11 * strong; const push = smooth(0.12, 0.35, k) * smooth(1, 0.8, k);
    while (s.plume > 1) { s.plume--; if (push < 0.05) continue; const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); puff(m[12] + fx * 0.15, m[13] + 0.12, m[14] + fz * 0.15, fx * rnd(0.3, 0.8) + rnd(-0.15, 0.15), rnd(1.4, 2.5), fz * rnd(0.3, 0.8) + rnd(-0.15, 0.15), rnd(1.3, 2.2), 0.12 * strong, rnd(0.6, 1.0) * strong, MISTY, 0.30 * push, { drag: 1.3, rise: 0.12, fade: 0.12 }); }
    for (let i = count(dt * 14 * strong * push); i > 0; i--) cold(m[12], m[13] + 0.1, m[14], 0.5, rnd(1.0, 2.6), rnd(0.9, 1.9), rnd(0.006, 0.011), FROST, 0.75);
    if ((s.wave = (s.wave ?? 0) - dt) < 0 && push > 0.4) {    // every third of a second a push along the ground
      s.wave = 0.34; const x = a.pos.x, z = a.pos.z, y = groundAt(x, z, a.pos.y), n = Math.round(7 * strong);
      for (let i = 0; i < n; i++) { const q = (i + rnd(-0.4, 0.4)) / n * TAU, c = Math.sin(q), w = Math.cos(q), r = rnd(0.7, 1.3) * strong; greens(x + c * r, y, z + w * r, 0.8, c * 5 * strong, w * 5 * strong, 1.5, 0.15); if (i % 2) puff(x + c * r, y + 0.12, z + w * r, c * 3.4 * strong, 0.15, w * 3.4 * strong, rnd(1.0, 1.7), 0.3, rnd(0.9, 1.4), MISTY, 0.16, { drag: 1.7 }); }
    }
  }
  /** Three claws or the jaws go through the air and the ground in front of him. */
  function strike(a, claws, k) {
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), r = (a.radius ?? 0.5) + 0.7 * k, x = a.pos.x + fx * r, z = a.pos.z + fz * r, y = groundAt(x, z, a.pos.y), side = Math.random() < 0.5 ? 1 : -1;
    if (claws) {
      for (let j = -1; j <= 1; j++) { const px = x + fz * j * 0.16 * k, pz = z - fx * j * 0.16 * k; clods(px, y, pz, 4 * k, fz * side * 3.5 + fx, -fx * side * 3.5 + fz, 2.8); dust(px, y, pz, 0.9, fz * side * 3, -fx * side * 3, 0.55 * k, 0.4); }
      greens(x, y, z, dirt(x, z) > 0.4 ? 2 : 8 * k, fz * side * 4, -fx * side * 4, 2.4, 0.4 * k);
      mark(kit.SCORCH, x, z, 0.16 * k, 0.62 * k, a.yaw + side * 0.9, 8, 0.4);
    } else {
      const m = bone(a, 'jaw', 'head'); if (!m) return; const mx = m[12] + fx * 0.28 * k, mz = m[14] + fz * 0.28 * k;
      breath(a, 2, 2.6, 0.45 * k, 0.24);
      for (let i = count(7 * k); i > 0; i--) mote(mx, m[13], mz, fx * rnd(0.4, 2.6) + rnd(-0.9, 0.9), rnd(-0.6, 1.0), fz * rnd(0.4, 2.6) + rnd(-0.9, 0.9), rnd(0.25, 0.6), rnd(0.005, 0.009), FROST, 0.9);
      for (let i = count(5); i > 0; i--) bit(kit.FLAKE, mx, m[13], mz, fx * rnd(0.3, 2) + rnd(-0.7, 0.7), rnd(-0.3, 1.0), fz * rnd(0.3, 2) + rnd(-0.7, 0.7), rnd(0.7, 1.4), rnd(0.010, 0.022), 0.9, { fall: 2.5, drag: 2, turb: 2 });
    }
  }
  function wolf(a, s, dt) {
    const big = a.visual.id === 'grauzahn', k = big ? 1.7 : 1, act = a.act ? a._act : null, def = act?.def, { x, z } = a.pos, y = groundAt(x, z, a.pos.y);
    const vx = (x - s.x) / dt, vz = (z - s.z) / dt, speed = Math.hypot(vx, vz); s.x = x; s.z = z;
    const near = Math.hypot(x - G.camera.position.x, z - G.camera.position.z);
    if (near > 34) { s.act = def; s.t = act?.t ?? 0; return; }
    const faded = (a.opacity ?? 1) < 0.85;
    if (def && a.alive) {
      const fresh = s.act !== def || act.t < s.t, was = fresh ? -1 : s.t, wind = def.windup ?? 0.5, passes = (at) => was < at && act.t >= at;
      if (def.kind === 'lunge' || def.kind === 'charge') {
        if (act.t < wind) {                                  // he digs himself in: earth flies backwards from the hind paws, faster and faster
          s.dig = (s.dig ?? 0) + dt * (3 + 9 * act.t / wind); const bx = x - Math.sin(a.yaw) * 0.55 * k, bz = z - Math.cos(a.yaw) * 0.55 * k;
          while (s.dig > 1) { s.dig--; clods(bx, y, bz, 2.2, -Math.sin(a.yaw) * 3, -Math.cos(a.yaw) * 3, 1.8); greens(bx, y, bz, 0.9, -Math.sin(a.yaw) * 2.5, -Math.cos(a.yaw) * 2.5, 1.5, 0.2); }
          if (fresh) breath(a, 2, 1.2, 0.4 * k, 0.20);
          const m = bone(a, 'head'); if (m) gleam(m[12] + Math.sin(a.yaw) * 0.12 * k, m[13] + 0.06 * k, m[14] + Math.cos(a.yaw) * 0.12 * k, 0.16 * k, FROST, 0.10 * smooth(0, 1, act.t / wind), dt);
        }
        if (passes(wind)) { thump(x, z, 0.8 * k, -Math.sin(a.yaw) * 3, -Math.cos(a.yaw) * 3); s.fly = 1e-4; }
      } else if (def.kind === 'melee') {
        let t = 0; const hits = def.hits ?? [def];
        for (let i = 0; i < hits.length; i++) { const h = hits[i]; t += h.windup ?? (i === 0 ? wind : def.gap ?? 0.45); if (passes(t)) strike(a, /swipe|attack3|claw/.test(h.clip ?? def.clip ?? '') || (i % 2 === 1 && !h.clip), k); }
      } else if (def.kind === 'summon' || def.kind === 'phase') {
        howl(a, s, dt, clamp(act.t / (def.kind === 'phase' ? 1.9 : wind + 0.3), 0, 1), k);
        if (def.kind === 'phase' && passes(0.57)) turn(a);
      } else if (def.kind === 'backstab') {
        const fade = def.fade ?? 0.55; if (passes(fade + (def.windup ?? 0.45))) strike(a, false, k);
      }
      s.act = def; s.t = act.t;
    } else { s.act = null; s.t = 0; s.dig = 0; }
    if (!a.alive) return;
    if (s.fly) {                                             // in the air: grass bows behind him, then the ground takes him back
      s.fly += dt; s.wake = (s.wake ?? 0) + dt * speed * 1.5;
      while (s.wake > 1) { s.wake--; const q = rnd(0, 0.6); greens(x - vx * dt * q, y, z - vz * dt * q, 1.3, vx * 0.3, vz * 0.3, 1.7, 0.35 * k); if (Math.random() < 0.5) dust(x, y, z, 1, vx * 0.35, vz * 0.35, 0.7 * k, 0.34); }
      if (speed < 6.5 && s.fly > 0.06) { thump(x + vx * dt, z + vz * dt, k, vx * 0.6, vz * 0.6); s.fly = 0; } else if (s.fly > 1.6) s.fly = 0;
    } else if (speed > 1.5 && speed < 14) {                  // paws
      s.step = (s.step ?? 0) + speed * dt; const stride = (speed > 4 ? 1.35 : 0.7) * k;
      if (s.step > stride) { s.step = 0; const run = smooth(3, 7, speed); dust(x, y, z, 0.5 + run, vx * 0.15, vz * 0.15, 0.5 * k, 0.30 * run + 0.06); greens(x, y, z, 1.5 * run * k, -vx * 0.12, -vz * 0.12, 1.4, 0.2 * k); clods(x, y, z, 2 * run, -vx * 0.2, -vz * 0.2, 1.5); }
    }
    if ((s.puffs = (s.puffs ?? rnd(0, 2)) - dt) < 0 && near < 16 && !faded) { s.puffs = speed > 3 ? 0.75 : rnd(1.8, 2.6); breath(a, 2, speed > 3 ? 1.4 : 0.7, 0.34 * k, 0.17); }
    if (faded && near < 24) for (let i = count(dt * 9); i > 0; i--) puff(x + rnd(-0.6, 0.6) * k, y + rnd(0.1, 0.7) * k, z + rnd(-0.6, 0.6) * k, rnd(-0.2, 0.2), rnd(0, 0.15), rnd(-0.2, 0.2), rnd(1.0, 1.8), 0.4, rnd(0.8, 1.3), MISTY, 0.13, { drag: 1.6 });      // while he stalks only the fog he drags along betrays him
    if (big && a.phase >= 2) for (let i = count(dt * 9); i > 0; i--) { const m = bone(a, Math.random() < 0.5 ? 'chest' : 'spine', 'body', 'chest', 'root'); if (m) mote(m[12] + rnd(-0.3, 0.3), m[13] + rnd(0.1, 0.4), m[14] + rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(0.4, 1.1), rnd(-0.3, 0.3), rnd(0.7, 1.6), rnd(0.006, 0.012), BLOOD, 0.85); }       // blood moon: what burns in him now is no longer cold
  }
  /** Grauzahn breaks into the next phase: the light tears out of the cracks in his back, the clearing answers. */
  function turn(a) {
    const last = a.phase >= 2, tone = last ? BLOOD : FROST, { x, z } = a.pos, y = groundAt(x, z, a.pos.y);
    thump(x, z, 2.4); wave(x, z, 6.5, 26, 9);
    for (let i = count(46); i > 0; i--) mote(x + rnd(-0.5, 0.5), y + rnd(0.6, 1.6), z + rnd(-0.5, 0.5), rnd(-2.2, 2.2), rnd(0.8, 3.8), rnd(-2.2, 2.2), rnd(1.0, 2.6), rnd(0.007, 0.015), tone, rnd(0.7, 1.3));
    for (let i = count(18); i > 0; i--) bit(kit.FLAKE, x + rnd(-0.6, 0.6), y + rnd(0.5, 1.6), z + rnd(-0.6, 0.6), rnd(-2, 2), rnd(0.5, 3), rnd(-2, 2), rnd(1.4, 2.8), rnd(0.02, 0.05), 1, { fall: 1.0, drag: 1.5, turb: 2.5 });
    for (let i = count(9); i > 0; i--) { const q = rnd(0, TAU); puff(x + Math.sin(q) * 0.5, y + rnd(0.5, 1.4), z + Math.cos(q) * 0.5, Math.sin(q) * rnd(1, 3), rnd(0.2, 1.4), Math.cos(q) * rnd(1, 3), rnd(1.4, 2.4), 0.5, rnd(1.2, 2.0), last ? ASH : MISTY, 0.34, { drag: 1.8 }); }
    light(x, y + 1.6, z, last ? 0xff5a3c : 0xa8ccff, 14, 13, 1.1);
  }
  /** Dust and leaves driven outwards in a ring. */
  function wave(x, z, r, n, fast) {
    const y = groundAt(x, z, 0); for (let i = 0; i < n; i++) { const a = (i + rnd(-0.4, 0.4)) / n * TAU, c = Math.sin(a), s = Math.cos(a), d = r * 0.18; if (i % 2) puff(x + c * d, y + 0.15, z + s * d, c * fast * 0.8, rnd(0.1, 0.4), s * fast * 0.8, rnd(1.2, 2.0), 0.4, rnd(1.1, 1.7), dirt(x, z) > 0.3 ? EARTH : MISTY, 0.32, { drag: 1.8 }); greens(x + c * d, y, z + s * d, 1.1, c * fast, s * fast, 2.4, 0.2); }
  }

  // ── Irrlicht ───────────────────────────────────────────────────────────────────────────────────────────
  const nova = (x, y, z, size, dur, strength = 1) => { if (strength <= 0) return; if (novas.length > 4) novas.shift(); novas.push({ x, y, z, ground: groundAt(x, z, y - 1), size, dur, t: 0, seed: Math.random(), strength }); };
  function burstOpen(p, r) {
    const y = groundAt(p.x, p.z, p.y);
    nova(p.x, p.y, p.z, r * 1.12, 0.75); light(p.x, p.y + 0.3, p.z, 0x9dffe6, 26, 13, 0.6);
    for (let i = count(54); i > 0; i--) { const a = rnd(0, TAU), v = rnd(1.5, 7.5), e = rnd(-0.35, 1); mote(p.x, p.y, p.z, Math.sin(a) * v, e * v * 0.7, Math.cos(a) * v, rnd(0.6, 2.4), rnd(0.007, 0.016), TEAL, rnd(0.5, 1.3)); }
    wave(p.x, p.z, r, 18, 7.5); mark(kit.DUSTED, p.x, p.z, r * 0.6, r * 0.6, rnd(0, TAU), 10, 0.6);
    for (let i = count(7); i > 0; i--) { const a = rnd(0, TAU), v = rnd(0.8, 2.4); puff(p.x + Math.sin(a) * 0.3, y + rnd(0.2, 0.9), p.z + Math.cos(a) * 0.3, Math.sin(a) * v, rnd(0, 0.7), Math.cos(a) * v, rnd(1.4, 2.4), 0.4, rnd(1.1, 1.8), MISTY, 0.26, { drag: 1.7 }); }
  }
  function goesOut(p) {                                      // struck down before it could burst: the light runs out of it and upwards
    nova(p.x, p.y, p.z, 1.0, 0.55, 0.6); light(p.x, p.y + 0.2, p.z, 0x8ff0dc, 8, 7, 0.7);
    for (let i = count(20); i > 0; i--) cold(p.x + rnd(-0.12, 0.12), p.y + rnd(-0.2, 0.3), p.z + rnd(-0.12, 0.12), 1.1, rnd(0.2, 1.5), rnd(1.0, 2.8), rnd(0.006, 0.012), TEAL, rnd(0.5, 1.1));
  }
  let lamps = [];
  /** It sheds a little light: the two nearest get the game's lamps in turns, so ground, grass and mist answer. */
  function shine(dt, camera) {
    lampT -= dt; const turnNow = lampT <= 0; if (turnNow) { lampT = 0.13; lamps = []; }
    for (const a of G.enemies ?? []) {
      const r = a.visual?.id === 'irrlicht' ? a.visual.real : null; if (!r?.active || !a.group.visible) continue;
      const h = r.heart, d = h.distanceTo(camera.position), o = a.act ? clamp((a._act?.t ?? 0) / 1.1, 0, 1) : 0; if (d > 30) continue;
      if (turnNow) lamps.push([d, h, r.shine, o]);
      if (d < 18) for (let i = count(dt * (4 + 26 * o)); i > 0; i--) { const q = rnd(0, TAU), w = 0.1 + 0.1 * Math.random() + 0.5 * o * Math.random(); mote(h.x + Math.sin(q) * w, h.y + rnd(-0.15, 0.25), h.z + Math.cos(q) * w, o ? -Math.sin(q) * w * 2.2 : rnd(-0.12, 0.12), rnd(0.1, 0.5), o ? -Math.cos(q) * w * 2.2 : rnd(-0.12, 0.12), rnd(0.7, 1.7), rnd(0.004, 0.008), TEAL, 0.6 + 0.6 * o); }
    }
    if (turnNow && lamps.length) { lamps.sort((p, q) => p[0] - q[0]); const l = lamps[(time * 7.7 | 0) % Math.min(2, lamps.length)]; if (l[0] < 22) light(l[1].x, l[1].y - 0.05, l[1].z, 0x74ecd0, (3.4 + 7 * l[3]) * Math.min(1.6, l[2]), 5.5 + 2 * l[3], 0.42); }
  }

  // ── Wichtschamane ──────────────────────────────────────────────────────────────────────────────────────
  function shaman(a, s, dt) {
    const real = a.visual.real, e = real.bones.sock_focus?.matrixWorld.elements, h = real.bones.sock_handL?.matrixWorld.elements; if (!e || !a.alive) { s.act = null; return; }
    const cam = G.camera.position, d = Math.hypot(e[12] - cam.x, e[14] - cam.z); if (d > 45) return;
    const act = a.act ? a._act : null, def = act?.def, beat = 0.8 + 0.2 * Math.sin(time * 5.1 + (s.seed ??= rnd(0, 9))) * Math.sin(time * 1.7), pull = (x, y, z, q) => { const r = rnd(0.35, 0.8), an = rnd(0, TAU), el = rnd(-0.5, 0.9); mote(x + Math.sin(an) * r, y + el * r, z + Math.cos(an) * r, -Math.sin(an) * r * 2.2 + Math.cos(an) * 0.8, -el * r * 2.2, -Math.cos(an) * r * 2.2 - Math.sin(an) * 0.8, 0.42, rnd(0.005, 0.009), q, 0.9); };
    gleam(e[12], e[13], e[14], 0.26, FROST, 0.12 * beat, dt);
    if (def) {
      const wind = def.windup ?? 1, k = clamp(act.t / wind, 0, 1), fresh = s.act !== def || act.t < s.t, was = fresh ? -1 : s.t, hand = def.kind !== 'blink';
      if (act.t < wind && hand) {                            // cold light runs together in the ember and between the fingers of the free hand
        const tone = def.kind === 'support' ? FROST : CURSE;
        gleam(e[12], e[13], e[14], 0.26 + 0.18 * k, tone, (0.06 + 0.13 * k * k) * beat, dt);
        for (let i = count(dt * (14 + 40 * k)); i > 0; i--) pull(e[12], e[13], e[14], tone);
        if (h) { gleam(h[12], h[13], h[14], 0.12 + 0.14 * k, tone, (0.05 + 0.10 * k) * beat, dt); if (Math.random() < dt * 22 * k) thread(h, e, tone, 0.35); }
        if (Math.random() < dt * 7) light(e[12], e[13], e[14], def.kind === 'support' ? 0x9cd0ff : 0x9a8cff, 2.5 + 5 * k, 5, 0.3);
        if (def.kind === 'summon') { const y = groundAt(a.pos.x, a.pos.z, a.pos.y); for (let i = count(dt * 46); i > 0; i--) { const q = rnd(0, TAU), r = rnd(0.5, 1.5); bit(kit.FLAKE, a.pos.x + Math.sin(q) * r, y + rnd(0.02, 0.3), a.pos.z + Math.cos(q) * r, Math.cos(q) * 3.0 - Math.sin(q) * 0.6, rnd(0.3, 1.5), -Math.sin(q) * 3.0 - Math.cos(q) * 0.6, rnd(0.7, 1.4), rnd(0.014, 0.034), 1, { fall: -0.5, drag: 1.0, turb: 1.5 }); } }        // the ash around him begins to turn
      }
      if (was < wind && act.t >= wind && (def.kind === 'support' || def.kind === 'summon')) { const y = groundAt(a.pos.x, a.pos.z, a.pos.y); for (let i = count(16); i > 0; i--) cold(e[12], e[13], e[14], 1.8, rnd(-0.4, 1.4), rnd(0.5, 1.2), rnd(0.006, 0.011), FROST, 1); if (def.kind === 'summon') wave(a.pos.x, a.pos.z, 2.4, 10, 5); light(e[12], y + 1, e[14], 0xa8c8ff, 9, 8, 0.45); s.gave = time; }
      s.act = def; s.t = act.t;
    } else { s.act = null; s.t = 0; }
  }
  /** Motes drawn like a thread from one place to the other. */
  function thread(from, to, tone, dur) { threads.push({ a: new THREE.Vector3(from[12] ?? from.x, from[13] ?? from.y, from[14] ?? from.z), b: new THREE.Vector3(to[12] ?? to.x, to[13] ?? to.y, to[14] ?? to.z), tone, t: 0, dur, bow: rnd(0.1, 0.35) }); if (threads.length > 12) threads.shift(); }
  function spin(dt) {
    for (let i = threads.length - 1; i >= 0; i--) {
      const s = threads[i], from = s.t; s.t += dt; const n = Math.max(1, count(_a.copy(s.b).distanceTo(s.a) * 5 * dt / s.dur + 1));
      for (let j = 0; j < n; j++) { const k = clamp((from + dt * j / n) / s.dur, 0, 1); _a.lerpVectors(s.a, s.b, k); _a.y += Math.sin(k * Math.PI) * s.bow * _b.copy(s.b).distanceTo(s.a) * 0.5; mote(_a.x, _a.y, _a.z, rnd(-0.08, 0.08), rnd(-0.05, 0.12), rnd(-0.08, 0.08), rnd(0.3, 0.7), rnd(0.005, 0.010), s.tone, 0.95); }
      if (s.t >= s.dur) threads.splice(i, 1);
    }
  }
  function curseHits(x, y, z, dir) {                         // a slap of cold: black smoke thrown forward, pale splinters
    for (let i = count(4); i > 0; i--) puff(x, y, z, dir.x * rnd(0, 1.6) + rnd(-0.9, 0.9), rnd(-0.1, 0.9), dir.z * rnd(0, 1.6) + rnd(-0.9, 0.9), rnd(0.8, 1.5), 0.18, rnd(0.55, 0.95), DARK, 0.55, { drag: 2.4 });
    for (let i = count(15); i > 0; i--) mote(x, y, z, -dir.x * rnd(-0.5, 2.2) + rnd(-1.8, 1.8), rnd(-0.5, 2.4), -dir.z * rnd(-0.5, 2.2) + rnd(-1.8, 1.8), rnd(0.25, 0.8), rnd(0.005, 0.010), CURSE, 1);
    for (let i = count(6); i > 0; i--) bit(kit.FLAKE, x, y, z, rnd(-1.6, 1.6), rnd(0, 2), rnd(-1.6, 1.6), rnd(0.9, 1.8), rnd(0.012, 0.028), 0.9, { fall: 1.8, drag: 1.8, turb: 2 });
    light(x, y, z, 0xa090ff, 7, 6, 0.25);
  }
  function fly(dt) {
    for (let i = curses.length - 1; i >= 0; i--) {
      const s = curses[i], p = s.p;
      if (p.active && p.born === s.born) {
        s.t += dt; s.pos.copy(p.pos); s.dir.copy(p.vel).normalize(); s.shed += dt * 30;
        while (s.shed > 1) { s.shed--; const b = Math.random() * 0.35; if (Math.random() < 0.35) bit(kit.FLAKE, s.pos.x - s.dir.x * b, s.pos.y, s.pos.z - s.dir.z * b, s.dir.x + rnd(-0.4, 0.4), rnd(-0.1, 0.4), s.dir.z + rnd(-0.4, 0.4), rnd(0.6, 1.2), rnd(0.008, 0.018), 0.9, { fall: 0.7, drag: 2.2, turb: 2 }); else mote(s.pos.x - s.dir.x * b, s.pos.y + rnd(-0.05, 0.05), s.pos.z - s.dir.z * b, s.dir.x * 1.5 + rnd(-0.3, 0.3), rnd(-0.2, 0.3), s.dir.z * 1.5 + rnd(-0.3, 0.3), rnd(0.25, 0.6), rnd(0.004, 0.007), CURSE, 0.8); }
        if ((s.lamp -= dt) < 0) { s.lamp = 0.12; light(s.pos.x, s.pos.y, s.pos.z, 0x9088ff, 3.2, 4.5, 0.25); }
      } else { curseHits(s.pos.x, s.pos.y, s.pos.z, s.dir); curses.splice(i, 1); }
    }
  }

  // ── what leaves the dead ──────────────────────────────────────────────────────────────────────────────
  function leave(a, s, dt) {
    if (a.visual.id === 'irrlicht') return;
    if (!s.dead) {
      s.dead = 1e-4; const k = a.visual.id === 'grauzahn' ? 2.4 : 1, m = bone(a, 'chest', 'spine', 'body', 'hips', 'root'), x = m?.[12] ?? a.pos.x, y = m?.[13] ?? a.pos.y + 0.6, z = m?.[14] ?? a.pos.z;
      light(x, y + 0.3, z, 0xa8d4ff, 5 * k, 6 * Math.sqrt(k), 0.9);
      if (isBeast(a)) { s.fall = 0.45; if (k > 2) { for (let i = 1; i < 5; i++) later.push([time + i * 0.45, () => { for (let j = count(26); j > 0; j--) cold(x + rnd(-0.8, 0.8), y + rnd(-0.3, 0.6), z + rnd(-0.8, 0.8), 0.6, rnd(0.6, 1.8), rnd(1.5, 3.4), rnd(0.007, 0.014), FROST, 1); light(x, y + 0.6, z, 0xa8d4ff, 9, 10, 0.7); }]); } }
    }
    s.dead += dt; const k = a.visual.id === 'grauzahn' ? 2.4 : 1;
    if (s.fall && (s.fall -= dt) <= 0) { s.fall = 0; thump(a.pos.x, a.pos.z, 0.85 * Math.sqrt(k)); }
    if (s.dead < 2.2 * Math.sqrt(k)) {                       // the borrowed light goes home: straight up, a last breath of cold
      const m = bone(a, 'chest', 'spine', 'body', 'hips', 'root'); if (!m) return;
      for (let i = count(dt * 15 * k * smooth(2.4 * Math.sqrt(k), 0.4, s.dead)); i > 0; i--) mote(m[12] + rnd(-0.22, 0.22) * k, m[13] + rnd(-0.1, 0.2), m[14] + rnd(-0.22, 0.22) * k, rnd(-0.12, 0.12), rnd(0.5, 1.5), rnd(-0.12, 0.12), rnd(1.0, 2.3), rnd(0.006, 0.012), FROST, rnd(0.6, 1.1));
      if (Math.random() < dt * 3) puff(m[12] + rnd(-0.2, 0.2), m[13], m[14] + rnd(-0.2, 0.2), rnd(-0.15, 0.15), rnd(0.3, 0.7), rnd(-0.15, 0.15), rnd(1.3, 2.2), 0.25, rnd(0.7, 1.1) * Math.sqrt(k), PALE, 0.26, { drag: 1.2, rise: 0.1 });
    }
  }

  // ── Milo, the trees and the lantern ───────────────────────────────────────────────────────────────────
  const TREES = [[149, 106, 1.2, 0], [89, 172, 1.6, 1], [168, 210, 1.7, 2]];          // the three old ones: place, radius, number in worldForest.js
  function friend(dt) {
    const m = G.halfling; if (!m?.group?.visible) return; const lamp = m.light?.matrixWorld.elements; if (!lamp) return;
    const level = m.lightLevel ?? 1, near = m.pos.distanceTo(G.camera.position) < 26;
    if (milo.light !== null && level > milo.light + 0.05 && near && time > 1) { milo.flare = 2.6; milo.fed = 0; }           // fresh resin on the wick
    milo.light = level;
    if (milo.flare > 0) {
      milo.flare -= dt; const k = smooth(0, 0.4, 2.6 - milo.flare) * smooth(0, 1.6, milo.flare);
      if (!milo.fed) { milo.fed = 1; light(lamp[12], lamp[13], lamp[14], 0xffb45a, 11, 9, 1.4); for (let i = count(14); i > 0; i--) spark(lamp[12], lamp[13], lamp[14], rnd(-0.8, 0.8), rnd(0.6, 2.2), rnd(-0.8, 0.8), rnd(0.8, 1.9), rnd(0.005, 0.010), [9, 3.4, 0.6], 1, false); }
      gleam(lamp[12], lamp[13], lamp[14], 0.34, AMBER, 0.10 * k, dt);
      for (let i = count(dt * 26 * k); i > 0; i--) { const q = rnd(0, TAU), r = rnd(0.35, 0.7); mote(lamp[12] + Math.sin(q) * r, lamp[13] + rnd(-0.35, 0.25), lamp[14] + Math.cos(q) * r, -Math.sin(q) * r * 1.1 + Math.cos(q) * 0.7, rnd(0.1, 0.4), -Math.cos(q) * r * 1.1 - Math.sin(q) * 0.7, rnd(0.6, 1.1), rnd(0.005, 0.009), AMBER, 0.7); }        // golden motes wind into the flame
    }
    const j = m.job, praying = j?.task === 'pray' && j.arrived && !(m._hitT > 0);
    milo.pray += ((praying ? 1 : 0) - milo.pray) * Math.min(1, dt * 2); if (milo.pray < 0.03 || !near) return;
    const share = clamp(j?.t / j?.dur || 0, 0, 1), tree = bark(m);
    for (let i = count(dt * 7 * milo.pray); i > 0; i--) mote(lamp[12] + rnd(-0.15, 0.15), lamp[13] + rnd(-0.1, 0.2), lamp[14] + rnd(-0.15, 0.15), rnd(-0.1, 0.1), rnd(0.15, 0.45), rnd(-0.1, 0.1), rnd(1.4, 2.6), rnd(0.005, 0.009), AMBER, 0.6);
    if (!tree) return;
    if ((milo.sing = (milo.sing ?? 0) - dt) < 0) { milo.sing = lerp(0.7, 0.32, share); const w0 = tree.wells[Math.floor(Math.random() * Math.max(2, tree.wells.length * share))] ?? tree.wells[0]; thread(_b.set(lamp[12], lamp[13] + 0.1, lamp[14]).clone(), w0, AMBER, 1.1); }
    // the bark answers: warm light wells up in its cracks, more the longer he sings, and drops of resin run down
    for (const w of tree.wells) { const on = smooth(w.from, w.from + 0.25, share) * milo.pray * (0.75 + 0.25 * Math.sin(time * 1.6 + w.ph)); if (on < 0.02) continue; for (let j = -2; j <= 2; j++) gleam(w.x + Math.sin(w.ph + j * 1.9) * 0.025, w.y + j * 0.075, w.z + Math.cos(w.ph + j * 1.9) * 0.025, (0.13 - Math.abs(j) * 0.03) * (0.8 + 0.5 * share), AMBER, 0.085 * on, dt); if (Math.random() < dt * 0.9 * on) spark(w.x, w.y, w.z, 0, 0, 0, rnd(0.8, 1.4), 0.009, AMBER, 0.6, false); }
    if (Math.random() < dt * 2.4) light(tree.x + Math.sin(tree.a) * 0.6, tree.y + 0.4, tree.z + Math.cos(tree.a) * 0.6, 0xffae50, (1.2 + 3.2 * share) * milo.pray, 5, 0.8);
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  /** The tree he sings to and the places on its bark that begin to glow, on the side that is turned to him. */
  function bark(m) {
    let best = null, d = 12; for (const t of TREES) { const q = Math.hypot(t[0] - m.pos.x, t[1] - m.pos.z); if (q < d) { d = q; best = t; } }
    if (!best) return null; if (milo.tree?.id === best) return milo.tree;
    const [cx, cz, wide, id] = best, wells = [], from = new THREE.Vector3(m.pos.x, m.pos.y + 1.1, m.pos.z), a = Math.atan2(m.pos.x - cx, m.pos.z - cz), at = new THREE.Vector3(cx, groundAt(cx, cz, m.pos.y), cz);
    const wood = G.scene.getObjectByName(`mark${id}:wood`); let near = null;
    if (wood) {                                              // feel for the bark of the real tree, once
      const body = new THREE.Mesh(wood.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(); body.position.copy(at); body.position.y = G.level.heightAt(cx, cz); body.updateMatrixWorld(); ray.far = 13;
      for (let i = 0; i < 60 && wells.length < 11; i++) {
        _b.set(cx + Math.cos(a) * rnd(-2.4, 2.4), at.y + rnd(0.4, 3.0), cz - Math.sin(a) * rnd(-2.4, 2.4)).sub(from).normalize(); ray.set(from, _b); const h = ray.intersectObject(body, false)[0]?.point; if (!h || h.y < groundAt(h.x, h.z, h.y) + 0.2 || wells.some((w) => Math.hypot(w.x - h.x, w.y - h.y, w.z - h.z) < 0.35)) continue;
        wells.push({ x: h.x - _b.x * 0.05, y: h.y - _b.y * 0.05, z: h.z - _b.z * 0.05, from: wells.length / 11 * 0.75, ph: rnd(0, 9) }); near ??= h;
      }
      body.material.dispose();
    }
    if (!wells.length) for (let i = 0; i < 9; i++) { const q = a + rnd(-0.85, 0.85); wells.push({ x: cx + Math.sin(q) * wide, y: at.y + rnd(0.45, 2.4), z: cz + Math.cos(q) * wide, from: i / 9 * 0.75, ph: rnd(0, 9) }); }
    const { x, y, z } = near ?? wells[0];
    return (milo.tree = { id: best, x, y, z, a, wells });
  }

  // ── frame ─────────────────────────────────────────────────────────────────────────────────────────────
  function draw() {
    let n = 0; const [A, W, K] = at;
    for (const s of curses) { if (n >= MAX) break; const grow = smooth(0, 0.12, s.t); A.setXYZW(n, s.pos.x, s.pos.y, s.pos.z, 0.24 * s.size * (0.4 + 0.6 * grow)); W.setXYZW(n, s.dir.x, s.dir.y, s.dir.z, 4.6 * grow); K.setXYZW(n++, 0, s.t, s.seed, 1); }
    for (const s of novas) { if (n >= MAX) break; A.setXYZW(n, s.x, s.y, s.z, s.size); W.setXYZW(n, s.ground, 0, 0, 0); K.setXYZW(n++, 1, clamp(s.t / s.dur, 0, 1), s.seed, s.strength); }
    g.instanceCount = n; quads.visible = n > 0; if (n) for (const t of at) { t.clearUpdateRanges(); t.addUpdateRange(0, n * 4); t.needsUpdate = true; }
  }
  /** Whose burst is this? Nearest body, the dead included. */
  function owner(p) { let best = null, d = 0.75; for (const a of G.actors ?? []) { const q = Math.hypot(a.pos.x - p.x, a.pos.z - p.z); if (q < d) { d = q; best = a; } } return best; }

  return {
    quads, /** it is night (chapter 2): flashes are damped. Chapters 3 and 4 use this file by day. */ dark: chapterInfo().id === 'ch02',
    burst(type, p, k, n) {
      if (type !== 'shadow' && type !== 'light' && type !== 'heal') return false;
      const who = owner(p), id = who?.visual?.id, foe = who && !who.isPlayer && !who.isHalfling && who.def?.fahl;
      if (type === 'shadow') {
        if (curses.some((s) => s.pos.distanceTo(p) < 0.9 && (!s.p.active || s.p.pos.distanceTo(p) < 0.05))) return true;      // the curse itself draws where it strikes (and what it sheds on its way)
        if (id === 'irrlicht') return true;
        if (id === 'wicht_schamane' && who.alive && who._act?.def?.kind === 'blink') {                                         // he falls into ash and stands up elsewhere
          const y = groundAt(p.x, p.z, p.y); for (let i = count(34); i > 0; i--) { const q = rnd(0, TAU), r = rnd(0.05, 0.4); bit(kit.FLAKE, p.x + Math.sin(q) * r, y + rnd(0.1, 1.3), p.z + Math.cos(q) * r, Math.cos(q) * 1.6, rnd(-0.6, 0.9), -Math.sin(q) * 1.6, rnd(0.8, 1.7), rnd(0.014, 0.036), 1, { fall: 1.4, drag: 1.6, turb: 2 }); }
          for (let i = count(5); i > 0; i--) puff(p.x + rnd(-0.2, 0.2), y + rnd(0.2, 1.1), p.z + rnd(-0.2, 0.2), rnd(-0.7, 0.7), rnd(0, 0.5), rnd(-0.7, 0.7), rnd(0.8, 1.4), 0.3, rnd(0.8, 1.2), ASH, 0.5, { drag: 2.2 });
          for (let i = count(9); i > 0; i--) cold(p.x, p.y, p.z, 1.2, rnd(0, 1.4), rnd(0.4, 1.0), rnd(0.005, 0.009), CURSE, 0.9); light(p.x, p.y + 0.2, p.z, 0x9a8cff, 4, 5, 0.3); return true;
        }
        if (isBeast(who)) {
          const s = seen.get(who), kind = who._act?.def?.kind;
          if (who.alive && kind === 'summon' && who.act) return true;                                                           // his howl is drawn from his mouth
          for (let i = count(kind === 'backstab' ? 8 : 5); i > 0; i--) puff(p.x + rnd(-0.6, 0.6), p.y + rnd(-0.5, 0.3), p.z + rnd(-0.6, 0.6), rnd(-0.8, 0.8), rnd(-0.1, 0.4), rnd(-0.8, 0.8), rnd(1.2, 2.2), 0.45, rnd(1.0, 1.6), MISTY, 0.36, { drag: 1.9 });      // out of the fog and back into it
          for (let i = count(n * 1.3); i > 0; i--) bit(kit.FLAKE, p.x + rnd(-0.5, 0.5), p.y + rnd(-0.4, 0.3), p.z + rnd(-0.5, 0.5), rnd(-1.3, 1.3), rnd(0, 1.4), rnd(-1.3, 1.3), rnd(1.0, 2.0), rnd(0.014, 0.034), 1, { fall: 0.9, drag: 1.7, turb: 2.4 });
          if (who.alive && !s?.met) { mark(kit.DUSTED, p.x, p.z, 0.9, 0.9, rnd(0, TAU), 8, 0.8); light(p.x, p.y, p.z, 0xa8c8ff, 4, 5, 0.4); } return true;
        }
        return false;
      }
      if (type === 'light') { if (id !== 'irrlicht') return false; if (n >= 15 && k > 0.95 && who.act !== null) burstOpen(p, Math.max(2.4, k / 0.32)); else goesOut(p); return true; }
      if (!foe) return false;                                                                                                 // healing among the pale ones is cold
      for (let i = count(n * 2.2); i > 0; i--) { const q = rnd(0, TAU), r = rnd(0.2, 0.55); mote(p.x + Math.sin(q) * r, p.y + rnd(-0.6, 0.1), p.z + Math.cos(q) * r, Math.cos(q) * 0.9, rnd(0.5, 1.4), -Math.sin(q) * 0.9, rnd(0.8, 1.7), rnd(0.006, 0.011), FROST, rnd(0.6, 1.1)); }
      light(p.x, p.y + 0.3, p.z, 0x9cd0ff, 4, 5, 0.6);
      if (id !== 'wicht_schamane') for (const a of G.enemies ?? []) if (a.visual?.id === 'wicht_schamane' && a.alive && a._act?.def?.kind === 'support') { const f = a.visual.real?.bones.sock_focus?.matrixWorld.elements; if (f) for (let i = 0; i < 3; i++) thread(f, _a.set(p.x + rnd(-0.15, 0.15), p.y + rnd(-0.2, 0.2), p.z + rnd(-0.15, 0.15)).clone(), FROST, 0.35 + 0.12 * i); break; }
      return true;
    },
    ring(p, r1, dur, color) { return color === 0xcfe0ff || isBeast(owner(p)); },                                                                    // burstOpen and turn have thrown theirs already
    shot(p, o) { if ((o.kind ?? 'arrow') !== 'shadow' || o.visual) return; p.scale = 0; p.taken = p.born; p.trail?.stop?.(); p.trail = null; if (curses.length > 8) curses.shift(); curses.push({ p, born: p.born, size: o.scale ?? 1, t: 0, pos: p.pos.clone(), dir: p.vel.clone().normalize(), seed: Math.random(), shed: 0, lamp: 0 }); },
    /** Colour of the sparks a dying body gives off (null = the embers of chapter 1). */
    ash: (a) => (isBeast(a) ? FROST : null),
    beast: isBeast,
    setActive(on) { if (on === active) return; active = on; if (on) root.add(quads); else { quads.removeFromParent(); this.clear(); } },
    update(dt, camera) {
      if (!active) return; time += dt; U.uTime.value = time; U.uFogDensity.value = G.scene?.fog?.density ?? 0;
      if (dt > 0) {
        for (const a of G.enemies ?? []) {
          const id = a.visual?.id; if (!id || !a.group.visible) continue;
          let s = seen.get(a); if (!s) seen.set(a, s = { act: null, t: 0, x: a.pos.x, z: a.pos.z, met: false });
          if (isBeast(a)) wolf(a, s, dt); else if (id === 'wicht_schamane' && a.visual.real?.active) shaman(a, s, dt);
          if (!a.alive && a.def?.fahl) leave(a, s, dt); else s.dead = 0; s.met = true;
        }
        for (let i = later.length - 1; i >= 0; i--) if (later[i][0] <= time) later.splice(i, 1)[0][1]();
        shine(dt, camera); fly(dt); spin(dt); friend(dt);
        for (let i = novas.length - 1; i >= 0; i--) if ((novas[i].t += dt) >= novas[i].dur) novas.splice(i, 1);
      }
      draw();
    },
    clear() { curses.length = novas.length = threads.length = later.length = 0; milo = { light: null, flare: 0, pray: 0 }; quads.visible = false; },
  };
}
