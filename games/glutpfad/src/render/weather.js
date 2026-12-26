// Camera-following weather volumes. Every layer is one instanced-quad draw call whose particles live entirely
// in the vertex shader: a fixed random cloud wrapped (mod) around the camera, so nothing ever respawns or pops.
// createWeather() → G.weather.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp } from '../core/util.js';
import { getNoiseTexture } from './materials.js';

const SHAPE = { soft: 0, glow: 1, streak: 2, flake: 3, puff: 4, leaf: 5 };
/** Largest apparent size (tangent) per shape: nothing may balloon in front of the lens. */
const MAX_ANGLE = { glow: 0.034, flake: 0.012, soft: 0.014, leaf: 0.045 };
const WIND_DIR = new THREE.Vector3(0.93, 0, 0.37);
const FADE_RATE = 0.55;            // level change per second (≈ 2 s crossfade)

/**
 * Layers per weather kind. box: wrap volume (m) · size: [min,max] sprite size (m) · fall: base velocity (m/s) ·
 * wind: extra speed along the wind at env.wind = 1 · sway: wander amplitude (m) · streak: seconds of motion blur ·
 * ground: volume hugs the ground instead of surrounding the camera · lit: 1 = shaded by scene light, 0 = emissive.
 */
const KINDS = {
  ash: [
    { count: 520, box: [20, 12, 20], size: [0.03, 0.075], fall: [0.15, -0.55, 0.05], wind: 1.3, sway: 0.9, swayFreq: 0.7,
      shape: 'flake', color: 0xa49e98, alpha: 0.8, lit: 1, spin: 1.2 },
    { count: 60, box: [20, 10, 20], size: [0.09, 0.17], fall: [0.1, -0.35, 0.05], wind: 1.1, sway: 1.1, swayFreq: 0.9,
      shape: 'glow', color: 0xff6a22, bright: 2.8, alpha: 0.9, lit: 0, blink: 1 },
  ],
  rain: [
    { count: 1500, box: [18, 14, 18], size: [0.02, 0.034], fall: [0, -19, 0], wind: 7, sway: 0, swayFreq: 0,
      shape: 'streak', streak: 0.045, color: 0xb9c8d8, alpha: 0.42, lit: 1 },
  ],
  snow: [
    { count: 1100, box: [20, 12, 20], size: [0.04, 0.09], fall: [0, -1.25, 0], wind: 3.2, sway: 0.65, swayFreq: 0.8,
      shape: 'soft', color: 0xeef3fa, alpha: 0.95, lit: 1 },
  ],
  blizzard: [
    { count: 2300, box: [16, 10, 16], size: [0.05, 0.13], fall: [0, -2.6, 0], wind: 13, sway: 0.5, swayFreq: 2.2,
      shape: 'streak', streak: 0.02, color: 0xffffff, alpha: 0.85, lit: 1 },
    { count: 46, box: [30, 6, 30], size: [5, 9], fall: [0, 0, 0], wind: 9, sway: 1.2, swayFreq: 0.6,
      shape: 'puff', color: 0xf4f8fc, alpha: 0.26, lit: 1, ground: true },
  ],
  fireflies: [
    { count: 90, box: [28, 5, 28], size: [0.18, 0.32], fall: [0, 0, 0], wind: 0.2, sway: 1.7, swayFreq: 0.55,
      shape: 'glow', color: 0xc6f25a, bright: 3.4, alpha: 1, lit: 0, blink: 1, ground: true },
  ],
  mist: [
    { count: 28, box: [50, 4.5, 50], size: [8, 14], fall: [0.22, 0, 0.1], wind: 1.2, sway: 1.5, swayFreq: 0.12,
      shape: 'puff', color: 0xe2e8ec, alpha: 0.26, lit: 1, ground: true },
  ],
  embers: [
    { count: 240, box: [20, 11, 20], size: [0.1, 0.22], fall: [0.1, 1.15, 0.05], wind: 1.0, sway: 1.3, swayFreq: 1.1,
      shape: 'glow', color: 0xff7a26, bright: 3.6, alpha: 1, lit: 0, blink: 0.6 },
  ],
  leaves: [
    { count: 170, box: [22, 11, 22], size: [0.16, 0.28], fall: [0.2, -0.95, 0.1], wind: 3.6, sway: 1.5, swayFreq: 0.9,
      shape: 'leaf', color: 0x9a6c34, alpha: 0.95, lit: 1, spin: 1.6, tumble: 1 },
  ],
  spores: [
    { count: 300, box: [22, 8, 22], size: [0.1, 0.2], fall: [0.03, 0.12, 0.02], wind: 0.4, sway: 0.9, swayFreq: 0.35,
      shape: 'glow', color: 0x8cffd2, bright: 1.9, alpha: 0.9, lit: 0, blink: 0.4, ground: true },
  ],
};

