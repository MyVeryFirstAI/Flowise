// Ruins, monuments and elven works. Builders fill a Parts object in local space (origin on the ground, +Z front).
import { TAU, lerp } from '../../core/util.js';
import { mixColor, noise3 } from './geo.js';
import { C } from './look.js';
import { dk } from './buildings.js';

const BELOW = { bottom: true };

/** Moss, lichen or snow on everything stone that faces up. */
function weather(P, look, seed = 0, strength = 1) {
  for (const mat of ['stone', 'rock']) {
    const g = P.geos.get(mat);
    if (!g) continue;
    g.cap(0, look.cap, { min: 0.5, max: 0.95, strength: look.capK * strength, noise: 0.9, seed });
    g.groundShade(0, -0.2, 1.0, 0.35);
  }
}

/** A few fallen blocks around (x, z). */
function fallenBlocks(st, rng, look, n, x, z, spread, size = 0.6) {
  for (let k = 0; k < n; k++) {
    const a = rng() * TAU, d = spread * (0.4 + rng() * 0.6), s = size * rng.range(0.6, 1.2);
    st.at(x + Math.cos(a) * d, -0.1 + rng() * 0.1, z + Math.sin(a) * d, rng() * TAU, rng.range(-0.5, 0.5), rng.range(-0.5, 0.5));
    st.color(dk(look.stone, 0.5), look.stone).box(s * 1.3, s * 0.7, s, 0, 0, 0, BELOW);
    st.end();
  }
}

function statue(P, rng, variant, look) {
  const rk = P.m('rock');
  rk.uvS = 0.4;
  const stone = mixColor(look.rock, 0xa8a49a, 0.4), dark = dk(stone, 0.55);
  // plinth
  rk.color(dark, stone);
  rk.prismoid(1.9, 1.9, 1.7, 1.7, 1.6, 0, -1.2, 0);
  rk.box(1.5, 0.9, 1.5, 0, 0.4, 0);
  rk.prismoid(1.7, 1.7, 1.5, 1.5, 0.18, 0, 1.3, 0);
  // robe: a long bell with a slight forward lean
  const y0 = 1.48;
  rk.at(0, y0, 0, 0, 0.03);
  rk.lathe([[0.62, 0], [0.58, 0.3], [0.46, 0.9], [0.4, 1.5], [0.44, 1.9], [0.5, 2.15], [0.36, 2.35], [0.2, 2.42]], 10);
  // folds of the robe
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + 0.3;
    rk.beam([Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6], [Math.cos(a) * 0.4, 1.5, Math.sin(a) * 0.4], 0.09, 0.07);
  }
  // hood: deep cowl, open to the front, with darkness inside
  rk.color(dark, stone);
  rk.at(0, 2.3, 0.02, 0, 0.18);
  rk.lathe([[0.3, -0.12], [0.36, 0.1], [0.34, 0.34], [0.22, 0.52], [0.06, 0.6]], 9);
  rk.end();
  rk.color(0x030303).blob(0.2, 0.24, 0.12, 0, { x: 0, y: 2.48, z: 0.24, amp: 0 });
  // arms reach forward and hold a wide bowl at chest height
  rk.color(dark, stone);
  for (const s of [-1, 1]) {
    rk.tube([[s * 0.4, 2.0, 0.05, 0.15], [s * 0.42, 1.72, 0.32, 0.13], [s * 0.26, 1.62, 0.62, 0.1]], 6);
    rk.beam([s * 0.44, 1.95, 0.1], [s * 0.36, 1.2, 0.4], 0.16, 0.05);                 // hanging sleeve
  }
  rk.lathe([[0.08, 1.5], [0.26, 1.56], [0.42, 1.7], [0.46, 1.8], [0.38, 1.8], [0.2, 1.68]], 10, 0, 0, 0.72);
  rk.end();
  if (variant === 1) {
    P.m('ember').cyl(0.34, 0.26, 0.06, 8, { y: y0 + 1.72, z: 0.74 });
    P.flame(0, y0 + 1.76, 0.74, 0.7, 1.1, { light: { intensity: 36, dist: 16 } });
  } else {
    // a carved flame: the fire the figure once guarded, now cold stone
    rk.color(stone, mixColor(stone, 0xd8d0c0, 0.4));
    rk.at(0, y0 + 1.74, 0.76, 0, 0.03);
    rk.lathe([[0.2, 0], [0.24, 0.16], [0.16, 0.42], [0.06, 0.66], [0, 0.78]], 6);
    rk.end();
  }
  weather(P, look, 3 + variant, 1.1);
  P.circle(0, 0, 1.15, 4.4);
}

