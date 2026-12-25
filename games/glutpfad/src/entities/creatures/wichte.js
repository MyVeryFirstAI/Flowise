// The Fahlwichte: squat cinder imps of baked ash clay. Cold light shows through the cracks of their crust, their faces
// stay hidden under stolen lamp parts and their tools are the tools of the lamp wardens gone wrong: snuffer hooks,
// snuffer poles, wick shears and a torn-out street lamp. They hop instead of walking.
import * as THREE from '../../three.js';
import { registerOutfit, shade, onTorso } from '../rig.js';
import { registerWeapon } from '../weapons.js';
import { HUMANOID, CHANNELS, authoring } from '../anim.js';
import { TAU, clamp01, lerp, makeRng, smoothstep } from '../../core/util.js';
import { FAHL, POLE_HOLD, SPEAR_HOLD, registerCreatureHumanoid } from './kit.js';
import { EXTRA } from './clips.js';
import { shard } from './parts.js';

const FRONT = Math.PI / 2;
const RUST = 0x8a5a38, IRON = 0x5c5a5c, ENAMEL = 0x7f9a92, SACK = 0x7a6448, SOOT = 0x2b2626, WAX = 0xe2d8bd;

// ---------------------------------------------------------------------------------------------------------------------
// Outfit pieces
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Irregular clay shards (Voronoi cells) covering a round surface with open cracks between them.
 * at(th, y, off) → { p, w } gives a surface point; o: { y0, y1, radius (mean), count, gap, thick, color, w (fixed weights) }
 */
function shardCrust(s, rnd, at, o) {
  const W = TAU * o.radius, H = o.y1 - o.y0, pts = [], step = Math.sqrt((W * H) / o.count);
  const rows = Math.max(1, Math.round(H / step)), cols = Math.max(3, Math.round(o.count / rows));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) pts.push([((c + (r % 2) * 0.5 + rnd.range(0.12, 0.88)) / cols) * W % W, ((r + rnd.range(0.14, 0.86)) / rows) * H]);
  for (const [cu, cv] of pts) {
    let poly = [[cu - W * 0.45, 0], [cu + W * 0.45, 0], [cu + W * 0.45, H], [cu - W * 0.45, H]];
    for (const [qu, qv] of pts) for (let wrap = -1; wrap <= 1; wrap++) {
      const du = qu + wrap * W - cu, dv = qv - cv, d = Math.hypot(du, dv);
      if (d < 1e-6 || d > step * 4) continue;
      const nx = du / d, ny = dv / d, lim = d / 2 - o.gap * 0.5, side = (p) => (p[0] - cu) * nx + (p[1] - cv) * ny - lim, out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], sa = side(a), sb = side(b);
        if (sa <= 0) out.push(a);
        if (sa * sb < 0) { const t = sa / (sa - sb); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); }
      }
      poly = out;
      if (poly.length < 3) break;
    }
    if (poly.length < 3) continue;
    const lift = o.thick * rnd.range(0.75, 1.3), pos = [], surf = (p, off) => at((p[0] / W) * TAU, o.y0 + p[1], off).p;
    const mid = surf([cu, cv], lift * 1.25), tri = (x, y, z) => pos.push(...x, ...y, ...z);
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], a1 = surf(a, lift), b1 = surf(b, lift), a0 = surf(a, -0.004), b0 = surf(b, -0.004);
      tri(mid, a1, b1); tri(a1, b0, b1); tri(a1, a0, b0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    s.geo(g, { color: shade(o.color, rnd.range(0.62, 1.12)), mat: 'stone', noise: 0.12, w: o.w ?? at((cu / W) * TAU, o.y0 + cv, 0).w });
  }
}

/** Crust of baked ash over a cold inner light: shards on trunk, forearms and shins. o: { color, glow, strength, seed, count } */
function claycrust(k, o) {
  const { s, D, J } = k;
  const rnd = makeRng(o.seed ?? 3), color = o.color ?? 0xa39789, glow = o.glow ?? 0x5fa8e6, light = [0.5, 0, o.strength ?? 0.75], u = D.u;
  const y0 = D.legLen - 0.02 * u, y1 = D.shoulderY + 0.02 * u, inner = [];
  for (let i = 0; i <= 6; i++) { const y = lerp(y0, y1, i / 6), t = k.torsoAt(y); inner.push({ p: [0, y, t.cz], rx: t.rx + 0.004, rz: t.rz + 0.004, w: t.w, c: shade(glow, 0.35 + 0.65 * Math.sin((i / 6) * Math.PI)) }); }
  s.tube({ seg: 12, mat: light, color: glow, rings: inner, cap: ['none', 'none'], noise: 0.35 });
  shardCrust(s, rnd, (th, y, off) => onTorso(k, y, -th, off), { y0, y1, radius: (D.waistX + D.waistZ) / 2, count: o.count ?? 24, gap: 0.016 * u, thick: 0.022 * u, color });
  for (const S of ['L', 'R']) {
    const limb = (cx, yTop, yBot, r, w) => {
      s.tube({ seg: 6, mat: light, color: glow, w, cap: ['none', 'none'], noise: 0.35, rings: [{ p: [cx, yTop, 0], r: r * 1.05, c: shade(glow, 0.3) }, { p: [cx, lerp(yTop, yBot, 0.5), 0], r: r * 1.06, c: shade(glow, 0.8) }, { p: [cx, yBot, 0], r: r * 1.02, c: shade(glow, 0.3) }] });
      shardCrust(s, rnd, (th, y, off) => ({ p: [cx + Math.cos(-th) * (r * 1.04 + off), y, Math.sin(-th) * (r * 1.04 + off)] }), { y0: yBot, y1: yTop, radius: r, count: 7, gap: 0.012 * u, thick: 0.018 * u, color: shade(color, 0.92), w });
    };
    limb(J['upperArm' + S][0], J['foreArm' + S][1] - D.faLen * 0.08, J['hand' + S][1] + 0.012, D.foR * 1.25, 'foreArm' + S);
    limb(J['thigh' + S][0], D.kneeY - (D.kneeY - D.ankleY) * 0.1, D.ankleY + 0.01, D.caR * 1.15, 'shin' + S);
  }
}

