// Outfit pieces of the party: Sylwen's leaf-scale cape, Dagna's forge apron, Kael's officer's coat and Milo's oil
// bandolier. Importing this module registers them; characters.js holds the specs that use them.
import { registerOutfit, shade, mixColor, onTorso, runeDiamond } from '../rig.js';
import { TAU, clamp01, lerp, makeRng } from '../../core/util.js';

const FRONT = Math.PI / 2;

/** Overlapping leaf scales over one shoulder, falling to the elbow. o: { side, colors: [inner, outer], rows, vein } */
registerOutfit('leafcape', (k, o) => {
  const { s, D, J } = k;
  const S = o.side ?? 'L', sd = S === 'L' ? 1 : -1, u = D.u, rnd = makeRng(o.seed ?? 5);
  const [c0, c1] = o.colors ?? [0x8a4a26, 0x7a8a4a], p = J['upperArm' + S], rows = o.rows ?? 5;
  for (let r = rows - 1; r >= 0; r--) {
    const t = r / (rows - 1), n = 4 + r;
    for (let i = 0; i < n; i++) {
      const a = lerp(-1.75, 1.75, (i + 0.5) / n) + (r % 2 ? 0.12 : -0.05), cs = Math.cos(a), sn = Math.sin(a);
      const R = D.uaR * lerp(0.7, 2.05, Math.sqrt(t)), y = p[1] + D.uaR * lerp(1.25, -1.9, t);
      const b = [p[0] + sd * (cs * R - D.uaR * 0.5 * (1 - t)), y, sn * R * 1.12];
      const L = 0.125 * u * lerp(0.85, 1.15, rnd()), out = lerp(0.75, 0.28, t);
      const e = [b[0] + sd * cs * L * out, b[1] - L, b[2] + sn * L * out];
      const c = mixColor(c0, c1, clamp01(t * 0.8 + rnd.range(-0.2, 0.3)));
      const w = t < 0.35 ? { chest: 0.35, ['shoulder' + S]: 0.4, ['upperArm' + S]: 0.25 } : { ['shoulder' + S]: 0.3, ['upperArm' + S]: 0.7 };
      const at = (f) => [lerp(b[0], e[0], f), lerp(b[1], e[1], f), lerp(b[2], e[2], f)];
      s.tube({ seg: 4, sq: 2, mat: 'leather', color: c, w, cap: ['flat', 'flat'], noise: 0.08, axes: [[-sn, 0, sd * cs], [sd * cs, 0.4, sn]],
        rings: [{ p: at(0), rx: 0.022 * u, rz: 0.008 }, { p: at(0.4), rx: 0.05 * u, rz: 0.014 }, { p: at(1), rx: 0.003, rz: 0.004, c: shade(c, 1.5) }] });
    }
  }
  if (o.vein != null) s.ball([p[0] - sd * D.sw * 0.42, D.shoulderY + 0.035 * u, D.chestZ * 0.8], [0.03 * u, 0.036 * u, 0.016 * u], { color: o.vein, mat: 'gem', w: 'chest', seg: 6, rows: 5, noise: 0 });
});

