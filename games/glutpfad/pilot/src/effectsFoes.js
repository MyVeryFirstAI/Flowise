// What the foes of ash and Knochenknacker do to the place: warnings that open in the ground, the blow of the lamp post (broken ground, slabs
// that stand up, dust), foes rising out of ash, spears in flight and stuck in the earth, shards that burst off the chieftain. effects.js owns
// the particles; it hands its brushes over and calls update() once per picture:
//   const foes = createFoeEffects(kit);     kit = { root, puff, bit, spark, blaze, mark, count, groundAt, dirt, light(pos, opts), wind, CHIP, FLAKE, CRACKS, SCORCH, DUSTED }
//   foes.setActive(on)                      takes G.fx.telegraph and G.projectiles.spawn over, gives them back
//   foes.update(dt, camera)                 after the bodies have moved; dt = game time, 0 in a pause
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { getNoiseTexture } from '../../src/render/materials.js';
import { createFoes } from './foes.js';
import { loadAsset } from './glb.js';
import { U as WORLD } from './worldMaterials.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DUST = [0.46, 0.39, 0.30], PALE = [0.44, 0.47, 0.51], EARTH = [0.29, 0.245, 0.19], COLD = [1.6, 4.4, 9], EMBER = [9, 2.6, 0.42], GLINT = [7, 8, 9.5], FAR_COLD = [0.6, 3.2, 9], FAR_WARM = [9, 1.8, 0.12];
const SHAPES = { circle: 0, cone: 1, line: 2 };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0);

// ───────────────────────────── a warning: the ground heats up from inside, cracks run to the edge of what will be hit ─────────────────────────────
const WARN_VERT = /* glsl */`
attribute float aRise; varying vec2 vAt; varying vec3 vWorld; varying float vRise;
void main() { vAt = uv; vWorld = position; vRise = aRise; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const WARN_FRAG = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;                 // second output of post.js, see effects.js
#define FX_MAIN main
uniform sampler2D uGrain; uniform vec3 uColor; uniform vec4 uDim; uniform float uShape, uGrow, uShow, uTime, uSeed, uFriend; uniform vec4 uTone;
varying vec2 vAt; varying vec3 vWorld; varying float vRise;
/** What stands over the rim, so that tall grass cannot hide it: low licks of heat (metres along, height 0..1). */
void skirt() {
  float h = vRise, s = vAt.x, t = uTime * (1.0 + 0.8 * uGrow);
  float n = texture2D(uGrain, vec2(s * 0.42 + uSeed, h * 0.16 - t * 0.42)).r, m = texture2D(uGrain, vec2(s * 1.15 - uSeed, h * 0.38 - t * 0.85)).g;
  float tall = 0.28 + 0.62 * uGrow, k = n * 0.62 + m * 0.38 + 0.10 - (h / tall) * 0.52, lick = smoothstep(0.30, 0.62, k) * smoothstep(1.0, 0.7, h), veil = exp(-h * 5.0) * 0.10;
  vec3 c = mix(uColor * 0.9, vec3(1.0, 0.50, 0.14), 0.55 * lick) * lick * lick * 1.5 + uColor * veil * 1.2;
  if (uTone.w > 0.5) { float w = smoothstep(0.42, 0.80, n * 0.7 + m * 0.4 - h * 0.45); gl_FragColor = vec4(uTone.rgb * (w * 0.34 + veil * 2.6) * uShow * smoothstep(0.0, 0.05, h + 0.02), w * 0.22 * uShow); fxExtra = vec4(0.0); return; }      // no ash, no fire: mist or dust
  c = mix(c, uColor * (veil * 1.4 + 0.10 * smoothstep(0.35, 0.8, n) * exp(-h * 3.0)), uFriend);
  gl_FragColor = vec4(c * uShow * smoothstep(0.0, 0.05, h + 0.02), 0.0); fxExtra = vec4(lick > 0.5 ? 6.0 * (1.0 - uFriend) : 0.0, 0.0, 0.0, 0.0);
}
void FX_MAIN() {
  if (vRise >= 0.0) { skirt(); return; }
  vec2 p = vAt; float d, along;                            // d = metres inside of the edge, along = 0 where it starts … 1 at the far edge
  if (uShape < 0.5) { float r = length(p); d = uDim.x - r; along = r / uDim.x; }
  else if (uShape < 1.5) {
    float r = length(p), a = abs(atan(p.x, p.y)); d = min(uDim.x - r, uDim.y > 3.1 ? 9.0 : r * sin(clamp(uDim.y - a, -1.5, 1.5))); along = r / uDim.x;
  } else { d = min(min(uDim.x - abs(p.x), p.y), uDim.y - p.y); along = p.y / uDim.y; }
  vec2 g = vWorld.xz * 0.27 + uSeed;
  float n = texture2D(uGrain, g).r, n2 = texture2D(uGrain, g * 3.7 + 0.31).g, n3 = texture2D(uGrain, g * 12.0).b, n4 = texture2D(uGrain, g * 1.9 + vec2(uTime * 0.02, 0.0)).b;
  d += (n2 - 0.5) * 0.20;
  if (d < -0.12) discard;
  float coal = smoothstep(0.30, 0.62, n3) * (0.45 + 0.9 * smoothstep(0.35, 0.65, n4));             // the rim is a line of embers, not a stroke
  float edge = exp(-pow(max(abs(d - 0.06) - 0.012, 0.0) / 0.040, 2.0)), halo = exp(-max(d, 0.0) * 4.5) * step(0.0, d);
  float crack = 1.0 - smoothstep(0.004, 0.022 + 0.020 * uGrow, abs(n - 0.5) + abs(n2 - 0.5) * 0.10 - 0.012 * n3);
  float reach = smoothstep(uGrow * 1.12, uGrow * 1.12 - 0.16, along + (n2 - 0.5) * 0.12);           // the heat runs outward: when it is at the edge, the blow lands
  float front = exp(-pow((along - uGrow * 1.06 + (n2 - 0.5) * 0.10) / 0.040, 2.0)) * step(0.0, d);
  float inside = smoothstep(0.0, 0.10, d), pulse = 0.85 + 0.15 * sin(uTime * (5.0 + 9.0 * uGrow) + n * 6.0);
  float heat = edge * (0.35 + 0.95 * coal) + inside * (crack * reach * (0.5 + 0.8 * coal) + front * coal * 0.55 + reach * 0.35 * pow(n3, 5.0) * coal);
  heat *= pulse;
  if (uFriend > 0.5) {                                     // our own: only a thin pale line and light on the ground, nothing burns
    float line = exp(-pow(max(abs(d - 0.06) - 0.004, 0.0) / 0.022, 2.0)) * (0.35 + 0.8 * smoothstep(0.35, 0.65, n2));
    gl_FragColor = vec4(uColor * (line * 0.85 + halo * 0.05 + inside * 0.012 * (0.5 + n2)) * uShow, 0.0); fxExtra = vec4(0.0); return;
  }
  if (uTone.w > 0.5) {                                     // the fen (1): foam and rising water; people (2): dust and trodden grass
    float foam = exp(-pow(max(abs(d - 0.07) - 0.030, 0.0) / 0.045, 2.0)) * (0.55 + 0.9 * smoothstep(0.30, 0.62, n3)), ring = uTone.w < 1.5 ? smoothstep(0.05, 0.0, abs(fract(along * uDim.x * 1.3 - uTime * 0.9 + n2 * 0.35) - 0.5) - 0.02) * 0.22 : 0.10 * smoothstep(0.45, 0.8, n3);
    float lit = foam + inside * (front * (0.55 + 0.6 * n3) + reach * (ring + (uTone.w < 1.5 ? crack * 0.30 : 0.10 * n2))) + halo * 0.10, sh = clamp((inside * (0.18 + 0.34 * reach) * (0.6 + 0.8 * n2) + edge * 0.25) * (uTone.w < 1.5 ? 1.0 : 0.75), 0.0, 0.7);
    gl_FragColor = vec4(uTone.rgb * lit * pulse * uShow, (sh + foam * 0.25) * uShow); fxExtra = vec4(0.0, 0.0, 0.0, sh * uShow); return;
  }
  float dark = inside * (0.16 + 0.44 * reach) * (0.65 + 0.7 * n2) + edge * 0.45;
  vec3 light = uColor * (heat * 1.5 + halo * 0.05 + inside * reach * 0.004) + mix(uColor, vec3(1.0, 0.55, 0.16), 0.62) * heat * heat * 1.5;
  float a = clamp(dark, 0.0, 0.78) * uShow;
  gl_FragColor = vec4(light * uShow, a);
  fxExtra = vec4(0.0, 0.0, 0.0, a);
}`;

