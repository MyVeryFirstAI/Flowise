// Irrlicht: a being made of light, no mesh with a face stuck on. One picture turned to the camera, in which a ray is followed through a
// small body of flame (a heart, two veils around it, tongues above), with a hollow face that is only missing light and tears open when it
// swells; behind it a bundle of ribbons that hang where it has been. On water its mirror image lies as a streak.
// Kind `wisp` of realCharacter.js: prepareBody(id, def), createBody(character, template). Needs no file. The driver decides everything:
// place, lean and size of its bone `core`, channels swell and gone, setGlow(), flash and opacity of its material.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { getNoiseTexture } from '../../src/render/materials.js';
import { bodies } from './realCharacter.js';
import { feature } from './tier.js';
import { U as WORLD } from './worldMaterials.js';

const PATH = 10, STEP = 0.075, RIBBONS = 5, ROWS = 13;
const NONE = [];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

const PARS = /* glsl */`
uniform float uTime, uSeed, uSwell, uWild, uLight, uOut, uFogDensity; uniform vec3 uFlash;
const vec3 HOT = vec3(0.80, 1.0, 0.92), MID = vec3(0.20, 0.82, 0.66), COLD = vec3(0.030, 0.23, 0.34);`;
const OUT = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;                 // second output of post.js, see effects.js
#define FX_MAIN main
`;

const BODY_VERT = /* glsl */`
uniform vec3 uCore; uniform float uSize; uniform mat3 uToWorld;
varying vec3 vRay, vEye; varying float vDist;
void main() {
  vec3 at = uCore + vec3(0.0, 0.13 * uSize, 0.0);
  vec4 mv = viewMatrix * vec4(at, 1.0); vDist = -mv.z;
  mv.xy += position.xy * 0.98 * uSize * vec2(1.0, 1.05);
  vec3 w = (inverse(viewMatrix) * mv).xyz, eye = cameraPosition;
  vEye = (eye - uCore) * uToWorld / uSize; vRay = (w - eye) * uToWorld / uSize;                   // into the space of the being: + z is where it looks
  gl_Position = projectionMatrix * mv;
}`;
const BODY_FRAG = (steps) => /* glsl */`${OUT}${PARS}
uniform sampler2D tNoise; uniform vec3 uLag; uniform mat3 uToWorld;
varying vec3 vRay, vEye; varying float vDist;
float spot(vec2 p, vec2 at, vec2 r) { vec2 d = (p - at) / r; return 1.0 - smoothstep(0.45, 1.12, length(d)); }
void FX_MAIN() {
  vec3 d = normalize(vRay), o = vEye - vec3(0.0, 0.13, 0.0);
  float b = dot(o, d), disc = b * b - dot(o, o) + 0.80 * 0.80; if (disc < 0.0) discard;
  float far = sqrt(disc), t0 = max(-b - far, 0.0), t1 = -b + far; if (t1 < 0.0) discard;
  float t = uTime + uSeed * 40.0, open = clamp(uSwell, 0.0, 1.3), nearest = max(dot(-vEye, d), 0.0);
  vec3 close = vEye + d * nearest;                                                   // where the ray passes the heart
  // the march dwells where the body is: only the inner part of the sphere, the rest is haze
  float body = sqrt(max(0.60 * 0.60 - dot(o - d * b, o - d * b), 0.0)); t0 = max(-b - body, 0.0); t1 = -b + body;
  { float wide = 0.34 + 0.24 * open + 0.55 * length(uLag.xz), qa = max(dot(d.xz, d.xz), 1e-4), qb = dot(vEye.xz, d.xz) / qa, qc = qb * qb - (dot(vEye.xz, vEye.xz) - wide * wide) / qa; if (qc > 0.0) { qc = sqrt(qc); t0 = max(t0, -qb - qc); t1 = min(t1, -qb + qc); } else t1 = t0; }
  float dt = max(t1 - t0, 0.0) / ${steps.toFixed(1)}, jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)) + uTime * 1.7));
  vec3 c = vec3(0.0); float a = 0.0, tone = 1.0;
  // the face: hollows in the front veil. The point where the ray enters it, seen from the heart
  vec3 fo = vEye - vec3(0.0, 0.015, 0.0), k = vec3(1.0, 0.84, 1.0); fo *= k; vec3 fd = d * k; float A = dot(fd, fd), B = dot(fo, fd), R = 0.175 + 0.055 * open, D = B * B - A * (dot(fo, fo) - R * R), hollow = 0.0, lip = 0.0;
  if (D > 0.0) {
    vec3 q = (fo + fd * ((-B - sqrt(D)) / A)) / R;
    vec2 n = texture2D(tNoise, q.xy * 0.32 + vec2(uSeed, -t * 0.10)).rg - 0.5, p = q.xy + n * (0.34 + 0.30 * uWild);
    float s = sign(p.x); vec2 e = vec2(abs(p.x), p.y);
    float eye = spot(vec2(e.x + (e.y - 0.20) * 0.35, e.y), vec2(0.41, 0.20 + 0.06 * open), vec2(0.20 + 0.05 * open, 0.25 + 0.17 * open));
    float mouth = spot(p, vec2(0.02, -0.44 - 0.08 * open), vec2(0.15 + 0.17 * open, 0.10 + 0.40 * open));
    float front = smoothstep(0.10, 0.45, q.z);
    hollow = max(eye, mouth) * front; lip = (max(spot(vec2(e.x + (e.y - 0.20) * 0.35, e.y), vec2(0.41, 0.20 + 0.06 * open), vec2(0.30 + 0.05 * open, 0.36 + 0.17 * open)), spot(p, vec2(0.02, -0.44 - 0.08 * open), vec2(0.26 + 0.18 * open, 0.22 + 0.40 * open))) - max(eye, mouth)) * front;
  }
  for (float i = 0.0; i < ${steps.toFixed(1)}; i++) {
    vec3 p = vEye + d * (t0 + (i + jitter) * dt);
    float h = p.y, up = max(h + 0.04, 0.0);
    p.xz += uLag.xz * up * (1.0 + up * 1.6);                                       // the flames stay behind when it flies
    float r = length(p.xz), n1 = texture2D(tNoise, vec2(p.x * 1.25 + p.z * 0.9 + uSeed, h * 0.62 - t * 0.42)).r, n2 = texture2D(tNoise, vec2(p.z * 2.3 - p.x * 1.4, h * 1.7 - t * 0.95 + uSeed)).g;
    float n = n1 * 0.65 + n2 * 0.35 - 0.5, tall = 0.46 + 0.62 * (n1 - 0.45) + 0.10 * uWild;
    float shape = smoothstep(-0.27, -0.03, h) * pow(max(1.0 - smoothstep(0.02, tall, h), 0.0), 0.75);
    float R1 = (0.205 + 0.13 * open) * shape * (1.0 + n * (0.9 + uWild)) + 0.012, w0 = 0.024 + 0.02 * open + up * 0.03, w = max(w0, dt * 0.60), thin = w0 / w;
    float q = (r - R1) / w, veil = exp(-q * q) * step(0.001, shape) * thin;
    q = (r - R1 * 0.52) / (w * 1.4); float inner = exp(-q * q) * shape * thin;
    // tongues: the veil is torn along its length, and more so when it opens
    float tear = smoothstep(0.38 + 0.10 * open, 0.60, n2 * 0.55 + n1 * 0.45 + 0.05 * (1.0 - up * 2.0)); veil *= mix(0.10, 1.25, tear); inner *= mix(0.15, 1.1, tear);
    float fade = 1.0 - smoothstep(0.04, tall, h);
    float heart = exp(-dot(vec3(p.x, h * 0.9, p.z), vec3(p.x, h * 0.9, p.z)) * (260.0 - 110.0 * min(open, 1.0)));
    vec3 e = mix(COLD, MID, clamp(fade * 1.15 - 0.1 + n, 0.0, 1.0)) * veil * 4.4 * (0.25 + 0.75 * fade) + mix(MID, HOT, 0.30 * fade) * inner * 2.0 * fade + HOT * heart * (6.0 + 3.0 * open);
    e += vec3(0.04, 0.34, 0.30) * exp(-r * r * 30.0) * shape * fade * 0.6;
    float dens = (veil * 2.4 + inner * 1.5 + heart * 6.0) * dt;
    c += e * dt * tone; a += dens * tone; tone *= exp(-dens * 0.55);
  }
  c *= 1.0 - hollow * (0.86 + 0.12 * min(open, 1.0)); c += mix(MID, HOT, 0.4) * lip * (0.14 + 0.26 * open);
  a = clamp(a * 0.55, 0.0, 0.62); a = mix(a, max(a, 0.72), hollow * 0.85);                                                                     // dark is dark, even against a pale sky
  // haze lit from within, and while it swells: rays between the torn veils
  float reach = length(close * vec3(1.0, 0.85, 1.0)), rim = smoothstep(0.80, 0.30, reach);
  c += MID * (0.050 / (1.0 + reach * reach * 55.0)) * rim * (1.0 + 2.2 * open);
  vec3 right = normalize(cross(d, vec3(0.0, 1.0, 0.0))); float ang = atan(dot(close, right), close.y - 0.0);
  float ray = texture2D(tNoise, vec2(cos(ang), sin(ang)) * 0.33 + vec2(t * 0.05, uSeed)).r; c += mix(MID, HOT, 0.5) * smoothstep(0.50, 0.85, ray) * smoothstep(0.78, 0.10, reach) * open * open * 0.34;
  c *= uLight * (1.0 - 0.42 * min(open, 1.0)); c += uFlash * a * 0.5;
  float lum = max(c.r, max(c.g, c.b)); if (lum > 0.95) c *= (0.95 + (lum - 0.95) / (1.0 + (lum - 0.95) * 0.75)) / lum;                    // never a white hole
  float mist = exp(-uFogDensity * uFogDensity * vDist * vDist * 0.6), cut = uOut * smoothstep(0.15, 0.6, vDist);
  if (max(lum * cut, a) < 0.003) discard;
  gl_FragColor = vec4(c * cut * mist, a * cut); fxExtra = vec4(smoothstep(0.15, 0.5, lum * cut) * 8.0, 0.0, 0.0, a * cut);
}`;

const TAIL_VERT = /* glsl */`
uniform vec3 uPath[${PATH}]; uniform float uSize;${PARS}
attribute vec3 aKnot;                                        // number of the ribbon, share of its length, side
varying vec3 vK; varying float vDist;
vec3 along(float id, float t) {
  float f = t * ${(PATH - 1).toFixed(1)}, i = floor(min(f, ${(PATH - 2).toFixed(1)})); vec3 a = uPath[int(i)], b = uPath[int(i) + 1];
  float ph = uTime * (1.7 + id * 0.23) + id * 2.4 + uSeed * 20.0, sway = t * (0.10 + 0.13 * uWild + 0.03 * id);
  float round_ = id * 1.2566 + uSeed * 6.0;
  vec3 p = mix(a, b, f - i);
  p += vec3(cos(round_), 0.0, sin(round_)) * uSize * (0.055 + 0.07 * uSwell) * (1.0 - t * 0.3);
  p += vec3(sin(ph - t * 5.0), 0.25 * sin(ph * 1.3 - t * 4.0), cos(ph * 0.87 - t * 4.4)) * sway * uSize;
  p.y -= uSize * (0.10 + t * (0.42 + 0.10 * mod(id, 3.0)));
  return p;
}
void main() {
  float t = aKnot.y; vec3 p = along(aKnot.x, t), q = along(aKnot.x, t + 0.04);
  vec4 mv = viewMatrix * vec4(p, 1.0), mq = viewMatrix * vec4(q, 1.0); vec2 dir = mq.xy - mv.xy; float l = length(dir); dir = l > 1e-5 ? dir / l : vec2(0.0, 1.0);
  float wide = uSize * (0.012 + 0.052 * sin(3.1416 * min(1.0, t * 0.9 + 0.12)) * (1.0 - 0.6 * t));
  mv.xy += vec2(-dir.y, dir.x) * aKnot.z * wide; vK = vec3(aKnot.z, t, aKnot.x); vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const TAIL_FRAG = /* glsl */`${OUT}${PARS}
uniform sampler2D tNoise; varying vec3 vK; varying float vDist;
void FX_MAIN() {
  float t = vK.y, edge = 1.0 - vK.x * vK.x, n = texture2D(tNoise, vec2(vK.x * 0.16 + vK.z * 0.37, t * 0.55 - uTime * 0.36 + uSeed)).r;
  float a = edge * edge * smoothstep(0.0, 0.10, t) * pow(1.0 - t, 1.3) * smoothstep(0.26, 0.66, n + 0.12 * (1.0 - t));
  vec3 c = mix(MID, COLD, smoothstep(0.0, 0.55, t)) * a * 0.95 * uLight * uOut;
  if (max(c.g, c.b) < 0.003) discard;
  float mist = exp(-uFogDensity * uFogDensity * vDist * vDist * 0.6);
  gl_FragColor = vec4(c * mist, a * 0.18 * uOut); fxExtra = vec4(0.0, 0.0, 0.0, a * 0.18 * uOut);
}`;

// Mirror image on still water: for every point of the surface around it, how close does the mirrored ray pass the heart?
const POND_VERT = /* glsl */`
uniform vec3 uCore; uniform float uWaterY; varying vec3 vW;
void main() {
  vec2 to = cameraPosition.xz - uCore.xz; float l = max(length(to), 0.01), up = uCore.y - uWaterY, eye = max(cameraPosition.y - uWaterY, 0.3); to /= l;
  vec2 c = uCore.xz + to * l * up / (up + eye);                                                    // where the mirror image lies
  vW = vec3(c.x, uWaterY + 0.012, c.y); vW.xz += to * position.y * (1.0 + l * 0.22) + vec2(-to.y, to.x) * position.x * (0.55 + l * 0.03);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const POND_FRAG = /* glsl */`${OUT}${PARS}
uniform sampler2D tNoise; uniform vec3 uCore; uniform float uSize; varying vec3 vW;
void FX_MAIN() {
  vec3 v = normalize(vW - cameraPosition);
  vec2 n = texture2D(tNoise, vW.xz * 0.55 + uTime * vec2(0.021, -0.016)).rg + texture2D(tNoise, vW.zx * 1.7 - uTime * vec2(0.034, 0.027)).gr * 0.5 - 0.75;
  vec3 r = reflect(v, normalize(vec3(n.x * 0.10, 1.0, n.y * 0.10))), to = uCore - vW; float al = dot(to, r); vec3 off = to - r * al; off.y *= 0.55;
  float q = dot(off, off) / (uSize * uSize), fr = 0.10 + 0.90 * pow(1.0 - max(dot(-v, vec3(0.0, 1.0, 0.0)), 0.0), 3.5);
  vec3 c = (HOT * exp(-q * 80.0) * 2.2 + MID * exp(-q * 10.0) * 0.8) * fr * uLight * uOut * step(0.0, al);
  if (c.g < 0.003) discard;
  gl_FragColor = vec4(c, 0.0); fxExtra = vec4(0.0);
}`;

let quad = null, tail = null;
function shapes() {
  if (quad) return;
  quad = new THREE.PlaneGeometry(2, 2);
  const knots = [], index = [];
  for (let i = 0; i < RIBBONS; i++) for (let r = 0; r < ROWS; r++) {
    const n = knots.length / 3; knots.push(i, r / (ROWS - 1), -1, i, r / (ROWS - 1), 1);
    if (r < ROWS - 1) index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  }
  tail = new THREE.BufferGeometry();
  tail.setAttribute('aKnot', new THREE.Float32BufferAttribute(knots, 3)); tail.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(knots.length), 3)); tail.setIndex(index);
}
const material = (name, vertexShader, fragmentShader, uniforms) => new THREE.ShaderMaterial({ name: `real:wisp${name}`, vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });

/** Nothing to load. */
export async function prepareBody(id, def) {
  shapes();
  return { id, def, scene: null, joints: NONE, skins: [0, 1], triangles: 2 + RIBBONS * (ROWS - 1) * 2, bytes: 0, rest: {}, toe: 0, heel: 0 };
}
export const createBody = (character, tpl) => new WispBody(character, tpl);

class WispBody {
  constructor(character, tpl) {
    shapes();
    this.character = character; this.tpl = tpl; this.rig = character.rig; this.anim = character.anim; this.bones = character.rig.bones;
    Object.assign(this, { active: false, pending: 0, asleep: false, posed: false, held: null, heldW: 0, lookAt: null, motion: null, voice: null, meshes: [], materials: [], skeletons: [], weapons: [], cloths: [], time: 0, stamp: 0, fine: null });
    this.group = new THREE.Group(); this.group.name = `real:${tpl.id}`;
    const path = Array.from({ length: PATH }, () => new THREE.Vector3());
    const U = this.U = { uTime: { value: 0 }, uSeed: { value: Math.random() }, uSwell: { value: 0 }, uWild: { value: 0 }, uLight: { value: 1 }, uOut: { value: 1 }, uFogDensity: { value: 0 }, uFlash: this.rig.material.userData.uniforms.uFlash,
      uCore: { value: new THREE.Vector3() }, uSize: { value: 1 }, uToWorld: { value: new THREE.Matrix3() }, uLag: { value: new THREE.Vector3() }, uPath: { value: path }, tNoise: { value: getNoiseTexture() }, uWaterY: { value: -99 } };
    const add = (geometry, mat, order) => { const m = new THREE.Mesh(geometry, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; this.group.add(m); this.meshes.push(m); this.materials.push(mat); return m; };
    this.tail = add(tail, material('Tail', TAIL_VERT, TAIL_FRAG, U), 960);
    this.body = add(quad, material('Body', BODY_VERT, BODY_FRAG(16), U), 961);
    this.pond = add(quad, material('Pond', POND_VERT, POND_FRAG, U), 905); this.pond.visible = false;
    this.speed = new THREE.Vector3(); this.last = new THREE.Vector3(1e9, 0, 0); this.swell = 0;
    this.anim.addHook((a, dt) => { if (this.active) this.pending = Math.min(0.25, this.pending + dt); });
    bodies.add(this);
  }

  setActive(on) {
    if (on === this.active) return;
    this.active = on;
    const { mesh } = this.rig;
    if (on) { mesh.layers.disableAll(); this.character.group.add(this.group); this.update(); } else { mesh.layers.enableAll(); mesh.layers.set(0); this.group.removeFromParent(); }
  }

  /** Where its heart is, how strongly it shines (for light on ground and mist). */
  get heart() { return this.U.uCore.value; }
  get shine() { return this.U.uLight.value * this.U.uOut.value; }

  update() {
    const { U, rig, anim } = this, now = performance.now() / 1000, ch = anim.ch, n = ch.length;
    const dt = this.pending > 0 ? Math.min(this.pending, 0.1) : 0; this.pending = 0;
    const steps = (feature('effects') ?? 1) > 1 ? 24 : 16;
    if (steps !== this.fine) { this.fine = steps; this.body.material.fragmentShader = BODY_FRAG(steps); this.body.material.needsUpdate = true; }
    this.time += dt || (this.stamp ? 0 : 0.016); this.stamp = now; U.uTime.value = this.time;
    const core = rig.bones.core; core.updateWorldMatrix(true, false); core.matrixWorld.decompose(_v, _q, _s);
    const swell = ch[n - 2], gone = clamp(ch[n - 1], 0, 1), own = this.character.group;
    // size: the bone already holds swell and gone; most of the swelling goes into opening, not into growing
    const whole = own.getWorldScale(_w).x, grown = Math.max(0.05, _s.x / Math.max(whole, 1e-4));
    U.uCore.value.copy(_v); U.uSize.value = whole * (gone > 0 ? Math.max(0.35, 1 + Math.max(0, swell) * 0.55) : 0.55 + 0.45 * grown);
    U.uSwell.value = clamp(swell, -0.2, 1.4); this.swell = swell;
    // it looks where the figure stands turned; of the lean of the bone a part, its idle turning not at all
    own.getWorldQuaternion(_qi); _q.premultiply(_qi.clone().invert()); const tilt = 2 * Math.atan2(_q.x, _q.w); _q.setFromAxisAngle(_w.set(1, 0, 0), clamp(tilt, -0.8, 0.9) * 0.7); _qi.multiply(_q);
    U.uToWorld.value.setFromMatrix4(_m.makeRotationFromQuaternion(_qi));
    if (dt > 0) {
      if (this.last.distanceToSquared(_v) > 9) { this.speed.set(0, 0, 0); for (const p of U.uPath.value) p.copy(_v); this.last.copy(_v); }
      _w.copy(_v).sub(this.last).divideScalar(dt); this.speed.lerp(_w, 1 - Math.exp(-dt * 7)); this.last.copy(_v);
      const path = U.uPath.value; path[0].copy(_v);
      for (let i = 1; i < PATH; i++) path[i].lerp(path[i - 1], 1 - Math.exp(-dt / STEP));
      _w.copy(this.speed).applyQuaternion(_qi.invert()); U.uLag.value.lerp(_w.clampLength(0, 7).multiplyScalar(0.16), 1 - Math.exp(-dt * 6));
    }
    const fast = this.speed.length(), glow = rig.glow ?? 1, mat = rig.material.userData.uniforms;
    U.uWild.value += (clamp(Math.max(0, swell) + fast * 0.10 + Math.max(0, glow - 1.6) * 0.3, 0, 1.2) - U.uWild.value) * (dt ? 1 - Math.exp(-dt * 9) : 1);
    U.uLight.value = clamp(0.62 + 0.22 * glow, 0.2, 1.7) * (1 + 0.10 * Math.max(0, swell));
    U.uOut.value = (1 - gone * gone) * (mat.uFade?.value ?? 1);
    U.uFogDensity.value = G.scene?.fog?.density ?? 0;
    const W = WORLD.uWater.value; U.uWaterY.value = W.x;
    this.pond.visible = W.w > 0 && _v.y > W.x && _v.y < W.x + 4 && Math.hypot(_v.x - W.y, _v.z - W.z) < W.w + 6;
    this.body.visible = this.tail.visible = U.uOut.value > 0.01;
  }

  act() {}
  after() {}
  dispose() { this.setActive(false); bodies.delete(this); for (const m of this.materials) m.dispose(); }
}