/** Forge apron of riveted rune plates over chest, belly and thighs. o: { color (leather), plate, rune, trim } */
registerOutfit('runeapron', (k, o) => {
  const { s, D } = k;
  const u = D.u, plate = o.plate ?? 0x8b8e96, trim = o.trim ?? 0xb8862f;
  const yT = D.shoulderY - 0.02 * u, yB = D.legLen - 0.42 * (D.legLen - D.ankleY);
  const rings = [];
  for (let i = 0; i <= 5; i++) {
    const y = lerp(yT, yB, i / 5), t = y > D.legLen ? k.torsoAt(y) : { rx: D.pelvisX, rz: D.pelvisZ, cz: 0, w: 'hips' };
    rings.push({ p: [0, y, t.cz], rx: t.rx + 0.018 * u, rz: t.rz + (0.02 + 0.012 * i) * u, w: t.w });
  }
  s.tube({ seg: 8, mat: 'leather', color: o.color ?? 0x5a3a26, arc: [FRONT - 1.0, FRONT + 1.0], rings, inner: 0x2a1a12, grad: [1.05, 0.8] });
  // plates: three rows, each a bent metal tile with a bright lower edge and (centre) a rune
  const rows = [[0.05, 0.3, 0.72], [0.34, 0.6, 0.86], [0.64, 0.95, 0.94]];
  rows.forEach(([a0, a1, half], r) => {
    const tile = (th0, th1, lift, rune) => {
      const y1 = lerp(yT, yB, a0), y0 = lerp(yT, yB, a1);
      const at = (y, i) => { const t = y > D.legLen ? k.torsoAt(y) : { rx: D.pelvisX, rz: D.pelvisZ, cz: 0, w: 'hips' }; return { p: [0, y, t.cz], rx: t.rx + (0.03 + lift) * u, rz: t.rz + (0.034 + lift + 0.012 * r + 0.008 * i) * u, w: t.w }; };
      s.tube({ seg: 3, mat: 'metal', color: plate, arc: [FRONT + th0, FRONT + th1], inner: shade(plate, 0.4), thick: 0.01,
        rings: [{ ...at(y1, 0), c: shade(plate, 0.85) }, { ...at(lerp(y1, y0, 0.82), 1), c: shade(plate, 1.1) }, { ...at(lerp(y1, y0, 0.84), 1.4), c: trim, m: 'gold' }, { ...at(y0, 1.4), c: trim, m: 'gold' }] });
      if (rune) { const g = at(lerp(y1, y0, 0.44), 1); runeDiamond(s, [0, g.p[1], g.p[2] + g.rz + 0.008], 0.036 * u, 0.044 * u, 0.0075 * u, o.rune ?? 0x6ccfff, g.w); }
    };
    tile(-half, -0.27, 0, false); tile(0.27, half, 0, false); tile(-0.3, 0.3, 0.014, true);
  });
  for (const sd of [1, -1]) {   // shoulder straps
    const a = onTorso(k, yT - 0.01, FRONT - sd * 0.62, 0.02), b = onTorso(k, yT - 0.02, -FRONT + sd * 0.62, 0.012);
    s.tube({ seg: 4, sq: 4, mat: 'leather', color: o.color ?? 0x5a3a26, axes: 'x', w: 'chest', cap: ['flat', 'flat'],
      rings: [{ p: a.p, rx: 0.03 * u, rz: 0.009 }, { p: [sd * D.sw * 0.5, D.shoulderY + 0.036 * u, 0], rx: 0.03 * u, rz: 0.009 }, { p: b.p, rx: 0.03 * u, rz: 0.009 }] });
  }
});

/** Officer's coat above the belt: crossed breast panel, two button rows, turned lapels, stand collar. o: { color, facing, button } */
registerOutfit('coat', (k, o) => {
  const { s, D } = k;
  const u = D.u, col = o.color ?? 0x5b6f8a, face = o.facing ?? 0xb9a98a, btn = o.button ?? 0xc9a24a;
  const y0 = lerp(D.legLen, D.spineY, 0.6), y1 = D.shoulderY - 0.015 * u;
  const ring = (y, off, extra) => { const t = k.torsoAt(y); return { p: [0, y, t.cz], rx: t.rx + off * u, rz: t.rz + off * u, w: t.w, ...extra }; };
  s.tube({ seg: 12, mat: 'wool', color: col, cap: ['none', 'none'], grad: [0.85, 1.05], rings: [ring(y0, 0.018), ring(lerp(y0, y1, 0.4), 0.02), ring(lerp(y0, y1, 0.75), 0.024), ring(y1, 0.018), ring(lerp(y1, D.neckBaseY, 0.6), 0.012)] });
  // overlapping breast panel, off-centre, with a pale edge
  s.tube({ seg: 6, mat: 'wool', color: shade(col, 1.18), inner: shade(col, 0.5), thick: 0.012, rings: [0, 0.3, 0.6, 0.86].map((t) => ring(lerp(y0, y1, t), 0.034, { a: [FRONT - 0.5 - 0.12 * t, FRONT + 0.34 + 0.3 * t] })) });
  s.tube({ seg: 2, mat: 'cloth', color: face, inner: shade(face, 0.6), thick: 0.01, rings: [0, 0.3, 0.6, 0.86].map((t) => ring(lerp(y0, y1, t), 0.037, { a: [FRONT + 0.27 + 0.3 * t, FRONT + 0.35 + 0.3 * t] })) });
  for (const [off, k1] of [[-0.36, -0.08], [0.18, 0.26]]) for (let i = 0; i < 3; i++) {
    const t = 0.14 + i * 0.25, a = onTorso(k, lerp(y0, y1, t), FRONT + off + k1 * t, 0.042 * u);
    s.ball(a.p, [0.013 * u, 0.013 * u, 0.008 * u], { color: btn, mat: 'gold', w: a.w, seg: 6, rows: 4 });
  }
  for (const sd of [1, -1]) {   // lapels folded outwards
    const a = onTorso(k, D.shoulderY + 0.01 * u, FRONT - sd * 0.6, 0.02 * u), b = onTorso(k, lerp(y0, y1, 0.7), FRONT - sd * 0.5, 0.045 * u), c = onTorso(k, lerp(y0, y1, 0.5), FRONT - sd * 0.12, 0.05 * u);
    s.tube({ seg: 4, sq: 2, mat: 'wool', color: face, axes: 'x', cap: ['flat', 'flat'], rings: [{ p: a.p, rx: 0.02 * u, rz: 0.008 * u, w: 'chest' }, { p: b.p, rx: 0.044 * u, rz: 0.009 * u, w: b.w }, { p: c.p, rx: 0.004 * u, rz: 0.006 * u, w: c.w }] });
  }
  const collar = [];
  for (const [y, r, kk] of [[-0.012, 1.42, 0.8], [0.045, 1.5, 1], [0.085, 1.72, 1.25]]) collar.push({ p: [0, D.neckBaseY + y * u, 0], rx: D.neckR * r, rz: D.neckR * r, w: { chest: 0.6, neck: 0.4 }, c: shade(col, kk) });
  s.tube({ seg: 10, mat: 'wool', color: col, arc: [FRONT + 0.5, FRONT + TAU - 0.5], rings: collar, inner: face, thick: 0.014 });
});

