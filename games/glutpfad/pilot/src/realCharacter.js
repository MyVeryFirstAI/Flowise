// Realistic characters. A body from a GLB (pilot/CONTRACT.md) is dressed over a normal game figure: the old figure stays the
// invisible DRIVER (clips, holds, springs, combat timing), the body copies its joint rotations every drawn frame and adds
// what a real body needs: feet that stay on the uneven ground, weight shift and breathing, twist joints, cloth chains, eyes.
//   await prepareCharacter('human')              load once
//   const body = dress(character)                put a body on an existing figure (null when its asset is missing)
//   body.setActive(true | false)                 real look / old look, same figure, same moment
//   createRealCharacter('human', opts)           buildCharacter() + dress(), same object shape
//   body.act(name, opts)                         a deed of motion.js (lever, beam, lift, pile, hat, weep, sit, …)
//   liftUp(holder, carried)                      one takes the other up in his arms; .end() sets him down
// Bodies out of the picture sleep, far ones move at a lower rate (rest(), below); body.asleep tells.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { buildCharacter } from '../../src/entities/characters.js';
import { CHANNELS } from '../../src/entities/anim.js';
import { loadAsset, clone } from './glb.js';
import { createRealMaterial, kindOf } from './realMaterials.js';
import { loadMotion, createMotion } from './motion.js';
import { feature } from './tier.js';

/** Asset and tuning per model id. `arms` turns the upper arms outward (degrees) so that sleeves clear the coat. */
export const BODIES = {
  human: { file: 'pilot/assets/kael.glb', arms: 3,
    // the coat hangs close, parts a little for the knees and trails behind in a run
    coat: { front: { maxZ: 0.34, open: 0.2, roll: 0.8, follow: 0.72, drag: 0.075, most: 0.2 }, side: { maxZ: 0.42, open: 0.05, roll: 1.0, follow: 0.4, drag: 0.085, most: 0.14 }, back: { maxZ: 0.26, roll: 0.55, follow: 0.78, drag: 0.09, most: 0.1 } } },
  halfling: { file: 'pilot/assets/milo.glb', arms: 3, smile: 0.25 },
  wicht: { file: 'pilot/assets/wicht.glb', arms: 0, ash: true, tint: { leather: [1.0, 0.93, 0.82] } },
  elf: { file: 'pilot/assets/sylwen.glb', arms: 3 },
  dwarf: { file: 'pilot/assets/hilka.glb', arms: 5 },
  villager_elder: { file: 'pilot/assets/veit.glb', arms: 3 },
  villager_eldress: { file: 'pilot/assets/henna.glb', arms: 3 },
  villager_f: { file: 'pilot/assets/grete.glb', arms: 3 },
  villager_m: { file: 'pilot/assets/jost.glb', arms: 4 },
  wicht_speer: { file: 'pilot/assets/speerwicht.glb', arms: 0, ash: true },
  haeuptling: { file: 'pilot/assets/knacker.glb', arms: 0, ash: true },
  ranger: { file: 'pilot/assets/irla.glb', arms: 4 },
  ranger_m: { file: 'pilot/assets/arnt.glb', arms: 4 },
  raeuber: { file: 'pilot/assets/raeuber.glb', arms: 4 },
  raeuber_schuetze: { file: 'pilot/assets/schuetze.glb', arms: 4 },
  raeuber_schlaeger: { file: 'pilot/assets/schlaeger.glb', arms: 5 },
  prisoner: { file: 'pilot/assets/prisoner.glb', arms: 4 },
  varga: { file: 'pilot/assets/varga.glb', arms: 5 },
  dwarf_smith: { file: 'pilot/assets/borgrim.glb', arms: 6 },
  wicht_schamane: { file: 'pilot/assets/schamane.glb', arms: 0, ash: true, cold: true },
  // figures without human joints: `kind` names the module that builds them (KINDS)
  fahlwolf: { kind: 'beast', file: 'pilot/assets/fahlwolf.glb' },
  grauzahn: { kind: 'beast', file: 'pilot/assets/grauzahn.glb', boss: true },
  irrlicht: { kind: 'wisp' },
  // chapters 3 and 5: creatures of bark, stone and slag; `look` names their surface in creatureLooks.js
  schrat: { file: 'pilot/assets/schrat.glb', arms: 0, look: 'fen', tall: 2.7, dim: 0.74, glow: 3 },
  moorkriecher: { kind: 'crawler', file: 'pilot/assets/moorkriecher.glb', look: 'fen', tall: 0.75, spread: 0.10 },
  moormutter: { file: 'pilot/assets/moormutter.glb', arms: 0, look: 'fen', tall: 3.6, boss: true, fall: 'sink' },
  russling: { file: 'pilot/assets/russling.glb', arms: 0, look: 'slag', tall: .85, spread: .12, heart: [0, .5, 0], heat: 1 },
  steinling: { file: 'pilot/assets/steinling.glb', arms: 0, look: 'slag', tall: 1.4, spread: .06, heart: [0, .9, 0], heat: .8, amber: 1 },
  aschenschuetze: { file: 'pilot/assets/aschenschuetze.glb', arms: 0, look: 'slag', tall: 1.85, spread: .03, heart: [0, 1.6, 0], heat: 1 },
  schlackenwaechter: { file: 'pilot/assets/schlackenwaechter.glb', arms: 0, look: 'slag', tall: 3.6, heart: [0, 2.44, .1], heat: 1, boss: true, fall: 'kneel' },
};
/**
 * Modules for other builds of body. Each exports
 *   prepareBody(id, def) → Promise<template>   template: { id, def, scene, joints, skins, triangles, bytes, … } (what bodyStats, cast.js and dress read); may throw
 *   createBody(character, template) → body     same outer shape as RealBody: active, asleep, pending, held, group, bones, meshes, materials, skeletons, tpl,
 *                                              setActive(on), update(), act(), dispose(); a body adds itself to `bodies` and leaves it in dispose()
 */
const KINDS = {
  beast: () => import('./realBeast.js'),
  wisp: () => import('./realWisp.js'),
  crawler: () => import('./realCrawler.js'),
};

