// Animated dark water for pools and marsh: one merged surface mesh cut to the wet parts of the heightfield, shaded
// with two scrolling normal layers, a fresnel sky tint, a sun glint and a soft shoreline from the per-vertex depth.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';

const VERT = /* glsl */`
attribute float aDepth;
varying float vDepth;
varying vec3 vWorld;
#include <common>
#include <fog_pars_vertex>
void main() {
  vDepth = aDepth;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorld = worldPos.xyz;
  vec4 mvPosition = viewMatrix * worldPos;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const FRAG = /* glsl */`
uniform sampler2D tNormal;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uScum;
uniform vec3 uSky;
uniform vec3 uLight;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec4 uParams;   // ripple strength, reflectivity, murkiness, flow speed
varying float vDepth;
varying vec3 vWorld;
#include <common>
#include <fog_pars_fragment>
void main() {
  float t = uTime * uParams.w;
  vec2 uv = vWorld.xz;
  vec4 s1 = texture2D(tNormal, uv * 0.21 + vec2(0.021, 0.034) * t);
  vec4 s2 = texture2D(tNormal, uv * 0.083 + vec2(-0.027, 0.012) * t);
  vec2 slope = ((s1.xy + s2.xy) - 1.0) * uParams.x;
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  vec3 v = normalize(cameraPosition - vWorld);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
  float deep = smoothstep(0.0, 1.5, vDepth);
  vec3 body = mix(uShallow, uDeep, deep) * uLight;
  float scum = smoothstep(0.52, 0.7, texture2D(tNormal, uv * 0.021 + vec2(0.003, -0.002) * t).a) * uParams.z;
  body = mix(body, uScum * uLight, scum * 0.75);
  float refl = fres * uParams.y * (1.0 - scum * 0.7);
  vec3 col = mix(body, uSky, refl);
  vec3 h = normalize(v + uSunDir);
  col += uSunColor * pow(max(dot(n, h), 0.0), 320.0) * (1.0 - scum);
  float shore = smoothstep(0.0, 0.28, vDepth);
  float alpha = shore * clamp(mix(0.42, 1.0, max(deep, uParams.z * 0.8)) + refl * 0.6 + scum * 0.3, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

/** Tileable normal map (xy = slope, a = height) from a sum of sine waves with integer wave numbers. */
function makeWaterNormals(seed) {
  const N = 128;
  const waves = [];
  let s = (seed >>> 0) || 1;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 9; i++) {
    const kx = Math.round((rnd() * 2 - 1) * (2 + i)), kz = Math.round((rnd() * 2 - 1) * (2 + i));
    if (!kx && !kz) continue;
    waves.push({ kx, kz, amp: 1 / (1 + Math.hypot(kx, kz)), ph: rnd() * Math.PI * 2 });
  }
  const height = (u, v) => {
    let h = 0;
    for (const w of waves) h += w.amp * Math.sin((u * w.kx + v * w.kz) * Math.PI * 2 + w.ph);
    return h;
  };
  const data = new Uint8Array(N * N * 4), e = 1 / N;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N;
      const hx = (height(u + e, v) - height(u - e, v)) * 5, hz = (height(u, v + e) - height(u, v - e)) * 5;
      const o = (j * N + i) * 4;
      data[o] = Math.max(0, Math.min(255, 127.5 + hx * 127.5));
      data[o + 1] = Math.max(0, Math.min(255, 127.5 + hz * 127.5));
      data[o + 2] = 255;
      data[o + 3] = Math.max(0, Math.min(255, 127.5 + height(u, v) * 70));
    }
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Build the water surface of a level from the wet parts of its heightfield.
 * @param {import('./terrain.js').Terrain} terrain
 * @param {{sunDir?:number[]}} [env] chapter env (optional sun direction hint)
 * @returns {{mesh:THREE.Mesh, triangles:number, update:(dt:number)=>void, dispose:()=>void}|null} null when the level is dry
 */
export function buildWater(terrain, env) {
  if (!terrain.hasWater) return null;
  const { nx, nz, cell, heights: H, waterY: WY, wetMask: WM } = terrain;
  const remap = new Int32Array(nx * nz).fill(-1);
  const pos = [], depth = [], index = [];
  const vert = (g) => {
    if (remap[g] < 0) {
      remap[g] = depth.length;
      pos.push((g % nx) * cell, WY[g], ((g / nx) | 0) * cell);
      depth.push(WY[g] - H[g]);
    }
    return remap[g];
  };
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const g = j * nx + i;
      if (!(WM[g] && WM[g + 1] && WM[g + nx] && WM[g + nx + 1])) continue;
      const y = WY[g];
      if (WY[g + 1] !== y || WY[g + nx] !== y || WY[g + nx + 1] !== y) continue;      // seam between two pools
      if (Math.min(H[g], H[g + 1], H[g + nx], H[g + nx + 1]) > y - 0.01) continue;      // dry cell
      const a = vert(g), b = vert(g + nx), c = vert(g + nx + 1), d = vert(g + 1);
      index.push(a, b, c, a, c, d);
    }
  }
  if (!index.length) return null;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  geo.setIndex(depth.length > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();

  const marsh = !!terrain.style.marsh;
  const frozen = !!terrain.style.snow;
  const normals = makeWaterNormals(terrain.seed + 97);
  const sun = new THREE.Vector3(0.4, 0.5, 0.3);
  if (Array.isArray(env?.sunDir) && env.sunDir.every(Number.isFinite)) sun.fromArray(env.sunDir);
  if (sun.lengthSq() < 1e-6) sun.set(0.4, 0.5, 0.3);
  sun.normalize();
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    tNormal: { value: null },
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color(marsh ? 0x10140b : frozen ? 0x0c1a24 : 0x081418) },
    uShallow: { value: new THREE.Color(marsh ? 0x2a2c17 : frozen ? 0x2c4a58 : 0x1d3334) },
    uScum: { value: new THREE.Color(0x36421c) },
    uSky: { value: new THREE.Color(0x5a6a78) },
    uLight: { value: new THREE.Color(1, 1, 1) },
    uSunDir: { value: sun },
    uSunColor: { value: new THREE.Color(0, 0, 0) },
    uParams: { value: marsh ? new THREE.Vector4(0.07, 0.5, 1, 0.45) : new THREE.Vector4(0.13, 0.85, 0, 1) },
  }]);
  uniforms.tNormal.value = normals;
  const material = new THREE.ShaderMaterial({
    name: 'water', uniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, fog: true,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'water';
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 1;

  const lightAcc = new THREE.Color(), tmp = new THREE.Color(), sunPos = new THREE.Vector3(), sunTarget = new THREE.Vector3();
  let scanTimer = 0;
  /** Pick up sky colour, ambient level and the sun from the live scene so the water follows env changes. */
  const scanScene = () => {
    let root = mesh.parent;
    while (root?.parent) root = root.parent;
    const scene = G.scene ?? root;
    if (!scene) return;
    if (scene.fog?.color) uniforms.uSky.value.copy(scene.fog.color).lerp(tmp.setRGB(1, 1, 1), 0.08);
    lightAcc.setRGB(0, 0, 0);
    let sunLight = null, lights = 0;
    const visit = (o) => {
      if (!o.isLight || !o.visible) return;
      lights++;
      if (o.isDirectionalLight) { if (!sunLight || o.intensity > sunLight.intensity) sunLight = o; }
      else if (o.isHemisphereLight) { lightAcc.add(tmp.copy(o.color).multiplyScalar(o.intensity * 0.35)); lightAcc.add(tmp.copy(o.groundColor).multiplyScalar(o.intensity * 0.1)); }
      else if (o.isAmbientLight) lightAcc.add(tmp.copy(o.color).multiplyScalar(o.intensity * 0.35));
    };
    for (const child of scene.children) {
      visit(child);
      if (!child.isLight && child.children.length && child.children.length < 16) child.children.forEach(visit);
    }
    if (sunLight) {
      sunPos.setFromMatrixPosition(sunLight.matrixWorld);
      sunTarget.setFromMatrixPosition(sunLight.target.matrixWorld);
      if (sunPos.sub(sunTarget).lengthSq() > 1e-6) uniforms.uSunDir.value.copy(sunPos.normalize());
      const up = Math.max(0, uniforms.uSunDir.value.y);
      lightAcc.add(tmp.copy(sunLight.color).multiplyScalar(sunLight.intensity * 0.3 * up));
      uniforms.uSunColor.value.copy(sunLight.color).multiplyScalar(Math.min(2.5, sunLight.intensity) * (marsh ? 0.2 : 0.5));
    } else {
      uniforms.uSunColor.value.setRGB(0, 0, 0);
    }
    if (lights) uniforms.uLight.value.copy(lightAcc); else uniforms.uLight.value.setRGB(1, 1, 1);
  };

  return {
    mesh,
    triangles: index.length / 3,
    /** Advance the ripple animation; re-reads scene lighting twice a second. */
    update(dt) {
      uniforms.uTime.value = (uniforms.uTime.value + dt) % 3600;
      scanTimer -= dt;
      if (scanTimer <= 0) { scanTimer = 0.5; scanScene(); }
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      material.dispose();
      normals.dispose();
    },
  };
}
