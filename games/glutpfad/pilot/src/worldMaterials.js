// Materials of the realistic world: lit like the game's own (Lambert with its lights, shadows and fog), but with scanned
// layers from array textures. Nothing here uses scene.environment; the soft light is the hemisphere light.
import * as THREE from '../../src/three.js';
import { SIGHT_PARS, sightBody, uSight } from '../../src/render/sight.js';

/** Values shared by all shaders of the world. */
export const U = {
  uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, tSkies: { value: null }, tSky: { value: null }, uSkyTurn: { value: 0 }, tGround: { value: null }, tGroundN: { value: null }, tSolid: { value: null }, tSolidN: { value: null },
  tPlants: { value: null }, tForest: { value: null }, tForestN: { value: null }, /** The painted map of the level: path, mud, litter, paving. */ tMap: { value: null }, /** Repeating noise: a = soft and general, r and g finer, b = specks. */ tMask: { value: null }, tLit: { value: null }, uMask: { value: new THREE.Vector4() },
  /** Skies in one array (grey, dusk, clear) and how much of each; strength of the stars. */
  uSkyMix: { value: new THREE.Vector4(0, 1, 0, 0) },
  /** What the hour does to the photographed skies: [0] light overhead (xyz), [1] light above the horizon (xyz), haze in front of it (w). */
  uSkyDeep: { value: [new THREE.Vector4(1, 1, 1, 0), new THREE.Vector4(1, 1, 1, 1)] },
  /** Ash on everything that lies open: amount 0…1, and its colour. */
  uAsh: { value: 0 }, uAshCol: { value: new THREE.Color(0.112, 0.109, 0.106) },
  /** Water at the brook: height, x and z of a circle that holds all of it, its radius (0 = none). */
  uWater: { value: new THREE.Vector4(-99, 0, 0, 0) },
  uSoft: { value: 0 }, tRock: { value: null }, tRockN: { value: null }, /** Flames and bright windows that show in puddles: place and strength. */
  uFires: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uMist: { value: new THREE.Vector4(1.5, 0.30, 22, 95) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunNear: { value: new THREE.Color() },
  /** Ultra: the last finished picture, its distances, its view; w, h, 1 = usable. For what puddles mirror. */
  tLast: { value: null }, tLastZ: { value: null }, uLastVP: { value: new THREE.Matrix4() }, uLast: { value: new THREE.Vector4() },
  uRects: { value: [] }, uPics: { value: [] }, uGrassFar: { value: 30 }, uWarm: { value: new THREE.Color(1.0, 0.46, 0.15) }, uFlick: { value: 1 }, uSight,
  /** Where somebody stands: xyz and radius, grass lies flat there. */
  uFeet: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, 0)) },
  /** Chapter 5 (worldMine.js): lights without a real light, worked out per corner: place and reach, colour times strength. */
  uGlowAt: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, -99, 0, 1)) }, uGlowCol: { value: Array.from({ length: 12 }, () => new THREE.Color(0, 0, 0)) },
  /** Ground that is about to be hit (effectsFoes.js): pairs of (x, z of one end; x, z of the other) and (radius, strength 0…1). Plants lie flat there, so that the warning shows. */
  uPress: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) },
};
/** Which look the materials get that are made from now on (world.js sets it for its chapter): wood = moss, leaves and moon of chapter 2. */
export const STYLE = { wood: false };
export const pick = (...k) => Object.fromEntries(k.map((n) => [n, U[n]]));

