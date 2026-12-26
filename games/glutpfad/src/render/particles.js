// Visual effects: pooled particle bursts (one instanced draw call), terrain-hugging ground telegraphs and
// shock rings, beams, weapon trails, pooled point lights and a full-screen flash. createFx() → G.fx.
// Nothing here allocates per frame; per-effect state lives in fixed pools.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp, clamp01, easeOutCubic, lerp, TAU } from '../core/util.js';

// ---------------------------------------------------------------------------------------------
// Burst definitions
// ---------------------------------------------------------------------------------------------

const SOFT = 0, SPARK = 1, SMOKE = 2, SHARD = 3;

/** Strongest full-screen flash: a glint, never a white-out that hides an attack (or harms sensitive eyes). */
const FLASH_PEAK = 0.32;

/**
 * Emitter fields — n: count · tex: sprite · add: 1 additive / 0 alpha · lit: shaded by scene light ·
 * life/speed/up: [min,max] · cone: 0 (along dir) .. 1 (full sphere) · flat: vertical velocity factor ·
 * rad: spawn radius · size: [start,end] m · grav: m/s² (negative rises) · drag · spin · stretch: seconds of
 * velocity streak · turb: wander acceleration · c: three colour stops · bright: HDR factor · alpha · fadeIn (0..1).
 * A type may add `light`, `ring` and `bolt` (sky-to-ground lightning beam).
 */
