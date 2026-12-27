// Roofs over the way, for the camera only. The game knows walls, but nothing that hangs above a head: with a closed gate at his back
// the camera would climb over the watch platform and show planks instead of the hero. While the camera looks for its place, its
// rays also end at these boxes, so it stays below and comes nearer.
//   const eaves = createEaves(level)      once per place        eaves.off()
import { G } from '../../src/core/ctx.js';

/** In the frame of the thing: half width, half depth, height of the lower and the upper side (metres). */
const ROOFS = { gate: { x: 4.6, z: 1.9, low: 3.75, high: 8.8 } };
const HEAD = 0.35;                                      // the lens keeps this far away from the boards

export function createEaves(level) {
  const list = Object.values(level.objects ?? {}).filter((o) => ROOFS[o.type]).map((o) => ({ ...ROOFS[o.type], px: o.x, py: o.y, pz: o.z, s: Math.sin(o.yaw ?? 0), c: Math.cos(o.yaw ?? 0) }));
  const { cam } = G, update = cam.update, ray = level.raycast, hit = { dist: 0, point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: -1, z: 0 } };
  let looking = false;
  /** Way of a ray to the box, or -1. */
  function enter(b, o, d, most) {
    const rx = o.x - b.px, rz = o.z - b.pz, ox = rx * b.c - rz * b.s, oz = rx * b.s + rz * b.c, oy = o.y - b.py, dx = d.x * b.c - d.z * b.s, dz = d.x * b.s + d.z * b.c;
    let t0 = 0, t1 = most;
    for (const [p, v, lo, hi] of [[ox, dx, -b.x, b.x], [oy, d.y, b.low - HEAD, b.high], [oz, dz, -b.z, b.z]]) {
      if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) return -1; continue; }
      const a = (lo - p) / v, e = (hi - p) / v;
      t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e));
      if (t0 > t1) return -1;
    }
    return t0;
  }
  if (list.length) {
    cam.update = (dt) => { looking = true; try { update(dt); } finally { looking = false; } };
    level.raycast = (origin, dir, most = 100) => {
      const found = ray.call(level, origin, dir, most);
      if (!looking) return found;
      let best = found ? found.dist : most, roof = false;
      for (const b of list) {
        if ((origin.x - b.px) ** 2 + (origin.z - b.pz) ** 2 > 400) continue;
        const t = enter(b, origin, dir, best);
        if (t >= 0 && t < best) { best = t; roof = true; }
      }
      if (!roof) return found;
      hit.dist = best; hit.point.x = origin.x + dir.x * best; hit.point.y = origin.y + dir.y * best; hit.point.z = origin.z + dir.z * best;
      return hit;
    };
  }
  return { list, off() { if (!list.length) return; cam.update = update; delete level.raycast; } };
}
