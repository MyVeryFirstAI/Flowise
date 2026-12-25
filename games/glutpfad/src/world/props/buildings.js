// Village, camp and mine structures. Every builder fills a Parts object in local space: origin on the ground,
// +Z is the front. Foundations reach below the ground so that props sit well on sloping terrain.
import { TAU } from '../../core/util.js';
import { mixColor } from './geo.js';
import { C } from './look.js';

const dk = (c, k = 0.4) => mixColor(c, 0x000000, k);
const BELOW = { bottom: true };

/** Timber frame on a wall plane: local x along the wall, y up, z outward. */
function timberWall(wd, len, h, rng, bays = Math.max(2, Math.round(len / 1.7))) {
  const t = 0.17, z = 0.02, dp = 0.11;
  wd.color(C.timberDark, C.timber);
  wd.box(len, t, dp, 0, 0, z);
  wd.box(len, t, dp, 0, h - t, z);
  for (let k = 0; k <= bays; k++) wd.box(t, h, dp, -len / 2 + t / 2 + (k / bays) * (len - t), 0, z);
  const bay = (len - t) / bays;
  if (rng() < 0.8) wd.beam([-len / 2 + t, t, z], [-len / 2 + bay, h - t, z], t * 0.8, dp * 0.9);
  if (rng() < 0.8) wd.beam([len / 2 - t, t, z], [len / 2 - bay, h - t, z], t * 0.8, dp * 0.9);
  for (let k = 1; k < bays - 1; k++) if (rng() < 0.6) wd.box(bay, t * 0.8, dp * 0.9, -len / 2 + t / 2 + (k + 0.5) * bay, h * rng.range(0.42, 0.58), z);
}

/** Small window: glowing or dark pane, frame, cross bar. Wall-local coordinates. */
function windowAt(P, x, y, lit, w = 0.62, h = 0.72) {
  const wd = P.m('wood'), pane = lit ? P.m('glow') : P.m('wood');
  pane.color(lit ? dk(C.window, 0.72) : 0x0c0c10, lit ? dk(C.window, 0.45) : 0x14141a);
  pane.quad([x - w / 2, y, 0.03], [x + w / 2, y, 0.03], [x + w / 2, y + h, 0.03], [x - w / 2, y + h, 0.03]);
  wd.color(C.timberDark, C.timber);
  wd.box(w + 0.16, 0.09, 0.12, x, y - 0.09, 0.03);
  wd.box(w + 0.16, 0.09, 0.12, x, y + h, 0.03);
  wd.box(0.08, h, 0.12, x - w / 2 - 0.04, y, 0.03);
  wd.box(0.08, h, 0.12, x + w / 2 + 0.04, y, 0.03);
  wd.box(0.04, h, 0.05, x, y, 0.06);
  wd.box(w, 0.04, 0.05, x, y + h * 0.5, 0.06);
}

function doorAt(P, x, y, w = 1.0, h = 1.95) {
  const wd = P.m('wood');
  wd.color(dk(C.plankOld, 0.35), C.plankOld).box(w, h, 0.1, x, y, 0.0);
  wd.color(C.timberDark, C.timber);
  wd.box(0.14, h + 0.1, 0.16, x - w / 2 - 0.07, y, 0.02);
  wd.box(0.14, h + 0.1, 0.16, x + w / 2 + 0.07, y, 0.02);
  wd.box(w + 0.42, 0.16, 0.18, x, y + h, 0.02);
  P.m('metal').color(C.ironDark, C.iron).box(0.07, 0.07, 0.07, x + w * 0.32, y + h * 0.48, 0.07);
}

/**
 * Thatched gable roof with its ridge along X. Returns nothing; eaves hang `over` beyond the walls.
 * @param {object} th thatch geometry @param {number} w ridge length @param {number} d span @param {number} y eaves height
 */
function gableRoof(th, w, d, y, rise, over = 0.45, thick = 0.3) {
  const run = d / 2 + over, pitch = Math.atan2(rise, d / 2), len = run / Math.cos(pitch);
  const ridgeY = y + rise;
  for (const side of [0, Math.PI]) {
    th.at(0, ridgeY + thick * 0.5, 0, side, pitch);
    th.color(C.thatchDark, C.thatch).box(w + over * 2, thick, len, 0, -thick, len / 2, BELOW);
    th.color(dk(C.thatchDark, 0.3), C.thatchDark).box(w + over * 2 + 0.06, thick * 0.9, 0.22, 0, -thick * 1.1, len - 0.08, BELOW);   // dark trimmed eave
    th.end();
  }
  th.color(C.thatchOld, C.thatch).prismoid(w + over * 2 + 0.2, 0.9, w + over * 2 + 0.2, 0.25, 0.34, 0, ridgeY + thick * 0.35, 0);
}

/** Plastered gable triangle with a timber king post, at x = side * w/2. */
function gableEnd(P, w, d, y, rise, side) {
  const x = side * w / 2, pl = P.m('plaster'), wd = P.m('wood');
  pl.color(C.plasterDirty, C.plaster);
  if (side > 0) pl.tri([x, y, d / 2], [x, y, -d / 2], [x, y + rise, 0]); else pl.tri([x, y, -d / 2], [x, y, d / 2], [x, y + rise, 0]);
  const o = x + side * 0.03;
  wd.color(C.timberDark, C.timber);
  wd.beam([o, y, 0], [o, y + rise - 0.1, 0], 0.16, 0.12);
  wd.beam([o, y + 0.05, -d / 2 + 0.1], [o, y + rise - 0.05, 0], 0.15, 0.12);
  wd.beam([o, y + 0.05, d / 2 - 0.1], [o, y + rise - 0.05, 0], 0.15, 0.12);
  wd.beam([o, y + rise * 0.45, -d * 0.27], [o, y + rise * 0.45, d * 0.27], 0.13, 0.11);
}

