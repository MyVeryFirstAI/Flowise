// Materials of the realistic characters. Every one is a MeshStandardMaterial (metal-rough textures from the GLB) whose light
// function is extended per kind: skin (soft red terminator, light through ears), hair (two strand highlights), cloth (fuzz),
// eye (wet, always a catch light), leather/metal/glow. The effect uniforms (flash, aura, glow, fade, sight) are the very
// objects of the old figure's material, so whatever the game does to the old figure shows on the new one, too.
import * as THREE from '../../src/three.js';
import { uSight, SIGHT_PARS, sightBody } from '../../src/render/sight.js';
import { getNoiseTexture } from '../../src/render/materials.js';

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

const PARS = /* glsl */`
uniform float uGlow, uVeil, uFade, uFill, uWear;
uniform vec3 uFlash, uAura;
uniform sampler2D uGrain;
${SIGHT_PARS}
vec3 rStrand = vec3(0.0, 1.0, 0.0);
float rThin = 0.0, rJit = 0.0;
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
  if (lTop > 2.6) li.color *= (2.6 + (lTop - 2.6) * 0.18) / lTop;                 // a lantern at arm's length must not bleach cloth and skin
  float nl = dot(N, li.direction);
#if R_KIND == 2                                            // hair: soft diffuse, two shifted highlights along the strands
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
  RE_Direct_Physical(li, P, N, V, Ncc, material, r);
  #if R_KIND == 0                                          // skin
    vec3 w = vec3(0.38, 0.14, 0.075), s = saturate((vec3(nl) + w) / (1.0 + w));
    vec3 more = max(s * s * (1.0 + 0.35 * w) - vec3(saturate(nl)), 0.0) * vec3(1.0, 0.62, 0.5);
    r.directDiffuse += li.color * more * material.diffuseContribution * RECIPROCAL_PI;
    float back = pow(saturate(dot(V, -normalize(li.direction + N * 0.35))), 2.5) * rThin + saturate(-nl) * rThin * 0.35;
    r.directDiffuse += li.color * back * vec3(0.34, 0.075, 0.03);
  #elif R_KIND == 3                                        // cloth: fibres standing off the surface catch light at the edge
    float graze = pow(1.0 - saturate(dot(N, V)), 3.0);
    r.directDiffuse += li.color * graze * saturate(nl * 0.6 + 0.4) * (material.diffuseContribution * 0.8 + 0.006) * RECIPROCAL_PI * 0.9;
  #endif
#endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Real
`;

const FADE = /* glsl */`
if (uFade < 1.0) {
#ifdef R_ASH                                               // the Fahlen crumble to ash instead of just thinning out
  float rAsh = texture2D(uGrain, vRest.xy * 1.7 + vRest.z * 0.6).r * 0.6 + texture2D(uGrain, vRest.zy * 5.1).g * 0.4;
  float rCut = smoothstep(0.18, 0.82, rAsh) * 0.86 + ${IGN} * 0.14;
#else
  float rCut = ${IGN};
#endif
  if (rCut >= uFade) discard;
}
`;

const CODE = { skin: 0, eye: 1, hair: 2, cloth: 3, leather: 4, metal: 5, glow: 6 };

/**
 * Build the material of one mesh of a character.
 * @param {THREE.MeshStandardMaterial} src material from the GLB (textures and factors are taken over, it stays untouched)
 * @param {object} effects uniforms of the old figure's material: {uGlow, uFlash, uAura, uFade, uVeil}
 * @param {{ash?:boolean, thin?:boolean, strand?:'u'|'v'}} [o]
 */