/** Turned-back cuffs. o: { color } */
registerOutfit('cuffs', (k, o) => {
  const { s, D, J } = k;
  for (const S of ['L', 'R']) {
    if (o.side && o.side !== S) continue;
    const ax = J['upperArm' + S][0], wy = J['hand' + S][1];
    s.tube({ seg: 8, mat: 'wool', color: o.color, cap: ['none', 'flat'], w: 'foreArm' + S,
      rings: [{ p: [ax, wy + D.faLen * 0.34, 0], r: D.foR * 1.5 }, { p: [ax, wy + D.faLen * 0.3, 0], r: D.foR * 1.55 }, { p: [ax, wy + D.faLen * 0.06, 0], r: D.wrR * 1.62, c: shade(o.color, 0.8) }] });
  }
});

/** Bandolier with vials of lamp oil and a coil of wick. o: { color, oil, side } */
registerOutfit('oilbelt', (k, o) => {
  const { s, D } = k;
  const sd = o.side === 'L' ? 1 : -1, u = D.u, n = 5, col = o.color ?? 0x5a3c24;
  const at = (t, off) => onTorso(k, lerp(D.shoulderY - 0.03 * u, lerp(D.legLen, D.spineY, 0.7), t), FRONT + sd * lerp(-0.85, 0.95, t), off);
  s.tube({ seg: 4, sq: 4, mat: 'leather', color: col, axes: 'z', cap: ['round', 'round'], rings: [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => { const a = at(t, 0.024 * u); return { p: a.p, rx: 0.012 * u, rz: 0.03 * u, w: a.w }; }) });
  for (let i = 0; i < n; i++) {
    const a = at(0.12 + i * 0.17, 0.045 * u), h = 0.036 * u;
    s.rod([a.p[0], a.p[1] - h, a.p[2]], [a.p[0], a.p[1] + h * 0.6, a.p[2]], 0.017 * u, 0.015 * u, { color: o.oil ?? 0xe8952e, mat: [0.15, 0, i % 2 ? 0.55 : 0.3], w: a.w, seg: 6, noise: 0.05 });
    s.rod([a.p[0], a.p[1] + h * 0.7, a.p[2]], [a.p[0], a.p[1] + h * 1.1, a.p[2]], 0.01 * u, 0.012 * u, { color: 0xc9b088, mat: 'wood', w: a.w, seg: 5 });
  }
});

/** Thistle bloom pinned to the breast. o: { side, color } */
registerOutfit('thistle', (k, o) => {
  const { s, D } = k;
  const sd = o.side === 'L' ? 1 : -1, u = D.u, a = onTorso(k, D.shoulderY - 0.03 * u, FRONT - sd * 0.66, 0.05 * u), [x, y, z] = a.p;
  s.ball([x, y, z], [0.028 * u, 0.03 * u, 0.026 * u], { color: 0x6f8a4c, mat: 'cloth', w: 'chest', seg: 6, rows: 5, noise: 0.2 });
  for (let i = 0; i < 7; i++) {
    const t = (i / 7) * TAU, r = i ? 0.026 : 0;
    s.rod([x + Math.cos(t) * r * 0.5 * u, y + 0.016 * u, z + Math.sin(t) * r * 0.5 * u], [x + Math.cos(t) * r * 1.3 * u, y + 0.068 * u, z + Math.sin(t) * r * 1.3 * u + 0.012 * u], 0.012 * u, 0.006 * u, { color: i % 2 ? 0xb06ad0 : 0x8f4fb8, mat: 'cloth', w: 'chest', seg: 4 });
  }
});
