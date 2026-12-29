// Pools that lie on uneven ground (slag in effectsMine.js, spores in effectsMarsh.js): every pool is a small cloth of points laid over the
// ground once, all of one kind are one draw. createPools({ max, fragment, uniforms, groundAt, name }) → { mesh, add(x, z, r, life, heat), list, update(dt), clear() }
// The fragment code gets vQ (-1 … 1 across the pool), vK = (share of its life, seed, heat, radius in metres) and vDist.
import * as THREE from '../../src/three.js';

const N = 11, V = N * N;
export function createPools({ max, fragment, uniforms, groundAt, name, order = 6 }) {
  const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(max * V * 3), 3).setUsage(THREE.DynamicDrawUsage), uv = new Float32Array(max * V * 3), index = [], K = Array.from({ length: max }, () => new THREE.Vector4());
  for (let s = 0; s < max; s++) for (let j = 0, i = s * V; j < N; j++) for (let k = 0; k < N; k++, i++) { uv[i * 3] = k / (N - 1) * 2 - 1; uv[i * 3 + 1] = j / (N - 1) * 2 - 1; uv[i * 3 + 2] = s; if (j < N - 1 && k < N - 1) index.push(i, i + N, i + 1, i + 1, i + N, i + N + 1); }
  g.setAttribute('position', pos); g.setAttribute('aQ', new THREE.BufferAttribute(uv, 3)); g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: { ...uniforms, uK: { value: K } }, fragmentShader: fragment, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 aQ; uniform vec4 uK[${max}]; varying vec2 vQ; varying vec4 vK; varying float vDist;
void main() { vK = uK[int(aQ.z + 0.5)]; vQ = aQ.xy; vec4 mv = viewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = vK.w > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); }` }));
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = order; mesh.name = `real:fx:${name}`; mesh.visible = false;
  const list = [];
  return {
    mesh, list,
    add(x, z, r, life = 6, heat = 1) {
      if (list.length >= max) K[list.shift().slot].w = 0; const used = new Set(list.map((p) => p.slot)); let slot = 0; while (used.has(slot)) slot++;
      const y0 = groundAt(x, z, 0), lift = 0.022 + 0.0011 * slot, a = pos.array; let o = slot * V * 3; const w = Math.max(r * 0.5, 0.3);
      for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) { const px = x + (k / (N - 1) * 2 - 1) * r, pz = z + (j / (N - 1) * 2 - 1) * r, y = groundAt(px, pz, y0); a[o++] = px; a[o++] = Math.min(Math.max(y, y0 - w), y0 + w) + lift; a[o++] = pz; }
      pos.addUpdateRange(slot * V * 3, V * 3); pos.needsUpdate = true;
      const p = { x, z, r, life, heat, t: 0, seed: Math.random(), slot }; list.push(p); K[slot].set(0, p.seed, heat, r); return p;
    },
    update(dt) { for (let i = list.length - 1; i >= 0; i--) { const p = list[i]; p.t += dt; if (p.t >= p.life) { K[p.slot].w = 0; list.splice(i, 1); } else K[p.slot].set(p.t / p.life, p.seed, p.heat, p.r); } mesh.visible = list.length > 0; },
    clear() { list.length = 0; for (const k of K) k.w = 0; mesh.visible = false; },
  };
}

/** The rings a boss sends out (hazards.rings of the game): a low wall of licks or of water that runs over the ground and tears it open. One draw. */
const SEG = 72, ROWS = 4, RV = (SEG + 1) * (ROWS + 1);
export function createWaves({ max = 4, uniforms, groundAt, name, water = 0, high = 0.7 }) {
  const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(max * RV * 3), 3).setUsage(THREE.DynamicDrawUsage), at = new THREE.BufferAttribute(new Float32Array(max * RV * 4), 4).setUsage(THREE.DynamicDrawUsage), index = [];
  for (let s = 0; s < max; s++) for (let r = 0; r < ROWS; r++) for (let i = 0; i < SEG; i++) { const a = s * RV + r * (SEG + 1) + i, b = a + SEG + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  g.setAttribute('position', pos); g.setAttribute('aAt', at); g.setIndex(index); g.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: { ...uniforms, uWater: { value: water } }, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute vec4 aAt; varying vec4 vAt; varying float vDist;\nvoid main() { vAt = aAt; vec4 mv = viewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */`
