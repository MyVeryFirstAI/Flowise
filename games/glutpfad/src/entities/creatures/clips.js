// Extra clips in the humanoid channel format (anim.js): telegraphed boss and brute moves, ranged shots, the flight set
// of the harpies and a wrapper that turns any humanoid clip into a floating one. Angles are degrees in the mirrored
// convention of anim.js (x− swings a limb forward, y+/z+ outward); hip offsets are in hip heights.
import { HUMANOID, CHANNELS, authoring } from '../anim.js';
import { clamp01, smoothstep, lerp } from '../../core/util.js';

const { clip, keyframes, locomotion, setJ, addJ, STAND, READY, P } = authoring;
const { JOINT, HIP, IK } = CHANNELS;
const DEG = Math.PI / 180;

/** Fast shiver added on top of a pose between t0 and t1 (roars, strain, channelled spells). */
function tremble(ch, A, t, t0, t1, amount = 1) {
  if (t <= t0 || t >= t1) return;
  const k = smoothstep(t0, t0 + 0.06, t) * (1 - smoothstep(t1 - 0.08, t1, t)) * amount;
  const a = Math.sin(A.time * 41) * k, b = Math.sin(A.time * 29 + 1) * k;
  ch[JOINT.head * 3 + 1] += 4 * a * DEG; ch[JOINT.head * 3 + 2] += 3 * b * DEG;
  ch[JOINT.chest * 3 + 2] += 1.5 * b * DEG; ch[JOINT.armL * 3] += 2 * a * DEG; ch[JOINT.armR * 3] -= 2 * a * DEG;
}

// --- melee --------------------------------------------------------------------------------------------------------
const SLAM_UP = { hip: [0, -0.04, -0.07], hips: [-6, 0, 0], spine: [-10, 0, 0], chest: [-16, 0, 0], neck: [6, 0, 0], head: [10, 0, 0],
  shL: [0, 0, 16], shR: [0, 0, 16], armL: [-168, 0, 12], foreL: [-52, 0, 0], armR: [-168, 0, 12], foreR: [-52, 0, 0], handR: [-20, 0, 0],
  stepL: [0.07, 0, 0.1, 0, 8], stepR: [0.07, 0, -0.12, 0, 22] };
const SLAM_DOWN = { hip: [0, -0.28, 0.13], hips: [24, 0, 0], spine: [26, 0, 0], chest: [20, 0, 0], neck: [-14, 0, 0], head: [-18, 0, 0],
  armL: [-58, -12, 6], foreL: [-10, 0, 0], handL: [30, 0, 0], armR: [-58, -12, 6], foreR: [-10, 0, 0], handR: [44, 0, 0],
  stepL: [0.08, 0, 0.32, 0, 6], stepR: [0.08, 0, -0.14, 24, 22] };
const slamKeys = keyframes([
  [0, READY], [0.3, P(READY, SLAM_UP), 'out'],
  [0.46, P(READY, { ...SLAM_UP, hip: [0, -0.02, -0.09], chest: [-20, 0, 0], armL: [-174, 0, 12], armR: [-174, 0, 12] }), 'lin'],
  [0.56, P(READY, SLAM_DOWN), 'in'], [0.8, P(READY, { ...SLAM_DOWN, hip: [0, -0.26, 0.12] }), 'lin'], [1, READY],
]);

const SWEEP_BACK = { hip: [0, -0.13, -0.04], hips: [2, -42, 0], spine: [4, -16, 0], chest: [0, -28, 0], neck: [0, 16, 0], head: [0, 40, 0],
  shR: [0, 0, 8], armR: [-16, 52, 82], foreR: [-34, 0, 0], handR: [30, 0, 0], armL: [-34, 0, 30], foreL: [-62, 0, 0],
  stepL: [0.06, 0, 0.16, 0, 0], stepR: [0.1, 0, -0.18, 0, 40] };
const SWEEP_THROUGH = { hip: [0, -0.18, 0.09], hips: [6, 32, 0], spine: [9, 14, 0], chest: [9, 36, 0], neck: [0, -14, 0], head: [0, -32, 0],
  armR: [-28, -116, 70], foreR: [-8, 0, 0], handR: [40, 0, 0], armL: [26, 0, 26], foreL: [-70, 0, 0],
  stepL: [0.06, 0, 0.32, 0, 0], stepR: [0.1, 0.02, -0.2, 30, 36] };
const sweepKeys = keyframes([
  [0, READY], [0.3, P(READY, SWEEP_BACK), 'out'], [0.43, P(READY, { ...SWEEP_BACK, chest: [0, -32, 0], armR: [-14, 58, 84] }), 'lin'],
  [0.5, P(READY, { hip: [0, -0.17, 0.05], hips: [4, -4, 0], spine: [7, 0, 0], chest: [6, 2, 0], head: [0, 4, 0], armR: [-24, -30, 80], foreR: [-10, 0, 0], handR: [40, 0, 0],
    armL: [-6, 0, 28], foreL: [-66, 0, 0], stepL: [0.06, 0, 0.3, 0, 0], stepR: [0.1, 0, -0.2, 20, 38] }), 'in'],
  [0.57, P(READY, SWEEP_THROUGH), 'lin'], [0.78, P(READY, { ...SWEEP_THROUGH, armR: [-24, -124, 64] }), 'out'], [1, READY],
]);

const ROAR_OPEN = { hip: [0, -0.07, 0.03], hips: [-4, 0, 0], spine: [-10, 0, 0], chest: [-18, 0, 0], neck: [-10, 0, 0], head: [-24, 0, 0],
  shL: [0, 0, 10], shR: [0, 0, 10], armL: [-4, 26, 60], foreL: [-42, 0, 0], armR: [-4, 26, 60], foreR: [-42, 0, 0],
  stepL: [0.11, 0, 0.04, 0, 18], stepR: [0.11, 0, -0.04, 0, 20] };
