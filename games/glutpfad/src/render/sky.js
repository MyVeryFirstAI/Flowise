// Environment presets, environment blending, sky dome, sun/moon light with a focus-following shadow frustum,
// hemisphere ambient and fog. createSky() → G.sky.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp, easeInOut, lerp } from '../core/util.js';
import { getNoiseTexture } from './materials.js';

// ---------------------------------------------------------------------------------------------
// Presets (colours are sRGB hex; sunDir points from the ground toward the sun or moon)
// ---------------------------------------------------------------------------------------------

/**
 * Complete environment records for every id in ENV_PRESETS (schema.js). Beyond the contract fields a record has:
 * `lift` (shadow lift 0..0.1), `bloom` (0..1.5), `clouds` (coverage 0..1), `cloudColor`, `horizonFocus`
 * (0 = uniform horizon, 1 = horizon glow only around the sun), `sunDisc` (visibility of the disc 0..1) and
 * `lightning` (0..1 strike rate). Grade values are stored flat: tint, contrast, saturation, vignette.
 */
export const ENV_PRESET_DATA = {
  dusk: {
    skyTop: 0x2a3850, skyHorizon: 0xd2632a, fogColor: 0x403d4a, fogDensity: 0.0105,
    sunDir: [-0.5, 0.11, -0.86], sunColor: 0xffa060, sunIntensity: 2.0, sunDisc: 1,
    ambientSky: 0x62749c, ambientGround: 0x3a2c24, ambientIntensity: 1.0, stars: 0.12, moon: 0,
    exposure: 1.0, tint: [1.04, 0.99, 0.94], contrast: 1.1, saturation: 0.96, vignette: 0.42, lift: 0.012, bloom: 0.55,
    clouds: 0.58, cloudColor: 0x363d4d, horizonFocus: 0.8, wind: 0.3, lightning: 0,
  },
  night: {
    skyTop: 0x030712, skyHorizon: 0x11213c, fogColor: 0x0b1627, fogDensity: 0.021,
    sunDir: [0.4, 0.62, 0.45], sunColor: 0x86a2e0, sunIntensity: 0.85, sunDisc: 0,
    ambientSky: 0x2c4484, ambientGround: 0x0e141e, ambientIntensity: 1.15, stars: 0.95, moon: 0,
    exposure: 1.35, tint: [0.9, 0.98, 1.12], contrast: 1.12, saturation: 0.8, vignette: 0.56, lift: 0.01, bloom: 0.7,
    clouds: 0.32, cloudColor: 0x060a14, horizonFocus: 0, wind: 0.2, lightning: 0,
  },
  moonlit: {
    skyTop: 0x081226, skyHorizon: 0x2c466c, fogColor: 0x1a2b42, fogDensity: 0.012,
    sunDir: [-0.38, 0.52, 0.5], sunColor: 0xb9cfff, sunIntensity: 1.25, sunDisc: 1,
    ambientSky: 0x38538a, ambientGround: 0x121820, ambientIntensity: 0.62, stars: 0.7, moon: 1,
    exposure: 1.15, tint: [0.92, 1.0, 1.1], contrast: 1.08, saturation: 0.85, vignette: 0.46, lift: 0.012, bloom: 0.65,
    clouds: 0.3, cloudColor: 0x18233a, horizonFocus: 0.35, wind: 0.2, lightning: 0,
  },
  fogday: {
    skyTop: 0x959ea2, skyHorizon: 0xb6bcb6, fogColor: 0xa6aca6, fogDensity: 0.03,
    sunDir: [0.3, 0.7, 0.4], sunColor: 0xe8e4d8, sunIntensity: 0.85, sunDisc: 0.12,
    ambientSky: 0xb4bcc0, ambientGround: 0x5a5a50, ambientIntensity: 0.95, stars: 0, moon: 0,
    exposure: 0.84, tint: [0.98, 1.0, 0.99], contrast: 0.97, saturation: 0.6, vignette: 0.32, lift: 0.02, bloom: 0.35,
    clouds: 1, cloudColor: 0x9aa2a4, horizonFocus: 0, wind: 0.15, lightning: 0,
  },
  overcast: {
    skyTop: 0x454d58, skyHorizon: 0x7b8288, fogColor: 0x687076, fogDensity: 0.0125,
    sunDir: [0.2, 0.8, 0.3], sunColor: 0xc8ccd4, sunIntensity: 1.05, sunDisc: 0.1,
    ambientSky: 0x8a94a4, ambientGround: 0x3c3a34, ambientIntensity: 0.9, stars: 0, moon: 0,
    exposure: 1.0, tint: [0.97, 1.0, 1.03], contrast: 1.06, saturation: 0.74, vignette: 0.38, lift: 0.012, bloom: 0.4,
    clouds: 0.95, cloudColor: 0x3a4049, horizonFocus: 0, wind: 0.45, lightning: 0,
  },
  cave: {
    skyTop: 0x020203, skyHorizon: 0x020203, fogColor: 0x030304, fogDensity: 0.03,
    sunDir: [0.2, 0.9, 0.2], sunColor: 0x000000, sunIntensity: 0, sunDisc: 0,
    ambientSky: 0x232738, ambientGround: 0x18120c, ambientIntensity: 0.42, stars: 0, moon: 0,
    exposure: 1.3, tint: [1.06, 0.98, 0.88], contrast: 1.15, saturation: 0.92, vignette: 0.6, lift: 0.004, bloom: 0.85,
    clouds: 0, cloudColor: 0x020203, horizonFocus: 0, wind: 0, lightning: 0,
  },
  storm: {
    skyTop: 0x10161e, skyHorizon: 0x444e58, fogColor: 0x2e3741, fogDensity: 0.019,
    sunDir: [-0.3, 0.6, -0.5], sunColor: 0x8ea0b8, sunIntensity: 1.0, sunDisc: 0,
    ambientSky: 0x5c6c84, ambientGround: 0x22252a, ambientIntensity: 1.2, stars: 0, moon: 0,
    exposure: 1.1, tint: [0.93, 1.0, 1.06], contrast: 1.15, saturation: 0.7, vignette: 0.5, lift: 0.008, bloom: 0.55,
    clouds: 1, cloudColor: 0x2b333e, horizonFocus: 0, wind: 0.9, lightning: 1,
  },
  twilight: {
    skyTop: 0x1b1446, skyHorizon: 0x2b9690, fogColor: 0x243a5a, fogDensity: 0.0115,
    sunDir: [0.6, 0.07, -0.78], sunColor: 0xa690ff, sunIntensity: 1.15, sunDisc: 0.25,
    ambientSky: 0x5c52a8, ambientGround: 0x143232, ambientIntensity: 1.05, stars: 0.6, moon: 0,
    exposure: 1.22, tint: [0.98, 0.98, 1.08], contrast: 1.08, saturation: 1.06, vignette: 0.45, lift: 0.014, bloom: 0.7,
    clouds: 0.4, cloudColor: 0x251b4c, horizonFocus: 0.45, wind: 0.25, lightning: 0,
  },
  blizzard: {
    skyTop: 0xb2bcc6, skyHorizon: 0xd2d8dd, fogColor: 0xc4ccd4, fogDensity: 0.052,
    sunDir: [0.2, 0.6, 0.3], sunColor: 0xe0e8f4, sunIntensity: 0.55, sunDisc: 0,
    ambientSky: 0xd0dcec, ambientGround: 0x8a94a4, ambientIntensity: 1.0, stars: 0, moon: 0,
    exposure: 0.8, tint: [0.95, 1.0, 1.06], contrast: 0.93, saturation: 0.55, vignette: 0.36, lift: 0.03, bloom: 0.3,
    clouds: 1, cloudColor: 0xaeb8c2, horizonFocus: 0, wind: 1, lightning: 0,
  },
  gloom: {
    skyTop: 0x0c100a, skyHorizon: 0x55622a, fogColor: 0x232b18, fogDensity: 0.019,
    sunDir: [0.5, 0.22, 0.6], sunColor: 0xaab868, sunIntensity: 1.15, sunDisc: 0.2,
    ambientSky: 0x566a40, ambientGround: 0x221a10, ambientIntensity: 1.0, stars: 0, moon: 0,
    exposure: 1.15, tint: [0.98, 1.04, 0.88], contrast: 1.18, saturation: 0.76, vignette: 0.6, lift: 0.006, bloom: 0.6,
    clouds: 0.8, cloudColor: 0x11150d, horizonFocus: 0.3, wind: 0.35, lightning: 0,
  },
  dawn: {
    skyTop: 0x293a5e, skyHorizon: 0xe29f90, fogColor: 0x6d6c84, fogDensity: 0.0115,
    sunDir: [0.7, 0.09, 0.6], sunColor: 0xffb696, sunIntensity: 1.9, sunDisc: 0.8,
    ambientSky: 0x7888b0, ambientGround: 0x40343a, ambientIntensity: 0.82, stars: 0.22, moon: 0,
    exposure: 1.0, tint: [1.02, 0.99, 1.02], contrast: 1.04, saturation: 0.96, vignette: 0.38, lift: 0.014, bloom: 0.55,
    clouds: 0.45, cloudColor: 0x4b4a68, horizonFocus: 0.6, wind: 0.2, lightning: 0,
  },
  sunrise: {
    skyTop: 0x4676b6, skyHorizon: 0xffbe5c, fogColor: 0xd6a66a, fogDensity: 0.0075,
    sunDir: [0.55, 0.19, 0.75], sunColor: 0xffd08a, sunIntensity: 3.5, sunDisc: 1,
    ambientSky: 0x9ab4e0, ambientGround: 0x6a5030, ambientIntensity: 0.95, stars: 0, moon: 0,
    exposure: 1.05, tint: [1.06, 1.0, 0.92], contrast: 1.04, saturation: 1.1, vignette: 0.3, lift: 0.01, bloom: 0.85,
    clouds: 0.36, cloudColor: 0xb98c70, horizonFocus: 0.7, wind: 0.2, lightning: 0,
  },
};

