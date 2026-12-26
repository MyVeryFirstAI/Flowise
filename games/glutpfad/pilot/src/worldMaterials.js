// Materials of the realistic world: lit like the game's own (Lambert with its lights, shadows and fog), but with scanned
// layers from array textures. Nothing here uses scene.environment; the soft light is the hemisphere light.
import * as THREE from '../../src/three.js';
import { SIGHT_PARS, sightBody, uSight } from '../../src/render/sight.js';

/** Values shared by all shaders of the world. */
export const U = {
  uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, tSky: { value: null }, uSkyTurn: { value: 0 }, tGround: { value: null }, tGroundN: { value: null }, tSolid: { value: null }, tSolidN: { value: null },
  tPlants: { value: null }, tForest: { value: null }, tForestN: { value: null }, tMask: { value: null }, tLit: { value: null }, uMask: { value: new THREE.Vector4() },
  uRects: { value: [] }, uPics: { value: [] }, uGrassFar: { value: 30 }, uWarm: { value: new THREE.Color(1.0, 0.46, 0.15) }, uFlick: { value: 1 }, uSight,
  /** Where somebody stands: xyz and radius, grass lies flat there. */
  uFeet: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, 0)) },
};
const pick = (...k) => Object.fromEntries(k.map((n) => [n, U[n]]));

