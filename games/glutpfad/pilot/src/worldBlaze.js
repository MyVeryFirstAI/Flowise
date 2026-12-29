// The great fire on the beacon: a flow film of its own (tools/world_objects.py, `blaze`) on several standing pictures, a fountain
// of embers and a column of smoke lit from below. Everything moves on the graphics chip; four draws while it burns, none before.
//   const f = createGreatFire({ x, y, z, scale, own });  y: floor of the bowl
//   group.add(f.group) · f.set(on, atOnce) · f.update(dt, camera) each frame · f.light 0…1 · f.setTier() · f.dispose()
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { awaitPictures, loadPictures, steadyPicture } from './effects.js';
import { feature } from './tier.js';

const DIR = new URL('../assets/world/', import.meta.url).href;
const COLS = 8, ROWS = 5, N = COLS * ROWS, FPS = 17, WIDE = 144 / 208 * 0.78, FOOT = 0.10, SPREAD = 0.5, CATCH = 6.5;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

const COMMON = /* glsl */`
uniform float uTime, uGrow, uScale, uFogDensity, uBend, uBody; uniform vec3 uAt, uWind;
float fogAt(float z) { float d = z * uFogDensity * 0.72; return exp(-d * d); }        // a beacon is made to be seen from afar
`;
const HEAD = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;
#define FX_MAIN main
uniform vec3 uFogColor;
`;

const FLAME_VERT = /* glsl */`
attribute vec4 iA, iB;                                     // aside, ahead, height, width · moment, starts at, light, mirrored
varying vec4 vUv; varying vec4 vK; varying vec4 vQ;${COMMON}
void cell(float i, vec2 u, out vec2 o) { o = (vec2(mod(i, ${COLS.toFixed(1)}), ${(ROWS - 1).toFixed(1)} - floor(i / ${COLS.toFixed(1)})) + u) / vec2(${COLS.toFixed(1)}, ${ROWS.toFixed(1)}); }
void main() {
  float g = smoothstep(iB.y, iB.y + 0.45, uGrow), gy = 0.16 + 0.84 * g, gx = 0.34 + 0.66 * g;
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])), front = vec3(-right.z, 0.0, right.x);
  vec2 q = vec2(position.x * iB.w, position.y + 0.5);
  float pulse = 1.0 + 0.07 * sin(uTime * 1.9 + iB.x * 40.0) + 0.05 * sin(uTime * 3.7 + iB.x * 70.0);
  vec3 w = uAt + right * (iA.x + q.x * iA.w * gx) * uScale + front * iA.y * uScale;
  float hgt = q.y * iA.z * gy * pulse * uScale;
  w.y += hgt; w += uWind * hgt * hgt * 0.022 * uBend;
  vec4 mv = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mv;
  float f = mod(uTime * ${FPS.toFixed(1)} + iB.x * ${(N * 5).toFixed(1)}, ${N.toFixed(1)}), i = floor(f);
  vec2 u = vec2(position.x + 0.5, ${FOOT.toFixed(2)} + (position.y + 0.5) * ${(1 - FOOT).toFixed(2)}) * 0.985 + 0.0075;
  cell(i, u, vUv.xy); cell(mod(i + 1.0, ${N.toFixed(1)}), u, vUv.zw);
  vK = vec4(f - i, smoothstep(0.0, 0.10, uGrow - iB.y) * iB.z, fogAt(-mv.z), q.y); vQ = vec4(u, iA.x + q.x * iA.w * gx, hgt / uScale);
}`;
const FLAME_FRAG = /* glsl */`${HEAD}
uniform sampler2D tFilm, tFlowB; uniform float uGain, uBody; varying vec4 vUv, vK, vQ;
void FX_MAIN() {
  vec2 one = vec2(${(1 / COLS).toFixed(4)}, ${(1 / ROWS).toFixed(4)}), dx = dFdx(vUv.xy), dy = dFdy(vUv.xy);
  vec2 v0 = (texture2D(tFlowB, vUv.xy).xy - 0.5) * ${SPREAD.toFixed(2)}, v1 = (texture2D(tFlowB, vUv.zw).xy - 0.5) * ${SPREAD.toFixed(2)};
  vec2 l0 = floor(vUv.xy / one) * one + 0.002, l1 = floor(vUv.zw / one) * one + 0.002;
  vec3 p = textureGrad(tFilm, clamp(vUv.xy - v0 * one * vK.x, l0, l0 + one - 0.004), dx, dy).rgb, q = textureGrad(tFilm, clamp(vUv.zw + v1 * one * (1.0 - vK.x), l1, l1 + one - 0.004), dx, dy).rgb;
  vec3 t = mix(p, q, vK.x); t *= t; float l = dot(t, vec3(0.45, 0.45, 0.10));
  vec3 c = t * mix(vec3(1.05, 0.40, 0.055), vec3(1.0, 0.72, 0.30), smoothstep(0.12, 0.85, l)) * 3.2 * uGain * vK.y * smoothstep(${FOOT.toFixed(2)}, ${(FOOT + 0.045).toFixed(3)}, vQ.y);
  float held = 1.0 - smoothstep(1.35, 1.95, abs(vQ.z)) * (1.0 - smoothstep(0.2, 2.4, vQ.w));       // it stands in the bowl, not beside it
  c *= held; float a = held * clamp(l * 4.0, 0.0, 0.94) * min(vK.y * 1.6, 1.0);
  float k = vK.z;
  if (uBody > 0.0) {                                       // against a bright sky: the flame covers what is behind it; white-yellow over the wood, deep orange outside, sooty red at its tips
    float foot = exp(-max(vQ.w, 0.0) * 0.30) * (1.0 - smoothstep(0.5, 1.5, abs(vQ.z))), heat = l * (0.75 + 1.3 * foot), hold = held * smoothstep(${FOOT.toFixed(2)}, ${(FOOT + 0.045).toFixed(3)}, vQ.y) * min(vK.y * 2.2, 1.0);
    float cover = smoothstep(0.012, 0.15, l) * hold * 0.93;
    vec3 body = mix(vec3(0.10, 0.010, 0.002), vec3(0.72, 0.105, 0.003), smoothstep(0.015, 0.18, heat)); body = mix(body, vec3(1.20, 0.36, 0.012), smoothstep(0.14, 0.48, heat)); body = mix(body, vec3(2.3, 1.35, 0.26), smoothstep(0.42, 1.05, heat));
    c = mix(c, body * cover, uBody); a = mix(a, cover, uBody); k = mix(k, 0.35 + 0.65 * k, uBody);
  }
  if (c.r < 0.003) discard;
  gl_FragColor = vec4(c * k, a * k); fxExtra = vec4(smoothstep(0.2, 0.7, c.r) * 8.0, 0.0, 0.0, a);
}`;

const EMBER_VERT = /* glsl */`
attribute vec4 iS; uniform float uPx; varying vec3 vC; varying vec2 vQ;${COMMON}
vec3 way(float t, float life) {                            // thrown up by the heat, whirled, carried off by the wind
  float a = iS.x * 6.2832, r = 1.35 * sqrt(iS.y), up = 3.4 + 4.4 * iS.z, k = 1.0 - exp(-t * 0.42);
  vec3 p = vec3(sin(a) * r, 0.6 + iS.w * 2.0, cos(a) * r);
  p.y += up / 0.42 * k + 0.35 * t;
  float turn = a + t * (0.7 + iS.y), wide = 0.25 + t * (0.32 + 0.5 * iS.x);
  p.xz *= max(0.25, 1.0 - t * 0.45); p.xz += vec2(sin(turn), cos(turn)) * wide + vec2(sin(t * 3.1 + a * 5.0), cos(t * 2.7 + a * 3.0)) * 0.16 * min(t, 2.0);
  return p + uWind * t * t * 0.17;
}
void main() {
  float life = 2.2 + 4.6 * iS.w * iS.w, t = fract(uTime / life + iS.y * 7.0 + iS.x) * life, k = t / life;
  vec3 a = uAt + way(t, life) * uScale, b = uAt + way(t + 0.022, life) * uScale;
  vec4 mv = viewMatrix * vec4(a, 1.0), mw = viewMatrix * vec4(b, 1.0);
  vec2 d = mw.xy - mv.xy; float l = length(d); vec2 ax = l > 1e-5 ? d / l : vec2(0.0, 1.0);
  float size = (0.020 + 0.030 * iS.z * iS.x) * uScale, px = -mv.z * uPx, wide = max(size, px * 1.15);
  mv.xy += vec2(ax.y, -ax.x) * position.x * wide * 2.2 + ax * position.y * (wide * 2.2 + l);
  gl_Position = projectionMatrix * mv;
  float on = step(iS.z, uGrow * 1.6 - 0.12) * smoothstep(0.0, 0.05, k) * (1.0 - smoothstep(0.55, 1.0, k)) * (0.62 + 0.38 * sin(t * 17.0 + iS.x * 50.0));
  vC = mix(vec3(2.7, 0.78, 0.10), vec3(1.7, 0.26, 0.02), k) * on * min(1.0, size / px * 1.3) * fogAt(-mv.z); vQ = position.xy * 2.0;
}`;
const EMBER_FRAG = /* glsl */`${HEAD}
varying vec3 vC; varying vec2 vQ;
void FX_MAIN() { float r = dot(vQ, vQ), g = exp(-r * 4.0) * smoothstep(1.0, 0.6, r); vec3 c = vC * g; if (c.r < 0.004) discard; gl_FragColor = vec4(c, 0.0); fxExtra = vec4(step(0.3, c.r) * 8.0, 0.0, 0.0, 0.0); }`;

const SMOKE_VERT = /* glsl */`
attribute vec4 iS; uniform vec3 uSmoke; varying vec4 vUv; varying vec4 vK; varying vec3 vUnder, vAir;${COMMON}
void cell(float i, vec2 u, out vec2 o) { o = (vec2(mod(i, 8.0), 7.0 - floor(i / 8.0)) + u) / 8.0; }
void main() {
  float life = 11.0, t = fract(uTime / life + iS.x), age = t * life, s = (2.3 + 8.0 * pow(t, 0.8)) * (0.8 + 0.4 * iS.y) * uScale;
  float a = iS.y * 6.2832; vec3 p = vec3(sin(a), 0.0, cos(a)) * (0.4 + 1.4 * t * iS.z);
  p.y = 5.2 - 2.0 * uBody + 27.0 * (1.0 - exp(-age * 0.17)) + iS.z * 1.2; p += uWind * age * age * 0.13;
  vec4 mv = viewMatrix * vec4(uAt + p * uScale, 1.0); float r = iS.w * 6.28 + (iS.z - 0.5) * t * 1.6, c = cos(r), q = sin(r);
  mv.xy += vec2(c * position.x - q * position.y, q * position.x + c * position.y) * s; gl_Position = projectionMatrix * mv;
  float f = 9.0 + pow(t, 0.72) * 53.9; vec2 u = position.xy + 0.5; u = u * 0.97 + 0.015; cell(floor(f), u, vUv.xy); cell(floor(f) + 1.0, u, vUv.zw);
  float near = 1.0 / (1.0 + pow(max(p.y - 4.0, 0.0) / 5.0, 2.0)), beat = 0.85 + 0.15 * sin(uTime * 5.1) * sin(uTime * 3.3);
  vUnder = vec3(2.6, 0.80, 0.16) * near * beat; vAir = uSmoke; float k = fogAt(-mv.z); vK = vec4(fract(f), smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.45, 1.0, t)) * smoothstep(0.35, 1.0, uGrow) * smoothstep(1.5, 5.0, -mv.z), mix(k, 0.45 + 0.55 * k, uBody), q);
}`;
const SMOKE_FRAG = /* glsl */`${HEAD}
uniform sampler2D tPuff; uniform float uBody; varying vec4 vUv, vK; varying vec3 vUnder, vAir;
void FX_MAIN() {
  vec4 t = mix(texture2D(tPuff, vUv.xy), texture2D(tPuff, vUv.zw), vK.x); float a = t.a * vK.y * (0.34 + 0.30 * uBody);
  if (a < 0.004) discard;
  vec3 c = vec3(0.075, 0.070, 0.068) * (vAir * (0.4 + t.g) * 2.4 * (1.0 - 0.62 * uBody) + vUnder * (1.25 - t.g) * 1.6);
  gl_FragColor = vec4(mix(uFogColor, c, vK.z) * a, a); fxExtra = vec4(0.0, 0.0, 0.0, a);
}`;

const GLOW_VERT = /* glsl */`
varying vec2 vQ; varying float vF;${COMMON}
void main() { vec4 mv = viewMatrix * vec4(uAt + vec3(0.0, 3.4 * uScale, 0.0), 1.0); mv.z -= 2.4 * uScale; mv.xy += position.xy * 34.0 * uScale; vQ = position.xy * 2.0; vF = uGrow * exp(-pow(mv.z * uFogDensity * 0.45, 2.0)); gl_Position = projectionMatrix * mv; }`;
const GLOW_FRAG = /* glsl */`${HEAD}
uniform float uTime; varying vec2 vQ; varying float vF;
void FX_MAIN() {                                           // the haze around it takes on its light
  float r = length(vQ * vec2(1.0, 0.86)), g = (exp(-r * r * 26.0) * 0.55 + exp(-r * 4.6) * 0.17) * smoothstep(1.0, 0.55, r), beat = 0.90 + 0.06 * sin(uTime * 5.3) + 0.05 * sin(uTime * 8.9 + 1.0);
  vec3 c = vec3(1.0, 0.36, 0.075) * g * vF * beat * 0.44; if (c.r < 0.002) discard; gl_FragColor = vec4(c, 0.0); fxExtra = vec4(0.0);
}`;

/** aside, ahead, height, starts at, light: tall ones in the middle, lower ones around, the nearest last. */
const FLAMES = [[0.0, -0.8, 18.5, 0.10, 0.56], [-1.05, -0.5, 13.0, 0.26, 0.46], [1.10, -0.45, 14.0, 0.20, 0.46], [0.1, 0.0, 20.5, 0.16, 0.56], [-0.65, 0.25, 15.0, 0.32, 0.44], [0.75, 0.35, 12.0, 0.05, 0.44], [-1.15, 0.6, 8.0, 0.36, 0.40], [1.20, 0.7, 7.2, 0.0, 0.40], [0.05, 0.9, 9.6, 0.3, 0.40]];

let films = null;
/** The film and its movement, fetched once. */
export const loadBlaze = () => (films ??= Promise.all(['blaze.webp', 'blaze_v.png'].map(async (file, i) => {
  const t = await steadyPicture(DIR + file); t.colorSpace = THREE.NoColorSpace;
  if (i) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
})).catch((err) => { films = null; throw err; }));

/** body: 0 a fire at dusk … 1 a fire seen against a bright sky: it covers what is behind it, its smoke is dark
 *  bend: how far the wind leans it (a fire twice as large needs half of it) */
export function createGreatFire({ x, y, z, scale = 1, bend = 1, body = 0, own = (o) => o }) {
  const group = new THREE.Group(); group.name = 'real:blaze'; group.visible = false;
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true; own(blank);
  const U = { uTime: { value: 0 }, uGrow: { value: 0 }, uScale: { value: scale }, uBend: { value: bend }, uBody: { value: body }, uAt: { value: new THREE.Vector3(x, y, z) }, uWind: { value: new THREE.Vector3(0.5, 0, 0.3) }, uPx: { value: 0.002 }, uGain: { value: 1 },
    uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0 }, uSmoke: { value: new THREE.Vector3(1, 1, 1) }, tFilm: { value: blank }, tFlowB: { value: blank }, tPuff: { value: blank } };
  const quad = own(new THREE.PlaneGeometry(1, 1));
  const layer = (name, vert, frag, order, attrs, count) => {
    const g = own(new THREE.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(attrs[k]), 4));
    g.instanceCount = count;
    const m = new THREE.Mesh(g, own(new THREE.ShaderMaterial({ name: `real:${name}`, uniforms: U, vertexShader: vert, fragmentShader: frag, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })));
    m.name = `real:${name}`; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; group.add(m); return m;
  };
  const seeds = (n, from) => Array.from({ length: n * 4 }, (_, i) => hash(i * 1.37 + from));
  const smoke = layer('blaze:smoke', SMOKE_VERT, SMOKE_FRAG, 7, { iS: Array.from({ length: 26 }, (_, i) => [i / 26, hash(i + 0.3), hash(i + 5.1), hash(i + 9.7)]).flat() }, 26);
  const fire = layer('blaze:flames', FLAME_VERT, FLAME_FRAG, 8, { iA: FLAMES.flatMap(([a, b, h]) => [a, b, h, h * WIDE]), iB: FLAMES.flatMap(([, , , s, l], i) => [hash(i + 2.2), s, l, i % 2 ? -1 : 1]) }, FLAMES.length);
  const glow = layer('blaze:glow', GLOW_VERT, GLOW_FRAG, 6, {}, 1);
  const embers = layer('blaze:embers', EMBER_VERT, EMBER_FRAG, 9, { iS: seeds(520, 3) }, 520);
  let on = false, t = 0, ready = false, gone = false;
  Promise.all([awaitPictures(loadBlaze, () => gone), awaitPictures(loadPictures, () => gone)]).then(([[film, flow], list]) => { U.tFilm.value = film; U.tFlowB.value = flow; U.tPuff.value = (list ?? []).find(([k]) => k === 'puff')?.[1] ?? blank; ready = true; })
    .catch((err) => console.warn(`[pilot] great fire: ${err?.message ?? 'a picture is missing'}`));
  let sent = false;
  const self = {
    group, light: 0,
    /** Lit (it catches within some seconds) or out. */
    set(value, atOnce) { on = value; if (atOnce) t = on ? CATCH : 0; else if (!on) t = 0; },
    /** Lit, but it only catches after so many seconds (the spark is still on its way, speech.js). */
    wait(seconds) { if (t <= 0) t = -seconds; },
    setTier() { const full = (feature('effects') ?? 1) > 1; U.uGain.value = feature('grade') ? 0.84 : 0.95;        // the finer chain lets bright things bleed: less is more orange
      smoke.geometry.instanceCount = full ? 26 : 13; embers.geometry.instanceCount = full ? 520 : 240; fire.geometry.instanceCount = full ? FLAMES.length : 7; },
    update(dt, camera) {
      const d = Math.hypot(camera.position.x - x, camera.position.z - z);
      if (ready && !sent && d < 260) { sent = true; for (const k of ['tFilm', 'tFlowB']) G.renderer?.three.initTexture(U[k].value); }        // its pictures are on the chip before anybody lights it
      if (on) { const was = t; t = Math.min(CATCH, t + dt); if (was < 0 && t >= 0) t = CATCH * 0.22; }          // the spark falls into dry brushwood
      const grow = on && t > 0 ? smooth(0, 1, t / CATCH) * 0.35 + 0.65 * (t / CATCH) : 0; self.light = on && t >= 0 ? 0.12 + 0.88 * grow : 0;
      group.visible = on && t >= 0 && ready && d < 420;
      if (!group.visible) return;
      U.uTime.value = (U.uTime.value + dt) % 3600; U.uGrow.value = grow;
      const fog = G.scene?.fog; if (fog) { U.uFogColor.value.copy(fog.color); U.uFogDensity.value = fog.density ?? 0; }
      const h = G.scene?.getObjectByName('hemi') ?? null, k = fog ? 1.1 : 1; U.uSmoke.value.set(fog?.color.r ?? 0.5, fog?.color.g ?? 0.5, fog?.color.b ?? 0.5).multiplyScalar(h ? 1.1 : k);
      const s = Math.sin(U.uTime.value * 0.31), c = Math.cos(U.uTime.value * 0.23); U.uWind.value.set(0.55 + 0.25 * s, 0, 0.35 + 0.25 * c);
      U.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, G.renderer?.three.domElement.height ?? 720);
      glow.visible = grow > 0.02; embers.visible = d < 170; smoke.visible = d < 330;
    },
    dispose() { gone = true; group.removeFromParent(); },
  };
  self.setTier();
  return self;
}