const COLOR_KEYS = ['skyTop', 'skyHorizon', 'fogColor', 'sunColor', 'ambientSky', 'ambientGround', 'cloudColor'];
const NUMBER_KEYS = ['fogDensity', 'sunIntensity', 'sunDisc', 'ambientIntensity', 'stars', 'moon', 'exposure', 'contrast',
  'saturation', 'vignette', 'lift', 'bloom', 'clouds', 'horizonFocus', 'wind', 'lightning'];
const GRADE_KEYS = ['tint', 'contrast', 'saturation', 'vignette', 'lift'];
const DEFAULT_PRESET = 'dusk';
let warnedPreset = false;

/**
 * Merge an env description (chapter.env or a partial `env` beat) into a complete flat record.
 * With `env.preset` the preset is the base; without it the previous record is, so partial updates accumulate.
 * @param {object|string} env
 * @param {object} [prev] previously resolved record
 * @returns {object} flat record (see ENV_PRESET_DATA)
 */
export function resolveEnv(env, prev) {
  const src = typeof env === 'string' ? { preset: env } : (env ?? {});
  let base = prev ?? ENV_PRESET_DATA[DEFAULT_PRESET];
  if (src.preset !== undefined) {
    base = ENV_PRESET_DATA[src.preset];
    if (!base) {
      if (!warnedPreset) { console.warn(`[sky] unknown env preset "${src.preset}", using "${DEFAULT_PRESET}"`); warnedPreset = true; }
      base = ENV_PRESET_DATA[DEFAULT_PRESET];
    }
  }
  const out = { ...base };
  for (const key of COLOR_KEYS) if (src[key] !== undefined && src[key] !== null) out[key] = src[key];
  for (const key of NUMBER_KEYS) if (src[key] !== undefined && src[key] !== null) out[key] = Number(src[key]);
  if (Array.isArray(src.sunDir) && src.sunDir.length === 3) out.sunDir = src.sunDir;
  for (const key of GRADE_KEYS) {
    const v = src.grade?.[key] ?? (key === 'tint' ? undefined : src[key]);
    if (v !== undefined && v !== null) out[key] = v;
  }
  return out;
}