/** Thin glowing strokes that read as a carved sign, on a plane at z (local x right, y up): a stem with twigs on one side. */
function rune(gl, rng, x, y, z, s, color) {
  gl.color(color);
  const strokes = rng.int(3, 4);
  let side = 0;
  gl.box(s * 0.12, s, 0.01, x, y, z);
  for (let k = 0; k < strokes; k++) {
    const y0 = y + rng.range(0.1, 0.8) * s, dir = rng.sign(), len = rng.range(0.3, 0.55) * s;
    side ||= dir;
    gl.beam([x, y0, z], [x + side * len, y0 + rng.range(-0.3, 0.3) * s, z], s * 0.1, 0.01);
  }
}

function obelisk(P, rng, variant, look) {
  const st = P.m('rock'), gl = P.m('glow');
  st.uvS = 0.4;
  const h = variant === 1 ? 7 : 5, w0 = 1.0, w1 = 0.62;
  const stone = variant === 2 ? 0x34323a : mixColor(look.rock, 0x8a8a90, 0.4);
  st.color(dk(stone, 0.55), stone);
  st.box(1.8, 1.5, 1.8, 0, -1.2, 0);
  st.prismoid(1.5, 1.5, 1.2, 1.2, 0.3, 0, 0.3, 0);
  st.prismoid(w0, w0, w1, w1, h, 0, 0.6, 0);
  st.prismoid(w1, w1, 0, 0, 0.8, 0, h + 0.6, 0);
  const color = variant === 2 ? 0xff5a30 : C.rune;
  for (let f = 0; f < 4; f++) {
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.6) / 5, y = 0.9 + t * h, half = lerp(w0, w1, (y - 0.6) / h) / 2;
      gl.at(0, 0, 0, (f / 4) * TAU);
      gl.at(0, 0, half + 0.012, 0, -Math.atan2((w0 - w1) / 2, h));
      rune(gl, rng, 0, y - 0.25, 0, 0.42, mixColor(color, 0x000000, 0.25));
      gl.end(); gl.end();
    }
  }
  weather(P, look, 7, 0.8);
  P.halo(0, h * 0.55, 0, 5, color, 0.22);
  P.light(0, h * 0.5, 0.9, { color, intensity: 16, dist: 12, flicker: 0.04 });
  P.circle(0, 0, 0.95, h);
}

function altar(P, rng, variant, look) {
  const st = P.m('stone'), rk = P.m('rock');
  st.color(dk(look.stone, 0.55), look.stone);
  st.box(4.2, 1.5, 3.2, 0, -1.3, 0);
  st.box(3.4, 0.2, 2.5, 0, 0.2, 0);
  rk.uvS = 0.4;
  rk.color(dk(look.rock, 0.5), mixColor(look.rock, 0xb0aca0, 0.3));
  rk.prismoid(0.5, 1.0, 0.4, 0.9, 0.75, -0.9, 0.4, 0); rk.prismoid(0.5, 1.0, 0.4, 0.9, 0.75, 0.9, 0.4, 0);
  rk.box(2.7, 0.24, 1.3, 0, 1.15, 0, BELOW);
  rk.lathe([[0.1, 1.39], [0.3, 1.45], [0.36, 1.58], [0.3, 1.58], [0.14, 1.48]], 9);          // offering bowl
  if (variant === 1) {
    const gl = P.m('glow');
    gl.at(0, 0, 0.655, 0);
    for (let k = 0; k < 5; k++) rune(gl, rng, -1.0 + k * 0.5, 1.2, 0, 0.16, dk(C.rune, 0.2));
    gl.end();
    P.halo(0, 1.6, 0, 2.6, C.rune, 0.25);
    P.light(0, 1.9, 0, { color: C.rune, intensity: 12, dist: 10, flicker: 0.04 });
  }
  weather(P, look, 9);
  P.rect(2.9, 1.5, 0, 0, 1.5);
}

