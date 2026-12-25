// Outfit pieces and weapons that only the creatures use. Everything is emitted into the character's single skinned
// mesh (rig.js Sculpt). registerParts() adds them to the shared registries; it is called from registerCreatures().
import * as THREE from '../../three.js';
import { registerOutfit, shade, mixColor, chainWeights, onTorso, onHead } from '../rig.js';
import { registerWeapon } from '../weapons.js';
import { TAU, clamp01, lerp, makeRng } from '../../core/util.js';
import { FAHL, POLE_HOLD } from './kit.js';

const FRONT = Math.PI / 2;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

const FACETS = {
  dodeca: () => new THREE.DodecahedronGeometry(1, 0), icosa: () => new THREE.IcosahedronGeometry(1, 0),
  octa: () => new THREE.OctahedronGeometry(1, 0), tetra: () => new THREE.TetrahedronGeometry(1, 0),
};

/** Flat-shaded polyhedron (rock chunk, crystal, shard). size: number | [x,y,z]; rot: euler [x,y,z]. */
export function facet(s, type, p, size, rot = [0, 0, 0], o = {}) {
  const sz = typeof size === 'number' ? [size, size, size] : size;
  _m.compose(_p.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], 'YXZ')), _s.set(sz[0], sz[1], sz[2]));
  return s.geo(FACETS[type](), { noise: 0.1, ...o, m: _m.clone() });
}

/** Pointed crystal / spike from base to tip (flat shaded, 4 sides). */
export function shard(s, base, tip, r, o = {}) {
  const d = [Math.abs(tip[0] - base[0]), Math.abs(tip[1] - base[1]), Math.abs(tip[2] - base[2])];
  const axes = o.axes ?? (d[1] >= d[0] && d[1] >= d[2] ? 'xz' : d[2] >= d[0] ? 'xy' : 'zy');
  const mid = [lerp(base[0], tip[0], 0.3), lerp(base[1], tip[1], 0.3), lerp(base[2], tip[2], 0.3)];
  return s.tube({ seg: 4, cap: ['flat', 'flat'], noise: 0.08, ...o, axes,
    rings: [{ p: base, r: r * 0.55, tw: o.tw ?? 0.6 }, { p: mid, r, tw: o.tw ?? 0.6 }, { p: tip, r: 0.002, tw: o.tw ?? 0.6 }] });
}

/**
 * Flat ribbon / strand on its own spring chain. start → start + dir·len; width axis `side` (unit vector).
 * o: { bones=2, width, thick, color, tip (colour), mat, taper, chain{}, wave, rigid (bone name: no chain) }
 * @returns {string[]} chain bone names
 */
export function ribbon(k, prefix, parent, start, dir, len, side, o = {}) {
  const { s } = k;
  const nb = o.bones ?? 2, rows = o.rows ?? 4;
  const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const d = [dir[0] / l, dir[1] / l, dir[2] / l];
  const at = (t, bend = 0) => [start[0] + d[0] * len * t + (o.curve?.[0] ?? 0) * bend, start[1] + d[1] * len * t + (o.curve?.[1] ?? 0) * bend,
    start[2] + d[2] * len * t + (o.curve?.[2] ?? 0) * bend];
  let names = null, piv = null;
  if (!o.rigid) {
    const pts = [];
    for (let i = 0; i < nb; i++) pts.push(at(i / nb, Math.pow(i / nb, 2)));
    names = k.chain(prefix, parent, pts, { stiff: 50, damp: 6, drag: 0.1, sway: 0.03, minX: -0.6, maxX: 1.4, maxZ: 0.7, ...(o.chain ?? {}) });
    piv = pts.map((_, i) => (i / nb) * len);
  }
  const normal = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]];
  const col = o.color ?? 0x333333, tip = o.tip ?? shade(col, 0.6);
  const rings = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, w = (o.width ?? 0.05) * (o.shape ? o.shape(t) : 1 - (o.taper ?? 0.7) * t * t);
    rings.push({ p: at(t, t * t), rx: Math.max(0.002, w), rz: o.thick ?? 0.006, c: mixColor(col, tip, t),
      w: o.rigid ?? chainWeights(t * len, piv, names, parent), m: o.tipMat && t > 0.75 ? o.tipMat : undefined });
  }
  s.tube({ seg: o.seg ?? 4, sq: o.sq ?? 2, mat: o.mat ?? 'cloth', color: col, rings, axes: [side, normal], cap: ['flat', 'flat'], noise: o.noise ?? 0.08 });
  return names;
}

// ---------------------------------------------------------------------------------------------------------------------
// Outfit pieces
// ---------------------------------------------------------------------------------------------------------------------
const PIECES = {};

/** Fissures of faint light across torso, limbs and face. o: { color, count, strength, limbs, face, seed, width } */
PIECES.cracks = (k, o) => {
  const { s, D, J } = k;
  const rnd = makeRng(o.seed ?? 11), col = o.color ?? FAHL.crack, surf = [0.5, 0, o.strength ?? 0.85];
  const r = 0.0065 * D.u * (o.width ?? 1);
  const seg = (a, b, w) => s.rod(a, b, r, r * 0.6, { seg: 3, cap: ['flat', 'flat'], mat: surf, color: col, w, noise: 0 });
  for (let i = 0; i < (o.count ?? 5); i++) {
    let y = lerp(D.spineY + 0.02, D.shoulderY - 0.04 * D.u, rnd()), th = (i % 3 === 2 ? -FRONT : FRONT) + rnd.range(-1.2, 1.2);
    let a = onTorso(k, y, th, 0.003);
    for (let n = 0; n < 3; n++) {
      y -= rnd.range(0.035, 0.075) * D.u; th += rnd.range(-0.3, 0.3);
      if (y < D.legLen + 0.03) break;
      const b = onTorso(k, y, th, 0.003);
      seg(a.p, b.p, b.w);
      a = b;
    }
  }
  if (o.limbs !== false) {
    for (const [S, sd] of [['L', 1], ['R', -1]]) {
      const ax = J['upperArm' + S][0], sy = J['upperArm' + S][1], ey = J['foreArm' + S][1], wy = J['hand' + S][1];
      const hx = J['thigh' + S][0];
      const limb = (cx, y0, y1, rad, bone) => {
        let a = null, ang = rnd.range(0, TAU);
        for (let n = 0; n <= 3; n++) {
          const y = lerp(y0, y1, n / 3);
          ang += rnd.range(-0.5, 0.5);
          const p = [cx + Math.cos(ang) * rad, y, Math.sin(ang) * rad];
          if (a) seg(a, p, bone);
          a = p;
        }
      };
      if (rnd() < 0.8) limb(ax, sy - D.uaLen * 0.25, ey + 0.03, D.uaR * 0.98 + 0.003, 'upperArm' + S);
      limb(ax, ey - D.faLen * 0.2, wy + 0.04, D.foR * 0.98 + 0.003, 'foreArm' + S);
      if (o.legs !== false) limb(hx + sd * 0.0, D.legLen - 0.06, D.kneeY + 0.06, D.thR * 0.95 + 0.003, 'thigh' + S);
    }
  }
  if (o.face !== false && k.head) {
    const sd = rnd.sign();
    let a = onHead(k, 0.44, FRONT + sd * 0.55, 0.002);
    for (const [y, th] of [[0.32, 0.72], [0.2, 0.6], [0.1, 0.78]]) {
      const b = onHead(k, y, FRONT + sd * th, 0.002);
      seg(a, b, 'head');
      a = b;
    }
  }
};

/** Ragged cloth strips hanging from the waist (and optionally one shoulder). o: { color, count, length, shoulder, y } */
PIECES.rags = (k, o) => {
  const { s, D } = k;
  const rnd = makeRng(o.seed ?? 3), col = o.color ?? FAHL.rag, n = o.count ?? 7;
  const y0 = o.y ?? lerp(D.legLen, D.spineY, 0.55);
  const legSpan = D.legLen - D.ankleY;
  for (let i = 0; i < n; i++) {
    const th = FRONT + ((i + rnd.range(-0.25, 0.25)) / n) * TAU;
    const len = (o.length ?? 0.4) * legSpan * rnd.range(0.6, 1.15);
    const top = onTorso(k, y0, th, 0.012), cs = Math.cos(th), sn = Math.sin(th);
    const flare = 1 + 0.25 * (len / legSpan);
    const bot = [cs * (D.pelvisX + 0.02) * flare, y0 - len, sn * (D.pelvisZ + 0.03) * flare];
    const mid = [lerp(top.p[0], bot[0], 0.45), lerp(top.p[1], bot[1], 0.45), lerp(top.p[2], bot[2], 0.45)];
    const side = cs > 0.25 ? 'thighL' : cs < -0.25 ? 'thighR' : null;
    const w1 = side ? { hips: 0.7, [side]: 0.3 } : 'hips', w2 = side ? { hips: 0.45, [side]: 0.55 } : 'hips';
    const width = (TAU / n) * (D.pelvisX + D.pelvisZ) * 0.5 * rnd.range(0.55, 0.8);
    const c = shade(col, rnd.range(0.75, 1.2));
    s.tube({ seg: 4, sq: 3, mat: 'cloth', color: c, cap: ['flat', 'flat'], axes: [[-sn, 0, cs], [cs, 0, sn]], noise: 0.1,
      rings: [{ p: top.p, rx: width, rz: 0.007, w: top.w }, { p: mid, rx: width * 0.9, rz: 0.007, w: w1 },
        { p: bot, rx: width * rnd.range(0.15, 0.5), rz: 0.004, w: w2, c: shade(c, 0.6) }] });
  }
  if (o.shoulder) {
    const sd = o.shoulder === 'L' ? 1 : -1;
    const a = onTorso(k, D.shoulderY - 0.005, FRONT + sd * 0.2, 0.014), b = onTorso(k, D.chestY - 0.02, FRONT - sd * 0.7, 0.014);
    const c = onTorso(k, D.shoulderY - 0.005, -FRONT - sd * 0.2, 0.014), d = onTorso(k, D.chestY - 0.02, -FRONT + sd * 0.7, 0.014);
    for (const [p, q] of [[a, b], [c, d]]) {
      s.tube({ seg: 4, sq: 3, mat: 'cloth', color: shade(col, 1.1), cap: ['flat', 'flat'], axes: 'x', noise: 0.1,
        rings: [{ p: [sd * D.sw * 0.8, D.shoulderY + 0.02, p.p[2] * 0.4], rx: 0.008, rz: 0.05 * D.u, w: 'chest' }, { p: p.p, rx: 0.008, rz: 0.07 * D.u, w: p.w },
          { p: q.p, rx: 0.008, rz: 0.05 * D.u, w: q.w }] });
    }
  }
};

/** Cloth mask over nose and mouth (bandits). */
PIECES.facewrap = (k, o) => {
  const { s } = k;
  const { h, hy, at } = k.head;
  const col = o.color ?? 0x3a2a26;
  s.tube({ seg: 8, mat: 'cloth', color: col, w: 'head', arc: [FRONT - 1.7, FRONT + 1.7], noise: 0.08, grad: [0.85, 1.05],
    rings: [0.02, 0.14, 0.28, 0.4, 0.45].map((y, i) => { const c = at(y); return { p: [0, hy + y * h, c.cz + 0.002], rx: c.rx + 0.007 + (i === 2 ? 0.004 : 0), rz: c.rz + 0.012 + (i === 2 ? 0.012 : 0) }; }) });
};