const scratchColor = new THREE.Color();
function setColor(target, value) {
  if (Array.isArray(value)) target.setRGB(value[0], value[1], value[2], THREE.SRGBColorSpace);
  else if (value?.isColor) target.copy(value);
  else target.set(value);
  return target;
}

function makeState() {
  const s = { sunDir: new THREE.Vector3(0, 1, 0), tint: new THREE.Vector3(1, 1, 1) };
  for (const key of COLOR_KEYS) s[key] = new THREE.Color();
  for (const key of NUMBER_KEYS) s[key] = 0;
  return s;
}
function writeState(s, flat) {
  for (const key of COLOR_KEYS) setColor(s[key], flat[key]);
  for (const key of NUMBER_KEYS) s[key] = flat[key];
  s.sunDir.set(flat.sunDir[0], flat.sunDir[1], flat.sunDir[2]).normalize();
  s.tint.set(flat.tint[0], flat.tint[1], flat.tint[2]);
}
function copyState(dst, src) {
  for (const key of COLOR_KEYS) dst[key].copy(src[key]);
  for (const key of NUMBER_KEYS) dst[key] = src[key];
  dst.sunDir.copy(src.sunDir); dst.tint.copy(src.tint);
}
function lerpState(dst, a, b, t) {
  for (const key of COLOR_KEYS) dst[key].copy(a[key]).lerp(b[key], t);
  for (const key of NUMBER_KEYS) dst[key] = lerp(a[key], b[key], t);
  dst.sunDir.copy(a.sunDir).lerp(b.sunDir, t).normalize();
  dst.tint.copy(a.tint).lerp(b.tint, t);
}

