// Creatures with their own skeletons: the Fahlwolf (and its alpha Grauzahn), the six-legged crawlers
// (Moorkriecher, Eisbrut) and the Irrlicht. Each rig is one skinned mesh driven by the generic Animator.
import { Sculpt, makeBlueprint, shade, mixColor } from '../rig.js';
import { registerModel } from '../characters.js';
import { TAU, clamp01, lerp, smoothstep, makeRng } from '../../core/util.js';
import { FAHL, channelKit, clipDef, gaitPhase, shiftPhase, makeCreature, cachedBlueprint } from './kit.js';
import { facet, shard } from './parts.js';

const SIDES = [['L', 1], ['R', -1]];
const loop = (fn, o = {}) => clipDef(1, fn, { loop: true, ...o });
/** Copy of a clip set with every one-shot stretched by f (heavier, slower creature). */
const slowed = (clips, f) => Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, c.loop ? c : { ...c, dur: c.dur * f }]));

// ---------------------------------------------------------------------------------------------------------------------
// Wolf
// ---------------------------------------------------------------------------------------------------------------------
const WOLF_JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw', 'tail1', 'tail2',
  'fUpperL', 'fLowerL', 'fPawL', 'fUpperR', 'fLowerR', 'fPawR', 'hUpperL', 'hLowerL', 'hFootL', 'hUpperR', 'hLowerR', 'hFootR'];
const WK = channelKit(WOLF_JOINTS);

/**
 * Wolf blueprint, facing +z, shoulder height ≈ 0.86 m at scale 1.
 * o: { fur, dark, belly, eye, maneLen, scars, tornEar, ridgeLen }
 */