export const INSTANCE = /* glsl */`
attribute vec4 iA; attribute vec4 iB;
vec3 turn(vec3 p) { return vec3(p.x * iB.x + p.z * iB.y, p.y, p.z * iB.x - p.x * iB.y); }
`;
export const HASH = /* glsl */`
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
/** Level-of-detail change: both levels are dithered against each other. fade 1 = whole, 0…1 fades in, −1…0 the counterpart. */
export const FADE = 'if (abs(vFade) < 0.999) { float dz = ign(gl_FragCoord.xy); if (vFade >= 0.0 ? dz > vFade : dz <= -vFade) discard; }\n';

/** Mist banks that lie in the valley: worked out per vertex (world position `transformed`), drawn with the tone of the haze.
 *  The game lets the sun colour its fog strongly; over photographed ground that turned the distance pink: less of it here, and paler. */
const MIST_VERT = /* glsl */`
uniform vec4 uMist; varying float vMist;
float mistAt(vec3 p, vec3 eye) {
  float d = distance(p, eye), bank = texture2D(tMask, p.xz * 0.0065 + uTime * vec2(0.0021, 0.0012)).a;
  return exp(-max(p.y - uMist.x - 3.0 * bank, 0.0) * uMist.y) * smoothstep(uMist.z, uMist.w, d) * (0.18 + 0.72 * bank);
}
`;
const MIST = [[['#include <fog_vertex>', '#include <fog_vertex>\nvMist = mistAt(transformed, uEye);']], [['#include <fog_fragment>', '#include <fog_fragment>\n#ifdef USE_FOG\n  { vec3 glow = fogTone - fogColor, calm = fogColor + mix(vec3(dot(glow, vec3(0.3, 0.5, 0.2))), glow, 0.6) * 0.6; gl_FragColor.rgb += (calm - fogTone) * fogFactor; fogTone = calm; }\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogTone, vMist);\n  fogFactor = 1.0 - (1.0 - fogFactor) * (1.0 - vMist);\n#endif']]];
/** How much ash lies on a point: up = how far it looks upwards, open = share of open sky above it, grain = its own relief (it stays in the hollows and on flat tops). */
const ASH = /* glsl */`
uniform float uAshes; uniform vec3 uAshCol;
float ashOn(float up, float open, float n, float grain) { return clamp(smoothstep(0.35, 0.95, up) * open * uAshes * (0.46 + 0.52 * smoothstep(0.10, 0.90, n + (grain - 0.5) * 0.6)), 0.0, 0.80); }
`;
export const NO_ENV = [['#include <lights_fragment_maps>', ''], ['#include <envmap_fragment>', '']];

/** Light of lamps, crystals and holes in the roof for everything in a mine (STYLE.land 'mine'): colour and main direction per corner, the relief per pixel. */
const GLOW = [[['#include <fog_vertex>', `#include <fog_vertex>
  { vec3 gp = (modelMatrix * vec4(transformed, 1.0)).xyz, gn = normalize(mat3(modelMatrix) * objectNormal); vGlow = vec3(0.0); vGlowD = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      vec3 L = uGlowAt[i].xyz - gp; float d2 = dot(L, L), q = max(1.0 - d2 / (uGlowAt[i].w * uGlowAt[i].w), 0.0); L *= inversesqrt(d2 + 0.0001);
      vec3 c = uGlowCol[i] * (q * q / (1.0 + d2 * 0.16) * max(dot(gn, L) * 0.72 + 0.28, 0.0)); vGlow += c; vGlowD += L * dot(c, vec3(0.3333));
    } }`], ['#include <common>', '#include <common>\nuniform vec4 uGlowAt[12]; uniform vec3 uGlowCol[12]; varying vec3 vGlow; varying vec3 vGlowD;']],
  [['#include <lights_fragment_end>', `#include <lights_fragment_end>
  { float gm = length(vGlowD); if (gm > 0.00001) { vec3 gd = (viewMatrix * vec4(vGlowD / gm, 0.0)).xyz; float k = dot(normal, gd);
    reflectedLight.directDiffuse += vGlow * (diffuseColor.rgb * (0.30 + 0.95 * max(k * 0.8 + 0.2, 0.0)) + gGloss * 2.0 * pow(max(dot(normal, normalize(gd + normalize(vViewPosition))), 0.0), 8.0 + gGloss * 160.0)); } }`],
  ['#include <common>', '#include <common>\nuniform vec4 uGlowAt[12]; uniform vec3 uGlowCol[12]; varying vec3 vGlow; varying vec3 vGlowD;']]];

export function patch(mat, key, uniforms, vert, frag, mist = true) {
  if (STYLE.wood) mat.defines = { ...mat.defines, REAL_WOOD: 1 };
  if (STYLE.land === 'mine' && frag.some(([a, b]) => b.includes('gGloss = 0.0'))) { key += '-mine'; uniforms = { ...uniforms, ...pick('uGlowAt', 'uGlowCol') }; vert = [...vert, ...GLOW[0]]; frag = [...frag, ...GLOW[1]]; }
  if (STYLE.land) mat.defines = { ...mat.defines, [`REAL_${STYLE.land.toUpperCase()}`]: 1 };          // REAL_MARSH, REAL_HEATH, REAL_MINE
  if (mist) {
    uniforms = { ...uniforms, ...pick('uMist', 'tMask', 'uTime', 'uEye', 'uAshCol'), uAshes: U.uAsh };
    vert = [...vert, ...MIST[0], ['#include <common>', `#include <common>\nuniform sampler2D tMask; uniform float uTime; uniform vec3 uEye;\n${MIST_VERT}`]];
    frag = [...frag, ...MIST[1], ['#include <common>', `#include <common>\nvarying float vMist;\n${ASH}`]];
  }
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
export const SHINE = /* glsl */`
float gGloss = 0.0, gSelf = 1.0;
void RE_Direct_Real(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in LambertMaterial m, inout ReflectedLight r) {
  float nl = saturate(dot(n, l.direction)) * gSelf;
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
  vec4 mk = texture2D(tMap, mUv), lt = texture2D(tLit, mUv);
  float big = texture2D(tMask, P * 0.021 + 0.37).a, mid = texture2D(tMask, P * 0.13 + 0.11).a;
  float nearWater = uWater.w > 0.0 ? smoothstep(uWater.w, uWater.w - 6.0, distance(P, uWater.yz)) : 0.0, under = (uWater.x - vW.y) * nearWater;
  if (nearWater > 0.0 && under > 0.0) P += (texture2D(tMask, P * 0.55 + uTime * vec2(0.043, 0.017)).rg - 0.5) * 0.16 * min(under, 0.8);      // the bed swims under the ripples
  #ifndef REAL_WOOD
  #define SIDE(i) (i == 4)
  #endif
  float steep = smoothstep(0.80, 0.62, gN.y + (mid - 0.5) * 0.22);
  #ifdef REAL_WOOD
  float fine0 = texture2D(tMask, vec2(vW.x + vW.z, vW.y * 0.6) * 0.17).a; bool lie = gN.y < 0.68 + (fine0 - 0.5) * 0.16;
  #define SIDE(i) (i == 4 || lie)
  float crag = smoothstep(362.0, 378.0, vW.z) * smoothstep(494.0, 480.0, vW.z);          // rock only at the ravine; elsewhere the banks are earth, leaves and moss with a stone here and there
  steep *= max(crag, smoothstep(0.66, 0.44, gN.y + (fine0 - 0.5) * 0.24));
  #endif
  #ifdef REAL_MARSH
  steep = 0.0;
  #endif
  float w[8];
  vec4 fine = texture2D(tMask, P * 0.29 + 0.21), crumb = texture2D(tMask, P * 0.83 + 0.6);
  mk.g = texture2D(tMap, mUv + (vec2(fine.r + crumb.g * 0.5, fine.g + crumb.r * 0.5) - 0.75) * 1.3 * uMask.xy).g;             // mud and water end in tongues, not in ovals
  #ifdef REAL_WOOD
  float cold = lt.a; lt.a = 0.5;                                        // here the channel holds the light of the mushrooms
  #endif
  float field = lt.a * 2.0 - 1.0, stub = smoothstep(0.10, 0.45, field + (fine.r - 0.5) * 0.5), heath = smoothstep(0.10, 0.6, -field);
  w[5] = smoothstep(0.30, 0.42, mk.a + (mid - 0.5) * 0.42 + (fine.r - 0.5) * 0.30);                       // paving: worn away in patches
  w[2] = smoothstep(0.36, 0.58, mk.r + (mid - 0.5) * 0.34 + (fine.r - 0.5) * 0.30) * (1.0 - w[5]);         // the mask holds distances, noise cuts the edge: sharp however large the level is
  w[6] = nearWater * smoothstep(-0.16, 0.10, uWater.x - vW.y + (fine.r - 0.5) * 0.30);

  w[3] = smoothstep(0.35, 0.75, mk.g + (mid - 0.5) * 0.4) * (1.0 - steep) * (1.0 - 0.75 * w[5]) * (1.0 - w[6]);
  w[7] = stub * (1.0 - w[2]) * (1.0 - w[5]);
  w[1] = smoothstep(0.32, 0.68, mk.b + (big - 0.5) * 0.7) * (1.0 - w[2]) * (1.0 - w[5]) * (1.0 - w[7]);
  #ifdef REAL_HEATH
  w[1] *= 0.22;                                                         // no wood, no leaves on the ground
  #endif
  w[0] = (1.0 - w[1]) * (1.0 - w[2]) * (1.0 - w[5]) * (1.0 - w[7]);
  #ifdef REAL_WOOD
  float worn = w[2]; w[2] *= smoothstep(0.34, 0.56, mid * 0.45 + fine.r * 0.35 + mk.r * 0.32 - 0.06); w[1] += worn - w[2];       // leaves have blown over the way: trodden earth shows between them
  #endif
  #ifdef REAL_MARSH
  w[3] = max(w[3], w[6]); w[6] = 0.0; w[3] = max(w[3], smoothstep(0.86, 0.72, gN.y + (fine.r - 0.5) * 0.12));          // beds and cut banks are peat
  #endif
  float rest = (1.0 - w[3]) * (1.0 - w[6]);
  w[2] *= rest; w[0] *= rest; w[1] *= rest; w[5] *= rest; w[7] *= rest;
  for (int i = 0; i < 8; i++) if (i != 4 && i != 6) w[i] *= 1.0 - steep;
  w[4] = steep;
  int a = 0, b = 1; float wa = -1.0, wb = -1.0, wc = -1.0;
  for (int i = 0; i < 8; i++) {
    float x = w[i];
    if (x > wa) { wc = wb; wb = wa; b = a; wa = x; a = i; } else if (x > wb) { wc = wb; wb = x; b = i; } else if (x > wc) wc = x;
  }
  wa -= wc; wb -= wc;                                   // the third falls out: no jump where the second place changes hands
  P += 0.5 * vec2(sin(P.y * 0.31 + 1.3 * sin(P.x * 0.17)), sin(P.x * 0.27 + 1.1 * sin(P.y * 0.19)));       // rows of cobbles laid by hand: they bend, and nothing repeats along a straight line
  vec2 side = abs(gN.x) + (fine.r - 0.5) * 0.24 > abs(gN.z) ? vec2(vW.z, -vW.y) : vec2(vW.x, -vW.y);
  vec2 uA = (SIDE(a) ? side : P) / layerSize(a), uB = (SIDE(b) ? side : P) / layerSize(b);
  vec3 wx = dFdx(vW), wy = dFdy(vW);
  vec2 dx = dFdx(P), dy = dFdy(P), sx = abs(gN.x) > abs(gN.z) ? vec2(wx.z, -wx.y) : vec2(wx.x, -wx.y), sy = abs(gN.x) > abs(gN.z) ? vec2(wy.z, -wy.y) : vec2(wy.x, -wy.y);
  vec2 px = SIDE(a) ? sx : dx, py = SIDE(a) ? sy : dy, qx = SIDE(b) ? sx : dx, qy = SIDE(b) ? sy : dy;
  vec2 gxA = px / layerSize(a), gyA = py / layerSize(a);
  float dist = length(vViewPosition);
  #ifdef REAL_RELIEF
  float deep = smoothstep(12.0, 3.5, dist) * (SIDE(a) || a == 6 ? 0.0 : a == 3 ? 0.030 : a == 1 ? 0.060 : a == 5 ? 0.040 : 0.052);      // relief in metres
  float hLod = 0.0;                                                   // heights are read with one plain sample each: no sixteen-fold filtering for nine reads
  if (deep > 0.001) {                                                 // walk along the line of sight into the scanned height
    vec2 hx = gxA * vec2(textureSize(tGround, 0).xy), hy = gyA * vec2(textureSize(tGround, 0).xy);
    hLod = max(0.25 * log2(max(dot(hx, hx) * dot(hy, hy), 1e-6)), 0.0);
    vec3 vd = normalize(uEye - vW);
    float turnUp = dot(vd, gN);
    vec2 stepBy = -(vd - gN * turnUp).xz / max(turnUp, 0.24) * deep / 5.0, at = P;
    float ray = 1.0, was = 1.0, h0 = 0.0, hWas = 0.0;
    for (int i = 0; i < 6; i++) {
      h0 = textureLod(tGround, vec3(at / layerSize(a), float(a)), hLod).a;
      if (h0 >= ray) break;
      hWas = h0; was = ray; ray -= 1.0 / 5.0; at += stepBy;
    }
    float back = clamp((h0 - ray) / max((h0 - ray) + (was - hWas), 0.001), 0.0, 1.0);
    P = at - stepBy * (ray < 1.0 ? back : 0.0);
    uA = P / layerSize(a); if (!SIDE(b)) uB = P / layerSize(b);
  }
  #endif
  vec4 cA = textureGrad(tGround, vec3(uA, float(a)), gxA, gyA);
  vec4 cB = wb > 0.004 ? textureGrad(tGround, vec3(uB, float(b)), qx / layerSize(b), qy / layerSize(b)) : vec4(0.0);
  float hA = cA.a + wa * 1.3, hB = cB.a + wb * 1.3, top = max(hA, hB) - 0.46;
  float bA = max(hA - top, 0.0), bB = wb > 0.004 ? max(hB - top, 0.0) : 0.0, tB = bB / (bA + bB);
  vec3 ground = mix(cA.rgb * layerTint(a), cB.rgb * layerTint(b), tB);
  float relief = mix(cA.a, cB.a, tB);
  #ifdef REAL_RELIEF
  float selfNear = smoothstep(7.0, 4.5, dist);
  if (deep > 0.001 && selfNear > 0.0) {                               // small stones and leaves throw shadows, too
    vec2 toSun = uSunDir.xz / max(uSunDir.y, 0.16) * 0.0125;
    float hid = 0.0;
    for (int i = 0; i < 3; i++) { float fi = 0.9 + float(i) * 1.7; hid = max(hid, textureLod(tGround, vec3((P + toSun * fi) / layerSize(a), float(a)), hLod).a - relief - fi * 0.0125 / deep * 0.9); }
    gSelf = 1.0 - clamp(hid * 3.2, 0.0, 0.86) * smoothstep(0.0, 0.03, deep) * selfNear * (1.0 - tB);
  }
  #endif
  ground *= a == 4 ? 1.0 : mix(0.52, 1.36, relief);                     // hollows are dark
  float shelf = smoothstep(0.42, 0.97, length(vWN));                    // dark under the ledges of broken slopes (worldRock.js breakSlopes)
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
  #ifdef REAL_HEATH
  if (heath > 0.0) ground *= mix(vec3(1.0), mix(vec3(1.10, 0.66, 0.98), vec3(0.98, 0.82, 0.66), smoothstep(0.40, 0.62, big)), heath * w[0] * smoothstep(3.0, 22.0, dist));          // from afar the bells give the hills their colour, brown where they are over
  #endif
  if (heath > 0.0) ground *= mix(vec3(1.0), vec3(1.10, 0.86, 0.86), heath * w[0]);
  if (steep > 0.01) {                                                   // beds of different stone, streaks of rain, patches
    float layers = texture2D(tMask, vec2(vW.y * 0.115 + big * 0.35, 0.31 + (vW.x + vW.z) * 0.004)).r, rain = texture2D(tMask, vec2((vW.x - vW.z) * 0.075, vW.y * 0.010 + 0.4)).a;
    ground *= mix(vec3(1.0), (0.62 + 0.62 * texture2D(tMask, P.yx * 0.043 + vW.y * 0.031).a) * mix(vec3(0.66, 0.68, 0.70), vec3(1.30, 1.22, 1.08), smoothstep(0.25, 0.75, layers)) * (1.0 - 0.5 * smoothstep(0.50, 0.80, rain)), steep);
  }
  ground *= mix(0.56, 1.0, shelf);
  float bare = smoothstep(uGrassFar * 0.40, uGrassFar * 0.85, dist) * (1.0 - max(max(w[2], w[5]), max(w[3], w[7])));          // where no blades are drawn any more the ground shows their clumps
  if (bare > 0.01) { float cl = texture2D(tMask, P * 0.37 + vW.y * 0.21).r * 0.6 + texture2D(tMask, P.yx * 1.15 + vW.y * 0.5).g * 0.4; ground *= mix(vec3(1.0), mix(vec3(0.42, 0.48, 0.40), vec3(1.34, 1.30, 1.16), smoothstep(0.22, 0.78, cl)), bare * 0.85); }
  #ifdef REAL_MARSH
  { float sph = texture2D(tMask, P * 0.055 + 0.7).a, red = texture2D(tMask, P * 0.19 + 0.3).r; ground *= mix(vec3(1.0), mix(mix(vec3(0.92, 0.94, 0.62), vec3(1.20, 1.02, 0.52), smoothstep(0.35, 0.65, sph)), vec3(1.10, 0.58, 0.44), smoothstep(0.62, 0.78, red) * 0.8), w[0]); }          // peat moss: olive, golden, wine red
  float shore = nearWater * smoothstep(0.34, 0.02,
  #else
  float shore = nearWater * smoothstep(0.62, 0.02,
  #endif
    vW.y - uWater.x + (mid - 0.5) * 0.35);
  float wet = clamp(smoothstep(0.05, 0.75, w[3]) + w[2] * 0.30 + shore, 0.0, 1.0), level = w[3] * (0.60 + 0.5 * mid) + (0.5 - relief) * 0.30 + (crumb.r - 0.5) * 0.16, pool = smoothstep(0.52, 0.74, level) * (1.0 - smoothstep(0.0, 0.15, shore) * 0.9);
  #ifdef REAL_MARSH
  pool *= smoothstep(0.985, 0.998, gN.y) * smoothstep(0.68, 0.88, level);          // puddles lie only where it is level
  #endif
  ground *= 1.0 - 0.22 * smoothstep(0.05, 0.50, mk.g);
  ground *= mix(1.0, mix(0.80, 0.86, smoothstep(8.0, 40.0, dist)), clamp(wet * 0.45 + smoothstep(0.42, 0.68, level) * 0.55, 0.0, 1.0));       // the earth around a puddle is soaked and dark, so the water has no outline
  // ash: blown into long drifts, thin and dirty between them, darker where it is trodden or mixed with soil; charred flakes in it
  vec2 aw = vec2(dot(P, vec2(0.86, -0.51)), dot(P, vec2(0.51, 0.86)));
  float drift = texture2D(tMask, aw * vec2(0.030, 0.105) + 0.13).a * 0.62 + fine.r * 0.24 + mid * 0.14;
  float ash = ashOn(gN.y, lt.b, drift, relief) * mix(0.40, 1.0, smoothstep(0.34, 0.62, drift + (0.5 - relief) * 0.30)) * (1.0 - 0.45 * w[0]) * (1.0 - wet) * (1.0 - smoothstep(0.03, 0.40, mk.g)) * (1.0 - smoothstep(0.0, 0.2, under));
  #ifdef REAL_WOOD
  ash *= smoothstep(0.40, 0.66, mid * 0.6 + fine.r * 0.4 + 0.25 * w[0] - 0.30 * worn);          // cushions of moss, bare leaf mould between them
  #endif
  ground = mix(ground, uAshCol * (0.55 + 0.75 * relief) * (0.72 + 0.56 * fine.g) * mix(1.0, 0.30, smoothstep(0.80, 0.93, texture2D(tMask, P * 1.13).b) * smoothstep(24.0, 8.0, dist)), ash);
  float bed = smoothstep(0.0, 0.05, under);                            // under water: green-brown, darker with depth, a moving net of light in the shallows
  if (bed > 0.0) {
    vec2 cu = P * 0.55 + (fine.rg - 0.5) * 0.5;
    float net = abs(texture2D(tMask, cu * 0.9 + uTime * vec2(0.031, 0.012)).r - texture2D(tMask, cu * 0.8 - uTime * vec2(0.022, 0.027)).g);
    #ifdef REAL_MARSH
    ground *= mix(vec3(1.0), exp(-vec3(1.6, 2.7, 4.4) * max(under, 0.0)) * vec3(0.92, 0.78, 0.60), bed);          // brown as tea
    #else
    ground *= mix(vec3(1.0), exp(-vec3(2.3, 1.35, 1.75) * max(under, 0.0)) * vec3(0.80, 0.86, 0.66) * (1.0 + 0.9 * smoothstep(0.10, 0.0, net) * exp(-under * 2.2)), bed);
    #endif
  }
  #ifdef REAL_WOOD
  ground *= mix(vec3(1.0), vec3(0.78, 0.76, 0.73), worn) * mix(vec3(1.0), vec3(0.50, 0.58, 0.44), smoothstep(0.93, 0.74, gN.y) * (1.0 - steep)) * mix(vec3(1.0), vec3(0.48, 0.55, 0.48), steep * (1.0 - crag));                // the way stays the paler band
  #endif
  diffuseColor.rgb = ground * lt.g;
  gGloss = wet * 0.10 * (1.0 - bed) + 0.01 + 0.035 * w[5] * (1.0 - ash);
`;
const GROUND_NORMAL = /* glsl */`
  vec3 wN = gN;
  #ifndef REAL_LOW
    vec3 nA = textureGrad(tGroundN, vec3(uA, float(a)), px / layerSize(a), py / layerSize(a)).xyz;
    vec3 nB = wb > 0.004 ? textureGrad(tGroundN, vec3(uB, float(b)), qx / layerSize(b), qy / layerSize(b)).xyz : nA;
    vec2 nn = (mix(nA.xy, nB.xy, tB) * 2.0 - 1.0) * (1.0 - pool) * (1.35 - 0.8 * ash);
    wN = normalize(vec3(gN.x + nn.x, gN.y, gN.z - nn.y));
  #endif
  normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
`;
export const SKY_LOOK = /* glsl */`
uniform vec4 uSkyDeep[2];
vec3 skyAt(vec3 d, float lod) {
  float el = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963;
  vec2 uv = vec2(atan(d.x, d.z) * 0.15915494 + uSkyTurn, 1.0 - pow(el, 0.86) * 0.97 - 0.028);
  vec3 c = vec3(0.0);
  if (uSkyMix.x > 0.002) c += textureLod(tSkies, vec3(uv, 0.0), lod).rgb * uSkyMix.x;
  if (uSkyMix.y > 0.002) c += textureLod(tSkies, vec3(uv, 1.0), lod).rgb * uSkyMix.y;
  if (uSkyMix.z > 0.002) c += textureLod(tSkies, vec3(uv, 2.0), lod).rgb * uSkyMix.z;
  return c * 3.0 * mix(uSkyDeep[1].xyz, uSkyDeep[0].xyz, smoothstep(0.02, 0.55, d.y));
}
`;
/** What a puddle shows: the last picture where the way of the mirrored light meets something in it, else a dark line of trees under the sky. */
export const MIRROR = /* glsl */`
vec3 mirrorAt(vec3 from, vec3 rd, vec3 dusk, vec3 haze) {
  float az = atan(rd.x, rd.z), tree = 0.13 + 0.17 * texture2D(tMask, vec2(az * 0.42 + from.x * 0.002, 0.37)).a + 0.05 * texture2D(tMask, vec2(az * 3.1, 0.71)).a;
#ifdef REAL_MARSH
  tree = 0.02 + (tree - 0.13) * 0.55;
#endif
  vec3 far = mix(mix(skyAt(normalize(vec3(rd.x, max(rd.y, 0.02), rd.z)), 2.0) * 0.72, haze, exp(-max(rd.y, 0.0) * 5.0) * 0.8), dusk, smoothstep(tree + 0.10, tree - 0.05, rd.y));
#ifdef REAL_MARSH
#define MIRROR_STEPS 16
#else
#define MIRROR_STEPS 12
#endif
#ifdef REAL_RELIEF
  if (uLast.z > 0.5) {
    float t = 0.35, was = 0.0, hit = -1.0;
    for (int i = 0; i < MIRROR_STEPS; i++) {
      vec4 q = uLastVP * vec4(from + rd * t, 1.0); vec2 uv = q.xy / q.w * 0.5 + 0.5;
      if (q.w <= 0.1 || uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
      float gap = q.w - textureLod(tLastZ, uv, 0.0).r;
      if (gap > 0.0) { if (gap < 0.6 + (t - was) * 1.3) hit = t; break; }
      was = t; t *= 1.50;
    }
    if (hit > 0.0) {
      for (int i = 0; i < 4; i++) { float m = (was + hit) * 0.5; vec4 q = uLastVP * vec4(from + rd * m, 1.0); if (q.w > textureLod(tLastZ, q.xy / q.w * 0.5 + 0.5, 0.0).r) hit = m; else was = m; }
      vec4 q = uLastVP * vec4(from + rd * hit, 1.0); vec2 uv = q.xy / q.w * 0.5 + 0.5, e = smoothstep(vec2(0.0), vec2(0.06), uv) * smoothstep(vec2(1.0), vec2(0.94), uv);
      far = mix(far, min(textureLod(tLast, uv, 0.0).rgb, vec3(6.0)), e.x * e.y);
    }
  }
#endif
  return far;
}
`;
const GROUND_END = /* glsl */`
  #ifdef REAL_WOOD
  { float glare = max(dot(outgoingLight, vec3(0.30, 0.55, 0.15)) - 0.035, 0.0); outgoingLight *= 1.0 / (1.0 + glare * 8.0); }       // moonlight on bare earth is silver, never snow
  #else
  { float glare = max(dot(outgoingLight, vec3(0.30, 0.55, 0.15)) - 0.20, 0.0); outgoingLight *= 1.0 / (1.0 + glare * 2.4); }       // close to a fire the ground keeps its colours
  #endif
  outgoingLight += diffuseColor.rgb * uWarm * (lt.r * 2.3 * uFlick) * (0.45 + 0.55 * wN.y);
  #ifdef REAL_WOOD
  outgoingLight += (diffuseColor.rgb + 0.012) * vec3(0.30, 1.55, 1.40) * cold * (0.88 + 0.12 * sin(uTime * 0.9 + vW.x)) * (0.45 + 0.55 * wN.y);
  #endif
  #ifndef REAL_LOW
  if (pool > 0.01) {                                                  // brown water: the evening sky, flames and windows in it, broken by ripples
    vec3 vDir = normalize(vW - uEye);
    vec2 rip = vec2(texture2D(tMask, P * 0.9 + uTime * 0.021).a, texture2D(tMask, P.yx * 0.83 - uTime * 0.017).a) - 0.5;
    vec3 rd = reflect(vDir, normalize(vec3(rip.x * 0.045 + wN.x * 0.05, 1.0, rip.y * 0.045 + wN.z * 0.05)));
    rd.y = max(rd.y, 0.01);
    float fr = 0.09 + 0.86 * pow(1.0 - saturate(-vDir.y), 3.1);
    vec3 dusk = vec3(0.012, 0.014, 0.012), haze = vec3(0.2);
    #ifdef USE_FOG
    haze = fogColor; dusk += fogColor * (0.24 + 0.36 * smoothstep(4.0, 40.0, dist));
    #endif
    vec3 mirror = mirrorAt(vW + vec3(0.0, 0.03, 0.0), rd, dusk, haze);
    for (int i = 0; i < 4; i++) {
      vec3 tf = uFires[i].xyz - vW; float al = dot(tf, rd);
      if (al > 0.0 && uFires[i].w > 0.0) { vec3 off = tf - rd * al; off.y *= 0.42; mirror += uWarm * uFires[i].w * uFlick * exp(-dot(off, off) * 5.0); }
    }
    outgoingLight = mix(outgoingLight * (1.0 - 0.45 * pool), mirror, pool * min(fr, 0.80) * (1.0 - 0.80 * smoothstep(9.0, 42.0, dist)));
  }
  #endif
  #include <opaque_fragment>`;

