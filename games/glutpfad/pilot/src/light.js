// Light of the tier "ultra", worked into the shaders of whatever lit material is in the scene: sun shadows in four nested
// maps, a shadow thrown by the nearest flame, light bounced up from the real ground, and a second output that tells
// post.js how much of every pixel is ambient light and sunlight and how a body moved since the last picture.
//   const light = createLight(renderer);  light.setLive(true);  light.before(camera) … three.render() … light.after()
// The materials keep their own code; without setLive(true) they compile to exactly the programs they had before.
// For writers of materials: under ultra `G_ULTRA` is defined, gl_FragCoord patterns move with every picture (gShift), so a
// dithered discard becomes a smooth edge.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { feature } from './tier.js';
import { STYLE } from './worldMaterials.js';

const TILE = 1280, DEPTH = 260, BACK = 130;               // pixels per map (four in one square texture), metres
/** Nested sun shadows. ahead: centre in front of the camera, r: half size, small/wide: blur (m) for near and far casters. */
const MAPS = [
  { ahead: -1, r: 2.7, every: 1, small: 0.007, wide: 0.05, far: 0.45 },       // around the hero
  { ahead: 8, r: 11, every: 1, small: 0.016, wide: 0.11, far: 1.1 },
  { ahead: 27, r: 32, every: 4, phase: 2, small: 0.05, wide: 0.26, far: 2 },
  { ahead: 64, r: 84, every: 4, small: 0.14, wide: 0.55, far: 4 },
];
const LOWEST = 0.235;                                     // sine of the lowest sun the shadows follow (the game stops at 0.3)
/** The one flame that casts shadows also shines further, or its shadows would drown in the evening light. Milo's lantern shines less: at dusk it lights the ground around him, not the hero's back in orange. */
const FIRE_GAIN = 1.5, LANTERN_GAIN = 0.42;
const MID_LAYER = 4, FAR_LAYER = 5, FIRE_LAYER = 6, GROUND_LAYER = 7, FIRE_REACH = 6.5;          // casters of the middle maps (no hair), of the farthest map (no figures), casters of the flame, what the ground light sees
const BOUNCE = { size: 56, px: 56, every: 14, grid: 7 };

const HEAD = /* glsl */`
#define G_ULTRA
uniform highp mat4 gSunM[4]; uniform vec4 gSunK[4]; uniform vec3 gSunX, gSunY, gSunZ;
uniform highp mat4 gPrevVP, gCurVP;
uniform sampler2D gGround; uniform vec4 gGroundAt; uniform vec2 gShift;
vec3 gWP = vec3(0.0), gWN = vec3(0.0, 1.0, 0.0);
float gAmb = 0.0, gDir = 0.0;
float gLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float gNoise() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy + gShift, vec2(0.06711056, 0.00583715)))); }
`;