/** Ice shards growing from shoulders, forearms, back and head, with hanging icicles. o: { color, size, head, back } */
PIECES.icecrust = (k, o) => {
  const { s, D, J } = k;
  const col = o.color ?? FAHL.frost, deep = o.deep ?? FAHL.frostDeep, z = o.size ?? 1, u = D.u * z;
  const rnd = makeRng(o.seed ?? 21), ice = o.mat ?? [0.18, 0.12, 0.3];
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    const sh = J['upperArm' + S], w = { ['shoulder' + S]: 0.6, ['upperArm' + S]: 0.4 };
    for (let i = 0; i < 4; i++) {
      const a = rnd.range(-0.9, 0.9), L = (0.1 + 0.11 * rnd()) * u;
      const b = [sh[0] + sd * D.uaR * 0.3, sh[1] + D.uaR * 0.5, Math.sin(a) * D.uaR];
      shard(s, b, [b[0] + sd * L * (0.5 + 0.4 * rnd()), b[1] + L, b[2] + Math.sin(a) * L * 0.6], 0.036 * u, { color: mixColor(deep, col, rnd()), mat: ice, w });
    }
    const ax = J['upperArm' + S][0], ey = J['foreArm' + S][1];
    for (let i = 0; i < 3; i++) {
      const y = ey - D.faLen * (0.15 + i * 0.25), L = (0.07 + 0.05 * rnd()) * u;
      shard(s, [ax + sd * D.foR * 0.8, y, -0.01], [ax + sd * (D.foR + L), y + L * 0.5, -L * 0.3], 0.024 * u, { color: mixColor(deep, col, rnd()), mat: ice, w: 'foreArm' + S });
      shard(s, [ax, y, -D.foR * 0.7], [ax, y - (0.08 + 0.07 * rnd()) * u, -D.foR * 0.8], 0.012 * u, { color: col, mat: ice, w: 'foreArm' + S });
    }
    facet(s, 'icosa', [sh[0] + sd * D.uaR * 0.2, sh[1] + D.uaR * 0.15, 0], [D.uaR * 1.5, D.uaR * 1.1, D.uaR * 1.6], [0.3, sd, 0.4], { color: deep, mat: ice, w });
  }
  if (o.back !== false) {
    for (let i = 0; i < 5; i++) {
      const y = lerp(D.spineY + 0.04, D.shoulderY, i / 4), t = k.torsoAt(y), L = (0.14 + 0.14 * rnd()) * u, x = rnd.range(-0.5, 0.5) * t.rx;
      shard(s, [x, y, t.cz - t.rz * 0.9], [x * 1.3, y + L * 0.6, t.cz - t.rz - L], 0.04 * u, { color: mixColor(deep, col, rnd()), mat: ice, w: t.w });
    }
  }
  if (o.head !== false && k.head) {
    const { h, hy, w, d, zc } = k.head;
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.45, L = h * (0.3 + 0.35 * rnd()) * z;
      const b = [Math.sin(a) * w * 0.8, hy + h * 0.86, zc - d * 0.2 + Math.cos(a) * d * 0.2];
      shard(s, b, [b[0] * 1.5, b[1] + L, b[2] - L * 0.35], h * 0.12 * z, { color: mixColor(deep, col, rnd()), mat: ice, w: 'head' });
    }
    for (let i = -1; i <= 1; i++) {
      shard(s, [i * w * 0.4, hy + h * 0.08, zc + d * 0.75], [i * w * 0.42, hy - h * (0.35 + 0.2 * rnd()) * z, zc + d * 0.7], h * 0.05, { color: col, mat: ice, w: 'head' });
    }
  }
};

/** Embers glowing through the joints of hollow armour. o: { color, strength } */
PIECES.emberseams = (k, o) => {
  const { s, D, J } = k;
  const col = o.color ?? FAHL.ember, surf = [0.6, 0, o.strength ?? 1.1];
  const band = (c, r, hh, w) => s.tube({ seg: 6, mat: surf, color: col, cap: ['none', 'none'], noise: 0.2, w,
    rings: [{ p: [c[0], c[1] + hh, c[2]], r: r * 0.96, c: shade(col, 0.5) }, { p: c, r }, { p: [c[0], c[1] - hh, c[2]], r: r * 0.96, c: shade(col, 0.5) }] });
  for (const S of ['L', 'R']) {
    const ax = J['upperArm' + S][0], hx = J['thigh' + S][0];
    band([ax, J['foreArm' + S][1], 0], D.elR * 1.12, 0.014 * D.u, { ['upperArm' + S]: 0.5, ['foreArm' + S]: 0.5 });
    band([hx, D.kneeY + 0.03 * D.u, 0], D.knR * 1.1, 0.014 * D.u, { ['thigh' + S]: 0.6, ['shin' + S]: 0.4 });
  }
  const nb = k.torsoAt(D.neckBaseY + 0.01);
  s.tube({ seg: 8, mat: surf, color: col, cap: ['none', 'none'], noise: 0.2,
    rings: [{ p: [0, D.neckBaseY + 0.03 * D.u, 0.004], rx: D.neckR * 1.22, rz: D.neckR * 1.2, w: nb.w, c: shade(col, 0.5) },
      { p: [0, D.neckBaseY + 0.008, 0.004], rx: D.neckR * 1.5, rz: D.neckR * 1.4, w: nb.w }] });
  const y = lerp(D.legLen, D.spineY, 0.45), t = k.torsoAt(y);
  s.tube({ seg: 10, mat: surf, color: col, cap: ['none', 'none'], noise: 0.2,
    rings: [{ p: [0, y + 0.014, t.cz], rx: t.rx + 0.006, rz: t.rz + 0.006, w: t.w, c: shade(col, 0.45) }, { p: [0, y, t.cz], rx: t.rx + 0.01, rz: t.rz + 0.01, w: t.w },
      { p: [0, y - 0.014, t.cz], rx: t.rx + 0.006, rz: t.rz + 0.006, w: t.w, c: shade(col, 0.45) }] });
};

/** Shards circling the body on their own bone 'orbit' (spun by a hook). o: { count, color, radius, y, size, mat } */
PIECES.orbit = (k, o) => {
  const { s, D } = k;
  const n = o.count ?? 5, R = (o.radius ?? 0.62) * D.u, y0 = o.y ?? D.chestY, rnd = makeRng(o.seed ?? 9);
  k.addBone('orbit', 'hips', [0, y0, 0]);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rnd.range(-0.2, 0.2), y = y0 + rnd.range(-0.28, 0.3) * D.u, L = (o.size ?? 0.11) * D.u * rnd.range(0.7, 1.3);
    const c = [Math.cos(a) * R, y, Math.sin(a) * R], tilt = rnd.range(-0.4, 0.4);
    s.tube({ seg: 4, cap: ['flat', 'flat'], mat: o.mat ?? [0.25, 0.15, 0.55], color: o.color ?? FAHL.ember, w: 'orbit', noise: 0.12, axes: 'xz',
      rings: [{ p: [c[0] - tilt * L, c[1] - L, c[2]], r: 0.003 }, { p: c, r: L * 0.34, tw: a }, { p: [c[0] + tilt * L, c[1] + L * 1.2, c[2]], r: 0.003 }] });
  }
};

/** Smoky tatters trailing from shoulders, arms and back (Schattenalb). o: { color, tip, count } */
PIECES.smoke = (k, o) => {
  const { D, J } = k;
  const col = o.color ?? 0x2c2739, tip = o.tip ?? 0x5a4e7a, rnd = makeRng(o.seed ?? 4);
  const chain = { stiff: 26, damp: 3.5, drag: 0.16, sway: 0.09, swayFreq: 1.3, minX: -0.9, maxX: 1.6, maxZ: 1 };
  let n = 0;
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    const sh = J['upperArm' + S], ey = J['foreArm' + S][1];
    ribbon(k, 'smk' + (n++) + '_', 'upperArm' + S, [sh[0] + sd * D.uaR, sh[1], -D.uaR * 0.5], [sd * 0.25, -1, -0.35], 0.42 * D.u * rnd.range(0.8, 1.2), [0, 0, 1],
      { width: 0.07 * D.u, color: col, tip, chain, taper: 0.9 });
    ribbon(k, 'smk' + (n++) + '_', 'foreArm' + S, [sh[0], ey - D.faLen * 0.3, -D.foR], [sd * 0.1, -1, -0.5], 0.34 * D.u * rnd.range(0.8, 1.2), [1, 0, 0],
      { width: 0.05 * D.u, color: col, tip, chain, taper: 0.9 });
  }
  const m = o.count ?? 5;
  for (let i = 0; i < m; i++) {
    const x = ((i / (m - 1)) * 2 - 1) * D.sw * 0.8, y = lerp(D.shoulderY - 0.02, D.spineY, rnd() * 0.6), t = k.torsoAt(y);
    ribbon(k, 'smk' + (n++) + '_', 'chest', [x, y, t.cz - t.rz * 0.95], [x * 0.3, -1, -0.3], (0.5 + 0.5 * rnd()) * D.shoulderY * 0.62, [1, 0, 0],
      { width: 0.085 * D.u, color: col, tip, chain: { ...chain, restX: 0.12 }, taper: 0.85, bones: 3, rows: 5 });
  }
};