/** Two cold pin-lights deep inside a helmet. */
function pinEyes(k, y, dx, z, r, color = FAHL.eye) {
  const { h, hy, w } = k.head;
  for (const sd of [1, -1]) {
    k.s.ball([sd * w * dx, hy + h * y, z], [h * r * 1.25, h * r, h * r * 0.8], { color, mat: 'eyeglow', w: 'head', seg: 7, rows: 5, noise: 0 });
    k.s.ball([sd * w * dx, hy + h * y, z - h * 0.02], [h * r * 1.8, h * r * 1.5, h * r * 0.8], { color: shade(color, 0.25), mat: [0.5, 0, 0.35], w: 'head', seg: 7, rows: 5, noise: 0 });
  }
}

/** Tufts of soot standing off the head like singed brushes (their "horns"). o: { count, length, spread } */
function soottufts(k, o) {
  const { s } = k, { h, hy, w, d, zc } = k.head, rnd = makeRng(o.seed ?? 5), L = (o.length ?? 0.6) * h;
  for (const sd of [1, -1]) for (let i = 0; i < (o.count ?? 4); i++) {
    const a = (i / (o.count ?? 4) - 0.4) * 0.9, b = [sd * w * (o.base ?? 0.9), hy + h * (o.y ?? 0.62), zc - d * 0.15];
    const e = [b[0] + sd * L * Math.cos(a) * 0.85, b[1] + L * (0.55 + 0.5 * Math.sin(a + 0.6)), b[2] - L * rnd.range(0.1, 0.4) + a * L * 0.4];
    s.tube({ seg: 4, mat: 'fur', color: SOOT, w: 'head', cap: ['none', 'round'], axes: 'zy', noise: 0.2,
      rings: [{ p: b, r: h * 0.09 }, { p: [lerp(b[0], e[0], 0.55), lerp(b[1], e[1], 0.45), lerp(b[2], e[2], 0.5)], r: h * 0.085 }, { p: e, r: h * 0.022, c: 0x6d6460 }] });
  }
}

/** Brush of soot smoking out of a chimney pipe on top of the head. o: { y, x, length } */
function sootplume(k, o) {
  const { s } = k, { h, hy, w, zc } = k.head, rnd = makeRng(4), L = (o.length ?? 0.6) * h;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU, r = i ? w * 0.16 : 0, b = [(o.x ?? 0) * h + Math.cos(a) * r, hy + h * (o.y ?? 1.4), zc + Math.sin(a) * r], len = L * rnd.range(0.7, 1.15);
    s.tube({ seg: 4, mat: 'fur', color: SOOT, w: 'head', cap: ['none', 'round'], noise: 0.2,
      rings: [{ p: b, r: h * 0.05 }, { p: [b[0] + Math.cos(a) * r * 1.6 + 0.12 * L, b[1] + len * 0.55, b[2] + Math.sin(a) * r * 1.6 - 0.1 * L], r: h * 0.085 }, { p: [b[0] + Math.cos(a) * r * 2 + 0.36 * L, b[1] + len, b[2] + Math.sin(a) * r * 2 - 0.35 * L], r: h * 0.015, c: 0x8a7f78 }] });
  }
}

/** Bell-shaped enamel lamp shade pulled down to the chin; two cold lights look out through the piece broken from its rim. */
function lampshade(k, o) {
  const { s } = k, { h, hy, w, d, zc } = k.head, col = o.color ?? ENAMEL, lean = o.tilt ?? 0.1, R = Math.max(w, d);
  const at = (y) => [y * lean * h, hy + y * h, zc];
  const flute = (th, t) => 0.05 * Math.cos(th * 9) * (1 - t) + (Math.cos(th - 0.2) > 0.82 && t > 0.4 && t < 0.85 ? -0.07 : 0);
  // broken rim: the opening narrows upwards like a chipped tooth
  const rows = [[0.02, 1.52, 0.62, shade(RUST, 0.9)], [0.07, 1.46, 0.6, shade(RUST, 1.1)], [0.16, 1.34, 0.72, col], [0.4, 1.24, 0.66, col], [0.56, 1.22, 0.3, shade(col, 1.08)], [0.6, 1.21, 0.02, shade(col, 1.08)], [0.86, 1.08, 0.02, shade(col, 1.16)], [1.02, 0.74, 0.02, shade(col, 1.1)], [1.08, 0.42, 0.02, shade(RUST, 0.9)]];
  s.tube({ seg: 22, mat: 'metal', color: col, w: 'head', inner: 0x100d0c, thick: 0.014, noise: 0.12, ripple: flute, cap: ['none', 'none'],
    rings: rows.map(([y, r, open, c]) => ({ p: at(y), rx: R * r, rz: R * r, c, a: [FRONT + open, FRONT + TAU - open] })) });
  s.tube({ seg: 9, mat: 'metal', color: RUST, w: 'head', cap: ['none', 'round'], rings: [{ p: at(1.05), r: R * 0.44 }, { p: at(1.13), r: R * 0.44, c: shade(RUST, 1.3) }, { p: at(1.16), r: R * 0.26 }, { p: at(1.38), r: R * 0.24 }, { p: at(1.4), r: R * 0.34 }, { p: at(1.46), r: R * 0.34, c: shade(RUST, 1.3) }] });
  pinEyes(k, 0.34, 0.4, zc + d * 1.06, 0.085);
}

