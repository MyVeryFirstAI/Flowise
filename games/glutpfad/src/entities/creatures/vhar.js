// Vhar, the fallen lamp warden: a tall, tired man in ash-worn warden's robes, broken lamp chains over his shoulders, a
// lantern that no longer burns on his staff-blade and a dark eclipse hanging behind him. As he lets go of himself the eclipse
// grows, a broken ring of dusk opens around it and the robes dissolve from the hem upwards into a night full of cold stars.
import { registerOutfit, shade, mixColor, onTorso, onHead, chainWeights } from '../rig.js';
import { registerWeapon } from '../weapons.js';
import { HUMANOID } from '../anim.js';
import { TAU, damp, lerp, makeRng } from '../../core/util.js';
import { POLE_HOLD, registerCreatureHumanoid } from './kit.js';
import { EXTRA, floatClips } from './clips.js';
import { ribbon, shard } from './parts.js';

const FRONT = Math.PI / 2;
const COLD = 0xdfe9ff, ROBE = 0x8f8b90, ROBE_DARK = 0x66636c, CHAIN = 0x7c746a, BRASS = 0x9a7c48;

const PIECES = {
  /** Eclipse behind and above one shoulder on bone 'halo': black disc with an uneven, thin limb of light; bone 'haloring' carries the broken ring. */
  darkhalo(k, o) {
    const { s } = k, { h, hy, zc, d } = k.head, c = [h * 0.42, hy + h * 0.8, zc - d * 2.2], R = (o.radius ?? 1.0) * h;
    k.addBone('halo', 'chest', c); k.addBone('haloring', 'halo', c);
    s.tube({ seg: 28, axes: 'xy', mat: [1, 0, 0.004], color: 0x030306, cap: ['flat', 'flat'], noise: 0, w: 'halo', rings: [{ p: [c[0], c[1], c[2] - 0.012], r: R }, { p: [c[0], c[1], c[2] + 0.012], r: R }] });
    const limb = [];
    for (let i = 0; i <= 32; i++) { const a = (i / 32) * TAU, w = Math.pow(0.5 + 0.5 * Math.cos(a - 3.9), 3); limb.push({ p: [c[0] + Math.cos(a) * R * 1.01, c[1] + Math.sin(a) * R * 1.01, c[2]], r: R * (0.008 + 0.05 * w), c: shade(COLD, 0.35 + 0.65 * w) }); }
    s.tube({ seg: 4, axes: 'z', mat: [0.4, 0, 1.2], color: COLD, rings: limb, cap: ['none', 'none'], noise: 0, w: 'halo' });
    for (const [a0, a1, r, t] of [[0.2, 1.7, 1.26, 0.022], [2.1, 2.9, 1.3, 0.03], [3.2, 5.0, 1.24, 0.018], [5.3, 6.0, 1.32, 0.026]]) {
      const arc = [];
      for (let i = 0; i <= 10; i++) { const a = lerp(a0, a1, i / 10); arc.push({ p: [c[0] + Math.cos(a) * R * r, c[1] + Math.sin(a) * R * r, c[2]], r: R * t * (0.3 + Math.sin((i / 10) * Math.PI)) }); }
      s.tube({ seg: 4, axes: 'z', mat: [0.4, 0, 0.75], color: 0x9fa8e8, rings: arc, cap: ['round', 'round'], noise: 0, w: 'haloring' });
    }
  },

  /** Warden's coat: narrow bodice, a single long band with the worn lamp sign, sagging cowl. */
  wardenrobe(k, o) {
    const { s, D } = k, u = D.u, y0 = lerp(D.legLen, D.spineY, 0.4), y1 = D.shoulderY + 0.005 * u, sash = o.sash ?? 0x6a5e4e;
    const ring = (y, off) => { const t = k.torsoAt(y); return { p: [0, y, t.cz], rx: t.rx + off * u, rz: t.rz + off * u, w: t.w }; };
    s.tube({ seg: 12, mat: 'wool', color: ROBE, cap: ['none', 'none'], grad: [0.85, 1.05], ripple: (th, t) => 0.02 * Math.sin(th * 9 + t * 3), rings: [0, 0.35, 0.7, 1].map((t) => ring(lerp(y0, y1, t), 0.022)) });
    // a single band from the left shoulder down the front, the lower part swings with the robe
    const pts = [];
    for (let i = 0; i <= 4; i++) { const a = onTorso(k, lerp(y1, y0, i / 4), FRONT - lerp(0.62, 0.1, i / 4), 0.045 * u); pts.push({ p: a.p, rx: 0.075 * u, rz: 0.006, w: a.w }); }
    const e = pts[4].p, low = D.legLen * 0.2;
    for (let i = 1; i <= 4; i++) { const t = i / 4; pts.push({ p: [e[0] + 0.05 * u * t, lerp(e[1], low, t), e[2] + 0.1 * u * t], rx: (0.075 + 0.025 * t) * u, rz: 0.006, w: { hips: 0.7, thighL: 0.3 }, c: mixColor(sash, 0x1c1614, t * t * 0.85) }); }
    s.tube({ seg: 4, sq: 6, mat: 'cloth', color: sash, axes: 'x', cap: ['flat', 'flat'], rings: pts, noise: 0.1 });
    const g = pts[6].p;   // lamp sign: a drop in a ring
    const loop = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * TAU; loop.push({ p: [g[0] + Math.cos(a) * 0.042 * u, g[1] + Math.sin(a) * 0.042 * u, g[2] + 0.011], r: 0.005 * u }); }
    s.tube({ seg: 3, axes: 'z', mat: 'gold', color: BRASS, rings: loop, cap: ['none', 'none'], w: pts[6].w });
    s.ball([g[0], g[1] - 0.004 * u, g[2] + 0.01], [0.014 * u, 0.024 * u, 0.006], { color: CHAIN, mat: 'gold', w: pts[6].w, seg: 5, rows: 4 });
    const cowl = [];
    for (let i = 0; i <= 14; i++) { const a = FRONT + (i / 14) * TAU, f = Math.max(0, Math.sin(a)); cowl.push({ p: [Math.cos(a) * D.neckR * 2.1, D.neckBaseY - 0.02 * u - 0.05 * u * f, Math.sin(a) * D.neckR * 1.9 + 0.01], r: (0.034 + 0.008 * Math.sin(i * 2.1)) * u }); }
    s.tube({ seg: 6, axes: 'y', mat: 'wool', color: ROBE_DARK, w: { chest: 0.75, neck: 0.25 }, rings: cowl, cap: ['none', 'none'] });
  },

  /** Mantle of torn lamp chains: strands sagging from shoulder to shoulder, loose ends with empty lamp rings. */
  chainmantle(k) {
    const { s, D } = k, u = D.u, rnd = makeRng(9);
    const link = (p, i, w, r = 0.021) => s.tube({ seg: 4, axes: 'z', mat: 'metal', color: shade(CHAIN, 0.75 + 0.4 * rnd()), w, cap: ['none', 'none'],
      rings: [0, 1, 2, 3, 4, 5, 6].map((j) => { const a = (j / 6) * TAU, x = Math.cos(a) * r * u * 0.7, y = Math.sin(a) * r * u * 1.25; return { p: i % 2 ? [p[0] + x, p[1] + y, p[2]] : [p[0] + x * 0.35, p[1] + y, p[2] + x], r: 0.0062 * u }; }) });
    for (const [front, sag, n] of [[1, 0.1, 17], [1, 0.22, 21], [-1, 0.14, 17], [-1, 0.28, 21]]) {
      for (let i = 0; i <= n; i++) {
        const t = i / n * 2 - 1, y = D.shoulderY + 0.03 * u - sag * u * (1 - t * t), a = onTorso(k, Math.min(y, D.shoulderY - 0.015 * u), front * FRONT + t * 1.25, 0.05 * u);
        link([a.p[0], y, a.p[2]], i, 'chest');
      }
    }
    for (const [S, sd] of [['L', 1], ['R', -1]]) {   // plates and hanging ends on the shoulders
      const w = { ['shoulder' + S]: 0.6, ['upperArm' + S]: 0.4 }, x = sd * (D.sw + D.uaR * 0.3), y = D.shoulderY + D.uaR * 0.7;
      s.tube({ seg: 8, mat: 'metal', color: CHAIN, w, cap: ['round', 'none'], noise: 0.12, inner: 0x1a1612, rings: [{ p: [x, y + 0.03 * u, 0], r: 0.03 * u }, { p: [x + sd * 0.01, y, 0], r: D.uaR * 1.25 }, { p: [x + sd * 0.03, y - 0.05 * u, 0], r: D.uaR * 1.6, c: shade(CHAIN, 1.3) }] });
      for (let c = 0; c < 3; c++) {
        const z = (c - 1) * 0.075 * u, len = (0.26 + 0.16 * ((c * 2 + (sd > 0 ? 1 : 0)) % 3)) * u, top = [x + sd * D.uaR * 1.3, y - 0.06 * u, z], piv = [0, len / 2];
        const names = k.chain(`lampch${S}${c}_`, 'upperArm' + S, [top, [top[0], top[1] - len / 2, z]], { stiff: 26, damp: 3.2, drag: 0.1, sway: 0.04, minX: -1.4, maxX: 1.4, maxZ: 1.1 });
        const m = Math.round(len / (0.045 * u));
        for (let i = 0; i <= m; i++) link([top[0], top[1] - len * (i / m), z], i, chainWeights(len * (i / m), piv, names, 'upperArm' + S));
        const e = [top[0], top[1] - len - 0.03 * u, z], hoop = [];
        for (let i = 0; i <= 8; i++) { const a = (i / 8) * TAU * (c === 1 ? 0.7 : 1); hoop.push({ p: [e[0], e[1] + Math.cos(a) * 0.034 * u, e[2] + Math.sin(a) * 0.034 * u], r: 0.0085 * u }); }
        s.tube({ seg: 4, axes: 'x', mat: 'metal', color: shade(CHAIN, 1.2), rings: hoop, w: names[1], cap: ['flat', 'flat'] });
      }
    }
  },

  /** A crack of cold light running from one eye down the cheek like a tear. */
  tearcrack(k) {
    let a = null;
    for (const [y, th] of [[0.62, 0.5], [0.52, 0.44], [0.4, 0.5], [0.3, 0.4], [0.18, 0.5], [0.04, 0.42]]) {
      const b = onHead(k, y, FRONT + th, 0.003);
      if (a) k.s.rod(a, b, 0.006, 0.004, { seg: 3, cap: ['flat', 'flat'], mat: [0.5, 0, 0.9], color: COLD, w: 'head', noise: 0 });
      a = b;
    }
  },

  /** Long torn ends of the robe, trailing behind and turning into streamers of dusk later. */
  duskveils(k) {
    const { D } = k, u = D.u, rnd = makeRng(21), chain = { stiff: 24, damp: 3.4, drag: 0.16, sway: 0.07, swayFreq: 1.1, minX: -0.7, maxX: 1.5, maxZ: 0.9 };
    for (let i = 0; i < 5; i++) {
      const x = ((i / 4) * 2 - 1) * D.sw * 0.95, t = k.torsoAt(D.shoulderY - 0.05 * u);
      ribbon(k, `veil${i}_`, 'chest', [x, D.shoulderY - 0.03 * u, t.cz - t.rz * 0.95 - 0.02], [x * 0.35, -1, -0.1], D.shoulderY * rnd.range(0.72, 0.93), [1, 0, 0],
        { width: 0.12 * u, thick: 0.01, color: shade(mixColor(ROBE_DARK, ROBE, rnd()), 0.9), tip: 0x4a4854, mat: 'wool', chain: { ...chain, restX: 0.08 }, taper: 0.55, bones: 3, rows: 6 });
    }
  },
};