const VERT = /* glsl */`
attribute vec4 aSeed;
attribute float aRank;
uniform vec3 uBox, uCenter, uOffset, uVel;
uniform vec2 uSize;
uniform float uTime, uSway, uSwayFreq, uStreak, uLevel, uSpin, uTumble, uBlink, uGroundY, uGroundFade, uFogDensity, uMinAngle, uMaxAngle;
varying vec2 vUv;
varying float vAlpha, vSeed, vFog;
void main() {
  float ph = aSeed.w * 6.2831853;
  vec3 sw = vec3(sin(uTime * uSwayFreq * (0.6 + aSeed.x) + ph),
                 sin(uTime * uSwayFreq * 0.7 * (0.5 + aSeed.y) + ph * 1.7) * 0.5,
                 cos(uTime * uSwayFreq * (0.6 + aSeed.z) + ph * 2.3)) * uSway;
  vec3 p = mod(aSeed.xyz * uBox + uOffset + sw - uCenter + 0.5 * uBox, uBox) - 0.5 * uBox;
  vec3 e = abs(p) / (0.5 * uBox);
  float edge = (1.0 - smoothstep(0.72, 1.0, max(e.x, e.z))) * (1.0 - smoothstep(0.8, 1.0, e.y));
  vec3 world = p + uCenter;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  // never thinner than about one pixel, whatever the distance
  float size = max(mix(uSize.x, uSize.y, fract(aSeed.w * 7.31)), -mv.z * uMinAngle);
  size = min(size, -mv.z * uMaxAngle);        // glow sprites must not balloon when they drift past the camera
  vec2 corner = position.xy;
#ifdef STREAK
  vec3 tail = mat3(viewMatrix) * uVel * uStreak;
  vec2 axis = normalize(tail.xy + vec2(0.0, 1e-4));
  mv.xyz += tail * (corner.y + 0.5);
  mv.xy += vec2(axis.y, -axis.x) * corner.x * size + axis * corner.y * size;
#else
  float a = uSpin * (uTime * (0.5 + aSeed.x) + ph);
  float c = cos(a), s = sin(a);
  corner.x *= mix(1.0, cos(uTime * (1.5 + aSeed.y * 2.0) + ph * 3.0), uTumble);
  mv.xy += vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y) * size;
#endif
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  float blink = mix(1.0, smoothstep(-0.2, 0.7, sin(uTime * (0.7 + aSeed.y * 1.3) + ph * 5.0)), uBlink);
  float ground = mix(1.0, smoothstep(uGroundY - 0.4, uGroundY + 2.2, world.y + position.y * size), uGroundFade);
  vAlpha = edge * blink * ground * smoothstep(0.25, 1.3, dist) * smoothstep(0.0, 0.12, uLevel - aRank);
  vFog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  vUv = position.xy;
  vSeed = aSeed.w;
}`;

const FRAG = /* glsl */`
uniform vec3 uColor, uLight, uFogColor;
uniform float uAlpha, uLit;
uniform sampler2D uNoise;
varying vec2 vUv;
varying float vAlpha, vSeed, vFog;
void main() {
  float r = length(vUv) * 2.0;
  vec3 col = uColor;
  float a;
#if SHAPE == 0
  a = 1.0 - smoothstep(0.15, 1.0, r);
#elif SHAPE == 1
  float core = max(1.0 - r, 0.0);
  a = core * core * 0.55 + pow(core, 6.0) * 1.6;
#elif SHAPE == 2
  a = (1.0 - abs(vUv.x) * 2.0) * (1.0 - smoothstep(0.2, 0.5, abs(vUv.y))) * (0.35 + 0.65 * (0.5 - vUv.y));
#elif SHAPE == 3
  float ang = atan(vUv.y, vUv.x);
  a = 1.0 - smoothstep(0.35, 0.95, r * (1.0 + 0.3 * sin(ang * 2.0 + vSeed * 40.0) + 0.1 * sin(ang * 5.0 + vSeed * 90.0)));
  col *= 0.7 + 0.5 * fract(vSeed * 19.3);
#elif SHAPE == 4
  float n = texture2D(uNoise, vUv * 0.42 + vSeed * vec2(3.1, 1.7)).r;
  a = 1.0 - smoothstep(0.0, 1.0, r);
  a = a * a * (0.35 + n * 1.1);
#else
  vec2 q = vUv * 2.0;
  float w = 0.52 * (1.0 - q.y * q.y);
  a = 1.0 - smoothstep(w - 0.14, w, abs(q.x));
  col *= mix(vec3(0.62, 0.5, 0.3), vec3(1.25, 0.95, 0.5), fract(vSeed * 13.7)) * (0.75 + 0.25 * smoothstep(0.0, 0.1, abs(q.x)));
#endif
  col = mix(col, col * uLight, uLit);
#ifdef ADDITIVE
  col *= 1.0 - vFog;
#else
  col = mix(col, uFogColor, vFog * 0.85);
#endif
  gl_FragColor = vec4(col, clamp(a * vAlpha * uAlpha, 0.0, 1.0));
}`;