/** Boulder hide of the stone folk. o: { color, dark, seam (glow colour|null), crystal (colour|null), furnace, stacks, size, mat, head (false: another piece makes the head) } */
PIECES.rockhide = (k, o) => {
  const { s, D, J } = k;
  const col = o.color ?? 0x6b6a66, dark = o.dark ?? shade(col, 0.6), z = o.size ?? 1, u = D.u;
  const rnd = makeRng(o.seed ?? 31), mat = o.mat ?? 'stone';
  const rock = (type, p, size, w, c) => facet(s, type, p, size, [rnd.range(-0.6, 0.6), rnd.range(0, 3), rnd.range(-0.6, 0.6)], { color: c ?? mixColor(dark, col, rnd()), mat, w, noise: 0.14 });
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    const sh = J['upperArm' + S], ax = sh[0], ey = J['foreArm' + S][1], wy = J['hand' + S][1], hx = J['thigh' + S][0];
    const wsh = { ['shoulder' + S]: 0.55, ['upperArm' + S]: 0.45 };
    rock('dodeca', [ax + sd * D.uaR * 0.35, sh[1] + D.uaR * 0.45, 0], [D.uaR * 2.3 * z, D.uaR * 1.7 * z, D.uaR * 2.2 * z], wsh);
    rock('icosa', [ax + sd * D.uaR * 0.4, sh[1] - D.uaLen * 0.5, 0], [D.uaR * 1.5, D.uaLen * 0.36, D.uaR * 1.5], 'upperArm' + S);
    rock('dodeca', [ax + sd * D.foR * 0.2, ey - D.faLen * 0.45, 0], [D.foR * 2.0 * z, D.faLen * 0.5, D.foR * 2.0 * z], 'foreArm' + S);
    rock('dodeca', [ax, wy - 0.07 * D.hs, 0.01], [0.075 * D.hs * z, 0.085 * D.hs * z, 0.08 * D.hs * z], 'hand' + S, dark);
    rock('icosa', [hx + sd * D.thR * 0.25, D.legLen - (D.legLen - D.kneeY) * 0.45, 0.01], [D.thR * 1.45, (D.legLen - D.kneeY) * 0.5, D.thR * 1.45], 'thigh' + S);
    rock('dodeca', [hx, D.kneeY - (D.kneeY - D.ankleY) * 0.5, 0], [D.caR * 1.7, (D.kneeY - D.ankleY) * 0.52, D.caR * 1.7], 'shin' + S);
    facet(s, 'dodeca', [hx, D.ankleY * 0.92, D.footLen * 0.25], [D.footLen * 0.44, D.ankleY, D.footLen * 0.66], [0, rnd.range(0, 3), 0], { color: dark, mat, w: 'foot' + S, noise: 0.14 });
  }
  const c1 = k.torsoAt(D.chestY + 0.03), c0 = k.torsoAt(D.spineY);
  rock('dodeca', [0, D.shoulderY - 0.02 * u, c1.cz - c1.rz * 0.55], [c1.rx * 1.05, 0.16 * u * z, c1.rz * 1.1], 'chest');
  rock('icosa', [-c1.rx * 0.5, D.chestY + 0.02, c1.cz + c1.rz * 0.5], [c1.rx * 0.62, 0.13 * u, c1.rz * 0.75], 'chest');
  rock('icosa', [c1.rx * 0.5, D.chestY + 0.04, c1.cz + c1.rz * 0.5], [c1.rx * 0.62, 0.13 * u, c1.rz * 0.75], 'chest');
  rock('dodeca', [0, D.spineY - 0.02, c0.cz + c0.rz * 0.2], [c0.rx * 1.08, 0.12 * u, c0.rz * 1.15], { spine: 0.6, hips: 0.4 }, dark);
  rock('dodeca', [0, D.legLen + 0.02, 0], [D.pelvisX * 1.1, 0.1 * u, D.pelvisZ * 1.2], 'hips');
  if (o.head !== false) {
    const { h, hy, w, d, zc } = k.head;
    rock('dodeca', [0, hy + h * 0.62, zc - d * 0.2], [w * 1.35, h * 0.52, d * 1.3], 'head');
    s.box([0, hy + h * 0.62, zc + d * 0.86], [w * 2.3, h * 0.2, d * 0.5], { color: dark, mat, w: 'head', rot: [0.25, 0, 0], noise: 0.12 });
    rock('icosa', [0, hy + h * 0.16, zc + d * 0.3], [w * 1.0, h * 0.3, d * 0.85], 'head', dark);
  }
  if (o.crystal != null) {
    for (let i = 0; i < 4; i++) {
      const x = rnd.range(-0.6, 0.6) * c1.rx, y = D.shoulderY + rnd.range(-0.08, 0.04) * u, L = (0.1 + 0.1 * rnd()) * u;
      shard(s, [x, y, c1.cz - c1.rz], [x * 1.4, y + L, c1.cz - c1.rz - L * 0.7], 0.035 * u, { color: o.crystal, mat: [0.2, 0.1, 0.7], w: 'chest' });
    }
  }
  if (o.seam != null) {
    const surf = [0.5, 0, o.seamStrength ?? 1.2];
    const line = (pts, w) => { for (let i = 0; i < pts.length - 1; i++) s.rod(pts[i], pts[i + 1], 0.012 * u, 0.008 * u, { seg: 3, cap: ['flat', 'flat'], mat: surf, color: o.seam, w, noise: 0.15 }); };
    const f = (x, y, zk = 1.02) => { const t = k.torsoAt(y); return [x * t.rx, y, t.cz + t.rz * zk * Math.sqrt(Math.max(0.1, 1 - x * x * 0.8))]; };
    line([f(0, D.shoulderY - 0.05 * u), f(0.06, D.chestY), f(-0.05, D.spineY + 0.05), f(0.04, D.legLen + 0.1 * u)], 'chest');
    line([f(-0.75, D.chestY + 0.05), f(-0.35, D.chestY - 0.03), f(0.06, D.chestY)], 'chest');
    line([f(0.8, D.spineY + 0.08), f(0.4, D.spineY + 0.02), f(-0.05, D.spineY + 0.05)], 'spine');
    for (const [S, sd] of [['L', 1], ['R', -1]]) {
      const ax = J['upperArm' + S][0], ey = J['foreArm' + S][1], hx = J['thigh' + S][0];
      s.tube({ seg: 6, mat: surf, color: o.seam, cap: ['none', 'none'], noise: 0.15, w: { ['upperArm' + S]: 0.5, ['foreArm' + S]: 0.5 },
        rings: [{ p: [ax, ey + 0.02 * u, 0], r: D.elR * 1.25 }, { p: [ax, ey - 0.02 * u, 0], r: D.elR * 1.25 }] });
      s.tube({ seg: 6, mat: surf, color: o.seam, cap: ['none', 'none'], noise: 0.15, w: { ['thigh' + S]: 0.5, ['shin' + S]: 0.5 },
        rings: [{ p: [hx, D.kneeY + 0.03 * u, 0], r: D.knR * 1.3 }, { p: [hx, D.kneeY - 0.015 * u, 0], r: D.knR * 1.3 }] });
      line([[ax + sd * D.foR * 1.9 * z, ey - D.faLen * 0.2, 0.02], [ax + sd * D.foR * 2.0 * z, ey - D.faLen * 0.5, -0.02], [ax + sd * D.foR * 1.7 * z, ey - D.faLen * 0.8, 0.02]], 'foreArm' + S);
    }
  }
  if (o.furnace) {
    const y = lerp(D.spineY, D.chestY, 0.55), t = k.torsoAt(y), zf = t.cz + t.rz * 1.0;
    s.ball([0, y, zf - 0.02], [t.rx * 0.55, 0.11 * u, 0.06 * u], { color: o.furnace, mat: [0.5, 0, 1.6], w: { chest: 0.6, spine: 0.4 }, seg: 8, rows: 5, noise: 0.2,
      colorFn: (x, yy) => mixColor(shade(o.furnace, 0.45), o.furnace, clamp01(1 - Math.abs(yy - y) / (0.1 * u))) });
    for (let i = -2; i <= 2; i++) {
      s.rod([i * t.rx * 0.2, y - 0.12 * u, zf + 0.035 * u], [i * t.rx * 0.2, y + 0.12 * u, zf + 0.035 * u], 0.014 * u, 0.014 * u, { color: 0x121212, mat: 'metal', w: { chest: 0.6, spine: 0.4 }, seg: 4, cap: ['flat', 'flat'] });
    }
    s.tube({ seg: 10, sq: 3, axes: 'xy', mat: 'metal', color: 0x1c1c1e, cap: ['none', 'none'], w: { chest: 0.6, spine: 0.4 },
      rings: [{ p: [0, y, zf + 0.01], rx: t.rx * 0.62, rz: 0.15 * u }, { p: [0, y, zf + 0.05 * u], rx: t.rx * 0.58, rz: 0.135 * u }] });
  }
  if (o.stacks) {
    for (const sd of [1, -1]) {
      const b = [sd * D.sw * 0.62, D.shoulderY + 0.02, -D.chestZ * 0.9];
      s.tube({ seg: 6, mat, color: dark, cap: ['none', 'none'], w: 'chest', noise: 0.14,
        rings: [{ p: b, r: 0.075 * u }, { p: [b[0] + sd * 0.03 * u, b[1] + 0.26 * u, b[2] - 0.05 * u], r: 0.06 * u }, { p: [b[0] + sd * 0.035 * u, b[1] + 0.3 * u, b[2] - 0.055 * u], r: 0.07 * u }] });
      s.ball([b[0] + sd * 0.035 * u, b[1] + 0.29 * u, b[2] - 0.055 * u], [0.05 * u, 0.02 * u, 0.05 * u], { color: o.stacks, mat: [0.5, 0, 1.5], w: 'chest', seg: 6, rows: 3, noise: 0.1 });
    }
  }
};