function house(P, rng, variant, look) {
  const w = [6.2, 7.0, 9.0][variant], d = [5.0, 5.4, 5.2][variant], two = variant === 1;
  const st = P.m('stone'), pl = P.m('plaster'), wd = P.m('wood'), th = P.m('thatch');
  const base = 0.55, wallH = 2.45;
  st.color(dk(look.stone, 0.5), look.stone).box(w + 0.3, base + 1.4, d + 0.3, 0, -1.4, 0);
  pl.color(C.plasterDirty, C.plaster).box(w, wallH, d, 0, base, 0, { top: false });
  let top = base + wallH, ww = w, dd = d;
  if (two) {                               // jettied upper storey
    ww = w + 0.5; dd = d + 0.5;
    wd.color(C.timberDark, C.timber).box(ww + 0.1, 0.22, dd + 0.1, 0, top - 0.05, 0, BELOW);
    pl.color(C.plasterDirty, C.plaster).box(ww, 2.2, dd, 0, top + 0.17, 0, { top: false });
  }
  const walls = [[0, d / 2, 0, w], [0, -d / 2, Math.PI, w], [w / 2, 0, Math.PI / 2, d], [-w / 2, 0, -Math.PI / 2, d]];
  for (const [x, z, yaw, len] of walls) {
    wd.at(x, base, z, yaw); timberWall(wd, len, wallH, rng); wd.end();
  }
  // front: door and windows; other walls: a window or two
  P.m('wood').at(0, base, d / 2, 0); P.m('glow').at(0, base, d / 2, 0); P.m('metal').at(0, base, d / 2, 0);
  doorAt(P, variant === 2 ? -1.6 : 0.4, 0, 1.0, 1.95);
  windowAt(P, variant === 2 ? 0.6 : -1.7, 0.95, rng() < 0.75);
  if (w > 6.5) windowAt(P, w / 2 - 1.3, 0.95, rng() < 0.6);
  P.m('wood').end(); P.m('glow').end(); P.m('metal').end();
  st.color(dk(look.stone, 0.3), look.stone).box(1.5, 0.3, 0.7, variant === 2 ? -1.6 : 0.4, base - 0.3, d / 2 + 0.4);
  for (const [x, z, yaw, len] of walls.slice(1)) {
    P.m('wood').at(x, base, z, yaw); P.m('glow').at(x, base, z, yaw);
    windowAt(P, rng.range(-len * 0.25, len * 0.25), 0.95, rng() < 0.5);
    P.m('wood').end(); P.m('glow').end();
  }
  if (two) {
    top += 0.17;
    const upper = [[0, dd / 2, 0, ww], [0, -dd / 2, Math.PI, ww], [ww / 2, 0, Math.PI / 2, dd], [-ww / 2, 0, -Math.PI / 2, dd]];
    for (const [x, z, yaw, len] of upper) {
      wd.at(x, top, z, yaw); timberWall(wd, len, 2.2, rng); wd.end();
      P.m('wood').at(x, top, z, yaw); P.m('glow').at(x, top, z, yaw);
      windowAt(P, rng.range(-len * 0.2, len * 0.2), 0.8, rng() < 0.7);
      P.m('wood').end(); P.m('glow').end();
    }
    top += 2.2;
  }
  const rise = dd * 0.68;
  gableRoof(th, ww, dd, top, rise);
  gableEnd(P, ww, dd, top, rise, 1);
  gableEnd(P, ww, dd, top, rise, -1);
  // chimney
  const cx = ww * 0.24, cz = -dd * 0.18;
  st.color(dk(look.stone, 0.5), look.stone).prismoid(0.85, 0.85, 0.7, 0.7, rise + 1.2, cx, top - 0.2, cz);
  st.box(0.86, 0.18, 0.86, cx, top + rise + 1.0, cz);
  if (variant === 2) {                     // lean-to shed on the side
    wd.color(dk(C.plankOld, 0.3), C.plankOld).box(2.2, 1.9, d * 0.7, w / 2 + 1.1, base - 0.3, -d * 0.1, { top: false });
    th.at(w / 2 - 0.1, base + 2.5, -d * 0.1, 0, 0, -0.42);
    th.color(C.thatchDark, C.thatchOld).box(2.9, 0.22, d * 0.7 + 0.6, 1.45, -0.22, 0, BELOW);
    th.end();
    P.rect(2.2, d * 0.7, w / 2 + 1.1, -d * 0.1, 3);
  }
  P.rect(w + 0.3, d + 0.3, 0, 0, 7);
}

function hut(P, rng, variant, look) {
  const st = P.m('stone'), pl = P.m('plaster'), wd = P.m('wood'), th = P.m('thatch');
  const r = variant === 1 ? 2.6 : 2.2;
  st.color(dk(look.stone, 0.5), look.stone).cyl(r + 0.15, r + 0.1, 1.9, 12, { y: -1.4, cap: false });
  pl.color(dk(C.plasterDirty, 0.2), C.plasterDirty).cyl(r, r, 1.7, 12, { y: 0.5, cap: false });
  wd.color(C.timberDark, C.timber);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    wd.beam([Math.cos(a) * (r + 0.03), 0.5, Math.sin(a) * (r + 0.03)], [Math.cos(a) * (r + 0.03), 2.2, Math.sin(a) * (r + 0.03)], 0.14, 0.1);
  }
  th.color(C.thatchDark, C.thatch).cyl(r + 0.75, r * 0.45, 1.5, 12, { y: 1.95, cap: false, jag: 0.05, drop: 0.25 });
  th.color(C.thatch, C.thatchOld).cyl(r * 0.45, 0.12, 1.3, 12, { y: 3.45, cap: false });
  th.color(C.thatchDark).cyl(0.2, 0.05, 0.5, 6, { y: 4.7 });
  P.m('wood').at(0, 0.5, r - 0.06, 0); P.m('metal').at(0, 0.5, r - 0.06, 0);
  doorAt(P, 0, 0, 0.9, 1.6);
  P.m('wood').end(); P.m('metal').end();
  st.color(dk(look.stone, 0.3), look.stone).box(1.3, 0.25, 0.6, 0, 0.25, r + 0.3);
  P.circle(0, 0, r + 0.15, 5);
}

function barn(P, rng, variant, look) {
  const w = 9, d = 6.6, st = P.m('stone'), wd = P.m('wood'), th = P.m('thatch');
  st.color(dk(look.stone, 0.5), look.stone).box(w + 0.3, 2.0, d + 0.3, 0, -1.4, 0);
  wd.color(dk(C.plankOld, 0.4), C.plankOld).box(w, 3.4, d, 0, 0.6, 0, { top: false });
  const walls = [[0, d / 2, 0, w], [0, -d / 2, Math.PI, w], [w / 2, 0, Math.PI / 2, d], [-w / 2, 0, -Math.PI / 2, d]];
  for (const [x, z, yaw, len] of walls) { wd.at(x, 0.6, z, yaw); timberWall(wd, len, 3.4, rng, Math.round(len / 2.2)); wd.end(); }
  // big double door with cross braces
  wd.at(0, 0.6, d / 2 + 0.03, 0);
  wd.color(dk(C.plank, 0.45), dk(C.plank, 0.15));
  wd.box(1.5, 2.9, 0.1, -0.78, 0, 0); wd.box(1.5, 2.9, 0.1, 0.78, 0, 0);
  wd.color(C.timberDark, C.timber);
  for (const s of [-1, 1]) {
    wd.beam([s * 0.1, 0.15, 0.07], [s * 1.45, 2.75, 0.07], 0.14, 0.06);
    wd.beam([s * 1.45, 0.15, 0.07], [s * 0.1, 2.75, 0.07], 0.14, 0.06);
  }
  wd.end();
  const rise = d * 0.62;
  gableRoof(th, w, d, 4.0, rise, 0.55, 0.34);
  for (const s of [-1, 1]) {
    const x = s * w / 2;
    wd.color(dk(C.plankOld, 0.45), C.plankOld);
    if (s > 0) wd.tri([x, 4, d / 2], [x, 4, -d / 2], [x, 4 + rise, 0]); else wd.tri([x, 4, -d / 2], [x, 4, d / 2], [x, 4 + rise, 0]);
    wd.color(0x08080a).box(0.1, 0.9, 0.8, x + s * 0.02, 4.5, 0);          // hay loft opening
  }
  P.rect(w + 0.3, d + 0.3, 0, 0, 8);
}

