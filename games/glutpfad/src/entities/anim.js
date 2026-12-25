// Pose-based procedural animation: clips are functions or keyframe tables that write joint rotations (Euler YXZ),
// a hip offset and foot targets into a channel buffer; legs are solved by two-bone IK so feet stay planted.
// Crossfades are quaternion slerps of full poses; holds, posture, look-at and flinch are layered on top.
import * as THREE from '../three.js';
import { clamp, clamp01, lerp, smoothstep, easeInOut, easeOutCubic, damp, TAU } from '../core/util.js';

const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------------------------------------------------
// Channel layout (humanoid): 19 joints × 3 Euler angles, hip offset, 2 foot targets, IK weight, bow draw.
// ---------------------------------------------------------------------------------------------------------------------
const JOINT = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, shL: 5, armL: 6, foreL: 7, handL: 8, shR: 9, armR: 10, foreR: 11, handR: 12,
  thighL: 13, shinL: 14, footL: 15, thighR: 16, shinR: 17, footR: 18 };
const NJ = 19;
const HIP = NJ * 3;          // x, y, z in units of the rest hip height
const STEP_L = HIP + 3;      // foot target: x outward, y up, z forward (hip-height units), pitch, yaw outward (rad)
const STEP_R = STEP_L + 5;
const IK = STEP_R + 5;       // 1 = legs solved by IK, 0 = legs use their FK channels
const DRAW = IK + 1;         // bow draw amount 0..1
const NCH = DRAW + 1;
const RIGHT = new Set([9, 10, 11, 12, 16, 17, 18]);
const ARM_L = 5, ARM_R = 9;  // first joint of each arm (shoulder, upper arm, forearm, hand)

/**
 * Compile a pose object into a channel array. Joint angles are degrees [x, y, z] in a mirrored convention:
 * x− = limb swings forward / spine x+ = bend forward; for arms and legs y+ / z+ always mean "outward".
 * Extra keys: hip [x,y,z], stepL/stepR [out, up, fwd, pitch°, yaw°], ik, draw.
 */
export function compilePose(obj, out = new Float32Array(NCH)) {
  out.fill(0);
  out[IK] = 1;
  for (const key in obj) {
    const v = obj[key];
    if (key === 'hip') { out[HIP] = v[0]; out[HIP + 1] = v[1]; out[HIP + 2] = v[2]; continue; }
    if (key === 'stepL' || key === 'stepR') {
      const o = key === 'stepL' ? STEP_L : STEP_R;
      out[o] = v[0] ?? 0; out[o + 1] = v[1] ?? 0; out[o + 2] = v[2] ?? 0; out[o + 3] = (v[3] ?? 0) * DEG; out[o + 4] = (v[4] ?? 0) * DEG;
      continue;
    }
    if (key === 'ik') { out[IK] = v; continue; }
    if (key === 'draw') { out[DRAW] = v; continue; }
    const j = JOINT[key];
    if (j === undefined) continue;
    const m = RIGHT.has(j) ? -1 : 1;
    out[j * 3] = v[0] * DEG; out[j * 3 + 1] = (v[1] ?? 0) * DEG * m; out[j * 3 + 2] = (v[2] ?? 0) * DEG * m;
  }
  return out;
}

const EASE = {
  lin: (t) => t, io: easeInOut, out: easeOutCubic, in: (t) => t * t,
  snap: (t) => 1 - Math.pow(1 - t, 4), soft: (t) => t * t * (3 - 2 * t),
};

/**
 * Keyframed clip function. keys: [[t01, poseObject, ease?], …] (ease applies to the segment arriving at the key).
 * Poses are compiled lazily on first use.
 */
export function keyframes(keys) {
  let times = null, poses = null, eases = null;
  return (ch, t) => {
    if (!times) {
      times = keys.map((k) => k[0]);
      poses = keys.map((k) => compilePose(k[1]));
      eases = keys.map((k) => EASE[k[2] ?? 'io'] ?? EASE.io);
    }
    const n = times.length;
    if (t <= times[0]) { ch.set(poses[0]); return; }
    if (t >= times[n - 1]) { ch.set(poses[n - 1]); return; }
    let i = 0;
    while (i < n - 2 && t > times[i + 1]) i++;
    const u = eases[i + 1]((t - times[i]) / (times[i + 1] - times[i]));
    const a = poses[i], b = poses[i + 1];
    for (let c = 0; c < NCH; c++) ch[c] = a[c] + (b[c] - a[c]) * u;
  };
}

/** Write one joint in degrees (mirrored convention) into a channel buffer. */
function setJ(ch, j, x, y = 0, z = 0) {
  const m = RIGHT.has(j) ? -1 : 1;
  ch[j * 3] = x * DEG; ch[j * 3 + 1] = y * DEG * m; ch[j * 3 + 2] = z * DEG * m;
}
function addJ(ch, j, x, y = 0, z = 0) {
  const m = RIGHT.has(j) ? -1 : 1;
  ch[j * 3] += x * DEG; ch[j * 3 + 1] += y * DEG * m; ch[j * 3 + 2] += z * DEG * m;
}
function setStep(ch, o, x, y, z, pitch, yaw) { ch[o] = x; ch[o + 1] = y; ch[o + 2] = z; ch[o + 3] = pitch * DEG; ch[o + 4] = yaw * DEG; }
const frac = (v) => v - Math.floor(v);

// ---------------------------------------------------------------------------------------------------------------------
// Locomotion (idle ↔ walk ↔ run, optional crouch) — fully procedural, stride-synced.
// ---------------------------------------------------------------------------------------------------------------------
function idlePose(ch, A, low) {
  const t = A.time, br = Math.sin(t * 1.7 + A.seed), sway = Math.sin(t * 0.55 + A.seed * 2), drift = Math.sin(t * 0.31 + A.seed * 3);
  ch.fill(0);
  ch[IK] = 1;
  ch[HIP] = 0.012 * sway; ch[HIP + 1] = -0.02 + 0.004 * br - 0.3 * low; ch[HIP + 2] = -0.01 * low;
  setJ(ch, JOINT.hips, 1 + 16 * low, 0, 1.2 * sway);
  setJ(ch, JOINT.spine, 1.5 + 1.0 * br + 20 * low, 1.5 * drift, -1.0 * sway);
  setJ(ch, JOINT.chest, 1 + 1.6 * br + 12 * low, 1.5 * drift, 0);
  setJ(ch, JOINT.neck, -0.5 * br - 12 * low, 2 * drift, 0);
  setJ(ch, JOINT.head, -1.2 * br - 18 * low + 1.2 * Math.sin(t * 0.43), 4 * Math.sin(t * 0.27 + 1 + A.seed), 0);
  setJ(ch, JOINT.shL, 0, 0, 1.5 * br); setJ(ch, JOINT.shR, 0, 0, 1.5 * br);
  setJ(ch, JOINT.armL, 4 + br - 22 * low, 0, 8 + 4 * low); setJ(ch, JOINT.armR, 4 + br - 22 * low, 0, 8 + 4 * low);
  setJ(ch, JOINT.foreL, -16 - 2 * br - 50 * low); setJ(ch, JOINT.foreR, -16 - 2 * br - 50 * low);
  setJ(ch, JOINT.handL, 0, 0, 0); setJ(ch, JOINT.handR, 0, 0, 0);
  setStep(ch, STEP_L, 0.03 + 0.05 * low, 0, 0.05 * low, 0, 9 + 8 * low);
  setStep(ch, STEP_R, 0.035 + 0.05 * low, 0, -0.06 * low, 0, 10 + 14 * low);
}

function gaitPose(ch, A, low) {
  const p = A.phase, run = A.run * (1 - low), stride = A.stride, S = A.stance;
  const c1 = Math.cos(TAU * p), s1 = Math.sin(TAU * p);
  ch.fill(0);
  ch[IK] = 1;
  const lift = lerp(0.085, 0.2, run) * (1 - 0.3 * low);
  for (let side = 0; side < 2; side++) {
    const ph = frac(p + side * 0.5), o = side === 0 ? STEP_L : STEP_R;
    let z, y, pitch;
    if (ph < S) {
      const u = ph / S;
      z = lerp(stride, -stride, u);
      y = 0.045 * smoothstep(0.8, 1, u) * (1 + run);
      pitch = lerp(-16, 0, smoothstep(0, 0.22, u)) + lerp(0, 30 + 25 * run, smoothstep(0.72, 1, u));
    } else {
      const u = (ph - S) / (1 - S);
      z = lerp(-stride, stride, easeInOut(u));
      y = lift * Math.pow(Math.sin(Math.PI * u), 0.85) + 0.045 * (1 + run) * (1 - u) + run * 0.1 * Math.sin(Math.PI * clamp01(u * 1.7));
      pitch = lerp(30 + 25 * run, -16, smoothstep(0.1, 0.9, u));
    }
    z += lerp(0.01, 0.05, run);
    const out = lerp(0.028, 0.012, run) + 0.03 * low;
    // feet travel along the local move direction (strafing / backpedalling)
    setStep(ch, o, out + (side === 0 ? 1 : -1) * z * A.strafeX, y, z * A.strafeZ, pitch * A.strafeZ, 6 + 6 * low);
  }
  const bob = lerp(0.016, 0.03, run), bobPh = lerp(0, S * 0.5, run);
  ch[HIP] = lerp(0.022, 0.01, run) * s1;
  ch[HIP + 1] = -lerp(0.05, 0.085, run) - 0.26 * low - bob * Math.cos(2 * TAU * (p - bobPh));
  ch[HIP + 2] = lerp(0.0, 0.02, run);
  const lean = lerp(3, 11, run) + 14 * low, tw = lerp(6, 11, run) * A.strafeZ;
  setJ(ch, JOINT.hips, lean * 0.5, -tw * c1, lerp(2.5, 4, run) * s1);
  setJ(ch, JOINT.spine, lean * 0.45 + 10 * low, tw * 0.8 * c1, -lerp(1.5, 2.5, run) * s1);
  setJ(ch, JOINT.chest, lean * 0.3 + 8 * low, tw * 0.9 * c1, 0);
  setJ(ch, JOINT.neck, -lean * 0.3 - 10 * low, -tw * 0.35 * c1, 0);
  setJ(ch, JOINT.head, -lean * 0.4 - 14 * low + 1.5 * Math.cos(2 * TAU * p), -tw * 0.35 * c1, 0);
  const sw = lerp(20, 40, run) * (1 - 0.4 * low), el = lerp(18, 78, run) + 30 * low;
  setJ(ch, JOINT.shL, 0, -3 * c1 * run, 0); setJ(ch, JOINT.shR, 0, 3 * c1 * run, 0);
  setJ(ch, JOINT.armL, 4 - 12 * low + sw * c1, 0, lerp(7, 10, run));
  setJ(ch, JOINT.armR, 4 - 12 * low - sw * c1, 0, lerp(7, 10, run));
  setJ(ch, JOINT.foreL, -el + lerp(10, 16, run) * c1, 0, 0);
  setJ(ch, JOINT.foreR, -el - lerp(10, 16, run) * c1, 0, 0);
}

