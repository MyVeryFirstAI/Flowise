// Vegetation models: trees per species (several variants each), bushes, reeds, grass, flowers, mushrooms, stumps and
// fallen logs. Every model is one geometry for one material, so a variant costs one instanced draw call per level.
import { TAU, clamp, lerp, makeRng } from '../../core/util.js';
import { Geo, mixColor } from './geo.js';
import { C } from './look.js';
import { LEAF_SHIFT } from './mats.js';

/** Texture repeats per metre on foliage: small enough that the leaf pattern reads as leaves, not as scales. */
const LEAF_UV = 0.85;
const BARK_UV = { uRep: 3, vScale: 0.09 };
const LIMB_UV = { uRep: 2, vScale: 0.09, cap: false };

/** `g.low` of a tree seen from far away in the haze: only the outline counts. (true / 1 = ordinary low detail) */
const FAR = 2;

/** Tube through a centre line; low-detail geometry keeps only foot, middle and top. */
function trunk(g, pts, seg) {
  if (g.low === FAR) { g.tube([pts[0], pts[pts.length - 1]], 5, BARK_UV); return; }
  g.tube(g.low ? [pts[0], pts[1], pts[pts.length >> 1], pts[pts.length - 1]] : pts, seg, BARK_UV);
}

/** A limb from a centre line; low-detail geometry draws it as one straight piece. */
function limb(g, pts, seg, uv = LIMB_UV) {
  if (g.low === FAR) return;
  g.tube(g.low ? [pts[0], pts[pts.length - 1]] : pts, seg, uv);
}

/** Trunk centre line with a flared, buried foot: [[x, y, z, r], …]. */
function trunkLine(rng, h, r0, r1, wobble, lean = 0, steps = 4) {
  const pts = [[0, -0.6, 0, r0 * 1.6], [0, 0.22, 0, r0 * 1.14]];
  const la = rng() * TAU;
  let x = 0, z = 0;
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    x += (rng() - 0.5) * wobble + Math.cos(la) * lean / steps;
    z += (rng() - 0.5) * wobble + Math.sin(la) * lean / steps;
    pts.push([x, 0.22 + (h - 0.22) * t, z, lerp(r0, r1, Math.pow(t, 0.8))]);
  }
  return pts;
}

/** Wind weight by height for a whole tree: stiff foot, supple top. */
function windByHeight(g, from, y0, y1, max = 1) {
  g.each(from, (v) => { v.w = Math.pow(clamp((v.y - y0) / (y1 - y0), 0, 1), 1.4) * max; });
}

/** Mark everything built since `from` as foliage (see LEAF_SHIFT in mats.js). */
function foliage(g, from) {
  for (let k = from; k < g.count; k++) g.t[k * 2] += LEAF_SHIFT;
}

/** Shade crown vertices: darker low and inside, lighter toward the top. */
function shadeCrown(g, from, y0, y1, lo = 0.62, hi = 1.12) {
  g.each(from, (v) => {
    const k = lerp(lo, hi, clamp((v.y - y0) / (y1 - y0), 0, 1));
    v.r *= k; v.g *= k; v.b *= k;
  });
}