/** Moss, bark plates, branch antlers and hanging lichen (Moorschrat, Moormutter). o: { moss, bark, antlers, lichen, size } */
PIECES.mosshide = (k, o) => {
  const { s, D, J } = k;
  const moss = o.moss ?? 0x5c7036, bark = o.bark ?? 0x5c4a38, u = D.u, z = o.size ?? 1, rnd = makeRng(o.seed ?? 17);
  const clump = (p, r, w, c) => s.ball(p, [r[0], r[1], r[2]], { color: c ?? mixColor(moss, 0x364a22, rnd()), mat: 'fur', w, seg: 6, rows: 4, noise: 0.3, rot: [rnd.range(-0.4, 0.4), rnd.range(0, 3), 0] });
  const branch = (b, dir, L, w, r = 0.03 * u, depth = 0) => {
    const l = Math.hypot(dir[0], dir[1], dir[2]), d = [dir[0] / l, dir[1] / l, dir[2] / l];
    const e = [b[0] + d[0] * L, b[1] + d[1] * L, b[2] + d[2] * L];
    s.rod(b, e, r, r * 0.55, { color: shade(bark, 0.8 + 0.4 * rnd()), mat: 'wood', w, seg: 5, cap: ['none', depth >= 1 ? 'round' : 'none'], noise: 0.14 });
    if (depth >= 2) return;
    for (let i = 0; i < 2; i++) branch([lerp(b[0], e[0], 0.55 + 0.4 * i), lerp(b[1], e[1], 0.55 + 0.4 * i), lerp(b[2], e[2], 0.55 + 0.4 * i)],
      [d[0] + rnd.range(-0.8, 0.8), d[1] + rnd.range(0, 0.5), d[2] + rnd.range(-0.7, 0.3)], L * 0.6, w, r * 0.55, depth + 1);
  };
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    const sh = J['upperArm' + S], ax = sh[0], ey = J['foreArm' + S][1], wy = J['hand' + S][1];
    const wsh = { ['shoulder' + S]: 0.55, ['upperArm' + S]: 0.45 };
    clump([ax + sd * D.uaR * 0.2, sh[1] + D.uaR * 0.6, -0.01], [D.uaR * 2.0 * z, D.uaR * 1.2 * z, D.uaR * 2.0 * z], wsh);
    clump([ax + sd * D.uaR * 0.5, sh[1] - D.uaLen * 0.4, -D.uaR * 0.3], [D.uaR * 1.25, D.uaLen * 0.3, D.uaR * 1.3], 'upperArm' + S);
    // bark plates on the forearms and gnarled knuckles
    s.tube({ seg: 6, mat: 'wood', color: bark, cap: ['flat', 'flat'], w: 'foreArm' + S, noise: 0.16, grad: [1.15, 0.8], sq: 3,
      rings: [{ p: [ax, ey - D.faLen * 0.12, 0], r: D.foR * 1.5 }, { p: [ax, ey - D.faLen * 0.55, 0.004], r: D.foR * 1.62 }, { p: [ax, wy + 0.01, 0], r: D.wrR * 1.9 }] });
    for (let i = 0; i < 3; i++) s.rod([ax, wy - 0.07 * D.hs, (i - 1) * 0.03 * D.hs], [ax - sd * 0.02 * D.hs, wy - 0.2 * D.hs, (i - 1) * 0.05 * D.hs], 0.016 * D.hs, 0.006 * D.hs, { color: shade(bark, 0.7), mat: 'wood', w: 'hand' + S, seg: 4, cap: ['none', 'round'] });
    if (o.antlers !== false) branch([ax - sd * D.uaR * 0.6, sh[1] + D.uaR * 0.7, -D.chestZ * 0.5], [sd * 0.5, 1, -0.45], (0.34 + 0.12 * rnd()) * u * z, 'chest', 0.034 * u);
    if (o.lichen !== false) {
      for (let i = 0; i < 2; i++) {
        ribbon(k, `lich${S}${i}_`, 'foreArm' + S, [ax, ey - D.faLen * (0.25 + i * 0.4), -D.foR], [0, -1, -0.15], (0.22 + 0.16 * rnd()) * u, [1, 0, 0],
          { width: 0.04 * u, color: mixColor(moss, 0x7a8a4a, 0.5), tip: 0x2c3a1c, mat: 'fur', chain: { stiff: 30, damp: 4, sway: 0.06 }, taper: 0.9 });
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    const y = lerp(D.spineY, D.shoulderY + 0.01, rnd()), t = k.torsoAt(y), a = -FRONT + rnd.range(-1.3, 1.3);
    clump([Math.cos(a) * t.rx * 0.9, y, t.cz + Math.sin(a) * t.rz * 0.95], [0.12 * u * z, 0.09 * u * z, 0.11 * u * z], t.w);
  }
  // furrowed bark over chest and belly: ridges running down the front, moss creeping in from the collar
  const ridges = o.ridges ?? 7;
  for (let i = 0; i < ridges; i++) {
    const th = FRONT + ((i + 0.5) / ridges * 2 - 1) * 1.25 + rnd.range(-0.06, 0.06);
    let y = D.shoulderY - rnd.range(0.02, 0.1) * u, a = onTorso(k, y, th, 0.004);
    const c = shade(bark, 0.95 + 0.55 * rnd());
    for (let n = 0; n < 4; n++) {
      y -= (D.shoulderY - D.legLen) * rnd.range(0.16, 0.26);
      if (y < D.legLen + 0.04 * u) break;
      const b = onTorso(k, y, th + rnd.range(-0.12, 0.12), 0.004);
      s.rod(a.p, b.p, 0.026 * u * z, 0.02 * u * z, { color: c, mat: 'wood', w: b.w, seg: 4, cap: ['round', 'round'], noise: 0.16 });
      a = b;
    }
  }
  for (let i = 0; i < 4; i++) {
    const y = D.shoulderY - rnd.range(0.0, 0.14) * u, t = k.torsoAt(y), a = FRONT + rnd.range(-1.1, 1.1);
    clump([Math.cos(a) * t.rx * 0.92, y, t.cz + Math.sin(a) * t.rz * 0.95], [0.1 * u * z, 0.06 * u * z, 0.07 * u * z], t.w);
  }
  for (let i = 0; i < (o.coat ?? 0); i++) {   // shaggy moss coat: hanging tufts all around the trunk
    const row = i % 4, y = lerp(D.legLen + 0.06 * u, D.shoulderY - 0.06 * u, (row + 0.5) / 4), t = k.torsoAt(y), a = i * 2.39996, c = Math.cos(a), n = Math.sin(a);
    if (n > 0.8 && row > 1) continue;
    s.ball([c * t.rx * 0.98, y, t.cz + n * t.rz * 0.98], [0.1 * u, 0.15 * u, 0.1 * u], { color: mixColor(moss, 0x4a6228, rnd()), mat: 'fur', w: t.w, seg: 6, rows: 5, noise: 0.35, rot: [n * 0.25, 0, -c * 0.25] });
  }
  const hip = k.torsoAt(D.legLen + 0.03);
  clump([0, D.legLen + 0.01, hip.cz], [hip.rx * 1.12, 0.1 * u, hip.rz * 1.2], 'hips', shade(bark, 0.85));
  if (k.head) {
    const { h, hy, w, d, zc } = k.head;
    clump([0, hy + h * 0.78, zc - d * 0.25], [w * 1.25, h * 0.36, d * 1.2], 'head');
    if (o.beard !== false) {
      for (let i = -1; i <= 1; i++) {
        ribbon(k, `mbeard${i + 1}_`, 'head', [i * w * 0.45, hy + h * 0.12, zc + d * 0.7], [i * 0.1, -1, 0.1], h * (0.9 + 0.3 * (i === 0)), [1, 0, 0],
          { width: w * 0.3, color: mixColor(moss, 0x7a8a4a, 0.4), tip: 0x2c3a1c, mat: 'fur', chain: { stiff: 34, damp: 4, sway: 0.05, minX: -1.2, maxX: 0.3 }, taper: 0.8 });
      }
    }
    if (o.antlers !== false) {
      for (const sd of [1, -1]) branch([sd * w * 0.6, hy + h * 0.85, zc - d * 0.1], [sd * 0.75, 1, -0.2], h * 1.1 * z, 'head', w * 0.16);
    }
  }
};

/** Feathered wings sculpted onto the arm bones (arms are the wings). o: { color, tip, span, glow (tip glow colour), covert } */
PIECES.wings = (k, o) => {
  const { s, D, J } = k;
  const col = o.color ?? 0x3a424e, tipCol = o.tip ?? 0xaab4c2, span = (o.span ?? 1) * D.u;
  const glowMat = o.glow != null ? [0.5, 0, 0.9] : null;
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    const ax = J['upperArm' + S][0], sy = J['upperArm' + S][1], ey = J['foreArm' + S][1], wy = J['hand' + S][1];
    const feather = (base, dir, L, width, bone, shadeK, tipGlow) => {
      const l = Math.hypot(dir[0], dir[1], dir[2]), d = [dir[0] / l, dir[1] / l, dir[2] / l];
      // width axis lies in the wing plane (arm axis × inward), thin axis is the plane normal (≈ z)
      const nrm = [0, 0, 1];
      let wx = d[1] * nrm[2] - d[2] * nrm[1], wyv = d[2] * nrm[0] - d[0] * nrm[2], wz = d[0] * nrm[1] - d[1] * nrm[0];
      const wl = Math.hypot(wx, wyv, wz) || 1;
      wx /= wl; wyv /= wl; wz /= wl;
      const n2 = [d[1] * wz - d[2] * wyv, d[2] * wx - d[0] * wz, d[0] * wyv - d[1] * wx];
      const at = (t) => [base[0] + d[0] * L * t, base[1] + d[1] * L * t, base[2] + d[2] * L * t - 0.02 * t * t * L];
      const c0 = shade(col, shadeK), c1 = mixColor(col, tipCol, 0.75);
      s.tube({ seg: 4, sq: 2, mat: 'fur', color: c0, w: bone, cap: ['flat', 'flat'], axes: [[wx, wyv, wz], n2], noise: 0.1,
        rings: [{ p: at(0), rx: width * 0.5, rz: 0.01 }, { p: at(0.35), rx: width, rz: 0.009 }, { p: at(0.8), rx: width * 0.8, rz: 0.006, c: c1 },
          { p: at(1), rx: width * 0.2, rz: 0.003, c: tipGlow ? o.glow : tipCol, m: undefined }] });
      if (tipGlow) s.ball(at(0.97), [0.012 * D.u, 0.03 * D.u, 0.008], { color: o.glow, mat: glowMat, w: bone, seg: 4, rows: 3, noise: 0 });
    };
    const inward = -sd;
    // primaries on the hand: fan from "along the arm" to "trailing"
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      feather([ax, wy - 0.02 * D.hs - 0.01 * i, -0.01 * i], [inward * (0.08 + 0.75 * t), -1 + 0.72 * t, -0.12 - 0.2 * t], span * (0.62 - 0.1 * t), 0.05 * span, 'hand' + S, 0.85 + 0.1 * (i % 2), o.glow != null && i < 4);
    }
    // secondaries along the forearm
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      feather([ax, lerp(wy + 0.03, ey - 0.02, t), -0.015], [inward * 0.9, -0.22 + 0.1 * t, -0.34], span * (0.5 - 0.06 * t), 0.058 * span, 'foreArm' + S, 0.8 + 0.12 * (i % 2), false);
    }
    // tertials along the upper arm
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      feather([ax, lerp(ey + 0.03, sy - 0.04, t), -0.02], [inward * 0.88, -0.1 + 0.1 * t, -0.42], span * (0.4 - 0.1 * t), 0.06 * span, 'upperArm' + S, 0.75 + 0.1 * (i % 2), false);
    }
    // coverts: soft feather mass over the arm bones
    const cov = o.covert ?? shade(col, 1.25);
    s.ball([ax + inward * 0.03 * span, lerp(sy, ey, 0.5), -0.03], [0.075 * span, D.uaLen * 0.62, 0.05 * span], { color: cov, mat: 'fur', w: 'upperArm' + S, seg: 6, rows: 5, noise: 0.2 });
    s.ball([ax + inward * 0.035 * span, lerp(ey, wy, 0.5), -0.03], [0.07 * span, D.faLen * 0.62, 0.045 * span], { color: cov, mat: 'fur', w: 'foreArm' + S, seg: 6, rows: 5, noise: 0.2 });
    // wing claw
    s.rod([ax, wy - 0.05 * D.hs, 0.02], [ax + sd * 0.02, wy - 0.16 * D.hs, 0.07 * D.hs], 0.013 * D.hs, 0.002, { color: 0x1c1a18, mat: 'bone', w: 'hand' + S, seg: 4, cap: ['none', 'round'] });
  }
};

/** Hooked beak, talons, tail fan and head crest of the storm harpies. o: { beak, feather, tip, crest, crown, glow } */
PIECES.harpyparts = (k, o) => {
  const { s, D, J } = k;
  const { h, hy, w, d, zc, eyeY } = k.head;
  const beak = o.beak ?? 0x2a2622, feather = o.feather ?? 0x3a424e, tip = o.tip ?? 0xaab4c2;
  s.tube({ seg: 6, mat: 'bone', color: beak, w: 'head', cap: ['none', 'round'], axes: 'xy', noise: 0.06, grad: [1.3, 0.8],
    rings: [{ p: [0, eyeY - h * 0.1, zc + d * 0.8], rx: w * 0.3, rz: h * 0.14 }, { p: [0, eyeY - h * 0.13, zc + d * 1.25], rx: w * 0.2, rz: h * 0.11 },
      { p: [0, eyeY - h * 0.22, zc + d * 1.55], rx: w * 0.09, rz: h * 0.06 }, { p: [0, eyeY - h * 0.36, zc + d * 1.58], rx: 0.003, rz: 0.004 }] });
  s.tube({ seg: 5, mat: 'bone', color: shade(beak, 0.8), w: 'head', cap: ['none', 'round'], axes: 'xy',
    rings: [{ p: [0, eyeY - h * 0.27, zc + d * 0.8], rx: w * 0.2, rz: h * 0.05 }, { p: [0, eyeY - h * 0.3, zc + d * 1.3], rx: 0.004, rz: 0.004 }] });
  // talons
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    const hx = J['thigh' + S][0], fl = D.footLen;
    for (let i = -1; i <= 1; i++) {
      s.tube({ seg: 4, mat: 'bone', color: 0x1a1816, w: 'foot' + S, cap: ['none', 'round'], axes: 'xy',
        rings: [{ p: [hx + i * fl * 0.16, D.ankleY * 0.5, fl * 0.5], r: fl * 0.07 }, { p: [hx + i * fl * 0.3, D.ankleY * 0.6, fl * 0.95], r: fl * 0.05 },
          { p: [hx + i * fl * 0.34, -0.005, fl * 1.12], r: 0.002 }] });
    }
    s.rod([hx, D.ankleY * 0.6, -fl * 0.15], [hx - sd * 0.01, 0, -fl * 0.42], fl * 0.06, 0.002, { color: 0x1a1816, mat: 'bone', w: 'foot' + S, seg: 4, cap: ['none', 'round'] });
    // feathered thighs
    s.ball([hx, D.legLen - (D.legLen - D.kneeY) * 0.4, -0.01], [D.thR * 1.5, (D.legLen - D.kneeY) * 0.62, D.thR * 1.6], { color: shade(feather, 1.1), mat: 'fur', w: 'thigh' + S, seg: 6, rows: 5, noise: 0.22 });
  }
  // skirt of overlapping feathers around the hips
  for (let r = 0; r < 2; r++) for (let i = 0; i < 10; i++) {
    const a = ((i + r * 0.5) / 10) * TAU, y = D.legLen + (0.1 - r * 0.07) * D.u, t = k.torsoAt(Math.max(y, D.legLen + 0.01)), b = [Math.cos(a) * t.rx * 0.95, y, t.cz + Math.sin(a) * t.rz * 0.95];
    s.tube({ seg: 4, sq: 2, axes: [[-Math.sin(a), 0, Math.cos(a)], [Math.cos(a), 0, Math.sin(a)]], mat: 'fur', color: shade(feather, 0.85 + 0.25 * (i % 2)), w: 'hips', cap: ['flat', 'flat'], noise: 0.1,
      rings: [{ p: b, rx: 0.045 * D.u, rz: 0.016 * D.u }, { p: [b[0] * 1.28, y - 0.09 * D.u, b[2] * 1.28], rx: 0.055 * D.u, rz: 0.012 * D.u }, { p: [b[0] * 1.42, y - 0.19 * D.u, b[2] * 1.42], rx: 0.012 * D.u, rz: 0.005 * D.u, c: tip }] });
  }
  // tail fan
  const n = o.tail ?? 5;
  for (let i = 0; i < n; i++) {
    const a = ((i / (n - 1)) * 2 - 1) * 0.55;
    ribbon(k, 'tailf' + i + '_', 'hips', [Math.sin(a) * 0.05, D.hipsY - 0.02, -D.pelvisZ * 0.8], [Math.sin(a) * 0.7, -0.55, -0.85], (0.52 - 0.12 * Math.abs(a)) * D.u * (o.tailLength ?? 1), [Math.cos(a), 0, Math.sin(a) * 0.4],
      { width: 0.06 * D.u, color: feather, tip, mat: 'fur', taper: 0.5, chain: { gravity: 0, upright: false, stiff: 60, damp: 6, sway: 0.03, minX: -0.5, maxX: 0.6 } });
  }
  // ruff of feathers around the neck
  const nb = D.neckBaseY;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU, t = k.torsoAt(nb - 0.03 * D.u);
    const b = [Math.cos(a) * t.rx * 0.8, nb + 0.01, t.cz + Math.sin(a) * t.rz * 0.8];
    shard(s, b, [b[0] * 1.9, nb - 0.11 * D.u, t.cz + Math.sin(a) * t.rz * 1.9], 0.04 * D.u, { color: shade(feather, 0.9 + 0.3 * (i % 2)), mat: 'fur', w: 'chest', noise: 0.15 });
  }
  // crest (swept back) or the queen's crown of storm feathers (tall fan with glowing tips)
  const crown = !!o.crown, m = crown ? 9 : 5;
  for (let i = 0; i < m; i++) {
    const a = ((i / (m - 1)) * 2 - 1) * (crown ? 1.25 : 0.5);
    const L = h * (crown ? 1.25 - 0.35 * Math.abs(a) : 0.8 - 0.3 * Math.abs(a));
    const b = [Math.sin(a) * w * 0.75, hy + h * 0.82 + Math.cos(a) * h * 0.08, zc - d * (crown ? 0.25 : 0.1)];
    const dir = crown ? [Math.sin(a) * 0.9, Math.cos(a) * 0.95 + 0.2, -0.45] : [Math.sin(a) * 0.5, 0.55, -0.9];
    const l = Math.hypot(dir[0], dir[1], dir[2]);
    const e = [b[0] + dir[0] / l * L, b[1] + dir[1] / l * L, b[2] + dir[2] / l * L];
    s.tube({ seg: 4, sq: 2, mat: 'fur', color: feather, w: 'head', cap: ['flat', 'flat'], axes: [[Math.cos(a), -Math.sin(a) * 0.6, 0], [0, 0.4, 1]], noise: 0.1,
      rings: [{ p: b, rx: w * 0.1, rz: 0.008 }, { p: [lerp(b[0], e[0], 0.5), lerp(b[1], e[1], 0.5), lerp(b[2], e[2], 0.5) - 0.01], rx: w * 0.2, rz: 0.007, c: shade(feather, 1.3) },
        { p: e, rx: w * 0.05, rz: 0.003, c: o.glow ?? tip, m: o.glow != null ? 'glow' : undefined }] });
  }
};

