// Fire, smoke, dust, sparks, ash and marks on the ground for the realistic look. It answers the very calls the game makes for
// its own effects (G.fx.burst, ring, beam, light, trail, flash) while the look is on, and adds what the figures and the place
// call for: steps, breath, swings, crumbling Fahlwichte, embers over the fire, things in the air.
//   const e = createEffects(); e.setActive(true); e.update(camera) once per picture (the clock is that of G.fx.update); e.setTier() after a change of tier
//   e.post = post            optional: its `depth` (distances of the last picture, half size) lets clouds end softly at things
// Pictures: pilot/assets/fx (tools/build_fx.py). Everything alive sits in fixed pools; nothing is allocated per frame.
// Draws: 1 particles (clouds, fire, sparks, bits) · 2 ribbons · 3 marks · 4 air · 5 shade under bodies · 6 mist, 7 hot air (full only)
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { stage } from '../../src/core/stage.js';
import { getNoiseTexture } from '../../src/render/materials.js';
import { chapterInfo, modulesOf } from './chapters.js';
import { feature } from './tier.js';
import { createFoeEffects } from './effectsFoes.js';
import { createHeroEffects } from './effectsHeroes.js';

const DIR = 'pilot/assets/fx/';
const FILES = { puff: 'puff.webp', burst: 'burst.webp', flame: 'flame.webp', flow: 'flame_v.png', bits: 'bits.webp', marks: 'marks.webp' };
/** Brightness of the filmed fire, picture by picture (mean 1): the light around it follows. Written by build_fx.py. */
const BEAT = [0.73, 0.7, 0.8, 0.94, 1.09, 1.26, 1.34, 1.21, 0.93, 0.65, 0.55, 0.64, 0.81, 0.94, 0.93, 0.9, 0.92, 0.97, 1.01, 0.99, 0.98, 1.04, 1.13, 1.21, 1.28, 1.29, 1.28, 1.28, 1.21, 1.1, 1.0, 0.88];
const FLAME_FPS = 15, FLAME_N = 32, FLAME_TALL = 1.43;
const TAU = Math.PI * 2;

const PUFF = 0, BURST = 1, FLAME = 2, BIT = 3, GLOW = 4;
const LEAF_A = 0, LEAF_B = 1, BLADE = 2, CHIP = 3, FLAKE = 4;
const SOFT_MAX = 230, TINY_MAX = 760, FIRE_MAX = 52, INST = 16;
// fields of one particle
const X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, LIFE = 6, MAX = 7, S0 = 8, S1 = 9, ROT = 10, SPIN = 11, GRAV = 12, DRAG = 13, TURB = 14, PH = 15,
  R = 16, A = 19, KIND = 20, STREAK = 21, GROUND = 22, BOUNCE = 23, COOL = 24, FADE = 25, WIND = 26, TILE = 27, PS = 28;

const ASH = [0.30, 0.30, 0.31], COLD = [0.44, 0.49, 0.55], EARTH = [0.29, 0.245, 0.19], DUSTY = [0.52, 0.46, 0.38], SOIL = [0.20, 0.165, 0.11], SOOT = [0.045, 0.042, 0.040], STEAM = [0.62, 0.64, 0.66];
const HOT = [14, 5.8, 1.35], EMBER = [9, 2.6, 0.42], WARM = [4.6, 2.5, 0.95], RUNE = [2.2, 5.2, 9], DROP = [1.5, 1.9, 1.8], STEEL = [7, 7, 7.4], BLUE = [6, 9, 16], FIRE = [1, 0.74, 0.46];

const rnd = (a, b) => a + (b - a) * Math.random();
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ───────────────────────────── shaders ─────────────────────────────

