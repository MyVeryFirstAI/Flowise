// What chapters 3 and 4 share: plank ways with ropes, landing stages, lanterns, torches, watchtowers and old masonry (things34.glb,
// tools/world_things3.py), and the workshop their own things are made with.
//   await loadShared();  const kit = createKit(ctx, more)      ctx: see CHAPTER1.md; `more`: further models by name
//   kit.stand(name, matrix, opt) what never moves · kit.mover(list, name, o, reach, base) what does · kit.steps functions of dt ·
//   kit.common(types) builds the props of these kinds · kit.finish() → { update, setTier, dispose, flames, movers }
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { loadModels } from './worldAssets.js';
import { item, Merge } from './worldScatter.js';
import { Carving, Mover, thingMaterial, withFx } from './worldObjects.js';
import { loadVillage } from './worldVillage.js';
import { FEATURES, pilotTier } from './tier.js';
import { SIGHT_PARS, sightBody, uSight } from '../../src/render/sight.js';

let shared = null, village = null;
export const loadShared = async () => { [shared, village] = await Promise.all([shared ?? loadModels('things34.glb'), loadVillage()]); };

export const TAU = Math.PI * 2, NEAR_SNAP = 60;
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const hash = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
/** Matrix of a place: turned about y, then x, then z. */
export const at = (x, y, z, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ')), _s.set(sx, sy, sz));
/** Something one metre long along +z, stretched from a to b. */
export const between = (a, b, wide = 1) => { const d = b.clone().sub(a), l = d.length(); return new THREE.Matrix4().compose(a, _q.setFromUnitVectors(Z, d.divideScalar(l || 1)), _s.set(wide, wide, l)); };
/** A model part put elsewhere, as a part again. */
export function moved(part, m, tint = 1) {
  const pos = part.pos.slice(), nor = part.nor.slice(), col = part.col.slice(), nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) { v.fromArray(pos, i).applyMatrix4(m).toArray(pos, i); v.fromArray(nor, i).applyMatrix3(nm).normalize().toArray(nor, i); }
  if (tint !== 1) for (let i = 0; i < col.length; i += 4) for (let k = 0; k < 3; k++) col[i + k] = Math.min(255, col[i + k] * tint);
  return { ...part, pos, nor, col };
}
/** Heights of planks from `a` to `b` (metres on the map): a hand's breadth over the ground, never lower than `least`, without steps. */
export function overGround(bed, a, b, least, over = 0.07) {
  const n = 24, h = Array.from({ length: n + 1 }, (_, i) => Math.max(bed(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)) + over, least)), s = h.map((v, i) => { let q = 0; for (let k = -3; k <= 3; k++) q += h[Math.min(n, Math.max(0, i + k))]; return Math.max(v, q / 7); });
  return (t) => { const x = clamp01(t) * n, i = Math.min(n - 1, Math.floor(x)); return mix(s[i], s[i + 1], x - i); };
}