const roarKeys = keyframes([
  [0, STAND],
  [0.18, P(STAND, { hip: [0, -0.16, 0.0], hips: [10, 0, 0], spine: [18, 0, 0], chest: [16, 0, 0], head: [-4, 0, 0], armL: [-14, 0, 22], foreL: [-84, 0, 0],
    armR: [-14, 0, 22], foreR: [-84, 0, 0], stepL: [0.09, 0, 0.03, 0, 16], stepR: [0.09, 0, -0.03, 0, 18] }), 'out'],
  [0.34, P(STAND, ROAR_OPEN), 'snap'], [0.56, P(STAND, { ...ROAR_OPEN, spine: [-8, 0, 4], chest: [-16, 6, 0], head: [-22, 10, 0] })],
  [0.76, P(STAND, { ...ROAR_OPEN, spine: [-8, 0, -4], chest: [-16, -6, 0], head: [-22, -10, 0] })],
  [0.88, P(STAND, { hip: [0, -0.06, 0.02], spine: [2, 0, 0], chest: [-4, 0, 0], head: [-8, 0, 0], armL: [-4, 0, 30], foreL: [-50, 0, 0], armR: [-4, 0, 30], foreR: [-50, 0, 0] })],
  [1, STAND],
]);

const stompKeys = keyframes([
  [0, STAND],
  [0.3, P(STAND, { hip: [0.05, -0.03, -0.02], hips: [-6, 0, 5], spine: [-6, 0, -4], chest: [-6, 0, 0], head: [4, 0, 0], armL: [-24, 0, 44], foreL: [-52, 0, 0],
    armR: [-24, 0, 44], foreR: [-52, 0, 0], stepR: [0.09, 0.5, 0.12, -24, 10] }), 'out'],
  [0.44, P(STAND, { hip: [0.06, -0.02, -0.03], hips: [-8, 0, 6], spine: [-8, 0, -4], chest: [-8, 0, 0], head: [6, 0, 0], armL: [-30, 0, 48], foreL: [-50, 0, 0],
    armR: [-30, 0, 48], foreR: [-50, 0, 0], stepR: [0.09, 0.56, 0.14, -28, 10] }), 'lin'],
  [0.53, P(STAND, { hip: [-0.02, -0.22, 0.07], hips: [12, 0, -2], spine: [16, 0, 0], chest: [10, 0, 0], head: [-12, 0, 0], armL: [12, 0, 32], foreL: [-30, 0, 0],
    armR: [12, 0, 32], foreR: [-30, 0, 0], stepR: [0.11, 0, 0.26, 0, 10] }), 'in'],
  [0.78, P(STAND, { hip: [-0.02, -0.2, 0.07], hips: [12, 0, -2], spine: [15, 0, 0], chest: [10, 0, 0], head: [-10, 0, 0], armL: [10, 0, 30], foreL: [-34, 0, 0],
    armR: [10, 0, 30], foreR: [-34, 0, 0], stepR: [0.11, 0, 0.26, 0, 10] }), 'lin'],
  [1, STAND],
]);

const LEAP_AIR = { hip: [0, 0.5, 0.05], hips: [-8, 0, 0], spine: [-12, 0, 0], chest: [-16, 0, 0], neck: [4, 0, 0], head: [8, 0, 0],
  shR: [0, 0, 14], armR: [-162, 0, 14], foreR: [-72, 0, 0], handR: [-16, 0, 0], armL: [-150, 0, 22], foreL: [-60, 0, 0],
  stepL: [0.06, 0.52, 0.14, 24, 0], stepR: [0.07, 0.4, -0.22, 44, 10] };
const LEAP_LAND = { hip: [0, -0.3, 0.17], hips: [20, 4, 0], spine: [20, 4, 0], chest: [16, 8, 0], neck: [-12, 0, 0], head: [-14, -6, 0],
  armR: [-38, -12, 8], foreR: [-8, 0, 0], handR: [54, 0, 0], armL: [-20, 0, 20], foreL: [-36, 0, 0],
  stepL: [0.07, 0, 0.42, 0, 0], stepR: [0.09, 0.02, -0.2, 40, 30] };
const leapKeys = keyframes([
  [0, READY],
  [0.22, P(READY, { hip: [0, -0.32, -0.04], hips: [16, 0, 0], spine: [20, 0, 0], chest: [10, 0, 0], head: [-16, 0, 0], armR: [22, 0, 20], foreR: [-84, 0, 0],
    armL: [22, 0, 20], foreL: [-64, 0, 0] }), 'out'],
  [0.44, P(READY, LEAP_AIR), 'out'],
  [0.58, P(READY, { ...LEAP_AIR, hip: [0, 0.22, 0.1], stepL: [0.06, 0.2, 0.32, -12, 0], stepR: [0.07, 0.24, -0.16, 30, 10] }), 'in'],
  [0.66, P(READY, LEAP_LAND), 'lin'], [0.86, P(READY, { ...LEAP_LAND, hip: [0, -0.28, 0.16] }), 'lin'], [1, READY],
]);

const SUMMON_UP = { hip: [0, -0.02, -0.04], spine: [-8, 0, 0], chest: [-14, 0, 0], neck: [6, 0, 0], head: [14, 0, 0], shL: [0, 0, 14], shR: [0, 0, 14],
  armL: [-150, 0, 34], foreL: [-30, 0, 0], handL: [-20, 0, 0], armR: [-150, 0, 34], foreR: [-30, 0, 0], handR: [-20, 0, 0],
  stepL: [0.07, 0, 0.04, 0, 12], stepR: [0.07, 0, -0.06, 0, 16] };
const summonKeys = keyframes([
  [0, STAND],
  [0.24, P(STAND, { hip: [0, -0.14, 0.02], spine: [14, 0, 0], chest: [10, 0, 0], head: [-10, 0, 0], armL: [-30, -24, 10], foreL: [-104, 0, 0],
    armR: [-30, -24, 10], foreR: [-104, 0, 0], stepL: [0.06, 0, 0.04, 0, 12], stepR: [0.06, 0, -0.06, 0, 16] }), 'out'],
  [0.46, P(STAND, SUMMON_UP), 'out'], [0.78, P(STAND, { ...SUMMON_UP, hip: [0, 0, -0.05], chest: [-17, 0, 0], armL: [-156, 0, 38], armR: [-156, 0, 38] }), 'lin'],
  [0.88, P(STAND, { hip: [0, -0.12, 0.06], spine: [14, 0, 0], chest: [10, 0, 0], head: [-8, 0, 0], armL: [-70, 0, 20], foreL: [-20, 0, 0], armR: [-70, 0, 20], foreR: [-20, 0, 0] }), 'in'],
  [1, STAND],
]);

