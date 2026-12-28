// Materials of the realistic characters. Every one is a MeshStandardMaterial (metal-rough textures from the GLB) whose light
// function is extended per kind: skin (soft red terminator, light through ears), hair (two strand highlights), cloth (fuzz),
// eye (wet, always a catch light), leather/metal/glow. The effect uniforms (flash, aura, glow, fade, sight) are the very
// objects of the old figure's material, so whatever the game does to the old figure shows on the new one, too.
import * as THREE from '../../src/three.js';
import { uSight, SIGHT_PARS, sightBody } from '../../src/render/sight.js';
import { getNoiseTexture } from '../../src/render/materials.js';
import { feature, onTier, beforeTier, FEATURES } from './tier.js';
import { loadAsset, setFineTextures } from './glb.js';

const IGN = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';

/** Light of a character that is always there, so faces stay readable at dusk (share of the surface colour). */
const FILL = 0.075;

/** `kind` of a glTF material by its name (contract: skin eye hair cloth… leather… metal… glow…). */
export function kindOf(name = '') {
  const n = name.toLowerCase();
  if (n.startsWith('glow') || n.startsWith('flame') || n.startsWith('glass')) return 'glow';
  if (n.startsWith('skin') || n.startsWith('head') || n.startsWith('body')) return 'skin';
  if (n.startsWith('eye') || n.startsWith('cornea')) return n.includes('lash') || n.includes('brow') ? 'hair' : 'eye';
  if (n.startsWith('hair') || n.startsWith('brow') || n.startsWith('lash') || n.startsWith('beard') || n.startsWith('fur')) return 'hair';
  if (n.startsWith('metal') || n.startsWith('steel') || n.startsWith('brass')) return 'metal';
  if (n.startsWith('leather')) return 'leather';
  return 'cloth';
}

// Fine surfaces that no atlas can hold: pores and lines of skin (also the grain of leather), threads of woven cloth. Two small tiling
// pictures made once while loading; xy = slope, z = height. Small mip levels go flat by themselves, so distance costs and shows nothing.
const fine = {};
const DETAIL = { skin: ['cells', 0.42], leather: ['cells', 0.55], cloth: ['weave', 0.6] };
/** Metres per unit of the UV layout and size of one tile of detail (m), when the GLB brings none (material extras `metres`). */
const SPAN = { skin: 0.62, leather: 1.5, cloth: 2.6 }, TILE = { skin: 0.016, leather: 0.030, cloth: 0.0105 };

function detailTexture(kind) {
  if (fine[kind]) return fine[kind];
  const n = kind === 'cells' ? 256 : 128, h = new Float32Array(n * n), data = new Uint8Array(n * n * 4);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  if (kind === 'cells') {                                  // plump cells between fine lines, a pore here and there
    const g = 22, px = new Float32Array(g * g), py = new Float32Array(g * g), pore = new Uint8Array(g * g);
    for (let i = 0; i < g * g; i++) { px[i] = rnd(); py[i] = rnd(); pore[i] = rnd() < 0.16 ? 1 : 0; }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * g, v = y / n * g, cx = u | 0, cy = v | 0;
      let a = 9, b = 9, who = 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const q = ((cy + j + g) % g) * g + (cx + i + g) % g, d = Math.hypot(cx + i + px[q] - u, (cy + j + py[q] - v) * 1.25);
        if (d < a) { b = a; a = d; who = q; } else if (d < b) b = d;
      }
      const line = Math.min(1, (b - a) * 2.6);
      h[y * n + x] = line * (2 - line) * 0.7 + 0.3 * (1 - a) - (pore[who] ? Math.max(0, 1 - a * 3.2) * 1.4 : 0);
    }
  } else {                                                 // twill: eight threads each way, every thread twisted
    const t = 8, bow = (d) => Math.sqrt(Math.max(0, 1 - d * d));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * t, v = y / n * t, i = u | 0, j = v | 0, over = ((i + j) % 4) < 2, du = (u - i) * 2 - 1, dv = (v - j) * 2 - 1;
      const run = over ? u : v, across = over ? dv : du, along = over ? du : dv;
      h[y * n + x] = bow(across * 0.94) * (0.72 + 0.28 * bow(along * 0.8)) + 0.16 * Math.sin((run * 5 + across * 2.4) * Math.PI) * bow(across) + rnd() * 0.10;
    }
  }
  const at = (x, y) => h[((y + n) % n) * n + (x + n) % n], k = kind === 'cells' ? 1.5 : 1.3;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, sx = (at(x - 1, y) - at(x + 1, y)) * k, sy = (at(x, y - 1) - at(x, y + 1)) * k, l = 1 / Math.hypot(sx, sy, 1);
    data[i] = 127.5 + sx * l * 127; data[i + 1] = 127.5 + sy * l * 127; data[i + 2] = Math.min(1, Math.max(0, h[y * n + x])) * 255; data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, n, n);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4;
  tex.needsUpdate = true;
  return (fine[kind] = tex);
}
/** One switch for every material: 0 on the tier that must save. */
const uFine = { value: 1 };
const setFine = () => { uFine.value = feature('hairLayers') >= 2 ? 1 : 0; };
onTier(setFine); setFine();

const PARS = /* glsl */`
uniform float uGlow, uVeil, uFade, uDead, uFill, uWear;
uniform vec3 uKeyAt, uKeyC;
uniform vec3 uFlash, uAura;
uniform sampler2D uGrain;
${SIGHT_PARS}
vec3 rStrand = vec3(0.0, 1.0, 0.0);
float rThin = 0.0, rJit = 0.0;
#ifdef R_DETAIL
uniform sampler2D uDetail;
uniform vec2 uTile;                                        // repeats per unit of UV, strength
uniform float uFine;
#endif
#ifdef R_FACE                                              // eyes share the atlas of the skin: their places in it, their centres in the bind pose
uniform vec4 uEyeRect[2], uEyeAt[2];
float rEye = 0.0, rIris = 0.0;
vec2 rEyeP = vec2(0.0);
#endif
vec3 rSmooth = vec3(0.0, 0.0, 1.0);
float rBend = 0.0;
#ifdef R_STRANDS
uniform sampler2D uStrand;
uniform vec4 uBrow;                                         // place of the brows in the picture of the hair (x, y, width, height)
varying vec4 vHair;                                        // root..tip, depth in the volume, id, grey share
float rOpen = 1.0;                                         // light that reaches this hair
#endif
varying vec3 vRest;
#ifdef R_THIN
varying float vThin;
#endif
`;