export function groundMaterial(low, relief) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.defines = low ? { REAL_LOW: 1 } : relief ? { REAL_RELIEF: 1 } : {};
  return patch(m, `ground${low ? 'Low' : relief ? 'Relief' : ''}`, pick(...(relief ? ['tLast', 'tLastZ', 'uLastVP', 'uLast'] : []), 'uGrassFar', 'uSunDir', 'uFires', 'tGround', 'tGroundN', 'tMap', 'tMask', 'tLit', 'uMask', 'tSkies', 'uSkyTurn', 'uSkyMix', 'uSkyDeep', 'uWater', 'uEye', 'uWarm', 'uFlick'), [
    ['#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;'],
    ['#include <begin_vertex>', '#include <begin_vertex>\nvW = transformed; vWN = normal;'],
  ], [
    ['#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray tGround; uniform sampler2DArray tGroundN; uniform sampler2D tMap; uniform sampler2D tMask; uniform sampler2D tLit; uniform sampler2DArray tSkies; uniform vec4 uSkyMix; uniform vec4 uWater;
uniform vec4 uMask; uniform float uGrassFar; uniform float uSkyTurn; uniform vec3 uEye; uniform vec3 uSunDir; uniform vec4 uFires[4]; uniform float uTime; uniform vec3 uWarm; uniform float uFlick;
varying vec3 vW; varying vec3 vWN;
#ifdef REAL_MARSH
vec3 layerTint(int i) { return i == 0 ? vec3(0.52, 0.56, 0.36) : i == 1 ? vec3(0.62, 0.55, 0.44) : i == 2 ? vec3(0.42, 0.40, 0.37) : i == 3 ? vec3(0.44, 0.39, 0.33) : i == 5 ? vec3(0.6) : vec3(0.7, 0.66, 0.55); }
#elif defined(REAL_HEATH)
vec3 layerTint(int i) { return i == 0 ? vec3(0.60, 0.60, 0.40) : i == 1 ? vec3(0.62, 0.58, 0.50) : i == 2 ? vec3(0.62, 0.60, 0.56) : i == 3 ? vec3(0.52, 0.48, 0.42) : i == 4 ? vec3(0.80, 0.82, 0.84) : i == 5 ? vec3(0.78, 0.80, 0.82) : vec3(0.75); }
#elif defined(REAL_WOOD)
vec3 layerTint(int i) { return i == 0 ? vec3(0.31, 0.37, 0.24) : i == 1 ? vec3(0.62, 0.58, 0.52) : i == 2 ? vec3(0.235, 0.235, 0.225) : i == 3 ? vec3(0.62, 0.64, 0.64) : i == 4 ? vec3(0.80, 0.86, 0.90) : vec3(0.8); }
#else
vec3 layerTint(int i) { return i == 0 ? vec3(0.55, 0.67, 0.42) : i == 2 ? vec3(0.80, 0.90, 0.98) : i == 3 ? vec3(0.84, 0.92, 0.98) : i == 4 ? vec3(0.86, 0.90, 0.95) : i == 5 ? vec3(0.72, 0.74, 0.78) : i == 7 ? vec3(0.95, 0.93, 0.86) : vec3(1.0); }
#endif
float layerSize(int i) { return i == 0 ? 2.6 : i == 1 ? 2.3 : i == 2 ? 2.9 : i == 3 ? 2.6 : i == 5 ? 2.15 : i == 6 ? 1.7 : i == 7 ? 2.2 : 5.5; }
#ifdef REAL_RELIEF
uniform sampler2D tLast; uniform highp sampler2D tLastZ; uniform highp mat4 uLastVP; uniform vec4 uLast;
#endif
${SKY_LOOK}${low ? '' : MIRROR}`],
    ['#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${SHINE}`],
    ['#include <map_fragment>', GROUND_MAP],
    ['#include <normal_fragment_maps>', GROUND_NORMAL],
    ['#include <opaque_fragment>', GROUND_END], ...NO_ENV,
  ]);
}

