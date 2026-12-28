// Realistic body of the Moorkriecher (tools/build_moor.py): six jointed legs that stand on the real ground and step in turns, a trunk that
// lies on the slope, everything else from the clips of the game's figure, which stays the invisible driver. Same outer shape as RealBody.
//   body.vary({ size, seed })      body.emerge(seconds)   it digs itself out of the mud; happens by itself when one appears near ground
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { loadAsset, clone } from './glb.js';
import { createRealMaterial } from './realMaterials.js';
import { bodies } from './realCharacter.js';
import { looks } from './creatureLooks.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt), near180 = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TRUNK = ['root', 'body', 'head', 'jaw', 'tail1', 'tail2'], FAR = 26;
const LEGS = [0, 1, 2].flatMap((i) => ['L', 'R'].map((s) => ({ i, side: s === 'L' ? 1 : -1, a: `a${i}${s}`, b: `b${i}${s}`, group: (i + (s === 'R' ? 1 : 0)) % 2 })));
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

export async function prepareBody(id, def) {
  const asset = await loadAsset(def.file), scene = asset.scene, joints = {}, skins = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); if (o.name) joints[o.name] ??= o; });
  for (const n of [...TRUNK, ...LEGS.flatMap((l) => [l.a, l.b])]) if (!joints[n]) throw new Error(`joint "${n}" is missing`);
  const at = (n) => new THREE.Vector3().setFromMatrixPosition(joints[n].matrixWorld), body = at('body'), rest = Array.from({ length: 19 }, () => body);
  rest[4] = at('head');
  return { id, def, scene, bytes: asset.bytes, joints, skins, chains: [], cloth: [], rest, toe: 0.05, heel: -0.05, triangles: skins.reduce((n, m) => n + m.geometry.index.count / 3, 0), look: looks[def.look] };
}
export const createBody = (character, tpl) => new CrawlerBody(character, tpl);