function buildWolf(o) {
  const s = new Sculpt();
  const fur = o.fur, dark = o.dark, belly = o.belly, rng = makeRng(o.seed ?? 7);
  const P = {
    hips: [0, 0.8, -0.42], spine: [0, 0.83, -0.06], chest: [0, 0.84, 0.3], neck: [0, 0.95, 0.5], head: [0, 1.09, 0.72], jaw: [0, 1.045, 0.78],
    tail1: [0, 0.84, -0.62], tail2: [0, 0.74, -0.86],
  };
  const bones = [{ name: 'root', parent: null, pos: [0, 0, 0] }, { name: 'hips', parent: 'root', pos: P.hips }, { name: 'spine', parent: 'hips', pos: P.spine },
    { name: 'chest', parent: 'spine', pos: P.chest }, { name: 'neck', parent: 'chest', pos: P.neck }, { name: 'head', parent: 'neck', pos: P.head },
    { name: 'jaw', parent: 'head', pos: P.jaw }, { name: 'tail1', parent: 'hips', pos: P.tail1 }, { name: 'tail2', parent: 'tail1', pos: P.tail2 }];

  // torso: deep chest, tucked waist
  s.tube({ seg: 10, axes: 'xy', color: fur, mat: 'fur', noise: 0.1, cap: ['round', 'round'],
    rings: [
      { p: [0, 0.82, -0.64], rx: 0.07, rz: 0.08, w: 'hips', c: dark },
      { p: [0, 0.8, -0.5], rx: 0.155, rz: 0.17, w: 'hips' },
      { p: [0, 0.81, -0.3], rx: 0.16, rz: 0.175, w: { hips: 0.6, spine: 0.4 } },
      { p: [0, 0.84, -0.06], rx: 0.14, rz: 0.15, w: 'spine' },
      { p: [0, 0.8, 0.16], rx: 0.18, rz: 0.225, w: { spine: 0.4, chest: 0.6 } },
      { p: [0, 0.8, 0.36], rx: 0.185, rz: 0.24, w: 'chest' },
      { p: [0, 0.86, 0.5], rx: 0.14, rz: 0.19, w: 'chest', c: dark },
    ],
    paint: (x, y, z, c) => (y < 0.68 ? mixColor(c, belly, clamp01((0.68 - y) * 9)) : c) });
  // neck and skull
  s.tube({ seg: 8, axes: 'xy', color: fur, mat: 'fur', noise: 0.1, cap: ['none', 'round'],
    rings: [{ p: [0, 0.88, 0.46], rx: 0.14, rz: 0.17, w: 'chest' }, { p: [0, 0.98, 0.58], rx: 0.12, rz: 0.14, w: { chest: 0.4, neck: 0.6 } },
      { p: [0, 1.07, 0.7], rx: 0.105, rz: 0.115, w: { neck: 0.6, head: 0.4 } }, { p: [0, 1.11, 0.8], rx: 0.11, rz: 0.1, w: 'head' },
      { p: [0, 1.105, 0.9], rx: 0.085, rz: 0.075, w: 'head' }] });
  // muzzle, nose, brow
  s.tube({ seg: 6, axes: 'xy', color: dark, mat: 'fur', sq: 3, cap: ['none', 'round'],
    rings: [{ p: [0, 1.095, 0.88], rx: 0.062, rz: 0.055, w: 'head' }, { p: [0, 1.08, 1.02], rx: 0.048, rz: 0.042, w: 'head' }, { p: [0, 1.07, 1.11], rx: 0.036, rz: 0.03, w: 'head' }] });
  s.ball([0, 1.085, 1.135], [0.026, 0.02, 0.02], { color: 0x08080a, mat: 'leather', w: 'head' });
  s.tube({ seg: 6, axes: 'xy', color: shade(dark, 0.7), mat: 'fur', sq: 3, cap: ['round', 'round'],
    rings: [{ p: [0, 1.035, 0.82], rx: 0.055, rz: 0.03, w: 'jaw' }, { p: [0, 1.028, 0.98], rx: 0.04, rz: 0.022, w: 'jaw' }, { p: [0, 1.03, 1.09], rx: 0.028, rz: 0.016, w: 'jaw' }] });
  for (const [, sx] of SIDES) {
    // fangs
    shard(s, [sx * 0.03, 1.065, 1.075], [sx * 0.032, 1.01, 1.085], 0.011, { color: FAHL.bone, mat: 'bone', w: 'head' });
    shard(s, [sx * 0.04, 1.068, 0.99], [sx * 0.042, 1.03, 0.995], 0.008, { color: FAHL.bone, mat: 'bone', w: 'head' });
    shard(s, [sx * 0.024, 1.04, 1.05], [sx * 0.026, 1.078, 1.058], 0.009, { color: FAHL.bone, mat: 'bone', w: 'jaw' });
    // eyes under a heavy brow
    s.ball([sx * 0.062, 1.135, 0.885], [0.024, 0.014, 0.02], { color: (o.blind && sx < 0) ? shade(o.eye, 0.25) : o.eye, mat: 'eyeglow', w: 'head', rot: [0, 0, sx * 0.5] });
    s.slab([sx * 0.024, 1.158, 0.905], [sx * 0.1, 1.18, 0.83], 0.026, 0.01, { color: mixColor(fur, dark, 0.4), mat: 'fur', w: 'head', axes: 'zy' });
    // ears
    const torn = o.tornEar && sx > 0;
    shard(s, [sx * 0.075, 1.18, 0.76], torn ? [sx * 0.1, 1.25, 0.73] : [sx * 0.2, 1.28, 0.66], 0.055, { color: dark, mat: 'fur', w: 'head' });
    // cheek ruff
    for (let i = 0; i < 3; i++) shard(s, [sx * 0.09, 1.09 - i * 0.03, 0.76], [sx * (0.2 + i * 0.01), 1.04 - i * 0.055, 0.66 - i * 0.02], 0.04, { color: mixColor(fur, dark, i / 3), mat: 'fur', w: 'head' });
  }
  // shaggy ash mantle over neck and shoulders: broad overlapping locks combed backwards
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) {
    const a = ((i + (r % 2) * 0.5) / 5.5 - 0.5) * 2.5, z = 0.64 - r * 0.15, R = (o.maneLen ?? 1) * (0.15 + 0.035 * Math.sin(r * 1.2)), y0 = lerp(0.98, 0.86, r / 3);
    const b = [Math.sin(a) * R, y0 + Math.cos(a) * R * 0.95, z], L = (0.15 + 0.05 * rng()) * (o.maneLen ?? 1);
    shard(s, b, [b[0] * 1.35, b[1] - 0.03 - 0.09 * Math.abs(Math.sin(a)), z - L], 0.055, { color: mixColor(fur, r % 2 ? belly : dark, rng() * 0.45), mat: 'fur', w: z > 0.55 ? 'neck' : z > 0.2 ? 'chest' : { chest: 0.5, spine: 0.5 }, axes: 'xy' });
  }
  // ridge of pale light: one unbroken comb of overlapping glassy fins from the nape to the root of the tail
  const nr = 16, c = o.crack ?? FAHL.crack;
  for (let i = 0; i < nr; i++) {
    const t = i / (nr - 1), z = lerp(0.62, -0.58, t), y = z > 0.46 ? 1.1 : z > 0.1 ? 1.03 : 0.98;
    const H = (o.ridgeLen ?? 1) * (0.05 + 0.075 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.85)) + 0.02 * (i % 2)), w = z > 0.44 ? 'neck' : z > 0.1 ? 'chest' : z > -0.24 ? 'spine' : 'hips';
    s.tube({ seg: 4, sq: 2, mat: [0.3, 0, 0.42], color: c, w, noise: 0.05, cap: ['flat', 'flat'], axes: [[1, 0, 0], [0, 0, 1]],
      rings: [{ p: [0, y - 0.07, z], rx: 0.02, rz: 0.06, c: shade(c, 0.5) }, { p: [0, y + H * 0.4, z - 0.03], rx: 0.013, rz: 0.05, c: shade(c, 0.8) }, { p: [0, y + H, z - 0.12], rx: 0.002, rz: 0.008 }] });
  }
  // chest ruff
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.42;
    shard(s, [Math.sin(a) * 0.12, 0.78, 0.5], [Math.sin(a) * 0.2, 0.56 + Math.abs(a) * 0.1, 0.5 + Math.cos(a) * 0.08], 0.06, { color: mixColor(belly, fur, 0.4), mat: 'fur', w: 'chest' });
  }
  // tail
  s.tube({ seg: 6, axes: 'xy', color: fur, mat: 'fur', noise: 0.12, cap: ['none', 'round'],
    rings: [{ p: [0, 0.84, -0.6], r: 0.05, w: 'hips' }, { p: [0, 0.8, -0.74], r: 0.075, w: 'tail1' }, { p: [0, 0.73, -0.9], r: 0.08, w: { tail1: 0.4, tail2: 0.6 } },
      { p: [0, 0.62, -1.06], r: 0.06, w: 'tail2', c: dark }, { p: [0, 0.54, -1.16], r: 0.015, w: 'tail2', c: o.crack ?? FAHL.crack, m: 'glow' }] });

  for (const [S, sx] of SIDES) {
    const F = { up: [sx * 0.15, 0.8, 0.36], lo: [sx * 0.16, 0.48, 0.27], paw: [sx * 0.16, 0.11, 0.32] };
    const H = { up: [sx * 0.13, 0.8, -0.46], lo: [sx * 0.155, 0.5, -0.33], foot: [sx * 0.155, 0.28, -0.57] };
    bones.push({ name: 'fUpper' + S, parent: 'chest', pos: F.up }, { name: 'fLower' + S, parent: 'fUpper' + S, pos: F.lo }, { name: 'fPaw' + S, parent: 'fLower' + S, pos: F.paw },
      { name: 'hUpper' + S, parent: 'hips', pos: H.up }, { name: 'hLower' + S, parent: 'hUpper' + S, pos: H.lo }, { name: 'hFoot' + S, parent: 'hLower' + S, pos: H.foot });
    // front leg
    s.tube({ seg: 6, color: fur, mat: 'fur', cap: ['round', 'none'],
      rings: [{ p: [sx * 0.15, 0.86, 0.36], rx: 0.075, rz: 0.11, w: { chest: 0.6, ['fUpper' + S]: 0.4 } }, { p: [sx * 0.155, 0.66, 0.31], rx: 0.065, rz: 0.085, w: 'fUpper' + S },
        { p: F.lo, r: 0.05, w: { ['fUpper' + S]: 0.5, ['fLower' + S]: 0.5 } }, { p: [sx * 0.16, 0.28, 0.3], r: 0.038, w: 'fLower' + S, c: dark },
        { p: F.paw, r: 0.036, w: { ['fLower' + S]: 0.5, ['fPaw' + S]: 0.5 }, c: dark }, { p: [sx * 0.16, 0.035, 0.34], r: 0.04, w: 'fPaw' + S, c: dark }] });
    s.ball([sx * 0.16, 0.035, 0.375], [0.052, 0.035, 0.07], { color: dark, mat: 'fur', w: 'fPaw' + S });
    shard(s, [sx * 0.165, 0.5, 0.25], [sx * 0.17, 0.42, 0.17], 0.035, { color: dark, mat: 'fur', w: 'fUpper' + S });
    // hind leg
    s.ball([sx * 0.125, 0.76, -0.44], [0.095, 0.17, 0.16], { color: fur, mat: 'fur', w: { hips: 0.4, ['hUpper' + S]: 0.6 }, rot: [0.35, 0, 0] });
    s.tube({ seg: 6, color: fur, mat: 'fur', cap: ['round', 'none'],
      rings: [{ p: [sx * 0.14, 0.7, -0.42], rx: 0.07, rz: 0.1, w: 'hUpper' + S }, { p: H.lo, rx: 0.052, rz: 0.062, w: { ['hUpper' + S]: 0.5, ['hLower' + S]: 0.5 } },
        { p: [sx * 0.155, 0.39, -0.45], r: 0.04, w: 'hLower' + S, c: dark }, { p: H.foot, r: 0.034, w: { ['hLower' + S]: 0.5, ['hFoot' + S]: 0.5 }, c: dark },
        { p: [sx * 0.155, 0.12, -0.545], r: 0.03, w: 'hFoot' + S, c: dark }, { p: [sx * 0.155, 0.035, -0.52], r: 0.036, w: 'hFoot' + S, c: dark }] });
    s.ball([sx * 0.155, 0.035, -0.485], [0.05, 0.035, 0.068], { color: dark, mat: 'fur', w: 'hFoot' + S });
    for (let c = -1; c <= 1; c++) {
      shard(s, [sx * 0.16 + c * 0.026, 0.03, 0.43], [sx * 0.16 + c * 0.03, 0.004, 0.475], 0.009, { color: FAHL.bone, mat: 'bone', w: 'fPaw' + S, axes: 'xy' });
      shard(s, [sx * 0.155 + c * 0.026, 0.03, -0.43], [sx * 0.155 + c * 0.03, 0.004, -0.39], 0.009, { color: FAHL.bone, mat: 'bone', w: 'hFoot' + S, axes: 'xy' });
    }
    // pale cracks of the Fahlen along the flank
    for (let i = 0; i < (o.scars ? 4 : 2); i++) {
      const z = 0.3 - i * 0.2 - rng() * 0.05, y = 0.86 - rng() * 0.08, bone = z > 0.1 ? 'chest' : z > -0.24 ? 'spine' : 'hips';
      const x = sx * (z > 0.1 ? 0.186 : 0.158);
      s.rod([x, y, z], [x + sx * 0.004, y - 0.11, z - 0.05 + rng() * 0.04], 0.007, 0.003, { color: o.crack ?? FAHL.crack, mat: 'glow', w: bone });
    }
  }
  if (o.scars) {
    s.rod([-0.105, 1.19, 0.86], [-0.03, 1.09, 0.97], 0.008, 0.004, { color: o.crack, mat: 'glow', w: 'head' });
    s.rod([-0.085, 1.19, 0.82], [-0.012, 1.1, 0.93], 0.006, 0.003, { color: o.crack, mat: 'glow', w: 'head' });
  }
  return makeBlueprint({ sculpt: s, bones, joints: WOLF_JOINTS,
    sockets: [{ name: 'head', bone: 'head', pos: [0, 1.12, 0.84] }, { name: 'chest', bone: 'chest', pos: [0, 0.82, 0.3] }, { name: 'back', bone: 'spine', pos: [0, 1.0, -0.06] },
      { name: 'mouth', bone: 'head', pos: [0, 1.06, 1.1] }],
    dims: { hipsY: 0.8, legLen: 0.8, contacts: [...SIDES.flatMap(([S]) => [{ bone: 'fPaw' + S, off: [0, -0.075, 0.055], r: 0.035 }, { bone: 'hFoot' + S, off: [0, -0.245, 0.085], r: 0.035 },
      { bone: 'fLower' + S, off: [0, 0, 0], r: 0.05 }, { bone: 'hFoot' + S, off: [0, 0, 0], r: 0.035 }, { bone: 'hLower' + S, off: [0, 0, 0], r: 0.06 }]),
    { bone: 'hips', off: [0, 0, 0], r: 0.15 }, { bone: 'chest', off: [0, -0.02, 0.05], r: 0.18 }, { bone: 'head', off: [0, 0.02, 0.1], r: 0.1 }] }, height: 1.3, radius: 0.55 });
}