function well(P, rng, variant, look) {
  const st = P.m('stone'), wd = P.m('wood'), th = P.m('thatch');
  st.color(dk(look.stone, 0.5), look.stone).lathe([[1.15, -1.0], [1.12, 0.1], [1.0, 0.75], [1.02, 0.9], [0.72, 0.9], [0.7, 0.2]], 12);
  P.m('glow').color(0x05080c).disc(0.72, 12, 0, 0.25, 0);                 // dark water far below
  wd.color(C.timberDark, C.timber);
  for (const s of [-1, 1]) wd.box(0.18, 2.5, 0.18, s * 1.0, 0.3, 0);
  wd.at(0, 2.35, 0, 0, 0, Math.PI / 2); wd.cyl(0.09, 0.09, 2.0, 6, { y: -1.0, base: true }); wd.end();     // winch
  wd.color(C.rope).box(0.04, 1.0, 0.04, 0.15, 1.35, 0);
  wd.color(dk(C.plank, 0.3), C.plank).cyl(0.2, 0.16, 0.3, 8, { x: 0.15, y: 1.08, cap: false });
  if (variant === 0) {
    for (const side of [0, Math.PI]) {
      th.at(0, 3.45, 0, side, 0.75);
      th.color(C.thatchDark, C.thatch).box(2.7, 0.16, 1.25, 0, -0.16, 0.62, BELOW);
      th.end();
    }
  } else {
    wd.color(C.timberDark, C.timber).box(2.5, 0.16, 0.2, 0, 2.75, 0);
  }
  P.circle(0, 0, 1.25, 1.2);
}

function windmill(P, rng, variant, look) {
  const st = P.m('stone'), wd = P.m('wood'), th = P.m('thatch');
  st.color(dk(look.stone, 0.5), look.stone).cyl(3.0, 2.6, 4.0, 10, { y: -1.4, cap: false });
  wd.color(dk(C.plankOld, 0.4), C.plankOld).cyl(2.6, 1.75, 6.6, 8, { y: 2.6, cap: false });
  wd.color(C.timberDark, C.timber);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    wd.beam([Math.cos(a) * 2.62, 2.6, Math.sin(a) * 2.62], [Math.cos(a) * 1.77, 9.2, Math.sin(a) * 1.77], 0.18, 0.12);
  }
  wd.cyl(1.9, 1.9, 0.25, 8, { y: 9.1 });
  th.color(C.thatchDark, C.thatch).cyl(2.2, 0.15, 2.3, 8, { y: 9.3, cap: false, jag: 0.04 });
  P.m('wood').at(0, 0.6, 2.9, 0); P.m('metal').at(0, 0.6, 2.9, 0);
  doorAt(P, 0, 0, 1.0, 1.9);
  P.m('wood').end(); P.m('metal').end();
  P.m('wood').at(0, 5.4, 2.18, 0, -0.13); P.m('glow').at(0, 5.4, 2.18, 0, -0.13);
  windowAt(P, 0, 0, variant === 1);
  P.m('wood').end(); P.m('glow').end();
  wd.color(C.timberDark, C.timber);
  wd.at(0, 8.6, 1.6, 0, Math.PI / 2); wd.cyl(0.2, 0.16, 1.5, 6, { base: true }); wd.end();        // axle
  // sails: built around the origin in the XY plane, spun about Z
  const sails = new (wd.constructor)(P.seed + 5);
  sails.vary(0.08);
  for (let k = 0; k < 4; k++) {
    sails.at(0, 0, 0, 0, 0, (k / 4) * TAU);
    sails.color(C.timberDark, C.timber).box(0.16, 6.0, 0.14, 0, 0.2, 0);
    for (let j = 0; j < 7; j++) sails.box(1.25, 0.07, 0.06, 0.62, 1.3 + j * 0.7, 0.02);
    sails.box(0.08, 4.5, 0.08, 1.2, 1.2, 0.02);
    sails.color(dk(C.canvas, 0.3), C.canvas).quad([0.1, 1.3, -0.03], [1.2, 1.3, -0.03], [1.2, 5.6, -0.03], [0.1, 5.6, -0.03]);
    sails.quad([1.2, 1.3, -0.04], [0.1, 1.3, -0.04], [0.1, 5.6, -0.04], [1.2, 5.6, -0.04]);
    sails.end();
  }
  sails.color(C.ironDark, C.iron).cyl(0.34, 0.3, 0.3, 8, { y: -0.15, base: true });
  P.movers.push({ mat: 'wood', data: sails.data(), pivot: [0, 8.6, 3.15], axis: 'z', speed: 0.42 });
  P.circle(0, 0, 3.1, 10);
}

function haystack(P, rng, variant) {
  const th = P.m('thatch');
  const r = variant === 1 ? 1.25 : 1.7, h = variant === 1 ? 1.6 : 2.4;
  th.color(C.thatchDark, C.thatch).lathe([[r * 1.02, -0.4], [r * 1.05, h * 0.3], [r * 0.88, h * 0.62], [r * 0.5, h * 0.9], [0, h]], 10);
  P.m('wood').color(C.timberDark, C.timber).cyl(0.05, 0.04, 0.6, 5, { y: h - 0.1 });
  P.circle(0, 0, r, 2);
}

