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