/** Smoothly blends between resolved environments. `state` holds the current values (Colors, numbers, vectors). */
export class EnvBlend {
  constructor() {
    this.flat = resolveEnv({ preset: DEFAULT_PRESET });
    this.state = makeState(); this.from = makeState(); this.to = makeState();
    writeState(this.state, this.flat); copyState(this.to, this.state);
    this.t = 1; this.dur = 0; this.dirty = true;
  }

  /** Set a new target; dur 0 applies it at once. */
  apply(env, dur = 0) {
    this.flat = resolveEnv(env, this.flat);
    writeState(this.to, this.flat);
    if (dur > 0) { copyState(this.from, this.state); this.t = 0; this.dur = dur; }
    else { copyState(this.state, this.to); this.t = 1; }
    this.dirty = true;
  }

  /** Advance the blend. Returns true when `state` changed since the last call. */
  update(dt) {
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.dur);
      lerpState(this.state, this.from, this.to, easeInOut(this.t));
      this.dirty = true;
    }
    const changed = this.dirty;
    this.dirty = false;
    return changed;
  }
}

/** Keep scene.fog (FogExp2) in sync with an environment state. */
export function syncFog(scene, state) {
  if (!scene) return;
  if (!scene.fog?.isFogExp2) scene.fog = new THREE.FogExp2(0x000000, 0.01);
  scene.fog.color.copy(state.fogColor);
  scene.fog.density = state.fogDensity;
}

const relay = { busy: false, weather: undefined, intensity: 1 };
/**
 * Forward an applyEnv call to the other environment consumers so that calling either G.renderer.applyEnv or
 * G.sky.applyEnv configures everything (fog, grade, sky, lights and weather). Weather is only touched when the
 * env's `weather` field changed since the last call or a preset is applied instantly (chapter start), so a
 * later `weather` beat is not undone by an unrelated env change.
 * @param {'renderer'|'sky'} source the system that received the call
 */
export function relayEnv(source, env, dur) {
  if (relay.busy) return;
  relay.busy = true;
  try {
    if (source !== 'renderer') G.renderer?.applyEnv?.(env, dur);
    if (source !== 'sky') G.sky?.applyEnv?.(env, dur);
    if (env && typeof env === 'object' && env.weather !== undefined) {
      const intensity = env.weatherIntensity ?? 1;
      const hardApply = env.preset !== undefined && !(dur > 0);
      if (hardApply || env.weather !== relay.weather || intensity !== relay.intensity) {
        relay.weather = env.weather; relay.intensity = intensity;
        G.weather?.set?.(env.weather, intensity);
      }
    }
  } finally {
    relay.busy = false;
  }
}