/** Works with the sampler `directionalShadowMap[0]`; the volume pass of post.js uses the first half of it, too. */
const SHADOW = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
float gTap(vec2 uv, float z, vec2 tile) { return textureLod(directionalShadowMap[0], vec3((clamp(uv, 0.002, 0.998) + tile) * 0.5, z), 0.0); }
float gSunShadow() {
  float n = gNoise();
  int k = 4; vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    c = (gSunM[i] * vec4(gWP + gWN * gSunK[i].w, 1.0)).xyz;
    vec2 e = abs(c.xy - 0.5);
    if (max(e.x, e.y) < 0.455 + 0.035 * n) { k = i; break; }
  }
  if (k == 4 || c.z > 1.0) return 1.0;
  vec4 K = gSunK[k];
  vec2 tile = vec2(float(k & 1), float(k >> 1));
  float size = gSunM[k][0][0] * gSunM[k][0][0] + gSunM[k][1][0] * gSunM[k][1][0] + gSunM[k][2][0] * gSunM[k][2][0];
  size = sqrt(size);                                      // metres → share of the map
  float up = max(dot(gWN, gSunZ), 0.16);
  vec2 slope = clamp(vec2(dot(gWN, gSunX), dot(gWN, gSunY)) / up, -5.0, 5.0) * ${(1 / DEPTH).toFixed(6)};      // the surface leans: deeper on one side
  float a = n * 6.2831853;
  mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a));
  // anything between this point and the sun that is far away? then its shadow is soft
  vec2 d0 = R * vec2(0.70, 0.0) * K.y, d1 = R * vec2(0.0, 0.95) * K.y, d2 = R * vec2(-0.55, 0.0) * K.y, d3 = R * vec2(0.0, -0.80) * K.y;
  float z = c.z - K.z;
  float f = (gTap(c.xy + d0 * size, z + dot(slope, d0), tile) + gTap(c.xy + d1 * size, z + dot(slope, d1), tile)
    + gTap(c.xy + d2 * size, z + dot(slope, d2), tile) + gTap(c.xy + d3 * size, z + dot(slope, d3), tile)) * 0.25;
  if (f < 0.01) return 0.0;
  float r = mix(K.x, K.y, clamp((1.0 - f) * 4.0, 0.0, 1.0)), s = 0.0;
  for (int i = 0; i < 6; i++) {
    float t = float(i) * 2.3999632, q = sqrt((float(i) + 0.5) / 6.0) * r;
    vec2 d = R * vec2(cos(t), sin(t)) * q;
    s += gTap(c.xy + d * size, c.z + dot(slope, d), tile);
  }
  return s / 6.0;
}
#endif
vec3 gBounce(vec3 irradiance, vec3 n) {
#if NUM_HEMI_LIGHTS > 0
  vec2 uv = (gWP.xz + n.xz * 0.7 - gGroundAt.xy) * gGroundAt.z + 0.5, e = abs(uv - 0.5);
  float k = smoothstep(0.5, 0.42, max(e.x, e.y)) * gGroundAt.w, down = 0.5 - 0.5 * n.y;
  if (k > 0.0) {
    vec4 g = textureLod(gGround, uv, 0.0);
    k *= 1.0 / (1.0 + max(gWP.y - g.a, 0.0) * 0.16);
    irradiance += (g.rgb * PI * 1.35 - hemisphereLights[0].groundColor * 0.80) * down * k;
  }
#endif
  return max(irradiance, vec3(0.0));
}
`;

const MOVE_PARS = /* glsl */`
#ifdef USE_SKINNING
uniform highp sampler2D gBones; uniform float gMoved;
varying vec3 vMove;
mat4 gBone(const in float i) {
  int size = textureSize(gBones, 0).x, j = int(i) * 4, x = j % size, y = j / size;
  return mat4(texelFetch(gBones, ivec2(x, y), 0), texelFetch(gBones, ivec2(x + 1, y), 0), texelFetch(gBones, ivec2(x + 2, y), 0), texelFetch(gBones, ivec2(x + 3, y), 0));
}
#endif
`;
const MOVE = /* glsl */`
#ifdef USE_SKINNING
  vMove = vec3(0.0);
  if (gMoved > 0.5) {
    vec4 gv = bindMatrix * vec4(gRest, 1.0);
    vec4 gp = (gBone(skinIndex.x) * gv) * skinWeight.x + (gBone(skinIndex.y) * gv) * skinWeight.y + (gBone(skinIndex.z) * gv) * skinWeight.z + (gBone(skinIndex.w) * gv) * skinWeight.w;
    vMove = gp.xyz - (modelMatrix * vec4(transformed, 1.0)).xyz;
  }