function marketStall(P, rng, variant) {
  const wd = P.m('wood'), cl = P.m('cloth');
  const w = 3.2, d = 1.8;
  wd.color(C.timberDark, C.timber);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wd.box(0.12, sz > 0 ? 2.3 : 2.75, 0.12, sx * w / 2, -0.3, sz * d / 2);
  wd.color(dk(C.plank, 0.35), C.plank).box(w + 0.2, 0.1, d * 0.8, 0, 0.9, 0.1, BELOW);
  wd.box(w, 0.7, 0.06, 0, 0.2, d * 0.5);
  const stripe = [[C.red, 0xd8cfb8], [C.blue, 0xd8cfb8], [C.green, 0xc8b070]][variant % 3];
  const n = 6;
  for (let k = 0; k < n; k++) {             // striped awning sloping to the front, with a hanging valance
    const x0 = -w / 2 - 0.2 + (k / n) * (w + 0.4), x1 = x0 + (w + 0.4) / n;
    cl.color(dk(stripe[k % 2], 0.25), stripe[k % 2]).wind(0.25, 0.25);
    cl.quad([x0, 1.98, d / 2 + 0.35], [x1, 1.98, d / 2 + 0.35], [x1, 2.48, -d / 2 - 0.1], [x0, 2.48, -d / 2 - 0.1]);
    cl.wind(1, 0.2).quad([x0, 1.68, d / 2 + 0.36], [x1, 1.68, d / 2 + 0.36], [x1, 1.98, d / 2 + 0.35], [x0, 1.98, d / 2 + 0.35]);
  }
  cl.wind(0);
  wd.color(dk(C.plank, 0.3), C.plankLight);
  wd.box(0.5, 0.35, 0.4, -0.9, 1.0, 0.1); wd.box(0.45, 0.3, 0.4, -0.3, 1.0, 0.15);
  const goods = P.m('thatch');
  goods.color(0x8a5a2a, 0xc8a050).blob(0.2, 0.14, 0.2, 0, { x: 0.5, y: 1.1, z: 0.1 });
  goods.color(0x6a3a2a, 0xa85a3a).blob(0.22, 0.15, 0.2, 0, { x: 1.0, y: 1.1, z: 0.2 });
  P.rect(w, d, 0, 0, 2.6);
}

function signpost(P, rng, variant) {
  const wd = P.m('wood');
  wd.color(C.timberDark, C.timber).box(0.14, 3.0, 0.14, 0, -0.6, 0);
  const boards = variant === 1 ? 3 : 2;
  for (let k = 0; k < boards; k++) {
    wd.at(0, 2.05 - k * 0.42, 0, [0.5, -1.9, 2.6][k], 0, rng.range(-0.06, 0.06));
    wd.color(dk(C.plank, 0.3), C.plankLight);
    wd.box(1.05, 0.26, 0.05, 0.5, 0, 0.09, BELOW);
    wd.tri([1.02, 0, 0.115], [1.3, 0.13, 0.115], [1.02, 0.26, 0.115]);
    wd.tri([1.02, 0.26, 0.065], [1.3, 0.13, 0.065], [1.02, 0, 0.065]);
    wd.color(C.timberDark).box(0.6, 0.035, 0.012, 0.5, 0.11, 0.142);       // carved line standing in for lettering
    wd.end();
  }
  P.circle(0, 0, 0.2, 2.4);
}

/** Small iron lantern body with glowing panes, centred on (x, y, z). */
function lanternBody(P, x, y, z, s = 1) {
  const mt = P.m('metal'), gl = P.m('glow');
  mt.color(C.ironDark, C.iron);
  mt.box(0.3 * s, 0.05 * s, 0.3 * s, x, y - 0.22 * s, z, BELOW);
  mt.prismoid(0.34 * s, 0.34 * s, 0.06 * s, 0.06 * s, 0.14 * s, x, y + 0.2 * s, z, BELOW);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mt.box(0.035 * s, 0.4 * s, 0.035 * s, x + sx * 0.13 * s, y - 0.2 * s, z + sz * 0.13 * s);
  gl.color(dk(C.window, 0.2), C.window).box(0.22 * s, 0.36 * s, 0.22 * s, x, y - 0.17 * s, z, BELOW);
}

function lanternPost(P, rng, variant) {
  const wd = P.m('wood'), mt = P.m('metal');
  wd.color(C.timberDark, C.timber).prismoid(0.2, 0.2, 0.14, 0.14, 3.9, 0, -0.6, 0);
  if (variant === 1) {                      // two arms
    for (const s of [-1, 1]) {
      mt.color(C.ironDark, C.iron).beam([0, 3.1, 0], [s * 0.7, 3.25, 0], 0.05);
      mt.box(0.02, 0.22, 0.02, s * 0.7, 3.03, 0);
      lanternBody(P, s * 0.7, 2.83, 0);
      P.halo(s * 0.7, 2.8, 0, 2.6, C.window, 0.42);
    }
    P.light(0, 2.9, 0, { color: 0xffb060, intensity: 26, dist: 15 });
  } else {
    mt.color(C.ironDark, C.iron).beam([0, 3.15, 0], [0, 3.3, 0.75], 0.05);
    mt.beam([0, 2.7, 0], [0, 3.2, 0.5], 0.035);
    mt.box(0.02, 0.24, 0.02, 0, 3.06, 0.75);
    lanternBody(P, 0, 2.86, 0.75);
    P.halo(0, 2.82, 0.75, 2.8, C.window, 0.45);
    P.light(0, 2.85, 0.75, { color: 0xffb060, intensity: 22, dist: 14 });
  }
  P.circle(0, 0, 0.22, 3);
}

function torch(P, rng, variant) {
  const wd = P.m('wood'), mt = P.m('metal');
  if (variant === 1) {                      // wall torch: short handle angled out of a bracket (mount with at:[x,y,z])
    mt.color(C.ironDark, C.iron).box(0.1, 0.3, 0.06, 0, -0.15, 0);
    wd.color(C.timberDark, C.timber).beam([0, -0.05, 0.02], [0, 0.42, 0.3], 0.06);
    mt.cyl(0.07, 0.11, 0.16, 6, { y: 0.36, z: 0.3, cap: false });
    P.flame(0, 0.44, 0.3, 0.42, 0.75, { light: { intensity: 26, dist: 13 } });
    return;
  }
  wd.color(C.timberDark, C.timber).prismoid(0.1, 0.1, 0.075, 0.075, 2.3, 0, -0.5, 0);
  mt.color(C.ironDark, C.iron).cyl(0.08, 0.15, 0.22, 6, { y: 1.72, cap: false });
  P.m('ember').cyl(0.12, 0.08, 0.07, 6, { y: 1.9 });
  P.flame(0, 1.92, 0, 0.5, 0.9, { light: { intensity: 30, dist: 14 } });
}

