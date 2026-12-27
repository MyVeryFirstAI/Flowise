// Small signs of life in the realistic world: smoke from the chimneys and a flock of crows over the wood. One draw call each.
import * as THREE from '../../src/three.js';
import { makeRandom } from './worldScatter.js';
import { U } from './worldMaterials.js';

const SMOKE_VERT = /* glsl */`
attribute vec4 aFrom; attribute vec2 aRun;
uniform float uTime; uniform vec3 uEye; varying vec2 vQ; varying float vA; varying float vS; varying float vSun; varying float vDist; uniform vec3 uSunDir;
void main() {
  float t = fract(uTime / 15.0 + aRun.x), s = mix(0.42, 2.7, pow(t, 0.75)) * aFrom.w;
  vec3 c = aFrom.xyz + vec3(0.86, 0.0, -0.51) * (t * t * 7.5 + t * 1.2) + vec3(0.0, 6.2 * pow(t, 0.72), 0.0);
  c.xz += vec2(sin(uTime * 0.35 + aRun.y * 6.0 + t * 5.0), cos(uTime * 0.31 + aRun.y * 5.0 + t * 4.0)) * 0.45 * t;
  vec3 to = normalize(uEye - c), rt = normalize(vec3(to.z, 0.0, -to.x)), up = cross(to, rt);
  float a = aRun.y * 6.28 + t * 1.6; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
  vec3 w = c + (rt * position.x + up * position.y) * s;
  vQ = q; vS = aRun.y; vA = smoothstep(0.0, 0.16, t) * 0.8 * pow(1.0 - t, 1.6);
  vSun = pow(max(dot(-to, uSunDir), 0.0), 4.0); vDist = distance(c, uEye);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const SMOKE_FRAG = /* glsl */`