const PATCHES = 10, N = 15, EDGE = 56, SKIRT = 0.62;
function createWarnings({ root, groundAt, spark, count, puff }) {
  const tone = new THREE.Vector4(0, 0, 0, 0);                       // light and kind of the warnings of this chapter: 0 = ash and embers
  const list = [], grain = getNoiseTexture();
  function patch() {
    const g = new THREE.BufferGeometry(), index = [];
    for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) { const a = y * N + x; index.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
    const all = N * N + (EDGE + 1) * 2, high = new Float32Array(all).fill(-1);
    for (let i = 0; i <= EDGE; i++) { const a = N * N + i * 2; high[a] = 0; high[a + 1] = 1; if (i < EDGE) index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    g.setIndex(index); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(all * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(all * 2), 2)); g.setAttribute('aRise', new THREE.BufferAttribute(high, 1));
    const uniforms = { uGrain: { value: grain }, uColor: { value: new THREE.Color() }, uDim: { value: new THREE.Vector4() }, uShape: { value: 0 }, uGrow: { value: 0 }, uShow: { value: 0 }, uTime: { value: 0 }, uSeed: { value: 0 }, uFriend: { value: 0 }, uTone: { value: tone } };
    const m = new THREE.ShaderMaterial({ uniforms, vertexShader: WARN_VERT, fragmentShader: WARN_FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -3; mesh.visible = false; mesh.name = 'real:fx:warning'; mesh.matrixAutoUpdate = false; root.add(mesh);
    return { mesh, u: uniforms, t: 0, dur: 0, out: 0, live: false, ticket: 0 };
  }
  for (let i = 0; i < 4; i++) list.push(patch());          // so that their shader is there before the first blow
  return {
    /** Chapters whose foes are not made of ash: tone([r, g, b], 1 water | 2 dust), tone() = as before. */
    tone(c, kind = 0) { tone.set(...(c ?? [0, 0, 0]), kind); },
    show({ x, z, r = 2, dur = 1, shape = 'circle', yaw = 0, arc = Math.PI / 2, width = 1.5, length, color = 0xff5a2a }) {
      let p = list.find((e) => !e.live);
      if (!p) { if (list.length < PATCHES) list.push(p = patch()); else p = list.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b)); }
      const len = length ?? r, u = p.u, si = Math.sin(yaw), co = Math.cos(yaw), half = clamp(arc * 0.5, 0.05, Math.PI);
      const line = shape === 'line', wide = line ? width * 0.5 + 0.2 : r + 0.2, back = line ? 0.2 : shape === 'cone' && half < 1.5 ? 0.2 : r + 0.2, front = (line ? len : r) + 0.2, w = shape === 'cone' && half < 1.5 ? r * Math.sin(half) + 0.25 : wide;
      const pos = p.mesh.geometry.attributes.position, uv = p.mesh.geometry.attributes.uv, y0 = G.player?.pos.y ?? 0;
      for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
        const a = (k / (N - 1) * 2 - 1) * w, b = -back + j / (N - 1) * (front + back), wx = x + co * a + si * b, wz = z - si * a + co * b;
        pos.setXYZ(i, wx, groundAt(wx, wz, y0) + 0.045, wz); uv.setXY(i, a, b);
      }
      const round = shape === 'circle' || half > 3.1, corner = Math.sin(half) * r, deep = Math.cos(half) * r;      // the way around what will be hit, for the licks over the rim
      const edge = round ? (q) => [Math.sin(q * TAU) * r, Math.cos(q * TAU) * r] : line ? (q) => { const w2 = width / 2, all = 2 * (width + len), s = q * all; return s < len ? [-w2, s] : s < len + width ? [s - len - w2, len] : s < 2 * len + width ? [w2, 2 * len + width - s] : [all - s - w2, 0]; }
        : (q) => { const bow = 2 * half * r, all = 2 * r + bow, s = q * all; if (s < r) return [-corner * s / r, deep * s / r]; if (s < r + bow) { const c = -half + (s - r) / r; return [Math.sin(c) * r, Math.cos(c) * r]; } const c = (all - s) / r; return [corner * c, deep * c]; };
      let far = 0, px = 0, pz = 0;
      for (let k = 0, i = N * N; k <= EDGE; k++) {
        const [a, b] = edge(k / EDGE), wx = x + co * a + si * b, wz = z - si * a + co * b, y = groundAt(wx, wz, y0); if (k) far += Math.hypot(wx - px, wz - pz); px = wx; pz = wz;
        for (const h of [0, 1]) { pos.setXYZ(i, wx, y + h * SKIRT, wz); uv.setXY(i++, far, 0); }
      }
      const friend = _c.set(color).g > _c.r; u.uFriend.value = friend ? 1 : 0; p.friend = friend;
      pos.needsUpdate = uv.needsUpdate = true;
      u.uShape.value = SHAPES[shape] ?? 0; u.uDim.value.set(line ? width * 0.5 : r, line ? len : half, 0, 0); u.uColor.value.set(color); if (line) u.uColor.value.multiplyScalar(0.42); u.uSeed.value = Math.random() * 7;
      p.rim = shape === 'line' ? (q) => [q < 0.5 ? -width / 2 : width / 2, (q * 2 % 1) * len] : shape === 'cone' && half < 1.5 ? (q) => (q < 0.34 ? [-Math.sin(half) * r * q * 3, Math.cos(half) * r * q * 3] : q < 0.68 ? [Math.sin(half) * r * (q - 0.34) * 3, Math.cos(half) * r * (q - 0.34) * 3] : [Math.sin((q * 6.25 - 5.25) * half) * r, Math.cos((q * 6.25 - 5.25) * half) * r]) : (q) => [Math.sin(q * TAU) * r, Math.cos(q * TAU) * r];
      p.size = line ? len * 2 : r * 6; p.x = x; p.z = z; p.si = si; p.co = co; p.tone = [u.uColor.value.r * 7 + 1.5, u.uColor.value.g * 7 + 0.8, u.uColor.value.b * 7 + 0.1];
      // the ground that plants leave free: from one end to the other and how far around (the shader of the plants reads it)
      if (line) { const h = width / 2; p.press = [x + si * Math.min(h, len / 2), z + co * Math.min(h, len / 2), x + si * Math.max(len / 2, len - h), z + co * Math.max(len / 2, len - h), h]; }
      else if (round || half > 1.5) p.press = [x, z, x, z, r];
      else { const h = Math.min(r * 0.52, Math.max(0.6, r * Math.sin(half) * 0.72)); p.press = [x + si * h * 0.8, z + co * h * 0.8, x + si * (r - h), z + co * (r - h), h]; }
      p.live = true; p.t = 0; p.dur = Math.max(0.05, dur); p.out = 0; const ticket = ++p.ticket;
      return { cancel() { if (p.live && p.ticket === ticket && !p.out) p.out = 1e-4; } };
    },
    update(dt) {
      let lies = 0; const flat = WORLD.uPress.value;
      for (const p of list) {
        if (!p.live) { p.mesh.visible = false; continue; }
        p.t += dt; if (p.t > p.dur && !p.out) p.out = 1e-4;
        if (p.out) p.out += dt;
        const u = p.u; u.uGrow.value = clamp(p.t / p.dur, 0, 1); u.uTime.value += dt; u.uShow.value = smooth(0, Math.min(0.14, p.dur * 0.3), p.t) * (1 - smooth(0, 0.22, p.out));
        if (p.out > 0.22) p.live = false;
        p.mesh.visible = p.live;
        if (p.live && !p.friend && lies < 4) { flat[lies * 2].fromArray(p.press); flat[lies * 2 + 1].set(p.press[4], smooth(0, 0.18, p.t) * (1 - smooth(0.05, 0.22, p.out)), 0, 0); lies++; }
        if (p.live && !p.out && dt > 0 && !p.friend) for (let i = count(dt * p.size * (2.2 + 4 * u.uGrow.value)); i > 0; i--) {                // embers rise from the rim: seen in tall grass as well
          const [a, b] = p.rim(Math.random()), wx = p.x + p.co * a + p.si * b, wz = p.z - p.si * a + p.co * b;
          if (tone.w > 1.5) { if (i % 3 === 0) puff(wx, groundAt(wx, wz, 0) + 0.05, wz, rnd(-0.2, 0.2), rnd(0.2, 0.7), rnd(-0.2, 0.2), rnd(0.5, 1.0), 0.08, rnd(0.25, 0.5), [0.42, 0.37, 0.29], 0.30); continue; }
          if (tone.w > 0.5) { spark(wx, groundAt(wx, wz, 0) + 0.04, wz, rnd(-0.3, 0.3), rnd(0.8, 2.2), rnd(-0.3, 0.3), rnd(0.35, 0.7), rnd(0.005, 0.011), [tone.x * 2.4, tone.y * 2.4, tone.z * 2.4], 1, true); continue; }
          spark(wx, groundAt(wx, wz, 0) + 0.05, wz, rnd(-0.15, 0.15), rnd(0.5, 1.5), rnd(-0.15, 0.15), rnd(0.45, 0.95), rnd(0.006, 0.013), p.tone, 1, false);
        }
      }
      while (lies < 4) flat[lies++ * 2 + 1].y = 0;
    },
    clear() { for (const p of list) { p.live = false; p.mesh.visible = false; } for (let i = 0; i < 4; i++) WORLD.uPress.value[i * 2 + 1].y = 0; },
  };
}

