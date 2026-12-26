// Prop materials: vertex-coloured clones of the shared materials with optional wind animation, grass distance fade
// and vertex-driven glow. One shared set of uniforms animates every material.
import * as THREE from '../../three.js';
import { getMaterial } from '../../render/materials.js';
import { uSight, SIGHT_PARS, sightBody } from '../../render/sight.js';

/** Uniforms shared by all wind-animated prop materials. */
export const propUniforms = {
  uTime: { value: 0 },
  uWind: { value: 0.6 },                              // global wind strength 0..1.5
  uWindDir: { value: new THREE.Vector2(0.8, 0.6) },   // world XZ direction (normalised)
  uFadeNear: { value: new THREE.Vector3(26, 40, 8) },    // fade start, fade end, per-instance random spread (metres)
  uFadeMid: { value: new THREE.Vector3(52, 68, 8) },  // end distance follows the quality tier (props.js)
  uSight,                                             // see render/sight.js
};

/** Distance beyond which instances of the 'near' fading materials are fully gone. */
export const NEAR_FADE_START = 26, NEAR_FADE_END = 40;

/**
 * key → definition. base: shared material to clone · boost: colour multiplier (leaves headroom so vertex colours can
 * brighten a textured surface) · wind: vertex animation kind · leafy: foliage (see LEAF_SHIFT) gets a ragged rim · glow: emissive strength driven by the aGlow attribute.
 */
const DEFS = {
  veg: { base: 'leaf', boost: 1.35, wind: 'tree', glow: 1.5, leafy: true },
  vegMid: { base: 'leaf', boost: 1.35, wind: 'tree', glow: 1.5, leafy: true, fade: 'uFadeMid' },
  grass: { lambert: true, wind: 'grass', fade: 'uFadeNear' },
  rock: { base: 'rock', boost: 2.9 },
  rockMid: { base: 'rock', boost: 2.9, fade: 'uFadeMid' },
  stone: { base: 'stone_wall', boost: 2.3, glow: 3 },
  wood: { base: 'wood', boost: 2.1 },
  thatch: { base: 'thatch', boost: 1.5 },
  metal: { base: 'dark_metal', boost: 1 },
  cloth: { base: 'cloth', boost: 1, wind: 'cloth' },
  snow: { base: 'snow', boost: 1 },
  plaster: { base: 'snow', boost: 1 },
  ice: { base: 'ice', boost: 1 },
  crystal: { base: 'crystal', boost: 1, glow: 2.6, noEmissive: true },
  ember: { base: 'ember', shared: true },
  item: { plain: true, glow: 2.6 },
  glow: { basic: true, boost: 2.4 },
};

const WIND_PARS = /* glsl */`
  uniform float uTime;
  uniform float uWind;
  uniform vec2 uWindDir;
  attribute float aWind;
`;

/** Shrinks instances to nothing between two distances, each with its own random offset, so nothing pops. */
const fadeChunk = (uniform, near) => /* glsl */`
  #ifdef USE_INSTANCING
    vec3 fOrg = vec3(modelMatrix * vec4(vec3(instanceMatrix[3]), 1.0));
    float fDist = distance(cameraPosition.xz, fOrg.xz);
    float fRand = fract(sin(dot(fOrg.xz, vec2(12.9898, 78.233))) * 43758.5453);
    float fScale = 1.0 - smoothstep(${uniform}.x, ${uniform}.y, fDist + fRand * ${uniform}.z);
    ${near ? `fScale *= smoothstep(${near}, fDist);` : ''}      // plants at the lens duck away
    transformed *= fScale;
  #endif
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
  `,
  cloth: /* glsl */`
    float wWave = sin(uTime * 2.6 + position.y * 2.4 + position.x * 1.3 + position.z * 1.3)
      + 0.5 * sin(uTime * 4.7 + position.y * 4.1 + position.x * 2.1);
    transformed += normal * wWave * 0.11 * wAmt;
  `,
};

/** Foliage is marked by shifting its u coordinate by this whole number of texture repeats (invisible to the texture). */
export const LEAF_SHIFT = 128;