const _fwd = new THREE.Vector3(), _pos = new THREE.Vector3();
/** Colour of drifting leaves where they do not come from ordinary autumn trees, by biome. */
const LEAF_COLOR = { grove: 0xb4c4cc, forest: 0x5c6a3c, marsh: 0x6c6a3a };
const FALLBACK_LIGHT = new THREE.Color(0.8, 0.8, 0.8);

/**
 * Create the weather system. Adds its root to G.scene (created when absent) and registers itself as G.weather
 * when that slot is empty.
 * @returns {object} weather — set(kind, intensity), update(dt, focusPos), setWind(w), kind, intensity, root, dispose()
 */
export function createWeather() {
  G.scene ??= new THREE.Scene();
  const root = new THREE.Group();
  root.name = 'weather';
  G.scene.add(root);

  const quad = new THREE.PlaneGeometry(1, 1);
  const byKind = new Map();          // kind → [layer]
  const layers = [];                 // every built layer (flat, iterated per frame)
  const shared = { uTime: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) }, uFogColor: { value: new THREE.Color() },
    uFogDensity: { value: 0 }, uGroundY: { value: 0 }, uNoise: { value: getNoiseTexture() } };
  let time = 0, wind = 0.3, splashTimer = 0;

  function buildLayer(cfg) {
    const count = Math.max(8, Math.round(cfg.count * (G.renderer?.tier?.particles ?? 1)));
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    const seeds = new Float32Array(count * 4), ranks = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      seeds[i * 4] = Math.random(); seeds[i * 4 + 1] = Math.random(); seeds[i * 4 + 2] = Math.random(); seeds[i * 4 + 3] = Math.random();
      ranks[i] = i / count;
    }
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    geo.setAttribute('aRank', new THREE.InstancedBufferAttribute(ranks, 1));
    geo.instanceCount = 0;

    const additive = cfg.lit === 0;
    const defines = { SHAPE: SHAPE[cfg.shape] };
    if (cfg.shape === 'streak') defines.STREAK = 1;
    if (additive) defines.ADDITIVE = 1;
    const uniforms = {
      ...shared,
      uBox: { value: new THREE.Vector3().fromArray(cfg.box) }, uCenter: { value: new THREE.Vector3() },
      uOffset: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() },
      uSize: { value: new THREE.Vector2(cfg.size[0], cfg.size[1]) },
      uSway: { value: cfg.sway ?? 0 }, uSwayFreq: { value: cfg.swayFreq ?? 0 }, uStreak: { value: cfg.streak ?? 0 },
      uLevel: { value: 0 }, uSpin: { value: cfg.spin ?? 0 }, uTumble: { value: cfg.tumble ?? 0 }, uBlink: { value: cfg.blink ?? 0 },
      uGroundFade: { value: cfg.shape === 'puff' ? 1 : 0 }, uMinAngle: { value: cfg.shape === 'puff' ? 0 : 0.0024 },
      uMaxAngle: { value: MAX_ANGLE[cfg.shape] ?? 1e3 },
      uColor: { value: new THREE.Color(cfg.color).multiplyScalar(cfg.bright ?? 1) },
      uAlpha: { value: cfg.alpha }, uLit: { value: cfg.lit },
    };
    const material = new THREE.ShaderMaterial({
      uniforms, defines, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false, fog: false,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    mesh.visible = false;
    root.add(mesh);
    const layer = { kind: '', cfg, count, mesh, uniforms, level: 0, target: 0 };
    layers.push(layer);
    return layer;
  }

  function layersOf(kind) {
    let list = byKind.get(kind);
    if (!list) {
      list = KINDS[kind].map(buildLayer);
      for (const layer of list) layer.kind = kind;
      byKind.set(kind, list);
    }
    return list;
  }

  /** A few ground splashes around the focus while it rains. */
  function rainSplashes(dt, level, focus) {
    splashTimer += dt * 14 * level;
    while (splashTimer >= 1) {
      splashTimer -= 1;
      const ang = Math.random() * Math.PI * 2, d = 2 + Math.random() * 9;
      _pos.set(focus.x + Math.sin(ang) * d, focus.y, focus.z + Math.cos(ang) * d);
      const y = G.level?.heightAt?.(_pos.x, _pos.z);
      if (Number.isFinite(y)) _pos.y = y;
      _pos.y += 0.05;
      G.fx?.burst?.('splash', _pos, { count: 3, scale: 0.4, plain: true });
    }
  }

  const weather = {
    root,
    /** Active (target) weather kind and intensity. */
    kind: 'none',
    intensity: 0,

    /**
     * Crossfade to a weather kind (WEATHER in schema.js). Unknown kinds behave like 'none'.
     * @param {string} kind @param {number} [intensity] 0..1.5
     */
    set(kind, intensity = 1) {
      const known = Object.hasOwn(KINDS, kind);
      weather.kind = known ? kind : 'none';
      weather.intensity = known ? clamp(intensity, 0, 1.5) : 0;
      for (const layer of layers) layer.target = 0;
      if (known && weather.intensity > 0) {
        for (const layer of layersOf(kind)) {
          layer.target = weather.intensity;
          if (kind === 'leaves') layer.uniforms.uColor.value.set(LEAF_COLOR[G.level?.biome] ?? layer.cfg.color);
        }
      }
    },

    /** Build the layers of these kinds unseen, so that a change of weather needs no new shader. */
    prepare(kinds) { for (const kind of kinds) if (Object.hasOwn(KINDS, kind)) layersOf(kind); },

    /** Wind strength 0..1 used when no sky system provides one. */
    setWind(w) { wind = clamp(w, 0, 1); },

    /**
     * Per-frame update.
     * @param {number} dt seconds
     * @param {THREE.Vector3} [focusPos] player position (ground reference); the volumes follow the camera
     */
    update(dt, focusPos) {
      if (root.parent !== G.scene && G.scene) G.scene.add(root);
      const cam = G.camera;
      if (!cam) return;
      time = (time + dt) % 3600;
      shared.uTime.value = time;
      shared.uLight.value.copy(G.sky?.particleLight ?? FALLBACK_LIGHT).multiplyScalar(1.5);   // airborne flecks catch the light
      const fog = G.scene?.fog;
      if (fog) { shared.uFogColor.value.copy(fog.color); shared.uFogDensity.value = fog.density ?? 0; }
      const groundY = focusPos ? focusPos.y : cam.position.y - 2;
      shared.uGroundY.value = groundY;
      const w = G.sky?.state?.wind ?? wind;
      cam.getWorldDirection(_fwd);
      _fwd.y = 0;
      if (_fwd.lengthSq() > 1e-6) _fwd.normalize();

      for (const layer of layers) {
        const cfg = layer.cfg, uniforms = layer.uniforms, mesh = layer.mesh;
        if (layer.level !== layer.target) {
          const step = FADE_RATE * dt * Math.max(1, layer.target);
          layer.level = layer.level < layer.target ? Math.min(layer.target, layer.level + step) : Math.max(layer.target, layer.level - step);
        }
        const on = layer.level > 0.004;
        if (mesh.visible !== on) mesh.visible = on;
        if (!on) continue;
        const box = uniforms.uBox.value;
        const vel = uniforms.uVel.value.set(cfg.fall[0], cfg.fall[1], cfg.fall[2]).addScaledVector(WIND_DIR, cfg.wind * w);
        const off = uniforms.uOffset.value.addScaledVector(vel, dt);
        off.x %= box.x; off.y %= box.y; off.z %= box.z;
        const c = uniforms.uCenter.value.copy(cam.position).addScaledVector(_fwd, box.z * 0.3);
        c.y = cfg.ground ? groundY + box.y * 0.5 - 0.4 : cam.position.y + box.y * 0.12;
        uniforms.uLevel.value = Math.min(layer.level, 1);
        uniforms.uAlpha.value = cfg.alpha * Math.max(1, layer.level);
        mesh.geometry.instanceCount = Math.min(layer.count, Math.ceil(layer.count * Math.min(1, layer.level + 0.15)));
        if (layer.kind === 'rain' && focusPos) rainSplashes(dt, Math.min(layer.level, 1), focusPos);
      }
    },

    dispose() {
      for (const layer of layers) { layer.mesh.geometry.dispose(); layer.mesh.material.dispose(); }
      layers.length = 0;
      byKind.clear();
      quad.dispose();
      root.removeFromParent();
      if (G.weather === weather) G.weather = null;
    },
  };

  G.weather ??= weather;
  return weather;
}