class CrawlerBody {
  constructor(character, tpl) {
    const { rig, anim } = character;
    Object.assign(this, { character, rig, anim, tpl, active: false, asleep: false, pending: 0, time: Math.random() * 40, held: null, cloths: [], weapons: [], voice: null, lookAt: null, faces: [], size: 1, ease: 1 });
    this.group = clone(tpl.scene); this.group.name = `real:${tpl.id}`; this.bones = {}; this.meshes = [];
    const effects = rig.material.userData.uniforms, made = new Map(); let skeleton = null;
    this.group.traverse((o) => {
      if (o.name) this.bones[o.name] ??= o;
      if (!o.isMesh) return;
      this.meshes.push(o);
      if (!made.has(o.material)) { const m = createRealMaterial(o.material, effects, { tint: tpl.def.tint }); tpl.look?.dress(m, effects, tpl); made.set(o.material, m); }
      o.material = made.get(o.material); o.castShadow = o.userData.solid = true; o.receiveShadow = false;
      if (skeleton) { o.skeleton.dispose(); o.bind(skeleton, o.bindMatrix); } else skeleton = o.skeleton;
      o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0), 1.9);
    });
    this.materials = [...made.values()]; this.skeletons = [skeleton];
    const b = this.bones; b.hips ??= b.body; b.chest ??= b.body; b.spine ??= b.body; b.neck ??= b.head;
    this.rootRest = rig.restRoot?.clone() ?? new THREE.Vector3(); this.trunk = TRUNK.map((n) => [rig.bones[n], b[n]]);
    this.legs = LEGS.map((L) => {
      const hip = b[L.a].position.clone(), knee = b[L.b].position.clone(), foot = new THREE.Vector3(L.side * 0.14, -0.56, [0.3, 0, -0.3][L.i] * 0.25);
      return { ...L, A: b[L.a], B: b[L.b], dA: rig.bones[L.a], dB: rig.bones[L.b], hip, knee, foot, home: new THREE.Vector3().addVectors(hip, knee).add(foot).add(b.body.position), la: knee.length(), lb: foot.length(), at: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, seat: 1 };
    });
    this.was = new THREE.Vector3(NaN, 0, 0); this.vel = new THREE.Vector3(); this.tilt = new THREE.Quaternion(); this.sag = 0; this.turn = 0; this.yaw = 0; this.dig = 0; this.wasOn = false;
    this.motion = { deed: null, partner: null, partnerT: 0, reset: () => { this.settled = false; }, act: () => false };
    this.sockets = Object.entries(rig.sockets).map(([name, node]) => { const mine = b[`sock_${name}`] ?? b[`sock_${{ handR: 'mouth', handL: 'mouth', weaponTip: 'mouth', lantern: 'chest' }[name] ?? 'chest'}`]; return { node, oldParent: node.parent, oldPos: node.position.clone(), parent: mine?.parent ?? b.body, pos: mine?.position.clone() ?? node.position.clone() }; });
    this.group.visible = false;
    anim.addHook((a, dt) => { if (this.active) this.pending = Math.min(0.25, this.pending + dt); });
    bodies.add(this);
  }
  vary({ size, seed } = {}) { if (size) this.size = size; if (seed !== undefined) this.seed = seed; }
  emerge(seconds = 0.9) { this.dig = seconds; this.digs = seconds; }
  act() { return false; }

  setActive(on) {
    if (on === this.active) return;
    this.active = on; const { rig } = this;
    if (on) {
      rig.mesh.layers.disableAll(); this.character.group.add(this.group); this.group.visible = true;
      for (const s of this.sockets) { s.parent.add(s.node); s.node.position.copy(s.pos); }
      if (!this.wasOn && G.state === 'play') this.emerge();
      this.wasOn = true; this.settled = false; this.pending = 0.001; this.update();
    } else {
      rig.mesh.layers.enableAll(); rig.mesh.layers.set(0); this.group.visible = false; this.group.removeFromParent();
      for (const s of this.sockets) { s.oldParent.add(s.node); s.node.position.copy(s.oldPos); }
    }
  }
  ground(x, z, y) { const h = G.level?.heightAt?.(x, z); return Number.isFinite(h) ? h : y; }

  update() {
    const own = this.character.group; if (!this.active || !own.visible) return;
    const dt = this.pending, { anim, bones: b } = this, name = anim._name ?? anim.current ?? 'idle'; this.pending = 0; this.time += dt;
    const s = this.rig.group.scale.y * this.size, p = own.position, yaw = own.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw), near = !G.camera || G.camera.position.distanceTo(p) < FAR;
    this.group.scale.setScalar(s); this.scale = s;
    for (const [from, to] of this.trunk) to.quaternion.copy(from.quaternion);
    b.root.position.copy(this.rig.bones.root.position);
    // how it really moves
    const way = Math.hypot(p.x - this.was.x, p.z - this.was.z), jump = !(way < 1.2) || !this.settled;
    if (jump) { this.vel.set(0, 0, 0); this.turn = 0; } else if (dt > 0) { this.vel.x = damp(this.vel.x, (p.x - this.was.x) / dt, 16, dt); this.vel.z = damp(this.vel.z, (p.z - this.was.z) / dt, 16, dt); this.turn = damp(this.turn, clamp(near180(yaw - this.yaw) / dt, -8, 8), 12, dt); }
    this.was.copy(p); this.yaw = yaw;
    const speed = Math.hypot(this.vel.x, this.vel.z), air = p.y - this.ground(p.x, p.z, p.y), dead = name === 'death', leap = name === 'attack2' || dead || air > 0.12 || speed > 8;
    this.ease = damp(this.ease, leap ? 0 : 1, leap ? 22 : 12, dt); const w = this.ease;
    // the trunk lies on the slope, breathes, leans into the way, works itself out of the mud
    const g = (x, z) => this.ground(p.x + (x * cos + z * sin) * s, p.z + (z * cos - x * sin) * s, p.y), front = g(0, 0.5), back = g(0, -0.5), left = g(0.45, 0), right = g(-0.45, 0);
    _v.set(-(left - right) / (0.9 * s), 1, -(front - back) / s).normalize(); _q.setFromUnitVectors(UP, _v); _q2.identity().slerp(_q, clamp(1 - air * 3, 0, 1)); this.tilt.slerp(_q2, jump ? 1 : 1 - Math.exp(-9 * dt));
    const mid = (front + back + left + right) / 4 - p.y; this.sag = jump ? mid : damp(this.sag, air > 0.12 ? 0 : mid, 14, dt);
    b.root.quaternion.premultiply(this.tilt); b.root.position.y += this.sag / s;
    if (this.dig > 0) {
      this.dig = Math.max(0, this.dig - dt); const k = this.dig / this.digs, out = smooth(1, 0.15, k);
      b.root.position.y -= 0.62 * (1 - out); _q.setFromEuler(_e.set(-0.55 * Math.sin(Math.PI * smooth(1, 0.1, k)), 0, 0.10 * Math.sin(k * 26) * k, 'YXZ')); b.root.quaternion.multiply(_q);
    }
    if (near && w > 0.3) { const t = this.time, run = smooth(1.5, 4.5, speed) * w; _q.setFromEuler(_e.set(0.02 * Math.sin(t * 13) * run, clamp(this.turn * 0.05, -0.3, 0.3), 0.035 * Math.sin(t * 11 + 1) * run, 'YXZ')); b.body.quaternion.multiply(_q); _q.setFromEuler(_e.set(0.04 * Math.sin(t * 1.7), clamp(this.turn * 0.07, -0.4, 0.4), 0.03 * Math.sin(t * 0.9 + 2), 'YXZ')); b.head.quaternion.multiply(_q); }
    // where trunk and hips are, in model space
    _m.compose(b.root.position, b.root.quaternion, _v.set(1, 1, 1)); const BQ = _q3.copy(b.root.quaternion).multiply(b.body.quaternion), BP = this.bp ??= new THREE.Vector3(); BP.copy(b.body.position).applyMatrix4(_m);
    if (jump || this.dig > 0) for (const l of this.legs) { l.t = 1; this.world(l.at, l.home.x, l.home.z, p, sin, cos, s); }
    if (jump) this.settled = true;
    this.stride(dt, p, sin, cos, s, speed);
    for (const l of this.legs) {
      // the foot of the driver: what the clip wants to do with this leg
      _v3.copy(l.foot).applyQuaternion(l.dB.quaternion).add(l.knee).applyQuaternion(l.dA.quaternion).add(l.hip); const raised = _v3.y - (l.home.y - b.body.position.y);
      _v3.applyQuaternion(BQ).add(BP);
      const busy = /^(attack1|special1|hit|stagger)$/.test(name) ? smooth(0.05, 0.18, raised) : 0; l.seat = damp(l.seat, w * (1 - busy), 20, dt);
      _v2.copy(l.at).sub(p); const x = (_v2.x * cos - _v2.z * sin) / s, z = (_v2.x * sin + _v2.z * cos) / s; _v2.set(x, _v2.y / s, z);
      _v2.lerp(_v3, 1 - l.seat); this.reach(l, _v2, BQ, BP);
    }
    if (dead) { const k = smooth(0.55, 1.2, anim.time ?? 1); for (const l of this.legs) if (k > 0) { _q.setFromEuler(_e.set(0, 0, l.side * -0.10 * k * Math.sin(this.time * (5 + l.i) + l.side) * Math.exp(-Math.max(0, (this.lying = (this.lying ?? 0) + dt / 6)) * 1.6), 'YXZ')); l.B.quaternion.multiply(_q); } } else this.lying = 0;
    const shade = G.renderer?.quality !== 'low'; if (shade !== this.shaded) { this.shaded = shade; for (const m of this.meshes) m.receiveShadow = shade; }
    const cast = this.rig.mesh.castShadow; if (cast !== this.casting) { this.casting = cast; for (const m of this.meshes) m.castShadow = cast; }
  }
  world(out, x, z, p, sin, cos, s) { out.x = p.x + (x * cos + z * sin) * s; out.z = p.z + (z * cos - x * sin) * s; out.y = this.ground(out.x, out.z, p.y); return out; }

  /** Three legs stand while three step; a foot steps when the body has left it behind. */
  stride(dt, p, sin, cos, s, speed) {
    const dur = lerp(0.20, 0.10, smooth(0.5, 5, speed)), far = lerp(0.10, 0.30, smooth(0.3, 4, speed)) * s; let up = [0, 0];
    for (const l of this.legs) if (l.t < 1) up[l.group]++;
    for (const l of this.legs) {
      const turn = this.turn * 0.12, hx = l.home.x * Math.cos(turn) + l.home.z * Math.sin(turn), hz = l.home.z * Math.cos(turn) - l.home.x * Math.sin(turn);
      this.world(_v, hx, hz, p, sin, cos, s);
      if (l.t < 1) {
        l.t = Math.min(1, l.t + dt / dur); const lead = 0.5 * far + speed * dur * (1 - l.t); l.to.copy(_v); if (speed > 0.15) { l.to.x += this.vel.x / speed * lead; l.to.z += this.vel.z / speed * lead; } l.to.y = this.ground(l.to.x, l.to.z, p.y);
        const k = smooth(0, 1, l.t); l.at.lerpVectors(l.from, l.to, k); l.at.y += Math.sin(Math.PI * l.t) * lerp(0.09, 0.17, smooth(0.5, 5, speed)) * s;
        if (l.t >= 1) { l.at.copy(l.to); this.onStep?.(l.at, speed); }
      } else {
        const d = Math.hypot(l.at.x - _v.x, l.at.z - _v.z);
        if (d > far * 2.6 || (d > far && !up[1 - l.group])) { l.t = 0; l.from.copy(l.at); up[l.group]++; if (d > 1.2 * s) { l.at.copy(_v); l.t = 1; } }
        else if (speed < 0.2 && d < far && Math.random() < dt * 0.10) { l.t = 0; l.from.copy(l.at); }                 // it never stands quite still
      }
    }
  }
  /** Two joints to a point in model space: the knee stays above and outside. */
  reach(l, T, BQ, BP) {
    const q = _q.copy(BQ).invert(); T.sub(BP).applyQuaternion(q).sub(l.hip);                                             // now in the space of the hip
    const d = clamp(T.length(), Math.abs(l.la - l.lb) + 0.02, l.la + l.lb - 0.005), dir = _v.copy(T).normalize(), a = Math.acos(clamp((l.la * l.la + d * d - l.lb * l.lb) / (2 * l.la * d), -1, 1));
    const pole = _v3.set(l.side * 0.35, 1, 0).applyQuaternion(_q2.identity()).addScaledVector(dir, -_v3.dot(dir)).normalize();
    const knee = (this.kn ??= new THREE.Vector3()).copy(dir).multiplyScalar(Math.cos(a) * l.la).addScaledVector(pole, Math.sin(a) * l.la);
    basis(l.A.quaternion, l.knee, l.foot, knee, _v2.copy(dir).multiplyScalar(d).sub(knee), this);
    // the shin: turn its rest direction to where the foot is, inside the frame of the thigh
    const shin = _v2.copy(dir).multiplyScalar(d).sub(knee).applyQuaternion(_q2.copy(l.A.quaternion).invert()).normalize(); l.B.quaternion.setFromUnitVectors(_v.copy(l.foot).normalize(), shin);
  }
  dispose() {
    if (this.active) this.setActive(false);
    bodies.delete(this); for (const m of this.materials) m.dispose(); for (const s of this.skeletons) s.dispose();
  }
}

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _A = new THREE.Matrix4(), _B = new THREE.Matrix4();
const frame = (m, along, other) => { _x.copy(along).normalize(); _z.crossVectors(_x, other).normalize(); _y.crossVectors(_z, _x); return m.makeBasis(_x, _y, _z); };
/** Rotation that brings thigh r0 (with shin r1) onto t0 (with t1): direction and plane of the bend. */
function basis(out, r0, r1, t0, t1) { frame(_A, r0, r1); frame(_B, t0, t1); out.setFromRotationMatrix(_B.multiply(_A.transpose())); }
