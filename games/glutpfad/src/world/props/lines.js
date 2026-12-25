// Line props: fences, walls, palisades, citadel and ice walls, cliffs, mine rails and rope bridges. A line runs from
// `from` to `to`, follows the terrain height and blocks with one thick segment collider.
import { TAU, lerp, makeRng } from '../../core/util.js';
import { mixColor, noise3 } from './geo.js';
import { Parts } from './model.js';
import { C } from './look.js';
import { dk } from './buildings.js';

const BELOW = { bottom: true };

/**
 * Piece builders. Local space: origin at the piece start on the ground, +Z along the line, +X to the right.
 * L = {len, gy(z) → ground height relative to the origin, rng, look, height, first, last, variant}
 */

function fence(P, L) {
  const wd = P.m('wood'), { rng } = L;
  const n = Math.max(1, Math.round(L.len / 2.2)), step = L.len / n;
  const top = [];
  for (let k = 0; k <= n; k++) {
    if (k === 0 && !L.first) { top.push([0, L.gy(0), 0]); continue; }       // the previous piece set this post
    const z = k * step, y = L.gy(z), lean = rng.range(-0.06, 0.06);
    wd.color(C.timberDark, dk(C.plankOld, 0.1));
    wd.beam([0, y - 0.5, z], [lean, y + L.height, z + rng.range(-0.04, 0.04)], 0.13);
    top.push([lean, y, z]);
  }
  if (L.first) top[0] = [0, L.gy(0), 0];
  for (let k = 0; k < n; k++) {
    const a = top[k], b = top[k + 1];
    for (const f of [0.42, 0.82]) {
      if (rng() < 0.07) continue;                // a rail is missing here and there
      const sag = rng.range(-0.04, 0.04);
      wd.color(dk(C.plankOld, 0.4), C.plankOld);
      wd.beam([a[0] + 0.07, a[1] + L.height * f + sag, a[2] - 0.1], [b[0] + 0.07, b[1] + L.height * f - sag, b[2] + 0.1], 0.09, 0.05);
    }
  }
}

function wall(P, L) {
  const st = P.m('stone'), { rng, look } = L;
  const n = Math.max(1, Math.round(L.len / 2.4)), step = L.len / n, thick = 0.8;
  for (let k = 0; k < n; k++) {
    const z0 = k * step, y = Math.min(L.gy(z0), L.gy(z0 + step)), top = (L.gy(z0) + L.gy(z0 + step)) / 2 + L.height + rng.range(-0.12, 0.12);
    st.color(dk(look.stone, 0.55), look.stone);
    st.prismoid(thick + 0.25, step + 0.02, thick, step + 0.02, top - y + 1.2, 0, y - 1.2, z0 + step / 2);
    // irregular capstones
    for (let c = 0; c < 3; c++) {
      if (rng() < 0.15) continue;
      st.color(dk(look.stone, 0.4), mixColor(look.stone, 0xd0cabc, 0.2));
      st.box(thick + 0.14, rng.range(0.14, 0.24), step / 3 - 0.05, rng.range(-0.03, 0.03), top, z0 + (c + 0.5) * step / 3, BELOW);
    }
  }
  st.cap(0, look.cap, { min: 0.6, max: 0.95, strength: look.capK * 0.8, noise: 0.9, seed: L.variant + 2 });
}

function palisade(P, L) {
  const wd = P.m('wood'), { rng } = L;
  const n = Math.max(2, Math.round(L.len / 0.44)), step = L.len / n;
  for (let k = 0; k < n; k++) {
    const z = (k + 0.5) * step, y = L.gy(z), h = L.height * rng.range(0.9, 1.08), r = rng.range(0.19, 0.24);
    const lx = rng.range(-0.05, 0.05), lz = rng.range(-0.04, 0.04);
    wd.at(rng.range(-0.04, 0.04), y - 0.7, z, rng() * TAU, lz, lx);
    wd.color(0x2a2019, mixColor(C.bark, C.plankOld, rng() * 0.5)).cyl(r * 1.08, r, h + 0.7 - 0.4, 6, { cap: false });
    wd.color(mixColor(C.bark, C.plankOld, 0.5), C.plankLight).cyl(r, 0.02, 0.4, 6, { y: h + 0.3, cap: false });      // sharpened tip
    wd.end();
  }
  // lashing beams on the inner side and a brace now and then
  for (const f of [0.3, 0.68]) {
    wd.color(C.timberDark, C.timber);
    wd.beam([-0.27, L.gy(0) + L.height * f, 0], [-0.27, L.gy(L.len) + L.height * f, L.len], 0.14, 0.12);
  }
  for (let z = 2; z < L.len - 1; z += 4.4) {
    const y = L.gy(z);
    wd.color(C.timberDark, C.timber).beam([-1.7, y - 0.3, z], [-0.3, y + L.height * 0.62, z], 0.15);
  }
  wd.groundShade(0, L.gy(L.len / 2) - 0.2, L.gy(L.len / 2) + 1.4, 0.4);
}