function banner(P, rng, variant) {
  const wd = P.m('wood'), cl = P.m('cloth'), mt = P.m('metal');
  const [field, emblem] = [[C.red, C.gold], [0x3a3448, 0xb8a8c8], [C.green, 0xd8e8d0]][variant % 3];
  wd.color(C.timberDark, C.timber).prismoid(0.14, 0.14, 0.09, 0.09, 5.6, 0, -0.6, 0);
  wd.at(0, 4.7, 0.08, 0, 0, Math.PI / 2); wd.cyl(0.045, 0.045, 1.5, 5, { y: -0.75, base: true }); wd.end();
  mt.color(dk(C.brass, 0.3), C.brass).prismoid(0.12, 0.12, 0, 0, 0.3, 0, 5.0, 0);
  const w = 1.3, h = 2.9, rows = 6, z = 0.1;
  for (let k = 0; k < rows; k++) {          // cloth hangs from the crossbar; lower rows move more
    const y1 = 4.66 - (k / rows) * h, y0 = 4.66 - ((k + 1) / rows) * h, last = k === rows - 1;
    cl.color(dk(field, 0.35), field).wind((k + 1) / rows, k / rows);
    if (last) { cl.tri([-w / 2, y1, z], [0, y0 + 0.25, z], [-w / 2, y0 - 0.2, z], [1, 0, 0]); cl.tri([0, y0 + 0.25, z], [w / 2, y1, z], [w / 2, y0 - 0.2, z], [0, 1, 0]); cl.tri([-w / 2, y1, z], [w / 2, y1, z], [0, y0 + 0.25, z], [1, 1, 0]); }
    else cl.quad([-w / 2, y0, z], [w / 2, y0, z], [w / 2, y1, z], [-w / 2, y1, z]);
  }
  // emblem: a ring with a flame tongue (the old sign of the watch fires)
  cl.wind(0.4, 0.3).color(dk(emblem, 0.2), emblem);
  cl.at(0, 3.45, z + 0.012, 0, Math.PI / 2);
  cl.cyl(0.36, 0.36, 0.004, 14, { cap: false, base: false });
  cl.end();
  for (let k = 0; k < 12; k++) {
    const a0 = (k / 12) * TAU, a1 = ((k + 1) / 12) * TAU;
    cl.quad([Math.cos(a0) * 0.26, 3.45 + Math.sin(a0) * 0.26, z + 0.012], [Math.cos(a1) * 0.26, 3.45 + Math.sin(a1) * 0.26, z + 0.012],
      [Math.cos(a1) * 0.36, 3.45 + Math.sin(a1) * 0.36, z + 0.012], [Math.cos(a0) * 0.36, 3.45 + Math.sin(a0) * 0.36, z + 0.012]);
  }
  cl.tri([-0.12, 3.3, z + 0.012], [0.12, 3.3, z + 0.012], [0.02, 3.68, z + 0.012]);
  cl.wind(0);
  P.circle(0, 0, 0.2, 4);
}

function tent(P, rng, variant) {
  const wd = P.m('wood'), cl = P.m('cloth');
  const w = variant === 1 ? 3.6 : 2.8, len = variant === 1 ? 4.2 : 3.4, h = variant === 1 ? 2.5 : 2.0;
  const dark = variant === 2 ? dk(C.red, 0.4) : C.canvasDark, light = variant === 2 ? dk(C.red, 0.1) : C.canvas;
  wd.color(C.timberDark, C.timber);
  wd.box(0.09, h + 0.5, 0.09, 0, -0.3, len / 2); wd.box(0.09, h + 0.5, 0.09, 0, -0.3, -len / 2);
  wd.beam([0, h + 0.06, -len / 2 - 0.2], [0, h + 0.06, len / 2 + 0.2], 0.08);
  const segs = 4;
  for (let k = 0; k < segs; k++) {         // sagging canvas panels
    const z0 = -len / 2 + (k / segs) * len, z1 = z0 + len / segs;
    const sag = (t) => 0.1 * Math.sin(t * Math.PI);
    const s0 = sag(k / segs), s1 = sag((k + 1) / segs);
    for (const s of [-1, 1]) {
      const a = [s * w / 2, -0.05, z0], b = [s * w / 2, -0.05, z1], c = [0, h - s1, z1], d = [0, h - s0, z0];
      const m0 = [s * w * 0.27, h * 0.48 - s0 * 1.6, z0], m1 = [s * w * 0.27, h * 0.48 - s1 * 1.6, z1];
      cl.color(dark, mixColor(dark, light, 0.5)).wind(0, 0.25);
      if (s > 0) cl.quad(b, a, m0, m1); else cl.quad(a, b, m1, m0);
      cl.color(mixColor(dark, light, 0.5), light).wind(0.25, 0);
      if (s > 0) cl.quad(m1, m0, d, c); else cl.quad(m0, m1, c, d);
    }
  }
  cl.wind(0).color(dark, light);
  cl.tri([w / 2, -0.05, -len / 2], [-w / 2, -0.05, -len / 2], [0, h, -len / 2]);          // closed back
  cl.color(dk(dark, 0.3), dark);
  cl.tri([-w / 2, -0.05, len / 2], [-w * 0.12, -0.05, len / 2], [0, h, len / 2]);          // front flaps, tied open
  cl.tri([w * 0.12, -0.05, len / 2], [w / 2, -0.05, len / 2], [0, h, len / 2]);
  P.m('glow').color(0x050506).tri([-w * 0.12, 0, len / 2 - 0.02], [w * 0.12, 0, len / 2 - 0.02], [0, h * 0.97, len / 2 - 0.02]);
  wd.color(C.rope);
  for (const s of [-1, 1]) for (const z of [-len / 2, len / 2]) wd.beam([0, h, z], [s * (w / 2 + 0.9), 0, z + Math.sign(z) * 0.7], 0.025);
  P.rect(w * 0.8, len, 0, 0, 2);
}

function crate(P, rng, variant) {
  const wd = P.m('wood');
  const one = (x, y, z, s, yaw) => {
    wd.at(x, y, z, yaw);
    wd.color(dk(C.plank, 0.35), C.plank).box(s, s, s, 0, 0, 0, BELOW);
    wd.color(C.timberDark, C.timber);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) wd.box(0.08, s + 0.02, 0.08, sx * (s / 2 - 0.02), 0, sz * (s / 2 - 0.02));
    for (const sz of [-1, 1]) { wd.box(s + 0.04, 0.08, 0.05, 0, 0.02, sz * s / 2); wd.box(s + 0.04, 0.08, 0.05, 0, s - 0.09, sz * s / 2); }
    wd.end();
  };
  one(0, -0.05, 0, 0.95, 0.1);
  if (variant >= 1) one(0.9, -0.05, 0.25, 0.75, -0.3);
  if (variant === 2) one(0.25, 0.9, 0.05, 0.7, 0.5);
  P.circle(variant >= 1 ? 0.4 : 0, variant >= 1 ? 0.1 : 0, variant >= 1 ? 0.95 : 0.6, 1.2);
}