layout(location = 1) out highp vec4 fxExtra;                 // second output of post.js, see effects.js
#define FX_MAIN main
uniform sampler2D tNoise; uniform float uTime, uFogDensity, uWater; varying vec4 vAt; varying float vDist;      // metres along, across (0 inner edge … 1 front, then 1 … 2 up the wall), strength, seed
void FX_MAIN() {
  float s = vAt.x, k = vAt.y, up = max(k - 1.0, 0.0), n = texture2D(tNoise, vec2(s * 0.21 + vAt.w, k * 0.5 - uTime * 0.7)).r, m = texture2D(tNoise, vec2(s * 0.83 - vAt.w, k * 0.9 - uTime * 1.3)).g, big = texture2D(tNoise, vec2(s * 0.07, vAt.w)).r;
  float f = exp(-uFogDensity * uFogDensity * vDist * vDist) * vAt.z; vec3 c; float a;
  if (k > 1.0) {                                             // the wall
    float lick = smoothstep(0.34, 0.60, n * 0.6 + m * 0.45 + 0.16 * (big - 0.5) + 0.14 - up * 0.62), foot = exp(-up * 6.0);
    if (uWater > 0.5) { a = lick * 0.62; c = mix(vec3(0.10, 0.13, 0.07), vec3(0.50, 0.58, 0.44), smoothstep(0.45, 0.85, m + 0.3 * up)) * a + vec3(0.20, 0.26, 0.16) * foot * 0.3; }
    else { a = 0.0; c = mix(vec3(1.9, 0.42, 0.06), vec3(3.2, 1.75, 0.55), lick * (1.0 - up)) * lick * lick * 1.25 + vec3(1.0, 0.28, 0.05) * foot * 0.35; }
  } else {                                                   // what it leaves behind it on the floor
    float tail = pow(k, 2.2), torn = smoothstep(0.10, 0.02, abs(n - 0.5) - 0.05 * tail), front = smoothstep(0.80, 1.0, k + 0.18 * (m - 0.5));
    if (uWater > 0.5) { a = tail * 0.55; c = vec3(0.045, 0.055, 0.03) * a + vec3(0.46, 0.54, 0.40) * (front * 0.7 + torn * tail * 0.25) * smoothstep(0.3, 0.6, m); }
    else { a = tail * 0.62; c = vec3(2.0, 0.36, 0.04) * torn * tail * 0.9 + vec3(2.6, 1.0, 0.2) * front * (0.35 + 0.8 * m); }
  }
  if (a + c.r < 0.004) discard; gl_FragColor = vec4(c * f, a * f); fxExtra = vec4(0.0, 0.0, 0.0, a * f);
}` }));
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 7; mesh.name = `real:fx:${name}`; mesh.visible = false;
  return {
    mesh,
    /** Draws the rings that are under way; call it with every picture. */
    draw(rings) {
      let n = 0;
      for (const h of rings) {
        if (!h.active || h.r < 0.3 || n >= max) continue; const base = n * RV, w = Math.min(h.width ?? 1.4, h.r) * 1.35, k = h.r / h.r1, show = Math.min(1, (1 - k) * 4) * Math.min(1, h.r), y0 = groundAt(h.x, h.z, h.y ?? 0), seed = (h.wave ??= Math.random() * 9), tall = high * (0.6 + 0.4 * show);
        for (let i = 0; i <= SEG; i++) {
          const q = i / SEG * Math.PI * 2, sx = Math.sin(q), sz = Math.cos(q), along = q * 3.2 * Math.max(2, Math.round(h.r1 / 3.2)) * 0.5; let front = 0;
          for (let r = 0; r <= ROWS; r++) {
            const across = r < 3 ? r / 2 : 2 - (4 - r) * 0.5, rad = r < 3 ? h.r - w * (1 - across) : h.r + (across - 1) * 0.10, x = h.x + sx * rad, z = h.z + sz * rad, v = base + r * (SEG + 1) + i;
            const y = r < 3 ? Math.min(Math.max(groundAt(x, z, y0), y0 - 1.5), y0 + 1.5) + 0.05 : front + tall * (across - 1); if (r === 2) front = y;
            pos.setXYZ(v, x, y, z); at.setXYZW(v, along, across, show, seed);
          }
        }
        n++;
      }
      mesh.visible = n > 0; if (n) { g.setDrawRange(0, n * SEG * ROWS * 6); pos.needsUpdate = at.needsUpdate = true; }
    },
    clear() { mesh.visible = false; },
  };
}