function oak(g, rng, look) {
  const h = rng.range(3.0, 4.2);
  g.color(C.barkDark, C.bark).vary(0.08);
  const pts = trunkLine(rng, h, 0.52, 0.36, 0.5, rng.range(0, 0.7));
  trunk(g, pts, 7);
  const top = pts[pts.length - 1];
  const limbs = rng.int(4, 5), ends = [], a0 = rng() * TAU;
  for (let k = 0; k < limbs; k++) {
    const a = a0 + (k / limbs) * TAU + rng.range(-0.35, 0.35);
    const len = rng.range(2.0, 3.1), rise = rng.range(0.7, 2.6), dx = Math.cos(a), dz = Math.sin(a);
    const end = [top[0] + dx * len, top[1] + rise, top[2] + dz * len, 0.07];
    limb(g, [[top[0], top[1] - 0.35, top[2], 0.3],
      [top[0] + dx * len * 0.45 + rng.range(-0.3, 0.3), top[1] + rise * 0.25 + rng.range(-0.1, 0.4), top[2] + dz * len * 0.45 + rng.range(-0.3, 0.3), 0.19], end], 5);
    ends.push(end);
  }
  const [dark, light] = look.leaf;
  const crown = g.count;
  g.uvS = LEAF_UV;
  g.vary(0.16);
  for (const [k, e] of ends.entries()) {
    const r = rng.range(1.5, 2.1) * farScale(g), flat = rng.range(0.8, 1.0), seed = rng() * 90;
    if (g.low !== FAR || k % 2 === 0) g.color(dark, light).blob(r, r * flat, r, 1, { x: e[0], y: e[1] + 0.2, z: e[2], amp: 0.3, freq: 1.7, seed });
  }
  const r = rng.range(2.1, 2.6);
  g.blob(r, r * 0.95, r, 1, { x: top[0] + rng.range(-0.5, 0.5), y: top[1] + 2.3, z: top[2] + rng.range(-0.5, 0.5), amp: 0.3, freq: 1.5, seed: rng() * 90 });
  for (let k = 0; k < (g.low ? 0 : 4); k++) {      // small tufts break up the silhouette
    const a = rng() * TAU, d = rng.range(2.4, 3.6), tr = rng.range(0.55, 0.95);
    g.blob(tr, tr * 0.75, tr, 0, { x: top[0] + Math.cos(a) * d, y: top[1] + rng.range(0.6, 2.9), z: top[2] + Math.sin(a) * d, amp: 0.35, freq: 2, seed: rng() * 90 });
  }
  foliage(g, crown);
  shadeCrown(g, crown, top[1] - 0.6, top[1] + 4.4);
  windByHeight(g, 0, 1.2, top[1] + 4.4);
}

/** Far trees have half the crown parts, each a little bigger, so that the outline stays. */
const farScale = (g) => (g.low === FAR ? 1.25 : 1);

function pineTiers(g, rng, h, spread, tiers, rim, inner, droop) {
  const y0 = h * 0.26;
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1);
    const y = lerp(y0, h * 0.9, t), r = lerp(spread, spread * 0.2, Math.pow(t, 0.9)) * rng.range(0.9, 1.1);
    const th = lerp(h * 0.24, h * 0.17, t) * (g.low === FAR ? 1.5 : 1);
    g.at(0, y, 0, rng() * TAU);
    if (g.low !== FAR || k % 2 === 0) g.color(rim, inner).cyl(r, 0.1, th, 9, { cap: false, jag: 0.22, drop: droop * r });
    g.end();
  }
  g.color(rim, inner).cyl(spread * 0.16, 0, h * 0.14, 6, { cap: false, y: h * 0.9 });
}

function pine(g, rng, look) {
  const h = rng.range(10, 13.5);
  g.color(C.barkDark, 0x4a3a2c).vary(0.06);
  trunk(g, trunkLine(rng, h * 0.93, 0.34, 0.06, 0.12, rng.range(0, 0.4)), 6);
  for (let k = 0; k < 3; k++) {       // dead stubs on the bare lower trunk
    const a = rng() * TAU, y = rng.range(1.4, h * 0.24), l = rng.range(0.5, 1.1);
    if (!g.low) g.tube([[0, y, 0, 0.07], [Math.cos(a) * l, y + 0.12, Math.sin(a) * l, 0.02]], 4, LIMB_UV);
  }
  const crown = g.count;
  g.uvS = 0.5;
  g.vary(0.12);
  pineTiers(g, rng, h, rng.range(2.3, 2.9), rng.int(6, 7), mixColor(look.leaf[0], 0x1e3a2c, 0.6), mixColor(look.leaf[0], 0x0c1a14, 0.7), 0.24);
  shadeCrown(g, crown, h * 0.25, h, 0.8, 1.15);
  windByHeight(g, 0, 2, h, 0.8);
}