function barrelAt(P, x, y, z, s = 1, tilt = 0) {
  const wd = P.m('wood'), mt = P.m('metal');
  wd.at(x, y, z, 0, tilt, 0, s); mt.at(x, y, z, 0, tilt, 0, s);
  wd.color(dk(C.plank, 0.45), C.plank).lathe([[0.3, 0], [0.38, 0.25], [0.4, 0.5], [0.38, 0.75], [0.3, 1.0]], 10);
  wd.color(dk(C.plank, 0.5)).disc(0.3, 10, 0, 0.96, 0);
  mt.color(C.ironDark, C.iron);
  for (const hy of [0.14, 0.82]) mt.cyl(0.365, 0.365, 0.07, 10, { y: hy, cap: false });
  wd.end(); mt.end();
}

function barrel(P, rng, variant) {
  barrelAt(P, 0, -0.05, 0);
  if (variant >= 1) barrelAt(P, 0.85, -0.05, 0.2, 0.9);
  if (variant === 2) barrelAt(P, 0.35, 0.35, -0.75, 0.9, Math.PI / 2);
  P.circle(variant >= 1 ? 0.4 : 0, 0, variant >= 1 ? 0.9 : 0.48, 1.1);
}

function boat(P, rng, variant) {
  const wd = P.m('wood');
  const len = 4.4, sections = 7;
  const ring = (t) => {                  // hull cross-section at t ∈ [0,1] along the keel
    const z = (t - 0.5) * len, k = Math.sin(t * Math.PI), hw = 0.12 + 0.72 * Math.pow(k, 0.7), up = 0.28 * Math.pow(Math.abs(t - 0.5) * 2, 2.2);
    return [[-hw, 0.62 + up, z], [-hw * 0.78, 0.26 + up, z], [0, 0.05 + up * 0.6, z], [hw * 0.78, 0.26 + up, z], [hw, 0.62 + up, z]];
  };
  wd.color(dk(C.plankOld, 0.5), C.plankOld);
  for (let k = 0; k < sections; k++) {
    const a = ring(k / sections), b = ring((k + 1) / sections);
    for (let j = 0; j < 4; j++) {
      wd.quad(a[j], b[j], b[j + 1], a[j + 1]);           // outside
      wd.quad(b[j], a[j], a[j + 1], b[j + 1]);           // inside
    }
  }
  wd.color(C.timberDark, C.timber);
  for (const t of [0.3, 0.55, 0.78]) { const r = ring(t); wd.box((r[4][0] - r[0][0]) * 0.92, 0.05, 0.3, 0, 0.42 + (r[0][1] - 0.62), r[0][2], BELOW); }
  if (variant === 0) {
    wd.color(dk(C.plank, 0.3), C.plank).beam([-0.9, 0.7, -0.4], [0.5, 0.5, 1.9], 0.05);
    wd.box(0.16, 0.03, 0.5, 0.55, 0.47, 2.05);
  }
  P.rect(1.5, len, 0, 0, 1);
}

function dock(P, rng, variant) {
  const wd = P.m('wood');
  const w = 2.8, len = variant === 1 ? 12 : 8, y = 0.45;
  wd.color(C.timberDark, C.timber);
  for (let z = 0.4; z < len; z += 2.4) for (const s of [-1, 1]) wd.cyl(0.14, 0.12, 4.0, 6, { x: s * (w / 2 - 0.15), y: -3.2, z });
  for (const s of [-1, 1]) wd.box(0.16, 0.2, len, s * (w / 2 - 0.15), y - 0.2, len / 2, BELOW);
  wd.color(dk(C.plankOld, 0.35), C.plankOld);
  for (let z = 0.15; z < len; z += 0.34) wd.box(w + rng.range(-0.08, 0.1), 0.06, 0.29, rng.range(-0.04, 0.04), y, z, BELOW);
  wd.color(C.timberDark, C.timber);
  for (const s of [-1, 1]) wd.cyl(0.13, 0.11, 1.1, 6, { x: s * (w / 2 - 0.15), y, z: len - 0.3 });
}

function watchtower(P, rng, variant, look) {
  const wd = P.m('wood'), th = P.m('thatch');
  const h = variant === 1 ? 10 : 8, b = 1.7, t = 1.25;
  wd.color(C.timberDark, C.timber);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wd.beam([sx * b, -0.8, sz * b], [sx * t, h, sz * t], 0.26);
  for (let k = 0; k < 3; k++) {            // cross bracing
    const y0 = 0.4 + k * (h - 1) / 3, y1 = y0 + (h - 1) / 3, f0 = b + (t - b) * (y0 / h), f1 = b + (t - b) * (y1 / h);
    for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) {
      wd.beam([ax * f0, y0, az * f0], [bx * f1, y1, bz * f1], 0.12);
      wd.beam([ax * f1, y1, az * f1], [bx * f1, y1, bz * f1], 0.14);
    }
  }
  wd.color(dk(C.plankOld, 0.35), C.plankOld).box(3.6, 0.16, 3.6, 0, h, 0, BELOW);
  wd.color(C.timberDark, C.timber);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wd.box(0.14, 2.3, 0.14, sx * 1.65, h + 0.16, sz * 1.65);
  for (const [x, z, w, d] of [[0, 1.7, 3.5, 0.08], [0, -1.7, 3.5, 0.08], [1.7, 0, 0.08, 3.5], [-1.7, 0, 0.08, 3.5]]) {
    wd.color(dk(C.plank, 0.4), C.plank).box(w, 0.9, d, x, h + 0.16, z);
  }
  th.color(C.thatchDark, C.thatch).prismoid(4.6, 4.6, 0.3, 0.3, 1.7, 0, h + 2.4, 0, BELOW);
  // ladder
  wd.color(C.timberDark, C.timber);
  for (const s of [-1, 1]) wd.beam([s * 0.28, -0.2, b + 0.5], [s * 0.28, h + 0.1, t + 0.25], 0.07);
  for (let y = 0.3; y < h; y += 0.42) { const z = b + 0.5 + (t + 0.25 - b - 0.5) * (y / h); wd.box(0.6, 0.05, 0.05, 0, y, z); }
  if (variant === 1) { P.m('ember').cyl(0.2, 0.14, 0.1, 6, { y: h + 1.05 }); P.flame(0, h + 1.1, 0, 0.6, 1.0, { light: { intensity: 34, dist: 18 } }); }
  P.circle(0, 0, 2.2, 10);
}