function throne(P, rng, variant, look) {
  const st = P.m('stone'), mt = P.m('metal');
  const stone = variant === 1 ? look.stone : 0x3a3840, dark = dk(stone, 0.6);
  st.color(dark, stone);
  st.box(5.0, 1.5, 4.4, 0, -1.3, 0);
  st.box(4.0, 0.25, 3.4, 0, 0.2, -0.2);
  st.box(3.0, 0.25, 2.6, 0, 0.45, -0.5);
  st.box(1.5, 0.75, 1.3, 0, 0.7, -0.5);                                   // seat
  for (const s of [-1, 1]) st.prismoid(0.4, 1.5, 0.34, 1.3, 1.5, s * 0.95, 0.7, -0.5);      // arm rests
  st.prismoid(2.3, 0.5, 1.5, 0.4, 4.2, 0, 0.7, -1.35);                    // high back
  st.prismoid(1.5, 0.4, 0, 0.3, 1.8, 0, 4.9, -1.35);
  mt.color(C.ironDark, variant === 1 ? C.brass : C.iron);
  for (const s of [-1, 1]) {                                              // spires flanking the back
    mt.prismoid(0.3, 0.3, 0, 0, 3.4, s * 1.35, 0.7 + 2.6, -1.35);
    st.prismoid(0.5, 0.5, 0.3, 0.3, 2.6, s * 1.35, 0.7, -1.35);
    mt.prismoid(0.22, 0.22, 0, 0, 0.9, s * 0.95, 2.2, 0.1);
  }
  const gl = P.m('glow'), glowColor = variant === 1 ? C.window : 0xb040ff;
  gl.color(dk(glowColor, 0.3), glowColor);
  gl.at(0, 3.9, -1.09, 0, 0.0, Math.PI / 4); gl.box(0.42, 0.42, 0.02, 0, -0.21, 0); gl.end();
  P.halo(0, 3.9, -0.9, 3, glowColor, 0.3);
  P.light(0, 3.6, 0.2, { color: glowColor, intensity: 18, dist: 12, flicker: 0.05 });
  P.rect(3.2, 2.9, 0, -0.5, 4);
}

function ruinWall(P, rng, variant, look) {
  const st = P.m('stone');
  const len = variant === 1 ? 9 : 6.5, thick = 0.9, cols = Math.round(len / 0.9);
  // broken top: a noise profile, highest near one end; a window gap in the long variant
  for (let k = 0; k < cols; k++) {
    const t = k / (cols - 1), x = -len / 2 + (k + 0.5) * (len / cols);
    let h = lerp(4.2, 1.1, variant === 2 ? Math.abs(t - 0.5) * 2 : t) * (0.7 + noise3(k * 0.9, variant * 3.1, 0.5, 5) * 0.7);
    if (variant === 1 && k === Math.floor(cols * 0.35)) h = 0.9;
    st.color(dk(look.stone, 0.55), look.stone);
    st.box(len / cols + 0.02, h + 1.3, thick + rng.range(-0.06, 0.06), x, -1.3, rng.range(-0.04, 0.04));
    if (rng() < 0.5) st.box(len / cols * 0.6, 0.35, thick * 0.9, x + rng.range(-0.1, 0.1), h, 0);      // loose block left on top
  }
  if (variant !== 2) st.color(dk(look.stone, 0.55), look.stone).prismoid(1.3, 1.5, 1.0, 1.1, 2.6, -len / 2 + 0.4, -1.2, 0.75);     // buttress
  fallenBlocks(st, rng, look, 5, len * 0.2, 1.4, 1.8);
  weather(P, look, 11 + variant);
  P.segment(-len / 2 + 0.4, 0, len / 2 - 0.4, 0, thick + 0.2, 3);
}

function ruinArch(P, rng, variant, look) {
  const st = P.m('stone');
  const span = 3.4, pier = 1.1, h = 3.6, R = span / 2 + pier / 2;
  for (const s of [-1, 1]) {
    const x = s * R, broken = variant === 1 && s > 0;
    st.color(dk(look.stone, 0.55), look.stone);
    st.box(pier + 0.4, 1.6, pier + 0.5, x, -1.3, 0);
    st.prismoid(pier + 0.15, pier + 0.25, pier, pier + 0.1, 0.4, x, 0.3, 0);
    st.box(pier, broken ? h * 0.55 : h, pier, x, 0.7, 0);
    if (!broken) st.box(pier + 0.25, 0.3, pier + 0.25, x, h + 0.7, 0);
    P.circle(x, 0, pier * 0.72, 4);
  }
  // voussoirs: wedge blocks along a half circle; some are missing
  const n = 11, y0 = h + 1.0;
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI;
    if (variant === 1 && a < Math.PI * 0.42) continue;       // collapsed half
    if (variant === 2 && k === 5) continue;                 // missing keystone
    st.at(Math.cos(a) * R, y0 + Math.sin(a) * R, 0, 0, 0, a - Math.PI / 2);
    st.color(dk(look.stone, 0.5), look.stone).prismoid(0.62, pier * 0.95, 0.74, pier * 0.95, 0.72, 0, -0.36, 0, BELOW);
    st.end();
  }
  if (variant !== 1) st.color(dk(look.stone, 0.5), look.stone).box(1.0, 0.5, pier + 0.1, 0, y0 + R + 0.3, 0, BELOW);
  fallenBlocks(st, rng, look, variant === 1 ? 7 : 3, variant === 1 ? R + 0.8 : 0.5, 1.2, 1.6, 0.7);
  weather(P, look, 13 + variant);
}