/** Full locomotion pose for the animator's current move blend. low: 0 standing, 1 crouched. */
function locomotion(ch, A, low = 0) {
  const w = smoothstep(0.02, 0.26, A.move);
  if (w <= 0.001) { idlePose(ch, A, low); return; }
  gaitPose(ch, A, low);
  if (w >= 0.999) return;
  const tmp = A._tmp;
  idlePose(tmp, A, low);
  for (let c = 0; c < NCH; c++) ch[c] = tmp[c] + (ch[c] - tmp[c]) * w;
}

/** Replace the lower body of ch with the locomotion gait (weighted by how fast the character moves). */
function locoLegs(ch, A, minW = 0) {
  const w = Math.max(minW, smoothstep(0.04, 0.3, A.move));
  if (w <= 0.001) return;
  const tmp = A._tmp2;
  locomotion(tmp, A, 0);
  for (let c = JOINT.thighL * 3; c < NJ * 3; c++) ch[c] += (tmp[c] - ch[c]) * w;
  for (let c = HIP; c < IK + 1; c++) ch[c] += (tmp[c] - ch[c]) * w;
  ch[0] += (tmp[0] - ch[0]) * w * 0.5; ch[2] += (tmp[2] - ch[2]) * w;
}

// ---------------------------------------------------------------------------------------------------------------------
// Pose library (degrees, mirrored convention)
// ---------------------------------------------------------------------------------------------------------------------
const STAND = { hip: [0, -0.02, 0], spine: [2, 0, 0], chest: [1, 0, 0], armL: [4, 0, 8], foreL: [-16, 0, 0], armR: [4, 0, 8], foreR: [-16, 0, 0],
  stepL: [0.03, 0, 0, 0, 9], stepR: [0.035, 0, 0, 0, 10] };
const READY = { hip: [0, -0.07, 0], hips: [2, -16, 0], spine: [5, -3, 0], chest: [3, -5, 0], neck: [0, 6, 0], head: [-2, 16, 0],
  armR: [-12, 0, 14], foreR: [-72, 0, 0], handR: [18, 0, 0], armL: [-20, 0, 12], foreL: [-58, 0, 0],
  stepL: [0.04, 0, 0.15, 0, 0], stepR: [0.06, 0, -0.14, 0, 34] };
const P = (base, over) => ({ ...base, ...over });

const KNEEL = { ik: 0, hip: [0, -0.5, 0], hips: [6, 0, 0], thighL: [-88, 0, 6], shinL: [92, 0, 0], footL: [-4, 0, 0],
  thighR: [8, 0, 4], shinR: [100, 0, 0], footR: [62, 0, 0] };
const BLOCK = { hip: [0, -0.1, 0], hips: [4, -12, 0], spine: [8, -4, 0], chest: [6, -8, 0], neck: [-4, 8, 0], head: [-6, 14, 0],
  shL: [0, 0, 8], armL: [-52, -68, 0], foreL: [-98, 0, 0], handL: [0, 0, 0],
  armR: [22, 0, 14], foreR: [-78, 0, 0], handR: [12, 0, 0],
  stepL: [0.05, 0, 0.2, 0, 0], stepR: [0.08, 0, -0.17, 0, 34] };
const AIM = { hip: [0, -0.05, 0], hips: [0, -56, 0], spine: [0, -9, 0], chest: [-2, -11, 0], neck: [0, 30, 0], head: [2, 42, -4],
  shL: [0, 0, 6], armL: [-95, 67, 0], foreL: [-4, 0, 0], handL: [15, 0, 8],
  shR: [0, 0, 8], armR: [0, 12, 86], foreR: [-152, 0, 0], handR: [0, 0, 0],
  stepL: [0.03, 0, 0.19, 0, -8], stepR: [0.05, 0, -0.2, 0, 62], draw: 1 };

const breathe = (ch, A, amt = 1) => {
  const br = Math.sin(A.time * 1.9 + A.seed) * amt;
  ch[JOINT.spine * 3] += 1.2 * br * DEG; ch[JOINT.chest * 3] += 1.6 * br * DEG; ch[JOINT.head * 3] -= 1.4 * br * DEG; ch[HIP + 1] += 0.003 * br;
};

// ---------------------------------------------------------------------------------------------------------------------
// Clip definitions. { dur (s), loop, fn(ch, t01, A), hold:[L,R] hold-pose weights, posture, after, marks:{hit…} }
// ---------------------------------------------------------------------------------------------------------------------
const clip = (dur, fn, o = {}) => ({ dur, fn, loop: false, hold: [1, 1], posture: 1, after: 'idle', marks: {}, ...o });

const attack1 = keyframes([
  [0, P(READY, {})],
  [0.24, P(READY, { hip: [0, -0.08, -0.03], hips: [0, -28, 0], spine: [3, -10, 0], chest: [0, -18, 0], neck: [0, 14, 0], head: [-2, 30, 0],
    armR: [-8, 26, 74], foreR: [-82, 0, 0], handR: [34, 0, 0], armL: [-30, 0, 18], foreL: [-48, 0, 0] }), 'out'],
  [0.36, P(READY, { hip: [0, -0.1, 0.05], hips: [3, 2, 0], spine: [6, 4, 0], chest: [5, 14, 0], neck: [0, -4, 0], head: [0, -8, 0],
    armR: [-6, -52, 76], foreR: [-26, 0, 0], handR: [46, 0, 0], armL: [0, 0, 16], foreL: [-62, 0, 0], stepL: [0.04, 0.03, 0.24, 0, 0] }), 'in'],
  [0.44, P(READY, { hip: [0, -0.11, 0.08], hips: [4, 16, 0], spine: [8, 10, 0], chest: [6, 26, 0], neck: [0, -12, 0], head: [0, -24, 0],
    armR: [-10, -112, 62], foreR: [-22, 0, 0], handR: [42, 0, 0], armL: [20, 0, 16], foreL: [-72, 0, 0], stepL: [0.04, 0, 0.28, 0, 0] }), 'lin'],
  [0.6, P(READY, { hip: [0, -0.1, 0.07], hips: [4, 20, 0], spine: [8, 12, 0], chest: [6, 30, 0], neck: [0, -14, 0], head: [0, -26, 0],
    armR: [-6, -124, 56], foreR: [-40, 0, 0], handR: [36, 0, 0], armL: [24, 0, 16], foreL: [-74, 0, 0], stepL: [0.04, 0, 0.28, 0, 0] }), 'out'],
  [1, P(READY, {})],
]);

const attack2 = keyframes([
  [0, P(READY, { hips: [4, 14, 0], spine: [6, 8, 0], chest: [5, 22, 0], neck: [0, -10, 0], head: [0, -18, 0],
    armR: [-8, -112, 60], foreR: [-56, 0, 0], handR: [34, 0, 0], armL: [14, 0, 16], foreL: [-66, 0, 0], stepL: [0.04, 0, 0.22, 0, 0] })],
  [0.22, P(READY, { hip: [0, -0.09, -0.01], hips: [4, 22, 0], spine: [6, 12, 0], chest: [4, 32, 0], neck: [0, -16, 0], head: [0, -28, 0],
    armR: [-12, -128, 64], foreR: [-88, 0, 0], handR: [30, 0, 0], armL: [16, 0, 18], foreL: [-60, 0, 0], stepL: [0.04, 0, 0.22, 0, 0] }), 'out'],
  [0.35, P(READY, { hip: [0, -0.1, 0.06], hips: [3, 0, 0], spine: [6, -2, 0], chest: [5, 0, 0], neck: [0, 2, 0], head: [0, 4, 0],
    armR: [-8, -46, 78], foreR: [-24, 0, 0], handR: [44, 0, 0], armL: [-6, 0, 16], foreL: [-62, 0, 0], stepL: [0.04, 0, 0.26, 0, 0] }), 'in'],
  [0.44, P(READY, { hip: [0, -0.1, 0.08], hips: [2, -24, 0], spine: [5, -10, 0], chest: [3, -26, 0], neck: [0, 16, 0], head: [-2, 36, 0],
    armR: [-4, 28, 72], foreR: [-16, 0, 0], handR: [40, 0, 0], armL: [-28, 0, 20], foreL: [-48, 0, 0], stepL: [0.04, 0, 0.28, 0, 0] }), 'lin'],
  [0.6, P(READY, { hip: [0, -0.09, 0.07], hips: [2, -28, 0], spine: [5, -12, 0], chest: [3, -30, 0], neck: [0, 18, 0], head: [-2, 38, 0],
    armR: [0, 40, 66], foreR: [-34, 0, 0], handR: [34, 0, 0], armL: [-30, 0, 20], foreL: [-46, 0, 0], stepL: [0.04, 0, 0.28, 0, 0] }), 'out'],
  [1, P(READY, {})],
]);

const attack3 = keyframes([
  [0, P(READY, {})],
  [0.32, P(READY, { hip: [0, -0.05, -0.07], hips: [-4, -10, 0], spine: [-8, -4, 0], chest: [-12, -8, 0], neck: [6, 4, 0], head: [8, 10, 0],
    shR: [0, 0, 14], armR: [-158, 0, 16], foreR: [-78, 0, 0], handR: [-10, 0, 0], armL: [-58, 0, 8], foreL: [-28, 0, 0],
    stepL: [0.04, 0.05, 0.2, -10, 0] }), 'out'],
  [0.44, P(READY, { hip: [0, -0.1, 0.08], hips: [8, 4, 0], spine: [10, 4, 0], chest: [10, 8, 0], neck: [-6, 0, 0], head: [-8, -4, 0],
    armR: [-92, 0, 8], foreR: [-28, 0, 0], handR: [30, 0, 0], armL: [-10, 0, 14], foreL: [-60, 0, 0], stepL: [0.04, 0.02, 0.38, 0, 0] }), 'in'],
  [0.52, P(READY, { hip: [0, -0.19, 0.16], hips: [14, 8, 0], spine: [16, 6, 0], chest: [16, 10, 0], neck: [-12, -4, 0], head: [-14, -8, 0],
    armR: [-30, -6, 6], foreR: [-10, 0, 0], handR: [52, 0, 0], armL: [26, 0, 18], foreL: [-70, 0, 0], stepL: [0.04, 0, 0.44, 0, 0],
    stepR: [0.06, 0.03, -0.2, 40, 30] }), 'lin'],
  [0.7, P(READY, { hip: [0, -0.2, 0.16], hips: [15, 8, 0], spine: [17, 6, 0], chest: [16, 10, 0], neck: [-12, -4, 0], head: [-14, -8, 0],
    armR: [-24, -8, 6], foreR: [-14, 0, 0], handR: [50, 0, 0], armL: [28, 0, 18], foreL: [-70, 0, 0], stepL: [0.04, 0, 0.44, 0, 0],
    stepR: [0.06, 0.02, -0.2, 40, 30] }), 'out'],
  [1, P(READY, {})],
]);