const GUARD2 = { hip: [0, -0.08, 0], spine: [6, 0, 0], chest: [4, 0, 0], head: [-4, 0, 0], armR: [-14, 0, 16], foreR: [-76, 0, 0], handR: [18, 0, 0],
  armL: [-14, 0, 16], foreL: [-76, 0, 0], handL: [18, 0, 0], stepL: [0.05, 0, 0.12, 0, 0], stepR: [0.07, 0, -0.12, 0, 30] };
const TWIN_OPEN = { hip: [0, -0.1, -0.05], spine: [-4, 0, 0], chest: [-10, 0, 0], head: [4, 0, 0], shL: [0, 0, 8], shR: [0, 0, 8],
  armR: [-10, 34, 82], foreR: [-64, 0, 0], handR: [30, 0, 0], armL: [-10, 34, 82], foreL: [-64, 0, 0], handL: [30, 0, 0] };
const TWIN_CROSS = { hip: [0, -0.16, 0.11], hips: [8, 0, 0], spine: [13, 0, 0], chest: [14, 0, 0], neck: [-8, 0, 0], head: [-10, 0, 0],
  armR: [-30, -98, 62], foreR: [-18, 0, 0], handR: [44, 0, 0], armL: [-30, -98, 62], foreL: [-18, 0, 0], handL: [44, 0, 0],
  stepL: [0.05, 0, 0.32, 0, 0], stepR: [0.07, 0.02, -0.16, 30, 30] };
const twinKeys = keyframes([
  [0, GUARD2], [0.28, P(GUARD2, TWIN_OPEN), 'out'], [0.36, P(GUARD2, { ...TWIN_OPEN, chest: [-12, 0, 0] }), 'lin'],
  [0.46, P(GUARD2, TWIN_CROSS), 'in'], [0.66, P(GUARD2, { ...TWIN_CROSS, armR: [-26, -106, 58], armL: [-26, -106, 58] }), 'out'], [1, GUARD2],
]);

const flurryKeys = keyframes([
  [0, GUARD2],
  [0.1, P(GUARD2, { hips: [0, -22, 0], chest: [0, -22, 0], head: [0, 30, 0], armR: [-8, 28, 76], foreR: [-82, 0, 0], handR: [34, 0, 0] }), 'out'],
  [0.2, P(GUARD2, { hip: [0, -0.1, 0.06], hips: [3, 14, 0], chest: [5, 24, 0], head: [0, -22, 0], armR: [-10, -112, 62], foreR: [-22, 0, 0], handR: [42, 0, 0],
    stepL: [0.05, 0, 0.24, 0, 0] }), 'in'],
  [0.32, P(GUARD2, { hip: [0, -0.1, 0.08], hips: [3, 22, 0], chest: [2, 26, 0], head: [0, -26, 0], armR: [-6, -124, 56], foreR: [-40, 0, 0],
    armL: [-8, 28, 76], foreL: [-82, 0, 0], handL: [34, 0, 0], stepL: [0.05, 0, 0.26, 0, 0] }), 'out'],
  [0.42, P(GUARD2, { hip: [0, -0.1, 0.12], hips: [3, -14, 0], chest: [5, -24, 0], head: [0, 22, 0], armL: [-10, -112, 62], foreL: [-22, 0, 0], handL: [42, 0, 0],
    armR: [0, 20, 40], foreR: [-60, 0, 0], stepL: [0.05, 0, 0.3, 0, 0] }), 'in'],
  [0.58, P(GUARD2, { hip: [0, -0.03, 0.1], spine: [-8, 0, 0], chest: [-14, 0, 0], head: [8, 0, 0], shL: [0, 0, 12], shR: [0, 0, 12], armR: [-156, 0, 20], foreR: [-66, 0, 0],
    armL: [-156, 0, 20], foreL: [-66, 0, 0], stepL: [0.05, 0, 0.3, 0, 0] }), 'out'],
  [0.68, P(GUARD2, { hip: [0, -0.22, 0.18], hips: [16, 0, 0], spine: [18, 0, 0], chest: [14, 0, 0], head: [-14, 0, 0], armR: [-40, -14, 10], foreR: [-8, 0, 0], handR: [52, 0, 0],
    armL: [-40, -14, 10], foreL: [-8, 0, 0], handL: [52, 0, 0], stepL: [0.05, 0, 0.42, 0, 0], stepR: [0.07, 0.02, -0.18, 36, 30] }), 'in'],
  [0.86, P(GUARD2, { hip: [0, -0.2, 0.17], hips: [16, 0, 0], spine: [17, 0, 0], chest: [14, 0, 0], head: [-12, 0, 0], armR: [-36, -16, 10], foreR: [-12, 0, 0], handR: [50, 0, 0],
    armL: [-36, -16, 10], foreL: [-12, 0, 0], handL: [50, 0, 0], stepL: [0.05, 0, 0.42, 0, 0], stepR: [0.07, 0.02, -0.18, 36, 30] }), 'lin'],
  [1, GUARD2],
]);

const THRUST_OUT = { hip: [0, -0.21, 0.2], hips: [8, 12, 0], spine: [10, 6, 0], chest: [6, 20, 0], neck: [-6, -8, 0], head: [-8, -18, 0],
  armR: [-86, -14, 6], foreR: [-6, 0, 0], handR: [76, 0, 0], armL: [20, 0, 24], foreL: [-60, 0, 0],
  stepL: [0.05, 0, 0.5, 0, 0], stepR: [0.09, 0.02, -0.24, 34, 30] };