/** Thorns along shoulders, collar and forearms (Varga Rotdorn). o: { color, count } */
PIECES.thorns = (k, o) => {
  const { s, D, J } = k;
  const col = o.color ?? 0x4a1c1c, rnd = makeRng(7);
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    const sh = J['upperArm' + S], w = { chest: 0.5, ['shoulder' + S]: 0.5 };
    for (let i = 0; i < (o.count ?? 5); i++) {
      const a = -1.1 + i * 0.55, L = (0.07 + 0.06 * rnd()) * D.u;
      const b = [sh[0] + sd * D.uaR * 0.9 * Math.abs(Math.cos(a * 0.6)), sh[1] + 0.02 * D.u, Math.sin(a) * D.chestZ * 1.1];
      shard(s, b, [b[0] + sd * L * 0.8, b[1] + L * 0.9, b[2] + Math.sin(a) * L * 0.5], 0.018 * D.u, { color: shade(col, 0.8 + 0.5 * rnd()), mat: 'wood', w });
    }
    const ax = sh[0], ey = J['foreArm' + S][1];
    for (let i = 0; i < 3; i++) {
      const y = ey - D.faLen * (0.25 + i * 0.22);
      shard(s, [ax + sd * D.foR, y, 0], [ax + sd * (D.foR + 0.07 * D.u), y + 0.03 * D.u, -0.02], 0.014 * D.u, { color: col, mat: 'wood', w: 'foreArm' + S });
    }
  }
  // thorn vine across the chest
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, a = onTorso(k, lerp(D.shoulderY - 0.02, D.spineY, t), FRONT + lerp(-0.9, 0.9, t), 0.012);
    pts.push(a);
    if (i % 2) shard(s, a.p, [a.p[0] * 1.08, a.p[1] + 0.02, a.p[2] + 0.05 * D.u], 0.01 * D.u, { color: col, mat: 'wood', w: a.w });
  }
  s.tube({ seg: 4, mat: 'wood', color: shade(col, 0.7), cap: ['round', 'round'], axes: 'z', rings: pts.map((a) => ({ p: a.p, r: 0.011 * D.u, w: a.w })) });
};

/** Mass of roots replacing the legs, with tendrils creeping over the ground (Moormutter). o: { color, radius, tendrils } */
PIECES.rootskirt = (k, o) => {
  const { s, D } = k;
  const col = o.color ?? 0x5a483a, R = (o.radius ?? 0.62) * D.u, rnd = makeRng(o.seed ?? 23);
  const y0 = lerp(D.legLen, D.spineY, 0.8), t0 = k.torsoAt(y0);
  const rows = [[y0, t0.rx + 0.02, t0.rz + 0.02], [D.legLen, D.pelvisX * 1.25, D.pelvisZ * 1.5], [D.legLen * 0.6, R * 0.62, R * 0.62], [D.legLen * 0.25, R * 0.86, R * 0.86], [0.02, R, R]];
  s.tube({ seg: 12, mat: 'wood', color: col, cap: ['none', 'flat'], noise: 0.16, grad: [1.1, 0.7],
    ripple: (th, t) => (Math.sin(th * 7 + 1) * 0.1 + Math.sin(th * 3) * 0.06) * t,
    rings: rows.map(([y, rx, rz], i) => ({ p: [0, y, i === 0 ? t0.cz : 0], rx, rz, w: i === 0 ? t0.w : 'hips' })) });
  const n = o.tendrils ?? 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rnd.range(-0.2, 0.2), cs = Math.cos(a), sn = Math.sin(a), L = R * rnd.range(1.5, 2.3), bend = rnd.range(-0.5, 0.5);
    const rings = [];
    for (let j = 0; j <= 4; j++) {
      const t = j / 4, r = lerp(R * 0.75, L, t), aa = a + bend * t * t;
      rings.push({ p: [Math.cos(aa) * r, lerp(D.legLen * 0.34, 0.03, Math.pow(t, 0.6)) + (j === 2 ? 0.05 * D.u : 0), Math.sin(aa) * r], r: lerp(0.09, 0.012, t) * D.u, w: 'hips' });
    }
    s.tube({ seg: 5, mat: 'wood', color: shade(col, rnd.range(0.75, 1.25)), cap: ['none', 'round'], axes: [[-sn, 0, cs], [0, 1, 0]], rings, noise: 0.16 });
  }
  // reeds rooted in the skirt
  for (let i = 0; i < 6; i++) {
    const a = rnd.range(0, TAU), r = R * rnd.range(0.55, 0.9), b = [Math.cos(a) * r, D.legLen * 0.3, Math.sin(a) * r], L = rnd.range(0.4, 0.75) * D.u;
    s.rod(b, [b[0] * 1.2, b[1] + L, b[2] * 1.2], 0.008 * D.u, 0.004 * D.u, { color: 0x6a7040, mat: 'wood', w: 'hips', seg: 3, cap: ['none', 'none'] });
    s.ball([b[0] * 1.2, b[1] + L, b[2] * 1.2], [0.016 * D.u, 0.06 * D.u, 0.016 * D.u], { color: 0x3a2a1c, mat: 'fur', w: 'hips', seg: 5, rows: 4 });
  }
};

/** Lure stalks with glowing bulbs arcing over the head (Moormutter). Adds socket 'lure'. o: { count, color, glow, sockets (false: no hollow eye sockets) } */
PIECES.lures = (k, o) => {
  const { s, D } = k;
  const { h, hy, w, d, zc } = k.head;
  const n = o.count ?? 3, col = o.color ?? 0x5a4a38, glow = o.glow ?? 0xc8ffb0;
  for (let i = 0; i < n; i++) {
    const side = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const base = [side * D.sw * 0.5, D.shoulderY + 0.02, -D.chestZ * 0.8];
    const L = (1.0 + 0.25 * (1 - Math.abs(side))) * D.u, pts = [];
    for (let j = 0; j <= 6; j++) {
      const t = j / 6, ang = t * 2.25;                              // arcs up and over to the front
      pts.push([base[0] + side * 0.32 * D.u * t, base[1] + Math.sin(ang) * L * 0.62, base[2] - 0.12 * D.u + (1 - Math.cos(ang)) * L * 0.5]);
    }
    const names = k.chain('lure' + i + '_', 'chest', [pts[0], pts[2], pts[4]], { gravity: 0, upright: false, stiff: 30, damp: 3.2, drag: 0.07, sway: 0.07, swayFreq: 1.1, minX: -0.5, maxX: 0.5, maxZ: 0.5 });
    const wOf = (j) => (j < 2 ? (j === 0 ? { chest: 0.5, [names[0]]: 0.5 } : names[0]) : j < 4 ? (j === 2 ? { [names[0]]: 0.5, [names[1]]: 0.5 } : names[1]) : j === 4 ? { [names[1]]: 0.5, [names[2]]: 0.5 } : names[2]);
    s.tube({ seg: 5, mat: 'wood', color: col, cap: ['none', 'none'], axes: 'x', noise: 0.12,
      rings: pts.map((p, j) => ({ p, r: lerp(0.03, 0.01, j / 6) * D.u, w: wOf(j) })) });
    const e = pts[6], bulb = [e[0], e[1] - 0.07 * D.u, e[2] + 0.02 * D.u];
    s.rod(e, bulb, 0.006 * D.u, 0.006 * D.u, { color: col, mat: 'wood', w: names[2], seg: 3, cap: ['none', 'none'] });
    s.ball(bulb, [0.05 * D.u, 0.065 * D.u, 0.05 * D.u], { color: glow, mat: 'glass', w: names[2], seg: 7, rows: 5, noise: 0,
      colorFn: (x, y) => mixColor(shade(glow, 0.5), glow, clamp01((bulb[1] + 0.05 * D.u - y) / (0.1 * D.u))) });
    for (const sd of [1, -1]) s.slab([bulb[0], bulb[1], bulb[2] - 0.04 * D.u], [bulb[0] + sd * 0.03 * D.u, bulb[1] + 0.03 * D.u, bulb[2] - 0.11 * D.u], 0.004, 0.022 * D.u, { color: shade(col, 1.4), mat: 'skin', w: names[2], seg: 4, axes: 'xy', taper: 0.3 });
    if (i === Math.floor(n / 2)) k.sockets.push({ name: 'lure', bone: names[2], pos: bulb });
  }
  if (o.sockets === false) return;
  // knot-hole face: hollow sockets under the hood of reeds
  for (const sd of [1, -1]) s.ball([sd * w * 0.42, hy + h * 0.5, zc + d * 0.95], [w * 0.24, h * 0.1, d * 0.08], { color: 0x070605, mat: 'cloth', w: 'head', seg: 6, rows: 4, noise: 0, rot: [0, sd * 0.4, sd * 0.3] });
};

/** Upright reed stalks with cattail heads growing from the back and shoulders. o: { count, color } */
PIECES.reeds = (k, o) => {
  const { s, D } = k;
  const rnd = makeRng(o.seed ?? 29), col = o.color ?? 0x6a7040;
  for (let i = 0; i < (o.count ?? 8); i++) {
    const x = rnd.range(-1, 1) * D.sw, y = D.shoulderY + rnd.range(-0.1, 0.03) * D.u, L = rnd.range(0.35, 0.8) * D.u;
    const b = [x, y, -D.chestZ * rnd.range(0.5, 1.1)], e = [x * 1.25 + rnd.range(-0.05, 0.05), y + L, b[2] - L * rnd.range(0.1, 0.4)];
    s.rod(b, e, 0.01 * D.u, 0.005 * D.u, { color: shade(col, rnd.range(0.7, 1.2)), mat: 'wood', w: 'chest', seg: 3, cap: ['none', 'none'] });
    if (i % 2 === 0) s.ball(e, [0.018 * D.u, 0.07 * D.u, 0.018 * D.u], { color: 0x3a2a1c, mat: 'fur', w: 'chest', seg: 5, rows: 4 });
    else s.slab(e, [e[0] + 0.06 * D.u, e[1] - 0.1 * D.u, e[2] - 0.1 * D.u], 0.004, 0.02 * D.u, { color: col, mat: 'cloth', w: 'chest', seg: 4, taper: 0.2 });
  }
};