const INSTANCE = /* glsl */`
attribute vec4 iA; attribute vec4 iB;
vec3 turn(vec3 p) { return vec3(p.x * iB.x + p.z * iB.y, p.y, p.z * iB.x - p.x * iB.y); }
`;
const HASH = /* glsl */`
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
/** Level-of-detail change: both levels are dithered against each other. fade 1 = whole, 0…1 fades in, −1…0 the counterpart. */
const FADE = 'if (abs(vFade) < 0.999) { float dz = ign(gl_FragCoord.xy); if (vFade >= 0.0 ? dz > vFade : dz <= -vFade) discard; }\n';

const NO_ENV = [['#include <lights_fragment_maps>', ''], ['#include <envmap_fragment>', '']];

function patch(mat, key, uniforms, vert, frag) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    for (const [a, b] of vert) { if (!s.vertexShader.includes(a)) throw new Error(`${key}: ${a}`); s.vertexShader = s.vertexShader.replace(a, b); }
    for (const [a, b] of frag) { if (!s.fragmentShader.includes(a)) throw new Error(`${key}: ${a}`); s.fragmentShader = s.fragmentShader.replace(a, b); }
  };
  mat.customProgramCacheKey = () => `real-${key}`;
  mat.name = `real:${key}`;
  return mat;
}

/** A warmer, softer answer to light than plain Lambert, plus a dull shine: `gloss` and `bent` are set in the main function. */
const SHINE = /* glsl */`
float gGloss = 0.0;
void RE_Direct_Real(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in LambertMaterial m, inout ReflectedLight r) {
  float nl = saturate(dot(n, l.direction));
  vec3 h = normalize(l.direction + v);
  r.directDiffuse += l.color * nl * (BRDF_Lambert(m.diffuseColor) + gGloss * pow(saturate(dot(n, h)), 6.0 + gGloss * 90.0));
}
#undef RE_Direct
#define RE_Direct RE_Direct_Real
`;

// ───────────────────────────────────────────── ground ─────────────────────────────────────────────

const GROUND_MAP = /* glsl */`
  vec3 gN = normalize(vWN);
  vec2 P = vW.xz, mUv = P * uMask.xy;
  vec4 mk = texture2D(tMask, mUv), lt = texture2D(tLit, mUv);
  float big = texture2D(tMask, P * 0.021 + 0.37).a, mid = texture2D(tMask, P * 0.13 + 0.11).a;
  float steep = smoothstep(0.80, 0.62, gN.y + (mid - 0.5) * 0.22);
  float w[5];
  w[2] = smoothstep(0.30, 0.62, mk.r + (mid - 0.5) * 0.45);
  w[3] = smoothstep(0.35, 0.75, mk.g + (mid - 0.5) * 0.4) * (1.0 - steep);
  w[1] = smoothstep(0.32, 0.68, mk.b + (big - 0.5) * 0.7) * (1.0 - w[2]);
  w[0] = (1.0 - w[1]) * (1.0 - w[2]);
  w[2] *= 1.0 - w[3]; w[0] *= 1.0 - w[3]; w[1] *= 1.0 - w[3];
  for (int i = 0; i < 4; i++) w[i] *= 1.0 - steep;
  w[4] = steep;
  int a = 0, b = 1; float wa = -1.0, wb = -1.0, wc = -1.0;
  for (int i = 0; i < 5; i++) {
    float x = w[i];
    if (x > wa) { wc = wb; wb = wa; b = a; wa = x; a = i; } else if (x > wb) { wc = wb; wb = x; b = i; } else if (x > wc) wc = x;
  }
  wa -= wc; wb -= wc;                                   // the third falls out: no jump where the second place changes hands
  vec2 side = abs(gN.x) > abs(gN.z) ? vec2(vW.z, -vW.y) : vec2(vW.x, -vW.y);
  vec2 uA = (a == 4 ? side : P) / layerSize(a), uB = (b == 4 ? side : P) / layerSize(b);
  vec2 px = dFdx(P), py = dFdy(P);
  if (a == 4 || b == 4) { px = max(abs(px), abs(dFdx(vW.yy))); py = max(abs(py), abs(dFdy(vW.yy))); }
  vec4 cA = textureGrad(tGround, vec3(uA, float(a)), px / layerSize(a), py / layerSize(a));
  vec4 cB = wb > 0.004 ? textureGrad(tGround, vec3(uB, float(b)), px / layerSize(b), py / layerSize(b)) : vec4(0.0);
  float hA = cA.a + wa * 1.3, hB = cB.a + wb * 1.3, top = max(hA, hB) - 0.30;
  float bA = max(hA - top, 0.0), bB = wb > 0.004 ? max(hB - top, 0.0) : 0.0, tB = bB / (bA + bB);
  vec3 ground = mix(cA.rgb * layerTint(a), cB.rgb * layerTint(b), tB);
  float relief = mix(cA.a, cB.a, tB), dist = length(vViewPosition);
  if (a == 4) {                                                       // rock: a larger look hides the tiling, a finer one keeps it crisp nearby
    vec2 uR = mat2(0.80, 0.60, -0.60, 0.80) * uA;
    vec2 rx = mat2(0.80, 0.60, -0.60, 0.80) * px / 5.5, ry = mat2(0.80, 0.60, -0.60, 0.80) * py / 5.5;
    vec3 wide = textureGrad(tGround, vec3(uR * 0.37 + 0.17, 4.0), rx * 0.37, ry * 0.37).rgb;
    ground = mix(ground, wide * layerTint(4), 0.45 * (1.0 - tB));
    float fine = dot(textureGrad(tGround, vec3(uR * 2.7 + 0.4, 4.0), rx * 2.7, ry * 2.7).rgb, vec3(0.333));
    ground *= mix(1.0, clamp(0.45 + fine * 3.4, 0.55, 1.6), smoothstep(26.0, 8.0, dist) * 0.75 * (1.0 - tB));
  }
  #ifndef REAL_LOW
    vec2 uC = mat2(0.80, 0.60, -0.60, 0.80) * uA * 0.31 + 0.17;       // second, turned and larger look at the same scan hides the tiling
    vec3 far = textureGrad(tGround, vec3(uC, float(a)), (mat2(0.80, 0.60, -0.60, 0.80) * px) * 0.31 / layerSize(a), (mat2(0.80, 0.60, -0.60, 0.80) * py) * 0.31 / layerSize(a)).rgb;
    if (a != 4) ground = mix(ground, far * layerTint(a), clamp(0.22 + dist * 0.016, 0.0, 0.6) * (1.0 - tB));
  #endif
  ground *= mix(vec3(0.70, 0.74, 0.74), vec3(1.26, 1.20, 1.06), big) * (0.80 + 0.42 * mid);
  ground *= mix(1.0, 0.62 + 0.62 * texture2D(tMask, P.yx * 0.043 + vW.y * 0.031).a, steep);
  float wet = clamp(w[3] * 1.2 + w[2] * 0.35, 0.0, 1.0), pool = smoothstep(0.54, 0.80, w[3] * (0.60 + 0.5 * mid) + (0.5 - relief) * 0.22);
  ground *= mix(1.0, 0.55, wet * 0.6 + pool * 0.4);
  diffuseColor.rgb = ground * lt.g;
  gGloss = wet * 0.10 + 0.01;