const GEAR = {
  /** Staff-blade of the wardens: long haft, unlit cage lantern below a slender, slightly curved blade. */
  lampglaive: {
    hold: POLE_HOLD, slot: 'handR', stow: null, tip: (o) => [0, (o.length ?? 2.7) * 0.5 + 0.72, 0.05],
    sockets: (o) => ({ focus: { pos: [0, (o.length ?? 2.7) * 0.5, 0] } }),
    emit(s, o) {
      const L = o.length ?? 2.7, top = L * 0.5 - 0.1, steel = 0xb9bec9;
      s.rod([0, top - L * 0.86, 0], [0, top, 0], 0.017, 0.016, { color: 0x4c4038, mat: 'wood', seg: 6 });
      shard(s, [0, top - L * 0.84, 0], [0, top - L * 0.93, 0], 0.024, { color: CHAIN, mat: 'metal' });
      for (const y of [-0.3, -0.14, 0.14, 0.3]) s.rod([0, y, 0], [0, y + 0.02, 0], 0.022, 0.022, { color: CHAIN, mat: 'gold', seg: 6 });
      // dead lantern: sooty glass drop in four ribs
      s.tube({ seg: 8, mat: 'gold', color: BRASS, cap: ['round', 'flat'], rings: [{ p: [0, top - 0.02, 0], r: 0.022 }, { p: [0, top + 0.02, 0], r: 0.055, c: shade(CHAIN, 1.2) }] });
      s.tube({ seg: 8, mat: [0.12, 0.1, 0.02], color: 0x23232c, noise: 0.1, cap: ['none', 'none'], rings: [{ p: [0, top + 0.02, 0], r: 0.042 }, { p: [0, top + 0.09, 0], r: 0.062, c: 0x343642 }, { p: [0, top + 0.18, 0], r: 0.036 }] });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.78, at = (r, y) => ({ p: [Math.cos(a) * r, top + y, Math.sin(a) * r], r: 0.0075 });
        s.tube({ seg: 4, mat: 'gold', color: BRASS, rings: [at(0.05, 0.02), at(0.074, 0.09), at(0.042, 0.19)], cap: ['none', 'none'] });
      }
      s.tube({ seg: 8, mat: 'gold', color: BRASS, cap: ['flat', 'round'], rings: [{ p: [0, top + 0.18, 0], r: 0.05 }, { p: [0, top + 0.21, 0], r: 0.036 }, { p: [0, top + 0.25, 0], r: 0.018 }] });
      s.tube({ seg: 4, mat: 'steel', color: steel, cap: ['flat', 'flat'], noise: 0.04,
        rings: [{ p: [0, top + 0.23, 0], rx: 0.011, rz: 0.024 }, { p: [0, top + 0.32, 0.018], rx: 0.01, rz: 0.046, c: shade(steel, 0.85) }, { p: [0, top + 0.58, 0.03], rx: 0.008, rz: 0.04 }, { p: [0, top + 0.8, 0.0], rx: 0.005, rz: 0.024, c: shade(steel, 1.3) }, { p: [0, top + 0.94, -0.05], rx: 0.001, rz: 0.002, c: 0xffffff }] });
      for (const sd of [1, -1]) s.slab([sd * 0.0105, top + 0.32, 0.01], [sd * 0.007, top + 0.72, 0.008], 0.002, 0.005, { color: COLD, mat: [0.4, 0, 0.55], noise: 0, seg: 4 });
    },
  },
};

