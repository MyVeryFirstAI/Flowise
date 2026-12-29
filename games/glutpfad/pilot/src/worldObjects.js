// Things of chapter 1 in the realistic look: gates, lever, chests, barricade, fire bowls, the fire of the feast, the beacon with
// its great fire, lorestones, carts, hay, boat, the wood Milo stacks, arrows and spears. Every one mirrors the state of its game
// object (level.objects[id]) with a movement of its own; the old model is invisible, its logic, sound and colliders stay.
//   const things = await createObjects(ctx)   ctx: see CHAPTER1.md   → { types, update(dt, camera, seen), setTier(), flames, dispose() }
// Chapter 2 takes chests, boat, fire, lorestones, signpost, fence, barrels and crates from here; gate, kilns, carts and all else that is
// new there come from worldThings2.js.
// Also restyled from here: warnings on the ground, the marker of the goal, the ring around the chosen foe.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { loadModels } from './worldAssets.js';
import { solidMaterial, U, SKY_LOOK } from './worldMaterials.js';
import { baseGeometry, Merge } from './worldScatter.js';
import { landKey, weather } from './worldWet.js';
import { createGreatFire, loadBlaze } from './worldBlaze.js';
import { createProjectileLook } from './worldShots.js';
import { restyleWarnings } from './worldSigns.js';
import { hearths } from './effects.js';
import { FEATURES, pilotTier } from './tier.js';
import { chapterInfo } from './chapters.js';

/** Kinds of props (chapter data) that are built here; world.js leaves them out. */
export const OBJECT_TYPES = ['gate', 'lever', 'chest', 'brazier', 'campfire', 'lorestone', 'barricade', 'cart', 'haystack', 'boat', 'signpost', 'fence', 'barrel', 'crate'];
export const OBJECT_FILES = ['objects.glb', 'blaze.webp', 'blaze_v.png'], OBJECT_LAYERS = [13, 14, 15];

/** Everything this module needs from the net. */
export const loadThings = () => Promise.all([loadModels('objects.glb'), chapterInfo().id === 'ch01' ? loadBlaze().catch(() => null) : null]);      // the great fire burns only in chapter 1

/** What a chapter builds with things of its own (worldThings3.js …): these kinds and names are left out here. INSTEAD: name of a barricade → model of its own. */
const ELSEWHERE = { ch02: ['gate', 'haystack', 'cart'], ch03: ['gate', 'haystack', 'boat', 'beacon', 'winde'], ch04: ['gate', 'kaltesFeuer', 'wachfeuerchen', 'kinderfeuer', 'nachtfeuer'], ch05: ['gate', 'haystack', 'boat', 'cart', 'beacon', 'campfire', 'ofen1', 'ofen2', 'tiegel1', 'tiegel2', 'tiegel3', 'l41'] };
export const INSTEAD = {};

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0), NEAR_SNAP = 60;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const textHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
const turn = (x, y, z, rx, ry, rz) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(1, 1, 1));

// ───────────────────────────── material ─────────────────────────────

/** The material of the buildings, plus: burnt wood that glows in its cracks, metal that mirrors the sky, a warm edge on what can be used.
 *  aFx: charred · glowing · gold that sparkles · chosen
 *  wild: things of the forest at night (chapter 2): wet and dark, moss on what looks up, an edge of moonlight, no ash; the third of aFx is
 *  there, on everything but metal, light from within (resin, fungi). */
export function thingMaterial(low, many = false, wild = false) {
  const m = solidMaterial({ low, glow: true, ash: !wild }), before = m.onBeforeCompile, key = `${m.customProgramCacheKey()}Thing${many ? 'I' : ''}${wild ? 'W' : ''}${landKey()}`, soaked = wild ? weather('vW', 'vWN') : '';
  m.onBeforeCompile = (s) => {
    before.call(m, s);
    for (const k of ['tSkies', 'uSkyMix', 'uSkyDeep', 'uSkyTurn', 'uTime', ...(soaked ? ['uWater'] : [])]) s.uniforms[k] ??= U[k];
    s.vertexShader = s.vertexShader.replace('attribute vec4 aCol;', 'attribute vec4 aFx; varying vec4 vFx;\nattribute vec4 aCol;').replace('vLayer = aLayer;', 'vLayer = aLayer; vFx = aFx;');
    if (many) {                                                          // copies that lie or fly any way round
      const v = s.vertexShader; s.vertexShader = v.replace('attribute vec4 aCol;', 'attribute mat4 iM;\nattribute vec4 aCol;').replace('vec3 objectNormal = normal;', 'vec3 objectNormal = normalize(mat3(iM) * normal);').replace('vec3 transformed = position;', 'vec3 transformed = (iM * vec4(position, 1.0)).xyz;');
    }
    const must = (a, b) => { if (!s.fragmentShader.includes(a)) throw new Error(`things: ${a}`); s.fragmentShader = s.fragmentShader.replace(a, b); };
    if (!/uniform float uTime;/.test(s.fragmentShader)) must('uniform sampler2DArray tSolid;', 'uniform float uTime;\nuniform sampler2DArray tSolid;');
    must('uniform sampler2DArray tSolid;', 'varying vec4 vFx; uniform sampler2DArray tSkies; uniform vec4 uSkyMix; uniform float uSkyTurn;' + SKY_LOOK + 'vec3 gSpec = vec3(1.0); float gChar = 0.0, gHot = 0.0;\nuniform sampler2DArray tSolid;');
    if (s.fragmentShader.includes('ashOn(normalize(vWN).y')) must('ashOn(normalize(vWN).y', '(vLayer > 12.5 && vLayer < 13.5 ? 0.0 : 1.0) * ashOn(normalize(vWN).y');        // iron and coins stay bare
    must('gGloss * pow(', 'gSpec * gGloss * pow(');
    must('diffuseColor.rgb = sT.rgb * vCol.rgb;', `diffuseColor.rgb = sT.rgb * vCol.rgb;
      if (vFx.x > 0.002) {                                              // charcoal: small blocks with cracks between them
        vec2 cu = vU * vec2(7.0, 4.5); cu.x += floor(cu.y) * 0.37; vec2 cf = abs(fract(cu + (sT.gr - 0.1) * 1.6) - 0.5);
        float crack = mix(smoothstep(0.34, 0.49, max(cf.x, cf.y)), 0.22, smoothstep(0.12, 0.45, fwidth(cu.x) + fwidth(cu.y)));
        crack *= smoothstep(0.42, 0.60, texture2D(tMask, vU * vec2(2.3, 1.9) + 0.17).r * 0.6 + sT.g * 0.8);                              // it glows here and there, not along every joint
        gChar = smoothstep(0.0, 0.55, vFx.x + (sT.g - 0.12) * 0.9 * (1.0 - vFx.x));
        vec3 coal = vec3(0.021, 0.019, 0.018) * (0.45 + 4.0 * sT.g) * (1.0 - 0.7 * crack);
        coal = mix(coal, vec3(0.16, 0.155, 0.15), smoothstep(0.16, 0.34, sT.g) * vFx.x * vFx.x * 0.5);      // a breath of ash
        diffuseColor.rgb = mix(diffuseColor.rgb, coal, gChar);
        gHot = vFx.y * (0.10 + 1.5 * crack) * (0.55 + 0.45 * sin(uTime * 1.3 + vU.x * 9.0 + vU.y * 5.0));
      }
      bool metal = vLayer > 12.5 && vLayer < 13.5;
      if (metal) { gSpec = mix(vec3(1.0), vCol.rgb / max(max(vCol.r, vCol.g), 0.3), 0.75) * 0.8; diffuseColor.rgb *= 0.55; }`);
    must('gGloss = (1.0 - sN.z) * (vLayer > 5.5', 'gGloss = metal ? (1.0 - sN.z) * 0.55 : (1.0 - sN.z) * (vLayer > 5.5');
    must('#include <opaque_fragment>', `
      #ifndef REAL_LOW
      if (metal) {                                                      // the evening sky on hammered metal
        vec3 rw = (vec4(reflect(-normalize(vViewPosition), normal), 0.0) * viewMatrix).xyz;
        float ro = tSolidRough; vec3 env = skyAt(rw, 4.0 + ro * 3.5);
        env = mix(vec3(0.045, 0.040, 0.034), env, smoothstep(-0.12, 0.10, rw.y));
        float fr = 0.55 + 0.45 * pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 4.0);
        outgoingLight += env * vCol.rgb * fr * (1.0 - ro * 0.75) * 0.34;
      }
      #endif
      outgoingLight += vec3(1.0, 0.20, 0.022) * gHot * gHot * 3.4 * uFlick;
      if (vFx.z > 0.002) {                                              // gold catches the light of the first look
        vec3 gd = normalize(vViewPosition); float gl = pow(max(dot(normal, normalize(gd + vec3(0.2, 0.6, 0.1))), 0.0), 24.0);
        outgoingLight += (vCol.rgb * vec3(0.10, 0.065, 0.022) + vec3(1.1, 0.62, 0.16) * gl) * vFx.z * uFlick;
      }
      if (vFx.w > 0.002) outgoingLight += vec3(1.0, 0.62, 0.28) * pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 2.2) * vFx.w * (0.17 + 0.07 * sin(uTime * 3.2));
      #include <opaque_fragment>`);
    if (wild) wilder(must, soaked);
    if (soaked && !/uniform vec4 uWater;/.test(s.fragmentShader)) must('uniform sampler2DArray tSolid;', 'uniform vec4 uWater;\nuniform sampler2DArray tSolid;');
    if (low) return;
    must('gGloss = metal ?', 'tSolidRough = sN.z; gGloss = metal ?');
    must('vec3 gSpec = vec3(1.0);', 'vec3 gSpec = vec3(1.0); float tSolidRough = 0.5;');
  };
  m.customProgramCacheKey = () => key;
  m.name = `real:thing${low ? 'Low' : ''}`;
  return m;
}

