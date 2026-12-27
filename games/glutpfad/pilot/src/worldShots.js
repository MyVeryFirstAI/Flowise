// What flies in chapter 1: arrows, spears, the thrown axe, pebbles and the briars of the elf as real models with a streak of torn air.
// Arrows and spears that miss stay in the ground or in wood for a while. The game's own flight, hits and sounds stay as they are.
//   const shots = createProjectileLook({ parts, material, low, group, own });  shots.update(dt, camera) each frame · setTier() · dispose()
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { baseGeometry } from './worldScatter.js';

const HIDDEN = 31, STAY = 16, Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);
/** half: from the middle to the tip · deep: how far it goes into the ground · size: of the model · streak: length per speed, width, strength */
const LOOKS = {
  arrow: { cap: 90, half: 0.41, deep: 0.13, size: 1.12, streak: [0.070, 0.025, 0.50] }, spear: { cap: 24, half: 0.78, deep: 0.16, size: 1, streak: [0.055, 0.045, 0.24] },
  axe: { cap: 4, half: 0, size: 1.15, streak: [0.045, 0.16, 0.16] }, pebble: { cap: 8, half: 0, size: 1, streak: [0.05, 0.02, 0.18] }, thorn: { cap: 24, half: 0, size: 1 },
};
const lookOf = (p) => (p.kind === 'arrow' ? (/speer/.test(p.source?.typeId ?? '') ? 'spear' : 'arrow') : p.kind === 'axe' ? 'axe' : p.kind === 'rock' ? 'pebble' : p.kind === 'thorn' ? 'thorn' : null);
const KINDS = ['arrow', 'axe', 'thorn', 'rock'];