/** Pose object for the wolf: f/h = crouch of front / hind legs in degrees, everything else merged in. */
function wp(o = {}) {
  const f = o.f ?? 0, h = o.h ?? 0, out = {};
  for (const [S] of SIDES) {
    out['fUpper' + S] = [f * 0.9, 0, 0]; out['fLower' + S] = [-f * 1.9, 0, 0]; out['fPaw' + S] = [f, 0, 0];
    out['hUpper' + S] = [-h * 0.9, 0, 0]; out['hLower' + S] = [h * 1.8, 0, 0]; out['hFoot' + S] = [-h * 0.9, 0, 0];
  }
  for (const k in o) if (k !== 'f' && k !== 'h') out[k] = o[k];
  return out;
}
const bothF = (up, lo = 0, paw = 0) => ({ fUpperL: [up, 0, 0], fUpperR: [up, 0, 0], fLowerL: [lo, 0, 0], fLowerR: [lo, 0, 0], fPawL: [paw, 0, 0], fPawR: [paw, 0, 0] });

/** Small life on top of any wolf pose: breathing, tail sway, a loose jaw. */
function wolfLife(ch, A, amt = 1) {
  const t = A.time, br = Math.sin(t * 2.3 + A.seed);
  WK.add(ch, 'spine', br * 0.8 * amt, 0, 0);
  WK.add(ch, 'chest', -br * 0.8 * amt, 0, 0);
  WK.add(ch, 'tail1', 0, Math.sin(t * 1.9 + A.seed) * 9 * amt, 0);
  WK.add(ch, 'tail2', 0, Math.sin(t * 1.9 + A.seed - 0.9) * 12 * amt, 0);
}

const WOLF_LEG = { L: { f: ['fUpperL', 'fLowerL', 'fPawL'], h: ['hUpperL', 'hLowerL', 'hFootL'] }, R: { f: ['fUpperR', 'fLowerR', 'fPawR'], h: ['hUpperR', 'hLowerR', 'hFootR'] } };
/** One leg of the stride: q = phase 0..1 (0 = touchdown in front), amp = swing in degrees. */
function wolfLeg(ch, S, q, front, amp, run) {
  const c = -Math.cos(TAU * q) * amp, lift = Math.max(0, -Math.sin(TAU * q)) * amp, n = front ? WOLF_LEG[S].f : WOLF_LEG[S].h;
  if (front) {
    WK.set(ch, n[0], c - lift * 0.25); WK.set(ch, n[1], -lift * 1.5 - run * 6); WK.set(ch, n[2], lift * 2.0);
  } else {
    WK.set(ch, n[0], c * 0.9 - lift * 0.5); WK.set(ch, n[1], lift * 1.5); WK.set(ch, n[2], -lift * 1.4 + Math.max(0, c) * 0.3);
  }
}

function wolfLoco(ch, A, low = 0) {
  ch.fill(0);
  const w = smoothstep(0.03, 0.3, A.move), run = smoothstep(0.5, 0.9, A.move), t = A.time;
  const p = gaitPhase(A, lerp(1.2, 2.25, run) * (0.35 + 0.65 * w));
  const amp = lerp(19, 36, run) * w, s1 = Math.sin(TAU * p), c1 = Math.cos(TAU * p);
  wolfLeg(ch, 'L', p, true, amp, run * w);
  wolfLeg(ch, 'R', shiftPhase(p, lerp(0.5, 0.14, run)), true, amp, run * w);
  wolfLeg(ch, 'L', shiftPhase(p, lerp(0.5, 0.52, run)), false, amp, run * w);
  wolfLeg(ch, 'R', shiftPhase(p, lerp(0, 0.66, run)), false, amp, run * w);
  // spine: trot sways, gallop flexes and bounds
  const flex = s1 * 9 * run * w, bound = Math.sin(TAU * p + 0.9);
  WK.set(ch, 'hips', -flex * 0.7 + low * -3, c1 * 3 * w * (1 - run), s1 * 2.2 * w * (1 - run));
  WK.set(ch, 'spine', flex * 1.1, -c1 * 2 * w * (1 - run), 0);
  WK.set(ch, 'chest', flex * 0.5 + low * 6, -c1 * 2 * w * (1 - run), 0);
  WK.set(ch, 'neck', -flex * 0.6 + (10 * w + 12 * run + low * 14), Math.sin(t * 0.37 + A.seed) * 9 * (1 - w), 0);
  WK.set(ch, 'head', -6 * w - 6 * run - low * 8 + Math.sin(t * 0.9) * 1.5, Math.sin(t * 0.53 + 1 + A.seed) * 12 * (1 - w), 0);
  WK.set(ch, 'jaw', 3 + 5 * run + low * 14 + Math.max(0, Math.sin(t * 6.5)) * 3 * (1 - w) + Math.max(0, Math.sin(t * 0.31 + A.seed)) * 5);
  WK.set(ch, 'tail1', 8 + 34 * run * w + low * 20, 0, 0);
  WK.set(ch, 'tail2', 4 + 18 * run * w, 0, 0);
  ch[WK.ROOT + 1] = -0.02 * w + Math.sin(2 * TAU * p) * 0.012 * w * (1 - run) - 0.06 * run * w + Math.max(0, bound) * 0.03 * run * w + Math.sin(t * 2.3 + A.seed) * 0.004 - low * 0.03;
  wolfLife(ch, A, 1 - 0.6 * run);
}

const wkf = (keys) => { const fn = WK.keyframes(keys); return (ch, t, A) => { fn(ch, t, A); wolfLife(ch, A, 0.6); }; };