/** The forest's share of the material above. */
function wilder(must, soaked) {
  must('bool metal = vLayer > 12.5 && vLayer < 13.5;', `bool metal = vLayer > 12.5 && vLayer < 13.5;
      if (!metal) {
        vec4 mn = texture2D(tMask, vW.xz * 0.31 + vW.y * vec2(0.17, 0.11)), mf = texture2D(tMask, vW.xz * 1.7 + vW.y * vec2(0.9, 0.7));
        float lum = dot(vCol.rgb, vec3(0.333));
        gMoss = smoothstep(0.30, 0.95, normalize(vWN).y + (sT.g - 0.2) * 0.5) * smoothstep(0.36, 0.62, mn.r * 0.6 + mn.g * 0.4 + (mf.g - 0.5) * 0.35) * smoothstep(0.10, 0.35, lum) * (vLayer > 13.5 && vLayer < 14.5 ? 0.35 : 1.0) * (vFx.z > 0.01 && abs(vLayer - 8.0) > 0.5 ? 0.0 : 1.0) * (1.0 - gChar);
        diffuseColor.rgb *= 0.76 * (vFx.z > 0.01 && abs(vLayer - 8.0) > 0.5 ? 0.22 : 1.0);      // wet; what shines from within swallows the light
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.030, 0.046, 0.012), vec3(0.085, 0.105, 0.030), mf.r) * (0.65 + 0.7 * sT.g), gMoss * 0.88);${soaked}
      }`);
  must('#include <lights_lambert_fragment>', 'if (!metal) gGloss *= mix(1.5, 0.25, gChar) * smoothstep(0.02, 0.30, dot(vCol.rgb, vec3(0.333)));          // wet, but coal stays dull\n#include <lights_lambert_fragment>');
  must('float gChar = 0.0, gHot = 0.0;', 'float gChar = 0.0, gHot = 0.0, gMoss = 0.0;');
  must('if (vFx.z > 0.002) {', `if (!metal && vFx.z > 0.002) {                                      // light from within: deep where one looks straight into it
        float into = max(dot(normal, normalize(vViewPosition)), 0.0);
        if (abs(vLayer - 8.0) < 0.5) outgoingLight += vec3(1.0, 0.42, 0.10) * vFx.z * vFx.z * 0.11 * smoothstep(0.16, 0.02, sT.g);      // living roots: in the furrows of the bark
        else {
          vec3 deep = pow(vCol.rgb / max(max(vCol.r, vCol.g), 0.3), vec3(1.9));
          outgoingLight += deep * (0.10 + 1.15 * into * into * into) * vFx.z * vFx.z * (0.9 + 0.1 * sin(uTime * 1.1 + vW.x * 3.0));
          outgoingLight += vec3(0.85, 0.80, 0.70) * pow(max(dot(normal, normalize(vec3(0.25, 0.62, 0.74))), 0.0), 60.0) * min(vFx.z * 2.0, 1.0) * 0.45;      // smooth as glass
          outgoingLight += vec3(0.30, 0.27, 0.22) * pow(1.0 - into, 4.0) * min(vFx.z * 3.0, 1.0) * 0.18;
        }
      }
      if (!metal) outgoingLight += vec3(0.30, 0.42, 0.60) * pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.5) * smoothstep(-0.1, 0.8, normalize(vWN).y) * 0.030 * (1.0 - 0.5 * gMoss) * (1.0 - 0.8 * gChar) * smoothstep(0.04, 0.3, dot(vCol.rgb, vec3(0.333)));
      if (metal && vFx.z > 0.002) {`);
}

export const withFx = (g) => { g.setAttribute('aFx', new THREE.BufferAttribute(new Uint8Array(g.getAttribute('position').count * 4), 4, true)); return g; };

// ───────────────────────────── a model that moves ─────────────────────────────