/** Replaces RE_Direct of the standard material. */
const LIGHT = /* glsl */`
void RE_Direct_Real(const in IncidentLight lamp, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 Ncc, const in PhysicalMaterial material, inout ReflectedLight r) {
  IncidentLight li = lamp;
  float lTop = max(li.color.r, max(li.color.g, li.color.b));
  if (lTop > 2.6) li.color *= (2.6 + 3.2 * (lTop - 2.6) / (lTop + 13.0)) / lTop;                 // a lantern at arm's length must not bleach cloth and skin
  float nl = dot(N, li.direction);
#if R_KIND == 2 && defined(R_STRANDS)                      // single hairs: shine off the surface, a deeper coloured one from inside, light through the edge
  vec3 L = li.direction;
  float tl = dot(rStrand, L), tv = dot(rStrand, V), sinL = sqrt(max(1.0 - tl * tl, 0.0));
  float soft = saturate((nl + 0.30) / 1.30), vis = saturate(nl * 1.5 + 0.30) * rOpen;
  r.directDiffuse += li.color * material.diffuseContribution * RECIPROCAL_PI * soft * mix(1.0, sinL, 0.65) * (0.25 + 0.75 * rOpen) * 0.85;
  vec3 H = normalize(L + V);
  vec3 t1 = normalize(rStrand + N * (-0.10 + rJit * 0.16)), t2 = normalize(rStrand + N * (0.16 + rJit * 0.24));
  float a = dot(t1, H), b = dot(t2, H);
  float s1 = pow(max(1.0 - a * a, 0.0), 60.0), s2 = pow(max(1.0 - b * b, 0.0), 14.0);
  vec3 tone = material.diffuseContribution / (max(material.diffuseContribution.r, max(material.diffuseContribution.g, material.diffuseContribution.b)) + 0.03);
  r.directSpecular += li.color * vis * (vec3(0.040) * s1 * (0.75 + rJit) + tone * 0.050 * s2 * (0.8 + 0.6 * rJit));
  float through = pow(saturate(dot(V, -L)), 4.0) * vHair.y * vHair.y * (0.3 + 0.7 * vHair.x);
  r.directDiffuse += li.color * (tone * 0.035 + material.diffuseContribution * 0.5) * through * (1.0 - 0.6 * abs(tv));
#elif R_KIND == 2                                          // hair: soft diffuse, two shifted highlights along the strands
  vec3 albedo = material.diffuseContribution * RECIPROCAL_PI;
  float wrap = saturate(nl * 0.5 + 0.5);
  r.directDiffuse += li.color * wrap * wrap * albedo * 0.40;                  // strands shade each other: full sun must not bleach them
  vec3 H = normalize(li.direction + V);
  float vis = saturate(nl * 1.4 + 0.45);
  vec3 t1 = normalize(rStrand + N * (0.10 + rJit * 0.22)), t2 = normalize(rStrand + N * (-0.12 + rJit * 0.3));
  float a = dot(t1, H), b = dot(t2, H);
  float s1 = pow(max(1.0 - a * a, 0.0), 46.0), s2 = pow(max(1.0 - b * b, 0.0), 11.0);
  vec3 tone = material.diffuseContribution / (max(material.diffuseContribution.r, max(material.diffuseContribution.g, material.diffuseContribution.b)) + 0.02);
  r.directSpecular += li.color * vis * (vec3(0.011) * s1 + tone * 0.0055 * s2);
  r.directDiffuse += li.color * albedo * pow(saturate(dot(V, -li.direction)), 5.0) * 0.12;      // light shining through the edge
#else
  #if R_KIND == 0                                          // skin: light wanders below the surface, red farthest and most where it bends sharply
    float soft = 1.0;
    #ifdef R_FACE
    soft = 1.0 - rEye;
    #endif
    ReflectedLight one = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
    RE_Direct_Physical(li, P, N, V, Ncc, material, one);
    r.directSpecular += one.directSpecular * 0.72;
    if (nl > 0.0 && soft > 0.5) {                          // the film of oil above the pores: a second, tighter shine
      vec3 h2 = normalize(li.direction + V), n2 = normalize(mix(N, rSmooth, 0.35));
      float a2 = max(material.roughness * 0.52, 0.10); a2 *= a2; a2 *= a2;
      float nh = saturate(dot(n2, h2)), dd = nh * nh * (a2 - 1.0) + 1.0, vh = saturate(dot(V, h2));
      r.directSpecular += li.color * nl * min(a2 / (PI * dd * dd), 14.0) * (0.028 + 0.972 * pow(1.0 - vh, 5.0)) * 0.16;
    }
    vec3 bl = vec3(dot(normalize(mix(N, rSmooth, 0.75)), li.direction), dot(normalize(mix(N, rSmooth, 0.40)), li.direction), dot(normalize(mix(N, rSmooth, 0.20)), li.direction));
    vec3 w = vec3(0.50, 0.17, 0.08) * mix(0.45, 1.0, rBend), q = saturate((bl + w) / (1.0 + w));
    vec3 lit = mix(vec3(saturate(nl)), q * q * (3.0 - 2.0 * q) * 0.35 + q * 0.65 / (1.0 + w * 0.6), soft);
    r.directDiffuse += li.color * lit * material.diffuseContribution * RECIPROCAL_PI;
    float back = pow(saturate(dot(V, -normalize(li.direction + N * 0.35))), 2.5) * rThin + saturate(-nl) * rThin * 0.35;
    r.directDiffuse += li.color * back * vec3(0.34, 0.075, 0.03);
  #else
  RE_Direct_Physical(li, P, N, V, Ncc, material, r);
  #if R_KIND == 3                                          // cloth: fibres standing off the surface catch light at the edge
    float graze = pow(1.0 - saturate(dot(N, V)), 3.0);
    r.directDiffuse += li.color * graze * saturate(nl * 0.6 + 0.4) * (material.diffuseContribution * 0.8 + 0.006) * RECIPROCAL_PI * 0.9;
  #endif
  #endif
#endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Real
`;