/** Fluted column shaft from y0, radius r, height h, in local space of the stone geometry. */
function columnShaft(st, r, h, y0, look, seg = 10) {
  st.color(dk(look.stone, 0.5), mixColor(look.stone, 0xc8c2b4, 0.3));
  st.lathe([[r * 1.06, y0], [r, y0 + h * 0.08], [r * 0.9, y0 + h * 0.6], [r * 0.86, y0 + h]], seg);
}

function columnBase(st, r, look) {
  st.color(dk(look.stone, 0.55), look.stone);
  st.box(r * 3.2, 1.5, r * 3.2, 0, -1.3, 0);
  st.lathe([[r * 1.45, 0.2], [r * 1.5, 0.32], [r * 1.25, 0.42], [r * 1.3, 0.52], [r * 1.08, 0.6]], 10);
}

function columnCapital(st, r, y, look) {
  st.color(dk(look.stone, 0.45), mixColor(look.stone, 0xc8c2b4, 0.3));
  st.lathe([[r * 0.88, y], [r * 1.0, y + 0.1], [r * 1.35, y + 0.3], [r * 1.4, y + 0.4]], 10);
  st.box(r * 3.0, 0.22, r * 3.0, 0, y + 0.4, 0, BELOW);
}

function ruinPillar(P, rng, variant, look) {
  const st = P.m('stone');
  const r = 0.46, full = 5.2, h = [2.4, 3.9, full][variant];
  columnBase(st, r, look);
  columnShaft(st, r, h, 0.6, look);
  if (variant === 2) columnCapital(st, r, 0.6 + h, look);
  else {
    st.color(dk(look.stone, 0.6), dk(look.stone, 0.3)).cyl(r * 0.86, r * 0.55, 0.25, 7, { y: 0.6 + h, jag: 0.15 });     // jagged break
    // the fallen upper drum lies beside it
    st.at(1.5, 0.32, 0.6, 0.7, 0, Math.PI / 2 + 0.05);
    columnShaft(st, r * 0.9, full - h - 0.6, 0, look, 8);
    st.color(dk(look.stone, 0.6)).disc(r * 0.8, 8, 0, full - h - 0.6, 0);
    st.end();
    P.segment(1.5, 0.6, 1.5 - Math.cos(0.7) * (full - h - 0.6), 0.6 + Math.sin(0.7) * (full - h - 0.6), 0.8, 0.8);
  }
  fallenBlocks(st, rng, look, 2, 0.4, -1.0, 1.0, 0.45);
  weather(P, look, 17 + variant);
  P.circle(0, 0, 0.66, h);
}

function pillar(P, rng, variant, look) {
  const st = P.m('stone');
  if (variant === 1) {                     // square pier
    st.color(dk(look.stone, 0.55), look.stone);
    st.box(1.5, 1.6, 1.5, 0, -1.3, 0);
    st.prismoid(1.0, 1.0, 0.9, 0.9, 5.2, 0, 0.3, 0);
    st.prismoid(0.95, 0.95, 1.4, 1.4, 0.4, 0, 5.5, 0);
    st.box(1.5, 0.25, 1.5, 0, 5.9, 0, BELOW);
  } else {
    columnBase(st, 0.48, look);
    columnShaft(st, 0.48, 5.0, 0.6, look, 12);
    columnCapital(st, 0.48, 5.6, look);
  }
  if (variant === 2) weather(P, look, 21);
  P.circle(0, 0, 0.7, 6);
}