/** Cuts leaf-shaped notches into the rim of a crown, so the smooth blobs below it do not show in the silhouette. */
const LEAFY_RIM = /* glsl */`
  #include <map_fragment>
  if (vMapUv.x > 64.0) {
    float lRim = abs(dot(normalize(vNormal), normalize(vViewPosition)));
    if (sampledDiffuseColor.g + lRim * 1.5 < 0.62) discard;
  }
`;

/** Light that comes through leaves and blades when one looks toward sun or moon, and a faint glow on their lee side. */
const TRANSLUCENT = (grass) => /* glsl */`
  #include <emissivemap_fragment>
  #if NUM_DIR_LIGHTS > 0
  ${grass ? '' : 'if (vMapUv.x > 64.0)'} {
    float tThrough = max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0);
    float tLee = ${grass ? '0.0' : 'max(-dot(normalize(vNormal), directionalLights[0].direction), 0.0)'};
    totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * vec3(0.36, 0.38, 0.14) * (tThrough * tThrough * tThrough * ${grass ? '0.55' : '0.9'} + tLee * 0.3);
  }
  #endif
`;

function inject(mat, def) {
  const glowK = { value: def.glow ?? 0 };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, propUniforms, { uGlowK: glowK });
    let vs = shader.vertexShader, fs = shader.fragmentShader;
    const vPars = (def.wind ? WIND_PARS : '') + (def.fade ? `uniform vec3 ${def.fade};\n` : '')
      + (def.glow ? 'attribute float aGlow;\nvarying float vGlow;\n' : '');
    vs = vs.replace('#include <common>', `#include <common>\n${vPars}`);
    let body = '#include <begin_vertex>\n';
    if (def.wind) body += WIND_SETUP + WIND_BODY[def.wind];
    if (def.fade) body += fadeChunk(def.fade, def.wind === 'grass' ? '1.0, 3.2' : def.leafy ? '1.3, 2.8' : null);
    if (def.glow) body += 'vGlow = aGlow;\n';
    vs = vs.replace('#include <begin_vertex>', body);
    if (def.wind === 'grass') {
      // blades are lit like the ground they stand on, identically from both sides
      vs = vs.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = vec3(0.0, 1.0, 0.0);');
      fs = fs.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);\nnonPerturbedNormal = normal;');
    }
    if (def.leafy) fs = fs.replace('#include <map_fragment>', LEAFY_RIM);
    if (def.leafy || def.wind === 'grass') fs = fs.replace('#include <emissivemap_fragment>', TRANSLUCENT(def.wind === 'grass'));
    if (def.glow) {
      fs = fs.replace('#include <common>', '#include <common>\nuniform float uGlowK;\nvarying float vGlow;');
      fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vGlow * uGlowK);');
    }
    if (def.wind !== 'grass') {
      fs = fs.replace('#include <common>', `#include <common>\n${SIGHT_PARS}`).replace('#include <clipping_planes_fragment>', sightBody(def.leafy ? '0.9, 3.4' : '0.3, 1.5', 0.06));
    }
    shader.vertexShader = vs;
    shader.fragmentShader = fs;
  };
  const program = `glutpfad-prop-${def.wind ?? ''}-${def.fade ?? ''}-${def.glow ? 'glow' : ''}-${def.leafy ? 'leafy' : ''}`;   // same code, same program
  mat.customProgramCacheKey = () => program;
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
  } else if (def.lambert) {
    // blades are tiny: no texture, and no specular (flat blades lit like the ground would mirror sun and fires)
    mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    inject(mat, def);
  } else if (def.plain) {
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide });
    inject(mat, def);
  } else {
    mat = getMaterial(def.base).clone();
    mat.vertexColors = true;
    mat.color.setScalar(def.boost);
    if (def.noEmissive) mat.emissive.setScalar(0);
    inject(mat, def);
  }
  mat.name = `prop:${key}`;
  cache.set(key, mat);
  return mat;
}