function frostpine(g, rng) {
  const h = rng.range(9, 12.5);
  g.color(0x241c18, 0x40342c).vary(0.06);
  trunk(g, trunkLine(rng, h * 0.93, 0.3, 0.05, 0.1, rng.range(0, 0.5)), 6);
  const crown = g.count;
  g.uvS = 0.35;
  g.vary(0.06);
  pineTiers(g, rng, h, rng.range(1.7, 2.2), rng.int(6, 8), 0x1c3634, 0xe4ecf4, 0.42);
  g.each(crown, (v) => {               // needle tips stay dark where the snow has slid off
    const k = clamp((v.ny - 0.25) * 1.6, 0, 1);
    v.r = lerp(0.03, v.r, k); v.g = lerp(0.07, v.g, k); v.b = lerp(0.07, v.b, k);
  });
  g.color(C.snow).blob(0.45, 0.5, 0.45, 0, { y: h * 1.0, amp: 0.2 });
  windByHeight(g, 0, 2, h, 0.6);
}

function birch(g, rng, look) {
  const h = rng.range(7.5, 10);
  const bark = g.count;
  g.color(0xbfbbae, 0xe2ded2);
  const pts = trunkLine(rng, h, 0.2, 0.05, 0.3, rng.range(0.3, 1.2), 6);
  trunk(g, pts, 6);
  const dark = [0.02, 0.018, 0.016], seed = rng() * 40;
  g.each(bark, (v) => {               // dark bands and scars
    const n = Math.sin(v.y * 5.1 + seed) * Math.sin(v.y * 1.7 + seed * 2) + Math.sin(v.y * 11 + v.x * 9 + seed) * 0.35;
    if (n > 0.55 || v.y < 0.5) { v.r = lerp(v.r, dark[0], 0.85); v.g = lerp(v.g, dark[1], 0.85); v.b = lerp(v.b, dark[2], 0.85); }
  });
  const leafA = mixColor(look.leaf[0], 0x4a5e24, 0.55), leafB = mixColor(look.leaf[1], 0xa8ac4a, 0.55);
  const crown = g.count;
  g.uvS = LEAF_UV;
  g.vary(0.16);
  const n = rng.int(5, 7);
  for (let k = 0; k < n; k++) {
    const t = 0.42 + (k / n) * 0.6, p = pts[Math.min(pts.length - 1, 2 + Math.floor(t * 4.99))];
    const a = k * 2.4 + rng.range(-0.5, 0.5), d = rng.range(0.5, 1.3) * (1.2 - t * 0.7), y = lerp(h * 0.5, h * 1.02, (k + rng()) / n);
    const ex = p[0] + Math.cos(a) * d, ez = p[2] + Math.sin(a) * d;
    if (!g.low) g.color(C.barkLight, 0xcfcabb).tube([[p[0], y - 0.9, p[2], 0.06], [ex, y, ez, 0.02]], 4, LIMB_UV);
    const r = rng.range(1.25, 1.7) * (1.1 - t * 0.35) * farScale(g), flat = rng.range(0.8, 1.0), seed = rng() * 90;
    if (g.low !== FAR || k % 2 === 0) g.color(leafA, leafB).blob(r, r * flat, r, 1, { x: ex, y: y + 0.3, z: ez, amp: 0.36, freq: 1.8, seed });
  }
  foliage(g, crown);
  shadeCrown(g, crown, h * 0.4, h * 1.1, 0.7, 1.1);
  windByHeight(g, 0, 1.5, h * 1.1, 1.15);
}

function deadBranch(g, rng, p, dir, len, r, depth) {
  const bend = [rng.range(-0.35, 0.35), rng.range(-0.1, 0.35), rng.range(-0.35, 0.35)];
  const mid = [p[0] + (dir[0] + bend[0]) * len * 0.5, p[1] + (dir[1] + bend[1]) * len * 0.5, p[2] + (dir[2] + bend[2]) * len * 0.5, r * 0.78];
  const end = [mid[0] + (dir[0] - bend[0] * 0.6) * len * 0.5, mid[1] + (dir[1] + 0.1) * len * 0.5, mid[2] + (dir[2] - bend[2] * 0.6) * len * 0.5, r * 0.5];
  if (g.low !== FAR || depth > 0) g.tube(g.low ? [[p[0], p[1], p[2], r], end] : [[p[0], p[1], p[2], r], mid, end], depth > 1 ? 5 : 4, { uRep: 2, vScale: 0.09, cap: depth === 0 && !g.low });
  if (depth === 0) return;
  const kids = depth > 1 ? rng.int(2, 3) : 2;
  const base = rng() * TAU;
  for (let k = 0; k < kids; k++) {
    const a = base + (k / kids) * TAU + rng.range(-0.4, 0.4), tilt = rng.range(0.5, 1.0);
    const d = [dir[0] * (1 - tilt * 0.5) + Math.cos(a) * tilt, dir[1] * (1 - tilt * 0.3) + rng.range(-0.1, 0.3), dir[2] * (1 - tilt * 0.5) + Math.sin(a) * tilt];
    const l = Math.hypot(d[0], d[1], d[2]);
    deadBranch(g, rng, end, [d[0] / l, d[1] / l, d[2] / l], len * rng.range(0.6, 0.78), r * 0.5, depth - 1);
  }
}