/** Needle limbs arching from the back and glowing threads hanging from the fingers (Nachtweberin). o: { color, glow, limbs (per side) } */
PIECES.weaver = (k, o) => {
  const { s, D, J } = k;
  const col = o.color ?? 0x2c2739, glow = o.glow ?? 0xdcd6ff, surf = [0.4, 0, 0.75];
  const n = o.limbs ?? 3;
  for (const sd of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const b = [sd * D.sw * 0.35, D.shoulderY - (0.04 + i * 0.1) * D.u, -D.chestZ * 0.9];
      const up = 0.62 - i * 0.34, out = 0.5 + i * 0.16;
      const m = [b[0] + sd * out * 0.62 * D.u, b[1] + (0.42 + up * 0.4) * D.u, b[2] - 0.34 * D.u];
      const e = [b[0] + sd * out * 1.5 * D.u, b[1] + (up - 0.42) * D.u, b[2] + 0.08 * D.u];
      s.tube({ seg: 4, mat: 'leather', color: col, w: 'chest', cap: ['none', 'none'], axes: 'z', noise: 0.08,
        rings: [{ p: b, r: 0.028 * D.u }, { p: m, r: 0.02 * D.u }] });
      s.ball(m, 0.028 * D.u, { color: shade(col, 1.5), mat: 'leather', w: 'chest', seg: 5, rows: 4 });
      shard(s, m, e, 0.017 * D.u, { color: shade(col, 1.3), mat: 'bone', w: 'chest' });
      s.ball(e, [0.012 * D.u, 0.02 * D.u, 0.012 * D.u], { color: glow, mat: surf, w: 'chest', seg: 4, rows: 3, noise: 0 });
      ribbon(k, `thrB${sd > 0 ? 'L' : 'R'}${i}_`, 'chest', e, [0, -1, 0], (0.5 + 0.2 * i) * D.u, [1, 0, 0],
        { width: 0.004 * D.u, thick: 0.004 * D.u, color: glow, tip: shade(glow, 0.7), mat: surf, taper: 0, seg: 3, rows: 3, noise: 0,
          chain: { stiff: 24, damp: 3, drag: 0.14, sway: 0.05, minX: -1.2, maxX: 1.2, maxZ: 1 } });
    }
  }
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    const ax = J['upperArm' + S][0], wy = J['hand' + S][1];
    for (let i = 0; i < 3; i++) {
      const z = (i - 1) * 0.03 * D.hs, tipP = [ax - sd * 0.012 * D.hs, wy - 0.26 * D.hs, z * 1.6];
      s.rod([ax, wy - 0.085 * D.hs, z], tipP, 0.011 * D.hs, 0.003, { color: shade(col, 1.6), mat: 'skin', w: 'hand' + S, seg: 4, cap: ['none', 'round'] });
      ribbon(k, `thr${S}${i}_`, 'hand' + S, tipP, [0, -1, 0], (0.42 + 0.14 * i) * D.u, [1, 0, 0],
        { width: 0.004 * D.u, thick: 0.004 * D.u, color: glow, tip: shade(glow, 0.7), mat: surf, taper: 0, seg: 3, rows: 3, noise: 0,
          chain: { stiff: 24, damp: 3, drag: 0.14, sway: 0.05, minX: -1.4, maxX: 1.4, maxZ: 1.2 } });
    }
  }
};

/** Wide robe sleeves hanging from the forearms. o: { color, cuff } */
PIECES.bellsleeves = (k, o) => {
  const { s, D, J } = k, col = o.color ?? k.C.sleeve, u = D.u;
  for (const S of ['L', 'R']) {
    const ax = J['upperArm' + S][0], ey = J['foreArm' + S][1], wy = J['hand' + S][1];
    s.tube({ seg: 10, mat: o.mat ?? 'wool', color: col, inner: shade(col, 0.3), thick: 0.01, cap: ['none', 'none'], ripple: (th, t) => 0.05 * Math.sin(th * 6) * t, lift: (th, t) => (t > 0.9 ? 0.05 * u * Math.sin(th) : 0),
      rings: [{ p: [ax, ey + D.uaLen * 0.35, 0], r: D.uaR * 1.12, w: 'upperArm' + S }, { p: [ax, ey, -0.01 * u], r: D.elR * 1.6, w: { ['upperArm' + S]: 0.5, ['foreArm' + S]: 0.5 } }, { p: [ax, lerp(ey, wy, 0.55), -0.03 * u], rx: D.foR * 1.7, rz: D.foR * 2.3, w: 'foreArm' + S },
        { p: [ax, wy + 0.03 * u, -0.05 * u], rx: D.foR * 1.9, rz: D.foR * 2.9, w: 'foreArm' + S, c: shade(col, 0.85) }, { p: [ax, wy + 0.01 * u, -0.055 * u], rx: D.foR * 1.95, rz: D.foR * 3.0, w: 'foreArm' + S, c: o.cuff ?? shade(col, 0.6) }] });
  }
};

/**
 * Head of the ashen host: a fired-clay urn with narrow burning slits and embers smouldering in its open mouth.
 * o: { color, trim, glow, slits (count), tall (height factor), flare (width of the mouth), rim (height of the mouth), coals (count), handles }
 */
PIECES.urnhelm = (k, o) => {
  const { s } = k, { h, hy, w, d, zc } = k.head;
  const col = o.color ?? 0xa59c92, trim = o.trim ?? shade(col, 0.6), glow = o.glow ?? FAHL.ember, tall = o.tall ?? 1, flare = o.flare ?? 1, R = Math.max(w, d);
  const at = (y) => [0, hy + y * h * tall, zc], top = o.rim ?? 1.12;
  s.tube({ seg: 14, mat: 'stone', color: col, w: 'head', noise: 0.12, cap: ['flat', 'none'],
    rings: [{ p: at(-0.12), r: R * 0.62, c: trim }, { p: at(-0.04), r: R * 0.74, c: trim }, { p: at(0.08), r: R * 0.98 }, { p: at(0.42), r: R * 1.26, c: shade(col, 1.1) }, { p: at(0.7), r: R * 1.16 }, { p: at(0.9), r: R * 0.82, c: shade(col, 0.85) },
      { p: at(1.0), r: R * 0.8 * flare, c: trim }, { p: at(top), r: R * 1.08 * flare, c: shade(trim, 1.3) }, { p: at(top + 0.03), r: R * 0.9 * flare, c: shade(trim, 0.5) }, { p: at(top - 0.1), r: R * 0.6 * flare, c: 0x14100e }] });
  s.tube({ seg: 14, mat: 'metal', color: trim, w: 'head', cap: ['none', 'none'], rings: [{ p: at(0.69), r: R * 1.2 }, { p: at(0.75), r: R * 1.14 }] });
  const n = o.slits ?? 4;   // burning slits, the two in the middle are the gaze
  for (let i = 0; i < n; i++) {
    const a = FRONT + (i - (n - 1) / 2) * 0.42, mid = Math.abs(i - (n - 1) / 2) < 1, H = mid ? 0.13 : 0.075, r = R * 1.245, x = Math.cos(a) * r, z = zc + Math.sin(a) * r, y = hy + 0.44 * h * tall;
    s.ball([x, y, z], [w * 0.13, H * h * tall * 1.25, d * 0.06], { color: 0x120b08, mat: 'cloth', w: 'head', seg: 6, rows: 6, noise: 0, rot: [0, FRONT - a, 0] });
    s.ball([x * 1.02, y, zc + (z - zc) * 1.025], [w * 0.07, H * h * tall, d * 0.05], { color: mid ? mixColor(glow, 0xffe0a0, 0.45) : glow, mat: mid ? 'eyeglow' : 'glow', w: 'head', seg: 6, rows: 6, noise: 0, rot: [0, FRONT - a, 0] });
  }
  const rnd = makeRng(o.seed ?? 6), m = o.coals ?? 7;
  s.ball(at(top - 0.06), [R * 0.62 * flare, h * 0.08, R * 0.62 * flare], { color: glow, mat: [0.6, 0, 0.8], w: 'head', seg: 8, rows: 4, noise: 0.4 });
  for (let i = 0; i < m; i++) {
    const a = (i / m) * TAU, r = R * 0.45 * flare * (i ? 1 : 0), z = h * rnd.range(0.1, 0.18) * flare;
    facet(s, 'icosa', [Math.cos(a) * r, hy + (top + 0.02) * h * tall, zc + Math.sin(a) * r], z, [rnd(), rnd() * 3, rnd()], { color: i % 3 ? 0x3a2f2b : glow, mat: i % 3 ? 'stone' : [0.6, 0, 1.2], w: 'head' });
  }
  if (o.flames) for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU, r = i ? R * 0.42 * flare : 0, L = h * tall * (i ? rnd.range(0.35, 0.55) : 0.8), b = [Math.cos(a) * r, hy + top * h * tall, zc + Math.sin(a) * r];
    s.tube({ seg: 5, mat: [0.4, 0, 1.3], color: glow, w: 'head', noise: 0, cap: ['none', 'round'], rings: [{ p: b, r: h * 0.12, c: 0xffd890 }, { p: [b[0] * 1.15, b[1] + L * 0.45, b[2] - L * 0.06], r: h * 0.11 }, { p: [b[0] * 0.8, b[1] + L, b[2] - L * 0.22], r: 0.004, c: shade(glow, 0.5) }] });
  }
  if (o.handles) for (const sd of [1, -1]) {
    const pts = [[1.1, 0.28], [1.62, 0.42], [1.66, 0.72], [1.0, 0.8]].map(([x, y]) => ({ p: [sd * R * x, hy + y * h * tall, zc], r: h * 0.05 }));
    s.tube({ seg: 5, axes: 'z', mat: 'stone', color: trim, w: 'head', rings: pts });
  }
};

/** Hollow helm of the dusk guard: two tall half shells that stand apart, violet light burns in the gap. o: { color, trim, glow } */
PIECES.splithelm = (k, o) => {
  const { s } = k, { h, hy, w, d, zc } = k.head, col = o.color ?? k.C.metal, trim = o.trim ?? k.C.trim, glow = o.glow ?? FAHL.violet, R = Math.max(w, d);
  const rows = [[-0.16, 0.92, 0.1], [0.05, 1.12, 0.04], [0.4, 1.24, 0], [0.75, 1.16, -0.06], [1.02, 0.86, -0.2], [1.24, 0.5, -0.42], [1.42, 0.16, -0.7]];
  for (const sd of [1, -1]) {
    s.tube({ seg: 9, mat: 'metal', color: col, w: 'head', inner: 0x0e0b14, thick: 0.014, grad: [0.8, 1.2], arc: sd > 0 ? [-FRONT + 0.1, FRONT - 0.2] : [FRONT + 0.2, FRONT * 3 - 0.1],
      rings: rows.map(([y, r, cz], i) => ({ p: [sd * w * (0.06 + 0.05 * i), hy + y * h, zc + cz * d], rx: R * r, rz: R * r * 1.06 })) });
    s.tube({ seg: 4, mat: 'gold', color: trim, w: 'head', axes: 'x', cap: ['round', 'round'],
      rings: rows.map(([y, r, cz], i) => ({ p: [sd * (w * (0.06 + 0.05 * i) + R * r * Math.sin(0.2)), hy + y * h, zc + cz * d + R * r * 1.06 * Math.cos(0.2)], r: h * 0.022 })) });
  }
  s.tube({ seg: 6, sq: 3, mat: [0.5, 0, 1.15], color: glow, w: 'head', cap: ['round', 'round'], noise: 0.1,
    rings: rows.slice(0, 6).map(([y, r, cz], i) => ({ p: [0, hy + y * h, zc + cz * d + R * r * 0.62], rx: w * (0.1 + 0.02 * i), rz: R * r * 0.32, c: shade(glow, i === 2 ? 1.15 : 0.65) })) });
  s.ball([0, hy + h * 0.46, zc + R * 1.2], [w * 0.1, h * 0.15, d * 0.08], { color: 0xf2ecff, mat: 'eyeglow', w: 'head', seg: 6, rows: 6, noise: 0 });
};