`;
const GROUND_NORMAL = /* glsl */`
  vec3 wN = gN;
  #ifndef REAL_LOW
    vec3 nA = textureGrad(tGroundN, vec3(uA, float(a)), px / layerSize(a), py / layerSize(a)).xyz;
    vec3 nB = wb > 0.004 ? textureGrad(tGroundN, vec3(uB, float(b)), px / layerSize(b), py / layerSize(b)).xyz : nA;
    vec2 nn = (mix(nA.xy, nB.xy, tB) * 2.0 - 1.0) * (1.0 - pool) * 1.35;
    wN = normalize(vec3(gN.x + nn.x, gN.y, gN.z - nn.y));
  #endif
  normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
`;
const SKY_LOOK = /* glsl */`
vec3 skyAt(vec3 d, float lod) {
  float el = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963;
  vec2 uv = vec2(atan(d.x, d.z) * 0.15915494 + uSkyTurn, 1.0 - pow(el, 0.86) * 0.97 - 0.028);
  return textureLod(tSky, uv, lod).rgb * ${'2.2'};
}
`;
const GROUND_END = /* glsl */`
  outgoingLight += diffuseColor.rgb * uWarm * (lt.r * 3.2 * uFlick) * (0.45 + 0.55 * wN.y);
  #ifndef REAL_LOW
  if (pool > 0.01) {                                                  // brown water: a dull piece of evening sky, darker towards the far side
    vec3 vDir = normalize(vW - uEye), rd = reflect(vDir, normalize(mix(vec3(0.0, 1.0, 0.0), wN, 0.12)));
    float fr = 0.05 + 0.62 * pow(1.0 - saturate(-vDir.y), 4.0);
    vec3 mirror = skyAt(rd, 3.0) * vec3(0.20, 0.205, 0.215); mirror /= 1.0 + 1.6 * max(mirror.r, mirror.b);
    outgoingLight = mix(outgoingLight, mirror, pool * fr * (1.0 - 0.45 * smoothstep(10.0, 45.0, dist)));
  }
  #endif
  #include <opaque_fragment>`;

export function groundMaterial(low) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.defines = low ? { REAL_LOW: 1 } : {};
  return patch(m, `ground${low ? 'Low' : ''}`, pick('tGround', 'tGroundN', 'tMask', 'tLit', 'uMask', 'tSky', 'uSkyTurn', 'uEye', 'uWarm', 'uFlick'), [
    ['#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;'],
    ['#include <begin_vertex>', '#include <begin_vertex>\nvW = transformed; vWN = normal;'],
  ], [
    ['#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray tGround; uniform sampler2DArray tGroundN; uniform sampler2D tMask; uniform sampler2D tLit; uniform sampler2D tSky;
uniform vec4 uMask; uniform float uSkyTurn; uniform vec3 uEye; uniform vec3 uWarm; uniform float uFlick;
varying vec3 vW; varying vec3 vWN;
vec3 layerTint(int i) { return i == 2 ? vec3(0.80, 0.90, 0.98) : i == 3 ? vec3(0.84, 0.92, 0.98) : i == 4 ? vec3(0.86, 0.90, 0.95) : vec3(1.0); }
float layerSize(int i) { return i == 0 ? 2.6 : i == 1 ? 2.3 : i == 2 ? 2.9 : i == 3 ? 2.6 : 5.5; }
${SKY_LOOK}`],
    ['#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${SHINE}`],
    ['#include <map_fragment>', GROUND_MAP],
    ['#include <normal_fragment_maps>', GROUND_NORMAL],
    ['#include <opaque_fragment>', GROUND_END], ...NO_ENV,
  ]);
}