export function createKit(ctx, more = {}) {
  const { level, def, H, group, lamps = [], dirt = [], blockers = [] } = ctx, own = ctx.own ?? ((o) => o), objects = level.objects ?? {}, bed = level.terrain?.groundAt ?? H, tide = level.waterLevel ?? -99;
  const P = { ...shared?.parts, ...more }, V = village?.parts ?? {}, part = (name) => (P[name] ?? V[name] ?? V[`${name}_0`] ?? ctx.kit?.parts?.[name])?.solid;
  let tier = ctx.tier?.() ?? pilotTier();
  const wild = def.id === 'ch03', mats = [own(thingMaterial(false, false, wild)), own(thingMaterial(true, false, wild))], mat = () => mats[(FEATURES[tier]?.rockDetail ?? 1) > 0 ? 0 : 1];
  const meshes = [], add = (mesh) => { group.add(mesh); meshes.push(mesh); own(mesh.geometry); return mesh; };
  const camAt = new THREE.Vector3(1e9, 0, 0), far = (o) => Math.hypot(o.x - camAt.x, o.z - camAt.z), steps = [], flames = [], movers = [], cells = new Map(), signs = new Carving(), fog = { value: 0 };
  const of = (type) => (def.props ?? []).filter((p) => p.type === type).map((p) => { const [x, z] = typeof p.at === 'string' ? def.pois[p.at] : p.at ?? [0, 0]; return { ...p, x, z, yaw: p.rot ?? 0, v: p.variant ?? 0, s: p.scale ?? 1 }; });
  const byId = (type) => Object.values(objects).filter((o) => o.type === type);
  const kit = {
    level, def, H, bed, tide, P, V, part, of, byId, objects, steps, flames, movers, signs, far, own, add, mat, lamps, dirt, blockers,
    /** What never moves, one mesh per 45 m. */
    stand(name, m, opt) {
      const p = typeof name === 'string' ? part(name) : name; if (!p) return;
      const k = `${Math.floor(m.elements[12] / 45)}:${Math.floor(m.elements[14] / 45)}`; if (!cells.has(k)) cells.set(k, new Merge()); cells.get(k).add(p, m, opt);
    },
    mover(list, name, o, reach, base) { const m = new Mover(list, mat(), name, base); add(m.mesh); m.o = o; m.reach = reach; movers.push(m); return m; },
    /** Did the game skip its own movement (loaded checkpoint, scene passed over)? */
    atOnce(o, value) { const c = o._channels?.[0]; return !c || Math.abs(c.v - (value ? 1 : 0)) < 0.02 || far(o) > NEAR_SNAP; },
    /** Calls run(t, on, dt) while the state `key` of o changes: t seconds since then, 1e3 when it is long done. */
    follow(o, key, long, run) { let was = null, t = 1e3; steps.push((dt) => { const on = !!o.state[key]; if (on !== was) { t = was === null || kit.atOnce(o, on) ? 1e3 : 0; was = on; if (t) run(1e3, on, 0); } if (t > long) return; t += dt; run(t > long ? 1e3 : t, on, dt); }); },
    /** Lies on the ground wherever that goes. */
    drape: (x, z, from = 0.25) => ({ warp: (q, ly) => { const k = clamp01(1 - (ly - from) / 0.6); if (k > 0) q.y += (bed(q.x, q.z) - bed(x, z)) * k; } }),
    lowest(x, z, r) { let y = bed(x, z); for (let a = 0; a < 6.2; a += 0.785) y = Math.min(y, bed(x + Math.cos(a) * r, z + Math.sin(a) * r)); return y; },
    /** Light on the ground and warm light for people from something that burns here. */
    shine(x, y, z, strength = 0.5, r = 4.4, k = 0.42, lit = () => true) { lamps.push({ x, z, r, k, nx: 0, nz: 0 }); flames.push({ x, y, z, strength, lit }); },
    /** Keeps plants and stones out. under: no boulder of the old world is drawn this near (inside a tent). */
    block(x, z, w, d, yaw = 0, under = 0) { blockers.push(item(x, H(x, z), z, yaw, 1, 1, { yaw, w, d, under })); },
  };

  /** Planks along a deck of the level ({ from, to, y(t) }, see openGround): their upper side is where feet stand. wide: metres; each 0.38 m one board. */
  function planks(d, wide, seed, { posts = 'rope', gap = 2.3 } = {}) {
    const [x0, z0] = d.from, [x1, z1] = d.to, len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, yaw = Math.atan2(ux, uz), R = (k) => hash(seed * 17.3 + k), k = wide / 1.95;
    const pt = (s, side, up = 0) => [x0 + ux * s + uz * side, d.y(s / len) + up, z0 + uz * s - ux * side], slope = (s) => -Math.atan2(d.y((s + 0.3) / len) - d.y((s - 0.3) / len), 0.6);
    const n = Math.round(len / 0.38);
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) * len / n, r = R(i); if (i > 1 && i < n - 2 && r < 0.022) continue;
      kit.stand(`wplank${Math.floor(R(i + 0.5) * 3.35)}`, at(...pt(s, (R(i + 0.2) - 0.5) * 0.10, (R(i + 0.7) - 0.5) * 0.014 - 0.006), yaw + (R(i + 0.9) - 0.5) * 0.07 + (r > 0.5 ? Math.PI : 0), (r > 0.5 ? -1 : 1) * slope(s), (R(i + 0.3) - 0.5) * 0.014, k, 1, len / n / 0.38), { tint: 0.80 + 0.36 * R(i + 0.4) });
    }
    const seg = Math.max(1, Math.round(len / gap)), step = len / seg, edge = wide / 2;
    for (let i = 0; i < seg; i++) for (const e of [-1, 1]) kit.stand('stringer', between(new THREE.Vector3(...pt(i * step, e * (edge - 0.24), 0.025)), new THREE.Vector3(...pt((i + 1) * step, e * (edge - 0.24), 0.025)), 0.82));
    if (posts === 'pile') {
      for (let i = 0; i <= seg; i++) for (const e of [-1, 1]) { const last = i === seg, tall = last || (i % 2 === 0 && R(i * 3 + e) > 0.35); kit.stand(`pile${tall ? 0 : 1}`, at(...pt(clampTo(i * step, 0.35, len - 0.25), e * (edge + (tall ? 0.10 : -0.16))), yaw + R(i) * 6)); }
      return { len, ux, uz, yaw, pt };
    }
    for (const e of [-1, 1]) {
      let last = null;
      for (let i = 0; i <= seg; i++) {
        const end = i === 0 || i === seg, s = clampTo(i * step, 0.12, len - 0.12), q = pt(s, e * (edge + 0.055)), tilt = end ? 0 : (R(i * 5 + e) - 0.5) * 0.14;
        kit.stand(`wpost${end ? 1 : 0}`, at(...q, yaw + (i === seg ? 0 : Math.PI), 0, tilt), { tint: 0.85 + 0.3 * R(i + 7 * e) });
        const head = new THREE.Vector3(q[0], q[1] + 0.98, q[2]).add(_p.set(-tilt * Math.cos(yaw), 0, tilt * Math.sin(yaw)));
        if (last && R(i * 7 + e * 3) > 0.09) kit.stand('rope', between(last, head)); else if (last && R(i + e) > 0.4) kit.stand('rope', between(last, new THREE.Vector3(...pt(s - step * 0.45, e * (edge + 0.25), -0.5))));      // one has come loose
        last = head;
      }
    }
    return { len, ux, uz, yaw, pt };
  }
  const clampTo = (x, a, b) => Math.min(b, Math.max(a, x));
  kit.planks = planks;

  /** Plain fire for things that are no brazier: same flames and coals as those (worldObjects.js). o needs { x, y, z, yaw, state: { lit } }. */
  kit.fire = (o, burn, y, h, set, opt) => { if (burn) ctx.kit?.burner(o, part(burn), `burn:${burn}`, 60); return ctx.kit?.hearth(o, y, h, set, opt); };

  const MAKE = {
    rope_bridge() { (level.decks ?? of('rope_bridge').map((p) => ({ type: 'rope_bridge', from: p.from, to: p.to, y: overGround(H, p.from, p.to, -99) }))).filter((d) => d.type === 'rope_bridge').forEach((d, i) => planks(d, 1.95, i + 1)); },
    lantern_post() {
      for (const p of of('lantern_post')) {
        const v = p.v % 2, y = H(p.x, p.z), c = Math.cos(p.yaw), q = Math.sin(p.yaw); kit.stand(`lantern${v}`, at(p.x, y, p.z, p.yaw)); dirt.push({ x: p.x, z: p.z, r: 1.6, k: 0.5 });
        for (const [lx, lz] of v ? [[-0.7, 0], [0.7, 0]] : [[0, 0.75]]) kit.shine(p.x + lx * c + lz * q, y + 2.85, p.z - lx * q + lz * c, v ? 0.42 : 0.55, 4.2, v ? 0.28 : 0.42);
      }
    },
    torch() { for (const p of of('torch')) { const y = H(p.x, p.z), o = { x: p.x, y, z: p.z, yaw: p.yaw, state: { lit: p.lit !== false } }; kit.stand('torch', at(p.x, y, p.z, p.yaw)); kit.fire(o, 'torch_burn', 1.82, 0.95, [[0, 0, 1.35, 1, 0], [0.04, 0.03, 0.95, 0.9, 0.4]], { smoke: 0.35, embers: 0.5 }); lamps.push({ x: p.x, z: p.z, r: 4.2, k: 0.4, nx: 0, nz: 0 }); dirt.push({ x: p.x, z: p.z, r: 1.4, k: 0.5 }); } },
    watchtower() {
      for (const p of of('watchtower')) {
        const v = p.v % 2, y = kit.lowest(p.x, p.z, 1.6); kit.stand(`watchtower${v}`, at(p.x, y, p.z, p.yaw)); dirt.push({ x: p.x, z: p.z, r: 3.6, k: 0.8 }); kit.block(p.x, p.z, 4, 4, p.yaw);
        if (v) { const o = { x: p.x, y, z: p.z, yaw: p.yaw, state: { lit: p.lit !== false } }; kit.fire(o, 'watchtower1_burn', 11.1, 1.5, undefined, { smoke: 0.6, set: [[0, 0, 1.45, 1, 0], [0.12, 0.05, 1.0, 0.9, 0.4]] }); }
      }
    },
    ruin_wall() { for (const p of of('ruin_wall')) { kit.stand(`rwall${p.v % 3}`, at(p.x, kit.lowest(p.x, p.z, 1.5), p.z, p.yaw)); dirt.push({ x: p.x, z: p.z, r: 3.0, k: 0.35 }); kit.block(p.x, p.z, [6.5, 9, 6.5][p.v % 3], 2, p.yaw); } },
    ruin_arch() { for (const p of of('ruin_arch')) { kit.stand('arch0', at(p.x, kit.lowest(p.x, p.z, 1), p.z, p.yaw)); dirt.push({ x: p.x, z: p.z, r: 3.4, k: 0.6 }); } },
    ruin_tower() { for (const p of of('ruin_tower')) { kit.stand('rtower', at(p.x, H(p.x, p.z), p.z, p.yaw)); dirt.push({ x: p.x, z: p.z, r: 4.6, k: 0.6 }); kit.block(p.x, p.z, 8, 8, p.yaw); } },
    pillar() { for (const p of of('pillar')) kit.stand('pier', at(p.x, H(p.x, p.z), p.z, p.yaw || hash(p.x) * 6, 0, 0, p.s)); },
    mine_cart() { for (const p of of('mine_cart')) { kit.stand('lorry', at(p.x, kit.lowest(p.x, p.z, 0.5), p.z, p.yaw, 0.03, -0.05)); } },
  };
  kit.common = (types) => { for (const t of types) MAKE[t](); };

  /** Put the cells together, after everything stands. */
  kit.finish = () => {
    const statics = [...cells.values()].map((c) => { const mesh = add(c.build(mat(), 'things')); withFx(mesh.geometry); return mesh; });
    if (signs.p.length) {                                   // strokes give way together with their stone where that stands before the hero
      const m = add(signs.build(fog, { uniforms: { uSight } })).material;
      m.vertexShader = m.vertexShader.replace('varying float vK, vFog;', 'varying float vK, vFog; varying vec3 vViewPosition;').replace('gl_Position =', 'vViewPosition = -mv.xyz; gl_Position =');
      m.fragmentShader = m.fragmentShader.replace('varying float vK, vFog;', `varying float vK, vFog; varying vec3 vViewPosition;\n${SIGHT_PARS}`).replace('void FX_MAIN() {', `void FX_MAIN() {\n${sightBody('0.3, 1.5', 0.12).replace('#include <clipping_planes_fragment>', '')}`);
    }
    let chosen = null;
    const self = {
      flames, movers, steps,
      update(dt, camera) {
        camAt.copy(camera.position); fog.value = G.scene?.fog?.density ?? 0;
        for (const f of steps) f(dt, camera);
        for (const m of movers) { m.mesh.visible = !m.gone && far(m.o) < m.reach; m.casts ??= m.mesh.castShadow; m.mesh.castShadow = m.casts && far(m.o) < 45; }      // far off nobody sees the shadow, but it costs a draw
        const t = G.state === 'playing' ? G.player?.interactTarget ?? null : null;                        // what the button would use gets a warm edge
        if (t !== chosen) { for (const m of movers) if (m.o === chosen || m.o === t) m.extra(3, m.o === t && t ? 1 : 0); chosen = t; }
      },
      setTier(name) { tier = name ?? pilotTier(); const m = mat(); for (const s of [...statics, ...(kit.more ?? []), ...movers.map((x) => x.mesh)]) s.material = m; for (const f of kit.onTier ?? []) f(); },
      dispose() { for (const m of meshes) m.removeFromParent(); for (const f of kit.onEnd ?? []) f(); },
    };
    self.update(0, { position: new THREE.Vector3(1e6, 0, 0) });
    return self;
  };
  return kit;
}
/** One mesh of one model that is never put together with others (a landmark). */
export function alone(kit, part, m, name) { const mesh = kit.add(new Merge().add(part, m).build(kit.mat(), name)); withFx(mesh.geometry); (kit.more ??= []).push(mesh); return mesh; }