/** Head of ice: a lower block and a tall leaning berg, light burns in the dark split between them. o: { size, lean, color, dark } */
PIECES.icehead = (k, o) => {
  const { s } = k, { h, hy, w, d, zc } = k.head, z = o.size ?? 1, col = o.color ?? FAHL.frost, deep = o.dark ?? FAHL.frostDeep, ice = [0.16, 0.08, 0.14], R = Math.max(w, d) * z, H = h * z, lean = (o.lean ?? 0.2) * H;
  s.tube({ seg: 6, mat: 'stone', color: 0x16303f, w: 'head', cap: ['flat', 'flat'], rings: [{ p: [0, hy - H * 0.1, zc], r: R * 0.95 }, { p: [lean * 0.6, hy + H * 0.7, zc], r: R * 0.98 }] });
  facet(s, 'dodeca', [0, hy + H * 0.1, zc + R * 0.12], [R * 1.42, H * 0.34, R * 1.36], [0.1, 0.4, 0], { color: mixColor(deep, col, 0.4), mat: ice, w: 'head' });
  const berg = [[0.1, 0.86, 0.0, 1.34, 0.36, 1.3, 0.75], [0.35, 1.12, -0.2, 0.95, 0.42, 0.95, 1], [-0.62, 0.98, -0.2, 0.7, 0.34, 0.75, 0.5], [0.85, 1.36, -0.32, 0.5, 0.5, 0.5, 0.9]];
  for (const [x, y, zz, rx, ry, rz, m] of berg) facet(s, 'dodeca', [x * R * 0.5 + y * lean, hy + y * H, zc + zz * R], [rx * R, ry * H, rz * R], [0.15, x * 2 + 0.3, -(o.lean ?? 0.2)], { color: mixColor(deep, mixColor(col, 0xffffff, 0.45), m), mat: ice, w: 'head' });
  shard(s, [lean * 1.3, hy + H * 1.3, zc - R * 0.3], [lean * 2.4, hy + H * 1.95, zc - R * 0.75], R * 0.36, { color: 0xeaf7ff, mat: ice, w: 'head' });
  for (const [x, r] of [[-0.46, 0.8], [0.4, 1.25]]) {
    s.ball([lean * 0.5 + x * R, hy + H * 0.47, zc + R * 1.02 * Math.sqrt(1 - x * x)], [R * 0.24 * r, H * 0.06 * r, R * 0.1], { color: o.eye ?? FAHL.eye, mat: 'eyeglow', w: 'head', seg: 6, rows: 4, noise: 0, rot: [0, x, 0] });
  }
};

/** A small cold sun that shines behind ribs of ice in the chest (Frostkoloss). o: { color, rib } */
PIECES.swallowedsun = (k, o) => {
  const { s, D } = k, u = D.u, y = lerp(D.spineY, D.chestY, 0.75), t = k.torsoAt(y), w = { chest: 0.6, spine: 0.4 }, rib = o.rib ?? 0xdff4ff, col = o.color ?? 0xffd9a0;
  s.ball([0, y, t.cz + t.rz * 0.86], [t.rx * 0.6, t.rx * 0.6, t.rz * 0.3], { color: col, mat: [0.5, 0, 1.0], w, seg: 10, rows: 6, noise: 0.08,
    colorFn: (x, yy) => mixColor(shade(col, 0.4), col, clamp01(1.25 - Math.hypot(x, yy - y) / (t.rx * 0.6))) });
  for (const sd of [1, -1]) for (let i = 0; i < 3; i++) {
    const yy = y + (1 - i) * 0.1 * u;
    s.tube({ seg: 5, axes: 'yz', mat: [0.18, 0.1, 0.25], color: rib, w, cap: ['round', 'round'], noise: 0.12,
      rings: [{ p: [sd * t.rx * 1.02, yy + 0.05 * u, t.cz + t.rz * 0.3], r: 0.05 * u }, { p: [sd * t.rx * 0.72, yy + 0.01 * u, t.cz + t.rz * 1.12], r: 0.04 * u }, { p: [sd * t.rx * 0.16, yy - 0.05 * u, t.cz + t.rz * 1.32], r: 0.01 * u }] });
  }
};

/** Bristling soot coat with glowing tips, one big and one small ember eye, jagged glowing grin (Rußling). o: { color, tip, count, length } */
PIECES.sootcoat = (k, o) => {
  const { s, D } = k, { h, hy, w, d, zc } = k.head, rnd = makeRng(o.seed ?? 3), col = o.color ?? 0x57504c, tip = o.tip ?? 0xff8a30, L0 = (o.length ?? 0.24) * D.u;
  const bristle = (p, dir, L, w0, hot) => {
    const l = Math.hypot(...dir), e = p.map((v, i) => v + (dir[i] / l) * L), m = p.map((v, i) => lerp(v, e[i], 0.68));
    s.tube({ seg: 4, mat: 'fur', color: shade(col, rnd.range(0.7, 1.15)), w: w0, cap: ['none', 'round'], axes: Math.abs(dir[1]) / l > 0.6 ? 'xz' : Math.abs(dir[2]) > Math.abs(dir[0]) ? 'xy' : 'zy', noise: 0.15,
      rings: [{ p, r: L * 0.17 }, { p: m, r: L * 0.09 }, { p: e, r: L * 0.02, c: hot ? tip : undefined, m: hot ? 'glow' : undefined }] });
  };
  const face = (th, y, rx, ry, c, mat, r = 1) => { const a = FRONT + th, e = Math.sqrt(Math.max(0, 1 - Math.pow((y - 0.45) / 0.62, 2))); s.ball([Math.cos(a) * w * e * r, hy + y * h, zc + Math.sin(a) * d * e * r], [rx * w, ry * h, d * 0.12], { color: c, mat, w: 'head', seg: 8, rows: 6, noise: 0, rot: [0, -th, 0] }); };
  face(0.42, 0.52, 0.4, 0.2, 0x1a1210, 'cloth'); face(0.42, 0.52, 0.29, 0.145, 0xffc060, 'eyeglow', 1.06);
  face(-0.5, 0.6, 0.22, 0.11, 0x1a1210, 'cloth'); face(-0.5, 0.6, 0.14, 0.07, tip, 'eyeglow', 1.06);
  for (let i = -3; i <= 3; i++) face(i * 0.2 - 0.05, 0.2 + 0.012 * i * i, 0.1, i % 2 ? 0.075 : 0.035, 0xff9a40, [0.5, 0, 0.8], 1.04);
  for (let i = 0; i < (o.count ?? 34); i++) {
    const y = lerp(0.35, 1.02, rnd()), a = -FRONT + rnd.range(-1.75, 1.75) * (y > 0.75 ? 1.7 : 1), r = Math.sqrt(Math.max(0, 1 - Math.pow((y - 0.45) / 0.62, 2))), dir = [Math.cos(a) * r, 0.35 + y * 0.5, Math.sin(a) * r];
    bristle([Math.cos(a) * w * r * 0.92, hy + y * h, zc + Math.sin(a) * d * r * 0.92], dir, L0 * rnd.range(0.8, 1.35), 'head', i % 2 === 0);
  }
  for (let i = 0; i < 14; i++) {
    const y = lerp(D.legLen + 0.02, D.shoulderY, rnd()), a = -FRONT + rnd.range(-1.5, 1.5), t = k.torsoAt(y);
    bristle([Math.cos(a) * t.rx * 0.95, y, t.cz + Math.sin(a) * t.rz * 0.95], [Math.cos(a), 0.3, Math.sin(a)], L0 * rnd.range(0.8, 1.2), t.w, i % 3 === 0);
  }
};

/** Wide mouth like a rotten hollow trunk: under jaw with root teeth, dim glow in the throat (Moorschrat). o: { bark, glow } */
PIECES.bogmaw = (k, o) => {
  const { s, D, J } = k, { h, hy, w, d, zc } = k.head, bark = o.bark ?? 0x8a7458, glow = o.glow ?? 0xb9e07a, rnd = makeRng(12);
  s.tube({ seg: 10, mat: 'wood', color: bark, w: 'head', arc: [FRONT - 1.5, FRONT + 1.5], inner: 0x1a120c, thick: 0.03, noise: 0.16,
    rings: [{ p: [0, hy - h * 0.3, zc + d * 0.2], rx: w * 1.0, rz: d * 1.0, c: shade(bark, 0.7) }, { p: [0, hy - h * 0.12, zc + d * 0.3], rx: w * 1.7, rz: d * 1.5 }, { p: [0, hy + h * 0.14, zc + d * 0.3], rx: w * 1.85, rz: d * 1.62, c: shade(bark, 1.15) }] });
  s.ball([0, hy + h * 0.1, zc + d * 0.7], [w * 1.2, h * 0.13, d * 0.7], { color: glow, mat: [0.6, 0, 0.5], w: 'head', seg: 8, rows: 5, noise: 0.3 });
  for (let i = 0; i < 9; i++) {
    const a = FRONT + (i - 4) * 0.3, b = [Math.cos(a) * w * 1.76, hy + h * 0.1, zc + d * 0.3 + Math.sin(a) * d * 1.54], L = h * rnd.range(0.16, 0.34);
    shard(s, b, [b[0] * 0.97, b[1] + L, b[2] - 0.01], h * 0.06, { color: 0xb8a884, mat: 'wood', w: 'head' });
  }
  // stump feet hide the humanoid ones
  for (const S of ['L', 'R']) {
    const hx = J['thigh' + S][0], fl = D.footLen;
    s.tube({ seg: 8, level: true, mat: 'wood', color: bark, w: 'foot' + S, noise: 0.18, cap: ['none', 'flat'], ripple: (th, t) => 0.16 * Math.sin(th * 5) * t, rings: [{ p: [hx, D.kneeY, 0], r: D.knR * 1.3, w: 'shin' + S }, { p: [hx, lerp(D.ankleY, D.kneeY, 0.4), 0], r: D.anR * 2.1, w: 'shin' + S }, { p: [hx, D.ankleY, fl * 0.2], rx: fl * 0.44, rz: fl * 0.62 }, { p: [hx, 0.012, fl * 0.42], rx: fl * 0.56, rz: fl * 0.98, c: shade(bark, 0.6) }] });
  }
};

/** Pale lacquer mask over half of the face with a single lit eye. o: { color, glow, side } */
PIECES.halfmask = (k, o) => {
  const { s } = k, { h, hy, w, d, zc, at } = k.head, col = o.color ?? 0xd8d0e8, sd = o.side === 'L' ? 1 : -1;
  s.tube({ seg: 7, mat: [0.35, 0.05, 0], color: col, w: 'head', inner: shade(col, 0.3), thick: 0.008, noise: 0.05, arc: sd > 0 ? [FRONT - 1.35, FRONT + 0.12] : [FRONT - 0.12, FRONT + 1.35],
    rings: [[-0.06, 0.55], [0.12, 0.98], [0.34, 1.07], [0.6, 1.1], [0.82, 1.06], [0.95, 0.9]].map(([y, f]) => { const c = at(Math.max(0, Math.min(y, 0.94))); return { p: [0, hy + y * h, c.cz + 0.003], rx: c.rx * f + 0.007, rz: c.rz * f + 0.009 }; }) });
  s.ball([sd * w * 0.44, hy + h * 0.5, zc + d * 0.98], [w * 0.2, h * 0.026, d * 0.09], { color: o.glow ?? 0xe8dcff, mat: 'eyeglow', w: 'head', seg: 6, rows: 4, noise: 0, rot: [0, sd * 0.42, sd * 0.22] });
};