/** One mesh whose corners are turned into the world by the CPU, only while something moves. Pieces: parts of the model that move on their own. */
export class Mover {
  /** @param parts [{part, id}] `id` names all corners of a part; without it the numbers in the model count */
  constructor(parts, material, name, base) {
    const n = parts.reduce((s, p) => s + p.part.pos.length / 3, 0), ni = parts.reduce((s, p) => s + p.part.index.length, 0);
    const all = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), col: new Uint8Array(n * 4), dat: new Uint8Array(n * 4), index: new (n > 65535 ? Uint32Array : Uint16Array)(ni) };
    this.id = new Uint8Array(n);
    let v = 0, k = 0;
    for (const { part, id } of parts) {
      const c = part.pos.length / 3;
      all.pos.set(part.pos, v * 3); all.nor.set(part.nor, v * 3); all.uv.set(part.uv, v * 2); all.col.set(part.col, v * 4); all.dat.set(part.dat, v * 4);
      for (let i = 0; i < c; i++) this.id[v + i] = id ?? part.dat[i * 4 + 1];
      for (let i = 0; i < part.index.length; i++) all.index[k + i] = part.index[i] + v;
      v += c; k += part.index.length;
    }
    this.pos = all.pos.slice(); this.nor = all.nor.slice(); this.n = n; this.base = base.clone(); this.share = all.dat;
    this.used = [...new Set(this.id)]; this.mats = [];
    const g = withFx(baseGeometry(all, THREE.BufferGeometry));
    this.aPos = g.getAttribute('position').setUsage(THREE.DynamicDrawUsage); this.aNor = g.getAttribute('normal').setUsage(THREE.DynamicDrawUsage); this.fx = g.getAttribute('aFx'); this.col = g.getAttribute('aCol');
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = `real:${name}`; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false;
    this.pose(() => null);
    g.computeBoundingSphere(); this.r0 = g.boundingSphere.radius;
  }
  /** @param {(id:number) => THREE.Matrix4|null} fn place of a piece within the model (the matrix is copied at once) */
  pose(fn) {
    const M = this.mats;
    for (const id of this.used) { const m = fn(id); (M[id] ??= new THREE.Matrix4()).copy(this.base); if (m) M[id].multiply(m); }
    const { pos, nor, n } = this, P = this.aPos.array, N = this.aNor.array;
    for (let i = 0, o = 0; i < n; i++, o += 3) {
      const e = M[this.id[i]].elements, x = pos[o], y = pos[o + 1], z = pos[o + 2], a = nor[o], b = nor[o + 1], c = nor[o + 2];
      P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      N[o] = e[0] * a + e[4] * b + e[8] * c; N[o + 1] = e[1] * a + e[5] * b + e[9] * c; N[o + 2] = e[2] * a + e[6] * b + e[10] * c;
    }
    this.aPos.needsUpdate = this.aNor.needsUpdate = true;
  }
  /** Room for what flies further than the model at rest. */
  room(r) { this.mesh.geometry.boundingSphere.radius = this.r0 + r; return this; }
  /** Set one of the four extras of every corner (0…1), or by function of the corner. */
  extra(k, value) { const a = this.fx.array; for (let i = 0; i < this.n; i++) a[i * 4 + k] = 255 * clamp01(typeof value === 'function' ? value(i) : value); this.fx.needsUpdate = true; }
}

/** The same part for the other side. */
function mirrored(p) {
  const pos = p.pos.slice(), nor = p.nor.slice(), index = p.index.slice();
  for (let i = 0; i < pos.length; i += 3) { pos[i] = -pos[i]; nor[i] = -nor[i]; }
  for (let i = 0; i < index.length; i += 3) { const a = index[i]; index[i] = index[i + 1]; index[i + 1] = a; }
  return { ...p, pos, nor, index };
}

// ───────────────────────────── carved signs ─────────────────────────────