function citadelWall(P, L) {
  const st = P.m('stone'), { rng, look } = L;
  const stone = mixColor(look.stone, 0x3a3840, 0.45), n = Math.max(1, Math.round(L.len / 4)), step = L.len / n, thick = 2.4;
  for (let k = 0; k < n; k++) {
    const z0 = k * step, zm = z0 + step / 2, y = Math.min(L.gy(z0), L.gy(z0 + step)), top = L.gy(zm) + L.height;
    st.color(dk(stone, 0.6), stone);
    st.prismoid(thick + 1.0, step + 0.02, thick, step + 0.02, 3.2 + 1.5, 0, y - 1.5, zm);              // battered foot
    st.box(thick, top - y - 3.2, step + 0.02, 0, y + 3.2, zm, { top: false });
    st.color(dk(stone, 0.5), mixColor(stone, 0x8a8890, 0.25)).box(thick + 0.5, 0.45, step + 0.02, 0, top, zm, BELOW);      // corbelled walk
    for (const side of [-1, 1]) {
      for (let m = 0; m < 2; m++) {             // merlons on both faces
        st.color(dk(stone, 0.45), stone).box(0.5, 1.15, step * 0.26, side * (thick / 2 + 0.0), top + 0.45, z0 + (m + 0.5) * step / 2);
      }
    }
    if (k % 2 === 0) {                           // arrow slit, dark
      const g = P.m('glow');
      for (const side of [-1, 1]) g.color(0x030304).box(0.04, 1.3, 0.22, side * (thick / 2 + 0.01), top - 3.4, zm);
    }
    if ((k + (L.variant % 3)) % 3 === 0) {       // buttress
      st.color(dk(stone, 0.6), stone);
      st.prismoid(1.5, 1.6, 0.7, 1.3, L.height * 0.72 + 1.5, thick / 2 + 0.5, y - 1.5, zm, { ox: -0.4 });
    }
    if (rng() < 0.3) st.color(dk(stone, 0.7)).box(thick + 0.05, 0.5, 0.9, 0, y + rng.range(3.5, L.height - 2), z0 + rng.range(0.6, step - 0.6));    // weathered course
  }
}

function iceWall(P, L) {
  const ic = P.m('ice'), { rng } = L;
  ic.uvS = 0.3;
  const n = Math.max(2, Math.round(L.len / 1.25)), step = L.len / n;
  for (let k = 0; k < n; k++) {
    const z = (k + 0.5) * step, y = L.gy(z), h = L.height * rng.range(0.6, 1.2), r = rng.range(0.75, 1.15);
    ic.at(rng.range(-0.35, 0.35), y - 0.8, z, rng() * TAU, rng.range(-0.16, 0.16), rng.range(-0.12, 0.12));
    ic.color(0x4f7fa8, 0xbfe2f4).cyl(r * 1.25, r * 0.7, h * 0.6 + 0.8, 5, { cap: false, jag: 0.22 });
    ic.color(0xbfe2f4, 0xffffff).cyl(r * 0.7, 0, h * 0.4, 5, { y: h * 0.6 + 0.8, cap: false });
    ic.end();
    if (rng() < 0.5) {
      const s = rng.sign();
      ic.at(s * rng.range(0.9, 1.4), y - 0.3, z + rng.range(-0.4, 0.4), rng() * TAU, s * 0.1, s * rng.range(0.25, 0.5));
      ic.color(0x6f9fc0, 0xe6f6fe).cyl(0.4, 0, rng.range(1.2, 2.4), 5, { cap: false });
      ic.end();
    }
  }
  const sn = P.m('snow');
  for (let z = 1.5; z < L.len; z += 3.2) sn.color(0xb9c6d8, C.snow).blob(1.9, 0.45, 1.9, 0, { x: rng.range(-0.4, 0.4), y: L.gy(z) + 0.02, z, amp: 0.3, seed: z });
}