function tower(P, rng, variant, look) {
  const st = P.m('stone'), wd = P.m('wood');
  const r = variant === 1 ? 3.2 : 2.6, h = variant === 1 ? 15 : 11.5, sq = variant === 2;
  st.color(dk(look.stone, 0.55), look.stone);
  if (sq) st.prismoid(r * 2.1, r * 2.1, r * 1.8, r * 1.8, h + 1.5, 0, -1.5, 0, { top: false });
  else st.lathe([[r * 1.14, -1.5], [r * 1.08, 0.6], [r, 1.6], [r * 0.93, h * 0.6], [r * 0.9, h - 0.6], [r * 1.06, h - 0.2], [r * 1.06, h + 0.25]], 14);
  const top = sq ? r * 0.9 : r * 1.06;
  st.color(dk(look.stone, 0.6)).disc(top * (sq ? 1.2 : 0.96), sq ? 4 : 14, 0, h + 0.2, 0);
  const merlons = sq ? 8 : 9;
  st.color(dk(look.stone, 0.4), look.stone);
  for (let k = 0; k < merlons; k++) {
    const a = (k / merlons) * TAU + 0.2;
    let x = Math.cos(a) * top * 0.92, z = Math.sin(a) * top * 0.92;
    if (sq) { const m = Math.max(Math.abs(x), Math.abs(z)); x = x / m * top * 0.92; z = z / m * top * 0.92; }
    st.at(x, h + 0.2, z, -a + Math.PI / 2);
    st.box(top * 0.42, 0.95, 0.5, 0, 0, 0, BELOW);
    st.end();
  }
  P.m('wood').at(0, 0.1, r * (sq ? 1.02 : 1.03), 0); P.m('metal').at(0, 0.1, r * (sq ? 1.02 : 1.03), 0);
  doorAt(P, 0, 0, 1.1, 2.1);
  P.m('wood').end(); P.m('metal').end();
  for (let k = 0; k < 4; k++) {            // slit windows spiralling up
    const a = 0.6 + k * 1.7, y = 3.2 + k * (h - 5.5) / 3.2, rr = (sq ? r * 0.98 : r * 0.94) + 0.02;
    const pane = k % 2 ? P.m('glow') : P.m('wood');
    pane.at(Math.cos(a) * rr, y, Math.sin(a) * rr, -a + Math.PI / 2);
    pane.color(k % 2 ? dk(C.window, 0.6) : 0x08080a).box(0.22, 0.95, 0.06, 0, 0, 0);
    pane.end();
  }
  wd.color(C.timberDark, C.timber).cyl(0.08, 0.06, 2.6, 5, { y: h + 0.2 });
  P.circle(0, 0, r * 1.12, h);
}

function forge(P, rng, variant, look) {
  const st = P.m('stone'), wd = P.m('wood'), mt = P.m('metal');
  st.color(dk(look.stone, 0.55), look.stone).box(2.4, 1.5, 1.7, 0, -0.6, -0.3);
  st.color(dk(look.stone, 0.75), dk(look.stone, 0.5)).box(1.6, 0.14, 1.0, 0, 0.9, -0.15);       // hearth bed
  P.m('ember').box(1.3, 0.12, 0.8, 0, 0.98, -0.15, BELOW);
  st.color(dk(look.stone, 0.55), look.stone);
  st.box(0.35, 1.5, 1.7, -1.02, 0.9, -0.3); st.box(0.35, 1.5, 1.7, 1.02, 0.9, -0.3); st.box(2.4, 1.5, 0.35, 0, 0.9, -0.98);
  st.prismoid(2.4, 1.7, 0.9, 0.8, 1.3, 0, 2.4, -0.3, { oz: -0.25 });                           // hood
  st.box(0.9, 1.6, 0.8, 0, 3.7, -0.55);
  wd.color(C.timberDark, C.timber).box(0.9, 0.5, 0.5, -1.8, 0, 0.1);                           // bellows stand
  P.m('cloth').color(dk(0x5c4028, 0.3), 0x5c4028).prismoid(0.7, 0.9, 0.2, 0.2, 0.7, -1.8, 0.5, 0.1, { ox: 0.5 });
  mt.color(C.ironDark, C.iron).box(0.5, 0.06, 0.06, 0.2, 1.08, 0.45);                          // tongs resting on the edge
  wd.color(dk(C.plank, 0.35), C.plank).cyl(0.42, 0.36, 0.6, 9, { x: 1.9, y: -0.05, z: 0.4, cap: false });       // quench tub
  P.m('glow').color(0x06090c).disc(0.36, 9, 1.9, 0.48, 0.4);
  P.flame(0, 1.0, -0.15, 0.9, 0.8, { light: { intensity: 44, dist: 16, color: 0xff8030 }, glow: 3.4 });
  P.rect(2.6, 1.9, 0, -0.3, 3);
  P.circle(1.9, 0.4, 0.45, 1);
}

function anvil(P, rng, variant) {
  const wd = P.m('wood'), mt = P.m('metal');
  wd.color(C.barkDark, C.bark).cyl(0.36, 0.32, 0.75, 9, { y: -0.2 });
  mt.color(C.ironDark, dk(C.steel, 0.3));
  mt.prismoid(0.42, 0.3, 0.26, 0.2, 0.16, 0, 0.55, 0);
  mt.box(0.2, 0.14, 0.16, 0, 0.71, 0);
  mt.prismoid(0.3, 0.2, 0.62, 0.24, 0.09, 0, 0.85, 0);
  mt.box(0.62, 0.1, 0.24, 0, 0.94, 0, BELOW);
  mt.at(0.31, 0.99, 0, 0, 0, -Math.PI / 2); mt.cyl(0.07, 0.0, 0.34, 6, { cap: false }); mt.end();     // horn
  if (variant === 1) { mt.color(C.ironDark, C.iron).box(0.14, 0.09, 0.09, -0.12, 1.04, 0.02); wd.color(C.timberDark, C.timber).beam([-0.12, 1.08, 0.02], [0.22, 1.12, 0.3], 0.035); }
  P.circle(0, 0, 0.42, 1);
}

