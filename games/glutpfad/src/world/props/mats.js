// Prop materials: vertex-coloured clones of the shared materials with optional wind animation, grass distance fade
// and vertex-driven glow. One shared set of uniforms animates every material.
import * as THREE from '../../three.js';
import { getMaterial } from '../../render/materials.js';

/** Uniforms shared by all wind-animated prop materials. */
export const propUniforms = {
  uTime: { value: 0 },
  uWind: { value: 0.6 },                              // global wind strength 0..1.5
  uWindDir: { value: new THREE.Vector2(0.8, 0.6) },   // world XZ direction (normalised)
  uGrassFade: { value: new THREE.Vector3(34, 52, 10) },   // fade start, fade end, per-patch random spread (metres)
};

/**
 * key → definition. base: shared material to clone · boost: colour multiplier (leaves headroom so vertex colours can
 * brighten a textured surface) · wind: vertex animation kind · glow: emissive strength driven by the aGlow attribute.
 */
const DEFS = {
  veg: { base: 'leaf', boost: 1, wind: 'tree', glow: 1.5 },
  grass: { base: 'leaf', boost: 1, wind: 'grass' },
  rock: { base: 'rock', boost: 1.9 },
  stone: { base: 'stone_wall', boost: 1.7, glow: 3 },
  wood: { base: 'wood', boost: 1.7 },
  thatch: { base: 'thatch', boost: 1.5 },
  metal: { base: 'dark_metal', boost: 1 },
  cloth: { base: 'cloth', boost: 1, wind: 'cloth' },
  snow: { base: 'snow', boost: 1 },
  plaster: { base: 'snow', boost: 1 },
  ice: { base: 'ice', boost: 1 },
  crystal: { base: 'crystal', boost: 1, glow: 2.6, noEmissive: true },
  ember: { base: 'ember', shared: true },
  glow: { basic: true, boost: 2.4 },
};

/** Material keys understood by propMaterial(). */
export const PROP_MATERIALS = Object.keys(DEFS);

const WIND_PARS = /* glsl */`
  uniform float uTime;
  uniform float uWind;
  uniform vec2 uWindDir;
  uniform vec3 uGrassFade;
  attribute float aWind;
`;

/** Shared prologue: instance origin, wind direction in local space, phase. */
const WIND_SETUP = /* glsl */`
  #ifdef USE_INSTANCING
    vec3 wOrg = vec3(instanceMatrix[3]);
    vec3 wAxisX = vec3(instanceMatrix[0]), wAxisZ = vec3(instanceMatrix[2]);
    vec2 wLoc = vec2(dot(wAxisX.xz, uWindDir), dot(wAxisZ.xz, uWindDir)) / max(length(wAxisX), 1e-4);
  #else
    vec3 wOrg = floor(position * 0.25) * 4.0;
    vec2 wLoc = uWindDir;
  #endif
  float wPh = wOrg.x * 0.37 + wOrg.z * 0.23;
  float wGust = 0.45 + 0.55 * sin(uTime * 0.27 + wPh * 0.09) * sin(uTime * 0.11 + wPh * 0.05 + 1.3);
  float wAmt = aWind * uWind * (0.55 + 0.45 * wGust);
`;

const WIND_BODY = {
  tree: /* glsl */`
    float wSway = sin(uTime * 1.05 + wPh) + 0.45 * sin(uTime * 2.2 + wPh * 1.7);
    float wFlut = sin(uTime * 3.9 + position.x * 2.9 + position.z * 2.3 + position.y * 1.7 + wPh);
    transformed.xz += wLoc * (wSway * 0.13 + wFlut * 0.035) * wAmt;
    transformed.y += wFlut * 0.02 * wAmt;
  `,
  grass: /* glsl */`
    float wSway = sin(uTime * 1.6 + wPh + position.x * 0.9) + 0.5 * sin(uTime * 3.1 + wPh * 1.3 + position.z * 1.1);
    transformed.xz += wLoc * (0.1 + wSway * 0.12) * wAmt;
    transformed.y -= abs(wSway) * 0.03 * wAmt;
    #ifdef USE_INSTANCING
      float gDist = distance(cameraPosition.xz, wOrg.xz);
      float gRand = fract(sin(dot(wOrg.xz, vec2(12.9898, 78.233))) * 43758.5453);
      transformed *= 1.0 - smoothstep(uGrassFade.x, uGrassFade.y, gDist + gRand * uGrassFade.z);
    #endif
  `,
  cloth: /* glsl */`
    float wWave = sin(uTime * 2.6 + position.y * 2.4 + position.x * 1.3 + position.z * 1.3)
      + 0.5 * sin(uTime * 4.7 + position.y * 4.1 + position.x * 2.1);
    transformed += normal * wWave * 0.11 * wAmt;
  `,
};

function inject(mat, key, def) {
  const glowK = { value: def.glow ?? 0 };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, propUniforms, { uGlowK: glowK });
    let vs = shader.vertexShader, fs = shader.fragmentShader;
    const vPars = (def.wind ? WIND_PARS : '') + (def.glow ? 'attribute float aGlow;\nvarying float vGlow;\n' : '');
    vs = vs.replace('#include <common>', `#include <common>\n${vPars}`);
    let body = '#include <begin_vertex>\n';
    if (def.wind) body += WIND_SETUP + WIND_BODY[def.wind];
    if (def.glow) body += 'vGlow = aGlow;\n';
    vs = vs.replace('#include <begin_vertex>', body);
    if (def.wind === 'grass') {
      // blades are lit like the ground they stand on, identically from both sides
      vs = vs.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = vec3(0.0, 1.0, 0.0);');
      fs = fs.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);\nnonPerturbedNormal = normal;');
    }
    if (def.glow) {
      fs = fs.replace('#include <common>', '#include <common>\nuniform float uGlowK;\nvarying float vGlow;');
      fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vGlow * uGlowK);');
    }
    shader.vertexShader = vs;
    shader.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => `glutpfad-prop-${key}`;
}

const cache = new Map();

/**
 * Shared prop material by key (see PROP_MATERIALS). Materials are cached for the lifetime of the page.
 * @param {string} key
 * @returns {THREE.Material}
 */
export function propMaterial(key) {
  let mat = cache.get(key);
  if (mat) return mat;
  const def = DEFS[key] ?? DEFS.rock;
  if (def.shared) return getMaterial(def.base);
  if (def.basic) {
    mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.color.setScalar(def.boost);
  } else {
    mat = getMaterial(def.base).clone();
    mat.vertexColors = true;
    mat.color.setScalar(def.boost);
    if (def.noEmissive) mat.emissive.setScalar(0);
    if (def.wind || def.glow) inject(mat, key, def);
  }
  mat.name = `prop:${key}`;
  cache.set(key, mat);
  return mat;
}

/** Free the cached prop materials (the shared textures stay with the render module). */
export function disposePropMaterials() {
  for (const mat of cache.values()) mat.dispose();
  cache.clear();
}