uniform sampler2D tMask; uniform vec3 uLit; uniform vec3 uShade; uniform vec3 uFog; uniform float uDensity; varying vec2 vQ; varying float vA; varying float vS; varying float vSun; varying float vDist;
void main() {
  float r = dot(vQ, vQ) * 4.0; if (r > 1.0) discard;
  float n = texture2D(tMask, vQ * 0.075 + vS * 3.7).a, m = texture2D(tMask, vQ * 0.19 + vS * 7.1).a;
  float a = (1.0 - r) * smoothstep(0.26, 0.80, n * 0.65 + m * 0.35 + (1.0 - r) * 0.22) * vA * 0.42;
  vec3 c = mix(uShade, uLit, clamp(0.35 + vQ.y * 0.5 + n * 0.3, 0.0, 1.0)) * (0.8 + 2.2 * vSun);
  float f = 1.0 - exp(-uDensity * uDensity * vDist * vDist);
  gl_FragColor = vec4(mix(c, uFog, f), a * (1.0 - f * 0.55));
}`;
const BIRD_VERT = /* glsl */`
attribute vec4 aWay; attribute vec4 aHow; uniform float uTime; varying float vD;
void main() {
  float a = uTime * aHow.x + aHow.y, up = sin(uTime * 0.21 + aHow.y * 3.0) * 2.4;
  vec3 c = vec3(aWay.x + cos(a) * aWay.w, aWay.y + up, aWay.z + sin(a) * aWay.w * 0.7);
  vec2 f = normalize(vec2(-sin(a), cos(a) * 0.7)) * sign(aHow.x); vec2 s = vec2(f.y, -f.x);
  float beat = sin(uTime * aHow.z + aHow.y * 9.0) * smoothstep(-0.35, 0.35, sin(uTime * 0.5 + aHow.y * 4.0) + 0.3);      // flaps for a while, then glides
  float w = abs(position.x);
  vec3 p = vec3(0.0, w * (0.16 + 0.75 * beat) - max(w - 0.55, 0.0) * beat * 0.5, 0.0);
  p.xz += s * position.x * (1.0 - 0.18 * abs(beat)) + f * position.z;
  vec4 v = viewMatrix * vec4(c + p * aHow.w, 1.0); vD = -v.z; gl_Position = projectionMatrix * v;
}`;

export function createLife({ chimneys, center, floor }) {
  const group = new THREE.Group(), rnd = makeRandom(17), bin = [];
  group.name = 'real:life';
  const tone = { uLit: { value: new THREE.Color(0.30, 0.29, 0.30) }, uShade: { value: new THREE.Color(0.075, 0.080, 0.095) }, uFog: { value: new THREE.Color() }, uDensity: { value: 0.008 } };
  if (chimneys.length) {
    const g = new THREE.InstancedBufferGeometry(), from = [], run = [], PUFFS = 26;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const c of chimneys) for (let i = 0; i < PUFFS; i++) { from.push(c.x, c.y, c.z, 0.8 + rnd() * 0.5); run.push((i + rnd() * 0.6) / PUFFS, rnd()); }
    g.setAttribute('aFrom', new THREE.InstancedBufferAttribute(new Float32Array(from), 4)); g.setAttribute('aRun', new THREE.InstancedBufferAttribute(new Float32Array(run), 2));
    const m = new THREE.ShaderMaterial({ name: 'real:smoke', vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG, transparent: true, depthWrite: false, toneMapped: false, uniforms: { uTime: U.uTime, uEye: U.uEye, uSunDir: U.uSunDir, tMask: U.tMask, ...tone } });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1001; mesh.name = 'real:smoke'; group.add(mesh); bin.push(g, m);
  }
  const g = new THREE.InstancedBufferGeometry(), way = [], how = [];
  // body and two bent wings; x across, z ahead
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.34, 0.07, 0, 0.05, 0, 0, -0.46, -0.07, 0, 0.05, 0.05, 0, 0.16, 0.05, 0, -0.14, 0.52, 0, 0.12, 0.50, 0, -0.16, 1.0, 0, -0.10, -0.05, 0, 0.16, -0.05, 0, -0.14, -0.52, 0, 0.12, -0.50, 0, -0.16, -1.0, 0, -0.10], 3));
  g.setIndex([0, 1, 3, 1, 2, 3, 4, 6, 5, 5, 6, 7, 6, 8, 7, 9, 10, 11, 10, 12, 11, 11, 12, 13]);
  for (let i = 0; i < 15; i++) { const herd = i < 10 ? 0 : 1; way.push(center.x + (herd ? 26 : -14) + rnd() * 8, floor + 27 + rnd() * 9 + herd * 6, center.z + (herd ? 60 : 30) + rnd() * 10, 14 + rnd() * 13); how.push((herd ? -1 : 1) * (0.13 + rnd() * 0.05), rnd() * 6.28, 8 + rnd() * 3, 0.42 + rnd() * 0.14); }
  g.setAttribute('aWay', new THREE.InstancedBufferAttribute(new Float32Array(way), 4)); g.setAttribute('aHow', new THREE.InstancedBufferAttribute(new Float32Array(how), 4));
  const m = new THREE.ShaderMaterial({ name: 'real:birds', side: THREE.DoubleSide, toneMapped: false, vertexShader: BIRD_VERT, uniforms: { uTime: U.uTime, ...tone },
    fragmentShader: 'varying float vD; uniform vec3 uFog; uniform float uDensity;\nvoid main() { gl_FragColor = vec4(mix(vec3(0.012, 0.012, 0.015), uFog, 0.8 * (1.0 - exp(-uDensity * uDensity * vD * vD))), 1.0); }' });
  const birds = new THREE.Mesh(g, m); birds.frustumCulled = false; birds.name = 'real:birds'; group.add(birds); bin.push(g, m);
  return { group, update(fog) { if (fog) { tone.uFog.value.copy(fog.color); tone.uDensity.value = fog.density ?? 0.008; } }, dispose() { for (const o of bin) o.dispose(); } };
}