function mineSupport(P, rng, variant) {
  const wd = P.m('wood');
  const w = variant === 1 ? 5.0 : 3.6, h = 3.1;
  wd.color(C.timberDark, dk(C.plankOld, 0.2));
  for (const s of [-1, 1]) {
    wd.beam([s * (w / 2 + 0.12), -0.8, 0], [s * w / 2, h, 0], 0.34);
    wd.beam([s * w / 2, h - 0.9, 0], [s * (w / 2 - 0.9), h, 0], 0.2);
    P.circle(s * (w / 2 + 0.05), 0, 0.26, h);
  }
  wd.beam([-w / 2 - 0.4, h + 0.17, 0], [w / 2 + 0.4, h + 0.17, 0], 0.36, 0.34);
  if (variant === 2) {                     // lantern on a hook
    P.m('metal').color(C.ironDark, C.iron).box(0.03, 0.4, 0.03, w / 2 - 0.5, h - 0.38, 0.2);
    lanternBody(P, w / 2 - 0.5, h - 0.6, 0.2, 0.9);
    P.halo(w / 2 - 0.5, h - 0.65, 0.2, 2.4, C.window, 0.4);
    P.light(w / 2 - 0.5, h - 0.7, 0.2, { color: 0xffb060, intensity: 20, dist: 13 });
  }
}

function wheel(g, x, y, z, r, axisX = true) {
  g.at(x, y, z, axisX ? Math.PI / 2 : 0, Math.PI / 2);
  g.cyl(r, r, 0.07, 10, { y: -0.035, base: true });
  g.end();
}

function mineCart(P, rng, variant, look) {
  const wd = P.m('wood'), mt = P.m('metal');
  wd.color(dk(C.plankOld, 0.5), dk(C.plankOld, 0.1));
  wd.prismoid(0.9, 1.4, 1.2, 1.7, 0.75, 0, 0.42, 0, BELOW);
  mt.color(C.ironDark, C.iron);
  mt.box(1.26, 0.07, 1.76, 0, 1.14, 0, BELOW);
  mt.box(1.0, 0.09, 1.5, 0, 0.36, 0, BELOW);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(mt, sx * 0.5, 0.24, sz * 0.5, 0.24);
  if (variant >= 1) {
    P.m('rock').color(dk(look.rock, 0.6), dk(look.rock, 0.2)).blob(0.6, 0.3, 0.85, 1, { y: 1.12, amp: 0.4, flat: true, seed: 3 });
    if (variant === 2) {
      const cr = P.m('crystal');
      cr.glow = 0.8;
      for (let k = 0; k < 4; k++) cr.color(dk(look.crystal, 0.4), look.crystal).prismoid(0.14, 0.14, 0, 0, 0.3, rng.range(-0.35, 0.35), 1.22, rng.range(-0.55, 0.55));
      cr.glow = 0;
      P.halo(0, 1.4, 0, 1.8, look.crystal, 0.3);
    }
  }
  P.circle(0, 0, 0.85, 1.3);
}

function cage(P, rng, variant) {
  const mt = P.m('metal'), wd = P.m('wood');
  const s = 1.7, h = 2.2;
  mt.color(C.ironDark, C.iron);
  mt.box(s + 0.1, 0.1, s + 0.1, 0, 0.02, 0, BELOW);
  mt.box(s + 0.1, 0.1, s + 0.1, 0, h, 0, BELOW);
  const n = 6;
  for (let k = 0; k <= n; k++) {
    const p = -s / 2 + (k / n) * s;
    for (const q of [-s / 2, s / 2]) { mt.box(0.045, h, 0.045, p, 0.1, q); if (k > 0 && k < n) mt.box(0.045, h, 0.045, q, 0.1, p); }
  }
  for (const q of [-s / 2, s / 2]) { mt.box(s, 0.05, 0.05, 0, h * 0.5, q); mt.box(0.05, 0.05, s, q, h * 0.5, 0); }
  wd.color(dk(C.plankOld, 0.5), dk(C.plankOld, 0.2)).box(s - 0.1, 0.04, s - 0.1, 0, 0.12, 0);
  if (variant === 1) {                     // hanging from a chain
    mt.box(0.05, 3.0, 0.05, 0, h + 0.1, 0);
    mt.prismoid(s * 0.7, s * 0.7, 0.1, 0.1, 0.5, 0, h + 0.1, 0);
  }
  P.circle(0, 0, 1.15, h);
}

function stairs(P, rng, variant, look) {
  const st = P.m('stone');
  const w = variant === 1 ? 5 : 3, steps = variant === 2 ? 10 : 6, rise = 0.3, run = 0.6;
  for (let k = 0; k < steps; k++) {
    st.color(dk(look.stone, 0.5), look.stone);
    st.box(w + rng.range(-0.06, 0.06), (k + 1) * rise + 1.2, run + 0.04, 0, -1.2, k * run + run / 2, { top: true });
  }
  st.color(dk(look.stone, 0.55), dk(look.stone, 0.1));
  for (const s of [-1, 1]) {
    st.prismoid(0.45, steps * run, 0.45, steps * run, steps * rise + 0.5, s * (w / 2 + 0.2), -1.2 + 0.0, steps * run / 2, { oz: 0 });
    st.box(0.6, 0.9 + steps * rise + 1.2, 0.6, s * (w / 2 + 0.2), -1.2, steps * run + 0.1);
    P.segment(s * (w / 2 + 0.2), 0, s * (w / 2 + 0.2), steps * run, 0.5, 1);
  }
}

/** type → {variants, build(P, rng, variant, look), sink?: vertical offset, surface?: {r, name}} */
export const BUILDINGS = {
  house: { variants: 3, build: house },
  hut: { variants: 2, build: hut },
  barn: { variants: 1, build: barn },
  well: { variants: 2, build: well },
  windmill: { variants: 2, build: windmill },
  haystack: { variants: 2, build: haystack },
  market_stall: { variants: 3, build: marketStall },
  signpost: { variants: 2, build: signpost },
  lantern_post: { variants: 2, build: lanternPost },
  torch: { variants: 2, build: torch },
  banner: { variants: 3, build: banner },
  tent: { variants: 3, build: tent },
  crate: { variants: 3, build: crate },
  barrel: { variants: 3, build: barrel },
  boat: { variants: 2, build: boat },
  dock: { variants: 2, build: dock, surface: { r: 4, name: 'wood' } },
  watchtower: { variants: 2, build: watchtower },
  tower: { variants: 3, build: tower },
  forge: { variants: 1, build: forge },
  anvil: { variants: 2, build: anvil },
  mine_support: { variants: 3, build: mineSupport },
  mine_cart: { variants: 3, build: mineCart },
  cage: { variants: 2, build: cage },
  stairs: { variants: 3, build: stairs },
};

export { lanternBody, barrelAt, wheel, dk };
