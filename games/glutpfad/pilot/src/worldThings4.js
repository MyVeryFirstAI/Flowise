// Things of chapter 4 "Der Räuberpass" (things4.glb, tools/world_things4.py; shared with chapter 3: worldThings34.js): the bait at the broken cart,
// the old toll with its stripes and the post on which the key hangs, the pen, three gates of three kinds, the singing stones, the poor camp and
// what its children own, the shrine of the pass and its small fires.
//   await loadThings4();  const t = createThings4(ctx);      ctx: see CHAPTER1.md; same contract as createObjects of worldObjects.js
// Every thing mirrors the state of its game object; logic, sound and colliders of the old one stay. House, hut, palisades and the robbers'
// banners: worldVillage.js. Carts, barricades, lever, chests, fences and the cooking fire: worldObjects.js.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { loadModels } from './worldAssets.js';
import { frontOf } from './worldObjects.js';
import { U } from './worldMaterials.js';
import { at, clamp01, createKit, hash, loadShared, moved, NEAR_SNAP, smooth } from './worldThings34.js';

let pack = null;
export const loadThings4 = async () => { [pack] = await Promise.all([pack ?? loadModels('things4.glb'), loadShared()]); };

/** A model seen in a mirror (x → −x). */
function mirrored(part) { const p = moved(part, at(0, 0, 0, 0, 0, 0, -1, 1, 1)), index = part.index.slice(); for (let i = 0; i < index.length; i += 3) { index[i + 1] = part.index[i + 2]; index[i + 2] = part.index[i + 1]; } return { ...p, index }; }