// ───────────────────────────────────────────── stone, timber, thatch, plaster, bark ─────────────────────────────────────────────

const SOLID_VERT = (inst) => [                                       // vFoot: height over the own foot
  ['#include <common>', `#include <common>\nattribute vec4 aCol; attribute float aLayer; attribute vec2 aUv;
flat varying float vLayer; varying vec2 vU; varying vec4 vCol; varying vec3 vWN; varying vec3 vW; ${inst ? 'varying float vFade;\n#ifdef REAL_WOOD\nvarying float vFoot;\n#endif' : ''}\n${inst ? INSTANCE : ''}`],
  ['#include <beginnormal_vertex>', inst ? 'vec3 objectNormal = turn(normal);' : 'vec3 objectNormal = normal;'],
  ['#include <begin_vertex>', `vec3 transformed = ${inst ? 'turn(position) * iA.w + iA.xyz' : 'position'};
    vLayer = aLayer; vU = aUv; vCol = vec4(aCol.rgb * 1.992${inst ? ' * iB.z' : ''}, aCol.a); vWN = objectNormal; vW = transformed;${inst ? ' vFade = iB.w;\n#ifdef REAL_WOOD\nvFoot = position.y * iA.w;\n#endif' : ''}`],
];

/** `ash`: a layer of it on what looks up (off for those who lay their own: the amount is `U.uAsh`). */
export function solidMaterial({ instanced = false, low = false, glow = false, sight = true, ash = false } = {}) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.defines = low ? { REAL_LOW: 1 } : {};
  return patch(m, `solid${instanced ? 'I' : ''}${low ? 'Low' : ''}${glow ? 'Glow' : ''}${sight ? 'S' : ''}${ash ? 'Ash' : ''}`, pick('tSolid', 'tSolidN', 'uSight', 'uWarm', 'uFlick'), SOLID_VERT(instanced), [
    ['#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray tSolid; uniform sampler2DArray tSolidN; uniform sampler2D tMask; uniform vec3 uWarm; uniform float uFlick;
flat varying float vLayer; varying vec2 vU; varying vec4 vCol; varying vec3 vWN; varying vec3 vW; ${instanced ? 'varying float vFade;\n#ifdef REAL_WOOD\nvarying float vFoot;\n#endif' : ''}
${sight ? SIGHT_PARS : ''}${HASH}`],
    ['#include <clipping_planes_fragment>', `${instanced ? FADE : ''}${sight ? sightBody('0.3, 1.5', 0.12) : '#include <clipping_planes_fragment>'}`],
    ['#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${SHINE}`],
    ['#include <map_fragment>', /* glsl */`
      vec3 sUv = vec3(vU, floor(vLayer + 0.5));
      vec4 sT = texture(tSolid, sUv);
      float upward = smoothstep(0.35, 0.95, normalize(vWN).y);
      diffuseColor.rgb = sT.rgb * vCol.rgb;
${instanced ? /* glsl */`      #ifdef REAL_WOOD
      if (vLayer > 7.5 && vLayer < 9.5 || vLayer > 15.5 || vLayer > 6.5 && vLayer < 7.5) {      // bark: moss climbs from the foot, higher on the weather side
        vec4 an = texture2D(tMask, vec2(vW.x + vW.z, vW.y * 0.7) * 0.31), aw = texture2D(tMask, vW.xz * 0.11 + vW.y * 0.045); float lum = dot(sT.rgb, vec3(0.333));
        float side = dot(normalize(vWN), vec3(-0.80, 0.25, -0.55)) * 0.5 + 0.5, k = smoothstep(4.6 * side + 0.7, -0.2, vFoot + (aw.a - 0.5) * 3.2) + 0.35 * side * smoothstep(0.55, 0.75, aw.r);
        k = smoothstep(0.32, 0.85, k + (an.r - 0.5) * 0.7 + (lum - 0.14) * 1.1) * 0.86;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.020, 0.036, 0.010), vec3(0.060, 0.092, 0.022), an.g) * (0.45 + 3.0 * lum) * min(dot(vCol.rgb, vec3(0.4)), 1.2), k);
      }
      #endif