const GROUND = { ...HUMANOID, attack3: EXTRA.thrust, special1: HUMANOID.cast, special2: EXTRA.summon, special3: EXTRA.flurry, roar: EXTRA.roar };
const FLOAT = floatClips({ ...GROUND, special3: EXTRA.breath }, 0.34);
/** Per phase: size of the eclipse, size of the broken ring, how far the robes have dissolved, glow. */
const FORMS = [null, { halo: 1, ring: 0, dusk: 0, glow: 1 }, { halo: 1.45, ring: 1, dusk: 0.42, glow: 1.3 }, { halo: 2.0, ring: 1.12, dusk: 0.8, glow: 1.7 }];

const SPEC = {
  height: 2.5, legRatio: 0.53, shoulderWidth: 0.5, bulk: 0.96, headScale: 0.98, neck: 1.35, armScale: 1.08, handScale: 1.1, detail: 0, dusk: true, fill: 0.11,
  colors: { skin: 0xb59a88, hair: 0x5f5a60, brow: 0x4a4448, torso: ROBE, sleeve: ROBE, legs: ROBE_DARK, boots: 0x4a444c, belt: 0x5a4a3c, metal: CHAIN, trim: CHAIN, cloak: ROBE_DARK, glow: COLD, accent: 0x6a5e4e },
  face: { eyes: 'normal', eyeColor: 0xc4d6f4, eyeSize: 0.95, browSize: 0.95, brow: -0.3, nose: 1.0, lips: 0x7a5a52, ears: 'round', jaw: 0.92, width: 0.94, cheeks: -0.4 },
  hair: { style: 'ponytail', volume: 0.9, streak: 0xc9c6c8 },
  outfit: [['boots', { height: 0.6 }], ['skirt', { length: 1.0, flare: 0.46, color: ROBE, split: 'front', tattered: true, hemShade: 0.62, rows: 7 }], ['skirt', { length: 0.7, flare: 0.36, color: ROBE_DARK, tattered: true, hemShade: 0.7, rows: 5 }],
    ['wardenrobe', {}], ['belt', { width: 1.1, buckleColor: BRASS }], ['bellsleeves', { color: ROBE, cuff: 0x6a5e4e }], ['duskveils', {}], ['chainmantle', {}], ['darkhalo', { radius: 1.05 }], ['tearcrack', {}]],
  weapons: [{ id: 'lampglaive', slot: 'handR', opts: { length: 2.7 } }],
  posture: { spine: [2, 0, 0], chest: [-2, 0, 0], neck: [4, 0, 0], head: [6, 0, 0], shL: [0, 0, -4], shR: [0, 0, -4] },
};

