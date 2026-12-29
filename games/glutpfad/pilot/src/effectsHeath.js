// Effects of the Räuberpass (chapter 4 only; effects.js fetches this file next to effectsForest.js, see `joined` there): crossbow bolts that fly
// and stay in the ground, the door that comes down as a club, dust and grass under running feet, Varga's smoke, leap and salvo.
// People are beaten here, not killed: whoever has lost lies still for a while, gets up and runs; Varga goes down on one knee and stays there
// until the story takes over. Nothing bleeds, burns or crumbles.
//   burst(type, p, k, n) / ring(p, r1, dur, color) → true when it has drawn it · shot(p, o) · update(dt, camera) · clear() · setActive(on)
// The game's rules are not touched: a beaten figure has given its reward and counts as gone before anything here begins.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { getNoiseTexture } from '../../src/render/materials.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + (b - a) * Math.random(), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DUST = [0.42, 0.37, 0.29], EARTH = [0.20, 0.165, 0.125], SMOKE = [0.33, 0.33, 0.34], DARK = [0.13, 0.13, 0.135];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), Z = new THREE.Vector3(0, 0, 1);
const PEOPLE = new Set(['raeuber', 'raeuber_schuetze', 'raeuber_schlaeger', 'varga']), BOLTS = 40;