const FADE = /* glsl */`
if (uFade < 1.0) {
#ifdef R_ASH                                               // the Fahlen crumble to ash instead of just thinning out
  float rCut = uDead > 0.5 ? rCutOf() : uFade < 0.25 ? ${IGN} * 0.25 : 0.0;                // one who hides in the shade stays whole, see below
#else
  float rCut = ${IGN};
#endif
  if (rCut >= uFade) discard;
}
`;

const CODE = { skin: 0, eye: 1, hair: 2, cloth: 3, leather: 4, metal: 5, glow: 6 };

/** Normal map plus fine detail; roughness follows the height of it. */
function fineNormal(kind) {
  return /* glsl */`
  #ifdef USE_NORMALMAP_TANGENTSPACE
  {
    vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
    mapN.xy *= normalScale;
    rSmooth = normalize(tbn * vec3(mapN.xy * 0.35, max(mapN.z, 0.2)));
    float rAmp = uTile.y * uFine;
    #ifdef R_FACE
    rAmp *= 1.0 - rEye;
    if (rEye > 0.5) { mapN = vec3(0.0, 0.0, 1.0); }
    #endif
    ${kind === 'leather' ? '#ifdef USE_METALNESSMAP\n    rAmp *= 1.0 - smoothstep(0.2, 0.6, texture2D(metalnessMap, vMetalnessMapUv).b);         // steel has no grain\n    #endif' : ''}
    if (rAmp > 0.0) {
      vec3 dt = texture2D(uDetail, vNormalMapUv * uTile.x).xyz;
      mapN.xy += (dt.xy * 2.0 - 1.0) * rAmp;
      ${kind === 'skin' ? 'roughnessFactor = clamp(roughnessFactor + (0.55 - dt.z) * 0.22 * uFine, 0.05, 1.0); diffuseColor.rgb *= 1.0 - 0.10 * uFine * (1.0 - smoothstep(0.15, 0.6, dt.z));'
    : kind === 'cloth' ? 'diffuseColor.rgb *= 1.0 + (dt.z - 0.62) * 0.55 * uFine;' : 'roughnessFactor = clamp(roughnessFactor + (0.6 - dt.z) * 0.25 * uFine, 0.05, 1.0); diffuseColor.rgb *= 1.0 - 0.22 * uFine * (1.0 - smoothstep(0.1, 0.55, dt.z));'}
    }
    normal = normalize(tbn * normalize(mapN));
    ${kind === 'skin' ? 'rBend = saturate(length(fwidth(nonPerturbedNormal)) / (length(fwidth(vViewPosition)) + 1e-5) * 0.022);' : ''}
  }
  #endif`;
}