const heavy = keyframes([
  [0, P(READY, {})],
  [0.2, P(READY, { hip: [0, -0.12, -0.05], hips: [2, -30, 0], spine: [4, -12, 0], chest: [-2, -20, 0], neck: [2, 16, 0], head: [0, 36, 0],
    shR: [0, 0, 10], armR: [-100, 30, 40], foreR: [-96, 0, 0], handR: [-8, 0, 0], armL: [-40, -26, 10], foreL: [-80, 0, 0],
    stepL: [0.05, 0, 0.18, 0, 0], stepR: [0.08, 0, -0.2, 0, 40] }), 'out'],
  [0.46, P(READY, { hip: [0, -0.17, -0.09], hips: [0, -40, 0], spine: [0, -16, 0], chest: [-10, -26, 0], neck: [4, 22, 0], head: [2, 44, 0],
    shR: [0, 0, 16], armR: [-150, 36, 34], foreR: [-110, 0, 0], handR: [-24, 0, 0], armL: [-66, -30, 8], foreL: [-66, 0, 0],
    stepL: [0.05, 0, 0.18, 0, 0], stepR: [0.09, 0, -0.22, 0, 44] }), 'soft'],
  [0.53, P(READY, { hip: [0, -0.18, -0.1], hips: [0, -42, 0], spine: [0, -17, 0], chest: [-11, -27, 0], neck: [4, 22, 0], head: [2, 45, 0],
    shR: [0, 0, 16], armR: [-154, 38, 34], foreR: [-112, 0, 0], handR: [-26, 0, 0], armL: [-68, -30, 8], foreL: [-64, 0, 0],
    stepL: [0.05, 0.04, 0.24, -8, 0], stepR: [0.09, 0, -0.22, 0, 44] }), 'lin'],
  [0.61, P(READY, { hip: [0, -0.2, 0.1], hips: [10, 6, 0], spine: [12, 6, 0], chest: [12, 14, 0], neck: [-8, -4, 0], head: [-8, -10, 0],
    armR: [-86, -16, 14], foreR: [-30, 0, 0], handR: [34, 0, 0], armL: [0, 0, 18], foreL: [-70, 0, 0],
    stepL: [0.05, 0, 0.44, 0, 0], stepR: [0.08, 0.02, -0.2, 36, 36] }), 'in'],
  [0.68, P(READY, { hip: [0, -0.27, 0.17], hips: [18, 20, 0], spine: [18, 10, 0], chest: [16, 22, 0], neck: [-14, -10, 0], head: [-14, -20, 0],
    armR: [-22, -46, 16], foreR: [-8, 0, 0], handR: [56, 0, 0], armL: [30, 0, 22], foreL: [-76, 0, 0],
    stepL: [0.05, 0, 0.48, 0, 0], stepR: [0.08, 0.03, -0.2, 46, 36] }), 'lin'],
  [0.84, P(READY, { hip: [0, -0.26, 0.16], hips: [18, 22, 0], spine: [18, 10, 0], chest: [15, 24, 0], neck: [-14, -10, 0], head: [-12, -22, 0],
    armR: [-18, -52, 16], foreR: [-14, 0, 0], handR: [52, 0, 0], armL: [32, 0, 22], foreL: [-76, 0, 0],
    stepL: [0.05, 0, 0.48, 0, 0], stepR: [0.08, 0.02, -0.2, 44, 36] }), 'out'],
  [1, P(READY, {})],
]);

const blockPose = keyframes([[0, BLOCK]]);
const blockhit = keyframes([
  [0, BLOCK],
  [0.25, P(BLOCK, { hip: [0, -0.13, -0.07], spine: [2, -4, 0], chest: [-4, -6, 0], head: [-2, 14, 0], armL: [-40, -60, 0], foreL: [-112, 0, 0],
    stepR: [0.08, 0, -0.24, 0, 34] }), 'snap'],
  [1, BLOCK],
]);

const dodgeRoll = keyframes([
  [0, P(STAND, { hip: [0, -0.2, 0.02], hips: [24, 0, 0], spine: [26, 0, 0], chest: [18, 0, 0], head: [10, 0, 0], armL: [-60, 0, 8], foreL: [-40, 0, 0],
    armR: [-60, 0, 8], foreR: [-40, 0, 0], stepL: [0.03, 0, 0.12, 0, 0], stepR: [0.03, 0, -0.1, 20, 0] })],
  [0.2, { ik: 0, hip: [0, -0.48, 0.1], hips: [92, 0, 0], spine: [36, 0, 0], chest: [30, 0, 0], neck: [20, 0, 0], head: [26, 0, 0],
    armL: [-118, 0, 10], foreL: [-30, 0, 0], armR: [-118, 0, 10], foreR: [-30, 0, 0],
    thighL: [-70, 0, 4], shinL: [70, 0, 0], thighR: [-20, 0, 4], shinR: [40, 0, 0], footL: [20, 0, 0], footR: [40, 0, 0] }, 'in'],
  [0.42, { ik: 0, hip: [0, -0.5, 0.1], hips: [190, 0, 0], spine: [44, 0, 0], chest: [38, 0, 0], neck: [26, 0, 0], head: [30, 0, 0],
    armL: [-70, 0, 6], foreL: [-110, 0, 0], armR: [-70, 0, 6], foreR: [-110, 0, 0],
    thighL: [-120, 0, 6], shinL: [128, 0, 0], thighR: [-116, 0, 6], shinR: [124, 0, 0], footL: [20, 0, 0], footR: [20, 0, 0] }, 'lin'],
  [0.64, { ik: 0, hip: [0, -0.58, 0.06], hips: [296, 0, 0], spine: [40, 0, 0], chest: [34, 0, 0], neck: [20, 0, 0], head: [20, 0, 0],
    armL: [-60, 0, 10], foreL: [-90, 0, 0], armR: [-60, 0, 10], foreR: [-90, 0, 0],
    thighL: [-124, 0, 6], shinL: [130, 0, 0], thighR: [-110, 0, 6], shinR: [120, 0, 0], footL: [0, 0, 0], footR: [10, 0, 0] }, 'lin'],
  [0.82, P(STAND, { ik: 1, hip: [0, -0.36, 0.02], hips: [384, 0, 0], spine: [24, 0, 0], chest: [14, 0, 0], head: [-10, 0, 0],
    armL: [-30, 0, 14], foreL: [-60, 0, 0], armR: [-30, 0, 14], foreR: [-60, 0, 0], stepL: [0.04, 0, 0.14, 0, 0], stepR: [0.04, 0, -0.12, 30, 0] }), 'out'],
  [1, P(STAND, { hips: [360, 0, 0] })],
]);

const dodgeStep = keyframes([
  [0, P(STAND, { hip: [0, -0.13, 0], hips: [10, 0, 0], spine: [12, 0, 0], chest: [8, 0, 0] })],
  [0.22, P(STAND, { hip: [0, -0.19, 0.03], hips: [16, 0, 0], spine: [20, 0, 0], chest: [12, 0, 0], head: [-18, 0, 0],
    armL: [26, 0, 22], foreL: [-60, 0, 0], armR: [26, 0, 22], foreR: [-60, 0, 0],
    stepL: [0.03, 0.02, -0.12, 20, 0], stepR: [0.03, 0, 0.08, 0, 0] }), 'out'],
  [0.5, P(STAND, { hip: [0, -0.06, 0.06], hips: [14, 0, 0], spine: [16, 0, 0], chest: [10, 0, 0], head: [-16, 0, 0],
    armL: [-20, 0, 26], foreL: [-70, 0, 0], armR: [-20, 0, 26], foreR: [-70, 0, 0],
    stepL: [0.04, 0.16, 0.2, -10, 0], stepR: [0.04, 0.12, -0.16, 40, 0] }), 'out'],
  [0.76, P(STAND, { hip: [0, -0.2, 0.03], hips: [12, 0, 0], spine: [16, 0, 0], chest: [8, 0, 0], head: [-14, 0, 0],
    armL: [10, 0, 24], foreL: [-50, 0, 0], armR: [10, 0, 24], foreR: [-50, 0, 0],
    stepL: [0.05, 0, 0.16, 0, 0], stepR: [0.05, 0, -0.12, 0, 20] }), 'in'],
  [1, STAND],
]);

const hit = keyframes([
  [0, STAND],
  [0.28, P(STAND, { hip: [0, -0.06, -0.06], hips: [-4, 6, 0], spine: [-10, 6, 0], chest: [-14, 10, 0], neck: [10, 0, 0], head: [16, -8, 6],
    armL: [-6, 0, 26], foreL: [-52, 0, 0], armR: [10, 0, 24], foreR: [-58, 0, 0], stepR: [0.04, 0, -0.1, 0, 14] }), 'snap'],
  [1, STAND],
]);

const stagger = keyframes([
  [0, STAND],
  [0.16, P(STAND, { hip: [0, -0.08, -0.08], hips: [-8, 10, 0], spine: [-14, 8, 0], chest: [-18, 12, 0], neck: [12, 0, 0], head: [20, -10, 8],
    armL: [-30, 0, 44], foreL: [-40, 0, 0], armR: [-10, 0, 50], foreR: [-46, 0, 0], stepR: [0.05, 0.05, -0.16, 10, 14] }), 'snap'],
  [0.4, P(STAND, { hip: [0, -0.14, -0.2], hips: [6, -6, 0], spine: [12, -6, 0], chest: [14, -8, 0], neck: [10, 0, 0], head: [22, 6, -6],
    armL: [10, 0, 30], foreL: [-50, 0, 0], armR: [-24, 0, 26], foreR: [-40, 0, 0], stepL: [0.05, 0.05, -0.2, 10, 10], stepR: [0.06, 0, -0.3, 0, 20] })],
  [0.7, P(STAND, { hip: [0, -0.12, -0.16], hips: [8, 0, 0], spine: [14, 0, 0], chest: [12, 0, 0], head: [14, 0, 0],
    armL: [0, 0, 18], foreL: [-40, 0, 0], armR: [0, 0, 18], foreR: [-40, 0, 0], stepL: [0.05, 0, -0.2, 0, 10], stepR: [0.06, 0, -0.28, 0, 20] })],
  [0.86, P(STAND, { hip: [0, -0.07, -0.07], spine: [8, 0, 0], chest: [6, 0, 0], head: [4, 0, 0], stepL: [0.04, 0.04, -0.06, 10, 9], stepR: [0.05, 0, -0.2, 20, 16] })],
  [1, STAND],
]);