` : ''}${ash ? /* glsl */`      if (uAshes > 0.01 && upward > 0.0) {
        vec4 an = texture2D(tMask, vW.xz * 0.23 + vW.y * 0.05);
        float lum = dot(sT.rgb, vec3(0.333));
        diffuseColor.rgb = mix(diffuseColor.rgb, uAshCol * (0.85 + 0.3 * an.g), ashOn(normalize(vWN).y + 0.12, smoothstep(0.12, 0.55, dot(vCol.rgb, vec3(0.333))), an.a * 0.6 + an.r * 0.4, 0.5 - lum) * 0.92);
      }` : ''}`],
    ['#include <normal_fragment_maps>', /* glsl */`
      #ifndef REAL_LOW
        vec3 sN = texture(tSolidN, sUv).xyz;
        vec2 nq = (sN.xy * 2.0 - 1.0) * 1.2;
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
        vec2 s0 = dFdx(vU), s1 = dFdy(vU);
        vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
        vec3 tT = q1p * s0.x + q0p * s1.x, tB = q1p * s0.y + q0p * s1.y;
        float tL = max(dot(tT, tT), dot(tB, tB));
        if (tL > 1.0e-18) normal = normalize((tT * nq.x - tB * nq.y) * inversesqrt(tL) + normal);
        gGloss = (1.0 - sN.z) * (vLayer > 5.5 && vLayer < 7.5 ? 0.012 : 0.05);          // rock and stumps are dull: more turned them orange in the low sun
      #endif`],
    ['#include <opaque_fragment>', `if (!(dot(outgoingLight, vec3(1.0)) < 1.0e5)) outgoingLight = vec3(0.02);          // a broken normal must not glow through the whole picture
${glow ? /* glsl */`
      if (vCol.a > 0.01) {
        if (vCol.a < 0.5) {                                             // embers in the ash
          vec2 e = vU * 9.0, ei = floor(e), ef = fract(e); ef = ef * ef * (3.0 - 2.0 * ef);
          float en = mix(mix(ign(ei * 7.0), ign((ei + vec2(1, 0)) * 7.0), ef.x), mix(ign((ei + vec2(0, 1)) * 7.0), ign((ei + 1.0) * 7.0), ef.x), ef.y);
          outgoingLight += mix(vec3(1.0, 0.10, 0.01), vec3(1.0, 0.45, 0.08), en) * vCol.a * uFlick * 5.0 * smoothstep(0.38, 0.95, en);
        } else if (vCol.a < 0.9) {                                      // a room behind old glass: the line of sight goes on to its walls
          vec3 wn = normalize(vWN), tx = normalize(cross(vec3(0.0, 1.0, 0.0), wn)), rel = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
          vec3 ry = normalize(vec3(dot(rel, tx), rel.y, max(-dot(rel, wn), 0.02)));
          vec2 pq = vU / 0.3; pq.y = 1.0 - pq.y;
          ry.xy += (sT.gr - 0.25) * 0.10;                               // uneven panes
          vec3 at = vec3(pq * vec2(0.62, 0.74), 0.0), lo = vec3(-0.95, -0.95, 0.0), hi = vec3(1.55, 1.25, 2.3);
          vec3 tt = (mix(lo, hi, step(0.0, ry)) - at) / (abs(ry) + 0.0001) * sign(ry);
          float th = min(tt.x, min(tt.y, tt.z));
          vec3 hit = at + ry * th, toC = vec3(0.50, 0.05, 1.35) - hit;
          float lamp = 1.0 / (0.30 + dot(toC, toC) * 1.5);
          vec3 wall = th == tt.z ? vec3(0.62, 0.46, 0.30) : th == tt.y ? vec3(0.30, 0.20, 0.12) : vec3(0.52, 0.38, 0.25);
          if (th == tt.z) {                                             // shelf with jars, a doorway
            float sh = smoothstep(0.03, 0.0, abs(hit.y - 0.62)) + step(0.62, hit.y) * step(hit.y, 0.62 + 0.10 + 0.10 * ign(vec2(floor(hit.x * 7.0), 3.0) * 17.0)) * step(0.35, fract(hit.x * 7.0)) * step(-0.4, hit.x) * step(hit.x, 0.7);
            wall *= 1.0 - 0.72 * clamp(sh, 0.0, 1.0);
            wall *= 1.0 - 0.6 * step(abs(hit.x - 1.12), 0.28) * step(hit.y, 0.85);
          } else wall *= 0.75 + 0.25 * step(0.12, fract((th == tt.y ? hit.x : hit.y) * 3.0));
          float curtain = smoothstep(0.24, 0.16, min(pq.x, 1.0 - pq.x) + 0.05 * sin(pq.y * 9.0)) * 0.9;
          vec3 room = wall * vec3(1.0, 0.50, 0.17) * lamp * 1.55;
          room = mix(room, vec3(0.75, 0.27, 0.09) * (0.34 + 0.16 * sin(pq.x * 90.0)), curtain);
          vec2 cn = (toC.xy + hit.xy - at.xy) - ry.xy / ry.z * 1.35;                  // the candle itself
          room += vec3(1.0, 0.55, 0.18) * exp(-dot(cn, cn) * 240.0) * 3.0;
          float grime = 1.0 - 0.55 * smoothstep(0.32, 0.5, max(abs(pq.x - 0.5), abs(pq.y - 0.5)));
          outgoingLight = room * uFlick * grime * (0.72 + 0.5 * sT.g) + outgoingLight * 0.5;
        } else {                                                        // the flame in a lantern, seen through horn
          vec2 pq = vU / vec2(0.1, 0.2) - 0.5;
          outgoingLight = mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.62, 0.26), exp(-dot(pq, pq) * 6.0)) * uFlick * (0.7 + 2.6 * exp(-dot(pq * vec2(1.3, 1.0), pq) * 7.0));
        }
      }` : ''}
      #include <opaque_fragment>`], ...NO_ENV,
  ]);
}

// ───────────────────────────────────────────── cliffs and boulders ─────────────────────────────────────────────