function dead(g, rng) {
  const h = rng.range(2.6, 4.2);
  g.color(0x1e1a17, 0x5a5148).vary(0.1);
  const pts = trunkLine(rng, h, 0.4, 0.26, 0.5, rng.range(0.3, 1.1));
  trunk(g, pts, 6);
  const top = pts[pts.length - 1];
  g.color(0x3c352f, 0x6a6258);
  const n = rng.int(3, 4), a0 = rng() * TAU;
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * TAU + rng.range(-0.3, 0.3), up = rng.range(0.5, 1.1);
    const l = Math.hypot(1, up);
    deadBranch(g, rng, [top[0], top[1] - 0.25, top[2]], [Math.cos(a) / l, up / l, Math.sin(a) / l], rng.range(1.9, 2.8), 0.2, 2);
  }
  windByHeight(g, 0, 2, h + 5, 0.5);
}

function willow(g, rng, look) {
  const h = rng.range(2.6, 3.4);
  g.color(0x2a241a, 0x5a4c34).vary(0.08);
  const pts = trunkLine(rng, h, 0.62, 0.46, 0.5, rng.range(0.4, 1.2));
  trunk(g, pts, 7);
  const top = pts[pts.length - 1];
  const leafTop = mixColor(look.leaf[0], 0x3c4c22, 0.5), leafTip = mixColor(look.leaf[1], 0x9aa650, 0.6);
  const limbs = rng.int(5, 6), a0 = rng() * TAU, hang = [];
  for (let k = 0; k < limbs; k++) {
    const a = a0 + (k / limbs) * TAU + rng.range(-0.3, 0.3), len = rng.range(3.0, 4.4), dx = Math.cos(a), dz = Math.sin(a);
    const rise = rng.range(2.2, 3.4);
    const p1 = [top[0] + dx * len * 0.35, top[1] + rise * 0.8, top[2] + dz * len * 0.35, 0.2];
    const p2 = [top[0] + dx * len * 0.75, top[1] + rise, top[2] + dz * len * 0.75, 0.11];
    const p3 = [top[0] + dx * len, top[1] + rise * 0.82, top[2] + dz * len, 0.04];
    g.color(0x3a3020, 0x5a4c34);
    if (g.low !== FAR) g.tube(g.low ? [[top[0], top[1] - 0.3, top[2], 0.34], p2, p3] : [[top[0], top[1] - 0.3, top[2], 0.34], p1, p2, p3], 5, LIMB_UV);
    for (const [q, f] of [[p1, 0.7], [p2, 1], [p3, 0.9], [[(p2[0] + p3[0]) / 2, (p2[1] + p3[1]) / 2, (p2[2] + p3[2]) / 2], 1]]) hang.push([q, a, f]);
  }
  const crown = g.count;
  g.uvS = LEAF_UV;
  g.vary(0.14);
  for (let k = 0; k < 4; k++) {
    const a = rng() * TAU, d = k === 0 ? 0 : rng.range(1.2, 2.4), r = rng.range(1.5, 2.1);
    g.color(leafTop, mixColor(leafTop, leafTip, 0.5)).blob(r, r * 0.55, r, 1, { x: top[0] + Math.cos(a) * d, y: top[1] + 3.2 + rng.range(-0.3, 0.4), z: top[2] + Math.sin(a) * d, amp: 0.3, freq: 1.6, seed: rng() * 90 });
  }
  foliage(g, crown);
  windByHeight(g, 0, 1.2, top[1] + 4, 0.7);
  g.uvS = 0.7;
  let n = 0;
  for (const [q, a, f] of hang) {      // hanging curtains: wide strips whose tips sway freely
    for (let k = 0; k < 2; k++) {
      const len = rng.range(2.6, 4.6) * f, yaw = -a + Math.PI / 2 + (k === 0 ? rng.range(-0.5, 0.5) : Math.PI / 2 + rng.range(-0.4, 0.4));
      g.at(q[0] + rng.range(-0.3, 0.3), q[1] + 0.15, q[2] + rng.range(-0.3, 0.3), yaw, Math.PI);
      const w = rng.range(1.0, 1.5), bend = rng.range(-0.5, 0.5);
      if (!g.low || (k === 0 && (g.low !== FAR || n++ % 2 === 0))) g.color(leafTop, leafTip).wind(0.45, 1.5).strip(g.low ? w * 1.5 : w, Math.min(len, q[1] - 0.6), { segs: g.low ? 1 : 3, taper: 0.45, bend });
      g.wind(0).end();
    }
  }
}