const WOLF_CLIPS = {
  idle: loop((ch, t, A) => wolfLoco(ch, A), { loco: 0 }),
  walk: loop((ch, t, A) => wolfLoco(ch, A), { loco: 0.42 }),
  run: loop((ch, t, A) => wolfLoco(ch, A), { loco: 1 }),
  // bite: coil, snap forward, shake
  attack1: clipDef(0.72, wkf([
    [0, wp()],
    [0.3, wp({ f: 16, h: 22, root: [0, -0.07, -0.12], neck: [-12, 0, 0], head: [10, 0, 0], jaw: [16, 0, 0], tail1: [20, 0, 0] })],
    [0.48, wp({ f: -4, h: -6, root: [0, 0.0, 0.3], hips: [4, 0, 0], neck: [16, 0, 0], head: [-14, 0, 0], jaw: [42, 0, 0], ...bothF(-12, -6, 0) }), 'snap'],
    [0.56, wp({ root: [0, -0.01, 0.32], neck: [14, 0, 0], head: [-6, 10, 0], jaw: [0, 0, 0], ...bothF(-10) }), 'snap'],
    [0.7, wp({ root: [0, -0.02, 0.2], neck: [10, 0, 0], head: [-4, -14, 0], jaw: [2, 0, 0] })],
    [1, wp()],
  ]), { marks: { hit: 0.5 } }),
  // pounce: deep crouch, leap in an arc, land on the front paws
  attack2: clipDef(1.15, wkf([
    [0, wp()],
    [0.3, wp({ f: 26, h: 34, root: [0, -0.14, -0.16], hips: [6, 0, 0], neck: [-14, 0, 0], head: [12, 0, 0], jaw: [8, 0, 0], tail1: [30, 0, 0] })],
    [0.46, wp({ f: -8, h: -14, root: [0, 0.34, 0.25], hips: [-24, 0, 0], spine: [6, 0, 0], neck: [10, 0, 0], jaw: [30, 0, 0], ...bothF(-58, -20, 30), tail1: [-10, 0, 0] }), 'out'],
    [0.6, wp({ h: -10, root: [0, 0.3, 0.55], hips: [8, 0, 0], neck: [14, 0, 0], head: [-10, 0, 0], jaw: [44, 0, 0], ...bothF(-46, -8, -20) })],
    [0.7, wp({ f: 22, h: 8, root: [0, -0.08, 0.5], hips: [10, 0, 0], neck: [20, 0, 0], head: [-4, 0, 0], jaw: [4, 0, 0] }), 'in'],
    [0.84, wp({ f: 10, h: 12, root: [0, -0.05, 0.3], neck: [8, 0, 0] })],
    [1, wp()],
  ]), { marks: { hit: 0.64, start: 0.32, end: 0.7 } }),
  // swipe: rear and rake with the right paw
  attack3: clipDef(0.85, wkf([
    [0, wp()],
    [0.34, wp({ h: 20, root: [0, 0.04, -0.1], hips: [-20, 0, 0], neck: [-4, 0, 0], jaw: [14, 0, 0], fUpperR: [-70, 0, 30], fLowerR: [-30, 0, 0], fUpperL: [-20, 0, 0], fLowerL: [-30, 0, 0] })],
    [0.52, wp({ h: 8, root: [0, -0.04, 0.16], hips: [2, -12, 0], chest: [6, -14, 0], neck: [10, 0, 0], jaw: [26, 0, 0], fUpperR: [-34, 0, -26], fLowerR: [-6, 0, 0], fPawR: [-30, 0, 0] }), 'snap'],
    [0.7, wp({ f: 12, root: [0, -0.05, 0.1], hips: [4, -6, 0], neck: [8, 0, 0] })],
    [1, wp()],
  ]), { marks: { hit: 0.5 } }),
  // howl
  special1: clipDef(2.1, (ch, t, A) => {
    HOWL(ch, t, A);
    const k = smoothstep(0.26, 0.36, t) * (1 - smoothstep(0.8, 0.9, t));
    WK.add(ch, 'head', Math.sin(A.time * 31) * 1.2 * k, 0, 0);
    WK.add(ch, 'jaw', Math.sin(A.time * 23) * 2 * k, 0, 0);
  }, { marks: { hit: 0.34, end: 0.84 } }),
  // charge: head down, full gallop
  special2: loop((ch, t, A) => wolfLoco(ch, A, 1), { loco: 1, moveMin: 0.9 }),
  // slam: rear up and crash down with both paws
  special3: clipDef(1.3, wkf([
    [0, wp()],
    [0.36, wp({ h: 26, root: [0, 0.2, -0.2], hips: [-48, 0, 0], spine: [-6, 0, 0], neck: [26, 0, 0], head: [10, 0, 0], jaw: [30, 0, 0], ...bothF(-50, -50, 40), hUpperL: [22, 0, 0], hUpperR: [22, 0, 0] })],
    [0.5, wp({ h: 24, root: [0, 0.22, -0.2], hips: [-52, 0, 0], spine: [-8, 0, 0], neck: [20, 0, 0], head: [14, 0, 0], jaw: [38, 0, 0], ...bothF(-70, -30, 30), hUpperL: [26, 0, 0], hUpperR: [26, 0, 0] })],
    [0.62, wp({ f: 24, h: 6, root: [0, -0.1, 0.12], hips: [8, 0, 0], neck: [18, 0, 0], head: [-8, 0, 0], jaw: [6, 0, 0] }), 'in'],
    [0.8, wp({ f: 14, root: [0, -0.06, 0.08], neck: [10, 0, 0] })],
    [1, wp()],
  ]), { marks: { hit: 0.62 } }),
  // roar: braced, head low, jaws wide
  roar: clipDef(1.6, (ch, t, A) => {
    SNARL(ch, t, A);
    const k = smoothstep(0.22, 0.32, t) * (1 - smoothstep(0.78, 0.9, t));
    WK.add(ch, 'head', Math.sin(A.time * 37) * 1.6 * k, Math.sin(A.time * 29) * 1.6 * k, 0);
    wolfLife(ch, A, 0.5);
  }, { marks: { hit: 0.3, end: 0.8 } }),
  hit: clipDef(0.36, wkf([
    [0, wp()],
    [0.3, wp({ f: 12, h: 8, root: [0, -0.04, -0.1], hips: [0, 0, 5], neck: [-10, 16, 0], head: [-10, 18, 12], jaw: [18, 0, 0] }), 'snap'],
    [1, wp()],
  ])),
  stagger: clipDef(0.95, wkf([
    [0, wp()],
    [0.2, wp({ f: 18, h: 12, root: [0.08, -0.07, -0.16], hips: [0, 8, 9], neck: [-14, 20, 0], head: [-6, 16, 14], jaw: [20, 0, 0] }), 'snap'],
    [0.5, wp({ f: 22, h: 6, root: [-0.06, -0.09, -0.2], hips: [4, -8, -8], neck: [16, -18, 0], head: [8, -10, -10], jaw: [8, 0, 0] })],
    [0.76, wp({ f: 10, root: [0.02, -0.04, -0.1], neck: [10, 8, 0], head: [0, 14, 0] })],
    [1, wp()],
  ])),
  death: clipDef(1.5, WK.keyframes([
    [0, wp()],
    [0.2, wp({ f: 20, h: 14, root: [0, -0.08, -0.08], hips: [0, 0, 10], neck: [-20, 0, 0], head: [-16, 12, 0], jaw: [30, 0, 0] }), 'out'],
    [0.5, wp({ f: 34, h: 30, root: [0.1, -0.3, -0.04], hips: [4, 0, 38], neck: [14, 0, 0], head: [6, 0, -10], jaw: [16, 0, 0] }), 'in'],
    [0.72, wp({ root: [0.2, -0.61, 0], hips: [0, 0, 84], spine: [0, 6, 0], neck: [12, -10, 0], head: [10, -8, 0], jaw: [20, 0, 0], tail1: [-16, 0, 0],
      ...bothF(-26, -18, 20), hUpperL: [14, 0, 0], hUpperR: [22, 0, 0], hLowerL: [10, 0, 0], hLowerR: [20, 0, 0] }), 'in'],
    [0.8, wp({ root: [0.2, -0.59, 0], hips: [0, 0, 80], spine: [0, 6, 0], neck: [10, -10, 0], head: [8, -8, 0], jaw: [24, 0, 0], tail1: [-16, 0, 0],
      ...bothF(-22, -14, 20), hUpperL: [14, 0, 0], hUpperR: [20, 0, 0], hLowerL: [10, 0, 0], hLowerR: [18, 0, 0] })],
    [1, wp({ root: [0.2, -0.61, 0], hips: [0, 0, 84], spine: [0, 6, 0], neck: [14, -10, 0], head: [12, -8, 0], jaw: [10, 0, 0], tail1: [-18, 0, 0],
      ...bothF(-26, -18, 24), hUpperL: [14, 0, 0], hUpperR: [22, 0, 0], hLowerL: [10, 0, 0], hLowerR: [20, 0, 0] })],
  ]), { after: null }),
};
const HOWL = WK.keyframes([
  [0, wp()],
  [0.2, wp({ h: 30, root: [0, -0.08, -0.06], hips: [-10, 0, 0], neck: [10, 0, 0], head: [8, 0, 0], hUpperL: [-16, 0, 0], hUpperR: [-16, 0, 0] })],
  [0.36, wp({ h: 34, root: [0, -0.06, -0.08], hips: [-17, 0, 0], chest: [-8, 0, 0], neck: [-44, 0, 0], head: [-34, 0, 0], jaw: [24, 0, 0], tail1: [-14, 0, 0],
    hUpperL: [-12, 0, 0], hUpperR: [-12, 0, 0], ...bothF(15, 0, 0) })],
  [0.8, wp({ h: 34, root: [0, -0.06, -0.08], hips: [-18, 0, 0], chest: [-9, 0, 0], neck: [-48, 0, 0], head: [-30, 0, 0], jaw: [20, 0, 0], tail1: [-14, 0, 0],
    hUpperL: [-12, 0, 0], hUpperR: [-12, 0, 0], ...bothF(16, 0, 0) })],
  [1, wp()],
]);
const SNARL = WK.keyframes([
  [0, wp()],
  [0.2, wp({ f: 10, h: 18, root: [0, -0.05, -0.12], neck: [-10, 0, 0], head: [6, 0, 0], jaw: [6, 0, 0] })],
  [0.32, wp({ f: 22, h: 4, root: [0, -0.08, 0.12], hips: [6, 0, 0], neck: [22, 0, 0], head: [-24, 0, 0], jaw: [48, 0, 0], tail1: [36, 0, 0] }), 'snap'],
  [0.8, wp({ f: 20, h: 4, root: [0, -0.08, 0.1], hips: [6, 0, 0], neck: [20, 0, 0], head: [-22, 0, 0], jaw: [44, 0, 0], tail1: [36, 0, 0] })],
  [1, wp()],
]);

const WOLF_ALIASES = { bite: 'attack1', pounce: 'attack2', leap: 'attack2', swipe: 'attack3', claw: 'attack3', howl: 'special1', charge: 'special2', slam: 'special3',
  taunt: 'roar', snarl: 'roar', heavy: 'attack2' };

// ---------------------------------------------------------------------------------------------------------------------
// Crawler (Moorkriecher, Eisbrut)
// ---------------------------------------------------------------------------------------------------------------------
const CRAWL_JOINTS = ['body', 'head', 'jaw', 'tail1', 'tail2'];
for (let i = 0; i < 3; i++) for (const [S] of SIDES) CRAWL_JOINTS.push(`a${i}${S}`, `b${i}${S}`);
const CK = channelKit(CRAWL_JOINTS);
const LEG_Z = [0.3, 0.0, -0.3];
const CRAWL_LEG = [0, 1, 2].map((i) => SIDES.map(([S]) => [`a${i}${S}`, `b${i}${S}`]));

