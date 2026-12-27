// Small signs of life in the realistic world: smoke from the chimneys, crows that circle over the wood, and crows that sit by
// the way and take wing when the hero comes near. One draw call each.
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
  float a = (1.0 - r) * smoothstep(0.26, 0.80, n * 0.65 + m * 0.35 + (1.0 - r) * 0.22) * vA * 0.60;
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

// ── crows on the ground: they peck and look about; when somebody comes near, one after the other flies up and away
const CROW_VERT = /* glsl */`
attribute vec4 aHome; attribute vec4 aSelf; attribute vec2 aWing; uniform float uTime; uniform float uGo[4]; uniform vec3 uSunDir; varying float vD; varying vec3 vN; varying vec3 vTo; uniform vec3 uEye;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main() {                                                // aHome: place, yaw · aSelf: flock, delay, way out, size · aWing: side × share of the span, chord (0, 0 = body)
  float go = uGo[int(aSelf.x + 0.5)], t = go < 0.0 ? 0.0 : max(go - aSelf.y, 0.0), fly = smoothstep(0.0, 0.35, t), seed = aSelf.y * 7.7 + aHome.x;
  vec3 p = position, n = normal; float w = abs(aWing.x), sd = sign(aWing.x);
  float beat = sin(t * mix(24.0, 17.0, smoothstep(0.4, 3.0, t)) + seed) * (1.0 - 0.75 * smoothstep(3.5, 5.0, t) * smoothstep(-0.2, 0.5, sin(t * 0.9 + seed)));
  if (w > 0.001) {                                           // folded along the back, or spread and beating
    vec3 shut = vec3(sd * (0.050 + 0.018 * sin(w * 3.0)), 0.045 - 0.060 * aWing.y - 0.02 * w, 0.085 - 0.30 * w - 0.05 * aWing.y);
    float a = beat * (0.95 * w), z = 0.055 - 0.05 * w * w - aWing.y * (0.17 - 0.07 * w);
    vec3 open = vec3(sd * (0.03 + 0.43 * w * cos(a * 0.8)), 0.03 + 0.40 * w * sin(a) + 0.05 * w, z);
    p = mix(shut, open, fly); n = normalize(mix(vec3(sd, 0.35, 0.0), vec3(-sd * beat * 0.7, 1.0, 0.0), fly));
  }
  float look = floor(uTime * 0.55 + seed * 3.0), quick = fract(sin(look * 12.9 + seed) * 4375.5), peck = (1.0 - fly) * step(0.62, quick) * abs(sin(uTime * 6.0 + seed)), tip = mix(0.24 - 0.95 * peck, 0.16 * (1.0 - smoothstep(1.0, 4.0, t)), fly);
  p.yz = rot(tip) * p.yz; n.yz = rot(tip) * n.yz;
  float yaw = mix(aHome.w + (quick - 0.5) * 1.3, aSelf.z + 0.35 * sin(t * 0.5 + seed), smoothstep(0.0, 0.8, t));
  p.xy = rot(-0.4 * cos(t * 0.5 + seed) * fly * smoothstep(1.0, 3.0, t)) * p.xy;
  float s = sin(yaw), c = cos(yaw); p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s);
  float run = 6.8 * max(t - 0.12, 0.0) * smoothstep(0.0, 1.2, t); vec2 way = vec2(sin(aSelf.z), cos(aSelf.z));
  vec3 at = aHome.xyz + vec3(way.x * run, 0.125 + 2.5 * max(t - 0.05, 0.0) * smoothstep(0.0, 0.5, t) / (1.0 + t * 0.10) + beat * 0.025 * fly, way.y * run);
  at.xz += vec2(-way.y, way.x) * sin(t * 0.5 + seed) * smoothstep(0.5, 3.0, t) * 1.6;
  vec3 at2 = at + p * aSelf.w * step(t, 15.0);
  vec4 v = viewMatrix * vec4(at2, 1.0); vD = -v.z; vN = n; vTo = uEye - at2; gl_Position = projectionMatrix * v;
}`;
const CROW_FRAG = /* glsl */`
uniform vec3 uFog; uniform float uDensity; uniform vec3 uSunDir; uniform vec3 uSunNear; varying float vD; varying vec3 vN; varying vec3 vTo;
void main() {
  vec3 n = normalize(vN), v = normalize(vTo); if (dot(n, v) < 0.0) n = -n;
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0), sun = max(dot(n, uSunDir), 0.0), shine = pow(max(dot(n, normalize(v + uSunDir)), 0.0), 18.0);
  vec3 c = vec3(0.010, 0.011, 0.014) + uFog * (0.010 + 0.030 * max(n.y, 0.0) + 0.050 * rim) + uSunNear * (0.004 * sun + 0.045 * shine);
  gl_FragColor = vec4(mix(c, uFog, 1.0 - exp(-uDensity * uDensity * vD * vD)), 1.0);
}`;
/** flocks: [{ x, z, r, n, near (m), on: [[x, y, z]…] places above the ground }] (at most four). update(dt, player position) */
function createCrows(flocks, H, tone, bin) {
  const pos = [], nor = [], wing = [], index = [], rnd = makeRandom(41), SIDES = 7;
  // body: beak, head, neck, breast, back, tail
  const rings = [[0.262, 0.050, 0.001, 0.001], [0.215, 0.066, 0.009, 0.011], [0.196, 0.072, 0.013, 0.015], [0.186, 0.078, 0.027, 0.029], [0.152, 0.082, 0.036, 0.037], [0.112, 0.060, 0.031, 0.037], [0.050, 0.010, 0.052, 0.056], [-0.030, 0.000, 0.058, 0.055], [-0.100, 0.006, 0.040, 0.034], [-0.150, 0.010, 0.034, 0.010], [-0.255, 0.004, 0.052, 0.004]];
  rings.forEach(([z, y, rx, ry], k) => { for (let i = 0; i < SIDES; i++) { const a = i / SIDES * 6.283; pos.push(Math.sin(a) * rx, y + Math.cos(a) * ry, z); nor.push(Math.sin(a), Math.cos(a), 0); wing.push(0, 0); if (k) { const p = (k - 1) * SIDES + i, q = (k - 1) * SIDES + (i + 1) % SIDES; index.push(p, q, p + SIDES, q, q + SIDES, p + SIDES); } } });
  for (const side of [-1, 1]) {                              // wings: five strips, the hand with open finger feathers
    const n0 = pos.length / 3, U = [0.02, 0.3, 0.55, 0.78, 0.90, 1.0], back = [1.0, 1.15, 1.05, 0.95, 0.70, 0.35];
    U.forEach((u, k) => { for (const c of [k ? 0 : 0.1, back[k]]) { pos.push(0, 0, 0); nor.push(0, 1, 0); wing.push(side * u, c); } if (k) { const p = n0 + (k - 1) * 2; index.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); } });
  }
  const g = new THREE.InstancedBufferGeometry(), home = [], self = [];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 2)); g.setIndex(index);
  flocks.forEach((f, k) => { for (let i = 0; i < f.n; i++) { const perch = f.on?.[i], a = rnd() * 6.283, d = f.r * Math.sqrt(rnd()), x = perch ? perch[0] : f.x + Math.cos(a) * d, z = perch ? perch[2] : f.z + Math.sin(a) * d; home.push(x, (perch ? perch[1] : H(x, z) + 0.02), z, rnd() * 6.283); self.push(k, rnd() * 0.9, f.way + (rnd() - 0.5) * 1.1, 1.25 + rnd() * 0.25); } });
  g.setAttribute('aHome', new THREE.InstancedBufferAttribute(new Float32Array(home), 4)); g.setAttribute('aSelf', new THREE.InstancedBufferAttribute(new Float32Array(self), 4));
  const go = [-1, -1, -1, -1], m = new THREE.ShaderMaterial({ name: 'real:crows', side: THREE.DoubleSide, toneMapped: false, vertexShader: CROW_VERT, fragmentShader: CROW_FRAG, uniforms: { uTime: U.uTime, uEye: U.uEye, uSunDir: U.uSunDir, uSunNear: U.uSunNear, uGo: { value: go }, ...tone } });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'real:crows'; bin.push(g, m);
  return { mesh, go, update(dt, p, eye) {
    let any = false;
    flocks.forEach((f, k) => {
      const d = p ? Math.hypot(p.x - f.x, p.z - f.z) : 99;
      if (go[k] >= 0) { go[k] += dt; if (go[k] > 40 && d > 90) go[k] = -1; } else if (d < f.near) go[k] = 0;
      if (go[k] < 16 && Math.hypot(eye.x - f.x, eye.z - f.z) < 110) any = true;
    });
    mesh.visible = any;
  } };
}

export function createLife({ chimneys, center, floor, flocks = [], H }) {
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
  const crows = flocks.length ? createCrows(flocks, H, tone, bin) : null; if (crows) group.add(crows.mesh);
  return { group, crows, update(fog, dt = 0, player = null, eye = null) { if (crows && eye) crows.update(dt, player, eye); if (fog) { tone.uFog.value.copy(fog.color); tone.uDensity.value = fog.density ?? 0.008; } }, dispose() { for (const o of bin) o.dispose(); } };
}