const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'upperArmL', 'foreArmL', 'handL', 'shoulderR', 'upperArmR', 'foreArmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const IX = Object.fromEntries(JOINTS.map((n, i) => [n, i]));
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 0, 16, 17];
const LEGS = [[13, 14, 15], [16, 17, 18]];
const DEG = Math.PI / 180;
const FAR = 26;                            // metres: beyond this the fine corrections are not visible
const CHAIN = { stiff: 60, damp: 8, drag: 0.1, sway: 0.025, swayFreq: 1.6, gravity: 1, minX: -1.2, maxX: 1.6, maxZ: 0.5, restX: 0, restZ: 0 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _n = new THREE.Vector3(), _axis = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _m = new THREE.Matrix4(), _q4 = new THREE.Matrix4();
const A = new THREE.Vector3(), B = new THREE.Vector3(), H = new THREE.Vector3(), K = new THREE.Vector3(), T = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

const NONE = [], ARM = new Set([7, 8, 11, 12]);
const templates = new Map();              // id → Template
const failed = new Set();

/** Load the body of a model id. Resolves to the template, or null (with one warning) when there is none. */
export async function prepareCharacter(id, file = BODIES[id]?.file) {
  if (templates.has(id)) return templates.get(id);
  const kind = KINDS[BODIES[id]?.kind];
  if (!file && !kind) return null;
  try {
    if (kind) {
      const mod = await kind(), tpl = await mod.prepareBody(id, { ...BODIES[id], file });
      tpl.create = (character) => mod.createBody(character, tpl);
      templates.set(id, tpl);
      failed.delete(id);
      return tpl;
    }
    const [asset] = await Promise.all([loadAsset(file), loadMotion()]);
    const tpl = new Template(id, asset);
    if (tpl.cloth.length) tpl.solver = await loadCloth();
    if (tpl.def.look) tpl.look = (await import('./creatureLooks.js')).looks[tpl.def.look];
    templates.set(id, tpl);
    failed.delete(id);
    return tpl;
  } catch (err) {
    if (!failed.has(id)) console.warn(`[pilot] no realistic body for "${id}", the old figure stays: ${err?.message ?? err}`);
    failed.add(id);
    return null;
  }
}

export const hasBody = (id) => templates.has(id);

let clothModule = null;
/** The cloth solver is optional: without it the spring chains of stage 1 go on working. */
function loadCloth() {
  return clothModule ??= import('./cloth.js').catch((err) => { console.warn(`[pilot] no cloth solver: ${err?.message ?? err}`); return null; });
}

/** Everything about a body that all its instances share. */
class Template {
  constructor(id, asset) {
    this.id = id;
    this.def = BODIES[id] ?? {};
    this.scene = asset.scene;
    this.bytes = asset.bytes;
    this.scene.updateMatrixWorld(true);
    this.joints = {};
    this.skins = [];
    this.scene.traverse((o) => {
      if (o.isSkinnedMesh) this.skins.push(o);
      if (o.name) this.joints[o.name] ??= o;
    });
    for (const n of JOINTS) if (!this.joints[n]) throw new Error(`joint "${n}" is missing`);
    this.chains = (asset.extras.chains ?? []).filter((c) => c.bones?.every((b) => this.joints[b]));
    /** Cloth sheets (ULTRA.md): one spec or a list; only those whose joints are all there. */
    this.cloth = [asset.extras.cloth ?? []].flat().filter((c) => c.bones?.length && c.bones.every((b) => this.joints[b]));
    /** Rest positions in model space (joint nodes have no rotation at rest). */
    this.rest = JOINTS.map((n) => new THREE.Vector3().setFromMatrixPosition(this.joints[n].matrixWorld));
    this.local = JOINTS.map((n, i) => (PARENT[i] < 0 ? this.rest[i].clone() : this.rest[i].clone().sub(this.rest[PARENT[i]])));
    for (const n of JOINTS) if (Math.abs(this.joints[n].quaternion.w) < 0.9999) console.warn(`[pilot] ${id}: joint "${n}" is turned at rest`);
    this.measure();
    this.triangles = this.skins.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0);
  }

  /** Extent of the flesh around each joint (rest pose, relative to the joint), length of the feet, thin parts of the head. */
  measure() {
    const box = JOINTS.map(() => new THREE.Box3()), v = new THREE.Vector3(), skinIndex = new THREE.Vector4(), skinWeight = new THREE.Vector4();
    const heads = [], ways = [];
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) ways.push(new THREE.Vector3(x, y, z).normalize());
    const far = JOINTS.map(() => ways.map(() => ({ d: -9, p: new THREE.Vector3() })));
    for (const mesh of this.skins) {
      const { position, skinIndex: si, skinWeight: sw } = mesh.geometry.attributes, bones = mesh.skeleton.bones;
      const map = bones.map((b) => { let o = b; while (o && !(o.name in IX)) o = o.parent; return o ? IX[o.name] : -1; });
      const toRest = bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix));
      const thin = kindOf(mesh.material.name) === 'skin' ? new Float32Array(position.count) : null;
      for (let i = 0; i < position.count; i++) {
        skinIndex.fromBufferAttribute(si, i); skinWeight.fromBufferAttribute(sw, i);
        let best = 0;
        for (let c = 1; c < 4; c++) if (skinWeight.getComponent(c) > skinWeight.getComponent(best)) best = c;
        const bone = skinIndex.getComponent(best), j = map[bone];
        if (j < 0 || /^(w_|coat|cape)/.test(bones[bone].name)) continue;
        v.fromBufferAttribute(position, i).applyMatrix4(toRest[bone]);
        box[j].expandByPoint(_v.copy(v).sub(this.rest[j]));
        for (let w = 0; w < ways.length; w++) { const e = far[j][w], d = ways[w].dot(_v); if (d > e.d) { e.d = d; e.p.copy(_v); } }
        if (thin && j === IX.head) heads.push([thin, i, v.x, v.y - this.rest[j].y, v.z]);
      }
      if (thin) { this.skinMesh ??= mesh; mesh.userData.thin = thin; }
    }
    if (heads.length) {
      const wide = heads.reduce((m, h) => Math.max(m, Math.abs(h[2])), 0);
      for (const [arr, i, x] of heads) arr[i] = smooth(0.84, 0.98, Math.abs(x) / wide);
      for (const mesh of this.skins) if (mesh.userData.thin) { mesh.geometry.setAttribute('thin', new THREE.BufferAttribute(mesh.userData.thin, 1)); delete mesh.userData.thin; }
      this.thin = true;
    }
    /** Outermost vertices per joint in 26 directions: a lying or rolling body touches the ground with one of them. */
    this.points = far.map((list) => list.filter((e) => e.d > -9).map((e) => e.p));
    const foot = [15, 18].map((j) => box[j]);
    this.toe = Math.max(0.03, ...foot.map((b) => (b.isEmpty() ? 0.16 : b.max.z)));
    this.heel = Math.min(-0.01, ...foot.map((b) => (b.isEmpty() ? -0.06 : b.min.z)));
  }
}

/** Joints of the hidden driver, in the order of JOINTS. */
const driverJoints = (rig) => JOINTS.map((n) => rig.bones[n]);