/** Eyes inside the skin atlas: the iris lies below the cornea (parallax), the cornea is smooth and always finds the sky, lids are wet where they touch. */
function eyeShader(f) {
  return f.replace('#include <map_fragment>', /* glsl */`
    vec2 rEyeUv = vMapUv;
    for (int i = 0; i < 2; i++) {
      vec2 q = (vMapUv - uEyeRect[i].xy) / uEyeRect[i].zw;
      if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) { rEye = 1.0; rEyeP = q * 2.0 - 1.0; }
    }
    if (rEye > 0.5) {
      float rad = length(rEyeP);
      vec3 pX = dFdx(-vViewPosition), pY = dFdy(-vViewPosition), rV = normalize(vViewPosition), rN = normalize(vNormal);
      vec2 tX = dFdx(vMapUv), tY = dFdy(vMapUv);
      float det = tX.x * tY.y - tY.x * tX.y; det = abs(det) < 1e-14 ? 1e-14 : det;
      vec3 du = (pX * tY.y - pY * tX.y) / det, dv = (pY * tX.x - pX * tY.x) / det;       // metres per unit of uv
      rIris = 1.0 - smoothstep(0.262, 0.292, rad);
      vec3 bent = refract(-rV, rN, 0.75);
      float way = 0.0021 * rIris * (1.0 - 0.8 * rad * rad / 0.08);                          // depth of the iris plane under the cornea (m)
      vec3 step_ = bent * (way / max(-dot(bent, rN), 0.25));
      step_ += rN * way;
      rEyeUv += vec2(dot(step_, du) / dot(du, du), dot(step_, dv) / dot(dv, dv));
    }
    diffuseColor *= texture2D(map, rEyeUv, rEye > 0.5 ? -0.6 : 0.0);`)
    .replace('#include <lights_physical_fragment>', /* glsl */`
    float rLid = 0.0;
    if (rEye > 0.5) {
      roughnessFactor = mix(0.16, 0.05, rIris);
    } else {
      for (int i = 0; i < 2; i++) {
        vec3 q = vRest - uEyeAt[i].xyz;
        float gap = length(q) - uEyeAt[i].w;
        rLid = max(rLid, smoothstep(0.0030, 0.0012, gap) * smoothstep(0.004, -0.001, q.y) * step(0.0, q.z));      // the wet line along the lower lid
      }
      roughnessFactor = mix(roughnessFactor, 0.14, rLid);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.10, 0.80, 0.76), rLid * 0.7);
    }
    #include <lights_physical_fragment>`)
    .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
    if (rEye > 0.5) {
      vec3 rV = normalize(vViewPosition), rR = reflect(-rV, normal);
      vec3 rSky = vec3(0.35);
      #if NUM_HEMI_LIGHTS > 0
      rSky = hemisphereLights[0].skyColor * 0.3183;
      #endif
      float rF = 0.02 + 0.98 * pow(1.0 - saturate(dot(normal, rV)), 5.0);
      float up = dot(rR, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
      reflectedLight.indirectSpecular += rSky * rF * smoothstep(0.05, 0.5, up) * 1.2;                    // the sky as a soft window above, lids cut it off
      float rA = dot(rR, normalize(vec3(-0.42, 0.55, 0.72)));
      totalEmissiveRadiance += (rSky * 0.9 + 0.03) * smoothstep(0.970, 0.985, rA) * (0.35 + 0.65 * rIris);
    }`);
}

/** Film light on people: place in the space of the view, colour (black: off). Set by director.js. */
export const KEY = { uKeyAt: { value: new THREE.Vector3() }, uKeyC: { value: new THREE.Color(0) } };

/** Coverage above which a texel of hair is drawn solid and writes depth; everything below is laid over it by the soft pass. Without that pass the solid one takes more. */
const HAIR_CUT = 0.85, HAIR_ALONE = 0.42;

/** Shader of hair with strand data (charlib.hair_cards): direction, depth and id of single hairs instead of a normal map. */
function strandShader(f, soft) {
  return f.replace('#include <alphatest_fragment>', /* glsl */`
      {
        vec2 rTx = vMapUv * vec2(textureSize(map, 0)), rDx = dFdx(rTx), rDy = dFdy(rTx);
        float rMip = max(0.0, 0.5 * log2(max(dot(rDx, rDx), dot(rDy, rDy)) + 1e-6));
        diffuseColor.a *= 1.0 + min(rMip, 5.0) * 0.16;                          // small mip levels lose hairs: keep the volume
        vec3 rS = texture2D(uStrand, vMapUv).rgb;
        vec2 rB = step(uBrow.xy, vMapUv) * step(vMapUv, uBrow.xy + uBrow.zw);
        float rBrow = rB.x * rB.y;                                              // short hairs, dense down to the skin; the brow itself is painted there, the cards only lay a soft fur over it (never solid: that frayed at the ends)
        diffuseColor.a *= 1.0 - 0.15 * rBrow;
        diffuseColor.a *= max(rBrow, smoothstep(-0.02, 0.10, vHair.x - rS.b * 0.12 - 0.26 * smoothstep(0.25, 0.75, texture2D(uGrain, vec2(vMapUv.x * 45.0, vHair.z * 7.0)).r) * (1.0 - vHair.x)));     // hairs leave the skin one by one, never along a line
        ${soft ? `if ((diffuseColor.a >= ${HAIR_CUT} && rBrow < 0.5) || diffuseColor.a < mix(0.09, 0.05, rBrow)) discard;
        diffuseColor.a = min(diffuseColor.a * 1.15, 1.0);` : 'if (diffuseColor.a < alphaTest || rBrow > 0.5) discard;'}
        diffuseColor.rgb = diffuseColor.rgb * mix(1.7, 0.9, rBrow) + vec3(0.007, 0.004, 0.002);
        float rLum = dot(diffuseColor.rgb, vec3(0.33)) * 0.6;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.595, 0.55) * (0.12 + 3.2 * rLum), smoothstep(rS.b - 0.22, rS.b + 0.28, vHair.w * 1.25) * step(0.02, vHair.w)) * (0.80 + 0.40 * vHair.z);
      }`)
    .replace('#include <normal_fragment_maps>', /* glsl */`
      normal *= faceDirection;                                                  // cards are lit like the volume they stand for
      {
        vec3 rS = texture2D(uStrand, vMapUv).rgb, pX = dFdx(-vViewPosition), pY = dFdy(-vViewPosition);
        vec2 tX = dFdx(vMapUv), tY = dFdy(vMapUv);
        float rDet = tX.x * tY.y - tY.x * tX.y < 0.0 ? -1.0 : 1.0;
        vec3 down = rDet * (pY * tX.x - pX * tY.x), over = rDet * (pX * tY.y - pY * tX.y);
        down = normalize(down + vec3(0.0, 1e-7, 0.0)); over = normalize(over + vec3(1e-7, 0.0, 0.0));
        float rSide = clamp(rS.r * 2.0 - 1.0, -0.98, 0.98);
        rStrand = normalize(down * sqrt(1.0 - rSide * rSide) + over * rSide);
        rStrand = normalize(rStrand - normal * dot(rStrand, normal) * 0.95);
        rJit = clamp((texture2D(uGrain, vMapUv * vec2(47.0, 0.7)).r - 0.5) * 1.5 + (rS.b - 0.5) * 0.25 + (vHair.z - 0.5) * 0.4, -0.7, 0.7);
        rOpen = mix(0.42, 1.0, smoothstep(0.0, 0.85, vHair.y)) * mix(0.45, 1.0, rS.g) * mix(0.50, 1.0, smoothstep(0.0, 0.4, vHair.x));
        normal = normalize(normal + over * (rS.g - 0.5) * 0.25);
      }`);
}

/** Second pass for the thin ends: blended over the finished picture, so edges are soft with and without multisampling. Joins at the first picture. */
function softEdge(mat, src, effects, o) {
  const made = new WeakMap();
  mat.onBeforeRender = (renderer, scene, camera, geometry, object) => {
    if (src.userData.ultra) enrich(object, mat, src.userData.ultra, src);
    const layers = feature('hairLayers') ?? 1, steps = src.userData.layers;
    mat.alphaTest = layers < 2 ? HAIR_ALONE : HAIR_CUT;
    if (steps?.length > 1) object.geometry.setDrawRange(0, layers < 2 && !object.userData.rich ? steps[steps.length - 2] * 3 : Infinity);
    let twin = made.get(object);
    if (!twin) {
      if (layers < 2 || !object.isSkinnedMesh || !object.parent) return;
      const soft = mat.userData.softMaterial ??= createRealMaterial(src, effects, { ...o, soft: true });
      twin = new object.constructor(object.geometry, soft);
      twin.name = `${object.name}:soft`;
      twin.bind(object.skeleton, object.bindMatrix);
      twin.morphTargetInfluences = object.morphTargetInfluences; twin.morphTargetDictionary = object.morphTargetDictionary;
      twin.boundingSphere = object.boundingSphere;
      twin.castShadow = false; twin.userData.soft = true;
      object.parent.add(twin);
      twin.updateMatrixWorld(true);
      made.set(object, twin);
      mat.addEventListener('dispose', () => soft.dispose());
    }
    if (twin.geometry !== object.geometry) twin.geometry = object.geometry;
    twin.material.map = mat.map; twin.material.userData.uniforms.uStrand.value = mat.userData.uniforms.uStrand.value;
    twin.visible = layers >= 2 && object.visible;
    twin.receiveShadow = object.receiveShadow; twin.layers.mask = object.layers.mask;
  };
}

// Richer meshes for the top tier. Material extras `ultra` = a GLB with meshes of the same names, joints and atlas (skin, hair): they take
// the place of the basic ones while the tier runs, together with a finer picture of the hair. Missing file → the basic ones stay.
// The page prepares a tier before the figures are dressed, so known files stand here; others announce themselves with their first material.
const wanted = new Set(['kael', 'milo', 'wicht'].map((n) => `pilot/assets/ultra/${n}.glb`)), richFiles = new Map();
/** The chapter: only the finer file of the hero who is really played is fetched (Milo's and the foes' always). @param {string[]} heroes names of files, e.g. ['sylwen'] */
export function richHeroes(heroes) { for (const n of ['kael', 'sylwen', 'hilka']) { const path = `pilot/assets/ultra/${n}.glb`; if (heroes.includes(n)) wanted.add(path); else if (!richFiles.has(path)) wanted.delete(path); } }
function loadRich(path) {
  if (!richFiles.has(path)) {
    richFiles.set(path, null);
    return loadAsset(path).then(async (asset) => {
      const found = new Map();
      asset.scene.traverse((o) => { if (o.isMesh) found.set(o.name, o); });
      richFiles.set(path, found);
      await setFineTextures(true);                                                  // phones decode at half size, this file came after the others
    }).catch((err) => { richFiles.delete(path); throw err; });
  }
  return loadAsset(path);
}
beforeTier((name) => (FEATURES[name]?.fineTextures ? Promise.all([...wanted].map(loadRich)) : null));

function enrich(object, mat, path, src) {
  const on = feature('fineTextures') && object.isSkinnedMesh, data = object.userData;
  if (on && !richFiles.has(path)) loadRich(path).catch((err) => { richFiles.set(path, null); console.warn(`[pilot] no richer figure: ${err?.message ?? err}`); });
  const mesh = on ? richFiles.get(path)?.get(object.name) ?? null : null;
  if ((data.rich ?? null) === mesh) return;
  data.plain ??= object.geometry;
  data.rich = mesh;
  if (mesh && data.plain.attributes.thin && !mesh.geometry.attributes.thin) thinOf(mesh.geometry, src.userData.eyeAt?.[0]?.[1] ?? 1.65);
  object.geometry = mesh ? mesh.geometry : data.plain;                           // drawn from the next picture on
  const fine = mesh?.material, soft = mat.userData.softMaterial;
  if (mat.userData.uniforms.uStrand) for (const m of soft ? [mat, soft] : [mat]) { m.map = fine?.map ?? src.map; m.userData.uniforms.uStrand.value = fine?.normalMap ?? src.normalMap; }
}

/** Ears let light through: same rule as in realCharacter.js (Template.measure). */
function thinOf(geometry, eyes) {
  const p = geometry.attributes.position, thin = new Float32Array(p.count);
  let wide = 0;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - eyes) < 0.08 && Math.abs(p.getX(i)) < 0.2) wide = Math.max(wide, Math.abs(p.getX(i)));
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - eyes) < 0.08 && Math.abs(p.getX(i)) < 0.2) thin[i] = THREE.MathUtils.smoothstep(Math.abs(p.getX(i)) / wide, 0.84, 0.98);
  geometry.setAttribute('thin', new THREE.BufferAttribute(thin, 1));
}

// Knochenknacker: his emissive picture holds three layers, one per channel: R always burns, G and B come with his wounds. uStage = G, B, strength, flare.
const FOE_STAGES = /* glsl */`
        #ifdef USE_EMISSIVEMAP
        {
          float rIn = emissiveColor.r + emissiveColor.g * uStage.x + emissiveColor.b * uStage.y;
          rIn = min(rIn, 1.4) * uStage.z + uStage.w * max(emissiveColor.r, max(emissiveColor.g, emissiveColor.b));
          totalEmissiveRadiance = emissive * rIn * mix(vec3(0.03, 0.20, 0.62), vec3(0.62, 0.90, 1.0), smoothstep(0.10, 0.85, rIn));
        }
        #endif`;