const thrustKeys = keyframes([
  [0, READY],
  [0.3, P(READY, { hip: [0, -0.11, -0.07], hips: [0, -34, 0], spine: [2, -10, 0], chest: [0, -20, 0], neck: [0, 16, 0], head: [0, 40, 0],
    armR: [14, -8, 30], foreR: [-112, 0, 0], handR: [80, 0, 0], armL: [-50, -20, 10], foreL: [-30, 0, 0] }), 'out'],
  [0.42, P(READY, { hip: [0, -0.12, -0.08], hips: [0, -36, 0], spine: [2, -10, 0], chest: [0, -22, 0], neck: [0, 16, 0], head: [0, 42, 0],
    armR: [18, -8, 30], foreR: [-116, 0, 0], handR: [80, 0, 0], armL: [-54, -20, 10], foreL: [-26, 0, 0] }), 'lin'],
  [0.5, P(READY, THRUST_OUT), 'in'], [0.72, P(READY, { ...THRUST_OUT, hip: [0, -0.2, 0.19] }), 'lin'], [1, READY],
]);

// shield bash: coil behind the shield, drive it forward off the back foot
const BASH_COIL = { hip: [0, -0.1, -0.06], hips: [0, 30, 0], spine: [2, 8, 0], chest: [0, 18, 0], neck: [0, -14, 0], head: [0, -34, 0],
  armL: [-24, 14, 26], foreL: [-108, 0, 0], armR: [10, 0, 16], foreR: [-40, 0, 0] };
const BASH_OUT = { hip: [0, -0.17, 0.2], hips: [6, -14, 0], spine: [8, -6, 0], chest: [6, -22, 0], neck: [-4, 8, 0], head: [-6, 22, 0],
  armL: [-80, -26, 8], foreL: [-36, 0, 0], armR: [26, 0, 18], foreR: [-50, 0, 0], stepR: [0.05, 0, 0.44, 0, 0], stepL: [0.09, 0.02, -0.22, 34, 30] };
const bashKeys = keyframes([
  [0, READY], [0.34, P(READY, BASH_COIL), 'out'], [0.46, P(READY, { ...BASH_COIL, hip: [0, -0.12, -0.08], chest: [0, 22, 0] }), 'lin'],
  [0.56, P(READY, BASH_OUT), 'in'], [0.74, P(READY, { ...BASH_OUT, hip: [0, -0.16, 0.19] }), 'lin'], [1, READY],
]);

// --- ranged ----------------------------------------------------------------------------------------------------------
const XBOW_AIM = { hip: [0, -0.06, 0], hips: [0, -30, 0], spine: [2, -6, 0], chest: [0, -8, 0], neck: [0, 18, 0], head: [2, 24, 0],
  shR: [0, 0, 6], armR: [-84, -14, 10], foreR: [-12, 0, 0], handR: [0, 0, 0], armL: [-66, -46, 6], foreL: [-52, 0, 0], handL: [0, 0, -20],
  stepL: [0.04, 0, 0.18, 0, 0], stepR: [0.06, 0, -0.16, 0, 44] };
const crossbowKeys = keyframes([
  [0, P(STAND, { armR: [-30, -14, 8], foreR: [-58, 0, 0] })], [0.34, XBOW_AIM, 'out'], [0.6, XBOW_AIM, 'lin'],
  [0.66, P(XBOW_AIM, { hip: [0, -0.07, -0.03], chest: [-5, -8, 0], armR: [-92, -14, 10], foreR: [-22, 0, 0], head: [6, 24, 0] }), 'snap'],
  [0.8, XBOW_AIM], [1, P(STAND, { armR: [-30, -14, 8], foreR: [-58, 0, 0] })],
]);

/** Bow shot in one clip (draw → hold → loose), reusing the bow clips so string and arrow stay in sync. */
function bowShot(ch, t, A) {
  if (t < 0.5) HUMANOID.bow_draw.fn(ch, t / 0.5, A);
  else if (t < 0.64) HUMANOID.bow_draw.fn(ch, 1, A);
  else HUMANOID.bow_release.fn(ch, (t - 0.64) / 0.36, A);
}

// --- breath / charge -------------------------------------------------------------------------------------------------
const BREATH_OUT = { hip: [0, -0.17, 0.09], hips: [10, 0, 0], spine: [18, 0, 0], chest: [14, 0, 0], neck: [-6, 0, 0], head: [-6, 0, 0],
  armL: [22, 0, 36], foreL: [-30, 0, 0], armR: [22, 0, 36], foreR: [-30, 0, 0], stepL: [0.09, 0, 0.15, 0, 10], stepR: [0.09, 0, -0.1, 0, 20] };
const breathKeys = keyframes([
  [0, STAND],
  [0.28, P(STAND, { hip: [0, -0.04, -0.07], spine: [-12, 0, 0], chest: [-20, 0, 0], neck: [-8, 0, 0], head: [-14, 0, 0], shL: [0, 0, 8], shR: [0, 0, 8],
    armL: [12, 0, 28], foreL: [-44, 0, 0], armR: [12, 0, 28], foreR: [-44, 0, 0] }), 'out'],
  [0.42, P(STAND, { hip: [0, -0.03, -0.08], spine: [-14, 0, 0], chest: [-23, 0, 0], neck: [-8, 0, 0], head: [-16, 0, 0], shL: [0, 0, 10], shR: [0, 0, 10],
    armL: [14, 0, 30], foreL: [-44, 0, 0], armR: [14, 0, 30], foreR: [-44, 0, 0] }), 'lin'],
  [0.52, P(STAND, BREATH_OUT), 'in'], [0.88, P(STAND, BREATH_OUT), 'lin'], [1, STAND],
]);

/**
 * Clips shared by several humanoid-skeleton creatures. Every one-shot carries marks.hit (0..1) for the strike frame;
 * marks.start is the end of the wind-up (the swing is released, the leap leaves the ground), marks.end the last active frame.
 */
