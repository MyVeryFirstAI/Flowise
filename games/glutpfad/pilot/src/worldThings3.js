// Things of chapter 3 "Die Sümpfe von Moorwacht" (things3.glb, tools/world_things3.py; shared with chapter 4: worldThings34.js): plank ways,
// landing stages and boats, the winch and the raft, two drawbridges, the peat cutters' stacks, the bulkhead, the lock, the three bowls with
// their signs, the tower in the lake with the channel in which the fire runs to it, the glowing moss.
//   await loadThings3();  const t = createThings3(ctx);      ctx: see CHAPTER1.md; same contract as createObjects of worldObjects.js
// Every thing mirrors the state of its game object; logic, sound and colliders of the old one stay. Houses of the drowned village: worldVillage.js.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { loadModels } from './worldAssets.js';
import { frontOf, INSTEAD, thingMaterial } from './worldObjects.js';
import { createGreatFire, loadBlaze } from './worldBlaze.js';
import { U } from './worldMaterials.js';
import { hearths } from './effects.js';
import { alone, at, between, clamp01, createKit, hash, loadShared, mix, moved, NEAR_SNAP, overGround, smooth, TAU } from './worldThings34.js';

let pack = null;
export const loadThings3 = async () => { [pack] = await Promise.all([loadModels('things3.glb'), loadShared(), loadBlaze().catch(() => null)]); INSTEAD.schott = pack.parts.schott.solid; };

const V3 = (x, y, z) => new THREE.Vector3(x, y, z), NONE = new THREE.Matrix4().makeScale(0, 0, 0);

