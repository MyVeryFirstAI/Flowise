// The last touch of the realistic look: the effects of effects.js and the camera's own settings (sharpness, grain, bloom).
// Until their pictures have arrived (or if one is missing) simpler ones stand in: a dark patch under each foot, the game's fire
// torn into tongues, its sparks made calm. setActive(false) hands everything back to the game untouched.
//   createFinish({ post })   post: what installPost returned; with its distances clouds end softly at things (optional)
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { createEffects, loadPictures } from './effects.js';

if (new URLSearchParams(location.search).get('look') !== 'old') loadPictures().catch(() => {});      // together with the rest of the look

const MAX = 48, RANGE = 34, LIFT = 0.02, NONE = 0;
/** Settings of the post chain; the game's own are kept and restored. */
const POST = { sharpen: 0.2, grain: 0.013, bloomThreshold: 1.05, bloomKnee: 0.5 };

const PATCH_VERT = /* glsl */`
attribute vec2 aShade;
varying vec2 vAt; varying vec2 vShade;
void main() { vAt = position.xy; vShade = aShade; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
const PATCH_FRAG = /* glsl */`
varying vec2 vAt; varying vec2 vShade;
void main() {
  float r = dot(vAt, vAt);
  if (r > 1.0) discard;
  gl_FragColor = vec4(0.012, 0.010, 0.008, pow(1.0 - r, vShade.y) * vShade.x);
}`;

/** One dark patch under every foot and a wide faint one under every body; one draw call. */
function createFootShadows() {
  const geometry = new THREE.PlaneGeometry(2, 2), shade = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aShade', shade);
  const material = new THREE.ShaderMaterial({ vertexShader: PATCH_VERT, fragmentShader: PATCH_FRAG, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(geometry, material, MAX);
  mesh.name = 'real:contact'; mesh.frustumCulled = false; mesh.renderOrder = -5; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.Matrix4(), at = new THREE.Vector3(), n = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), dir = new THREE.Vector3();
  const FACE = new THREE.Vector3(0, 0, 1);
  let count = 0;
  /** An ellipse on the ground, long side along (dx, dz). */
  function put(x, z, foot, long, wide, dark, soft, dx, dz) {
    const level = G.level;
    if (count >= MAX || dark < 0.02) return;
    const y = level.coverAt ? level.coverAt(x, z) : level.heightAt(x, z), up = Math.max(0, foot - y);
    if (up > 1.6) return;
    const k = dark / (1 + up * up * 60);
    level.normalAt(x, z, n);
    q.setFromUnitVectors(FACE, n);
    dir.set(dx, 0, dz).applyQuaternion(turn.copy(q).invert());
    q.multiply(turn.setFromAxisAngle(FACE, Math.atan2(dir.y, dir.x)));
    m.compose(at.set(x, y, z).addScaledVector(n, LIFT), q, s.set(long + up * 0.25, wide + up * 0.25, 1));
    mesh.setMatrixAt(count, m);
    shade.array[count * 2] = k; shade.array[count * 2 + 1] = soft; count++;
  }
  return {
    mesh,
    update(camera) {
      count = 0;
      for (const a of G.actors ?? []) {
        const g = a.group, real = a.visual?.real;
        if (!g?.visible || g.userData.away) continue;
        const d = Math.hypot(g.position.x - camera.position.x, g.position.z - camera.position.z), near = Math.min(1, (RANGE - d) / 8);
        if (near <= 0) continue;
        const size = a.height ?? 1.7, fade = (a.visual?.rig?.material?.userData.uniforms?.uFade?.value ?? 1) * near;
        const hip = real?.bones.hips, e = hip?.matrixWorld.elements;
        put(e ? e[12] : g.position.x, e ? e[14] : g.position.z, g.position.y, size * 0.34, size * 0.30, 0.50 * fade, 1.4, 1, 0);
        if (!real || d > 18) continue;
        for (const side of ['footL', 'footR']) {
          const f = real.bones[side].matrixWorld.elements, sole = real.tpl.rest[15].y * g.scale.y, L = real.tpl.toe - real.tpl.heel, mid = (real.tpl.toe + real.tpl.heel) / 2;
          put(f[12] + f[8] * mid, f[14] + f[10] * mid, f[13] - sole, L * 0.72, L * 0.40, 0.88 * fade, 1.15, f[8], f[10]);
        }
      }
      mesh.count = count; mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true; shade.needsUpdate = true;
    },
  };
}

/** Same sprites, same clock as the game's fire, but the flame is torn into tongues and only its heart is bright. */
const FLAME = /* glsl */`
      vec2 u = vUv;
      float t = uTime;
      float lean = (texture2D(uNoise, vec2(seed + t * 0.05, u.y * 0.22 - t * 0.42)).r - 0.5) * 0.85 * u.y;
      float x = (u.x - 0.5) * 2.0 * 1.18 + lean;
      float a = texture2D(uNoise, vec2(x * 0.34 + seed, u.y * 0.34 - t * 0.62)).r;
      float b = texture2D(uNoise, vec2(x * 0.85 - seed * 2.0 + a * 0.18, u.y * 0.62 - t * 1.05)).g;
      float c = texture2D(uNoise, vec2(x * 2.1 + seed * 5.0, u.y * 1.3 - t * 1.75 + a * 0.2)).r;
      float n = a * 0.46 + b * 0.36 + c * 0.18;
      float w = mix(0.62, 0.10, pow(u.y, 0.8)) * smoothstep(-0.10, 0.16, u.y);
      float core = 1.0 - abs(x) / w;
      float heat = core * (0.95 - u.y * 0.35) + (n - 0.5) * (0.9 + 2.6 * u.y) - u.y * u.y * 0.75;
      heat *= smoothstep(1.0, 0.72, u.y) * smoothstep(1.0, 0.70, abs(u.x - 0.5) * 2.0) * smoothstep(0.0, 0.10, u.y);
      heat = clamp(heat, 0.0, 1.0);
      col = mix(vec3(0.55, 0.055, 0.004), vec3(1.0, 0.25, 0.028), smoothstep(0.05, 0.38, heat));
      col = mix(col, vec3(1.0, 0.56, 0.17), smoothstep(0.34, 0.86, heat));
      col *= smoothstep(0.02, 0.22, heat) * (0.75 + 1.65 * heat);