export const EXTRA = {
  slam: clip(1.3, slamKeys, { hold: [0, 0], marks: { hit: 0.56, start: 0.46, end: 0.62 } }),
  sweep: clip(1.15, sweepKeys, { hold: [0.6, 0], marks: { hit: 0.54, start: 0.47, end: 0.6 } }),
  roar: clip(1.7, (ch, t, A) => { roarKeys(ch, t); tremble(ch, A, t, 0.32, 0.84); }, { hold: [0.2, 0.2], marks: { hit: 0.36 } }),
  stomp: clip(1.05, stompKeys, { hold: [0.4, 0.4], marks: { hit: 0.53 } }),
  leap: clip(1.25, leapKeys, { hold: [0.2, 0], marks: { hit: 0.66, start: 0.22, end: 0.7 } }),
  summon: clip(1.7, (ch, t, A) => { summonKeys(ch, t); tremble(ch, A, t, 0.44, 0.8, 0.6); }, { hold: [0, 0], marks: { hit: 0.8 } }),
  twin: clip(0.66, twinKeys, { hold: [0, 0], marks: { hit: 0.44, start: 0.38, end: 0.5 } }),
  flurry: clip(1.35, flurryKeys, { hold: [0, 0], marks: { hit: 0.2, hit2: 0.42, hit3: 0.68 } }),
  thrust: clip(0.8, thrustKeys, { hold: [1, 0], marks: { hit: 0.5, start: 0.44, end: 0.56 } }),
  bash: clip(0.85, bashKeys, { hold: [0, 1], marks: { hit: 0.56, start: 0.46, end: 0.62 } }),
  crossbow_shot: clip(1.0, crossbowKeys, { hold: [0, 0], marks: { hit: 0.62 } }),
  bow_shot: clip(1.1, bowShot, { hold: [0, 0], marks: { hit: 0.66 } }),
  breath: clip(1.9, (ch, t) => {
    breathKeys(ch, t);
    if (t > 0.5 && t < 0.9) { const s = Math.sin((t - 0.5) / 0.4 * Math.PI * 2); ch[JOINT.head * 3 + 1] += 18 * s * DEG; ch[JOINT.chest * 3 + 1] += 8 * s * DEG; }
  }, { hold: [0.3, 0.3], marks: { hit: 0.52, start: 0.52, end: 0.88 } }),
  charge: clip(1, (ch, t, A) => {
    locomotion(ch, A);
    addJ(ch, JOINT.spine, 12); addJ(ch, JOINT.chest, 10); addJ(ch, JOINT.head, -20);
    setJ(ch, JOINT.armL, -24, -30, 10); setJ(ch, JOINT.foreL, -96);
  }, { loop: true, loco: 1, moveMin: 0.85, hold: [0, 0.6] }),
};

// ---------------------------------------------------------------------------------------------------------------------
// Flight (storm harpies): the arms carry the wing feathers, legs dangle (FK), the hover height is part of the pose.
// ---------------------------------------------------------------------------------------------------------------------
const FLY_HIP = 0.62;
const WING_JOINTS = [[JOINT.armL, JOINT.foreL, JOINT.handL], [JOINT.armR, JOINT.foreR, JOINT.handR]];
const PLAIN_FLIGHT = {};
/** Hover / forward flight driven by the move blend; flap phase from the animator clock. o: { rate, amp, spread, lift, lean } */
function flyPose(ch, A, o = PLAIN_FLIGHT) {
  const m = A.move, rate = (o.rate ?? 1) * lerp(7.2, 9.5, m), ph = A.time * rate + A.seed;
  const s = Math.sin(ph), s2 = Math.sin(ph - 0.9), s3 = Math.sin(ph - 1.7);
  const amp = o.amp ?? 1, spread = o.spread ?? 84;
  ch.fill(0);
  ch[IK] = 0;
  ch[HIP] = 0; ch[HIP + 1] = FLY_HIP + (o.lift ?? 0) + 0.05 * Math.sin(ph + 1.9) * amp; ch[HIP + 2] = 0;
  const lean = 16 + 34 * m + (o.lean ?? 0);
  setJ(ch, JOINT.hips, lean, 0, 0);
  setJ(ch, JOINT.spine, 6 - 3 * s, 0, 0);
  setJ(ch, JOINT.chest, -8 - 4 * s, 0, 0);
  setJ(ch, JOINT.neck, -8 - lean * 0.4, 0, 0);
  setJ(ch, JOINT.head, -6 - lean * 0.45 + 2 * s2, 5 * Math.sin(A.time * 0.7 + A.seed), 0);
  for (let i = 0; i < 2; i++) {
    const wing = WING_JOINTS[i];
    setJ(ch, wing[0], -6, -12 - 10 * s, spread + 34 * s * amp);
    setJ(ch, wing[1], 0, -8, 8 + 26 * s2 * amp);
    setJ(ch, wing[2], 0, 0, 4 + 18 * s3 * amp);
  }
  const dangle = 8 * Math.sin(ph * 0.5);
  setJ(ch, JOINT.thighL, -50 + dangle + 24 * m, 0, 10); setJ(ch, JOINT.shinL, 86 - 30 * m, 0, 0); setJ(ch, JOINT.footL, 38, 0, 0);
  setJ(ch, JOINT.thighR, -42 - dangle + 24 * m, 0, 10); setJ(ch, JOINT.shinR, 76 - 30 * m, 0, 0); setJ(ch, JOINT.footR, 42, 0, 0);
}

const FLY = { ik: 0, hip: [0, FLY_HIP, 0], hips: [16, 0, 0], spine: [6, 0, 0], chest: [-8, 0, 0], neck: [-12, 0, 0], head: [-10, 0, 0],
  armL: [-6, -12, 84], foreL: [0, -8, 8], handL: [0, 0, 4], armR: [-6, -12, 84], foreR: [0, -8, 8], handR: [0, 0, 4],
  thighL: [-50, 0, 10], shinL: [86, 0, 0], footL: [38, 0, 0], thighR: [-42, 0, 10], shinR: [76, 0, 0], footR: [42, 0, 0] };
const F = (over) => ({ ...FLY, ...over });