/**
 * Six-legged crawler blueprint, facing +z, back ≈ 0.5 m high at scale 1.
 * o: { shell, dark, belly, eye, leg, kind: 'moor' | 'ice', height, radius }
 */
function buildCrawler(o) {
  const s = new Sculpt(), rng = makeRng(o.seed ?? 3), ice = o.kind === 'ice';
  const bones = [{ name: 'root', parent: null, pos: [0, 0, 0] }, { name: 'body', parent: 'root', pos: [0, 0.34, 0] }, { name: 'head', parent: 'body', pos: [0, 0.34, 0.42] },
    { name: 'jaw', parent: 'head', pos: [0, 0.29, 0.5] }, { name: 'tail1', parent: 'body', pos: [0, 0.34, -0.46] }, { name: 'tail2', parent: 'tail1', pos: [0, 0.31, -0.76] }];
  // low, wide body with a ridged shell
  s.tube({ seg: 10, axes: 'xy', sq: 2.6, color: o.belly, mat: 'skin', noise: 0.1, cap: ['round', 'round'],
    rings: [{ p: [0, 0.33, -0.5], rx: 0.1, rz: 0.07, w: { body: 0.5, tail1: 0.5 } }, { p: [0, 0.34, -0.34], rx: 0.25, rz: 0.13, w: 'body' }, { p: [0, 0.35, -0.05], rx: 0.31, rz: 0.16, w: 'body' },
      { p: [0, 0.35, 0.22], rx: 0.27, rz: 0.15, w: 'body' }, { p: [0, 0.34, 0.42], rx: 0.17, rz: 0.1, w: { body: 0.5, head: 0.5 } }] });
  for (let i = 0; i < 4; i++) {
    const z = 0.27 - i * 0.2, wd = [0.24, 0.3, 0.28, 0.2][i];
    s.tube({ seg: 8, axes: 'xy', sq: 2.4, color: mixColor(o.shell, o.dark, i * 0.18), mat: ice ? 'ice' : 'stone', noise: 0.14, arc: [0.1, Math.PI - 0.1], thick: 0.02, inner: o.dark,
      cap: ['flat', 'flat'], rings: [{ p: [0, 0.37, z + 0.13], rx: wd * 0.9, rz: 0.13, w: 'body' }, { p: [0, 0.4, z], rx: wd * 1.08, rz: 0.17, w: 'body' }, { p: [0, 0.39, z - 0.14], rx: wd, rz: 0.2, w: 'body' }] });
  }
  // head: flat wedge, four lamp eyes, hooked mandibles on the jaw
  s.tube({ seg: 8, axes: 'xy', sq: 3, color: o.dark, mat: 'skin', cap: ['round', 'round'],
    rings: [{ p: [0, 0.345, 0.4], rx: 0.17, rz: 0.085, w: 'head' }, { p: [0, 0.34, 0.54], rx: 0.2, rz: 0.075, w: 'head' }, { p: [0, 0.325, 0.66], rx: 0.13, rz: 0.05, w: 'head' }] });
  s.tube({ seg: 6, axes: 'xy', sq: 3, color: shade(o.dark, 0.7), mat: 'skin', cap: ['round', 'round'],
    rings: [{ p: [0, 0.285, 0.46], rx: 0.14, rz: 0.03, w: 'jaw' }, { p: [0, 0.275, 0.62], rx: 0.1, rz: 0.022, w: 'jaw' }] });
  for (const [, sx] of SIDES) {
    s.ball([sx * 0.085, 0.405, 0.6], 0.034, { color: o.eye, mat: 'eyeglow', w: 'head' });
    s.ball([sx * 0.155, 0.39, 0.52], 0.024, { color: o.eye, mat: 'eyeglow', w: 'head' });
    s.tube({ seg: 4, axes: 'xy', color: FAHL.bone, mat: 'bone', cap: ['flat', 'flat'],
      rings: [{ p: [sx * 0.13, 0.29, 0.58], r: 0.028, w: 'jaw' }, { p: [sx * 0.17, 0.28, 0.72], r: 0.022, w: 'jaw' }, { p: [sx * 0.1, 0.27, 0.84], r: 0.012, w: 'jaw' }, { p: [sx * 0.03, 0.265, 0.86], r: 0.002, w: 'jaw' }] });
    for (let i = 0; i < 3; i++) shard(s, [sx * (0.05 + i * 0.035), 0.3, 0.64 - i * 0.03], [sx * (0.055 + i * 0.04), 0.255, 0.655 - i * 0.03], 0.01, { color: FAHL.bone, mat: 'bone', w: 'head' });
  }
  // tail
  s.tube({ seg: 6, axes: 'xy', color: o.dark, mat: 'skin', cap: ['none', 'round'], noise: 0.1,
    rings: [{ p: [0, 0.34, -0.46], rx: 0.1, rz: 0.07, w: { body: 0.5, tail1: 0.5 } }, { p: [0, 0.33, -0.62], rx: 0.07, rz: 0.055, w: 'tail1' },
      { p: [0, 0.31, -0.78], rx: 0.05, rz: 0.04, w: { tail1: 0.5, tail2: 0.5 } }, { p: [0, 0.3, -1.0], rx: 0.03, rz: 0.025, w: 'tail2' }] });
  if (ice) shard(s, [0, 0.3, -0.96], [0, 0.42, -1.26], 0.05, { color: FAHL.frost, mat: 'ice', w: 'tail2', axes: 'xy' });
  else for (let i = 0; i < 3; i++) shard(s, [0, 0.31, -0.98], [(i - 1) * 0.09, 0.4 + (i === 1 ? 0.06 : 0), -1.2], 0.022, { color: 0x4a5a2c, mat: 'wood', w: 'tail2', axes: 'xy' });

  for (let i = 0; i < 3; i++) {
    for (const [S, sx] of SIDES) {
      const z = LEG_Z[i], a = `a${i}${S}`, b = `b${i}${S}`;
      const hip = [sx * 0.22, 0.34, z], knee = [sx * 0.5, 0.56, z * 1.35], foot = [sx * 0.64, 0, z * 1.6];
      bones.push({ name: a, parent: 'body', pos: hip }, { name: b, parent: a, pos: knee });
      s.tube({ seg: 5, axes: 'zy', color: o.leg, mat: ice ? 'ice' : 'skin', cap: ['round', 'none'],
        rings: [{ p: hip, r: 0.055, w: a }, { p: [lerp(hip[0], knee[0], 0.6), lerp(hip[1], knee[1], 0.7), lerp(hip[2], knee[2], 0.6)], r: 0.042, w: a }, { p: knee, r: 0.04, w: { [a]: 0.5, [b]: 0.5 } }] });
      s.tube({ seg: 5, color: o.leg, mat: ice ? 'ice' : 'skin', cap: ['none', 'flat'],
        rings: [{ p: knee, r: 0.04, w: { [a]: 0.5, [b]: 0.5 } }, { p: [lerp(knee[0], foot[0], 0.45), 0.3, lerp(knee[2], foot[2], 0.45)], r: 0.03, w: b },
          { p: foot, r: 0.006, w: b, c: ice ? FAHL.frost : o.dark }] });
      shard(s, [knee[0] - sx * 0.01, knee[1], knee[2]], [knee[0] + sx * 0.07, knee[1] + 0.12, knee[2]], 0.03, { color: ice ? FAHL.frost : o.shell, mat: ice ? 'ice' : 'bone', w: a });
    }
  }
  if (ice) {
    // jagged ice growing out of the shell, a cold core shining through
    for (let i = 0; i < 9; i++) {
      const z = 0.3 - rng() * 0.7, x = (rng() - 0.5) * 0.4, len = 0.14 + rng() * 0.22;
      shard(s, [x, 0.46, z], [x * 1.5, 0.5 + len, z - 0.08 - rng() * 0.12], 0.035 + rng() * 0.025, { color: mixColor(FAHL.frost, FAHL.frostDeep, rng()), mat: 'ice', w: 'body' });
    }
    for (const [, sx] of SIDES) s.rod([sx * 0.05, 0.545, 0.2], [sx * 0.12, 0.53, -0.26], 0.012, 0.006, { color: o.eye, mat: 'glow', w: 'body' });
  } else {
    // moss, mud and reeds of the moor
    for (let i = 0; i < 7; i++) {
      const z = 0.3 - rng() * 0.7, x = (rng() - 0.5) * 0.42;
      facet(s, 'dodeca', [x, 0.5 + rng() * 0.03, z], [0.07 + rng() * 0.05, 0.035, 0.07 + rng() * 0.05], [0, rng() * 3, 0], { color: mixColor(0x3d4a22, 0x596a2c, rng()), mat: 'wool', w: 'body' });
    }
    for (let i = 0; i < 6; i++) {
      const z = -0.05 - rng() * 0.4, x = (rng() - 0.5) * 0.3, len = 0.16 + rng() * 0.2;
      shard(s, [x, 0.5, z], [x + (rng() - 0.5) * 0.12, 0.52 + len, z - 0.06 - rng() * 0.1], 0.014, { color: mixColor(0x56602c, 0x8a8a4c, rng()), mat: 'wood', w: 'body' });
    }
    for (const [, sx] of SIDES) s.rod([sx * 0.1, 0.54, 0.16], [sx * 0.17, 0.52, -0.1], 0.008, 0.004, { color: FAHL.crack, mat: 'glow', w: 'body' });
  }
  return makeBlueprint({ sculpt: s, bones, joints: CRAWL_JOINTS,
    sockets: [{ name: 'head', bone: 'head', pos: [0, 0.38, 0.56] }, { name: 'chest', bone: 'body', pos: [0, 0.36, 0] }, { name: 'back', bone: 'body', pos: [0, 0.56, -0.05] },
      { name: 'mouth', bone: 'head', pos: [0, 0.3, 0.7] }],
    dims: { hipsY: 0.34, legLen: 0.6, contacts: [{ bone: 'body', off: [0, 0.03, 0], r: 0.17 }, { bone: 'jaw', off: [0, -0.02, 0.2], r: 0.03 },
      ...LEG_Z.flatMap((z, i) => SIDES.map(([S, sx]) => ({ bone: `b${i}${S}`, off: [sx * 0.14, -0.56, z * 0.25], r: 0 })))] }, height: o.height ?? 0.8, radius: o.radius ?? 0.62 });
}