function cliff(P, L) {
  const rk = P.m('rock'), { rng, look } = L;
  rk.uvS = 0.22;
  const n = Math.max(1, Math.round(L.len / 3.4)), step = L.len / n, depth = 2.2;
  const rock = mixColor(look.rock, 0x6a6862, 0.4);
  for (let k = 0; k < n; k++) {
    const z = (k + 0.5) * step, y = L.gy(z), h = L.height * rng.range(0.78, 1.15);
    rk.at(rng.range(-0.5, 0.5), y, z, rng.range(-0.25, 0.25));
    rk.color(dk(rock, 0.62), rock);
    rk.blob(depth * rng.range(0.9, 1.2), h * 0.62, step * rng.range(0.7, 0.95), 2, { y: h * 0.42, amp: 0.3, freq: 1.25, seed: rng() * 90, flat: true, floor: -h * 0.42 - 1.5 });
    rk.end();
    if (rng() < 0.7) {                           // scree and boulders at the foot
      const s = rng.sign(), r = rng.range(0.6, 1.3);
      rk.color(dk(rock, 0.55), rock).blob(r, r * 0.7, r * 1.2, 1, { x: s * (depth + rng.range(0, 0.9)), y: L.gy(z) + r * 0.3, z: z + rng.range(-1, 1), amp: 0.35, seed: rng() * 90, flat: true });
    }
  }
  rk.each(0, (v) => {                            // strata: darker bands across the face
    const band = 0.86 + 0.14 * Math.sin(v.y * 2.3 + noise3(v.x * 0.4, v.y * 0.4, v.z * 0.4, 3) * 5);
    v.r *= band; v.g *= band; v.b *= band;
  });
  rk.cap(0, look.cap, { min: 0.5, max: 0.9, strength: look.capK, noise: 0.6, seed: L.variant });
}

function rail(P, L) {
  const wd = P.m('wood'), mt = P.m('metal'), { rng } = L;
  const sleepers = Math.max(1, Math.round(L.len / 0.75)), step = L.len / sleepers;
  for (let k = 0; k < sleepers; k++) {
    const z = (k + 0.5) * step, y = L.gy(z);
    wd.at(0, y - 0.03, z, rng.range(-0.05, 0.05));
    wd.color(C.timberDark, dk(C.plankOld, 0.25)).box(1.55, 0.11, 0.2, 0, 0, 0, BELOW);
    wd.end();
  }
  const n = Math.max(1, Math.round(L.len / 2)), seg = L.len / n;
  mt.color(C.ironDark, dk(C.steel, 0.35));
  for (let k = 0; k < n; k++) {
    const z0 = k * seg, z1 = z0 + seg;
    for (const s of [-0.52, 0.52]) mt.beam([s, L.gy(z0) + 0.13, z0 - 0.01], [s, L.gy(z1) + 0.13, z1 + 0.01], 0.07, 0.09);
  }
}

function ropeBridge(P, L) {
  const wd = P.m('wood'), { rng } = L;
  const planks = Math.max(2, Math.round(L.len / 0.42)), step = L.len / planks, w = 1.9;
  for (let k = 0; k < planks; k++) {
    if (rng() < 0.04) continue;                  // a missing plank
    const z = (k + 0.5) * step;
    wd.at(rng.range(-0.04, 0.04), L.gy(z) + 0.06, z, rng.range(-0.06, 0.06), 0, rng.range(-0.03, 0.03));
    wd.color(dk(C.plankOld, 0.45), C.plankOld).box(w + rng.range(-0.1, 0.1), 0.06, step * 0.82, 0, 0, 0, BELOW);
    wd.end();
  }
  const posts = Math.max(1, Math.round(L.len / 3)), ps = L.len / posts;
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + 0.02);
    wd.color(C.rope).beam([x, L.gy(0) + 0.02, 0], [x, L.gy(L.len) + 0.02, L.len], 0.05);          // carrying rope under the planks
    for (let k = 0; k <= posts; k++) {
      const z = k * ps, y = L.gy(z), end = (k === 0 && L.first) || (k === posts && L.last);
      if (k === 0 && !L.first) continue;
      wd.color(C.timberDark, C.timber).box(end ? 0.2 : 0.07, end ? 1.9 : 1.1, end ? 0.2 : 0.07, x, y - (end ? 0.6 : 0), z);
    }
    for (let k = 0; k < posts; k++) {            // sagging hand rope
      const z0 = k * ps, z1 = z0 + ps, pts = [];
      for (let j = 0; j <= 4; j++) { const t = j / 4, z = lerp(z0, z1, t); pts.push([x, L.gy(z) + 1.05 - Math.sin(t * Math.PI) * 0.16, z, 0.022]); }
      wd.color(dk(C.rope, 0.3), C.rope).tube(pts, 4, { cap: false });
    }
  }
}