const FX_DEFS = {
  sparks: {
    light: { color: 0xffa040, intensity: 5, dist: 5, dur: 0.18 },
    emitters: [
      { n: 18, tex: SPARK, add: 1, life: [0.25, 0.6], speed: [3, 8], cone: 0.5, grav: 13, drag: 1.2, size: [0.12, 0.032],
        stretch: 0.045, c: [0xfff4cc, 0xffa23c, 0xb83200], bright: 3.2 },
    ],
  },
  dust: {
    emitters: [
      { n: 12, tex: SMOKE, lit: 1, life: [0.6, 1.3], speed: [0.6, 1.8], cone: 0.5, flat: 0.35, up: [0.1, 0.5], rad: 0.25, grav: -0.2,
        drag: 2.6, size: [0.375, 1.25], spin: 1.2, c: [0xa8967c, 0x94836c, 0x7c6e5c], alpha: 0.6 },
    ],
  },
  hit: {
    light: { color: 0xfff0d0, intensity: 4, dist: 4, dur: 0.12 },
    emitters: [
      { n: 1, tex: SOFT, add: 1, life: [0.12, 0.14], speed: [0, 0], size: [0.438, 1.25], c: [0xffffff, 0xffe8b0, 0xff9040], bright: 2.4 },
      { n: 12, tex: SPARK, add: 1, life: [0.14, 0.32], speed: [4, 10], cone: 0.6, grav: 6, drag: 2, size: [0.144, 0.032],
        stretch: 0.05, c: [0xffffff, 0xffe0a0, 0xff7020], bright: 3 },
    ],
  },
  fire: {
    light: { color: 0xff8030, intensity: 9, dist: 7, dur: 0.55 },
    emitters: [
      { n: 22, tex: SOFT, add: 1, life: [0.4, 0.85], speed: [0.3, 1.2], cone: 0.6, up: [1.2, 2.8], rad: 0.3, grav: -1.5, drag: 1.5,
        size: [0.688, 0.15], c: [0xffd070, 0xff6a14, 0x7a1c00], bright: 1.25, alpha: 0.8 },
      { n: 6, tex: SPARK, add: 1, life: [0.5, 1.1], speed: [0.8, 2.5], cone: 0.4, up: [1.5, 3.5], grav: -0.5, drag: 0.8, turb: 3,
        size: [0.08, 0.032], c: [0xffe0a0, 0xff7a20, 0x902000], bright: 3 },
      { n: 4, tex: SMOKE, life: [0.9, 1.6], speed: [0.2, 0.6], up: [0.8, 1.6], rad: 0.25, grav: -0.4, drag: 1, size: [0.5, 1.625],
        spin: 0.8, c: [0x1c1a18, 0x2a2826, 0x3a3836], alpha: 0.4, fadeIn: 0.3 },
    ],
  },
  ember: {
    emitters: [
      { n: 10, tex: SPARK, add: 1, life: [1.0, 2.2], speed: [0.2, 0.8], cone: 0.7, up: [0.5, 1.4], rad: 0.3, grav: -0.3, drag: 0.6,
        turb: 4, size: [0.096, 0.032], c: [0xffc864, 0xff5a10, 0x601000], bright: 3 },
    ],
  },
  smoke: {
    emitters: [
      { n: 10, tex: SMOKE, lit: 1, life: [1.4, 2.6], speed: [0.2, 0.7], cone: 0.6, up: [0.6, 1.4], rad: 0.3, grav: -0.3, drag: 0.9,
        size: [0.625, 2.125], spin: 0.7, c: [0x77736e, 0x86827e, 0x94918e], alpha: 0.65, fadeIn: 0.2 },
    ],
  },
  magic_nature: {
    light: { color: 0x70e050, intensity: 6, dist: 6, dur: 0.45 },
    emitters: [
      { n: 16, tex: SOFT, add: 1, life: [0.5, 1.1], speed: [0.8, 2.6], cone: 0.8, up: [0.4, 1.4], rad: 0.3, grav: -0.8, drag: 1.6,
        turb: 5, size: [0.256, 0.048], c: [0xe2ffb0, 0x62d840, 0x1a6020], bright: 2.2 },
      { n: 7, tex: SHARD, lit: 1, life: [0.8, 1.5], speed: [1.5, 3.5], cone: 0.7, up: [0.5, 1.5], grav: 3, drag: 1.8, turb: 4,
        size: [0.176, 0.112], spin: 6, c: [0x6a9a3a, 0x4c7a2c, 0x3a5a22], alpha: 0.95 },
    ],
  },
  magic_rune: {
    light: { color: 0xffb040, intensity: 7, dist: 6, dur: 0.4 },
    ring: { r1: 2.2, dur: 0.45, color: 0xffc24a },
    emitters: [
      { n: 14, tex: SHARD, add: 1, life: [0.4, 0.9], speed: [2.5, 5.5], cone: 1, flat: 0.25, up: [0.2, 1.2], grav: 1.5, drag: 2.4,
        size: [0.192, 0.048], spin: 8, c: [0xfff0c0, 0xffb030, 0xa04800], bright: 2.6 },
      { n: 6, tex: SOFT, add: 1, life: [0.3, 0.6], speed: [0.2, 0.8], up: [0.6, 1.6], rad: 0.4, size: [0.375, 0.062],
        c: [0xffe6a0, 0xff9a20, 0x7a3000], bright: 1.6 },
    ],
  },
  magic_arcane: {
    light: { color: 0x9060ff, intensity: 7, dist: 6, dur: 0.45 },
    emitters: [
      { n: 18, tex: SOFT, add: 1, life: [0.45, 1.0], speed: [1.2, 4], cone: 1, rad: 0.15, grav: -0.5, drag: 2.8, turb: 7,
        size: [0.32, 0.064], c: [0xece0ff, 0x8a5cff, 0x2a1a80], bright: 2.4 },
      { n: 8, tex: SPARK, add: 1, life: [0.3, 0.7], speed: [3, 7], cone: 1, drag: 3, size: [0.112, 0.032], stretch: 0.04,
        c: [0xffffff, 0xb090ff, 0x4020c0], bright: 3 },
    ],
  },
  lightning: {
    light: { color: 0xb0c8ff, intensity: 16, dist: 11, dur: 0.28 },
    bolt: { height: 13, color: 0xbcd0ff, width: 0.5, dur: 0.22 },
    emitters: [
      { n: 14, tex: SPARK, add: 1, life: [0.15, 0.45], speed: [4, 11], cone: 0.6, grav: 9, drag: 2.2, size: [0.128, 0.032],
        stretch: 0.05, c: [0xffffff, 0xa8c8ff, 0x4060ff], bright: 3.6 },
      { n: 1, tex: SOFT, add: 1, life: [0.14, 0.18], speed: [0, 0], size: [1, 2.75], c: [0xffffff, 0xc0d4ff, 0x5070ff], bright: 2.6 },
    ],
  },
  frost: {
    light: { color: 0x90d0ff, intensity: 5, dist: 5, dur: 0.35 },
    emitters: [
      { n: 12, tex: SHARD, add: 0.6, life: [0.4, 0.9], speed: [2.5, 6], cone: 0.7, grav: 6, drag: 1.8, size: [0.176, 0.064], spin: 7,
        c: [0xffffff, 0xa8e0ff, 0x5090d0], bright: 1.8 },
      { n: 6, tex: SMOKE, lit: 1, life: [0.6, 1.2], speed: [0.4, 1.4], cone: 0.8, rad: 0.2, drag: 2.2, size: [0.438, 1.25], spin: 0.6,
        c: [0xf0f8ff, 0xc8e4f8, 0xa8d0f0], alpha: 0.42 },
    ],
  },
  shadow: {
    emitters: [
      { n: 12, tex: SMOKE, life: [0.6, 1.3], speed: [0.5, 2], cone: 1, rad: 0.25, grav: -0.5, drag: 2.2, turb: 3, size: [0.5, 1.375],
        spin: 1.5, c: [0x1c0e2c, 0x120820, 0x06030c], alpha: 0.8 },
      { n: 8, tex: SPARK, add: 1, life: [0.4, 0.9], speed: [1.5, 4], cone: 1, drag: 2.4, turb: 5, size: [0.096, 0.032],
        c: [0xd0a0ff, 0x7a30d0, 0x30104a], bright: 2.2 },
      { n: 3, tex: SOFT, add: 1, life: [0.35, 0.6], speed: [0, 0.3], rad: 0.2, size: [0.9, 1.6], c: [0x8a4ae0, 0x4a1c90, 0x1a0838],
        bright: 0.8, alpha: 0.6 },
    ],
  },
  light: {
    light: { color: 0xffe0a0, intensity: 14, dist: 10, dur: 0.6 },
    ring: { r1: 3, dur: 0.5, color: 0xffe2a0 },
    emitters: [
      { n: 1, tex: SOFT, add: 1, life: [0.25, 0.3], speed: [0, 0], size: [0.8, 2.8], c: [0xfff4dc, 0xffe0a8, 0xffb050], bright: 0.45, alpha: 0.7 },
      { n: 18, tex: SPARK, add: 1, life: [0.5, 1.1], speed: [3, 8], cone: 1, grav: -0.6, drag: 2.6, size: [0.16, 0.032], stretch: 0.05,
        c: [0xffffff, 0xffe0a0, 0xffa040], bright: 3 },
    ],
  },
  heal: {
    light: { color: 0x90f0a0, intensity: 4, dist: 5, dur: 0.6 },
    emitters: [
      { n: 14, tex: SPARK, add: 1, life: [0.8, 1.5], speed: [0.1, 0.5], cone: 1, flat: 0.3, up: [0.7, 1.6], rad: 0.5, grav: -0.4,
        drag: 0.8, turb: 3, size: [0.144, 0.032], c: [0xf4ffd8, 0x90f090, 0x30a060], bright: 2.4 },
      { n: 4, tex: SOFT, add: 1, life: [0.5, 0.9], speed: [0, 0.2], up: [0.3, 0.8], rad: 0.3, size: [0.625, 0.188],
        c: [0xd8ffd0, 0x70d880, 0x207040], bright: 0.9, alpha: 0.6 },
    ],
  },
  leaves: {
    emitters: [
      { n: 12, tex: SHARD, lit: 1, life: [1.0, 2.0], speed: [1, 3], cone: 0.8, up: [0.3, 1.2], rad: 0.3, grav: 2.4, drag: 2, turb: 5,
        size: [0.192, 0.144], spin: 6, c: [0x9cb04a, 0xb08a3a, 0x7a5a2c], alpha: 0.95 },
    ],
  },
  splash: {
    ring: { r1: 0.9, dur: 0.5, color: 0xc8dce8 },
    emitters: [
      { n: 12, tex: SOFT, lit: 1, life: [0.35, 0.7], speed: [0.6, 2], cone: 0.35, up: [1.6, 3.8], grav: 12, drag: 0.6, size: [0.112, 0.056],
        stretch: 0.035, c: [0xe8f2f8, 0xc8dce8, 0xa8c4d8], alpha: 0.75 },
    ],
  },
  snow_puff: {
    emitters: [
      { n: 9, tex: SMOKE, lit: 1, life: [0.5, 1.0], speed: [0.8, 2], cone: 0.6, flat: 0.5, rad: 0.2, grav: 0.6, drag: 2.6, size: [0.375, 1.062],
        spin: 0.8, c: [0xf8fbff, 0xeef4fb, 0xdde8f4], alpha: 0.6 },
      { n: 8, tex: SOFT, lit: 1, life: [0.5, 1.0], speed: [1.5, 3.5], cone: 0.5, grav: 7, drag: 1.2, size: [0.096, 0.048],
        c: [0xffffff, 0xf0f6fc, 0xe0ecf6], alpha: 0.9 },
    ],
  },
  rock_debris: {
    emitters: [
      { n: 14, tex: SHARD, lit: 1, life: [0.6, 1.1], speed: [2.5, 6], cone: 0.45, grav: 14, drag: 0.5, size: [0.224, 0.176], spin: 9,
        c: [0xa39e94, 0x8c877e, 0x767168], alpha: 1 },
      { n: 5, tex: SMOKE, lit: 1, life: [0.6, 1.2], speed: [0.5, 1.5], cone: 0.7, flat: 0.4, rad: 0.2, drag: 2.4, size: [0.438, 1.25],
        spin: 1, c: [0x7a746a, 0x6a645c, 0x5a554e], alpha: 0.45 },
    ],
  },
  feathers: {
    emitters: [
      { n: 9, tex: SHARD, lit: 1, life: [1.2, 2.2], speed: [1, 2.8], cone: 0.8, up: [0.4, 1.2], grav: 1.6, drag: 2.4, turb: 6,
        size: [0.224, 0.176], spin: 4, c: [0xd4cfc4, 0xb9b4aa, 0x9a958c], alpha: 0.95 },
    ],
  },
  ash_puff: {
    emitters: [
      { n: 12, tex: SMOKE, lit: 1, life: [0.9, 1.8], speed: [0.4, 1.4], cone: 0.9, up: [0.3, 0.9], rad: 0.3, grav: -0.2, drag: 1.8,
        size: [0.438, 1.5], spin: 0.9, c: [0x8c8680, 0x76726e, 0x625f5c], alpha: 0.65 },
      { n: 6, tex: SPARK, add: 1, life: [0.7, 1.4], speed: [0.3, 1.2], cone: 0.9, up: [0.4, 1.0], drag: 1, turb: 3, size: [0.072, 0.024],
        c: [0xffb060, 0xd04a10, 0x401000], bright: 2 },
    ],
  },
  pickup: {
    light: { color: 0xffd060, intensity: 3, dist: 4, dur: 0.4 },
    ring: { r1: 0.9, dur: 0.4, color: 0xffe080 },
    emitters: [
      { n: 12, tex: SPARK, add: 1, life: [0.5, 1.0], speed: [0.3, 1.2], cone: 1, flat: 0.4, up: [1.0, 2.4], rad: 0.25, grav: 0.5, drag: 1.4,
        turb: 3, size: [0.128, 0.032], c: [0xffffff, 0xffe070, 0xc08010], bright: 2.6 },
    ],
  },
  levelup: {
    light: { color: 0xffd880, intensity: 12, dist: 9, dur: 0.9 },
    ring: { r1: 3.2, dur: 0.7, color: 0xffd870 },
    emitters: [
      { n: 26, tex: SPARK, add: 1, life: [0.8, 1.7], speed: [0.2, 0.9], cone: 1, flat: 0.2, up: [1.6, 4.2], rad: 0.7, grav: 0.4, drag: 0.9,
        turb: 3, size: [0.16, 0.032], c: [0xffffff, 0xffe080, 0xd08a10], bright: 3 },
      { n: 10, tex: SOFT, add: 1, life: [0.6, 1.1], speed: [0, 0.3], up: [1.0, 2.6], rad: 0.5, size: [0.75, 0.15],
        c: [0xfff4d0, 0xffc850, 0x8a4a00], bright: 1.1, alpha: 0.7 },
    ],
  },
};

// ---------------------------------------------------------------------------------------------
// Pools and layout constants
// ---------------------------------------------------------------------------------------------

