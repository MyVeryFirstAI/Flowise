// Effects of Tiefenhall (chapter 5 only; effects.js fetches this file, see `joined` there): stone that breaks and rolls, slag that runs out
// and sets, soot and embers. The Rußlinge, the Steinling, the Aschenschütze, the Schlackenwächter, and what is left of them: they go cold.
//   burst(type, p, k, n) / ring(p, r1, dur, color) → true when it has drawn it · update(dt, camera) · clear() · setActive(on)
//   rubble(x, y, z, n, {vx, vz, up, size, heat, wide})   stones that fall, jump and lie     molten(x, z, r, life)   a pool that cools
// Reads the running actions of the foes and the game's own calls; sounds and rules stay with the game.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { getNoiseTexture } from '../../src/render/materials.js';
import { createPools, createWaves } from './pools.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + (b - a) * Math.random(), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DUST = [0.30, 0.27, 0.24], SOOT = [0.045, 0.040, 0.038], STEAM = [0.42, 0.42, 0.42], EMBER = [9, 3.1, 0.55], WHITE = [12, 8, 4], AMBER = [2.6, 1.5, 0.5];
const _a = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const DEEP = new Set(['russling', 'steinling', 'aschenschuetze', 'schlackenwaechter']);

// ── pools of slag on the floor: a skin that tears, fire under it, grey and still at the end: one draw
const FRAG = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;                 // second output of post.js, see effects.js
#define FX_MAIN main
uniform sampler2D tNoise; uniform float uTime, uFogDensity; uniform vec3 uSky; varying vec2 vQ; varying vec4 vK; varying float vDist;
void FX_MAIN() {
  float k = vK.x, an = atan(vQ.y, vQ.x), r = length(vQ); vec2 d = vec2(vK.y * 7.0, vK.y * 3.0), w = vQ * vK.w * 0.16 + d;                       // k how old, y seed, z heat, w radius in metres
  float lobe = texture2D(tNoise, vec2(cos(an), sin(an)) * 0.13 + d).r, fine = texture2D(tNoise, w * 2.2).g, edge = 0.62 + 0.46 * (lobe - 0.4) + 0.10 * (fine - 0.5);
  edge *= smoothstep(0.0, 0.05, k) * 0.35 + 0.65 * smoothstep(-0.02, 0.10, k); float a = smoothstep(edge, edge - 0.05, r); if (a < 0.01) discard;
  vec2 flow = vec2(uTime * 0.012, -uTime * 0.008) * (1.0 - k); float n1 = texture2D(tNoise, w * 0.9 + flow).r, n2 = texture2D(tNoise, w * 2.6 - flow * 1.6 + n1 * 0.12).g, n3 = texture2D(tNoise, w * 7.0).r;
  float plate = abs(n2 - 0.5) * 2.0, inside = smoothstep(edge, edge - 0.35, r);
  float hot = vK.z * (1.0 - smoothstep(0.35, 1.0, k)), crust = smoothstep(0.10, 0.02, plate - 0.10 * hot * inside) * (0.55 + 0.6 * n1) + smoothstep(0.60, 0.78, n1 + 0.10 * inside) * 0.9 * (1.0 - k) + 0.05;
  float rim = smoothstep(edge - 0.09, edge - 0.01, r), heat = clamp(crust * hot * 1.35 + rim * hot * 0.5, 0.0, 1.6), pulse = 0.85 + 0.15 * sin(uTime * 2.3 + n1 * 9.0);
  vec3 dark = mix(vec3(0.020, 0.018, 0.018), vec3(0.075, 0.070, 0.068), n3 * (0.5 + 0.5 * k)) * uSky, glow = vec3(1.9, 0.16, 0.012) * heat + vec3(3.4, 1.15, 0.12) * heat * heat + vec3(2.2, 1.6, 0.7) * pow(max(heat - 0.8, 0.0), 2.0);
  vec3 c = dark + glow * pulse * 0.72; float f = exp(-uFogDensity * uFogDensity * vDist * vDist), out_ = a * f * smoothstep(1.0, 0.86, k);
  gl_FragColor = vec4(c * out_, out_ * 0.96); fxExtra = vec4(0.0, 0.0, 0.0, 0.0);
}`;
const POOLS = 26, STONES = 90;

/** A stone: a ball knocked into shape. */
function stoneShape() {
  const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), p = g.attributes.position, v = new THREE.Vector3(), cuts = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 1 - (i + 0.5) / 4.5, s = Math.sqrt(1 - y * y); cuts.push([new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s), 0.44 + 0.30 * ((i * 0.618) % 1)]); }
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cuts) { const o = v.dot(n) - d; if (o > 0) v.addScaledVector(n, -o); } p.setXYZ(i, v.x, v.y * 0.86, v.z * 1.12); }
  g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}

export function createMineEffects(kit) {
  const { root, puff, bit, spark, gleam, blaze, lick, mote, mark, count, groundAt } = kit, seen = new WeakMap(), stones = [], later = [];
  let active = false, time = 0, lampT = 0, sootT = 0;

  const U = { uTime: { value: 0 }, uFogDensity: { value: 0 }, uSky: { value: new THREE.Color(0.5, 0.5, 0.5) }, tNoise: { value: getNoiseTexture() } };
  const field = createPools({ max: POOLS, fragment: FRAG, uniforms: U, groundAt, name: 'molten' }), quads = field.mesh, pools = field.list;
  const waves = createWaves({ uniforms: U, groundAt, name: 'wave', water: 0, high: 0.7 }); let rings = [];

  const heatOf = new THREE.InstancedBufferAttribute(new Float32Array(STONES), 1).setUsage(THREE.DynamicDrawUsage), sg = stoneShape(); sg.setAttribute('iHeat', heatOf);
  const sm = new THREE.MeshStandardMaterial({ name: 'real:rubble', color: 0x37322e, roughness: 0.9 });
  sm.onBeforeCompile = (s) => {
    s.uniforms.tNoise = U.tNoise;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float iHeat; varying float vHeat; varying vec3 vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = iHeat; vOn = position + instanceMatrix[0].xyz * 7.0;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tNoise; varying float vHeat; varying vec3 vOn;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat sN = texture2D(tNoise, vOn.xy * 0.21 + vOn.z * 0.17).r, sM = texture2D(tNoise, vOn.zy * 0.63).g; diffuseColor.rgb *= 0.45 + 0.55 * sN + 0.35 * sM; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), min(vHeat, 1.0) * 0.8);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat sH = vHeat * smoothstep(0.75 - 0.55 * min(vHeat, 1.0), 0.95 - 0.30 * min(vHeat, 1.0), sN * 0.7 + sM * 0.45); totalEmissiveRadiance += vec3(1.8, 0.20, 0.02) * sH + vec3(2.4, 0.9, 0.12) * sH * sH;');
  };
  const rocks = new THREE.InstancedMesh(sg, sm, STONES); rocks.count = 0; rocks.visible = false; rocks.frustumCulled = false; rocks.castShadow = false; rocks.receiveShadow = true; rocks.name = 'real:fx:rubble';

  // ── small words
  const light = (x, y, z, color, intensity, dist, dur) => kit.light(_a.set(x, y, z), { color, intensity, dist, dur });
  const floor = (x, z, y = 0) => { const h = G.level?.heightAt?.(x, z); return Number.isFinite(h) ? h : y; };
  const bone = (a, ...names) => { const own = a.visual?.real?.bones, drv = a.visual?.rig?.bones; for (const n of names) { const b = own?.[n] ?? drv?.[n]; if (b) return b.matrixWorld.elements; } return null; };
  function rubble(x, y, z, n, { vx = 0, vz = 0, up = 3, size = 0.08, heat = 0, wide = 0.3, out = 1.6, life = 5 } = {}) {
    for (let i = Math.max(1, count(n)); i > 0; i--) {
      if (stones.length >= STONES) stones.shift(); const a = rnd(0, TAU), v = out * rnd(0.3, 1);
      stones.push({ x: x + Math.cos(a) * wide * Math.random(), y: y + rnd(0, 0.2), z: z + Math.sin(a) * wide * Math.random(), vx: vx * rnd(0.4, 1.1) + Math.cos(a) * v, vy: up * rnd(0.4, 1.1), vz: vz * rnd(0.4, 1.1) + Math.sin(a) * v, rx: rnd(0, 6), ry: rnd(0, 6), wx: rnd(-9, 9), wy: rnd(-7, 7), size: size * rnd(0.45, 1.25), heat: heat * rnd(0.6, 1.2), t: 0, life: life * rnd(0.7, 1.2), rest: false });
    }
  }
  const molten = (x, z, r, life = 6, heat = 1) => field.add(x, z, r, life, heat);
  const dust = (x, y, z, n, vx, vz, size, alpha = 0.42, tone = DUST) => { for (let i = count(n); i > 0; i--) puff(x + rnd(-0.3, 0.3) * size, y + rnd(0.05, 0.3), z + rnd(-0.3, 0.3) * size, vx * rnd(0.2, 1) + rnd(-0.8, 0.8), rnd(0.15, 0.7), vz * rnd(0.2, 1) + rnd(-0.8, 0.8), rnd(1.0, 2.0), 0.25 * size, rnd(0.8, 1.3) * size, tone, alpha, { drag: 2, rise: 0.12 }); };
  const smoke = (x, y, z, n, up, size, alpha = 0.5, tone = SOOT) => { for (let i = count(n); i > 0; i--) puff(x + rnd(-0.08, 0.08), y, z + rnd(-0.08, 0.08), rnd(-0.2, 0.2), up * rnd(0.6, 1.2), rnd(-0.2, 0.2), rnd(1.3, 2.4), 0.16 * size, rnd(0.7, 1.2) * size, tone, alpha, { drag: 0.9, rise: 0.5 }); };
  const chips = (x, y, z, n, vx, vz, up) => { for (let i = count(n); i > 0; i--) bit(kit.CHIP, x + rnd(-0.1, 0.1), y + rnd(-0.1, 0.1), z + rnd(-0.1, 0.1), vx * rnd(0.3, 1.2) + rnd(-1.3, 1.3), rnd(0, 1) * up, vz * rnd(0.3, 1.2) + rnd(-1.3, 1.3), rnd(0.6, 1.4), rnd(0.012, 0.04), 0.6, { fall: 9.8, drag: 0.4, turb: 0, bounce: 0.3 }); };
  const embers = (x, y, z, n, wide, up, vx = 0, vz = 0, bright = 1) => { for (let i = count(n); i > 0; i--) spark(x + rnd(-wide, wide), y + rnd(-wide, wide) * 0.6, z + rnd(-wide, wide), vx * rnd(0.3, 1) + rnd(-0.7, 0.7), rnd(0.2, 1) * up, vz * rnd(0.3, 1) + rnd(-0.7, 0.7), rnd(0.7, 2.2), rnd(0.005, 0.012), EMBER, rnd(0.6, 1.3) * bright, false); };
  const sparks = (x, y, z, n, vx, vz, v = 3) => { for (let i = count(n); i > 0; i--) spark(x, y, z, vx + rnd(-v, v), rnd(-0.2, 1) * v, vz + rnd(-v, v), rnd(0.15, 0.55), rnd(0.005, 0.009), WHITE, rnd(0.6, 1.1), true); };
  const slagUp = (x, y, z, n, vx, vz, up, out = 2) => { for (let i = count(n); i > 0; i--) { const a = rnd(0, TAU), v = out * rnd(0.2, 1); spark(x, y, z, vx + Math.cos(a) * v, rnd(0.4, 1) * up, vz + Math.sin(a) * v, rnd(0.5, 1.2), rnd(0.012, 0.026), EMBER, rnd(1, 1.7), true); } };

  // ── what the creatures do ───────────────────────────────────────────────────────────────────────────────
  const state = (a) => { let s = seen.get(a); if (!s) seen.set(a, s = { x: a.pos.x, z: a.pos.z, act: null, t: 0, step: 0, breath: rnd(0, 0.4), up: [0, 0], broke: 0, met: false }); return s; };
  const passes = (s, t0, t) => s.was < t0 && t >= t0;
  function feet(a, s, k, down) { for (let i = 0; i < 2; i++) { const m = bone(a, i ? 'footR' : 'footL'); if (!m) return; const up = m[13] - floor(m[12], m[14], m[13]) - 0.10 * k; if (up > 0.10 * k) s.up[i] = 1; else if (s.up[i] && up < 0.06 * k) { s.up[i] = 0; down(m[12], floor(m[12], m[14], m[13]), m[14]); } } }

  function russling(a, s, dt, near) {
    const m = bone(a, 'head'); if (!m || near > 22) return; const x = m[12], y = m[13] + 0.2, z = m[14], def = s.def, wind = def?.windup ?? 0.5;
    if ((s.breath -= dt) < 0) { s.breath = rnd(0.12, 0.4); embers(x, y, z, 1, 0.1, 0.8, 0, 0, 0.8); if (Math.random() < 0.6) puff(x, y + 0.15, z, rnd(-0.1, 0.1), rnd(0.3, 0.6), rnd(-0.1, 0.1), rnd(0.8, 1.4), 0.08, rnd(0.25, 0.42), SOOT, 0.34, { drag: 1, rise: 0.4 }); }
    s.step += s.speed * dt; if (s.step > 0.5) { s.step = 0; dust(a.pos.x, a.pos.y, a.pos.z, 0.8, 0, 0, 0.35, 0.3, SOOT); }
    if (def && passes(s, wind, s.at)) { const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), h = bone(a, 'handR') ?? m; embers(h[12] + fx * 0.2, h[13], h[14] + fz * 0.2, 9, 0.08, 1.4, fx * 2.5, fz * 2.5, 1.2); for (let i = 0; i < 2; i++) blaze(h[12] + fx * 0.15 * i, h[13], h[14] + fz * 0.15 * i, fx * 1.6, 0.4, fz * 1.6, rnd(0.18, 0.3), 0.08, 0.26, 0.8, 0.2); }
  }
  function steinling(a, s, dt, near) {
    const { x, z } = a.pos, y = groundAt(x, z, a.pos.y), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), def = s.def, wind = def?.windup ?? 1;
    if (near < 24) feet(a, s, 0.8, (px, py, pz) => { dust(px, py, pz, 1.6, 0, 0, 0.45, 0.32); chips(px, py + 0.05, pz, 2, 0, 0, 1.4); });
    if (!def) return;
    if (s.at < wind && Math.random() < dt * 9) { const h = bone(a, 'chest'); if (h) { chips(h[12] + rnd(-0.4, 0.4), h[13] + 0.2, h[14] + rnd(-0.3, 0.3), 1.5, 0, 0, 0.3); dust(h[12] + rnd(-0.4, 0.4), h[13], h[14], 0.5, 0, 0, 0.3, 0.25); } }
    if (def.kind === 'slam' && passes(s, wind, s.at)) {
      const px = x + fx * (def.offset ?? 0), pz = z + fz * (def.offset ?? 0), r = def.r ?? 3; mark(kit.CRACKS, px, pz, r * 0.62, r * 0.62, rnd(0, 6), 7, 0.0); mark(kit.DUSTED, px, pz, r * 0.8, r * 0.8, rnd(0, 6), 9, 0.8);
      rubble(px, y, pz, 13, { up: 4.2, out: 2.6, size: 0.085, wide: 0.7 }); chips(px, y + 0.1, pz, 26, 0, 0, 4.5); dust(px, y, pz, 5, 0, 0, 1.1);
      for (let i = 0; i < 12; i++) { const q = i / 12 * TAU + rnd(-0.2, 0.2); dust(px + Math.sin(q) * 0.8, y, pz + Math.cos(q) * 0.8, 1, Math.sin(q) * r * 1.5, Math.cos(q) * r * 1.5, 0.9, 0.38); }
      light(px, y + 0.5, pz, 0xffb060, 2.4, 5, 0.2);
    }
    if (def.kind === 'charge' && s.at > wind && s.speed > 3.5) { s.step += dt * s.speed; while (s.step > 0.6) { s.step -= 0.6; dust(x - fx * 0.4, y, z - fz * 0.4, 1.8, -fx * 0.5, -fz * 0.5, 0.9, 0.4); chips(x + rnd(-0.4, 0.4), y + 0.05, z + rnd(-0.4, 0.4), 4, fx * 2, fz * 2, 2.6); if (Math.random() < 0.4) rubble(x, y, z, 1, { vx: fx * 2, vz: fz * 2, up: 2.6, size: 0.05 }); sparks(x + rnd(-0.3, 0.3), y + 0.05, z + rnd(-0.3, 0.3), 2, fx * 3, fz * 3, 1.5); } }
  }
  function archer(a, s, dt, near) {
    if (near > 22) return; const m = bone(a, 'head'); if (!m) return; const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), def = s.def, wind = def?.windup ?? 0.8, k = def?.kind === 'shot' ? clamp(s.at / wind, 0, 1) : 0;
    if ((s.breath -= dt * (1 + 3 * k)) < 0) { s.breath = rnd(0.16, 0.42); puff(m[12] + fx * 0.05, m[13] + 0.30, m[14] + fz * 0.05, rnd(-0.1, 0.1), rnd(0.4, 0.8), rnd(-0.1, 0.1), rnd(1, 1.8), 0.07, rnd(0.28, 0.5), SOOT, 0.34, { drag: 0.9, rise: 0.4 }); embers(m[12] + fx * 0.12, m[13] + 0.12, m[14] + fz * 0.12, 1.4, 0.05, 0.7, fx * 0.3, fz * 0.3, 0.9); }
    if (k > 0.25) { const n = bone(a, 'sock_nock', 'w_bow_arrow', 'handL'); if (n && Math.random() < dt * 9) embers(n[12] + fx * 0.6, n[13], n[14] + fz * 0.6, 1, 0.03, 0.6, 0, 0, 0.35); }
  }
  function keeper(a, s, dt, near) {
    const { x, z } = a.pos, y = groundAt(x, z, a.pos.y), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), def = s.def, wind = def?.windup ?? 1, k = def && def.kind !== 'expose' ? clamp(s.at / wind, 0, 1) : 0, open = def?.kind === 'expose' || (a.exposed ?? 0) > 0, late = clamp((a.phase ?? 0) + (a.meter ?? 0) / 100, 0, 1.4), hot = Math.max(k, open ? 1 : 0, 0.35 * late);
    const h = bone(a, 'sock_heart', 'chest'); if (!h || near > 40) return; const hx = h[12] + fx * 0.45, hz = h[14] + fz * 0.45;
    if ((lampT -= dt) < 0) { lampT = 0.16; light(hx + fx * 0.4, h[13], hz + fz * 0.4, 0xff8a40, rnd(5, 6.5) + 7 * hot, 7 + 3 * hot, 0.36); }
    if (Math.random() < dt * (5 + 16 * hot)) embers(hx, h[13] - 0.1, hz, 1.5, 0.18, 1.2 + hot, fx * 0.7, fz * 0.7);
    if (hot > 0.3 && Math.random() < dt * 13 * hot) blaze(hx, h[13] - 0.2, hz, fx * 0.5, rnd(0.7, 1.4), fz * 0.5, rnd(0.25, 0.45), 0.16, 0.42, 0.9, 0.25);
    if ((sootT -= dt * (1 + 2.6 * hot)) < 0) { sootT = 0.13; for (const n of ['sock_pipeL', 'sock_pipeR']) { const p = bone(a, n); if (!p) continue; smoke(p[12], p[13], p[14], 0.9, 1.3 + hot, 1.0 + 0.5 * hot, 0.46); if (Math.random() < 0.25 + 0.6 * hot) embers(p[12], p[13], p[14], 1.5, 0.06, 2.2); if (open) blaze(p[12], p[13], p[14], 0, rnd(1.4, 2.4), 0, rnd(0.25, 0.4), 0.13, 0.36, 1, 0.3); } }
    feet(a, s, 2, (px, py, pz) => { dust(px, py, pz, 3, 0, 0, 0.95, 0.42); chips(px, py + 0.05, pz, 5, 0, 0, 2.2); embers(px, py + 0.1, pz, 4, 0.3, 0.9); if (Math.random() < 0.5) molten(px + rnd(-0.2, 0.2), pz + rnd(-0.2, 0.2), rnd(0.16, 0.30), 4, 0.8); });
    if (open && Math.random() < dt * 12) { const q = rnd(0, TAU); puff(x + Math.sin(q) * 0.6, h[13] + rnd(-0.6, 0.5), z + Math.cos(q) * 0.6, Math.sin(q) * 1.6, rnd(0.4, 1.4), Math.cos(q) * 1.6, rnd(0.9, 1.6), 0.2, 1.0, STEAM, 0.34, { drag: 1.6, rise: 0.6 }); slagUp(h[12] + Math.sin(q) * 0.5, h[13] - 0.3, h[14] + Math.cos(q) * 0.5, 1.5, 0, 0, 0.8, 0.8); }
    if (!def) return;
    if (def.kind === 'slam' && def.shape === 'cone') {      // the grate roars
      if (s.at < wind && Math.random() < dt * 40 * k) { const q = rnd(0, TAU), r = rnd(0.8, 1.7), px = hx + fx * 0.6 + Math.cos(q) * r * fz, py = h[13] + Math.sin(q) * r * 0.7, pz = hz + fz * 0.6 - Math.cos(q) * r * fx; mote(px, py, pz, (hx - px) * 1.8, (h[13] - py) * 1.8, (hz - pz) * 1.8, 0.5, 0.007, AMBER, 1.2); }
      if (passes(s, wind, s.at)) { s.roar = 0.75; s.roarYaw = a.yaw; light(hx + fx * 2, h[13], hz + fz * 2, 0xff8a30, 26, 13, 0.8); }
    }
    if (s.roar > 0) {
      s.roar -= dt; const r = 8.5; for (let i = count(dt * 95); i > 0; i--) { const q = s.roarYaw + rnd(-0.46, 0.46), v = r * rnd(1.2, 2.3), sx = Math.sin(q), sz = Math.cos(q); blaze(hx, h[13] - 0.15, hz, sx * v, rnd(-2.6, -0.4), sz * v, rnd(0.35, 0.62), 0.30, rnd(1.1, 1.9), 1.1, 0.5); if (i % 2) embers(hx, h[13], hz, 1, 0.2, 1, sx * v * 1.1, sz * v * 1.1, 1.3); }
      if (Math.random() < dt * 14) { const q = s.roarYaw + rnd(-0.42, 0.42), d = rnd(2.5, 8); molten(x + Math.sin(q) * d, z + Math.cos(q) * d, rnd(0.25, 0.6), rnd(2.5, 4.5), 1); lick(x + Math.sin(q) * d, z + Math.cos(q) * d, y, rnd(0.4, 0.8), rnd(0.6, 1.4), 0); }
    } else if (def.kind === 'slam' && passes(s, wind, s.at)) {
      const px = x + fx * (def.offset ?? 2.5), pz = z + fz * (def.offset ?? 2.5); rubble(px, y, pz, 15, { up: 6, out: 3.4, size: 0.13, wide: 0.8, heat: 1.3 }); slagUp(px, y + 0.15, pz, 34, 0, 0, 7, 3.6); dust(px, y, pz, 7, 0, 0, 1.6); chips(px, y + 0.1, pz, 24, 0, 0, 5.5); mark(kit.CRACKS, px, pz, 2.6, 2.6, rnd(0, 6), 7, 1); light(px, y + 0.8, pz, 0xff8a38, 18, 11, 0.5);
      for (let i = 0; i < 5; i++) { const q = rnd(0, TAU), d = rnd(1.4, 3); molten(px + Math.sin(q) * d, pz + Math.cos(q) * d, rnd(0.18, 0.45), rnd(3, 5), 1); }
    }
    if (def.kind === 'melee' && passes(s, wind, s.at)) for (let i = 0; i < 12; i++) { const q = a.yaw + (i / 11 - 0.5) * (def.arc ?? 2.6), r = rnd(2.2, 3.8), px = x + Math.sin(q) * r, pz = z + Math.cos(q) * r; slagUp(px, y + rnd(0.7, 1.5), pz, 2.5, Math.cos(q) * 5, -Math.sin(q) * 5, 1.6, 0.6); if (i % 3 === 0) { dust(px, y, pz, 1.5, Math.cos(q) * 2, -Math.sin(q) * 2, 0.9); rubble(px, y + 0.8, pz, 1, { vx: Math.cos(q) * 5, vz: -Math.sin(q) * 5, up: 2, size: 0.08, heat: 1.2 }); } }
    if (def.kind === 'charge' && s.at > wind && s.speed > 3.5) { s.step += dt * s.speed; while (s.step > 0.7) { s.step -= 0.7; dust(x, y, z, 2.6, -fx, -fz, 1.6, 0.46); sparks(x + rnd(-0.6, 0.6), y + 0.06, z + rnd(-0.6, 0.6), 7, fx * 4, fz * 4, 2.4); rubble(x + rnd(-0.6, 0.6), y, z + rnd(-0.6, 0.6), 1, { vx: fx * 3, vz: fz * 3, up: 3.4, size: 0.09, heat: 0.8 }); molten(x + rnd(-0.5, 0.5), z + rnd(-0.5, 0.5), rnd(0.2, 0.42), 4, 0.9); } }
    if (def.kind === 'barrage' && s.at > wind * 0.7 && Math.random() < dt * 9) for (const n of ['sock_pipeL', 'sock_pipeR']) { const p = bone(a, n); if (p) { slagUp(p[12], p[13], p[14], 6, 0, 0, 8, 1.4); smoke(p[12], p[13], p[14], 2, 3, 1.5, 0.6); light(p[12], p[13], p[14], 0xff8a38, 6, 8, 0.2); } }
  }
  /** Burning floor: slag that boils as long as it bites, then sets. */
  function ground(a, dt) {
    const own = a.hazards.mesh; if (own) own.visible = false; rings = a.hazards.rings;      // the game's flat discs
    for (const zn of a.hazards?.zones ?? []) {
      if (!zn.active) { if (zn.pool) { zn.pool.t = Math.max(zn.pool.t, zn.pool.life * 0.55); zn.pool = null; } continue; }
      if (!zn.pool || !pools.includes(zn.pool) || Math.hypot(zn.pool.x - zn.x, zn.pool.z - zn.z) > 0.3) { zn.pool = molten(zn.x, zn.z, zn.r * 1.28, (zn.left ?? 6) + 5, 1); zn.pool.keep = true; }
      if (Math.random() < dt * 5) { const q = rnd(0, TAU), r = zn.r * 0.85 * Math.sqrt(Math.random()); lick(zn.x + Math.sin(q) * r, zn.z + Math.cos(q) * r, zn.y, rnd(0.35, 0.8), rnd(0.6, 1.3), 0); }
      if (Math.random() < dt * 9) { const q = rnd(0, TAU), r = zn.r * 0.8 * Math.sqrt(Math.random()); embers(zn.x + Math.sin(q) * r, zn.y + 0.08, zn.z + Math.cos(q) * r, 1.5, 0.05, 1.6); if (Math.random() < 0.3) slagUp(zn.x + Math.sin(q) * r, zn.y + 0.05, zn.z + Math.cos(q) * r, 3, 0, 0, 2.4, 0.5); }
      if ((zn.lamp = (zn.lamp ?? 0) - dt) < 0) { zn.lamp = 0.3; light(zn.x, zn.y + 0.5, zn.z, 0xff7a2a, rnd(3.5, 5), 5 + zn.r, 0.6); }
    }
  }

  /** Nobody here dissolves. The fire goes out of them; what is left is stone, soot and an empty coat of plates. */
  function cool(a, s, dt) {
    const id = a.visual.id, t = a.deadT ?? 0, m = bone(a, 'hips', 'chest') ?? [], x = m[12] ?? a.pos.x, y = m[13] ?? a.pos.y, z = m[14] ?? a.pos.z, fy = groundAt(x, z, a.pos.y), at = a.corpseTime ?? 1.6;
    if (id === 'russling') {
      if (!s.broke) { s.broke = 1; rubble(x, y, z, 7, { up: 2.6, out: 1.5, size: 0.065, heat: 1.3, wide: 0.12, life: 7 }); embers(x, y + 0.1, z, 16, 0.18, 2); smoke(x, y, z, 5, 0.8, 0.8, 0.6); chips(x, y, z, 12, 0, 0, 2.6); light(x, y + 0.2, z, 0xff8a38, 5, 5, 0.4); }
    } else if (id === 'steinling') {
      if (!s.broke && t > 0.7) { s.broke = 1; rubble(x, fy + 0.3, z, 12, { up: 2, out: 1.3, size: 0.14, wide: 0.6, life: 9 }); dust(x, fy, z, 9, 0, 0, 1.3); chips(x, fy + 0.4, z, 18, 0, 0, 3); }
      if (s.broke < 2 && t > at - 0.1) { s.broke = 2; dust(x, fy, z, 7, 0, 0, 1.3); for (let i = 0; i < 8; i++) mote(x + rnd(-0.4, 0.4), fy + 0.4, z + rnd(-0.4, 0.4), rnd(-0.1, 0.1), rnd(0.2, 0.6), rnd(-0.1, 0.1), rnd(1.5, 3), 0.007, AMBER, 0.8); }
    } else if (id === 'aschenschuetze') {
      if (t < at && Math.random() < dt * 22 * (1 - t / at)) { const h = bone(a, 'head') ?? m; embers(h[12], h[13] + 0.1, h[14], 2, 0.1, 1.2); smoke(h[12], h[13] + 0.1, h[14], 0.7, 0.7, 0.7, 0.45); }
      if (!s.broke && t > 0.75) { s.broke = 1; dust(x, fy, z, 4, 0, 0, 0.9, 0.34, [0.16, 0.15, 0.145]); embers(x, fy + 0.3, z, 14, 0.4, 1.2); sparks(x, fy + 0.1, z, 6, 0, 0, 2); }
      if (s.broke < 2 && t > at - 0.1) { s.broke = 2; for (let i = 0; i < 6; i++) puff(x + rnd(-0.6, 0.6), fy + 0.15, z + rnd(-0.6, 0.6), rnd(-0.3, 0.3), rnd(0.2, 0.5), rnd(-0.3, 0.3), rnd(1.4, 2.4), 0.3, 1.0, [0.15, 0.14, 0.135], 0.4, { drag: 1.4 }); embers(x, fy + 0.15, z, 9, 0.5, 0.7); }
    } else {                                                 // the keeper: it takes long, and the last of it is small
      const h = bone(a, 'sock_heart', 'chest') ?? m, left = clamp(1 - t / 7, 0.10, 1), gone = t > at;
      if ((lampT -= dt) < 0 && !gone) { lampT = 0.2; light(h[12], h[13], h[14], 0xff7a30, 7 * left, 4 + 4 * left, 0.45); }
      if (!s.broke && t > 1.1) { s.broke = 1; dust(x, fy, z, 12, 0, 0, 2.2); rubble(x, fy + 0.6, z, 16, { up: 3, out: 2.4, size: 0.15, heat: 1.1, wide: 1, life: 12 }); slagUp(h[12], h[13], h[14], 20, 0, 0, 3, 2); for (let i = 0; i < 5; i++) molten(x + rnd(-1.3, 1.3), z + rnd(-1.3, 1.3), rnd(0.25, 0.7), rnd(6, 9), 1); }
      if (Math.random() < dt * (2 + 10 * left)) embers(h[12], h[13], h[14], 1, 0.25, 1);
      if (!gone && Math.random() < dt * (3 + 4 * left)) smoke(h[12], h[13] + 0.3, h[14], 1, 0.9, 1.3, 0.34);
      if (gone && s.broke < 2) { s.broke = 2; dust(x, fy, z, 10, 0, 0, 2.2); for (let i = 0; i < 26; i++) mote(x + rnd(-0.6, 0.6), fy + rnd(0.3, 1.2), z + rnd(-0.6, 0.6), rnd(-0.12, 0.12), rnd(0.25, 0.8), rnd(-0.12, 0.12), rnd(2.5, 5), 0.009, AMBER, 1); }
    }
  }

  function owner(p) { let best = null, near = 1.8; for (const a of G.actors ?? []) { const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - (a.radius ?? 0.4) * 0.5; if (d < near) { near = d; best = a; } } return best; }
  const boss = () => (G.enemies ?? []).find((e) => e.alive && e.visual?.id === 'schlackenwaechter') ?? null;

  // ── what flies: clods of slag that fall in place of the game's bright balls, arrows with embers at the tip
  const flying = [];
  function shot(p, o) {
    const kind = o.kind ?? 'arrow'; if (flying.length > 15) flying.shift();
    if (kind === 'fireball' && o.visual) { p.scale = 0; p.trail?.stop?.(); p.trail = null; flying.push({ p, slag: true, t: 0, x: rnd(0, 6), y: rnd(0, 6), size: rnd(0.26, 0.38) }); }
    else if (kind === 'arrow' && o.source?.visual?.id === 'aschenschuetze') flying.push({ p, slag: false, t: 0 });
  }
  function fly(dt, r) {
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i], { p } = f; f.t += dt; if (!p.active || (p.age ?? 9) + 0.3 < f.t || f.t > 4) { flying.splice(i, 1); continue; }
      if (!f.slag) { if (dt > 0) for (let k = count(dt * 70); k > 0; k--) { const q = Math.random() * dt; spark(p.pos.x - p.vel.x * q, p.pos.y - p.vel.y * q, p.pos.z - p.vel.z * q, rnd(-0.3, 0.3), rnd(-0.2, 0.4), rnd(-0.3, 0.3), rnd(0.25, 0.6), rnd(0.006, 0.012), EMBER, 0.6, true); } continue; }
      _e.set(f.x + f.t * 5, f.y + f.t * 3, 0); rocks.setMatrixAt(r, _m.compose(_a.copy(p.pos), _q.setFromEuler(_e), _s.set(f.size, f.size * 1.25, f.size))); heatOf.setX(r++, 1.9);
      if (dt > 0) { embers(p.pos.x, p.pos.y + 0.4, p.pos.z, dt * 45, 0.14, 1.2); smoke(p.pos.x, p.pos.y + 0.6, p.pos.z, dt * 16, 0.6, 1.5, 0.36); for (let k = count(dt * 22); k > 0; k--) blaze(p.pos.x, p.pos.y + 0.25, p.pos.z, rnd(-0.3, 0.3), rnd(1, 3), rnd(-0.3, 0.3), rnd(0.16, 0.3), 0.22, 0.5, 1, 0.4); }
    }
    return r;
  }

  function write(dt) {
    field.update(dt); waves.draw(rings);
    let r = fly(dt, 0);
    for (let i = stones.length - 1; i >= 0; i--) {
      const s = stones[i]; s.t += dt; if (s.t >= s.life) { stones.splice(i, 1); continue; } if (r >= STONES) continue;
      if (!s.rest) {
        s.vy -= 13 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.rx += s.wx * dt; s.ry += s.wy * dt; const fl = floor(s.x, s.z, s.y) + s.size * 0.62;
        if (s.y < fl && s.vy < 0) { s.y = fl; if (s.vy < -1.2) { if (s.heat > 0.4) sparks(s.x, s.y, s.z, 2, 0, 0, 1.4); s.vy *= -0.32; } else s.vy = 0; s.vx *= 0.6; s.vz *= 0.6; s.wx = s.vz / s.size * 0.7; s.wy *= 0.5; if (Math.hypot(s.vx, s.vz) < 0.15 && !s.vy) s.rest = true; }
      }
      const cold = s.heat * Math.exp(-s.t * 0.55), k = s.size * smooth(s.life, s.life - 0.7, s.t); if (s.heat > 0.5 && !s.rest && Math.random() < dt * 9) embers(s.x, s.y, s.z, 1, 0.02, 0.4);
      _e.set(s.rx, s.ry, 0); rocks.setMatrixAt(r, _m.compose(_a.set(s.x, s.y - s.size * smooth(s.life - 1, s.life, s.t), s.z), _q.setFromEuler(_e), _s.set(k, k, k))); heatOf.setX(r++, cold);
    }
    rocks.count = r; rocks.visible = r > 0; if (r) { rocks.instanceMatrix.needsUpdate = true; heatOf.needsUpdate = true; }
  }

  return {
    quads, parts: [quads, rocks, waves.mesh], rocks, rubble, molten, shot,
    setActive(on) { if (on === active) return; active = on; if (on) root.add(quads, rocks, waves.mesh); else { quads.removeFromParent(); rocks.removeFromParent(); waves.mesh.removeFromParent(); } },
    clear() { field.clear(); waves.clear(); stones.length = later.length = flying.length = 0; rocks.count = 0; rocks.visible = false; },
    burst(type, p, k, n) {
      const who = owner(p), id = who?.visual?.id, ours = DEEP.has(id);
      if (type === 'fire') {                                 // slag that falls from above, fists that burn: heavy, wet fire
        const b = boss(); if (!b) return false; const y = groundAt(p.x, p.z, p.y), big = clamp(k, 0.6, 2); if (b._act?.def?.shape === 'cone') return true;
        slagUp(p.x, y + 0.12, p.z, 14 * big, 0, 0, 4.6, 2.4); rubble(p.x, y, p.z, 4 * big, { up: 3.8, out: 2, size: 0.10, heat: 1.4 }); molten(p.x, p.z, 0.8 * big, 4, 1); for (let i = 0; i < 5; i++) { const q = rnd(0, TAU); blaze(p.x, y + 0.2, p.z, Math.sin(q) * 1.8, rnd(1, 2.6), Math.cos(q) * 1.8, rnd(0.3, 0.55), 0.3, rnd(0.8, 1.2) * big, 1, 0.45); } dust(p.x, y, p.z, 3, 0, 0, 1.1); light(p.x, y + 0.5, p.z, 0xff8a38, 9, 8, 0.4); return true;
      }
      if (!ours) return false;
      if (type === 'hit') {
        const f = G.player, l = f ? Math.hypot(p.x - f.pos.x, p.z - f.pos.z) || 1 : 1, dx = f ? (p.x - f.pos.x) / l : 0, dz = f ? (p.z - f.pos.z) / l : 0, crit = n >= 12, r = (who.radius ?? 0.4) * 0.7, x = p.x - dx * r, z = p.z - dz * r, open = (who.exposed ?? 0) > 0;
        if (id === 'aschenschuetze') { sparks(x, p.y, z, crit ? 16 : 9, -dx * 2, -dz * 2, 2.4); embers(x, p.y, z, crit ? 16 : 8, 0.08, 1.6, dx * 2, dz * 2); for (let i = 0; i < 2; i++) puff(x, p.y, z, dx + rnd(-0.6, 0.6), rnd(-0.1, 0.5), dz + rnd(-0.6, 0.6), rnd(0.5, 0.9), 0.14, 0.55, [0.14, 0.13, 0.125], 0.42, { drag: 3 }); }
        else { chips(x, p.y, z, crit ? 18 : 10, -dx * 2.2, -dz * 2.2, 2.8); sparks(x, p.y, z, crit ? 15 : 8, -dx * 2.5, -dz * 2.5, 2.6); if (id !== 'steinling') embers(x, p.y, z, open ? 18 : crit ? 12 : 6, 0.08, 1.8, -dx * 1.5, -dz * 1.5, 1.2); if (open) slagUp(x, p.y, z, 9, -dx * 2, -dz * 2, 2.4, 1); dust(x, p.y - 0.1, z, 1.6, -dx, -dz, 0.5, 0.34, id === 'steinling' ? DUST : SOOT); if (crit || open) rubble(x, p.y, z, 2, { vx: -dx * 2, vz: -dz * 2, up: 2.4, size: id === 'russling' ? 0.03 : 0.055, heat: id === 'steinling' ? 0 : 1 }); }
        light(x, p.y + 0.1, z, 0xffc070, crit ? 5 : 2.6, 4, 0.12); return true;
      }
      if (type === 'shadow' && who.alive) { const s = state(who); if (!s.met) { s.met = true; const y = groundAt(p.x, p.z, p.y); if (id === 'russling') { smoke(p.x, y, p.z, 5, 1.2, 0.8, 0.6); embers(p.x, y + 0.2, p.z, 14, 0.25, 2); rubble(p.x, y, p.z, 3, { up: 2.4, size: 0.05, heat: 1.1 }); } else { dust(p.x, y, p.z, 7, 0, 0, 1.2); rubble(p.x, y, p.z, 5, { up: 3, size: 0.08 }); } } return true; }
      if (!who.alive && /ember|ash_puff|rock_debris|shadow|smoke/.test(type)) return true;      // cool() tells how they end
      if (type === 'rock_debris') { chips(p.x, p.y, p.z, n, 0, 0, 3.5); dust(p.x, p.y, p.z, 2, 0, 0, 0.8); return true; }
      return false;
    },
    ring(p, r1, dur, color) {
      const who = owner(p), b = boss(), y = groundAt(p.x, p.z, p.y); if (!(who && DEEP.has(who.visual?.id)) && !(b && color === 0xff8a3a)) return false;
      const n = Math.round(clamp(r1 * 4, 6, 20)); for (let i = 0; i < n; i++) { const a = (i + rnd(-0.3, 0.3)) / n * TAU, v = r1 / Math.max(dur, 0.2) * 0.6; dust(p.x + Math.sin(a) * r1 * 0.25, y, p.z + Math.cos(a) * r1 * 0.25, 1, Math.sin(a) * v, Math.cos(a) * v, clamp(r1 * 0.32, 0.6, 1.4), 0.4); if (color === 0xff8a3a && i % 2) slagUp(p.x + Math.sin(a) * r1 * 0.4, y + 0.1, p.z + Math.cos(a) * r1 * 0.4, 1.5, Math.sin(a) * v * 0.5, Math.cos(a) * v * 0.5, 2, 0.4); } return true;
    },
    update(dt, camera) {
      if (!active) return; time += dt; U.uTime.value = time;
      const sky = G.sky?.state, fog = G.scene?.fog; if (fog) U.uFogDensity.value = fog.density ?? 0; if (sky) U.uSky.value.copy(sky.ambientSky).multiplyScalar(sky.ambientIntensity * 1.2);
      if (dt > 0) {
        rings = [];
        for (let i = later.length - 1; i >= 0; i--) if ((later[i][0] -= dt) <= 0) { const [, fn] = later[i]; later.splice(i, 1); fn(); }
        for (const a of G.actors ?? []) {
          const id = a.visual?.id; if (!DEEP.has(id) || !a.visual.real?.active || !a.group?.visible) continue;
          const s = state(a), near = Math.hypot(a.pos.x - camera.position.x, a.pos.z - camera.position.z), act = a.act ? a._act : null, def = act?.def ?? null;
          s.vx = (a.pos.x - s.x) / dt; s.vz = (a.pos.z - s.z) / dt; s.speed = Math.min(16, Math.hypot(s.vx, s.vz)); s.x = a.pos.x; s.z = a.pos.z;
          s.fresh = !!def && (s.act !== def || act.t < s.t); s.was = s.fresh ? -1 : s.t; s.at = act?.t ?? 0; s.def = def; s.act = def; s.t = s.at;
          if (a.hazards) ground(a, dt); if (near > 42) continue;
          if (!a.alive) { cool(a, s, dt); continue; } s.broke = 0;
          if (id === 'russling') russling(a, s, dt, near); else if (id === 'steinling') steinling(a, s, dt, near); else if (id === 'aschenschuetze') archer(a, s, dt, near); else keeper(a, s, dt, near);
        }
      }
      write(dt);
    },
  };
}