const SIGN_VERT = /* glsl */`
attribute vec3 aAt; attribute float aWho;                  // along, across, turn in the row · which stone
uniform float uK[10]; uniform float uFogDensity; varying vec3 vAt; varying float vK, vFog;
void main() { vAt = aAt; int w = int(aWho + 0.5); vK = uK[w]; vec4 mv = viewMatrix * vec4(position, 1.0); vFog = exp(-uFogDensity * uFogDensity * mv.z * mv.z); gl_Position = projectionMatrix * mv; }`;
const SIGN_FRAG = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;
#define FX_MAIN main
uniform float uTime; varying vec3 vAt; varying float vK, vFog;
float h(float x) { return fract(sin(x * 91.7) * 4375.5); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void FX_MAIN() {
  float d = abs(vAt.y), rough = (n1(vAt.x * 46.0 + vAt.z * 31.0) - 0.5) * 0.16;
  float cut = smoothstep(0.42, 0.26, d + rough), lip = smoothstep(0.62, 0.42, d + rough) - cut;
  float k = clamp(vK * 1.7 - vAt.z * 0.7, 0.0, 1.0);       // one sign after the other wakes
  float heat = k * (0.72 + 0.28 * n1(vAt.x * 9.0 - uTime * 1.6 + vAt.z * 17.0)), wide = exp(-d * d * 5.5) * k;
  vec3 c = mix(vec3(1.0, 0.10, 0.006), vec3(1.0, 0.32, 0.040), heat * smoothstep(0.32, 0.0, d + rough)) * heat * cut * 1.05 + vec3(1.0, 0.20, 0.015) * wide * 0.17;
  float a = cut * 0.80;
  c += vec3(0.10, 0.095, 0.088) * lip * step(vAt.y, 0.0) * 0.8;
  gl_FragColor = vec4(c * vFog, a * vFog); fxExtra = vec4(0.0, 0.0, 0.0, a * vFog);
}`;
/** Old signs of the lamp keepers, strokes on a field of 2 × 3. */
const SIGNS = [[[0, 0, 0, 3], [0, 3, 1.6, 2], [0, 1.7, 1.5, .7]], [[.8, 0, .8, 3], [.8, 3, 1.8, 2], [.8, 3, -.2, 2]], [[0, 0, 0, 3], [1.6, 0, 1.6, 3], [0, 2, 1.6, 1]], [[0, 0, 1.6, 3], [0, 3, 1.6, 0]], [[.2, 0, .2, 3], [.2, 3, 1.5, 2.2], [1.5, 2.2, .2, 1.4]],
  [[.8, 0, .8, 3], [0, 1.1, 1.6, 1.9]], [[.8, 0, .8, 2], [.8, 2, 0, 3], [.8, 2, 1.6, 3]], [[1.4, 0, .2, 1.5], [.2, 1.5, 1.4, 3]], [[.1, 0, .1, 2.2], [.1, 2.2, 1.5, 3], [1.5, 3, 1.5, .8]], [[.8, 0, 1.7, 1.5], [1.7, 1.5, .8, 3], [.8, 3, -.1, 1.5], [-.1, 1.5, .8, 0]]];

export class Carving {
  constructor() { this.p = []; this.at = []; this.who = []; this.ix = []; this.k = { value: new Array(10).fill(0) }; this.n = 0; }
  /** Stroke along points, w: half its width (or one for every point); `skin(x, y)` gives the place on the stone. */
  line(pts, w, turnAt, who, skin) {
    const from = this.p.length / 3; let along = turnAt * 5;
    pts.forEach(([x, y], i) => {
      const wide = w.length ? w[i] : w;
      const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      if (i) along += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
      for (const s of [-1, 1]) { this.p.push(...skin(x + nx * wide * s, y + ny * wide * s)); this.at.push(along, s, turnAt); this.who.push(who); }
      if (i) { const o = from + i * 2; this.ix.push(o - 2, o - 1, o + 1, o - 2, o + 1, o); }
    });
  }
  sign(k, cx, cy, h, w, turnAt, who, skin) {
    const s = h / 3;
    for (const [a, b, c, d] of SIGNS[Math.abs(Math.trunc(k)) % SIGNS.length]) { const pts = []; for (let i = 0; i <= 4; i++) pts.push([cx + (a + (c - a) * i / 4 - 0.8) * s, cy + (b + (d - b) * i / 4) * s]); this.line(pts, w, turnAt, who, skin); }
  }
  build(fog, { frag = SIGN_FRAG, uniforms = {} } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute('aWho', new THREE.Float32BufferAttribute(this.who, 1)); g.setIndex(this.ix);
    const m = new THREE.ShaderMaterial({ name: 'real:signs', uniforms: { uK: this.k, uTime: U.uTime, uFogDensity: fog, ...uniforms }, vertexShader: SIGN_VERT, fragmentShader: frag, transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const mesh = new THREE.Mesh(g, m); mesh.name = 'real:signs'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 1;
    return mesh;
  }
}

/** Depth of the front of a stone at (x, y), from its triangles. */
export function frontOf(part) {
  const { pos, index } = part;
  return (x, y) => {
    let best = -9;
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, x0 = pos[a], y0 = pos[a + 1], x1 = pos[b] - x0, y1 = pos[b + 1] - y0, x2 = pos[c] - x0, y2 = pos[c + 1] - y0, d = x1 * y2 - x2 * y1;
      if (Math.abs(d) < 1e-9) continue;
      const u = ((x - x0) * y2 - x2 * (y - y0)) / d, v = (x1 * (y - y0) - (x - x0) * y1) / d;
      if (u < -0.001 || v < -0.001 || u + v > 1.001) continue;
      best = Math.max(best, pos[a + 2] + u * (pos[b + 2] - pos[a + 2]) + v * (pos[c + 2] - pos[a + 2]));
    }
    return best;
  };
}

/** Colours that the light of the chapter asks for: loose stalks as pale as their stack, brass that stays golden under a blue sky, a barricade that reads against the sun. Once per file. */
function dye(parts) {
  if (parts.dyed) return;
  Object.defineProperty(parts, 'dyed', { value: true });
  for (const k of Object.keys(parts)) {
    const o = parts[k]?.solid; if (!o?.col) continue;
    const hay = /^(haystack|cart)/.test(k), fence = k === 'barricade';
    for (let i = 0; i < o.col.length; i += 4) {
      const c = o.col, layer = o.dat[i], put = (r, g, b) => { c[i] = Math.min(255, c[i] * r); c[i + 1] = Math.min(255, c[i + 1] * g); c[i + 2] = Math.min(255, c[i + 2] * b); };
      if (fence) put(1.55, 1.5, 1.42); else if (hay && layer === 5 && c[i] > c[i + 2] * 1.7) put(1.75, 1.75, 1.7); else if (layer === 13 && c[i] > c[i + 2] * 2.6) put(1.04, 0.84, 0.92);
    }
  }
}

// ───────────────────────────── the things ─────────────────────────────

export async function createObjects(ctx) {
  const { level, def, place, H, dirt, group } = ctx;
  const { parts } = await loadModels('objects.glb');
  dye(parts);
  const own = ctx.own ?? ((o) => o), objects = level.objects ?? {}, common = typeof ctx.parts === 'function' ? ctx.parts() ?? {} : ctx.parts ?? {};
  let tier = ctx.tier?.() ?? pilotTier();
  const low = () => ((FEATURES[tier]?.rockDetail ?? 1) > 0 ? 0 : 1);
  const second = def.id === 'ch02', away = ELSEWHERE[def.id] ?? [], wild = second || def.id === 'ch03';          // forest and fen: wet, mossy, small fires
  const mats = [own(thingMaterial(false, false, wild)), own(thingMaterial(true, false, wild))], mat = () => mats[low()];
  const of = (type) => (away.includes(type) ? [] : (def.props ?? []).filter((p) => p.type === type)), byId = (type) => (away.includes(type) ? [] : Object.values(objects).filter((o) => o.type === type && !away.includes(o.id)));
  const spot = (o) => place(o.x, o.y, o.z, o.yaw, o.scale ?? 1);
  const meshes = [], add = (mesh) => { group.add(mesh); meshes.push(mesh); own(mesh.geometry); return mesh; };
  const movers = [], mover = (list, name, o, reach = 80, base = spot(o)) => { const m = new Mover(list, mat(), name, base); add(m.mesh); m.o = o; m.reach = reach; movers.push(m); return m; };
  const steps = [];                                        // functions of (dt, camera distance test) that move something
  const flames = [], signs = new Carving(), fogDensity = { value: 0 };
  const watch = (o, key, m, run) => steps.push(run(o, key, m));
  const camAt = new THREE.Vector3(1e9, 0, 0), far = (o) => Math.hypot(o.x - camAt.x, o.z - camAt.z);
  /** Did the game skip its own movement (loaded checkpoint, scene passed over)? */
  const atOnce = (o, value) => { const c = o._channels?.[0]; return !c || Math.abs(c.v - (value ? 1 : 0)) < 0.02 || far(o) > NEAR_SNAP; };

  // ── what never moves, one mesh per 45 m, loose stalks and other small matter only near by
  const cells = new Map(), fineCells = new Map();
  const cell = (map, size, x, z) => { const k = `${size > 40 ? 0 : Math.floor(x / size)}:${Math.floor(z / size)}`; if (!map.has(k)) map.set(k, { merge: new Merge(), x: 0, z: 0, n: 0 }); const c = map.get(k); c.x += x; c.z += z; c.n++; return c.merge; };
  function stand(name, x, y, z, yaw = 0, s = 1, opt) {
    if (!parts[name]) return;
    cell(cells, 45, x, z).add(parts[name].solid, place(x, y, z, yaw, s), opt);
    if (parts[`${name}_fine`]) cell(fineCells, 16, x, z).add(parts[`${name}_fine`].solid, place(x, y, z, yaw, s), opt);
  }
  const foot = (x, z, r) => { let y = H(x, z); for (let a = 0; a < 6.2; a += 0.785) y = Math.min(y, H(x + Math.cos(a) * r, z + Math.sin(a) * r)); return y; };
  /** Lies on the ground wherever that goes. */
  const drape = (x, y, z, from = 0.25) => ({ warp: (q, ly) => { const k = clamp01(1 - (ly - from) / 0.6); if (k > 0) q.y += (H(q.x, q.z) - H(x, z)) * k; } });
  for (const p of of('haystack')) { const [x, z] = p.at, y = H(x, z); stand(`haystack${p.variant === 1 ? 1 : 0}`, x, y, z, p.rot ?? x * 7.1, p.scale ?? 1, drape(x, y, z, 0.4)); dirt?.push({ x, z, r: 3.0, k: 0.55 }); }
  for (const p of of('boat')) { const [x, z] = p.at; cell(cells, 45, x, z).add(parts.boat1.solid, new THREE.Matrix4().compose(new THREE.Vector3(x, foot(x, z, 0.6) - 0.02, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.03, p.rot ?? 0, 0.36, 'YXZ')), new THREE.Vector3(1, 1, 1))); dirt?.push({ x, z, r: 2.4, k: 0.5 }); }

  // ── the small furniture of the way: models of the landscape, on its places
  const common1 = (name, m, opt) => { if (common[name]) cell(cells, 45, m.elements[12], m.elements[14]).add(common[name].solid, m, opt); };
  const lowest = (p) => { const y = H(...p.at); let d = 0; for (const a of [0, 1.57, 3.14, 4.71]) d = Math.min(d, H(p.at[0] + Math.cos(a) * 0.6, p.at[1] + Math.sin(a) * 0.6) - y); return y + d; };
  const beside = (p, lx, y, lz, yaw, s, tilt = 0) => { const c = Math.cos(p.rot ?? 0), q = Math.sin(p.rot ?? 0); return new THREE.Matrix4().compose(new THREE.Vector3(p.at[0] + lx * c + lz * q, lowest(p) + y, p.at[1] - lx * q + lz * c), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, (p.rot ?? 0) + yaw, 0, 'YXZ')), new THREE.Vector3(s, s, s)); };
  for (const p of of('signpost')) { common1('signpost', place(p.at[0], H(...p.at), p.at[1], p.rot ?? 0)); dirt?.push({ x: p.at[0], z: p.at[1], r: 1.3, k: 0.4 }); }
  for (const p of of('barrel')) { common1(`barrel${p.variant ? 1 : 0}`, beside(p, 0, 0, 0, 0, 1)); if (p.variant === 2) common1('barrel0', beside(p, 0.30, 0.34, -0.80, 0.5, 0.9, Math.PI / 2)); }
  for (const p of of('crate')) { common1(`crate${p.variant ? 1 : 0}`, beside(p, 0, 0, 0, 0, 1)); if (p.variant === 2) common1('crate0', beside(p, -0.55, 0, 0.75, 0.6, 0.72)); }
  // what the traders have not yet unpacked stands close at the sides of their stalls, where nobody walks
  for (const p of of('market_stall')) {
    const k = p.variant ?? 0, s = k % 2 ? -1 : 1;
    common1('crate0', beside(p, 1.62 * s, 0, -0.42, 0.25, 0.82)); common1('crate1', beside(p, 1.60 * s, 0, 0.36, -0.5 + k, 0.58)); common1('barrel0', beside(p, -1.62 * s, 0, -0.30, k * 2.1, 0.86)); if (k !== 1) common1('barrel1', beside(p, -1.60 * s, 0, 0.42, k + 1, 0.66));
  }
  for (const p of of('fence')) {
    const [x1, z1] = p.from, [x2, z2] = p.to, len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 2.2)), yaw = Math.atan2(x2 - x1, z2 - z1); let last = null, k = x1 * 3.7 + z1;
    const rnd = () => hash(k++ * 1.31), zAxis = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t, post = new THREE.Vector3(x, H(x, z), z);
      common1(`post${i % 2}`, place(x, post.y, z, yaw + (rnd() - 0.5) * 0.5));
      if (last) for (const h of [0.44, 0.88]) {
        const gone = rnd(); if (gone < 0.05) continue;                    // a rail is missing here and there, one hangs down
        const a = last.clone(), b = post.clone(), side = 0.09 * (i % 2 ? 1 : -1);
        a.y += h + (rnd() - 0.5) * 0.08; b.y += (gone < 0.10 ? 0.1 : h) + (rnd() - 0.5) * 0.08; a.x += Math.cos(yaw) * side; b.x += Math.cos(yaw) * side; a.z -= Math.sin(yaw) * side; b.z -= Math.sin(yaw) * side;
        const dir = b.clone().sub(a), L = dir.length();
        common1(`rail${Math.floor(rnd() * 3)}`, new THREE.Matrix4().compose(a.addScaledVector(dir, -0.06), new THREE.Quaternion().setFromUnitVectors(zAxis, dir.clone().divideScalar(L)), new THREE.Vector3(1.05, 1.05, L * 1.12)));
      }
      last = post;
    }
  }

  // ── gates
  for (const o of byId('gate')) {
    stand('gate', o.x, o.y, o.z, o.yaw, o.scale ?? 1);
    dirt?.push({ x: o.x, z: o.z, r: 5.5, k: 0.9 });
    const m = mover([{ part: parts.gate_leaf.solid, id: 0 }, { part: mirrored(parts.gate_leaf.solid), id: 1 }], `gate:${o.id}`, o, 130);
    const set = (a, b, lift) => m.pose((id) => (id ? turn(2.3, 0.02 + lift, 0, 0, -b, 0) : turn(-2.3, 0.02 + lift, 0, 0, a, 0)));
    // Two tons of oak: a jolt when the bar is drawn, a slow start, and the leaves sway back a hand's breadth from the wall.
    const swing = (t) => 1.72 * (0.018 * smooth(0, 0.10, t) + 0.982 * smooth(0.22, 1.85, t) ** 1.25) - (t > 1.75 ? 0.055 * Math.exp(-(t - 1.75) * 3.2) * Math.abs(Math.sin((t - 1.75) * 5.2)) : 0);
    watch(o, 'open', m, () => {
      let was = null, t = 9, dir = 1;
      return (dt) => {
        const on = !!o.state.open;
        if (on !== was) { t = was === null || atOnce(o, on) ? 9 : 0; dir = on ? 1 : -1; was = on; if (t) { const a = on ? 1.72 : 0; set(a, a, 0); } }
        if (t >= 4) return;
        t += dt;
        const a = dir > 0 ? swing(t) : 1.72 * (1 - smooth(0, 1.7, t)), b = dir > 0 ? swing(t - 0.13) : a;
        set(t >= 4 ? (dir > 0 ? 1.72 : 0) : a, t >= 4 ? (dir > 0 ? 1.72 : 0) : Math.max(0, b), 0.006 * Math.sin(t * 40) * Math.exp(-t * 3));
      };
    });
  }

  // ── lever
  for (const o of byId('lever')) {
    stand('lever_base', o.x, o.y, o.z, o.yaw);
    dirt?.push({ x: o.x, z: o.z, r: 2, k: 0.7 });
    const m = mover([{ part: parts.lever_arm.solid, id: 0 }], `lever:${o.id}`, o, 60), set = (a) => m.pose(() => turn(0, 0.62, 0, a, 0, 0));
    watch(o, 'on', m, () => {
      let was = null, t = 9;
      return (dt) => {
        const on = !!o.state.on, a0 = on ? -0.62 : 0.62;
        if (on !== was) { t = was === null || atOnce(o, on) ? 9 : 0; was = on; if (t) set(-a0); }
        if (t > 1.4) return;
        t += dt;
        // it sticks, gives way, drops against its stop and trembles
        const k = 0.06 * smooth(0, 0.12, t) + 0.94 * smooth(0.10, 0.46, t) ** 1.6;
        set(t > 1.4 ? -a0 : a0 * (1 - 2 * k) + (t > 0.46 ? Math.sign(a0) * 0.05 * Math.exp(-(t - 0.46) * 7) * Math.abs(Math.sin((t - 0.46) * 24)) : 0));
      };
    });
  }

  // ── chests
  for (const o of byId('chest')) {
    const v = o.def?.loot?.item ? 1 : 0;
    dirt?.push({ x: o.x, z: o.z, r: 1.6, k: 0.6 });
    const m = mover([{ part: parts[`chest${v}_base`].solid, id: 0 }, { part: parts[`chest${v}_lid`].solid, id: 1 }], `chest:${o.id}`, o, 60);
    const gold = m.share, set = (a) => m.pose((id) => (id ? turn(0, 0.5078, -0.2982, -a, 0, 0) : null));
    watch(o, 'open', m, () => {
      let was = null, t = 99;
      return (dt) => {
        const on = !!(o.state.open ?? o.state.opened);
        if (on !== was) { t = was === null || atOnce(o, on) ? 99 : 0; was = on; if (t) { set(on ? 1.85 : 0); m.extra(2, 0); } }
        if (t > 12) return;
        t += dt;
        const k = smooth(0.12, 0.95, t);
        if (t < 2.2) set(on ? 1.85 * k + 0.07 * smooth(0, 0.12, t) * (1 - k) - (t > 0.9 ? 0.09 * Math.exp(-(t - 0.9) * 4) * Math.abs(Math.sin((t - 0.9) * 8)) : 0) : 1.85 * (1 - k));
        const g = on ? smooth(0.15, 1.0, t) * (1 - smooth(5, 12, t) * 0.8) : 0;
        m.extra(2, (i) => (gold[i * 4 + 1] === 255 ? g : 0));
      };
    });
  }

  // ── barricade
  for (const o of byId('barricade')) {
    const w = o.def?.width ?? 7, part = INSTEAD[o.id] ?? parts.barricade.solid, base = place(o.x, o.y, o.z, o.yaw, [w / 7, 1, 1]);
    dirt?.push({ x: o.x, z: o.z, r: 5, k: 0.85 });
    const m = mover([{ part }], `barricade:${o.id}`, o, 90, base).room(5), mid = {}, count = {};
    for (let i = 0; i < m.n; i++) { const id = m.id[i], c = (mid[id] ??= [0, 0, 0]); for (let k = 0; k < 3; k++) c[k] += m.pos[i * 3 + k]; count[id] = (count[id] ?? 0) + 1; }
    const back = new THREE.Matrix4(), fly = {};
    for (const id of m.used) {
      const c = mid[id].map((x) => x / count[id]), r = (k) => hash(id * 7.3 + k) * 2 - 1, side = c[0] < 0 ? -1 : 1;
      let long = [0, 0, 0], far2 = 0, thick = 0;             // the long way of a beam decides how it comes to rest
      for (let i = 0; i < m.n; i++) if (m.id[i] === id) { const d = [0, 1, 2].map((k) => m.pos[i * 3 + k] - c[k]), l = Math.hypot(...d); if (l > far2) { far2 = l; long = d.map((q) => q / l); } }
      for (let i = 0; i < m.n; i++) if (m.id[i] === id) { const d = [0, 1, 2].map((k) => m.pos[i * 3 + k] - c[k]), a = d[0] * long[0] + d[1] * long[1] + d[2] * long[2]; thick = Math.max(thick, Math.sqrt(Math.max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - a * a))); }
      // torn to both sides, away from the middle of the road; long pieces end flat on the ground
      const to = [side * (1.5 + Math.min(far2, 2.7) * 0.92 + 1.3 * hash(id * 3.1)) + c[0] * 0.22, 0, c[2] * 0.6 + r(2) * 1.6];        // the middle of the road is free
      const flat = Math.hypot(long[0], long[2]) > 0.02 ? new THREE.Vector3(long[0], 0, long[2]).normalize().applyAxisAngle(UP, r(3) * 0.8) : new THREE.Vector3(1, 0, 0);
      const world = _p.set(to[0], 0, to[2]).applyMatrix4(base), ground = H(world.x, world.z) - o.y, q1 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...long), flat), tip = 0.5 * far2 * (H(...((v3) => [v3.x, v3.z])(new THREE.Vector3(to[0], 0, to[2]).addScaledVector(flat, far2).applyMatrix4(base))) - H(world.x, world.z)) / Math.max(far2, 0.1);
      q1.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-flat.z, 0, flat.x), -Math.atan2(tip * 2, far2)));
      fly[id] = { c, to: [to[0], ground + thick * (far2 > 0.5 ? 0.72 : 0.8), to[2]], q1, spin: [r(4) * 3, r(5) * 2, r(6) * 3], wait: 0.02 + 0.16 * hash(id * 5.7) + Math.abs(c[0]) * 0.03, air: 0.62 + 0.28 * hash(id * 9.1), up: 0.7 + 0.9 * hash(id * 2.3) };
    }
    const qa = new THREE.Quaternion(), qs = new THREE.Quaternion(), set = (t) => m.pose((id) => {
      const f = fly[id], k = clamp01((t - f.wait) / f.air); if (k <= 0) return null;
      const over = t - f.wait - f.air, hop = over > 0 && over < 0.34 ? 0.13 * Math.sin(over / 0.34 * Math.PI) * f.up : 0, e = 1 - (1 - k) ** 1.6, x = f.c[0] + (f.to[0] - f.c[0]) * e, z = f.c[2] + (f.to[2] - f.c[2]) * e;
      const y = f.c[1] + (f.to[1] - f.c[1]) * k * k + f.up * 4 * k * (1 - k) * 0.55 + hop;
      qa.identity().slerp(f.q1, smooth(0, 1, k)); const w1 = Math.sin(k * Math.PI) * 0.5; qs.setFromEuler(_e.set(f.spin[0] * w1, f.spin[1] * w1, f.spin[2] * w1, 'YXZ')); qa.premultiply(qs);
      return back.compose(_p.set(x, y, z), qa, _s.set(1, 1, 1)).multiply(_r.makeTranslation(-f.c[0], -f.c[1], -f.c[2]));
    });
    watch(o, 'broken', m, () => {
      let was = null, t = 9;
      return (dt) => {
        const on = !!o.state.broken;
        if (on !== was) { t = was === null || atOnce(o, on) ? 9 : 0; was = on; if (t) { if (on) set(9); else m.pose(() => null); } }
        if (t > 2 || !on) return;
        t += dt; set(t > 2 ? 9 : t);
      };
    });
  }

  // ── fires in bowls, the fire of the feast
  /** Wood and coal of one fire. heat: how far it has burnt; glow: whether it burns now. */
  function burner(o, part, name, reach, burn = 7) {
    const m = mover([{ part, id: 0 }], name, o, reach), share = m.share, ember = m.col.array.slice();
    let was = null, char = 0, glow = 0, shown = -1;
    const show = () => {
      const key = Math.round(char * 90) + Math.round(glow * 40) * 1000; if (key === shown) return; shown = key;
      const c = m.col.array, f = m.fx.array;
      for (let i = 0; i < m.n; i++) {
        const s = share[i * 4 + 1] / 255; if (s > 0) { const k = clamp01(char * 1.7 - (1 - s)); f[i * 4] = 255 * k; f[i * 4 + 1] = 255 * k * glow; }
        if (ember[i * 4 + 3]) c[i * 4 + 3] = ember[i * 4 + 3] * 0.62 * glow * clamp01(char * 2.2);
      }
      m.fx.needsUpdate = m.col.needsUpdate = true;
    };
    steps.push((dt) => {
      const on = !!o.state.lit;
      if (on !== was) { if (was === null || atOnce(o, on)) { char = on || was ? 1 : 0; glow = on ? 1 : 0; } else if (!on) G.fx?.burst?.('smoke', new THREE.Vector3(o.x, o.y + 1.5, o.z), { count: 10, scale: 0.8 }); was = on; }
      char = on ? Math.min(1, char + dt / burn) : char; glow = on ? Math.min(1, glow + dt / 1.4) : Math.max(0, glow - dt / 5);
      show();
    });
    return m;
  }
  /** Tell effects.js how this fire burns; the amplitude follows the game's state with a flame that has to spread first. */
  function hearth(o, y, h, set, more = {}) {
    let was = null, k = 0;
    steps.push((dt) => { const on = !!o.state.lit; if (on !== was) { if (was === null || atOnce(o, on)) k = on ? 1 : 0; was = on; } k = on ? Math.min(1, k + dt / (more.catch ?? 3)) : Math.max(0, k - dt / 0.8); entry.k = k; });
    const entry = { x: o.x, y: o.y + y, z: o.z, h, r: 1.6, k: 0, set, amp: () => entry.k > 0 ? 0.25 + 0.75 * entry.k : 0, grow: () => 0.30 + 0.70 * smooth(0, 1, entry.k), ...more };
    hearths.push(entry); hearths.version = (hearths.version ?? 0) + 1;
    flames.push({ x: o.x, y: o.y + y + 0.4, z: o.z, strength: h * 1.3, lit: () => !!o.state.lit });
    return entry;
  }
  const RING = (n, r, size, tall = 1) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * TAU + 0.7) * r, Math.cos(i / n * TAU + 0.7) * r, size * (0.86 + 0.28 * hash(i + 3)), tall, hash(i * 1.7 + 0.3)]);
  const BOWL = [[0, 0, 1.45, 1, 0], ...RING(4, 0.24, 0.95, 0.95)], FEAST = [[0, 0, 2.1, 1.05, 0], [0.16, -0.12, 1.7, 1, 0.41], ...RING(5, 0.40, 1.15, 0.95)], CAMP = [[0, 0, 2.0, 1.05, 0], [0.13, -0.10, 1.6, 1, 0.41], ...RING(6, 0.46, 1.05, 0.95)];
  for (const o of byId('brazier')) {
    const brass = o.id === 'hauslicht', v = brass ? 2 : (o.def?.variant ?? 0) % 2;
    stand(`brazier${v}`, o.x, o.y, o.z, o.yaw, o.scale ?? 1);
    dirt?.push({ x: o.x, z: o.z, r: 2.6, k: 0.75 });
    burner(o, parts[`brazier${v}_burn`].solid, `bowl:${o.id}`, 45);
    hearth(o, 1.30, 1.75, BOWL, { catch: 2.4, smoke: 0.5 });
  }
  for (const o of byId('campfire')) {
    cell(cells, 45, o.x, o.z).add(parts.fest.solid, spot(o), drape(o.x, o.y, o.z, 0.5));
    dirt?.push({ x: o.x, z: o.z, r: 4.8, k: 1 });
    burner(o, parts.fest_burn.solid, `feast:${o.id}`, 70, 11);
    hearth(o, 0.12, wild ? 1.95 : 2.6, wild ? CAMP : FEAST, { low: true, catch: 5, smoke: wild ? 1.0 : 1.4, embers: 1.8 });
  }

  ctx.kit = { parts, burner, hearth, signs: Carving };          // for the things of the chapter: its fires burn like these

  // ── the great fire of the beacon (its tower, bowl and laid wood belong to the village; here is what burns)
  const blazes = [];
  for (const o of byId('beacon')) {
    const k1 = o.scale ?? 1, wood = burner(o, parts.beacon_burn.solid, `beacon:${o.id}`, 400, 12);
    const blaze = createGreatFire({ x: o.x, y: o.y + 6.9 * k1, z: o.z, scale: k1 * 1.3, own }); group.add(blaze.group); blazes.push(blaze); o.blaze = blaze;
    hearths.push({ x: o.x, y: o.y + 7.2, z: o.z, h: 7, r: 3, set: [], amp: () => blaze.light, grow: () => 1, smoke: 0, embers: 0 }); hearths.version = (hearths.version ?? 0) + 1;
    flames.push({ x: o.x, y: o.y + 9, z: o.z, strength: 9, lit: () => !!o.state.lit && blaze.light > 0 });
    let was = null;
    steps.push((dt, camera) => {
      const on = !!o.state.lit;
      if (on !== was) { blaze.set(on, was === null || atOnce(o, on)); was = on; }
      blaze.update(dt, camera); wood.mesh.visible = on && blaze.light > 0;
    });
    stack(o);
  }

  /** The wood Milo stacks: log by log beside him. */
  function stack(o) {
    const beat = findStack(def), at = beat ? { x: beat.at[0], z: beat.at[1] } : { x: o.x - 4, z: o.z - 5 };
    const dx = o.x - at.x, dz = o.z - at.z, l = Math.hypot(dx, dz) || 1, px = at.x + dx / l * 1.5, pz = at.z + dz / l * 1.5, yaw = Math.atan2(dx, dz) + 0.25, y = foot(px, pz, 0.7), me = { x: px, z: pz };
    stand('pile_rack', px, y, pz, yaw);
    const m = mover([{ part: parts.pile.solid }], 'pile', me, 60, place(px, y, pz, yaw)), last = Math.max(...m.used), g = m.mesh.geometry, ix = g.index.array, ends = [0];
    for (let i = 0; i < ix.length; i++) { const id = m.id[ix[i]]; for (let k = ends.length; k <= id; k++) ends[k] = 0; ends[id] = i + 1; }
    let done = 0, shown = -1, falls = -1, t = 0, first = true;
    steps.push((dt) => {
      const j = G.halfling?.job, busy = j?.kind === 'channel' && Math.hypot(j.x - at.x, j.z - at.z) < 3.5;
      if (busy) done = Math.max(done, clamp01(j.t / j.dur));
      if (o.state.lit || G.script?.checkpoint?.id === 'cp_gipfel') done = 1;
      const n = Math.min(last, Math.floor(done * last * 1.04));
      if (n !== shown) { falls = first || n - shown > 2 ? -1 : n; t = 0; shown = n; first = false; g.setDrawRange(0, n ? ends[n] : 0); if (falls < 0) m.pose(() => null); }
      if (falls < 0) return;
      t += dt; const k = clamp01(t / 0.32), h = 0.5 * (1 - k * k) + (t > 0.32 ? 0.03 * Math.exp(-(t - 0.32) * 9) * Math.abs(Math.sin((t - 0.32) * 22)) : 0);
      m.pose((id) => (id === falls ? turn(0.10 * (1 - k), h, 0.15 * (1 - k), 0.25 * (1 - k), 0.12 * (1 - k), 0) : null));
      if (t > 0.9) { falls = -1; m.pose(() => null); }
    });
  }

  // ── lorestones
  for (const o of byId('lorestone')) {
    const v = textHash(o.id) % 2, part = parts[`lorestone${v}`].solid, base = spot(o);
    stand(`lorestone${v}`, o.x, o.y, o.z, o.yaw, o.scale ?? 1);
    const who = signs.n++, front = frontOf(part), skin = (x, y) => new THREE.Vector3(x, y, front(x, y) + 0.009).applyMatrix4(base).toArray();
    const seed = textHash(o.id); let n = 0;
    for (let row = 0; row < 3; row++) { const c = 3 + (row % 2) + 1; for (let k = 0; k < c; k++) signs.sign((seed >> (n * 2)) + n * 3, (k - (c - 1) / 2) * 0.205, 1.06 - row * 0.30, 0.20, 0.018, (3 + n++) / 17, who, skin); }
    for (let k = 0; k < 9; k++) { const p = []; for (let i = 0; i <= 4; i++) { const a = (k + i / 4 * 0.78) / 9 * TAU; p.push([Math.cos(a) * 0.19, 1.62 + Math.sin(a) * 0.19]); } signs.line(p, 0.018, k / 40, who, skin); }
    for (const s of [-1, 1]) signs.line(Array.from({ length: 7 }, (_, i) => { const u = i / 6; return [s * 0.075 * Math.sin(u * 3.14) ** 0.8, 1.52 + u * 0.22]; }), 0.016, 0.1, who, skin);      // the old flame
    let k = o.state.read ? 1 : 0;
    steps.push((dt) => { k = o.state.read ? Math.min(1, k + dt / 2.6) : 0; const chosen = G.player?.interactTarget === o; signs.k.value[who] += ((o.state.read ? 0.32 + 0.68 * k : chosen ? 0.38 : 0.10) - signs.k.value[who]) * Math.min(1, dt * 5); });
  }
  const signMesh = signs.p.length ? add(signs.build(fogDensity)) : null;

  // ── carts: those that stay go with the ground, the one that rolls is its own
  for (const o of byId('cart')) {
    const v = (o.def?.variant ?? 0) % 3, tilt = v === 2 ? 0.16 : 0, rolls = JSON.stringify(def.script ?? def.beats ?? []).includes(`"${o.id}"`);
    dirt?.push({ x: o.x, z: o.z, r: 2.6, k: 0.5 });
    if (!rolls) { stand(`cart${v}`, o.x, o.y, o.z, o.yaw, o.scale ?? 1, tilt ? lean(o, tilt) : undefined); continue; }
    const m = mover([{ part: parts[`cart${v}`].solid }], `cart:${o.id}`, o, 90).room(1); let x = o.x, z = o.z, yaw = o.yaw, way = 0;
    steps.push(() => {
      const d = Math.hypot(o.x - x, o.z - z); if (d < 1e-4 && Math.abs(o.yaw - yaw) < 1e-4) return;
      const along = (o.x - x) * Math.sin(o.yaw) + (o.z - z) * Math.cos(o.yaw); way += along; x = o.x; z = o.z; yaw = o.yaw;
      m.base.copy(spot(o)); const shake = 0.004 * Math.sin(way * 21);
      m.pose((id) => (id === 1 || id === 2 ? _r.makeTranslation(0, 0.6, -0.2).multiply(_m.makeRotationX(way / 0.62)).multiply(new THREE.Matrix4().makeTranslation(0, -0.6, 0.2)) : turn(0, shake, 0, shake * 2, 0, shake)));
      m.mesh.geometry.computeBoundingSphere();
    });
  }
  /** A cart that lost its wheel leans over; the wheel itself (it lies beside, further out) stays flat. */
  function lean(o, a) {
    const back = spot(o).clone().invert(), fore = spot(o).clone(), v = new THREE.Vector3(), ca = Math.cos(a), sa = Math.sin(a);
    return { warp: (q) => { v.copy(q).applyMatrix4(back); if (v.x > 1.25 && v.y < 0.4) { q.y += H(q.x, q.z) - o.y; return; } const x = v.x + 0.98, y = v.y; v.x = x * ca + y * sa - 0.98; v.y = -x * sa + y * ca; q.copy(v.applyMatrix4(fore)); } };
  }

  // ── Grete's good pot, by the stones of the feast
  if (!wild) for (const o of byId('campfire')) if (parts.pot) { const x = o.x - 1.15, z = o.z + 0.55; stand('pot', x, H(x, z), z, 0.7, 1.15); }

  // ── put the cells together
  const statics = [...cells.values()].map((c) => add(c.merge.build(mat(), 'things')));
  const fine = [...fineCells.values()].map((c) => { const mesh = add(c.merge.build(mat(), 'thingsFine')); mesh.castShadow = false; return { mesh, x: c.x / c.n, z: c.z / c.n }; });
  for (const s of [...statics, ...fine.map((f) => f.mesh)]) withFx(s.geometry);

  // ── arrows, warnings, markers
  const shots = parts.arrow ? createProjectileLook({ parts, material: (low2) => own(thingMaterial(low2, true)), low, group, own }) : null;
  const plain = restyleWarnings();

  // ── every picture
  let chosen = null;
  function update(dt, camera) {
    camAt.copy(camera.position); fogDensity.value = G.scene?.fog?.density ?? 0;
    for (const m of movers) m.mesh.visible = far(m.o) < m.reach;
    for (const f of steps) f(dt, camera);
    for (const f of fine) f.mesh.visible = Math.hypot(f.x - camAt.x, f.z - camAt.z) < 24;
    // what the button would use gets a warm edge
    const t = G.state === 'playing' ? G.player?.interactTarget ?? null : null;
    if (t !== chosen) { for (const m of movers) if (m.o === chosen || m.o === t) m.extra(3, m.o === t && t ? 1 : 0); chosen = t; }
    shots?.update(dt, camera);
  }
  update(0, { position: new THREE.Vector3(1e6, 0, 0) });
  return {
    types: OBJECT_TYPES.filter((t) => !away.includes(t)), flames, update, movers, blazes, shots,
    /** After a change of tier. */
    setTier(name) { tier = name ?? pilotTier(); const m = mat(); for (const s of [...statics, ...fine.map((f) => f.mesh), ...movers.map((x) => x.mesh)]) s.material = m; shots?.setTier(); for (const b of blazes) b.setTier(); },
    dispose() { plain(); shots?.dispose(); hearths.length = 0; hearths.version = (hearths.version ?? 0) + 1; for (const m of meshes) m.removeFromParent(); for (const b of blazes) b.dispose(); void signMesh; },
  };
}

/** The scene in which Milo stacks wood (a `defend` beat with the task "repair"). */
function findStack(def) {
  let hit = null;
  const look = (x) => { if (hit || !x || typeof x !== 'object') return; if (x.do === 'defend' && x.task === 'repair' && Array.isArray(x.at)) { hit = x; return; } for (const k in x) look(x[k]); };
  look(def.script ?? def.beats); return hit;
}