`;
function flameMaterial(old) {
  const from = old.fragmentShader.indexOf('// flame:'), to = old.fragmentShader.indexOf('} else if (kind < 1.5)');
  if (from < 0 || to < 0) return null;
  const m = old.clone();
  m.uniforms = old.uniforms;                               // the game's clock drives both
  m.fragmentShader = old.fragmentShader.slice(0, from) + FLAME + old.fragmentShader.slice(to)
    .replace('float a = pow(max(0.0, 1.0 - r), 2.4);', 'float a = pow(max(0.0, 1.0 - r), 2.4) * 0.5 * smoothstep(1.2, 9.0, vDepth);');       // no veil in front of the camera
  m.vertexShader = old.vertexShader.replace('vec3 wp = iPos + right * (q.x * iParam.x) + up * (q.y * iParam.y * flick);',
    'vec2 rSize = kind < 0.5 ? vec2(0.92, 0.70) : vec2(1.0); vec3 wp = iPos + right * (q.x * iParam.x * rSize.x) + up * (q.y * iParam.y * flick * rSize.y);');
  return m;
}

/** Sparks, bursts and sword trails were bright enough for flat colours; over scanned surfaces they would burn out the picture. */
function calmEffect(old) {
  let f = old.fragmentShader, v = old.vertexShader;
  if (f.includes('uAtlas')) {
    f = f.replace('gl_FragColor = vec4(col * a, a * (1.0 - vMisc.x));', `if (vMisc.x > 0.5) { float hot = max(col.r, max(col.g, col.b)); col *= 0.085 / (1.0 + 0.30 * hot); col.gb *= vec2(0.86, 0.66); }
  else a *= 0.75;
  gl_FragColor = vec4(col * a, a * (1.0 - vMisc.x));`);
    v = v.replace('vec2 corner = position.xy;', 'vec2 corner = position.xy * (iMisc.y > 0.5 ? mix(0.6, 0.2, smoothstep(0.12, 0.8, iPos.w)) : 1.0);')
      .replace('(iPos.w + sl)', '(iPos.w + sl * (iMisc.y > 0.5 ? 0.34 : 1.0))');
  } else if (f.includes('vAlpha * vAlpha')) f = f.replace('0.08 + 0.62 * vSide * vSide', '0.012 + 0.20 * vSide * vSide * vSide');
  if (f === old.fragmentShader) return null;
  const m = old.clone();
  m.uniforms = old.uniforms; m.fragmentShader = f; m.vertexShader = v;
  return m;
}

/** The effects of the first stage, drawn by the game's own systems with other shaders. */
function createSimple(feet) {
  const calm = new Map(), swapped = [];
  let sprites = null, fire = null, oldFire = null, on = false;
  return {
    set(want) {
      if (want === on) return;
      on = want;
      if (on) {
        G.scene.add(feet.mesh);
        sprites = G.level?.root.getObjectByName('sprites') ?? null;
        if (sprites) { oldFire = sprites.material; fire ??= flameMaterial(oldFire); if (fire) sprites.material = fire; }
        G.fx?.root?.traverse((o) => {
          if (!o.material?.isShaderMaterial) return;
          if (!calm.has(o.material)) calm.set(o.material, calmEffect(o.material));
          const m = calm.get(o.material);
          if (m) { swapped.push([o, o.material]); o.material = m; }
        });
      } else {
        for (const [o, m] of swapped) o.material = m;
        swapped.length = 0;
        feet.mesh.removeFromParent();
        if (sprites && oldFire) sprites.material = oldFire;
      }
    },
  };
}

export function createFinish({ post = null } = {}) {
  const feet = createFootShadows(), simple = createSimple(feet), kept = [];
  let active = false, params = null, effects = null, blobs = null;
  const off = (o) => { if (o && o.layers.mask !== NONE) { kept.push([o, o.layers.mask]); o.layers.mask = NONE; } };
  try { effects = createEffects(); } catch (err) { console.warn(`[pilot] effects: ${err?.message ?? err}`); }
  function choose() {
    const full = !!effects?.loaded;                         // its pictures are here
    simple.set(active && !full);
    effects?.setActive(active && full);
  }
  effects?.ready.then(() => { if (active) choose(); });
  return {
    feet: feet.mesh, effects, post,
    /** Resolves when the effects are complete; for tools and for a curtain that waits. */
    get ready() { return effects ? effects.ready.then(async (is) => { if (is !== false) await effects.chapter(); return is; }) : Promise.resolve(false); },
    setActive(on) {
      if (on === active) return;
      active = on;
      const p = G.renderer.postfx.params;
      if (on) { params = Object.fromEntries(Object.keys(POST).map((k) => [k, p[k]])); Object.assign(p, POST); }
      else {
        Object.assign(p, params);
        for (const [o, mask] of kept) o.layers.mask = mask;
        kept.length = 0;
      }
      choose();
    },
    /** After every change of tier: a phone screen shows more of the scanned surfaces with a little sharpening. */
    tier() { if (active) G.renderer.postfx.setOptions({ ...G.renderer.tier, sharpen: true }); effects?.setTier(); },
    update(camera) {
      if (!active) return;
      blobs ??= G.scene.getObjectByName('contactShadows');
      off(blobs);
      if (effects?.active) { effects.post = this.post; effects.update(camera); } else feet.update(camera);
    },
  };
}