/** Scanned stone: its own picture for the large shapes, a tiled one for the grain nearby, moss on what looks up, damp and soil at the foot. */
export function rockMaterial({ instanced = true, low = false } = {}) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  if (!instanced) { m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide; }          // cliffs are shells: a few are seen from behind, too
  m.defines = low ? { REAL_LOW: 1 } : {};
  return patch(m, `rock${instanced ? 'I' : ''}${low ? 'Low' : ''}`, pick('tRock', 'tRockN', 'tGround', 'tGroundN', 'uSight'), [
    ['#include <common>', `#include <common>\nattribute vec4 aCol; attribute float aLayer; attribute vec2 aUv;
flat varying float vLayer; varying vec2 vU; varying vec4 vCol; varying vec3 vWN; varying vec3 vW; varying float vFoot; ${instanced ? 'varying float vFade;' : ''}\n${instanced ? INSTANCE : ''}`],
    ['#include <beginnormal_vertex>', instanced ? 'vec3 objectNormal = turn(normal);' : 'vec3 objectNormal = normal;'],
    ['#include <begin_vertex>', `vec3 transformed = ${instanced ? 'turn(position) * iA.w + iA.xyz' : 'position'};
      vLayer = aLayer; vU = aUv; vCol = vec4(aCol.rgb * 1.992${instanced ? ' * iB.z' : ''}, aCol.a); vWN = objectNormal; vW = transformed; vFoot = ${instanced ? 'position.y * iA.w' : 'aCol.a * 4.0'};${instanced ? ' vFade = iB.w;' : ''}`],
  ], [
    ['#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray tRock; uniform sampler2DArray tRockN; uniform sampler2DArray tGround; uniform sampler2DArray tGroundN; uniform sampler2D tMask;
flat varying float vLayer; varying vec2 vU; varying vec4 vCol; varying vec3 vWN; varying vec3 vW; varying float vFoot; ${instanced ? 'varying float vFade;' : ''}
${SIGHT_PARS}${HASH}`],
    ['#include <clipping_planes_fragment>', `${instanced ? FADE : ''}${sightBody('0.4, 1.8', 0.12)}`],
    ['#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${SHINE}`],
    ['#include <map_fragment>', /* glsl */`
      vec3 rUv = vec3(vU, floor(vLayer + 0.5)), gN = normalize(vWN);
      vec3 stone = texture(tRock, rUv).rgb;
      float dist = length(vViewPosition), near = smoothstep(26.0, 7.0, dist);
      float patchy = texture2D(tMask, vec2(vW.x + vW.z, vW.y * 1.4) * 0.027).a, spot = texture2D(tMask, vW.xz * 0.11 + vW.y * 0.05).a;
      vec3 aN = abs(gN);
      vec2 dP = aN.y > 0.72 ? vW.xz : aN.x > aN.z ? vW.zy : vW.xy;
      vec3 wx = dFdx(vW), wy = dFdy(vW);
      vec2 dx = aN.y > 0.72 ? wx.xz : aN.x > aN.z ? wx.zy : wx.xy, dy = aN.y > 0.72 ? wy.xz : aN.x > aN.z ? wy.zy : wy.xy;
      if (near > 0.004) {
        float grain = dot(textureGrad(tGround, vec3(dP / 2.1, 4.0), dx / 2.1, dy / 2.1).rgb, vec3(0.333));
        stone *= mix(1.0, clamp(0.30 + grain * 5.6, 0.45, 1.75), near * 0.72);
      }
      float coarse = smoothstep(8.0, 20.0, dist) * smoothstep(110.0, 60.0, dist);                     // from afar: cracks and layers of a larger size keep it crisp
      if (coarse > 0.004) {
        float grain = dot(textureGrad(tGround, vec3(dP / 8.3 + 0.37, 4.0), dx / 8.3, dy / 8.3).rgb, vec3(0.333));
        stone *= mix(1.0, clamp(0.22 + grain * 6.4, 0.35, 1.9), coarse * 0.8);
      }
      float face = abs(normalize(cross(wx, wy)).y);                                                      // moss only where the stone itself lies flat
      float up = min(gN.y, face + 0.12) + (spot - 0.5) * 0.55 + (patchy - 0.5) * 0.35;
      float moss = smoothstep(0.48, 0.80, up);
      #ifdef REAL_MINE
      moss = 0.0;
      #endif
      float wet = texture2D(tMask, vec2((vW.x - vW.z) * 0.075, vW.y * 0.010 + 0.4)).a;                    // dark streaks where water runs down
      stone *= (0.42 + 0.68 * patchy) * mix(vec3(0.96, 0.98, 0.99), vec3(1.10, 0.99, 0.84), spot) * (1.0 - 0.62 * smoothstep(0.50, 0.80, wet) * smoothstep(0.75, 0.2, aN.y));
      if (moss > 0.004) stone = mix(stone, textureGrad(tGround, vec3(vW.xz / 1.7, 0.0), wx.xz / 1.7, wy.xz / 1.7).rgb * vec3(0.72, 0.92, 0.46), moss * 0.88);
      float foot = smoothstep(2.4, 0.2, vFoot + (spot - 0.5) * 1.8);
      stone *= mix(vec3(1.0), vec3(0.56, 0.58, 0.50), foot);
      if (uAshes > 0.01) stone = mix(stone, uAshCol * (0.8 + 0.4 * spot), ashOn(min(gN.y, face + 0.2) + 0.10, 1.0, spot, 0.5) * 0.9);
      diffuseColor.rgb = stone * vCol.rgb${STYLE.wood ? ' * vec3(0.66, 0.70, 0.70)' : ''};`],
    ['#include <normal_fragment_maps>', /* glsl */`
      #ifndef REAL_LOW
        vec3 sN = texture(tRockN, rUv).xyz;
        vec2 nq = (sN.xy * 2.0 - 1.0) * 1.25;
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
        vec2 s0 = dFdx(vU), s1 = dFdy(vU);
        vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
        vec3 tT = q1p * s0.x + q0p * s1.x, tB = q1p * s0.y + q0p * s1.y;
        float tL = max(dot(tT, tT), dot(tB, tB));
        vec3 flatN = normal;
        if (tL > 1.0e-18) normal = normalize((tT * nq.x - tB * nq.y) * inversesqrt(tL) * (1.0 - moss * 0.7) + normal);
        if (near > 0.004) {
          vec2 gn = (textureGrad(tGroundN, vec3(dP / 2.1, 4.0), dx / 2.1, dy / 2.1).xy * 2.0 - 1.0) * near * (1.0 - moss * 0.6) * 0.9;
          vec3 gw = aN.y > 0.72 ? vec3(gn.x, 0.0, -gn.y) : aN.x > aN.z ? vec3(0.0, gn.y, gn.x) : vec3(gn.x, gn.y, 0.0);
          normal = normalize(normal + (viewMatrix * vec4(gw, 0.0)).xyz);
        }
        gGloss = 0.018 + 0.05 * foot;
      #endif`],
    ['#include <opaque_fragment>', /* glsl */`{ float glare = max(dot(outgoingLight, vec3(0.30, 0.55, 0.15)) - 0.16, 0.0); outgoingLight *= 1.0 / (1.0 + glare * 2.6); }          // a wall in the low sun keeps its drawing
      #include <opaque_fragment>`], ...NO_ENV,
  ]);
}

// ───────────────────────────────────────────── leaves, needles, grass ─────────────────────────────────────────────