// Fahlwichte from one file: other cracks (uFoe.x = seed, y = how many), brighter seams (z), and which of them glow (w); uSkin = shade of the ash.
const FOE_VARIED = /* glsl */`
        {
          vec3 rAt = vRest * 2.3 + vec3(uFoe.x * 7.3, uFoe.x * 3.1, uFoe.x * 5.7);
          float rLine = abs(texture2D(uGrain, rAt.xy * 0.9 + rAt.z * 0.7).r - 0.5) + abs(texture2D(uGrain, rAt.zy * 3.4 + 0.3).g - 0.5) * 0.10;
          float rWhere = smoothstep(0.50, 0.62, texture2D(uGrain, rAt.zy * 0.55 + rAt.x * 0.4 + 0.37).g) * uFoe.y;
          float rCrack = (1.0 - smoothstep(0.004, 0.015, rLine)) * rWhere, rHalo = (1.0 - smoothstep(0.01, 0.06, rLine)) * rWhere;
          diffuseColor.rgb *= uSkin * (1.0 - 0.80 * rCrack - 0.18 * rHalo);
          totalEmissiveRadiance *= uFoe.z;
          totalEmissiveRadiance += (vec3(0.16, 0.50, 1.0) * rCrack * rCrack * 1.3 + vec3(0.008, 0.045, 0.12) * rHalo) * uFoe.w;
        }`;

