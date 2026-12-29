// Realistic four-legged bodies (Fahlwolf, Grauzahn; files made by tools/build_wolf.py). Same outer shape as RealBody of realCharacter.js,
// which loads this module for every entry of BODIES with kind 'beast'. The game's figure stays the invisible driver: its clips move trunk,
// neck, jaw and whatever paw they lift; everything else is an animal's own: gaits whose paws stand still on the real ground, shoulder blades,
// a spine that bends in the gallop, a head that watches its prey, ears, lips, tail, mane, and a fall that ends on the ground.
//   body.calm(k)     0 … 1: the cold light leaves the eyes, below it they are brown (end of the chapter); the ridge goes out with it
//   body.vary({ size, tint, cracks })   the look of one wolf of the pack; everybody gets his own when he appears
//   body.motion.partner / partnerT      somebody to look at (cutscenes)     body.lookAt   a place to look at
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { loadAsset, clone } from './glb.js';
import { createRealMaterial } from './realMaterials.js';
import { bodies } from './realCharacter.js';

const DEG = Math.PI / 180, FAR = 26, SHUT = 0.10;                        // SHUT: the mouth is built open by this angle (build_wolf.py)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const frac = (v) => v - Math.floor(v), near180 = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

/** Joints in the order they are worked out; the trunk first. */
const JOINTS = ['hips', 'loin', 'spine', 'chest', 'neck', 'neck2', 'head', 'jaw', 'tail1', 'tail2', 'tail3', 'tail4', 'earL', 'earR', 'eyeL', 'eyeR',
  ...['L', 'R'].flatMap((s) => [`fBlade${s}`, `fUpper${s}`, `fLower${s}`, `fPaw${s}`, `fToe${s}`]), ...['L', 'R'].flatMap((s) => [`hUpper${s}`, `hLower${s}`, `hFoot${s}`, `hToe${s}`])];
const IX = Object.fromEntries(JOINTS.map((n, i) => [n, i])), { hips: HIPS, loin: LOIN, spine: SPINE, chest: CHEST, neck: NECK, neck2: NECK2, head: HEAD, jaw: JAW, tail1: TAIL } = IX;
/** Legs: joints from the top, does it stand in front, side, the driver's joints. `bend` = the side to which elbow or knee points. */
const LEGS = [['f', 'L'], ['f', 'R'], ['h', 'L'], ['h', 'R']].map(([k, s]) => ({
  front: k === 'f', side: s === 'L' ? 1 : -1, bend: k === 'f' ? -1 : 1, blade: k === 'f' ? IX[`fBlade${s}`] : -1,
  a: IX[`${k}Upper${s}`], b: IX[`${k}Lower${s}`], c: IX[k === 'f' ? `fPaw${s}` : `hFoot${s}`], d: IX[`${k}Toe${s}`],
  drive: [k === 'f' ? 'chest' : 'hips', `${k}Upper${s}`, `${k}Lower${s}`, k === 'f' ? `fPaw${s}` : `hFoot${s}`], sole: k === 'f' ? [0, -0.075, 0.055] : [0, -0.245, 0.085] }));
/** Moments of touchdown (front left, front right, hind left, hind right) and share of the stride on the ground. */
const GAITS = { walk: { at: [0.27, 0.77, 0.02, 0.52], duty: 0.64 }, trot: { at: [0.0, 0.5, 0.5, 0.0], duty: 0.46 }, run: { at: [0.62, 0.50, 0.0, 0.13], duty: 0.30 } };
const LOCO = /^(idle|walk|run|special2)$/, LIFTS = /^(attack2|attack3|special3)$/;          // clips in which paws leave the ground on purpose

// ── what all bodies of one file share ──

/** @returns {Promise<BeastTemplate>} */
export async function prepareBody(id, def) { return new BeastTemplate(id, def, await loadAsset(def.file)); }
export const createBody = (character, tpl) => new BeastBody(character, tpl);

class BeastTemplate {
  constructor(id, def, asset) {
    this.id = id; this.def = { ...def, ash: true }; this.scene = asset.scene; this.bytes = asset.bytes;
    this.scene.updateMatrixWorld(true);
    this.joints = {}; this.skins = []; this.chains = []; this.cloth = [];
    this.scene.traverse((o) => { if (o.isSkinnedMesh) this.skins.push(o); if (o.name) this.joints[o.name] ??= o; });
    for (const n of JOINTS) if (!this.joints[n]) throw new Error(`joint "${n}" is missing`);
    this.place = JOINTS.map((n) => new THREE.Vector3().setFromMatrixPosition(this.joints[n].matrixWorld));
    this.parent = JOINTS.map((n) => { let p = this.joints[n].parent; while (p && !(p.name in IX)) p = p.parent; return p ? IX[p.name] : -1; });
    this.local = JOINTS.map((n, i) => (this.parent[i] < 0 ? this.place[i].clone() : this.place[i].clone().sub(this.place[this.parent[i]])));
    /** What the cameras and the shade under the bodies ask for in the order of the human joints: hips 0, chest 2, head 4, soles 15 and 18. */
    this.rest = Array.from({ length: 19 }, () => this.place[CHEST]);
    this.rest[0] = this.place[HIPS]; this.rest[4] = this.place[HEAD]; this.rest[15] = this.rest[18] = this.place[IX.fToeL];
    this.toe = 0.075; this.heel = -0.035;
    this.triangles = this.skins.reduce((n, m) => n + m.geometry.index.count / 3, 0);
    this.measure();
  }
  /** Outermost points of the flesh per joint: a lying body touches the ground with one of them. */
  measure() {
    const ways = [], far = JOINTS.map(() => []), v = new THREE.Vector3(), si = new THREE.Vector4(), sw = new THREE.Vector4();
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) ways.push(new THREE.Vector3(x, y, z).normalize());
    for (const mesh of this.skins) {
      if (/^hair/.test(mesh.material.name)) continue;
      const { position, skinIndex, skinWeight } = mesh.geometry.attributes, names = mesh.skeleton.bones.map((b) => IX[b.name] ?? -1);
      for (let i = 0; i < position.count; i++) {
        si.fromBufferAttribute(skinIndex, i); sw.fromBufferAttribute(skinWeight, i);
        let k = 0; for (let c = 1; c < 4; c++) if (sw.getComponent(c) > sw.getComponent(k)) k = c;
        const j = names[si.getComponent(k)]; if (j < 0) continue;
        v.fromBufferAttribute(position, i).sub(this.place[j]);
        ways.forEach((w, n) => { const d = w.dot(v), e = far[j][n]; if (!e || d > e.d) far[j][n] = { d, p: v.clone() }; });
      }
    }
    this.points = far.map((l) => l.filter(Boolean).map((e) => e.p));
  }
}

// ── materials ──