const death = keyframes([
  [0, P(STAND, { hip: [0, -0.06, -0.04], spine: [-10, 6, 0], chest: [-16, 10, 0], head: [18, -10, 6], armL: [-10, 0, 30], foreL: [-50, 0, 0], armR: [6, 0, 28], foreR: [-56, 0, 0] })],
  [0.22, P(STAND, { hip: [0, -0.22, -0.06], hips: [-6, 4, 0], spine: [-4, 4, 0], chest: [6, 6, 0], neck: [14, 0, 0], head: [24, -6, 4],
    armL: [6, 0, 22], foreL: [-30, 0, 0], armR: [10, 0, 20], foreR: [-34, 0, 0], stepL: [0.05, 0, 0.02, 0, 12], stepR: [0.05, 0, -0.04, 0, 14] }), 'in'],
  [0.42, { ik: 0.4, hip: [0, -0.5, -0.16], hips: [-34, 4, 2], spine: [-6, 2, 0], chest: [-4, 2, 0], neck: [10, 0, 0], head: [16, -6, 4],
    armL: [-20, 0, 40], foreL: [-30, 0, 0], armR: [-10, 0, 46], foreR: [-34, 0, 0],
    thighL: [-70, 0, 6], shinL: [96, 0, 0], thighR: [-56, 0, 8], shinR: [100, 0, 0], footL: [10, 0, 0], footR: [20, 0, 0],
    stepL: [0.05, 0, 0.04, 0, 12], stepR: [0.05, 0, -0.02, 0, 14] }, 'lin'],
  [0.62, { ik: 0, hip: [0, -0.8, -0.36], hips: [-74, 4, 4], spine: [-8, 0, 0], chest: [-6, 0, 0], neck: [-6, 0, 0], head: [-10, -14, 4],
    armL: [-30, 0, 62], foreL: [-24, 0, 0], armR: [-24, 0, 58], foreR: [-30, 0, 0],
    thighL: [-58, 0, 8], shinL: [70, 0, 0], thighR: [-36, 0, 10], shinR: [64, 0, 0], footL: [20, 0, 0], footR: [30, 0, 0] }, 'in'],
  [0.72, { ik: 0, hip: [0, -0.875, -0.44], hips: [-90, 4, 5], spine: [-4, 0, 0], chest: [0, 0, 0], neck: [-8, 0, 0], head: [-14, -22, 4],
    armL: [-12, 0, 68], foreL: [-24, 0, 0], armR: [-6, 0, 52], foreR: [-26, 0, 0], handR: [10, -50, 0],
    thighL: [-20, 0, 9], shinL: [26, 0, 0], thighR: [-30, 0, 12], shinR: [56, 0, 0], footL: [34, 0, 0], footR: [30, 0, 0] }, 'lin'],
  [0.8, { ik: 0, hip: [0, -0.855, -0.45], hips: [-86, 4, 5], spine: [-2, 0, 0], chest: [2, 0, 0], neck: [-4, 0, 0], head: [-8, -24, 4],
    armL: [-8, 0, 66], foreL: [-20, 0, 0], armR: [-2, 0, 50], foreR: [-20, 0, 0], handR: [16, -80, 0],
    thighL: [-10, 0, 9], shinL: [14, 0, 0], thighR: [-28, 0, 12], shinR: [54, 0, 0], footL: [36, 0, 0], footR: [30, 0, 0] }, 'out'],
  [1, { ik: 0, hip: [0, -0.875, -0.45], hips: [-90, 4, 5], spine: [-4, 0, 0], chest: [0, 0, 0], neck: [-8, 0, 0], head: [-14, -26, 4],
    armL: [-2, 0, 68], foreL: [-12, 0, 0], armR: [2, 0, 52], foreR: [-10, 0, 0], handR: [20, -86, 0],
    thighL: [-6, 0, 9], shinL: [8, 0, 0], thighR: [-28, 0, 12], shinR: [54, 0, 0], footL: [38, 0, 0], footR: [30, 0, 0] }, 'io'],
]);

const cast = keyframes([
  [0, P(STAND, {})],
  [0.34, P(STAND, { hip: [0, -0.1, -0.04], hips: [2, 0, 0], spine: [6, 0, 0], chest: [-4, 0, 0], neck: [4, 0, 0], head: [4, 0, 0],
    shL: [0, 0, 6], shR: [0, 0, 6], armL: [-34, -22, 14], foreL: [-118, 0, 0], handL: [0, 0, -20], armR: [-34, -22, 14], foreR: [-118, 0, 0], handR: [0, 0, -20],
    stepL: [0.05, 0, 0.08, 0, 6], stepR: [0.06, 0, -0.1, 0, 24] }), 'out'],
  [0.44, P(STAND, { hip: [0, -0.11, -0.05], hips: [2, 0, 0], spine: [5, 0, 0], chest: [-6, 0, 0], neck: [4, 0, 0], head: [4, 0, 0],
    shL: [0, 0, 8], shR: [0, 0, 8], armL: [-38, -24, 14], foreL: [-122, 0, 0], handL: [0, 0, -20], armR: [-38, -24, 14], foreR: [-122, 0, 0], handR: [0, 0, -20],
    stepL: [0.05, 0, 0.08, 0, 6], stepR: [0.06, 0, -0.1, 0, 24] }), 'lin'],
  [0.54, P(STAND, { hip: [0, -0.08, 0.07], hips: [6, 0, 0], spine: [10, 0, 0], chest: [8, 0, 0], neck: [-8, 0, 0], head: [-10, 0, 0],
    armL: [-96, 8, 4], foreL: [-12, 0, 0], handL: [-30, 0, 0], armR: [-96, 8, 4], foreR: [-12, 0, 0], handR: [-30, 0, 0],
    stepL: [0.05, 0, 0.2, 0, 6], stepR: [0.06, 0, -0.12, 20, 24] }), 'in'],
  [0.74, P(STAND, { hip: [0, -0.08, 0.07], hips: [6, 0, 0], spine: [10, 0, 0], chest: [9, 0, 0], neck: [-8, 0, 0], head: [-10, 0, 0],
    armL: [-100, 12, 4], foreL: [-8, 0, 0], handL: [-34, 0, 0], armR: [-100, 12, 4], foreR: [-8, 0, 0], handR: [-34, 0, 0],
    stepL: [0.05, 0, 0.2, 0, 6], stepR: [0.06, 0, -0.12, 20, 24] }), 'out'],
  [1, P(STAND, {})],
]);

const bowDraw = keyframes([
  [0, P(STAND, { hips: [0, -20, 0], head: [0, 16, 0], armL: [-40, 20, 6], foreL: [-40, 0, 0], armR: [-30, -30, 20], foreR: [-80, 0, 0], draw: 0 })],
  [0.35, P(AIM, { hips: [0, -44, 0], chest: [0, -8, 0], head: [2, 34, -2], armL: [-84, 58, 0], foreL: [-34, 0, 0], armR: [-30, -58, 70], foreR: [-78, 0, 0], draw: 0.05 }), 'out'],
  [1, AIM, 'io'],
]);
const bowHoldKeys = keyframes([[0, AIM]]);
const bowRelease = keyframes([
  [0, AIM],
  [0.1, P(AIM, { armR: [0, 26, 88], foreR: [-146, 0, 0], handR: [-20, 0, 0], armL: [-97, 66, 0], chest: [-3, -12, 0], draw: 0 }), 'snap'],
  [0.45, P(AIM, { armR: [0, 34, 84], foreR: [-130, 0, 0], handR: [-24, 0, 0], armL: [-92, 65, 0], draw: 0 }), 'out'],
  [1, P(STAND, { hips: [0, -24, 0], head: [0, 18, 0], armL: [-44, 26, 6], foreL: [-30, 0, 0], armR: [0, 0, 16], foreR: [-50, 0, 0], draw: 0 })],
]);

const throwClip = keyframes([
  [0, P(READY, {})],
  [0.3, P(READY, { hip: [0, -0.08, -0.07], hips: [-2, -30, 0], spine: [-4, -12, 0], chest: [-8, -22, 0], neck: [2, 18, 0], head: [0, 40, 0],
    shR: [0, 0, 14], armR: [-150, 44, 30], foreR: [-104, 0, 0], handR: [-30, 0, 0], armL: [-70, 0, 6], foreL: [-20, 0, 0] }), 'out'],
  [0.42, P(READY, { hip: [0, -0.1, 0.06], hips: [6, 6, 0], spine: [8, 6, 0], chest: [8, 16, 0], neck: [-4, -4, 0], head: [-4, -12, 0],
    armR: [-112, -4, 12], foreR: [-40, 0, 0], handR: [10, 0, 0], armL: [-10, 0, 18], foreL: [-60, 0, 0], stepL: [0.04, 0, 0.3, 0, 0] }), 'in'],
  [0.5, P(READY, { hip: [0, -0.14, 0.12], hips: [12, 18, 0], spine: [12, 10, 0], chest: [10, 26, 0], neck: [-8, -10, 0], head: [-6, -22, 0],
    armR: [-56, -30, 8], foreR: [-8, 0, 0], handR: [50, 0, 0], armL: [24, 0, 18], foreL: [-70, 0, 0], stepL: [0.04, 0, 0.36, 0, 0], stepR: [0.06, 0.03, -0.18, 40, 30] }), 'lin'],
  [0.7, P(READY, { hip: [0, -0.15, 0.12], hips: [14, 22, 0], spine: [12, 12, 0], chest: [10, 30, 0], neck: [-8, -12, 0], head: [-6, -24, 0],
    armR: [-20, -50, 10], foreR: [-20, 0, 0], handR: [40, 0, 0], armL: [28, 0, 18], foreL: [-70, 0, 0], stepL: [0.04, 0, 0.36, 0, 0], stepR: [0.06, 0.02, -0.18, 40, 30] }), 'out'],
  [1, P(STAND, {})],
]);

const interact = keyframes([
  [0, STAND],
  [0.3, P(STAND, { hip: [0, -0.09, 0.04], hips: [8, 6, 0], spine: [12, 6, 0], chest: [8, 8, 0], neck: [-4, -4, 0], head: [2, -8, 0],
    armR: [-62, -8, 4], foreR: [-34, 0, 0], handR: [-20, 0, 0], stepR: [0.04, 0, 0.14, 0, 6] }), 'out'],
  [0.5, P(STAND, { hip: [0, -0.1, 0.05], hips: [9, 8, 0], spine: [13, 6, 0], chest: [9, 10, 0], neck: [-4, -4, 0], head: [4, -8, 0],
    armR: [-58, -16, 4], foreR: [-48, 0, 0], handR: [10, 0, 30], stepR: [0.04, 0, 0.14, 0, 6] })],
  [0.7, P(STAND, { hip: [0, -0.09, 0.04], hips: [8, 6, 0], spine: [12, 6, 0], chest: [8, 8, 0], neck: [-4, -4, 0], head: [2, -8, 0],
    armR: [-64, -6, 4], foreR: [-30, 0, 0], handR: [-20, 0, 0], stepR: [0.04, 0, 0.14, 0, 6] })],
  [1, STAND],
]);