/** Iron lamp cage around a soot-black head. o: { color, bars } */
function lampcage(k, o) {
  const { s } = k, { h, hy, w, d, zc } = k.head, col = o.color ?? IRON, R = Math.max(w, d) * 1.32, n = o.bars ?? 8;
  const ring = (y, r, t, c) => s.tube({ seg: 12, mat: 'metal', color: c ?? col, w: 'head', cap: ['none', 'none'], inner: shade(col, 0.4), thick: 0.01, rings: [{ p: [0, hy + (y - t) * h, zc], r }, { p: [0, hy + (y + t) * h, zc], r }] });
  ring(-0.05, R * 1.02, 0.05, RUST); ring(0.86, R * 0.96, 0.035, RUST);
  for (let i = 0; i < n; i++) {
    const a = FRONT + ((i + 0.5) / n) * TAU, cs = Math.cos(a), sn = Math.sin(a), bent = i === 1 ? 1.22 : 1;
    s.tube({ seg: 4, mat: 'metal', color: shade(col, 0.85 + 0.3 * (i % 2)), w: 'head', cap: ['none', 'none'], rings: [{ p: [cs * R, hy - h * 0.06, zc + sn * R], r: h * 0.028 }, { p: [cs * R * 1.1 * bent, hy + h * 0.4, zc + sn * R * 1.1 * bent], r: h * 0.028 }, { p: [cs * R * 0.95, hy + h * 0.86, zc + sn * R * 0.95], r: h * 0.028 }] });
  }
  s.tube({ seg: 12, mat: 'metal', color: col, w: 'head', cap: ['none', 'round'], noise: 0.12, inner: shade(col, 0.3),
    rings: [{ p: [0, hy + h * 0.86, zc], r: R * 1.16, c: shade(RUST, 1.1) }, { p: [0, hy + h * 0.94, zc], r: R * 1.04 }, { p: [0, hy + h * 1.12, zc], r: R * 0.5, c: shade(col, 1.2) }, { p: [0, hy + h * 1.16, zc], r: R * 0.18 }] });
  const hook = [];
  for (let i = 0; i <= 8; i++) { const a = -0.6 + (i / 8) * (TAU - 0.9); hook.push({ p: [Math.sin(a) * h * 0.1, hy + h * 1.28 - Math.cos(a) * h * 0.1, zc], r: h * 0.026 }); }
  s.tube({ seg: 4, mat: 'metal', color: RUST, axes: 'z', w: 'head', rings: hook });
  pinEyes(k, 0.44, 0.42, zc + d * 1.0, 0.08);
}

/** Tall hood of charred sackcloth with a mask leaded together from cracked lantern panes. o: { cloth, glass } */
function panemask(k, o) {
  const { s } = k, { h, hy, w, d, zc } = k.head, cloth = o.cloth ?? SACK, glass = o.glass ?? 0x9fd4d8;
  const rows = [[-0.2, 1.5, 1.4, 0, 62, { chest: 0.5, neck: 0.5 }], [0.1, 1.34, 1.36, 0, 58, 'head'], [0.5, 1.36, 1.42, -0.02, 56, 'head'], [0.86, 1.16, 1.26, -0.12, 46, 'head'], [1.12, 0.78, 0.92, -0.34, 26, 'head'], [1.42, 0.4, 0.5, -0.72, 4, 'head'], [1.6, 0.1, 0.14, -1.15, 1, 'head']];
  s.tube({ seg: 12, mat: 'wool', color: cloth, inner: 0x14100e, thick: 0.014, noise: 0.16, grad: [0.9, 1.1], lift: (th, t) => (t < 0.05 ? Math.sin(th * 9) * 0.05 * h : 0),
    rings: rows.map(([y, rx, rz, cz, phi, wt]) => ({ p: [0, hy + y * h, zc + cz * d], rx: rx * w, rz: rz * d, w: wt, c: shade(cloth, y < 0 ? 0.45 : 1), a: [FRONT + phi * Math.PI / 180, FRONT + TAU - phi * Math.PI / 180] })) });
  // panes: a bent shield of 3 x 3 facets, one missing (the light leaks out)
  const px = [-0.82, -0.3, 0.3, 0.82], py = [-0.08, 0.3, 0.62, 0.96], at = (i, j) => { const x = px[i] * (j === 0 ? 0.7 : j === 3 ? 0.78 : 1) * w; return [x, hy + py[j] * h, zc + d * (1.34 - 0.55 * (x / w) * (x / w) - (j === 3 ? 0.16 : j === 0 ? 0.1 : 0))]; };
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), e = at(i + 1, j + 1), hole = i === 2 && j === 2;
    if (hole) continue;
    const eye = j === 1 && i !== 1, mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], lo = mid(a, b), hi = mid(c, e);
    s.tube({ seg: 4, sq: 8, mat: [0.12, 0.1, eye ? 0.9 : 0.24], color: shade(glass, eye ? 1.2 : 0.5 + 0.14 * ((i * 2 + j) % 3)), w: 'head', noise: 0.18, cap: ['flat', 'flat'], axes: 'x',
      rings: [{ p: lo, rx: Math.abs(b[0] - a[0]) * 0.48, rz: 0.006 }, { p: hi, rx: Math.abs(e[0] - c[0]) * 0.48, rz: 0.006 }] });
  }
  const lead = (a, b, r = 0.024) => s.rod(a, b, h * r, h * r, { color: 0x24211f, mat: 'metal', w: 'head', seg: 4 });
  for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) lead(at(i, j), at(i + 1, j));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) lead(at(i, j), at(i, j + 1));
  lead(at(0, 2), at(1, 1), 0.012); lead(at(2, 1), at(1, 0), 0.012);
  pinEyes(k, 0.47, 0.5, zc + d * 1.2, 0.06);
}