function ruinTower(P, rng, variant, look) {
  const st = P.m('stone');
  const r = 3.1, seg = 14, thick = 0.9;
  // a ring of wall pieces whose heights follow a broken diagonal: tall at the back, open at the front
  const gapAt = variant === 1 ? 2.2 : 0.0;
  for (let k = 0; k < seg; k++) {
    const a = (k / seg) * TAU, da = Math.abs(((a - gapAt + Math.PI * 3) % TAU) - Math.PI) / Math.PI;      // 0 at the gap, 1 opposite
    let h = lerp(0.6, variant === 2 ? 11 : 8.5, Math.pow(da, 1.4)) * (0.75 + noise3(k * 1.3, variant, 0.2, 9) * 0.5);
    if (da < 0.12) h = 0;                  // doorway / breach
    if (h <= 0) continue;
    const w = (TAU * r) / seg + 0.1;
    st.at(Math.sin(a) * r, 0, Math.cos(a) * r, a);
    st.color(dk(look.stone, 0.6), look.stone).box(w, h + 1.4, thick, 0, -1.4, 0);
    if (h > 3 && k % 3 === 0) { const g = P.m('glow'); g.at(Math.sin(a) * r, 0, Math.cos(a) * r, a); g.color(0x040405).box(0.25, 0.9, 0.04, 0, Math.min(h - 1.4, 2.8), thick / 2 + 0.01); g.end(); }
    if (rng() < 0.6) st.box(w * 0.5, 0.4, thick, rng.range(-0.2, 0.2), h, 0);
    st.end();
  }
  st.color(dk(look.stone, 0.7), dk(look.stone, 0.4)).disc(r - 0.3, 12, 0, 0.12, 0);       // rubble floor
  fallenBlocks(st, rng, look, 9, Math.sin(gapAt) * 3.6, Math.cos(gapAt) * 3.6, 2.6, 0.8);
  weather(P, look, 23 + variant);
  // the wall blocks, the breach stays open
  for (let k = 0; k < 8; k++) {
    const a0 = gapAt + 0.6 + (k / 8) * (TAU - 1.2), a1 = gapAt + 0.6 + ((k + 1) / 8) * (TAU - 1.2);
    P.segment(Math.sin(a0) * r, Math.cos(a0) * r, Math.sin(a1) * r, Math.cos(a1) * r, thick + 0.2, 6);
  }
}