const cheerKeys = keyframes([
  [0, STAND],
  [0.14, P(STAND, { hip: [0, -0.12, 0], spine: [8, 0, 0], armR: [10, 0, 14], foreR: [-70, 0, 0], armL: [10, 0, 14], foreL: [-70, 0, 0] }), 'out'],
  [0.3, P(STAND, { hip: [0, 0.03, 0], spine: [-6, 0, 0], chest: [-10, 0, 0], head: [-16, 0, 0], shR: [0, 0, 16], armR: [-168, 0, 18], foreR: [-16, 0, 0],
    armL: [-40, 0, 30], foreL: [-100, 0, 0], stepL: [0.04, 0.05, 0, 20, 9], stepR: [0.04, 0.05, 0, 20, 10] }), 'out'],
  [0.46, P(STAND, { hip: [0, -0.06, 0], spine: [-2, 0, 0], chest: [-6, 0, 0], head: [-12, 0, 0], shR: [0, 0, 12], armR: [-140, 0, 22], foreR: [-60, 0, 0],
    armL: [-30, 0, 26], foreL: [-104, 0, 0] })],
  [0.62, P(STAND, { hip: [0, 0.0, 0], spine: [-6, 0, 0], chest: [-10, 0, 0], head: [-16, 6, 0], shR: [0, 0, 16], armR: [-170, 0, 18], foreR: [-12, 0, 0],
    armL: [-44, 0, 30], foreL: [-96, 0, 0] }), 'out'],
  [0.8, P(STAND, { hip: [0, -0.04, 0], spine: [-4, 0, 0], chest: [-8, 0, 0], head: [-12, 0, 0], shR: [0, 0, 14], armR: [-160, 0, 20], foreR: [-30, 0, 0],
    armL: [-36, 0, 28], foreL: [-100, 0, 0] })],
  [1, STAND],
]);

const tauntKeys = keyframes([
  [0, STAND],
  [0.2, P(STAND, { hip: [0, -0.12, -0.03], hips: [6, 0, 0], spine: [12, 0, 0], chest: [10, 0, 0], head: [-10, 0, 0], armL: [-20, 0, 20], foreL: [-90, 0, 0],
    armR: [-20, 0, 20], foreR: [-90, 0, 0], stepL: [0.08, 0, 0.04, 0, 16], stepR: [0.08, 0, -0.04, 0, 18] }), 'out'],
  [0.36, P(STAND, { hip: [0, -0.08, 0.04], hips: [-2, 0, 0], spine: [-8, 0, 0], chest: [-14, 0, 0], neck: [-8, 0, 0], head: [-18, 0, 0],
    shL: [0, 0, 10], shR: [0, 0, 10], armL: [-10, 20, 62], foreL: [-36, 0, 0], armR: [-10, 20, 62], foreR: [-36, 0, 0],
    stepL: [0.09, 0, 0.04, 0, 18], stepR: [0.09, 0, -0.04, 0, 20] }), 'snap'],
  [0.5, P(STAND, { hip: [0, -0.1, 0.05], hips: [0, 0, 0], spine: [-4, 0, 3], chest: [-10, 0, 4], neck: [-8, 0, 0], head: [-16, 8, 0],
    shL: [0, 0, 8], shR: [0, 0, 8], armL: [-14, 18, 56], foreL: [-44, 0, 0], armR: [-14, 18, 56], foreR: [-44, 0, 0],
    stepL: [0.09, 0, 0.04, 0, 18], stepR: [0.09, 0, -0.04, 0, 20] })],
  [0.64, P(STAND, { hip: [0, -0.08, 0.04], hips: [-2, 0, 0], spine: [-8, 0, -3], chest: [-14, 0, -4], neck: [-8, 0, 0], head: [-18, -8, 0],
    shL: [0, 0, 10], shR: [0, 0, 10], armL: [-10, 22, 64], foreL: [-34, 0, 0], armR: [-10, 22, 64], foreR: [-34, 0, 0],
    stepL: [0.09, 0, 0.04, 0, 18], stepR: [0.09, 0, -0.04, 0, 20] })],
  [0.8, P(STAND, { hip: [0, -0.07, 0.02], spine: [2, 0, 0], chest: [-4, 0, 0], head: [-8, 0, 0], armL: [-6, 0, 30], foreL: [-50, 0, 0], armR: [-6, 0, 30], foreR: [-50, 0, 0] })],
  [1, STAND],
]);

const CARRY = { shL: [0, 0, 4], armL: [-34, -12, 6], foreL: [-84, 0, 0], handL: [0, 0, -30], shR: [0, 0, 4], armR: [-34, -12, 6], foreR: [-84, 0, 0], handR: [0, 0, -30] };
const DOWN = P(KNEEL, { hip: [0.02, -0.52, -0.02], hips: [8, 0, 3], spine: [15, 0, 4], chest: [12, 0, 0], neck: [8, 0, 0], head: [16, 6, 0],
  shL: [0, 0, -4], armL: [-52, -10, 4], foreL: [-58, 0, 0], shR: [0, 0, -6], armR: [-6, 0, 10], foreR: [-22, 0, 0], handR: [0, 0, 20] });
const REVIVE = P(KNEEL, { hip: [0, -0.5, 0.02], hips: [10, 0, 0], spine: [15, 0, 0], chest: [10, 0, 0], neck: [5, 0, 0], head: [12, 0, 0],
  armL: [-56, -14, 4], foreL: [-34, 0, 0], handL: [-20, 0, 0], armR: [-56, -14, 4], foreR: [-34, 0, 0], handR: [-20, 0, 0] });
const SIT = { ik: 0, hip: [0, -0.74, -0.06], hips: [-12, 0, 0], spine: [12, 0, 0], chest: [8, 0, 0], head: [-6, 0, 0],
  thighL: [-76, 0, 12], shinL: [40, 0, 0], footL: [10, 0, 0], thighR: [-70, 0, 14], shinR: [56, 0, 0], footR: [10, 0, 0],
  armL: [-24, 0, 10], foreL: [-50, 0, 0], armR: [-24, 0, 10], foreR: [-50, 0, 0] };

let _carry = null, _down = null, _revive = null, _sit = null;
const lazy = (cache, obj) => cache ?? compilePose(obj);

/** Humanoid clip set (covers HUMANOID_CLIPS from schema.js plus a few extras). */
export const HUMANOID = {
  idle: clip(1, (ch, t, A) => locomotion(ch, A), { loop: true, loco: 0 }),
  walk: clip(1, (ch, t, A) => locomotion(ch, A), { loop: true, loco: 0.42 }),
  run: clip(1, (ch, t, A) => locomotion(ch, A), { loop: true, loco: 1 }),
  crouch: clip(1, (ch, t, A) => locomotion(ch, A, 1), { loop: true, hold: [0.6, 0.6], moveCap: 0 }),
  crouch_walk: clip(1, (ch, t, A) => locomotion(ch, A, 1), { loop: true, hold: [0.6, 0.6], moveMin: 0.3, moveCap: 0.45 }),
  attack1: clip(0.56, attack1, { hold: [1, 0], marks: { hit: 0.4, start: 0.3, end: 0.48 } }),
  attack2: clip(0.56, attack2, { hold: [1, 0], marks: { hit: 0.4, start: 0.3, end: 0.48 } }),
  attack3: clip(0.74, attack3, { hold: [1, 0], marks: { hit: 0.5, start: 0.4, end: 0.56 } }),
  heavy: clip(1.2, heavy, { hold: [0.6, 0], marks: { hit: 0.66, start: 0.56, end: 0.72 } }),
  block: clip(1, (ch, t, A) => { blockPose(ch, 0); breathe(ch, A, 0.7); locoLegs(ch, A); }, { loop: true, hold: [0, 0.4] }),
  blockhit: clip(0.3, blockhit, { hold: [0, 0.4], after: 'block' }),
  dodge: clip(0.62, dodgeRoll, { hold: [0.5, 0.5], posture: 0.3 }),
  dodge_roll: clip(0.62, dodgeRoll, { hold: [0.5, 0.5], posture: 0.3 }),
  dodge_step: clip(0.46, dodgeStep, { hold: [0.8, 0.8] }),
  hit: clip(0.36, hit, { hold: [0.8, 0.8] }),
  stagger: clip(0.85, stagger, { hold: [0.5, 0.5] }),
  death: clip(1.5, death, { hold: [0, 0], posture: 0, after: null }),
  cast: clip(0.95, cast, { hold: [0, 0], marks: { hit: 0.52 } }),
  bow_draw: clip(0.46, bowDraw, { hold: [0, 0], after: 'bow_hold', marks: { ready: 1 } }),
  bow_hold: clip(1, (ch, t, A) => {
    bowHoldKeys(ch, 0); breathe(ch, A, 0.6);
    ch[JOINT.armL * 3] += Math.sin(A.time * 7.3) * 0.006; ch[JOINT.armL * 3 + 1] += Math.sin(A.time * 5.1) * 0.006;
    locoLegs(ch, A);
  }, { loop: true, hold: [0, 0] }),
  bow_release: clip(0.42, bowRelease, { hold: [0, 0], marks: { hit: 0.05 } }),
  throw: clip(0.72, throwClip, { hold: [1, 0], marks: { hit: 0.47 } }),
  interact: clip(0.9, interact, { hold: [1, 0], marks: { hit: 0.45 } }),
  cheer: clip(1.6, cheerKeys, { hold: [0.5, 0] }),
  taunt: clip(1.4, tauntKeys, { hold: [0.3, 0.3] }),
  carry: clip(1, (ch, t, A) => {
    locomotion(ch, A);
    _carry = lazy(_carry, CARRY);
    for (let c = ARM_L * 3; c < (ARM_R + 4) * 3; c++) ch[c] = _carry[c];
    ch[JOINT.spine * 3] -= 5 * DEG; ch[JOINT.chest * 3] -= 4 * DEG;
  }, { loop: true, hold: [0, 0] }),
  down: clip(1, (ch, t, A) => {
    _down = lazy(_down, DOWN);
    ch.set(_down);
    const br = Math.sin(A.time * 2.6 + A.seed), sw = Math.sin(A.time * 0.9);
    ch[JOINT.spine * 3] += 3 * br * DEG; ch[JOINT.chest * 3] += 3.5 * br * DEG; ch[JOINT.head * 3] += (2 * br + 3 * sw) * DEG;
    ch[JOINT.hips * 3 + 2] += 1.5 * sw * DEG; ch[HIP + 1] += 0.006 * br;
  }, { loop: true, hold: [0.25, 0.25], posture: 0.3 }),
  revive: clip(1, (ch, t, A) => {
    _revive = lazy(_revive, REVIVE);
    ch.set(_revive);
    const pump = Math.sin(A.time * 5.2), br = Math.sin(A.time * 1.9);
    ch[JOINT.armL * 3] += 5 * pump * DEG; ch[JOINT.armR * 3] += 5 * pump * DEG;
    ch[JOINT.foreL * 3] -= 6 * pump * DEG; ch[JOINT.foreR * 3] -= 6 * pump * DEG;
    ch[JOINT.spine * 3] += (2 * pump + br) * DEG; ch[JOINT.head * 3] += 2 * br * DEG;
  }, { loop: true, hold: [0, 0], posture: 0.3 }),
  sit: clip(1, (ch, t, A) => { _sit = lazy(_sit, SIT); ch.set(_sit); breathe(ch, A, 1); }, { loop: true, hold: [0.3, 0.3], posture: 0.5 }),
  talk: clip(2.4, (ch, t, A) => {
    locomotion(ch, A);
    const g = Math.sin(t * TAU), g2 = Math.sin(t * TAU * 2 + 1);
    addJ(ch, JOINT.armR, -22 - 10 * g, -6, 4); addJ(ch, JOINT.foreR, -52 - 16 * g2);
    addJ(ch, JOINT.handR, 0, 0, 20 * g2); addJ(ch, JOINT.head, 3 * g2, 5 * g, 0); addJ(ch, JOINT.chest, 0, 3 * g, 0);
  }, { loop: true, hold: [1, 0] }),
};