// ---------------------------------------------------------------------------------------------
// Sky dome shader
// ---------------------------------------------------------------------------------------------

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;                       // always on the far plane
}`;

const SKY_FRAG = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform vec3 uTop, uHorizon, uFog, uSunDir, uSunColor, uCloudColor;
uniform float uSunDisc, uSunGlow, uMoon, uStars, uClouds, uHorizonFocus, uFogBand, uTime, uFlash;
uniform vec2 uWind;
uniform sampler2D uNoise;

float hash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float stars(vec3 d) {
  vec3 p = d * 120.0;
  vec3 ip = floor(p);
  vec3 fp = fract(p) - 0.5;
  float rnd = hash31(ip);
  float present = step(0.968, rnd);
  vec3 off = (vec3(hash31(ip + 7.1), hash31(ip + 13.7), hash31(ip + 29.3)) - 0.5) * 0.6;
  float mag = fract(rnd * 97.0);
  float tw = 0.62 + 0.38 * sin(uTime * (0.8 + mag * 3.5) + rnd * 300.0);
  return present * (1.0 - smoothstep(0.0, 0.24, length(fp - off))) * (0.3 + mag * mag * 1.9) * tw;
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float hc = clamp(h, 0.0, 1.0);
  float sunAmt = max(dot(d, uSunDir), 0.0);

  // gradient: the horizon colour is concentrated around the sun's azimuth when uHorizonFocus > 0
  float az = 0.5 + 0.5 * dot(normalize(d.xz + vec2(1e-5)), normalize(uSunDir.xz + vec2(1e-5)));
  float focus = mix(1.0, az * az * az, uHorizonFocus);
  vec3 hor = mix(mix(uTop, uHorizon, 0.2 - 0.12 * uHorizonFocus), uHorizon, focus);
  float inv = 1.0 - hc;
  float inv2 = inv * inv;
  vec3 col = mix(uTop, hor, 0.74 * inv2 * inv2 * inv2 + 0.26 * inv2);

  // clouds on a curved shell, scrolled by wind
  float cover = 0.0;
  if (uClouds > 0.01) {
    vec2 cuv = d.xz / (hc + 0.2);
    vec4 n1 = texture2D(uNoise, cuv * 0.085 + uWind);
    vec4 n2 = texture2D(uNoise, cuv * 0.26 + uWind * 1.9 + 0.37);
    float n = n1.r * 0.68 + n2.g * 0.32;
    float th = mix(0.78, 0.16, uClouds);
    cover = smoothstep(th - 0.1, th + 0.24, n) * smoothstep(-0.02, 0.07, h);
    float body = 0.55 + 0.9 * n2.r * n1.g;
    vec3 cc = uCloudColor * body;
    cc += hor * inv2 * inv2 * 0.5;                                          // horizon light under the deck
    cc += uSunColor * uSunGlow * (pow(sunAmt, 10.0) * 0.55 + pow(sunAmt, 2.0) * 0.06) * (1.25 - cover);   // lit rims
    cc += vec3(0.55, 0.65, 0.9) * uFlash * (0.3 + n * 1.4);
    col = mix(col, cc, cover);
  }
  col += vec3(0.4, 0.5, 0.75) * uFlash * 0.25;

  // stars
  if (uStars > 0.01 && h > 0.0) {
    col += vec3(0.82, 0.9, 1.0) * stars(d) * uStars * 1.6 * (1.0 - cover) * smoothstep(0.0, 0.22, h);
  }

  // sun or moon
  float glow = pow(sunAmt, 420.0) * 1.4 + pow(sunAmt, 48.0) * 0.32 + pow(sunAmt, 7.0) * 0.1;
  float vis = 1.0 - cover * 0.92;
  col += uSunColor * glow * uSunGlow * mix(1.0, 0.45, uMoon) * (1.0 - cover * 0.6);
  if (uSunDisc > 0.001) {
    float size = mix(0.026, 0.04, uMoon);
    float disc = smoothstep(cos(size), cos(size * 0.82), dot(d, uSunDir));
    if (disc > 0.0) {
      vec3 right = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)));
      vec3 up = cross(right, uSunDir);
      vec2 q = vec2(dot(d, right), dot(d, up)) / size;
      float limb = sqrt(max(1.0 - dot(q, q), 0.0));
      float maria = texture2D(uNoise, q * 0.16 + 0.3).r;
      vec3 moonCol = uSunColor * (0.55 + 0.75 * limb) * (0.55 + 0.6 * maria) * smoothstep(-0.9, 0.35, q.x * 0.8 + q.y * 0.3) * 2.6;
      vec3 sunCol = uSunColor * 14.0;
      col += mix(sunCol, moonCol, uMoon) * disc * uSunDisc * vis;
    }
  }

  // lowest band melts into the fog colour so distant terrain has no visible edge
  col = mix(col, uFog, 1.0 - smoothstep(-0.015, uFogBand, h));
  gl_FragColor = vec4(col, 1.0);
}`;