/** Extra pairs of small glowing eyes on the face (veiled or masked things). o: { color, rows: [[dy, dx, size], …] } */
PIECES.manyeyes = (k, o) => {
  const { s } = k;
  const { h, w, d, zc, eyeY } = k.head;
  const col = o.color ?? FAHL.eye;
  for (const [dy, dx, r] of o.rows ?? [[0.0, 0.42, 1], [0.1, 0.2, 0.7], [-0.09, 0.24, 0.6]]) {
    for (const sd of [1, -1]) {
      const x = sd * w * dx, z = zc + d * Math.sqrt(Math.max(0.05, 1 - dx * dx)) * 1.0;
      s.ball([x, eyeY + dy * h, z], [w * 0.1 * r, h * 0.035 * r, d * 0.05], { color: col, mat: 'eyeglow', w: 'head', seg: 6, rows: 4, noise: 0, rot: [0, sd * 0.38, 0] });
    }
  }
};

/** Burnt banner on a pole strapped to the back (Aschenvogt). Adds a cloth chain. o: { color, ember, height } */
PIECES.banner = (k, o) => {
  const { s, D } = k;
  const col = o.color ?? 0x8a4a34, ember = o.ember ?? FAHL.ember, x = -D.sw * 0.3, z = -D.chestZ - 0.07 * D.u;
  const yT = D.H + (o.height ?? 0.75) * D.u, yB = D.spineY - 0.05;
  s.rod([x, yB, z], [x, yT, z - 0.03], 0.016 * D.u, 0.013 * D.u, { color: 0x2a221c, mat: 'wood', w: 'chest', seg: 5 });
  shard(s, [x, yT, z - 0.03], [x, yT + 0.16 * D.u, z - 0.03], 0.03 * D.u, { color: 0x4a4a50, mat: 'metal', w: 'chest' });
  const half = 0.3 * D.u, yC = yT - 0.05 * D.u;
  s.rod([x - half, yC, z - 0.035], [x + half, yC, z - 0.035], 0.012 * D.u, 0.012 * D.u, { color: 0x2a221c, mat: 'wood', w: 'chest', seg: 4, axes: 'zy' });
  const len = 0.95 * D.u, nb = 3, pts = [];
  for (let i = 0; i < nb; i++) pts.push([x, yC - (i / nb) * len, z - 0.04]);
  const names = k.chain('banner', 'chest', pts, { stiff: 34, damp: 4.5, drag: 0.13, sway: 0.06, swayFreq: 1.2, restX: 0.06, minX: -0.6, maxX: 1.3, maxZ: 0.5 });
  const piv = pts.map((_, i) => (i / nb) * len), rows = 6, rings = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    rings.push({ p: [x, yC - t * len, z - 0.04 - 0.02 * t], rx: half * (1 - 0.12 * t), rz: 0.006, w: chainWeights(t * len, piv, names, 'chest'),
      c: t > 0.86 ? mixColor(col, ember, 0.75) : mixColor(col, 0x1c1412, t * 0.6), m: t > 0.86 ? 'glow' : undefined });
  }
  s.tube({ seg: 8, sq: 6, mat: 'wool', color: col, rings, cap: ['flat', 'flat'], noise: 0.14, ripple: (th, t) => (t > 0.7 ? Math.sin(th * 9) * 0.5 * (t - 0.7) : 0) });
  // emblem: a hollow ring (the dead sun of Aldenthal)
  const ring = [];
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * TAU; ring.push({ p: [x + Math.cos(a) * 0.11 * D.u, yC - 0.3 * len + Math.sin(a) * 0.11 * D.u, z - 0.052], r: 0.014 * D.u }); }
  s.tube({ seg: 4, axes: 'z', mat: 'cloth', color: 0x8a7a66, rings: ring, cap: ['none', 'none'], w: chainWeights(0.3 * len, piv, names, 'chest') });
};

// ---------------------------------------------------------------------------------------------------------------------
// Weapons and carried gear (weapon space: grip at the origin, length +Y, edge/front +Z)
// ---------------------------------------------------------------------------------------------------------------------
const GEAR = {};

/** Blade of jagged ice frozen onto a hilt (Frostgänger). */
GEAR.icicle = {
  tilt: 0.5, hold: 'sword', slot: 'handR', stow: null,
  tip: (o) => [0, 0.08 + (o.length ?? 0.95), 0],
  emit(s, o) {
    const L = o.length ?? 0.95, col = o.color ?? FAHL.frost, ice = [0.15, 0.15, 0.45];
    s.rod([0, -0.1, 0], [0, 0.08, 0], 0.015, 0.014, { color: 0x2a2a30, mat: 'leather', seg: 5 });
    facet(s, 'icosa', [0, 0.09, 0], [0.05, 0.035, 0.06], [0.3, 0.5, 0], { color: FAHL.frostDeep, mat: ice });
    s.tube({ seg: 4, mat: ice, color: col, cap: ['flat', 'flat'], noise: 0.1,
      rings: [{ p: [0, 0.08, 0], rx: 0.016, rz: 0.04, c: FAHL.frostDeep }, { p: [0, 0.08 + L * 0.25, 0.01], rx: 0.02, rz: 0.058 }, { p: [0, 0.08 + L * 0.5, -0.008], rx: 0.015, rz: 0.04 },
        { p: [0, 0.08 + L * 0.72, 0.012], rx: 0.013, rz: 0.046 }, { p: [0, 0.08 + L, 0], rx: 0.002, rz: 0.004, c: 0xffffff }] });
    shard(s, [0, 0.08 + L * 0.3, 0.04], [0, 0.08 + L * 0.5, 0.11], 0.014, { color: col, mat: ice });
    shard(s, [0, 0.08 + L * 0.55, -0.03], [0, 0.08 + L * 0.7, -0.09], 0.012, { color: col, mat: ice });
  },
};

/** Halberd of the Dämmergarde: long haft, crescent blade, back spike, glowing inlay. */
GEAR.halberd = {
  hold: POLE_HOLD, slot: 'handR', stow: null,
  tip: (o) => [0, (o.length ?? 2.3) * 0.58 + 0.3, 0],
  emit(s, o) {
    const L = o.length ?? 2.3, top = L * 0.58, col = o.color ?? 0xa3a2c0, glow = o.glow ?? FAHL.violet;
    s.rod([0, top - L, 0], [0, top, 0], 0.017, 0.016, { color: o.haft ?? 0x6a5c66, mat: 'wood', seg: 5, grad: [0.8, 1.1] });
    s.tube({ seg: 4, mat: 'steel', color: col, cap: ['flat', 'flat'], rings: [{ p: [0, top - 0.02, 0], rx: 0.012, rz: 0.02 }, { p: [0, top + 0.1, 0], rx: 0.011, rz: 0.03 }, { p: [0, top + 0.32, 0], rx: 0.001, rz: 0.003, c: shade(col, 1.6) }] });
    s.tube({ seg: 6, axes: 'xy', mat: 'steel', color: col, cap: ['flat', 'flat'], sq: 2.6, noise: 0.05,
      rings: [{ p: [0, top - 0.06, 0.01], rx: 0.014, rz: 0.05 }, { p: [0, top - 0.07, 0.09], rx: 0.009, rz: 0.1 }, { p: [0, top - 0.08, 0.2], rx: 0.0015, rz: 0.17, c: shade(col, 1.7) }] });
    shard(s, [0, top - 0.06, -0.01], [0, top - 0.1, -0.16], 0.022, { color: col, mat: 'steel' });
    for (const sd of [1, -1]) s.slab([sd * 0.011, top - 0.14, 0.1], [sd * 0.011, top - 0.01, 0.1], 0.003, 0.012, { color: glow, mat: 'glow', noise: 0, seg: 4 });
    s.ball([0, top - L, 0], [0.02, 0.035, 0.02], { color: col, mat: 'steel', seg: 5, rows: 4 });
  },
};

/** Great flanged mace with a smouldering core (Aschenvogt). */
GEAR.mace = {
  tilt: 0.4, hold: 'club', slot: 'handR', stow: null,
  tip: (o) => [0, (o.length ?? 1.25) * 0.8, 0],
  emit(s, o) {
    const L = o.length ?? 1.25, top = L * 0.78, col = o.color ?? 0x6c6c74, glow = o.glow ?? FAHL.ember;
    s.rod([0, top - L, 0], [0, top, 0], 0.019, 0.017, { color: 0x3c3634, mat: 'metal', seg: 5 });
    s.rod([0, -0.1, 0], [0, 0.1, 0], 0.023, 0.023, { color: 0x1c1614, mat: 'leather', seg: 5, cap: ['flat', 'flat'] });
    s.ball([0, top, 0], [0.05, 0.085, 0.05], { color: glow, mat: [0.5, 0, 1.3], seg: 6, rows: 5, noise: 0.25 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU, cs = Math.cos(a), sn = Math.sin(a);
      s.tube({ seg: 4, mat: 'metal', color: col, cap: ['flat', 'flat'], noise: 0.08, axes: [[cs, 0, sn], [-sn, 0, cs]],
        rings: [{ p: [cs * 0.03, top - 0.13, sn * 0.03], rx: 0.02, rz: 0.008 }, { p: [cs * 0.075, top - 0.02, sn * 0.075], rx: 0.055, rz: 0.009 },
          { p: [cs * 0.07, top + 0.07, sn * 0.07], rx: 0.045, rz: 0.008 }, { p: [cs * 0.02, top + 0.14, sn * 0.02], rx: 0.012, rz: 0.006 }] });
    }
    shard(s, [0, top + 0.1, 0], [0, top + 0.26, 0], 0.022, { color: col, mat: 'metal' });
  },
};

/** Frozen stone pillar swung as a maul (Frostkoloss). */
GEAR.icemaul = {
  tilt: 0.4, hold: 'club', slot: 'handR', stow: null,
  tip: (o) => [0, 1.02 * (o.length ?? 1), 0],
  emit(s, o) {
    const k = o.length ?? 1, ice = [0.15, 0.12, 0.38];
    s.rod([0, -0.22, 0], [0, 0.6 * k, 0], 0.036, 0.042, { color: 0x4a4038, mat: 'wood', seg: 6, noise: 0.14 });
    s.tube({ seg: 6, mat: 'stone', color: 0x7a8088, cap: ['flat', 'flat'], noise: 0.14, sq: 3,
      rings: [{ p: [0, 0.55 * k, 0], r: 0.09 }, { p: [0, 0.7 * k, 0.01], r: 0.12 }, { p: [0, 0.95 * k, 0], r: 0.115 }, { p: [0, 1.02 * k, 0], r: 0.09 }] });
    const rnd = makeRng(41);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU, y = lerp(0.62, 1.0, rnd()) * k, L = 0.1 + 0.12 * rnd();
      shard(s, [Math.cos(a) * 0.09, y, Math.sin(a) * 0.09], [Math.cos(a) * (0.1 + L), y + rnd.range(-0.05, 0.1), Math.sin(a) * (0.1 + L)], 0.04,
        { color: mixColor(FAHL.frostDeep, FAHL.frost, rnd()), mat: ice, axes: Math.abs(Math.cos(a)) > 0.7 ? 'zy' : 'xy' });
    }
    facet(s, 'icosa', [0, 1.02 * k, 0], [0.1, 0.09, 0.1], [0.4, 0.2, 0.3], { color: FAHL.frost, mat: ice });
  },
};

let registered = false;
/** Add the creature outfit pieces and weapons to the shared registries (idempotent). */
export function registerParts() {
  if (registered) return;
  registered = true;
  for (const name in PIECES) registerOutfit(name, PIECES[name]);
  for (const id in GEAR) registerWeapon(id, GEAR[id]);
}