/** Alternative names → canonical clip. */
const ALIASES = { attack: 'attack1', attack4: 'attack3', slash: 'attack1', strike: 'attack1', smash: 'heavy', special1: 'heavy', special2: 'cast',
  special3: 'taunt', spell: 'cast', shoot: 'bow_release', aim: 'bow_hold', draw: 'bow_draw', roll: 'dodge_roll', sidestep: 'dodge_step', die: 'death',
  dead: 'death', hurt: 'hit', flinch: 'hit', stun: 'stagger', knockback: 'stagger', kneel: 'revive', downed: 'down', sneak: 'crouch_walk',
  victory: 'cheer', roar: 'taunt', use: 'interact', pickup: 'interact', channel: 'interact', guard: 'block', parry: 'blockhit', sprint: 'run',
  jog: 'run', move: 'walk', stand: 'idle', hold: 'carry', lift: 'carry', speak: 'talk' };

/** Unknown clip names that sound like an attack fall back to attack1 instead of idle. */
const ACTION_WORDS = /bite|claw|slam|swipe|lunge|pounce|stomp|spit|shoot|charge|dive|sweep|smash|strike|slash|stab|punch|kick|breath|summon/;

// ---------------------------------------------------------------------------------------------------------------------
// Posture (additive body offsets) and hold (arm override) presets
// ---------------------------------------------------------------------------------------------------------------------
export const POSTURES = {
  none: {},
  hunched: { hip: [0, -0.05, 0], spine: [12, 0, 0], chest: [14, 0, 0], neck: [-10, 0, 0], head: [-12, 0, 0], shL: [0, -8, 0], shR: [0, -8, 0],
    armL: [-14, 0, 6], armR: [-14, 0, 6], foreL: [-24, 0, 0], foreR: [-24, 0, 0] },
  feral: { hip: [0, -0.1, 0], hips: [8, 0, 0], spine: [16, 0, 0], chest: [16, 0, 0], neck: [-14, 0, 0], head: [-20, 0, 0],
    armL: [-22, 0, 14], armR: [-22, 0, 14], foreL: [-40, 0, 0], foreR: [-40, 0, 0] },
  brute: { hip: [0, -0.03, 0], spine: [5, 0, 0], chest: [6, 0, 0], head: [-6, 0, 0], shL: [0, 0, 6], shR: [0, 0, 6], armL: [0, 0, 14], armR: [0, 0, 14],
    foreL: [-14, 0, 0], foreR: [-14, 0, 0] },
  proud: { spine: [-3, 0, 0], chest: [-4, 0, 0], head: [3, 0, 0], shL: [0, 6, 0], shR: [0, 6, 0] },
  old: { hip: [0, -0.03, 0], spine: [10, 0, 0], chest: [12, 0, 0], neck: [-6, 0, 0], head: [-12, 0, 0], foreL: [-10, 0, 0], foreR: [-10, 0, 0] },
  timid: { spine: [5, 0, 0], chest: [6, 0, 0], head: [-4, 0, 0], shL: [0, 0, 8], shR: [0, 0, 8], armL: [0, 0, -3], armR: [0, 0, -3] },
  floaty: { hip: [0, 0.04, 0], spine: [-2, 0, 0], chest: [-4, 0, 0], head: [4, 0, 0], armL: [0, 0, 10], armR: [0, 0, 10] },
};
/** Arm poses [shoulder, upperArm, foreArm, hand] in degrees (mirrored convention). runW: weight left while running. */
export const HOLDS = {
  lantern: { sh: [0, 0, 4], arm: [-36, 6, 8], fore: [-66, 0, 0], hand: [0, 0, 0], runW: 0.85 },
  sword: { sh: [0, 0, 0], arm: [10, 0, 10], fore: [-40, 0, 0], hand: [8, 0, 0], runW: 0.5 },
  axe: { sh: [0, 0, 0], arm: [8, 0, 12], fore: [-34, 0, 0], hand: [4, 0, 0], runW: 0.5 },
  shield: { sh: [0, 0, 4], arm: [-16, -34, 8], fore: [-76, 0, 0], hand: [0, 0, 0], runW: 0.75 },
  bow: { sh: [0, 0, 0], arm: [6, 0, 12], fore: [-30, 0, 0], hand: [-10, 0, 0], runW: 0.55 },
  staff: { sh: [0, 0, 0], arm: [-28, 0, 12], fore: [-58, 0, 0], hand: [-86, 0, 0], runW: 0.8 },
  spear: { sh: [0, 0, 0], arm: [-20, 0, 12], fore: [-50, 0, 0], hand: [-70, 0, 0], runW: 0.7 },
  torch: { sh: [0, 0, 6], arm: [-50, 10, 14], fore: [-74, 0, 0], hand: [-60, 0, 0], runW: 0.9 },
  club: { sh: [0, 0, 0], arm: [4, 0, 14], fore: [-26, 0, 0], hand: [10, 0, 0], runW: 0.45 },
  crossbow: { sh: [0, 0, 0], arm: [-30, -14, 8], fore: [-58, 0, 0], hand: [0, 0, 0], runW: 0.85 },
  hip: { sh: [0, 0, 0], arm: [12, 0, 22], fore: [-70, 0, 0], hand: [0, 0, -30], runW: 0.4 },
};

// ---------------------------------------------------------------------------------------------------------------------
// Pose resolve (Euler → quaternions, leg IK)
// ---------------------------------------------------------------------------------------------------------------------
const _qh = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _qf = new THREE.Quaternion();
const _qa = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4();

function eulerToQuat(x, y, z, out, o) {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  out[o] = s1 * c2 * c3 + c1 * s2 * s3;
  out[o + 1] = c1 * s2 * c3 - s1 * c2 * s3;
  out[o + 2] = c1 * c2 * s3 - s1 * s2 * c3;
  out[o + 3] = c1 * c2 * c3 + s1 * s2 * s3;
}
function slerpInto(a, ao, b, bo, t, out, oo) {
  let ax = a[ao], ay = a[ao + 1], az = a[ao + 2], aw = a[ao + 3];
  let bx = b[bo], by = b[bo + 1], bz = b[bo + 2], bw = b[bo + 3];
  let cos = ax * bx + ay * by + az * bz + aw * bw;
  if (cos < 0) { cos = -cos; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let k0 = 1 - t, k1 = t;
  if (cos < 0.9995) {
    const th = Math.acos(cos), sn = Math.sin(th);
    k0 = Math.sin((1 - t) * th) / sn; k1 = Math.sin(t * th) / sn;
  }
  const x = ax * k0 + bx * k1, y = ay * k0 + by * k1, z = az * k0 + bz * k1, w = aw * k0 + bw * k1;
  const l = Math.hypot(x, y, z, w) || 1;
  out[oo] = x / l; out[oo + 1] = y / l; out[oo + 2] = z / l; out[oo + 3] = w / l;
}

/** Convert a humanoid channel buffer into joint quaternions (out: NJ*4) + hip offset in metres (out[NJ*4 .. +3]). */
function resolveHumanoid(ch, out, d) {
  for (let j = 0; j < NJ; j++) eulerToQuat(ch[j * 3], ch[j * 3 + 1], ch[j * 3 + 2], out, j * 4);
  const U = d.hipsY;
  const hx = ch[HIP] * U, hy = ch[HIP + 1] * U, hz = ch[HIP + 2] * U;
  out[NJ * 4] = hx; out[NJ * 4 + 1] = hy; out[NJ * 4 + 2] = hz;
  const ik = ch[IK];
  if (ik <= 0.001) return;
  _qh.set(out[0], out[1], out[2], out[3]);
  const L1 = d.thighLen, L2 = d.shinLen;
  const hipYaw = ch[JOINT.hips * 3 + 1];
  for (let side = 0; side < 2; side++) {
    const sd = side === 0 ? 1 : -1, so = side === 0 ? STEP_L : STEP_R, jt = side === 0 ? JOINT.thighL : JOINT.thighR;
    // hip joint in model space
    _v.set(sd * d.hipW, -d.hipDrop, 0).applyQuaternion(_qh);
    const jx = _v.x + hx, jy = _v.y + d.hipsY + hy, jz = _v.z + hz;
    // ankle target → hip-local direction; a pitched foot rides on its toes (or heel) instead of dipping into the ground
    const pitch = ch[so + 3], sp = Math.sin(pitch);
    const ankle = Math.max(d.ankleY + ch[so + 1] * U, d.ankleY * Math.cos(pitch) + (sp > 0 ? 0.66 : -0.24) * d.footLen * sp);
    _v.set(sd * (d.hipW + ch[so] * U) - jx, ankle - jy, ch[so + 2] * U - jz);
    _qa.copy(_qh).invert();
    _v.applyQuaternion(_qa);
    const yaw = clamp(sd * ch[so + 4] - hipYaw, -1.2, 1.2);
    // undo the thigh's yaw so the swing/abduction angles are measured in the yawed frame
    const cy = Math.cos(-yaw), sy = Math.sin(-yaw);
    const dx = _v.x * cy + _v.z * sy, dz = -_v.x * sy + _v.z * cy, dy = _v.y;
    let len = Math.hypot(dx, dy, dz);
    const maxLen = (L1 + L2) * 0.9992, minLen = Math.abs(L1 - L2) + 0.03;
    const reach = clamp(len, minLen, maxLen);
    len = len || 1;
    const flex = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - reach * reach) / (2 * L1 * L2), -1, 1));
    const a1 = Math.acos(clamp((L1 * L1 + reach * reach - L2 * L2) / (2 * L1 * reach), -1, 1));
    const zr = Math.asin(clamp(dx / len, -1, 1)), xr = Math.atan2(-dz, -dy);
    _qt.setFromEuler(_e.set(xr - a1, yaw, zr));
    _qs.setFromEuler(_e.set(flex, 0, 0));
    // foot: keep the sole level in model space (pitch from the step, yaw outward)
    _qf.setFromEuler(_e.set(pitch, sd * ch[so + 4], 0));
    _qa.copy(_qh).multiply(_qt).multiply(_qs).invert().multiply(_qf);
    const o = jt * 4;
    if (ik >= 0.999) {
      out[o] = _qt.x; out[o + 1] = _qt.y; out[o + 2] = _qt.z; out[o + 3] = _qt.w;
      out[o + 4] = _qs.x; out[o + 5] = _qs.y; out[o + 6] = _qs.z; out[o + 7] = _qs.w;
      out[o + 8] = _qa.x; out[o + 9] = _qa.y; out[o + 10] = _qa.z; out[o + 11] = _qa.w;
    } else {
      _tq[0] = _qt.x; _tq[1] = _qt.y; _tq[2] = _qt.z; _tq[3] = _qt.w;
      _tq[4] = _qs.x; _tq[5] = _qs.y; _tq[6] = _qs.z; _tq[7] = _qs.w;
      _tq[8] = _qa.x; _tq[9] = _qa.y; _tq[10] = _qa.z; _tq[11] = _qa.w;
      for (let q = 0; q < 3; q++) slerpInto(out, o + q * 4, _tq, q * 4, ik, out, o + q * 4);
    }
  }
}
const _tq = new Float32Array(12);