// A lantern that can be out (material extras `lamp`): sooty clear glass, a dead coal and no flame while uGlow is 0. Atlas as painted by
// tools/build_milo.py: left half glass, upper right flame, lower right coal.
const LAMP = /* glsl */`
        {
          float rLit = smoothstep(0.02, 0.45, uGlow), rGrain = texture2D(uGrain, vRest.xy * 9.0 + vRest.z * 5.0).r;
          if (vMapUv.x < 0.5) {
            float rSoot = 1.0 - smoothstep(0.04, 0.44, vMapUv.y + (rGrain - 0.5) * 0.30), rRim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
            diffuseColor.rgb = mix(mix(vec3(0.42, 0.48, 0.47), vec3(0.030, 0.026, 0.023), rSoot), diffuseColor.rgb, rLit);
            diffuseColor.a = mix(clamp(0.05 + 0.10 * rGrain + 0.62 * rSoot + 0.40 * rRim, 0.0, 0.92), diffuseColor.a, rLit);
          } else if (vMapUv.y < 0.5) diffuseColor.a *= rLit;
          else diffuseColor.rgb = mix(vec3(0.060, 0.052, 0.048) * (0.35 + 1.1 * rGrain), diffuseColor.rgb, rLit);
        }`;

// Figures that share the pictures of another one (Speerwicht: those of the Fahlwicht). Material extras `maps` = the GLB that holds a material
// of the same name; nothing is drawn with it before the pictures are there (whoever loads that GLB first gets them without a gap).
let blank = null;
const donors = new Map(), SHARED = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'];
function borrow(mat, path) {
  let d = donors.get(path);
  if (!d) {
    donors.set(path, d = { all: null, ready: null });
    d.ready = loadAsset(path).then(({ scene }) => { d.all = new Map(); scene.traverse((o) => { if (o.isMesh) d.all.set(o.material.name, o.material); }); })
      .catch((err) => { donors.delete(path); console.warn(`[pilot] no shared pictures: ${err?.message ?? err}`); });
  }
  const take = () => { const from = d.all?.get(mat.name); if (from) for (const k of SHARED) mat[k] = from[k]; return !!from; };
  if (take()) return;
  const shown = mat.visible; mat.visible = false;
  mat.map ??= blank ??= Object.assign(new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), { needsUpdate: true });      // shaders warmed up meanwhile already expect a picture
  d.ready.then(() => {
    const strand = mat.userData.uniforms?.uStrand;                                 // hair: this picture holds strand data, not a relief
    if (take()) { if (strand) { strand.value = mat.normalMap; mat.normalMap = null; } mat.needsUpdate = true; }
    mat.visible = shown;
  });
}

/**
 * Build the material of one mesh of a character.
 * @param {THREE.MeshStandardMaterial} src material from the GLB (textures and factors are taken over, it stays untouched)
 * @param {object} effects uniforms of the old figure's material: {uGlow, uFlash, uAura, uFade, uVeil}
 * @param {{ash?:boolean, thin?:boolean, strand?:'u'|'v'}} [o]
 */