function silverleaf(g, rng, look) {
  const h = rng.range(5.5, 7);
  g.color(0xa8b0b4, 0xe4eaee).vary(0.04);
  const pts = trunkLine(rng, h, 0.42, 0.24, 0.7, rng.range(0.4, 1.4), 5);
  g.tube(g.low === FAR ? [pts[0], pts[pts.length - 1]] : g.low ? [pts[0], pts[1], pts[3], pts[pts.length - 1]] : pts, 7, { uRep: 1, vScale: 0.05 });
  const top = pts[pts.length - 1];
  const limbs = rng.int(4, 5), a0 = rng() * TAU, ends = [];
  for (let k = 0; k < limbs; k++) {      // limbs sweep outward, then up, like a chalice
    const a = a0 + (k / limbs) * TAU + rng.range(-0.25, 0.25), len = rng.range(1.8, 2.8), rise = rng.range(3.0, 4.6);
    const dx = Math.cos(a), dz = Math.sin(a);
    const end = [top[0] + dx * len, top[1] + rise, top[2] + dz * len, 0.05];
    const mid = [top[0] + dx * len * 0.75, top[1] + rise * 0.3, top[2] + dz * len * 0.75, 0.14];
    if (g.low !== FAR) g.tube(g.low ? [[top[0], top[1] - 0.3, top[2], 0.22], mid, end]
      : [[top[0], top[1] - 0.3, top[2], 0.22], mid, [top[0] + dx * len * 1.05, top[1] + rise * 0.7, top[2] + dz * len * 1.05, 0.09], end], 5, { uRep: 1, vScale: 0.05, cap: false });
    ends.push(end);
  }
  const leafA = mixColor(look.leaf[0], 0x4a7890, 0.7), leafB = mixColor(look.leaf[1], 0xd8f0f8, 0.75);
  const crown = g.count;
  g.uvS = LEAF_UV;
  g.vary(0.12);
  g.glow = 0.34;
  for (const [k, e] of ends.entries()) {
    const r = rng.range(1.3, 1.8) * farScale(g), tall = rng.range(1.0, 1.3), seed = rng() * 90;
    if (g.low !== FAR || k % 2 === 0) g.color(leafA, leafB).blob(r, r * tall, r, 1, { x: e[0], y: e[1] + 0.2, z: e[2], amp: 0.3, freq: 1.8, seed });
  }
  const r = rng.range(1.8, 2.2);
  g.blob(r, r * 1.15, r, 1, { x: top[0], y: top[1] + 4.6, z: top[2], amp: 0.3, freq: 1.6, seed: rng() * 90 });
  for (let k = 0; k < (g.low ? 0 : 5); k++) {
    const a = rng() * TAU, d = rng.range(2.0, 3.0), tr = rng.range(0.5, 0.8);
    g.blob(tr, tr * 1.2, tr, 0, { x: top[0] + Math.cos(a) * d, y: top[1] + rng.range(2.2, 4.8), z: top[2] + Math.sin(a) * d, amp: 0.3, seed: rng() * 90 });
  }
  g.glow = 0;
  foliage(g, crown);
  shadeCrown(g, crown, top[1] + 1.5, top[1] + 6.5, 0.7, 1.1);
  windByHeight(g, 0, 2, top[1] + 6.5, 0.9);
}