// ───────────────────────────── slabs of broken ground, fired shards ─────────────────────────────
const SLABS = 72;
function createSlabs(root) {
  const g = new THREE.DodecahedronGeometry(1, 0), p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`; const f = seen.get(k) ?? rnd(0.72, 1.15); seen.set(k, f); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.42, p.getZ(i) * f); }
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = { value: getNoiseTexture() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position + instanceMatrix[3].xyz * 0.37;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrain; varying vec3 vRest;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ float g1 = texture2D(uGrain, vRest.xz * 0.9 + vRest.y).r, g2 = texture2D(uGrain, vRest.zy * 3.3 + vRest.x * 2.0).g; diffuseColor.rgb *= 0.35 + 0.9 * g1 * (0.4 + 1.2 * g2); }');
  };
  const mesh = new THREE.InstancedMesh(g, m, SLABS); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.visible = false; mesh.name = 'real:fx:slabs'; mesh.count = SLABS;
  mesh.setColorAt(0, _c.set(0xffffff)); root.add(mesh);
  const list = Array.from({ length: SLABS }, () => ({ t: 1, life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), axis: new THREE.Vector3(1, 0, 0), spin: 0, size: new THREE.Vector3(), rise: 0, floor: 0 }));
  const free = () => list.reduce((a, b) => (a.t / (a.life || 1) > b.t / (b.life || 1) ? a : b));
  return {
    /** A clod that the blow pushes up out of the ground and that sinks back after a while. */
    stand(x, y, z, out, tilt, size, colour, life, wait = 0) {
      const s = free(); s.t = -wait; s.life = life; s.vel.set(0, 0, 0); s.spin = 0; s.rise = size * 0.55; s.floor = y; s.pos.set(x, y - size * 0.6, z);
      s.q.setFromAxisAngle(_v.set(Math.cos(out), 0, -Math.sin(out)), tilt).multiply(_q.setFromAxisAngle(UP, rnd(0, TAU))); s.size.set(size * rnd(0.8, 1.3), size * rnd(0.7, 1.1), size * rnd(0.6, 1.0));
      mesh.setColorAt(list.indexOf(s), colour);
    },
    fling(pos, vel, size, flat, colour, life, floor) {
      const s = free(); s.t = 0; s.life = life; s.pos.copy(pos); s.vel.copy(vel); s.rise = 0; s.floor = floor; s.axis.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); s.spin = rnd(4, 12);
      s.q.setFromAxisAngle(s.axis, rnd(0, 6)); s.size.set(size * rnd(0.7, 1.2), size * flat, size * rnd(0.6, 1)); mesh.setColorAt(list.indexOf(s), colour);
    },
    update(dt, shine) {
      let any = false; m.emissive.copy(shine);
      list.forEach((s, i) => {
        if (s.t >= s.life) { mesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); return; }
        any = true; s.t += dt;
        const end = 1 - smooth(s.life - 1.2, s.life, s.t); let lift = 0;
        if (s.rise) lift = s.rise * (smooth(0, 0.07, s.t) * 1.25 - 0.25 * smooth(0.07, 0.25, s.t)) - (1 - end) * s.size.y * 1.2;
        else if (s.spin) {
          s.vel.y -= 11 * dt; s.pos.addScaledVector(s.vel, dt); s.q.premultiply(_q.setFromAxisAngle(s.axis, s.spin * dt));
          if (s.pos.y < s.floor + s.size.y) { s.pos.y = s.floor + s.size.y; if (Math.abs(s.vel.y) < 1.4) { s.spin = 0; s.vel.set(0, 0, 0); s.q.setFromAxisAngle(UP, rnd(0, TAU)); } else { s.vel.y *= -0.32; s.vel.x *= 0.55; s.vel.z *= 0.55; s.spin *= 0.6; } }
        }
        mesh.setMatrixAt(i, _m.compose(_v.set(s.pos.x, s.pos.y + lift, s.pos.z), s.q, _s.copy(s.size).multiplyScalar(s.rise ? 1 : 0.2 + 0.8 * end)));
      });
      mesh.visible = any; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    clear() { for (const s of list) s.t = s.life; mesh.visible = false; },
  };
}

// ───────────────────────────── spears ─────────────────────────────
const SPEARS = 12;
/** The spear out of the hand of the Speerwicht, as a thing of its own: tip along +Z, grip in the middle. */
async function spearShape() {
  const [mine, theirs] = await Promise.all([loadAsset('pilot/assets/speerwicht.glb'), loadAsset('pilot/assets/wicht.glb')]);
  let skin = null, pictures = null;
  mine.scene.traverse((o) => { if (o.name === 'm_gear') skin = o; });
  theirs.scene.traverse((o) => { if (o.isMesh && o.material.name === 'metal_gear_c') pictures = o.material; });
  if (!skin || !pictures) return null;
  const { position, normal, uv, skinIndex } = skin.geometry.attributes, ix = skin.geometry.index, bones = skin.skeleton.bones, w = bones.findIndex((b) => b.name === 'w_snuffpole');
  mine.scene.updateMatrixWorld(true);
  const tip = mine.scene.getObjectByName('sock_weaponTip')?.getWorldPosition(new THREE.Vector3()), at = bones[w].getWorldPosition(new THREE.Vector3());
  _m.multiplyMatrices(bones[w].matrixWorld, skin.skeleton.boneInverses[w]);
  const turn = new THREE.Quaternion().setFromUnitVectors(tip.clone().sub(at).normalize(), Z), rot = new THREE.Matrix3().getNormalMatrix(_m), P = [], M = [], T = [];
  for (let i = 0; i < ix.count; i += 3) {
    if (skinIndex.getX(ix.getX(i)) !== w) continue;
    for (let k = 0; k < 3; k++) {
      const v = ix.getX(i + k); _v.fromBufferAttribute(position, v).applyMatrix4(_m).sub(at).applyQuaternion(turn); P.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(normal, v).applyMatrix3(rot).applyQuaternion(turn).normalize(); M.push(_v.x, _v.y, _v.z); T.push(uv.getX(v), uv.getY(v));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  const m = new THREE.MeshStandardMaterial({ map: pictures.map, normalMap: pictures.normalMap, roughnessMap: pictures.roughnessMap, metalnessMap: pictures.metalnessMap, metalness: 0.6, roughness: 1 });
  return { geometry: g, material: m, reach: tip.distanceTo(at) };
}
function createSpears(root, kit) {
  const list = []; let mesh = null, reach = 0.95, asked = null, rehearse = 0;      // rehearse: seconds one spear lies unseen under the ground, so that the first throw finds every shader ready (his shadow has one of its own)
  const ask = () => {
    return asked ??= spearShape().then((s) => {
      if (!s) return; reach = s.reach;
      mesh = new THREE.InstancedMesh(s.geometry, s.material, SPEARS); mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = true; mesh.name = 'real:fx:spears'; root.add(mesh);
      if (G.player) { mesh.setMatrixAt(0, _m.makeTranslation(G.player.pos.x, G.player.pos.y - 3, G.player.pos.z)); mesh.count = 1; mesh.visible = true; }      // behind the curtain: drawn with everything else
      Promise.resolve(kit.warm?.(mesh)).catch(() => {}).then(() => { rehearse = 1.2; });
    }).catch((err) => { console.warn(`[pilot] no spear: ${err?.message ?? err}`); });
  };
  return {
    ask, get ready() { return !!mesh; },
    /** `p` = the game's projectile: it goes on hitting and flying, only its picture is ours. */
    follow(p, size) { if (list.length >= SPEARS) list.shift(); p.scale = 0; p.taken = p.born; const s = { p, born: p.born, size, t: 0, stuck: 0, pos: p.pos.clone(), dir: p.vel.clone().normalize(), sway: 0, trail: 0 }; list.push(s); },
    update(dt) {
      if (!mesh) return;
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const s = list[i]; s.t += dt;
        if (!s.stuck) {
          if (s.p.active && s.p.born === s.born) {
            s.pos.copy(s.p.pos); s.dir.copy(s.p.vel).normalize();
            s.trail += dt * 26; while (s.trail > 1) { s.trail--; kit.bit(kit.FLAKE, s.pos.x, s.pos.y, s.pos.z, s.dir.x * 2 + rnd(-0.3, 0.3), rnd(-0.1, 0.3), s.dir.z * 2 + rnd(-0.3, 0.3), rnd(0.5, 1.1), rnd(0.008, 0.018), 0.9, { fall: 0.6, drag: 2.4, turb: 2 }); }
          } else {                                          // it has landed: in somebody (then it falls to ash) or in the ground
            const y = kit.groundAt(s.pos.x, s.pos.z, s.pos.y), near = (G.actors ?? []).some((a) => a !== s.p.source && Math.hypot(a.pos.x - s.pos.x, a.pos.z - s.pos.z) < 0.9 && Math.abs(a.pos.y + 0.9 - s.pos.y) < 1.2);
            s.stuck = 1e-4; s.keep = near || s.pos.y - y > 0.7 ? 0 : 6;
            if (s.keep) { s.dir.y = Math.min(s.dir.y, -0.42); s.dir.normalize(); s.pos.y = y; s.pos.addScaledVector(s.dir, -reach * s.size * 0.86); for (let k = kit.count(5); k > 0; k--) kit.bit(kit.CHIP, s.pos.x + s.dir.x * reach, y + 0.05, s.pos.z + s.dir.z * reach, rnd(-1, 1), rnd(1, 2.6), rnd(-1, 1), rnd(0.5, 0.9), rnd(0.01, 0.025), 0.8, { fall: 9 }); kit.puff(s.pos.x + s.dir.x * reach, y + 0.08, s.pos.z + s.dir.z * reach, 0, 0.5, 0, 0.9, 0.15, 0.6, EARTH, 0.4); }
          }
        }
        if (s.stuck) {
          s.stuck += dt;
          if (s.stuck > s.keep) { for (let k = kit.count(16); k > 0; k--) { const u = rnd(-0.6, 1) * reach; kit.bit(kit.FLAKE, s.pos.x + s.dir.x * u, s.pos.y + s.dir.y * u, s.pos.z + s.dir.z * u, rnd(-0.3, 0.3), rnd(0, 0.5), rnd(-0.3, 0.3), rnd(0.9, 1.8), rnd(0.012, 0.03), 1, { fall: 0.5, drag: 1.6, turb: 2 }); } list.splice(i, 1); continue; }
        }
        _q.setFromUnitVectors(Z, s.dir);
        if (s.stuck) { const a = 0.07 * Math.exp(-s.stuck * 6) * Math.sin(s.stuck * 55); _q.multiply(_qa.setFromAxisAngle(_v.set(1, 0, 0), a)); } else _q.multiply(_qa.setFromAxisAngle(Z, s.t * 9));
        mesh.setMatrixAt(n++, _m.compose(s.pos, _q, _s.setScalar(s.size)));
      }
      if (rehearse > 0 && !n && G.player) { rehearse -= dt; mesh.setMatrixAt(n++, _m.makeTranslation(G.player.pos.x, G.player.pos.y - 3, G.player.pos.z)); }
      mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true;
    },
    clear() { list.length = 0; if (mesh) mesh.visible = false; },
  };
}
const _qa = new THREE.Quaternion();

export function createFoeEffects(kit) {
  const { root, puff, bit, spark, gleam, mark, count, groundAt, dirt } = kit;
  const warnings = createWarnings(kit), slabs = createSlabs(root), spears = createSpears(root, kit), seen = new WeakMap(), fresh = new WeakSet(), shine = new THREE.Color();
  const CLAY = [0x8a4a30, 0x9c8a6c, 0x5b5f66, 0x54301f], stone = new THREE.Color();
  let active = false, ownTelegraph = null, ownSpawn = null, near = null;
  const soil = (x, z) => (dirt(x, z) > 0.3 ? stone.setHex(0x6a543c) : stone.setHex(0x4a3a26)).multiplyScalar(rnd(0.55, 1.0));

  /** The blow of the lamp post: cracks, slabs around the hole, earth thrown up, dust that rolls outward. */
  function slam(x, z, r, strong = 1) {
    const y = groundAt(x, z, 0), n = Math.round(9 + r * 3);
    mark(kit.CRACKS, x, z, r * 1.05, r * 1.05, rnd(0, TAU), 11, 0.36); mark(kit.SCORCH, x, z, r * 0.42, r * 0.42, rnd(0, TAU), 16, 0.65); mark(kit.DUSTED, x, z, r * 0.95, r * 0.95, rnd(0, TAU), 12, 0.9);
    for (let i = 0; i < n; i++) {
      const a = (i + rnd(-0.3, 0.3)) / n * TAU, d = r * rnd(0.24, 0.42), wx = x + Math.sin(a) * d, wz = z + Math.cos(a) * d;
      slabs.stand(wx, groundAt(wx, wz, y), wz, a, -rnd(0.35, 0.95), rnd(0.17, 0.40) * (0.6 + 0.4 * strong), soil(wx, wz), rnd(6, 9));
    }
    for (let i = count(12 * strong); i > 0; i--) { const a = rnd(0, TAU), v = rnd(1.4, 4.6); slabs.fling(_v.set(x + Math.sin(a) * 0.3, y + 0.15, z + Math.cos(a) * 0.3), _w.set(Math.sin(a) * v, rnd(2.5, 5.6), Math.cos(a) * v), rnd(0.035, 0.10), rnd(0.4, 0.8), soil(x, z), rnd(3, 5), y); }
    for (let i = count(26 * strong); i > 0; i--) { const a = rnd(0, TAU), v = rnd(0.8, 4.4); bit(kit.CHIP, x + Math.sin(a) * 0.3, y + 0.1, z + Math.cos(a) * 0.3, Math.sin(a) * v, rnd(1.5, 6), Math.cos(a) * v, rnd(0.7, 1.5), rnd(0.012, 0.045), 0.8, { fall: 10, drag: 0.5, turb: 0, bounce: 0.3 }); }
    for (let i = count(8 * strong); i > 0; i--) puff(x + rnd(-0.3, 0.3), y + 0.2, z + rnd(-0.3, 0.3), rnd(-0.6, 0.6), rnd(1.4, 3.0), rnd(-0.6, 0.6), rnd(1.0, 1.8), 0.5, rnd(1.5, 2.4), DUST, 0.75, { drag: 2.4 });
    for (let i = 0, k = count(12); i < k; i++) { const a = i / k * TAU + rnd(-0.2, 0.2), v = r * rnd(1.6, 2.6); puff(x + Math.sin(a) * r * 0.3, y + 0.15, z + Math.cos(a) * r * 0.3, Math.sin(a) * v, rnd(0.2, 0.6), Math.cos(a) * v, rnd(1.4, 2.6), 0.5, rnd(1.5, 2.3), DUST, 0.62, { drag: 2.2, rise: 0.05 }); }
    for (let i = count(10); i > 0; i--) spark(x, y + 0.1, z, rnd(-3, 3), rnd(1, 4), rnd(-3, 3), rnd(0.3, 0.9), rnd(0.006, 0.011), i % 3 ? COLD : EMBER, 1, true);
    kit.light?.(_w.set(x, y + 0.6, z), { color: 0x9cc8ff, intensity: 6 * strong, dist: 7, dur: 0.25 });
  }

  /** A foe rises: ash runs together on the ground, then stands up as him. */
  function rise(a, s) {
    const x = a.pos.x, z = a.pos.z, y = groundAt(x, z, a.pos.y); s.rise = 1e-4; s.uFade = a.visual.rig?.material?.userData.uniforms?.uFade ?? null;
    mark(kit.DUSTED, x, z, 0.95, 0.95, rnd(0, TAU), 9, 1); mark(kit.SCORCH, x, z, 0.6, 0.6, rnd(0, TAU), 12, 0.5);
    for (let i = count(22); i > 0; i--) { const q = rnd(0, TAU), r = rnd(0.9, 1.7), v = -rnd(1.2, 2.2); bit(kit.FLAKE, x + Math.sin(q) * r, y + rnd(0.02, 0.2), z + Math.cos(q) * r, Math.sin(q) * v + Math.cos(q), rnd(0.1, 0.6), Math.cos(q) * v - Math.sin(q), rnd(0.6, 1.1), rnd(0.015, 0.04), 1, { fall: -0.6, drag: 0.9, turb: 1.5 }); }
    for (let i = count(5); i > 0; i--) puff(x + rnd(-0.4, 0.4), y + 0.1, z + rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(0.5, 1.3), rnd(-0.4, 0.4), rnd(0.9, 1.6), 0.3, rnd(0.7, 1.1), PALE, 0.5, { drag: 1.8 });
  }
  function rising(a, s, dt) {
    s.rise += dt; const k = clamp(s.rise / 0.70, 0, 1), u = s.uFade, arms = a.visual.real?.weapons ?? [], grown = a.alive && u ? smooth(0.40, 0.75, k) : 1;
    for (const w of arms) w.from.scale.setScalar(Math.max(0.001, grown));                                                  // the weapon comes with the hand, not before it
    if (!a.alive || !u) { s.rise = 0; return; }
    u.value = k < 1 ? 0.06 + 0.939 * k : 1;
    if (k < 1) for (let i = count(dt * 55); i > 0; i--) { const q = rnd(0, TAU), r = 0.55 * (1 - k * 0.5); bit(kit.FLAKE, a.pos.x + Math.sin(q) * r, a.pos.y + k * a.height * rnd(0.6, 1.1), a.pos.z + Math.cos(q) * r, Math.cos(q) * 1.4 - Math.sin(q), rnd(0.3, 1.1), -Math.sin(q) * 1.4 - Math.cos(q), rnd(0.4, 0.8), rnd(0.012, 0.03), 1, { fall: 0, drag: 1.2, turb: 2 }); }
    else s.rise = 0;
  }

  /** Shards burst off the chieftain, cold light behind them. */
  function shatter(actor, points, stage) {
    const floor = groundAt(actor.pos.x, actor.pos.z, actor.pos.y);
    for (const p of points) {
      const dx = p.x - actor.pos.x, dz = p.z - actor.pos.z, l = Math.hypot(dx, dz) || 1;
      for (let i = 0; i < 6; i++) slabs.fling(_v.copy(p), _w.set(dx / l * rnd(1.2, 3.4) + rnd(-0.8, 0.8), rnd(1.2, 3.8), dz / l * rnd(1.2, 3.4) + rnd(-0.8, 0.8)), rnd(0.05, 0.13), 0.22, stone.setHex(CLAY[(Math.random() * 4) | 0]).multiplyScalar(rnd(0.5, 0.9)), rnd(7, 11), floor);
      for (let i = count(9); i > 0; i--) spark(p.x, p.y, p.z, dx / l * rnd(0.5, 3) + rnd(-1, 1), rnd(0, 2.4), dz / l * rnd(0.5, 3) + rnd(-1, 1), rnd(0.4, 1.2), rnd(0.007, 0.013), COLD, 1.3, false);
      for (let i = count(3); i > 0; i--) puff(p.x, p.y, p.z, dx / l * rnd(0.6, 1.8), rnd(-0.1, 0.6), dz / l * rnd(0.6, 1.8), rnd(0.9, 1.6), 0.2, rnd(0.6, 1.0), PALE, 0.5, { drag: 2 });
    }
    kit.light?.(_w.set(actor.pos.x, actor.pos.y + 1.4, actor.pos.z), { color: 0x9cd0ff, intensity: 8 + stage * 4, dist: 9, dur: 0.5 });
  }
  /** He falls apart: what was a jar is only shards again. */
  function collapse(actor) {
    const { x, y, z } = actor.pos, floor = groundAt(x, z, y);
    for (let i = 0; i < 34; i++) { const a = rnd(0, TAU), v = rnd(0.5, 2.8); slabs.fling(_v.set(x + rnd(-0.35, 0.35), y + rnd(0.3, 1.8), z + rnd(-0.35, 0.35)), _w.set(Math.sin(a) * v, rnd(0, 3), Math.cos(a) * v), rnd(0.05, 0.18), rnd(0.18, 0.35), stone.setHex(CLAY[(Math.random() * 4) | 0]).multiplyScalar(rnd(0.5, 0.95)), rnd(12, 18), floor); }
    for (let i = count(10); i > 0; i--) puff(x + rnd(-0.5, 0.5), y + rnd(0.2, 1.4), z + rnd(-0.5, 0.5), rnd(-1.2, 1.2), rnd(0, 0.8), rnd(-1.2, 1.2), rnd(1.8, 3.2), 0.5, rnd(1.4, 2.2), PALE, 0.55, { drag: 1.6 });
    for (let i = count(40); i > 0; i--) spark(x + rnd(-0.4, 0.4), y + rnd(0.2, 1.8), z + rnd(-0.4, 0.4), rnd(-1.5, 1.5), rnd(0.5, 3), rnd(-1.5, 1.5), rnd(1, 3), rnd(0.007, 0.014), COLD, 1.2, false);
    mark(kit.DUSTED, x, z, 2.6, 2.6, rnd(0, TAU), 20, 1); mark(kit.SCORCH, x, z, 1.3, 1.3, rnd(0, TAU), 24, 0.55);
    kit.light?.(_w.set(x, y + 1.2, z), { color: 0xa8d8ff, intensity: 16, dist: 12, dur: 0.9 });
  }
  const foes = createFoes({ onBreak: shatter, onFall: collapse });

  /** The game tells nobody when a blow lands: the running action of the foe does. */
  function watch(dt) {
    near = null;
    for (const a of G.enemies ?? G.actors ?? []) {
      const real = a.visual?.real; if (!real?.active || !real.tpl.def.ash || real.tpl.def.kind === 'beast') continue;            // wolves: effectsForest.js
      let s = seen.get(a);
      if (!s) { seen.set(a, s = { act: null, t: 0, rise: 0, uFade: null }); if (real.tpl.id === 'wicht_speer') spears.ask(); if ((a.noReward || fresh.has(a)) && a.alive && a.opacity !== 0) rise(a, s); }
      if (s.rise) rising(a, s, dt);
      if (a.alive && dt > 0 && a.group.visible) {          // from afar one is told from the other by his light: stolen embers in the cage of the Fahlwicht, a cold glint on the tip of the spear
        const cam = G.camera.position, d = Math.hypot(a.pos.x - cam.x, a.pos.z - cam.z), far = smooth(8, 15, d) * smooth(70, 45, d), spear = real.tpl.id === 'wicht_speer';
        if (far > 0.02 && real.tpl.id !== 'haeuptling' && real.tpl.id !== 'wicht_schamane') {
// the light sits a hand's breadth towards the camera, so that body and cage do not swallow it
          const w = (s.wink ??= rnd(0, 9)) + performance.now() * 0.001, l = 0.32 / Math.max(d, 1), beat = 0.75 + 0.25 * Math.sin(w * 7) * Math.sin(w * 2.7);
          const lamp = real.bones.head?.matrixWorld.elements, tip = spear ? real.bones.sock_weaponTip?.matrixWorld.elements : null;
          if (lamp) gleam(lamp[12] + (cam.x - lamp[12]) * l, lamp[13] + (spear ? 0.10 : 0.02), lamp[14] + (cam.z - lamp[14]) * l, a.elite ? 0.34 : 0.26, spear ? FAR_COLD : FAR_WARM, far * (a.elite ? 0.26 : 0.18) * beat, dt);
          if (tip) { const g = Math.max(0, Math.sin(w * 1.3)) ** 10; if (g > 0.05) gleam(tip[12], tip[13], tip[14], 0.05 + 0.09 * g, GLINT, far * 0.45 * g, dt); }
        }
      }
      const act = a.act ? a._act : null, def = act?.def;
      if (def && a.alive) {
        const wind = def.windup ?? 1, fresh = s.act !== def || act.t < s.t, was = fresh ? 0 : s.t;
        if (act.t < wind && real.tpl.id !== 'haeuptling' && real.tpl.id !== 'wicht_schamane') {   // sparks fly out of his cage as he draws back: seen above the hero who stands in front of him
          const e = (real.bones.sock_back ?? real.bones.chest)?.matrixWorld.elements;
          if (e) for (let i = count(dt * (26 + 40 * act.t / wind)); i > 0; i--) spark(e[12] + rnd(-0.12, 0.12), e[13] + rnd(-0.05, 0.25), e[14] + rnd(-0.12, 0.12), rnd(-0.5, 0.5), rnd(1.0, 2.6), rnd(-0.5, 0.5), rnd(0.35, 0.8), rnd(0.007, 0.012), EMBER, rnd(0.9, 1.5), false);
        }
        if (was < wind && act.t >= wind && real.tpl.id === 'haeuptling') {
          if (def.kind === 'slam') slam(act.sx, act.sz, def.r ?? 2.6, def.shape === 'cone' ? 0.6 : 1);
          else if (def.kind === 'melee') { const e = real.bones.sock_weaponTip?.matrixWorld.elements; if (e) { const y = groundAt(e[12], e[14], e[13]); if (e[13] - y < 0.8) for (let i = count(4); i > 0; i--) puff(e[12], y + 0.1, e[14], rnd(-0.8, 0.8), rnd(0.3, 0.9), rnd(-0.8, 0.8), rnd(0.7, 1.2), 0.25, 0.9, EARTH, 0.45); } }
        }
        if (def.kind === 'leap' && real.tpl.id === 'haeuptling') { const up = (a.yOffset ?? 0) > 0.25; if (s.air && !up) slam(a.pos.x, a.pos.z, def.r ?? 3, 1); s.air = up; }
        s.act = def; s.t = act.t;
      } else { s.act = null; s.t = 0; s.air = false; }
    }
  }

  const api = {
    /** The spear that flies is made ready behind the curtain, where spears are thrown. */
    prepare: (id) => (id === 'ch01' || id === 'ch02' ? spears.ask() : null),
    foes, slam, slabs, soil,
    /** Who else wants to draw what flies (effectsForest.js: curses). */ onShot: null,
    /** Is it Knochenknacker who strikes the ground here? Then slam() draws it, not the game's ring. */
    breaks: (p) => (G.enemies ?? []).some((a) => a.visual?.real?.active && a.visual.real.tpl.id === 'haeuptling' && Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 6),
    /** The game lets him step out of a cloud: he rises out of ash instead (true = nobody has seen him yet). */
    raise(a) { if (seen.has(a) || !a.visual?.real?.active) return false; fresh.add(a); return true; }, warn: (o) => warnings.show(o), tone: (c, kind) => warnings.tone(c, kind),
    setActive(on) {
      if (on === active) return; active = on;
      const fx = G.fx, shots = G.projectiles;
      if (on) {
        if (fx?.telegraph) { ownTelegraph = fx.telegraph; fx.telegraph = (o) => warnings.show(o); }
        if (shots?.spawn) { ownSpawn = shots.spawn; shots.spawn = (o) => { const p = ownSpawn.call(shots, o); if (p && o.source?.visual?.id === 'wicht_speer' && (o.kind ?? 'arrow') === 'arrow' && spears.ready) spears.follow(p, 0.95); else if (p) api.onShot?.(p, o); return p; }; }
      } else {
        if (ownTelegraph) fx.telegraph = ownTelegraph; if (ownSpawn && shots) shots.spawn = ownSpawn; ownTelegraph = ownSpawn = null;
        warnings.clear(); slabs.clear(); spears.clear();
      }
    },
    update(dt) {
      if (!active) return;
      foes.update(dt); watch(dt); warnings.update(dt); spears.update(dt);
      const s = G.sky?.state; if (s) shine.copy(s.ambientSky).multiplyScalar(0.02); slabs.update(dt, shine);
    },
    clear() { warnings.clear(); slabs.clear(); spears.clear(); },
  };
  return api;
}