const MAX_PARTICLES = 1400;
const PS = 32;                 // floats of simulation state per particle
const IS = 16;                 // floats of instance data per particle
const P_POS = 0, P_VEL = 3, P_LIFE = 6, P_MAX = 7, P_S0 = 8, P_S1 = 9, P_ROT = 10, P_SPIN = 11, P_GRAV = 12, P_DRAG = 13,
  P_C0 = 14, P_C1 = 17, P_C2 = 20, P_ALPHA = 23, P_ADD = 24, P_TEX = 25, P_STRETCH = 26, P_TURB = 27, P_LIT = 28, P_PHASE = 29,
  P_FADEIN = 30;

const SNOW_MARK_LIGHT = 0.42, _hsl = { h: 0, s: 0, l: 0 };
const PATCH_POOL = 14, PATCH_N = 17;        // telegraph / ring decals: 17×17 vertex grid each …
const WIDE_POOL = 4, WIDE_N = 41, WIDE_FROM = 9;      // … and a finer grid for wide ones (half size in m), or the ground pokes through
const BEAM_POOL = 8, BEAM_SEGMENTS = 16;
const TRAIL_POOL = 8, TRAIL_SAMPLES = 22, TRAIL_ROWS = 48;      // samples are rounded off to that many rows of the ribbon
const TELEGRAPH_FLASH = 0.2, TELEGRAPH_FADE = 0.12;
const SHAPE_ID = { circle: 0, cone: 1, line: 2, ring: 3 };
const MAX_BURST_DIST = 75;
const PARTICLE_LIGHT_GAIN = 2.2, PARTICLE_LIGHT_MIN = 0.6;

const PARTICLE_VERT = /* glsl */`
attribute vec4 iPos, iCol, iVel, iMisc;
uniform float uFogDensity;
varying vec2 vUv;
varying vec4 vCol;
varying vec3 vMisc;
void main() {
  vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0);
  vec2 corner = position.xy;
  vec3 sv = mat3(viewMatrix) * iVel.xyz;
  float sl = length(sv.xy);
  if (sl > 1e-4) {
    vec2 axis = sv.xy / sl;
    mv.xy += vec2(axis.y, -axis.x) * corner.x * iPos.w + axis * corner.y * (iPos.w + sl);
  } else {
    float c = cos(iVel.w), s = sin(iVel.w);
    mv.xy += vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y) * iPos.w;
  }
  gl_Position = projectionMatrix * mv;
  float tile = iMisc.x;
  vUv = (vec2(mod(tile, 2.0), 1.0 - floor(tile * 0.5)) + uv) * 0.5;
  float dist = -mv.z;
  float big = iPos.w / max(dist, 0.1);            // a cloud that would cover the screen turns transparent instead
  vCol = vec4(iCol.rgb, iCol.a * smoothstep(0.15, 0.7, dist) * (1.0 - 0.88 * smoothstep(0.3, 1.1, big)));
  vMisc = vec3(iMisc.y, iMisc.z, 1.0 - exp(-uFogDensity * uFogDensity * dist * dist));
}`;

const PARTICLE_FRAG = /* glsl */`
uniform sampler2D uAtlas;
uniform vec3 uLight, uFogColor;
varying vec2 vUv;
varying vec4 vCol;
varying vec3 vMisc;
void main() {
  vec4 t = texture2D(uAtlas, vUv);
  float a = t.a * vCol.a;
  if (a < 0.003) discard;
  vec3 col = vCol.rgb * t.rgb;
  col = mix(col, col * uLight, vMisc.y);
  col = mix(mix(col, uFogColor, vMisc.z), col * (1.0 - vMisc.z), vMisc.x);
  gl_FragColor = vec4(col * a, a * (1.0 - vMisc.x));      // premultiplied: additive particles write no alpha
}`;

const PATCH_VERT = /* glsl */`
attribute vec2 aLocal;
uniform float uFogDensity;
varying vec2 vLocal;
varying float vFog;
void main() {
  vLocal = aLocal;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vFog = 1.0 - exp(-uFogDensity * uFogDensity * mv.z * mv.z);
}`;

const PATCH_FRAG = /* glsl */`
uniform float uShape, uProgress, uFlash, uOpacity;
uniform vec4 uDim;
uniform vec3 uColor, uFogColor;
varying vec2 vLocal;
varying float vFog;
void main() {
  float d = length(vLocal);
  if (uShape > 2.5) {                                   // expanding ring
    float rr = mix(uDim.y, uDim.x, uProgress);
    float w = max(0.1, uDim.x * 0.085);
    float band = 1.0 - smoothstep(0.0, w, abs(d - rr));
    float wake = smoothstep(rr - w * 5.0, rr, d) * step(d, rr) * 0.3;
    float a = (band + wake) * uOpacity * (1.0 - vFog);
    gl_FragColor = vec4(uColor * (1.0 + band * 1.5), a);
    return;
  }
  float edge, fill;
  if (uShape < 0.5) {                                   // circle
    edge = uDim.x - d;
    fill = uProgress * uDim.x - d;
  } else if (uShape < 1.5) {                            // cone opening toward local +y
    float ang = abs(atan(vLocal.x, vLocal.y));
    edge = min(uDim.x - d, (uDim.y - ang) * max(d, 0.05));
    fill = uProgress * uDim.x - d;
  } else {                                              // line from the origin along local +y
    edge = min(uDim.x - abs(vLocal.x), min(vLocal.y, uDim.y - vLocal.y));
    fill = uProgress * uDim.y - vLocal.y;
  }
  float px = fwidth(edge) + 1e-4;
  float inside = smoothstep(0.0, px * 1.5, edge);
  float rim = inside * (1.0 - smoothstep(0.07, 0.11 + px, edge));
  float filled = smoothstep(0.0, px * 1.5 + 0.03, fill);
  float front = filled * (1.0 - smoothstep(0.0, 0.3, fill));
  float line = inside * smoothstep(0.08, 0.11, edge) * (1.0 - smoothstep(0.17, 0.2 + px, edge));      // dark inner line: readable on snow
  float wide = uShape < 0.5 ? smoothstep(10.0, 24.0, uDim.x) * 0.6 : 0.0;                    // a whole arena stays see-through
  float a = inside * (0.4 + 0.26 * filled + 0.22 * front) * (1.0 - wide) + rim * 0.6 + line * 0.3;
  vec3 col = uColor * (0.6 + front * 1.2 + rim * 1.1) * (1.0 - 0.75 * line * (1.0 - rim));
  // the strike flash keeps the telegraph's hue and stays translucent (a solid white slab hides the fight)
  col = mix(col, uColor * 1.5 + vec3(1.0, 0.9, 0.75) * 0.55, uFlash * 0.7);
  a = mix(min(a, 1.0), inside * 0.55, uFlash * 0.85);
  // hides more ground than it adds light, so the warning stays red on bright snow without glowing in the dark
  a *= uOpacity;
  gl_FragColor = vec4(mix(col, uFogColor, vFog * 0.15) / (3.0 - 3.0 * a + a * a), 1.0 - pow(1.0 - a, 3.0));
}`;

const BEAM_VERT = /* glsl */`
attribute float aT, aSide;
uniform vec3 uA, uB;
uniform float uWidth, uJag, uSeed, uFogDensity;
varying float vSide, vT, vFog;
float hash(float n) { return fract(sin(n * 127.1 + uSeed * 311.7) * 43758.5453); }
void main() {
  vec3 axis = uB - uA;
  float len = max(length(axis), 1e-4);
  axis /= len;
  vec3 p = mix(uA, uB, aT);
  if (uJag > 0.0) {
    vec3 n1 = normalize(cross(axis, vec3(0.31, 0.9, 0.23)));
    vec3 n2 = cross(axis, n1);
    float k = floor(aT * 16.0 + 0.5);
    float env = sin(aT * 3.14159);
    p += (n1 * (hash(k) - 0.5) + n2 * (hash(k + 57.0) - 0.5)) * uJag * env * 2.0;
  }
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vec3 dirV = mat3(viewMatrix) * axis;
  vec2 perp = normalize(vec2(-dirV.y, dirV.x) + vec2(1e-5, 0.0));
  mv.xy += perp * aSide * uWidth * 0.5;
  gl_Position = projectionMatrix * mv;
  vSide = aSide; vT = aT;
  vFog = 1.0 - exp(-uFogDensity * uFogDensity * mv.z * mv.z);
}`;