#endif
`;
/** G_MOVES: a skinned body (three.js tells only the vertex shader). */
const TAIL = /* glsl */`
{
  float gClear = 1.0;
#ifdef USE_FOG
  gClear = 1.0 - fogFactor;
#endif
  vec2 gv = vec2(0.0);
#ifdef G_MOVES
  vec4 gb = gPrevVP * vec4(gWP + vMove, 1.0), gc = gPrevVP * vec4(gWP, 1.0);
  gv = (gb.xy / gb.w - gc.xy / gc.w) * 0.5;
#endif
  gExtra = vec4(gv, (gAmb + gLum(reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular)) * gClear, gDir * gClear);
}
`;

/** The light loop of three.js with our shadow, our bounce and the bookkeeping. null when three.js changed its text. */
function lightLoop() {
  const all = THREE.ShaderChunk.lights_fragment_begin, at = all.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), probe = '#if NUM_LIGHT_PROBE_GRIDS > 0';
  if (at < 0 || !all.includes(probe)) return null;
  let sun = all.slice(at);
  const shadow = /\( directLight\.visible && receiveShadow \) \? getShadow\([^;]*?vDirectionalShadowCoord\[ i \] \) : 1\.0;/, call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  if (!shadow.test(sun) || !sun.includes(call)) return null;
  sun = sun.replace(shadow, 'receiveShadow ? gSunShadow() : 1.0;')
    .replace(call, `{ float gWas = gLum(reflectedLight.directDiffuse + reflectedLight.directSpecular);
      ${call}
      float gNow = gLum(reflectedLight.directDiffuse + reflectedLight.directSpecular) - gWas;
      if (UNROLLED_LOOP_INDEX == 0) gDir += gNow; else gAmb += gNow; }`)
    .replace(probe, `irradiance = gBounce(irradiance, gWN);\n${probe}`);
  return `gWP = ((vec4(-vViewPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz; gWN = normalize((vec4(nonPerturbedNormal, 0.0) * viewMatrix).xyz);\n${all.slice(0, at)}${sun}`;
}

export function createLight(renderer) {
  const three = renderer.three, black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  black.needsUpdate = true;
  /** Shared by all shaders. */
  const U = {
    gSunM: { value: MAPS.map(() => new THREE.Matrix4()) }, gSunK: { value: MAPS.map(() => new THREE.Vector4()) },
    gSunX: { value: new THREE.Vector3(1, 0, 0) }, gSunY: { value: new THREE.Vector3(0, 1, 0) }, gSunZ: { value: new THREE.Vector3(0, 0, 1) },
    gPrevVP: { value: new THREE.Matrix4() }, gCurVP: { value: new THREE.Matrix4() },
    gGround: { value: black }, gGroundAt: { value: new THREE.Vector4(0, 0, 1 / BOUNCE.size, 0) }, gShift: { value: new THREE.Vector2() },
  };
  const LOOP = lightLoop();
  let live = false, frame = 0, extra = true, anew = false;

  // ───────────────────────────── materials ─────────────────────────────
  const known = new Map(), changed = new WeakMap();         // material → its own uniforms; changed: also those that were disposed and are used again
  const plainKey = THREE.Material.prototype.customProgramCacheKey;

  const lit = (m) => m.isMeshStandardMaterial || m.isMeshLambertMaterial;
  function enhance(m) {
    if (changed.has(m)) { known.set(m, changed.get(m)); if (live) m.needsUpdate = true; return; }
    const before = m.onBeforeCompile, key = m.customProgramCacheKey, plain = key === plainKey ? before.toString() : null;
    const own = { gBones: { value: null }, gMoved: { value: 0 } };
    known.set(m, own); changed.set(m, own);
    m.addEventListener('dispose', () => known.delete(m));
    m.customProgramCacheKey = () => (plain ?? key.call(m)) + (live ? `|ultra${m.transparent ? 't' : ''}` : '');
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r);
      if (lit(m)) Object.assign(s.uniforms, U, own);         // always: three.js keeps one set of uniforms for all variants of a material
      if (live && LOOP) inject(s, m, own);
    };
    if (live) m.needsUpdate = true;
  }

  function inject(s, m, own) {
    let f = s.fragmentShader, v = s.vertexShader;
    const need = ['#include <common>', '#include <lights_fragment_begin>', '#include <shadowmap_pars_fragment>', '#include <fog_fragment>'];
    if (!lit(m) || need.some((t) => !f.includes(t)) || !v.includes('#include <project_vertex>')) {        // sky, flames, sprites: nothing but an empty second output
      if (extra && !m.isRawShaderMaterial) s.fragmentShader = f.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, 'layout(location = 1) out highp vec4 gExtra;\nvoid main() {\n  gExtra = vec4(0.0);');
      return;
    }
    if (feature('taa')) {                                  // many shifted pictures add up: finer mip levels no longer sparkle
      f = f.replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment).replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps)
        .replace(/\btexture\(\s*(t\w+),\s*(\w+)\s*\)/g, 'texture($1, $2, -0.7)').replace(/texture2D\(\s*(\w+),\s*([\w.]+)\s*\)/g, 'texture2D($1, $2, -0.7)');
    }
    f = f.replace('#include <common>', `#include <common>\n${feature('taa') ? '#define textureGrad(s, u, x, y) textureGrad(s, u, (x) * 0.62, (y) * 0.62)' : ''}\n${extra ? 'layout(location = 1) out highp vec4 gExtra;' : ''}\n${HEAD}\n${s.skinning ? '#define G_MOVES\nvarying vec3 vMove;' : ''}`)
      .replace('#include <shadowmap_pars_fragment>', `${THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll('interleavedGradientNoise( gl_FragCoord.xy )', 'interleavedGradientNoise( gl_FragCoord.xy + gShift )')}\n${SHADOW}`)
      .replace('#include <lights_fragment_begin>', LOOP)
      .replaceAll('dot(gl_FragCoord.xy, vec2(0.06711056', 'dot(gl_FragCoord.xy + gShift, vec2(0.06711056').replaceAll('ign(gl_FragCoord.xy)', 'ign(gl_FragCoord.xy + gShift)');
    if (extra) f = f.replace('#include <fog_fragment>', `#include <fog_fragment>\n${m.transparent ? 'gExtra = vec4(0.0);' : TAIL}`);
    v = v.replace('#include <common>', `#include <common>\n${MOVE_PARS}`)
      .replace('#include <skinning_vertex>', 'vec3 gRest = transformed;\n#include <skinning_vertex>')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${MOVE}`);
    s.fragmentShader = f; s.vertexShader = v;
  }

  // ───────────────────────────── bodies in motion ─────────────────────────────
  const skeletons = new Map();                             // skeleton → {tex, seen}
  function remember(mesh, own) {
    const sk = mesh.skeleton;
    if (!sk.boneTexture) return;
    let r = skeletons.get(sk);
    if (!r) {
      const t = sk.boneTexture;
      r = { tex: new THREE.DataTexture(new Float32Array(sk.boneMatrices.length), t.image.width, t.image.height, t.format, t.type), seen: -9, done: -1 };
      skeletons.set(sk, r);
    }
    if (r.done !== frame) {                                // what the skeleton still holds is the last picture's pose
      r.ok = r.seen === frame - 1;
      r.tex.image.data.set(sk.boneMatrices); r.tex.needsUpdate = true;
      r.seen = r.done = frame;
    }
    own.gBones.value = r.tex; own.gMoved.value = r.ok ? 1 : 0;
  }

  /** New materials get the light; every drawn body leaves its last pose. */
  const look = (o) => {
    if (o.visible === false) return;
    const m = o.material;
    if (Array.isArray(m)) for (const x of m) { if (!known.has(x)) enhance(x); }
    else if (m) {
      let own = known.get(m);
      if (!own) { enhance(m); own = known.get(m); }
      if (o.isSkinnedMesh) remember(o, own);
      if (o.castShadow && o.layers.mask & 1) {
        const hair = o.isSkinnedMesh && /hair/i.test(o.name);
        if (!hair) o.layers.enable(MID_LAYER);
        if (!o.isSkinnedMesh) o.layers.enable(FAR_LAYER);
        else if (fire.light && !hair && Math.hypot(o.matrixWorld.elements[12] - fire.at.x, o.matrixWorld.elements[14] - fire.at.z) < FIRE_REACH) o.layers.enable(FIRE_LAYER);
        else o.layers.disable(FIRE_LAYER);
      }
      else if (!(o.layers.mask & 1) && o.isSkinnedMesh) o.layers.mask = 0;                                      // stepped out of a close-up: no shadow either
    } else if (o.isLight) o.layers.enable(GROUND_LAYER);
    if (o.name === 'real:ground') o.layers.enable(GROUND_LAYER);
    for (const c of o.children) look(c);
  };

  // ───────────────────────────── the sun ─────────────────────────────
  const atlas = new THREE.WebGLRenderTarget(TILE * 2, TILE * 2, { format: THREE.RedFormat, generateMipmaps: false });
  atlas.depthTexture = new THREE.DepthTexture(TILE * 2, TILE * 2, THREE.UnsignedShortType);          // 260 m in 65536 steps: 4 mm
  atlas.depthTexture.compareFunction = THREE.LessEqualCompare;
  atlas.depthTexture.minFilter = atlas.depthTexture.magFilter = THREE.LinearFilter;
  atlas.scissorTest = true;                                // each map is wiped and drawn on its own
  const frames = new THREE.Vector2(2, 2), right = U.gSunX.value, up = U.gSunY.value, toSun = U.gSunZ.value, at = new THREE.Vector3(), fwd = new THREE.Vector3(), WORLD_UP = new THREE.Vector3(0, 1, 0);
  const pv = new THREE.Matrix4(), half = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const maps = MAPS.map((def, k) => {
    const camera = new THREE.OrthographicCamera(-def.r, def.r, def.r, -def.r, 0, DEPTH), frustum = new THREE.Frustum(), view = new THREE.Vector4(k & 1, k >> 1, 1, 1);
    camera.matrixAutoUpdate = false;
    if (k) camera.layers.set(k === 3 ? FAR_LAYER : MID_LAYER);
    const shadow = { mapSize: new THREE.Vector2(TILE, TILE), map: atlas, camera, autoUpdate: true, needsUpdate: true, intensity: 1,
      getFrameExtents: () => frames, getViewportCount: () => 1, getViewport: () => view, getCamera: () => camera, getFrustum: () => frustum, updateMatrices() {} };
    return { def, k, camera, frustum, r: 0, age: 99, fake: { shadow, isPointLight: false } };
  });

  /** Lay map k over its part of the scene; it stands on whole pixels, so its edges do not crawl. */
  function place(map, camera, focus, r) {
    const { def, k } = map, cam = map.camera, texel = 2 * r / TILE;
    if (def.ahead < 0) at.copy(focus); else { at.copy(camera.position).addScaledVector(fwd, def.ahead); at.y = focus.y; }
    const x = at.dot(right), y = at.dot(up);
    at.addScaledVector(right, Math.round(x / texel) * texel - x).addScaledVector(up, Math.round(y / texel) * texel - y).addScaledVector(toSun, BACK);
    if (r !== map.r) { map.r = r; cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.updateProjectionMatrix(); }
    cam.matrix.makeBasis(right, up, toSun).setPosition(at);
    cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrix).invert();
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    map.frustum.setFromProjectionMatrix(pv);
    U.gSunM.value[k].multiplyMatrices(half, pv);
    U.gSunK.value[k].set(def.small * (r / def.r), def.wide * (r / def.r < 0.8 ? 0.6 : 1), def.far / DEPTH, texel * 1.6 + 0.004);
    map.age = 0;
  }

  const kept = { pos: new THREE.Vector3(), target: new THREE.Vector3(), matrix: new THREE.Matrix4(), map: null };
  let all = true, due = [];
  function aimSun(camera, sun, focus, close) {
    toSun.copy(G.sky.sunDirection);
    if (toSun.y < LOWEST) { const h = Math.hypot(toSun.x, toSun.z), c = Math.sqrt(1 - LOWEST * LOWEST); toSun.set(toSun.x / h * c, LOWEST, toSun.z / h * c); }
    toSun.normalize();
    right.crossVectors(WORLD_UP, toSun).normalize(); up.crossVectors(toSun, right);
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    due = [];
    for (const map of maps) {
      map.age++;
      if (!all && map.def.every > 1 && (frame + (map.def.phase ?? 0)) % map.def.every) continue;                          // even pictures; the flame takes the odd ones
      const r = map.k === 0 && close ? 1.25 : map.def.r;
      place(map, camera, focus, r);
      due.push(map.fake);
    }
    all = false;
    // the light itself shines from there, too; sky.js gets its own values back after the picture
    kept.pos.copy(sun.position); kept.target.copy(sun.target.position);
    sun.position.copy(sun.target.position).addScaledVector(toSun, 110); sun.updateMatrixWorld();
    if (sun.shadow.map !== atlas) { sun.shadow.map?.dispose(); sun.shadow.map = atlas; }
    sun.shadow.matrix.copy(U.gSunM.value[2]);
  }

  // three.js asks its shadow drawer with every render call; ours splits the sun into the maps that are due
  const drawer = three.shadowMap, drawShadows = drawer.render;
  let pause = false;
  drawer.render = function render(lights, scene, camera) {
    if (!live) { drawShadows.call(drawer, lights, scene, camera); return; }
    if (pause || scene !== G.scene) return;                // the full-screen passes ask, too: drawing "their" shadows would only wipe ours
    const auto = drawer.autoUpdate, rest = [];
    drawer.autoUpdate = true;
    if (cascaded) for (const f of due) { const v = f.shadow.getViewport(); atlas.scissor.set(v.x * TILE, v.y * TILE, TILE, TILE); drawShadows.call(drawer, [f], scene, camera); }
    for (const l of lights) if (!(cascaded && l === G.sky.sun)) rest.push(l);
    if (rest.length) drawShadows.call(drawer, rest, scene, camera);
    drawer.autoUpdate = auto;
  };
  let cascaded = false;

  // ───────────────────────────── the nearest flame ─────────────────────────────
  const fire = { light: null, k: 0, pool: [], at: new THREE.Vector3(), age: 0 };
  function aimFire(focus, dt) {
    if (all || ++fire.age > 120) { fire.age = 0; fire.pool.length = 0; }                     // another place brings other lights
    if (!fire.pool.length) G.scene.traverse((o) => { if (o.isPointLight) fire.pool.push(o); });
    if (fire.light && !fire.light.parent) dropFire();
    let best = null, top = 0.02;
    for (const l of fire.pool) {
      if (!l.parent) { fire.pool.length = 0; break; }
      if (l.intensity <= 0 || !l.visible) continue;
      at.setFromMatrixPosition(l.matrixWorld);
      const d2 = at.distanceToSquared(focus), v = l.intensity / (3 + d2) * (l === fire.light ? 1.6 : 1);
      if (d2 < (l.distance || 20) ** 2 && v > top) { top = v; best = l; }
    }
    if (best && best !== fire.light) {
      fire.k = all ? 0 : Math.max(0, fire.k - dt * 5);
      if (fire.k === 0 || !fire.light) { dropFire(); fire.light = best; dressFire(best); if (all) fire.k = 1; }
    } else if (fire.light) fire.k = all ? 1 : Math.min(1, fire.k + dt * 3);
    if (!fire.light && fire.pool.length) { fire.light = fire.pool[0]; dressFire(fire.light); }              // always one: the number of shadows is part of every shader
    if (!fire.light) return;
    fire.at.setFromMatrixPosition(fire.light.matrixWorld);
    const s = fire.light.shadow;
    s.intensity = fire.k * 0.9;
    if (fire.light !== G.halfling?.light) borrow(fire.light, FIRE_GAIN);
    s.autoUpdate = false; if (!s.map || (fire.light.intensity > 0 && frame % 2)) s.needsUpdate = true;
  }
  /** Figures carry generous bounds (3 m); for the narrow faces of the cube they are taken as slim as they are. */
  class Slim extends THREE.Frustum { intersectsSphere(b) { const r = b.radius; if (r > 2) b.radius = Math.min(r * 0.43, 1.6); const seen = super.intersectsSphere(b); b.radius = r; return seen; } }
  /** Another strength for one picture; after() gives the old one back. */
  const borrowed = [];
  function borrow(l, k) { borrowed.push(l, l.intensity); l.intensity *= k; }
  function giveBack() { for (let i = 0; i < borrowed.length; i += 2) borrowed[i].intensity = borrowed[i + 1]; borrowed.length = 0; }
  function dressFire(l) {
    if (!(l.shadow._frustum instanceof Slim)) l.shadow._frustum = new Slim();
    const s = l.shadow;
    l.castShadow = true;
    s.mapSize.set(320, 320); s.radius = 3.2; s.bias = -0.0015; s.normalBias = 0.025; s.camera.near = 0.24; s.camera.far = l.distance || 20;
    s.camera.layers.set(FIRE_LAYER); s.camera.updateProjectionMatrix(); s.needsUpdate = true;
  }
  function dropFire() {
    const l = fire.light;
    if (!l) return;
    l.castShadow = false; l.shadow.map?.dispose(); l.shadow.map = null; l.shadow.camera.layers.set(0);
    fire.light = null; fire.k = 0;
  }

  // ───────────────────────────── light from the ground ─────────────────────────────
  // The real ground, seen from above in very few pixels, a few times per second: sun patches, shade, puddles, the glow of fire.
  const px = BOUNCE.px, mapOf = (depth) => { const t = new THREE.WebGLRenderTarget(px, px, { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: depth }); if (depth) t.depthTexture = new THREE.DepthTexture(px, px, THREE.UnsignedIntType); return t; };
  const ground = { raw: null, soft: null, camera: new THREE.OrthographicCamera(-BOUNCE.size / 2, BOUNCE.size / 2, BOUNCE.size / 2, -BOUNCE.size / 2, 1, 121), t: 0, fresh: true };
  ground.camera.up.set(0, 0, -1); ground.camera.layers.set(GROUND_LAYER);
  const blend = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.NormalBlending, premultipliedAlpha: false,
    uniforms: { tSrc: { value: null }, tDepth: { value: null }, uTop: { value: 0 }, uShare: { value: 1 } },
    vertexShader: 'in vec3 position; out vec2 vUv; void main() { vUv = vec2(position.x, -position.y) * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D tSrc; uniform highp sampler2D tDepth; uniform float uTop, uShare;
      void main() { vec4 c = vec4(0.0); float w = 0.0;
        for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 q = vUv + vec2(i, j) / ${px.toFixed(1)}; float k = exp(-float(i * i + j * j) * 0.28);
          c += vec4(min(texture(tSrc, q).rgb, vec3(3.0)), uTop - 1.0 - texture(tDepth, q).r * 120.0) * k; w += k; }
        o = c / w; }` });
  blend.blending = THREE.CustomBlending; blend.blendSrc = THREE.ConstantAlphaFactor; blend.blendDst = THREE.OneMinusConstantAlphaFactor;
  const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(tri, blend), quadScene = new THREE.Scene(), quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false; quadScene.add(quad); quadScene.matrixWorldAutoUpdate = false;

  function lightFromGround(focus) {
    const g = ground, step = BOUNCE.grid;
    g.raw ??= mapOf(true); g.soft ??= mapOf(false);
    const cx = Math.round(focus.x / step) * step, cz = Math.round(focus.z / step) * step, moved = cx !== U.gGroundAt.value.x || cz !== U.gGroundAt.value.y;
    if (!moved && !g.fresh && frame % BOUNCE.every) { if (frame % 2 === 0) soften(0.16); return; }
    g.camera.position.set(cx, focus.y + 60, cz); g.camera.lookAt(cx, focus.y, cz); g.camera.updateMatrixWorld();
    const fog = G.scene.fog, dense = fog?.density, auto = G.scene.matrixWorldAutoUpdate, target = three.getRenderTarget();
    if (fog) fog.density = 0;
    G.scene.matrixWorldAutoUpdate = false; pause = true; U.gGround.value = black; U.gGroundAt.value.w = 0;
    three.setRenderTarget(g.raw); three.clear(); three.render(G.scene, g.camera);
    pause = false; G.scene.matrixWorldAutoUpdate = auto; if (fog) fog.density = dense;
    three.setRenderTarget(target);
    U.gGroundAt.value.set(cx, cz, 1 / BOUNCE.size, 1);
    g.top = focus.y + 60;
    soften(moved || g.fresh ? 1 : 0.16);
    g.fresh = false;
  }
  function soften(share) {
    const target = three.getRenderTarget();
    blend.uniforms.tSrc.value = ground.raw.texture; blend.uniforms.tDepth.value = ground.raw.depthTexture; blend.uniforms.uTop.value = ground.top;
    blend.blendAlpha = share;
    const auto = three.autoClear; three.autoClear = false;
    three.setRenderTarget(ground.soft); three.render(quadScene, quadCamera);
    three.setRenderTarget(target); three.autoClear = auto;
    U.gGround.value = ground.soft.texture; U.gGroundAt.value.w = 1;
  }

  const spot = new THREE.Vector3();
  function ahead(camera) { camera.getWorldDirection(spot).setY(0).normalize().multiplyScalar(7).add(camera.position); spot.y = G.level?.heightAt?.(spot.x, spot.z) ?? camera.position.y - 1.6; return spot; }
  const focusAt = new THREE.Vector3(), lastEye = new THREE.Vector3(1e9, 0, 0);
  return {
    uniforms: U, maps: MAPS, atlas,
    /** false when three.js changed the text this file builds on: then there is no ultra light. */
    ok: !!LOOP,
    get live() { return live; },
    get cascaded() { return cascaded && live; },
    get fire() { return fire.light; },
    /** Whether the drawing target takes the second output. */
    set extra(on) { extra = on; },
    /** Our light in the shaders, or everything as three.js and the game had it. */
    setLive(on) {
      if (on === live || (on && !LOOP)) return;
      live = on; all = true; ground.fresh = true;
      for (const m of known.keys()) m.needsUpdate = true;
      if (!on) {
        dropFire(); fire.pool.length = 0;
        if (G.sky.sun.shadow.map === atlas) G.sky.sun.shadow.map = null;
        atlas.dispose(); ground.raw?.dispose(); ground.soft?.dispose(); ground.raw = ground.soft = null; U.gGround.value = black; U.gGroundAt.value.w = 0;
        for (const r of skeletons.values()) r.tex.dispose();
        skeletons.clear();
        three.shadowMap.needsUpdate = true;
      }
    },
    /** Materials that must be linked before the first picture (behind the curtain); `hidden`: somebody who is not seen yet. */
    prepare(hidden = null) { if (!live) return; look(G.scene); if (hidden) { const { visible } = hidden; hidden.visible = true; look(hidden); hidden.visible = visible; } if (feature('fireShadow')) { aimFire(G.player?.pos ?? G.camera.position, 1); giveBack(); } },
    /** Everything has to be drawn anew (cut, teleport). */
    renew() { all = true; ground.fresh = true; },
    /** Right before the scene is drawn. `subject`: who stands in the middle of the picture. */
    before(camera, { subject = null, close = false, dt = 1 / 60 } = {}) {
      if (!live) return;
      frame++;
      look(G.scene);
      // a cutscene that shows nobody close: what matters is the ground in front of the camera, not where the party waits
      const film = !subject && G.cam?.mode === 'cinematic', p = film ? ahead(camera) : subject?.pos ?? G.player?.pos ?? camera.position;
      focusAt.set(p.x, p.y + (subject?.height ?? 1.8) * (close ? 0.72 : 0.5), p.z);
      if (camera.position.distanceToSquared(lastEye) > 16) all = true;
      lastEye.copy(camera.position);
      anew = all;
      G.scene.updateMatrixWorld();
      cascaded = feature('cascades') > 1 && G.sky.sun.castShadow;
      if (feature('fireShadow')) aimFire(focusAt, dt);
      if (G.halfling?.light) borrow(G.halfling.light, STYLE.land === 'mine' ? 1 : LANTERN_GAIN);
      if (cascaded) aimSun(camera, G.sky.sun, focusAt, close);
    },
    after() {
      if (!live) return;
      giveBack();
      if (feature('bounce') && !anew) lightFromGround(focusAt);       // for the next picture: only now all shadow maps exist. Not together
                                                                       // with all of them (cut): that picture has enough to do
      if (!cascaded) return;
      const { sun } = G.sky;
      sun.position.copy(kept.pos); sun.updateMatrixWorld();
    },
  };
}
