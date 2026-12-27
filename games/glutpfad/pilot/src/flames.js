// Which flames shine: the game owns a few real lights that wander to the lit flames nearest to somebody (props/fire.js). Here
// they learn about the flames of the realistic world (its houses, braziers, the beacon) and about where the camera is.
//   linkFlames(level, world)   once per place; `world.flames`: [{x, y, z, strength, lit(), color?, reach?}], may grow later
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { propsOf } from './rewind.js';

const SAME = 1.9;                       // metres: a flame of the new world this close to one of the game is the same one
const at = new THREE.Vector3(), way = new THREE.Vector3();

export function linkFlames(level, world) {
  const fire = propsOf(level)?.fire;
  if (!fire) return;
  const own = [], known = new Set(), original = [...fire.sources];
  const update = fire.update.bind(fire);
  function learn() {
    for (const f of world.flames ?? []) {
      if (known.has(f)) continue;
      known.add(f);
      let near = null, best = SAME;
      for (const s of original) { const d = Math.hypot(s.x - f.x, s.z - f.z); if (d < best) { best = d; near = s; } }
      if (near) { near.x = f.x; near.y = Math.max(f.y, near.y - 0.6); near.z = f.z; continue; }       // its brightness goes on following the game's object
      const s = fire.addLight({ x: f.x, y: f.y, z: f.z, color: f.color ?? 0xffa24a, intensity: 26 * (f.strength ?? 1), dist: f.reach ?? 13, on: 0, priority: 0.9 });
      own.push([f, s]);
    }
  }
  /** A cutscene may play far from the hero: there the flames around the picture count. */
  function focus(who) {
    if (G.cam?.mode !== 'cinematic' && G.player) return who;
    const c = G.camera;
    if (!c) return who;
    c.getWorldDirection(way).setY(0).normalize();
    return at.copy(c.position).addScaledVector(way, 5);
  }
  let shot = null;
  fire.update = (dt, who) => {
    if (known.size !== (world.flames?.length ?? 0)) learn();
    for (const [f, s] of own) { const on = f.lit ? Number(f.lit()) : 1; s.on += (on - s.on) * Math.min(1, dt * 3); }
    const p = focus(who);
    if (shot && p && Math.hypot(p.x - shot.x, p.z - shot.z) > 6) jump(p);
    if (p) shot = { x: p.x, z: p.z };
    update(dt, p);
  };
  /** Another shot or place: the lights are there at once and do not fade in while everybody looks. */
  function jump(p) {
    fire._select(p); fire._reselect = 0.15;
    for (const slot of fire.lights) { if (slot.want === slot.src) continue; slot.src = null; slot.level = 0; slot.want = null; }
    fire._select(p);
    for (const slot of fire.lights) if (slot.src) slot.level = 1;
  }
  learn();
}