/** One realistic body on one game figure. */
export class RealBody {
  constructor(character, tpl) {
    const { rig, anim } = character;
    this.character = character; this.rig = rig; this.anim = anim; this.tpl = tpl;
    this.active = false; this.pending = 0; this.time = Math.random() * 40;
    this.group = clone(tpl.scene);
    this.group.name = `real:${tpl.id}`;
    this.bones = {};
    this.meshes = [];
    this.materials = [];
    const effects = rig.material.userData.uniforms, skeletons = new Map(), made = new Map();
    this.group.traverse((o) => {
      if (o.name) this.bones[o.name] ??= o;
      if (!o.isMesh) return;
      this.meshes.push(o);
      if (!made.has(o.material)) { const m = createRealMaterial(o.material, effects, { ash: tpl.def.ash, cold: tpl.def.cold, tint: tpl.def.tint, thin: tpl.thin && !!o.geometry.attributes.thin }); tpl.look?.dress(m, effects, tpl); made.set(o.material, m); }
      o.material = made.get(o.material);
      o.receiveShadow = false;                        // see update()
      o.castShadow = !/^(eye|glow)$/.test(o.material.userData.kind);
      o.userData.solid = o.castShadow;
      if (o.isSkinnedMesh) {                          // all meshes of a body share one set of bone matrices
        const key = o.skeleton.boneInverses.length;
        if (skeletons.has(key)) { o.skeleton.dispose(); o.bind(skeletons.get(key), o.bindMatrix); } else skeletons.set(key, o.skeleton);
        o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, character.height * 0.5, 0), character.height * 1.3 + 0.9);
      }
    });
    this.materials = [...made.values()];
    this.skeletons = [...skeletons.values()];
    this.joints = JOINTS.map((n) => this.bones[n]);
    this.driver = driverJoints(rig);
    this.dRest = rig.restRoot.clone();
    this.dLocal = this.driver.map((b) => b.position.clone());
    /** Sizes of body against driver: hip height, and length of the legs. */
    this.hipScale = tpl.rest[0].y / this.dRest.y;
    this.dAnkle = this.dRest.y + this.dLocal[13].y + this.dLocal[14].y + this.dLocal[15].y;
    this.rAnkle = tpl.rest[15].y;
    this.q = JOINTS.map(() => new THREE.Quaternion());       // local rotations being built
    this.mq = JOINTS.map(() => new THREE.Quaternion());      // model space
    this.mp = JOINTS.map(() => new THREE.Vector3());
    this.hip = new THREE.Vector3();
    this.feet = [{ g: 0, tilt: new THREE.Quaternion() }, { g: 0, tilt: new THREE.Quaternion() }];
    this.drop = 0; this.ik = 1; this.lift = 0;
    /** The stride is stretched until the standing foot moves back exactly as fast as the body moves on. */
    this.stride = 1; this.was = new THREE.Vector3(NaN, 0, 0);
    this.shift = 1; this.shiftTo = 1; this.shiftT = 3; this.idle = 0;
    this.blinkT = 1 + Math.random() * 4; this.blinkP = -1;
    this.gaze = { x: 0, y: 0, tx: 0, ty: 0, t: 0 };
    /** World position the eyes rest on (close-up camera), or null. */
    this.lookAt = null;
    this.faces = this.meshes.filter((m) => m.morphTargetDictionary);
    const knows = (n) => this.faces.some((m) => n in m.morphTargetDictionary);
    this.talks = knows('mouthOpen'); this.wide = knows('mouthWide');
    /** speech.js puts its Voice here: mouth, mood, small movements of the head. */
    this.voice = null;
    this.asleep = false;
    this.weapons = Object.values(rig.weapons).map((w) => {
      const to = this.bones[w.def.bone], homeFrom = rig.bones[w.def.home?.bone] ?? w.bone.parent;
      return { from: w.bone, to, home: to?.parent, at: to?.position.clone(), parent: homeFrom, homeFrom };
    }).filter((w) => w.to);
    this.copied = Object.keys(rig.bones).filter((n) => !(n in IX) && n !== 'root' && !n.startsWith('w_') && this.bones[n]).map((n) => [rig.bones[n], this.bones[n]]);
    this.chains = tpl.chains.filter((c) => !c.bones.some((b) => rig.bones[b])).map((c) => this.makeChain(c));
    this.cloths = tpl.cloth.map((spec) => {
      let solver = null;
      try { solver = tpl.solver?.createCloth?.(this, spec) ?? null; } catch (err) { console.warn(`[pilot] cloth "${spec.name}": ${err.message}`); }
      return solver && { solver, bones: new Set(spec.bones.map((b) => this.bones[b])), replaces: new Set(spec.replaces ?? []) };
    }).filter(Boolean);
    /** Chains that stay when a sheet does the same cloth: none of its joints, and not named in `replaces`. */
    const taken = (o) => this.cloths.some((c) => c.bones.has(o) || c.replaces.has(o.name));
    this.loose = this.chains.filter((c) => !c.objs.some(taken));
    this.copiedLoose = this.copied.filter(([, to]) => !taken(to));
    this.motion = createMotion(this);
    this.findBow();
    this.sockets = Object.entries(rig.sockets).map(([name, node]) => {
      const mine = this.bones[`sock_${name}`] ?? (name.startsWith('tip_') && !rig.sockets.weaponTip ? this.bones.sock_weaponTip : null);
      const bone = this.bones[node.parent.name];
      return { node, oldParent: node.parent, oldPos: node.position.clone(), parent: mine?.parent ?? bone, pos: (mine?.position ?? node.position).clone() };
    }).filter((s) => s.parent);
    const back = this.bones.sock_back, oldBack = rig.sockets.back;
    this.backOff = back && oldBack ? new THREE.Vector3(0, 0, back.position.z - oldBack.position.z) : new THREE.Vector3();
    this.arms = (tpl.def.arms ?? 0) * DEG;
    this.group.visible = false;
    anim.addHook((a, dt) => { if (this.active) this.pending = Math.min(0.25, this.pending + dt); });
    bodies.add(this);
  }

  /** Parts of a weapon that move by themselves (string, tips and arrow of a bow): offsets from their places at rest. */
  findBow() {
    const { rig, bones } = this;
    this.parts = [];
    for (const w of Object.values(rig.weapons)) {
      const main = w.def.bone, home = rig.blueprint?.boneMap ?? {};
      for (const [part, n] of Object.entries(w.def.subBones ?? {})) {
        const from = rig.bones[n], to = bones[n];
        if (n === main || !from || !to) continue;
        const parent = home[from.parent?.name], at = home[n]?.pos;                                   // where the driver's part rests
        this.parts.push({ part, from, to, rest: to.position.clone(), was: at && parent ? new THREE.Vector3(...at).sub(_v.set(...parent.pos)) : from.position.clone() });
      }
    }
    const string = this.parts.find((p) => p.part === 'string'), w = string && this.weapons.find((e) => e.to === string.to.parent || e.from === string.from.parent);
    this.bow = string && w ? { w, string } : null;
    /** From the wrist to the finger tips that hold a string. */
    this.fingers = (bones.sock_handR?.position.clone() ?? new THREE.Vector3(0, -0.07 * this.tpl.rest[4].y / 1.5, 0)).add(_v.set(0, -0.02, 0));
  }
  /** Where the string is held, in model space, for a left hand at q, p. */
  nockPoint(q, p, out) {
    const { w, string } = this.bow, nock = this.bones.sock_nock;
    out.copy(string.from.position).sub(string.was).add(string.rest);
    if (nock?.parent === string.to) out.add(nock.position);
    return out.applyQuaternion(_q.copy(q).multiply(w.from.quaternion)).add(_v.copy(w.at).applyQuaternion(q)).add(p);
  }
  /** Finger tips of the right hand in the world (measuring). */
  stringHand(out) { return out.copy(this.fingers).applyMatrix4(this.bones.handR.matrixWorld); }
  /** A deed of motion.js; false when there is no motion or no such deed. */
  act(name, o) { return !!this.motion?.act(name, o); }
  /** Do something when this body has lived on for `seconds`. */
  after(seconds, fn) { (this.dues ??= []).push([this.time + seconds, fn]); }

  makeChain(c) {
    const objs = c.bones.map((b) => this.bones[b]), n = objs.length, at = _v.set(0, 0, 0);
    let p = objs[0];
    while (p && p.name !== 'hips' && p.name !== 'chest') { at.add(p.position); p = p.parent; }
    return { def: { ...CHAIN, ...c, ...(this.tpl.def.coat?.[c.face] ?? {}) }, objs, ax: new Float32Array(n), az: new Float32Array(n), vx: new Float32Array(n), vz: new Float32Array(n),
      onHips: p?.name === 'hips', x: at.x, z: at.z, px: 0, py: 0, pz: 0, init: false, phase: Math.random() * 6 };
  }

  /** Switch between body and old figure. The sockets (lantern light, trails, things in the hand) move along. */
  setActive(on) {
    if (on === this.active) return;
    this.active = on;
    const { rig } = this;
    if (on) {
      rig.mesh.layers.disableAll();                   // still updated (it drives), but never drawn
      this.character.group.add(this.group);
      this.group.visible = true;
      for (const s of this.sockets) { s.parent.add(s.node); s.node.position.copy(s.pos); }
      for (const c of this.chains) c.init = false;
      for (const c of this.cloths) c.solver.reset?.();
      this.motion?.reset();
      this.ik = 1; this.pending = 0.001;
      this.update();
    } else {
      rig.mesh.layers.enableAll(); rig.mesh.layers.set(0);
      this.group.visible = false;
      this.group.removeFromParent();
      for (const s of this.sockets) { s.oldParent.add(s.node); s.node.position.copy(s.oldPos); }
    }
  }

  /** Follow the driver. Called once per drawn frame; time comes from the animator, so pauses and slow motion work. */
  update() {
    if (!this.active || !this.character.group.visible) return;
    const dt = this.pending, { q, driver, joints, tpl, anim } = this;
    this.pending = 0;
    this.time += dt;
    if (this.dues?.length) { const due = this.dues.filter((d) => d[0] <= this.time); if (due.length) { this.dues = this.dues.filter((d) => d[0] > this.time); for (const d of due) d[1](); } }
    this.group.scale.copy(this.rig.group.scale);
    if (this.held || this.heldW > 0) this.hangOn(dt);
    const cam = G.camera, at = this.character.group.position;
    const dist = cam ? Math.hypot(cam.position.x - at.x, cam.position.y - at.y, cam.position.z - at.z) : 0, near = dist < FAR;
    const motion = feature('motion') ? this.motion : null, cloth = feature('cloth') && near ? this.cloths : NONE;
    if (motion !== this.moved) { this.moved = motion; motion?.reset(); }
    if (motion) {
      motion.update(dt, near);
      this.stand(dt, near, motion);
    } else {
      for (let i = 0; i < q.length; i++) q[i].copy(driver[i].quaternion);
      this.hip.copy(driver[0].position).sub(this.dRest).multiplyScalar(this.hipScale).add(tpl.rest[0]);
      if (near) this.liven(dt);
      this.ground(dt, near);
    }
    if (this.fallen) this.fallen.pose(this, dt);                 // three bosses end in a way of their own (creatureLooks.js, effectsHeath.js)
    for (let i = 0; i < q.length; i++) joints[i].quaternion.copy(q[i]);
    joints[0].position.copy(this.hip);

    for (const w of this.weapons) {
      if (w.from.parent !== w.parent) {               // sheathed or drawn
        w.parent = w.from.parent;
        const own = w.parent === w.homeFrom ? w.home : this.bones[w.parent.name];
        own?.add(w.to);
        if (w.parent === w.homeFrom) w.to.position.copy(w.at);
        else w.to.position.copy(w.from.position).add(w.parent.name === 'chest' ? this.backOff : _v.set(0, 0, 0));
      }
      w.to.quaternion.copy(w.from.quaternion);
      w.to.scale.copy(w.from.scale);
    }
    for (const p of this.parts) { p.to.position.copy(p.from.position).sub(p.was).add(p.rest); p.to.quaternion.copy(p.from.quaternion); p.to.scale.copy(p.from.scale); }
    for (const [from, to] of cloth.length ? this.copiedLoose : this.copied) to.quaternion.copy(from.quaternion);
    if (motion && near) motion.late(dt);
    if (near) {
      this.twist();
      if (dt > 0) { this.swing(dt, cloth.length ? this.loose : this.chains); this.face(dt); }
    }
    if (dt > 0 && cloth.length) {
      if (!this.clothed) for (const c of cloth) c.solver.reset?.();
      for (const c of cloth) c.solver.update(dt);
    }
    if (this.clothed && !cloth.length) for (const c of this.cloths) c.solver.release?.();
    this.clothed = cloth.length > 0;
    // The low tier draws shadows every second frame: a running body would swim in its own old shadow.
    const shade = G.renderer?.quality !== 'low';
    if (shade !== this.shaded) { this.shaded = shade; for (const m of this.meshes) m.receiveShadow = shade; }
    const cast = this.rig.mesh.castShadow;
    if (cast !== this.casting) { this.casting = cast; for (const m of this.meshes) m.castShadow = cast && m.userData.solid; }
  }

  /** Carried by another body: the figure stays where the game has it, only the picture of it hangs in his hands. */
  hangOn(dt) {
    let h = this.held; const g = this.group, own = this.character.group;
    const jump = this.heldAtGame ? this.heldAtGame.distanceTo(own.position) : 0;
    (this.heldAtGame ??= new THREE.Vector3()).copy(own.position);
    if (jump > 1.2 && this.heldW > 0) { this.held = h = null; this.heldW = 0; this.motion?.act(null); }                              // a new shot: the game has put him elsewhere
    this.heldW = clamp((this.heldW ?? 0) + (h ? dt / (h.up ?? 0.9) : -dt / 0.6), 0, 1);
    const e = this.heldW * this.heldW * (3 - 2 * this.heldW), world = this.heldAt ??= new THREE.Vector3(), at = _hang.copy(world);
    if (h) {
      const { L, R } = { L: h.by.bones.handL, R: h.by.bones.handR };
      L.getWorldPosition(_v); R.getWorldPosition(_v2); at.copy(_v).add(_v2).multiplyScalar(0.5);
      _v3.set(0, 0, 1).applyQuaternion(h.by.character.group.quaternion); at.addScaledVector(_v3, 0.1);
      at.y -= this.tpl.rest[2].y * 0.93;                                                                  // held under the arms
      at.y = Math.max(at.y, own.position.y);
      world.copy(at); this.heldYaw = h.by.character.group.rotation.y;
    }
    own.worldToLocal(at);                                                                               // set down where he was held, wherever he turns meanwhile
    g.position.copy(at).multiplyScalar(e);
    const turn = (this.heldYaw ?? 0) - own.rotation.y;
    g.rotation.y = Math.atan2(Math.sin(turn), Math.cos(turn)) * e;
    if (!h && this.heldW <= 0) { this.heldAtGame = null; g.position.set(0, 0, 0); g.rotation.y = 0; }
  }

  /** Small life on top of the clips: weight from one leg to the other, breath in the shoulders, arms clear of the coat. */
  liven(dt) {
    const { q, anim } = this, t = this.time;
    const calm = anim.current === 'idle' && anim.move < 0.08 ? 1 : 0;
    this.idle = damp(this.idle, calm, calm ? 2 : 7, dt);
    this.shiftT -= dt;
    if (this.shiftT <= 0) { this.shiftTo = this.shiftTo > 0 ? -0.6 - Math.random() * 0.4 : 0.6 + Math.random() * 0.4; this.shiftT = 4 + Math.random() * 6; }
    this.shift = damp(this.shift, this.shiftTo, 1.6, dt);
    const s = this.shift * this.idle, k = this.idle, u = this.tpl.rest[0].y;
    if (k > 0.01) {
      this.hip.x += s * 0.032 * u;
      this.hip.y -= Math.abs(s) * 0.006 * u;
      turn(q[0], 0, s * 3 * DEG, -s * 2.6 * DEG);
      turn(q[1], 0, -s * 1.5 * DEG, s * 1.9 * DEG);
      turn(q[2], 0, -s * 2 * DEG, s * 1.4 * DEG);
      turn(q[4], Math.sin(t * 0.7) * 0.8 * DEG * k, Math.sin(t * 0.37) * 2.2 * DEG * k, -s * 1.2 * DEG);
    }
    const breath = Math.sin(t * 1.7) * (0.6 + 0.4 * k);
    turn(q[2], breath * 0.5 * DEG, 0, 0);
    turn(q[5], 0, 0, breath * 0.9 * DEG); turn(q[9], 0, 0, -breath * 0.9 * DEG);
    if (this.arms) {
      const w = 1 - clamp(anim.move * 0.4, 0, 0.4);
      turn(q[6], 0, 0, this.arms * w); turn(q[10], 0, 0, -this.arms * w);
    }
  }

  forward(i) {
    const p = PARENT[i], { mq, mp, q } = this;
    if (p < 0) { mq[i].copy(q[i]); mp[i].copy(this.hip); return; }
    mq[i].multiplyQuaternions(mq[p], q[i]);
    mp[i].copy(this.tpl.local[i]).applyQuaternion(mq[p]).add(mp[p]);
  }

  /** The driver's ankle in its model space → A, its rotation → _q. */
  driverAnkle(s) {
    const { driver, dLocal } = this, [a, b, c] = LEGS[s];
    A.copy(dLocal[a]).applyQuaternion(driver[0].quaternion).add(driver[0].position);
    _q.multiplyQuaternions(driver[0].quaternion, driver[a].quaternion);
    A.add(_v.copy(dLocal[b]).applyQuaternion(_q));
    _q.multiply(driver[b].quaternion);
    A.add(_v.copy(dLocal[c]).applyQuaternion(_q));
    _q.multiply(driver[c].quaternion);
  }
  /** The driver's ankle put to this body's size: x, height over a standing ankle, z. */
  driverFoot(s, out) {
    const [a, b, c] = LEGS[s];
    this.driverAnkle(s);
    return out.set(A.x + this.tpl.rest[c].x - (this.dLocal[a].x + this.dLocal[b].x + this.dLocal[c].x), (A.y - this.dAnkle) * Math.max(1, this.hipScale), A.z);
  }

  /** Put the pose of motion.js on the real ground: feet on the slope, the pelvis follows them down, nothing sinks. */
  stand(dt, near, motion) {
    const { q, mq, mp, tpl } = this, level = G.level, group = this.character.group, scale = this.group.scale.y || 1;
    const yaw = group.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw), floor = level && near ? level.heightAt(group.position.x, group.position.z) : 0;
    this.ik = motion.ik;
    let lowest = 0, reach = 0;
    for (let s = 0; s < 2; s++) {
      const foot = this.feet[s], from = motion.feet[s];
      foot.q = (foot.q ?? new THREE.Quaternion()).copy(from.q); foot.up = from.p.y;
      foot.t = (foot.t ?? new THREE.Vector3()).set(from.p.x, from.p.y + this.rAnkle, from.p.z);
      let g = 0;
      if (level && near && this.ik > 0.05) {
        const wx = group.position.x + (foot.t.x * cos + foot.t.z * sin) * scale, wz = group.position.z + (foot.t.z * cos - foot.t.x * sin) * scale;
        g = clamp((level.heightAt(wx, wz) - floor) / scale, -0.4, 0.4);
        level.normalAt(wx, wz, _n);
        _v.set(_n.x * cos - _n.z * sin, _n.y, _n.x * sin + _n.z * cos);
        _q2.setFromUnitVectors(UP, _v).slerp(_qi.identity(), smooth(0.02, 0.12, foot.up));
        foot.tilt.slerp(_q2, 1 - Math.exp(-18 * dt));
      }
      // a standing foot is exactly on the ground, one in the air may take its time
      foot.g = from.con > 0.5 ? damp(foot.g, g, 45, dt) : Math.max(damp(foot.g, g, 16, dt), g - 0.01);
      lowest = Math.min(lowest, foot.g);
    }
    this.drop = damp(this.drop, lowest * this.ik, 11, dt);
    this.hip.y += this.drop;
    for (let s = 0; s < 2; s++) {
      const foot = this.feet[s], [a, b, c] = LEGS[s], most = (tpl.local[b].length() + tpl.local[c].length()) * 0.997;
      if (motion.feet[s].con < 0.5) continue;
      _v.copy(tpl.local[a]).applyQuaternion(q[0]).add(this.hip);
      const flat = Math.hypot(foot.t.x - _v.x, foot.t.z - _v.z), high = Math.sqrt(Math.max(0, most * most - flat * flat));
      reach = Math.max(reach, _v.y - (foot.t.y + foot.g + high));
    }
    this.short = damp(this.short ?? 0, clamp(reach, 0, 0.14 * tpl.rest[0].y) * this.ik, 16, dt);
    this.hip.y -= this.short;
    this.forward(0);
    if (this.ik > 0.01) for (let s = 0; s < 2; s++) this.leg(LEGS[s], this.feet[s]);
    if (motion.lying || this.ik < 0.99 || this.hip.y < tpl.rest[0].y * 0.72) this.keepAbove(dt, motion.lying, motion);
    else { this.lift = damp(this.lift, 0, 12, dt); this.hip.y += this.lift; }
    if (near) this.slope(dt);
    if (near) motion.spare((x, z) => (level ? clamp((level.heightAt(group.position.x + (x * cos + z * sin) * scale, group.position.z + (z * cos - x * sin) * scale) - floor) / scale, -0.5, 0.5) : 0));
  }

  /** Lying, rolling, kneeling: nothing sinks into the ground, and who rolls or lies does not hover above it. */
  keepAbove(dt, flat, motion) {
    const { mq, mp, tpl } = this, free = 1 - this.ik;
    let low = flat ? 9 : 0;
    const lowest = (i) => { let y = 9; for (const p of tpl.points[i]) y = Math.min(y, _v.copy(p).applyQuaternion(mq[i]).y + mp[i].y - this.drop); return y; };
    // arms give way: they neither carry the body nor go into the ground
    for (let i = 0; i < JOINTS.length; i++) { this.forward(i); if (!ARM.has(i) || free < 0.5) low = Math.min(low, lowest(i)); }
    const push = clamp(-low, -0.6, 0.6) * (flat ? 1 : 1 - smooth(0.7, 1, this.ik));
    this.lift = push > this.lift ? damp(this.lift, push, 60, dt) : damp(this.lift, push, flat ? 26 : 12, dt);
    this.hip.y += this.lift;
    if (this.anim.current === 'death') this.rest(motion, smooth(0.45, 0.85, this.anim.time01 ?? 1), lowest);
    if (free < 0.5) return;
    for (const arm of [6, 10]) {
      for (const i of [2, arm - 1, arm, arm + 1, arm + 2]) this.forward(i);
      const deep = Math.min(lowest(arm + 2), lowest(arm + 1));
      if (deep < 0) motion.reachFor(arm, _v2.copy(mp[arm + 2]).setY(mp[arm + 2].y - deep), 1);
    }
  }
  /** The dead let go: legs that still stand up in the air sink to the ground. */
  rest(motion, k, lowest) {
    if (k < 0.01) return;
    const { q, mq, mp, tpl } = this;
    LEGS.forEach(([a, b, c], s) => {
      this.forward(0); this.forward(a); this.forward(b); this.forward(c);
      const floor = this.drop + this.rAnkle, w = k * smooth(0.06, 0.24, mp[c].y - floor);
      if (w < 0.01) return;
      const long = (tpl.local[b].length() + tpl.local[c].length()) * (s ? 0.93 : 0.97), local = q[c].clone(), down = clamp(mp[a].y - floor, -long * 0.8, long * 0.8);
      const x = mp[c].x - mp[a].x, z = mp[c].z - mp[a].z, r = Math.sqrt(long * long - down * down) / Math.max(1e-4, Math.hypot(x, z));
      motion.reachFor(a, _v2.set(mp[a].x + x * r, floor, mp[a].z + z * r), w);
      q[c].copy(local);
      this.forward(a); this.forward(b); this.forward(c);
      const deep = Math.min(lowest(b), lowest(c));
      if (deep < 0) { motion.reachFor(a, _v2.copy(mp[c]).setY(mp[c].y - deep), 1); q[c].copy(local); }
    });
  }

  /** Who lies on a slope lies along it. */
  slope(dt) {
    const level = G.level, group = this.character.group, free = 1 - this.ik, tilt = this.tilt ??= new THREE.Quaternion();
    if (level && free > 0.01) {
      const yaw = group.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw);
      level.normalAt(group.position.x, group.position.z, _n);
      _q2.setFromUnitVectors(UP, _v.set(_n.x * cos - _n.z * sin, _n.y, _n.x * sin + _n.z * cos));
    } else _q2.identity();
    tilt.slerp(_q2, 1 - Math.exp(-14 * dt));
    if (free < 0.01) return;
    _q2.identity().slerp(tilt, free);
    this.q[0].premultiply(_q2); this.hip.applyQuaternion(_q2);
  }

  /** Feet go where the driver's feet are (same stride, so nothing slides), on the real ground; the pelvis follows them down. */
  ground(dt, near) {
    const { q, mq, mp, tpl, anim } = this;
    const want = anim.humanoid ? clamp(anim.ch[CHANNELS.IK], 0, 1) : 0;
    this.ik = damp(this.ik, want, 14, dt);
    const level = G.level, group = this.character.group, scale = this.group.scale.y || 1;
    const yaw = group.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw), floor = level && near ? level.heightAt(group.position.x, group.position.z) : 0;
    this.forward(0);
    let lowest = 0, back = 0, standing = 0, reach = 0;
    const speed = dt > 0 ? Math.hypot(group.position.x - this.was.x, group.position.z - this.was.z) / dt / scale : 0;
    const walks = dt > 0 && anim.move > 0.12 && speed > 0.35 && speed < 12;
    if (dt > 0) this.was.copy(group.position);
    for (let s = 0; s < 2; s++) {
      const [a, b, c] = LEGS[s], foot = this.feet[s];
      this.driverAnkle(s);
      foot.q = (foot.q ?? new THREE.Quaternion()).copy(_q);
      const up = (A.y - this.dAnkle) * Math.max(1, this.hipScale), side = tpl.rest[c].x - (this.dLocal[a].x + this.dLocal[b].x + this.dLocal[c].x);
      if (walks && up < 0.03 && foot.up < 0.03) { back += Math.hypot(A.x - foot.x, A.z - foot.z) / dt; standing++; }
      foot.x = A.x; foot.z = A.z; foot.up = up;
      const home = tpl.rest[c], k = 1 + (this.stride - 1) * this.ik;
      foot.t = (foot.t ?? new THREE.Vector3()).set(home.x + (A.x + side - home.x) * k, up + this.rAnkle, home.z + (A.z - home.z) * k);
      let g = 0;
      if (level && near && this.ik > 0.05) {
        const wx = group.position.x + (foot.t.x * cos + foot.t.z * sin) * scale, wz = group.position.z + (foot.t.z * cos - foot.t.x * sin) * scale;
        g = clamp((level.heightAt(wx, wz) - floor) / scale, -0.4, 0.4);
        level.normalAt(wx, wz, _n);
        _v.set(_n.x * cos - _n.z * sin, _n.y, _n.x * sin + _n.z * cos);       // into model space
        _q2.setFromUnitVectors(UP, _v).slerp(_qi.identity(), smooth(0.02, 0.12, up));
        foot.tilt.slerp(_q2, 1 - Math.exp(-14 * dt));
      }
      foot.g = damp(foot.g, g, 16, dt);
      lowest = Math.min(lowest, foot.g);
    }
    const fit = !walks ? 1 : standing && back > 0.2 ? clamp(speed / (back / standing), 0.5, 1.45) : this.stride;
    this.stride = damp(this.stride, fit, 6, dt);
    this.drop = damp(this.drop, lowest * this.ik, 10, dt);
    this.hip.y += this.drop;
    // A standing leg that is too short for its step pulls the pelvis down a little instead of dragging the foot.
    for (let s = 0; s < 2; s++) {
      const foot = this.feet[s], [a, b, c] = LEGS[s], most = (tpl.local[b].length() + tpl.local[c].length()) * 0.995;
      if (foot.up > 0.05) continue;
      _v.copy(tpl.local[a]).applyQuaternion(q[0]).add(this.hip);
      const flat = Math.hypot(foot.t.x - _v.x, foot.t.z - _v.z), high = Math.sqrt(Math.max(0, most * most - flat * flat));
      reach = Math.max(reach, _v.y - (foot.t.y + foot.g + high));
    }
    this.short = damp(this.short ?? 0, clamp(reach, 0, 0.16 * tpl.rest[0].y) * this.ik, 14, dt);
    this.hip.y -= this.short;
    this.forward(0);
    if (this.ik > 0.01) for (let s = 0; s < 2; s++) this.leg(LEGS[s], this.feet[s]);

    // Lying, rolling, kneeling: nothing sinks into the ground, and who rolls or lies does not hover above it.
    const flat = /^(dodge|roll|down|death)/.test(anim.current ?? '');
    if (flat || this.ik < 0.99 || this.hip.y < tpl.rest[0].y * 0.72) {
      let low = flat ? 9 : 0;
      for (let i = 0; i < JOINTS.length; i++) {
        if (i) this.forward(i);
        for (const p of tpl.points[i]) low = Math.min(low, _v.copy(p).applyQuaternion(mq[i]).y + mp[i].y - this.drop);
      }
      const push = clamp(-low, -0.6, 0.6) * (flat ? 1 : 1 - smooth(0.7, 1, this.ik));
      this.lift = push > this.lift || flat ? push : damp(this.lift, push, 12, dt);
    } else this.lift = damp(this.lift, 0, 12, dt);
    this.hip.y += this.lift;
  }

  /** Two-bone correction of one leg towards its target. */
  leg([a, b, c], foot) {
    const { q, mq, mp, tpl } = this;
    this.forward(a); this.forward(b); this.forward(c);
    const w = this.ik, l1 = tpl.local[b].length(), l2 = tpl.local[c].length();
    // foot rotation first: toe and heel must not dip into the ground
    _q.copy(foot.tilt).multiply(foot.q);
    T.copy(foot.t); T.y += foot.g;
    const toe = _v.set(0, -this.rAnkle, tpl.toe).applyQuaternion(_q).y, heel = _v.set(0, -this.rAnkle, tpl.heel).applyQuaternion(_q).y;
    const under = Math.min(toe, heel) + T.y - foot.g - Math.max(0, foot.tilt.w < 0.9999 ? 0.01 : 0);
    if (under < 0) T.y -= under;
    T.sub(mp[c]).multiplyScalar(w).add(mp[c]);
    _q2.copy(mq[c]).slerp(_q, w);                                  // final model rotation of the foot
    H.copy(mp[a]); K.copy(mp[b]); A.copy(mp[c]);
    const most = (l1 + l2) * 0.9985, d = clamp(_v.copy(T).sub(H).length(), Math.abs(l1 - l2) + 0.02, most);
    // the knee stays on its side of the line from hip to ankle (nearly straight: in front of the thigh)
    const to = _v.copy(T).sub(H).normalize(), line = _v2.copy(A).sub(H), knee = _v3.copy(K).sub(H);
    knee.addScaledVector(line, -knee.dot(line) / Math.max(1e-6, line.lengthSq()));
    _n.set(0, 0, 1).applyQuaternion(mq[a]);
    knee.addScaledVector(_n, Math.max(0, 0.16 * l1 - knee.dot(_n)));
    knee.addScaledVector(to, -knee.dot(to)).normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const thigh = _n.copy(to).multiplyScalar(cos * l1).addScaledVector(knee, Math.sqrt(1 - cos * cos) * l1), shin = _axis.copy(to).multiplyScalar(d).sub(thigh).normalize();
    A.sub(K).normalize(); K.sub(H).normalize();
    mq[a].premultiply(_qi.setFromUnitVectors(K, thigh.normalize()));
    mq[b].premultiply(_qi.setFromUnitVectors(A, shin));
    mq[c].copy(_q2);
    q[a].copy(_qi.copy(mq[0]).invert()).multiply(mq[a]);
    q[b].copy(_qi.copy(mq[a]).invert()).multiply(mq[b]);
    q[c].copy(_qi.copy(mq[b]).invert()).multiply(mq[c]);
  }

  /** Forearm and upper arm share the twist of hand and shoulder, so sleeves and wrists do not wring. */
  twist() {
    const { bones, q } = this;
    for (const [side, arm, hand] of [['L', 6, 8], ['R', 10, 12]]) {
      const fore = bones['foreTwist' + side], up = bones['upTwist' + side];
      if (fore) fore.quaternion.setFromAxisAngle(UP, twistY(q[hand]) * 0.5);
      if (up) up.quaternion.setFromAxisAngle(UP, twistY(q[arm]) * -0.5);
    }
  }

  /** Spring chains the driver knows nothing about (coat tails, cape, hair). */
  swing(dt, chains) {
    const steps = Math.min(5, Math.ceil(dt / 0.02)), h = dt / steps, t = this.time;
    for (const c of chains) {
      const d = c.def, root = c.objs[0], parent = root.parent, e = root.matrixWorld.elements;
      _m.extractRotation(parent.matrixWorld);
      _q.setFromRotationMatrix(_m); _qi.copy(_q).invert();
      if (!c.init) { c.px = e[12]; c.py = e[13]; c.pz = e[14]; c.init = true; c.vx.fill(0); c.vz.fill(0); }
      _v.set((e[12] - c.px) / dt, (e[13] - c.py) / dt, (e[14] - c.pz) / dt);
      c.px = e[12]; c.py = e[13]; c.pz = e[14];
      const speed = _v.length();
      if (speed > 10) _v.multiplyScalar(10 / speed);
      _v.applyQuaternion(_qi);
      _v2.set(0, -1, 0).applyQuaternion(_qi);
      const upright = d.upright === false ? 1 : smooth(0.1, 0.6, -_v2.y);
      let tx = d.restX + upright * d.gravity * Math.atan2(-_v2.z, -_v2.y) + _v.z * d.drag - _v.y * d.drag * 0.5;
      let tz = d.restZ + upright * d.gravity * Math.asin(clamp(_v2.x, -1, 1)) - _v.x * d.drag;
      let lo = d.minX, hi = d.maxX, second = null, tuck = 0, floor2 = -9, roof2 = 9, zlo = -9, zhi = 9;
      if (d.leg) {                                    // a coat panel that knows its leg: thigh and shin carry it
        const f = d.follow ?? 1, share = tx;
        let first = tx;
        second = tx;
        for (const s of d.leg) {
          const [a, b] = LEGS[s === 'L' ? 0 : 1], thigh = pitch(this.q[a]), out = Math.asin(clamp(_v3.x, -1, 1));
          const shin = pitch(_q2.multiplyQuaternions(this.q[a], this.q[b]));
          const lift = Math.max(0, -thigh), off = d.open ?? 0, side = s === 'L' ? 1 : -1;
          if (d.face === 'front') { hi = Math.min(hi, thigh * f); first = Math.min(first, hi); roof2 = Math.max(shin, first); second = Math.min(share, roof2); }
          else if (d.face === 'back') { lo = Math.max(lo, thigh * f); first = Math.max(first, lo); floor2 = Math.min(shin * (d.kick ?? 1.05), 1.35); second = Math.max(share, floor2); }
          else { const g = Math.min(1, f + lift * 0.3); first = first * (1 - g) + thigh * g; lo = Math.max(lo, Math.min(first - 0.1, hi)); hi = Math.min(hi, Math.max(first + 0.1, lo)); second = Math.max(share * 0.5 + first * 0.5, Math.min(shin * 0.85, 1.2)); }
          const wide = out * (d.roll ?? 0.8) + side * Math.min(d.most ?? 0.45, lift * off);            // the open front is pushed aside by the knee, not carried on it
          tz += wide;
          if (s === 'L') zlo = wide - 0.06; else zhi = wide + 0.06;                          // sideways the panel stays outside of the leg
        }
        tuck = d.upright === false ? 0 : 1 - smooth(0.3, 0.85, -_v2.y);                        // in a roll the cloth wraps itself around the drawn-up legs
        if (tuck > 0) {
          const [a, b] = LEGS[d.leg[0] === 'L' ? 0 : 1], thigh = pitch(this.q[a]), shin = pitch(_q2.multiplyQuaternions(this.q[a], this.q[b]));
          const to = thigh * (d.face === 'back' ? 0.9 : 1), low = d.face === 'back' ? to + clamp(shin - thigh, 0, 1) * 0.3 : d.face === 'front' ? shin : (to + shin) / 2;
          lo += (Math.min(lo, -2.3) - lo) * tuck; first += (to - first) * tuck; second += (low - second) * tuck; floor2 -= tuck * 4; roof2 += tuck * 4;
          tz *= 1 - tuck; zlo -= tuck * 2; zhi += tuck * 2;
        }
        tx = first;
        if (lo > hi) { if (d.face === 'front') lo = hi; else hi = lo; }
      } else if (c.onHips) {                                 // the thighs push the coat tails away
        const L = pitch(this.q[13]), R = pitch(this.q[16]), wide = 0.05;
        if (c.z > 0) hi = Math.min(hi, c.x > wide ? L : c.x < -wide ? R : Math.min(L, R));
        else if (c.z < 0) lo = Math.max(lo, c.x > wide ? L : c.x < -wide ? R : Math.max(L, R));
        if (lo > hi) { if (c.z > 0) lo = hi; else hi = lo; }
      }
      tx = clamp(tx, lo, hi); tz = clamp(tz, -d.maxZ, d.maxZ);
      const n = c.objs.length, gust = d.sway * (1 + Math.min(speed, 6) * 0.3);
      for (let k = 0; k < steps; k++) for (let i = 0; i < n; i++) {
        const share = second !== null ? (i ? 0 : 1) : n === 1 ? 1 : i === 0 ? 0.62 : 0.38 / (n - 1), stiff = d.stiff * (1 - 0.15 * i) * (1 + 4 * tuck), slow = d.damp * (1 + 1.6 * tuck);
        const gx = tx * share + (second !== null && i ? (second - tx) / (n - 1) : 0) + Math.sin(t * d.swayFreq - i * 0.9 + c.phase) * gust * (0.4 + i * 0.5);
        const gz = tz * (second !== null ? (i ? 0 : 1) : share) + Math.sin(t * d.swayFreq * 0.73 - i * 0.7 + c.phase * 1.7) * gust * 0.4;
        c.vx[i] += (stiff * (gx - c.ax[i]) - slow * c.vx[i]) * h;
        c.vz[i] += (stiff * (gz - c.az[i]) - slow * c.vz[i]) * h;
        c.ax[i] += c.vx[i] * h; c.az[i] += c.vz[i] * h;
        if (i === 0) {
          if (c.ax[0] < lo) { c.ax[0] = lo; if (c.vx[0] < 0) c.vx[0] = 0; }
          if (c.ax[0] > hi) { c.ax[0] = hi; if (c.vx[0] > 0) c.vx[0] = 0; }
          const zl = Math.max(zlo, -d.maxZ), zh = Math.min(zhi, d.maxZ);
          if (c.az[0] < zl) { c.az[0] = zl; if (c.vz[0] < 0) c.vz[0] = 0; }
          if (c.az[0] > zh) { c.az[0] = zh; if (c.vz[0] > 0) c.vz[0] = 0; }
        } else if (second !== null && i === 1) {      // the lower half stays off the shin
          if (c.ax[0] + c.ax[1] > roof2 + 0.06) { c.ax[1] = roof2 + 0.06 - c.ax[0]; c.vx[1] = Math.min(c.vx[1], 0); }
          if (c.ax[0] + c.ax[1] < floor2 - 0.1) { c.ax[1] = floor2 - 0.1 - c.ax[0]; c.vx[1] = Math.max(c.vx[1], 0); }
        }
      }
      for (let i = 0; i < n; i++) c.objs[i].rotation.set(c.ax[i], 0, c.az[i]);
    }
  }

  /** Blinking, glances, and a face that takes part in the fight. */
  face(dt) {
    const { anim, bones, faces, gaze, voice } = this, name = anim.current ?? '', out = name === 'death';
    if (voice) voice.update(dt, out);
    if (faces.length || bones.jaw) {
      let shut = 0;
      if (this.blinkP >= 0) {
        this.blinkP += dt;
        shut = this.blinkP < 0.07 ? this.blinkP / 0.07 : 1 - (this.blinkP - 0.07) / 0.13;
        if (this.blinkP > 0.2) { this.blinkP = -1; shut = 0; this.blinkT = Math.random() < 0.15 ? 0.15 : (1.8 + Math.random() * 4.5) * (voice?.mood.lids ?? 1); }
      } else if ((this.blinkT -= dt) <= 0) this.blinkP = 0;
      if (out && anim.time01 > 0.5) shut = 1;
      const strike = /^(attack|heavy|special|taunt|roar)/.test(name), hurt = /^(hit|stagger|death|blockhit)/.test(name);
      const m = voice?.mood, mouth = voice?.mouth, calm = !strike && !hurt;
      this.shut = shut;
      this.set('blink', Math.max(shut, -0.55 * smooth(0.04, 0.3, gaze.y), calm ? (m?.lid ?? 0) * (1 - shut) : 0), 1, dt);           // who looks up opens the lids
      const open = strike ? 0.45 : hurt ? 0.6 : 0;
      this.set('mouthOpen', Math.max(open, mouth?.open ?? 0), mouth?.on ? 60 : 12, dt);
      this.set('mouthWide', calm ? mouth?.wide ?? 0 : 0, mouth?.on ? 45 : 10, dt);
      this.set('mouthRound', calm ? mouth?.round ?? 0 : 0, mouth?.on ? 45 : 10, dt);
      this.set('browDown', strike || name === 'block' ? 0.8 : hurt ? 0.5 : m?.browDown ?? 0, 9, dt);
      this.set('browUp', name === 'down' ? 0.7 : calm ? clamp((m?.browUp ?? 0) + (voice?.brow ?? 0), 0, 1) : 0, 8, dt);
      const fear = this.motion?.fear ?? 0;
      this.set('fear', name === 'down' ? 0.6 : Math.max(calm ? m?.fear ?? 0 : 0, fear * 0.7), 4, dt);
      this.set('smile', calm && name !== 'down' ? clamp((this.tpl.def.smile ?? 0) * (m ? m.ease : 1) * (1 - fear) + (m?.smile ?? 0) + (this.wide ? 0 : (mouth?.wide ?? 0) * 0.3), -0.85, 1) : 0, mouth?.on ? 7 : 3, dt);
      if (bones.jaw && !this.talks) bones.jaw.rotation.x = damp(bones.jaw.rotation.x, Math.max(open, mouth?.open ?? 0) * 0.3, 40, dt);
    }
    if (!bones.eyeL && !bones.eyeR) return;
    gaze.t -= dt;
    if (gaze.t <= 0) {
      const wide = this.lookAt ? 0.05 : 0.2;
      gaze.tx = (Math.random() - 0.5) * 2 * wide; gaze.ty = (Math.random() - 0.6) * wide;
      gaze.t = 0.5 + Math.random() * Math.random() * 3;
    }
    let x = gaze.tx, y = gaze.ty;
    const at = this.lookAt ?? (feature('motion') ? this.motion?.eyes : null);
    if (at && bones.head) {
      _m.copy(bones.head.matrixWorld).invert();
      _v.copy(at).applyMatrix4(_m).sub(bones.eyeL?.position ?? _v2.set(0, 0, 0));
      const away = this.voice?.away;
      if (away) { x += away.x * 0.8; y -= away.y * 0.8; }
      x += clamp(Math.atan2(_v.x, _v.z), -0.5, 0.5); y += clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.3, this.tpl.id === 'halfling' ? 0.2 : 0.3);
    }
    gaze.x = damp(gaze.x, x, 34, dt); gaze.y = damp(gaze.y, y, 34, dt);
    for (const e of [bones.eyeL, bones.eyeR]) if (e) { e.rotation.set(-gaze.y, gaze.x, 0, 'YXZ'); e.position.z = (e.userData.z ??= e.position.z) - 0.0022 * (this.shut ?? 0) * this.tpl.rest[4].y / 1.6; }     // the closing lid must not be pierced
  }

  set(morph, value, rate, dt) {
    for (const m of this.faces) {
      const i = m.morphTargetDictionary[morph];
      if (i === undefined) continue;
      const now = m.morphTargetInfluences[i];
      m.morphTargetInfluences[i] = morph === 'blink' ? value : damp(now, value, rate, dt);
    }
  }

  dispose() {
    if (this.active) this.setActive(false);
    bodies.delete(this);
    for (const c of this.cloths) c.solver.dispose?.();
    for (const m of this.materials) m.dispose();
    for (const s of this.skeletons) s.dispose();
  }
}