export function createRealMaterial(src, effects, o = {}) {
  const kind = kindOf(src.name), code = CODE[kind], thin = !!o.thin && kind === 'skin', strands = kind === 'hair' && src.userData?.hair === 2;
  const mat = new THREE.MeshStandardMaterial();
  mat.copy(src);
  mat.name = src.name;
  const own = src.userData ?? {}, stages = !!own.stages, varied = !!own.varied;       // foes, see foes.js: light that breaks out in steps, cracks of their own
  if (own.hidden) mat.visible = false;                                          // rags and gear that only some of them wear
  if (own.maps) borrow(mat, own.maps);
  const strandMap = strands ? mat.normalMap : null;
  if (strands) mat.normalMap = null;                                             // its picture holds strand data, see charlib.py
  mat.transparent = kind === 'glow' && src.transparent; mat.opacity = 1; mat.depthWrite = !mat.transparent;      // only glow decals may blend
  const tint = o.tint?.[kind];
  if (tint) mat.color.setRGB(mat.color.r * tint[0], mat.color.g * tint[1], mat.color.b * tint[2]);
  if (kind === 'hair') { mat.side = THREE.DoubleSide; if (!(mat.alphaTest > 0)) mat.alphaTest = 0.4; }
  if (kind === 'eye') { mat.roughness = Math.min(mat.roughness, 0.12); mat.metalness = 0; }
  if (mat.transparent) { mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -2; }
  if (mat.aoMap || own.maps) mat.aoMapIntensity = kind === 'cloth' ? 0.55 : 0.8;             // most light here comes from the sky: full strength turns folds black
  const strand = src.userData?.strand ?? o.strand ?? 'v';
  const uniforms = {
    uGlow: effects.uGlow, uFlash: effects.uFlash, uAura: effects.uAura, uFade: effects.uFade, uDead: effects.uDead ??= { value: 0 }, uVeil: effects.uVeil, uSight, ...KEY,
    uFill: { value: kind === 'hair' ? FILL * 2.4 : FILL }, uWear: { value: 1 }, uGrain: { value: getNoiseTexture() },
  };
  if (strands) { uniforms.uStrand = { value: strandMap }; uniforms.uBrow = { value: new THREE.Vector4(...(src.userData.brow ?? [2, 2, 0, 0])) }; }
  mat.userData.uniforms = uniforms;
  mat.userData.kind = kind;
  const span = src.userData?.metres ?? SPAN[kind], detail = DETAIL[kind], face = kind === 'skin' && src.userData?.eyes?.length === 2 ? src.userData : null;
  if (stages) uniforms.uStage = { value: new THREE.Vector4(0, 0, 1, 0) };
  if (varied) { uniforms.uFoe = { value: new THREE.Vector4(0, 0, 1, 0) }; uniforms.uSkin = { value: new THREE.Color(1, 1, 1) }; }
  if (o.ash) uniforms.uAura = { value: new THREE.Color(0) };         // their rank shows in what they wear and how they burn, not in a halo
  if (detail && ((mat.normalMap && mat.map) || own.maps)) Object.assign(uniforms, { uDetail: { value: detailTexture(detail[0]) }, uTile: { value: new THREE.Vector2(span / TILE[kind], detail[1]) }, uFine });
  if (face) Object.assign(uniforms, { uEyeRect: { value: face.eyes.map((e) => new THREE.Vector4(...e)) }, uEyeAt: { value: face.eyeAt.map((e) => new THREE.Vector4(...e)) } });
  if (kind === 'skin' && src.userData?.metres) mat.normalScale.setScalar(0.62);          // the fine lines come from the detail picture now
  const head = `#define R_KIND ${code}\n${o.ash ? '#define R_ASH\n' : ''}${thin ? '#define R_THIN\n' : ''}${strands ? '#define R_STRANDS\n' : ''}${uniforms.uDetail ? '#define R_DETAIL\n' : ''}${face ? '#define R_FACE\n' : ''}${stages ? '#define R_STAGES\nuniform vec4 uStage;\n' : ''}${varied ? '#define R_VARIED\nuniform vec4 uFoe;\nuniform vec3 uSkin;\n' : ''}`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${head}varying vec3 vRest;\n#ifdef R_THIN\nattribute float thin;\nvarying float vThin;\n#endif\n#ifdef R_STRANDS\nattribute vec4 _hair;\nvarying vec4 vHair;\n#endif`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;\n#ifdef R_THIN\nvThin = thin;\n#endif\n#ifdef R_STRANDS\nvHair = _hair;\n#endif');
    let f = (face ? eyeShader : (x) => x)(shader.fragmentShader)
      .replace('#include <common>', `#include <common>\n${head}${PARS}`)
      .replace('#include <clipping_planes_fragment>', `${FADE}${sightBody('0.3, 1.2', 0.3, 'uVeil > 0.0')}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LIGHT}`)
      .replace('#include <normal_fragment_maps>', detail && uniforms.uDetail ? fineNormal(kind) : '#include <normal_fragment_maps>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${stages ? FOE_STAGES : ''}${varied ? FOE_VARIED : ''}${own.lamp ? LAMP : ''}
        ${kind === 'glow' ? 'float rHot = max(totalEmissiveRadiance.r, totalEmissiveRadiance.g); totalEmissiveRadiance = (totalEmissiveRadiance + vec3(0.03, 0.23, 0.05) * rHot * smoothstep(0.1, 1.6, rHot)) * uGlow;' : ''}
        float rGraze = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += diffuseColor.rgb * uFill + uAura * (0.04 + rGraze * rGraze * 0.85) + uFlash * (0.015 + 0.2 * rGraze * rGraze);
        if (uKeyC.g > 0.0) {                                                     // the lamp beside the camera in cutscenes: only people get it
          vec3 rKey = uKeyAt + vViewPosition; float rKeyD = dot(rKey, rKey);
          totalEmissiveRadiance += diffuseColor.rgb * uKeyC * (pow(saturate(dot(normal, rKey) / sqrt(rKeyD) * 0.75 + 0.25), 1.5) / (1.0 + rKeyD * 0.6));
        }
        #ifdef R_THIN
        rThin = vThin;
        #endif
        ${o.ash || kind === 'hair' || kind === 'eye' || kind === 'glow' ? '' : `{                    // people of flesh: a thin edge of sky at the distance the game is played from, none in close shots
          float rAway = smoothstep(3.5, 8.0, length(vViewPosition)), rSkyward = saturate((vec4(normal, 0.0) * viewMatrix).y * 0.8 + 0.35);
          totalEmissiveRadiance += vec3(0.30, 0.33, 0.36) * pow(rGraze, 3.0) * rSkyward * 0.30 * rAway;
        }`}
        #ifdef R_ASH
        {                                                                       // against the dusk: ash paler with distance, a cold edge all around
          float rFar = smoothstep(3.0, 13.0, length(vViewPosition));
          float rLum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(rLum) * ${kind === 'skin' ? 'vec3(1.34, 1.38, 1.36) + 0.010, 0.16 + 0.34 * rFar' : 'vec3(1.15), 0.10 * rFar'});
          diffuseColor.rgb *= ${kind === 'skin' ? '0.74 + 0.20 * rFar' : '0.70 + 0.12 * rFar'};                 // darker than the dust they walk on, with a lit edge
          float rEdge = saturate(dot((vec4(normal, 0.0) * viewMatrix).xyz, normalize(vec3(-0.36, 0.75, 0.92))) * 0.75 + 0.35);          // cold light from the sky behind them, not from below
          totalEmissiveRadiance += vec3(0.20, 0.33, 0.42) * mix(pow(rGraze, 2.4), pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6), 0.35 + 0.65 * rFar) * rEdge * (${kind === 'skin' ? '0.34 + 0.46 * rFar' : '0.17 + 0.44 * rFar'}) + diffuseColor.rgb * 0.10 * rFar;
          ${kind === 'glow' || kind === 'eye' ? 'totalEmissiveRadiance *= 1.35 + 2.4 * rFar;' : ''}
        }
        if (uFade < 1.0 && uDead < 0.5) diffuseColor.rgb *= mix(0.10, 1.0, smoothstep(0.1, 1.0, uFade));        // a shadow with eyes
        if (uFade < 1.0 && uDead > 0.5) diffuseColor.rgb *= 0.30 + 0.70 * smoothstep(0.01, 0.13, uFade - rCutOf());
        if (uFade < 1.0 && uDead > 0.5) totalEmissiveRadiance += ${o.cold ? 'vec3(0.30, 0.75, 1.9)' : 'vec3(2.2, 0.50, 0.05)'} * pow(smoothstep(0.034, 0.0, uFade - rCutOf()), 1.6) + ${o.cold ? 'vec3(0.012, 0.035, 0.10)' : 'vec3(0.12, 0.022, 0.003)'} * smoothstep(0.09, 0.0, uFade - rCutOf());       // like paper burning away
        #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        ${kind === 'cloth' ? 'material.specularColor *= 0.35; material.specularColorBlended *= 0.35; material.specularF90 *= 0.2;            // wool and sacking do not shine: the sky would lie on them like dust'
    : kind === 'hair' ? 'material.specularColor *= 0.45; material.specularColorBlended *= 0.45; material.specularF90 *= 0.12;' : ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        #ifdef USE_AOMAP
        reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, 0.35);        // no self shadow: painted folds stand in for it
        reflectedLight.directSpecular *= mix(1.0, ambientOcclusion, 0.75);
        #endif
        ${kind === 'skin' ? `#ifdef USE_AOMAP
        reflectedLight.indirectDiffuse *= vec3(1.0) + vec3(0.30, 0.02, -0.04) * (1.0 - ambientOcclusion);       // folds of living skin glow red instead of going grey
        #endif` : kind === 'cloth' ? 'reflectedLight.indirectDiffuse *= 1.0 + 0.45 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);' : ''}
        #ifdef R_STRANDS
        reflectedLight.indirectDiffuse *= 0.25 + 0.75 * rOpen;
        reflectedLight.indirectSpecular *= rOpen * rOpen;
        #endif`)
      .replace('#include <opaque_fragment>', `{
        float rTop = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
        ${kind === 'glow' ? '' : `if (rTop > 0.7) { float rOver = rTop - 0.7; outgoingLight *= (0.7 + rOver / (1.0 + rOver * 0.8)) / rTop; }`}
      }
      #include <opaque_fragment>`);
    if (o.ash) {
      f = f.replace('void main() {', `float rCutOf() {
        // From the feet up, in tongues as wide as a hand: a closed body with one burning edge. Finer grain breaks up into single black and white pixels.
        vec3 q = vRest * 6.5;
        float a = sin(q.x + 1.7 * sin(q.z * 0.8 + 1.0)) * sin(q.z * 1.2 + 1.3 * sin(q.x * 0.9)) * 0.5 + 0.5;
        float b = textureLod(uGrain, vRest.xy * 0.55 + vRest.z * 0.4, 3.0).r;
        return clamp(clamp(vRest.y / 1.75, 0.0, 1.0) * 0.66 + a * 0.18 + smoothstep(0.25, 0.75, b) * 0.15, 0.0, 0.985);
      }
      void main() {`);
    }
    if (strands) f = strandShader(f, !!o.soft);
    else if (kind === 'hair') {
      const cut = /* glsl */`
      #if defined(USE_ALPHATEST) && defined(USE_MAP)
      {
        vec2 rTx = vMapUv * vec2(textureSize(map, 0)), rDx = dFdx(rTx), rDy = dFdy(rTx);
        float rMip = max(0.0, 0.5 * log2(max(dot(rDx, rDx), dot(rDy, rDy)) + 1e-6));
        diffuseColor.a *= 1.0 + min(rMip, 5.0) * 0.13;                          // small mip levels lose strands: keep the volume
        float rHairs = texture2D(uGrain, vMapUv * ${strand === 'u' ? 'vec2(1.3, 26.0)' : 'vec2(26.0, 1.3)'}).r - 0.5;   // hairs finer than the small mip levels can hold
        diffuseColor.a += rHairs * 0.5 * smoothstep(0.4, 2.0, rMip);
        diffuseColor.rgb *= 1.0 + rHairs * 0.9 * smoothstep(0.2, 1.5, rMip);
        if (diffuseColor.a < alphaTest) discard;                                // a clean edge: noise here showed as black and white specks
      }
      #endif`;
      f = f.replace('#include <alphatest_fragment>', cut)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef DOUBLE_SIDED
        normal *= faceDirection;                                                 // cards are lit like the volume they stand for
        #endif
        #ifdef USE_MAP
        {
          vec3 pX = dFdx(-vViewPosition), pY = dFdy(-vViewPosition);
          vec2 tX = dFdx(vMapUv), tY = dFdy(vMapUv);
          vec3 along = ${strand === 'u' ? 'pX * tY.y - pY * tX.y' : 'pY * tX.x - pX * tY.x'};
          rStrand = normalize(along - normal * dot(along, normal) + vec3(0.0, 1e-5, 0.0));
          rJit = dot(diffuseColor.rgb, vec3(0.333)) * 3.0 - 0.5 + (texture2D(uGrain, vMapUv * ${strand === 'u' ? 'vec2(1.0, 24.0)' : 'vec2(24.0, 1.0)'}).r - 0.5);
          rJit = clamp(rJit, -0.8, 0.8);
        }
        #endif`);
    }
    if (kind === 'eye') {
      f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 rV = normalize(vViewPosition), rR = reflect(-rV, normal);
          vec3 rSky = vec3(0.35);
          #if NUM_HEMI_LIGHTS > 0
          rSky = hemisphereLights[0].skyColor * 0.3183;
          #endif
          float rA = dot(rR, normalize(vec3(-0.42, 0.55, 0.72))), rB = dot(rR, normalize(vec3(0.5, 0.2, 0.84)));
          totalEmissiveRadiance += (rSky * 1.6 + 0.05) * smoothstep(0.965, 0.985, rA) + (rSky * 0.35) * smoothstep(0.955, 0.985, rB);
        }`);
    }
    shader.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `real-33-${kind}-${uniforms.uDetail ? 'd' : ''}${face ? 'f' : ''}${o.ash ? 'a' : ''}${o.cold ? 'c' : ''}${stages ? 'g' : ''}${varied ? 'v' : ''}${own.lamp ? 'l' : ''}${thin ? 't' : ''}${strands ? (o.soft ? 'S' : 's') : strand}`;
  const rich = src.userData?.ultra;
  if (rich) wanted.add(rich);
  if (rich && !strands) mat.onBeforeRender = (renderer, scene, camera, geometry, object) => enrich(object, mat, rich, src);
  if (strands) {
    mat.alphaTest = o.soft ? 0 : HAIR_CUT;
    if (o.soft) { mat.transparent = true;                                      // writes depth: else the depth of field smears the thin ends away
      mat.forceSinglePass = true; mat.userData.soft = true; } else softEdge(mat, src, effects, o);
  }
  return mat;
}