function elvenTree(P, rng, variant, look) {
  const vg = P.m('veg'), wd = P.m('wood'), gl = P.m('glow');
  vg.uvS = 0.1;
  const h = 15, r0 = 2.3;
  // trunk with buttress roots
  vg.color(0x8f979a, 0xdfe6e8);
  const line = [[0, -1.2, 0, r0 * 1.5], [0, 0.4, 0, r0 * 1.12], [0.2, 4, 0.1, r0 * 0.86], [0.5, 9, -0.2, r0 * 0.72], [0.3, h, 0.2, r0 * 0.6]];
  vg.tube(line, 12, { uRep: 2, vScale: 0.04, cap: false });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + rng.range(-0.2, 0.2), l = rng.range(3.5, 5.5);
    vg.tube([[Math.cos(a) * r0 * 0.7, 1.7, Math.sin(a) * r0 * 0.7, 0.6], [Math.cos(a) * (r0 + l * 0.45), 0.25, Math.sin(a) * (r0 + l * 0.45), 0.45],
      [Math.cos(a) * (r0 + l), -0.5, Math.sin(a) * (r0 + l), 0.16]], 6, { uRep: 1, vScale: 0.04, cap: false });
  }
  // great limbs
  const ends = [];
  const limbs = 6, a0 = rng() * TAU;
  for (let k = 0; k < limbs; k++) {
    const a = a0 + (k / limbs) * TAU + rng.range(-0.2, 0.2), l = rng.range(5.5, 8), rise = rng.range(3.5, 7.5), dx = Math.cos(a), dz = Math.sin(a);
    const end = [0.3 + dx * l, h + rise, 0.2 + dz * l, 0.16];
    vg.tube([[0.3, h - 1.2, 0.2, 0.95], [0.3 + dx * l * 0.5, h + rise * 0.3, 0.2 + dz * l * 0.5, 0.6], [0.3 + dx * l * 0.9, h + rise * 0.75, 0.2 + dz * l * 0.9, 0.34], end], 7, { uRep: 1, vScale: 0.04, cap: false });
    ends.push(end);
  }
  // crown of luminous leaves
  const leafA = mixColor(look.leaf[0], 0x4a7890, 0.7), leafB = mixColor(look.leaf[1], 0xd8f0f8, 0.75);
  const crown = vg.count;
  vg.uvS = 0.22;
  vg.vary(0.12);
  vg.glow = 0.3;
  for (const e of ends) {
    const r = rng.range(3.4, 4.4);
    vg.color(leafA, leafB).blob(r, r * 0.8, r, 1, { x: e[0], y: e[1] + 0.6, z: e[2], amp: 0.3, freq: 1.7, seed: rng() * 90 });
  }
  vg.blob(5.2, 4.2, 5.2, 1, { x: 0.3, y: h + 8.5, z: 0.2, amp: 0.28, freq: 1.5, seed: 4 });
  for (let k = 0; k < 9; k++) {
    const a = rng() * TAU, d = rng.range(6, 9.5), tr = rng.range(1.4, 2.2);
    vg.blob(tr, tr * 0.9, tr, 0, { x: 0.3 + Math.cos(a) * d, y: h + rng.range(2, 8), z: 0.2 + Math.sin(a) * d, amp: 0.3, seed: rng() * 90 });
  }
  vg.glow = 0;
  vg.each(crown, (v) => { const k = lerp(0.6, 1.1, Math.min(1, Math.max(0, (v.y - h - 1) / 12))); v.r *= k; v.g *= k; v.b *= k; v.w = Math.min(1, Math.max(0, (v.y - h) / 12)) * 0.8; });
  // spiral stair winding up the trunk to a ring walk
  const steps = 34, turns = 1.35, top = 9;
  wd.color(dk(0xb8ac98, 0.45), 0xcfc4b0);
  let rail = [];
  for (let k = 0; k < steps; k++) {
    const t = k / (steps - 1), a = 0.6 + t * turns * TAU, y = 0.3 + t * top, rr = lerp(r0 * 1.12, r0 * 0.76, y / 9) + 0.55;
    wd.at(Math.sin(a) * rr, y, Math.cos(a) * rr, a);
    wd.box(1.15, 0.1, 0.62, 0, 0, 0, BELOW);
    wd.end();
    if (k % 3 === 0) wd.beam([Math.sin(a) * (rr + 0.5), y, Math.cos(a) * (rr + 0.5)], [Math.sin(a) * (rr + 0.5), y + 1.0, Math.cos(a) * (rr + 0.5)], 0.05);
    rail.push([Math.sin(a) * (rr + 0.5), y + 1.0, Math.cos(a) * (rr + 0.5), 0.035]);
  }
  wd.tube(rail, 4, { cap: false });
  rail = [];
  wd.color(dk(0xb8ac98, 0.4), 0xd8cdb8);
  const ringR = r0 * 0.74 + 1.5;
  wd.lathe([[r0 * 0.74, top + 0.42], [ringR + 0.1, top + 0.42], [ringR + 0.1, top + 0.3], [r0 * 0.8, top + 0.05]], 16);
  for (let k = 0; k <= 16; k++) {
    const a = (k / 16) * TAU;
    rail.push([Math.sin(a) * ringR, top + 1.4, Math.cos(a) * ringR, 0.035]);
    if (k < 16) wd.beam([Math.sin(a) * ringR, top + 0.4, Math.cos(a) * ringR], [Math.sin(a) * ringR, top + 1.4, Math.cos(a) * ringR], 0.05);
  }
  wd.tube(rail, 4, { cap: false });
  // hanging lights
  const lights = 9;
  for (let k = 0; k < lights; k++) {
    const a = (k / lights) * TAU + 0.3, d = rng.range(3.2, 7), y = rng.range(6.5, 12.5), x = 0.3 + Math.cos(a) * d, z = 0.2 + Math.sin(a) * d;
    wd.color(0x7a7468).box(0.015, h + 2 - y, 0.015, x, y, z);
    gl.color(dk(0xbfe8ff, 0.1), 0xe8f8ff).blob(0.13, 0.17, 0.13, 0, { x, y, z, amp: 0 });
    P.halo(x, y, z, 1.7, 0x9fdcff, 0.5);
    if (k % 3 === 0) P.light(x, y, z, { color: 0xa8dcff, intensity: 22, dist: 16, flicker: 0.05 });
  }
  P.circle(0, 0, r0 * 1.12, 12);
}