const STREAK_VERT = /* glsl */`
attribute vec4 iA, iB; varying vec3 vQ; uniform float uFogDensity;      // tip, half width · way back along the flight, strength
void main() {
  vec3 at = iA.xyz + iB.xyz * position.y, eye = normalize(cameraPosition - at), side = normalize(cross(iB.xyz, eye) + 1e-5);
  vec4 mv = viewMatrix * vec4(at + side * position.x * iA.w * (1.0 + 1.6 * position.y), 1.0); vQ = vec3(position.x, position.y, iB.w * exp(-uFogDensity * uFogDensity * mv.z * mv.z)); gl_Position = projectionMatrix * mv;
}`;
const STREAK_FRAG = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;
#define FX_MAIN main
varying vec3 vQ; uniform vec3 uTone;
void FX_MAIN() { float s = 1.0 - vQ.x * vQ.x, a = s * s * vQ.z * pow(1.0 - vQ.y, 1.7) * smoothstep(0.0, 0.05, vQ.y); if (a < 0.004) discard; gl_FragColor = vec4(uTone * a, a * 0.55); fxExtra = vec4(0.0, 0.0, 0.0, a * 0.55); }`;

export function createProjectileLook({ parts, material, low, group, own }) {
  const P = G.projectiles, mats = [material(false), material(true)], sets = {}, live = new Set(), stuck = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), d = new THREE.Vector3(), s3 = new THREE.Vector3(), at = new THREE.Vector3();
  for (const k in LOOKS) {
    const part = parts[k]?.solid; if (!part) continue;
    const flat = baseGeometry(part, THREE.BufferGeometry), g = own(new THREE.InstancedBufferGeometry()); g.index = flat.index; for (const n in flat.attributes) g.setAttribute(n, flat.attributes[n]);
    g.setAttribute('aFx', new THREE.BufferAttribute(new Uint8Array(part.pos.length / 3 * 4), 4, true));
    const a = new THREE.InstancedBufferAttribute(new Float32Array(LOOKS[k].cap * 16), 16).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iM', a); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, mats[low()]); mesh.name = `real:shot:${k}`; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.visible = false; group.add(mesh);
    sets[k] = { mesh, a, n: 0, cap: LOOKS[k].cap };
  }
  const STREAKS = 40, sg = own(new THREE.InstancedBufferGeometry()), sa = new THREE.InstancedBufferAttribute(new Float32Array(STREAKS * 4), 4).setUsage(THREE.DynamicDrawUsage), sb = new THREE.InstancedBufferAttribute(new Float32Array(STREAKS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); sg.setIndex([0, 1, 2, 0, 2, 3]); sg.setAttribute('iA', sa); sg.setAttribute('iB', sb);
  const SU = { uFogDensity: { value: 0 }, uTone: { value: new THREE.Vector3(0.5, 0.5, 0.5) } };
  const streaks = new THREE.Mesh(sg, own(new THREE.ShaderMaterial({ name: 'real:streak', uniforms: SU, vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })));
  streaks.name = 'real:streaks'; streaks.frustumCulled = false; streaks.matrixAutoUpdate = false; streaks.renderOrder = 6; streaks.visible = false; group.add(streaks);

  // the game spawns, we watch
  const spawn = P.spawn, wrapped = (o) => {
    const p = spawn(o); if (!p) return p;
    p.look = lookOf(p);                                     // p.taken === p.born: effectsFoes.js / effectsHeroes.js draw the body (the spear out of the hand, briars); the streak stays here
    if (!p.look || !sets[p.look]) return p;
    live.add(p);
    const done = p.onExpire;
    p.onExpire = (x) => { live.delete(p); rest(p); done?.(x); };
    return p;
  };
  P.spawn = wrapped;
  /** The end of a flight: in somebody → gone with the hit; in earth or wood → it stays, trembling. */
  function rest(p) {
    const L = LOOKS[p.look]; if (p.taken === p.born || !L.half || p.life <= 0 || p.returnTo || !G.level) return;
    if (p.hits.some((a) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < (a.radius ?? 0.5) + 0.35 && p.pos.y < a.pos.y + (a.height ?? 2) + 0.4 && !(p.pierce > 0))) return;
    const speed = p.vel.length(); if (speed < 2) return;
    d.copy(p.vel).divideScalar(speed); const size = sizeOf(p, L);
    q.setFromUnitVectors(Z, d);
    const ground = G.level.heightAt(p.pos.x, p.pos.z), earth = p.pos.y < ground + 0.12;
    if (earth && d.y > -0.10) d.y = -0.10;                                // it skims in rather than lying flat
    const back = (L.half * size - L.deep * (0.8 + 0.5 * Math.random()));
    if (stuck.length > 70) stuck.shift();
    stuck.push({ look: p.look, x: p.pos.x - d.x * back, y: p.pos.y - d.y * back, z: p.pos.z - d.z * back, q: q.clone(), size, roll: Math.random() * 6.28, t: 0, tip: L.half * size });
  }
  const sizeOf = (p, L) => L.size * (p.look === 'arrow' ? Math.min(1.12, Math.max(0.95, p.scale / 1.2)) : p.look === 'pebble' ? p.scale * 1.1 : p.look === 'thorn' ? 0.8 + 0.4 * ((p.index * 0.37) % 1) : 1);
  const put = (set, x, y, z, size) => { if (set.n >= set.cap) return; m4.compose(at.set(x, y, z), q, s3.setScalar(size)).toArray(set.a.array, set.n++ * 16); };

  function update(dt, camera) {
    for (const m of P.root.children) if (m.isInstancedMesh && m.layers.mask === 1 && KINDS.some((k) => m.geometry && sameKind(m, k))) m.layers.set(HIDDEN);
    for (const k in sets) sets[k].n = 0;
    let n = 0; const A = sa.array, B = sb.array;
    for (const p of live) {
      if (!p.active) { live.delete(p); continue; }
      const L = LOOKS[p.look], sp = p.vel.length() || 1, size = sizeOf(p, L); d.copy(p.vel).divideScalar(sp);
      q.setFromUnitVectors(Z, d);
      if (p.look === 'thorn') { const g = Math.min(1, p.age * 5) * Math.min(1, Math.max(0, p.life) * 4); q.setFromUnitVectors(Z, d.set(Math.sin(p.index * 2.1) * 0.35, 1, Math.cos(p.index * 1.3) * 0.35).normalize()); q.multiply(q2.setFromAxisAngle(Z, p.index)); const y = (G.level?.heightAt(p.pos.x, p.pos.z) ?? p.pos.y) - 0.9 * size * (1 - g); put(sets.thorn, p.pos.x, y, p.pos.z, size); continue; }
      if (p.def.spin) q.multiply(q2.setFromAxisAngle(X, p.spin)); else q.multiply(q2.setFromAxisAngle(Z, p.age * 9 + p.index));
      if (p.taken !== p.born) put(sets[p.look], p.pos.x, p.pos.y, p.pos.z, size);
      if (L.streak && n < STREAKS) { const len = Math.min(L.streak[0] * sp, p.age * sp), o = n++ * 4, w = Math.max(L.streak[1], camera.position.distanceTo(p.pos) * 0.0016); A[o] = p.pos.x; A[o + 1] = p.pos.y; A[o + 2] = p.pos.z; A[o + 3] = w * (p.heavy ? 1.8 : 1); B[o] = -d.x * len; B[o + 1] = -d.y * len; B[o + 2] = -d.z * len; B[o + 3] = L.streak[2] * (p.heavy ? 1.7 : 1) * Math.min(1, L.streak[1] / w * 1.5); }
    }
    for (let i = stuck.length - 1; i >= 0; i--) {
      const s = stuck[i]; s.t += dt; if (s.t > STAY) { stuck.splice(i, 1); continue; }
      const shake = 0.10 * Math.exp(-s.t * 9) * Math.sin(s.t * 62), sink = Math.max(0, s.t - STAY + 1.2) / 1.2;
      q.copy(s.q).multiply(q2.setFromAxisAngle(X, shake)).multiply(q2.setFromAxisAngle(Z, s.roll)); put(sets[s.look], s.x, s.y - sink * sink * s.tip * 1.4, s.z, s.size);
    }
    for (const k in sets) { const s = sets[k]; s.mesh.visible = s.n > 0; s.mesh.geometry.instanceCount = s.n; if (s.n) { s.a.clearUpdateRanges(); s.a.addUpdateRange(0, s.n * 16); s.a.needsUpdate = true; } }
    streaks.visible = n > 0; sg.instanceCount = n; if (n) { sa.needsUpdate = sb.needsUpdate = true; const f = G.scene?.fog; SU.uFogDensity.value = f?.density ?? 0; if (f) SU.uTone.value.set(f.color.r, f.color.g, f.color.b).multiplyScalar(1.5).addScalar(0.06); }
  }
  /** Which kind of the game an InstancedMesh draws (they carry no name): told by its number of corners, once. */
  const seen = new WeakMap();
  function sameKind(m, k) { if (!seen.has(m)) { let kind = null; for (const p of live) if (p.def.cap === m.instanceMatrix.count && m.count > 0) { const c = m.instanceMatrix.array; for (let i = 0; i < m.count; i++) if (Math.abs(c[i * 16 + 12] - p.pos.x) + Math.abs(c[i * 16 + 13] - p.pos.y) + Math.abs(c[i * 16 + 14] - p.pos.z) < 0.01) kind = p.kind; } if (!kind) return false; seen.set(m, kind); } return seen.get(m) === k; }
  return {
    update, stuck, live,
    setTier() { for (const k in sets) sets[k].mesh.material = mats[low()]; },
    dispose() { if (P.spawn === wrapped) P.spawn = spawn; live.clear(); stuck.length = 0; for (const m of P.root.children) if (m.layers.mask === 1 << HIDDEN) m.layers.set(0); },
  };
}