/** Crawler pose: legs(i, side) -> [aY, aZ, bZ] in degrees (aY + = swept back, aZ + = lifted), rest merged in. */
function cp(o = {}, legs = null) {
  const out = {};
  for (let i = 0; i < 3; i++) for (const [S] of SIDES) {
    const l = legs ? legs(i, S) : [0, 0, 0];
    out[`a${i}${S}`] = [0, l[0], l[1]]; out[`b${i}${S}`] = [0, 0, l[2]];
  }
  return Object.assign(out, o);
}
const TUCK = (i) => [(i - 1) * 10, 26, -34];

function crawlLoco(ch, A) {
  ch.fill(0);
  const w = smoothstep(0.03, 0.3, A.move), run = smoothstep(0.5, 0.9, A.move), t = A.time;
  const p = gaitPhase(A, lerp(1.7, 3.3, run) * (0.3 + 0.7 * w));
  const swing = lerp(15, 25, run) * w, liftAmp = lerp(16, 24, run) * w;
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) {
    const names = CRAWL_LEG[i][k], q = shiftPhase(p, ((i + k) % 2) * 0.5), lift = Math.max(0, -Math.sin(TAU * q));
    const twitch = Math.max(0, Math.sin(t * 1.3 + i * 2.1 + k * 3.3 + A.seed) - 0.9) * 60 * (1 - w);
    CK.set(ch, names[0], 0, -Math.cos(TAU * q) * swing, lift * liftAmp + twitch);
    CK.set(ch, names[1], 0, 0, -lift * liftAmp * 0.6 - twitch * 0.5);
  }
  const s1 = Math.sin(TAU * p), br = Math.sin(t * 1.8 + A.seed);
  CK.set(ch, 'body', 2 * run * w + br * 0.8, s1 * 4 * w, Math.cos(TAU * p) * 3 * w);
  CK.set(ch, 'head', -4 * w + Math.sin(t * 0.8) * 2, -s1 * 4 * w + Math.sin(t * 0.47 + A.seed) * 12 * (1 - w), 0);
  CK.set(ch, 'jaw', 4 + Math.max(0, Math.sin(t * 2.9 + A.seed)) * 10 * (1 - 0.5 * w));
  CK.set(ch, 'tail1', 6 + 10 * run * w, -s1 * 12 * w + Math.sin(t * 1.1 + A.seed) * 10 * (1 - w), 0);
  CK.set(ch, 'tail2', 8 + 12 * run * w, -Math.sin(TAU * p - 0.8) * 16 * w + Math.sin(t * 1.1 + A.seed - 0.8) * 14 * (1 - w), 0);
  ch[CK.ROOT + 1] = br * 0.012 + Math.abs(s1) * 0.014 * w - 0.02 * run * w;
}

const CRAWL_CLIPS = {
  idle: loop((ch, t, A) => crawlLoco(ch, A), { loco: 0 }),
  walk: loop((ch, t, A) => crawlLoco(ch, A), { loco: 0.42 }),
  run: loop((ch, t, A) => crawlLoco(ch, A), { loco: 1 }),
  // bite: rear back, snap the mandibles shut
  attack1: clipDef(0.66, CK.keyframes([
    [0, cp()],
    [0.32, cp({ root: [0, 0.03, -0.14], body: [-12, 0, 0], head: [-14, 0, 0], jaw: [34, 0, 0], tail1: [20, 0, 0] }, (i) => [i === 0 ? -22 : 0, i === 0 ? 30 : 0, i === 0 ? -20 : 0])],
    [0.48, cp({ root: [0, -0.05, 0.3], body: [9, 0, 0], head: [8, 0, 0], jaw: [46, 0, 0] }, (i) => [i === 0 ? -30 : 14, 0, 0]), 'snap'],
    [0.56, cp({ root: [0, -0.05, 0.3], body: [9, 0, 0], head: [6, 0, 0], jaw: [-4, 0, 0] }, (i) => [i === 0 ? -30 : 14, 0, 0]), 'snap'],
    [1, cp()],
  ]), { marks: { hit: 0.5 } }),
  // leap: flatten, spring, land hard
  attack2: clipDef(1.05, CK.keyframes([
    [0, cp()],
    [0.3, cp({ root: [0, -0.13, -0.1], body: [4, 0, 0], head: [-10, 0, 0], jaw: [10, 0, 0], tail1: [26, 0, 0], tail2: [20, 0, 0] }, () => [0, 22, -10])],
    [0.44, cp({ root: [0, 0.42, 0.2], body: [-26, 0, 0], head: [4, 0, 0], jaw: [40, 0, 0], tail1: [-10, 0, 0] }, (i) => [34 - i * 6, -26, 30]), 'out'],
    [0.6, cp({ root: [0, 0.36, 0.5], body: [16, 0, 0], head: [-8, 0, 0], jaw: [50, 0, 0] }, (i) => [-26 + i * 8, 10, -20])],
    [0.7, cp({ root: [0, -0.12, 0.46], body: [8, 0, 0], head: [6, 0, 0], jaw: [0, 0, 0] }, () => [0, 24, -12]), 'in'],
    [0.86, cp({ root: [0, -0.04, 0.24] })],
    [1, cp()],
  ]), { marks: { hit: 0.66, start: 0.32, end: 0.7 } }),
  // spit: rear up on the hind legs, jaws wide
  special1: clipDef(1.2, CK.keyframes([
    [0, cp()],
    [0.3, cp({ root: [0, 0.16, -0.1], body: [-38, 0, 0], head: [16, 0, 0], jaw: [20, 0, 0], tail1: [-24, 0, 0] }, (i) => (i === 0 ? [-20, 50, -30] : i === 1 ? [0, 24, 0] : [16, -14, 10]))],
    [0.5, cp({ root: [0, 0.18, -0.14], body: [-44, 0, 0], head: [10, 0, 0], jaw: [52, 0, 0], tail1: [-24, 0, 0] }, (i) => (i === 0 ? [-30, 60, -30] : i === 1 ? [0, 28, 0] : [16, -14, 10]))],
    [0.6, cp({ root: [0, 0.12, 0.0], body: [-26, 0, 0], head: [26, 0, 0], jaw: [58, 0, 0], tail1: [-10, 0, 0] }, (i) => (i === 0 ? [-10, 40, -40] : i === 1 ? [0, 16, 0] : [10, -8, 6])), 'snap'],
    [0.8, cp({ root: [0, 0.02, 0.04], body: [-6, 0, 0], head: [10, 0, 0], jaw: [20, 0, 0] })],
    [1, cp()],
  ]), { marks: { hit: 0.58 } }),
  hit: clipDef(0.34, CK.keyframes([
    [0, cp()],
    [0.3, cp({ root: [0, -0.05, -0.12], body: [-8, 0, 8], head: [-12, 14, 0], jaw: [26, 0, 0] }, TUCK), 'snap'],
    [1, cp()],
  ])),
  stagger: clipDef(0.9, CK.keyframes([
    [0, cp()],
    [0.22, cp({ root: [0.06, -0.08, -0.16], body: [-10, 10, 12], head: [-12, 16, 0], jaw: [30, 0, 0] }, TUCK), 'snap'],
    [0.55, cp({ root: [-0.05, -0.1, -0.2], body: [6, -8, -10], head: [8, -16, 0], jaw: [10, 0, 0] }, (i, S) => (S === 'L' ? TUCK(i) : [0, 0, 0]))],
    [1, cp()],
  ])),
  // death: thrown on its back, legs curl in
  death: clipDef(1.4, CK.keyframes([
    [0, cp()],
    [0.22, cp({ root: [0, 0.3, -0.1], body: [-20, 0, 70], head: [-10, 0, 0], jaw: [40, 0, 0] }, () => [0, 30, 10]), 'out'],
    [0.46, cp({ root: [0.1, -0.1, -0.14], body: [0, 0, 178], head: [-16, 0, 0], jaw: [44, 0, 0], tail1: [-20, 0, 0] }, () => [0, 10, -8]), 'in'],
    [0.6, cp({ root: [0.1, -0.13, -0.14], body: [0, 0, 180], head: [-12, 0, 0], jaw: [30, 0, 0], tail1: [-20, 0, 0] }, (i) => [(i - 1) * -12, 14, 14])],
    [0.74, cp({ root: [0.1, -0.13, -0.14], body: [0, 0, 180], head: [-14, 0, 0], jaw: [36, 0, 0], tail1: [-24, 0, 0] }, (i) => [(i - 1) * -16, 18, -22])],
    [1, cp({ root: [0.1, -0.13, -0.14], body: [0, 0, 180], head: [-10, 0, 0], jaw: [16, 0, 0], tail1: [-26, 0, 0] }, (i) => [(i - 1) * -20, 24, -46])],
  ]), { after: null }),
};
const CRAWL_ALIASES = { bite: 'attack1', leap: 'attack2', pounce: 'attack2', spit: 'special1', burst: 'special1', roar: 'special1', taunt: 'special1', heavy: 'attack2' };