function setup(ch, opts) {
  const { rig } = ch, uni = rig.material.userData.uniforms, halo = rig.bones.halo, ring = rig.bones.haloring;
  uni.uSpan.value.set(0.05 * rig.height, 0.8 * rig.height);
  let form = null;
  const cur = { halo: 1, ring: 0, dusk: 0 };
  const apply = () => { halo.scale.setScalar(cur.halo); ring.scale.setScalar(Math.max(0.001, cur.ring)); uni.uDusk.value = cur.dusk; };
  ch.anim.addHook((a, dt) => {
    uni.uTime.value = a.time % 600;
    ring.rotation.z += dt * 0.16;
    for (const key in cur) cur[key] = damp(cur[key], form[key], 1.6, dt);
    apply();
  });
  /** Switch the visual form: 1 = the warden, 2 = eclipse and ring open, robes start to dissolve, 3 = floating, almost only night. */
  ch.setPhase = (n) => {
    const phase = Math.max(1, Math.min(3, Math.round(n) || 1));
    if (phase === ch.phase) return;
    const first = !ch.phase;
    ch.phase = phase;
    form = FORMS[phase];
    if (first) { for (const key in cur) cur[key] = form[key]; apply(); }
    ch.setGlow(form.glow);
    ch.hover = phase >= 3 ? 0.34 * rig.dims.hipsY : 0;
    const a = ch.anim, now = a.current;
    a.clips = phase >= 3 ? FLOAT : GROUND;
    if (now !== 'death') a.play(now === 'walk' || now === 'run' ? now : 'idle', { restart: true, fade: 0.5 });
  };
  ch.phase = 0;
  ch.setPhase(opts.phase ?? 1);
}

/** Register Vhar (and his outfit pieces and staff-blade). */
export function registerVhar() {
  for (const name in PIECES) registerOutfit(name, PIECES[name]);
  for (const id in GEAR) registerWeapon(id, GEAR[id]);
  registerCreatureHumanoid('vhar', { spec: SPEC, clips: GROUND, setup,
    aliases: { taunt: 'roar', heavy: 'attack2', thrust: 'attack3', lance: 'special1', summon: 'special2', flurry: 'special3', transform: 'roar' } });
}