export function createThings4(ctx) {
  const kit = createKit(ctx, pack.parts), { level, def, H, part, of, byId, stand, steps, far, dirt } = kit, script = def.script ?? [];
  kit.common(['lantern_post', 'torch', 'watchtower', 'ruin_wall', 'ruin_arch', 'pillar', 'mine_cart']);
  const soil = (x, z, r, k) => dirt.push({ x, z, r, k }), wall = (x, z, yaw, w, thick, h = 1, sight = false) => { const c = Math.cos(yaw) * w / 2, s = Math.sin(yaw) * w / 2; level.addCollider?.({ x1: x - c, z1: z + s, x2: x + c, z2: z - s, thick, h, sight }); };
  const put = (name, x, z, yaw = 0, { s = 1, low = 0, drape = false, tint } = {}) => { const m = at(x, low ? kit.lowest(x, z, low) : H(x, z), z, yaw, 0, 0, s); stand(name, m, { ...(drape !== false ? kit.drape(x, z, drape) : null), ...(tint ? { tint } : null) }); return m; };

  // ── the bait: what lies beside the broken cart
  put('bait', 160.9, 93.9, -1.0, { drape: 0.1 }); soil(161, 94, 2.2, 0.6);

  // ── the old toll: the long house in its colours, the tariff, what is left of the turnpike
  for (const p of of('house')) { stand('tolltrim', at(p.x, H(p.x, p.z), p.z, p.yaw)); soil(p.x + Math.sin(p.yaw) * 4, p.z + Math.cos(p.yaw) * 4, 5, 0.9); }
  put('tollboard', 144.2, 172.6, -2.5, { low: 0.5 }); wall(144.2, 172.6, -2.5, 1.7, 0.2, 2); soil(143.6, 171.8, 2.4, 0.7);
  script.forEach((b, step) => {
    const it = b?.do === 'collect' && b.kind === 'schlüssel' && b.items?.[0]; if (!it) return;
    const [x, z] = it.at, yaw = Math.atan2(138 - x, 180 - z), px = x - Math.sin(yaw) * 0.14, pz = z - Math.cos(yaw) * 0.14, y = H(px, pz); stand('barrier', at(px, y, pz, yaw), kit.drape(px, pz, 0.1)); soil(x, z, 2.4, 0.8);
    const o = { x, z }, m = kit.mover([{ part: part('key'), id: 0 }], 'key', o, 45, at(x, y + 1.235, z, yaw)); let item = null, taken = false, gone = 0, shown = -1;
    kit.flames.push({ x, y: y + 1.1, z, strength: 0.12, lit: () => !!item && !taken });
    steps.push((dt) => {
      const now = G.script?.beatIndex ?? 0;
      if (Math.abs(now - step) <= 1) for (const q of Object.values(level.objects ?? {})) if (q !== item && q.type === 'pickup' && q.kind === 'schlüssel' && (!q.state.taken || !item) && Math.hypot(q.x - x, q.z - z) < 1) { item = q; taken = false; q.group?.traverse((c) => c.layers.disableAll()); }      // the old lump that floats
      if (item?.state.taken) taken = true; else if (!item) taken = now > step; else if (now < step) item = null;
      gone = taken ? (!item || far(o) > NEAR_SNAP ? 1 : Math.min(1, gone + dt / 0.35)) : 0; m.gone = gone >= 1; if (m.gone || (!m.mesh.visible && shown >= 0)) return; shown = 1;
      const t = U.uTime.value, q = at(0, 0.10 * gone, 0.12 * gone, 0.25 * Math.sin(t * 0.9) * Math.sin(t * 0.37), 0, 0.10 * Math.sin(t * 2.1) * Math.sin(t * 0.41) + 0.02, 1 - 0.7 * gone); m.pose(() => q);
      m.extra(2, item && !taken ? 0.10 + 0.08 * Math.sin(t * 2) : 0);                                       // a glint, while one is sent to take it
    });
  });
  for (const o of byId('door')) {
    const base = at(o.x, o.y, o.z, o.yaw); stand('pen_frame', base); soil(o.x, o.z, 3.4, 0.9); kit.block(o.x, o.z, 4, 1.6, o.yaw);
    const m = kit.mover([{ part: part('pen_leaf'), id: 0 }], `door:${o.id}`, o, 90, base);
    kit.follow(o, 'open', 2.2, (t, on) => { const k = smooth(0, 1, clamp01(t / 0.95)), a = on ? 1.65 * k - (t > 0.95 && t < 900 ? 0.10 * Math.exp(-(t - 0.95) * 3) * Math.abs(Math.sin((t - 0.95) * 7)) : 0) : 1.65 * (1 - k); m.pose(() => at(-0.75, 0.02, 0, a)); });
  }
  for (const o of byId('lorestone')) if (o.id === 'steinZoll') { put('tollstone', o.x - 1.5, o.z - 1.3, 0.7, { low: 0.4 }); wall(o.x - 1.5, o.z - 1.3, 0.7, 0.6, 0.55, 0.7); soil(o.x - 1.5, o.z - 1.3, 1.8, 0.5); }

  // ── gates: logs and the old turnpike across the road, hurdles before the camp, oak in worked stone at the customs court
  const KIND = { sperrtor: ['log', 1, 1.72, 0.055], lagertor: ['camp', 1.35, 1.68, 0.14], zolltor: ['toll', 0.80, 1.62, 0.03] };       // model, quickness, how far, how it sways back
  for (const o of byId('gate')) {
    const [kind, quick, wide, back] = KIND[o.id] ?? KIND.sperrtor, base = at(o.x, o.y, o.z, o.yaw), leaf = part(`leaf_${kind}`); stand(`gate_${kind}`, base); soil(o.x, o.z, 5.5, 0.9); kit.block(o.x, o.z, 9, 2.4, o.yaw);
    const m = kit.mover([{ part: leaf, id: 0 }, { part: mirrored(leaf), id: 1 }], `gate:${o.id}`, o, 112, base), set = (a, b, up) => m.pose((id) => (id ? at(2.3, 0.02 + up, 0, -b) : at(-2.3, 0.02 + up, 0, a)));
    const swing = (t) => wide * (0.018 * smooth(0, 0.10, t) + 0.982 * smooth(0.22, 1.85, t) ** 1.25) - (t > 1.75 && t < 90 ? back * Math.exp(-(t - 1.75) * 3.2) * Math.abs(Math.sin((t - 1.75) * 5.2)) : 0);
    kit.follow(o, 'open', 5, (t, on) => { const q = t * quick; if (on) set(swing(q), swing(q - 0.13), t < 9 ? 0.006 * Math.sin(t * 40) * Math.exp(-t * 3) : 0); else { const a = wide * (1 - smooth(0, 1.7, q)); set(a, a, 0); } });
  }

  // ── the singing stones: each looks at the flat one in the middle, runes wake where somebody comes close
  const altar = of('altar')[0];
  if (altar) { put('table', altar.x, altar.z, altar.yaw, { low: 0.9 }); soil(altar.x, altar.z, 3.4, 0.5); kit.block(altar.x, altar.z, 3.2, 1.9, altar.yaw); }
  const SHAPE = [[0, 1], [1, 1], [2, 1.30], [2, 1], [1, 1], [0, 1]], CUT = [[1.1, 4.9, 0.62], [0.9, 3.1, 0.62], [0.8, 2.9, 0.52]];
  of('obelisk').forEach((p, i) => {
    const [v, k] = SHAPE[i % 6], s = k * p.s, yaw = altar ? Math.atan2(altar.x - p.x, altar.z - p.z) + (hash(i * 3.1) - 0.5) * 0.3 : p.yaw, m = put(`singer${v}`, p.x, p.z, yaw, { s, low: 0.9 }); soil(p.x, p.z, 2.4, 0.45); kit.block(p.x, p.z, 2, 1.4, yaw);
    const who = kit.signs.n++, front = frontOf(part(`singer${v}`)), keep = new Map(), q = new THREE.Vector3();
    const skin = (x, y) => { const key = `${Math.round(x * 40)},${Math.round(y * 40)}`; if (!keep.has(key)) keep.set(key, front(x, y)); return q.set(x, y, Math.max(keep.get(key), 0) + 0.016).applyMatrix4(m).toArray(); };
    const [y0, y1, h] = CUT[v], n = Math.round((y1 - y0) / (h * 1.25)), lean = [0, 0.012, 0.055][v];
    for (let j = 0; j < n; j++) { const y = y0 + (j + 0.5) * (y1 - y0) / n, t = j / n; kit.signs.sign(i * 5 + j * 3, lean * y + (hash(i + j * 2.7) - 0.5) * 0.10, y - h / 2, h, 0.026, t * 0.8, who, skin); if (j) kit.signs.line([[lean * y - 0.10, y - h * 0.66], [lean * y + 0.10, y - h * 0.66]], 0.013, t * 0.8, who, skin); }
    let glow = -1; steps.push((dt) => { const d = Math.hypot((G.player?.pos.x ?? 1e9) - p.x, (G.player?.pos.z ?? 1e9) - p.z), to = 0.10 + 0.05 * Math.sin(U.uTime.value * 0.6 + i * 1.7) + 0.62 * smooth(13, 3.5, d); glow = glow < 0 ? to : glow + (to - glow) * Math.min(1, dt * 1.6); kit.signs.k.value[who] = glow; });
  });

  // ── the camp
  of('tent').forEach((p, i) => { put(`tent4${p.v % 3}`, p.x, p.z, p.yaw, { s: p.s, drape: 0.5, tint: [0.96, 1.06, 0.84, 1, 1.10][i % 5] }); soil(p.x + Math.sin(p.yaw) * 1.6, p.z + Math.cos(p.yaw) * 1.6, 3.4, 0.85); kit.block(p.x, p.z, 3.6, 4.4, p.yaw, 2.6); });
  for (const p of of('market_stall')) { put('stall4', p.x, p.z, p.yaw, { drape: 0.2 }); soil(p.x, p.z, 3.2, 0.85); kit.block(p.x, p.z, 3.6, 2.6, p.yaw); }
  for (const p of of('anvil')) { put('anvil4', p.x, p.z, p.yaw); soil(p.x, p.z, 1.8, 0.7); }
  const cook = byId('campfire').find((o) => o.id === 'kochfeuer');
  if (cook) {
    put('slats', cook.x - 2.9, cook.z - 4.6, 0.9, { drape: 0.1 }); wall(cook.x - 2.9, cook.z - 4.6, 0.9, 1.6, 0.6, 0.6); soil(cook.x - 2.9, cook.z - 4.6, 2, 0.9); kit.block(cook.x - 2.9, cook.z - 4.6, 2.4, 1.6, 0.9);
    put('washline', cook.x - 6.2, cook.z - 9.0, 0.42, { drape: 0.3 }); soil(cook.x - 6.2, cook.z - 9.0, 2.6, 0.6);
  }
  for (const p of of('hut')) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), x = p.x + s * 3.4, z = p.z + c * 3.4; put('toys', x, z, p.yaw, { drape: 0.15 }); soil(x + s, z + c, 3.4, 0.95); kit.block(x + s * 0.6, z + c * 0.6, 5.6, 2.4, p.yaw); }

  // ── small fires. The one below the shrine stays cold until Milo has prayed
  const SIZE = { kaltesFeuer: 1.0, wachfeuerchen: 1.05, kinderfeuer: 0.95, nachtfeuer: 0.80 }, FEW = [[0, 0, 1.4, 1, 0], [0.09, -0.06, 1.0, 0.95, 0.41], [-0.08, 0.07, 0.9, 0.9, 0.73]];
  for (const o of byId('campfire')) if (SIZE[o.id]) {
    const k = SIZE[o.id]; put('firepit', o.x, o.z, o.yaw ?? 0, { drape: 0.1 }); soil(o.x, o.z, 2.0, 0.9); kit.block(o.x, o.z, 1.4, 1.4);
    kit.fire(o, 'firepit_burn', 0.10, 1.35 * k, FEW, { low: true, catch: 3.5, smoke: 0.5, embers: 0.8 });
  }

  // ── the shrine of the pass: its bowl takes the light when somebody asks for it
  for (const o of byId('shrine')) {
    const m = put('passshrine', o.x, o.z, o.yaw, { low: 0.6 }), y = m.elements[13]; soil(o.x + Math.sin(o.yaw), o.z + Math.cos(o.yaw), 2.6, 0.6); kit.block(o.x, o.z, 2.8, 1.6, o.yaw);
    const lamp = { x: o.x + Math.sin(o.yaw) * 0.02, y, z: o.z + Math.cos(o.yaw) * 0.02, yaw: o.yaw, state: { get lit() { return !!o.state.active; } }, get _channels() { return o._channels; } }; kit.fire(lamp, null, 1.46, 0.86, [[0, 0, 1.25, 1, 0]], { catch: 1.2, smoke: 0.2, embers: 0.4 });
    const who = kit.signs.n++, front = frontOf(part('passshrine')), q = new THREE.Vector3(), skin = (x, u) => q.set(x, u, Math.max(front(x, u), 0) + 0.010).applyMatrix4(m).toArray();
    const flame = (r, turn) => kit.signs.line([[0, 0.52], [-0.10 * r, 0.60], [-0.12 * r, 0.72], [-0.02 * r, 0.72 + 0.12 * r], [0.01, 0.72 + 0.27 * r], [0.10 * r, 0.76], [0.11 * r, 0.62], [0, 0.52]], 0.011, turn, who, skin); flame(1, 0.1); flame(0.5, 0.5);
    let k = -1; steps.push((dt) => { const on = !!o.state.active; if (k < 0) k = on ? 1 : 0; k = on ? Math.min(1, k + dt / 2.2) : Math.max(0, k - dt); kit.signs.k.value[who] = 0.05 + 0.80 * k; });
  }
  return kit.finish();
}