/** Helmet made of a dented bucket with a ring of dead candle stubs. o: { count, color } */
function candlecrown(k, o) {
  const { s } = k, { h, hy, w, d, zc } = k.head, col = o.color ?? IRON, R = Math.max(w, d), rnd = makeRng(8), n = o.count ?? 9;
  const at = (y) => [0, hy + y * h, zc];
  s.tube({ seg: 14, mat: 'metal', color: col, w: 'head', noise: 0.14, cap: ['none', 'none'], inner: 0x0c0a0a, thick: 0.014, ripple: (th) => 0.03 * Math.sin(th * 3 + 1),
    rings: [{ p: at(0.5), r: R * 1.24, c: RUST }, { p: at(0.58), r: R * 1.22 }, { p: at(0.95), r: R * 1.14, c: shade(col, 1.2) }] });
  // cheek plates and the dark slot between them
  for (const sd of [1, -1]) s.tube({ seg: 4, mat: 'metal', color: shade(col, 0.95), w: 'head', noise: 0.14, inner: 0x0c0a0a, thick: 0.014, rings: [-0.12, 0.2, 0.5].map((y, i) => ({ p: at(y), r: R * (1.1 + 0.07 * i), a: sd > 0 ? [FRONT - 2.2, FRONT - 0.2 - 0.06 * i] : [FRONT + 0.2 + 0.06 * i, FRONT + 2.2], c: i ? undefined : RUST })) });
  // brim plate carrying the candles
  s.tube({ seg: 16, mat: 'metal', color: RUST, w: 'head', cap: ['flat', 'flat'], noise: 0.12, rings: [{ p: at(0.93), r: R * 1.5 }, { p: at(0.99), r: R * 1.56, c: shade(RUST, 1.3) }] });
  s.tube({ seg: 9, mat: 'cloth', color: WAX, w: 'head', cap: ['none', 'round'], noise: 0.1, ripple: (th) => 0.1 * Math.sin(th * 5), rings: [{ p: at(0.98), r: R * 1.0, c: shade(WAX, 0.7) }, { p: at(1.06), r: R * 0.8 }, { p: at(1.12), r: R * 0.45 }] });
  for (let i = 0; i < n; i++) {
    const a = FRONT + (i / n) * TAU, x = Math.cos(a) * R * 1.22, z = zc + Math.sin(a) * R * 1.22, L = h * (0.24 + 0.34 * rnd() + (i === 0 ? 0.25 : 0)), y = hy + h * 0.98, r = h * (0.085 + 0.03 * rnd());
    s.tube({ seg: 6, mat: 'cloth', color: WAX, w: 'head', cap: ['none', 'round'], noise: 0.1, ripple: (th, t) => 0.12 * Math.sin(th * 3 + i) * (1 - t),
      rings: [{ p: [x, y, z], r: r * 1.5, c: shade(WAX, 0.6) }, { p: [x, y + L * 0.2, z], r: r * 1.1 }, { p: [x * 1.02, y + L, z], r, c: shade(WAX, 1.08) }] });
    s.rod([x * 1.02, y + L, z], [x * 1.06, y + L + h * 0.1, z], h * 0.016, h * 0.012, { color: 0x15110f, mat: 'cloth', w: 'head', seg: 3 });
    s.rod([x * 1.24, y, z * 1.1], [x * 1.26, y - h * (0.08 + 0.14 * rnd()), z * 1.1], h * 0.035, h * 0.012, { color: shade(WAX, 0.85), mat: 'cloth', w: 'head', seg: 4 });
  }
  pinEyes(k, 0.4, 0.46, zc + d * 1.02, 0.085);
}

/** Kilt of charred sacking with a rope belt. o: { color, length } */
function sackkilt(k, o) {
  const { s, D } = k, col = o.color ?? SACK, y0 = lerp(D.legLen, D.spineY, 0.45), len = (o.length ?? 0.5) * (D.legLen - D.ankleY), t = k.torsoAt(y0), u = D.u;
  const half = { hips: 0.6, thighL: 0.2, thighR: 0.2 };
  s.tube({ seg: 16, mat: 'cloth', color: col, cap: ['none', 'none'], inner: shade(col, 0.35), thick: 0.012, noise: 0.16, ripple: (th, r) => Math.sin(th * 7) * 0.06 * r, lift: (th, r) => (r > 0.9 ? Math.sin(th * 5 + 1) * Math.sin(th * 11) * 0.05 * u : 0),
    rings: [{ p: [0, y0, t.cz], rx: t.rx + 0.03 * u, rz: t.rz + 0.03 * u, w: t.w }, { p: [0, y0 - len * 0.5, t.cz * 0.5], rx: D.pelvisX + 0.05 * u, rz: D.pelvisZ + 0.055 * u, w: 'hips' },
      { p: [0, y0 - len, 0], rx: D.pelvisX + 0.085 * u, rz: D.pelvisZ + 0.1 * u, w: half, c: 0x211a17 }] });
  const rope = [];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * TAU; rope.push({ p: [Math.cos(a) * (t.rx + 0.042 * u), y0 - 0.004 * Math.sin(a * 3), t.cz + Math.sin(a) * (t.rz + 0.042 * u)], r: 0.017 * u, c: shade(0xa08a60, i % 2 ? 0.8 : 1.1) }); }
  s.tube({ seg: 5, axes: 'y', mat: 'cloth', color: 0xa08a60, rings: rope, cap: ['none', 'none'], w: t.w });
}