/** Gusts run over the land as patches of wind; what stands in one leans, shakes and shows the pale side of its leaves. */
const WIND = /* glsl */`
const vec2 WIND_DIR = vec2(0.86, -0.51);
float gustAt(vec2 p) { float g = texture2D(tMask, p * 0.0105 - uTime * 0.052 * WIND_DIR).a; return smoothstep(0.34, 0.86, g); }
vec3 blow(vec3 p, float k, float seed, float crooked) {
  float t = uTime, g = 0.30 + 1.25 * gustAt(p.xz);
  #ifdef REAL_HEATH
  g *= 1.45;                                                            // up here the wind owns everything
  #endif
  vec2 sway = vec2(sin(t * 1.25 + p.x * 0.35 + seed * 6.0), cos(t * 1.05 + p.z * 0.31 + seed * 4.0)) * 0.075 * g;
  vec2 shake = vec2(sin(t * 4.3 + p.z * 2.1 + p.y * 1.7 + seed * 9.0), cos(t * 4.9 + p.x * 2.3 + p.y * 1.3)) * 0.024 * g;
  vec2 own = vec2(sin(seed * 41.0 + p.x * 0.9), cos(seed * 29.0 + p.z * 0.8)) * crooked;             // every tuft grows a little crooked, each its own way: else the meadow looks combed
  vec2 o = sway + shake + own + WIND_DIR * 0.11 * g;
  return p + vec3(o.x, -dot(o, o) * 1.1, o.y) * k;
}
`;
const LEAF_LIGHT = /* glsl */`
uniform float uThrough;
void RE_Direct_Leaf(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in LambertMaterial m, inout ReflectedLight r) {
  float nl = dot(n, l.direction), through = pow(saturate(dot(-v, l.direction)), 3.0) * uThrough;
  r.directDiffuse += l.color * RECIPROCAL_PI * (m.diffuseColor * (saturate(nl * 0.72 + 0.28) + 0.42 * saturate(dot(v, l.direction))) +          // blades and leaves stand upright: with the sun behind the eye they are lit full on
     m.diffuseColor * vec3(1.08, 1.13, 0.80) * through);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
`;
/** Coverage that survives the small mip levels: leaves do not thin out with distance. */
const CUT = (cut, boost) => /* glsl */`
  vec4 lT = texture2D(tPlants, vU);
  vec2 lS = vec2(textureSize(tPlants, 0)), lx = dFdx(vU) * lS, ly = dFdy(vU) * lS;
  float lm = max(0.0, 0.5 * log2(max(dot(lx, lx), dot(ly, ly))));
  float lA = lT.a * (1.0 + lm * ${boost});${boost === '0.15' ? `
  if (vU.x > 0.75 && vU.y > 0.5 && vU.y < 0.625)                                    // hanging twigs of the willow: far away they would run together into broad brush strokes
    lA *= mix(1.0, 0.12 + 1.25 * smoothstep(0.38, 0.60, texture2D(tMask, vec2(vU.x * 23.0, vU.y * 1.6)).r), min(0.25 + lm * 0.5, 1.0));` : ''}
  if (uSoft > 0.5) { lA = (lA - ${cut}) / max(fwidth(lA), 0.0001) + 0.5; if (lA < 0.04) discard; diffuseColor.a = min(lA, 1.0); }      // several samples per pixel: soft edges
  else if (lA < ${cut}) discard;
`;
const LEAF_VERT = (kind, tilt) => [
  ['#include <common>', `#include <common>\nattribute vec4 aCol; attribute vec2 aUv; ${kind === 'tree' ? '' : 'attribute vec2 iU;'} attribute float aWind;
uniform vec4 uFeet[8]; uniform vec4 uPress[8]; uniform float uGrassFar; uniform sampler2D tLit; uniform vec4 uMask; varying float vAsh; uniform float uAshes;
varying vec2 vU; varying vec3 vC; varying float vFade; varying float vWarm; varying float vSheen;${kind === 'bush' ? ' varying float vTip;' : ''}\n${INSTANCE}${WIND}`],
  ['#include <beginnormal_vertex>', 'vec3 objectNormal = turn(normal);'],
  ['#include <begin_vertex>', `float iS = iA.w;
    ${kind === 'grass' ? `{ float d = distance(iA.xyz, uEye), reach = uGrassFar * (1.0 - 0.86 * pow(iB.w, 0.42)); iS *= smoothstep(reach, reach * 0.72, d);
}` : ''}
    vec3 transformed = blow(turn(position${kind === 'grass' ? ' * vec3(1.15, 0.92 + 0.5 * iB.w, 1.15)' : ''}) * iS + iA.xyz, aWind * ${kind === 'tree' ? '1.0' : kind === 'grass' ? 'iS * 1.5' : 'iA.w'}, iB.w, ${kind === 'grass' ? '0.12' : '0.0'});
    ${tilt ? 'transformed.y += dot(transformed.xz - iA.xz, iU);' : ''}
    ${kind === 'grass' ? `float down = 0.0;                           // seen from above a tuft is a star of dark blades: there it lies over, away from the eye, and its roots take the tone of the ground
    { vec3 toE = uEye - iA.xyz; float far = length(toE.xz); down = smoothstep(0.30, 0.75, toE.y / max(length(toE), 0.1)); float up = max(transformed.y - iA.y, 0.0); transformed.xz -= toE.xz / max(far, 0.2) * up * 0.95 * down; transformed.y -= up * 0.30 * down; }` : ''}
    vSheen = ${kind === 'grass' ? 'gustAt(iA.xz) * aWind' : '0.0'};
    vAsh = ${STYLE.wood ? '0.45 * ' : ''}uAshes * ${kind === 'grass' ? '(0.34 + 0.52 * aWind)' : kind === 'bush' ? 'smoothstep(0.15, 1.0, objectNormal.y) * 0.42 * (1.0 - 0.65 * aWind); vTip = aWind' : 'smoothstep(0.15, 1.0, objectNormal.y) * 0.42'};
    ${kind === 'tree' ? '' : `for (int i = 0; i < 8; i++) {                              // under a foot everything gives way: outwards and down
      vec4 f = uFeet[i];
      if (f.w > 0.0) { vec2 fd = transformed.xz - f.xz; float fl = length(fd), fk = 1.0 - smoothstep(f.w * 0.30, f.w, fl), up = max(transformed.y - iA.y, 0.0);
        if (up < 1.3) { ${tilt ? 'transformed.y -= up * fk * 0.45;' : 'transformed.xz += fd / max(fl, 0.05) * fk * min(up, 0.6) * 0.75; transformed.y -= up * fk * 0.72;'} } }
    }
    for (int i = 0; i < 4; i++) {                              // where a blow will land everything lies flat
      vec4 l = uPress[i * 2]; vec2 rs = uPress[i * 2 + 1].xy;
      if (rs.y > 0.0) { vec2 ab = l.zw - l.xy, ap = iA.xz - l.xy; float at = clamp(dot(ap, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0), fk = rs.y * (1.0 - smoothstep(rs.x + 0.10, rs.x + 0.55, length(ap - ab * at))), up = max(transformed.y - iA.y, 0.0);
        transformed.y -= up * fk * 0.90; transformed.xz += (transformed.xz - iA.xz) * fk * 0.35; }
    }`}
    vU = aUv${kind === 'tree' || tilt ? '' : ' + iU'}; vC = aCol.rgb * 1.992 * iB.z; vFade = ${kind === 'grass' ? '1.0' : 'iB.w'}; vWarm = 0.0;
    ${kind === 'grass' ? `{ vec2 q = iA.xz; vec4 lq = texture2D(tLit, q * uMask.xy); float big = texture2D(tMask, q * 0.021 + 0.37).a, mid = texture2D(tMask, q * 0.13 + 0.11).a;
      vC *= vec3(0.585, 0.755, 0.68) * mix(vec3(0.72, 0.76, 0.76), vec3(1.24, 1.18, 1.02), big) * (0.80 + 0.42 * mid) * mix(lq.g, 1.0, 0.25) * (1.0 + 0.75 * down * (1.0 - aWind)); vWarm = lq.r; vAsh *= lq.b;
      
#ifdef REAL_WOOD
      vC *= vec3(0.62, 0.68, 0.66) * (vec3(1.0) + vec3(0.1, 1.1, 1.2) * lq.a);
#elif defined(REAL_HEATH)
      vC *= mix(vec3(1.0), vec3(1.10, 0.92, 1.22), smoothstep(0.10, 0.6, 1.0 - lq.a * 2.0));
#else
      vC *= mix(vec3(1.0), vec3(0.84, 1.03, 0.98), smoothstep(0.10, 0.6, 1.0 - lq.a * 2.0));
#endif
      }           // heath: less brick, more grey rose` : ''}`],
];
const LEAF_UNI = ['uSoft', 'uFeet', 'uPress', 'uTime', 'uEye', 'uGrassFar', 'tMask', 'tLit', 'uMask', 'tPlants', 'uSight', 'uWarm', 'uFlick'];

/** Colour of leaves and grass in the lands of single chapters. */
const LEAF_TONE = { marsh: { grass: '0.98, 0.86, 0.62', tree: '0.88, 0.84, 0.70' }, heath: { grass: '1.02, 0.90, 0.72', tree: '0.68, 0.67, 0.84' } };
/** kind: 'tree' (crowns), 'bush' (ferns, shrubs, weeds) or 'grass' (shrinks away with distance, coloured like the ground). */
export function leafMaterial(kind, through = 0.6, tilt = false, pictures = null) {          // tilt: iU holds the slope of the ground instead of another picture
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const uni = { ...pick(...LEAF_UNI), uThrough: { value: through }, ...(pictures ? { tPlants: { value: pictures } } : {}) };          // pictures: another atlas (fen.webp)
  return patch(m, `leaf-${kind}${tilt ? 'Tilt' : ''}`, uni, LEAF_VERT(kind, tilt), [
    ['#include <common>', `#include <common>\nuniform sampler2D tPlants; uniform vec3 uWarm; uniform float uFlick; uniform float uSoft; varying vec2 vU; varying vec3 vC; varying float vFade; varying float vWarm; varying float vSheen; varying float vAsh; uniform sampler2D tMask;${kind === 'bush' ? ' varying float vTip;' : ''}\n${SIGHT_PARS}${HASH}`],
    ['#include <clipping_planes_fragment>', `${kind === 'grass' ? '' : FADE}${kind === 'tree' ? sightBody('1.0, 3.4', 0.04).replace('(uSight.w * sAt)', '(uSight.w * 2.2 * sAt)') : sightBody(kind === 'grass' ? '0.5, 2.2' : '0.6, 2.4', 0.1)}`],
    ['#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${LEAF_LIGHT}`],
    ['#include <map_fragment>', `${CUT(kind === 'bush' ? '(0.42 + 0.40 * vTip * min(lm * 0.33, 1.0))' : '0.42', kind === 'grass' ? '0.10' : kind === 'tree' ? '0.15' : '0.22')} vec3 leaf = lT.rgb;
      ${kind === 'grass' ? 'float lum = dot(leaf, vec3(0.30, 0.55, 0.15)); leaf = mix(leaf, vec3(lum) * vec3(1.0, 1.0, 0.90), 0.70 * smoothstep(0.08, 0.30, lum)) * (1.0 - 0.44 * smoothstep(0.12, 0.40, lum));          // seed heads are pale straw, not gold' : ''}
      diffuseColor.rgb = leaf * vC * (1.0 + 0.55 * vSheen);${LEAF_TONE[STYLE.land]?.[kind] ? ` diffuseColor.rgb *= vec3(${LEAF_TONE[STYLE.land][kind]});` : ''}${STYLE.wood && kind !== 'grass' ? '\n      diffuseColor.rgb *= vec3(0.62, 0.72, 0.64);          // at night leaves are dark, only their edges catch the moon' : ''}
      if (vAsh > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, uAshCol, clamp(vAsh * (0.35 + 1.2 * ${kind === 'grass' ? 'lT.g' : 'texture2D(tMask, vU * 9.0).r'}), 0.0, 0.7));`],
    ['#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'],
    ['#include <opaque_fragment>', `${kind === 'grass' ? 'outgoingLight += diffuseColor.rgb * uWarm * (vWarm * 2.4 * uFlick);' : kind === 'tree' ? 'outgoingLight += reflectedLight.indirectDiffuse * 0.45;      // light finds its way through a crown' : ''}\n#include <opaque_fragment>`], ...NO_ENV,
  ]);
}

/** Shadows of instanced things (leaf: with holes). */
export function shadowMaterial(leaf) {
  const m = new THREE.MeshDepthMaterial({ side: leaf ? THREE.DoubleSide : THREE.FrontSide });
  return patch(m, `shadow${leaf ? 'Leaf' : ''}`, pick('uTime', 'tPlants', 'tMask'), [
    ['#include <common>', `#include <common>\n${INSTANCE}${leaf ? `attribute vec2 aUv; attribute float aWind; uniform float uTime; uniform sampler2D tMask; varying vec2 vU;\n${WIND}` : ''}`],
    ['#include <begin_vertex>', leaf ? 'vec3 transformed = blow(turn(position) * iA.w + iA.xyz, aWind, iB.w, 0.0); vU = aUv;' : 'vec3 transformed = turn(position) * iA.w + iA.xyz;'],
  ], leaf ? [
    ['#include <common>', '#include <common>\nuniform sampler2D tPlants; varying vec2 vU;'],
    ['#include <map_fragment>', 'if (textureLod(tPlants, vU, 2.0).a < 0.40) discard;'],
  ] : [], false);
}

// ───────────────────────────────────────────── distant trees: one picture each ─────────────────────────────────────────────

export function forestMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  m.defines = { PICS: U.uRects.value.length };
  return patch(m, 'forest', { ...pick('tForest', 'tForestN', 'uRects', 'uPics', 'uEye', 'uSight', 'uSunDir'), uThrough: { value: 0.25 } }, [
    ['#include <common>', `#include <common>\nattribute vec4 iA; attribute vec4 iB; uniform vec4 uRects[PICS]; uniform vec4 uPics[PICS];
varying vec2 vU; varying float vC; varying float vFade; varying vec3 vR; varying vec3 vF; varying float vTop; varying float vSeed; varying float vSide;`],
    ['#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);'],
    ['#include <begin_vertex>', `vec2 toEye = uEye.xz - iA.xz;                          // iB: first picture + share of a turn, number of pictures (its sign mirrors), tint, fade
      float count = abs(iB.y), aw = atan(-toEye.x, -toEye.y) * 0.15915494 - fract(iB.x) + 2.0;
      int pic = int(floor(iB.x) + mod(floor(aw * count + 0.5), count) + 0.5); vec4 rc = uRects[pic], sz = uPics[pic];
      vec3 to = normalize(vec3(uEye.x - iA.x, 0.0, uEye.z - iA.z)), rt = vec3(to.z, 0.0, -to.x);
      vec3 transformed = iA.xyz + rt * ((position.x * sz.x + sz.z) * sign(iB.y) * iA.w) + vec3(0.0, position.y * sz.y * iA.w, 0.0);
      vU = rc.xy + vec2(position.x + 0.5, 1.0 - position.y) * rc.zw; vC = iB.z; vFade = iB.w; vR = rt * sign(iB.y); vF = to; vTop = position.y; vSeed = fract(iA.x * 0.37 + iA.z * 0.61); vSide = position.x;`],
  ], [
    ['#include <common>', `#include <common>\nuniform sampler2D tForest; uniform sampler2D tForestN; varying vec2 vU; varying float vC; varying float vFade; varying vec3 vR; varying vec3 vF; varying float vTop; varying float vSeed; varying float vSide; uniform vec3 uSunDir;\n${HASH}`],
    ['#include <clipping_planes_fragment>', `${FADE}#include <clipping_planes_fragment>`],
    ['#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${LEAF_LIGHT}`],
    ['#include <map_fragment>', `vec4 lT = texture2D(tForest, vU);
      vec2 lS = vec2(textureSize(tForest, 0)), lx = dFdx(vU) * lS, ly = dFdy(vU) * lS;
      if (lT.a * (1.0 + 0.07 * max(0.0, 0.5 * log2(max(dot(lx, lx), dot(ly, ly))))) < 0.44) discard;
      float round_ = 1.0 - 0.45 * smoothstep(0.10, 0.5, abs(vSide)) * (1.0 - vTop);                                   // body: dark below and inside, each tree in a tone of its own
      diffuseColor.rgb = lT.rgb * vC * (0.34 + 0.74 * smoothstep(0.05, 0.95, vTop)) * ${STYLE.wood ? 'vec3(0.62, 0.72, 0.66) * ' : ''}round_ * mix(vec3(0.80, 0.86, 0.92), vec3(1.20, 1.10, 0.90), vSeed);
      diffuseColor.rgb = mix(diffuseColor.rgb, uAshCol * 0.85, uAshes * 0.24 * vTop * smoothstep(0.05, 0.4, lT.g));`],
    ['#include <normal_fragment_begin>', `vec3 fN = texture2D(tForestN, vU).xyz; fN.xy = fN.xy * 2.0 - 1.0; fN.z = sqrt(max(0.05, 1.0 - dot(fN.xy, fN.xy)));
      vec3 normal = normalize((viewMatrix * vec4(vR * fN.x + vec3(0.0, 1.0, 0.0) * (fN.y + 0.35) + vF * fN.z, 0.0)).xyz); vec3 nonPerturbedNormal = normal;`], ...NO_ENV,
  ]);
}

// ───────────────────────────────────────────── sky and the hills behind the forest ─────────────────────────────────────────────

const DOME_VERT = /* glsl */`
varying vec3 vD;
void main() {                                              // one triangle over the whole picture, just before the far plane; the direction comes from the camera
  vD = vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0) * mat3(viewMatrix);
  gl_Position = vec4(position.xy, 0.99999, 1.0);
}`;
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    name: 'real:sky', side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { ...pick('tSkies', 'uSkyTurn', 'uSkyMix', 'uSkyDeep', 'tMask', 'uTime'), uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uHaze: { value: 1 } },
    vertexShader: DOME_VERT, defines: STYLE.wood ? { REAL_WOOD: 1 } : STYLE.land ? { [`REAL_${STYLE.land.toUpperCase()}`]: 1 } : {},
    fragmentShader: /* glsl */`
precision highp sampler2DArray;
varying vec3 vD; uniform sampler2DArray tSkies; uniform vec4 uSkyMix; uniform float uSkyTurn; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uFog; uniform float uHaze;
uniform sampler2D tMask; uniform float uTime;
${SKY_LOOK}
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float ridge(float a, float s) { return n1(a * 5.0 + s) * 0.55 + n1(a * 13.0 + s * 3.0) * 0.28 + n1(a * 37.0 + s) * 0.10; }
void main() {
  vec3 d = normalize(vD);
  // the scanned clouds drift: two readings, each carried along the wind for a while, fade into one another
  float ph = uTime / 90.0, f0 = fract(ph), f1 = fract(ph + 0.5);
  vec3 wind = vec3(0.86, 0.0, -0.51) * 0.16 * max(d.y, 0.0);
  vec3 c = mix(skyAt(normalize(d - wind * (f0 - 0.5)), 0.0), skyAt(normalize(d - wind * (f1 - 0.5)), 0.0), abs(f0 * 2.0 - 1.0));
  if (uSkyMix.w > 0.01 && d.y > 0.05) {                               // the first stars, only where the sky is open and dark
    vec2 q = d.xz / (1.0 + d.y) * 62.0, cell = floor(q); float h = h1(dot(cell, vec2(1.0, 57.0))), big = h1(h * 311.0); big *= big;      // many faint ones, few bright ones
    vec2 at = cell + 0.5 + 0.56 * (vec2(h1(h * 91.0), h1(h * 47.0)) - 0.5);
    float star = smoothstep(max(0.055 + 0.075 * big, 1.15 * length(fwidth(q)) * 0.7071), 0.0, length(q - at)) * step(0.915, h) * (0.035 + 0.965 * big * big) * (0.80 + 0.20 * sin(uTime * (2.0 + 4.0 * h1(h * 17.0)) + h * 60.0));
    c += vec3(0.80, 0.90, 1.10) * star * uSkyMix.w * 3.4 * smoothstep(0.06, 0.36, d.y) * smoothstep(0.60, 0.12, dot(c, vec3(0.333)));
  }
  // low scud, dark against the sky and lit from below towards the sun
  vec2 q = d.xz / (d.y + 0.16);
  float n0 = texture2D(tMask, q * 0.040 - uTime * 0.0011 * vec2(0.86, -0.51)).a, m1 = texture2D(tMask, q * vec2(0.115, 0.15) - uTime * 0.0021 * vec2(0.86, -0.51) + 0.31).a;
  float scud = (1.0 - 0.85 * uSkyMix.z) * smoothstep(0.50, 0.90, n0 * 0.68 + m1 * 0.46) * smoothstep(0.02, 0.14, d.y);
  vec3 lit = uSunCol * pow(max(dot(d, uSun), 0.0), 5.0) * 0.30;
  c = mix(c, c * 0.42 + lit * (1.0 - scud), scud * 0.72);
  float s = max(dot(d, uSun), 0.0), veil = 1.0 - 0.80 * uSkyMix.x;            // behind the grey sheet there is only a pale spot
#ifdef REAL_WOOD
  if (uSun.y > 0.36 || uSkyMix.z > 0.5) {                             // the moon: a sharp disc with its seas, a halo in the damp air
    vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), uSun)), my = cross(uSun, mx); vec2 m = vec2(dot(d, mx), dot(d, my)) / 0.030; float r = length(m), px2 = max(fwidth(r), 0.02);
    float disc = smoothstep(1.0 + px2, 1.0 - px2, r) * step(0.0, dot(d, uSun)), seas = texture2D(tMask, m * 0.062 + 0.23).a * 0.6 + texture2D(tMask, m * 0.16 + 0.61).a * 0.4;
    c = mix(c, uSunCol * (1.05 - 0.75 * smoothstep(0.42, 0.66, seas)) * (0.80 + 0.20 * sqrt(max(1.0 - r * r, 0.0))), disc * (1.0 - 0.75 * scud) * uSkyMix.z);
    c += uSunCol * (exp(-max(r - 1.0, 0.0) * 0.55) * 0.10 + exp(-r * 0.16) * 0.055) * (1.0 - disc) * uSkyMix.z;
  } else
#endif
  c += uSunCol * veil * (pow(s, 900.0) * 2.2 + pow(s, 60.0) * 0.16 + pow(s, 9.0) * 0.05);
#ifdef REAL_WOOD
  vec3 haze = uFog + uSunCol * (0.16 - 0.135 * uSkyMix.z) * s * s * s;                 // the moon does not whiten the haze behind the trees
#else
  vec3 haze = uFog + uSunCol * 0.16 * s * s * s;
#endif
  float a = atan(d.x, d.z), up = d.y;
  float a2 = abs(a);                                                 // mirrored: no seam behind the camera
  float hFar = ridge(a2, 3.0) * 0.115 + 0.055, hNear = ridge(a2, 11.0) * 0.085 + 0.022 + 0.006 * abs(fract(a2 * 55.0 + n1(a2 * 90.0)) * 2.0 - 1.0) * n1(a2 * 31.0);
#ifdef REAL_MARSH
  hFar = hFar * 0.16 - 0.004; hNear = hNear * 0.20 - 0.006;                    // flat country
#endif
#ifdef REAL_HEATH
  hFar = hFar * 0.62; hNear = hNear * 0.42;                                  // wide country: ridge behind ridge, far off; in the north the mountain of Tiefenhall
  { float m = a + 0.40, crag = 0.034 * (n1(a * 17.0 + 4.0) - 0.5) + 0.020 * (n1(a * 43.0) - 0.5) + 0.009 * (n1(a * 131.0) - 0.5); hFar = max(hFar, max(0.158 - (m < 0.0 ? -m * 0.30 : m * 0.58), 0.112 - (m < 0.21 ? (0.21 - m) * 0.50 : (m - 0.21) * 0.26)) + crag); }
#endif
#ifdef REAL_MARSH
  c = mix(c, haze, min(exp(-max(up, 0.0) * 9.0) * uHaze * 0.75 * uSkyDeep[1].w, 1.0));
#else
  c = mix(c, haze, exp(-max(up, 0.0) * 9.0) * uHaze * 0.75 * uSkyDeep[1].w);
#endif
  c = mix(c, mix(haze, vec3(0.085, 0.095, 0.12), 0.34), smoothstep(0.0025, -0.0025, up - hFar) * 0.92);
  c = mix(c, mix(haze, vec3(0.035, 0.045, 0.05), 0.62), smoothstep(0.0018, -0.0018, up - hNear) * 0.95);
  c = mix(c, haze, smoothstep(0.05, -0.02, up) * uHaze);
  gl_FragColor = vec4(c, 1.0);
}` });
}