// ---------------------------------------------------------------------------------------------------------------------
// Irrlicht
// ---------------------------------------------------------------------------------------------------------------------
const NF = 6, NT = 3;
const WISP_JOINTS = ['core'];
for (let i = 0; i < NF; i++) WISP_JOINTS.push('fa' + i, 'fb' + i);
for (let i = 0; i < NT; i++) WISP_JOINTS.push('ta' + i, 'tb' + i);
const IK_ = channelKit(WISP_JOINTS, 2);
const CORE_Y = 1.02;
const FA = [], FB = [], TA = [], TB = [];
for (let i = 0; i < NF; i++) { FA.push('fa' + i); FB.push('fb' + i); }
for (let i = 0; i < NT; i++) { TA.push('ta' + i); TB.push('tb' + i); }

function buildWisp(o) {
  const s = new Sculpt();
  const bones = [{ name: 'root', parent: null, pos: [0, 0, 0] }, { name: 'core', parent: 'root', pos: [0, CORE_Y, 0] }];
  const hot = o.hot, mid = o.color, cold = o.cold;
  // a cold heart with hollow eyes inside a bud of flame, trailing one frayed tail
  s.ball([0, CORE_Y, 0], 0.1, { color: hot, mat: [0.3, 0, 1.35], w: 'core', seg: 8, rows: 6, noise: 0 });
  for (const [, sx] of SIDES) s.ball([sx * 0.045, CORE_Y + 0.015, 0.088], [0.024, 0.036, 0.016], { color: 0x04080a, mat: 'cloth', w: 'core', rot: [0, 0, sx * 0.5], noise: 0 });
  s.ball([0, CORE_Y - 0.052, 0.086], [0.03, 0.016, 0.014], { color: 0x04080a, mat: 'cloth', w: 'core', noise: 0 });
  for (let i = 0; i < NF; i++) {
    const a = (i / NF) * TAU + 1.047, front = Math.sin(a) > 0.8, big = !front && i % 2 === 0, len = front ? 0.2 : big ? 0.5 : 0.36, r0 = 0.105;
    const base = [Math.cos(a) * r0, CORE_Y - 0.02, Math.sin(a) * r0], mid1 = [Math.cos(a) * r0 * 1.05, CORE_Y + len * 0.45, Math.sin(a) * r0 * 1.05], tip = [Math.cos(a) * r0 * 0.25, CORE_Y + len, Math.sin(a) * r0 * 0.25];
    bones.push({ name: 'fa' + i, parent: 'core', pos: base }, { name: 'fb' + i, parent: 'fa' + i, pos: mid1 });
    s.tube({ seg: 5, color: mid, mat: [0.6, 0, 0.7], noise: 0.14, cap: ['round', 'flat'],
      rings: [{ p: [base[0] * 0.7, base[1] - 0.1, base[2] * 0.7], r: 0.035, w: 'core', c: cold }, { p: base, r: front ? 0.04 : big ? 0.07 : 0.055, w: 'fa' + i },
        { p: mid1, r: front ? 0.024 : big ? 0.05 : 0.036, w: { ['fa' + i]: 0.5, ['fb' + i]: 0.5 }, c: mixColor(mid, cold, 0.45) }, { p: tip, r: 0.004, w: 'fb' + i, c: cold }] });
  }
  for (let i = 0; i < NT; i++) {
    const a = (i / NT) * TAU + 1.1, r0 = 0.035, len = 0.5 + i * 0.16;
    const base = [Math.cos(a) * r0, CORE_Y - 0.09, Math.sin(a) * r0], mid1 = [Math.cos(a) * r0 * 0.8, CORE_Y - 0.09 - len * 0.5, Math.sin(a) * r0 * 0.8], tip = [0, CORE_Y - 0.09 - len, 0];
    bones.push({ name: 'ta' + i, parent: 'core', pos: base }, { name: 'tb' + i, parent: 'ta' + i, pos: mid1 });
    s.tube({ seg: 4, color: cold, mat: [0.7, 0, 0.5], noise: 0.14, cap: ['round', 'flat'],
      rings: [{ p: base, r: 0.05, w: 'ta' + i, c: mid }, { p: mid1, r: 0.03, w: { ['ta' + i]: 0.5, ['tb' + i]: 0.5 } }, { p: tip, r: 0.003, w: 'tb' + i, c: shade(cold, 0.45) }] });
  }
  return makeBlueprint({ sculpt: s, bones, joints: WISP_JOINTS,
    sockets: [{ name: 'head', bone: 'core', pos: [0, CORE_Y, 0] }, { name: 'chest', bone: 'core', pos: [0, CORE_Y, 0] }, { name: 'lantern', bone: 'core', pos: [0, CORE_Y, 0] }],
    dims: { hipsY: CORE_Y, legLen: 0.8 }, height: 1.5, radius: 0.3 });
}

/** Pose parameters of the wisp, reused every frame. */
const WP = { lean: 0, wild: 0, droop: 0, spin: 0, lift: 0, fwd: 0, swell: 0, gone: 0 };
const wispParams = () => { WP.lean = WP.wild = WP.droop = WP.spin = WP.lift = WP.fwd = WP.swell = WP.gone = 0; return WP; };

/**
 * Procedural pose of the wisp from WP. lean: forward tilt in degrees, wild: flicker 0..1, swell / gone: extra
 * channels, lift / fwd: root offset in metres, droop: flames sag 0..1, spin: extra yaw in degrees.
 */