// ---------------------------------------------------------------------------------------------
// Sky system
// ---------------------------------------------------------------------------------------------

/** Shadow settings per quality tier: map size, covered radius (m), PCF radius (texels). */
const SHADOW_TIERS = {
  low: { map: 1024, radius: 28, soft: 1.6 },
  medium: { map: 1536, radius: 36, soft: 2.2 },
  high: { map: 2048, radius: 45, soft: 2.6 },
};
// Env intensities are artist units (1 ≈ a surface shows its albedo); three.js lights are physical (albedo / π).
const LIGHT_UNIT = Math.PI;
const SHADOW_DISTANCE = 110;       // light distance from the frustum centre
const MIN_LIGHT_ELEVATION = 0.3;   // the light never rakes flatter than this (keeps shadows short and stable)

// Readability floor: a shadowless fill light that comes from above the camera's shoulder. Its strength is whatever
// the environment lacks to reach FILL_TARGET (rough ground illuminance in artist units), so dark presets ('night',
// 'cave', 'twilight') stay playable while bright ones are left almost untouched.
const FILL_TARGET = 0.36, FILL_MIN = 0.05, FILL_MAX = 0.42, FILL_GROUND = 0.78;
const LUMA = new THREE.Color();
const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

const _right = new THREE.Vector3(), _up = new THREE.Vector3(), _fwd = new THREE.Vector3();
const _lightDir = new THREE.Vector3(), _center = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * Create the sky system: dome, sun/moon DirectionalLight (shadow frustum follows the focus), HemisphereLight, fog.
 * Adds its objects to G.scene (created when absent) and registers itself as G.sky when that slot is empty.
 * @returns {object} sky — applyEnv(env, dur), update(dt, focusPos), setQuality(tier), strike(), state, sun, hemi,
 *   sunDirection, particleLight, root, dispose()
 */