/** Tree species → {variants, trunk radius (collider), height (for scale/shadow decisions), build}. */
export const TREES = {
  oak: { variants: 3, trunkR: 0.55, scale: [0.85, 1.3], build: oak },
  pine: { variants: 3, trunkR: 0.36, scale: [0.8, 1.25], build: pine },
  frostpine: { variants: 3, trunkR: 0.34, scale: [0.8, 1.3], build: frostpine },
  birch: { variants: 3, trunkR: 0.24, scale: [0.85, 1.2], build: birch },
  dead: { variants: 3, trunkR: 0.42, scale: [0.8, 1.35], build: dead },
  willow: { variants: 2, trunkR: 0.66, scale: [0.85, 1.25], build: willow },
  silverleaf: { variants: 3, trunkR: 0.45, scale: [0.9, 1.4], build: silverleaf },
};

/**
 * Geometry of one tree variant (material 'veg').
 * @param {string} species @param {number} variant @param {object} look biome palette
 * @param {boolean|number} [low] low-detail version of the same tree: true for the middle distance, 2 for far away
 */
export function buildTree(species, variant, look, low = false) {
  const def = TREES[species] ?? TREES.oak;
  const g = new Geo(1000 + variant * 77 + species.length * 13);
  g.low = low;
  g.uvS = 0.12;
  def.build(g, makeRng(species.charCodeAt(0) * 131 + species.length * 17 + variant * 977 + 5), look);
  return g.data();
}

/** Low bush (material 'veg'). */
export function buildBush(variant, look) {
  const rng = makeRng(300 + variant * 31), g = new Geo(310 + variant);
  g.uvS = LEAF_UV * 2;
  g.vary(0.15);
  const [dark, light] = look.leaf;
  const n = 3 + (variant % 2);
  for (let k = 0; k < n; k++) {
    const a = rng() * TAU, d = k === 0 ? 0 : rng.range(0.4, 0.8), r = k === 0 ? rng.range(0.7, 0.95) : rng.range(0.45, 0.7);
    g.color(mixColor(dark, 0x101810, 0.3), light).blob(r, r * rng.range(0.7, 0.95), r, k < 1 ? 1 : 0, { x: Math.cos(a) * d, y: r * 0.55, z: Math.sin(a) * d, amp: 0.36, freq: 2.2, seed: rng() * 70 });
  }
  foliage(g, 0);
  if (variant === 2) {       // a few bare twigs
    g.color(C.barkDark, C.bark);
    for (let k = 0; k < 4; k++) { const a = rng() * TAU; g.tube([[0, 0.2, 0, 0.03], [Math.cos(a) * 0.8, rng.range(1.1, 1.6), Math.sin(a) * 0.8, 0.01]], 3, LIMB_UV); }
  }
  windByHeight(g, 0, 0.1, 1.6, 0.5);
  return g.data();
}

/**
 * One blade: a quad with a pointed tip (3 triangles), bending away from the patch centre.
 * @param {Geo} g @param {number} w width @param {number} h height @param {number} bend forward offset of the tip
 */
function blade(g, w, h, bend, lean = 0) {
  const y1 = h * 0.55, z1 = bend * 0.3, x1 = lean * 0.3;
  g.quad([-w / 2, 0, 0], [w / 2, 0, 0], [x1 + w * 0.36, y1, z1], [x1 - w * 0.36, y1, z1], BLADE_LOW);
  g.tri([x1 - w * 0.36, y1, z1], [x1 + w * 0.36, y1, z1], [lean, h, bend], BLADE_TIP);
}
const BLADE_LOW = [0, 0, 0.55, 0.55], BLADE_TIP = [0.55, 0.55, 1];