/** Tin snuffer cones and lamp chain slung over the chest. o: { count } */
function snufferchain(k, o) {
  const { s, D } = k, n = o.count ?? 5, u = D.u;
  for (let i = 0; i < n * 2; i++) {
    const t = i / (n * 2 - 1), a = onTorso(k, lerp(D.shoulderY - 0.02 * u, D.spineY + 0.03 * u, 0.25 + 0.65 * Math.sin(t * Math.PI)), FRONT + lerp(-1.0, 1.0, t), 0.034 * u);
    s.ball(a.p, [0.014 * u, 0.02 * u, 0.012 * u], { color: IRON, mat: 'metal', w: a.w, seg: 5, rows: 3 });
    if (i % 2) s.tube({ seg: 6, mat: 'metal', color: i % 4 === 1 ? RUST : 0x9a8d78, w: a.w, cap: ['flat', 'round'], rings: [{ p: [a.p[0], a.p[1] - 0.085 * u, a.p[2] + 0.008 * u], r: 0.03 * u }, { p: [a.p[0], a.p[1] - 0.02 * u, a.p[2]], r: 0.006 * u }] });
  }
}

const PIECES = { claycrust, soottufts, sootplume, lampshade, lampcage, panemask, candlecrown, sackkilt, snufferchain };

// ---------------------------------------------------------------------------------------------------------------------
// Tools (weapon space: grip at the origin, length +Y, edge/front +Z)
// ---------------------------------------------------------------------------------------------------------------------

/** Bell-shaped tin cone with a barbed hook, the head of every snuffer tool. */
function snufferHead(s, y, k = 1, color = 0x9a8d78) {
  s.rod([0, y - 0.03 * k, 0], [0, y + 0.03 * k, 0], 0.02 * k, 0.018 * k, { color: RUST, mat: 'metal', seg: 6 });
  s.tube({ seg: 8, axes: 'xy', mat: 'metal', color, cap: ['round', 'none'], inner: 0x14100e, noise: 0.1,
    rings: [{ p: [0, y, 0.01 * k], r: 0.012 * k }, { p: [0, y - 0.004 * k, 0.05 * k], r: 0.03 * k }, { p: [0, y - 0.012 * k, 0.1 * k], r: 0.052 * k, c: shade(color, 1.2) }, { p: [0, y - 0.014 * k, 0.12 * k], r: 0.062 * k, c: RUST }] });
  s.tube({ seg: 4, mat: 'metal', color: IRON, cap: ['none', 'round'], axes: 'x', noise: 0.08,
    rings: [{ p: [0, y, -0.005 * k], r: 0.013 * k }, { p: [0, y + 0.1 * k, -0.03 * k], r: 0.014 * k }, { p: [0, y + 0.17 * k, 0.02 * k], r: 0.012 * k }, { p: [0, y + 0.15 * k, 0.09 * k], r: 0.009 * k, c: 0xb4b0a8 }, { p: [0, y + 0.08 * k, 0.11 * k], r: 0.002, c: 0xd8d4cc }] });
}