/** Radius of the body around each joint in chest depths (hips, spine, chest, neck, head, shoulders, arms, legs). */
const BODY_R = [0.95, 0.9, 0.95, 0.3, 0, 0, 0.45, 0.4, 0.4, 0, 0.45, 0.4, 0.4, 0.6, 0.5, 0.2, 0.6, 0.5, 0.2];
const _fq = Array.from({ length: 24 }, () => new THREE.Quaternion()), _fp = Array.from({ length: 24 }, () => new THREE.Vector3());

/** Points of a rig that must stay above the ground: [{ j (joint index), off (joint space), r }]. Creatures list theirs in dims.contacts. */
function contactPoints(rig, humanoid) {
  const d = rig.dims, out = [];
  if (humanoid) {
    BODY_R.forEach((k, j) => { if (k > 0) out.push({ j, off: new THREE.Vector3(), r: k * d.chestZ }); });
    for (const j of [JOINT.footL, JOINT.footR]) out.push({ j, off: new THREE.Vector3(0, -d.ankleY, d.footLen * 0.62), r: 0 });
    out.push({ j: JOINT.head, off: new THREE.Vector3(0, d.headH * 0.5, 0), r: d.headH * 0.45 });
  } else for (const c of d.contacts ?? []) out.push({ j: rig.joints.indexOf(rig.bones[c.bone]), off: new THREE.Vector3(...c.off), r: c.r });
  return out;
}

/**
 * Rolling, kneeling, landing and lying poses are authored for an average body: lift the root of `out` until no contact
 * point of this rig (big heads, barrel chests, paws) sinks into the ground. Joint order guarantees parents before children.
 */
function keepAboveGround(out, rig, parents, contacts) {
  const joints = rig.joints, nj = joints.length, rest = rig.restRoot;
  let lift = 0;
  for (let j = 0; j < nj; j++) {
    const p = parents[j], q = _fq[j].set(out[j * 4], out[j * 4 + 1], out[j * 4 + 2], out[j * 4 + 3]), v = _fp[j];
    if (p < 0) v.set(0, rest.y + out[nj * 4 + 1], 0);
    else { v.copy(joints[j].position).applyQuaternion(_fq[p]).add(_fp[p]); q.premultiply(_fq[p]); }
  }
  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    lift = Math.max(lift, c.r - _fp[c.j].y - _v.copy(c.off).applyQuaternion(_fq[c.j]).y);
  }
  out[nj * 4 + 1] += lift;
}

/** Generic resolve for non-humanoid rigs: Euler channels per joint + root offset in metres. */
function resolveGeneric(ch, out, nj) {
  for (let j = 0; j < nj; j++) eulerToQuat(ch[j * 3], ch[j * 3 + 1], ch[j * 3 + 2], out, j * 4);
  out[nj * 4] = ch[nj * 3]; out[nj * 4 + 1] = ch[nj * 3 + 1]; out[nj * 4 + 2] = ch[nj * 3 + 2];
}

// ---------------------------------------------------------------------------------------------------------------------
// Animator
// ---------------------------------------------------------------------------------------------------------------------
/**
 * Drives a Rig. Humanoid rigs (19 joints) use the HUMANOID clip set; other rigs pass their own clips
 * ({name: {dur, loop, fn(ch, t01, A)}}; channels = joints×3 Euler (rad, YXZ) followed by a root offset in metres).
 */
export class Animator {
  constructor(rig, opts = {}) {
    this.rig = rig;
    this.dims = rig.dims;
    this.nj = rig.joints.length;
    this.humanoid = opts.humanoid ?? (this.nj === NJ && !!rig.dims?.thighLen);
    this.clips = opts.clips ?? (this.humanoid ? HUMANOID : {});
    this.aliases = { ...ALIASES, ...(opts.aliases ?? {}) };
    this.nch = this.humanoid ? NCH : this.nj * 3 + 3 + (opts.extraChannels ?? 0);
    this.ch = new Float32Array(this.nch);
    this._tmp = new Float32Array(this.nch);
    this._tmp2 = new Float32Array(this.nch);
    const nq = this.nj * 4 + 3;
    this._cur = new Float32Array(nq);
    this._out = new Float32Array(nq);
    this._snap = new Float32Array(nq);
    for (let j = 0; j < this.nj; j++) { this._out[j * 4 + 3] = 1; this._snap[j * 4 + 3] = 1; }

    /** Name of the clip that is playing (as requested). */
    this.current = 'idle';
    /** Progress of the current clip 0..1 (loops: phase). */
    this.time01 = 0;
    this.speed = 1;
    this.time = Math.random() * 10;
    this.seed = Math.random() * 6;
    this.phase = 0;
    this.move = 0;
    this.moveTarget = 0;
    this.run = 0;
    this.stride = 0.2;
    this.stance = 0.62;
    this.strafeX = 0;
    this.strafeZ = 1;
    /** Ground speed in m/s at move blend 1 – set it to the actor's top speed for exact stride sync. */
    this.runSpeed = opts.runSpeed ?? 4.6 * Math.sqrt((rig.dims?.legLen ?? 0.82) / 0.82);
    /** Bow draw amount 0..1 of the current pose (humanoids). */
    this.draw = 0;
    this.dodgeStyle = opts.dodge ?? 'roll';

    this._parents = rig.joints.map((b) => rig.joints.indexOf(b.parent));
    this._contacts = contactPoints(rig, this.humanoid);

    this._clip = null;
    this._name = 'idle';
    this._t = 0;
    this._dur = 1;
    this._loop = true;
    this._onEnd = null;
    this._ended = false;
    this._fadeT = 1;
    this._fadeDur = 0.15;
    this._hooks = [];
    this._posture = null;
    this._holds = [null, null];
    this._holdW = [0, 0];
    this._holdTarget = [0, 0];
    this._lookYaw = 0; this._lookPitch = 0; this._lookTY = 0; this._lookTP = 0; this._lookPoint = null;
    this._fl = 0; this._flV = 0; this._flX = 0; this._flZ = -1;
    this._started = false;
    this.play('idle', { fade: 0 });
  }

  /** True if the clip (or an alias / fallback) exists; resolveClip never fails. */
  has(name) { return !!this.clips[name] || !!this.clips[this.aliases[name]]; }

  /** Map any clip name to an existing clip name (exact → alias → family → idle). */
  resolveClip(name) {
    const c = this.clips;
    if (name === 'dodge' && this.humanoid && c['dodge_' + this.dodgeStyle]) return 'dodge_' + this.dodgeStyle;
    if (c[name]) return name;
    const a = this.aliases[name];
    if (a && c[a]) return a;
    if (typeof name === 'string') {
      const base = name.replace(/[_\-]?\d+$/, '');
      if (c[base]) return base;
      if (c[base + '1']) return base + '1';
      if (this.aliases[base] && c[this.aliases[base]]) return this.aliases[base];
      const lower = name.toLowerCase();
      for (const key of ['attack', 'death', 'block', 'bow', 'cast', 'run', 'walk', 'hit', 'dodge', 'special']) {
        if (lower.includes(key)) {
          const hitName = key === 'attack' || key === 'special' ? 'attack1' : key === 'bow' ? 'bow_hold' : key;
          if (c[hitName]) return hitName;
          if (c.attack1 && (key === 'special' || key === 'cast')) return 'attack1';
        }
      }
      if (c.attack1 && ACTION_WORDS.test(lower)) return 'attack1';
    }
    if (c.idle) return 'idle';
    return Object.keys(c)[0] ?? null;
  }

  /** Duration in seconds of a clip at speed 1. */
  duration(name) { const k = this.resolveClip(name); return k ? this.clips[k].dur : 0; }
  /** Normalised time of a named mark (e.g. 'hit') inside a clip, or fallback. */
  mark(name, key = 'hit', fallback = 0.5) { const k = this.resolveClip(name); return k ? (this.clips[k].marks?.[key] ?? fallback) : fallback; }

  /**
   * Start a clip. opts: fade (s, default 0.15), loop (override), speed, onEnd (one-shots), restart (replay same clip).
   * Unknown names fall back to the closest clip. Returns this.
   */
  play(name, opts = {}) {
    const key = this.resolveClip(name);
    if (!key) return this;
    const def = this.clips[key];
    const same = this._clip === def && this._name === key;
    if (same && !opts.restart && (def.loop || !this._ended)) {
      this.current = name;
      if (opts.speed != null) this.speed = opts.speed;
      if (opts.onEnd !== undefined) this._onEnd = opts.onEnd;
      return this;
    }
    if (this._started) { this._snap.set(this._out); this._fadeT = 0; this._fadeDur = opts.fade ?? 0.15; if (this._fadeDur <= 0) this._fadeT = 1; }
    this._clip = def;
    this._name = key;
    this.current = name;
    this._t = 0;
    this.time01 = 0;
    this._dur = def.dur;
    this._loop = opts.loop ?? def.loop;
    this.speed = opts.speed ?? 1;
    this._onEnd = opts.onEnd ?? null;
    this._ended = false;
    if (def.loco != null && !same) this.moveTarget = def.loco;
    return this;
  }

  /** Locomotion blend 0 (idle) … ~0.4 (walk) … 1 (run). Optional metres/second for exact stride sync. */
  setMoveBlend(speed01, metresPerSecond) {
    this.moveTarget = clamp01(speed01);
    if (metresPerSecond != null && speed01 > 0.01) this.runSpeed = metresPerSecond / speed01;
  }
  /** Local movement direction (x = right strafe, z = forward) for strafing / backpedalling gaits. */
  setStrafe(x, z) {
    const l = Math.hypot(x, z);
    if (l < 1e-3) { this.strafeX = 0; this.strafeZ = 1; return; }
    this.strafeX = -x / l; this.strafeZ = z / l;
  }
  /** Additive head/neck turn (radians, relative to the body). */
  setLook(yaw, pitch = 0) { this._lookPoint = null; this._lookTY = clamp(yaw, -1.2, 1.2); this._lookTP = clamp(pitch, -0.6, 0.6); }
  /** Look at a world position (Vector3-like) or pass null to look straight ahead. */
  lookAt(point) { this._lookPoint = point; if (!point) { this._lookTY = 0; this._lookTP = 0; } }
  /** Additive hit flinch impulse. dirX/dirZ: local direction the hit pushes towards (default: backwards). */
  flinch(strength = 1, dirX = 0, dirZ = -1) { this._flV += 14 * strength; this._flX = dirX; this._flZ = dirZ; }
  /** Additive body posture: preset name from POSTURES or a pose object (degrees). */
  setPosture(p) {
    const obj = typeof p === 'string' ? POSTURES[p] : p;
    if (!obj || !Object.keys(obj).length) { this._posture = null; return; }
    const arr = compilePose(obj);
    arr[IK] = 0;
    this._posture = arr;
  }
  /** Arm override: side 'L'|'R', preset name from HOLDS / hold object / null to release. */
  setHold(side, hold, weight = 1) {
    const i = side === 'R' ? 1 : 0;
    const h = typeof hold === 'string' ? HOLDS[hold] : hold;
    if (!h) { this._holdTarget[i] = 0; return; }
    const first = i === 0 ? ARM_L : ARM_R, m = i === 0 ? 1 : -1;
    const arr = new Float32Array(13);
    [h.sh, h.arm, h.fore, h.hand].forEach((v, k) => { arr[k * 3] = (v?.[0] ?? 0) * DEG; arr[k * 3 + 1] = (v?.[1] ?? 0) * DEG * m; arr[k * 3 + 2] = (v?.[2] ?? 0) * DEG * m; });
    arr[12] = h.runW ?? 0.6;
    this._holds[i] = { arr, first };
    this._holdTarget[i] = weight;
  }
  /** Register fn(animator, dt) called at the end of every update (e.g. bow string follow). */
  addHook(fn) { this._hooks.push(fn); }