export function createRealMaterial(src, effects, o = {}) {
  const kind = kindOf(src.name), code = CODE[kind], thin = !!o.thin && kind === 'skin';
  const mat = new THREE.MeshStandardMaterial();
  mat.copy(src);
  mat.name = src.name;
  mat.transparent = kind === 'glow' && src.transparent; mat.opacity = 1; mat.depthWrite = !mat.transparent;      // only glow decals may blend
  const tint = o.tint?.[kind];
  if (tint) mat.color.setRGB(mat.color.r * tint[0], mat.color.g * tint[1], mat.color.b * tint[2]);
  if (kind === 'hair') { mat.side = THREE.DoubleSide; if (!(mat.alphaTest > 0)) mat.alphaTest = 0.4; }
  if (kind === 'eye') { mat.roughness = Math.min(mat.roughness, 0.12); mat.metalness = 0; }
  if (mat.transparent) { mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -2; }
  if (mat.aoMap) mat.aoMapIntensity = kind === 'cloth' ? 0.55 : 0.8;             // most light here comes from the sky: full strength turns folds black
  const strand = src.userData?.strand ?? o.strand ?? 'v';
  const uniforms = {
    uGlow: effects.uGlow, uFlash: effects.uFlash, uAura: effects.uAura, uFade: effects.uFade, uVeil: effects.uVeil, uSight,
    uFill: { value: kind === 'hair' ? FILL * 2.4 : FILL }, uWear: { value: 1 }, uGrain: { value: getNoiseTexture() },
  };
  mat.userData.uniforms = uniforms;
  mat.userData.kind = kind;
  const head = `#define R_KIND ${code}\n${o.ash ? '#define R_ASH\n' : ''}${thin ? '#define R_THIN\n' : ''}`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${head}varying vec3 vRest;\n#ifdef R_THIN\nattribute float thin;\nvarying float vThin;\n#endif`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;\n#ifdef R_THIN\nvThin = thin;\n#endif');
    let f = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${head}${PARS}`)
      .replace('#include <clipping_planes_fragment>', `${FADE}${sightBody('0.3, 1.2', 0.3, 'uVeil > 0.0')}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LIGHT}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${kind === 'glow' ? 'float rHot = max(totalEmissiveRadiance.r, totalEmissiveRadiance.g); totalEmissiveRadiance = (totalEmissiveRadiance + vec3(0.03, 0.23, 0.05) * rHot * smoothstep(0.1, 1.6, rHot)) * uGlow;' : ''}
        float rGraze = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += diffuseColor.rgb * uFill + uAura * (0.04 + rGraze * rGraze * 0.85) + uFlash * (0.015 + 0.2 * rGraze * rGraze);
        #ifdef R_THIN
        rThin = vThin;
        #endif
        #ifdef R_ASH
        {                                                                       // against the dusk: ash paler with distance, a cold edge all around
          float rFar = smoothstep(3.0, 13.0, length(vViewPosition));
          float rLum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(rLum) * ${kind === 'skin' ? 'vec3(1.42, 1.50, 1.54) + 0.015, 0.22 + 0.45 * rFar' : 'vec3(1.15), 0.10 * rFar'});
          totalEmissiveRadiance += vec3(0.20, 0.33, 0.44) * pow(rGraze, 2.2) * (${kind === 'skin' ? '0.14 + 0.55 * rFar' : '0.04 + 0.42 * rFar'}) + diffuseColor.rgb * 0.10 * rFar;
          ${kind === 'glow' || kind === 'eye' ? 'totalEmissiveRadiance *= 1.0 + 1.8 * rFar;' : ''}
        }
        if (uFade < 1.0) totalEmissiveRadiance += vec3(0.25, 0.55, 0.9) * smoothstep(0.1, 0.0, uFade - rCutOf());
        #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        ${kind === 'cloth' ? 'material.specularColor *= 0.35; material.specularColorBlended *= 0.35; material.specularF90 *= 0.2;            // wool and sacking do not shine: the sky would lie on them like dust'
    : kind === 'hair' ? 'material.specularColor *= 0.45; material.specularColorBlended *= 0.45; material.specularF90 *= 0.12;' : ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        #ifdef USE_AOMAP
        reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, 0.35);        // no self shadow: painted folds stand in for it
        reflectedLight.directSpecular *= mix(1.0, ambientOcclusion, 0.75);
        #endif`)
      .replace('#include <opaque_fragment>', `{
        float rTop = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
        ${kind === 'glow' ? '' : `if (rTop > 0.7) { float rOver = rTop - 0.7; outgoingLight *= (0.7 + rOver / (1.0 + rOver * 0.8)) / rTop; }`}
      }
      #include <opaque_fragment>`);
    if (o.ash) {
      f = f.replace('void main() {', `float rCutOf() {
        float a = texture2D(uGrain, vRest.xy * 1.7 + vRest.z * 0.6).r * 0.6 + texture2D(uGrain, vRest.zy * 5.1).g * 0.4;
        return smoothstep(0.18, 0.82, a) * 0.86 + ${IGN} * 0.14;
      }
      void main() {`);
    }
    if (kind === 'hair') {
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
  mat.customProgramCacheKey = () => `real-12-${kind}-${o.ash ? 'a' : ''}${thin ? 't' : ''}${strand}`;
  return mat;
}