/** Blend a keyframed flight move over the live hover so wings keep beating at the start and end. */
const overHover = (keys, flap = 0.35) => (ch, t, A) => {
  keys(ch, t);
  const w = 1 - smoothstep(0, 0.14, t) * (1 - smoothstep(0.84, 1, t));
  if (w <= 0.001 && flap <= 0) return;
  const tmp = A._tmp;
  flyPose(tmp, A);
  const k = Math.max(w, 0);
  for (let c = 0; c < HIP + 3; c++) ch[c] += (tmp[c] - ch[c]) * k;
  if (flap > 0 && k < 1) {   // keep a little wing beat during the move
    const s = Math.sin(A.time * 8 + A.seed) * flap * (1 - k);
    ch[JOINT.armL * 3 + 2] += 14 * s * DEG; ch[JOINT.armR * 3 + 2] -= 14 * s * DEG;
  }
};

const talonKeys = keyframes([
  [0, FLY],
  [0.3, F({ hip: [0, FLY_HIP + 0.16, -0.08], hips: [-18, 0, 0], spine: [-6, 0, 0], chest: [-12, 0, 0], head: [10, 0, 0], armL: [-10, 10, 128], foreL: [0, 0, 20],
    armR: [-10, 10, 128], foreR: [0, 0, 20], thighL: [-96, 0, 12], shinL: [112, 0, 0], thighR: [-90, 0, 12], shinR: [108, 0, 0] }), 'out'],
  [0.42, F({ hip: [0, FLY_HIP + 0.18, -0.1], hips: [-22, 0, 0], spine: [-6, 0, 0], chest: [-12, 0, 0], head: [12, 0, 0], armL: [-10, 14, 136], foreL: [0, 0, 22],
    armR: [-10, 14, 136], foreR: [0, 0, 22], thighL: [-100, 0, 12], shinL: [116, 0, 0], thighR: [-94, 0, 12], shinR: [112, 0, 0] }), 'lin'],
  [0.52, F({ hip: [0, FLY_HIP - 0.08, 0.18], hips: [-34, 0, 0], spine: [-4, 0, 0], chest: [-6, 0, 0], head: [20, 0, 0], armL: [-10, -30, 50], foreL: [0, 0, -6],
    armR: [-10, -30, 50], foreR: [0, 0, -6], thighL: [-112, 0, 14], shinL: [24, 0, 0], footL: [-30, 0, 0], thighR: [-106, 0, 14], shinR: [20, 0, 0], footR: [-30, 0, 0] }), 'in'],
  [0.7, F({ hip: [0, FLY_HIP - 0.06, 0.16], hips: [-30, 0, 0], head: [18, 0, 0], armL: [-10, -24, 60], armR: [-10, -24, 60],
    thighL: [-104, 0, 14], shinL: [34, 0, 0], footL: [-20, 0, 0], thighR: [-98, 0, 14], shinR: [30, 0, 0], footR: [-20, 0, 0] }), 'lin'],
  [1, FLY],
]);

const diveKeys = keyframes([
  [0, FLY],
  [0.26, F({ hip: [0, FLY_HIP + 0.5, -0.12], hips: [-10, 0, 0], chest: [-14, 0, 0], head: [16, 0, 0], armL: [-10, 16, 140], foreL: [0, 0, 24], armR: [-10, 16, 140], foreR: [0, 0, 24] }), 'out'],
  [0.4, F({ hip: [0, FLY_HIP + 0.56, -0.14], hips: [-6, 0, 0], chest: [-14, 0, 0], head: [20, 0, 0], armL: [-10, 18, 146], foreL: [0, 0, 26], armR: [-10, 18, 146], foreR: [0, 0, 26] }), 'lin'],
  [0.55, F({ hip: [0, -0.1, 0.2], hips: [74, 0, 0], spine: [6, 0, 0], chest: [-10, 0, 0], neck: [-20, 0, 0], head: [-34, 0, 0], armL: [10, 30, 34], foreL: [0, 0, -10],
    armR: [10, 30, 34], foreR: [0, 0, -10], thighL: [-10, 0, 8], shinL: [30, 0, 0], thighR: [-4, 0, 8], shinR: [24, 0, 0] }), 'in'],
  [0.66, F({ hip: [0, -0.16, 0.26], hips: [40, 0, 0], chest: [-12, 0, 0], neck: [-14, 0, 0], head: [-18, 0, 0], armL: [-6, -10, 96], foreL: [0, 0, 14],
    armR: [-6, -10, 96], foreR: [0, 0, 14], thighL: [-86, 0, 12], shinL: [30, 0, 0], footL: [-24, 0, 0], thighR: [-80, 0, 12], shinR: [26, 0, 0], footR: [-24, 0, 0] }), 'lin'],
  [0.82, F({ hip: [0, FLY_HIP - 0.2, 0.1], hips: [0, 0, 0], armL: [-6, -10, 120], foreL: [0, 0, 20], armR: [-6, -10, 120], foreR: [0, 0, 20] }), 'out'],
  [1, FLY],
]);

const SCREECH = F({ hip: [0, FLY_HIP + 0.1, 0.04], hips: [-6, 0, 0], spine: [-4, 0, 0], chest: [-16, 0, 0], neck: [10, 0, 0], head: [16, 0, 0],
  armL: [-14, -34, 104], foreL: [0, -14, 14], armR: [-14, -34, 104], foreR: [0, -14, 14] });
const screechKeys = keyframes([
  [0, FLY],
  [0.2, F({ hip: [0, FLY_HIP + 0.04, -0.06], hips: [26, 0, 0], chest: [4, 0, 0], head: [-26, 0, 0], armL: [-6, 10, 60], foreL: [0, 0, 30], armR: [-6, 10, 60], foreR: [0, 0, 30] }), 'out'],
  [0.34, SCREECH, 'snap'], [0.8, SCREECH, 'lin'], [1, FLY],
]);