export function createThings3(ctx) {
  const kit = createKit(ctx, pack.parts), { level, def, H, bed, tide, part, of, byId, objects, stand, steps, flames, far, dirt } = kit, script = def.script ?? [];
  kit.common(['rope_bridge', 'lantern_post', 'torch', 'watchtower', 'ruin_wall', 'ruin_arch', 'ruin_tower', 'pillar', 'mine_cart']);
  const soil = (x, z, r, k) => dirt.push({ x, z, r, k }), stepOf = (test) => script.findIndex(test);

  /** Nobody steps into planks from the side: where they lie more than a foot over the ground their edge holds bodies back (not looks or bolts). */
  const edges = (d, end) => {
    const len = Math.hypot(d.to[0] - d.from[0], d.to[1] - d.from[1]), ux = (d.to[0] - d.from[0]) / len, uz = (d.to[1] - d.from[1]) / len, q = d.half + 0.14, wall = (a, b) => level.addCollider?.({ x1: a[0], z1: a[1], x2: b[0], z2: b[1], thick: 0.14, h: 1.2, sight: false });
    for (const e of [-1, 1]) {
      const pt = (s) => [d.from[0] + ux * s + uz * e * q, d.from[1] + uz * s - ux * e * q], high = (s) => { const [x, z] = pt(s); return d.y(s / len) - bed(x, z) > 0.35; }; let s0 = -1;
      for (let s = 0; s <= len + 0.01; s += 0.25) { const h = high(Math.min(s, len)); if (h && s0 < 0) s0 = s; if (s0 >= 0 && (!h || s > len - 0.25)) { if (s - s0 > 0.4) wall(pt(s0), pt(Math.min(s, len))); s0 = -1; } }
    }
    if (end) wall([d.to[0] + uz * q, d.to[1] - ux * q], [d.to[0] - uz * q, d.to[1] + ux * q]);
  };

  // ── landing stages. The one at the shore of the tower stands aside, so that the channel of the fire has its way.
  const bowl = byId('brazier').find((o) => o.id === 'zuendschale'), tower = byId('beacon')[0], toTower = Math.atan2(tower.x - bowl.x, tower.z - bowl.z), docks = [];
  of('dock').forEach((p, i) => {
    const aside = Math.hypot(p.x - bowl.x, p.z - bowl.z) < 6 ? -1.55 : 0, yaw = aside ? toTower : p.yaw, ux = Math.sin(yaw), uz = Math.cos(yaw); let len = p.v === 1 ? 12 : 8;
    while (len < 24 && (bed(p.x + ux * len, p.z + uz * len) > tide - 0.35 || bed(p.x + ux * (len + 3), p.z + uz * (len + 3)) > tide - 0.35)) len += 0.8;      // it leads as far as there is water under a boat
    let s0 = 0; for (let s = 0; s < len - 5; s += 0.4) if (bed(p.x + uz * aside + ux * s, p.z - ux * aside + uz * s) > tide + 0.50) s0 = s;      // where the land ends for good
    const from = [p.x + uz * aside + ux * s0, p.z - ux * aside + uz * s0], to = [p.x + uz * aside + ux * len, p.z - ux * aside + uz * len], high = Math.max(tide + 0.52, bed(...from) + 0.05); len -= s0;
    const d = { type: 'dock', from, to, half: 1.4, y: (t) => high - 0.10 * smooth(0, 0.5, t) * (high > tide + 0.6 ? 1 : 0) }; level.addDeck?.(d); edges(d, !!aside); docks.push({ ...d, ...kit.planks(d, 2.8, 40 + i, { posts: 'pile', gap: 2.4 }) });
    soil(from[0] - ux, from[1] - uz, 2.6, 0.8); for (let s = 2; s < len + 7; s += 4) kit.block(from[0] + ux * s, from[1] + uz * s, 5, 5);
  });

  // ── Irla's winch and her raft
  for (const o of byId('lever')) if (o.id === 'winde') {
    const home = docks[0], away = docks[1], over = stepOf((b) => b.do === 'teleport' && b.to === 'dachspitze'), berth = (d, k) => ({ x: d.to[0] + d.ux * k, z: d.to[1] + d.uz * k, yaw: d.yaw }), here = berth(home, 2.98), there = berth(away, 2.98);
    // the raft carries as the planks do, wherever it lies
    for (const [d, after] of [[home, 0], [away, 1]]) { const q = { type: 'raft', from: d.to, to: [d.to[0] + d.ux * 5.4, d.to[1] + d.uz * 5.4], half: 1.6, y: () => tide + 0.24, on: () => ((G.script?.beatIndex ?? 0) > over ? 1 : 0) === after }; level.addDeck?.(q); edges(q, true); }
    const yaw = Math.atan2(here.x - o.x, here.z - o.z), m = kit.mover([{ part: part('winch') }], 'winch', o, 70, at(o.x, o.y, o.z, yaw)); soil(o.x, o.z, 2.6, 0.9); let a = 0, v = 0;
    steps.push((dt) => {
      const j = G.halfling?.job, busy = j && Math.hypot((j.x ?? 1e9) - o.x, (j.z ?? 1e9) - o.z) < 4.5; v += ((busy ? 2.1 + 1.1 * Math.sin(U.uTime.value * 2.6) : 0) - v) * Math.min(1, dt * 3);
      if (Math.abs(v) < 0.01 || !m.mesh.visible) return; a -= v * dt; const q = at(0, 0.92, 0, 0, a).multiply(at(0, -0.92, 0)); m.pose((id) => (id === 1 ? q : null));      // sticks and gives way: grit in the bearing
    });
    const raft = { x: here.x, z: here.z }, r = kit.mover([{ part: part('raft'), id: 0 }], 'raft', raft, 120, new THREE.Matrix4()); r.mesh.frustumCulled = false;
    const line = kit.mover([{ part: part('rope'), id: 0 }], 'towline', raft, 70, new THREE.Matrix4()); line.mesh.frustumCulled = false; line.mesh.castShadow = false;
    const drum = V3(o.x + Math.sin(yaw) * 0.16, o.y + 0.98, o.z + Math.cos(yaw) * 0.16); let shown = -1, late = 0;
    kit.flames.push({ get x() { return raft.x; }, y: tide + 2.4, get z() { return raft.z; }, strength: 0.6, lit: () => true });
    steps.push((dt) => {
      const gone = over >= 0 && (G.script?.beatIndex ?? 0) > over ? 1 : 0; late += dt; if (shown === gone && (far(raft) > 45 || late < 0.03)) return; late = 0; shown = gone;
      const b = gone ? there : here, t = U.uTime.value; raft.x = b.x; raft.z = b.z;
      const M = at(b.x + 0.05 * Math.sin(t * 0.31), tide + 0.02 * Math.sin(t * 0.9), b.z + 0.05 * Math.sin(t * 0.23 + 1), b.yaw + 0.012 * Math.sin(t * 0.27), 0.008 * Math.sin(t * 0.8 + 1), 0.010 * Math.sin(t * 0.67)); r.pose(() => M);
      line.gone = !!gone; if (!gone) line.pose(() => between(drum, V3(-1.5, 0.95, -2.1).applyMatrix4(M)));
    });
  }

  // ── boats: afloat where the ground lies deep enough, else drawn up on land; no two alike side by side
  const kahn = objects.schaleKahn;
  of('boat').forEach((p, i) => {
    const y = bed(p.x, p.z), afloat = y < tide - 0.32;
    if (afloat) { stand(`punt${i % 3 === 1 ? 1 : 0}`, at(p.x, tide - 0.13, p.z, p.yaw, 0.01, i % 3 === 1 ? 0.05 : 0.012)); return; }
    const g = kit.lowest(p.x, p.z, 0.6), sign = kahn && Math.hypot(p.x - kahn.x, p.z - kahn.z) < 6;
    if (sign || i % 3 === 1) stand('boat1', at(p.x, g - 0.02, p.z, p.yaw, 0.03, 0.36)); else if (i % 3 === 2) stand('wreck', at(p.x, g - 0.10, p.z, p.yaw, 0.02, 0.12), kit.drape(p.x, p.z)); else stand('punt0', at(p.x, g - 0.04, p.z, p.yaw, 0, -0.10));
    soil(p.x, p.z, 2.2, 0.5);
  });
  // the slipway beside the house: two beams with sleepers, down into the water
  for (const p of of('rail')) {
    const [x0, z0] = p.from, [x1, z1] = p.to, len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, y = overGround(bed, p.from, p.to, -9, 0.10), pt = (s, e, up = 0) => V3(x0 + ux * s + uz * e, y(s / len) + up, z0 + uz * s - ux * e), n = Math.round(len / 1.1);
    for (let i = 0; i <= n; i++) stand('stringer', between(pt(i * len / n, -0.95, 0.16), pt(i * len / n, 0.95, 0.16)), { tint: 0.75 });
    for (const e of [-0.52, 0.52]) for (let i = 0; i < 6; i++) stand('stringer', between(pt(i * len / 6, e, 0.36), pt((i + 1) * len / 6, e, 0.36), 0.66), { tint: 0.95 });
  }

  // ── peat: stacks where the old hay stood, sods set up to dry beside them, a spade left standing
  of('haystack').forEach((p, i) => {
    stand('peat', at(p.x, kit.lowest(p.x, p.z, 1.2), p.z, p.yaw || p.x, 0, 0, p.s)); soil(p.x, p.z, 3.2, 0.95);
    for (let k = 0, n = 0; k < 14 && n < 3; k++) { const a = hash(i * 9 + k) * TAU, r = 2.9 + 1.6 * hash(k + i * 3.3), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if ((level.terrain.pathDistance?.(x, z) ?? 9) < 2.4 || bed(x, z) < tide + 0.2) continue; stand('peatrow', at(x, bed(x, z), z, 0.6 + i + 0.1 * k), kit.drape(x, z, 0.5)); soil(x, z, 1.5, 0.9); if (++n === 2) stand('peatspade', at(x + 0.8, bed(x + 0.8, z), z, a, 0.10, 0.16)); }
  });

  // ── drawbridges: two leaves that meet in the middle, held by chains over a portal, stones as counterweights
  for (const o of byId('bridge')) {
    const d = (level.decks ?? []).find((q) => q.type === 'bridge' && Math.hypot((q.from[0] + q.to[0]) / 2 - o.x, (q.from[1] + q.to[1]) / 2 - o.z) < 1); if (!d) continue;
    const old = o.id === 'alteBruecke', W = Math.max(2.4, o.def?.width ?? 4.6), len = Math.hypot(d.to[0] - d.from[0], d.to[1] - d.from[1]), h = len / 2 - 0.02, yaw = Math.atan2(d.to[0] - d.from[0], d.to[1] - d.from[1]), base = at(o.x, 0, o.z), back = base.clone().invert();
    const side = [d.from, d.to].map(([x, z], i) => ({ frame: at(x, d.y(i), z, yaw + i * Math.PI), rest: Math.atan2(d.y(0.5) - d.y(i), h) })), list = [];
    const n = Math.round(h / 0.292), leaf = (i) => {
      const put = (name, m, tint) => list.push({ part: moved(part(name), m, tint), id: i });
      for (let k = 0; k < n; k++) { const r = hash(k * 3.1 + i * 17 + o.x); if (old && r < 0.17) continue; put(`plank${Math.floor(r * 4)}`, at((r - 0.5) * 0.1, -0.012, (k + 0.5) * h / n, (hash(k + i) - 0.5) * (old ? 0.06 : 0.02), 0, 0, W / 4.12, 1, h / n / 0.292), (old ? 0.62 : 0.82) + 0.3 * hash(k * 7 + i)); }
      for (const e of [-1, 0, 1]) put('stringer', at(e * (W / 2 - 0.35), 0, 0.02, 0, 0, 0, 1, 1, h - 0.04), 0.85);
      for (const e of [-1, 1]) put('hrail', at(e * (W / 2 - 0.08), 0.09, 0.1, 0, 0, 0, 1.2, 1.2, h - 0.2), 0.9);
    };
    leaf(0); leaf(1);
    const X = 2.32 * W / 4.6, top = 5.16, hold = V3(0, 0.12, h * 0.80), chain = part('draw_chain'), weight = part('draw_weight');
    for (let k = 0; k < 4; k++) { if (!(old && k === 1)) list.push({ part: chain, id: 2 + k }); list.push({ part: weight, id: 6 + k }, { part: chain, id: 10 + k }); }
    for (const s of side) { stand('draw_frame', s.frame.clone().multiply(at(0, 0, -0.22, 0, 0, 0, W / 4.6, 1, 1))); soil(s.frame.elements[12], s.frame.elements[14], 4, 0.8); }
    const m = kit.mover(list, `bridge:${o.id}`, o, 170, base), L0 = Math.hypot(hold.z, top - 0.12), up = old ? [1.12, 0.78] : [1.2, 1.2];
    /** k: 0 raised … 1 down */
    const set = (k, sway = 0) => {
      const M = [];
      side.forEach((s, i) => {
        const A = s.frame.clone().multiply(at(0, 0, 0, 0, -s.rest * k - up[i] * (1 - k))); M[i] = A;
        [-1, 1].forEach((e, j) => {
          const w = i * 2 + j, from = V3(e * X, top, 0), tip = V3(e * (X - 0.12), hold.y, hold.z).applyMatrix4(A).applyMatrix4(s.frame.clone().invert()), l = from.distanceTo(tip), y = Math.min(3.9, 3.9 - 0.55 * (L0 - l)), old1 = old && w === 1 ? 0.55 : y;
          M[2 + w] = s.frame.clone().multiply(between(from, tip)); M[6 + w] = s.frame.clone().multiply(at(e * X, old1, -0.46, w, 0.03 * Math.sin(sway * 3 + w) * (sway > 0 ? 1 : 0))); M[10 + w] = s.frame.clone().multiply(between(V3(e * X, top - 0.1, -0.40), V3(e * X, old1, -0.46)));
        });
      });
      m.pose((id) => back.clone().multiply(M[id]));
    };
    // a few boards where the water reaches further than the bridge
    side.forEach((s, i) => { const [ex, ez] = i ? d.to : d.from, vx = Math.sin(yaw) * (i ? 1 : -1), vz = Math.cos(yaw) * (i ? 1 : -1), y = d.y(i); let k = 0; while (k < 7 && bed(ex + vx * k, ez + vz * k) < y - 0.16) k += 0.4; if (k < 0.5) return;
      const way = { type: 'dock', from: [ex + vx * (k + 0.3), ez + vz * (k + 0.3)], to: [ex, ez], half: W / 2 - 0.4, y: () => y }; level.addDeck?.(way); edges(way); kit.planks(way, W - 0.8, 70 + i, { posts: 'pile', gap: 2.2 }); });
    if (old) { set(0); continue; }
    kit.follow(o, 'down', 4.4, (t, on) => {
      const k = smooth(0, 1, clamp01((t - 0.15) / 2.75)) ** (on ? 1.35 : 1), over = t - 2.9, hop = on && over > 0 && over < 1.2 ? 0.035 * Math.exp(-over * 4) * Math.abs(Math.sin(over * 11)) : 0; set(t > 900 ? (on ? 1 : 0) : on ? k - hop : 1 - k, t < 900 ? t : 0);
      if (on && over > 0 && !o.struck && t < 900) { o.struck = true; for (const e of [-1.5, 0, 1.5]) G.fx?.burst?.('dust', V3(o.x + Math.cos(yaw) * e, H(o.x, o.z) + 0.1, o.z - Math.sin(yaw) * e), { count: 6, scale: 0.8 }); G.fx?.burst?.('splash', V3(o.x, tide, o.z), { count: 12, scale: 1.2 }); }
      if (!on) o.struck = false;
    });
  }

  // ── lock
  for (const o of byId('gate')) {
    const base = at(o.x, o.y, o.z, o.yaw); stand('lock', base); soil(o.x, o.z, 5, 0.8); kit.block(o.x, o.z, 9, 3, o.yaw);
    const m = kit.mover([{ part: part('lock_gate') }, { part: part('draw_chain'), id: 2 }, { part: part('draw_chain'), id: 3 }], `lock:${o.id}`, o, 150, base); let drip = 0;
    kit.follow(o, 'open', 9, (t, on, dt) => {
      // it sticks in the mud, tears loose, climbs in jerks of the wheel; water runs off it for a while
      const u = clamp01((t - 0.5) / 3.1), k = t > 900 ? 1 : 0.02 * smooth(0, 0.4, t) + 0.98 * (u + 0.022 * Math.sin(u * TAU * 5)) * (u > 0 ? 1 : 0), lift = 3.36 * clamp01(on ? k : 1 - k), turn = lift / 0.20 * 0.5;
      const wheel = at(0, 6.62, 0, 0, -turn).multiply(at(0, -6.62, 0)); m.pose((id) => (id === 0 ? at(0, lift, 0) : id === 1 ? wheel : between(V3(id === 2 ? -1.2 : 1.2, 6.62, 0.2), V3(id === 2 ? -1.2 : 1.2, 3.5 + lift, 0), 0.8)));
      drip -= dt; if (on && t < 9 && t > 0.4 && drip < 0) { drip = 0.10 + 0.05 * t; const x = (hash(t * 91) - 0.5) * 4.2; G.fx?.burst?.('splash', V3(o.x + Math.cos(o.yaw) * x, H(o.x, o.z) + 0.05, o.z - Math.sin(o.yaw) * x), { count: 2, scale: 0.45 }); }
    });
  }
  for (const p of of('mine_support')) { stand('gallow', at(p.x, kit.lowest(p.x, p.z, 1.6), p.z, p.yaw)); const c = Math.cos(p.yaw), q = Math.sin(p.yaw); kit.shine(p.x + 1.3 * c, H(p.x, p.z) + 2.65, p.z - 1.3 * q, 0.5); }

  // ── the signs of the three bowls: willow, barrel, boat, cut into the pedestal, one on every side
  {
    const stone = ctx.kit?.parts?.brazier1?.solid, SIGN = { schaleWeide: willow, schaleFass: barrel, schaleKahn: boat }, sides = stone && [0, 1, 2, 3].map((k) => { const p = moved(stone, at(0, 0, 0, -k * Math.PI / 2)); return frontOf(p); });
    if (stone) for (const id in SIGN) {
      const o = objects[id]; if (!o) continue; const who = kit.signs.n++;
      for (let k = 0; k < 4; k++) { const M = at(o.x, o.y, o.z, o.yaw + k * Math.PI / 2, 0, 0, o.scale ?? 1), keep = new Map(), skin = (x, y) => { const key = `${Math.round(x * 50)},${Math.round(y * 50)}`; if (!keep.has(key)) keep.set(key, sides[k](x, y)); return V3(x, y, Math.max(keep.get(key), 0) + 0.012).applyMatrix4(M).toArray(); }; SIGN[id]((pts, turn) => kit.signs.line(pts.map(([x, y]) => [x, 0.62 + y]), 0.014, turn, who, skin)); }
      let v = 0; steps.push((dt) => { v = o.state.lit ? Math.min(1, v + dt / 1.8) : Math.max(0, v - dt); kit.signs.k.value[who] = 0.30 + 0.70 * v; });
    }
  }

  // ── the tower of Moorwacht, the channel that leads the fire to it, the shaft in which it climbs, the great bowl
  {
    const o = tower, B = V3(bowl.x, 0, bowl.z), side = 0.55, ux = Math.sin(toTower), uz = Math.cos(toTower), A = V3(bowl.x + ux * 0.95 + uz * side, bed(bowl.x, bowl.z) + 1.04, bowl.z + uz * 0.95 - ux * side), face = Math.atan2(A.x - o.x, A.z - o.z);
    const base = at(o.x, tide, o.z, face), whole = alone(kit, part('moorturm'), base, 'moorturm'); void B; kit.block(o.x, o.z, 13, 13, face);
    const E = V3(o.x + Math.sin(face) * 6.05, tide + 1.18, o.z + Math.cos(face) * 6.05), n = Math.round(A.distanceTo(E) / 2.4), seg = (i) => between(A.clone().lerp(E, i / n), A.clone().lerp(E, (i + 1) / n)), upright = (i) => { const M = seg(i), l = _v.setFromMatrixColumn(M, 2).length() / 2.4; return at(M.elements[12], M.elements[13], M.elements[14], Math.atan2(E.x - A.x, E.z - A.z), -Math.asin((E.y - A.y) / A.distanceTo(E)), 0, 1, 1, l); };
    const bedPart = part('rinne_bed'), list = []; for (let i = 0; i < n; i++) { stand('rinne', upright(i)); list.push({ part: moved(bedPart, upright(i)), id: 0 }); }
    list.push({ part: moved(part('moorturm_bed'), base), id: 0 });
    // the way of the spark: 0 … RUN along the channel, … 1 up the shaft and over the edge
    const RUN = 0.55, at0 = { x: (A.x + E.x) / 2, z: (A.z + E.z) / 2 }, coals = kit.mover(list, 'firechannel', at0, 260, new THREE.Matrix4()), share = new Float32Array(coals.n), one = bedPart.pos.length / 3; coals.mesh.castShadow = false; coals.mesh.frustumCulled = false;
    for (let i = 0; i < coals.n; i++) { const s = coals.share[i * 4 + 1] / 255; share[i] = i < one * n ? (Math.floor(i / one) + s) / n * RUN : RUN + (1 - RUN) * s; }
    const win = kit.mover([{ part: part('moorturm_win') }], 'towerlights', o, 400, base); win.mesh.castShadow = false;
    const pyre = { x: o.x, y: tide, z: o.z, yaw: face, state: { lit: false } }; ctx.kit?.burner(pyre, part('moorturm_burn'), 'moorturm:wood', 420, 9);
    const floor = tide + 12.15, blaze = createGreatFire({ x: o.x - Math.sin(face) * 0.2, y: floor + 0.15, z: o.z - Math.cos(face) * 0.2, scale: 2.5, bend: 0.24, body: 1, own: kit.own }); ctx.group.add(blaze.group); (kit.onTier ??= []).push(() => { blaze.setTier(); shone(); }); (kit.onEnd ??= []).push(() => blaze.dispose()); o.blaze = blaze;
    const fire = { value: new THREE.Vector4(o.x, floor + 2.2, o.z, 0) }, warm = [0, 1].map((low) => kit.own(fireLit(!!low, fire, floor))), shone = () => { whole.material = warm[kit.mat().name.endsWith('Low') ? 1 : 0]; }; shone();
    let front = 0, glow = 0;
    const flame = (s, x, y, z, h, more) => hearths.push({ x, y, z, h, r: 0.6, set: [[0, 0, 1.3, 0.85, hash(s * 9)], [0.10, 0.06, 0.95, 0.8, hash(s * 5)]], amp: () => smooth(s - 0.01, s + 0.05, front) * (o.state.lit ? 1 : 0), grow: () => 0.4 + 0.6 * smooth(s, s + 0.12, front), smoke: 0.15, embers: 0.7, ...more });
    for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8, q = A.clone().lerp(E, t); flame(t * RUN, q.x, q.y - 0.18, q.z, 1.45); if (i % 2) flames.push({ x: q.x, y: q.y + 0.5, z: q.z, strength: 0.8, lit: () => front > t * RUN && !!o.state.lit }); }
    for (let i = 0; i < 6; i++) { const y = 1.4 + i * 1.5, r = [5.75, 5.52, 5.30, 5.12, 5.0, 4.9][i]; flame(RUN + (1 - RUN) * (y - 1) / 9.8, o.x + Math.sin(face) * r, tide + y, o.z + Math.cos(face) * r, 3.0); }
    hearths.push({ x: o.x, y: floor + 1, z: o.z, h: 8, r: 6, set: [], amp: () => blaze.light, grow: () => 1, smoke: 0, embers: 0 }); hearths.version = (hearths.version ?? 0) + 1;
    flames.push({ x: o.x, y: floor + 3, z: o.z, strength: 9, lit: () => !!o.state.lit && blaze.light > 0 });
    let was = null, t = 0, key = -1, wins = -1;
    steps.push((dt, camera) => {
      const on = !!o.state.lit; if (on !== was) { t = on && (was === null || kit.atOnce(o, on)) ? 99 : 0; was = on; if (!on || t) blaze.set(on, true); pyre.state.lit = on && t > 0; }
      if (on && t < 99) { const old = t; t += dt; if (old < 3.7 && t >= 3.7) { blaze.set(true, false); pyre.state.lit = true; } if (t > 14) t = 99; }
      front = on ? (t < 2.2 ? RUN * (t / 2.2) ** 0.85 : Math.min(1, RUN + (1 - RUN) * ((t - 2.2) / 1.6))) : 0; glow = on ? 1 : 0; blaze.update(dt, camera); fire.value.w = on ? blaze.light * (0.92 + 0.08 * Math.sin(U.uTime.value * 7.3) * Math.sin(U.uTime.value * 4.1)) : 0;
      const k = Math.round(front * 120) + glow * 1000; if (k !== key && (coals.mesh.visible || key < 0 || t >= 99)) { key = k; coals.extra(0, (i) => glow * smooth(share[i] - 0.03, share[i] + 0.01, front)); coals.extra(1, (i) => glow * smooth(share[i] - 0.02, share[i] + 0.02, front)); const c = coals.col.array; for (let i = 0; i < coals.n; i++) c[i * 4 + 3] = 34 * glow * smooth(share[i] - 0.02, share[i] + 0.02, front); coals.col.needsUpdate = true; }
      const lit = on ? Math.min(8, Math.floor(Math.max(0, t - 4.4) / 0.7)) : 0; if (lit !== wins) { wins = lit; win.pose((id) => (id < lit ? null : NONE)); }          // "Jetzt zähle ich die Fenster."
    });
  }

  // ── glowing moss, where the script lets one gather it
  const found = []; script.forEach((b, step) => { if (b?.do === 'collect' && b.kind === 'glutmoos') for (const it of b.items ?? []) if (Array.isArray(it.at)) found.push({ step, x: it.at[0], z: it.at[1] }); });
  found.forEach((r, i) => {
    const v = i % 2, yaw = hash(i * 7.7) * TAU, o = { x: r.x, z: r.z }, y = Math.max(H(r.x, r.z), tide - 0.05), planks = H(r.x, r.z) > bed(r.x, r.z) + 0.03, M = at(r.x, y, r.z, yaw, 0, 0, 1.25); stand(`moss${v}`, M, planks ? undefined : kit.drape(r.x, r.z, 0.02));
    const p = part(`moss${v}_drops`), m = kit.mover([{ part: p, id: 0 }], `moss:${i}`, o, 50, M); m.mesh.castShadow = false;
    const deep = new Float32Array(m.n); for (let k = 0; k < m.n; k++) deep[k] = p.dat[k * 4 + 1] / 255;
    kit.flames.push({ x: r.x, y: y + 0.4, z: r.z, strength: 0.35, lit: () => !!item0 && !item0.state.taken });
    let item0 = null, taken = false, k = -1, shown = -1, gone = 0;
    steps.push((dt) => {
      const now = G.script?.beatIndex ?? 0;
      if (Math.abs(now - r.step) <= 1) for (const q of Object.values(level.objects ?? {})) if (q !== item0 && q.type === 'pickup' && q.kind === 'glutmoos' && (!q.state.taken || !item0) && Math.hypot(q.x - r.x, q.z - r.z) < 0.8) { item0 = q; taken = false; q.group?.traverse((c) => c.layers.disableAll()); }      // the old lump that floats; after a defeat there is a new one
      if (item0?.state.taken) taken = true; else if (!item0) taken = now > r.step; else if (now < r.step) item0 = null;
      const bright = item0 && !taken ? 0.86 + 0.14 * Math.sin(U.uTime.value * 1.7 + i * 2) : 0.42;
      k = k < 0 ? bright : k + (bright - k) * Math.min(1, dt * 2.5); gone = taken ? (far(o) > NEAR_SNAP || !item0 ? 1 : Math.min(1, gone + dt / 0.9)) : 0;
      m.gone = gone >= 1; if (m.gone) return;
      const key = Math.round(k * 60) + Math.round(gone * 100) * 100; if (key === shown || (!m.mesh.visible && shown >= 0)) return; shown = key;
      m.extra(2, (c) => deep[c] * k * (1 - gone * gone));
      if (gone > 0) { const e = Math.max(0.02, 1 - gone), q = at(0, 0.30 * (1 - e), 0, 0, 0, 0, e); m.pose(() => q); } else if (m.moved) m.pose(() => null);
      m.moved = gone > 0;
    });
  });

  return kit.finish();
}
const _v = new THREE.Vector3();
/** The stone of the tower in the light of its own fire: horns, rim of the bowl and battlements (at: place and strength of the fire; floor: height of the bowl's floor). */
function fireLit(low, at, floor) {
  const m = thingMaterial(low, false, true), before = m.onBeforeCompile, key = `${m.customProgramCacheKey()}FireLit`;
  m.onBeforeCompile = (s) => {
    before.call(m, s); s.uniforms.uFire = at;
    s.fragmentShader = s.fragmentShader.replace('uniform sampler2DArray tSolid;', 'uniform vec4 uFire;\nuniform sampler2DArray tSolid;').replace('#include <opaque_fragment>', `vec3 fireTo = uFire.xyz - vW; float fireFar = dot(fireTo, fireTo), fireOn = clamp(dot(normalize(vWN), fireTo / sqrt(fireFar)) * 0.62 + 0.38, 0.0, 1.0);
      outgoingLight += (diffuseColor.rgb + 0.03) * vec3(1.0, 0.36, 0.07) * uFire.w * fireOn * 480.0 / (7.0 + fireFar) * smoothstep(${(floor - 2.6).toFixed(2)}, ${(floor - 0.4).toFixed(2)}, vW.y);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key; return m;
}

// Strokes of the three signs, about 0.4 m wide and 0.5 m high, middle at the origin: draw(points, order in which it wakes).
const arc = (cx, cy, rx, ry, a, b, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(a, b, i / n); return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]; });
function willow(draw) {
  draw([[0.01, -0.26], [-0.01, -0.12], [0.02, 0.02], [0, 0.12]], 0);
  for (const s of [-1, 1]) { draw([[0, -0.26], [s * 0.09, -0.27]], 0.05); for (const [r, h, d] of [[0.07, 0.20, 0.10], [0.13, 0.22, 0.24], [0.19, 0.17, 0.30]]) draw([[0, 0.10], [s * r * 0.45, h], [s * r, h - 0.05], [s * (r + 0.02), h - 0.05 - d * 0.5], [s * (r + 0.01), h - 0.05 - d]], 0.3 + r * 2); }
}
function barrel(draw) {
  for (const s of [-1, 1]) draw([[s * 0.12, -0.24], [s * 0.17, -0.10], [s * 0.18, 0.02], [s * 0.17, 0.12], [s * 0.12, 0.24]], 0.1);
  draw(arc(0, 0.24, 0.12, 0.035, 0, TAU, 12), 0.3); draw(arc(0, -0.24, 0.12, 0.035, Math.PI, TAU, 6), 0.3);
  for (const y of [-0.12, 0.10]) draw(arc(0, y, 0.17, 0.04, Math.PI, TAU, 7), 0.6);
}
function boat(draw) {
  draw([[-0.21, 0.02], [-0.14, -0.10], [0, -0.13], [0.14, -0.10], [0.21, 0.02]], 0); draw([[-0.21, 0.02], [-0.08, -0.02], [0.08, -0.02], [0.21, 0.02]], 0.2);
  draw([[0, -0.02], [0, 0.26]], 0.4); draw([[0.01, 0.25], [0.13, 0.08], [0.01, 0.05]], 0.5);
  for (const y of [-0.19, -0.25]) draw([[-0.18, y], [-0.09, y + 0.02], [0, y], [0.09, y + 0.02], [0.18, y]], 0.8);
}