const GEAR = {
  /** Snuffer hook: short handle, tin cone, barbed hook (Fahlwicht). */
  snuffhook: {
    tilt: 0.5, hold: 'sword', slot: 'handR', stow: null, tip: () => [0, 0.5, 0.06],
    emit(s) {
      s.tube({ seg: 5, mat: 'wood', color: 0x5c4430, noise: 0.12, rings: [{ p: [0, -0.12, 0], r: 0.018 }, { p: [0, 0.12, 0.006], r: 0.015 }, { p: [0, 0.36, 0], r: 0.016 }] });
      s.rod([0, -0.05, 0], [0, 0.06, 0], 0.022, 0.022, { color: SACK, mat: 'cloth', seg: 5, noise: 0.15 });
      snufferHead(s, 0.36, 1);
    },
  },
  /** Long snuffer pole with a spike (Speerwicht). */
  snuffpole: {
    hold: SPEAR_HOLD, slot: 'handR', stow: null, tip: (o) => [0, (o.length ?? 1.4) * 0.56 + 0.18, 0.05],
    emit(s, o) {
      const L = o.length ?? 1.4, top = L * 0.56;
      s.rod([0, top - L, 0], [0, top, 0], 0.015, 0.014, { color: 0x6a5038, mat: 'wood', seg: 5, noise: 0.12 });
      for (const y of [-0.18, 0.2]) s.rod([0, y, 0], [0, y + 0.03, 0], 0.019, 0.019, { color: RUST, mat: 'metal', seg: 6 });
      snufferHead(s, top, 0.95);
    },
  },
  /** Bundle of snuffer poles on the back, tied with lamp chain. */
  polepack: {
    hold: null, slot: 'back', stow: null,
    emit(s) {
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.055, lean = (i - 1.5) * 0.13, L = 0.98 + 0.12 * (i % 2), b = [x - lean * 0.4, -0.4, 0.05 + 0.02 * (i % 2)], e = [x + lean, -0.4 + L, 0.07];
        s.rod(b, e, 0.013, 0.012, { color: shade(0x6a5038, 0.8 + 0.15 * i), mat: 'wood', seg: 4 });
        s.tube({ seg: 6, mat: 'metal', color: i % 2 ? RUST : 0x9a8d78, cap: ['flat', 'round'], rings: [{ p: [e[0], e[1] - 0.05, e[2]], r: 0.042 }, { p: [e[0] + lean * 0.1, e[1] + 0.03, e[2]], r: 0.012 }] });
        shard(s, [e[0], e[1] + 0.02, e[2]], [e[0] + lean * 0.12, e[1] + 0.14, e[2]], 0.012, { color: 0xb4b0a8, mat: 'steel' });
      }
      for (const y of [-0.12, 0.1]) s.rod([-0.13, y, 0.06], [0.13, y, 0.06], 0.026, 0.026, { color: 0x3a2c20, mat: 'leather', seg: 5, axes: 'zy' });
    },
  },
  /** Bent lamp bracket with a smashed lantern in which a cold flame burns, wick shears lashed on top (shaman). Socket 'focus'. */
  bracketstaff: {
    hold: POLE_HOLD, slot: 'handR', stow: null,
    tip: (o) => [0, (o.length ?? 1.3) * 0.62 + 0.1, 0],
    sockets: (o) => ({ focus: { pos: [0, (o.length ?? 1.3) * 0.62 - 0.12, 0.17] } }),
    emit(s, o) {
      const L = o.length ?? 1.3, top = L * 0.62, glow = FAHL.eye, c = [0, top - 0.12, 0.17];
      s.tube({ seg: 6, mat: 'metal', color: IRON, noise: 0.12, rings: [{ p: [0, top - L, 0], r: 0.016 }, { p: [0, top - L + 0.05, 0], r: 0.024, c: RUST }, { p: [0, top - L + 0.08, 0], r: 0.016 }, { p: [0, 0.1, 0.004], r: 0.016 }, { p: [0, top, 0], r: 0.015 }] });
      s.tube({ seg: 5, mat: 'metal', color: RUST, axes: 'x', rings: [{ p: [0, top - 0.02, 0], r: 0.015 }, { p: [0, top + 0.05, 0.04], r: 0.014 }, { p: [0, top + 0.07, 0.11], r: 0.013 }, { p: [0, top + 0.02, 0.17], r: 0.012 }] });
      s.tube({ seg: 8, mat: 'metal', color: IRON, cap: ['none', 'round'], rings: [{ p: [0, top - 0.045, 0.17], r: 0.07, c: RUST }, { p: [0, top - 0.015, 0.17], r: 0.045 }, { p: [0, top + 0.015, 0.17], r: 0.014 }] });
      s.tube({ seg: 8, mat: 'metal', color: IRON, cap: ['round', 'flat'], rings: [{ p: [0, top - 0.215, 0.17], r: 0.045 }, { p: [0, top - 0.19, 0.17], r: 0.06, c: RUST }] });
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; s.rod([Math.cos(a) * 0.056, top - 0.2, 0.17 + Math.sin(a) * 0.056], [Math.cos(a) * 0.062, top - 0.04, 0.17 + Math.sin(a) * 0.062], 0.006, 0.006, { color: IRON, mat: 'metal', seg: 4 }); }
      s.tube({ seg: 6, mat: [0.3, 0, 1.4], color: glow, noise: 0, cap: ['round', 'round'], rings: [{ p: [0, c[1] - 0.055, 0.17], r: 0.02, c: 0xffffff }, { p: [0, c[1] - 0.015, 0.17], r: 0.034 }, { p: [0.004, c[1] + 0.035, 0.17], r: 0.014, c: shade(glow, 0.7) }] });
      for (const sd of [1, -1]) {   // wick shears
        s.tube({ seg: 4, mat: 'steel', color: 0xa8a49c, axes: 'zx', cap: ['flat', 'flat'], rings: [{ p: [sd * 0.01, top + 0.02, -0.01], rx: 0.016, rz: 0.005 }, { p: [sd * 0.05, top + 0.14, -0.02], rx: 0.02, rz: 0.005 }, { p: [sd * 0.035, top + 0.27, -0.02], rx: 0.003, rz: 0.003, c: 0xffffff }] });
      }
      s.ball([0, top + 0.035, -0.012], 0.018, { color: RUST, mat: 'metal', seg: 6, rows: 4 });
      for (const y of [top - 0.03, top - 0.08]) s.rod([0, y, 0], [0, y + 0.03, 0], 0.022, 0.022, { color: SACK, mat: 'cloth', seg: 5, noise: 0.15 });
    },
  },
  /** Torn-out street lamp swung as a maul: fluted post, cross bar, smashed lantern head with glass teeth (Häuptling). */
  lamppost: {
    tilt: 0.4, hold: 'club', slot: 'handR', stow: null, tip: (o) => [0, 0.92 * (o.length ?? 1.25), 0],
    emit(s, o) {
      const k = o.length ?? 1.25, top = 0.62 * k;
      s.tube({ seg: 8, mat: 'metal', color: IRON, noise: 0.1, ripple: (th) => 0.12 * Math.sin(th * 4), grad: [0.85, 1.15],
        rings: [{ p: [0, -0.34, 0], r: 0.03 }, { p: [0, -0.1, 0], r: 0.027 }, { p: [0, 0.2 * k, 0.004], r: 0.029 }, { p: [0, top, 0], r: 0.036 }] });
      for (const y of [-0.3, 0.16 * k, 0.4 * k]) s.rod([0, y, 0], [0, y + 0.045, 0], 0.043, 0.043, { color: RUST, mat: 'metal', seg: 8 });
      s.rod([0, -0.08, 0], [0, 0.1, 0], 0.038, 0.038, { color: SACK, mat: 'cloth', seg: 6, noise: 0.16 });
      // lump of paving still clinging to the foot
      s.ball([0, -0.42, 0], [0.09, 0.08, 0.085], { color: 0x7d766c, mat: 'stone', seg: 6, rows: 4, noise: 0.3 });
      s.rod([-0.17, top - 0.04, 0], [0.17, top - 0.02, 0], 0.017, 0.017, { color: IRON, mat: 'metal', seg: 5, axes: 'zy' });
      for (const sd of [1, -1]) s.ball([sd * 0.18, top - 0.03, 0], 0.03, { color: RUST, mat: 'metal', seg: 6, rows: 4 });
      const yB = top + 0.03, yT = yB + 0.25 * k;
      s.tube({ seg: 6, mat: 'metal', color: RUST, cap: ['round', 'flat'], rings: [{ p: [0, top, 0], r: 0.05 }, { p: [0, yB, 0], r: 0.1, c: shade(RUST, 1.2) }] });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU, cs = Math.cos(a), sn = Math.sin(a), bend = i === 2 ? 0.05 : 0;
        s.rod([cs * 0.095, yB, sn * 0.095], [cs * (0.14 + bend), yT, sn * (0.14 + bend)], 0.012, 0.012, { color: IRON, mat: 'metal', seg: 4 });
        const b = a + TAU / 12, L = (0.08 + 0.05 * (i % 3)) * k;
        shard(s, [Math.cos(b) * 0.095, i % 2 ? yB : yT, Math.sin(b) * 0.095], [Math.cos(b) * 0.115, i % 2 ? yB + L : yT - L, Math.sin(b) * 0.115], 0.034, { color: 0xbfe6ea, mat: [0.1, 0.1, 0.45], noise: 0.05 });
      }
      s.tube({ seg: 6, mat: 'metal', color: IRON, cap: ['none', 'round'], noise: 0.12, rings: [{ p: [0, yT, 0], r: 0.18, c: RUST }, { p: [0.01, yT + 0.03, 0], r: 0.165 }, { p: [0.02, yT + 0.12 * k, 0], r: 0.06, c: shade(IRON, 1.2) }, { p: [0.02, yT + 0.19 * k, 0], r: 0.02 }] });
      s.ball([0, yB + 0.05, 0], [0.035, 0.05, 0.035], { color: FAHL.eye, mat: [0.4, 0, 0.7], seg: 6, rows: 4, noise: 0 });
    },
  },
};