/** Every living body. */
export const bodies = new Set();

/** Turn a rotation by small angles (radians) after its own. */
function turn(q, x, y, z) { q.multiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ'))); }
const twistY = (q) => { let a = 2 * Math.atan2(q.y, q.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; };
/** Swing of a thigh about the hips' cross axis: negative = forward. */
const pitch = (q) => { _v3.set(0, -1, 0).applyQuaternion(q); return Math.atan2(-_v3.z, -_v3.y); };

/**
 * Put a realistic body on a figure made by buildCharacter(). The figure's dispose() takes the body with it.
 * @returns {RealBody|null} null when no body is loaded for its id
 */
export function dress(character) {
  const tpl = templates.get(character?.id);
  if (!tpl || !character.rig?.mesh) return null;
  if (character.real) return character.real;
  const body = tpl.create?.(character) ?? new RealBody(character, tpl), dispose = character.dispose;
  character.real = body;
  character.dispose = () => { body.dispose(); character.real = null; character.dispose = dispose; dispose.call(character); };
  return body;
}

/** Take the body off again. */
export function undress(character) {
  const body = character?.real;
  if (!body) return;
  body.dispose();
  character.real = null;
}

const _hang = new THREE.Vector3();
const _frustum = new THREE.Frustum(), _ball = new THREE.Sphere();
let count = 0, then = 0, acting = false;

/** How many drawn frames a body may keep its pose: 0 = move now. Nobody notices a third of the frames missing at forty metres, or anything behind the camera. */
function patience(b, cam) {
  const at = b.character.group.position;
  if (b.held || b.heldW > 0 || b.lookAt || !cam) return 0;
  _ball.center.set(at.x, at.y + b.character.height * 0.5, at.z); _ball.radius = b.character.height * 0.9 + 1.4;                    // with room for its shadow and the turn of a head
  const d = _ball.center.distanceTo(cam.position);
  if (!_frustum.intersectsSphere(_ball) && d > 3.5) return d < 12 ? 12 : 30;
  return d < 24 ? 0 : d < 40 ? 1 : d < 65 ? 2 : 4;
}

/** Called with every updateBodies(), before anybody moves. */
export const everyFrame = new Set();

/** All bodies follow their drivers. Once per drawn frame, after the simulation and before rendering. */
export function updateBodies() {
  const cam = G.camera, now = performance.now(), real = Math.min(0.1, (now - then) / 1000);
  count++; then = now;
  if (!acting && G.ui?.bark && G.events && G.script) { acting = true; import('./speech.js').then((m) => m.installActing()).catch((err) => console.warn('[pilot] nobody speaks:', err)); }
  if (cam) { cam.updateMatrixWorld(); _frustum.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, _q4.copy(cam.matrixWorld).invert())); }
  for (const fn of everyFrame) fn(real);
  for (const b of bodies) {
    if (!b.active) continue;
    if (!b.pending && G.state === 'dialogue') b.pending = real;                                // the game stands still while people talk, but nobody turns to stone
    const wait = patience(b, cam), sleeps = wait >= 12;
    if (b.asleep && !sleeps) { b.motion?.reset(); b.pending = Math.min(b.pending || 1 / 60, 1 / 30); for (const c of b.cloths ?? NONE) c.solver.reset?.(); }          // seen again: at once in the right pose
    b.asleep = sleeps;
    if (wait && b.posed && (b.skipped = (b.skipped ?? 0) + 1) <= wait) continue;                // whoever is new takes his pose at once, however far away
    b.skipped = 0; b.posed = true;
    b.update();
  }
}

/**
 * One takes the other up in his arms (Milo to the fire bowl). Only the picture: both figures stay where the game has them.
 * @param {object} holder, carried characters (actor.visual) @param {{up?:number}} [o] seconds until he hangs in the hands
 * @returns {{end:() => void}|null} null when one of them wears no body
 */
export function liftUp(holder, carried, o = {}) {
  const a = holder?.real, b = carried?.real;
  if (!a?.active || !b?.active || !a.motion || !b.motion) return null;
  a.motion.act('lift'); b.motion.act('lifted'); b.held = { by: a, up: 1.45, ...o };
  return { end() { if (b.held?.by !== a) return; b.held = null; b.motion.act(null); a.motion.act('place', { dur: 1.2 }); } };
}

/** Same object as buildCharacter(id, opts), in the realistic look when its asset is loaded (see prepareCharacter). */
export function createRealCharacter(id, opts = {}) {
  const character = buildCharacter(id, opts);
  dress(character)?.setActive(true);
  return character;
}

export const bodyStats = () => ({ templates: [...templates.values()].map((t) => ({ id: t.id, triangles: Math.round(t.triangles), draws: t.skins.length, bytes: t.bytes })), living: bodies.size });