function elvenPlatform(P, rng, variant, look) {
  const wd = P.m('wood'), st = P.m('stone'), gl = P.m('glow');
  const r = variant === 1 ? 5 : 3.6, pale = 0xd4cdbd;
  st.color(dk(look.stone, 0.4), mixColor(look.stone, 0xe0e4e4, 0.4)).lathe([[r + 0.5, -1.0], [r + 0.4, 0.02], [r + 0.15, 0.1], [r, 0.14]], 18);
  st.color(mixColor(look.stone, 0xe0e4e4, 0.3)).disc(r, 18, 0, 0.14, 0);
  // inlaid ring that glows faintly
  gl.color(dk(0x9fdcff, 0.55));
  for (let k = 0; k < 24; k++) {
    const a0 = (k / 24) * TAU, a1 = ((k + 0.7) / 24) * TAU, r0 = r * 0.62, r1 = r * 0.66;
    gl.quad([Math.sin(a0) * r0, 0.15, Math.cos(a0) * r0], [Math.sin(a1) * r0, 0.15, Math.cos(a1) * r0], [Math.sin(a1) * r1, 0.15, Math.cos(a1) * r1], [Math.sin(a0) * r1, 0.15, Math.cos(a0) * r1]);
  }
  // slender columns leaning inward into pointed arches
  const cols = variant === 1 ? 8 : 6, ch = 4.4;
  wd.color(dk(pale, 0.4), pale);
  for (let k = 0; k < cols; k++) {
    const a = (k / cols) * TAU, x = Math.sin(a) * (r - 0.35), z = Math.cos(a) * (r - 0.35);
    wd.tube([[x, 0.1, z, 0.14], [x, 2.2, z, 0.1], [x * 0.96, ch, z * 0.96, 0.08]], 6, { cap: false });
    const a2 = ((k + 1) / cols) * TAU, x2 = Math.sin(a2) * (r - 0.35), z2 = Math.cos(a2) * (r - 0.35);
    const mx = (x + x2) / 2 * 0.98, mz = (z + z2) / 2 * 0.98;
    wd.tube([[x * 0.96, ch, z * 0.96, 0.08], [(x * 0.96 * 2 + mx) / 3, ch + 0.9, (z * 0.96 * 2 + mz) / 3, 0.06], [mx, ch + 1.35, mz, 0.05]], 5, { cap: false });
    wd.tube([[x2 * 0.96, ch, z2 * 0.96, 0.08], [(x2 * 0.96 * 2 + mx) / 3, ch + 0.9, (z2 * 0.96 * 2 + mz) / 3, 0.06], [mx, ch + 1.35, mz, 0.05]], 5, { cap: false });
    P.circle(x, z, 0.24, 5);
    if (k % 2 === 0) {
      gl.color(dk(0xbfe8ff, 0.1), 0xe8f8ff).blob(0.11, 0.15, 0.11, 0, { x: mx, y: ch + 0.85, z: mz, amp: 0 });
      P.halo(mx, ch + 0.85, mz, 1.6, 0x9fdcff, 0.45);
    }
  }
  P.light(0, 3.2, 0, { color: 0xa8dcff, intensity: 24, dist: 16, flicker: 0.04 });
}

function moonwell(P, rng, variant, look) {
  const st = P.m('stone'), gl = P.m('glow');
  const r = variant === 1 ? 2.4 : 1.7, pale = mixColor(look.stone, 0xdfe6ea, 0.5);
  st.color(dk(pale, 0.5), pale);
  st.lathe([[r + 0.75, -1.0], [r + 0.7, 0.05], [r + 0.5, 0.12], [r + 0.42, 0.55], [r + 0.3, 0.72], [r, 0.72], [r - 0.08, 0.3]], 16);
  gl.color(dk(0x8fd0ff, 0.45), dk(0xcfeeff, 0.2)).disc(r - 0.05, 16, 0, 0.5, 0);
  gl.color(dk(0xcfeeff, 0.05)).disc(r * 0.35, 10, 0, 0.505, 0);
  // crescent standing behind the basin
  const cy = 2.2, R = 0.95;
  st.color(dk(pale, 0.4), pale);
  st.box(0.5, 1.3, 0.4, 0, 0.1, -(r + 0.55));
  for (let k = 0; k < 9; k++) {
    const a0 = -0.9 + (k / 9) * 4.9, a1 = -0.9 + ((k + 1) / 9) * 4.9, w = 0.1 + 0.2 * Math.sin((k + 0.5) / 9 * Math.PI);
    st.beam([Math.cos(a0) * R, cy + Math.sin(a0) * R, -(r + 0.55)], [Math.cos(a1) * R, cy + Math.sin(a1) * R, -(r + 0.55)], w, 0.22);
  }
  gl.at(0, 0, 0, 0);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    gl.at(Math.sin(a) * (r + 0.46), 0.18, Math.cos(a) * (r + 0.46), a);
    rune(gl, rng, 0, 0.02, 0.02, 0.26, dk(0x9fdcff, 0.2));
    gl.end();
  }
  gl.end();
  P.halo(0, 0.9, 0, r * 3.2, 0x8fd0ff, 0.45);
  P.light(0, 1.4, 0, { color: 0x9fd8ff, intensity: 34, dist: 16, flicker: 0.05, priority: 1.3 });
  P.circle(0, 0, r + 0.6, 1);
}