// ---------------------------------------------------------------------------------------------------------------------
// Gait: a hopping scuttle. Both feet push off shortly after one another, the body bounces and the head bobs.
// ---------------------------------------------------------------------------------------------------------------------
const { clip, locomotion, setJ, addJ, setStep } = authoring;
const { JOINT, HIP, STEP_L, STEP_R } = CHANNELS;
const LAG = 0.16;
const frac = (v) => v - Math.floor(v);

function hopPose(ch, A) {
  const w = smoothstep(0.02, 0.2, A.move);
  locomotion(ch, A);
  const t = A.time, fidget = Math.sin(t * 2.3 + A.seed) * (1 - w);
  addJ(ch, JOINT.head, 0, 7 * Math.sin(t * 0.9 + A.seed) * (1 - w), 5 * fidget);
  if (w <= 0.001) { ch[STEP_L] += 0.05; ch[STEP_R] += 0.05; ch[STEP_L + 4] += 0.3; ch[STEP_R + 4] += 0.3; ch[HIP + 1] -= 0.05; return; }
  const p = A.phase, S = A.stance, stride = A.stride;
  for (let side = 0; side < 2; side++) {
    const ph = frac(p + side * LAG), swing = clamp01((ph - S) / (1 - S)), u = swing * swing * (3 - 2 * swing);
    const z = ph < S ? lerp(stride, -stride, ph / S) : lerp(-stride, stride, u);
    const y = ph < S ? 0 : (0.12 + 0.16 * A.run) * Math.sin(Math.PI * swing), pitch = ph < S ? 26 * smoothstep(0.75, 1, ph / S) : lerp(26, -14, u);
    setStep(ch, side === 0 ? STEP_L : STEP_R, 0.06 + (side === 0 ? 1 : -1) * z * A.strafeX, y, z * A.strafeZ, pitch * A.strafeZ, 20);
  }
  const air = Math.sin(TAU * (p - (S - LAG * 0.5) + 0.02)), hop = Math.max(0, air), squat = Math.max(0, -air);
  ch[HIP + 1] = -0.09 * w + (0.1 + 0.14 * A.run) * hop * w - 0.05 * squat * w;
  ch[HIP] = 0;
  setJ(ch, JOINT.hips, 6 + 8 * A.run - 8 * hop, 0, 5 * Math.sin(TAU * p));
  setJ(ch, JOINT.spine, 6 + 6 * A.run + 8 * squat, 0, 0);
  setJ(ch, JOINT.chest, 4 + 6 * squat, 0, -5 * Math.sin(TAU * p));
  setJ(ch, JOINT.head, -10 - 8 * A.run + 12 * hop, 0, 7 * Math.sin(TAU * p));
  setJ(ch, JOINT.armL, -10 + 34 * hop, 0, 26 + 26 * hop); setJ(ch, JOINT.foreL, -58, 0, 0);
  setJ(ch, JOINT.armR, -10 + 34 * hop, 0, 26 + 26 * hop); setJ(ch, JOINT.foreR, -58, 0, 0);
}
const hop = (loco) => clip(1, (ch, t, A) => hopPose(ch, A), { loop: true, loco, hold: [0.6, 0.6] });
const HOP = { idle: hop(0), walk: hop(0.42), run: hop(1) };

