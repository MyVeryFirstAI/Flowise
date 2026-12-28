// The brook of the chapter: pools and shallow runs with a moving surface. The bed below it (darker with depth, swimming, with a
// net of light) belongs to the ground shader, so every tier sees water; this surface adds mirror, ripples, foam and glints.
//   const w = createWater({ land, level, stones, step });  w.mesh · w.setFine(bool) · w.dispose()      null when the level has no water
import * as THREE from '../../src/three.js';
import { MIRROR, pick, SKY_LOOK, STYLE, U } from './worldMaterials.js';
import { noise, smooth } from './worldScatter.js';

const VERT = /* glsl */`
attribute vec4 aFlow; varying vec3 vW; varying vec4 vFlow; varying float vDist;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { vW = position; vFlow = aFlow; vec4 v = viewMatrix * vec4(position, 1.0); vDist = -v.z; gl_Position = projectionMatrix * v; }`;
const FRAG = (fine) => /* glsl */`
precision highp sampler2DArray;
${STYLE.wood ? '#define REAL_WOOD' : ''}
${fine ? '#define REAL_RELIEF\nuniform sampler2D tLast; uniform highp sampler2D tLastZ; uniform highp mat4 uLastVP; uniform vec4 uLast;' : ''}
uniform sampler2DArray tSkies; uniform vec4 uSkyMix; uniform float uSkyTurn; uniform sampler2D tMask; uniform vec3 uEye; uniform float uTime; uniform vec3 uFog; uniform float uDensity; uniform vec3 uSunDir; uniform vec3 uSunNear; uniform vec4 uFires[4]; uniform vec3 uWarm; uniform float uFlick;
varying vec3 vW; varying vec4 vFlow; varying float vDist;                    // vFlow: direction · speed (xz), depth, foam
${SKY_LOOK}${MIRROR}
vec2 ripple(vec2 p, float t) { return texture2D(tMask, p * 0.62 - vFlow.xy * t * 0.30).rg - 0.5 + 0.5 * (texture2D(tMask, p.yx * 1.31 + 0.3 - vFlow.yx * t * 0.62).gr - 0.5); }
void main() {
  float depth = vFlow.z; if (depth < 0.004) discard;
  float f0 = fract(uTime * 0.42), f1 = fract(uTime * 0.42 + 0.5), k = abs(f0 * 2.0 - 1.0), speed = length(vFlow.xy);
  vec2 rip = mix(ripple(vW.xz, f0), ripple(vW.xz + 3.7, f1), k) + (texture2D(tMask, vW.xz * 0.23 + uTime * vec2(0.013, 0.009)).rg - 0.5) * 0.45;
#ifdef REAL_WOOD
  rip *= 0.11;                                                   // black and still: only a breath runs over it
#endif
  float calm = 1.0 / (1.0 + vDist * 0.045);
  vec3 n = normalize(vec3(rip.x * (0.10 + 0.34 * speed) * calm, 1.0, rip.y * (0.10 + 0.34 * speed) * calm)), v = normalize(vW - uEye);
  vec3 rd = reflect(v, n); rd.y = max(rd.y, 0.015);
  float fr = 0.025 + 0.93 * pow(1.0 - clamp(dot(-v, n), 0.0, 1.0), 4.4);
  vec3 dusk = vec3(0.010, 0.013, 0.011) + uFog * (0.16 + 0.34 * smoothstep(8.0, 50.0, vDist)), m = mirrorAt(vW + vec3(0.0, 0.03, 0.0), rd, dusk, uFog);
  for (int i = 0; i < 4; i++) { vec3 tf = uFires[i].xyz - vW; float al = dot(tf, rd); if (al > 0.0 && uFires[i].w > 0.0) { vec3 off = tf - rd * al; off.y *= 0.42; m += uWarm * uFires[i].w * uFlick * exp(-dot(off, off) * 5.0); } }
  float az = atan(rd.x, rd.z), wood = 0.16 + 0.17 * texture2D(tMask, vec2(az * 0.42 + vW.x * 0.002, 0.37)).a;       // trees and clouds hide the sun here as in the mirror
#ifdef REAL_WOOD
  { vec2 h = vec2(0.67, -0.742); float across = dot(normalize(rd.xz), vec2(-h.y, h.x)), ahead = dot(normalize(rd.xz), h), up = asin(clamp(rd.y, 0.0, 1.0)) - 0.30;          // the mirrored moon: it hangs lower than the real one, where a walker looks at the water
    float r = length(vec2(across / 0.034, up / 0.040)), seas = texture2D(tMask, vec2(across, up) * 2.0 + 0.23).a;
    if (ahead > 0.0) m += uSunNear * uSkyMix.z * (smoothstep(1.12, 0.88, r) * (1.5 - 0.9 * smoothstep(0.42, 0.66, seas)) + 0.10 * exp(-r * 0.55)); }
#else
  m += uSunNear * pow(max(dot(rd, uSunDir), 0.0), 1400.0) * 0.30 * smoothstep(wood, wood + 0.10, rd.y) * (1.0 - uSkyMix.x);
#endif
  m *= 1.0 / (1.0 + max(dot(m, vec3(0.3, 0.55, 0.15)) - 0.30, 0.0) * 2.2);
  float edge = smoothstep(0.0, 0.045, depth), line = smoothstep(0.075, 0.015, depth);
  float w0 = mix(texture2D(tMask, vW.xz * 0.9 - vFlow.xy * f0 * 0.9).g, texture2D(tMask, vW.xz * 0.9 + 0.41 - vFlow.xy * f1 * 0.9).g, k), w1 = mix(texture2D(tMask, vW.zx * 2.7 - vFlow.yx * f0 * 2.0).r, texture2D(tMask, vW.zx * 2.7 + 0.13 - vFlow.yx * f1 * 2.0).r, k);
  float foam = smoothstep(0.66, 0.94, w0 * 0.55 + w1 * 0.42 + vFlow.w * 0.34) * smoothstep(0.02, 0.35, vFlow.w) * (0.35 + 0.65 * vFlow.w) + line * smoothstep(0.55, 0.8, w1) * 0.35 * min(speed * 2.0, 1.0);
  vec3 white = (uFog * 1.25 + uSunNear * 0.10) * 0.85;
  float a = clamp(fr * edge, 0.0, 0.90);
  vec3 c = mix(m, white, clamp(foam, 0.0, 1.0));
  a = mix(a, 0.80 * edge, clamp(foam, 0.0, 1.0));
  float fog = 1.0 - exp(-uDensity * uDensity * vDist * vDist);
  gl_FragColor = vec4(mix(c, uFog, fog), a);
}`;

