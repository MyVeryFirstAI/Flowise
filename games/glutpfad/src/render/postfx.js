// Lightweight post-processing chain (no three.js addons):
// scene → HDR target → bloom (bright pass + 4-level down/upsample) → composite (exposure, filmic tonemap,
// grade, vignette, grain, optional sharpening) → canvas. One full-screen triangle, all targets reused.
import * as THREE from '../three.js';

const BLOOM_LEVELS = 4;

const VERT = /* glsl */`
in vec3 position;
out vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Bright pass: 4-tap downsample with Karis weighting (kills single-pixel fireflies) and a soft-knee threshold.
const PREFILTER_FRAG = /* glsl */`
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uThreshold, uKnee;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  vec3 a = texture(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  vec3 b = texture(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  vec3 c = texture(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  vec3 d = texture(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  float wa = 1.0 / (1.0 + luma(a)), wb = 1.0 / (1.0 + luma(b)), wc = 1.0 / (1.0 + luma(c)), wd = 1.0 / (1.0 + luma(d));
  vec3 col = (a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd);
  float br = max(col.r, max(col.g, col.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
  outColor = vec4(min(col * contrib, vec3(24.0)), 1.0);
}`;

const DOWN_FRAG = /* glsl */`
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tSrc;
uniform vec2 uTexel;
void main() {
  vec3 col = texture(tSrc, vUv).rgb * 4.0;
  col += texture(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  col += texture(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  col += texture(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  col += texture(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  outColor = vec4(col * 0.125, 1.0);
}`;

// Tent upsample of the coarser level, blended with the matching downsample level.
const UP_FRAG = /* glsl */`
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tSrc, tBase;
uniform vec2 uTexel;
uniform float uMix;
void main() {
  vec3 wide = texture(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb
            + texture(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  outColor = vec4(mix(texture(tBase, vUv).rgb, wide * 0.25, uMix), 1.0);
}`;

const COMPOSITE_FRAG = /* glsl */`
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene, tBloom;
uniform vec2 uTexel;
uniform vec3 uTint;
uniform float uExposure, uContrast, uSaturation, uVignette, uLift, uBloom, uGrain, uSharpen, uTime, uAspect;

// ACES filmic fit (RRT + ODT, after Stephen Hill)
vec3 filmic(vec3 c) {
  const mat3 inM = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 outM = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = inM * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(outM * c, 0.0, 1.0);
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// Edge smoothing without a pass of its own: contrast between the four diagonal neighbours gives the direction of an edge,
// two more reads along it blend it. Works on compressed brightness, so glowing edges do not win over dark ones.
float edgeLuma(vec3 c) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)) * uExposure * 2.0; return l / (1.0 + l); }
vec3 smoothEdges(vec3 m) {
  float nw = edgeLuma(texture(tScene, vUv + uTexel * vec2(-0.75, 0.75)).rgb), ne = edgeLuma(texture(tScene, vUv + uTexel * vec2(0.75, 0.75)).rgb);
  float sw = edgeLuma(texture(tScene, vUv + uTexel * vec2(-0.75, -0.75)).rgb), se = edgeLuma(texture(tScene, vUv + uTexel * vec2(0.75, -0.75)).rgb);
  float lm = edgeLuma(m), lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.035, hi * 0.13)) return m;
  vec2 dir = vec2((sw + se) - (nw + ne), (ne + se) - (nw + sw));
  float small = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * 0.03, 0.008));
  dir = clamp(dir * small, -6.0, 6.0) * uTexel;
  vec3 a = texture(tScene, vUv + dir * -0.1667).rgb, b = texture(tScene, vUv + dir * 0.1667).rgb;
  vec3 c = texture(tScene, vUv + dir * -0.5).rgb, d = texture(tScene, vUv + dir * 0.5).rgb;
  float wa = 1.0 - edgeLuma(a) * 0.9, wb = 1.0 - edgeLuma(b) * 0.9, wc = 1.0 - edgeLuma(c) * 0.9, wd = 1.0 - edgeLuma(d) * 0.9;
  vec3 near = (a * wa + b * wb) / (wa + wb), wide = (a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd);
  float lw = edgeLuma(wide);
  return lw < lo || lw > hi ? near : wide;
}
void main() {
  vec3 col = texture(tScene, vUv).rgb;
#ifdef USE_EDGES
  col = smoothEdges(col);
#endif
#ifdef USE_SHARPEN
  vec3 blur = texture(tScene, vUv + vec2(uTexel.x, 0.0)).rgb + texture(tScene, vUv - vec2(uTexel.x, 0.0)).rgb
            + texture(tScene, vUv + vec2(0.0, uTexel.y)).rgb + texture(tScene, vUv - vec2(0.0, uTexel.y)).rgb;
  col = max(col + (col - blur * 0.25) * uSharpen, 0.0);
#endif
#ifdef USE_BLOOM
  col += texture(tBloom, vUv).rgb * uBloom;
#endif
  col = filmic(col * uExposure * EXPOSURE_BIAS);

  // grade (display-linear): saturation → tint → contrast around mid grey → lift
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(mix(vec3(l), col, uSaturation), 0.0) * uTint;
  col = 0.18 * pow(col / 0.18, vec3(uContrast));
  col = col + uLift * (1.0 - col);

  vec2 q = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.5), 1.0);
  col *= mix(1.0, 1.0 - smoothstep(0.35, 1.1, length(q)), uVignette);

  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  // film grain; also dithers the dark gradients against banding
  float g = hash12(gl_FragCoord.xy + fract(uTime * 7.31) * 311.0) + hash12(gl_FragCoord.yx + fract(uTime * 3.17) * 173.0) - 1.0;
  col += g * (uGrain * (1.0 - 0.6 * dot(col, vec3(0.333))) + 1.0 / 255.0);
  outColor = vec4(col, 1.0);
}`;

/**
 * Create the post chain for a WebGLRenderer.
 * @param {THREE.WebGLRenderer} three
 * @returns {object} postfx — params (mutable look values), setSize(w, h), setOptions({bloom, bloomDiv, samples,
 *   sharpen}), render(scene, camera, time), dispose(), hdr (bool). After a restored WebGL context three.js
 *   re-creates the targets by itself on the next frame.
 */
export function createPostFx(three) {
  const hdr = three.capabilities.isWebGL2
    && (three.extensions.has('EXT_color_buffer_float') || three.extensions.has('EXT_color_buffer_half_float'));
  const targetType = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(geometry, null);
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  quadScene.matrixWorldAutoUpdate = false;
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const pass = (fragmentShader, uniforms, defines = {}) => new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, defines,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });

  const params = {
    exposure: 1, tint: new THREE.Vector3(1, 1, 1), contrast: 1, saturation: 1, vignette: 0.4, lift: 0,
    bloom: 0.6, bloomThreshold: 0.9, bloomKnee: 0.45, grain: 0.022, sharpen: 0.25,
  };
  const options = { bloom: true, bloomDiv: 4, samples: 0, sharpen: false };

  const prefilter = pass(PREFILTER_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1 }, uKnee: { value: 0.5 } });
  const down = pass(DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
  const up = pass(UP_FRAG, { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uMix: { value: 0.6 } });
  const compositeUniforms = {
    tScene: { value: null }, tBloom: { value: null }, uTexel: { value: new THREE.Vector2() }, uTint: { value: params.tint },
    uExposure: { value: 1 }, uContrast: { value: 1 }, uSaturation: { value: 1 }, uVignette: { value: 0 }, uLift: { value: 0 },
    uBloom: { value: 0 }, uGrain: { value: 0 }, uSharpen: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 },
  };
  let composite = null;

  let sceneTarget = null;
  const downTargets = [], upTargets = [];
  let width = 2, height = 2;

  function makeTarget(w, h, depth, samples) {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: targetType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: false, depthBuffer: depth, stencilBuffer: false, samples,
    });
    // 8-bit fallback: store sRGB-encoded so dark tones keep their precision (the GPU converts on read/write)
    if (!hdr) rt.texture.colorSpace = THREE.SRGBColorSpace;
    return rt;
  }

  function disposeTargets() {
    sceneTarget?.dispose(); sceneTarget = null;
    for (const t of downTargets) t.dispose();
    for (const t of upTargets) t.dispose();
    downTargets.length = 0; upTargets.length = 0;
  }

  function buildTargets() {
    disposeTargets();
    sceneTarget = makeTarget(width, height, true, options.samples);
    if (options.bloom) {
      let w = Math.max(2, Math.round(width / options.bloomDiv)), h = Math.max(2, Math.round(height / options.bloomDiv));
      for (let i = 0; i < BLOOM_LEVELS; i++) {
        downTargets.push(makeTarget(w, h, false, 0));
        if (i < BLOOM_LEVELS - 1) upTargets.push(makeTarget(w, h, false, 0));
        w = Math.max(2, w >> 1); h = Math.max(2, h >> 1);
      }
    }
  }

  function buildComposite() {
    composite?.dispose();
    const defines = { EXPOSURE_BIAS: hdr ? '1.5' : '1.8' };       // the 8-bit fallback clips highlights, so it runs a little hotter
    if (options.bloom) defines.USE_BLOOM = 1;
    if (options.sharpen) defines.USE_SHARPEN = 1;
    if (options.samples < 2) defines.USE_EDGES = 1;
    composite = pass(COMPOSITE_FRAG, compositeUniforms, defines);
  }

  function draw(material, target) {
    quad.material = material;
    three.setRenderTarget(target);
    three.render(quadScene, quadCamera);
  }

  function renderBloom() {
    const first = downTargets[0];
    prefilter.uniforms.tSrc.value = sceneTarget.texture;
    prefilter.uniforms.uTexel.value.set(1 / width, 1 / height).multiplyScalar(options.bloomDiv * 0.25);
    prefilter.uniforms.uThreshold.value = hdr ? params.bloomThreshold : Math.min(params.bloomThreshold, 0.8);
    prefilter.uniforms.uKnee.value = params.bloomKnee;
    draw(prefilter, first);
    for (let i = 1; i < BLOOM_LEVELS; i++) {
      const src = downTargets[i - 1];
      down.uniforms.tSrc.value = src.texture;
      down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      draw(down, downTargets[i]);
    }
    let coarse = downTargets[BLOOM_LEVELS - 1];
    for (let i = BLOOM_LEVELS - 2; i >= 0; i--) {
      up.uniforms.tSrc.value = coarse.texture;
      up.uniforms.tBase.value = downTargets[i].texture;
      up.uniforms.uTexel.value.set(0.5 / coarse.width, 0.5 / coarse.height);
      draw(up, upTargets[i]);
      coarse = upTargets[i];
    }
    return coarse.texture;
  }

  const postfx = {
    params,
    hdr,

    /** Resize all targets to the drawing-buffer size in pixels. */
    setSize(w, h) {
      w = Math.max(2, Math.floor(w)); h = Math.max(2, Math.floor(h));
      if (w === width && h === height && sceneTarget) return;
      width = w; height = h;
      buildTargets();
    },

    /** Structural options; rebuilds targets/shader only when something changed. */
    setOptions({ bloom = options.bloom, bloomDiv = options.bloomDiv, samples = options.samples, sharpen = options.sharpen }) {
      const maxSamples = three.capabilities.maxSamples ?? 0;
      samples = Math.min(samples, maxSamples);
      const targetsChanged = bloom !== options.bloom || bloomDiv !== options.bloomDiv || samples !== options.samples;
      const shaderChanged = bloom !== options.bloom || sharpen !== options.sharpen || (samples < 2) !== (options.samples < 2);
      options.bloom = bloom; options.bloomDiv = bloomDiv; options.samples = samples; options.sharpen = sharpen;
      if (targetsChanged || !sceneTarget) buildTargets();
      if (shaderChanged || !composite) buildComposite();
    },

    /**
     * Render one frame through the chain to the canvas.
     * @param {THREE.Scene} scene @param {THREE.Camera} camera @param {number} time seconds (drives grain)
     */
    render(scene, camera, time) {
      if (!sceneTarget) buildTargets();
      if (!composite) buildComposite();
      three.setRenderTarget(sceneTarget);
      three.render(scene, camera);
      const u = compositeUniforms;
      u.tScene.value = sceneTarget.texture;
      u.tBloom.value = options.bloom ? renderBloom() : null;
      u.uTexel.value.set(1 / width, 1 / height);
      u.uExposure.value = params.exposure; u.uContrast.value = params.contrast; u.uSaturation.value = params.saturation;
      u.uVignette.value = params.vignette; u.uLift.value = params.lift; u.uBloom.value = params.bloom;
      u.uGrain.value = params.grain; u.uSharpen.value = params.sharpen;
      u.uTime.value = time % 64; u.uAspect.value = width / height;
      draw(composite, null);
    },

    /** Compile all shaders of a scene for this chain without blocking where the browser can. Resolves when they are linked. */
    compile(scene, camera) {
      if (!sceneTarget) buildTargets();
      if (!composite) buildComposite();
      three.setRenderTarget(sceneTarget);         // the shaders depend on the target they draw into
      const linked = three.compileAsync(scene, camera);
      three.setRenderTarget(null);
      return linked;
    },

    dispose() {
      disposeTargets();
      geometry.dispose();
      prefilter.dispose(); down.dispose(); up.dispose(); composite?.dispose();
    },
  };
  return postfx;
}