// ───────────────────────────────────────────── stone, timber, thatch, plaster, bark ─────────────────────────────────────────────

const SOLID_VERT = (inst) => [
  ['#include <common>', `#include <common>\nattribute vec4 aCol; attribute float aLayer; attribute vec2 aUv;
flat varying float vLayer; varying vec2 vU; varying vec4 vCol; varying vec3 vWN; ${inst ? 'varying float vFade;' : ''}\n${inst ? INSTANCE : ''}`],
  ['#include <beginnormal_vertex>', inst ? 'vec3 objectNormal = turn(normal);' : 'vec3 objectNormal = normal;'],
  ['#include <begin_vertex>', `vec3 transformed = ${inst ? 'turn(position) * iA.w + iA.xyz' : 'position'};
    vLayer = aLayer; vU = aUv; vCol = vec4(aCol.rgb * 1.992${inst ? ' * iB.z' : ''}, aCol.a); vWN = objectNormal;${inst ? ' vFade = iB.w;' : ''}`],
];

export function solidMaterial({ instanced = false, low = false, glow = false, sight = true } = {}) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.defines = low ? { REAL_LOW: 1 } : {};
  return patch(m, `solid${instanced ? 'I' : ''}${low ? 'Low' : ''}${glow ? 'Glow' : ''}${sight ? 'S' : ''}`, pick('tSolid', 'tSolidN', 'uSight', 'uWarm', 'uFlick'), SOLID_VERT(instanced), [
    ['#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray tSolid; uniform sampler2DArray tSolidN; uniform vec3 uWarm; uniform float uFlick;
flat varying float vLayer; varying vec2 vU; varying vec4 vCol; varying vec3 vWN; ${instanced ? 'varying float vFade;' : ''}
${sight ? SIGHT_PARS : ''}${HASH}`],
    ['#include <clipping_planes_fragment>', `${instanced ? FADE : ''}${sight ? sightBody('0.3, 1.5', 0.12) : '#include <clipping_planes_fragment>'}`],
    ['#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${SHINE}`],
    ['#include <map_fragment>', /* glsl */`
      vec3 sUv = vec3(vU, floor(vLayer + 0.5));
      vec4 sT = texture(tSolid, sUv);
      float upward = smoothstep(0.35, 0.95, normalize(vWN).y);
      diffuseColor.rgb = sT.rgb * vCol.rgb;`],
    ['#include <normal_fragment_maps>', /* glsl */`
      #ifndef REAL_LOW
        vec3 sN = texture(tSolidN, sUv).xyz;
        vec2 nq = (sN.xy * 2.0 - 1.0) * 1.2;
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
        vec2 s0 = dFdx(vU), s1 = dFdy(vU);
        vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
        vec3 tT = q1p * s0.x + q0p * s1.x, tB = q1p * s0.y + q0p * s1.y;
        float tL = max(dot(tT, tT), dot(tB, tB));
        if (tL > 0.0) normal = normalize((tT * nq.x - tB * nq.y) * inversesqrt(tL) + normal);
        gGloss = (1.0 - sN.z) * (vLayer > 5.5 && vLayer < 7.5 ? 0.012 : 0.05);          // rock and stumps are dull: more turned them orange in the low sun
      #endif`],
    ['#include <opaque_fragment>', `${glow ? /* glsl */`
      if (vCol.a > 0.01) {
        if (vCol.a < 0.5) {                                             // embers in the ash
          vec2 e = vU * 9.0, ei = floor(e), ef = fract(e); ef = ef * ef * (3.0 - 2.0 * ef);
          float en = mix(mix(ign(ei * 7.0), ign((ei + vec2(1, 0)) * 7.0), ef.x), mix(ign((ei + vec2(0, 1)) * 7.0), ign((ei + 1.0) * 7.0), ef.x), ef.y);
          outgoingLight += mix(vec3(1.0, 0.10, 0.01), vec3(1.0, 0.45, 0.08), en) * vCol.a * uFlick * 5.0 * smoothstep(0.38, 0.95, en);
        } else {                                                        // a room behind old glass: brightest low in the middle
          vec2 pq = vU / 0.3 - vec2(0.5, 0.42);
          outgoingLight = mix(vec3(1.0, 0.30, 0.07), vec3(1.0, 0.56, 0.21), exp(-dot(pq, pq) * 5.0)) * vCol.a * uFlick * (0.45 + 1.5 * exp(-dot(pq, pq) * 4.0)) * (0.8 + 0.4 * sT.g);
        }
      }` : ''}
      #include <opaque_fragment>`], ...NO_ENV,
  ]);
}