const BEAM_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uOpacity;
varying float vSide, vT, vFog;
void main() {
  float c = 1.0 - abs(vSide);
  float glow = c * c;
  float core = pow(c, 7.0);
  float ends = smoothstep(0.0, 0.04, vT) * (1.0 - smoothstep(0.96, 1.0, vT));
  vec3 col = uColor * (glow * 1.3 + core * 3.2) + vec3(core * 2.0);
  gl_FragColor = vec4(col * (1.0 - vFog), (glow + core) * ends * uOpacity);
}`;

const TRAIL_VERT = /* glsl */`
attribute float aAlpha, aSide;
uniform float uFogDensity;
varying float vAlpha, vSide, vFog;
void main() {
  vec4 mv = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vAlpha = aAlpha; vSide = aSide;
  vFog = 1.0 - exp(-uFogDensity * uFogDensity * mv.z * mv.z);
}`;

const TRAIL_FRAG = /* glsl */`
uniform vec3 uColor;
varying float vAlpha, vSide, vFog;
void main() {
  float a = vAlpha * vAlpha * (0.08 + 0.62 * vSide * vSide);
  gl_FragColor = vec4(uColor * (1.0 + vSide * 1.2) * (1.0 - vFog), a);
}`;

const FLASH_VERT = /* glsl */`
void main() { gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`;
const FLASH_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uOpacity;
void main() { gl_FragColor = vec4(uColor, uOpacity); }`;

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

const _c = new THREE.Color();
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _box = new THREE.Box3(), _box2 = new THREE.Box3(), _m4 = new THREE.Matrix4(), _inv = new THREE.Matrix4();
const rand = (a, b) => a + (b - a) * Math.random();

/** Read a position given as Vector3, {x,y,z} or [x,y,z] into out. A missing y resolves to the ground height. */
function readPos(p, out) {
  if (Array.isArray(p)) out.set(p[0], p.length > 2 ? p[1] : NaN, p[p.length > 2 ? 2 : 1]);
  else out.set(p.x, p.y ?? NaN, p.z);
  if (!Number.isFinite(out.y)) out.y = groundAt(out.x, out.z, 0);
  return out;
}

function groundAt(x, z, fallback) {
  const y = G.level?.heightAt?.(x, z);
  return Number.isFinite(y) ? y : fallback;
}

/** Like groundAt, but on top of snowdrifts. */
function coverAt(x, z, fallback) {
  const y = G.level?.coverAt?.(x, z);
  return Number.isFinite(y) ? y : groundAt(x, z, fallback);
}

/** Sprite atlas (2×2 tiles): soft glow, spark, smoke puff, shard. */
function makeAtlas() {
  const T = 128, canvas = document.createElement('canvas');
  canvas.width = canvas.height = T * 2;
  const ctx = canvas.getContext('2d');
  const radial = (cx, cy, r, stops) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    for (const [at, alpha] of stops) g.addColorStop(at, `rgba(255,255,255,${alpha})`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  };
  // 0: soft glow
  radial(T / 2, T / 2, T / 2 - 2, [[0, 1], [0.25, 0.62], [0.55, 0.2], [1, 0]]);
  // 1: spark — hot core with a faint four-point flare
  radial(T * 1.5, T / 2, T / 2 - 2, [[0, 1], [0.12, 0.9], [0.3, 0.25], [1, 0]]);
  ctx.save();
  ctx.translate(T * 1.5, T / 2);
  for (let i = 0; i < 2; i++) {
    const g = ctx.createLinearGradient(-T / 2 + 4, 0, T / 2 - 4, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, T / 2 - 4, 3.2, 0, 0, TAU); ctx.fill();
    ctx.rotate(Math.PI / 2);
  }
  ctx.restore();
  // 2: smoke — overlapping soft lobes
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 16; i++) {
    const ang = rnd() * TAU, d = rnd() * T * 0.2, r = T * (0.16 + rnd() * 0.14);
    radial(T / 2 + Math.cos(ang) * d, T * 1.5 + Math.sin(ang) * d, r, [[0, 0.3], [0.6, 0.14], [1, 0]]);
  }
  // 3: shard — irregular hard-edged flake with a darker spine
  ctx.save();
  ctx.translate(T * 1.5, T * 1.5);
  ctx.beginPath();
  const pts = [[0, -46], [20, -16], [28, 14], [8, 44], [-16, 34], [-26, 2], [-14, -28]];
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  const g = ctx.createLinearGradient(-28, -40, 28, 40);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(190,190,190,1)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(120,120,120,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -44); ctx.lineTo(-2, 40); ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Convert the hex colours of the definitions into linear floats once. */
function compileDefs() {
  const out = {};
  for (const [name, def] of Object.entries(FX_DEFS)) {
    out[name] = {
      light: def.light ?? null, ring: def.ring ?? null, bolt: def.bolt ?? null,
      emitters: def.emitters.map((e) => {
        const bright = e.bright ?? 1, cols = new Float32Array(9);
        e.c.forEach((hex, i) => { _c.set(hex); cols[i * 3] = _c.r * bright; cols[i * 3 + 1] = _c.g * bright; cols[i * 3 + 2] = _c.b * bright; });
        return { n: e.n, tex: e.tex, add: e.add ?? 0, lit: e.lit ?? 0, life: e.life, speed: e.speed, up: e.up ?? null,
          cone: e.cone ?? 0.5, flat: e.flat ?? 1, rad: e.rad ?? 0, size: e.size, grav: e.grav ?? 0, drag: e.drag ?? 0,
          spin: e.spin ?? 0, stretch: e.stretch ?? 0, turb: e.turb ?? 0, alpha: e.alpha ?? 1, fadeIn: e.fadeIn ?? 0.04,
          bright, cols };
      }),
    };
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// System
// ---------------------------------------------------------------------------------------------

/**
 * Create the effects system (contract §7 G.fx). Adds its root to G.scene (created when absent) and registers
 * itself as G.fx when that slot is empty.
 * @returns {object} fx — burst, telegraph, ring, beam, light, trail, flash, update, clear, dispose, stats
 */
export function createFx() {
  G.scene ??= new THREE.Scene();
  const root = new THREE.Group();
  root.name = 'fx';
  G.scene.add(root);

  const defs = compileDefs();
  const fogColor = { value: new THREE.Color() }, fogDensity = { value: 0 };
  const lightColor = { value: new THREE.Color(1, 1, 1) };
  let time = 0, warned = false;

  // ---- particles ---------------------------------------------------------------------------
  const sim = new Float32Array(MAX_PARTICLES * PS);
  const inst = new Float32Array(MAX_PARTICLES * IS);
  let live = 0;
  const quad = new THREE.PlaneGeometry(1, 1);
  const pGeo = new THREE.InstancedBufferGeometry();
  pGeo.index = quad.index;
  pGeo.setAttribute('position', quad.attributes.position);
  pGeo.setAttribute('uv', quad.attributes.uv);
  const instBuffer = new THREE.InstancedInterleavedBuffer(inst, IS, 1);
  instBuffer.setUsage(THREE.DynamicDrawUsage);
  pGeo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(instBuffer, 4, 0));
  pGeo.setAttribute('iCol', new THREE.InterleavedBufferAttribute(instBuffer, 4, 4));
  pGeo.setAttribute('iVel', new THREE.InterleavedBufferAttribute(instBuffer, 4, 8));
  pGeo.setAttribute('iMisc', new THREE.InterleavedBufferAttribute(instBuffer, 4, 12));
  pGeo.instanceCount = 0;
  const atlas = makeAtlas();
  const pMat = new THREE.ShaderMaterial({
    uniforms: { uAtlas: { value: atlas }, uLight: lightColor, uFogColor: fogColor, uFogDensity: fogDensity },
    vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, transparent: true, premultipliedAlpha: true,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
  });
  const pMesh = new THREE.Mesh(pGeo, pMat);
  pMesh.frustumCulled = false;
  pMesh.renderOrder = 10;
  pMesh.visible = false;
  root.add(pMesh);

  /** Spawn the particles of one emitter. (dx,dy,dz) is the unit main direction; tint null keeps the ramp. */
  function emit(e, x, y, z, dx, dy, dz, scale, count, tint) {
    let t1x, t1y, t1z;
    if (Math.abs(dy) < 0.99) { const l = Math.hypot(dz, dx); t1x = dz / l; t1y = 0; t1z = -dx / l; } else { t1x = 1; t1y = 0; t1z = 0; }
    const t2x = dy * t1z - dz * t1y, t2y = dz * t1x - dx * t1z, t2z = dx * t1y - dy * t1x;
    const cosMax = Math.cos(e.cone * Math.PI), speedScale = Math.sqrt(scale);
    for (let k = 0; k < count && live < MAX_PARTICLES; k++) {
      const o = live++ * PS;
      const cosT = 1 - Math.random() * (1 - cosMax), sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT)), phi = Math.random() * TAU;
      const cp = Math.cos(phi) * sinT, sp = Math.sin(phi) * sinT;
      let vx = dx * cosT + t1x * cp + t2x * sp, vy = dy * cosT + t1y * cp + t2y * sp, vz = dz * cosT + t1z * cp + t2z * sp;
      const speed = rand(e.speed[0], e.speed[1]) * speedScale;
      vx *= speed; vy *= speed * e.flat; vz *= speed;
      if (e.up) vy += rand(e.up[0], e.up[1]) * speedScale;
      const r = e.rad * scale;
      sim[o + P_POS] = x + (Math.random() - 0.5) * 2 * r;
      sim[o + P_POS + 1] = y + (Math.random() - 0.5) * r;
      sim[o + P_POS + 2] = z + (Math.random() - 0.5) * 2 * r;
      sim[o + P_VEL] = vx; sim[o + P_VEL + 1] = vy; sim[o + P_VEL + 2] = vz;
      const life = rand(e.life[0], e.life[1]);
      sim[o + P_LIFE] = life; sim[o + P_MAX] = life;
      const sj = (0.7 + Math.random() * 0.6) * scale;
      sim[o + P_S0] = e.size[0] * sj; sim[o + P_S1] = e.size[1] * sj;
      sim[o + P_ROT] = Math.random() * TAU; sim[o + P_SPIN] = e.spin * (Math.random() * 2 - 1);
      sim[o + P_GRAV] = e.grav; sim[o + P_DRAG] = e.drag;
      if (tint) {
        const b = e.bright;
        sim[o + P_C0] = lerp(tint.r, 1, 0.6) * b; sim[o + P_C0 + 1] = lerp(tint.g, 1, 0.6) * b; sim[o + P_C0 + 2] = lerp(tint.b, 1, 0.6) * b;
        sim[o + P_C1] = tint.r * b; sim[o + P_C1 + 1] = tint.g * b; sim[o + P_C1 + 2] = tint.b * b;
        sim[o + P_C2] = tint.r * b * 0.3; sim[o + P_C2 + 1] = tint.g * b * 0.3; sim[o + P_C2 + 2] = tint.b * b * 0.3;
      } else {
        for (let i = 0; i < 9; i++) sim[o + P_C0 + i] = e.cols[i];
      }
      sim[o + P_ALPHA] = e.alpha; sim[o + P_ADD] = e.add; sim[o + P_TEX] = e.tex; sim[o + P_STRETCH] = e.stretch;
      sim[o + P_TURB] = e.turb; sim[o + P_LIT] = e.lit; sim[o + P_PHASE] = Math.random() * TAU; sim[o + P_FADEIN] = e.fadeIn;
    }
  }

  function updateParticles(dt) {
    for (let i = 0; i < live;) {
      const o = i * PS;
      const life = sim[o + P_LIFE] - dt;
      if (life <= 0) {
        live--;
        if (i !== live) sim.copyWithin(o, live * PS, live * PS + PS);
        continue;
      }
      sim[o + P_LIFE] = life;
      const t = 1 - life / sim[o + P_MAX];
      const drag = Math.max(0, 1 - sim[o + P_DRAG] * dt);
      let vx = sim[o + P_VEL] * drag, vy = (sim[o + P_VEL + 1] - sim[o + P_GRAV] * dt) * drag, vz = sim[o + P_VEL + 2] * drag;
      const turb = sim[o + P_TURB];
      if (turb > 0) {
        const ph = sim[o + P_PHASE] + time * 3.1;
        vx += Math.sin(ph) * turb * dt; vz += Math.cos(ph * 1.3) * turb * dt; vy += Math.sin(ph * 0.7) * turb * 0.3 * dt;
      }
      sim[o + P_VEL] = vx; sim[o + P_VEL + 1] = vy; sim[o + P_VEL + 2] = vz;
      const x = (sim[o + P_POS] += vx * dt), y = (sim[o + P_POS + 1] += vy * dt), z = (sim[o + P_POS + 2] += vz * dt);
      sim[o + P_ROT] += sim[o + P_SPIN] * dt;

      const b = i * IS;
      inst[b] = x; inst[b + 1] = y; inst[b + 2] = z;
      inst[b + 3] = lerp(sim[o + P_S0], sim[o + P_S1], 1 - (1 - t) * (1 - t));
      let ca, cb, k;
      if (t < 0.5) { ca = o + P_C0; cb = o + P_C1; k = t * 2; } else { ca = o + P_C1; cb = o + P_C2; k = (t - 0.5) * 2; }
      inst[b + 4] = lerp(sim[ca], sim[cb], k); inst[b + 5] = lerp(sim[ca + 1], sim[cb + 1], k); inst[b + 6] = lerp(sim[ca + 2], sim[cb + 2], k);
      inst[b + 7] = sim[o + P_ALPHA] * Math.min(1, t / sim[o + P_FADEIN]) * (1 - t * t * t);
      const st = sim[o + P_STRETCH];
      inst[b + 8] = vx * st; inst[b + 9] = vy * st; inst[b + 10] = vz * st; inst[b + 11] = sim[o + P_ROT];
      inst[b + 12] = sim[o + P_TEX]; inst[b + 13] = sim[o + P_ADD]; inst[b + 14] = sim[o + P_LIT]; inst[b + 15] = 0;
      i++;
    }
    pGeo.instanceCount = live;
    const on = live > 0;
    if (pMesh.visible !== on) pMesh.visible = on;
    if (on) {
      instBuffer.clearUpdateRanges();
      instBuffer.addUpdateRange(0, live * IS);
      instBuffer.needsUpdate = true;
    }
  }

  // ---- point lights -----------------------------------------------------------------------
  // The pool keeps a constant number of lights in the scene (intensity 0 when idle) so that light-count
  // changes never trigger shader recompiles mid-combat.
  const lights = [];
  function resizeLightPool(n) {
    while (lights.length > n) { const s = lights.pop(); s.light.removeFromParent(); s.light.dispose(); }
    while (lights.length < n) {
      const light = new THREE.PointLight(0xffffff, 0, 8, 2);
      light.position.set(0, -1000, 0);
      root.add(light);
      lights.push({ light, t: 0, dur: 0, peak: 0 });
    }
  }
  function updateLights(dt) {
    for (const s of lights) {
      if (s.dur <= 0) continue;
      s.t += dt;
      const k = 1 - s.t / s.dur;
      if (k <= 0) { s.dur = 0; s.light.intensity = 0; s.light.position.y = -1000; continue; }
      s.light.intensity = s.peak * k * k * Math.min(1, s.t / 0.03 + 0.4);
    }
  }

  // ---- telegraph / ring patches -----------------------------------------------------------
  const patchIndex = (size) => {
    const index = [];
    for (let j = 0; j < size - 1; j++) {
      for (let i = 0; i < size - 1; i++) {
        const a = j * size + i, b = a + 1, c = a + size, d = c + 1;
        index.push(a, c, b, b, c, d);
      }
    }
    return index;
  };
  const patches = [];
  for (let n = 0; n < PATCH_POOL + WIDE_POOL; n++) {
    const size = n < PATCH_POOL ? PATCH_N : WIDE_N;
    const geo = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(new Float32Array(size * size * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const local = new THREE.BufferAttribute(new Float32Array(size * size * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pos); geo.setAttribute('aLocal', local); geo.setIndex(patchIndex(size));
    geo.boundingSphere = new THREE.Sphere();
    const uniforms = { uShape: { value: 0 }, uProgress: { value: 0 }, uFlash: { value: 0 }, uOpacity: { value: 0 },
      uDim: { value: new THREE.Vector4() }, uColor: { value: new THREE.Color() }, uFogColor: fogColor, uFogDensity: fogDensity };
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: PATCH_VERT, fragmentShader: PATCH_FRAG, transparent: true,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2,
      polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.renderOrder = 5;
    root.add(mesh);
    patches.push({ size, mesh, geo, pos, local, uniforms, active: false, ring: false, t: 0, dur: 1, ticket: 0, cancelAt: -1 });
  }

  /**
   * Lay a patch over the terrain: an oriented rectangle (half sizes hx × hz) around (cx, cz); local +y of the
   * shape points along `yaw`. `originZ` shifts shape-local coordinates so the shape origin can sit at an edge.
   */
  function placePatch(p, cx, cz, yaw, hx, hz, originZ, baseY, hug) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
    const posA = p.pos.array, locA = p.local.array, size = p.size;
    let i = 0, minY = Infinity, maxY = -Infinity;
    for (let j = 0; j < size; j++) {
      const lz = (j / (size - 1) * 2 - 1) * hz;
      for (let k = 0; k < size; k++, i++) {
        const lx = (k / (size - 1) * 2 - 1) * hx;
        const wx = cx + rx * lx + fx * lz, wz = cz + rz * lx + fz * lz;
        const y = (hug ? coverAt(wx, wz, baseY) : baseY) + 0.09;
        posA[i * 3] = wx; posA[i * 3 + 1] = y; posA[i * 3 + 2] = wz;
        locA[i * 2] = lx; locA[i * 2 + 1] = lz + originZ;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    p.pos.needsUpdate = true; p.local.needsUpdate = true;
    p.geo.boundingSphere.center.set(cx, (minY + maxY) / 2, cz);
    p.geo.boundingSphere.radius = Math.hypot(hx, hz, (maxY - minY) / 2) + 0.5;
  }

  /** @param {number} reach half size of the decal in metres */
  function acquirePatch(reach) {
    const size = reach > WIDE_FROM ? WIDE_N : PATCH_N;
    let best = null, bestScore = -1;
    for (const p of patches) {
      if (p.size !== size) continue;
      if (!p.active) { best = p; break; }
      const score = p.t / p.dur + (p.ring ? 1 : 0);       // steal the most finished one, rings first
      if (score > bestScore) { bestScore = score; best = p; }
    }
    best.active = true; best.t = 0; best.cancelAt = -1; best.ticket++;
    best.mesh.visible = true;
    return best;
  }

  function releasePatch(p) { p.active = false; p.mesh.visible = false; }

  function updatePatches(dt) {
    for (const p of patches) {
      if (!p.active) continue;
      p.t += dt;
      const u = p.uniforms;
      if (p.ring) {
        const k = p.t / p.dur;
        if (k >= 1) { releasePatch(p); continue; }
        u.uProgress.value = easeOutCubic(k);
        u.uOpacity.value = Math.pow(1 - k, 1.4);
      } else if (p.cancelAt >= 0) {
        const k = (p.t - p.cancelAt) / TELEGRAPH_FADE;
        if (k >= 1) { releasePatch(p); continue; }
        u.uOpacity.value = (1 - k) * 0.9;
      } else if (p.t < p.dur) {
        u.uProgress.value = p.t / p.dur;
        u.uOpacity.value = Math.min(1, p.t / 0.12) * (0.82 + 0.18 * Math.sin(p.t * 14));
        u.uFlash.value = 0;
      } else {
        const k = (p.t - p.dur) / TELEGRAPH_FLASH;
        if (k >= 1) { releasePatch(p); continue; }
        u.uProgress.value = 1; u.uFlash.value = 1 - k; u.uOpacity.value = 1 - k * k;
      }
    }
  }

  // ---- beams ------------------------------------------------------------------------------
  const beamGeo = new THREE.BufferGeometry();
  {
    const n = BEAM_SEGMENTS + 1, aT = new Float32Array(n * 2), aSide = new Float32Array(n * 2), index = [];
    for (let i = 0; i < n; i++) { aT[i * 2] = aT[i * 2 + 1] = i / BEAM_SEGMENTS; aSide[i * 2] = -1; aSide[i * 2 + 1] = 1; }
    for (let i = 0; i < BEAM_SEGMENTS; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    beamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    beamGeo.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
    beamGeo.setAttribute('aSide', new THREE.BufferAttribute(aSide, 1));
    beamGeo.setIndex(index);
  }
  const beams = [];
  for (let n = 0; n < BEAM_POOL; n++) {
    const uniforms = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uWidth: { value: 0.2 }, uJag: { value: 0 },
      uSeed: { value: 0 }, uColor: { value: new THREE.Color() }, uOpacity: { value: 0 }, uFogDensity: fogDensity };
    const mesh = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({ uniforms, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 11;
    root.add(mesh);
    beams.push({ mesh, uniforms, active: false, t: 0, dur: 0, width: 0.2 });
  }
  function updateBeams(dt) {
    for (const b of beams) {
      if (!b.active) continue;
      b.t += dt;
      const k = b.t / b.dur;
      if (k >= 1) { b.active = false; b.mesh.visible = false; continue; }
      b.uniforms.uOpacity.value = 1 - k * k;
      b.uniforms.uWidth.value = b.width * (1 - k * 0.5);
      b.uniforms.uSeed.value = Math.floor(time * 24) % 97;
    }
  }

  // ---- trails -----------------------------------------------------------------------------
  const trailIndex = [];
  for (let i = 0; i < TRAIL_ROWS - 1; i++) { const a = i * 2; trailIndex.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const trails = [];
  for (let n = 0; n < TRAIL_POOL; n++) {
    const geo = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(new Float32Array(TRAIL_ROWS * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const alpha = new THREE.BufferAttribute(new Float32Array(TRAIL_ROWS * 2), 1).setUsage(THREE.DynamicDrawUsage);
    const side = new Float32Array(TRAIL_ROWS * 2);
    for (let i = 0; i < TRAIL_ROWS; i++) side[i * 2 + 1] = 1;
    geo.setAttribute('position', pos); geo.setAttribute('aAlpha', alpha);
    geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    geo.setIndex(trailIndex);
    const uniforms = { uColor: { value: new THREE.Color() }, uFogDensity: fogDensity };
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: TRAIL_VERT, fragmentShader: TRAIL_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 11;
    root.add(mesh);
    trails.push({ mesh, pos, alpha, uniforms, samples: new Float32Array(TRAIL_SAMPLES * 7), count: 0, active: false, obj: null,
      life: 0.25, width: 0.5, blade: false, base: new THREE.Vector3(), tip: new THREE.Vector3(), last: new THREE.Vector3(),
      side: new THREE.Vector3(0, 0.1, 0), hasLast: false, ticket: 0 });
  }

  /** Find the long axis of an object's geometry (a blade); returns false for compact or empty objects. */
  function measureBlade(obj, width, tr) {
    _box.makeEmpty();
    obj.updateWorldMatrix(true, true);
    _inv.copy(obj.matrixWorld).invert();
    obj.traverse((child) => {
      const geo = child.geometry;
      if (!geo?.attributes?.position) return;
      if (!geo.boundingBox) geo.computeBoundingBox();
      _box2.copy(geo.boundingBox).applyMatrix4(_m4.multiplyMatrices(_inv, child.matrixWorld));
      _box.union(_box2);
    });
    if (_box.isEmpty()) return false;
    const size = _box.getSize(_v1), center = _box.getCenter(_v2);
    const dims = [size.x, size.y, size.z];
    const axis = dims.indexOf(Math.max(size.x, size.y, size.z));
    const longest = dims[axis], second = Math.max(dims[(axis + 1) % 3], dims[(axis + 2) % 3]);
    if (longest < 0.25 || longest < second * 1.8) return false;
    const lo = _box.min.getComponent(axis), hi = _box.max.getComponent(axis);
    const tipAt = Math.abs(hi) >= Math.abs(lo) ? hi : lo, dir = tipAt === hi ? -1 : 1;
    const span = Math.min(width ?? longest * 0.75, longest);
    tr.tip.copy(center).setComponent(axis, tipAt);
    tr.base.copy(center).setComponent(axis, tipAt + dir * span);
    return true;
  }

  function updateTrails(dt) {
    const cam = G.camera;
    for (const tr of trails) {
      if (!tr.active) continue;
      const s = tr.samples;
      for (let i = 0; i < tr.count; i++) s[i * 7 + 6] += dt;
      while (tr.count > 0 && s[(tr.count - 1) * 7 + 6] >= tr.life) tr.count--;
      if (tr.obj && !tr.obj.parent) tr.obj = null;          // owner was removed without stop()
      if (tr.obj) {
        const obj = tr.obj;
        obj.updateWorldMatrix(true, false);
        const a = _v1, b = _v2;
        let useBlade = tr.blade;
        if (useBlade) {
          a.copy(tr.base).applyMatrix4(obj.matrixWorld); b.copy(tr.tip).applyMatrix4(obj.matrixWorld);
          _v3.addVectors(a, b).multiplyScalar(0.5);
          if (tr.hasLast) {                     // blade moving along its own axis (thrown weapon): fall back to a ribbon
            _v4.subVectors(_v3, tr.last);
            const ml = _v4.length(), el = a.distanceTo(b);
            if (ml > 1e-4 && el > 1e-4) {
              const dot = Math.abs(_v4.x * (b.x - a.x) + _v4.y * (b.y - a.y) + _v4.z * (b.z - a.z)) / (ml * el);
              if (dot > 0.93) useBlade = false;
            }
          }
        } else {
          _v3.setFromMatrixPosition(obj.matrixWorld);
        }
        if (!useBlade) {
          if (tr.hasLast && cam) {
            _v4.subVectors(_v3, tr.last);
            if (_v4.lengthSq() > 1e-8) {
              a.subVectors(_v3, cam.position);
              _v4.cross(a);
              if (_v4.lengthSq() > 1e-10) tr.side.copy(_v4).normalize().multiplyScalar(tr.width * 0.5);
            }
          }
          a.subVectors(_v3, tr.side); b.addVectors(_v3, tr.side);
        }
        const moved = !tr.hasLast || _v3.distanceToSquared(tr.last) > 0.0001;
        if (moved || tr.count === 0) {
          if (tr.count === TRAIL_SAMPLES) tr.count--;
          s.copyWithin(7, 0, tr.count * 7);
          tr.count++;
        }
        s[0] = a.x; s[1] = a.y; s[2] = a.z; s[3] = b.x; s[4] = b.y; s[5] = b.z; s[6] = 0;
        tr.last.copy(_v3); tr.hasLast = true;
      } else if (tr.count === 0) {
        tr.active = false; tr.mesh.visible = false;
        continue;
      }
      const posA = tr.pos.array, alA = tr.alpha.array;
      const last = Math.max(0, tr.count - 1);
      for (let row = 0; row < TRAIL_ROWS; row++) {           // a smooth curve through the samples: a swing has few of them
        const u = row / (TRAIL_ROWS - 1) * last, i1 = Math.min(Math.floor(u), last), f = u - i1;
        const i2 = Math.min(i1 + 1, last) * 7, i0 = Math.max(i1 - 1, 0) * 7, i3 = Math.min(i1 + 2, last) * 7, m1 = i1 * 7;
        const f2 = f * f, f3 = f2 * f;
        const w0 = 0.5 * (2 * f2 - f3 - f), w1 = 0.5 * (3 * f3 - 5 * f2 + 2), w2 = 0.5 * (4 * f2 - 3 * f3 + f), w3 = 0.5 * (f3 - f2);
        for (let k = 0; k < 6; k++) posA[row * 6 + k] = s[i0 + k] * w0 + s[m1 + k] * w1 + s[i2 + k] * w2 + s[i3 + k] * w3;
        const al = tr.count ? clamp01(1 - (s[m1 + 6] + (s[i2 + 6] - s[m1 + 6]) * f) / tr.life) : 0;
        alA[row * 2] = al; alA[row * 2 + 1] = al;
      }
      tr.pos.needsUpdate = true; tr.alpha.needsUpdate = true;
    }
  }

  // ---- full-screen flash ------------------------------------------------------------------
  const flashUniforms = { uColor: { value: new THREE.Color() }, uOpacity: { value: 0 } };
  const flashMesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: flashUniforms, vertexShader: FLASH_VERT,
    fragmentShader: FLASH_FRAG, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    toneMapped: false, fog: false }));
  flashMesh.frustumCulled = false; flashMesh.visible = false; flashMesh.renderOrder = 999;
  root.add(flashMesh);
  const flashState = { t: 0, dur: 0 };

  // ---- public API -------------------------------------------------------------------------
  const fx = {
    root,
    /** Live counts for debugging / tests. */
    stats: { particles: 0, patches: 0, beams: 0, trails: 0, lights: 0 },

    /**
     * Particle burst of an FX_TYPES kind.
     * @param {string} type @param {THREE.Vector3|{x,y,z}|number[]} pos
     * @param {{count?:number, scale?:number, color?:*, dir?:THREE.Vector3|{x,y,z}|number[], plain?:boolean}} [opts]
     *   count overrides the main emitter's particle count, scale sizes the effect, color tints it, dir aims it
     *   (default up), plain suppresses the type's light / ring / bolt extras.
     */
    burst(type, pos, opts) {
      let def = defs[type];
      if (!def) {
        if (!warned) { console.warn(`[fx] unknown burst type "${type}"`); warned = true; }
        def = defs.hit;
      }
      const p = readPos(pos, _v1);
      const cam = G.camera;
      let lod = G.renderer?.tier?.particles ?? 1;
      if (cam) {
        const d2 = cam.position.distanceToSquared(p);
        if (d2 > MAX_BURST_DIST * MAX_BURST_DIST) return;
        if (d2 > 35 * 35) lod *= 0.5;
      }
      const scale = opts?.scale ?? 1;
      let dx = 0, dy = 1, dz = 0;
      const dir = opts?.dir;
      if (dir) {
        if (Array.isArray(dir)) { dx = dir[0]; dy = dir[1]; dz = dir[2]; } else { dx = dir.x; dy = dir.y ?? 0; dz = dir.z; }
        const l = Math.hypot(dx, dy, dz);
        if (l > 1e-6) { dx /= l; dy /= l; dz /= l; } else { dx = 0; dy = 1; dz = 0; }
      }
      const tint = opts?.color !== undefined && opts.color !== null ? _c.set(opts.color) : null;
      const ratio = opts?.count ? opts.count / def.emitters[0].n : 1;
      for (const e of def.emitters) emit(e, p.x, p.y, p.z, dx, dy, dz, scale, Math.max(1, Math.round(e.n * ratio * lod)), tint);
      if (opts?.plain) return;
      // extras reuse scratch vectors, so copy the position first
      const x = p.x, y = p.y, z = p.z;
      if (def.light) {
        const l = def.light;
        fx.light(_v2.set(x, y + 0.4, z), { color: tint ?? l.color, intensity: l.intensity * Math.min(2.5, scale), dist: l.dist * Math.sqrt(scale), dur: l.dur });
      }
      if (def.ring) fx.ring(_v2.set(x, y, z), { r0: 0.1, r1: def.ring.r1 * scale, dur: def.ring.dur, color: tint ?? def.ring.color });
      if (def.bolt) {
        const b = def.bolt;
        _v3.set(x + (Math.random() - 0.5) * 3, y + b.height, z + (Math.random() - 0.5) * 3);
        fx.beam(_v3, _v2.set(x, y, z), { dur: b.dur, color: tint ?? b.color, width: b.width * scale, jag: 0.9 });
      }
    },

    /**
     * Ground warning that fills up over `dur` and flashes when the attack lands. Hugs the terrain.
     * circle: {x,z,r} · cone: {x,z,r,yaw,arc} (apex at x,z) · line: {x,z,yaw,width,length} (starts at x,z).
     * @returns {{cancel(): void}}
     */
    telegraph({ x, z, r = 2, dur = 1, shape = 'circle', yaw = 0, arc = Math.PI / 2, width = 1.5, length, color = 0xff5a2a }) {
      const p = acquirePatch(shape === 'circle' ? r : shape === 'cone' ? r * (arc >= Math.PI ? 1 : 0.53) : (length ?? r) * 0.5);
      p.ring = false; p.dur = Math.max(0.05, dur);
      const u = p.uniforms;
      u.uShape.value = SHAPE_ID[shape] ?? 0;
      const c = u.uColor.value.set(color);
      if (G.level?.snowy) {                   // pale frost colours vanish on snow: same hue, but deep and saturated
        c.getHSL(_hsl);
        if (_hsl.l > SNOW_MARK_LIGHT) c.setHSL(_hsl.h, 1, SNOW_MARK_LIGHT);
      }
      c.multiplyScalar(1.5);
      u.uProgress.value = 0; u.uFlash.value = 0; u.uOpacity.value = 0;
      p.mesh.material.blending = THREE.NormalBlending;
      const baseY = groundAt(x, z, G.player?.pos?.y ?? 0);
      if (shape === 'cone') {
        const half = clamp(arc * 0.5, 0.05, Math.PI);
        u.uDim.value.set(r, half, 0, 0);
        if (half >= Math.PI / 2) placePatch(p, x, z, yaw, r * 1.06, r * 1.06, 0, baseY, true);
        else {
          const hz = r * 0.53, hx = r * Math.sin(half) * 1.06 + 0.1;
          placePatch(p, x + Math.sin(yaw) * r * 0.5, z + Math.cos(yaw) * r * 0.5, yaw, hx, hz, r * 0.5, baseY, true);
        }
      } else if (shape === 'line') {
        const len = length ?? r;
        u.uDim.value.set(width * 0.5, len, 0, 0);
        placePatch(p, x + Math.sin(yaw) * len * 0.5, z + Math.cos(yaw) * len * 0.5, yaw, width * 0.5 + 0.15, len * 0.5 + 0.15, len * 0.5, baseY, true);
      } else {
        u.uDim.value.set(r, 0, 0, 0);
        placePatch(p, x, z, 0, r * 1.06, r * 1.06, 0, baseY, true);
      }
      const ticket = p.ticket;
      return { cancel() { if (p.active && p.ticket === ticket && p.cancelAt < 0 && p.t < p.dur) p.cancelAt = p.t; } };
    },

    /**
     * Expanding shock ring on the ground (or flat in the air when pos is well above the terrain).
     * @param {THREE.Vector3|{x,y,z}|number[]} pos @param {{r0?:number, r1?:number, dur?:number, color?:*}} [opts]
     */
    ring(pos, { r0 = 0.2, r1 = 3, dur = 0.5, color = 0xffe0a0 } = {}) {
      const c = readPos(pos, _v4);
      const p = acquirePatch(r1);
      p.ring = true; p.dur = Math.max(0.05, dur);
      const u = p.uniforms;
      u.uShape.value = SHAPE_ID.ring;
      u.uDim.value.set(r1, Math.min(r0, r1), 0, 0);
      u.uColor.value.set(color).multiplyScalar(1.6);
      u.uProgress.value = 0; u.uOpacity.value = 1; u.uFlash.value = 0;
      p.mesh.material.blending = THREE.AdditiveBlending;
      const ground = groundAt(c.x, c.z, c.y);
      placePatch(p, c.x, c.z, 0, r1 * 1.12, r1 * 1.12, 0, c.y, Math.abs(c.y - ground) < 1.2);
    },

    /**
     * Glowing beam between two points (lightning with `jag` > 0).
     * @param {THREE.Vector3|{x,y,z}|number[]} from @param {THREE.Vector3|{x,y,z}|number[]} to
     * @param {{dur?:number, color?:*, width?:number, jag?:number}} [opts]
     */
    beam(from, to, { dur = 0.25, color = 0xbfd4ff, width = 0.25, jag = 0 } = {}) {
      let b = beams[0];
      for (const cand of beams) { if (!cand.active) { b = cand; break; } if (cand.t / cand.dur > b.t / b.dur) b = cand; }
      b.active = true; b.t = 0; b.dur = Math.max(0.03, dur); b.width = width;
      readPos(from, b.uniforms.uA.value); readPos(to, b.uniforms.uB.value);
      b.uniforms.uColor.value.set(color).multiplyScalar(1.4);
      b.uniforms.uJag.value = jag; b.uniforms.uOpacity.value = 1; b.uniforms.uWidth.value = width;
      b.mesh.visible = true;
    },

    /**
     * Short-lived point light from a fixed pool (the dimmest is recycled when all are busy).
     * @param {THREE.Vector3|{x,y,z}|number[]} pos @param {{color?:*, intensity?:number, dist?:number, dur?:number}} [opts]
     */
    light(pos, { color = 0xffc080, intensity = 8, dist = 8, dur = 0.4 } = {}) {
      if (!lights.length) return;
      let s = lights[0];
      for (const cand of lights) { if (cand.dur <= 0) { s = cand; break; } if (cand.light.intensity < s.light.intensity) s = cand; }
      readPos(pos, s.light.position);
      s.light.color.set(color);
      s.light.distance = dist;
      s.t = 0; s.dur = Math.max(0.03, dur); s.peak = intensity;
      s.light.intensity = intensity * 0.4;
    },

    /**
     * Ribbon trail following an object. Elongated objects (blades) sweep a ribbon along their long axis
     * (`width` = swept length from the tip); compact ones leave a camera-facing ribbon `width` wide.
     * @param {THREE.Object3D} object3d
     * @param {{color?:*, width?:number, life?:number, from?:number[], to?:number[]}} [opts] from/to: explicit
     *   blade edge in the object's local space
     * @returns {{stop(): void}}
     */
    trail(object3d, { color = 0xfff0d0, width, life = 0.25, from, to } = {}) {
      let tr = trails[0];
      for (const cand of trails) { if (!cand.active) { tr = cand; break; } if (!cand.obj) tr = cand; }
      tr.active = true; tr.obj = object3d; tr.count = 0; tr.hasLast = false; tr.ticket++;
      tr.life = Math.min(Math.max(0.05, life), 1.5);
      tr.uniforms.uColor.value.set(color).multiplyScalar(1.3);
      if (from && to) { tr.blade = true; tr.base.fromArray(from); tr.tip.fromArray(to); tr.width = tr.base.distanceTo(tr.tip); }
      else { tr.blade = measureBlade(object3d, width, tr); tr.width = width ?? 0.14; }
      tr.side.set(0, tr.width * 0.5, 0);
      tr.mesh.visible = true;
      const ticket = tr.ticket;
      return { stop() { if (tr.ticket === ticket) tr.obj = null; } };
    },

    /**
     * Additive full-screen flash that fades out over `dur`.
     * @param {*} [color] @param {number} [dur] seconds
     */
    flash(color = 0xffffff, dur = 0.25) {
      flashUniforms.uColor.value.set(color);
      flashState.t = 0; flashState.dur = Math.max(0.03, dur);
      flashMesh.visible = true;
    },

    /** Advance every effect. @param {number} dt seconds */
    update(dt) {
      if (root.parent !== G.scene && G.scene) G.scene.add(root);
      time = (time + dt) % 3600;
      const fog = G.scene?.fog;
      if (fog) { fogColor.value.copy(fog.color); fogDensity.value = fog.density ?? 0; } else fogDensity.value = 0;
      if (G.sky?.particleLight) {             // lit sprites: brighter than surfaces and never fully black
        const l = lightColor.value.copy(G.sky.particleLight).multiplyScalar(PARTICLE_LIGHT_GAIN);
        l.r = Math.max(l.r, PARTICLE_LIGHT_MIN); l.g = Math.max(l.g, PARTICLE_LIGHT_MIN); l.b = Math.max(l.b, PARTICLE_LIGHT_MIN);
      }
      updateParticles(dt);
      updateLights(dt);
      updatePatches(dt);
      updateBeams(dt);
      updateTrails(dt);
      if (flashState.dur > 0) {
        flashState.t += dt;
        const k = 1 - flashState.t / flashState.dur;
        if (k <= 0) { flashState.dur = 0; flashMesh.visible = false; } else flashUniforms.uOpacity.value = FLASH_PEAK * k * k;
      }
      const st = fx.stats;
      st.particles = live; st.patches = 0; st.beams = 0; st.trails = 0; st.lights = 0;
      for (const p of patches) if (p.active) st.patches++;
      for (const b of beams) if (b.active) st.beams++;
      for (const t of trails) if (t.active) st.trails++;
      for (const l of lights) if (l.dur > 0) st.lights++;
    },

    /** Remove every running effect at once (chapter change). */
    clear() {
      live = 0; pGeo.instanceCount = 0; pMesh.visible = false;
      for (const p of patches) releasePatch(p);
      for (const b of beams) { b.active = false; b.mesh.visible = false; }
      for (const t of trails) { t.active = false; t.obj = null; t.count = 0; t.mesh.visible = false; }
      for (const l of lights) { l.dur = 0; l.light.intensity = 0; l.light.position.set(0, -1000, 0); }
      flashState.dur = 0; flashMesh.visible = false;
    },

    dispose() {
      offLoaded?.(); offQuality?.();
      fx.clear();
      root.removeFromParent();
      pGeo.dispose(); pMat.dispose(); atlas.dispose(); quad.dispose(); beamGeo.dispose();
      for (const p of patches) { p.geo.dispose(); p.mesh.material.dispose(); }
      for (const b of beams) b.mesh.material.dispose();
      for (const t of trails) { t.mesh.geometry.dispose(); t.mesh.material.dispose(); }
      flashMesh.material.dispose();
      resizeLightPool(0);
      if (G.fx === fx) G.fx = null;
    },
  };

  resizeLightPool(G.renderer?.tier?.pointLights ?? 3);
  const offLoaded = G.events?.on('chapter:loaded', () => fx.clear());
  const offQuality = G.events?.on('quality:changed', () => resizeLightPool(G.renderer?.tier?.pointLights ?? 3));
  G.fx ??= fx;
  return fx;
}