const gustKeys = keyframes([
  [0, FLY],
  [0.32, F({ hip: [0, FLY_HIP + 0.14, -0.1], hips: [-12, 0, 0], chest: [-18, 0, 0], head: [12, 0, 0], armL: [-8, 44, 110], foreL: [0, 10, 20], armR: [-8, 44, 110], foreR: [0, 10, 20] }), 'out'],
  [0.46, F({ hip: [0, FLY_HIP + 0.16, -0.12], hips: [-14, 0, 0], chest: [-20, 0, 0], head: [14, 0, 0], armL: [-8, 50, 114], foreL: [0, 10, 22], armR: [-8, 50, 114], foreR: [0, 10, 22] }), 'lin'],
  [0.56, F({ hip: [0, FLY_HIP, 0.1], hips: [20, 0, 0], chest: [6, 0, 0], head: [-16, 0, 0], armL: [-20, -84, 84], foreL: [0, -30, 0], armR: [-20, -84, 84], foreR: [0, -30, 0] }), 'in'],
  [0.76, F({ hip: [0, FLY_HIP, 0.08], hips: [18, 0, 0], chest: [6, 0, 0], head: [-14, 0, 0], armL: [-20, -78, 86], foreL: [0, -28, 0], armR: [-20, -78, 86], foreR: [0, -28, 0] }), 'lin'],
  [1, FLY],
]);

const stormKeys = keyframes([
  [0, FLY],
  [0.3, F({ hip: [0, FLY_HIP + 0.7, 0], hips: [-8, 0, 0], chest: [-18, 0, 0], head: [18, 0, 0], armL: [-10, 0, 150], foreL: [0, 0, 26], armR: [-10, 0, 150], foreR: [0, 0, 26],
    thighL: [-20, 0, 8], shinL: [40, 0, 0], thighR: [-12, 0, 8], shinR: [30, 0, 0] }), 'out'],
  [0.56, F({ hip: [0, FLY_HIP + 0.76, 0], hips: [-10, 0, 0], chest: [-20, 0, 0], head: [22, 0, 0], armL: [-10, 0, 156], foreL: [0, 0, 28], armR: [-10, 0, 156], foreR: [0, 0, 28],
    thighL: [-20, 0, 8], shinL: [40, 0, 0], thighR: [-12, 0, 8], shinR: [30, 0, 0] }), 'lin'],
  [0.66, F({ hip: [0, FLY_HIP + 0.3, 0.05], hips: [24, 0, 0], chest: [8, 0, 0], head: [-20, 0, 0], armL: [-16, -40, 30], foreL: [0, -10, -10], armR: [-16, -40, 30], foreR: [0, -10, -10] }), 'in'],
  [0.84, F({ hip: [0, FLY_HIP + 0.26, 0.05], hips: [22, 0, 0], chest: [8, 0, 0], head: [-18, 0, 0], armL: [-16, -36, 36], foreL: [0, -10, -8], armR: [-16, -36, 36], foreR: [0, -10, -8] }), 'lin'],
  [1, FLY],
]);

const flyHitKeys = keyframes([
  [0, FLY],
  [0.3, F({ hip: [0, FLY_HIP - 0.06, -0.12], hips: [-14, 8, 0], spine: [-8, 0, 6], chest: [-14, 0, 0], head: [16, -10, 6], armL: [-6, 20, 120], foreL: [0, 0, 30], armR: [-6, -10, 70], foreR: [0, 0, -4] }), 'snap'],
  [1, FLY],
]);
const flyStaggerKeys = keyframes([
  [0, FLY],
  [0.18, F({ hip: [0, FLY_HIP - 0.1, -0.16], hips: [-24, 10, 8], spine: [-10, 0, 8], chest: [-16, 0, 0], head: [20, -12, 8], armL: [-6, 24, 128], foreL: [0, 0, 34], armR: [-6, -20, 56], foreR: [0, 0, -10] }), 'snap'],
  [0.5, F({ hip: [0.06, 0.16, -0.2], hips: [30, -20, -24], spine: [10, 0, -8], chest: [6, 0, 0], head: [-10, 10, -6], armL: [-6, -20, 40], foreL: [0, 0, -12], armR: [-6, 20, 124], foreR: [0, 0, 30],
    thighL: [-20, 0, 14], shinL: [50, 0, 0], thighR: [-60, 0, 14], shinR: [90, 0, 0] })],
  [0.78, F({ hip: [0, 0.34, -0.08], hips: [22, 0, 6], armL: [-6, -10, 110], foreL: [0, 0, 20], armR: [-6, -10, 110], foreR: [0, 0, 20] })],
  [1, FLY],
]);
const flyDeathKeys = keyframes([
  [0, F({ hips: [-20, 10, 6], chest: [-16, 0, 0], head: [20, -12, 8], armL: [-6, 24, 130], foreL: [0, 0, 34], armR: [-6, -20, 60], foreR: [0, 0, -10] })],
  [0.3, F({ hip: [0.04, 0.3, -0.1], hips: [36, -30, -30], spine: [8, 0, -8], head: [-10, 10, -6], armL: [-6, -10, 150], foreL: [0, 0, 30], armR: [-6, 10, 140], foreR: [0, 0, 36],
    thighL: [-20, 0, 14], shinL: [40, 0, 0], thighR: [-40, 0, 14], shinR: [70, 0, 0] }), 'in'],
  [0.56, F({ hip: [0, -0.66, 0.1], hips: [78, -8, -8], spine: [4, 0, 0], chest: [-4, 0, 0], neck: [-10, 0, 0], head: [-30, 20, 0], armL: [0, -6, 96], foreL: [0, 0, 20], armR: [0, 6, 76], foreR: [0, 0, 30],
    thighL: [-10, 0, 14], shinL: [20, 0, 0], footL: [40, 0, 0], thighR: [-24, 0, 16], shinR: [50, 0, 0], footR: [40, 0, 0] }), 'in'],
  [0.66, F({ hip: [0, -0.8, 0.12], hips: [88, -6, -4], spine: [0, 0, 0], chest: [-6, 0, 0], neck: [-14, 0, 0], head: [-34, 30, 0], armL: [0, -4, 88], foreL: [0, 0, 8], armR: [0, 4, 70], foreR: [0, 0, 20],
    thighL: [-4, 0, 14], shinL: [8, 0, 0], footL: [50, 0, 0], thighR: [-16, 0, 16], shinR: [36, 0, 0], footR: [46, 0, 0] }), 'lin'],
  [0.78, F({ hip: [0, -0.77, 0.12], hips: [86, -6, -4], chest: [-4, 0, 0], neck: [-12, 0, 0], head: [-30, 32, 0], armL: [0, -4, 84], foreL: [0, 0, 6], armR: [0, 4, 68], foreR: [0, 0, 16],
    thighL: [-4, 0, 14], shinL: [8, 0, 0], footL: [50, 0, 0], thighR: [-14, 0, 16], shinR: [32, 0, 0], footR: [46, 0, 0] }), 'out'],
  [1, F({ hip: [0, -0.8, 0.12], hips: [88, -6, -4], chest: [-6, 0, 0], neck: [-14, 0, 0], head: [-34, 34, 0], armL: [0, -4, 88], foreL: [0, 0, 4], armR: [0, 4, 70], foreR: [0, 0, 12],
    thighL: [-2, 0, 14], shinL: [4, 0, 0], footL: [52, 0, 0], thighR: [-12, 0, 16], shinR: [28, 0, 0], footR: [48, 0, 0] })],
]);