// ───────────────────────────────────────────── leaves, needles, grass ─────────────────────────────────────────────

const WIND = /* glsl */`
vec3 blow(vec3 p, float k, float seed) {
  float t = uTime, g = 0.55 + 0.45 * sin(dot(p.xz, vec2(0.11, 0.07)) - t * 0.55);
  vec2 sway = vec2(sin(t * 1.25 + p.x * 0.35 + seed * 6.0), cos(t * 1.05 + p.z * 0.31 + seed * 4.0)) * 0.10 * g;
  vec2 shake = vec2(sin(t * 3.7 + p.z * 2.1 + p.y * 1.7), cos(t * 4.1 + p.x * 2.3 + p.y * 1.3)) * 0.022 * g;
  return p + vec3(sway.x + 0.05 * g + shake.x, -abs(sway.x) * 0.2, sway.y + shake.y) * k;
}
`;
const LEAF_LIGHT = /* glsl */`
uniform float uThrough;
void RE_Direct_Leaf(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in LambertMaterial m, inout ReflectedLight r) {
  float nl = dot(n, l.direction), through = pow(saturate(dot(-v, l.direction)), 3.0) * uThrough;
  r.directDiffuse += l.color * RECIPROCAL_PI * (m.diffuseColor * saturate(nl * 0.72 + 0.28) + m.diffuseColor * vec3(1.30, 1.22, 0.62) * through);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
`;
/** Coverage that survives the small mip levels: leaves do not thin out with distance. */
const CUT = (cut, boost) => /* glsl */`
  vec4 lT = texture2D(tPlants, vU);
  vec2 lx = dFdx(vU) * 2048.0, ly = dFdy(vU) * 2048.0;
  float lm = max(0.0, 0.5 * log2(max(dot(lx, lx), dot(ly, ly))));
  if (lT.a * (1.0 + lm * ${boost}) < ${cut}) discard;
`;
const LEAF_VERT = (kind) => [
  ['#include <common>', `#include <common>\nattribute vec4 aCol; attribute vec2 aUv; attribute float aWind;
uniform float uTime; uniform vec3 uEye; uniform vec4 uFeet[8]; uniform float uGrassFar; uniform sampler2D tMask; uniform sampler2D tLit; uniform vec4 uMask;
varying vec2 vU; varying vec3 vC; varying float vFade; varying float vWarm;\n${INSTANCE}${WIND}`],
  ['#include <beginnormal_vertex>', 'vec3 objectNormal = turn(normal);'],
  ['#include <begin_vertex>', `float iS = iA.w;
    ${kind === 'grass' ? `{ float d = distance(iA.xyz, uEye), reach = uGrassFar * (1.0 - 0.86 * pow(iB.w, 0.42)); iS *= smoothstep(reach, reach * 0.72, d);
      for (int i = 0; i < 8; i++) { vec4 f = uFeet[i]; if (f.w > 0.0) { vec2 fd = iA.xz - f.xz; iS *= mix(0.34, 1.0, smoothstep(f.w * 0.35, f.w, length(fd))); } } }` : ''}
    vec3 transformed = blow(turn(position${kind === 'grass' ? ' * vec3(1.25, 0.95 + 0.55 * iB.w, 1.25)' : ''}) * iS + iA.xyz, aWind * ${kind === 'tree' ? '1.0' : 'iA.w'}, iB.w);
    vU = aUv; vC = aCol.rgb * 1.992 * iB.z; vFade = ${kind === 'grass' ? '1.0' : 'iB.w'}; vWarm = 0.0;
    ${kind === 'grass' ? `{ vec2 q = iA.xz; vec4 lq = texture2D(tLit, q * uMask.xy); float big = texture2D(tMask, q * 0.021 + 0.37).a, mid = texture2D(tMask, q * 0.13 + 0.11).a;
      vC *= vec3(0.70, 0.79, 0.67) * mix(vec3(0.72, 0.76, 0.76), vec3(1.24, 1.18, 1.02), big) * (0.80 + 0.42 * mid) * mix(lq.g, 1.0, 0.25); vWarm = lq.r; }` : ''}`],
];
const LEAF_UNI = ['uFeet', 'uTime', 'uEye', 'uGrassFar', 'tMask', 'tLit', 'uMask', 'tPlants', 'uSight', 'uWarm', 'uFlick'];