/** Light on a cloud, by the side it comes from; the pictures know how a cloud looks when lit from there. */
const LIT_PARS = /* glsl */`
uniform vec3 uSunDir, uSun, uSky, uGround;
uniform vec4 uLampP[4]; uniform vec3 uLampC[4];`;
const FOG_PARS = /* glsl */`
uniform vec3 uFogColor; uniform float uFogDensity;`;
/** Second output of post.js (movement, light of the sky, light of the sun): a cloud covers these, too; hot things ask for a fresh picture. */
const EXTRA = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;
#define FX_MAIN main
`;                                                         // the name keeps light.js from adding its own second output
const SOFT_PARS = /* glsl */`
uniform highp sampler2D tDepth; uniform vec3 uSoft;
float behind(float z) { return uSoft.z < 0.5 ? 1e3 : texture2D(tDepth, gl_FragCoord.xy * uSoft.xy).r - z; }`;

const PART_VERT = /* glsl */`
attribute vec4 iPos, iVel, iCol, iMisc;
uniform float uTime, uPx, uNear;${LIT_PARS}${FOG_PARS}
varying vec4 vUv, vCol, vK, vM;
varying vec3 vL, vR, vT, vF, vB;
void from(vec3 l, vec3 c, vec2 cs) {                       // l in the camera's space, turned into that of the picture
  c *= 0.5;                                                // a thin cloud gives back about half of what a wall would
  vec2 q = vec2(cs.x * l.x + cs.y * l.y, -cs.y * l.x + cs.x * l.y);
  vL += c * max(-q.x, 0.0); vR += c * max(q.x, 0.0); vT += c * max(q.y, 0.0);
  vF += c * (max(l.z, 0.0) * 0.85 + max(-q.y, 0.0) * 0.45); vB += c * max(-l.z, 0.0);
}
void cell(float i, float rows, vec2 u, out vec2 o) { o = (vec2(mod(i, 8.0), rows - 1.0 - floor(i / 8.0)) + u) / vec2(8.0, rows); }
void main() {
  float kind = iMisc.x, age = iMisc.y, seed = iMisc.z, size = iPos.w;
  vec2 c = position.xy, u = uv * 0.97 + 0.015; vec3 at = iPos.xyz;
  vec2 cs = vec2(cos(iVel.w), sin(iVel.w));
  vec4 mv;
  vL = vR = vT = vF = vB = vec3(0.0);
  if (kind > 1.5 && kind < 2.5) {                          // a standing flame: base at the point, leans with iVel
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    vec3 w = at + right * (c.x * size) + vec3(iVel.x, 1.0, iVel.z) * (uv.y * size * ${FLAME_TALL} * iMisc.y);
    mv = viewMatrix * vec4(w, 1.0);
    mv.z += 0.10 * size;
    at = w;
  } else {
    mv = viewMatrix * vec4(at, 1.0);
    vec3 s = mat3(viewMatrix) * iVel.xyz; float sl = length(s.xy);
    if (kind > 3.5 && sl > 1e-4) {                         // a spark is drawn as long as it flies during the exposure
      vec2 ax = s.xy / sl; float px = -mv.z * uPx, wide = max(size, px);
      mv.xy += vec2(ax.y, -ax.x) * c.x * wide + ax * (c.y * (wide + sl) - sl * 0.5);
      vM.x = min(1.0, size / px);
    } else {
      float px = kind > 3.5 ? -mv.z * uPx * 1.25 : 0.0, wide = max(size, px);
      if (kind > 2.5 && kind < 3.5) c.x *= mix(1.0, cos(iVel.x * 6.0 + seed * 40.0 + age * 9.0), 0.75);
      mv.xy += vec2(cs.x * c.x - cs.y * c.y, cs.y * c.x + cs.x * c.y) * wide;
      vM.x = kind > 3.5 ? min(1.0, size / px) : 1.0;
    }
    at.y += c.y * size;
  }
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z, frame = 0.0, rows = 4.0;
  vUv = vec4(uv, uv); vK = vec4(kind, 0.0, dist, size);
  if (kind < 1.5) {
    rows = kind < 0.5 ? 8.0 : 4.0; frame = kind < 0.5 ? 9.0 + pow(age, 0.72) * 53.999 : 5.0 + pow(age, 0.75) * 25.999;
    if (seed > 0.5) u.x = 1.0 - u.x;
    cell(floor(frame), rows, u, vUv.xy); cell(floor(frame) + 1.0, rows, u, vUv.zw); vK.y = fract(frame);
  } else if (kind < 2.5) {
    frame = mod(uTime * ${FLAME_FPS.toFixed(1)} + seed * 128.0, ${FLAME_N.toFixed(1)});
    if (fract(seed * 7.0) > 0.5) { u.x = 1.0 - u.x; vK.w = -size; }
    cell(floor(frame), 4.0, u, vUv.xy); cell(mod(floor(frame) + 1.0, ${FLAME_N.toFixed(1)}), 4.0, u, vUv.zw); vK.y = fract(frame);
  } else if (kind < 3.5) vUv.xy = (vec2(mod(seed * 8.0 + 0.01, 4.0) - fract(seed * 8.0 + 0.01), seed * 8.0 > 3.5 ? 0.0 : 1.0) + u) * vec2(0.25, 0.5);
  if (kind < 1.5 || (kind > 2.5 && kind < 3.5)) {
    from(normalize(mat3(viewMatrix) * uSunDir), uSun, cs);
    vF += uSky * 0.45 + uGround * 0.25; vT += uSky * 0.55;
    for (int i = 0; i < 4; i++) {
      vec3 d = uLampP[i].xyz - iPos.xyz; float l2 = dot(d, d);
      if (uLampP[i].w <= 0.0) continue;
      float win = clamp(1.0 - l2 / (uLampP[i].w * uLampP[i].w), 0.0, 1.0);
      vec3 l = uLampC[i] * (0.26 * win * win / (l2 + 0.8));
      from(normalize(mat3(viewMatrix) * d), l, cs); vF += l * 0.12;
    }
  }
  float big = size / max(dist, 0.1), fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  vCol = iCol;
  if (kind < 3.5) vCol.a *= smoothstep(0.25, 1.1, dist) * (1.0 - 0.9 * smoothstep(0.55, 1.5, big));
  vCol.a *= smoothstep(uNear - 0.2, uNear, dist);            // close-up: nothing drifts between lens and face
  vM = vec4(vM.x, (at.y - iMisc.w) / (size * 0.22 + 0.01), fog, seed);
}`;

const PART_FRAG = /* glsl */`
uniform sampler2D tPuff, tBurst, tFlame, tFlow, tBits;${FOG_PARS}${SOFT_PARS}${EXTRA}
varying vec4 vUv, vCol, vK, vM;
varying vec3 vL, vR, vT, vF, vB;
void FX_MAIN() {
  float kind = vK.x; vec3 c = vec3(0.0); float a = 0.0, fresh = 0.0;
  vec2 dx = dFdx(vUv.xy), dy = dFdy(vUv.xy);
  float low = clamp(vM.y + 0.35, 0.0, 1.0);
  if (kind < 0.5) {
    vec4 t = mix(textureGrad(tPuff, vUv.xy, dx, dy), textureGrad(tPuff, vUv.zw, dx, dy), vK.y);
    float gap = clamp(behind(vK.z) / (vK.w * 0.32 + 0.02), 0.0, 1.0);
    a = t.a * vCol.a * gap * gap * (3.0 - 2.0 * gap) * low;
    vec3 l = vL * t.r + vR * t.b + vT * t.g + vF * (0.55 + 0.45 * t.g) + vB * (0.22 + 0.85 * (1.0 - t.a));
    c = mix(vCol.rgb * l * 0.3183, uFogColor, vM.z) * a;
  } else if (kind < 1.5) {
    vec4 t = mix(textureGrad(tBurst, vUv.xy, dx, dy), textureGrad(tBurst, vUv.zw, dx, dy), vK.y);
    float gap = clamp(behind(vK.z) / (vK.w * 0.25 + 0.02), 0.0, 1.0);
    a = clamp((t.a - 0.35) / 0.65, 0.0, 1.0) * vCol.a * gap * low;
    vec3 fire = t.rgb * t.rgb * 6.0 * vCol.rgb * gap;
    c = fire * (1.0 - vM.z) + mix((vL + vR + vT + vF) * 0.012, uFogColor, vM.z) * a;
    fresh = smoothstep(0.3, 0.8, fire.r);
  } else if (kind < 2.5) {
    vec2 one = vec2(0.125, 0.25), side = vec2(sign(vK.w), 1.0);
    vec2 v0 = (texture2D(tFlow, vUv.xy).xy - 0.5) * 0.5, v1 = (texture2D(tFlow, vUv.zw).xy - 0.5) * 0.5;
    vec2 lo0 = floor(vUv.xy / one) * one + 0.004, lo1 = floor(vUv.zw / one) * one + 0.004;
    vec3 p = textureGrad(tFlame, clamp(vUv.xy - v0 * one * vK.y, lo0, lo0 + one - 0.008), dx, dy).rgb;
    vec3 q = textureGrad(tFlame, clamp(vUv.zw + v1 * one * (1.0 - vK.y), lo1, lo1 + one - 0.008), dx, dy).rgb;
    vec3 t = mix(p, q, vK.y);
    float gap = clamp(behind(vK.z) / 0.10 + 1.0, 0.0, 1.0);
    c = t * t * 6.0 * vCol.rgb * vCol.a * gap * (1.0 - vM.z);
    fresh = smoothstep(0.3, 0.8, c.r);
  } else if (kind < 3.5) {
    vec4 t = textureGrad(tBits, vUv.xy, dx, dy);
    a = t.a * vCol.a;
    c = mix(pow(t.rgb, vec3(2.2)) * vCol.rgb * (vF + 0.55 * (vL + vR + vT) + 0.5 * vB) * 0.3183, uFogColor, vM.z) * a;
  } else {
    vec2 q = (vUv.xy - 0.5) * 2.0; float r2 = dot(q, q);
    float g = exp(-r2 * 5.0) * smoothstep(1.0, 0.7, r2);
    c = vCol.rgb * (vCol.a * g * vM.x * (1.0 - vM.z));
    fresh = smoothstep(0.02, 0.10, g) * step(0.25, vCol.r * vCol.a * vM.x);
  }
  if (a < 0.002 && c.r + c.b < 0.002) discard;
  gl_FragColor = vec4(c, a);
  fxExtra = vec4(fresh * 8.0, 0.0, 0.0, a);
}`;

const MARK_VERT = /* glsl */`
attribute vec2 aUv; attribute vec4 aLife, aLook;           // born, lives, kind, seed · strength, size, r, g
uniform float uTime;
varying vec2 vU; varying vec4 vLife, vLook; varying float vZ;
void main() { vU = aUv; vLife = aLife; vLook = aLook; vec4 mv = viewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`;
const MARK_FRAG = /* glsl */`
uniform sampler2D tMarks, tNoise; uniform float uTime; uniform vec3 uShine;${FOG_PARS}${EXTRA}
varying vec2 vU; varying vec4 vLife, vLook; varying float vZ;
vec4 tile(vec2 o, vec2 u) { return texture2D(tMarks, (o + clamp(u, 0.01, 0.99)) * 0.5); }
void FX_MAIN() {
  float age = uTime - vLife.x, k = age / vLife.y, kind = vLife.z, fog = 1.0 - exp(-uFogDensity * uFogDensity * vZ * vZ);
  if (k >= 1.0 || k < 0.0) discard;
  float fade = smoothstep(1.0, 0.65, k) * vLook.x; vec3 c = vec3(0.0); float a = 0.0; vec4 t;
  if (kind < 0.5) {                                        // scorched earth
    t = tile(vec2(0.0, 1.0), vU); a = t.a * fade * smoothstep(0.0, 0.25, age); c = pow(t.rgb, vec3(2.2)) * uShine * a;
  } else if (kind < 1.5) {                                 // glowing cracks: the heat runs outward and cools
    t = tile(vec2(1.0, 1.0), vU);
    float since = age - t.g * 0.34, heat = smoothstep(0.0, 0.05, since) * exp(-max(since, 0.0) * (1.25 + 1.2 * (1.0 - t.r)));
    float n = texture2D(tNoise, vU * 2.0 + vec2(uTime * 0.05, vLife.w)).r;
    heat *= 0.65 + 0.7 * n;
    a = t.a * fade * 0.75 * step(0.0, since);
    c = vec3(0.010) * a + (vec3(4.2, 1.0, 0.09) * heat * heat * t.r * (0.5 + t.r) + vec3(0.9, 0.12, 0.01) * t.b * t.b * heat * heat) * vLook.x * vLook.z;
  } else if (kind < 3.5) {                                 // prints: boot left, bare foot right
    vec2 u = vec2(vU.x * 0.5 + (kind > 2.5 ? 0.5 : 0.0), vU.y);
    t = tile(vec2(0.0), u); a = min(t.a * 1.9, 0.92) * fade; c = pow(t.rgb, vec3(2.2)) * uShine * a;
  } else if (kind < 4.5) {                                 // dust thrown over the ground
    t = tile(vec2(1.0, 0.0), vU); a = t.a * fade * smoothstep(0.0, 0.3, age); c = pow(t.rgb, vec3(2.2)) * uShine * a;
  } else if (kind < 5.5) {                                 // a front of heat runs over the ground: blades and crumbs flare up in it, behind it they go out
    vec2 q = (vU * 2.0 - 1.0) * vLook.y; float r = length(q), e = 1.0 - pow(1.0 - k, 2.4), n = texture2D(tNoise, q * 0.21 + vLife.w).r, m = texture2D(tNoise, q * 0.83 - vLife.w).g, f = texture2D(tNoise, q * 2.9).b;
    float d = e * vLook.y * 0.95 - r + (n - 0.5) * 1.3 + (m - 0.5) * 0.35, on = step(0.0, d), wide = 0.10 + 0.05 * vLook.y;
    float burnt = on * exp(-d / wide) * smoothstep(0.42, 0.72, f * 0.75 + m * 0.35), light = exp(-abs(d) / (wide * 1.6)) * 0.055;
    c = (vec3(vLook.z, vLook.w * 0.62, vLook.w * vLook.w * 0.16) * burnt * 2.2 + vec3(vLook.z, vLook.w, vLook.w * 0.5) * light) * pow(1.0 - k, 1.3) * vLook.x * smoothstep(1.0, 0.90, r / vLook.y);
  } else {                                                 // bed of coals
    vec2 q = vU * 2.0 - 1.0; float r = length(q), n = texture2D(tNoise, q * 0.55 + vLife.w).b, m = texture2D(tNoise, q * 0.35 + vec2(uTime * 0.045, -uTime * 0.03)).r, f = texture2D(tNoise, q * 1.7).g;
    float lump = smoothstep(0.16, 0.42, n), edge = smoothstep(1.0, 0.45, r + (f - 0.5) * 0.5), glow = smoothstep(0.30, 0.75, m) * (1.0 - 0.8 * lump) + 0.12 * (1.0 - lump);
    a = edge * 0.9 * vLook.x; c = (vec3(0.022, 0.018, 0.016) * uShine * (0.5 + f) + vec3(4.6, 0.95, 0.09) * glow * glow * vLook.y) * a;
  }
  c = mix(c, uFogColor * a, fog * step(0.001, a));
  gl_FragColor = vec4(c, a);
  fxExtra = vec4(0.0, 0.0, 0.0, a);
}`;

const BAND_VERT = /* glsl */`
attribute vec4 aCol; attribute vec3 aAt;                   // colour and strength · across 0..1, along 0..1, kind
varying vec4 vCol; varying vec3 vAt; varying float vZ;
void main() { vCol = aCol; vAt = aAt; vec4 mv = viewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`;
const BAND_FRAG = /* glsl */`
uniform sampler2D tNoise; uniform float uTime;${FOG_PARS}${EXTRA}
varying vec4 vCol; varying vec3 vAt; varying float vZ;
void FX_MAIN() {
  float clear = exp(-uFogDensity * uFogDensity * vZ * vZ), s = vAt.x; vec3 c; float a = 0.0;
  if (vAt.z < 0.5) {                                       // air torn by a blade: a smear, densest where the tip went
    float n = texture2D(tNoise, vec2(s * 1.7, vAt.y * 0.35)).g;
    float w = smoothstep(0.0, 0.75, s) * smoothstep(1.0, 0.94, s) * (0.35 + 0.65 * s * s) * (0.55 + 0.9 * n);
    a = vCol.a * w * 0.55; c = vCol.rgb * vCol.a * w;
  } else if (vAt.z < 1.5) {                                // fire behind the blade
    float n = texture2D(tNoise, vec2(s * 0.8 + vAt.y * 0.2, vAt.y * 0.9 - uTime * 1.4)).r, m = texture2D(tNoise, vec2(s * 2.3, vAt.y * 2.0 - uTime * 2.1)).g;
    float h = vCol.a * (0.25 + 0.55 * s) * smoothstep(1.0, 0.88, s) * smoothstep(0.0, 0.3, s) + (n * 0.6 + m * 0.4 - 0.56) * (1.9 - vCol.a * 0.6);
    h = clamp(h, 0.0, 1.0) * smoothstep(0.0, 0.3, vCol.a) * smoothstep(1.0, 0.85, s);
    c = vCol.rgb * mix(vec3(0.9, 0.16, 0.02), vec3(1.0, 0.55, 0.18), h) * h * h;
  } else {                                                 // lightning
    float d = abs(s * 2.0 - 1.0), e = smoothstep(0.0, 0.03, vAt.y) * smoothstep(1.0, 0.97, vAt.y);
    c = (vCol.rgb * (exp(-d * d * 7.0) * 0.20 + exp(-d * d * 60.0) * 0.55) + vec3(0.80, 1.05, 1.5) * smoothstep(0.13, 0.02, d) * 4.0) * vCol.a * e * smoothstep(1.0, 0.7, d);
  }
  gl_FragColor = vec4(c * clear, a * clear);
  fxExtra = vec4(vAt.z > 0.5 ? smoothstep(0.2, 0.5, c.r + c.b) * 8.0 : 0.0, 0.0, 0.0, a * clear);
}`;

const AIR_VERT = /* glsl */`
attribute vec4 aSeed; attribute float aKind;               // 0 ash, 1 pollen, 2 leaf, 3 gnat, 4 cinder
uniform float uTime, uFloor, uWind, uAsh, uEmber, uNear; uniform vec3 uMid;${LIT_PARS}${FOG_PARS}
varying vec2 vU; varying vec4 vCol; varying float vHot;
void main() {
  float kind = aKind < 0.5 && fract(aSeed.y * 7.31 + aSeed.w * 3.17) < uEmber ? 4.0 : aKind;            // over the great fire a part of the ash glows and rises
  vec3 box = vec3(22.0, 8.0, 22.0), v = vec3(0.34, -0.42, -0.20), sway = vec3(0.7, 0.35, 0.7); float f = 0.8, ph = aSeed.w * 6.2831853, size = mix(0.036, 0.100, aSeed.x * aSeed.x), t = uTime;
  if (kind > 3.5) { v = vec3(0.30, mix(0.20, 0.75, min(1.0, uEmber * 3.0)), -0.18); size = aKind < 0.5 ? mix(0.008, 0.017, aSeed.x * aSeed.x) : 0.007; f = 1.1; }
  else if (kind > 2.5) { v = vec3(0.0); size = 0.011; box = vec3(26.0, 1.0, 26.0); }
  else if (kind > 1.5) { v = vec3(0.75, -0.95, -0.44); size = mix(0.035, 0.065, aSeed.y); sway = vec3(1.0, 0.3, 1.0); f = 1.3; }
  else if (kind > 0.5) { v = vec3(0.10, -0.015, -0.06); size = mix(0.006, 0.013, aSeed.y); sway = vec3(0.6, 0.4, 0.6); f = 0.35; }
  v.xz *= 0.5 + uWind;
  vec3 s = vec3(sin(t * f * (0.6 + aSeed.x) + ph), sin(t * f * 0.8 * (0.5 + aSeed.y) + ph * 1.7), cos(t * f * (0.6 + aSeed.z) + ph * 2.3)) * sway, p;
  if (kind > 2.5 && kind < 3.5) {                        // gnats dance in small columns that stay where they are
    float g = floor(aSeed.w * 5.0); vec3 home = fract(sin(vec3(g + 1.0, g + 7.0, g + 13.0) * 12.9898) * 43758.5453) * box;
    p = mod(home - uMid + 0.5 * box, box) - 0.5 * box; p.y = uFloor + 1.5 + home.y * 0.7 - uMid.y;
    vec3 q = aSeed.xyz * 6.28; p += vec3(sin(t * 5.1 * (0.7 + aSeed.x) + q.x) + sin(t * 9.7 + q.y), 1.3 * sin(t * 3.7 * (0.6 + aSeed.y) + q.z), cos(t * 4.7 * (0.7 + aSeed.z) + q.y) + sin(t * 8.3 + q.x)) * vec3(0.17, 0.32, 0.17);
  } else p = mod(aSeed.xyz * box + v * t + s - uMid + 0.5 * box, box) - 0.5 * box;
  vec3 e = abs(p) / (0.5 * box), w = p + uMid;
  float edge = (1.0 - smoothstep(0.75, 1.0, max(e.x, e.z))) * (kind > 2.5 && kind < 3.5 ? 1.0 : 1.0 - smoothstep(0.8, 1.0, e.y));
  vec4 mv = viewMatrix * vec4(w, 1.0); float dist = -mv.z, px = dist * 0.0016, wide = min(max(size, px), dist * 0.02);
  float a = ph + t * (aSeed.x - 0.5) * 3.0, cc = cos(a), ss = sin(a); vec2 c = position.xy;
  if (kind < 2.5) c.x *= kind > 1.5 ? cos(t * (1.6 + aSeed.y * 2.0) + ph * 3.0) : mix(1.0, cos(t * 2.0 + ph), 0.6);
  mv.xy += vec2(cc * c.x - ss * c.y, ss * c.x + cc * c.y) * wide;
  gl_Position = projectionMatrix * mv;
  vec3 look = normalize(w - cameraPosition); float into = max(dot(look, uSunDir), 0.0), fog = exp(-uFogDensity * uFogDensity * dist * dist);
  float tile = kind < 0.5 ? 4.0 : kind < 1.5 ? 7.0 : kind < 2.5 ? (aSeed.y > 0.5 ? 1.0 : 0.0) : kind < 3.5 ? 5.0 : 7.0;
  vU = (vec2(mod(tile, 4.0), tile > 3.5 ? 0.0 : 1.0) + uv * 0.97 + 0.015) * vec2(0.25, 0.5);
  vec3 l = (uSky * 0.8 + uGround * 0.2 + uSun * (0.35 + 1.3 * pow(into, 4.0))) * 0.3183;
  float cover = min(1.0, size * size / (px * px));
  vCol = vec4(l, edge * smoothstep(0.8, 2.4, dist) * smoothstep(uNear - 0.2, uNear, dist) * fog); vHot = 0.0;
  if (kind > 3.5) { vHot = 1.0; vCol.rgb = vec3(7.0, 1.7, 0.2) * smoothstep(-0.1, 0.8, sin(t * (0.7 + aSeed.y) + ph * 5.0)) * cover; vCol.a *= max(uAsh, min(1.0, uEmber * 4.0)); }
  else if (kind > 2.5) vCol.a *= 0.75;
  else if (kind > 1.5) vCol.rgb *= 0.75 + 1.4 * pow(into, 3.0);
  else if (kind > 0.5) { vCol.rgb = (uSky * 0.10 + uSun * (0.10 + 2.6 * pow(into, 6.0))) * vec3(1.0, 0.93, 0.8) * (0.7 + 0.8 * cover); vHot = 1.0; vCol.a *= 0.55 * smoothstep(-0.6, 0.6, sin(t * 0.6 + ph * 3.0)); }
  else { vCol.rgb *= vec3(1.25, 1.21, 1.17); vCol.a *= uAsh * mix(0.6, 1.0, cover); }      // grey: brighter and it reads as snow
}`;
const AIR_FRAG = /* glsl */`
uniform sampler2D tBits;${EXTRA}
varying vec2 vU; varying vec4 vCol; varying float vHot;
void FX_MAIN() {
  vec4 t = texture2D(tBits, vU); float a = t.a * vCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vHot > 0.5 ? vec4(vCol.rgb * a, 0.0) : vec4(pow(t.rgb, vec3(2.2)) * vCol.rgb * a, a);
  fxExtra = vec4(vHot > 0.5 && vCol.r * a > 0.6 ? 8.0 : 0.0, 0.0, 0.0, gl_FragColor.a);
}`;

const MIST_VERT = /* glsl */`
attribute vec4 iAt; attribute vec2 iSize;                  // foot of the sheet, seed · width, height
uniform float uTime;${LIT_PARS}${FOG_PARS}
varying vec2 vU; varying vec4 vCol; varying float vZ, vSeed;
void main() {
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])), w = iAt.xyz + right * position.x * iSize.x + vec3(0.0, uv.y * iSize.y, 0.0);
  vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv; vZ = -mv.z; vU = uv; vSeed = iAt.w;
  float into = max(dot(normalize(w - cameraPosition), uSunDir), 0.0);
  vCol = vec4((uSky * 0.75 + uGround * 0.2 + uSun * (0.08 + 0.45 * pow(into, 5.0))) * 0.3183 * 0.8, smoothstep(5.0, 13.0, vZ) * smoothstep(58.0, 38.0, vZ));
}`;
const MIST_FRAG = /* glsl */`
uniform sampler2D tNoise; uniform float uTime;${SOFT_PARS}${EXTRA}
varying vec2 vU; varying vec4 vCol; varying float vZ, vSeed;
void FX_MAIN() {
  vec2 q = vec2(vU.x * 0.9 + vSeed * 7.0, vU.y * 0.30 + vSeed * 3.0);
  float n = texture2D(tNoise, q + vec2(-uTime * 0.016, 0.0)).r * 0.65 + texture2D(tNoise, q * 2.3 + vec2(-uTime * 0.034, uTime * 0.010)).g * 0.35;
  float shape = smoothstep(0.0, 0.22, vU.x) * smoothstep(1.0, 0.78, vU.x) * smoothstep(0.0, 0.18, vU.y) * smoothstep(1.0, 0.25, vU.y);
  float a = shape * smoothstep(0.30, 0.80, n) * 0.34 * vCol.a * clamp(behind(vZ) / 1.6, 0.0, 1.0);
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol.rgb * a, a); fxExtra = vec4(0.0, 0.0, 0.0, a);
}`;

const SHADE_VERT = /* glsl */`
attribute vec4 s0, s1, s2, s3, s4, s5; attribute vec4 iAt; attribute vec3 iUp;      // spheres of a body around its place · place, strength · slope
varying vec3 vP, vN; varying float vDark; varying vec2 vQ;
flat varying vec4 b0, b1, b2, b3, b4, b5;
void main() {
  vec2 q = position.xy * iUp.z; vec3 w = vec3(q.x, 0.022 - (iUp.x * q.x + iUp.y * q.y), q.y);
  vP = w; vN = normalize(vec3(iUp.x, 1.0, iUp.y)); vDark = iAt.w; vQ = position.xy;
  b0 = s0; b1 = s1; b2 = s2; b3 = s3; b4 = s4; b5 = s5;
  gl_Position = projectionMatrix * viewMatrix * vec4(iAt.xyz + w, 1.0);
}`;
const SHADE_FRAG = /* glsl */`${EXTRA}
varying vec3 vP, vN; varying float vDark; varying vec2 vQ;
flat varying vec4 b0, b1, b2, b3, b4, b5;
float open(vec4 b) { vec3 d = b.xyz - vP; float l = dot(d, d) + 1e-4, c = max(dot(vN, d) / sqrt(l), 0.0); return 1.0 - c * min(b.w * b.w / l, 1.0) * 0.92; }
void FX_MAIN() {
  float r = dot(vQ, vQ); if (r > 1.0) discard;
  float a = (1.0 - open(b0) * open(b1) * open(b2) * open(b3) * open(b4) * open(b5)) * vDark * smoothstep(1.0, 0.5, r);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(0.012, 0.010, 0.008) * a, a); fxExtra = vec4(0.0);
}`;

// ───────────────────────────── the system ─────────────────────────────

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color(), _d = new THREE.Vector3(), _tip = new THREE.Vector3(), _hand = new THREE.Vector3();
const groundAt = (x, z, other) => { const y = G.level?.coverAt?.(x, z) ?? G.level?.heightAt?.(x, z); return Number.isFinite(y) ? y : other; };
/** Position given as a vector, {x, y, z} or [x, y, z] (y may be missing). */
function place(p, out) {
  if (Array.isArray(p)) out.set(p[0], p.length > 2 ? p[1] : NaN, p[p.length > 2 ? 2 : 1]); else out.set(p.x, p.y ?? NaN, p.z);
  if (!Number.isFinite(out.y)) out.y = groundAt(out.x, out.z, 0);
  return out;
}

/** One picture as a texture. A connection that breaks or stands still is not the end: it is asked for again, up to five times within about 20 seconds. */
export async function steadyPicture(url) {
  for (let i = 0; ; i++) {
    let watch;
    try { return await Promise.race([new THREE.TextureLoader().loadAsync(url), new Promise((_, no) => { watch = setTimeout(() => no(new Error(`${url} does not arrive`)), 25000); })]); }
    catch (err) { if (i >= 4) throw err instanceof Error ? err : new Error(`${url} is missing`); await new Promise((go) => setTimeout(go, 600 * 2 ** i)); }
    finally { clearTimeout(watch); }
  }
}
let pictures = null;
/** Fetch the pictures; may be called early, they are only loaded once. A failure is not kept: the next call tries again. */
export function loadPictures() {
  return pictures ??= Promise.all(Object.entries(FILES).map(async ([key, file]) => {
    const t = await steadyPicture(DIR + file);
    t.colorSpace = THREE.NoColorSpace; t.anisotropy = key === 'marks' ? 4 : 1;
    if (key === 'flow') { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    return [key, t];
  })).then((list) => { pictures.list = list; return list; }, (err) => { pictures = null; throw err; });
}
/** The same, for those who can wait: goes on trying every quarter of a minute until everything is there or `off()` says that nobody needs it any more. */
export async function awaitPictures(load, off = () => false) {
  for (;;) try { return await load(); } catch (err) {
    console.warn(`[pilot] effects: ${err?.message ?? 'a picture is missing'}, trying again`);
    await new Promise((go) => setTimeout(go, 15000)); if (off()) throw err;
  }
}

/** Fires that the world describes itself instead of the game's sprites (worldObjects.js): {x, y, z, h, r, set, amp(), grow?, low?, smoke?, embers?};
 *  h height of the flames, r how far the game's flames belong to it, set like HEARTH below ([] = only its light). Count `hearths.version` up after a change. */
export const hearths = [];

export function createEffects() {
  const root = new THREE.Group(); root.name = 'real:fx';
  const noise = getNoiseTexture();
  const U = {
    uTime: { value: 0 }, uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() },
    uSky: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uShine: { value: new THREE.Color() }, tNoise: { value: noise },
    uLampP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uLampC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
    tDepth: { value: noise }, uSoft: { value: new THREE.Vector3() },
    tPuff: { value: null }, tBurst: { value: null }, tFlame: { value: null }, tFlow: { value: null }, tBits: { value: null }, tMarks: { value: null },
    uPx: { value: 0.004 }, uNear: { value: 0 }, uFloor: { value: 0 }, uWind: { value: 0.3 }, uAsh: { value: 1 }, uEmber: { value: 0 }, uMid: { value: new THREE.Vector3() },
  };
  const material = (vertexShader, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...o });
  const flatten = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  function mesh(geometry, mat, order, name) { const m = new THREE.Mesh(geometry, mat); m.frustumCulled = false; m.renderOrder = order; m.name = `real:fx:${name}`; m.visible = false; m.matrixAutoUpdate = false; root.add(m); return m; }
  const quad = new THREE.PlaneGeometry(1, 1);

  // ── pictures
  let shown = false;
  const take = (list) => { for (const [key, t] of list) U[`t${key[0].toUpperCase()}${key.slice(1)}`].value = t; return shown = true; };
  const ready = awaitPictures(loadPictures).then(take, () => false);          // the effects begin as soon as the pictures are there
  if (pictures?.list) take(pictures.list);

  // ── particles: clouds and flames are sorted by distance, the small ones come after them
  const soft = new Float32Array(SOFT_MAX * PS), tiny = new Float32Array(TINY_MAX * PS), inst = new Float32Array((SOFT_MAX + FIRE_MAX + TINY_MAX) * INST);
  const order = new Int16Array(SOFT_MAX + FIRE_MAX), far = new Float32Array(SOFT_MAX + FIRE_MAX);
  let nSoft = 0, nTiny = 0, time = 0, active = false, full = false, many = 1;
  const pGeo = new THREE.InstancedBufferGeometry(); pGeo.index = quad.index; pGeo.setAttribute('position', quad.attributes.position); pGeo.setAttribute('uv', quad.attributes.uv);
  const pBuf = new THREE.InstancedInterleavedBuffer(inst, INST, 1).setUsage(THREE.DynamicDrawUsage);
  ['iPos', 'iVel', 'iCol', 'iMisc'].forEach((n, i) => pGeo.setAttribute(n, new THREE.InterleavedBufferAttribute(pBuf, 4, i * 4)));
  pGeo.instanceCount = 0;
  const pMesh = mesh(pGeo, material(PART_VERT, PART_FRAG), 10, 'particles');

  /** A new particle; the rest of its fields is set by the caller. */
  function born(pool, x, y, z, vx, vy, vz, life, s0, s1, c, bright, alpha) {
    const big = pool === soft;
    if (big ? nSoft >= SOFT_MAX : nTiny >= TINY_MAX) return -1;
    const o = (big ? nSoft++ : nTiny++) * PS;
    pool[o] = x; pool[o + 1] = y; pool[o + 2] = z; pool[o + VX] = vx; pool[o + VY] = vy; pool[o + VZ] = vz; pool[o + LIFE] = pool[o + MAX] = life;
    pool[o + S0] = s0; pool[o + S1] = s1; pool[o + ROT] = Math.random() * TAU; pool[o + SPIN] = 0; pool[o + GRAV] = 0; pool[o + DRAG] = 1; pool[o + TURB] = 0; pool[o + PH] = Math.random();
    pool[o + R] = c[0] * bright; pool[o + R + 1] = c[1] * bright; pool[o + R + 2] = c[2] * bright; pool[o + A] = alpha;
    pool[o + KIND] = big ? PUFF : GLOW; pool[o + STREAK] = 0; pool[o + GROUND] = groundAt(x, z, -1e3); pool[o + BOUNCE] = 0; pool[o + COOL] = 0; pool[o + FADE] = 0.06; pool[o + WIND] = 0; pool[o + TILE] = 0;
    return o;
  }
  /** Cloud of dust, ash, smoke. */
  function puff(x, y, z, vx, vy, vz, life, s0, s1, c, alpha, { drag = 2.2, rise = 0, wind = 0.25, fade = 0.08, turb = 0.3 } = {}) {
    const o = born(soft, x, y, z, vx, vy, vz, life, s0, s1, c, rnd(0.85, 1.15), alpha);
    if (o < 0) return;
    soft[o + DRAG] = drag; soft[o + GRAV] = -rise; soft[o + WIND] = wind; soft[o + FADE] = fade; soft[o + TURB] = turb; soft[o + SPIN] = rnd(-0.25, 0.25); soft[o + ROT] = rnd(-0.5, 0.5);
  }
  /** A ball of fire that turns to soot. */
  function blaze(x, y, z, vx, vy, vz, life, s0, s1, bright = 1, soot = 0.8) {
    const o = born(soft, x, y, z, vx, vy, vz, life, s0, s1, FIRE, bright * 0.5, soot);
    if (o < 0) return;
    soft[o + KIND] = BURST; soft[o + FADE] = 0.02; soft[o + DRAG] = 2; soft[o + GRAV] = -1.6; soft[o + ROT] = rnd(-0.9, 0.9); soft[o + SPIN] = rnd(-0.5, 0.5); soft[o + WIND] = 0.2;
  }
  /** Glowing point: spark (long and falling) or ember (drifting). */
  function spark(x, y, z, vx, vy, vz, life, size, c, bright, falls) {
    const o = born(tiny, x, y, z, vx, vy, vz, life, size, size * 0.6, c, bright, 1);
    if (o < 0) return o;
    tiny[o + COOL] = 1; tiny[o + FADE] = 0.001;
    if (falls) { tiny[o + GRAV] = 9.8; tiny[o + DRAG] = 0.9; tiny[o + BOUNCE] = 0.42; tiny[o + STREAK] = 1 / 45; }
    else { tiny[o + GRAV] = -0.7; tiny[o + DRAG] = 1.1; tiny[o + TURB] = 5; tiny[o + STREAK] = 1 / 60; tiny[o + WIND] = 0.7; }
    return o;
  }
  /** Something solid and small: leaf, blade of grass, chip, flake of ash. */
  function bit(tile, x, y, z, vx, vy, vz, life, size, bright, { fall = 6, drag = 1.2, turb = 1, wind = 0.2, bounce = 0.12 } = {}) {
    const o = born(tiny, x, y, z, vx, vy, vz, life, size, size, [1, 1, 1], bright, 1);
    if (o < 0) return;
    tiny[o + KIND] = BIT; tiny[o + TILE] = tile; tiny[o + GRAV] = fall; tiny[o + DRAG] = drag; tiny[o + TURB] = turb; tiny[o + SPIN] = rnd(-7, 7); tiny[o + WIND] = wind; tiny[o + BOUNCE] = bounce;
  }
  /** Warm mote that rises and breathes. */
  function mote(x, y, z, vx, vy, vz, life, size, c, bright) {
    const o = born(tiny, x, y, z, vx, vy, vz, life, size, size, c, bright, 1);
    if (o < 0) return;
    tiny[o + GRAV] = -0.12; tiny[o + DRAG] = 0.9; tiny[o + TURB] = 1.6; tiny[o + FADE] = 0.25; tiny[o + WIND] = 0.15;
  }

  /** A light that stands for this one picture (what carries it moves on). */
  function gleam(x, y, z, size, c, bright, dt) {
    const o = born(tiny, x, y, z, 0, 0, 0, dt * 0.6 + 1e-4, size, size, c, bright, 1); if (o >= 0) { tiny[o + MAX] = tiny[o + LIFE] * 1.4; tiny[o + FADE] = 0.001; }
  }

  // tongues of fire that burn for a moment where a blow or an ability left them
  const LICKS = 64, licks = Array.from({ length: LICKS }, () => ({ x: 0, y: 0, z: 0, size: 1, t: 1, life: 0, seed: 0 }));
  function lick(x, z, y, size, life, wait = 0) {
    let l = licks[0]; for (const c of licks) if (c.life - c.t < l.life - l.t) l = c;
    l.x = x; l.y = groundAt(x, z, y) - 0.04; l.z = z; l.size = size; l.t = -wait; l.life = life; l.seed = Math.random();
  }
  function burnLicks(dt) {
    for (const l of licks) {
      if (l.t >= l.life) continue;
      l.t += dt; const k = l.t / l.life; if (k <= 0 || k >= 1 || nFlames >= FIRE_MAX) continue;
      const m = flames[nFlames++], grow = smooth(0, 0.18, k), left = 1 - smooth(0.35, 1, k);
      m.x = l.x; m.y = l.y; m.z = l.z; m.size = l.size * (0.55 + 0.45 * grow) * (0.6 + 0.4 * left); m.tall = 0.35 + 0.65 * grow * (0.35 + 0.65 * left); m.lx = wind.x * 0.2; m.lz = wind.z * 0.2; m.bright = 0.5; m.amp = smooth(0, 0.08, k) * smooth(1, 0.6, k); m.seed = l.seed;
    }
  }

  const wind = new THREE.Vector3();
  function move(pool, n, dt) {
    for (let i = 0; i < n;) {
      const o = i * PS, life = pool[o + LIFE] - dt;
      if (life <= 0) { n--; if (i !== n) pool.copyWithin(o, n * PS, n * PS + PS); continue; }
      pool[o + LIFE] = life;
      const drag = Math.exp(-pool[o + DRAG] * dt), k = pool[o + WIND] * (1 - drag), turb = pool[o + TURB] * dt, ph = pool[o + PH] * 40;
      let vx = pool[o + VX] * drag + wind.x * k, vy = (pool[o + VY] - pool[o + GRAV] * dt) * drag, vz = pool[o + VZ] * drag + wind.z * k;
      if (turb > 0) {                                      // swirls that depend on the place, so neighbours move alike
        const x = pool[o] * 2.3, y = pool[o + 1] * 2.1, z = pool[o + 2] * 2.3;
        vx += (Math.sin(y + time * 1.9 + z) + 0.7 * Math.sin(y * 2.3 - time * 3.1 + ph)) * turb;
        vz += (Math.cos(y * 1.1 - time * 1.6 + x) + 0.7 * Math.cos(y * 2.1 + time * 2.7 + ph)) * turb;
        vy += Math.sin(x + z + time * 2.2 + ph) * 0.45 * turb;
      }
      const x = (pool[o] += vx * dt), z = (pool[o + 2] += vz * dt); let y = pool[o + 1] + vy * dt;
      if (vy < 0 && y < pool[o + GROUND] + 0.012 && pool[o + KIND] > 2.5) {
        const g = groundAt(x, z, pool[o + GROUND]); pool[o + GROUND] = g;
        if (y < g + 0.012) {
          y = g + 0.012; vy = -vy * pool[o + BOUNCE] * rnd(0.6, 1.2); vx = (vx + rnd(-0.3, 0.3)) * 0.62; vz = (vz + rnd(-0.3, 0.3)) * 0.62;
          if (vy < 0.35) { vx *= 0.3; vz *= 0.3; pool[o + SPIN] *= 0.3; pool[o + TURB] = 0; }
        }
      }
      pool[o + 1] = y; pool[o + VX] = vx; pool[o + VY] = vy; pool[o + VZ] = vz; pool[o + ROT] += pool[o + SPIN] * dt;
      i++;
    }
    return n;
  }
  function write(pool, o, b) {
    const t = 1 - pool[o + LIFE] / pool[o + MAX], kind = pool[o + KIND], s = pool[o + STREAK], left = 1 - t;
    inst[b] = pool[o]; inst[b + 1] = pool[o + 1]; inst[b + 2] = pool[o + 2];
    inst[b + 3] = pool[o + S0] + (pool[o + S1] - pool[o + S0]) * (1 - left * left);
    inst[b + 4] = pool[o + VX] * s; inst[b + 5] = pool[o + VY] * s; inst[b + 6] = pool[o + VZ] * s; inst[b + 7] = pool[o + ROT];
    let r = pool[o + R], g = pool[o + R + 1], bl = pool[o + R + 2], a = pool[o + A] * Math.min(1, t / pool[o + FADE]);
    if (pool[o + COOL] > 0) { const h = Math.pow(left, 1.3); r *= h; g *= h * (0.35 + 0.65 * left); bl *= h * left * left; } else a *= kind === BURST ? smooth(0, 0.25, left) : kind === BIT ? smooth(0, 0.2, left) : smooth(0, 0.6, left);
    inst[b + 8] = r; inst[b + 9] = g; inst[b + 10] = bl; inst[b + 11] = a;
    inst[b + 12] = kind; inst[b + 13] = t; inst[b + 14] = kind === BIT ? pool[o + TILE] / 8 + 0.01 : pool[o + PH]; inst[b + 15] = pool[o + GROUND];
    if (kind === BIT) inst[b + 4] = pool[o + ROT] * 0.13;
  }
  /** Sort by distance, the farthest first (what is more negative along the view). */
  function put(e, id, n, x, y, z) {
    const d = e[2] * x + e[6] * y + e[10] * z; let j = n;
    while (j > 0 && far[j - 1] > d) { far[j] = far[j - 1]; order[j] = order[j - 1]; j--; }
    far[j] = d; order[j] = id;
  }
  /** Fill rate of a phone: a cloud covers a third of the picture at most, and when many stand over each other all of them shrink until about two pictures are left. */
  const MOST = 0.33, FILL = 2.0; let crowd = 1;
  function draw(camera) {
    const e = camera.matrixWorldInverse.elements, zoom = camera.projectionMatrix.elements, area = zoom[0] * zoom[5] / 4; let fill = 0;
    let n = 0;
    for (let i = 0; i < nSoft; i++) { const o = i * PS; put(e, i, n++, soft[o], soft[o + 1], soft[o + 2]); }
    for (let i = 0; i < nFlames; i++) { const f = flames[i]; put(e, 1000 + i, n++, f.x, f.y + 0.4, f.z); }
    let b = 0, skip = 0;
    for (let i = 0; i < n; i++, b += INST) {
      const id = order[i];
      if (id < 1000) {
        write(soft, id * PS, b); const s = inst[b + 3], z = -far[i] - e[14], d = Math.max(z, 0.3);
        if (s > d * 1.45 || inst[b + 11] < 0.004 || z < -0.4) { b -= INST; skip++; continue; }      // so near that it is as good as clear, or behind the camera: costs only
        const o = id * PS, x = Math.abs(e[0] * soft[o] + e[4] * soft[o + 1] + e[8] * soft[o + 2] + e[12]), y = Math.abs(e[1] * soft[o] + e[5] * soft[o + 1] + e[9] * soft[o + 2] + e[13]);
        if ((x - s * 0.71) * zoom[0] > d || (y - s * 0.71) * zoom[5] > d) { b -= INST; skip++; continue; }     // beside the picture
        const cover = s * s / (d * d) * area, fit = crowd * Math.min(1, Math.sqrt(MOST / cover)); inst[b + 3] = s * fit;
        fill += cover * fit * fit; continue;
      }
      const f = flames[id - 1000], near = Math.max(-far[i] - e[14], 0.5), side = Math.abs(e[0] * f.x + e[4] * f.y + e[8] * f.z + e[12]);
      if ((side - f.size) * zoom[0] > near || -far[i] - e[14] < 0) { b -= INST; skip++; continue; }
      fill += Math.min(MOST, f.size * f.size * 1.43 * f.tall / (near * near) * area);
      inst[b] = f.x; inst[b + 1] = f.y; inst[b + 2] = f.z; inst[b + 3] = f.size; inst[b + 4] = f.lx; inst[b + 5] = 0; inst[b + 6] = f.lz; inst[b + 7] = 0;
      inst[b + 8] = f.bright; inst[b + 9] = f.bright * 0.84; inst[b + 10] = f.bright * 0.66; inst[b + 11] = f.amp; inst[b + 12] = FLAME; inst[b + 13] = f.tall; inst[b + 14] = f.seed; inst[b + 15] = f.y;
    }
    for (let i = 0; i < nTiny; i++, b += INST) write(tiny, i * PS, b);
    effects.stats.fill = fill; crowd += (clamp(crowd * Math.sqrt(FILL / Math.max(fill, 0.01)), 0.55, 1) - crowd) * 0.5; pGeo.instanceCount = n - skip + nTiny; pMesh.visible = pGeo.instanceCount > 0;
    if (b) { pBuf.clearUpdateRanges(); pBuf.addUpdateRange(0, b); pBuf.needsUpdate = true; }
  }

  // ── marks on the ground: one mesh with places of three sizes, laid over the ground once and then left to the shader
  const SIZES = [[1, 41], [9, 15], [64, 3]], slots = [];                    // number, vertices per side
  let verts = 0; for (const [n, s] of SIZES) verts += n * s * s;
  const mPos = new Float32Array(verts * 3), mUv = new Float32Array(verts * 2), mLife = new Float32Array(verts * 4).fill(-1e4), mLook = new Float32Array(verts * 4), mIndex = [];
  { let v = 0; for (const [n, s] of SIZES) for (let i = 0; i < n; i++) { slots.push({ v, s, until: -1, coals: false }); for (let y = 0; y < s - 1; y++) for (let x = 0; x < s - 1; x++) { const a = v + y * s + x; mIndex.push(a, a + s, a + 1, a + 1, a + s, a + s + 1); } v += s * s; } }
  const mGeo = new THREE.BufferGeometry(); mGeo.setIndex(mIndex);
  const mAttr = [['position', mPos, 3], ['aUv', mUv, 2], ['aLife', mLife, 4], ['aLook', mLook, 4]].map(([n, a, k]) => { const t = new THREE.BufferAttribute(a, k); mGeo.setAttribute(n, t); return t; });
  const mMesh = mesh(mGeo, material(MARK_VERT, MARK_FRAG, flatten), -4, 'marks');
  const SCORCH = 0, CRACKS = 1, BOOT = 2, BARE = 3, DUSTED = 4, WAVE = 5, COALS = 6;
  /** Lay a mark of half size hx × hz over the ground, its long side along yaw. */
  function mark(kind, x, z, hx, hz, yaw, life, strength, { mirror = false, r = 1, g = 0.5, size = hx } = {}) {
    const wide = hx > 6 ? 0 : hx > 0.4 ? 1 : 2;
    let best = null;
    for (const s of slots) if (s.s === SIZES[wide][1] && !s.coals && (!best || s.until < best.until)) best = s;
    if (!best) return null;
    const { v, s } = best, si = Math.sin(yaw), co = Math.cos(yaw), seed = Math.random(), lift = wide === 2 ? 0.03 : 0.035;
    for (let j = 0, i = v; j < s; j++) for (let k = 0; k < s; k++, i++) {
      const a = k / (s - 1), b = j / (s - 1), lx = (a * 2 - 1) * hx, lz = (b * 2 - 1) * hz, wx = x + co * lx + si * lz, wz = z - si * lx + co * lz;
      mPos[i * 3] = wx; mPos[i * 3 + 1] = groundAt(wx, wz, 0) + lift; mPos[i * 3 + 2] = wz;
      mUv[i * 2] = mirror ? 1 - a : a; mUv[i * 2 + 1] = b;
      mLife[i * 4] = time; mLife[i * 4 + 1] = life; mLife[i * 4 + 2] = kind; mLife[i * 4 + 3] = seed;
      mLook[i * 4] = strength; mLook[i * 4 + 1] = size; mLook[i * 4 + 2] = r; mLook[i * 4 + 3] = g;
    }
    for (const t of mAttr) { t.addUpdateRange(v * t.itemSize, s * s * t.itemSize); t.needsUpdate = true; }
    best.until = time + life; best.coals = kind === COALS;
    return best;
  }
  mGeo.attributes.position.onUpload(() => { for (const t of mAttr) t.clearUpdateRanges(); });

  // ── ribbons: torn air, burning blade, lightning
  const BANDS = 20, ROWS = 26, bPos = new Float32Array(BANDS * ROWS * 6), bCol = new Float32Array(BANDS * ROWS * 8), bAt = new Float32Array(BANDS * ROWS * 6), bIndex = [];
  for (let n = 0; n < BANDS; n++) for (let i = 0; i < ROWS - 1; i++) { const a = (n * ROWS + i) * 2; bIndex.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const bGeo = new THREE.BufferGeometry(); bGeo.setIndex(bIndex);
  const bAttr = [['position', bPos, 3], ['aCol', bCol, 4], ['aAt', bAt, 3]].map(([n, a, k]) => { const t = new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage); bGeo.setAttribute(n, t); return t; });
  const bMesh = mesh(bGeo, material(BAND_VERT, BAND_FRAG), 11, 'ribbons');
  let used = 0;
  function row(i, ax, ay, az, bx, by, bz, r, g, b, a, along, kind) {
    const v = (used * ROWS + i) * 2, p = v * 3, c = v * 4;
    bPos[p] = ax; bPos[p + 1] = ay; bPos[p + 2] = az; bPos[p + 3] = bx; bPos[p + 4] = by; bPos[p + 5] = bz;
    bCol[c] = bCol[c + 4] = r; bCol[c + 1] = bCol[c + 5] = g; bCol[c + 2] = bCol[c + 6] = b; bCol[c + 3] = bCol[c + 7] = a;
    bAt[p] = 0; bAt[p + 1] = bAt[p + 4] = along; bAt[p + 2] = bAt[p + 5] = kind; bAt[p + 3] = 1;
  }

  // blades: the way of every weapon near the camera, a few samples long
  const SAMPLES = 10, STEP = 8, blades = Array.from({ length: 5 }, () => ({ who: null, n: 0, s: new Float32Array(SAMPLES * STEP), tip: new THREE.Vector3(), hand: new THREE.Vector3(), at: new THREE.Vector3(), fire: 0, drop: 0, seen: 0, new: true }));
  const LINGER = 0.11, LINGER_FIRE = 0.24;
  function bladeOf(actor) {
    let free = null;
    for (const b of blades) { if (b.who === actor) return b; if (!b.who) free ??= b; }
    if (free) { free.who = actor; free.n = 0; free.new = true; free.fire = 0; }
    return free;
  }
  function followBlades(dt, camera) {
    for (const b of blades) b.seen = 0;
    const hero = G.player;
    for (const a of G.actors ?? []) {
      const s = a.sockets; if (!a.alive || !a.group?.visible || !s?.weaponTip || !s.handR || (a !== hero && a.pos.distanceToSquared(camera.position) > 120)) continue;
      const b = bladeOf(a); if (!b) continue;
      b.seen = 1; s.weaponTip.updateWorldMatrix(true, false); s.handR.updateWorldMatrix(true, false);
      _tip.setFromMatrixPosition(s.weaponTip.matrixWorld); _hand.setFromMatrixPosition(s.handR.matrixWorld);
      const burning = a === hero && flameBlade && (a.flame?.t ?? 0) > 0;
      b.fire = burning ? 1 : 0;
      if (b.new || b.at.distanceToSquared(a.pos) > 4) { b.new = false; b.n = 0; b.tip.copy(_tip); b.hand.copy(_hand); b.at.copy(a.pos); }
      const speed = dt > 1e-4 ? _v.copy(_tip).sub(b.tip).sub(_w.copy(a.pos).sub(b.at)).length() / dt : 0;
      for (let i = 0; i < b.n; i++) b.s[i * STEP + 6] += dt;
      while (b.n && b.s[(b.n - 1) * STEP + 6] > (b.fire ? LINGER_FIRE : LINGER)) b.n--;
      if (dt > 1e-4) {
        if (b.n === SAMPLES) b.n--;
        b.s.copyWithin(STEP, 0, b.n * STEP); b.n++;
        const s0 = b.fire ? 0.22 : 0.60, p = b.s;          // from the middle of the blade to its tip
        p[0] = _hand.x + (_tip.x - _hand.x) * s0; p[1] = _hand.y + (_tip.y - _hand.y) * s0; p[2] = _hand.z + (_tip.z - _hand.z) * s0;
        p[3] = _tip.x; p[4] = _tip.y; p[5] = _tip.z; p[6] = 0; p[7] = speed;
        if (burning) burnBlade(b, dt, speed);
      }
      if (burning) coatBlade(b, dt);
      b.tip.copy(_tip); b.hand.copy(_hand); b.at.copy(a.pos);
      drawBlade(b);
    }
    for (const b of blades) if (!b.seen) b.who = null;
  }
  function burnBlade(b, dt, speed) {
    b.drop += dt * (16 + speed * 5) * many;
    while (b.drop >= 1) {
      b.drop--;
      const k = Math.random(), u = rnd(0.2, 1), ax = b.hand.x + (_hand.x - b.hand.x) * k, ay = b.hand.y + (_hand.y - b.hand.y) * k, az = b.hand.z + (_hand.z - b.hand.z) * k;
      const x = ax + (b.tip.x + (_tip.x - b.tip.x) * k - ax) * u, y = ay + (b.tip.y + (_tip.y - b.tip.y) * k - ay) * u, z = az + (b.tip.z + (_tip.z - b.tip.z) * k - az) * u, m = 0.10 / Math.max(dt, 0.008);
      const vx = (_tip.x - b.tip.x) * m, vy = (_tip.y - b.tip.y) * m, vz = (_tip.z - b.tip.z) * m;
      if (Math.random() < 0.45) blaze(x, y, z, vx + rnd(-0.1, 0.1), vy + rnd(0.2, 0.6), vz + rnd(-0.1, 0.1), rnd(0.25, 0.5), 0.22, rnd(0.5, 0.8), 0.40, 0.12);
      else spark(x, y, z, vx + rnd(-0.4, 0.4), vy + rnd(0, 0.8), vz + rnd(-0.4, 0.4), rnd(0.5, 1.3), 0.011, EMBER, 1.1, false);
    }
  }
  /** Low flames along the blade; they stream away from where it goes. */
  function coatBlade(b, dt) {
    const m = 0.045 / Math.max(dt, 0.008), lx = clamp((b.tip.x - _tip.x) * m, -1.4, 1.4) + wind.x * 0.1, lz = clamp((b.tip.z - _tip.z) * m, -1.4, 1.4) + wind.z * 0.1;
    for (let i = 0; i < 9 && nFlames < FIRE_MAX; i++) {     // they overlap, no two alike, and wander slowly along the steel
      const f = flames[nFlames++], own = (i * 0.618034) % 1, u = clamp(0.17 + i * 0.10 + 0.05 * Math.sin(time * 1.7 + i * 2.6), 0.14, 1.0);
      f.x = _hand.x + (_tip.x - _hand.x) * u; f.y = _hand.y + (_tip.y - _hand.y) * u - 0.05; f.z = _hand.z + (_tip.z - _hand.z) * u;
      f.size = (0.19 + 0.21 * own - i * 0.008) * (0.85 + 0.22 * Math.sin(time * (5 + 4 * own) + i * 1.9)); f.tall = 0.55 + 0.45 * ((own * 3) % 1); f.lx = lx * u; f.lz = lz * u; f.bright = 0.42; f.amp = 0.9; f.seed = (i * 0.37) % 1;
    }
    for (let i = 0; i < 22; i++) { const u = 0.15 + i * 0.040; gleam(_hand.x + (_tip.x - _hand.x) * u, _hand.y + (_tip.y - _hand.y) * u, _hand.z + (_tip.z - _hand.z) * u, 0.046 + 0.010 * Math.sin(time * 3 + i * 1.1), EMBER, 0.26 + 0.10 * Math.sin(time * 4.3 + i * 1.3), dt * 2); }      // the steel itself glows from end to end
  }
  function drawBlade(b) {
    if (b.n < 2 || used >= BANDS) return;
    let most = 0; const p = b.s, fire = b.fire > 0, last = b.n - 1, keep = fire ? LINGER_FIRE : LINGER;
    for (let i = 0; i < b.n; i++) most = Math.max(most, p[i * STEP + 7]);
    if (!fire && most < 5) return;
    const l = U.uSky.value, s = U.uSun.value, r = (l.r + s.r * 0.6) * 0.30, g = (l.g + s.g * 0.6) * 0.30, bl = (l.b + s.b * 0.6) * 0.31;
    for (let i = 0; i < ROWS; i++) {
      const u = i / (ROWS - 1) * last, i1 = Math.min(Math.floor(u), last), f = u - i1, a = Math.max(i1 - 1, 0) * STEP, c = i1 * STEP, d = Math.min(i1 + 1, last) * STEP, e = Math.min(i1 + 2, last) * STEP;
      const f2 = f * f, f3 = f2 * f, w0 = 0.5 * (2 * f2 - f3 - f), w1 = 0.5 * (3 * f3 - 5 * f2 + 2), w2 = 0.5 * (4 * f2 - 3 * f3 + f), w3 = 0.5 * (f3 - f2), at = (k) => p[a + k] * w0 + p[c + k] * w1 + p[d + k] * w2 + p[e + k] * w3;
      const age = p[c + 6] + (p[d + 6] - p[c + 6]) * f, v = p[c + 7] + (p[d + 7] - p[c + 7]) * f, left = clamp(1 - age / keep, 0, 1);
      if (fire) row(i, at(0), at(1), at(2), at(3), at(4), at(5), 2.1, 2.1, 2.1, left * smooth(1.5, 10, v), i / (ROWS - 1), 1);
      else row(i, at(0), at(1), at(2), at(3), at(4), at(5), r, g, bl, left * smooth(5, 20, v) * smooth(0, 0.12, i / (ROWS - 1) + 0.04) * 0.40, i / (ROWS - 1), 0);
    }
    used++;
  }

  // lightning: a crooked path that jumps to a new one a few times while it lasts
  const bolts = Array.from({ length: 14 }, () => ({ t: 1, dur: 0, a: new THREE.Vector3(), b: new THREE.Vector3(), width: 0.1, r: 1, g: 1, bl: 1, off: new Float32Array(ROWS * 2), next: 0, jag: 0.5, flick: 1 }));
  function crook(b) {
    const o = b.off, n = ROWS - 1; o.fill(0);
    for (let k = 0; k < 2; k++) { o[k] = o[n * 2 + k] = 0; }
    const bend = (lo, hi, amp) => { if (hi - lo < 2) return; const m = (lo + hi) >> 1; for (let k = 0; k < 2; k++) o[m * 2 + k] = (o[lo * 2 + k] + o[hi * 2 + k]) / 2 + rnd(-amp, amp); bend(lo, m, amp * 0.56); bend(m, hi, amp * 0.56); };
    bend(0, n, b.jag);
  }
  function drawBolts(dt, camera) {
    for (const b of bolts) {
      if (b.t >= b.dur) continue;
      b.t += dt; b.next -= dt;
      if (b.next <= 0) { crook(b); b.next = 0.045; b.flick = rnd(0.55, 1); }
      const k = clamp(1 - b.t / b.dur, 0, 1); if (!k || used >= BANDS) continue;
      _d.copy(b.b).sub(b.a); const len = _d.length() || 1; _d.divideScalar(len);
      _n.set(_d.z, 0, -_d.x); if (_n.lengthSq() < 0.01) _n.set(1, 0, 0); _n.normalize(); _w.crossVectors(_d, _n);
      for (let i = 0; i < ROWS; i++) {
        const u = i / (ROWS - 1), x = b.a.x + _d.x * len * u + _n.x * b.off[i * 2] + _w.x * b.off[i * 2 + 1], y = b.a.y + _d.y * len * u + _n.y * b.off[i * 2] + _w.y * b.off[i * 2 + 1], z = b.a.z + _d.z * len * u + _n.z * b.off[i * 2] + _w.z * b.off[i * 2 + 1];
        const cx = camera.position.x - x, cy = camera.position.y - y, cz = camera.position.z - z; let sx = _d.y * cz - _d.z * cy, sy = _d.z * cx - _d.x * cz, sz = _d.x * cy - _d.y * cx;
        const l = Math.hypot(sx, sy, sz) || 1, w = Math.min(Math.max(b.width, Math.hypot(cx, cy, cz) * 0.030), len * 0.12) * (0.6 + 0.4 * k) * (0.7 + 0.6 * Math.abs(Math.sin(i * 1.7 + b.a.x))) * 1.7 / l; sx *= w; sy *= w; sz *= w;
        row(i, x - sx, y - sy, z - sz, x + sx, y + sy, z + sz, b.r, b.g, b.bl, k * (2 - k) * b.flick, u, 2);
      }
      used++;
    }
  }
  function bolt(from, to, dur, width, jag, color) {
    let b = bolts[0]; for (const c of bolts) if (c.t / (c.dur || 1) > b.t / (b.dur || 1)) b = c;
    place(from, b.a); place(to, b.b); b.t = 0; b.dur = dur * 1.3; b.width = width; b.jag = jag * Math.min(0.45, b.a.distanceTo(b.b) * 0.08); b.next = 0;
    _c.set(color); b.r = _c.r * 3; b.g = _c.g * 3; b.bl = _c.b * 3.4;
    if (foes.dark) { b.r *= 0.32; b.g *= 0.42; b.bl *= 0.72; }                              // at night it would burn a white hole: bluer, and the eye does the rest
  }

  // ── air: everything small that drifts around the camera, moved by the graphics chip alone
  const AIR = 1200, aGeo = new THREE.InstancedBufferGeometry(); aGeo.index = quad.index; aGeo.setAttribute('position', quad.attributes.position); aGeo.setAttribute('uv', quad.attributes.uv);
  { const s = new Float32Array(AIR * 4), k = new Float32Array(AIR); for (let i = 0; i < AIR * 4; i++) s[i] = Math.random();
    for (let i = 0; i < AIR; i++) { const m = i % 62; k[i] = m < 45 ? 0 : m < 56 ? 1 : m < 58 ? 2 : m < 61 ? 3 : 4; }      // mostly ash: it falls all through the chapter
    aGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); aGeo.setAttribute('aKind', new THREE.InstancedBufferAttribute(k, 1)); }
  const aMesh = mesh(aGeo, material(AIR_VERT, AIR_FRAG), 9, 'air');

  // ── mist: a few wide sheets low over the meadow
  const MIST = 12, fGeo = new THREE.InstancedBufferGeometry(), fAt = new Float32Array(MIST * 4), fSize = new Float32Array(MIST * 2), sheets = Array.from({ length: MIST }, () => ({ x: Math.random(), z: Math.random(), k: rnd(0.6, 1.3) }));
  fGeo.index = quad.index; fGeo.setAttribute('position', quad.attributes.position); fGeo.setAttribute('uv', quad.attributes.uv);
  const fAtA = new THREE.InstancedBufferAttribute(fAt, 4).setUsage(THREE.DynamicDrawUsage); fGeo.setAttribute('iAt', fAtA);
  for (let i = 0; i < MIST; i++) { fSize[i * 2] = rnd(15, 26); fSize[i * 2 + 1] = rnd(1.5, 2.9); fAt[i * 4 + 3] = Math.random(); }
  fGeo.setAttribute('iSize', new THREE.InstancedBufferAttribute(fSize, 2));
  const fMesh = mesh(fGeo, material(MIST_VERT, MIST_FRAG), 8, 'mist');
  function driftMist(camera) {
    const B = 84, c = camera.position, w = time * 0.55 * (0.5 + U.uWind.value);
    for (let i = 0; i < MIST; i++) {
      const s = sheets[i], x = ((s.x * B + w * s.k - c.x) % B + B * 1.5) % B - B / 2 + c.x, z = ((s.z * B - w * 0.59 * s.k - c.z) % B + B * 1.5) % B - B / 2 + c.z;
      fAt[i * 4] = x; fAt[i * 4 + 1] = groundAt(x, z, U.uFloor.value) - 0.25; fAt[i * 4 + 2] = z;
    }
    fAtA.needsUpdate = true;
  }

  // ── shade under bodies: what feet, legs and trunk keep from the ground of the sky's light
  const BODIES = 16, SH = 31, hBuf = new THREE.InstancedInterleavedBuffer(new Float32Array(BODIES * SH), SH, 1).setUsage(THREE.DynamicDrawUsage), hGeo = new THREE.InstancedBufferGeometry();
  hGeo.index = quad.index; hGeo.setAttribute('position', new THREE.PlaneGeometry(2, 2).attributes.position);
  for (let i = 0; i < 6; i++) hGeo.setAttribute(`s${i}`, new THREE.InterleavedBufferAttribute(hBuf, 4, i * 4));
  hGeo.setAttribute('iAt', new THREE.InterleavedBufferAttribute(hBuf, 4, 24)); hGeo.setAttribute('iUp', new THREE.InterleavedBufferAttribute(hBuf, 3, 28));
  const hMesh = mesh(hGeo, material(SHADE_VERT, SHADE_FRAG, flatten), -5, 'shade');
  const BONES = [['footL', 0.085, 0.07], ['footR', 0.085, 0.07], ['shinL', 0.085, 0], ['shinR', 0.085, 0], ['hips', 0.19, 0], ['chest', 0.20, 0]];
  function shade(camera) {
    const a = hBuf.array, k0 = feature('ao') ? 0.55 : 1; let n = 0;
    for (const who of G.actors ?? []) {
      const g = who.group; if (n >= BODIES || !g?.visible || g.userData.away) continue;
      const d = Math.hypot(g.position.x - camera.position.x, g.position.z - camera.position.z), near = clamp((32 - d) / 8, 0, 1); if (!near) continue;
      const bones = who.visual?.real?.bones, e = bones?.hips?.matrixWorld.elements, x = e ? e[12] : g.position.x, z = e ? e[14] : g.position.z, y = groundAt(x, z, g.position.y), h = who.height ?? 1.7, o = n * SH, k = h / 1.8;
      if (g.position.y - y > 2) continue;
      for (let i = 0; i < 6; i++) {
        const [name, r, ahead] = BONES[i], m = bones?.[name]?.matrixWorld.elements, q = o + i * 4;
        if (m) { a[q] = m[12] - x + m[8] * ahead * k; a[q + 1] = Math.max(m[13] - y - (i < 2 ? 0.03 : 0), 0.02); a[q + 2] = m[14] - z + m[10] * ahead * k; a[q + 3] = r * (i < 2 ? Math.max(k, 0.8) : k); }
        else { a[q] = i & 1 ? 0.1 : -0.1; a[q + 1] = [0.06, 0.06, 0.4, 0.4, 0.9, 1.3][i] * k; a[q + 2] = 0; a[q + 3] = r * k * 1.3; }
      }
      G.level.normalAt(x, z, _n); const ny = Math.max(_n.y, 0.4);
      a[o + 24] = x; a[o + 25] = y; a[o + 26] = z; a[o + 27] = near * k0 * (who.visual?.rig?.material?.userData.uniforms?.uFade?.value ?? 1);
      a[o + 28] = _n.x / ny; a[o + 29] = _n.z / ny; a[o + 30] = 0.55 + 0.55 * k; n++;
    }
    hGeo.instanceCount = n; hMesh.visible = n > 0; hBuf.needsUpdate = true;
  }

  // ───────────────────────────── fires of the place ─────────────────────────────

  const fires = [], flicker = [], flames = Array.from({ length: FIRE_MAX }, () => ({ x: 0, y: 0, z: 0, size: 1, tall: 1, lx: 0, lz: 0, bright: 1, amp: 1, seed: 0 }));
  /** Flames of one fire: aside, ahead, size, height, moment in the film. */
  const HEARTH = [[0, 0, 1.75, 1, 0], [0.10, -0.06, 1.45, 1, 0.31], [-0.20, 0.10, 0.95, 0.9, 0.57], [0.21, 0.14, 0.85, 0.9, 0.79], [0.02, -0.24, 0.8, 0.8, 0.13]], TORCH = [[0, 0, 1.4, 1, 0], [0.05, 0.03, 1.0, 0.9, 0.4]];
  let nFlames = 0, known;
  let sprites = null;                                      // the game's flames and halos: one mesh
  /** Flames of the game that stand together become one fire here. */
  function findFires() {
    fires.length = 0;
    sprites = G.level?.root?.getObjectByName('sprites') ?? null;
    const g = sprites?.geometry; if (!g) return;
    const pos = g.getAttribute('iPos'), par = g.getAttribute('iParam');
    for (let i = 0; i < g.instanceCount; i++) {
      if (par.getW(i) > 0.5) continue;
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), w = par.getX(i), h = par.getY(i);
      if (hearths.some((o) => Math.hypot(o.x - x, o.z - z) < o.r)) continue;
      const same = fires.find((f) => Math.hypot(f.x - x, f.z - z) < 0.9 && Math.abs(f.y - y) < 1);
      if (same) { if (h > same.h) Object.assign(same, { x, y, z, w, h, sprite: i }); continue; }
      fires.push({ x, y, z, w, h, sprite: i, embers: 0, smoke: 0, seed: Math.random(), coals: null, ground: groundAt(x, z, y) });
    }
    for (const o of hearths) fires.push({ x: o.x, y: o.y, z: o.z, w: o.h * 0.6, h: o.h, own: o, embers: 0, smoke: 0, seed: Math.random(), coals: true, ground: o.y });
    known = hearths.version;
  }
  function letFiresGo() {
    for (const l of flicker) if (l.o.intensity === l.wrote) { l.o.intensity = l.base; l.o.position.set(l.x, l.y, l.z); }
    for (const s of slots) if (s.coals) { s.coals = false; s.until = -1; }
    fires.length = 0;
  }
  /** The light of a fire follows its flames: brighter, wider and higher when they leap. The game sets it anew with every step. */
  function followLight(f, beat) {
    for (const l of flicker) {
      const o = l.o; if (!(o.intensity > 0)) continue;
      if (o.intensity !== l.wrote) { l.base = o.intensity; l.x = o.position.x; l.y = o.position.y; l.z = o.position.z; }
      if (Math.hypot(l.x - f.x, l.z - f.z) > 0.7) continue;
      const t = time + f.seed * 9;
      o.intensity = l.wrote = l.base * (0.70 + 0.30 * beat + 0.05 * Math.sin(t * 23) * Math.sin(t * 7.1));
      o.position.set(l.x + 0.07 * Math.sin(t * 5.3) + 0.04 * Math.sin(t * 13.1), l.y + 0.10 * (beat - 1), l.z + 0.07 * Math.sin(t * 4.7 + 2) + 0.04 * Math.sin(t * 11.3));
      o.updateMatrixWorld(true);
      return;
    }
  }
  function burn(dt, camera) {
    nFlames = 0;
    if (known !== hearths.version) findFires();
    const tint = fires.length ? sprites?.geometry.getAttribute('iColor') : null; if (!fires.length) return;
    for (const f of fires) {
      const o = f.own, amp = clamp(o ? o.amp() : tint?.getW(f.sprite) ?? 0, 0, 1), d = Math.hypot(f.x - camera.position.x, f.z - camera.position.z), low = o ? !!o.low : f.y - f.ground < 0.7, s = f.h / 2.1 * (o?.grow?.() ?? 1);
      const frame = (time * FLAME_FPS + f.seed * 128) % BEAT.length, i = Math.floor(frame), beat = BEAT[i] + (BEAT[(i + 1) % BEAT.length] - BEAT[i]) * (frame - i);
      followLight(f, beat);
      if (amp < 0.02 || d > 90) continue;
      if (low && !f.coals && d < 40) f.coals = mark(COALS, f.x, f.z, 0.62 * s, 0.62 * s, 0, 1e7, amp, { size: 1 });
      const set = o?.set ?? (low ? HEARTH : TORCH);
      const most = Math.min(set.length, d > 30 ? 1 : full ? 9 : 3);
      for (let k = 0; k < most && nFlames < FIRE_MAX; k++) {
        const q = set[k], m = flames[nFlames++];
        m.x = f.x + q[0] * s; m.z = f.z + q[1] * s; m.y = (o ? f.y : low ? f.ground + 0.10 : f.y - 0.05); m.size = q[2] * s * 0.98; m.tall = q[3] * (0.94 + 0.10 * Math.sin(time * 1.7 + k * 2.1));
        m.lx = wind.x * 0.16 + 0.05 * Math.sin(time * 1.1 + k); m.lz = wind.z * 0.16; m.bright = k ? 0.42 : 0.6; m.amp = amp; m.seed = (f.seed + q[4]) % 1;
      }
      if (d > 45 || dt <= 0) continue;
      const top = m0(f, low, s);
      f.embers += dt * (d < 18 ? 9 : 4) * many * (o ? amp * (o.embers ?? 1) : 1) * (0.4 + 1.2 * Math.max(0, Math.sin(time * 0.9 + f.seed * 6) * Math.sin(time * 2.3)));
      while (f.embers > 1) { f.embers--; const a = rnd(0, TAU), r = rnd(0, 0.24) * s, o = spark(f.x + Math.cos(a) * r, rnd(f.ground + 0.25, top), f.z + Math.sin(a) * r, rnd(-0.3, 0.3), rnd(1.0, 2.6), rnd(-0.3, 0.3), rnd(1.0, 3.4), rnd(0.008, 0.015), EMBER, rnd(1.0, 1.9), false); if (o >= 0) { tiny[o + DRAG] = 0.7; tiny[o + GRAV] = -1.0; } }
      f.smoke += dt * (full ? 3.0 : 2.0) * many * (o ? amp * (o.smoke ?? 1) : 1);
      while (f.smoke > 1) { f.smoke--; puff(f.x + rnd(-0.12, 0.12), top - 0.15, f.z + rnd(-0.12, 0.12), rnd(-0.1, 0.1), rnd(1.1, 1.5), rnd(-0.1, 0.1), rnd(3.4, 5.2), 0.45 * s, rnd(2.0, 2.8) * s, [0.20, 0.195, 0.19], 0.22, { drag: 0.35, rise: 0.10, wind: 1.6, fade: 0.22, turb: 0.35 }); }
    }
  }
  const m0 = (f, low, s) => (low ? f.ground : f.y) + 1.25 * s;

  // ───────────────────────────── the game's calls ─────────────────────────────

  /** The actor whose body a burst at this place belongs to (combat gives chest height, not the person). */
  function owner(p) {
    let best = null, near = 0.6;
    for (const a of G.actors ?? []) { const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z); if (d < near) { near = d; best = a; } }
    return best;
  }
  const isAsh = (a) => !!(a?.def?.fahl ?? a?.visual?.real?.tpl.def.ash);
  const count = (n) => { const k = n * many; return Math.floor(k) + (Math.random() < k % 1 ? 1 : 0); };
  /** How bare the ground is (0 meadow … 1 trodden earth), as world.js paints it: paths, the yard, the place around a fire. */
  function dirt(x, z) {
    const s = G.level?.surfaceAt?.(x, z); if (s === 'water' || s === 'wood') return 0;
    let b = s === 'grass' ? 0 : 1; const T = G.level?.terrain, yard = G.level?.pois?.hof;
    if (T?.pathDistance) b = Math.max(b, smooth(2.6, 1.3, T.pathDistance(x, z)));
    if (yard) b = Math.max(b, 0.6 * smooth(10, 5, Math.hypot(x - yard.x, z - yard.z)));
    for (const f of fires) b = Math.max(b, smooth(4.4, 2.2, Math.hypot(f.x - x, f.z - z)));
    return b;
  }

  /** Sparks out of a blow: most follow (dx, dy, dz), a few go anywhere. */
  function shower(x, y, z, dx, dy, dz, n, fast, bright, c = HOT) {
    for (let i = count(n); i > 0; i--) {
      const v = fast * rnd(0.35, 1) ** 1.4, w = 0.65;
      const o = spark(x, y, z, (dx + rnd(-w, w)) * v, (dy + rnd(-0.4, 0.8)) * v, (dz + rnd(-w, w)) * v, rnd(0.18, 0.75), rnd(0.0055, 0.0105), c, bright * rnd(0.4, 1.1), true);
      if (o < 0) return;
    }
  }
  function hit(p, k, crit) {
    const who = owner(p), foe = who?.isPlayer || who?.isHalfling ? null : G.player, ash = isAsh(who);
    let dx = 0, dz = 0;
    if (foe) { dx = p.x - foe.pos.x; dz = p.z - foe.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    else {                                                 // one of ours is struck: the blow comes from the nearest foe
      let near = 5; for (const e of G.enemies ?? []) if (e.alive) { const d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z); if (d < near && d > 0.01) { near = d; dx = (p.x - e.pos.x) / d; dz = (p.z - e.pos.z) / d; } }
    }
    const r = (who?.radius ?? 0.3) * 0.7, x = p.x - dx * r, y = p.y, z = p.z - dz * r, side = Math.random() < 0.5 ? 1 : -1, sx = -dz * side, sz = dx * side;
    if (foe) {
      shower(x, y, z, sx * 0.8 + dx * 0.4, 0.25, sz * 0.8 + dz * 0.4, crit ? 24 : 14, crit ? 8 : 6.5, 1.15);
      const g = born(tiny, x - dx * 0.08, y, z - dz * 0.08, 0, 0, 0, crit ? 0.11 : 0.08, crit ? 0.46 : 0.32, 0.16, HOT, 0.22, 1); if (g >= 0) tiny[g + COOL] = 1;      // where it strikes, for two pictures
    }
    if (!foe) {                                            // the hook throws embers out of the cage, dust flies from cloth and leather
      shower(x, y + 0.1, z, dx * 0.5, 0.45, dz * 0.5, 10, 4.5, 0.9, EMBER);
      for (let i = 0; i < 2; i++) puff(x + rnd(-0.1, 0.1), y + rnd(0, 0.25), z + rnd(-0.1, 0.1), dx * rnd(0.6, 1.6) + rnd(-0.6, 0.6), rnd(0.2, 0.7), dz * rnd(0.6, 1.6) + rnd(-0.6, 0.6), rnd(0.45, 0.8), 0.16, rnd(0.5, 0.75), DUSTY, 0.55, { drag: 3 });
      own.light.call(fx, _w.set(x - dx * 0.2, y + 0.2, z - dz * 0.2), { color: 0xff9a50, intensity: 2.5, dist: 3, dur: 0.14 });
    }
    const tone = ash ? ASH : EARTH;
    // the cloud leaves the body on its far side and low: head, chest and the next blow stay in sight
    for (let i = ash ? 2 : 1; i > 0; i--) puff(x + dx * r * 2.6 + rnd(-0.08, 0.08), y - rnd(0.15, 0.4), z + dz * r * 2.6 + rnd(-0.08, 0.08), dx * rnd(1.2, 2.4) + sx * rnd(0, 0.9), rnd(-0.2, 0.2), dz * rnd(1.2, 2.4) + sz * rnd(0, 0.9), rnd(0.4, 0.75), 0.18 * k, rnd(0.40, 0.62) * k, tone, ash ? 0.60 : 0.32, { drag: 3.4, rise: 0.02 });
    for (let i = count(ash ? (crit ? 22 : 13) : 4); i > 0; i--) bit(ash && Math.random() < 0.75 ? FLAKE : CHIP, x, y + rnd(-0.1, 0.1), z, dx * rnd(0.4, 3) + sx * rnd(-0.6, 2.4), rnd(-0.4, 2.4), dz * rnd(0.4, 3) + sz * rnd(-0.6, 2.4), rnd(0.7, 1.7), rnd(0.012, 0.034), ash ? 0.8 : 0.6, { fall: ash ? 3.0 : 9, drag: ash ? 2.2 : 0.7, turb: ash ? 2 : 0 });
    if (ash) for (let i = count(5); i > 0; i--) spark(x, y, z, dx * rnd(0.3, 2) + rnd(-0.8, 0.8), rnd(0, 1.5), dz * rnd(0.3, 2) + rnd(-0.8, 0.8), rnd(0.5, 1.2), 0.009, EMBER, 0.8, false);
    if (foe) own.light.call(fx, _w.set(x - dx * 0.3, y + 0.1, z - dz * 0.3), { color: 0xffb060, intensity: crit ? 5 : 3, dist: 4, dur: 0.13 });
  }
  function kick(x, y, z, vx, vz, k, strength = 1) {        // dust or grass thrown up by feet or a body
    const bare = dirt(x, z);
    if (bare > 0.2) for (let i = count(1.8 * k); i > 0; i--) puff(x + rnd(-0.1, 0.1) * k, y + 0.05, z + rnd(-0.1, 0.1) * k, vx * rnd(0.1, 0.5) + rnd(-0.4, 0.4), rnd(0.15, 0.5), vz * rnd(0.1, 0.5) + rnd(-0.4, 0.4), rnd(0.6, 1.2), 0.20 * k ** 0.4, rnd(0.55, 0.9) * k ** 0.4, EARTH, 0.42 * strength * bare, { drag: 3.2, rise: 0.02 });
    else puff(x, y + 0.05, z, vx * 0.2, 0.2, vz * 0.2, rnd(0.7, 1.1), 0.15, 0.6 * k ** 0.4, SOIL, 0.16 * strength);
    for (let i = count((bare > 0.2 ? 2 : 4) * k * strength); i > 0; i--) bit(bare > 0.2 ? CHIP : Math.random() < 0.8 ? BLADE : LEAF_A, x + rnd(-0.1, 0.1), y + 0.04, z + rnd(-0.1, 0.1), -vx * rnd(0.05, 0.3) + rnd(-0.7, 0.7), rnd(0.8, 2.4), -vz * rnd(0.05, 0.3) + rnd(-0.7, 0.7), rnd(0.5, 1.0), bare > 0.2 ? rnd(0.008, 0.02) : rnd(0.03, 0.065), 0.9, { fall: bare > 0.2 ? 9 : 6, turb: bare > 0.2 ? 0 : 1.5 });
  }
  function rise(p, n, spread, high, c, bright) { for (let i = count(n); i > 0; i--) { const a = rnd(0, TAU), r = spread * Math.sqrt(Math.random()); mote(p.x + Math.cos(a) * r, p.y + rnd(-0.5, 0.4) * high, p.z + Math.sin(a) * r, Math.cos(a + 1.6) * 0.35, rnd(0.25, 0.9), Math.sin(a + 1.6) * 0.35, rnd(1.0, 2.4), rnd(0.008, 0.016), c, bright * 0.5 * rnd(0.5, 1.2)); } }

  /** Somebody reels: ash trickles from him, a few embers fall out of the lamp cage; from people only dust. */
  function dazed(p, who, n) {
    const ash = isAsh(who), y = (who?.pos.y ?? p.y) + (who?.height ?? 1.2) * 0.9;
    for (let i = count(ash ? n * 0.9 : 2); i > 0; i--) { const a = rnd(0, TAU); bit(ash ? FLAKE : CHIP, p.x + Math.cos(a) * 0.2, y, p.z + Math.sin(a) * 0.2, Math.cos(a) * 0.5, rnd(0, 0.7), Math.sin(a) * 0.5, rnd(0.8, 1.5), rnd(0.010, 0.022), 0.9, { fall: 2.4, drag: 1.8, turb: 2 }); }
    if (ash) for (let i = count(n * 0.4); i > 0; i--) spark(p.x + rnd(-0.15, 0.15), y, p.z + rnd(-0.15, 0.15), rnd(-0.7, 0.7), rnd(0.2, 1.2), rnd(-0.7, 0.7), rnd(0.4, 0.8), rnd(0.005, 0.009), EMBER, 1, true);
  }

  const PLAIN = {};
  const act = {
    hit: (p, k, n, o) => hit(p, k, n >= 12),
    sparks(p, k, n, o) {                                   // steel on steel
      const who = owner(p), f = G.player;
      if (o.color === 0xffe9a0) { dazed(p, who, n); return; }
      if (who === f && f?._act?.type === 'heavy') {         // Hilka lifts the axe: a gleam runs over the edge
        const g = born(tiny, p.x, p.y, p.z, 0, 0.3, 0, 0.22, 0.16, 0.05, STEEL, 0.5, 1); if (g >= 0) tiny[g + COOL] = 1;
        kick(p.x, groundAt(p.x, p.z, p.y - 1), p.z, 0, 0, 0.8, 0.7); return;
      } let dx = 0, dz = 0;
      if (who && f) { let foe = null, near = 9; for (const e of G.enemies ?? []) if (e.alive) { const d = e.distanceTo(p); if (d < near) { near = d; foe = e; } } if (foe) { dx = foe.pos.x - p.x; dz = foe.pos.z - p.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; } }
      const x = p.x + dx * 0.45, z = p.z + dz * 0.45;
      shower(x, p.y, z, -dz * 0.7, 0.35, dx * 0.7, n * 0.9, 8, 1.2); shower(x, p.y, z, dz * 0.7, 0.35, -dx * 0.7, n * 0.6, 7, 1.0);
      const g = born(tiny, x, p.y, z, 0, 0, 0, 0.09, 0.34, 0.20, HOT, 0.28, 1); if (g >= 0) tiny[g + COOL] = 1;
      own.light.call(fx, _w.set(x, p.y + 0.1, z), { color: 0xffb860, intensity: 6, dist: 5, dur: 0.15 });
    },
    magic_nature(p, k, n) {                                // torn leaves, blades, seeds; no glow
      const who = owner(p);
      if (k === 0.7 && who === G.player) {                   // the bow is fully drawn: a glint at the tip of the arrow, a few seeds
        const g = born(tiny, p.x + Math.sin(who.yaw) * 0.35, p.y, p.z + Math.cos(who.yaw) * 0.35, 0, 0, 0, 0.20, 0.13, 0.05, STEEL, 0.55, 1); if (g >= 0) tiny[g + COOL] = 1;
        for (let i = count(5); i > 0; i--) mote(p.x + rnd(-0.1, 0.1), p.y + rnd(-0.1, 0.1), p.z + rnd(-0.1, 0.1), rnd(-0.4, 0.4), rnd(0, 0.4), rnd(-0.4, 0.4), rnd(0.5, 1.1), rnd(0.004, 0.007), WARM, 0.9);
        return;
      }
      if (k === 0.6 && who?.statuses?.has?.('root')) heroes.hold(who.pos.x, who.pos.z, who.radius ?? 0.4);
      const y = groundAt(p.x, p.z, p.y);
      for (let i = count(n * 0.7); i > 0; i--) bit([LEAF_A, LEAF_B, BLADE][(Math.random() * 3) | 0], p.x + rnd(-0.4, 0.4) * k, p.y + rnd(-0.3, 0.3) * k, p.z + rnd(-0.4, 0.4) * k, rnd(-1.3, 1.3), rnd(0.4, 2.0), rnd(-1.3, 1.3), rnd(0.8, 1.7), rnd(0.03, 0.055), 0.9, { fall: 3, drag: 2, turb: 3 });
      for (let i = count(n * 0.4); i > 0; i--) bit(CHIP, p.x + rnd(-0.3, 0.3), y + 0.05, p.z + rnd(-0.3, 0.3), rnd(-0.8, 0.8), rnd(0.8, 2.4), rnd(-0.8, 0.8), rnd(0.5, 1.0), rnd(0.01, 0.025), 0.6, { fall: 9 });
    },
    magic_rune(p, k, n) {                                  // cold sparks and dust of the wall
      for (let i = count(n * 1.2); i > 0; i--) spark(p.x + rnd(-0.2, 0.2) * k, p.y + rnd(-0.3, 0.3) * k, p.z + rnd(-0.2, 0.2) * k, rnd(-1.8, 1.8) * k, rnd(0.2, 2.6) * k, rnd(-1.8, 1.8) * k, rnd(0.2, 0.7), rnd(0.005, 0.009), RUNE, rnd(0.6, 1.2), n > 4);
      if (n > 4) { puff(p.x, p.y, p.z, rnd(-0.4, 0.4), 0.3, rnd(-0.4, 0.4), 0.9, 0.25, 0.8, ASH, 0.35); own.light.call(fx, _w.set(p.x, p.y, p.z), { color: 0x8cc8ff, intensity: 5, dist: 5, dur: 0.22 }); }
    },
    frost(p, k, n) { const y = groundAt(p.x, p.z, p.y); for (let i = 0; i < Math.min(2, n / 2); i++) puff(p.x + rnd(-0.25, 0.25), y + 0.1, p.z + rnd(-0.25, 0.25), rnd(-0.3, 0.3), 0.1, rnd(-0.3, 0.3), rnd(0.7, 1.2), 0.18, 0.6 * k ** 0.3, COLD, 0.2); for (let i = count(n * 0.6); i > 0; i--) bit(FLAKE, p.x + rnd(-0.3, 0.3), p.y + rnd(-0.3, 0.3), p.z + rnd(-0.3, 0.3), rnd(-0.4, 0.4), rnd(-0.2, 0.5), rnd(-0.4, 0.4), rnd(0.7, 1.4), rnd(0.008, 0.016), 1.5, { fall: 1.6, drag: 2 }); },
    splash(p, k, n) {                                      // water: drops that fall back, a breath of spray
      for (let i = count(n * 1.6); i > 0; i--) { const a = rnd(0, TAU), v = rnd(0.4, 1.7) * k; spark(p.x + Math.cos(a) * 0.1, p.y + 0.04, p.z + Math.sin(a) * 0.1, Math.cos(a) * v, rnd(1.2, 3.4) * Math.sqrt(k), Math.sin(a) * v, rnd(0.35, 0.8), rnd(0.005, 0.011), DROP, rnd(0.6, 1.1), true); }
      for (let i = 0; i < 2; i++) puff(p.x + rnd(-0.15, 0.15), p.y + 0.1, p.z + rnd(-0.15, 0.15), rnd(-0.4, 0.4), rnd(0.4, 1.0), rnd(-0.4, 0.4), rnd(0.5, 0.9), 0.14 * k, 0.55 * k, STEAM, 0.25, { drag: 2.4 });
    },
    dust(p, k, n) { if (n <= 3) { const y = groundAt(p.x, p.z, p.y); kick(p.x, y, p.z, 0, 0, 1.3, 1.3); for (let i = count(3); i > 0; i--) bit(CHIP, p.x, y + 0.05, p.z, rnd(-0.9, 0.9), rnd(1.2, 2.8), rnd(-0.9, 0.9), rnd(0.5, 0.9), rnd(0.012, 0.028), 0.8, { fall: 9 }); return; }
      const v = G.player && owner(p) === G.player ? G.player : null, d = v?._act; for (let i = 0; i < Math.min(2, n / 3); i++) kick(p.x + rnd(-0.25, 0.25), groundAt(p.x, p.z, p.y), p.z + rnd(-0.25, 0.25), (d?.dirX ?? 0) * 2.5, (d?.dirZ ?? 0) * 2.5, 1.2 * k); },
    smoke(p, k, n) { for (let i = count(n * 0.5); i > 0; i--) puff(p.x + rnd(-0.3, 0.3) * k, p.y + rnd(-0.1, 0.3), p.z + rnd(-0.3, 0.3) * k, rnd(-0.4, 0.4), rnd(0.4, 1), rnd(-0.4, 0.4), rnd(1.5, 2.6), 0.4 * k, 1.5 * k, SOOT, 0.45, { rise: 0.3, drag: 1 }); },
    fire(p, k, n) {
      const s = Math.sqrt(k);
      for (let i = count(clamp(n / 6, 1, 4)); i > 0; i--) blaze(p.x + rnd(-0.22, 0.22) * s, p.y + rnd(-0.15, 0.15) * s, p.z + rnd(-0.22, 0.22) * s, rnd(-0.4, 0.4), rnd(0.5, 1.2), rnd(-0.4, 0.4), rnd(0.5, 0.9), 0.7 * s, rnd(1.8, 2.6) * s, 0.8, 0.45);
      if (p.y - groundAt(p.x, p.z, p.y) < 0.7) for (let i = count(n / 7); i > 0; i--) lick(p.x + rnd(-0.5, 0.5) * s, p.z + rnd(-0.5, 0.5) * s, p.y, rnd(0.8, 1.5) * s, rnd(0.6, 1.5), rnd(0, 0.12));
      for (let i = count(n * 0.8); i > 0; i--) spark(p.x + rnd(-0.2, 0.2), p.y + rnd(-0.1, 0.2), p.z + rnd(-0.2, 0.2), rnd(-1.6, 1.6), rnd(0.4, 3.2), rnd(-1.6, 1.6), rnd(0.6, 2.0), rnd(0.007, 0.014), EMBER, rnd(0.8, 1.6), false);
    },
    ember(p, k, n) { for (let i = count(n); i > 0; i--) spark(p.x + rnd(-0.35, 0.35) * k, p.y + rnd(-0.2, 0.3) * k, p.z + rnd(-0.35, 0.35) * k, rnd(-1.2, 1.2) * k, rnd(0.4, 2.2), rnd(-1.2, 1.2) * k, rnd(0.9, 2.8), rnd(0.010, 0.020), EMBER, rnd(0.8, 1.6), false); },
    lightning(p, k, n) {
      shower(p.x, p.y, p.z, 0, 0.3, 0, n * 1.1, 6, 0.75, BLUE);
      for (let i = 0; i < 2; i++) puff(p.x + rnd(-0.15, 0.15), p.y + rnd(-0.2, 0.2), p.z + rnd(-0.15, 0.15), rnd(-0.5, 0.5), rnd(0.2, 0.8), rnd(-0.5, 0.5), rnd(0.7, 1.2), 0.25, 0.8, ASH, 0.4);
      for (let i = 0; i < 2; i++) bolt([p.x + rnd(-0.2, 0.2), p.y + rnd(0, 0.35), p.z + rnd(-0.2, 0.2)], [p.x + rnd(-0.55, 0.55), groundAt(p.x, p.z, p.y - 1), p.z + rnd(-0.55, 0.55)], 0.16, 0.03, 1.2, 0xbcd0ff);
      own.light.call(fx, _w.set(p.x, p.y + 0.4, p.z), { color: 0xa8c4ff, intensity: 7, dist: 8, dur: 0.22 });
    },
    ash_puff(p, k, n) { for (let i = count(n * 0.4); i > 0; i--) puff(p.x + rnd(-0.25, 0.25) * k, p.y + rnd(-0.2, 0.2) * k, p.z + rnd(-0.25, 0.25) * k, rnd(-0.9, 0.9), rnd(-0.1, 0.7), rnd(-0.9, 0.9), rnd(0.8, 1.4), 0.30 * k, rnd(0.7, 1.1) * k, ASH, 0.42); for (let i = count(n); i > 0; i--) bit(FLAKE, p.x + rnd(-0.2, 0.2), p.y, p.z + rnd(-0.2, 0.2), rnd(-1.4, 1.4), rnd(0, 2), rnd(-1.4, 1.4), rnd(1, 2.4), rnd(0.012, 0.032), 0.8, { fall: 1.3, drag: 2, turb: 2.4, wind: 0.8 }); act.ember(p, k * 0.6, n * 0.4); },
    shadow(p, k, n) { const who = owner(p); if (who?.alive && isAsh(who) && foes.raise(who)) return; act.ash_puff(p, k * 0.8, n * (isAsh(owner(p)) ? 0.8 : 0.5)); },
    light(p, k, n) { rise(p, n * 1.4, 0.7 * k, 1, WARM, 1.2); own.light.call(fx, _w.set(p.x, p.y + 0.4, p.z), { color: 0xffd9a0, intensity: 6 * Math.min(2, k), dist: 9, dur: 0.6 }); },
    heal(p, k, n) { rise(p, n * 1.5, 0.45, 1, WARM, 0.8); own.light.call(fx, _w.set(p.x, p.y + 0.3, p.z), { color: 0xffd090, intensity: 3, dist: 5, dur: 0.9 }); },
    pickup(p, k, n) { rise(p, n, 0.25, 0.4, WARM, 0.9); },
    levelup(p, k, n) { rise(p, n * 2.0, 0.6, 1.6, WARM, 2.2); own.light.call(fx, _w.set(p.x, p.y + 1, p.z), { color: 0xffd9a0, intensity: 8, dist: 9, dur: 1.2 }); },
    leaves(p, k, n) { for (let i = count(n); i > 0; i--) bit(Math.random() < 0.5 ? LEAF_A : LEAF_B, p.x + rnd(-0.4, 0.4), p.y + rnd(-0.2, 0.5), p.z + rnd(-0.4, 0.4), rnd(-1.5, 1.5), rnd(0.2, 1.8), rnd(-1.5, 1.5), rnd(1.2, 2.4), rnd(0.05, 0.08), 1, { fall: 1.8, drag: 2.2, turb: 4 }); },
    rock_debris(p, k, n) { for (let i = count(n * 1.4); i > 0; i--) bit(CHIP, p.x, p.y, p.z, rnd(-2.6, 2.6), rnd(1, 4.6), rnd(-2.6, 2.6), rnd(0.7, 1.5), rnd(0.015, 0.06), 0.9, { fall: 9.8, drag: 0.4, turb: 0, bounce: 0.3 }); for (let i = 0; i < 3; i++) puff(p.x + rnd(-0.2, 0.2), p.y, p.z + rnd(-0.2, 0.2), rnd(-1, 1), rnd(0.2, 0.7), rnd(-1, 1), rnd(1, 1.8), 0.3 * k, 1.2 * k, EARTH, 0.5); },
  };

  let own = null, flameBlade = false, due = 0; const fx = G.fx;
  const OPTS = {};
  const calls = {
    burst(type, pos, opts = PLAIN) {
      const p = place(pos, _v), cam = G.camera; let dim = 1;
      if (cam) { const d = cam.position.distanceTo(p); if (d > 60) return; if (d > 25) dim = 0.5; }
      if (foes.onShot && forest.burst(type, p, opts.scale ?? 1, (opts.count ?? 12) * dim)) return;
      if (heroes.burst(type, p, opts.scale ?? 1, (opts.count ?? 12) * dim, opts)) return;
      const fn = act[type]; if (!fn) { own.burst.call(fx, type, pos, opts); return; }
      if (type === 'ember' && opts.plain && (opts.count ?? 9) <= 2 && fires.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 1)) return;      // the fire throws its own
      const at = AT; at.x = p.x; at.y = p.y; at.z = p.z;
      fn(at, opts.scale ?? 1, (opts.count ?? 12) * dim, opts);
      if (type === 'fire' && !opts.plain) own.light.call(fx, _w.set(at.x, at.y + 0.4, at.z), { color: 0xff8a38, intensity: 7, dist: 7, dur: 0.5 });
    },
    ring(pos, { r0 = 0.2, r1 = 3, dur = 0.5, color = 0xffe0a0 } = {}) {
      place(pos, _v); if (foes.onShot && forest.ring(_v, r1, dur, color)) return; if (heroes.ring(_v, r1, dur, color) || (color === 0xffd0a0 && foes.breaks(_v))) return;
      const { x, z } = _v, y = groundAt(x, z, _v.y); _c.set(color);
      const hot = _c.r > 0.8 && _c.g < 0.4 && _c.b < 0.15, warm = color !== 0xffd0a0 && _c.r > 0.5 && _c.b < _c.r * 0.75, n = Math.round(clamp(r1 * 3.6, 5, 20) * (0.6 + 0.4 * many));
      if (warm && !hot) mark(WAVE, x, z, r1 * 1.05, r1 * 1.05, 0, dur * 1.8, 0.45, { r: 1.5, g: 0.72 });
      const speed = (r1 - r0) / dur;
      for (let i = 0; i < n; i++) {                         // dust driven outward along the ground
        const a = (i + rnd(-0.35, 0.35)) / n * TAU, c = Math.cos(a), s = Math.sin(a), r = r0 + (r1 - r0) * 0.22, bare = dirt(x + c * r, z + s * r);
        puff(x + c * r, y + 0.12, z + s * r, c * speed * 0.62, rnd(0.1, 0.4), s * speed * 0.62, rnd(0.9, 1.7), 0.35, clamp(r1 * 0.32, 0.6, 1.5), bare > 0.2 ? EARTH : SOIL, bare > 0.2 ? 0.6 : 0.34, { drag: 1.9 / dur * 0.55, rise: 0.05 });
        if (hot && r1 > 2) for (let k = 0; k < 2; k++) { const v = speed * rnd(0.3, 0.8); blaze(x + c * r, y + rnd(0.15, 0.4), z + s * r, c * v, rnd(0.3, 0.9), s * v, rnd(0.5, 0.85), 0.55, rnd(1.4, 2.1), 0.8, 0.45); }
        if (hot && r1 > 2 && i % 2 === 0) { const q = r1 * rnd(0.45, 1.0); lick(x + c * q, z + s * q, y, rnd(0.7, 1.25), rnd(0.6, 1.2), dur * q / r1); }
      }
      if (r1 > 1.8 && !warm || hot) mark(DUSTED, x, z, r1 * 0.8, r1 * 0.8, rnd(0, 6), 9, 0.8);
      if (hot && r1 > 2) { mark(SCORCH, x, z, r1 * 0.55, r1 * 0.55, rnd(0, 6), 26, 0.85); mark(CRACKS, x, z, r1 * 0.92, r1 * 0.92, rnd(0, 6), 5.5, 1); }
      for (let i = count(hot ? 40 : r1 * 2); i > 0; i--) { const a = rnd(0, TAU), c = Math.cos(a), s = Math.sin(a), r = rnd(r0, r1 * 0.5), v = speed * rnd(0.15, 0.5); if (hot || warm) spark(x + c * r, y + rnd(0.05, 0.5), z + s * r, c * v, rnd(0.6, 3), s * v, rnd(0.8, 2.6), rnd(0.007, 0.014), EMBER, rnd(0.8, 1.6), false); if (i % 2) bit(dirt(x + c * r, z + s * r) > 0.2 ? CHIP : BLADE, x + c * r, y + 0.05, z + s * r, c * v, rnd(1, 3), s * v, rnd(0.6, 1.2), rnd(0.012, 0.05), 0.8, OPTS); }
    },
    beam(from, to, { dur = 0.25, color = 0xbfd4ff, width = 0.25 } = {}) {
      place(from, _v); place(to, _w); own.light.call(fx, _w.lerp(_v, 0.4).setY(_w.y + 0.3), { color: 0x9dbcff, intensity: 9, dist: 11, dur: dur * 1.2 });
      bolt(from, to, dur, width * 0.42, 1, color); bolt(from, to, dur * 0.7, width * 0.2, 1.9, color);
    },
    light(pos, o = PLAIN) { own.light.call(fx, pos, { ...o, intensity: Math.min(o.intensity ?? 8, 40) * 0.75 }); },
    trail(obj, o) { const h = own.trail.call(fx, obj, o), hero = G.player?.sockets; if (obj && obj === (hero?.weaponTip ?? hero?.handR)) flameBlade = true; return h; },
    flash(color, dur) { own.flash.call(fx, _c.set(color).multiplyScalar(0.07), Math.min(dur ?? 0.25, 0.2)); },
    clear() { own.clear.call(fx); wipe(); foes.clear(); heroes.clear(); forest?.clear(); },
    update(dt) { own.update.call(fx, dt); due += dt; },       // stands still with the game
  };
  const AT = { x: 0, y: 0, z: 0 };
  function wipe() { nSoft = nTiny = 0; for (const b of bolts) { b.t = 1; b.dur = 0; } for (const b of blades) b.who = null; for (const l of licks) l.t = l.life; }

  // ───────────────────────────── what figures leave behind ─────────────────────────────

  const lives = new WeakMap();                             // actor → feet, breath, how far it has crumbled
  const skins = new WeakMap();                             // geometry → points of the skin in the order in which they crumble
  function crumbs(real) {
    const key = real.meshes[0]?.geometry; if (!key) return null;
    let c = skins.get(key); if (c) return c;
    const px = noise.image.data, N = noise.image.width, at = (u, v, k) => px[(((Math.floor((v - Math.floor(v)) * N) % N) * N + Math.floor((u - Math.floor(u)) * N) % N) * 4) + k] / 255;
    const list = [];
    real.meshes.forEach((m, mi) => {
      if (!m.isSkinnedMesh || /^(eye|glow)$/.test(m.material.userData.kind)) return;
      const p = m.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 130));
      for (let i = Math.floor(Math.random() * step); i < p.count; i += step) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = at(x * 1.7 + z * 0.6, y * 1.7 + z * 0.6, 0) * 0.6 + at(z * 5.1, y * 5.1, 1) * 0.4; list.push([smooth(0.18, 0.82, a) * 0.86 + 0.07, mi, i]); }
    });
    list.sort((a, b) => b[0] - a[0]);
    c = { cut: Float32Array.from(list, (e) => e[0]), mesh: Uint8Array.from(list, (e) => e[1]), vertex: Uint32Array.from(list, (e) => e[2]) };
    skins.set(key, c);
    return c;
  }
  function crumble(a, s, fade) {
    const real = a.visual.real, c = crumbs(real), tone = foes.onShot ? forest.ash(a) : null; if (!c) return;
    if (!s.gone) { const m = real.bones.hips?.matrixWorld.elements; if (m) mark(SCORCH, m[12], m[14], 0.75, 0.75, rnd(0, 6), 16, 0.36); }       // what stays is a patch of ash
    while (s.gone < c.cut.length && c.cut[s.gone] > fade) {
      const i = s.gone++; if (Math.random() > many) continue;
      const m = real.meshes[c.mesh[i]]; m.getVertexPosition(c.vertex[i], _d); _d.applyMatrix4(m.matrixWorld);
      const vx = wind.x * 0.4 + rnd(-0.25, 0.25), vz = wind.z * 0.4 + rnd(-0.25, 0.25);
      if (i % 3 === 0 && tone) mote(_d.x, _d.y, _d.z, vx, rnd(0.3, 1.0), vz, rnd(1.0, 2.2), rnd(0.006, 0.011), tone, rnd(0.7, 1.2));
      else if (i % 3 === 0) spark(_d.x, _d.y, _d.z, vx, rnd(0.2, 0.9), vz, rnd(0.8, 2.2), rnd(0.007, 0.013), EMBER, rnd(0.7, 1.4), false);
      else bit(FLAKE, _d.x, _d.y, _d.z, vx, rnd(0.1, 0.8), vz, rnd(1.4, 3.0), rnd(0.016, 0.046), 1.1, { fall: -0.35, drag: 1.3, turb: 2.6, wind: 1.2 });
      if (i % 7 === 0) puff(_d.x, _d.y + 0.05, _d.z, vx, rnd(0.15, 0.6), vz, rnd(1.5, 2.9), 0.30, rnd(0.9, 1.5), ASH, 0.42, { drag: 1.2, wind: 0.8, rise: 0.08 });
    }
  }
  function figures(dt, camera) {
    for (const a of G.actors ?? []) {
      const real = a.visual?.real; if (!real || !a.group.visible) continue;
      let s = lives.get(a); if (!s) lives.set(a, s = { up: [0, 0], breath: rnd(0.5, 3), gone: 0, x: a.pos.x, z: a.pos.z, roll: 0, mote: 0 });
      const wild = !!foes.onShot && forest.beast(a), ash = !!real.tpl.def.ash || wild;
      if (dt <= 0) continue;
      const vx = (a.pos.x - s.x) / dt, vz = (a.pos.z - s.z) / dt, speed = Math.hypot(vx, vz), d = a.pos.distanceTo(camera.position); s.x = a.pos.x; s.z = a.pos.z;
      if (!a.alive && ash) { const fade = a.visual.rig?.material?.userData.uniforms?.uFade?.value ?? 1; if (fade < 1) crumble(a, s, fade); else s.gone = 0; }
      if (d > 26 || speed > 14 || wild) continue;             // wolves: effectsForest.js
      if (!ash && !a.alive) {                              // somebody of ours goes down: the ground answers when the body lies
        if ((s.down = (s.down ?? 0) + dt) > 0.55 && !s.lies) { s.lies = true; const g = groundAt(a.pos.x, a.pos.z, a.pos.y), m = real.bones.chest?.matrixWorld.elements; for (let i = 0; i < 3; i++) kick((m ? m[12] : a.pos.x) + rnd(-0.4, 0.4), g, (m ? m[14] : a.pos.z) + rnd(-0.4, 0.4), 0, 0, 1.5, 1.2); }
      } else s.down = 0, s.lies = false;
      const k = (a.height ?? 1.7) / 1.8;
      for (let i = 0; i < 2 && a.alive; i++) {              // a foot comes down
        const m = real.bones[i ? 'footR' : 'footL']?.matrixWorld.elements; if (!m) break;
        const g = groundAt(m[12], m[14], m[13]), up = m[13] - g - real.tpl.rest[15].y * real.group.scale.y;
        if (up > 0.075 * k) s.up[i] = Math.max(s.up[i], up);
        else if (s.up[i] && up < 0.045 * k) {
          const lifted = s.up[i]; s.up[i] = 0;
          if (speed < 0.6) continue;
          const bare = dirt(m[12], m[14]), run = smooth(2.2, 5.5, speed);
          if (run > 0.05) kick(m[12], g, m[14], vx, vz, (0.5 + 0.5 * run) * k ** 0.5, run * (0.6 + Math.min(lifted, 0.4)));
          if (bare > 0.5 && d < 16) { const L = Math.max(real.tpl.toe - real.tpl.heel, 0.16), mid = (real.tpl.toe + real.tpl.heel) / 2, barefoot = real.tpl.id !== 'human' && real.tpl.id !== 'kael'; mark(barefoot ? BARE : BOOT, m[12] + m[8] * mid, m[14] + m[10] * mid, L * 0.27, L * 0.54, Math.atan2(m[8], m[10]), 22, 0.9, { mirror: i === 0 }); }
        }
      }
      if (a === G.player && a._act?.type === 'dodge') { s.roll += dt * 26; while (s.roll > 1) { s.roll--; kick(a.pos.x + rnd(-0.2, 0.2), groundAt(a.pos.x, a.pos.z, a.pos.y), a.pos.z + rnd(-0.2, 0.2), vx * 0.5, vz * 0.5, 0.9, 0.8); } }
      s.breath -= dt;
      const head = (real.bones.sock_head ?? real.bones.head)?.matrixWorld.elements;
      if (s.breath < 0 && head && a.alive && d < 13 && !real.tpl.look) {
        s.breath = ash ? rnd(2.2, 3.6) : speed > 3 ? 1.3 : rnd(3.0, 3.8);
        const fx1 = Math.sin(a.yaw), fz1 = Math.cos(a.yaw), y = (real.bones.head?.matrixWorld.elements[13] ?? head[13]) + 0.05 * k, hx = head[12] + fx1 * 0.15 * k, hz = head[14] + fz1 * 0.15 * k;
        if (ash) { for (let i = 0; i < 3; i++) puff(hx, y - 0.02, hz, vx + fx1 * rnd(0.4, 0.8), rnd(-0.15, 0.05), vz + fz1 * rnd(0.4, 0.8), rnd(0.8, 1.3), 0.09, rnd(0.30, 0.48), COLD, 0.20, { drag: 1.7, fade: 0.2, rise: -0.25 }); for (let i = count(4); i > 0; i--) bit(FLAKE, hx, y, hz, vx + fx1 * rnd(0.3, 1), rnd(-0.1, 0.2), vz + fz1 * rnd(0.3, 1), rnd(1, 2), rnd(0.009, 0.020), 0.9, { fall: 0.6, drag: 1.6, turb: 1.5 }); }
        else if (d < 8) for (let i = 0; i < 2; i++) puff(hx, y, hz, vx * 0.9 + fx1 * rnd(0.35, 0.6), rnd(-0.02, 0.08), vz * 0.9 + fz1 * rnd(0.35, 0.6), rnd(0.9, 1.4), 0.07, rnd(0.30, 0.45), STEAM, 0.10, { drag: 1.9, fade: 0.25, rise: 0.10 });
      }
      if (a.isHalfling && a.light?.visible && a.light.intensity > 0.5 && d < 20) {       // the lantern draws small warm motes
        s.mote += dt * 5 * many;
        while (s.mote > 1) { s.mote--; _d.setFromMatrixPosition(a.light.matrixWorld); const q = rnd(0, TAU), r = rnd(0.10, 0.5); mote(_d.x + Math.cos(q) * r, _d.y + rnd(-0.3, 0.3), _d.z + Math.sin(q) * r, Math.sin(q) * 0.16, rnd(0.02, 0.2), -Math.cos(q) * 0.16, rnd(1.6, 3.2), rnd(0.005, 0.009), WARM, rnd(0.4, 0.9)); }
      }
    }
  }

  // ───────────────────────────── light, look, life cycle ─────────────────────────────

  const lamps = [];
  function findLamps() {
    lamps.length = flicker.length = 0;
    G.scene.traverse((o) => { if (o.isPointLight) { lamps.push(o); if (o.parent?.name === 'props:fire') flicker.push({ o, wrote: -1, base: 0, x: 0, y: 0, z: 0 }); } });
  }
  function surroundings(camera) {
    const s = G.sky?.state, fog = G.scene.fog;
    if (fog) { U.uFogColor.value.copy(fog.color); U.uFogDensity.value = fog.density ?? 0; }
    if (s) {
      U.uSunDir.value.copy(G.sky.sunDirection ?? s.sunDir).normalize();
      U.uSun.value.copy(s.sunColor).multiplyScalar(s.sunIntensity * 0.42);                // evening: more than half of the place lies in shadow, and nothing here asks for it
      U.uSky.value.copy(s.ambientSky).multiplyScalar(s.ambientIntensity * 1.25); U.uGround.value.copy(s.ambientGround).multiplyScalar(s.ambientIntensity);
      const l = U.uShine.value, a = U.uSky.value, b = U.uSun.value; l.setRGB((a.r + b.r * 0.35) * 0.3183, (a.g + b.g * 0.35) * 0.3183, (a.b + b.b * 0.35) * 0.3183);
      U.uWind.value = s.wind ?? 0.3;
    }
    const w = U.uWind.value, gust = 0.75 + 0.35 * Math.sin(time * 0.31) + 0.2 * Math.sin(time * 0.83 + 1);
    wind.set(0.86, 0, -0.51).multiplyScalar((0.25 + 0.9 * w) * gust);
    // the four lamps that matter most here
    const P = U.uLampP.value, C = U.uLampC.value; for (const p of P) p.w = 0;
    for (const l of lamps) {
      if (!(l.intensity > 0.05) || !l.visible || !l.parent) continue;
      const e = l.matrixWorld.elements, d = Math.hypot(e[12] - camera.position.x, e[13] - camera.position.y, e[14] - camera.position.z), score = l.intensity / (9 + d * d);
      let at = -1, low = score; for (let i = 0; i < 4; i++) { const q = P[i].w ? P[i].q ?? 0 : -1; if (q < low) { low = q; at = i; } }
      if (at < 0) continue;
      P[at].set(e[12], e[13], e[14], l.distance || 20); P[at].q = score; C[at].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity);
    }
    // distances of the last picture, if there are any
    const depth = effects.post?.depth ?? null, size = G.renderer.three.domElement;
    U.uPx.value = 2.6 * 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, Math.min(size.height, 1.5 * (stage.h * stage.scale || size.height)));      // no glowing point narrower than this, however far
    U.uNear.value = effects.post?.focus ? Math.max(0, effects.post.focus.dist - 0.12) : 0;
    U.tDepth.value = depth ?? noise; U.uSoft.value.set(1 / size.width, 1 / size.height, depth ? 1 : 0);
    // air
    const m = U.uMid.value; camera.getWorldDirection(_d); _d.y = 0; if (_d.lengthSq() > 1e-6) _d.normalize();
    m.copy(camera.position).addScaledVector(_d, 6.5); m.y += 0.8; U.uFloor.value = G.player?.pos.y ?? m.y - 2;
    const sky = G.weather; if (sky?.root) sky.root.visible = !/^(ash|embers)$/.test(sky.kind);            // asked anew every picture: the chapter sets its weather after the look has come
    U.uAsh.value = sky?.kind === 'ash' ? clamp(0.5 + G.weather.intensity, 0, 1) : 0.25;
    U.uEmber.value += ((sky?.kind === 'embers' ? 0.42 * clamp(G.weather.intensity, 0, 1) : 0) - U.uEmber.value) * 0.03;
  }

  const swapped = [], hidden = [], NONE = 0;
  const hide = (o) => { if (o && o.layers.mask !== NONE) { hidden.push([o, o.layers.mask]); o.layers.mask = NONE; } };
  let spriteMat = null;
  /** The game's halos stay (weaker, never as a veil in front of the camera), its flames go. */
  function glowOnly(old) {
    const m = old.clone(); m.uniforms = old.uniforms;
    m.vertexShader = old.vertexShader.replace('vec3 wp = iPos +', 'if (kind < 0.5 || kind > 1.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec3 wp = iPos +');
    m.fragmentShader = old.fragmentShader.replace('float a = pow(max(0.0, 1.0 - r), 2.4);', 'float a = pow(max(0.0, 1.0 - r), 2.4) * 0.42 * smoothstep(1.2, 9.0, vDepth);');
    return m;
  }

  /** The glow around Milo's lantern: a heart, no veil over his legs. It joins the scene with the first picture that shows it. */
  let halo = null, haloMat = null;
  function quietLantern() {
    halo ??= G.scene.getObjectByName('lanternHalo') ?? null;
    if (!halo || halo.material === haloMat) return;
    if (!haloMat) { haloMat = halo.material.clone(); haloMat.uniforms = halo.material.uniforms; haloMat.fragmentShader = haloMat.fragmentShader.replace('soft * soft * 0.2 + pow(soft, 6.0) * 1.3', 'pow(soft, 3.0) * 0.10 + pow(soft, 9.0) * 1.1'); }
    swapped.push([halo, halo.material]); halo.material = haloMat;
  }

  const kit = { root, puff, bit, spark, gleam, blaze, lick, mote, mark, count, groundAt, dirt, wind, light: (p, o) => own?.light.call(fx, p, o), warm: (o) => effects.post?.warm?.(o), CHIP, FLAKE, BLADE, LEAF: LEAF_A, CRACKS, SCORCH, DUSTED, WAVE };
  const foes = kit.foes = createFoeEffects(kit), heroes = createHeroEffects(kit);
  /** From chapter 2 on every chapter may have effects of its own (create…Effects(kit)): their file is fetched only there. */
  let forest = null, coming = null; const chapterFx = new Map();  // id of a chapter → its effects, or null while they are on their way (coming: until then)
  /** Several files of effects as one: the first that knows what is happening draws it. */
  const joined = (list) => ({
    quads: null, dark: list.some((f) => f.dark),
    burst: (...a) => list.some((f) => f.burst?.(...a)), ring: (...a) => list.some((f) => f.ring?.(...a)), beast: (...a) => list.some((f) => f.beast?.(...a)),
    ash: (...a) => { for (const f of list) { const c = f.ash?.(...a); if (c) return c; } return null; },
    shot: (...a) => { for (const f of list) if (f.shot?.(...a)) return; },
    setActive: (on) => list.forEach((f) => f.setActive?.(on)), update: (...a) => list.forEach((f) => f.update?.(...a)), clear: () => list.forEach((f) => f.clear?.()),
  });
  function wood() {
    const { id } = chapterInfo(), files = [modulesOf(id).fx ?? []].flat(), mine = chapterFx.get(id) ?? null;
    if (forest && forest !== mine) { forest.setActive(false); foes.onShot = null; foes.dark = false; forest = null; }
    if (!files.length) return null;
    forest = effects.forest = mine;
    if (!chapterFx.has(id)) {
      chapterFx.set(id, null);
      coming = Promise.all(files.map((file) => import(file))).then((mods) => {
        const list = mods.map((m) => m[Object.keys(m).find((k) => /^create\w+Effects$/.test(k))](kit));
        chapterFx.set(id, joined(list)); wood();
        Promise.all(list.flatMap((f) => f.parts ?? f.quads ?? []).map((o) => effects.post?.warm?.(o))).catch(() => {});      // too late for the curtain: linked now without holding up a picture
      }).catch((err) => { console.warn(`[pilot] effects of the chapter: ${err?.message ?? err}`); setTimeout(() => chapterFx.delete(id), 5000); });
    }
    if (forest && !foes.onShot) { forest.setActive(true); foes.onShot = forest.shot; foes.dark = forest.dark; }
    return forest;
  }

  const effects = {
    ready, foes, heroes, group: root, post: null,
    /** All pictures are here. */
    get loaded() { return shown; },
    /** The effects of this chapter are here and hang in the scene: the curtain waits for that, so that their shaders are built behind it. */
    chapter() { if (active) wood(); return Promise.all([coming, foes.prepare(chapterInfo().id)]); },
    get active() { return active; },
    /** fill: area of all clouds and flames over each other, in pictures. */
    stats: { soft: 0, tiny: 0, draws: 0, ms: 0, fill: 0 },
    setActive(on) {
      if (on === active || !fx) return;
      active = on;
      if (on) {
        own = {}; for (const k in calls) { own[k] = fx[k]; fx[k] = calls[k]; }
        foes.setActive(true); heroes.setActive(true);
        G.scene.add(root); effects.setTier(); findFires(); findLamps();
        if (sprites) { swapped.push([sprites, sprites.material]); sprites.material = spriteMat ??= glowOnly(sprites.material); }
        due = 0;
        // the game's own particles and ribbons sleep; its warnings on the ground and its lights go on
        fx.root.traverse((o) => { const f = o.material?.fragmentShader; if (f && (f.includes('uAtlas') || f.includes('vAlpha * vAlpha'))) { if (f.includes('uAtlas')) return; hide(o); } });
      } else {
        heroes.setActive(false); foes.setActive(false); forest?.setActive(false); foes.onShot = null;
        for (const k in own) fx[k] = own[k];
        for (const [o, m] of swapped) o.material = m; swapped.length = 0;
        for (const [o, m] of hidden) o.layers.mask = m; hidden.length = 0;
        if (G.weather?.root) G.weather.root.visible = true; letFiresGo(); wipe(); root.removeFromParent();
        mLife.fill(-1e4); mAttr[2].clearUpdateRanges(); mAttr[2].needsUpdate = true; for (const s of slots) { s.until = -1; s.coals = false; }
      }
    },
    setTier() {
      full = (feature('effects') ?? 1) > 1; many = G.renderer?.tier?.particles ?? 1; if (full) many = 1.35;
      aGeo.instanceCount = Math.round(AIR * (full ? 1 : 0.62 * many)); fGeo.instanceCount = full ? MIST : 0;
      fMesh.visible = full;
      findLamps();
    },
    update(camera) {
      if (!active) return;
      const from = performance.now(), dt = Math.min(due, 0.25); due = 0;
      time += dt; U.uTime.value = time;
      camera.updateMatrixWorld();
      surroundings(camera); quietLantern();
      used = 0;
      if (dt > 0 && shown) { figures(dt, camera); const n = Math.ceil(dt / 0.05); for (let i = 0; i < n; i++) { nSoft = move(soft, nSoft, dt / n); nTiny = move(tiny, nTiny, dt / n); } }
      if (shown) { burn(dt, camera); burnLicks(dt); }
      if (shown) { foes.update(dt, camera); heroes.update(dt, camera); wood()?.update(dt, camera); }
      followBlades(dt, camera); drawBolts(dt, camera);
      draw(camera); shade(camera);
      if (full) driftMist(camera);
      let any = false; for (const s of slots) if (s.until > time) { any = true; break; }
      mMesh.visible = any && shown; aMesh.visible = shown; fMesh.visible = full;
      bMesh.visible = used > 0; if (used) { bGeo.setDrawRange(0, used * (ROWS - 1) * 6); for (const t of bAttr) { t.clearUpdateRanges(); t.addUpdateRange(0, used * ROWS * 2 * t.itemSize); t.needsUpdate = true; } }
      const st = effects.stats; st.soft = nSoft; st.tiny = nTiny; st.ms = st.ms * 0.95 + (performance.now() - from) * 0.05; st.draws = 0; for (const m of root.children) if (m.visible) st.draws++;
    },
    /** For tools: the calls and helpers by hand. */
    debug: { mark, act, kinds: { SCORCH, CRACKS, BOOT, BARE, DUSTED, WAVE, COALS } },
  };
  return effects;
}