/**
 * type → {build, piece: piece length, height: default height, thick: collider width (0 = none), keep: scatter-free
 * half-width, lift: ride above shallow water, surface: footstep surface or null}
 */
export const LINES = {
  fence: { build: fence, piece: 11, height: 1.15, thick: 0.4, keep: 1.0, sight: false },
  wall: { build: wall, piece: 12, height: 2.3, thick: 1.0, keep: 1.6, seal: true },
  palisade: { build: palisade, piece: 11, height: 3.5, thick: 0.75, keep: 2.2, seal: true },
  citadel_wall: { build: citadelWall, piece: 12, height: 9, thick: 2.8, keep: 3.5, seal: true },
  ice_wall: { build: iceWall, piece: 10, height: 5, thick: 2.2, keep: 3, seal: true },
  cliff: { build: cliff, piece: 13.6, height: 9, thick: 4, keep: 4.5, seal: true },
  rail: { build: rail, piece: 12, height: 0.2, thick: 0, keep: 1.3 },
  rope_bridge: { build: ropeBridge, piece: 12, height: 1.1, thick: 0, keep: 2, lift: true, surface: 'wood' },
};

/** Longest gap (metres) between the end of a barrier and the corridor wall that is closed automatically. */
const SEAL_REACH = 9;

/**
 * End point of a barrier, moved outward along its direction into the corridor wall when the wall is at most
 * SEAL_REACH away - a barrier that stops just short of the hillside would let everyone walk around it.
 */
function sealEnd(level, p, ux, uz) {
  if (level.edgeDistance(p.x, p.z) >= 1) return p;
  for (let d = 1; d <= SEAL_REACH + 1; d++) {
    const x = p.x + ux * d, z = p.z + uz * d;
    if (level.edgeDistance(x, z) >= 1) return { x, z };
  }
  return p;
}

/**
 * World end points of a line prop after sealing, or null when it is too short.
 * @param {object} level @param {object} def line prop definition
 * @returns {{a:{x:number, z:number}, b:{x:number, z:number}}|null}
 */
export function lineEnds(level, def) {
  let a = level.pos(def.from), b = level.pos(def.to);
  const dx = b.x - a.x, dz = b.z - a.z, total = Math.hypot(dx, dz);
  if (!(total > 0.2)) return null;
  if (LINES[def.type]?.seal && def.seal !== false) {
    a = sealEnd(level, a, -dx / total, -dz / total);
    b = sealEnd(level, b, dx / total, dz / total);
  }
  return { a, b };
}

/**
 * Build a line prop {type, from, to, height?, variant?, seal?}. Barriers (walls, palisades, cliffs) are extended
 * into a nearby corridor wall unless `seal: false`.
 * @param {object} ctx prop context of props.js @param {object} def
 */
export function buildLine(ctx, def) {
  const spec = LINES[def.type], level = ctx.level;
  const ends = lineEnds(level, def);
  if (!ends) return;
  const { a, b } = ends;
  const dx = b.x - a.x, dz = b.z - a.z, total = Math.hypot(dx, dz);
  const ux = dx / total, uz = dz / total, yaw = Math.atan2(dx, dz);
  const height = Number.isFinite(def.height) ? def.height : spec.height;
  const pieces = Math.max(1, Math.round(total / spec.piece)), plen = total / pieces;
  const water = spec.lift && level.waterLevel !== null ? level.waterLevel + 0.1 : -Infinity;
  const rng = makeRng(Math.floor(a.x * 13 + a.z * 7 + b.x * 5 + b.z * 3) + def.type.length * 101 + 1);
  for (let k = 0; k < pieces; k++) {
    const ox = a.x + ux * plen * k, oz = a.z + uz * plen * k, oy = Math.max(ctx.ground(ox, oz), water);
    const P = new Parts(k + 1);
    spec.build(P, {
      len: plen, rng, look: ctx.look, height, first: k === 0, last: k === pieces - 1, variant: (def.variant ?? 0) + k,
      gy: (z) => Math.max(ctx.ground(ox + ux * z, oz + uz * z), water) - oy,
    });
    ctx.place(P.build(), ox, oy, oz, yaw, 1, { colliders: false });
  }
  if (spec.thick > 0) ctx.collide({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, thick: spec.thick, h: height, sight: spec.sight !== false && height > 1.6 });
  if (spec.surface) ctx.surfaces.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, thick: 2.2, surface: spec.surface });
}