/** kind: 'tree' (crowns), 'bush' (ferns, shrubs, weeds) or 'grass' (shrinks away with distance, coloured like the ground). */
export function leafMaterial(kind, through = 0.6) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const uni = { ...pick(...LEAF_UNI), uThrough: { value: through } };
  return patch(m, `leaf-${kind}`, uni, LEAF_VERT(kind), [
    ['#include <common>', `#include <common>\nuniform sampler2D tPlants; uniform vec3 uWarm; uniform float uFlick; varying vec2 vU; varying vec3 vC; varying float vFade; varying float vWarm;\n${SIGHT_PARS}${HASH}`],
    ['#include <clipping_planes_fragment>', `${kind === 'grass' ? '' : FADE}${sightBody(kind === 'grass' ? '0.5, 2.2' : '0.6, 2.4', 0.1)}`],
    ['#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${LEAF_LIGHT}`],
    ['#include <map_fragment>', `${CUT('0.42', kind === 'grass' ? '0.12' : '0.22')} diffuseColor.rgb = lT.rgb * vC;`],
    ['#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'],
    ['#include <opaque_fragment>', `${kind === 'grass' ? 'outgoingLight += diffuseColor.rgb * uWarm * (vWarm * 2.4 * uFlick);' : ''}\n#include <opaque_fragment>`], ...NO_ENV,
  ]);
}

/** Shadows of instanced things (leaf: with holes). */
export function shadowMaterial(leaf) {
  const m = new THREE.MeshDepthMaterial({ side: leaf ? THREE.DoubleSide : THREE.FrontSide });
  return patch(m, `shadow${leaf ? 'Leaf' : ''}`, pick('uTime', 'tPlants'), [
    ['#include <common>', `#include <common>\n${INSTANCE}${leaf ? `attribute vec2 aUv; attribute float aWind; uniform float uTime; varying vec2 vU;\n${WIND}` : ''}`],
    ['#include <begin_vertex>', leaf ? 'vec3 transformed = blow(turn(position) * iA.w + iA.xyz, aWind, iB.w); vU = aUv;' : 'vec3 transformed = turn(position) * iA.w + iA.xyz;'],
  ], leaf ? [
    ['#include <common>', '#include <common>\nuniform sampler2D tPlants; varying vec2 vU;'],
    ['#include <map_fragment>', 'if (textureLod(tPlants, vU, 2.0).a < 0.40) discard;'],
  ] : []);
}

// ───────────────────────────────────────────── distant trees: one picture each ─────────────────────────────────────────────