export function createSky() {
  G.scene ??= new THREE.Scene();
  const blend = new EnvBlend();
  const root = new THREE.Group();
  root.name = 'sky';

  const uniforms = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uFog: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uCloudColor: { value: new THREE.Color() },
    uSunDisc: { value: 1 }, uSunGlow: { value: 1 }, uMoon: { value: 0 }, uStars: { value: 0 }, uClouds: { value: 0 },
    uHorizonFocus: { value: 0 }, uFogBand: { value: 0.08 }, uTime: { value: 0 }, uFlash: { value: 0 },
    uWind: { value: new THREE.Vector2() }, uNoise: { value: getNoiseTexture() },
  };
  const dome = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.ShaderMaterial({
    uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
  }));
  dome.name = 'skyDome';
  dome.frustumCulled = false;
  dome.renderOrder = 1000;          // after all opaque geometry: early-z rejects hidden sky pixels
  dome.matrixAutoUpdate = false;
  root.add(dome);

  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.name = 'sun';
  sun.castShadow = true;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = SHADOW_DISTANCE * 2;
  root.add(sun, sun.target);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  hemi.name = 'ambient';
  root.add(hemi);

  const fill = new THREE.DirectionalLight(0xffffff, 0);
  fill.name = 'fill';
  fill.castShadow = false;
  root.add(fill, fill.target);
  let fillBase = 0;
  G.scene.add(root);

  let tier = SHADOW_TIERS[G.renderer?.quality] ?? SHADOW_TIERS.medium;
  let time = 0, flash = 0, flashTime = -1, nextStrike = 6, thunderIn = -1;
  const offQuality = G.events?.on('quality:changed', ({ tier: t }) => sky.setQuality(t));

  function applyShadowTier() {
    const s = sun.shadow, r = tier.radius;
    s.camera.left = -r; s.camera.right = r; s.camera.top = r; s.camera.bottom = -r;
    s.camera.updateProjectionMatrix();
    s.radius = tier.soft;
    if (s.mapSize.x !== tier.map) {
      s.mapSize.set(tier.map, tier.map);
      s.map?.dispose();
      s.map = null;
    }
  }

  /** Push the blended state into uniforms and lights. */
  function pushState() {
    const s = blend.state;
    uniforms.uTop.value.copy(s.skyTop); uniforms.uHorizon.value.copy(s.skyHorizon);
    uniforms.uSunDir.value.copy(s.sunDir); uniforms.uSunColor.value.copy(s.sunColor); uniforms.uCloudColor.value.copy(s.cloudColor);
    uniforms.uSunDisc.value = s.sunDisc; uniforms.uSunGlow.value = clamp(s.sunIntensity * 0.42, 0, 1.4) * Math.max(s.sunDisc, 0.18);
    uniforms.uMoon.value = s.moon; uniforms.uStars.value = s.stars; uniforms.uClouds.value = s.clouds;
    uniforms.uHorizonFocus.value = s.horizonFocus;
    sun.color.copy(s.sunColor);
    sun.intensity = s.sunIntensity * LIGHT_UNIT;
    const wantShadow = s.sunIntensity > 0.04 || blend.to.sunIntensity > 0.04;
    if (sun.castShadow !== wantShadow) sun.castShadow = wantShadow;
    hemi.color.copy(s.ambientSky); hemi.groundColor.copy(s.ambientGround);
    // fill light: what is missing to the readability floor, in a colour between white and the ambient hue
    const ambient = luma(s.ambientSky) * s.ambientIntensity;
    const direct = luma(s.sunColor) * s.sunIntensity * Math.max(s.sunDir.y, MIN_LIGHT_ELEVATION) * 0.35;   // most of a low sun is shadow
    fillBase = clamp((FILL_TARGET - ambient - direct) / FILL_GROUND, FILL_MIN, FILL_MAX);
    const peak = Math.max(s.ambientSky.r, s.ambientSky.g, s.ambientSky.b, 1e-4);
    fill.color.copy(LUMA.copy(s.ambientSky).multiplyScalar(1 / peak)).lerp(scratchColor.setRGB(1, 0.96, 0.9), 0.62);
    sky.sunDirection.copy(s.sunDir);
    // light that unlit sprites (weather, smoke) should assume
    sky.particleLight.copy(s.ambientSky).multiplyScalar(s.ambientIntensity * 0.9)
      .add(scratchColor.copy(s.sunColor).multiplyScalar(s.sunIntensity * 0.22));
    if (!G.renderer?.applyEnv) syncFog(G.scene, s);        // the renderer owns scene.fog when it exists
  }

  /** The dome's lowest band uses the fog the scene really has, so distant terrain melts into it without a silhouette. */
  function matchSceneFog() {
    const fog = G.scene?.fog;
    const density = fog?.density ?? blend.state.fogDensity;
    uniforms.uFog.value.copy(fog?.color ?? blend.state.fogColor);
    uniforms.uFogBand.value = clamp(density * density * 700, 0.05, 1.2);    // band height grows with optical depth
  }

  /** Centre the shadow frustum ahead of the focus and snap it to shadow texels to stop edge shimmer. */
  function followFocus(focusPos) {
    const cam = G.camera;
    if (focusPos) _center.copy(focusPos); else if (cam) _center.copy(cam.position); else _center.set(0, 0, 0);
    if (cam) {
      cam.getWorldDirection(_fwd);
      _fwd.y = 0;
      if (_fwd.lengthSq() > 1e-6) _center.addScaledVector(_fwd.normalize(), tier.radius * 0.32);
    }
    _lightDir.copy(blend.state.sunDir);
    if (_lightDir.y < MIN_LIGHT_ELEVATION) { _lightDir.y = MIN_LIGHT_ELEVATION; _lightDir.normalize(); }
    if (_lightDir.y > 0.985) { _lightDir.x += 0.12; _lightDir.normalize(); }
    _right.crossVectors(WORLD_UP, _lightDir).normalize();
    _up.crossVectors(_lightDir, _right);
    const texel = (tier.radius * 2) / tier.map;
    const lx = _center.dot(_right), ly = _center.dot(_up);
    _center.addScaledVector(_right, Math.round(lx / texel) * texel - lx).addScaledVector(_up, Math.round(ly / texel) * texel - ly);
    sun.target.position.copy(_center);
    sun.position.copy(_center).addScaledVector(_lightDir, SHADOW_DISTANCE);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
  }

  /** The fill light shines from above and slightly beside the camera onto what the camera looks at. */
  function aimFill(focusPos) {
    const cam = G.camera;
    if (!cam) return;
    cam.getWorldDirection(_fwd);
    _fwd.y = 0;
    if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, 1); else _fwd.normalize();
    _right.crossVectors(_fwd, WORLD_UP);
    if (focusPos) fill.target.position.copy(focusPos); else fill.target.position.copy(cam.position).addScaledVector(_fwd, 5);
    fill.position.copy(fill.target.position).addScaledVector(_fwd, -22).addScaledVector(_right, -14);
    fill.position.y += 34;
    fill.target.updateMatrixWorld();
    fill.updateMatrixWorld();
  }

  /** Storm lightning: double-pulse sky flash, ambient spike and delayed thunder. */
  function updateLightning(dt) {
    const rate = blend.state.lightning;
    if (rate > 0.01 && flashTime < 0) {
      nextStrike -= dt * rate;
      if (nextStrike <= 0) sky.strike();
    }
    if (flashTime >= 0) {
      flashTime += dt;
      const a = Math.exp(-flashTime * 14), b = flashTime > 0.16 ? Math.exp(-(flashTime - 0.16) * 9) * 0.75 : 0;
      flash = Math.max(a, b);
      if (flashTime > 0.9) { flashTime = -1; flash = 0; }
    }
    if (thunderIn >= 0) {
      thunderIn -= dt;
      if (thunderIn < 0) G.audio?.playSfx?.('thunder', { vol: 0.9 });
    }
    uniforms.uFlash.value = flash;
  }

  const sky = {
    root, dome, sun, hemi, fill,
    /** Current blended environment (THREE.Color / number / Vector3 fields, see ENV_PRESET_DATA). Read-only. */
    state: blend.state,
    /** Unit vector toward the sun or moon. */
    sunDirection: new THREE.Vector3(0, 1, 0),
    /** Approximate incoming light for unlit sprites (linear colour, may exceed 1). */
    particleLight: new THREE.Color(1, 1, 1),
    /** 0..1 strength of the current lightning flash. */
    get flash() { return flash; },

    /**
     * Blend sky, lights and fog toward an environment. Also forwards to G.renderer (grade) and G.weather.
     * @param {object|string} env chapter env, partial override or preset name
     * @param {number} [dur] seconds
     */
    applyEnv(env, dur = 0) {
      blend.apply(env, dur);
      if (dur <= 0) pushState();
      relayEnv('sky', env, dur);
    },

    /**
     * Per-frame update.
     * @param {number} dt seconds
     * @param {THREE.Vector3} [focusPos] centre of interest (player position) for the shadow frustum
     */
    update(dt, focusPos) {
      if (root.parent !== G.scene && G.scene) G.scene.add(root);
      time += dt;
      if (blend.update(dt)) pushState();
      matchSceneFog();
      const s = blend.state;
      const speed = 0.0012 + s.wind * 0.006;
      uniforms.uWind.value.x = (uniforms.uWind.value.x + dt * speed) % 1;
      uniforms.uWind.value.y = (uniforms.uWind.value.y + dt * speed * 0.45) % 1;
      uniforms.uTime.value = time % 1000;
      updateLightning(dt);
      hemi.intensity = (s.ambientIntensity + flash * 2.2) * LIGHT_UNIT;
      fill.intensity = fillBase * LIGHT_UNIT;
      aimFill(focusPos);
      if (sun.castShadow || s.sunIntensity > 0) followFocus(focusPos);
    },

    /** Change shadow resolution and range for a quality tier ('low' | 'medium' | 'high'). */
    setQuality(name) {
      tier = SHADOW_TIERS[name] ?? SHADOW_TIERS.medium;
      applyShadowTier();
    },

    /** Trigger one lightning strike (flash + thunder) now. */
    strike() {
      flashTime = 0;
      nextStrike = 5 + Math.random() * 9;
      thunderIn = 0.25 + Math.random() * 1.1;
    },

    dispose() {
      offQuality?.();
      root.removeFromParent();
      dome.geometry.dispose(); dome.material.dispose();
      sun.shadow.map?.dispose(); sun.dispose(); hemi.dispose(); fill.dispose();
      if (G.sky === sky) G.sky = null;
    },
  };

  applyShadowTier();
  pushState();
  matchSceneFog();
  followFocus(null);
  G.sky ??= sky;
  return sky;
}