const fly = (o) => ({ hold: [0, 0], posture: 0, ...o });
const screechFlight = overHover(screechKeys, 0.5);
/** Complete clip set of the winged creatures (replaces the humanoid set). */
export const FLIGHT = {
  idle: clip(1, (ch, t, A) => flyPose(ch, A), fly({ loop: true, loco: 0 })),
  walk: clip(1, (ch, t, A) => flyPose(ch, A), fly({ loop: true, loco: 0.42 })),
  run: clip(1, (ch, t, A) => flyPose(ch, A), fly({ loop: true, loco: 1 })),
  attack1: clip(0.8, overHover(talonKeys, 0), fly({ marks: { hit: 0.52, start: 0.44, end: 0.6 } })),
  attack2: clip(1.25, overHover(diveKeys, 0), fly({ marks: { hit: 0.58, start: 0.42, end: 0.68 } })),
  attack3: clip(1.1, overHover(gustKeys, 0), fly({ marks: { hit: 0.56 } })),
  special1: clip(1.4, (ch, t, A) => { screechFlight(ch, t, A); tremble(ch, A, t, 0.32, 0.82, 1.3); }, fly({ marks: { hit: 0.36, start: 0.34, end: 0.8 } })),
  special2: clip(1.8, overHover(stormKeys, 0.6), fly({ marks: { hit: 0.66, start: 0.3, end: 0.7 } })),
  hit: clip(0.4, overHover(flyHitKeys, 0), fly({})),
  stagger: clip(1.0, overHover(flyStaggerKeys, 0.4), fly({})),
  death: clip(1.5, flyDeathKeys, fly({ after: null })),
};
FLIGHT.special3 = FLIGHT.attack2;
FLIGHT.roar = FLIGHT.special1;
/** Clip-name aliases of the winged creatures. */
export const FLIGHT_ALIASES = { dive: 'attack2', swoop: 'attack2', talon: 'attack1', claw: 'attack1', screech: 'special1', gust: 'attack3', buffet: 'attack3',
  storm: 'special2', heavy: 'attack2', cast: 'special1', taunt: 'special1', fly: 'run', hover: 'idle', block: 'idle', dodge: 'run', down: 'death', throw: 'attack3' };

// ---------------------------------------------------------------------------------------------------------------------
// Floating: wrap humanoid clips so the body hangs in the air with trailing legs (ghost, weaver, ash mages).
// ---------------------------------------------------------------------------------------------------------------------
const FLOAT_LEGS = [[JOINT.thighL, JOINT.shinL, JOINT.footL, 0], [JOINT.thighR, JOINT.shinR, JOINT.footR, 7]];
/**
 * @param {Object<string,object>} clips  humanoid clips (e.g. HUMANOID plus extras)
 * @param {number} lift  hover height in hip heights
 * @returns {Object<string,object>} new clip table; 'death' sinks to the ground, 'down' lies there, everything else floats
 */
export function floatClips(clips, lift = 0.3) {
  const out = {};
  for (const name in clips) {
    const def = clips[name];
    if (name === 'down') { out[name] = def; continue; }   // a loop: the crossfade sets the body down
    const sinking = name === 'death';
    out[name] = { ...def, fn: (ch, t, A) => {
      def.fn(ch, t, A);
      const k = sinking ? 1 - smoothstep(0.05, 0.6, t) : 1;
      if (k <= 0) return;
      const bob = Math.sin(A.time * 1.5 + A.seed) * 0.035, drift = Math.sin(A.time * 0.8 + A.seed * 2);
      const ik = ch[IK];
      ch[IK] = ik * (1 - k);
      ch[HIP + 1] = ch[HIP + 1] * (sinking ? 1 : 0.45) + (lift + bob) * k;
      const sway = 3 * drift + 9 * clamp01(A.move);
      for (let i = 0; i < 2; i++) {
        const th = FLOAT_LEGS[i][0], off = FLOAT_LEGS[i][3], a = th * 3, b = FLOAT_LEGS[i][1] * 3, c = FLOAT_LEGS[i][2] * 3;
        ch[a] += ((sway + off * 0.5 - 2) * DEG - ch[a]) * k; ch[a + 1] *= 1 - k; ch[a + 2] += (3 * DEG * (th === JOINT.thighR ? -1 : 1) - ch[a + 2]) * k;
        ch[b] += ((5 + off * 0.6) * DEG - ch[b]) * k; ch[b + 1] *= 1 - k; ch[b + 2] *= 1 - k;
        ch[c] += (52 * DEG - ch[c]) * k; ch[c + 1] *= 1 - k; ch[c + 2] *= 1 - k;
      }
    } };
  }
  return out;
}