function icePillar(P, rng, variant) {
  const ic = P.m('ice');
  ic.uvS = 0.3;
  const h = variant === 1 ? 8 : 5.5, r = variant === 1 ? 1.0 : 0.8;
  ic.color(0x5f8fb4, 0xcfeaf8);
  ic.cyl(r * 1.5, r * 0.9, h * 0.25 + 0.8, 6, { y: -0.8, cap: false, jag: 0.2 });
  ic.cyl(r * 0.9, r * 0.7, h * 0.45, 6, { y: h * 0.25, cap: false });
  ic.color(0xcfeaf8, 0xffffff).cyl(r * 0.7, 0, h * 0.3, 6, { y: h * 0.7, cap: false });
  for (let k = 0; k < 4; k++) {
    const a = rng() * TAU, hh = rng.range(1.2, 2.6);
    ic.at(Math.cos(a) * r * 1.2, -0.3, Math.sin(a) * r * 1.2, rng() * TAU, rng.range(0.15, 0.5));
    ic.color(0x6f9fc0, 0xe6f6fe).cyl(0.34, 0, hh, 5, { cap: false });
    ic.end();
  }
  P.m('snow').color(0xb9c6d8, C.snow).blob(r * 2.2, 0.3, r * 2.0, 0, { y: 0.02, amp: 0.3 });
  if (variant === 2) { P.halo(0, h * 0.5, 0, 4.5, 0x9fd8ff, 0.3); P.light(0, h * 0.45, 0, { color: 0x9fd8ff, intensity: 14, dist: 11, flicker: 0.03 }); }
  P.circle(0, 0, r * 1.25, h);
}

function bonepile(P, rng, variant) {
  const rk = P.m('rock');
  rk.uvS = 0.8;
  const bone = C.bone, dark = dk(bone, 0.5);
  rk.color(dark, bone);
  const n = variant === 1 ? 12 : 7;
  for (let k = 0; k < n; k++) {           // long bones with knobbed ends
    const a = rng() * TAU, d = rng() * 0.9, l = rng.range(0.5, 1.0), x = Math.cos(a) * d, z = Math.sin(a) * d, yaw = rng() * TAU, y = 0.05 + rng() * 0.3;
    const ex = x + Math.cos(yaw) * l, ez = z + Math.sin(yaw) * l, ey = y + rng.range(-0.05, 0.25);
    rk.tube([[x, y, z, 0.07], [(x + ex) / 2, (y + ey) / 2, (z + ez) / 2, 0.035], [ex, ey, ez, 0.07]], 5);
  }
  for (let k = 0; k < 5; k++) {           // rib cage: arcs over a spine
    const z = -0.5 + k * 0.22, pts = [];
    for (let j = 0; j <= 5; j++) { const a = (j / 5) * Math.PI; pts.push([Math.cos(a) * 0.42 + 0.3, 0.02 + Math.sin(a) * 0.5, z + j * 0.02, 0.028]); }
    rk.tube(pts, 4, { cap: false });
  }
  rk.tube([[0.3, 0.5, -0.6, 0.05], [0.3, 0.52, 0.5, 0.045]], 5);
  // skull: cranium with dark sockets
  rk.blob(0.2, 0.19, 0.24, 1, { x: -0.5, y: 0.2, z: 0.45, amp: 0.08 });
  rk.box(0.2, 0.12, 0.14, -0.5, 0.04, 0.62);
  rk.color(0x050505);
  rk.blob(0.055, 0.06, 0.03, 0, { x: -0.57, y: 0.22, z: 0.67, amp: 0 });
  rk.blob(0.055, 0.06, 0.03, 0, { x: -0.43, y: 0.22, z: 0.67, amp: 0 });
  rk.groundShade(0, 0, 0.4, 0.4);
}

/** type → {variants, build(P, rng, variant, look)} */
export const MONUMENTS = {
  statue: { variants: 2, build: statue },
  obelisk: { variants: 3, build: obelisk },
  altar: { variants: 2, build: altar },
  throne: { variants: 2, build: throne },
  ruin_wall: { variants: 3, build: ruinWall },
  ruin_arch: { variants: 3, build: ruinArch },
  ruin_pillar: { variants: 3, build: ruinPillar },
  ruin_tower: { variants: 3, build: ruinTower },
  pillar: { variants: 3, build: pillar },
  elven_tree: { variants: 1, build: elvenTree },
  elven_platform: { variants: 2, build: elvenPlatform },
  moonwell: { variants: 2, build: moonwell },
  ice_pillar: { variants: 3, build: icePillar },
  bonepile: { variants: 2, build: bonepile },
};

export { rune, weather, fallenBlocks };