/** Upright, chest out, arms away from the barrel body. */
const STRUT = { hip: [0, -0.02, 0], spine: [4, 0, 0], chest: [2, 0, 0], head: [-4, 0, 0], shL: [0, 0, 6], shR: [0, 0, 6], armL: [-6, 0, 16], armR: [-6, 0, 16], foreL: [-18, 0, 0], foreR: [-18, 0, 0] };

// ---------------------------------------------------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------------------------------------------------
const FACELESS = { eyes: 'none', browSize: 0, nose: 0, mouth: false, ears: 'none' };
const BODY = { legRatio: 0.31, shoulderWidth: 0.46, bulk: 1.34, belly: 1.0, neck: 0.15, armScale: 1.28, handScale: 1.3, footScale: 1.25, detail: 0, fill: 0.1,
  sleeves: 'none', feet: 'boots', legwear: 'none', hands: 'skin', mats: { torso: 'stone', sleeve: 'stone', legs: 'stone' }, face: FACELESS, hair: 'bald', posture: STRUT, dodge: 'step' };
const COLORS = { skin: 0x4a403c, torso: 0x4a403c, legs: 0x4a403c, pelvis: 0x4a403c, boots: 0x4c4038, glow: FAHL.eye };

const SPECS = {
  wicht: {
    spec: { ...BODY, height: 1.02, headScale: 1.35, colors: COLORS, weapons: [{ id: 'snuffhook', slot: 'handR', scale: 1.15 }],
      outfit: [['claycrust', { color: 0xb3a48f, seed: 5 }], ['sackkilt', { length: 0.55 }], ['lampshade', { color: ENAMEL }], ['sootplume', { x: 0.14, y: 1.42 }]] },
    clips: HOP, aliases: { claw: 'attack2', stab: 'attack1', screech: 'taunt' },
  },
  wicht_speer: {
    spec: { ...BODY, height: 1.2, legRatio: 0.36, shoulderWidth: 0.4, bulk: 1.06, belly: 0.7, headScale: 1.2, armScale: 1.24, colors: COLORS, holds: { R: SPEAR_HOLD },
      weapons: [{ id: 'snuffpole', slot: 'handR', opts: { length: 1.4 } }, { id: 'polepack', slot: 'back', name: 'polepack', stow: false }],
      outfit: [['claycrust', { color: 0xa88f78, seed: 8 }], ['sackkilt', { length: 0.42, color: 0x6a5a62 }], ['lampcage', {}], ['strap', { side: 'R', color: 0x3a2c20 }], ['soottufts', { base: 1.35, y: 0.95, length: 0.55, count: 3 }]] },
    clips: { ...HOP, attack1: HUMANOID.throw, attack2: EXTRA.thrust }, aliases: { stab: 'attack2' },
  },
  wicht_schamane: {
    spec: { ...BODY, height: 1.16, headScale: 1.36, colors: COLORS, weapons: [{ id: 'bracketstaff', slot: 'handR', opts: { length: 1.35 } }],
      outfit: [['claycrust', { color: 0x9b9a94, seed: 2 }], ['sackkilt', { length: 0.88, color: 0x5f5560 }], ['snufferchain', {}], ['panemask', { cloth: 0x7a5a4a }]] },
    clips: { ...HOP, attack1: HUMANOID.cast, attack2: HUMANOID.attack1, special1: EXTRA.summon }, aliases: { summon: 'special1', curse: 'attack1' },
  },
  // Häuptling Knochenknacker
  haeuptling: {
    spec: { ...BODY, height: 1.84, legRatio: 0.32, shoulderWidth: 0.84, bulk: 1.72, headScale: 1.2, armScale: 1.24, handScale: 1.45, colors: { ...COLORS, metal: IRON, trim: RUST },
      weapons: [{ id: 'lamppost', slot: 'handR', opts: { length: 1.45 } }],
      outfit: [['claycrust', { color: 0xb09c84, seed: 31, count: 38, strength: 0.85 }], ['sackkilt', { length: 0.6, color: 0x7a5a42 }], ['snufferchain', { count: 7 }],
        ['pauldrons', { side: 'L', style: 'layered', size: 1.15, color: ENAMEL, trim: RUST }], ['candlecrown', {}], ['soottufts', { base: 1.25, y: 0.5, length: 0.5, count: 4 }]] },
    clips: { attack1: HUMANOID.heavy, attack2: EXTRA.sweep, attack3: EXTRA.slam, special1: EXTRA.leap, special2: EXTRA.summon, special3: EXTRA.charge, roar: EXTRA.roar },
    aliases: { taunt: 'roar', heavy: 'attack2', slam: 'attack3', sweep: 'attack2', leap: 'special1', summon: 'special2', charge: 'special3' },
  },
};

/** Register the three Fahlwichte and their chieftain. */
export function registerWichte() {
  for (const name in PIECES) registerOutfit(name, PIECES[name]);
  for (const id in GEAR) registerWeapon(id, GEAR[id]);
  for (const id in SPECS) registerCreatureHumanoid(id, SPECS[id]);
}