/** A short, thick bolt with an iron head and two leather vanes, pointing along +z, tip at 0. */
function boltShape() {
  const pos = [], nor = [], col = [], idx = [], ring = (z, r, c, n = 6) => { const o = pos.length / 3; for (let j = 0; j <= n; j++) { const a = j / n * TAU; pos.push(Math.cos(a) * r, Math.sin(a) * r, z); nor.push(Math.cos(a), Math.sin(a), 0); col.push(...c); } return o; };
  const wood = [0.20, 0.125, 0.065], iron = [0.16, 0.16, 0.17], vane = [0.30, 0.085, 0.055], join = (a, b, n = 6) => { for (let j = 0; j < n; j++) idx.push(a + j, b + j, a + j + 1, a + j + 1, b + j, b + j + 1); };
  join(ring(0, 0.0008, iron), ring(-0.05, 0.011, iron)); join(ring(-0.05, 0.011, iron), ring(-0.09, 0.0075, iron)); join(ring(-0.09, 0.0075, wood), ring(-0.42, 0.0075, wood)); join(ring(-0.42, 0.0075, wood), ring(-0.421, 0.0005, wood));
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU, c = Math.cos(a), s = Math.sin(a), o = pos.length / 3; for (const [r, z] of [[0.006, -0.27], [0.028, -0.33], [0.030, -0.40], [0.006, -0.41]]) { pos.push(c * r, s * r, z); nor.push(-s, c, 0); col.push(...vane); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

// ── how somebody goes down on one knee (joints as in creatureLooks.js, radians; x bends forward, z outward)
const KNEE = { hips: [0.10, 0, 0], spine: [0.16, 0, 0], chest: [0.18, 0, 0], neck: [0.12, 0, 0], head: [0.26, 0, 0], upperArmL: [-0.62, 0, 0.10], foreArmL: [-0.95, 0, 0], upperArmR: [0.10, 0, -0.26], foreArmR: [-0.42, 0, 0], thighL: [-1.42, 0, 0.12], shinL: [1.50, 0, 0], footL: [-0.06, 0, 0], thighR: [0.12, 0, -0.06], shinR: [1.52, 0, 0], footR: [0.72, 0, 0] };
function kneel(body, dt) {
  const f = body.fallen; f.t += dt; if (!f.q) { f.q = body.q.map((q) => q.clone()); f.hip = body.hip.clone(); }
  const k = smooth(0.15, 1.15, f.t), breath = Math.sin(f.t * 2.6) * 0.03, rest = body.tpl.rest;
  body.joints.forEach((j, i) => { const p = KNEE[j.name]; _e.set((p?.[0] ?? 0) + (j.name === 'chest' ? breath : 0), p?.[1] ?? 0, p?.[2] ?? 0); body.q[i].copy(f.q[i]).slerp(_q.setFromEuler(_e), k); });
  const thigh = Math.abs(body.tpl.local[14].y); body.hip.set(f.hip.x * (1 - k), f.hip.y + (thigh + 0.07 - f.hip.y) * k, f.hip.z * (1 - k) + (rest[0].z - 0.02) * k);
}

export function createHeathEffects(kit) {
  const { root, puff, bit, spark, mark, count, groundAt } = kit, seen = new WeakMap(), beaten = [], flying = [], stuck = [], later = [];
  let active = false, time = 0, gustT = 2;
  const bolts = new THREE.InstancedMesh(boltShape(), new THREE.MeshStandardMaterial({ name: 'real:bolts', vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }), BOLTS); bolts.count = 0; bolts.visible = false; bolts.frustumCulled = false; bolts.castShadow = false; bolts.receiveShadow = true; bolts.name = 'real:fx:bolts';

  // ── small words
  const light = (x, y, z, color, intensity, dist, dur) => kit.light(_a.set(x, y, z), { color, intensity, dist, dur });
  const floor = (x, z, y = 0) => { const h = G.level?.heightAt?.(x, z); return Number.isFinite(h) ? h : y; };
  const hard = (x, z) => /wood|stone/.test(G.level?.surfaceAt?.(x, z) ?? '');
  const bone = (a, ...names) => { const own = a.visual?.real?.bones, drv = a.visual?.rig?.bones; for (const n of names) { const b = own?.[n] ?? drv?.[n]; if (b) return b.matrixWorld.elements; } return null; };
  const dust = (x, y, z, n, vx, vz, size, alpha = 0.36, tone = DUST) => { for (let i = count(n); i > 0; i--) puff(x + rnd(-0.3, 0.3) * size, y + rnd(0.04, 0.25), z + rnd(-0.3, 0.3) * size, vx * rnd(0.2, 1) + rnd(-0.6, 0.6), rnd(0.15, 0.6), vz * rnd(0.2, 1) + rnd(-0.6, 0.6), rnd(0.9, 1.8), 0.2 * size, rnd(0.7, 1.2) * size, tone, alpha, { drag: 1.9, rise: 0.1, wind: 1 }); };
  const grass = (x, y, z, n, vx, vz, up, wide = 0.3) => { if (hard(x, z)) return; for (let i = count(n); i > 0; i--) bit(Math.random() < 0.8 ? kit.BLADE : kit.LEAF, x + rnd(-wide, wide), y + rnd(0.03, 0.2), z + rnd(-wide, wide), vx * rnd(0.3, 1.1) + rnd(-1, 1), rnd(0.3, 1) * up, vz * rnd(0.3, 1.1) + rnd(-1, 1), rnd(1, 2), rnd(0.035, 0.07), 0.8, { fall: 3.4, drag: 1.8, turb: 2.5, wind: 1 }); };
  const clods = (x, y, z, n, vx, vz, up, wide = 0.2) => { for (let i = count(n); i > 0; i--) bit(kit.CHIP, x + rnd(-wide, wide), y + 0.04, z + rnd(-wide, wide), vx * rnd(0.2, 1) + rnd(-1.4, 1.4), rnd(0.35, 1) * up, vz * rnd(0.2, 1) + rnd(-1.4, 1.4), rnd(0.6, 1.4), rnd(0.012, 0.042), 0.42, { fall: 9.8, drag: 0.4, turb: 0, bounce: 0.2 }); };
  const splinters = (x, y, z, n, vx, vz, up) => { for (let i = count(n); i > 0; i--) bit(kit.CHIP, x + rnd(-0.12, 0.12), y + rnd(-0.1, 0.1), z + rnd(-0.12, 0.12), vx * rnd(0.3, 1.2) + rnd(-1.6, 1.6), rnd(0.1, 1) * up, vz * rnd(0.3, 1.2) + rnd(-1.6, 1.6), rnd(0.6, 1.5), rnd(0.014, 0.05), 0.95, { fall: 8.5, drag: 0.7, turb: 1, bounce: 0.25 }); };
  const sparks = (x, y, z, n, vx, vz, v) => { for (let i = count(n); i > 0; i--) spark(x, y, z, vx + rnd(-v, v), rnd(-0.2, 1) * v, vz + rnd(-v, v), rnd(0.12, 0.4), rnd(0.005, 0.008), [11, 8, 4.5], rnd(0.6, 1), true); };
  const cloud = (x, y, z, k) => { for (let i = Math.round(20 * k); i > 0; i--) { const a = rnd(0, TAU), v = rnd(0.4, 2.6); puff(x + Math.cos(a) * 0.2, y + rnd(0.1, 1.5), z + Math.sin(a) * 0.2, Math.cos(a) * v, rnd(0.1, 1.1), Math.sin(a) * v, rnd(1.3, 2.7), 0.45, rnd(1.4, 2.3) * k, Math.random() < 0.35 ? DARK : SMOKE, rnd(0.6, 0.85), { drag: 2.6, rise: 0.25, wind: 0.8, turb: 1 }); } };
  function impact(x, z, r, k) {                             // something heavy on the ground
    const y = groundAt(x, z, 0), stone = hard(x, z); clods(x, y, z, 22 * k, 0, 0, 5, r * 0.3); grass(x, y, z, 16 * k, 0, 0, 3.6, r * 0.4); dust(x, y, z, 6 * k, 0, 0, 1.2); mark(kit.DUSTED, x, z, r * 0.8, r * 0.8, rnd(0, TAU), 9, 0.9); mark(kit.CRACKS, x, z, r * 0.55, r * 0.55, rnd(0, TAU), 7, 0); if (stone) sparks(x, y + 0.05, z, 8, 0, 0, 3);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + rnd(-0.2, 0.2), s = Math.sin(a), c = Math.cos(a); dust(x + s * r * 0.3, y, z + c * r * 0.3, 1, s * r * 1.7, c * r * 1.7, 0.9, 0.4); }
  }

  // ── bolts
  function stick(p, d, life = 14) { if (stuck.length >= BOLTS - 12) stuck.shift(); stuck.push({ p: p.clone(), d: d.clone(), t: 0, life, w: rnd(20, 34) }); }
  function shot(p, o) {
    if ((o.kind ?? 'arrow') !== 'bolt') return; p.trail?.stop?.(); p.trail = null; const fall = !!o.visual; if (flying.length > 11) flying.shift();
    flying.push({ p, born: p.born, taken: p.age ?? 0, size: Math.max(1, (o.scale ?? 1)), was: p.pos.clone(), dir: p.vel.clone().normalize(), fall, t: 0 }); p.scale = 0;
    const s = o.source; if (s && !fall) { const y = p.pos.y; puff(p.pos.x, y, p.pos.z, 0, 0.2, 0, 0.5, 0.05, 0.22, DUST, 0.25, { drag: 2 }); }
  }
  function drawBolts(dt) {
    let n = 0; const put = (tip, dir, k, shake) => { if (n >= BOLTS) return; _q.setFromUnitVectors(Z, dir); if (shake) _q.multiply(_q2.setFromEuler(_e.set(shake, shake * 0.6, 0))); bolts.setMatrixAt(n++, _m.compose(tip, _q, _s.set(k, k, k))); };
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i], p = f.p; f.t += dt;
      const mine = p.active && (p.age ?? 1) + 1e-4 >= f.t - 0.3 && f.t < 4;
      if (mine) { f.was.copy(p.pos); if (p.vel.lengthSq() > 1e-3) f.dir.copy(p.vel).normalize(); put(_b.copy(p.pos).addScaledVector(f.dir, 0.2), f.dir, 1.25, 0); continue; }
      flying.splice(i, 1);                                  // it has struck: the ground, a wall or somebody
      const y = floor(f.was.x, f.was.z, f.was.y), hit = (G.actors ?? []).some((a) => a.alive && Math.hypot(a.pos.x - f.was.x, a.pos.z - f.was.z) < (a.radius ?? 0.4) + 0.7 && f.was.y < a.pos.y + 2);
      if (f.was.y - y < 1.4 && (!hit || f.fall)) { _a.copy(f.was); const down = Math.min(f.dir.y, -0.25); _b.copy(f.dir).setY(down).normalize(); _a.y = y - 0.10; stick(_a, _b); clods(_a.x, y, _a.z, 5, 0, 0, 2.2, 0.05); dust(_a.x, y, _a.z, 1.5, 0, 0, 0.45, 0.32); }
      else if (!hit) sparks(f.was.x, f.was.y, f.was.z, 5, -f.dir.x * 2, -f.dir.z * 2, 1.8);
    }
    for (let i = stuck.length - 1; i >= 0; i--) { const s = stuck[i]; s.t += dt; if (s.t > s.life) { stuck.splice(i, 1); continue; } _a.copy(s.p); _a.y -= 0.35 * smooth(s.life - 1, s.life, s.t); put(_a, s.d, 1.25, s.t < 0.6 ? Math.sin(s.t * s.w * 3) * 0.12 * Math.exp(-s.t * 7) : 0); }
    bolts.count = n; bolts.visible = n > 0; if (n) bolts.instanceMatrix.needsUpdate = true;
  }

  // ── what they do
  const state = (a) => { let s = seen.get(a); if (!s) seen.set(a, s = { x: a.pos.x, z: a.pos.z, act: null, t: 0, step: 0, up: [0, 0], air: false }); return s; };
  const passes = (s, t0, t) => s.was < t0 && t >= t0;
  function people(a, s, dt, near) {
    const id = a.visual.id, { x, z } = a.pos, y = groundAt(x, z, a.pos.y), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), def = s.def, wind = def?.windup ?? 0.5;
    if (near < 24 && s.speed > 2.2) { s.step += s.speed * dt; if (s.step > 1.1) { s.step = 0; dust(x, y, z, 1.2, -s.vx * 0.1, -s.vz * 0.1, 0.45, 0.26); grass(x, y, z, 1.2, s.vx * 0.2, s.vz * 0.2, 1.2, 0.15); } }
    if (!def) return;
    if (id === 'raeuber_schlaeger') {
      if (def.kind === 'slam' && passes(s, wind, s.at)) { const o = def.offset ?? 1.5, px = x + fx * o, pz = z + fz * o; impact(px, pz, def.r ?? 2.4, 1); const e = bone(a, 'sock_weaponTip', 'handR'); splinters(e ? e[12] : px, e ? Math.max(e[13], y + 0.15) : y + 0.3, e ? e[14] : pz, 14, fx, fz, 3.6); }
      if (def.kind === 'charge' && s.at > wind && s.speed > 4) { s.step += dt * s.speed; while (s.step > 0.7) { s.step -= 0.7; dust(x - fx * 0.3, y, z - fz * 0.3, 2.2, -fx, -fz, 1.1, 0.4); clods(x, y, z, 4, fx * 2, fz * 2, 2.6); grass(x, y, z, 4, fx * 2, fz * 2, 2.4); } }
    }
    if (id === 'varga') {
      if (def.kind === 'leap') { const up = (a.yOffset ?? 0) > 0.25; if (up && !s.air) dust(x, y, z, 5, -fx * 1.5, -fz * 1.5, 0.9); if (s.air && !up) impact(x, z, def.r ?? 3, 1.1); s.air = up; }
      if ((def.kind === 'lunge' || def.kind === 'charge') && s.at > wind && s.speed > 6) { s.step += dt * s.speed; while (s.step > 0.6) { s.step -= 0.6; dust(x, y, z, 1.8, -fx * 1.2, -fz * 1.2, 0.8, 0.36); grass(x, y, z, 3, fx * 3, fz * 3, 1.8); } }
      if (def.kind === 'melee' && s.speed > 1.5 && Math.random() < dt * 14) { dust(x, y, z, 1, 0, 0, 0.5, 0.26); grass(x, y, z, 2, -s.vz * 0.4, s.vx * 0.4, 1.4); }      // she turns on her heel
      if (def.kind === 'backstab' && s.fresh) { cloud(x, y, z, 1); light(x, y + 0.8, z, 0xffe0b0, 6, 6, 0.15); sparks(x, y + 0.2, z, 12, 0, 0, 3.5); }
    }
  }

  /** Beaten: down, a moment of quiet, up again and away. (The dead of the game have already been counted.) */
  function down(a, s, dt) {
    if (a.removed) return; const id = a.visual.id;
    if (!s.lost) { s.lost = true; s.hold = a.corpseTime; a.corpseTime = Infinity; s.stay = rnd(1.7, 2.9); s.gone = 0; s.v = 0; beaten.push(a); if (id !== 'varga' && beaten.length > 6) { const o = beaten.find((b) => b.visual?.id !== 'varga'); if (o) seen.get(o).hurry = true; } const p = a.pos; later.push([0.55, () => { dust(p.x, groundAt(p.x, p.z, p.y), p.z, 4, 0, 0, 0.9, 0.36); grass(p.x, groundAt(p.x, p.z, p.y), p.z, 6, 0, 0, 1.8); }]); }
    const t = a.deadT ?? 0;
    if (id === 'varga') {
      const body = a.visual.real; if (body && !body.fallen) { body.fallen = { t: 0, pose: kneel }; const p = a.pos; later.push([0.8, () => dust(p.x, groundAt(p.x, p.z, p.y), p.z, 4, 0, 0, 0.8)]); }
      if ((G.npcs ?? []).some((n) => n.visual?.id === 'varga') || t > 30) leave(a); return;      // behind the black picture somebody else takes her place
    }
    if (t < s.stay) return;
    if (!s.up2) { s.up2 = true; a.anim?.play?.('run', { fade: 1.05, loop: true }); const f = G.player?.pos ?? a.pos; s.way = away(a, Math.atan2(a.pos.x - f.x, a.pos.z - f.z)); }
    s.gone += dt; s.v = 4.6 * smooth(0.55, 1.6, s.gone); a.anim?.setMoveBlend?.(clamp(s.v / 4.6, 0.25, 1), Math.max(s.v, 1));
    const d = Math.atan2(Math.sin(s.way - a.yaw), Math.cos(s.way - a.yaw)); a.yaw += clamp(d, -5 * dt, 5 * dt);
    const x = a.pos.x, z = a.pos.z; if (s.v > 0.1) { a.moveBy(Math.sin(a.yaw) * s.v * dt, Math.cos(a.yaw) * s.v * dt); if (Math.hypot(a.pos.x - x, a.pos.z - z) < s.v * dt * 0.35) { s.stop = (s.stop ?? 0) + dt; if (s.stop > 0.25) { s.stop = 0; s.way = away(a, s.way + rnd(1.2, 2.2) * (Math.random() < 0.5 ? -1 : 1)); } } s.step += s.v * dt; if (s.step > 1.2) { s.step = 0; dust(a.pos.x, groundAt(a.pos.x, a.pos.z, a.pos.y), a.pos.z, 1.4, 0, 0, 0.5, 0.3); } }
    const cam = G.camera, far = Math.hypot(a.pos.x - cam.position.x, a.pos.z - cam.position.z); _a.set(a.pos.x, a.pos.y + 1, a.pos.z).project(cam); const out = _a.z > 1 || Math.abs(_a.x) > 1.12 || Math.abs(_a.y) > 1.2;
    if (far > 40 || s.gone > 14 || (out && s.gone > 1.6 && far > 6) || (s.hurry && (out || far > 16)) || (s.gone > 6 && far > 26)) leave(a);
  }
  /** The free way out: of nine directions the one that leads furthest, away from the player if possible. */
  function away(a, yaw) { let best = yaw, top = -1; const L = G.level; for (let i = 0; i < 9; i++) { const w = yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.42, s = Math.sin(w), c = Math.cos(w); let d = 1; while (d < 13 && (L?.isWalkable?.(a.pos.x + s * d, a.pos.z + c * d, 0.4) ?? true)) d += 1.5; const v = d - Math.abs(i) * 0.5; if (v > top) { top = v; best = w; } } return best; }
  function leave(a) { const i = beaten.indexOf(a); if (i >= 0) beaten.splice(i, 1); a.group.visible = false; a.corpseTime = (a.deadT ?? 0) - 3; }      // the game clears him away with its next step

  function owner(p) { let best = null, near = 1.6; for (const a of G.actors ?? []) { const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - (a.radius ?? 0.4) * 0.5; if (d < near) { near = d; best = a; } } return best; }

  /** Gusts over the ridge: a veil of dust from the road, blades and heather with it. */
  function gust(dt, camera) {
    if ((gustT -= dt) > 0) return; gustT = rnd(1.4, 4); const p = G.player?.pos ?? camera.position, w = kit.wind ?? { x: 1, z: 0.3 }, l = Math.hypot(w.x ?? 1, w.z ?? 0) || 1, wx = (w.x ?? 1) / l, wz = (w.z ?? 0) / l, a = rnd(0, TAU), r = rnd(5, 13), x = p.x + Math.sin(a) * r - wx * 3, z = p.z + Math.cos(a) * r - wz * 3, y = groundAt(x, z, p.y), bare = kit.dirt(x, z);
    if (bare > 0.25) for (let i = 0; i < 6; i++) puff(x + rnd(-1.2, 1.2), y + rnd(0.05, 0.3), z + rnd(-1.2, 1.2), wx * rnd(2, 3.6), rnd(0, 0.3), wz * rnd(2, 3.6), rnd(1.4, 2.6), 0.3, rnd(1, 1.8), DUST, 0.17, { drag: 0.5, rise: 0.05 });
    grass(x, y, z, 6, wx * 3, wz * 3, 1.6, 1.2);
  }

  return {
    quads: null, parts: [bolts], bolts, impact, cloud, beaten,
    setActive(on) { if (on === active) return; active = on; kit.foes?.tone(on ? [0.86, 0.66, 0.42] : null, on ? 2 : 0); if (on) root.add(bolts); else { bolts.removeFromParent(); beaten.length = flying.length = stuck.length = later.length = 0; } },
    clear() { flying.length = stuck.length = later.length = beaten.length = 0; bolts.count = 0; bolts.visible = false; },
    shot,
    burst(type, p, k, n) {
      const who = owner(p), id = who?.visual?.id, ours = PEOPLE.has(id);
      if (type === 'smoke' && ours && id === 'varga') { cloud(p.x, groundAt(p.x, p.z, p.y), p.z, 0.8); return true; }
      if (!ours) return false;
      if (!who.alive) return /dust|shadow|ash_puff|ember|smoke/.test(type);                                     // down() tells it
      if (type === 'shadow' || type === 'ash_puff') { const y = groundAt(p.x, p.z, p.y); dust(p.x, y, p.z, 3, 0, 0, 0.7); grass(p.x, y, p.z, 4, 0, 0, 1.6); return true; }      // he jumps out of the heather
      if (type === 'hit') {                                  // cloth, leather and mail: dust out of the coat, sparks off iron
        const f = G.player, l = f ? Math.hypot(p.x - f.pos.x, p.z - f.pos.z) || 1 : 1, dx = f ? (p.x - f.pos.x) / l : 0, dz = f ? (p.z - f.pos.z) / l : 0, crit = n >= 12, r = (who.radius ?? 0.4) * 0.7, x = p.x - dx * r, z = p.z - dz * r;
        sparks(x, p.y, z, crit ? 14 : 7, -dx * 2.2, -dz * 2.2, 2.4); for (let i = count(crit ? 4 : 2.4); i > 0; i--) puff(x + rnd(-0.1, 0.1), p.y + rnd(-0.12, 0.12), z + rnd(-0.1, 0.1), dx + rnd(-0.7, 0.7), rnd(-0.1, 0.5), dz + rnd(-0.7, 0.7), rnd(0.35, 0.7), 0.12, rnd(0.4, 0.6), DUST, 0.36, { drag: 3 });
        if (id === 'raeuber_schlaeger') splinters(x, p.y, z, crit ? 8 : 4, -dx * 1.5, -dz * 1.5, 2.2); else for (let i = count(3); i > 0; i--) bit(kit.FLAKE, x, p.y, z, dx + rnd(-1, 1), rnd(0, 1.4), dz + rnd(-1, 1), rnd(0.8, 1.6), rnd(0.014, 0.028), 0.5, { fall: 2, drag: 2.4, turb: 3 });
        light(x, p.y + 0.1, z, 0xffe0b0, crit ? 4 : 2.2, 3.6, 0.12); return true;
      }
      return false;
    },
    ring(p, r1, dur) {
      const who = owner(p); if (!who || !PEOPLE.has(who.visual?.id)) return false; const y = groundAt(p.x, p.z, p.y), n = Math.round(clamp(r1 * 4, 6, 18));
      for (let i = 0; i < n; i++) { const a = (i + rnd(-0.3, 0.3)) / n * TAU, v = r1 / Math.max(dur, 0.2) * 0.6, s = Math.sin(a), c = Math.cos(a); dust(p.x + s * r1 * 0.2, y, p.z + c * r1 * 0.2, 1, s * v, c * v, clamp(r1 * 0.3, 0.5, 1.2), 0.36); } return true;
    },
    update(dt, camera) {
      if (!active) return; time += dt;
      if (dt > 0) {
        for (let i = later.length - 1; i >= 0; i--) if ((later[i][0] -= dt) <= 0) { const [, fn] = later[i]; later.splice(i, 1); fn(); }
        for (const a of G.enemies ?? []) {
          const id = a.visual?.id; if (!PEOPLE.has(id) || a.removed) continue;
          const s = state(a), near = Math.hypot(a.pos.x - camera.position.x, a.pos.z - camera.position.z), act = a.act ? a._act : null, def = act?.def ?? null;
          s.vx = (a.pos.x - s.x) / dt; s.vz = (a.pos.z - s.z) / dt; s.speed = Math.min(20, Math.hypot(s.vx, s.vz)); s.x = a.pos.x; s.z = a.pos.z;
          s.fresh = !!def && (s.act !== def || act.t < s.t); s.was = s.fresh ? -1 : s.t; s.at = act?.t ?? 0; s.def = def; s.act = def; s.t = s.at;
          if (!a.alive) { down(a, s, dt); continue; }
          if (near < 42) people(a, s, dt, near);
        }
        gust(dt, camera);
      }
      drawBolts(dt);
    },
  };
}