function wispPose(ch, A, o) {
  ch.fill(0);
  const t = A.time, sd = A.seed, wild = o.wild, lean = o.lean + A.move * 26, droop = o.droop;
  const sp = 1 + wild * 2.4;
  IK_.set(ch, 'core', lean + Math.sin(t * 1.3 + sd) * 4, o.spin + Math.sin(t * 0.5 + sd) * 20, Math.sin(t * 1.7 + sd * 2) * 5);
  for (let i = 0; i < NF; i++) {
    const a = (i / NF) * TAU + 1.047, ph = t * 3.1 * sp + i * 1.9 + sd;
    const out = wild * 30 + droop * 95, wob = 5 + wild * 14;
    // tilt outwards around the tangent of the ring, plus a travelling flicker
    const ox = Math.sin(a) * out + Math.sin(ph) * wob - lean * 0.5, oz = -Math.cos(a) * out + Math.cos(ph * 1.3) * wob;
    IK_.set(ch, FA[i], ox, 0, oz);
    IK_.set(ch, FB[i], -Math.sin(a) * droop * 30 + Math.sin(ph - 1.1) * wob * 1.6 - lean * 0.6, 0, Math.cos(a) * droop * 30 + Math.cos(ph * 1.3 - 1.1) * wob * 1.6);
  }
  for (let i = 0; i < NT; i++) {
    const ph = t * 2.1 * sp + i * 2.4 + sd;
    IK_.set(ch, TA[i], Math.sin(ph) * (7 + wild * 5) + lean * 0.9, 0, Math.cos(ph * 0.8) * (7 + wild * 5));
    IK_.set(ch, TB[i], Math.sin(ph - 1) * (12 + wild * 8) + lean * 0.7, 0, Math.cos(ph * 0.8 - 1) * (12 + wild * 8));
  }
  ch[IK_.ROOT] = Math.sin(t * 0.83 + sd) * 0.05 * (1 - droop);
  ch[IK_.ROOT + 1] = Math.sin(t * 1.45 + sd) * 0.07 * (1 - droop) + o.lift;
  ch[IK_.ROOT + 2] = o.fwd;
  ch[IK_.EXTRA] = o.swell;
  ch[IK_.EXTRA + 1] = o.gone;
}
const bump = (t, a, b, c) => smoothstep(a, b, t) * (1 - smoothstep(b, c, t));

const WISP_CLIPS = {
  idle: loop((ch, t, A) => wispPose(ch, A, wispParams()), { loco: 0 }),
  walk: loop((ch, t, A) => wispPose(ch, A, wispParams()), { loco: 0.42 }),
  run: loop((ch, t, A) => { const o = wispParams(); o.wild = 0.25; wispPose(ch, A, o); }, { loco: 1 }),
  // dart: recoil, lash forward, flare
  attack1: clipDef(0.7, (ch, t, A) => {
    const back = bump(t, 0, 0.3, 0.46), go = bump(t, 0.36, 0.5, 0.9), o = wispParams();
    o.lean = -30 * back + 50 * go; o.fwd = -0.16 * back + 0.5 * go; o.lift = 0.1 * back - 0.14 * go; o.wild = 0.3 + go * 0.7; o.swell = go * 0.45;
    wispPose(ch, A, o);
  }, { marks: { hit: 0.5 } }),
  // burst of sparks: spin up and throw the flames outward
  attack2: clipDef(1.0, (ch, t, A) => {
    const wind = smoothstep(0, 0.5, t), out = bump(t, 0.46, 0.58, 0.95), o = wispParams();
    o.spin = wind * wind * 540; o.lift = 0.14 * wind - 0.1 * out; o.wild = wind * 0.6 + out; o.swell = wind * 0.25 + out * 0.5; o.droop = out * 0.5;
    wispPose(ch, A, o);
  }, { marks: { hit: 0.56 } }),
  // swell and explode: the bud opens around the hollow face, the tell is long and unmistakable
  special1: clipDef(1.5, (ch, t, A) => {
    const grow = smoothstep(0, 0.78, t), boom = smoothstep(0.8, 0.86, t), o = wispParams();
    o.swell = grow + Math.sin(t * t * 90) * 0.12 * grow * (1 - boom) + boom * 1.6; o.wild = grow; o.lift = 0.1 * grow; o.droop = boom * 0.8; o.gone = smoothstep(0.86, 1, t);
    wispPose(ch, A, o);
  }, { marks: { hit: 0.84, warn: 0.1 }, after: null }),
  hit: clipDef(0.34, (ch, t, A) => {
    const k = bump(t, 0, 0.25, 1), o = wispParams();
    o.lean = -34 * k; o.fwd = -0.2 * k; o.wild = k; o.swell = -0.25 * k; o.droop = 0.3 * k;
    wispPose(ch, A, o);
  }),
  stagger: clipDef(0.9, (ch, t, A) => {
    const k = bump(t, 0, 0.2, 1), o = wispParams();
    o.lean = -40 * k; o.fwd = -0.3 * k; o.lift = -0.3 * k; o.wild = k; o.swell = -0.35 * k; o.droop = 0.5 * k; o.spin = 200 * smoothstep(0, 1, t) * k;
    wispPose(ch, A, o);
  }),
  death: clipDef(1.2, (ch, t, A) => {
    const flare = bump(t, 0, 0.12, 0.4), k = smoothstep(0.1, 1, t), o = wispParams();
    o.swell = flare * 0.7 - k * 0.5; o.wild = 1 - k; o.droop = k; o.lift = -0.75 * k * k; o.gone = smoothstep(0.55, 1, t);
    wispPose(ch, A, o);
  }, { after: null }),
};
const WISP_ALIASES = { explode: 'special1', swell: 'special1', burst: 'attack2', zap: 'attack1', dart: 'attack1', roar: 'attack2', taunt: 'attack2', heavy: 'attack2' };

/** Scale and glow of the wisp follow its swell / gone channels; the light never sits still. */
function wispHook(rig, state) {
  const core = rig.bones.core;
  return (a) => {
    const swell = a.ch[IK_.EXTRA], gone = clamp01(a.ch[IK_.EXTRA + 1]);
    const pulse = 0.5 + 0.5 * Math.sin(a.time * 5.3 + a.seed) * Math.sin(a.time * 1.9);
    core.scale.setScalar(Math.max(0.001, (1 + swell * 0.85 + pulse * 0.06) * (1 - gone)));
    rig.setGlow(state.glow * (0.85 + pulse * 0.3 + Math.max(0, swell) * 1.2));
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// registration
// ---------------------------------------------------------------------------------------------------------------------
const WOLVES = {
  fahlwolf: { scale: 1, look: { fur: 0xaaa199, dark: 0x5e5552, belly: 0xd0c8be, eye: FAHL.eye, crack: FAHL.crack, seed: 7 }, clips: WOLF_CLIPS },
  grauzahn: { scale: 1.72, look: { fur: 0x8c8480, dark: 0x4a4240, belly: 0xb4aca4, eye: 0xe8f6ff, crack: 0xbfe2ff, seed: 11, ridgeLen: 1.5, maneLen: 1.25, scars: true, tornEar: true, blind: true },
    clips: slowed(WOLF_CLIPS, 1.22) },
};
const CRAWLERS = {
  moorkriecher: { scale: 1, look: { kind: 'moor', shell: 0x7a7450, dark: 0x3c3c2a, belly: 0x8a8a5c, leg: 0x55563c, eye: 0xc8f08a, seed: 3, height: 0.8, radius: 0.62 } },
  eisbrut: { scale: 0.74, look: { kind: 'ice', shell: 0x9cc4d8, dark: 0x34506a, belly: 0x54789a, leg: 0x7fa9c2, eye: 0xd6f4ff, seed: 9, height: 0.86, radius: 0.6 } },
};

/** Register the wolf, crawler and wisp models. */
export function registerBeasts() {
  for (const id in WOLVES) {
    const d = WOLVES[id];
    registerModel(id, (opts = {}) => makeCreature(cachedBlueprint(id, () => buildWolf(d.look)),
      { id, scale: (opts.scale ?? 1) * d.scale, clips: d.clips, aliases: WOLF_ALIASES, runSpeed: 7.5 * Math.sqrt(d.scale), seed: opts.seed, dimScale: opts.scale ?? 1 }));
  }
  for (const id in CRAWLERS) {
    const d = CRAWLERS[id];
    registerModel(id, (opts = {}) => makeCreature(cachedBlueprint(id, () => buildCrawler(d.look)),
      { id, scale: (opts.scale ?? 1) * d.scale, clips: CRAWL_CLIPS, aliases: CRAWL_ALIASES, runSpeed: 4.5, seed: opts.seed, dimScale: opts.scale ?? 1 }));
  }
  registerModel('irrlicht', (opts = {}) => {
    const bp = cachedBlueprint('irrlicht', () => buildWisp({ hot: 0xd8fff0, color: 0x58d8bc, cold: 0x1f7890 }));
    const ch = makeCreature(bp, { id: 'irrlicht', scale: opts.scale ?? 1, clips: WISP_CLIPS, aliases: WISP_ALIASES, extraChannels: 2, runSpeed: 4, seed: opts.seed, dimScale: opts.scale ?? 1 });
    const state = { glow: 1 };
    ch.anim.addHook(wispHook(ch.rig, state));
    ch.setGlow = (v) => { state.glow = v; };
    ch.hover = CORE_Y * (opts.scale ?? 1);
    return ch;
  });
}