export function createWater({ land, level, stones = [], step = 0.5 }) {
  const { pools, streams } = land, T = level.terrain;
  if (!pools.length) return null;
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const p of pools) { x0 = Math.min(x0, p.x - p.r - 9); x1 = Math.max(x1, p.x + p.r + 9); z0 = Math.min(z0, p.z - p.r - 9); z1 = Math.max(z1, p.z + p.r + 9); }
  for (const s of streams) for (const [x, z] of s.line) { x0 = Math.min(x0, x - 3); x1 = Math.max(x1, x + 3); z0 = Math.min(z0, z - 3); z1 = Math.max(z1, z + 3); }
  const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1, level0 = pools[0].y, id = new Int32Array(nx * nz).fill(-1), wet = new Float32Array(nx * nz), pos = [], flow = [], index = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) wet[j * nx + i] = land.waterAt(x0 + i * step, z0 + j * step);
  const vertex = (i, j) => {
    const k = j * nx + i;
    if (id[k] >= 0) return id[k];
    const x = x0 + i * step, z = z0 + j * step, h = land.bed(x, z);
    // on a run the surface lies on the ground; dry corners of its cells dive under it
    let y = wet[k] > -90 ? wet[k] : level0, dx = -1, dz = 0.12, speed = 0.22, near = 1e9, foam = 0;
    for (const s of streams) for (let q = 1; q < s.line.length; q++) {
      const [ax, az] = s.line[q - 1], ex = s.line[q][0] - ax, ez = s.line[q][1] - az, l = Math.hypot(ex, ez), t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (l * l))), d = Math.hypot(x - ax - ex * t, z - az - ez * t);
      if (d < near) { near = d; const f = smooth(s.w + 1.6, s.w * 0.4, d); if (f > 0) { dx = -1 + (ex / l + 1) * f; dz = 0.12 + (ez / l - 0.12) * f; speed = 0.22 + 0.85 * f; foam = f * smooth(0.55, 0.12, Math.max(0, y - h)) * (0.10 + 0.75 * smooth(0.06, 0.40, Math.abs(T.heightAt(x + ex / l, z + ez / l) - h))); if (wet[k] < -90 && d < s.w + 1.5 && h > level0) y = h - 0.05; } }
    }
    for (const s of stones) { const d = Math.hypot(x - s.x, z - s.z); if (d < s.s + 0.7) foam = Math.max(foam, (0.12 + 0.75 * Math.min(1, speed)) * smooth(s.s + 0.7, s.s * 0.6, d)); }
    speed *= 0.8 + 0.4 * noise(x / 3, z / 3, 95);
    const l = Math.hypot(dx, dz) || 1;
    pos.push(x, y, z); flow.push(dx / l * speed, dz / l * speed, Math.max(0, y - h), foam);
    return (id[k] = pos.length / 3 - 1);
  };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i;
    if (Math.max(wet[k], wet[k + 1], wet[k + nx], wet[k + nx + 1]) < -90) continue;
    const a = vertex(i, j), b = vertex(i + 1, j), c = vertex(i, j + 1), d = vertex(i + 1, j + 1);
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4)); g.setIndex(index); g.computeBoundingSphere();
  const tone = { uFog: { value: new THREE.Color() }, uDensity: { value: 0.008 } };
  const make = (fine) => new THREE.ShaderMaterial({ name: `real:water${fine ? 'Fine' : ''}`, transparent: true, depthWrite: false, toneMapped: false, vertexShader: VERT.replace(/#include <logdepth.*\n/, ''), fragmentShader: FRAG(fine),
    uniforms: { ...pick('tSkies', 'uSkyMix', 'uSkyDeep', 'uSkyTurn', 'tMask', 'uEye', 'uTime', 'uSunDir', 'uSunNear', 'uFires', 'uWarm', 'uFlick', ...(fine ? ['tLast', 'tLastZ', 'uLastVP', 'uLast'] : [])), ...tone } });
  const plain = make(false), fine = make(true), mesh = new THREE.Mesh(g, plain);
  mesh.name = 'real:water'; mesh.matrixAutoUpdate = false; mesh.renderOrder = 900;
  const s = g.boundingSphere; U.uWater.value.set(level0, s.center.x, s.center.z, s.radius);
  return {
    mesh, tris: index.length / 3,
    update(fog) { if (fog) { tone.uFog.value.copy(fog.color); tone.uDensity.value = fog.density ?? 0.008; } },
    setFine(on) { mesh.material = on ? fine : plain; },
    dispose() { g.dispose(); plain.dispose(); fine.dispose(); U.uWater.value.set(-99, 0, 0, 0); },
  };
}