/** Grass patch of loose blades (material 'grass'). */
export function buildGrass(variant, look) {
  const rng = makeRng(400 + variant * 53), g = new Geo(410 + variant);
  const tip = look.grass[1], root = mixColor(look.grass[0], tip, 0.3);
  const blades = variant === 2 ? 13 : 15, tall = variant === 1 ? 1.25 : 1;
  for (let k = 0; k < blades; k++) {
    const a = rng() * TAU, d = Math.sqrt(rng()) * 1.1, h = rng.range(0.2, 0.46) * tall;
    g.at(Math.cos(a) * d, -0.03, Math.sin(a) * d, rng() * TAU);
    g.color(root, mixColor(tip, 0x8a8a48, rng() * 0.3)).wind(0, 1);
    blade(g, rng.range(0.035, 0.065), h, rng.range(0.08, 0.26), rng.range(-0.12, 0.12));
    g.end();
  }
  if (variant === 2) {       // a seed head on a thin stalk
    const a = rng() * TAU, d = rng() * 0.5, h = rng.range(0.6, 0.85);
    g.at(Math.cos(a) * d, 0, Math.sin(a) * d, rng() * TAU);
    g.color(root, 0x6e6a40).wind(0, 1).strip(0.025, h, { bend: 0.18 });
    g.color(0x6e6a40, 0x8c8450).wind(1, 1.1).strip(0.07, 0.18, { y: h - 0.02, z: 0.18, taper: 0.3 });
    g.end();
  }
  return g.data();
}

/** Reed clump with cattails (material 'grass'). */
export function buildReeds(variant, look) {
  const rng = makeRng(500 + variant * 41), g = new Geo(510 + variant);
  const root = mixColor(look.grass[0], 0x2a301a, 0.5), tip = mixColor(look.grass[1], 0x9a9450, 0.5);
  for (let k = 0; k < 10; k++) {
    const a = rng() * TAU, d = Math.sqrt(rng()) * 0.4, h = rng.range(1.1, 2.0);
    g.at(Math.cos(a) * d, -0.1, Math.sin(a) * d, rng() * TAU);
    g.color(root, tip).wind(0, 1);
    blade(g, rng.range(0.035, 0.06), h, rng.range(-0.45, 0.45), rng.range(-0.2, 0.2));
    g.end();
  }
  for (let k = 0; k < 2 + variant; k++) {
    const a = rng() * TAU, d = rng() * 0.3, h = rng.range(1.5, 2.1);
    g.at(Math.cos(a) * d, -0.1, Math.sin(a) * d, rng() * TAU);
    g.color(root, tip).wind(0, 0.8).strip(0.035, h, { bend: 0.12 });
    g.color(0x3a2618, 0x5a3c24).wind(0.8, 0.9).cyl(0.027, 0.024, 0.2, 4, { y: h - 0.05, z: 0.12 });
    g.end();
  }
  return g.data();
}

/** Flower patch (material 'grass'); each variant uses one blossom colour of the biome. */
export function buildFlowers(variant, look) {
  const rng = makeRng(600 + variant * 29), g = new Geo(610 + variant);
  const col = look.flowers[variant % look.flowers.length];
  const stem = look.grass[0], stemTip = mixColor(look.grass[1], 0x4a7a30, 0.4);
  for (let k = 0; k < 9; k++) {
    const a = rng() * TAU, d = Math.sqrt(rng()) * 0.7, h = rng.range(0.18, 0.4);
    g.at(Math.cos(a) * d, 0, Math.sin(a) * d, rng() * TAU);
    g.color(stem, stemTip).wind(0, 0.8).strip(0.018, h, { bend: 0.06 });
    g.wind(0.8, 0.9);
    for (let p = 0; p < 2; p++) {
      g.at(0, h, 0.06, p * Math.PI / 2, -1.1);
      g.color(mixColor(col, 0x000000, 0.25), col).strip(0.07, 0.075, { x: 0, y: -0.037, taper: 0.45 });
      g.end();
    }
    g.end();
  }
  for (let k = 0; k < 4; k++) {       // leaves at the base
    const a = rng() * TAU, d = rng() * 0.5;
    g.at(Math.cos(a) * d, 0, Math.sin(a) * d, rng() * TAU);
    g.color(stem, stemTip).wind(0, 0.6).strip(0.06, 0.18, { taper: 0.2, bend: 0.12 });
    g.end();
  }
  return g.data();
}