export function forestMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  return patch(m, 'forest', { ...pick('tForest', 'tForestN', 'uRects', 'uPics', 'uEye', 'uSight'), uThrough: { value: 0.25 } }, [
    ['#include <common>', `#include <common>\nattribute vec4 iA; attribute vec4 iB; uniform vec4 uRects[11]; uniform vec4 uPics[11]; uniform vec3 uEye;
varying vec2 vU; varying float vC; varying float vFade; varying vec3 vR; varying vec3 vF; varying float vTop;`],
    ['#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);'],
    ['#include <begin_vertex>', `int pic = int(iB.x + 0.5); vec4 rc = uRects[pic], sz = uPics[pic];
      vec3 to = normalize(vec3(uEye.x - iA.x, 0.0, uEye.z - iA.z)), rt = vec3(to.z, 0.0, -to.x);
      vec3 transformed = iA.xyz + rt * ((position.x * sz.x + sz.z) * iB.y * iA.w) + vec3(0.0, position.y * sz.y * iA.w, 0.0);
      vU = rc.xy + vec2(position.x + 0.5, 1.0 - position.y) * rc.zw; vC = iB.z; vFade = iB.w; vR = rt * iB.y; vF = to; vTop = position.y;`],
  ], [
    ['#include <common>', `#include <common>\nuniform sampler2D tForest; uniform sampler2D tForestN; varying vec2 vU; varying float vC; varying float vFade; varying vec3 vR; varying vec3 vF; varying float vTop;\n${HASH}`],
    ['#include <clipping_planes_fragment>', `${FADE}#include <clipping_planes_fragment>`],
    ['#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${LEAF_LIGHT}`],
    ['#include <map_fragment>', `vec4 lT = texture2D(tForest, vU);
      vec2 lx = dFdx(vU) * vec2(2048.0, 1024.0), ly = dFdy(vU) * vec2(2048.0, 1024.0);
      if (lT.a * (1.0 + 0.07 * max(0.0, 0.5 * log2(max(dot(lx, lx), dot(ly, ly))))) < 0.44) discard;
      diffuseColor.rgb = lT.rgb * vC * (0.55 + 0.45 * vTop);`],
    ['#include <normal_fragment_begin>', `vec3 fN = texture2D(tForestN, vU).xyz; fN.xy = fN.xy * 2.0 - 1.0; fN.z = sqrt(max(0.05, 1.0 - dot(fN.xy, fN.xy)));
      vec3 normal = normalize((viewMatrix * vec4(vR * fN.x + vec3(0.0, 1.0, 0.0) * (fN.y + 0.35) + vF * fN.z, 0.0)).xyz); vec3 nonPerturbedNormal = normal;`], ...NO_ENV,
  ]);
}

// ───────────────────────────────────────────── sky and the hills behind the forest ─────────────────────────────────────────────

const DOME_VERT = /* glsl */`
varying vec3 vD;
void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; gl_Position.z = p.w * 0.99999; }`;
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    name: 'real:sky', side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { ...pick('tSky', 'uSkyTurn'), uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uHaze: { value: 1 } },
    vertexShader: DOME_VERT,
    fragmentShader: /* glsl */`
varying vec3 vD; uniform sampler2D tSky; uniform float uSkyTurn; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uFog; uniform float uHaze;
${SKY_LOOK}
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float ridge(float a, float s) { return n1(a * 5.0 + s) * 0.55 + n1(a * 13.0 + s * 3.0) * 0.28 + n1(a * 37.0 + s) * 0.10; }
void main() {
  vec3 d = normalize(vD);
  vec3 c = skyAt(d, 0.0);
  float s = max(dot(d, uSun), 0.0);
  c += uSunCol * (pow(s, 900.0) * 2.2 + pow(s, 60.0) * 0.16 + pow(s, 9.0) * 0.05);
  vec3 haze = uFog + uSunCol * 0.16 * s * s * s;
  float a = atan(d.x, d.z), up = d.y;
  float a2 = abs(a);                                                 // mirrored: no seam behind the camera
  float hFar = ridge(a2, 3.0) * 0.115 + 0.055, hNear = ridge(a2, 11.0) * 0.085 + 0.022 + 0.006 * abs(fract(a2 * 55.0 + n1(a2 * 90.0)) * 2.0 - 1.0) * n1(a2 * 31.0);
  c = mix(c, haze, exp(-max(up, 0.0) * 9.0) * uHaze * 0.75);
  c = mix(c, mix(haze, vec3(0.085, 0.095, 0.12), 0.34), smoothstep(0.0025, -0.0025, up - hFar) * 0.92);
  c = mix(c, mix(haze, vec3(0.035, 0.045, 0.05), 0.62), smoothstep(0.0018, -0.0018, up - hNear) * 0.95);
  c = mix(c, haze, smoothstep(0.05, -0.02, up) * uHaze);
  gl_FragColor = vec4(c, 1.0);
}` });
}