  /** Advance the animation and pose the rig. */
  update(dt) {
    const def = this._clip;
    if (!def) return;
    this.time += dt;
    // --- locomotion state -----------------------------------------------------------------------------------------
    let mt = this.moveTarget;
    if (def.moveCap != null) mt = Math.min(mt, def.moveCap);
    if (def.moveMin != null) mt = Math.max(mt, def.moveMin);
    this.move = damp(this.move, mt, 9, dt);
    if (this.humanoid) {
      const LL = this.dims.hipsY, v = this.move * this.runSpeed;
      this.run = smoothstep(0.55, 0.95, this.move);
      this.stance = lerp(0.62, 0.38, this.run);
      let cad = lerp(lerp(0.8, 1.2, clamp01(v / 1.9)), 1.55, this.run) * Math.sqrt(0.95 / LL);
      const maxA = lerp(0.3, 0.42, this.run);
      let amp = this.stance * v / (2 * cad * LL);
      if (amp > maxA) { cad = Math.min(cad * amp / maxA, 2.3 * Math.sqrt(0.95 / LL)); amp = maxA; }
      this.stride = Math.max(amp, 0.05);
      this.phase = frac(this.phase + cad * dt);
    }
    // --- clip time --------------------------------------------------------------------------------------------------
    let fireEnd = false;
    if (this._loop) {
      this._t += dt * this.speed;
      this.time01 = frac(this._t / this._dur);
    } else if (!this._ended) {
      this._t += dt * this.speed;
      if (this._t >= this._dur) { this._t = this._dur; this._ended = true; fireEnd = true; }
      this.time01 = this._t / this._dur;
    }
    const ch = this.ch;
    def.fn(ch, this.time01, this);

    if (this.humanoid) this._layers(ch, def, dt);
    if (this.humanoid) {
      resolveHumanoid(ch, this._cur, this.dims);
      this.draw = ch[DRAW];
    } else resolveGeneric(ch, this._cur, this.nj);
    if (this._contacts.length && (!this.humanoid || ch[IK] < 0.999 || ch[HIP + 1] < -0.3)) keepAboveGround(this._cur, this.rig, this._parents, this._contacts);

    // --- crossfade ----------------------------------------------------------------------------------------------------
    const out = this._out, cur = this._cur, nj = this.nj;
    if (this._fadeT < 1) {
      this._fadeT = Math.min(1, this._fadeT + dt / this._fadeDur);
      const k = smoothstep(0, 1, this._fadeT), snap = this._snap;
      for (let j = 0; j < nj; j++) slerpInto(snap, j * 4, cur, j * 4, k, out, j * 4);
      for (let c = nj * 4; c < nj * 4 + 3; c++) out[c] = snap[c] + (cur[c] - snap[c]) * k;
    } else out.set(cur);
    this._started = true;

    const joints = this.rig.joints;
    for (let j = 0; j < nj; j++) joints[j].quaternion.set(out[j * 4], out[j * 4 + 1], out[j * 4 + 2], out[j * 4 + 3]);
    const rest = this.rig.restRoot;
    joints[0].position.set(rest.x + out[nj * 4], rest.y + out[nj * 4 + 1], rest.z + out[nj * 4 + 2]);

    this.rig.update(dt);
    for (let i = 0; i < this._hooks.length; i++) this._hooks[i](this, dt);

    if (fireEnd) {
      const cb = this._onEnd, was = this._clip;
      this._onEnd = null;
      if (cb) cb(this);
      if (this._clip === was && this._ended && def.after) this.play(def.after, { fade: 0.22 });
    }
  }

  /** Additive / override layers in channel space (humanoid). */
  _layers(ch, def, dt) {
    // posture
    const post = this._posture, pw = def.posture ?? 1;
    if (post && pw > 0) {
      for (let c = 0; c < 5 * 3; c++) ch[c] += post[c] * pw;
      ch[HIP] += post[HIP] * pw; ch[HIP + 1] += post[HIP + 1] * pw; ch[HIP + 2] += post[HIP + 2] * pw;
    }
    // arm holds (and posture arms where the clip leaves the arm free)
    for (let i = 0; i < 2; i++) {
      const target = this._holdTarget[i] * (def.hold ? def.hold[i] : 1);
      this._holdW[i] = damp(this._holdW[i], target, 14, dt);
      const free = def.hold ? def.hold[i] : 1;
      const first = i === 0 ? ARM_L : ARM_R;
      if (post && pw > 0 && free > 0) for (let c = first * 3; c < first * 3 + 12; c++) ch[c] += post[c] * pw * free;
      const h = this._holds[i];
      let w = this._holdW[i];
      if (!h || w <= 0.002) continue;
      if (def.loco != null || def.moveCap != null) w *= lerp(1, h.arr[12], this.run);
      const o = h.first * 3;
      for (let c = 0; c < 12; c++) ch[o + c] += (h.arr[c] - ch[o + c]) * w;
    }
    // look-at
    if (this._lookPoint) {
      const head = this.rig.bones.head, g = this.rig.group;
      if (head) {
        _m.copy(g.matrixWorld).invert();
        _v.set(this._lookPoint.x, this._lookPoint.y, this._lookPoint.z).applyMatrix4(_m);
        _v2.setFromMatrixPosition(head.matrixWorld).applyMatrix4(_m);
        _v.sub(_v2);
        this._lookTY = clamp(Math.atan2(_v.x, _v.z), -1.2, 1.2);
        this._lookTP = clamp(-Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.6, 0.6);
      }
    }
    const lw = def.posture ?? 1;
    this._lookYaw = damp(this._lookYaw, this._lookTY * lw, 7, dt);
    this._lookPitch = damp(this._lookPitch, this._lookTP * lw, 7, dt);
    if (Math.abs(this._lookYaw) > 1e-3 || Math.abs(this._lookPitch) > 1e-3) {
      ch[JOINT.head * 3 + 1] += this._lookYaw * 0.55; ch[JOINT.neck * 3 + 1] += this._lookYaw * 0.3; ch[JOINT.chest * 3 + 1] += this._lookYaw * 0.15;
      ch[JOINT.head * 3] += this._lookPitch * 0.6; ch[JOINT.neck * 3] += this._lookPitch * 0.4;
    }
    // flinch (damped spring impulse)
    if (this._fl !== 0 || this._flV !== 0) {
      this._flV += (-180 * this._fl - 16 * this._flV) * dt;
      this._fl += this._flV * dt;
      if (Math.abs(this._fl) < 1e-4 && Math.abs(this._flV) < 1e-3) { this._fl = 0; this._flV = 0; }
      const f = this._fl * 0.22;
      ch[JOINT.spine * 3] += f * this._flZ * 0.7; ch[JOINT.chest * 3] += f * this._flZ; ch[JOINT.head * 3] -= f * this._flZ * 0.8;
      ch[JOINT.spine * 3 + 2] += f * this._flX * 0.8; ch[JOINT.chest * 3 + 2] += f * this._flX * 0.8;
      ch[HIP + 2] += f * this._flZ * 0.1; ch[HIP] += f * this._flX * -0.1; ch[HIP + 1] -= Math.abs(f) * 0.06;
    }
  }
}

const ARM_REST = new THREE.Vector3(0, -1, 0);   // direction of an arm bone in the rest pose
const _ikT = new THREE.Vector3(), _ikN = new THREE.Vector3(), _ikU = new THREE.Vector3(), _ikP = new THREE.Vector3();
const _ikQ = new THREE.Quaternion(), _ikQ2 = new THREE.Quaternion();

/**
 * Two-bone arm IK: bend the arm of a humanoid rig so the hand reaches a world position. Call after anim.update
 * (e.g. from an animator hook). weight blends from the animated pose (0) to the solved pose (1);
 * pole (optional, shoulder-local direction) says where the elbow points.
 */
export function solveArm(rig, side, targetWorld, weight = 1, pole = null) {
  const ua = rig.bones['upperArm' + side], fa = rig.bones['foreArm' + side], hand = rig.bones['hand' + side];
  if (!ua || !fa || !hand || weight <= 0) return;
  const parent = ua.parent;
  parent.updateWorldMatrix(true, false);
  _m.copy(parent.matrixWorld).invert();
  _ikT.copy(targetWorld).applyMatrix4(_m).sub(ua.position);
  const L1 = fa.position.length(), L2 = hand.position.length() * 1.2;
  const raw = _ikT.length() || 1e-4;
  const dist = clamp(raw, Math.abs(L1 - L2) + 0.01, (L1 + L2) * 0.999);
  _ikT.multiplyScalar(1 / raw);
  if (pole) _ikP.copy(pole); else _ikP.set(side === 'R' ? -0.6 : 0.6, -0.35, -0.7);
  _ikN.crossVectors(_ikT, _ikP);
  if (_ikN.lengthSq() < 1e-6) _ikN.set(0, 0, 1);
  _ikN.normalize();
  const a1 = Math.acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
  _ikU.copy(_ikT).applyAxisAngle(_ikN, a1);                       // upper arm direction (towards the pole)
  _ikQ.setFromUnitVectors(ARM_REST, _ikU);
  _ikT.multiplyScalar(dist).addScaledVector(_ikU, -L1).normalize(); // forearm direction in shoulder space
  _ikQ2.copy(_ikQ).invert();
  _ikT.applyQuaternion(_ikQ2);
  _ikQ2.setFromUnitVectors(ARM_REST, _ikT);
  if (weight >= 0.999) { ua.quaternion.copy(_ikQ); fa.quaternion.copy(_ikQ2); } else { ua.quaternion.slerp(_ikQ, weight); fa.quaternion.slerp(_ikQ2, weight); }
}

/** Create an animator for a rig (humanoid clip set by default). */
export function createAnimator(rig, opts) { return new Animator(rig, opts); }

/** Channel layout constants for authors of extra humanoid clips. */
export const CHANNELS = { JOINT, NJ, HIP, STEP_L, STEP_R, IK, DRAW, NCH };
/** Helpers for authoring additional clips (creatures / bosses): clip(dur, fn, opts), keyframes(keys), locomotion(ch, A, low). */
export const authoring = { clip, keyframes, locomotion, locoLegs, compilePose, setJ, addJ, setStep, STAND, READY, KNEEL, BLOCK, AIM, P };