/** Cluster of glowing mushrooms (material 'veg'). */
export function buildMushrooms(variant, look) {
  const rng = makeRng(700 + variant * 23), g = new Geo(710 + variant);
  g.uvS = 1.5;
  const n = 3 + variant;
  for (let k = 0; k < n; k++) {
    const a = rng() * TAU, d = k === 0 ? 0 : rng.range(0.14, 0.42), h = rng.range(0.12, 0.34) * (k === 0 ? 1.4 : 1), r = h * rng.range(0.45, 0.7);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    g.glow = 0.12;
    g.color(0x8a8672, 0xd8d4c0).cyl(r * 0.3, r * 0.22, h, 4, { x, z, cap: false });
    g.glow = 1;
    g.color(mixColor(look.shroom, 0x000000, 0.45), look.shroom)
      .lathe([[r * 0.25, h - r * 0.12], [r, h - r * 0.03], [r * 0.7, h + r * 0.34], [0, h + r * 0.52]], k === 0 ? 7 : 5, x, 0, z);
  }
  g.glow = 0;
  return g.data();
}

/** Tree stump with root flare (material 'veg'). */
export function buildStump(variant, look) {
  const rng = makeRng(800 + variant * 19), g = new Geo(810 + variant);
  g.uvS = 0.12;
  const h = rng.range(0.45, 0.95), r = rng.range(0.38, 0.55);
  g.color(C.barkDark, C.bark).vary(0.08);
  g.tube([[0, -0.5, 0, r * 1.7], [0, 0.15, 0, r * 1.2], [0.03, h * 0.6, 0, r], [0.05, h, 0.02, r * 0.94]], 8, { uRep: 3, vScale: 0.09, cap: false });
  for (let k = 0; k < 4; k++) {
    const a = rng() * TAU;
    g.tube([[Math.cos(a) * r * 0.7, 0.2, Math.sin(a) * r * 0.7, 0.14], [Math.cos(a) * r * 2.2, -0.15, Math.sin(a) * r * 2.2, 0.05]], 4, LIMB_UV);
  }
  g.uvS = 0.9;
  g.color(0x8a7450, 0xa89468).disc(r * 0.94, 8, 0.05, h, 0.02);
  if (variant > 0) g.cap(0, look.cap, { min: 0.2, max: 0.9, strength: look.capK * 0.9, noise: 0.8, seed: variant });
  return g.data();
}

/** Fallen, half-rotten log (material 'veg'). */
export function buildLog(variant, look) {
  const rng = makeRng(900 + variant * 37), g = new Geo(910 + variant);
  g.uvS = 0.12;
  const len = rng.range(3, 5.2), r = rng.range(0.24, 0.36);
  g.color(0x241c16, 0x4c3e2e).vary(0.08);
  const pts = [];
  for (let k = 0; k <= 4; k++) { const t = k / 4; pts.push([(t - 0.5) * len, r * 0.8 + Math.sin(t * 3.1) * 0.08 + rng.range(-0.04, 0.04), rng.range(-0.1, 0.1), r * lerp(1, 0.72, t)]); }
  g.tube(pts, 7, { uRep: 3, vScale: 0.09 });
  g.at(pts[0][0], pts[0][1], pts[0][2], 0, 0, Math.PI / 2);       // pale broken end
  g.color(0x6a5a40, 0x8a7652).disc(r, 7);
  g.end();
  for (let k = 0; k < 2 + variant; k++) {
    const t = rng.range(0.2, 0.9), a = rng.range(-1.2, 1.2), l = rng.range(0.5, 1.2), x = (t - 0.5) * len;
    g.color(0x2a211a, 0x4c3e2e).tube([[x, r, 0, 0.08], [x + rng.range(-0.3, 0.3), r + Math.cos(a) * l, Math.sin(a) * l, 0.02]], 4, LIMB_UV);
  }
  g.cap(0, look.cap, { min: 0.1, max: 0.8, strength: look.capK, noise: 0.9, seed: variant + 3 });
  return g.data();
}