let hairDetail = null;
/** Short hairs that lie downwards in the picture: slope in xy, height in z. The skin is laid out so that the coat runs down everywhere. */
function furDetail() {
  if (hairDetail) return hairDetail;
  const n = 256, h = new Float32Array(n * n), data = new Uint8Array(n * n * 4); let s = 11;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let k = 0; k < 2600; k++) {
    const x0 = rnd() * n, y0 = rnd() * n, len = 34 + rnd() * 60, lean = (rnd() - 0.5) * 0.35, bow = (rnd() - 0.5) * 0.004, tone = 0.35 + 0.65 * rnd(), wide = 0.9 + rnd() * 1.2;
    for (let t = 0; t < len; t++) {
      const u = t / len, x = x0 + lean * t + bow * t * t, r = wide * (1 - u * 0.8), v = tone * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.4 + 0.15)));
      for (let d = -2; d <= 2; d++) { const q = Math.abs(Math.round(x) + d - x) / r; if (q >= 1) continue; const i = ((Math.round(y0 + t) % n + n) % n) * n + ((Math.round(x) + d) % n + n) % n; h[i] = Math.max(h[i] * 0.55, v * Math.sqrt(1 - q * q)); }
    }
  }
  const at = (x, y) => h[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, a = (at(x - 1, y) - at(x + 1, y)) * 1.3, b = (at(x, y - 1) - at(x, y + 1)) * 1.3, l = 1 / Math.hypot(a, b, 1);
    data[i] = 127.5 + a * l * 127; data[i + 1] = 127.5 + b * l * 127; data[i + 2] = clamp(at(x, y), 0, 1) * 255; data[i + 3] = 255;
  }
  hairDetail = new THREE.DataTexture(data, n, n);
  Object.assign(hairDetail, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return hairDetail;
}

const PARS = 'uniform vec4 uBeast;                                       // strength of cracks, of the eyes, calm 0..1, of the ridge\nuniform vec3 uCoat;\n';
/** Skin with all its small parts: light in the cracks and eyes (R, G of the emissive picture), wet nose, eyes and teeth. */
const PELT = /* glsl */`
        diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.10)) * uCoat * vec3(0.96, 1.0, 0.96) * mix(0.88, 0.62, smoothstep(4.0, 9.0, length(vViewPosition)));                               // the light on figures is soft: keep the drawing of the coat
        #ifdef USE_EMISSIVEMAP
        {
          vec3 rE = texture2D(emissiveMap, vEmissiveMapUv).rgb;
          float rCold = 1.0 - uBeast.z, rFarE = smoothstep(4.0, 16.0, length(vViewPosition));
          totalEmissiveRadiance = (vec3(0.13, 0.46, 0.95) * rE.r + vec3(0.40, 0.48, 0.40) * rE.r * rE.r * rE.r) * uBeast.x * uGlow;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50, 0.64, 0.70) * (0.35 + 0.65 * rE.g), smoothstep(0.02, 0.3, rE.g) * rCold);
          totalEmissiveRadiance += vec3(0.50, 0.82, 1.0) * rE.g * rE.g * uBeast.y * (1.0 + 4.0 * rFarE) * rCold * uGlow;
        }
        #endif`;
const FUR_VERT = /* glsl */`
#ifdef R_STRANDS
{                                                          // the free ends trail behind the body, move in the wind; the ridge bristles
  float rT = _hair.x * _hair.x;
  float rW = sin(uTime * 1.9 + position.z * 7.0 + position.x * 5.0) * 0.6 + sin(uTime * 3.7 + position.z * 17.0 + _hair.z * 9.0) * 0.4;
  transformed += (uSway + vec3(0.0060, 0.0015, 0.0045) * rW) * rT * (0.5 + 0.5 * _hair.y);
  transformed += objectNormal * rT * _hair.w * uBristle;
}
#endif`;

/** Whose dark rim belongs to a standing man of 1.75 m fades from the feet up: a wolf is lower. */
const lower = (f, high) => f.replace('vRest.y / 1.75', `vRest.y / ${high.toFixed(2)}`);

const keptFur = new Map();
function beastMaterial(src, effects, own, soft = false) {
  const mat = createRealMaterial(src, effects, { ash: true, cold: true, soft }), hair = mat.userData.kind === 'hair', u = mat.userData.uniforms, compile = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  Object.assign(u, own);
  if (!hair) { u.uDetail = { value: furDetail() }; u.uTile = { value: new THREE.Vector2((src.userData.metres ?? 1.6) / 0.11, 0.5) }; mat.emissiveIntensity = 1; }
  mat.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    Object.assign(shader.uniforms, own, u);
    let f = lower(shader.fragmentShader, 1.25).replace('(0.17 + 0.44 * rFar)', '(0.07 + 0.07 * rFar)').replace('diffuseColor.rgb * 0.10 * rFar', 'diffuseColor.rgb * 0.04 * rFar')          // thin legs are all edge: with the rim of the ash people they looked like glass
     .replace('#include <common>', `#include <common>\n${PARS}`);
    if (hair) {
      f = f.replace('mix(0.42, 1.0, smoothstep(0.0, 0.85, vHair.y)) * mix(0.45, 1.0, rS.g) * mix(0.50, 1.0, smoothstep(0.0, 0.4, vHair.x))', 'mix(0.90, 1.0, vHair.y) * mix(0.75, 1.0, rS.g) * mix(0.85, 1.0, smoothstep(0.0, 0.4, vHair.x))')            // a coat, not single locks
        .replace('(0.80 + 0.40 * vHair.z)', '(0.95 + 0.10 * vHair.z)').replace('r.directSpecular += li.color * vis *', 'r.directSpecular += li.color * vis * 0.28 *').replace('min(rMip, 5.0) * 0.16', 'min(rMip, 5.0) * 0.05').replace('(vHair.z - 0.5) * 0.4', '(vHair.z - 0.5) * 0.08')
        .replace('diffuseColor.a *= 1.0 - 0.15 * rBrow;', `{                       // hairs end one by one; the short coat (depth 0) is only a thin veil over the painted one, so no lock lies on it like a scale
          float rEnd = texture2D(uGrain, vec2(vMapUv.x * 38.0, vHair.z * 5.0)).r;
          diffuseColor.a *= smoothstep(0.0, 0.16, 1.0 - vHair.x - 0.55 * smoothstep(0.25, 0.75, rEnd));
          diffuseColor.a *= mix(0.80 * smoothstep(0.0, 0.3, vHair.x) * (1.0 - smoothstep(4.0, 7.0, length(vViewPosition))), 1.0, smoothstep(0.02, 0.10, vHair.y));        // from afar the painted coat alone is calmer
        }`)
        .replace('mix(1.0, sinL, 0.65)', 'mix(1.0, sinL, 0.20)').replace('step(0.02, vHair.w)', '0.0')            // moon from above along hanging hair: the locks must not go darker than the skin beside them
        .replace('float rGraze = 1.0 -', `diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.06)) * uCoat * vec3(0.73, 0.76, 0.74) * mix(1.0, 0.88, smoothstep(4.0, 9.0, length(vViewPosition)));                    // as dark as the painted coat between the locks
        {                                                                       // light that smoulders between the roots of the ridge
          float rIn = vHair.w * pow(1.0 - vHair.x, 4.0) * (0.10 + 0.9 * texture2D(uGrain, vRest.zx * 3.1 + vHair.z).r) * (1.0 - uBeast.z);
          totalEmissiveRadiance += (vec3(0.12, 0.44, 0.92) * rIn + vec3(0.35, 0.45, 0.40) * rIn * rIn * rIn) * uBeast.w * uGlow;
        }
        float rGraze = 1.0 -`);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSway;\nuniform float uTime, uBristle;')
        .replace('vHair = _hair;\n#endif', `vHair = _hair;\n#endif${FUR_VERT}`);
    } else {
      f = f.replace('#include <emissivemap_fragment>', PELT)
        .replace('material.specularColor *= 0.35; material.specularColorBlended *= 0.35; material.specularF90 *= 0.2;', 'float rWet = 1.0 - smoothstep(0.30, 0.60, roughnessFactor); float rMat = mix(0.30, 1.0, rWet); material.specularColor *= rMat; material.specularColorBlended *= rMat; material.specularF90 *= mix(0.15, 1.0, rWet);');
    }
    shader.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `beast-2-${key()}`;
  return mat;
}

// ── one body ──

let born = 0;

export class BeastBody {
  constructor(character, tpl) {
    const { rig, anim } = character;
    this.character = character; this.rig = rig; this.anim = anim; this.tpl = tpl; this.boss = !!tpl.def.boss;
    this.active = false; this.pending = 0; this.time = Math.random() * 40; this.asleep = false; this.held = null; this.cloths = []; this.weapons = []; this.voice = null; this.lookAt = null;
    this.group = clone(tpl.scene); this.group.name = `real:${tpl.id}`;
    this.bones = {}; this.meshes = [];
    this.own = { uBeast: { value: new THREE.Vector4(1, 1, 0, 1) }, uCoat: { value: new THREE.Color(1, 1, 1) }, uSway: { value: new THREE.Vector3() }, uTime: { value: 0 }, uBristle: { value: 0 } };
    const effects = rig.material.userData.uniforms, made = new Map(); let skeleton = null;
    this.group.traverse((o) => {
      if (o.name) this.bones[o.name] ??= o;
      if (!o.isMesh) return;
      this.meshes.push(o);
      if (!made.has(o.material)) {
        const m = beastMaterial(o.material, effects, this.own);
        if (m.userData.kind === 'hair') m.userData.softMaterial = beastMaterial(o.material, effects, this.own, true);
        made.set(o.material, m);
      }
      o.material = made.get(o.material);
      o.castShadow = o.userData.solid = true; o.receiveShadow = false;
      if (skeleton) { o.skeleton.dispose(); o.bind(skeleton, o.bindMatrix); } else skeleton = o.skeleton;
      o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 2.2);
    });
    this.materials = [...made.values()]; this.skeletons = [skeleton];
    for (const m of this.meshes) if (m.material.userData.softMaterial) m.material.onBeforeRender(null, null, null, null, m);      // the thin ends join now, not with the first picture: the curtain (or post.warm) links their shader, too
    this.faces = this.meshes.filter((m) => m.morphTargetDictionary);
    this.joints = JOINTS.map((n) => this.bones[n]);
    // names that cameras, shade and dust ask for
    const b = this.bones;
    b.footL = b.fToeL; b.footR = b.fToeR; b.shinL = b.hToeL; b.shinR = b.hToeR; b.sock_head = b.sock_mouth ?? b.sock_head;
    this.q = JOINTS.map(() => new THREE.Quaternion()); this.mq = JOINTS.map(() => new THREE.Quaternion()); this.mp = JOINTS.map(() => new THREE.Vector3());
    this.hip = new THREE.Vector3();
    // driver
    this.dRest = rig.restRoot.clone();
    this.legs = LEGS.map((L, i) => {
      const chain = L.drive.map((n) => rig.bones[n]), rest = tpl.place[L.d].clone(), sole = new THREE.Vector3(...L.sole), at = new THREE.Vector3().copy(sole);
      for (let p = chain[3]; p && p !== rig.bones.root && p.parent; p = p.parent) { at.add(p === rig.bones.hips ? this.dRest : p.position); if (p === rig.bones.hips) break; }
      return { ...L, i, chain, sole, dRest: at, rest, len: [tpl.local[L.b].length(), tpl.local[L.c].length()], lift: 0, x: 0, z: 0, y: 0, g: 0, yaw: 0, on: true, from: new THREE.Vector3(), t: 0, step: 0, air: 0, fold: 0, tilt: new THREE.Quaternion(), T: new THREE.Vector3(), off: new THREE.Vector3() };
    });
    this.vel = new THREE.Vector3(); this.acc = new THREE.Vector3(); this.was = new THREE.Vector3(NaN, 0, 0); this.yaw = 0; this.spin = 0; this.speed = 0; this.phase = Math.random();
    this.gait = { at: GAITS.walk.at.slice(), duty: 0.64, moving: 0, run: 0, trot: 0, beat: 1 };
    this.loco = 1; this.gF = 0; this.gH = 0; this.roll = 0; this.dropF = 0; this.dropH = 0; this.liftUp = 0; this.fallen = 0;
    this.gaze = { yaw: 0, pitch: 0, tx: 0, ty: 0, t: 0, w: 0 }; this.ears = [{ x: 0, z: 0, t: 0, tx: 0, tz: 0 }, { x: 0, z: 0, t: 0, tx: 0, tz: 0 }];
    this.anger = 0; this.snarl = 0; this.pant = 0; this.jaw = 0; this.blinkT = 1 + Math.random() * 4; this.blinkP = -1; this.senseT = 0; this.actor = null; this.foe = null; this.foeD = 99;
    this.tail = Array.from({ length: 4 }, () => ({ x: 0, z: 0, vx: 0, vz: 0 }));
    this.sway = { p: new THREE.Vector3(), v: new THREE.Vector3() };
    this.calmed = 0;
    const self = this;
    this.motion = { deed: null, partner: null, partnerT: 0, reset() { self.settled = false; }, act: () => false };
    const n = born++;
    this.size = 1;
    if (this.boss) this.vary({ size: 1, tint: [0.95, 0.95, 0.95], cracks: 1.0 });
    else { const k = frac(n * 0.618 + 0.21), j = frac(n * 0.414 + 0.5), light = 0.80 + 0.30 * j; this.vary({ size: 0.93 + 0.15 * k, tint: [light * (1 + 0.05 * (k - 0.5)), light, light * (1 - 0.06 * (k - 0.5))], cracks: 0.65 + 0.7 * frac(n * 0.73 + 0.1) }); }
    this.sockets = Object.entries(rig.sockets).map(([name, node]) => {
      const mine = b[`sock_${name === 'head' ? 'crown' : name}`] ?? (name === 'head' ? this.headSocket() : b[`sock_${{ handR: 'mouth', handL: 'mouth', weaponTip: 'mouth', lantern: 'chest' }[name] ?? name}`]);
      return { node, oldParent: node.parent, oldPos: node.position.clone(), parent: mine?.parent ?? b.head, pos: mine?.position?.clone() ?? node.position.clone() };
    });
    this.group.visible = false;
    anim.addHook((a, dt) => { if (this.active) this.pending = Math.min(0.25, this.pending + dt); });
    bodies.add(this);
  }
  headSocket() { return { parent: this.bones.head, position: new THREE.Vector3(0, 0.035, 0.105) }; }

  /** The look of one wolf. @param {{size?:number, tint?:number[], cracks?:number}} o */
  vary({ size, tint, cracks } = {}) {
    if (size) this.size = size;
    if (tint) this.own.uCoat.value.setRGB(...tint);
    if (cracks !== undefined) this.cracks = cracks;
  }
  /** 1 = the wolf he once was looks out of him. */
  calm(k) { this.calmed = clamp(k, 0, 1); }
  act() { return false; }

  setActive(on) {
    if (on === this.active) return;
    this.active = on;
    const { rig } = this;
    if (on) {
      rig.mesh.layers.disableAll();
      this.character.group.add(this.group);
      this.group.visible = true;
      for (const s of this.sockets) { s.parent.add(s.node); s.node.position.copy(s.pos); }
      this.settled = false; this.pending = 0.001;
      this.update();
    } else {
      rig.mesh.layers.enableAll(); rig.mesh.layers.set(0);
      this.group.visible = false; this.group.removeFromParent();
      for (const s of this.sockets) { s.oldParent.add(s.node); s.node.position.copy(s.oldPos); }
    }
  }

  // ── every picture ──

  update() {
    if (!this.active || !this.character.group.visible) return;
    const dt = this.pending, { q, anim, tpl } = this, own = this.character.group;
    this.pending = 0; this.time += dt;
    const s = this.rig.group.scale.y * this.size;
    this.group.scale.setScalar(s); this.scale = s;
    const cam = G.camera, near = !cam || cam.position.distanceTo(own.position) < FAR;
    const name = anim._name ?? anim.current ?? 'idle';                     // the clip that really plays ('howl' is special1)
    this.follow(dt, own, s);
    this.sense(dt, name);
    this.loco = damp(this.loco, LOCO.test(name) ? 1 : 0, LOCO.test(name) ? 9 : 16, dt);
    this.falls = name === 'death';
    for (const o of q) o.identity();
    this.trunk(dt, name);
    if (near) this.look(dt, name);
    this.stand(dt, own, s, near);
    if (this.falls || this.fallen > 0) this.fall(dt, own);
    this.head(dt, name);
    if (near) this.wag(dt, name);
    for (let i = 0; i < q.length; i++) this.joints[i].quaternion.copy(q[i]);
    this.joints[HIPS].position.copy(this.hip);
    this.coat(dt);
    const shade = G.renderer?.quality !== 'low';
    if (shade !== this.shaded) { this.shaded = shade; for (const m of this.meshes) m.receiveShadow = shade; }
    const cast = this.rig.mesh.castShadow;
    if (cast !== this.casting) { this.casting = cast; for (const m of this.meshes) m.castShadow = cast && m.userData.solid; }
  }

  /** How the figure really moves over the ground, in metres of this body. */
  follow(dt, own, s) {
    const p = own.position, yaw = own.rotation.y, way = Math.hypot(p.x - this.was.x, p.z - this.was.z);
    if (!(way < 1.6) || (way > 0.4 && way > 26 * dt) || !this.settled) {                                        // new here, or put somewhere else
      this.was.copy(p); this.yaw = yaw; this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); this.place(own, s); this.settled = true;
    }
    if (dt <= 0) return;
    const sin = Math.sin(yaw), cos = Math.cos(yaw), vx = (p.x - this.was.x) / dt / s, vz = (p.z - this.was.z) / dt / s, px = this.vel.x, pz = this.vel.z;
    this.vel.x = damp(this.vel.x, vx * cos - vz * sin, 24, dt); this.vel.z = damp(this.vel.z, vx * sin + vz * cos, 24, dt);
    this.acc.x = damp(this.acc.x, clamp((this.vel.x - px) / dt, -30, 30), 9, dt); this.acc.z = damp(this.acc.z, clamp((this.vel.z - pz) / dt, -30, 30), 9, dt);
    this.spin = damp(this.spin, clamp(near180(yaw - this.yaw) / dt, -9, 9), 12, dt);
    this.was.copy(p); this.yaw = yaw; this.speed = Math.hypot(this.vel.x, this.vel.z);
  }

  sense(dt, name) {
    if ((this.senseT -= dt) <= 0) {
      this.senseT = 0.3; this.actor = (G.actors ?? []).find((a) => a.visual === this.character) ?? null;
      const me = this.character.group.position, mine = this.actor?.faction; let best = null, d = 22;
      for (const a of G.actors ?? []) { if (!a.alive || a === this.actor || !a.group || !mine || a.faction === mine) continue; const e = a.group.position.distanceTo(me) + (a === G.player ? 0 : 2); if (e < d) { d = e; best = a; } }
      this.foe = best; this.foeD = best ? best.group.position.distanceTo(me) : 99;
    }
    if (this.motion.partner && (this.motion.partnerT -= dt) <= 0) this.motion.partner = null;
    const strike = /^(attack|special3|roar)/.test(name), hurt = /^(hit|stagger)/.test(name), dead = name === 'death';
    const angry = dead ? 0 : strike || name === 'special2' ? 1 : hurt ? 0.8 : this.foe && G.state !== 'dialogue' ? 0.25 + 0.45 * smooth(9, 3, this.foeD) : 0;
    this.anger = damp(this.anger, angry * (1 - this.calmed), angry > this.anger ? 9 : 2.2, dt);
    this.pant = damp(this.pant, dead ? 0 : smooth(2, 5, this.speed), 0.5, dt);
  }

  forward(i) {
    const p = this.tpl.parent[i], { mq, mp, q } = this;
    if (p < 0) { mq[i].copy(q[i]); mp[i].copy(this.hip); return; }
    mq[i].multiplyQuaternions(mq[p], q[i]);
    mp[i].copy(this.tpl.local[i]).applyQuaternion(mq[p]).add(mp[p]);
  }

  /** Trunk, neck and head: own movement while he stands and runs, the clip of the driver for everything else. */
  trunk(dt, name) {
    const { q, rig, tpl, gait, time: t } = this, w = this.loco, d = rig.bones, run = gait.run, trot = gait.trot * (1 - run), walk = gait.moving * (1 - run) * (1 - trot), ph = this.phase * Math.PI * 2;
    // clip: the driver's spine is shared by loin and spine, his neck by two joints
    const k = 1 - w;
    q[HIPS].slerp(d.hips.quaternion, k);
    _q.identity().slerp(d.spine.quaternion, 0.5 * k); q[LOIN].copy(_q); q[SPINE].copy(_q);
    q[CHEST].slerp(d.chest.quaternion, k);
    _q.identity().slerp(d.neck.quaternion, 0.5 * k); q[NECK].copy(_q); q[NECK2].copy(_q);
    q[HEAD].slerp(d.head.quaternion, name === 'special1' ? k * 0.5 : k);                       // howling he looks at the moon, not behind himself
    this.hip.copy(d.hips.position).sub(this.dRest).multiplyScalar(k).add(tpl.place[HIPS]);
    // own gaits. Gallop: hind legs land under a round back, the body stretches, the shoulders catch it
    const round = Math.cos(ph - 0.75), low = smooth(0.2, 1, this.anger) * (1 - run) * 0.7, amp = w * clamp(this.speed / 5, 0.5, 1.15);
    const flex = round * 11 * run * amp, rock = -Math.cos(ph - 0.45) * 5.5 * run * amp;
    turn(q[HIPS], (-flex * 0.9 + rock) * DEG, Math.sin(ph) * 3.2 * walk * w * DEG, Math.cos(ph) * (2.8 * walk + 1.2 * trot) * w * DEG);
    turn(q[LOIN], flex * 0.95 * DEG, -Math.sin(ph) * 2.6 * walk * w * DEG, -Math.cos(ph) * 1.5 * walk * w * DEG);
    turn(q[SPINE], flex * 0.60 * DEG, -Math.sin(ph) * 2.2 * walk * w * DEG, -Math.cos(ph) * 1.6 * walk * w * DEG);
    turn(q[CHEST], (flex * 0.05 + low * 5 * w) * DEG, Math.sin(ph) * 1.4 * walk * w * DEG, 0);
    const lean = clamp(this.spin * this.speed * 0.012, -0.22, 0.22), bank = clamp(this.spin * 0.055, -0.20, 0.20);
    turn(q[HIPS], 0, -bank * 0.5, -lean); turn(q[LOIN], 0, bank * 0.7, 0); turn(q[SPINE], 0, bank * 0.7, 0);
    this.hip.y += w * (-0.012 * gait.moving - 0.055 * run - 0.045 * low + Math.cos(ph * 2 + 0.8) * (0.006 * walk + 0.020 * trot) + Math.sin(ph - 0.35) * 0.035 * run);
    this.hip.z += w * clamp(this.acc.z * 0.004, -0.06, 0.06);
    // breath: ribs and flanks
    const pace = lerp(1.7, 6.5, this.pant), breath = Math.sin(this.breathe = (this.breathe ?? 0) + dt * pace) * (this.falls ? 0 : 1);
    turn(q[SPINE], breath * lerp(0.5, 0.9, this.pant) * DEG, 0, 0); turn(q[CHEST], -breath * lerp(0.5, 0.8, this.pant) * DEG, 0, 0);
    this.breath = breath;
    // the head keeps its height whatever the back does
    const body = (rock + flex * 0.7 + low * 5) * w, carry = 3 * walk + 7 * trot + 15 * run + low * 20 + 2 * Math.sin(ph * 2 + 0.6) * walk;
    turn(q[NECK], ((carry - body) * 0.55 * w) * DEG, 0, 0); turn(q[NECK2], ((carry - body) * 0.45 * w) * DEG, 0, 0);
    turn(q[HEAD], (-carry * 0.75 * w + Math.sin(t * 0.8) * 1.0 * w) * DEG, 0, 0);
  }

  /** Neck, head and eyes turn to whom he watches. */
  look(dt, name) {
    const { q, gaze } = this, own = this.character.group, partner = this.motion.partner ?? this.foe;
    let at = null;
    if (this.lookAt) at = _t.copy(this.lookAt); else if (partner?.group && (this.motion.partner || this.foeD < 20)) at = _t.copy(partner.group.position).setY(partner.group.position.y + (partner.height ?? 1.7) * 0.78);
    const busy = this.falls || name === 'special1' ? 0 : /^(attack|special3|roar|hit|stagger)/.test(name) ? 0.45 : 1;
    let yaw = 0, pitch = 0;
    if ((gaze.t -= dt) <= 0) { gaze.t = 0.8 + Math.random() * 3; gaze.tx = (Math.random() - 0.5) * (at ? 0.12 : 1.1); gaze.ty = (Math.random() - 0.55) * (at ? 0.05 : 0.25); }
    if (at) {
      own.worldToLocal(at); const eye = _v.set(0, 1.12 * this.scale, 0.75 * this.scale); at.sub(eye);
      yaw = Math.atan2(at.x, at.z); pitch = Math.atan2(at.y, Math.hypot(at.x, at.z));
      if (Math.abs(yaw) > 2.3) yaw = 0;
    }
    gaze.w = damp(gaze.w, busy, 6, dt);
    const idle = 1 - smooth(1.2, 4, this.speed);
    gaze.yaw = damp(gaze.yaw, clamp(yaw + gaze.tx * (at ? 1 : idle), -1.25, 1.25), 5.5, dt); gaze.pitch = damp(gaze.pitch, clamp(pitch + gaze.ty, -0.5, 0.45), 5.5, dt);
    const y = gaze.yaw * gaze.w * 0.85, p = -gaze.pitch * gaze.w * 0.75;
    turn(q[NECK], p * 0.15, y * 0.30, 0); turn(q[NECK2], p * 0.25, y * 0.32, -y * 0.05); turn(q[HEAD], p * 0.6, y * 0.38, -y * 0.10);
    for (const i of [IX.eyeL, IX.eyeR]) turn(q[i], clamp(p * 0.3, -0.15, 0.15), clamp(yaw - y, -0.3, 0.3) * 0.7, 0);
  }

  // ── legs ──

  /** All paws at rest under the body. */
  place(own, s) {
    const yaw = own.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw);
    for (const f of this.legs) { f.x = own.position.x + (f.rest.x * cos + f.rest.z * sin) * s; f.z = own.position.z + (f.rest.z * cos - f.rest.x * sin) * s; f.yaw = yaw; f.on = true; f.step = 0; f.lift = 0; f.fold = 0; f.air = 0; f.g = this.groundAt(f.x, f.z) ; }
    const { legs: l } = this, y = own.position.y; this.gF = ((l[0].g + l[1].g) / 2 - y) / s; this.gH = ((l[2].g + l[3].g) / 2 - y) / s; this.dropF = this.dropH = 0;
  }
  groundAt(x, z) { return G.level?.heightAt ? G.level.heightAt(x, z) : 0; }

  /** The rhythm of the paws for this speed; speed is compared the way animals of different size do it. */
  pace(dt) {
    const g = this.gait, v = this.speed, f = v * Math.sqrt(this.scale), driven = /^(idle|walk|run|special2)$/.test(this.anim._name ?? 'idle') || this.speed > 0.9;
    const moving = f > (g.moving > 0.5 ? 0.22 : 0.42) && driven ? 1 : 0;
    g.moving = damp(g.moving, moving, 10, dt); g.trot = damp(g.trot, smooth(1.7, 2.2, f), 6, dt); g.run = damp(g.run, smooth(4.0, 4.9, f), 6, dt);
    const want = f > 4.4 ? GAITS.run : f > 1.95 ? GAITS.trot : GAITS.walk;
    for (let i = 0; i < 4; i++) g.at[i] = frac(g.at[i] + near180((want.at[i] - g.at[i]) * Math.PI * 2) / (Math.PI * 2) * (1 - Math.exp(-7 * dt)));
    g.duty = damp(g.duty, want.duty, 7, dt);
    const stride = f > 4.4 ? 1.55 + 0.16 * v : f > 1.95 ? 0.72 + 0.17 * v : 0.52 + 0.30 * v;
    g.beat = clamp(v / Math.max(stride, 0.3), 0.7, 3.6);
    if (moving) this.phase = frac(this.phase + g.beat * dt);
    return moving;
  }

  /** The driver's sole in his model space: does the clip lift this paw? */
  driven(f, out) {
    const [root, a, b, c] = f.chain, d = this.rig.bones;
    out.copy(f.sole).applyQuaternion(c.quaternion).add(c.position).applyQuaternion(b.quaternion).add(b.position).applyQuaternion(a.quaternion).add(a.position).applyQuaternion(root.quaternion);
    if (root !== d.hips) { out.add(root.position).applyQuaternion(d.spine.quaternion).add(d.spine.position).applyQuaternion(d.hips.quaternion); }
    return out.add(d.hips.position);
  }

  stand(dt, own, s, near) {
    const { legs, gait, tpl, q } = this, yaw = own.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw), at = own.position, moving = this.pace(dt), level = G.level;
    const clip = 1 - this.loco, wx = this.vel.x * cos + this.vel.z * sin, wz = this.vel.z * cos - this.vel.x * sin;                       // velocity in the world, body metres
    const root = _c.copy(this.rig.bones.hips.position).sub(this.dRest).multiplyScalar(clip);
    const flying = (this.actor?.yOffset ?? 0) / s, lifts = LIFTS.test(this.anim._name ?? 'idle'), leap = this.anim._name === 'attack2';
    let busy = 0; for (const f of legs) if (f.step > 0) busy++;
    for (const f of legs) {
      // where this paw belongs right now (world)
      const hx = f.rest.x + root.x * 0.5, hz = f.rest.z + root.z * 0.55, homeX = at.x + (hx * cos + hz * sin) * s, homeZ = at.z + (hz * cos - hx * sin) * s;
      this.driven(f, _v);
      const up = Math.max(0, _v.y - f.dRest.y), air = this.falls ? 0 : Math.max(lifts ? clip * smooth(0.055, 0.13, up) : 0, smooth(0.05, 0.25, flying));
      f.air = air > f.air ? damp(f.air, air, 30, dt) : damp(f.air, air, 16, dt);
      const p = frac(this.phase - gait.at[f.i]), swing = 1 - gait.duty, stand = gait.duty / 2 / gait.beat;
      let tx, tz, want = false, u = 0;
      if (moving) {
        want = p > gait.duty; u = want ? (p - gait.duty) / swing : 0;
        const left = want ? (1 - u) * swing / gait.beat : 0, ahead = left + stand;
        tx = homeX + wx * ahead * s; tz = homeZ + wz * ahead * s;
        if (this.speed > 3.5) { const inward = -f.rest.x * 0.45; tx += inward * cos * s; tz -= inward * sin * s; }                      // at speed the tracks close up to one line
        f.step = 0;
      } else {                                              // standing: a paw is set anew when the body has moved on or turned
        tx = homeX; tz = homeZ;
        const off = Math.hypot(f.x - homeX, f.z - homeZ) / s, most = f.on ? 0.13 + 0.07 * clip : 0;
        if (f.step > 0) { f.step = Math.max(0, f.step - dt / 0.19); want = f.step > 0; u = 1 - f.step; if (!want) busy--; }
        else if (off > most && busy < 2 && !(busy && legs[f.i ^ 1].step > 0) || off > 0.34) { f.step = 1; busy++; want = true; u = 0; }
      }
      if (want && f.on) { f.on = false; f.from.set(f.x, 0, f.z); f.u0 = u; }
      if (want) {
        const k = clamp((u - f.u0) / Math.max(0.05, 1 - f.u0), 0, 1), e = k * k * (3 - 2 * k);
        f.x = lerp(f.from.x, tx, e); f.z = lerp(f.from.z, tz, e);
        const high = f.front ? lerp(lerp(0.075, 0.11, gait.trot), 0.17, gait.run) : lerp(lerp(0.06, 0.09, gait.trot), 0.14, gait.run);
        f.lift = high * Math.sin(Math.PI * Math.min(1, k * 1.05)) ** 0.9 * (moving ? 1 : 0.65); f.fold = damp(f.fold, Math.sin(Math.PI * clamp(k * 1.25, 0, 1)) * (moving ? lerp(0.75, 1.25, gait.run) : 0.5), 40, dt); f.yaw = yaw;
      } else {
        if (!f.on) { f.on = true; f.lift = 0; }
        f.lift = damp(f.lift, 0, 40, dt); f.fold = damp(f.fold, 0, 26, dt);
        // too far behind to be reached: it is dragged on instead of being torn out
        const ox = f.x - homeX, oz = f.z - homeZ, far = Math.hypot(ox, oz) / s, lim = 0.50;
        if (far > lim) { f.x = homeX + ox * lim / far; f.z = homeZ + oz * lim / far; }
      }
      const g = near ? this.groundAt(f.x, f.z) : at.y - (this.actor?.yOffset ?? 0);
      f.g = f.on ? damp(f.g, g, 60, dt) : damp(f.g, g, 22, dt);
      if (Math.abs(f.g - g) > 1) f.g = g;
      // into the space of the model
      const dx = (f.x - at.x) / s, dz = (f.z - at.z) / s;
      f.T.set(dx * cos - dz * sin, (f.g - at.y) / s + f.rest.y + f.lift, dx * sin + dz * cos);
      if (f.air > 0.001) {                                 // the clip has this paw in the air
        _v.sub(f.dRest).add(f.rest); _v.x = lerp(_v.x, f.rest.x, 0.3);
        if (leap && !f.front) { _v.z -= 0.26 * smooth(0.05, 0.3, up); _v.y += 0.07 * smooth(0.05, 0.3, up); }                           // hind legs trail behind the leap
        f.T.lerp(_v, f.air);
        if (f.air > 0.6) { f.x = at.x + (f.T.x * cos + f.T.z * sin) * s; f.z = at.z + (f.T.z * cos - f.T.x * sin) * s; f.g = this.groundAt(f.x, f.z); f.on = true; f.step = 0; f.yaw = yaw; }
      }
      if (near && level?.normalAt) { level.normalAt(f.x, f.z, _n); _v2.set(_n.x * cos - _n.z * sin, _n.y, _n.x * sin + _n.z * cos); _q2.setFromUnitVectors(UP, _v2).slerp(_qi.identity(), Math.max(f.air, smooth(0.01, 0.08, f.lift))); } else _q2.identity();
      f.tilt.slerp(_q2, 1 - Math.exp(-16 * dt));
    }
    // the trunk lies over its paws: one height for shoulders, one for hips, a little roll
    const h = (f) => (f.g - at.y) / s, fly = smooth(0.05, 0.3, flying), gF = (h(legs[0]) + h(legs[1])) / 2 * (1 - fly), gH = (h(legs[2]) + h(legs[3])) / 2 * (1 - fly);
    this.gF = damp(this.gF, gF, 11, dt); this.gH = damp(this.gH, gH, 11, dt);
    this.roll = damp(this.roll, clamp((h(legs[0]) + h(legs[2]) - h(legs[1]) - h(legs[3])) / 2 / 0.26, -0.3, 0.3) * 0.35 * (1 - fly), 8, dt);
    if (this.falls) { this.gF = this.gH = 0; this.roll = 0; }
    const span = tpl.place[CHEST].z - tpl.place[HIPS].z + 0.1, pitch = Math.atan2(clamp(this.gF - this.dropF - this.gH + this.dropH, -0.5, 0.5), span);
    q[HIPS].premultiply(_q.setFromEuler(_e.set(-pitch, 0, this.roll, 'YXZ')));
    turn(q[NECK], pitch * 0.35, 0, 0); turn(q[HEAD], pitch * 0.35, 0, 0);
    this.hip.y += this.gH - this.dropH;
    for (let i = HIPS; i <= CHEST; i++) this.forward(i);
    if (this.falls && !this.fallen) return;
    if (this.fallen > 0.02) return;
    // legs too short for the ground below: shoulders or hips give way
    let needF = 0, needH = 0;
    for (const f of legs) {
      const i = f.front ? f.blade : f.a, most = (f.len[0] + f.len[1]) * 0.985;
      _v.copy(tpl.local[i]).applyQuaternion(this.mq[tpl.parent[i]]).add(this.mp[tpl.parent[i]]);
      if (f.front) _v.add(_v2.copy(tpl.local[f.a]).applyQuaternion(this.mq[CHEST]));
      this.wrist(f, _b); if (f.air > 0.4 || !f.on) continue;
      const flat = Math.hypot(_b.x - _v.x, _b.z - _v.z), short = _v.y - _b.y - Math.sqrt(Math.max(0, most * most - flat * flat));
      if (f.front) needF = Math.max(needF, short); else needH = Math.max(needH, short);
    }
    this.dropF = damp(this.dropF, clamp(this.dropF + needF, 0, 0.16) * (needF > 0 ? 1 : 0.9), 14, dt); this.dropH = damp(this.dropH, clamp(this.dropH + needH, 0, 0.16) * (needH > 0 ? 1 : 0.9), 14, dt);
    for (const f of legs) this.leg(f);
  }

  /** Lean of the lower foot (hock or wrist over the toes): heels rise at the end of a step, the paw folds in the air. */
  lean(f) {
    const back = clamp((f.T.z - f.rest.z) / 0.36, -1.2, 1.2), on = (back < 0 ? -back * (f.front ? 0.62 : 0.75) : -back * (f.front ? 0.18 : 0.10)) * (1 - f.fold * 0.4);
    return on + f.fold * (f.front ? 1.25 : 0.85) + f.air * 0.35;
  }
  /** Where wrist or hock must be for the paw to stand at its target. */
  wrist(f, out) {
    f.bow = this.lean(f);
    out.copy(this.tpl.local[f.d]).negate().applyQuaternion(_q2.setFromAxisAngle(X, f.bow));
    return out.add(f.T);
  }

  leg(f) {
    const { q, mq, mp, tpl } = this, { a, b, c, d } = f, par = tpl.parent[a];
    if (f.front) {                                         // the blade glides with the leg and rises above the back when it carries
      const z = clamp((f.T.z - f.rest.z) / 0.62, -0.7, 0.7), load = f.on ? 1 - this.gait.run * 0.4 : 0;
      f.carry = damp(f.carry ?? 0, load, 14, this.dtLeg ?? 0.016);
      q[f.blade].setFromEuler(_e.set(-z * 0.42, 0, 0, 'YXZ'));
      this.joints[f.blade].position.copy(tpl.local[f.blade]); this.joints[f.blade].position.y += (f.carry - 0.5) * 0.022 * this.gait.moving;
      this.forward(f.blade); mp[f.blade].copy(this.joints[f.blade].position).applyQuaternion(mq[CHEST]).add(mp[CHEST]);
    }
    q[a].identity(); q[b].identity(); this.forward(a);
    const [l1, l2] = f.len, root = mp[a]; this.wrist(f, _b);
    const to = _v.copy(_b).sub(root), D = to.length(), dist = clamp(D, Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.997); to.divideScalar(Math.max(D, 1e-5));
    // elbow to the back, knee to the front, a little outwards
    _v2.set(f.side * (f.front ? 0.14 : 0.22), 0, f.bend).applyQuaternion(mq[par]); _v2.addScaledVector(to, -_v2.dot(to)).normalize();
    const cos = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1), sin = Math.sqrt(1 - cos * cos);
    const up = _v3.copy(to).multiplyScalar(cos * l1).addScaledVector(_v2, sin * l1), low = _a.copy(to).multiplyScalar(dist).sub(up).normalize(); up.normalize();
    mq[a].premultiply(_qi.setFromUnitVectors(_n.copy(tpl.local[b]).normalize().applyQuaternion(mq[a]), up));
    q[a].copy(_qi.copy(mq[par]).invert()).multiply(mq[a]);
    this.forward(b);
    mq[b].premultiply(_qi.setFromUnitVectors(_n.copy(tpl.local[c]).normalize().applyQuaternion(mq[b]), low));
    q[b].copy(_qi.copy(mq[a]).invert()).multiply(mq[b]);
    this.forward(c);
    // lower foot, then the paw flat on the slope
    const turnIn = near180(f.yaw - this.yaw) * (f.on ? 1 : 0);
    _q2.setFromAxisAngle(X, f.bow); if (f.on && Math.abs(turnIn) > 0.001) _q2.premultiply(_q.setFromAxisAngle(UP, clamp(turnIn, -0.6, 0.6) * 0.5));
    mq[c].copy(_q2); q[c].copy(_qi.copy(mq[b]).invert()).multiply(mq[c]);
    _q2.copy(f.tilt).multiply(_q.setFromEuler(_e.set(f.fold * 0.9 + f.air * 0.25, clamp(turnIn, -0.6, 0.6), 0, 'YXZ')));
    q[d].copy(_qi.copy(mq[c]).invert()).multiply(_q2);
    this.forward(d);
  }

  // ── the end ──

  /** Lowest point of a joint's flesh over the ground of the model. */
  lowest(i) { let y = 9; for (const p of this.tpl.points[i]) y = Math.min(y, _v.copy(p).applyQuaternion(this.mq[i]).y + this.mp[i].y); return y; }

  /** He falls on his side; the clip leads, then every part finds the ground by itself. */
  fall(dt, own) {
    const { q, legs, rig } = this, t = this.anim.time01 ?? 1, level = G.level;
    if (!this.falls) { this.fallen = 0; this.liftUp = 0; return; }
    this.fallen = Math.max(0.03, smooth(0.10, 0.42, t));
    const k = this.fallen, d = rig.bones;
    if (!this.legWas) this.legWas = legs.map((f) => [f.a, f.b, f.c, f.d].map((i) => this.joints[i].quaternion.clone()));
    for (const f of legs) {                                // legs let go and follow the driver's
      const [wa, wb, wc, wd] = this.legWas[f.i], [, a, b, c] = f.chain;
      q[f.a].copy(wa).slerp(a.quaternion, k); q[f.b].copy(wb).slerp(b.quaternion, k); q[f.c].copy(wc).slerp(c.quaternion, k * 0.6); q[f.d].copy(wd).slerp(_q.setFromAxisAngle(X, 0.55), k);
      if (f.front) q[f.blade].identity();
    }
    const all = () => { for (let i = 0; i < JOINTS.length; i++) this.forward(i); };
    all();
    const base = Math.min(this.lowest(HIPS), this.lowest(LOIN), this.lowest(SPINE), this.lowest(CHEST));
    const push = clamp(-base, -0.7, 0.7) * (base < 0 ? 1 : smooth(0.45, 0.7, t));
    this.liftUp = push > this.liftUp ? damp(this.liftUp, push, 70, dt) : damp(this.liftUp, push, 24, dt);
    this.hip.y += this.liftUp - 0.012 * k;
    all();
    const soft = smooth(0.42, 0.78, t);
    if (soft > 0) {
      for (const [top, tip] of [[NECK, HEAD], [HEAD, HEAD], [TAIL, IX.tail3]]) this.sink(top, tip, soft);
      for (const f of legs) { this.sink(f.a, f.c, soft); this.sink(f.c, f.d, soft * 0.8); }
    }
    if (level?.heightAt) {                                 // he lies on the plane through the ground under breast, croup, back and paws, not on the slope of one point
      const s = this.scale, yaw = own.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw), p = own.position, at = (x, z) => (this.groundAt(p.x + (x * cos + z * sin) * s, p.z + (z * cos - x * sin) * s) - p.y) / s;
      const f = at(0, 0.62), b = at(0, -0.62), l = at(0.34, 0), r = at(-0.34, 0), mid = at(0, 0);
      _q2.identity().slerp(_q.setFromUnitVectors(UP, _v.set(-(l - r) / 0.68, 1, -(f - b) / 1.24).normalize()), k);
      q[HIPS].premultiply(_q2); this.hip.applyQuaternion(_q2); this.hip.y += k * Math.max((f + b) / 2, (f + b + mid) / 3);
    }
  }
  /** Turn joint `top` so that `tip` comes to lie on the ground. */
  sink(top, tip, w) {
    const { q, mq, mp, tpl } = this, chain = []; for (let i = tip; i !== top && i >= 0; i = tpl.parent[i]) chain.unshift(i);
    const down = () => { this.forward(top); for (const i of chain) this.forward(i); };
    down();
    for (let n = 0; n < 2; n++) {
      const deep = this.lowest(tip); let long = Math.hypot(mp[tip].x - mp[top].x, mp[tip].z - mp[top].z);
      if (top === tip) { _v2.set(0, 0, 0.2).applyQuaternion(mq[top]); long = Math.max(0.1, Math.hypot(_v2.x, _v2.z)); } else _v2.copy(mp[tip]).sub(mp[top]);
      _v2.y = 0; if (long < 0.04) return; _v2.normalize();
      const a = clamp(Math.atan2(deep - 0.004, long), -0.9, 0.9) * w; if (Math.abs(a) < 0.002) return;
      _a.set(_v2.z, 0, -_v2.x);                            // across the limb: positive turns it down
      mq[top].premultiply(_q.setFromAxisAngle(_a, a));
      const par = tpl.parent[top]; q[top].copy(par < 0 ? _qi.identity() : _qi.copy(mq[par]).invert()).multiply(mq[top]);
      down();
    }
  }

  // ── face, tail, coat ──

  head(dt, name) {
    const { q, rig, anger } = this, dead = this.falls, howl = name === 'special1', t = this.anim.time01 ?? 0;
    // jaw: the clip's bite; panting after a run; closed otherwise
    _e.setFromQuaternion(rig.bones.jaw.quaternion, 'YXZ');
    const clip = 1 - this.loco, pant = this.pant * (0.17 + 0.05 * (this.breath ?? 0)) * (1 - anger * 0.5);
    const jaw = Math.max(clip * Math.max(0, _e.x - 0.03) * (howl ? 1.1 : 0.95), dead ? 0.14 * smooth(0.5, 0.8, t) : Math.max(pant, 0.10 * smooth(0.45, 0.9, anger) * this.loco));
    this.jaw = damp(this.jaw, jaw * (dead ? 1 - 0.8 * this.calmed : 1), jaw < this.jaw ? 45 : 30, dt); q[JAW].setFromAxisAngle(X, this.jaw - SHUT);
    this.snarl = damp(this.snarl, dead ? 0.15 : howl ? 0.1 : smooth(0.35, 0.85, anger) * (0.9 + 0.1 * Math.sin(this.time * 17)), 12, dt);
    let shut = 0;
    if (this.blinkP >= 0) { this.blinkP += dt; shut = this.blinkP < 0.08 ? this.blinkP / 0.08 : 1 - (this.blinkP - 0.08) / 0.14; if (this.blinkP > 0.22) { this.blinkP = -1; shut = 0; this.blinkT = 1.5 + Math.random() * 5; } } else if ((this.blinkT -= dt) <= 0) this.blinkP = 0;
    if (howl) shut = Math.max(shut, 0.75 * smooth(0.2, 0.36, t) * (1 - smooth(0.8, 0.92, t)));
    if (dead) shut = lerp(Math.max(shut, 0.85 * smooth(0.6, 1, t)), 0.12, this.calmed); else shut = Math.max(shut, 0.22 * anger, 0.25 * this.calmed);
    for (const m of this.faces) { const D = m.morphTargetDictionary, I = m.morphTargetInfluences; if ('snarl' in D) I[D.snarl] = this.snarl; if ('blink' in D) I[D.blink] = shut; }
    // ears: forward and turning when he listens, laid back when he strikes or is hit
    const back = dead ? 0.7 : /^(attack|special3|roar|hit|stagger)/.test(name) ? 1 : howl ? 0.8 : name === 'special2' || this.gait.run > 0.5 ? 0.75 : 0;
    this.ears.forEach((e, i) => {
      if ((e.t -= dt) <= 0) { e.t = 0.6 + Math.random() * 3.5; e.tx = (Math.random() - 0.6) * 0.25; e.tz = (Math.random() - 0.4) * 0.45; if (Math.random() < 0.3) { e.tx -= 0.35; e.t = 0.14; } }
      e.x = damp(e.x, lerp(e.tx, -0.85, back), 13, dt); e.z = damp(e.z, lerp(e.tz, 0.35, back), 13, dt);
      const s = i ? -1 : 1; q[i ? IX.earR : IX.earL].setFromEuler(_e.set(e.x, s * e.z, -s * 0.35 * back, 'YXZ'));
    });
  }

  /** The tail hangs, streams out in the gallop, stands when he is angry, and always comes a little late. */
  wag(dt, name) {
    const { q, tail, gait, anger, time: t } = this, w = 1 - (this.fallen > 0 ? smooth(0.3, 0.9, this.fallen) : 0);
    if (dt > 0) {
      const steps = Math.min(4, Math.ceil(dt / 0.02)), h = dt / steps, raise = lerp(lerp(0.02, 0.30, Math.max(anger, gait.trot * 0.6)), 0.52, gait.run) + (/^(roar|special1)/.test(name) ? 0.15 : 0);
      _q.copy(this.q[HIPS]); _v.set(0, 0, -1).applyQuaternion(_q); const pitch = Math.asin(clamp(_v.y, -1, 1));
      for (let k = 0; k < steps; k++) tail.forEach((s, i) => {
        const share = [0.9, 0.85, 0.6, 0.45][i], x = raise * share - pitch * 0.35 * (i ? 0.5 : 1) + Math.sin(this.phase * 12.566 - i * 0.8) * 0.05 * gait.moving + clamp(this.acc.z * 0.006, -0.12, 0.12) * (i + 1) * 0.5 + Math.sin(t * 1.3 - i * 0.8) * 0.025;
        const z = -this.spin * 0.05 * (1 + i * 0.4) - clamp(this.vel.x * 0.03, -0.1, 0.1) + Math.sin(t * 1.9 - i * 0.7) * lerp(0.05, 0.09, anger) + Math.sin(this.phase * 6.283 - i * 0.7) * 0.06 * gait.moving, stiff = 95 - i * 14, slow = 9 - i;
        s.vx += (stiff * (x - s.x) - slow * s.vx) * h; s.vz += (stiff * (z - s.z) - slow * s.vz) * h; s.x += s.vx * h; s.z += s.vz * h;
      });
    }
    tail.forEach((s, i) => turn(q[TAIL + i], clamp(s.x, -0.6, 0.9) * w, clamp(s.z, -0.7, 0.7) * w, 0));
  }

  /** Mane and coat lag behind the body; light of cracks, ridge and eyes. */
  coat(dt) {
    const { sway: s, own: o } = this, B = o.uBeast.value;
    if (dt > 0) {
      const h = Math.min(dt, 0.05), bounce = this.hip.y - (this.hipWas ?? this.hip.y); this.hipWas = this.hip.y;
      _v.set(-this.vel.x * 0.006 - this.spin * 0.006, clamp(-bounce / dt * 0.020, -0.03, 0.03) - 0.002, -Math.min(this.vel.z, 7) * 0.0045 - clamp(this.acc.z, -12, 12) * 0.0012);
      s.v.addScaledVector(_v.sub(s.p).multiplyScalar(170), h).multiplyScalar(Math.exp(-11 * h)); s.p.addScaledVector(s.v, h); s.p.clampLength(0, 0.055);
      o.uSway.value.copy(s.p); o.uTime.value = this.time % 1000;
      o.uBristle.value = damp(o.uBristle.value, this.anger * 0.030, 7, dt);
    }
    const breath = 0.85 + 0.15 * Math.sin(this.time * 1.7), hot = 1 + 1.3 * smooth(0.6, 1, this.anger), out = this.falls ? 1 - 0.75 * smooth(0.5, 1, this.anim.time01 ?? 1) : 1, quiet = 1 - 0.85 * this.calmed;
    B.set(this.cracks * 2.8 * breath * hot * out * quiet, (this.boss ? 1.5 : 1.35) * (0.8 + 0.4 * this.anger) * out, this.calmed, (this.boss ? 0.55 : 0.40) * breath * hot * out * quiet);
  }

  dispose() {
    if (this.active) this.setActive(false);
    bodies.delete(this);
    // the thin ends of the fur get their material with the first picture that shows them: one of a kind stays, or its shader would go with the
    // last wolf seen and be built anew for the next one, in the middle of the fight
    for (const m of this.materials) {
      const soft = m.userData.softMaterial;
      if (soft && !keptFur.has(this.tpl.id) && this.group.getObjectByProperty('material', soft)) { keptFur.set(this.tpl.id, soft); soft.dispose = () => {}; }
      soft?.dispose(); m.dispose();
    }
    for (const s of this.skeletons) s.dispose();
  }
}

/** Turn a rotation by small angles (radians) after its own. */
function turn(q, x, y, z) { q.multiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ'))); }
