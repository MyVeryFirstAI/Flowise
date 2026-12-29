// Real movement for the realistic bodies: takes of the CMU motion capture library (tools/build_motion.py) under the game's timing.
// The hidden driver keeps saying WHAT happens and WHEN (clip, share of its duration, speed, holds, look); this module decides how
// a body does it: gaits blended by real speed with a matching stride, planted feet that step when they are left behind, blows
// whose hand passes through the driver's path while the blade is dangerous, weight, breath, glances, and no jump between any two.
//   await loadMotion()                       once; null when the files are missing (the bodies then follow the driver as before)
//   const motion = createMotion(body)        null without data
//   motion.update(dt, near)                  writes body.q (local rotations), body.hip and motion.feet; RealBody puts them on the ground
//   motion.act('lever', { dur, loop, turn }) a deed the game has no clip for (ACTS below); ends by itself, or act(null)
//   motion.speak = { on, energy, clip }      hands that go with the words (speech.js); motion.partner = actor to look at
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { loadAsset } from './glb.js';

const NJ = 19, DEG = Math.PI / 180, TAU = Math.PI * 2;
const HIPS = 0, SPINE = 1, CHEST = 2, NECK = 3, HEAD = 4, SHL = 5, ARML = 6, FOREL = 7, HANDL = 8, SHR = 9, ARMR = 10, FORER = 11, HANDR = 12, FOOTL = 15, FOOTR = 18;
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 0, 16, 17];
const LEG = [[13, 14, 15], [16, 17, 18]];
const MAN = 0.88;                          // leg length (m) of the people that were recorded

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const frac = (v) => v - Math.floor(v);
const near180 = (a) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };

/** Arm poses in degrees (x forward −, y and z outward, as in the game's own tables): shoulder, upper arm, forearm, hand. */
const ARMS = {
  sword: [[0, 0, 0], [14, -4, 13], [-46, 0, 0], [16, 0, 0]],                 // carried low, blade forward and a little up
  guard: [[0, 0, 3], [-16, -8, 17], [-74, 0, 0], [14, 0, -4]],               // in reach of a foe
  run: [[0, 0, 0], [24, 6, 20], [-74, 0, 0], [26, 0, 0]],                    // running: the blade trails beside the hip, clear of the ground
  lantern: [[0, 0, 3], [-34, -4, 10], [-62, 0, 0], [0, 0, 0]],
  lanternTale: [[0, 0, 3], [-6, -4, 25], [-34, 0, 0], [0, 0, 0]],              // while they talk: the arm hangs, the light beside the thigh
  lanternHigh: [[0, 0, 8], [-66, -6, 14], [-58, 0, 0], [0, 0, 0]],
  show: [[0, 0, 3], [-28, -10, 8], [-58, 0, 0], [6, 0, 0]],                  // something in the hand that everybody shall see
  close: [[0, 0, 6], [-24, -30, 4], [-92, 0, 0], [0, 0, 0]],                 // hand at the chest
  loose: [[0, 0, 2], [3, 0, 9], [-24, 0, 0], [0, 0, 0]],                      // empty hands, hanging
  bow: [[0, 0, 2], [6, 4, 15], [-26, 0, 0], [-30, -14, 4]],                  // carried by the grip beside the leg, upper limb forward
  bowGuard: [[0, 0, 3], [-20, -10, 18], [-58, 0, 0], [22, -20, 6]],
  bowRun: [[0, 0, 0], [16, 0, 20], [-58, 0, 0], [-26, -10, 0]],
  axe: [[0, 0, 0], [6, -4, 16], [-34, 0, 0], [8, 0, 0]],                     // short haft, the head low before the knee
  axeGuard: [[0, 0, 4], [-10, -12, 24], [-82, 0, 0], [-4, 0, -4]],
  axeRun: [[0, 0, 0], [22, 4, 24], [-70, 0, 0], [10, 0, 0]],
  shield: [[0, 0, 2], [2, 10, 16], [-46, 0, 0], [0, 0, 0]],
  shieldGuard: [[0, 0, 6], [-34, 30, 20], [-78, 0, 0], [0, 0, 0]],
  spear: [[0, 0, 4], [-6, -6, 14], [-58, 0, 0], [34, 0, 0]],                 // held at its middle, point forward and up
  spearGuard: [[0, 0, 8], [18, -10, 26], [-88, 0, 0], [58, 0, 0]],
  spearRun: [[0, 0, 4], [26, 0, 22], [-74, 0, 0], [36, 0, 0]],
  xbow: [[0, 0, 2], [-4, -8, 14], [-62, 0, 0], [6, 0, 0]],                    // crossbow across the body, its nose low
  xbowGuard: [[0, 0, 4], [-22, -16, 16], [-72, 0, 0], [4, 0, 0]],
  xbowAim: [[0, 0, 6], [-80, -14, 10], [-16, 0, 0], [0, 0, 0]],
  club: [[0, 0, 4], [-4, -6, 16], [-24, 0, 0], [-2, 0, 0]],                  // so heavy that it hangs and nearly drags
  clubGuard: [[0, 0, 8], [12, -8, 26], [-64, 0, 0], [12, 0, 0]],
  clubRun: [[0, 0, 4], [20, 0, 24], [-44, 0, 0], [4, 0, 0]],
};

/**
 * How each body moves. gaits: clips by speed; idle, guard: standing at rest and in reach of a foe; bow: how far the chest may lean at rest, on guard, going (degrees); shots: clip of the driver → data.
 * A shot: legs = share of the driver's own steps, bend = share of its back at the hit, pull = share of the driver's hand path outside the dangerous moment, lag = seconds the blade comes later than the driver's.
 * right, left: what an arm does that carries something, { rest, guard, run } from ARMS; over: clips of the driver of which only the upper half is taken, the legs live on;
 * aims: how the right arm levels a crossbow while the driver draws a bow; the left hand supports it (grip = place of that hand along the weapon, share of the height);
 * two: blows in which the left hand holds the shaft, too; hunch: a back at least so bent in standing and going; waits: how somebody looks around { every, wide, down }.
 * stoop: a back at least so bent (degrees) and knees that never straighten, whatever the clip says; run: lean forward at full speed (radians).
 */
const STYLE = {
  human: {
    gaits: ['walk0', 'walk1', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'idle', idles: ['idle', 'stout', 'idle', 'grace'], guard: 'ready', crouch: 'cower', sneak: 'walk0',
    shots: { attack1: { clip: 'strike1', legs: 0.6, pull: 0.45, lag: 0.024 }, attack2: { clip: 'strike2', legs: 0.6, pull: 0.45, lag: 0.027 }, attack3: { clip: 'strike3', legs: 0.8, pull: 0.5 },
      heavy: { clip: 'heavy', legs: 0.9, pull: 0.5 }, dodge_roll: { clip: 'roll', back: 'rollback', free: true }, death: { clip: 'fall', free: true } },
    right: 'sword', easy: 0.15, breath: 1, lean: 1, run: 0.17, bow: [16, 24, 15],
  },
  halfling: {
    gaits: ['step', 'tread', 'jog', 'scurry'], back: 'back', side: ['sideL', 'sideR'], idle: 'wary', idles: ['wary', 'idle', 'wary', 'stout'], guard: 'look', crouch: 'cower', sneak: 'creep',
    shots: { down: { clip: 'kneel', free: false, loop: true }, death: { clip: 'crumple', free: true } }, left: 'lantern', easy: 0.12, breath: 1.35, lean: 0.5, fear: 1, short: 0.82, reach: 0.72, bow: [10, 18, 10],
  },
  wicht: {
    gaits: ['stalk', 'rush'], idle: 'lurk', guard: 'lurk', crouch: 'lurk', sneak: 'stalk',
    shots: { attack1: { clip: 'claw', legs: 0.35, pull: 0.4 }, attack2: { clip: 'strike2', legs: 0.4, pull: 0.4 }, attack3: { clip: 'strike3', legs: 0.5, pull: 0.4 }, death: { clip: 'crumple', free: true } },
    hang: 1, jerk: 1, breath: 1.2, lean: 0.6, bow: [40, 40, 46], stoop: 34,
  },
};
Object.assign(STYLE.human.shots, { throw: { clip: 'throw', legs: 0.5, pull: 0.3 } });
Object.assign(STYLE.halfling.shots, { throw: { clip: 'throw', legs: 0.4, pull: 0.2 } });
Object.assign(STYLE, {
  elf: {
    gaits: ['stroll', 'trip', 'jog', 'sprint'], back: 'back', side: ['sideL', 'sideR'], idle: 'grace', idles: ['grace', 'idle', 'grace', 'shift'], guard: 'ready', crouch: 'cower', sneak: 'stroll',
    shots: { attack1: { clip: 'strike1', legs: 0.6, pull: 0.45, lag: 0.02 }, attack2: { clip: 'strike2', legs: 0.6, pull: 0.45, lag: 0.02 }, attack3: { clip: 'strike3', legs: 0.8, pull: 0.5 }, heavy: { clip: 'heavy', legs: 0.9, pull: 0.5 },
      dodge_roll: { clip: 'roll', back: 'rollback', free: true }, death: { clip: 'fall', free: true } },
    archer: true, left: { rest: 'bow', guard: 'bowGuard', run: 'bowRun' }, breath: 0.9, lean: 1.1, run: 0.13, bow: [7, 14, 9], waits: { every: 2.6, wide: 1.3, down: 0.12 },
  },
  dwarf: {
    gaits: ['trudge', 'stomp', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'stout', idles: ['stout', 'idle'], easy: 0.34, guard: 'ready', crouch: 'cower', sneak: 'trudge',
    shots: { attack1: { clip: 'strike1', legs: 0.6, pull: 0.5, lag: 0.02 }, attack2: { clip: 'strike2', legs: 0.6, pull: 0.5, lag: 0.02 }, attack3: { clip: 'chop', legs: 0.9, pull: 0.55, bend: 0.85 }, heavy: { clip: 'heavy', legs: 0.9, pull: 0.55 },
      throw: { clip: 'throw', legs: 0.6, pull: 0.3 }, dodge_roll: { clip: 'roll', back: 'rollback', free: true }, death: { clip: 'fall', free: true } },
    right: { rest: 'axe', guard: 'axeGuard', run: 'axeRun' }, left: { rest: 'shield', guard: 'shieldGuard', run: 'shield' },
    breath: 1.3, lean: 0.7, run: 0.12, short: 0.86, sway: 1, bow: [8, 18, 12], waits: { every: 3.4, wide: 0.8, down: 0.2 },
  },
  villager_elder: {
    gaits: ['elder', 'walk0', 'walk1'], idle: 'folded', guard: 'folded', crouch: 'cower', sneak: 'elder', shots: { death: { clip: 'crumple', free: true } },
    breath: 1.5, lean: 0.4, short: 0.8, bow: [26, 26, 28], hunch: 20, tremble: 1, waits: { every: 4.2, wide: 0.6, down: 0.3 },
  },
  villager_eldress: {
    gaits: ['stroll', 'trip', 'jog'], back: 'back', side: ['sideL', 'sideR'], idle: 'folded', idles: ['folded', 'folded', 'grace'], guard: 'folded', crouch: 'cower', sneak: 'stroll', shots: { death: { clip: 'crumple', free: true } },
    breath: 0.9, lean: 0.8, bow: [4, 8, 6], waits: { every: 2.2, wide: 1.0, down: 0.1 },
  },
  villager_f: {
    gaits: ['stroll', 'amble', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'shift', idles: ['shift', 'folded', 'grace'], guard: 'folded', crouch: 'cower', sneak: 'stroll', shots: { death: { clip: 'crumple', free: true } },
    breath: 1, lean: 0.8, bow: [9, 12, 10], waits: { every: 2, wide: 1.1, down: 0.15 },
  },
  villager_m: {
    gaits: ['trudge', 'amble', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'stout', idles: ['stout', 'idle', 'ease'], hug: 0.16, guard: 'stout', crouch: 'cower', sneak: 'trudge', shots: { death: { clip: 'crumple', free: true } },
    breath: 1.2, lean: 0.8, sway: 0.7, bow: [12, 14, 13], waits: { every: 3, wide: 0.9, down: 0.22 },
  },
  wicht_speer: {
    gaits: ['stalk', 'rush'], idle: 'lurk', guard: 'lurk', crouch: 'lurk', sneak: 'stalk',
    shots: { throw: { clip: 'throw', legs: 0.4, pull: 0.35 }, death: { clip: 'crumple', free: true } },
    right: { rest: 'spear', guard: 'spearGuard', run: 'spearRun' }, hang: 1, jerk: 1, breath: 1.2, lean: 0.6, bow: [34, 34, 40], stoop: 28,
  },
  haeuptling: {
    gaits: ['trudge', 'stomp', 'run'], idle: 'stout', guard: 'stout', crouch: 'stout', sneak: 'trudge',
    shots: { attack1: { clip: 'heavy', legs: 0.8, pull: 0.55 }, attack2: { clip: 'strike3', legs: 0.7, pull: 0.55 }, attack3: { clip: 'chop', legs: 0.95, pull: 0.55, bend: 0.9 }, roar: { clip: 'roar', legs: 0.5 }, death: { clip: 'fall', free: true } },
    right: { rest: 'club', guard: 'clubGuard', run: 'clubRun' }, over: /^(special2|special3)$/, two: /^(attack1|attack3)$/,
    breath: 2.2, lean: 0.5, sway: 1.3, bow: [26, 30, 30], hunch: 20, waits: { every: 1.6, wide: 0.9, down: 0.1 },
  },
});
Object.assign(STYLE, {
  // chapters 3 to 5
  ranger: {
    gaits: ['stroll', 'amble', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'shift', idles: ['shift', 'idle', 'grace'], guard: 'ready', crouch: 'cower', sneak: 'stroll',
    shots: { attack1: { clip: 'strike1', legs: 0.6, pull: 0.45, lag: 0.02 }, attack2: { clip: 'strike2', legs: 0.6, pull: 0.45, lag: 0.02 }, heavy: { clip: 'heavy', legs: 0.9, pull: 0.5 }, dodge_roll: { clip: 'roll', back: 'rollback', free: true }, death: { clip: 'fall', free: true } },
    archer: true, left: { rest: 'bow', guard: 'bowGuard', run: 'bowRun' }, breath: 1, lean: 0.9, run: 0.14, bow: [9, 15, 10], waits: { every: 2.4, wide: 1.3, down: 0.2 },
  },
  raeuber: {
    gaits: ['walk0', 'walk1', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'shift', idles: ['shift', 'idle', 'stout'], guard: 'ready', crouch: 'cower', sneak: 'walk0',
    shots: { attack1: { clip: 'strike1', legs: 0.6, pull: 0.45, lag: 0.024 }, attack2: { clip: 'strike2', legs: 0.6, pull: 0.45, lag: 0.027 }, attack3: { clip: 'strike3', legs: 0.8, pull: 0.5 }, heavy: { clip: 'heavy', legs: 0.9, pull: 0.5 },
      throw: { clip: 'throw', legs: 0.5, pull: 0.3 }, dodge_roll: { clip: 'roll', back: 'rollback', free: true }, death: { clip: 'fall', free: true } },
    right: 'sword', breath: 1.15, lean: 0.9, run: 0.18, bow: [14, 20, 14], waits: { every: 1.8, wide: 1.2, down: 0.25 },
  },
  raeuber_schuetze: {
    gaits: ['stroll', 'amble', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'shift', idles: ['shift', 'idle', 'folded'], guard: 'ready', crouch: 'cower', sneak: 'stroll',
    shots: { dodge_roll: { clip: 'roll', back: 'rollback', free: true }, death: { clip: 'crumple', free: true } },
    right: { rest: 'xbow', guard: 'xbowGuard', run: 'xbow' }, aims: 'xbowAim', grip: 0.12, breath: 1.05, lean: 0.9, run: 0.14, bow: [10, 16, 12], waits: { every: 1.8, wide: 1.3, down: 0.2 },
  },
  raeuber_schlaeger: {
    gaits: ['trudge', 'stomp', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'stout', guard: 'stout', crouch: 'stout', sneak: 'trudge',
    shots: { attack1: { clip: 'heavy', legs: 0.8, pull: 0.55 }, attack2: { clip: 'strike3', legs: 0.7, pull: 0.55 }, attack3: { clip: 'chop', legs: 0.95, pull: 0.55, bend: 0.9 }, roar: { clip: 'roar', legs: 0.5 }, death: { clip: 'fall', free: true } },
    right: { rest: 'club', guard: 'clubGuard', run: 'clubRun' }, left: { rest: 'shield', guard: 'shieldGuard', run: 'shield' }, breath: 1.7, lean: 0.6, sway: 1.1, bow: [14, 20, 16], waits: { every: 2.4, wide: 0.9, down: 0.2 },
  },
  prisoner: {
    gaits: ['trudge', 'amble', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'stout', idles: ['stout', 'folded', 'ease'], hug: 0.12, guard: 'cower', crouch: 'cower', sneak: 'trudge', shots: { death: { clip: 'crumple', free: true } },
    breath: 1.3, lean: 0.6, bow: [20, 20, 18], waits: { every: 2.2, wide: 1.0, down: 0.35 },
  },
  varga: {
    gaits: ['walk0', 'walk1', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'idle', idles: ['idle', 'stout'], guard: 'ready', crouch: 'cower', sneak: 'walk0',
    shots: { attack1: { clip: 'strike1', legs: 0.6, pull: 0.45, lag: 0.024 }, attack2: { clip: 'strike2', legs: 0.6, pull: 0.45, lag: 0.027 }, attack3: { clip: 'strike3', legs: 0.8, pull: 0.5 }, heavy: { clip: 'heavy', legs: 0.9, pull: 0.5 },
      throw: { clip: 'throw', legs: 0.5, pull: 0.3 }, dodge_roll: { clip: 'roll', back: 'rollback', free: true }, death: { clip: 'fall', free: true } },
    right: 'sword', left: { rest: 'sword', guard: 'guard', run: 'run' }, breath: 1.2, lean: 1, run: 0.15, bow: [8, 14, 9], waits: { every: 2.6, wide: 1.0, down: 0.1 },
  },
  dwarf_smith: {
    gaits: ['trudge', 'stomp', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'stout', idles: ['stout', 'idle'], easy: 0.34, guard: 'ready', crouch: 'cower', sneak: 'trudge',
    shots: { attack1: { clip: 'strike1', legs: 0.6, pull: 0.5, lag: 0.02 }, attack2: { clip: 'strike2', legs: 0.6, pull: 0.5, lag: 0.02 }, attack3: { clip: 'chop', legs: 0.9, pull: 0.55, bend: 0.85 }, heavy: { clip: 'heavy', legs: 0.9, pull: 0.55 },
      throw: { clip: 'throw', legs: 0.6, pull: 0.3 }, dodge_roll: { clip: 'roll', back: 'rollback', free: true }, death: { clip: 'fall', free: true } },
    right: { rest: 'axe', guard: 'axeGuard', run: 'axeRun' }, breath: 1.4, lean: 0.6, run: 0.1, short: 0.82, sway: 1, bow: [16, 20, 16], hunch: 10, waits: { every: 3.6, wide: 0.7, down: 0.25 },
  },
});
STYLE.ranger_m = { ...STYLE.ranger, gaits: ['walk0', 'amble', 'jog', 'run'], idle: 'idle', idles: ['idle', 'shift', 'stout'], bow: [14, 18, 14], waits: { every: 2, wide: 1.3, down: 0.45 } };      // Arnt reads the ground

/**
 * Deeds the game has no clip for. clip: data; dur: seconds; loop; upper: only the upper half (the legs live on), arms: 'R' or 'L' when the other hand is busy;
 * then: what follows; steps: a round of deeds with a turn of the body each; pose: joints in degrees for what nobody recorded.
 */
const ACTS = {
  lever: { clip: 'lever', dur: 1.15 }, beam: { clip: 'haul', dur: 1.8 }, lift: { clip: 'lift', dur: 0.95, then: 'raise' }, raise: { clip: 'raise', dur: 0.75, then: 'hold' }, hold: { clip: 'hold', loop: true, breath: 1.6 },
  pick: { clip: 'pick', dur: 1.5 }, place: { clip: 'place', dur: 1.6 }, pile: { steps: [['pick', 0.95], ['place', -0.5]] },
  hat: { clip: 'hat', dur: 2.1, upper: true, arms: 'R' }, drink: { clip: 'drink', dur: 1.5, upper: true, arms: 'R' }, weep: { clip: 'weep', loop: true, arms: 'R' }, sit: { clip: 'sit', loop: true }, kneel: { clip: 'kneel', loop: true },
  cower: { clip: 'cower', loop: true }, roar: { clip: 'roar', dur: 2 }, throw: { clip: 'throw', dur: 0.9 },
  /** Milo in the arms of his protector: legs dangle, the lantern goes up. */
  lifted: { loop: true, air: true, pose: { hips: [6, 0, 0], spine: [4, 0, 0], chest: [-6, 0, 0], thighL: [-38, 4, 5], shinL: [46, 0, 0], footL: [22, 0, 0], thighR: [-22, -4, -5], shinR: [30, 0, 0], footR: [26, 0, 0],
    shoulderL: [0, 0, 14], upperArmL: [-138, -10, 12], foreArmL: [-24, 0, 0], handL: [-10, 0, 0], shoulderR: [0, 0, -4], upperArmR: [-30, 10, -18], foreArmR: [-62, 0, 0], handR: [0, 0, 0] } },
};
const BUSY = /^(attack|heavy|dodge|stagger|hit|death|down|bow|special|throw|cast|block)/;                 // the game wants the body itself

const LOCO = /^(idle|walk|run|crouch|crouch_walk|block|carry|talk|bow_draw|bow_hold|bow_release)$/;
const UPPER = /^(block|carry|talk|bow_draw|bow_hold|bow_release)$/;             // arms and spine stay the driver's
const OVER = /^(cast|interact|hit|blockhit|cheer|taunt|bash)$/;                 // the same, only the hips take part, too
const BOW = { bow_draw: 'nock', bow_hold: 'aim', bow_release: 'loose' };

// ── data ────────────────────────────────────────────────────────────────────────────────────────────────────────────

let library = null, loading = null;

/** Fetch and unpack the motion data. Resolves to null (with one warning) when it cannot be had. */
export function loadMotion(dir = 'pilot/assets') {
  return loading ??= Promise.all([loadAsset(`${dir}/motion.json`), loadAsset(`${dir}/motion.bin`)])
    .then(([table, bin]) => (library = unpack(table, bin)))
    .catch((err) => { loading = null; console.warn(`[pilot] no motion data, the game's own clips stay: ${err?.message ?? err}`); return null; });
}

const KEEP = [[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]];

function unpack(table, bin) {
  const view = new DataView(bin), clips = {}, k = 1 / (16383 * Math.SQRT2);
  for (const [name, c] of Object.entries(table.clips)) {
    const n = c.n, q = new Float32Array(n * NJ * 4), ch = new Float32Array(n * 9), con = new Float32Array(n * 2), mean = new Float32Array(NJ * 4);
    for (let f = 0, o = c.at; f < n; f++, o += table.frame) {
      for (let j = 0; j < NJ; j++) {
        const a = view.getInt16(o + j * 6, true), b = view.getInt16(o + j * 6 + 2, true), d = view.getInt16(o + j * 6 + 4, true), big = (a & 1) | ((b & 1) << 1), at = (f * NJ + j) * 4;
        const x = (a >> 1) * k, y = (b >> 1) * k, z = (d >> 1) * k, K = KEEP[big];
        q[at + K[0]] = x; q[at + K[1]] = y; q[at + K[2]] = z; q[at + big] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
        if (f) { let dot = 0; for (let i = 0; i < 4; i++) dot += q[at + i] * q[at + i - NJ * 4]; if (dot < 0) for (let i = 0; i < 4; i++) q[at + i] *= -1; }
        for (let i = 0; i < 4; i++) mean[j * 4 + i] += q[at + i];
      }
      for (let i = 0; i < 9; i++) ch[f * 9 + i] = view.getInt16(o + NJ * 6 + i * 2, true) / 8192;
      con[f * 2] = view.getUint8(o + NJ * 6 + 22) / 255; con[f * 2 + 1] = view.getUint8(o + NJ * 6 + 23) / 255;
    }
    for (let j = 0; j < NJ; j++) { const l = Math.hypot(mean[j * 4], mean[j * 4 + 1], mean[j * 4 + 2], mean[j * 4 + 3]) || 1; for (let i = 0; i < 4; i++) mean[j * 4 + i] /= l; }
    let down = 0; for (let i = 0; i < con.length; i++) down += con[i];
    clips[name] = { name, n, q, ch, con, mean, stance: down / con.length, dur: c.dur, speed: c.speed, side: c.side, loop: c.kind !== 'shot' };
  }
  return clips;
}

// ── small helpers ───────────────────────────────────────────────────────────────────────────────────────────────────

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _m = new THREE.Matrix4();
const ID = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);

/** How a hat is held at its brim: turns of the hands (model space), of the hat in the right hand, and half its width between the palms (m). */
export const HAT_GRIP = (() => {
  const hand = (s) => new THREE.Quaternion().setFromEuler(new THREE.Euler(-34 * DEG, 0, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s * 38 * DEG));
  const hat = new THREE.Quaternion().setFromEuler(new THREE.Euler(56 * DEG, 0, 0)), handR = hand(-1), side = 0.196;
  const back = handR.clone().invert().multiply(hat);                                                        // hat as seen from the right hand
  return { side, handR, back, handL: hat.clone().invert().multiply(hand(1)), pos: new THREE.Vector3(side, 0, 0).applyQuaternion(back) };
})();

const armPose = (name, side) => ARMS[name].map(([x, y, z]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * DEG, y * DEG * side, z * DEG * side, 'YXZ')));
/** Rotation as a vector (axis · angle, shortest way). */
function toVector(q, out) {
  const s = q.w < 0 ? -1 : 1, l = Math.hypot(q.x, q.y, q.z), a = 2 * Math.atan2(l, q.w * s), k = l > 1e-6 ? (a / l) * s : 2 * s;
  return out.set(q.x * k, q.y * k, q.z * k);
}
function fromVector(v, out) {
  const a = v.length(), k = a > 1e-6 ? Math.sin(a / 2) / a : 0.5;
  return out.set(v.x * k, v.y * k, v.z * k, Math.cos(a / 2));
}
const yawOf = (q) => { _v4.set(0, 0, 1).applyQuaternion(q); return Math.atan2(_v4.x, _v4.z); };
/** Turn after (local) / before (parent space) a rotation, small angles in radians. */
const turn = (q, x, y, z) => q.multiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ')));
const before = (q, x, y, z) => q.premultiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ')));
/** Smooth noise −1…1. */
const noise = (t, seed) => { const i = Math.floor(t), f = t - i, h = (n) => { const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }; return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f); };

/** An offset that dies away like a critically damped spring: hides the seam between two movements. */
class Fade {
  constructor() { this.x = new THREE.Vector3(); this.v = new THREE.Vector3(); this.on = false; }
  /** @returns {THREE.Vector3} offset after dt; `half` = seconds until half of it is gone */
  step(half, dt) {
    if (!this.on) return this.x;
    const w = 1.678 / half, e = Math.exp(-w * dt), { x, v } = this;
    _v4.copy(v).addScaledVector(x, w);
    v.addScaledVector(_v4, -w * dt).multiplyScalar(e);
    x.addScaledVector(_v4, dt).multiplyScalar(e);
    if (x.lengthSq() < 1e-8 && v.lengthSq() < 1e-6) { x.set(0, 0, 0); v.set(0, 0, 0); this.on = false; }
    return x;
  }
}

/** Something that hangs from a point of a joint: swings by the point's own movement. */
class Pendulum {
  constructor(length, drag = 1.6) { this.l = length; this.drag = drag; this.p = new THREE.Vector3(); this.u = new THREE.Vector3(); this.init = false; }
  step(pivot, dt) {
    const { p, u, l } = this;
    if (!this.init || p.distanceToSquared(pivot) > 9 * l * l + 1) { p.copy(pivot); p.y -= l; u.set(0, 0, 0); this.init = true; return p; }
    const n = clamp(Math.ceil(dt / 0.012), 1, 6), h = dt / n;
    for (let i = 0; i < n; i++) {
      u.y -= 9.81 * h; u.multiplyScalar(Math.exp(-this.drag * h));
      _v3.copy(p); p.addScaledVector(u, h);
      _v4.copy(p).sub(pivot).setLength(l).add(pivot); p.copy(_v4);
      u.copy(p).sub(_v3).divideScalar(h);
      const s = u.length(); if (s > 6) u.multiplyScalar(6 / s);
    }
    return p;
  }
}

// ── one body ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** @returns {Motion|null} */
export function createMotion(body) { return library && STYLE[body.tpl.id] ? new Motion(body) : null; }

class Motion {
  constructor(body) {
    const { tpl } = body, style = STYLE[tpl.id];
    this.body = body; this.style = style; this.anim = body.anim; this.clips = library;
    /** Lengths of this body: leg from hip joint to ankle, hips over ankles, ankle over ground. */
    this.leg = tpl.local[14].length() + tpl.local[15].length();
    this.high = tpl.rest[0].y - tpl.rest[15].y;
    this.wide = [tpl.rest[15].x, tpl.rest[18].x];
    this.size = Math.sqrt(this.leg / MAN);                     // small legs swing faster
    this.reach = tpl.local[7].length() + tpl.local[8].length();
    this.q = body.q; this.hip = body.hip;
    this.mix = { q: new Float32Array(NJ * 4), ch: new Float32Array(9), con: new Float32Array(2) };
    this.all = [...this.q, ...[0, 1].map(() => new THREE.Quaternion())];                 // the joints and, on their own, how the feet stand
    this.last = this.all.map(() => new THREE.Quaternion()); this.older = this.all.map(() => new THREE.Quaternion());
    this.fades = [...this.q, 0, 0].map(() => new Fade()); this.hipFade = new Fade(); this.hipLast = new THREE.Vector3(); this.hipOlder = new THREE.Vector3();
    this.fresh = 0; this.lastDt = 1 / 60;
    /** For RealBody: ankle in model space (y over a standing ankle), rotation in model space, share of weight on it. */
    this.feet = [0, 1].map((s) => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), con: 1, want: new THREE.Vector3(), turn: new THREE.Quaternion(), hint: 1,
      planted: false, x: 0, z: 0, yaw: 0, off: new THREE.Vector3(), swing: -1, time: 0.2, fx: 0, fy: 0, fz: 0, fyaw: 0, ball: tpl.toe * 0.72, side: s ? -1 : 1 }));
    this.ik = 1; this.lying = false;
    this.phase = Math.random(); this.t = Math.random() * 20; this.idleT = Math.random() * 5;
    this.pos = new THREE.Vector3(NaN, 0, 0); this.yaw = 0; this.vel = new THREE.Vector3(); this.acc = new THREE.Vector3(); this.spin = 0; this.speed = 0;
    this.walk = 0; this.guard = 0; this.back = false; this.way = 0; this.sideways = 0; this.stretch = 1; this.gait = false;
    this.key = ''; this.half = 0.09; this.spent = 0;
    this.effort = 0; this.breathT = 0; this.fear = 0; this.tired = 0;
    this.lean = { x: 0, z: 0 }; this.push = { x: 0, z: 0, vx: 0, vz: 0, was: 0 };
    this.look = { yaw: 0, pitch: 0, ty: 0, tp: 0, t: 0, who: null, vy: 0 }; this.eyes = null; this.focus = new THREE.Vector3();
    this.twitch = { t: 1, x: 0, y: 0, z: 0 }; this.stutter = 0;
    const own = (n, side) => (n ? armPose(n, side) : null);
    const arms = (def, side) => ({ rest: own(def.rest, side), guard: own(def.guard, side), run: own(def.run, side), tmp: own(def.rest, side) });
    this.aimPose = style.aims ? armPose(style.aims, -1) : null;
    this.right = style.right && arms(typeof style.right === 'string' ? { rest: 'sword', guard: 'guard', run: 'run' } : style.right, -1);
    this.left = typeof style.left === 'string' ? { rest: own(style.left, 1), high: own('lanternHigh', 1), light: true } : style.left ? arms(style.left, 1) : null;
    /** A deed under way (ACTS), who is spoken with, and how much the hands take part in the words. */
    this.deed = null; this.partner = null; this.partnerT = 0; this.speak = { on: 0, energy: 0.5, clip: 'talk1', u: Math.random(), w: 0 };
    this.sway = 0; this.moodPose = { back: 0, head: 0 };
    this.close = armPose('close', -1); this.taleL = armPose('lanternTale', 1);
    this.shows = armPose('show', -1); this.holding = 0; this.held = 0;                               // holding: 1 while a thing of the story is in the right hand
    if (style.archer) this.loose = [armPose('loose', 1), armPose('loose', -1)];                     // in the recording both hands were busy in front of the chest
    this.hang = style.hang ? [new Pendulum(this.reach, 2.6), new Pendulum(this.reach, 2.6)] : null;
    const pivot = body.bones.lanternPivot, light = body.bones.sock_lantern;
    this.lantern = pivot && light && body.rig.sockets.lantern?.parent ? { node: pivot, pendulum: new Pendulum(Math.max(0.12, tpl.id === 'halfling' ? 0.16 : 0.2), 2.4) } : null;
    this.mq = this.q.map(() => new THREE.Quaternion()); this.mp = this.q.map(() => new THREE.Vector3());
    this.dq = new THREE.Quaternion(); this.dp = new THREE.Vector3(); this.dShoulder = new THREE.Vector3();
  }

  /** Start anew without fading (first picture, teleport). */
  reset() { this.fresh = 0; this.speak.w = 0; this.pos.x = NaN; this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); this.spin = 0; for (const f of this.feet) { f.planted = false; f.swing = -1; f.off.set(0, 0, 0); f.cx = f.cz = f.cy = f.cyaw = undefined; } if (this.lantern) this.lantern.pendulum.init = false; }

  // ── what is going on ──

  /** Speed, turning and acceleration as they really are on the ground. */
  sense(dt) {
    const g = this.body.character.group, s = this.body.group.scale.y || 1, yaw = g.rotation.y;
    const way = Math.hypot(g.position.x - this.pos.x, g.position.z - this.pos.z);
    if (!(way < 1.5) || (way > 0.35 && way > 25 * dt)) { this.reset(); this.pos.copy(g.position); this.yaw = yaw; }          // new here, or set down somewhere else: nobody runs that fast
    if (dt > 0) {
      const k = 1 / dt / s, vx = (g.position.x - this.pos.x) * k, vz = (g.position.z - this.pos.z) * k, sin = Math.sin(yaw), cos = Math.cos(yaw);
      const side = vx * cos - vz * sin, ahead = vx * sin + vz * cos;                                  // + = left, + = forward
      const px = this.vel.x, pz = this.vel.z;
      this.vel.x = damp(this.vel.x, side, 26, dt); this.vel.z = damp(this.vel.z, ahead, 26, dt);
      this.acc.x = damp(this.acc.x, clamp((this.vel.x - px) / dt, -30, 30), 9, dt); this.acc.z = damp(this.acc.z, clamp((this.vel.z - pz) / dt, -30, 30), 9, dt);
      this.spin = damp(this.spin, clamp(near180(yaw - this.yaw) / dt, -9, 9), 12, dt);
      this.pos.copy(g.position); this.yaw = yaw;
    }
    this.speed = Math.hypot(this.vel.x, this.vel.z);
  }

  /** The nearest living foe within reach of a worry, and how near. */
  danger() {
    const me = this.body.character.group.position, mine = this.actor?.faction;
    let best = null, d = 11;
    for (const a of G.actors ?? []) {
      if (!a.alive || a === this.actor || !a.group || !mine || a.faction === mine) continue;
      const e = Math.hypot(a.group.position.x - me.x, a.group.position.z - me.z);
      if (e < d) { d = e; best = a; }
    }
    this.foe = best; this.foeD = d;
  }

  mood(dt, name) {
    if ((this.senseT = (this.senseT ?? 0) - dt) <= 0) { this.senseT = 0.25; this.actor = (G.actors ?? []).find((a) => a.visual === this.body.character) ?? null; this.danger(); }
    const tale = this.tale = G.state === 'cutscene' || G.state === 'dialogue' && !this.foe?.isBoss;             // while they talk nobody stands ready to strike at a foe two gardens away
    const fight = !tale && this.foe && this.foeD < 9 || /^(attack|heavy|block|cast|dodge)/.test(name) ? 1 : 0;
    this.guard = damp(this.guard, fight, fight ? 5 : tale ? 9 : 1.1, dt);
    this.fear = damp(this.fear, !tale && this.style.fear && this.foe ? smooth(11, 4, this.foeD) : 0, 2, dt);
    const work = /^(attack|heavy|dodge|cast)/.test(name) ? 0.42 : smooth(2.2, 6.5, this.speed / this.leg) * 0.1;
    this.effort = clamp(this.effort + (work - 0.075) * dt * (work > 0.075 ? 1 : 1.3), 0, 1);
    this.breathT += dt * (1.45 + 3.1 * this.effort + 1.2 * this.fear);
  }

  // ── reading clips ──

  begin() { const { q, ch, con } = this.mix; q.fill(0); ch.fill(0); con.fill(0); }
  /** Add a clip at position u (0…1) with weight w; `top` = position for everything above the hips. */
  add(clip, u, w, top = u) {
    if (w <= 0.0005) return;
    const { q, ch, con } = this.mix;
    const put = (at, from, to) => {
      const n = clip.n, x = clip.loop ? frac(at) * n : clamp(at, 0, 1) * (n - 1), a = Math.min(Math.floor(x), n - 1), b = clip.loop ? (a + 1) % n : Math.min(a + 1, n - 1), f = x - a, A = clip.q, B = a * NJ * 4, C = b * NJ * 4;
      for (let j = from; j < to; j++) {
        const o = j * 4, p = B + o, r = C + o;
        const s = A[p] * A[r] + A[p + 1] * A[r + 1] + A[p + 2] * A[r + 2] + A[p + 3] * A[r + 3] < 0 ? -f : f, e = 1 - f;
        const x0 = A[p] * e + A[r] * s, x1 = A[p + 1] * e + A[r + 1] * s, x2 = A[p + 2] * e + A[r + 2] * s, x3 = A[p + 3] * e + A[r + 3] * s;
        const g = (q[o] * x0 + q[o + 1] * x1 + q[o + 2] * x2 + q[o + 3] * x3 < 0 ? -w : w);
        q[o] += x0 * g; q[o + 1] += x1 * g; q[o + 2] += x2 * g; q[o + 3] += x3 * g;
      }
      return [a, b, f];
    };
    let at = put(u, 0, 1);
    put(top, 1, 13); at = put(u, 13, NJ);
    const [a, b, f] = at;
    for (let i = 0; i < 9; i++) ch[i] += (clip.ch[a * 9 + i] * (1 - f) + clip.ch[b * 9 + i] * f) * w;
    for (let i = 0; i < 2; i++) con[i] += (clip.con[a * 2 + i] * (1 - f) + clip.con[b * 2 + i] * f) * w;
  }
  /** The mixture becomes the pose: rotations, hips, wanted ankles. */
  take() {
    const { q, ch, con } = this.mix, L = this.leg;
    for (let j = 0; j < NJ; j++) this.q[j].set(q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]).normalize();
    this.hip.set(ch[0] * L, this.body.tpl.rest[0].y + ch[1] * L, ch[2] * L);
    for (let s = 0; s < 2; s++) { const f = this.feet[s], o = 3 + s * 3; f.want.set(this.wide[s] + ch[o] * L, ch[o + 1] * L, ch[o + 2] * L); f.hint = con[s]; }
  }

  // ── standing and going ──

  stand(dt, name) {
    const { clips, style } = this, low = /^crouch/.test(name) ? 1 : 0;
    this.low = damp(this.low ?? 0, low, 6, dt);
    this.idleT += dt * (1 + 0.25 * this.effort);
    // The size of the walk decides between standing and going; below a slow pace the feet simply step after the body.
    const v = this.speed / this.leg, goes = v > (this.gait ? 0.42 : 0.7);
    if (goes && !this.gait) { const [l, r] = this.feet; this.phase = l.p.z < r.p.z ? 0.53 : 0.03; }
    this.gait = goes;
    this.walk = damp(this.walk, goes ? smooth(0.3, 1.1, v) : 0, goes ? 11 : 9, dt);
    this.begin();
    const rest = 1 - this.walk;
    const bow = style.archer && BOW[name];
    if (rest > 0.001 && bow) this.add(clips[bow], bow === 'aim' ? this.idleT / clips.aim.dur * 0.5 : this.anim.time01, rest);
    else if (rest > 0.001) {
      const g = this.guard * (style.guard ? 1 : 0), idle = clips[style.idle], ready = clips[style.guard], down = clips[style.crouch], c = this.low * 0.8;
      this.wait(dt, idle, rest * (1 - g) * (1 - c));
      this.add(ready, this.idleT / ready.dur, rest * g * (1 - c));
      this.add(down, this.idleT / down.dur * 0.5, rest * c);
    }
    if (this.walk > 0.001) this.go(dt, this.walk);
    this.take();
    this.strafe();
  }

  /** Standing: never the same few seconds again and again. One way of standing goes over into another after a while, each at its own pace. */
  wait(dt, first, share) {
    let all = this.style.idles;
    if (this.tale && all?.includes('wary')) { all = this.calm ??= all.map((n) => (n === 'wary' ? 'idle' : n)); if (first === this.clips.wary) first = this.clips.idle; }        // nobody cowers through a talk
    const w = this.waiting ??= { a: first, b: null, ua: Math.random(), ub: 0, k: 0, pa: 1, pb: 1, t: 4 + Math.random() * 5 };
    w.ua += dt / w.a.dur * w.pa * (1 + 0.25 * this.effort);
    if (!all || all.length < 2) { this.add(w.a, w.ua, share); return; }
    if (all === this.calm && !w.b && w.a === this.clips.wary) w.t = 0;
    if (!w.b && (w.t -= dt) <= 0) {
      const name = all[Math.floor(Math.random() * all.length)], b = this.clips[name];
      w.t = 4 + Math.random() * 7;
      if (b && b !== w.a) { w.b = b; w.ub = Math.random(); w.pb = 0.82 + Math.random() * 0.3; w.k = 0; } else w.pa = 0.82 + Math.random() * 0.3;
    }
    if (w.b) {
      w.ub += dt / w.b.dur * w.pb; w.k = Math.min(1, w.k + dt / 1.7);
      const k = w.k * w.k * (3 - 2 * w.k);
      this.add(w.a, w.ua, share * (1 - k)); this.add(w.b, w.ub, share * k);
      if (w.k >= 1) { w.a = w.b; w.ua = w.ub; w.pa = w.pb; w.b = null; }
    } else this.add(w.a, w.ua, share);
  }

  go(dt, share) {
    const { clips, style, vel } = this, v = this.speed;
    // Which way against the front of the body: ahead, back (with some hysteresis), and how far the legs turn towards it.
    let angle = Math.atan2(vel.x, vel.z);
    const back = style.back && Math.abs(angle) > (this.back ? 95 : 112) * DEG;
    if (back !== this.back) { this.back = back; this.seam(0.1); }
    if (back) angle = near180(angle + Math.PI);
    if (this.walk < 0.1) this.way = angle;
    this.way = damp(this.way, angle, 12, dt);
    const slow = v / this.leg * this.size;                                         // what the pace feels like to legs of this length
    const across = style.side && !back ? smooth(48, 80, Math.abs(this.way) / DEG) * (1 - smooth(2.6, 4, slow)) : 0;
    this.sideways = damp(this.sideways, across, 8, dt);
    const list = this.gaits ??= style.gaits.map((n) => clips[n]);
    let stride = 0, rate = 0, pace = 0, reach = 0;
    const use = this.use ??= [];
    use.length = 0;
    const note = (clip, w, speed) => { use.push(clip, w); stride += w * speed * clip.dur; rate += w / clip.dur; pace += w * speed; reach += w * speed * clip.dur * clip.stance; };
    const side = this.sideways;
    if (side > 0.001) { const c = clips[style.side[this.way > 0 ? 0 : 1]]; note(c, side, Math.hypot(c.speed, c.side)); }
    if (back) { const c = clips[style.back]; note(c, 1 - side, Math.abs(c.speed)); } else {
      const creep = this.low > 0.3 || this.fear > 0.6 && slow < 2 ? clips[style.sneak] : null;
      let i = 0;
      while (i < list.length - 2 && slow > list[i + 1].speed) i++;
      const a = list[i], b = list[i + 1], w = b ? smooth(a.speed + (b.speed - a.speed) * 0.4, a.speed + (b.speed - a.speed) * 0.88, slow) : 0;
      const c = creep ? 0.75 : 0;
      note(a, (1 - side) * (1 - w) * (1 - c), a.speed);
      if (b) note(b, (1 - side) * w * (1 - c), b.speed);
      if (creep) note(creep, (1 - side) * c, creep.speed);
    }
    // Pace beyond (or below) the recording: half of it is quicker steps, half longer ones.
    const own = rate / this.size, far = Math.max(0.15, slow / pace);
    let beat = own * Math.pow(far, 0.52) / (style.short ?? 1), long = v / this.leg / (stride * beat);
    const most = Math.min(1.5, Math.max(0.6, (style.reach ?? 1.12) / reach));                          // no leg reaches farther than this while its foot stands
    if (long > most) { beat *= long / most; long = most; }
    if (long < 0.55) { beat *= long / 0.55; long = 0.55; }
    this.stretch = damp(this.stretch, long, 14, dt);
    const was = this.phase;
    this.phase = frac(this.phase + beat * dt);
    let top = this.phase;
    if (style.jerk) {                                                              // the body stops and snaps after the legs
      const target = Math.floor(this.phase * 5 + noise(this.t * 2.3, 3) * 0.8) / 5 + 0.1, d = near180((target - this.stutter) * TAU) / TAU;
      this.stutter = frac(this.stutter + d * (1 - Math.exp(-(Math.abs(d) > 0.12 ? 26 : 7) * dt)));
      top = this.stutter;
    }
    this.beat = beat; this.stepped = Math.floor(was * 2) !== Math.floor(this.phase * 2);
    for (let i = 0; i < use.length; i += 2) this.add(use[i], this.phase, use[i + 1] * share, top);
  }

  /** Legs that go another way than the chest faces: the pelvis turns half the way, the spine turns back. */
  strafe() {
    const w = this.walk, clip = this.clips[this.style.side?.[this.way > 0 ? 0 : 1]], a = (this.way - (clip ? Math.atan2(clip.side, clip.speed) * this.sideways : 0)) * w, { q } = this, k = 1 + (this.stretch - 1) * w;
    if (Math.abs(a) > 0.01) {
      before(q[HIPS], 0, a * 0.55, 0); turn(q[SPINE], 0, -a * 0.25, 0); turn(q[CHEST], 0, -a * 0.25, 0);
    }
    const sin = Math.sin(a), cos = Math.cos(a);
    for (const f of this.feet) {
      const x = f.want.x - this.wide[f.side > 0 ? 0 : 1], z = f.want.z * k, base = this.wide[f.side > 0 ? 0 : 1];
      f.want.set(base * (1 - 0.35 * Math.abs(sin)) + x * cos * (this.sideways > 0.5 ? k : 1) + z * sin, f.want.y, z * cos - x * sin);
    }
  }

  // ── blows, falls, rolls ──

  shot(dt, def) {
    const { anim } = this, clip = this.clips[this.fromBack && def.back || def.clip];
    const u = def.loop ? this.t / clip.dur : anim.time01;
    this.begin(); this.add(clip, u, 1); this.take();
    if (def.bend) {                                                                                 // the back goes down as far as the driver's does at the moment of the hit
      const m = anim._clip?.marks ?? {}, a = m.start ?? 0.4, b = m.end ?? 0.6, w = def.bend * smooth(a - 0.16, a + 0.02, u) * (1 - smooth(b + 0.1, 1, u));
      for (const j of [HIPS, SPINE, CHEST]) this.q[j].slerp(this.body.driver[j].quaternion, w);
    }
    this.walk = damp(this.walk, 0, 14, dt); this.gait = false;
  }

  /**
   * Begin a deed of ACTS, or end it with null. @param {object} [o] dur, loop, turn (radians), arms: 'R'|'L', swap (the left hand does it), onEnd, onStop (cut short), mid: [share, fn], tick(deed) every frame
   * @returns {boolean} whether the data for it are there
   */
  act(name, o = {}) {
    if (!name) { this.drop(); return true; }
    const def = ACTS[name];
    if (!def || !def.pose && !def.steps && !this.clips[def.clip]) return false;
    this.drop();
    this.deed = { name, def, t: 0, i: 0, n: (this.deeds = (this.deeds ?? 0) + 1), ...o };
    return true;
  }

  /** A deed ends before its time. */
  drop() { const d = this.deed; this.deed = null; if (d) (d.onStop ?? d.onEnd)?.(); }

  /** The deed that decides this moment, or null; time goes on here. */
  doing(dt, name) {
    const d = this.deed;
    if (!d) return null;
    if (BUSY.test(name) && !d.def.air || !d.def.loop && !d.def.upper && this.speed > 1.4 && d.t > (d.near ? 0.6 : 0.15) || d.def.loop && !d.def.air && this.speed > 0.9) { this.drop(); return null; }
    const [step, turned] = d.def.steps ? d.def.steps[d.i % d.def.steps.length] : [d.name, d.turn ?? 0], def = ACTS[step];
    d.t += dt; d.step = step; d.now = def; d.turned = turned;
    const dur = d.def.steps ? def.dur : d.dur ?? def.dur ?? 1, loop = d.loop ?? def.loop;
    d.u = loop && def.clip ? this.t / this.clips[def.clip].dur : Math.min(1, d.t / dur);
    d.tick?.(d);
    if (d.mid && !d.midDone && d.u >= d.mid[0]) { d.midDone = true; d.mid[1](); }
    if (!loop && d.t >= dur) {
      if (d.def.steps) { d.i++; d.t = 0; } else {
        const next = d.def.then && d.follow !== false ? d.def.then : null, end = d.onEnd;
        this.deed = null;
        if (next) this.act(next, { arms: d.arms, turn: d.turn, onEnd: end, dur: undefined }); else end?.();
        return this.deed ? this.doing(0, name) : null;
      }
    }
    return d;
  }

  /** A deed of the whole body. */
  perform(dt, d) {
    const def = d.now, { q } = this;
    if (def.pose) {
      this.begin(); this.add(this.clips[this.style.idle], this.idleT / this.clips[this.style.idle].dur, 1); this.take();
      const sway = Math.sin(this.t * 1.7) * 3, kick = Math.sin(this.t * 2.9) * 5;
      for (const [n, [x, y, z]] of Object.entries(def.pose)) q[JOINT[n]].setFromEuler(_e.set((x + (n === 'shinL' ? kick : n === 'shinR' ? -kick : n === 'thighL' ? sway : 0)) * DEG, y * DEG, z * DEG, 'YXZ'));
      for (const f of this.feet) f.hint = 0;
    } else { this.begin(); this.add(this.clips[def.clip], d.u, 1); this.take(); }
    if (d.turned) {
      before(q[HIPS], 0, d.turned, 0);
      const sin = Math.sin(d.turned), cos = Math.cos(d.turned), turnXZ = (v) => { const x = v.x; v.x = x * cos + v.z * sin; v.z = v.z * cos - x * sin; };
      turnXZ(this.hip); for (const f of this.feet) turnXZ(f.want);
    }
    this.walk = damp(this.walk, 0, 14, dt); this.gait = false;
  }

  /** Lay the upper half of a clip over the pose. `world`: the chest points where the recorded one did, whatever the hips do. */
  overlay(clip, u, w, { left = 1, right = 1, back = 1, world = 0, swap = false } = {}) {
    if (w <= 0.001) return;
    const { q } = this, n = clip.n, x = clip.loop ? frac(u) * n : clamp(u, 0, 1) * (n - 1), a = Math.min(Math.floor(x), n - 1), b = clip.loop ? (a + 1) % n : Math.min(a + 1, n - 1), f = x - a, Q = clip.q;
    const read = (j, out) => { _q3.fromArray(Q, (b * NJ + j) * 4); return out.fromArray(Q, (a * NJ + j) * 4).slerp(_q3, f); };
    if (world) {
      const hips = read(HIPS, this.o1 ??= new THREE.Quaternion()), spine = hips.multiply(read(SPINE, _q2)), chest = (this.o2 ??= new THREE.Quaternion()).copy(spine).multiply(read(CHEST, _q2));
      const h = this.o3 ??= new THREE.Quaternion(); h.copy(q[HIPS]).invert(); q[SPINE].slerp(h.multiply(spine), w * world);
      h.copy(q[HIPS]).multiply(q[SPINE]).invert(); q[CHEST].slerp(h.multiply(chest), w * world);
    } else for (const j of [SPINE, CHEST]) q[j].slerp(read(j, _q2), w * back);
    if (back) for (const j of [NECK, HEAD]) q[j].slerp(read(j, _q2), w * back * 0.6);
    if (swap) {                                                                                      // the right hand's work done by the left one
      for (let i = 0; i < 4; i++) { const v = read(SHR + i, _q2); v.y *= -1; v.z *= -1; q[SHL + i].slerp(v, w); }
      return;
    }
    if (left > 0.001) for (let j = SHL; j <= HANDL; j++) q[j].slerp(read(j, _q2), w * left);
    if (right > 0.001) for (let j = SHR; j <= HANDR; j++) q[j].slerp(read(j, _q2), w * right);
  }

  /** Hands that speak along: only those that hold nothing. */
  gesture(dt, name) {
    const s = this.speak, clip = this.clips[s.clip];
    s.w = damp(s.w, s.on * (1 - 0.7 * this.walk) * (this.deed ? 0 : 1), s.on > s.w ? 3.2 : 2.4, dt);
    if (s.w < 0.004 || !clip) return;
    s.u = frac(s.u + dt / clip.dur * (0.75 + 0.35 * s.energy));
    const { anim } = this, L = (1 - clamp(anim._holdW[0], 0, 1)) * (s.left ?? 1), R = (1 - clamp(anim._holdW[1], 0, 1)) * (s.right ?? 1) * (1 - this.held), w = s.w * (0.62 + 0.38 * s.energy);
    this.overlay(clip, s.u, w, { left: L, right: R, back: 0.3 });
    const beat = this.body.voice?.pulse ?? 0;
    if (L > 0.02) this.near(ARML, 1, w * L, 0.5 + 0.5 * s.energy, beat);
    if (R > 0.02) this.near(ARMR, -1, w * R, 0.5 + 0.5 * s.energy, beat);
  }

  /** Hands of a talk stay in front of the body: elbows close, forearms free, palms open instead of turned to the ground; stressed words get a small stroke. */
  near(arm, side, w, wide, beat) {
    const { q } = this, d = _v.set(0, -1, 0).applyQuaternion(q[arm]), down = Math.max(0.05, -d.y);
    const soft = (v, most) => most * Math.tanh(v / most);
    let out = Math.atan2(d.x * side, down), fore = Math.atan2(d.z, down);
    out = out > 0 ? 0.10 + soft(out, 0.36 * wide) : out * 0.4 + 0.10; fore = fore > 0 ? soft(fore, 0.55 * wide + 0.1) : soft(fore, 0.22);
    _v2.set(Math.tan(out) * side, -1, Math.tan(fore)).normalize();
    q[arm].premultiply(_q2.identity().slerp(_q3.setFromUnitVectors(d, _v2), w));
    const f = q[arm + 1], twist = 2 * Math.atan2(f.y, f.w), want = side * (-0.55 - 0.5 * beat) ;
    f.multiply(_q.setFromAxisAngle(UP, near180(want - twist) * 0.85 * w));
    before(f, -(0.10 + 0.16 * beat) * w, 0, 0);
    q[arm + 2].slerp(_q2.setFromEuler(_e.set(-0.12 - 0.2 * beat, 0, side * 0.06, 'YXZ')), 0.7 * w);
  }

  /** The upper half of the driver over living legs: casting, reaching for something, taking a hit. */
  over(k = 1) {
    const { q, body, hip } = this, { driver } = body, w = this.walk, h = this.o1 ??= new THREE.Quaternion(), m = this.o2 ??= new THREE.Quaternion();
    m.copy(driver[0].quaternion).multiply(driver[SPINE].quaternion);                                 // the back leans as the driver's does, whatever the hips do
    h.copy(q[HIPS]).invert().multiply(m); q[SPINE].slerp(h, k);
    for (let i = CHEST; i <= HANDR; i++) q[i].slerp(driver[i].quaternion, k);
    _v.copy(driver[0].position).sub(body.dRest).multiplyScalar(body.hipScale).add(body.tpl.rest[0]);
    hip.y += (Math.min(hip.y, _v.y) - hip.y) * 0.8 * k; hip.z += (_v.z - body.tpl.rest[0].z) * 0.5 * k * (1 - w);
    if (w < 0.5) for (let s = 0; s < 2; s++) { body.driverFoot(s, _v); this.feet[s].want.lerp(_v, 0.45 * k * (1 - 2 * w)); if (_v.y < 0.02) this.feet[s].hint = 1; }
  }

  /** The game figure's own pose, as before: for everything nobody ever recorded. */
  driver(dt) {
    const { body, q } = this;
    for (let i = 0; i < NJ; i++) q[i].copy(body.driver[i].quaternion);
    this.hip.copy(body.driver[0].position).sub(body.dRest).multiplyScalar(body.hipScale).add(body.tpl.rest[0]);
    for (let s = 0; s < 2; s++) { body.driverFoot(s, this.feet[s].want); this.feet[s].hint = this.feet[s].want.y < 0.02 ? 1 : 0; }
    this.walk = damp(this.walk, 0, 14, dt); this.gait = false;
  }

  /** Driver's joint in its own model space (position and rotation of the right hand, position of the shoulder). */
  driverHand(way = WAY_R) {
    const { driver, dLocal } = this.body;
    this.dp.copy(driver[0].position); this.dq.copy(driver[0].quaternion);
    for (const j of way) {
      this.dp.add(_v.copy(dLocal[j]).applyQuaternion(this.dq)); if (j === way[3]) this.dShoulder.copy(this.dp);
      this.dq.multiply(driver[j].quaternion);
    }
  }

  /** Hand and blade go through the driver's path while the blade is dangerous. */
  aim(def) {
    const { anim, body } = this, marks = anim._clip?.marks ?? {}, t = anim.time01;
    const hit = marks.hit ?? 0.5, a = marks.start ?? hit - 0.08, b = marks.end ?? hit + 0.08;
    const w = Math.max(smooth(a - 0.16, a - 0.01, t) * (1 - smooth(b + 0.02, b + 0.2, t)), (def.pull ?? 0) * smooth(0, 0.16, t) * (1 - (this.style.stoop ? smooth(b, b + 0.2, t) : smooth(0.7, 1, t))));
    this.driverHand();
    // the blade hangs back while it is drawn and after the blow, but at the moment of the hit it is where the game counts it
    if (def.lag) this.later(def.lag * (1.1 - smooth(hit - 0.2, hit - 0.05, t) * (1 - smooth(b, b + 0.12, t))));
    const { tpl } = body, k = tpl.rest[ARMR].y / (body.dRest.y + body.dLocal[1].y + body.dLocal[2].y + body.dLocal[9].y + body.dLocal[10].y);
    this.reachFor(ARMR, _v2.copy(this.dp).multiplyScalar(k), w, this.dq);
  }

  /** A wide hat before the belly, its crown to the front: the right hand has one side of the brim (it stays in this hand, see HAT_GRIP), the left hand finds the other. */
  brim() {
    const d = this.deed, k = this.held, busy = d?.now?.upper ? smooth(0, 0.16, d.u) * (1 - smooth(0.86, 1, d.u)) : d ? 1 : 0, { bones, tpl } = this.body;
    if (k < 0.01 || !bones.sock_handR) return;
    this.pose(HANDR); this.pose(HANDL);
    const arm = tpl.local[FORER].length() + tpl.local[HANDR].length(), palm = _v4.copy(bones.sock_handR.position);
    const R = new THREE.Quaternion().copy(HAT_GRIP.handR), at = new THREE.Vector3(-HAT_GRIP.side, 0, 0).add(this.mp[CHEST]);
    at.y -= arm * 0.42; at.z += arm * 0.36 + 0.10;
    this.reachFor(ARMR, at.sub(palm.applyQuaternion(R)).clone(), k * (1 - busy), R);
    this.pose(HANDR);
    const turned = this.mq[HANDR].clone().multiply(HAT_GRIP.back), other = _v4.copy(bones.sock_handR.position).applyQuaternion(this.mq[HANDR]).add(this.mp[HANDR]).add(new THREE.Vector3(1.86 * HAT_GRIP.side, 0, 0).applyQuaternion(turned)).clone();
    const L = turned.multiply(HAT_GRIP.handL), palmL = (bones.sock_handL ?? bones.sock_handR).position.clone().applyQuaternion(L);
    this.reachFor(ARML, other.sub(palmL), k * (1 - busy) * (this.left?.light ? 1 - clamp(this.anim._holdW[0], 0, 1) : 1), L);
  }

  /** Left hand on the shaft in a blow with both hands. */
  /** Both hands stay on a thing that moves: deed.grip(out, t) gives the place in the world. */
  grip(d) {
    let w = smooth(0, 0.09, d.u) * (1 - smooth(0.66, 0.84, d.u));
    if (w < 0.01 || !d.grip(_v2, d.t)) return;
    const at = this.body.group.worldToLocal(_v2.clone());
    w *= 1 - smooth(0.85, 1.35, Math.hypot(at.x, at.z));                                             // he waits for it with his hands up
    if (w < 0.01) return;
    this.pose(HANDR); this.pose(HANDL);
    const palm = 0.07 * this.leg;                                                                   // the wrist stays that far behind what the hand holds
    this.reachFor(ARMR, _v4.set(at.x - 0.03, at.y + 0.05, at.z - palm).clone(), w); this.reachFor(ARML, _v4.set(at.x + 0.03, at.y - 0.06, at.z - palm).clone(), w);
  }

  bothHands(dt, on) {
    this.both = damp(this.both ?? 0, on, on ? 12 : 8, dt);
    const w = this.body.weapons[0];
    if (this.both < 0.01 || !w) return;
    this.pose(HANDR); this.pose(HANDL);
    const way = this.shaft ??= shaftOf(this.body);
    _v2.copy(way).multiplyScalar((this.style.grip ?? -0.27) * this.body.character.height).applyQuaternion(_q3.copy(this.mq[HANDR]).multiply(w.from.quaternion)).add(_v3.copy(w.to.position).applyQuaternion(this.mq[HANDR]).add(this.mp[HANDR]));
    this.reachFor(ARML, _v2.clone(), this.both * 0.95);
  }

  /**
   * The bow points where the driver points it, held by an arm that is stretched as far as the driver's; the fingers of the right hand lie on the
   * string from the moment they have taken it until the game lets the arrow go. Needs the drawn string of this frame (RealBody.bend).
   */
  string(dt, name) {
    const { body, anim } = this, on = BOW[name] ? 1 : 0, bow = body.bow;
    if (!bow) return;
    this.bowW = damp(this.bowW ?? 0, on, on ? 11 : 6, dt);
    if (this.bowW > 0.01) {
      this.driverHand(WAY_L);
      const { tpl } = body, k = tpl.rest[ARML].y / (body.dRest.y + body.dLocal[1].y + body.dLocal[2].y + body.dLocal[5].y + body.dLocal[6].y);
      this.reachFor(ARML, _v2.copy(this.dp).multiplyScalar(k).clone(), this.bowW, this.dq.clone());
    }
    const t = anim.time01, hold = name === 'bow_draw' ? smooth(0.05, 0.3, t) : name === 'bow_hold' ? 1 : 0;
    this.nockW = name === 'bow_release' ? damp(this.nockW ?? 0, 0, 30, dt) : damp(this.nockW ?? 0, hold, 26, dt);
    if (this.nockW < 0.01) return;
    this.pose(HANDL); this.pose(HANDR);
    this.driverHand(WAY_R);                                                                            // how the hand lies on the string
    const at = body.nockPoint(this.mq[HANDL], this.mp[HANDL], _v2), rot = this.dq.clone();
    at.sub(_v3.copy(body.fingers).applyQuaternion(rot));
    this.reachFor(ARMR, at.clone(), this.nockW, rot);
  }

  /** The game deals its damage when its own blade is long past; here the hand follows the same path a moment later, so steel and hurt meet. */
  later(lag) {
    const path = this.path ??= [];
    if (this.pathKey !== this.key) { this.pathKey = this.key; path.length = 0; }
    const now = this.t, spare = path.length > 11 ? path.shift() : { p: new THREE.Vector3(), q: new THREE.Quaternion(), t: 0 };
    spare.p.copy(this.dp); spare.q.copy(this.dq); spare.t = now; path.push(spare);
    let i = path.length - 1;
    while (i > 0 && path[i].t > now - lag) i--;
    const a = path[i], b = path[Math.min(i + 1, path.length - 1)], f = b.t > a.t ? clamp((now - lag - a.t) / (b.t - a.t), 0, 1) : 0;
    this.dp.lerpVectors(a.p, b.p, f); this.dq.slerpQuaternions(a.q, b.q, f);
  }

  /** Two-bone arm: hand (joint) to a point in model space. */
  reachFor(arm, point, w, rot = null) {
    const { q, mq, mp, body } = this, { tpl } = body, fore = arm + 1, hand = arm + 2;
    this.pose(hand);
    const l1 = tpl.local[fore].length(), l2 = tpl.local[hand].length();
    const S = _v.copy(mp[arm]), T = _v3.copy(mp[hand]).lerp(point, w).sub(S);
    const d = clamp(T.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.995);
    // keep the plane of the elbow, open or close it, then swing the whole arm
    const E = new THREE.Vector3().copy(mp[fore]).sub(S), HH = new THREE.Vector3().copy(mp[hand]).sub(S);
    const pole = E.clone().addScaledVector(HH, -E.dot(HH) / Math.max(1e-5, HH.lengthSq()));
    if (pole.lengthSq() < 1e-5) pole.set(arm === ARMR ? -0.4 : 0.4, -0.6, -0.6);
    const dir = T.clone().normalize();
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sin = Math.sqrt(1 - cos * cos);
    const newE = dir.clone().multiplyScalar(cos * l1).addScaledVector(pole, sin * l1), newH = dir.clone().multiplyScalar(d).sub(newE);
    _q2.setFromUnitVectors(E.normalize(), newE.clone().normalize());
    mq[arm].premultiply(_q2);
    _q3.copy(mq[arm]).multiply(q[fore]);
    const F = new THREE.Vector3().copy(tpl.local[hand]).applyQuaternion(_q3).normalize();
    _q2.setFromUnitVectors(F, newH.normalize());
    _q3.premultiply(_q2);
    const wrist = mq[hand].clone();
    if (rot) wrist.slerp(rot, w);
    q[arm].copy(_q.copy(mq[PARENT[arm]]).invert()).multiply(mq[arm]);
    q[fore].copy(_q.copy(mq[arm]).invert()).multiply(_q3);
    if (rot) q[hand].copy(_q.copy(_q3).invert()).multiply(wrist);
  }

  /** Model space of the joints on the way to `end`. */
  pose(end) {
    const { q, mq, mp, body } = this, list = PATH[end];
    for (const j of list) {
      const p = PARENT[j];
      if (p < 0) { mq[j].copy(q[j]); mp[j].copy(this.hip); } else { mq[j].multiplyQuaternions(mq[p], q[j]); mp[j].copy(body.tpl.local[j]).applyQuaternion(mq[p]).add(mp[p]); }
    }
  }

  // ── layers ──

  /** The arm that carries something: held pose, plus a share of what the arm did in the recording. */
  carry(first, pose, w, share, from) {
    if (w <= 0.001) return;
    for (let i = 0; i < 4; i++) {
      const q = this.q[first + i], o = (first + i) * 4, m = from?.mean;
      _q2.copy(pose[i]);
      if (m && share > 0) { _q3.set(-m[o], -m[o + 1], -m[o + 2], m[o + 3]).multiply(q); _q2.multiply(_q.copy(ID).slerp(_q3, share)); }
      q.slerp(_q2, w);
    }
  }

  /** Some of the people recorded went very bent; the back of these bodies straightens beyond a measure. */
  straighten() {
    const [rest, guard, going] = this.style.bow, { q } = this, most = (rest + (guard - rest) * this.guard + (going - rest) * this.walk + (this.low ?? 0) * 22 * (this.style.jerk ? 0 : 1)) * DEG;
    this.pose(NECK);
    _v.copy(UP).applyQuaternion(this.mq[CHEST]);
    const over = Math.atan2(_v.z, _v.y) - most;
    if (over <= 0) return;
    const e = over * 0.9;
    this.bend(SPINE, -e * 0.7); this.bend(CHEST, -e * 0.3);
    turn(q[NECK], clamp(e, 0, 0.7) * 0.4, 0, 0);
  }

  /** Bend a joint of the back forward, seen from the figure (needs `pose` up to its parent). */
  bend(j, angle) { const m = this.mq[PARENT[j]]; this.q[j].premultiply(_q.copy(m).invert().multiply(_q2.setFromAxisAngle(_v4.set(1, 0, 0), angle)).multiply(m)); }
  /** A back that is never straight, not even in a blow. */
  crouch(least = this.style.stoop + 24 * this.spent) {
    this.pose(NECK);
    _v.copy(UP).applyQuaternion(this.mq[CHEST]);
    const less = least * DEG - Math.atan2(_v.z, _v.y);
    if (less > 0) { this.bend(SPINE, less * 0.6); this.bend(CHEST, less * 0.4); turn(this.q[HEAD], -less * 0.5, 0, 0); }
  }

  layers(dt, name, mode) {
    const { style, anim, q } = this, loco = mode === 'loco', upper = UPPER.test(name);
    if (loco) { this.straighten(); if (style.hunch) this.crouch(style.hunch * (1 - 0.6 * (this.speak.w ?? 0))); } else if (style.stoop && mode !== 'free' && mode !== 'act') this.crouch();
    const main = this.walk > 0.5 ? this.use?.[0] : this.clips[this.guard > 0.5 ? style.guard : style.idle];
    if (loco && !upper) {
      if (this.loose) for (const s of [0, 1]) this.carry(s ? SHR : SHL, this.loose[s], (1 - clamp(anim._holdW[0], 0, 1)) * (1 - this.walk * 0.7) * 0.9, 0.3, main);
      const fast = smooth(3.2, 5.2, this.speed / this.leg * this.size) * this.walk;
      if (this.right) {
        const aimW = this.aimW ?? 0, held = Math.max(anim._holdW[1], aimW), { tmp } = this.right;
        for (let i = 0; i < 4; i++) tmp[i].copy(this.right.rest[i]).slerp(this.right.guard[i], this.guard).slerp(this.right.run[i], fast);
        if (aimW > 0.001) for (let i = 0; i < 4; i++) tmp[i].slerp(this.aimPose[i], aimW);
        this.carry(SHR, tmp, held * 0.94, 0.3 + 0.38 * fast, main);
      }
      if (this.left && !this.left.light) {
        const held = anim._holdW[0], { tmp } = this.left;
        for (let i = 0; i < 4; i++) tmp[i].copy(this.left.rest[i]).slerp(this.left.guard[i], this.guard).slerp(this.left.run[i], fast);
        this.carry(SHL, tmp, held * 0.94, 0.3 + 0.3 * fast, main);
      } else if (this.left) {
        const held = anim._holdW[0], tmp = this.tmp ??= this.left.rest.map(() => new THREE.Quaternion());
        const high = Math.max(this.fear * 0.55, this.peer ?? 0) * (1 - fast);
        this.hangs = damp(this.hangs ?? 0, this.tale ? 1 : 0, 4, dt);
        for (let i = 0; i < 4; i++) tmp[i].copy(this.left.rest[i]).slerp(this.taleL[i], this.hangs).slerp(this.left.high[i], high);
        this.carry(SHL, tmp, held * 0.96, 0.16, main);
        this.carry(SHR, this.close, 0.6 * this.fear * (1 - this.walk * 0.6), 0.3, main);
      }
    }
    if (mode === 'shot' && this.left && !this.left.light) this.carry(SHL, this.left.guard, 0.86, 0.25, null);              // shield or bow stay with the body in a blow
    if (upper && style.archer && BOW[name]) {
      const clip = this.clips[BOW[name]];
      if (this.walk > 0.01) { before(q[HIPS], 0, -0.62 * this.walk, 0); this.overlay(clip, BOW[name] === 'aim' ? this.idleT / clip.dur * 0.5 : anim.time01, this.walk, { back: 0, world: 1 }); }
    } else if (upper) for (let i = SPINE; i <= HANDR; i++) q[i].copy(this.body.driver[i].quaternion);
    else if (mode === 'over') this.over();
    const hug = style.hug ?? (this.tale ? style.easy : 0);
    if (loco && !upper && hug) for (const [arm, side] of [[ARML, 1], [ARMR, -1]]) {               // arms that hang, not such as stand off
      const d = _v.set(0, -1, 0).applyQuaternion(q[arm]), out = Math.atan2(d.x * side, Math.max(0.05, -d.y)), less = Math.max(0, out - hug) * 0.85 * (1 - this.walk);
      if (less > 0.001) q[arm].premultiply(_q.setFromAxisAngle(_v4.set(0, 0, 1), -less * side));
    }
    if (mode === 'loco' && !upper) this.gesture(dt, name); else this.speak.w = damp(this.speak.w, 0, 6, dt);
    this.held = damp(this.held, this.holding, 5, dt);
    const d = this.deed;
    if (d?.now?.upper) this.overlay(this.clips[d.now.clip], d.u, smooth(0, 0.16, d.u) * (1 - smooth(0.86, 1, d.u)), { left: (d.arms ?? d.now.arms) === 'R' ? 0 : 1, right: (d.arms ?? d.now.arms) === 'L' ? 0 : 1, back: 0.6, swap: d.swap });
    else if (mode === 'act' && d?.now?.arms && this.left?.light) this.carry(SHL, this.left.rest, anim._holdW[0] * 0.96, 0, null);
    if (style.sway && loco && this.walk > 0.02) {                                                   // broad people roll over the standing leg
      const s = Math.sin(this.phase * TAU - 0.6) * this.walk * style.sway * DEG;
      before(q[HIPS], 0, 0, s * 2.6); turn(q[SPINE], 0, 0, -s * 4.2); this.hip.x += s * 0.55 * this.leg; this.hip.y -= Math.max(0, Math.cos(this.phase * TAU * 2 - 0.5)) * 0.018 * this.leg * this.walk * style.sway;
    }
    if (this.hang && mode !== 'free') this.dangle(dt, loco ? 0.85 : 0.35 + 0.5 * this.spent);
  }

  /** Long arms that only hang there. */
  dangle(dt, w) {
    const { q, mq, mp, body } = this, g = body.character.group, s = body.group.scale.y || 1;
    this.pose(HANDL); this.pose(HANDR);
    _q3.setFromAxisAngle(UP, g.rotation.y);
    for (const [arm, i] of [[ARML, 0], [ARMR, 1]]) {
      const pivot = _v.copy(mp[arm]).applyQuaternion(_q3).multiplyScalar(s).add(g.position), p = this.hang[i].step(pivot, Math.max(dt, 1e-4));
      const dir = _v2.copy(p).sub(pivot).applyQuaternion(_q2.copy(_q3).invert()).normalize();
      dir.x += (i ? -1 : 1) * 0.12; dir.z += 0.16; dir.normalize();
      const to = new THREE.Quaternion().setFromUnitVectors(DOWN, dir);                      // hanging, palm to the body
      q[arm].slerp(_q.copy(mq[PARENT[arm]]).invert().multiply(to), w);
      _q.setFromAxisAngle(_v4.set(1, 0, 0), (i ? -46 : -22) * DEG); q[arm + 1].slerp(_q, w * 0.8);
      _q.setFromAxisAngle(_v4.set(1, 0, 0), (i ? -40 : 14) * DEG); q[arm + 2].slerp(_q, w);
    }
  }

  /** Breath, weight, the push of a blow, leaning into turns and starts, glances. */
  life(dt, name, mode, near) {
    const { q, hip, style, anim, body } = this, t = this.t, out = name === 'death', free = mode === 'free';
    if (!out) {
      const b = Math.sin(this.breathT), k = (0.55 + 2.0 * this.effort + 0.6 * this.fear) * style.breath * (free ? 0.4 : 1) * DEG;
      turn(q[CHEST], -b * k * 1.0, 0, 0); turn(q[SPINE], b * k * 0.35, 0, 0); turn(q[NECK], b * k * 0.4, 0, 0);
      turn(q[SHL], 0, 0, b * k * 1.5); turn(q[SHR], 0, 0, -b * k * 1.5);
      const tired = this.effort * (1 - this.walk) * (1 - this.guard * 0.6) * (free || mode === 'shot' ? 0 : 1);
      if (tired > 0.3) { const e = (tired - 0.3) * 9 * DEG; turn(q[SPINE], e, 0, 0); turn(q[CHEST], e * 0.8, 0, 0); turn(q[HEAD], -e * 0.5, 0, 0); }
    }
    if (style.tremble && !free) { const s = Math.sin(t * 23) * Math.sin(t * 3.1) * 0.5 * DEG; turn(q[HEAD], s * 0.5, 0, s); turn(q[HANDL], s * 3, 0, s * 2); turn(q[HANDR], -s * 2, 0, s * 3); }
    const m = this.moodPose, face = this.body.voice?.mood;                                         // grief sinks, courage lifts
    m.back = damp(m.back, free || mode === 'shot' ? 0 : face?.back ?? 0, 1.6, dt); m.head = damp(m.head, free ? 0 : face?.head ?? 0, 2, dt);
    if (Math.abs(m.back) > 0.05 && !out) { turn(q[SPINE], m.back * 0.5 * DEG, 0, 0); turn(q[CHEST], m.back * 0.5 * DEG, 0, 0); turn(q[SHL], 0, 0, -Math.max(0, m.back) * 0.5 * DEG); turn(q[SHR], 0, 0, Math.max(0, m.back) * 0.5 * DEG); }
    if (this.fear > 0.01 && !free) {
      const f = this.fear, shiver = Math.sin(t * 37) * Math.sin(t * 5.3) * f * 0.5 * DEG;
      turn(q[SHL], 0, 0, 7 * f * DEG); turn(q[SHR], 0, 0, -7 * f * DEG); turn(q[CHEST], 3 * f * DEG, shiver, 0); turn(q[HEAD], shiver, 0, shiver);
    }
    // the push of a blow travels through the body from the side it came from
    const p = this.push, hit = anim._flV, fresh = Math.abs(hit) > 5 && Math.abs(hit) > Math.abs(p.was) + 3;
    p.was = hit;
    if (fresh) { const s = clamp(hit / 14, 0.4, 1.6) * (/^(stagger|hit)/.test(name) ? 1.35 : 1); p.vx += -anim._flX * 6.5 * s; p.vz += anim._flZ * 6.5 * s; }
    if (Math.abs(p.x) + Math.abs(p.z) + Math.abs(p.vx) + Math.abs(p.vz) > 1e-4) {
      const n = Math.max(1, Math.ceil(dt / 0.016)), h = dt / n;
      for (let i = 0; i < n; i++) { p.vx += (-95 * p.x - 13 * p.vx) * h; p.vz += (-95 * p.z - 13 * p.vz) * h; p.x += p.vx * h; p.z += p.vz * h; }
      if (!free) {
        const x = clamp(p.x, -0.45, 0.45), z = clamp(p.z, -0.45, 0.45);
        before(q[HIPS], z * 0.25, 0, -x * 0.25); before(q[SPINE], z * 0.45, x * 0.2, -x * 0.5); before(q[CHEST], z * 0.55, x * 0.35, -x * 0.5);
        turn(q[HEAD], -z * 0.9, -x * 0.3, x * 0.6); turn(q[ARML], z * 0.6, 0, Math.abs(x) * 0.4); turn(q[ARMR], z * 0.4, 0, -Math.abs(x) * 0.3);
        hip.x += x * 0.12 * this.leg; hip.z += z * 0.16 * this.leg; hip.y -= (Math.abs(x) + Math.abs(z)) * 0.07 * this.leg;
      }
    }
    // lean: into the curve, forward when speeding up, back when braking
    const lx = clamp(this.speed * this.spin * 0.019, -0.24, 0.24) * style.lean + clamp(this.acc.x * 0.012, -0.12, 0.12), lz = clamp(this.acc.z * 0.0135, -0.2, 0.16) * style.lean;
    const on = free || mode === 'shot' ? 0.25 : 1;
    this.lean.x = damp(this.lean.x, lx * on, 7, dt); this.lean.z = damp(this.lean.z, lz * on, 7, dt);
    if (Math.abs(this.lean.x) + Math.abs(this.lean.z) > 0.002) {
      const { x, z } = this.lean;
      before(q[HIPS], z, 0, -x); hip.x += Math.sin(x) * hip.y * 0.75; hip.z += Math.sin(z) * hip.y * 0.55;
      turn(q[HEAD], -z * 0.55, 0, x * 0.5);
    }
    const run = (style.run ?? 0) * smooth(2.4, 5.2, this.vel.z) * this.walk * on;              // a runner leans into it, the legs keep their place
    if (run > 0.002) { before(q[HIPS], run * 0.45, 0, 0); turn(q[SPINE], run * 0.4, 0, 0); turn(q[CHEST], run * 0.25, 0, 0); turn(q[HEAD], -run * 0.5, 0, 0); }
    if (near && !free) this.gaze(dt, name, mode);
    if (style.jerk && !out) this.twitches(dt);
  }

  /** Where head and eyes want to be: the foe, the friend, the way ahead, or somewhere for a moment. */
  gaze(dt, name, mode) {
    const { look, anim, q, body, style } = this, g = body.character.group;
    if (this.partner && (this.partnerT -= dt) <= 0) this.partner = null;
    look.t -= dt;
    if (look.t <= 0) {
      const w = style.waits;
      look.t = 0.7 + Math.random() * (w?.every ?? 2.6); look.who = null; look.ty = 0; look.tp = 0;
      const friend = this.actor === G.player ? G.halfling : this.actor === G.halfling ? G.player : null, r = Math.random();
      if (this.foe && this.foeD < 11) { look.who = this.style.fear && r < 0.25 ? null : this.foe; if (this.style.fear) look.t *= 0.45; } else if (friend?.group && r < 0.28) look.who = friend;
      if (!look.who && this.walk < 0.6) { look.ty = (Math.random() - 0.5) * (w?.wide ?? (this.style.fear ? 1.7 : 1.1)); look.tp = (Math.random() - 0.55) * 0.25 + (w ? w.down * Math.random() : 0); this.peer = this.style.fear ? Math.random() * 0.8 * Number(r > 0.6) : 0; } else this.peer = 0;
    }
    let ty = look.ty, tp = look.tp, seen = false;
    const other = this.partner?.group && !(this.foe && this.foeD < 7) ? this.partner : null, voice = body.voice;
    if (other) look.who = other === this.actor ? null : other;
    const point = body.lookAt ?? (look.who?.group ? _v.copy(look.who.group.position).setY(look.who.group.position.y + (look.who.height ?? 1.5) * 0.85) : null);
    if (point) {
      _v2.copy(point).sub(g.position); const yaw = near180(Math.atan2(_v2.x, _v2.z) - g.rotation.y), from = body.lookAt ? body.bones.head.matrixWorld.elements[13] + 0.06 - g.position.y : body.tpl.rest[HEAD].y, up = Math.atan2(_v2.y - from, Math.hypot(_v2.x, _v2.z));
      if (Math.abs(yaw) < 1.75) { ty = clamp(yaw, -1.05, 1.05) * (body.lookAt ? 0.6 : 0.85); tp = clamp(-up, -0.5, 0.45) * 0.8; seen = true; this.focus.copy(point); }
    }
    this.eyes = seen && !body.lookAt ? this.focus : null;
    if (other && voice) { ty += voice.away.x * 0.55; tp += voice.away.y * 0.6; if (Math.abs(voice.away.x) > 0.12) this.eyes = null; }           // who thinks looks aside for a moment
    ty += clamp(this.spin * 0.16, -0.5, 0.5);                                                    // the head leads into a turn
    if (Math.abs(anim._lookTY) + Math.abs(anim._lookTP) > 0.02 && !body.lookAt && !(other && seen)) { ty = anim._lookTY; tp = anim._lookTP; }
    if (mode === 'shot') { ty *= 0.4; tp *= 0.4; }
    // quick start, soft landing
    const h = dt / 2;
    for (let i = 0; i < 2; i++) {
      look.vy += ((ty - look.yaw) * 70 - look.vy * 15) * h; look.yaw += look.vy * h;
      look.pitch = damp(look.pitch, tp, 6, h);
    }
    if (UPPER.test(name) || mode === 'driver') return;                                             // the driver has turned its head itself
    const y = look.yaw, x = look.pitch;
    if (seen && other && mode === 'loco') turn(q[CHEST], 0, y * 0.16, 0);
    turn(q[CHEST], 0, y * 0.12, 0); turn(q[NECK], x * 0.35, y * 0.33, 0); turn(q[HEAD], x * 0.6, y * 0.5, 0);
    // a head that follows its chest completely looks wooden: keep it level
    const calm = body.lookAt ? 0.94 : mode === 'loco' ? 0.72 : 0.5;
    this.pose(HEAD); _q2.copy(this.mq[HEAD]).slerp(_q3.setFromEuler(_e.set(clamp(x * 0.9 + (this.style.hang ? 0.1 : 0.03) + this.moodPose.head * DEG + (voice?.nod.x ?? 0), -0.5, 0.6), y + (voice?.nod.y ?? 0), voice?.nod.z ?? 0, 'YXZ')), calm);
    q[HEAD].copy(_q.copy(this.mq[NECK]).invert()).multiply(_q2);
  }

  /** Fahlwicht: the head jerks, now and then the whole upper body. */
  twitches(dt) {
    const w = this.twitch, { q } = this;
    if ((w.t -= dt) <= 0) {
      const big = Math.random() < 0.3;
      w.t = big ? 0.9 + Math.random() * 1.6 : 0.12 + Math.random() * 0.9;
      w.x = (Math.random() - 0.5) * 0.35; w.y = (Math.random() - 0.5) * (big ? 1.1 : 0.45); w.z = (Math.random() - 0.5) * (big ? 0.9 : 0.4);
    }
    w.cx = damp(w.cx ?? 0, w.x, 24, dt); w.cy = damp(w.cy ?? 0, w.y, 24, dt); w.cz = damp(w.cz ?? 0, w.z, 24, dt);
    turn(q[NECK], w.cx * 0.4, w.cy * 0.35, w.cz * 0.3); turn(q[HEAD], w.cx, w.cy * 0.55, w.cz * 0.7); turn(q[CHEST], 0, w.cy * 0.12, w.cz * 0.1);
  }

  // ── no seams ──

  /** From here on another movement: remember what the body was doing. */
  seam(half) {
    if (this.fresh < 2) return;
    this.pending = true; this.half = half;
  }
  blend(dt) {
    const { all: q, last, older, fades, hip } = this;
    if (this.pending) {
      this.pending = false;
      const k = 1 / Math.max(this.lastDt, 1 / 240);
      for (let i = 0; i < q.length; i++) {
        const f = fades[i];
        toVector(_q.copy(last[i]).multiply(_q2.copy(q[i]).invert()), f.x);
        toVector(_q.copy(last[i]).multiply(_q2.copy(older[i]).invert()), f.v).multiplyScalar(k);
        const s = f.v.length(); if (s > 9) f.v.multiplyScalar(9 / s);
        f.on = true;
      }
      this.hipFade.x.copy(this.hipLast).sub(hip); this.hipFade.v.copy(this.hipLast).sub(this.hipOlder).multiplyScalar(k).clampLength(0, 2.5); this.hipFade.on = true;
    }
    for (let i = 0; i < q.length; i++) if (fades[i].on) q[i].premultiply(fromVector(fades[i].step(this.half * (i > NECK && i < 13 ? 1.12 : 1), dt), _q));
    if (this.hipFade.on) hip.add(this.hipFade.step(this.half, dt));
  }
  remember(dt) {
    if (dt <= 0) return;
    for (let i = 0; i < this.all.length; i++) { this.older[i].copy(this.last[i]); this.last[i].copy(this.all[i]); }
    this.hipOlder.copy(this.hipLast); this.hipLast.copy(this.hip); this.lastDt = dt; this.fresh++;
  }

  // ── feet ──

  /** Planted feet stay where they are in the world; a foot that is left behind takes a step. */
  steps(dt, mode) {
    const { feet, body, leg, mq, mp } = this, { tpl } = body, g = body.character.group, s = body.group.scale.y || 1, yaw = g.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw);
    this.pose(FOOTL); this.pose(FOOTR);
    const goes = mode === 'loco' || mode === 'over', gait = goes && this.gait, free = mode === 'free';
    let sway = 0, swayZ = 0;
    for (let i = 0; i < 2; i++) {
      const f = feet[i], other = feet[1 - i];
      f.turn.copy(this.all[NJ + i]);
      if (free) { f.planted = false; f.swing = -1; f.p.copy(f.want); f.q.copy(f.turn); f.off.set(0, 0, 0); f.con = f.hint; continue; }
      const own = yawOf(f.turn), tip = _v.set(0, -body.rAnkle, f.ball).applyQuaternion(f.turn), bx = f.want.x + tip.x, bz = f.want.z + tip.z;     // the ball of the foot, wanted: it stays when the heel comes off
      const wx = g.position.x + (bx * cos + bz * sin) * s, wz = g.position.z + (bz * cos - bx * sin) * s, wy = own + yaw;
      const back = (x, z, out) => { const dx = (x - g.position.x) / s, dz = (z - g.position.z) / s; out.x = dx * cos - dz * sin; out.z = dx * sin + dz * cos; };
      let up = f.want.y, face = own;
      if (this.fresh < 1) { f.planted = !gait || f.hint > 0.5; f.x = wx; f.z = wz; f.yaw = wy; f.swing = -1; }
      if (gait) {
        if (f.swing >= 0) { f.swing = -1; f.planted = false; back(f.cx ?? wx, f.cz ?? wz, _v); f.off.set(_v.x - bx, (f.cy ?? 0) - up, _v.z - bz); }
        const down = f.hint > 0.5;
        if (down && !f.planted && !f.late) { f.planted = true; back(wx, wz, _v); f.x = wx + (f.off.x * cos + f.off.z * sin) * s; f.z = wz + (f.off.z * cos - f.off.x * sin) * s; f.yaw = wy; f.lift = f.off.y; }
        if (!down) f.late = false;
        if (f.planted) {
          back(f.x, f.z, _v);
          const far = Math.hypot(_v.x - bx, _v.z - bz);
          // behind the reach of the leg the foot leaves the ground, whatever the recording says
          const j = i ? 16 : 13, most = leg * 0.99, high = mp[j].y - body.rAnkle - 0.35 * f.ball, long = Math.hypot(_v.x - Math.sin(own) * f.ball * 0.6 - mp[j].x, _v.z - Math.cos(own) * f.ball * 0.6 - mp[j].z);
          if (!down || long * long > most * most - high * high && _v.z * this.vel.z + _v.x * this.vel.x < 0 || far > 0.2 * leg || Math.abs(near180(wy - f.yaw)) > 0.7) { f.planted = false; f.late = down; f.off.set(_v.x - bx, 0, _v.z - bz); f.turnOff = near180(f.yaw - wy); }
        }
      } else {
        const wantUp = f.hint < 0.5 && up > 0.07 * leg;
        if (!f.planted && f.swing < 0) { f.swing = 0; back(wx, wz, _v); f.fx = (f.cx ?? wx); f.fz = (f.cz ?? wz); f.fy = f.cy ?? 0; f.fyaw = f.cyaw ?? wy; f.time = 0.2; }
        if (f.planted) {
          const far = Math.hypot(wx - f.x, wz - f.z) / s, off = Math.abs(near180(wy - f.yaw)), most = (goes ? 0.13 : 0.17) * leg * 1.1;
          const hurry = far > most * 2.6 || off > 1.1;
          if ((far > most || off > 0.5 || wantUp) && (other.planted || hurry)) { f.planted = false; f.swing = 0; f.fx = f.x; f.fz = f.z; f.fy = Math.max(0, f.cy ?? 0); f.fyaw = f.yaw; f.time = clamp(0.3 * this.size - far * 0.12 - this.speed * 0.02, 0.13, 0.32); }
        }
      }
      if (f.planted) {
        back(f.x, f.z, _v);
        f.con = 1; face = near180(f.yaw - yaw); f.lift = damp(f.lift ?? 0, 0, 25, dt);
        f.p.set(_v.x, Math.max(0, up) + Math.max(0, f.lift), _v.z);
        if (!gait) { sway += _v.x - bx; swayZ += _v.z - bz; }
      } else if (f.swing >= 0) {
        f.swing = Math.min(1, f.swing + dt / f.time);
        const e = f.swing * f.swing * (3 - 2 * f.swing), ahead = f.time * (1 - f.swing) * 0.7;
        const vx = (this.vel.x * cos + this.vel.z * sin) * s, vz = (this.vel.z * cos - this.vel.x * sin) * s, tx = wx + vx * ahead, tz = wz + vz * ahead;
        const x = f.fx + (tx - f.fx) * e, z = f.fz + (tz - f.fz) * e, way = Math.hypot(tx - f.fx, tz - f.fz) / s;
        back(x, z, _v);
        face = near180(f.fyaw + near180(wy - f.fyaw) * e - yaw);
        f.con = 0; f.p.set(_v.x, f.fy * (1 - e) + up * e + Math.sin(Math.PI * f.swing) * (0.045 * leg + 0.16 * Math.min(way, 0.6 * leg)), _v.z);
        if (f.swing >= 1) { f.planted = true; f.swing = -1; f.x = x; f.z = z; f.yaw = f.fyaw + near180(wy - f.fyaw); f.lift = 0; }
      } else {
        const k = Math.exp(-dt * 0.693 / 0.055);
        f.off.multiplyScalar(k); f.turnOff = (f.turnOff ?? 0) * k; f.con = 0;
        face = own + f.turnOff;
        f.p.set(bx + f.off.x, up + f.off.y, bz + f.off.z);
      }
      f.cx = g.position.x + (f.p.x * cos + f.p.z * sin) * s; f.cz = g.position.z + (f.p.z * cos - f.p.x * sin) * s; f.cy = f.p.y; f.cyaw = face + yaw;
      f.q.copy(f.turn); if (Math.abs(near180(face - own)) > 0.001) f.q.premultiply(_q.setFromAxisAngle(UP, near180(face - own)));
      if (f.planted && !goes && f.want.y < 0.01) { _q2.setFromAxisAngle(UP, face); f.q.slerp(_q2, 0.7); }        // a planted sole lies flat
      // this body's soles are not those of the actor: standing they touch the ground, swinging they clear it
      const A = body.rAnkle, low = f.p.y + A + Math.min(0, _v.set(0, -A, tpl.toe).applyQuaternion(f.q).y - _v2.set(0, -A, tpl.heel).applyQuaternion(f.q).y) + _v2.y;
      f.fix = damp(f.fix ?? 0, f.planted ? -low : Math.max(0, 0.02 * leg - low), f.planted ? 45 : 30, dt);
      f.p.y += Math.max(f.fix, -low);
      _v.set(0, -A, f.ball).applyQuaternion(f.q); f.p.x -= _v.x; f.p.z -= _v.z;                                          // back to the ankle
    }
    if (!free) { this.hip.x += clamp(sway * 0.3, -0.12, 0.12) * leg; this.hip.z += clamp(swayZ * 0.3, -0.12, 0.12) * leg; }
  }

  // ── all together ──

  update(dt, near) {
    const { anim, style } = this, scene = G.state === 'cutscene' || G.state === 'dialogue';
    let name = anim._name;
    this.t += dt;
    this.sense(dt);
    if (scene && name === 'talk' || name === 'crouch' && scene && !(this.foeD < 12)) name = 'idle';                          // in company one stands upright; hands follow the words
    this.mood(dt, name);
    if (this.aimPose) { const on = BOW[name] || name === 'attack1' ? 1 : 0; this.aimW = damp(this.aimW ?? 0, on, on ? 12 : 5, dt); if (on) name = 'idle'; }
    const def = style.shots[name], deed = this.doing(dt, name), acting = deed && !deed.now.upper;
    const over = OVER.test(name) && !(name === 'hit' && style.stoop) || style.over?.test(name);
    const mode = acting ? (deed.now.air ? 'free' : 'act') : def ? (def.free ? 'free' : 'shot') : anim.humanoid && LOCO.test(name) ? 'loco' : anim.humanoid && over ? 'over' : 'driver';
    const key = acting ? `act${deed.n}:${deed.i}` : mode === 'loco' ? (UPPER.test(name) ? name : 'loco') : `${name}${anim._t < this.lastT ? ++this.count : this.count ?? (this.count = 0)}`;
    this.lastT = anim._t;
    if (key !== this.key) {
      this.fromBack = !!def?.back && this.vel.z < -0.5;
      this.key = key; this.seam(acting || /^act/.test(this.wasKey ?? '') ? 0.13 : BOW[name] ? (name === 'bow_release' ? 0.03 : 0.07) : def?.clip === 'roll' && this.wasMode === 'loco' ? 0.1 : mode === 'loco' ? (this.wasFree ? 0.085 : 0.075) : name === 'death' ? 0.07 : def?.clip === 'roll' ? 0.075 : 0.045);
    }
    this.wasFree = mode === 'free'; this.mode = mode; this.wasMode = mode; this.wasKey = key;
    if (acting) this.perform(dt, deed); else if (mode === 'loco' || mode === 'over') this.stand(dt, name); else if (def) this.shot(dt, def); else this.driver(dt);
    this.spent = mode === 'shot' ? smooth(-0.04, 0.2, anim.time01 - (anim._clip?.marks?.end ?? 0.6)) : 0.7;                     // a blow is over: the body folds up again
    if (mode === 'shot' && def.legs) this.lunge(def.legs);
    if (style.stoop && (mode === 'shot' || mode === 'driver')) this.hip.y = Math.min(this.hip.y, this.body.tpl.rest[0].y - (0.17 + 0.15 * this.spent) * this.leg);          // bent knees
    this.pose(FOOTL); this.pose(FOOTR);
    this.all[NJ].copy(this.mq[FOOTL]); this.all[NJ + 1].copy(this.mq[FOOTR]);
    this.layers(dt, name, mode);
    this.life(dt, name, mode, near);
    this.blend(dt);
    if (mode === 'shot' && anim._clip?.marks?.hit) this.aim(def);
    else if (mode === 'driver' && this.right && style.stoop && anim._clip?.marks?.hit) this.aim(THRUST);
    if (acting && deed.grip) this.grip(deed);
    if (mode === 'loco') this.brim();
    if (this.aimPose) this.bothHands(dt, this.aimW);
    if (style.two) this.bothHands(dt, mode === 'shot' && style.two.test(name) ? 1 : 0);
    if (style.archer) this.string(dt, name);
    this.remember(dt);
    this.steps(dt, mode);
    this.ik = damp(this.ik, mode === 'free' ? 0 : 1, mode === 'free' ? 30 : 16, dt);
    this.lying = mode === 'free' && !deed?.now.air || name === 'down' || deed?.now.clip === 'sit' || deed?.now.clip === 'kneel';
  }

  /** The driver's steps under a recorded blow: how far the front foot goes and how deep the hips sink. */
  lunge(k) {
    const { body } = this;
    for (let s = 0; s < 2; s++) { body.driverFoot(s, _v); this.feet[s].want.lerp(_v, k); if (_v.y < 0.02) this.feet[s].hint = 1; }
    _v.copy(body.driver[0].position).sub(body.dRest).multiplyScalar(body.hipScale).add(body.tpl.rest[0]);
    this.hip.lerp(_v, k * 0.8);
  }

  /** A blade never goes into the ground: the wrist gives way. Called with the final pose in body.mq / body.mp. */
  spare(floor) {
    const { body } = this, w = body.weapons[0], tip = body.bones.sock_weaponTip;
    if (!tip || !w || tip.parent !== w.to || w.to.parent !== body.bones.handR) return;
    for (const j of PATH[HANDR]) body.forward(j);
    const { mq, mp } = body, grip = _v.copy(w.to.position).applyQuaternion(mq[HANDR]).add(mp[HANDR]);
    const blade = _v2.copy(tip.position).applyQuaternion(_q.copy(mq[HANDR]).multiply(w.from.quaternion)), long = blade.length();
    let low = grip.y + blade.y - floor(grip.x + blade.x, grip.z + blade.z) - 0.05;
    if (low >= 0) { low *= this.anim._name === 'death' ? smooth(0.6, 0.88, this.anim.time01) : 0; if (low < 0.01) return; }          // a dead hand lets it sink
    // the ground may rise towards the place where the raised blade will end
    const run = Math.hypot(blade.x, blade.z + Math.abs(blade.y) * 0.9) || 1, reach = Math.sqrt(Math.max(0, long * long - (blade.y - low) ** 2)) / run;
    low = Math.min(low, grip.y + blade.y - floor(grip.x + blade.x * reach, grip.z + (blade.z + Math.abs(blade.y) * 0.9) * reach) - 0.05);
    // up along its own direction; a blade that points straight down turns forward
    const up = clamp((blade.y - low) / long, -1, 1), flat = _v3.set(blade.x, 0, blade.z + Math.abs(blade.y) * 0.9 * smooth(0, 0.2, -low)).normalize();
    flat.multiplyScalar(Math.sqrt(1 - up * up)).setY(up);
    _q2.setFromUnitVectors(blade.divideScalar(long), flat).multiply(mq[HANDR]);
    body.q[HANDR].copy(_q.copy(mq[FORER]).invert()).multiply(_q2);
  }

  /** After the body stands: things that hang. */
  late(dt) {
    const l = this.lantern;
    if (!l || dt <= 0) return;
    const { node, pendulum } = l, parent = node.parent;
    parent.updateWorldMatrix(true, false);
    _m.extractRotation(parent.matrixWorld); _q.setFromRotationMatrix(_m); _q2.copy(_q).invert();
    const pivot = _v.copy(node.position).applyMatrix4(parent.matrixWorld), p = pendulum.step(pivot, dt), floor = (G.level?.heightAt(p.x, p.z) ?? -99) + 0.05;
    if (p.y < floor) { p.y = floor; pendulum.u.multiplyScalar(0.7); }                                     // set down
    _v2.copy(p).sub(pivot).applyQuaternion(_q2).normalize();
    if (this.body.tpl.id === 'human') { _v2.x = Math.max(_v2.x, 0.03); _v2.normalize(); }                 // it cannot swing into the thigh
    node.quaternion.setFromUnitVectors(DOWN, _v2);
  }
}

const THRUST = { pull: 0.7 };
const WAY_L = [1, 2, 5, 6, 7, 8], WAY_R = [1, 2, 9, 10, 11, 12];
const JOINT = Object.fromEntries(['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'upperArmL', 'foreArmL', 'handL', 'shoulderR', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'].map((n, i) => [n, i]));
/** Direction from grip to head of the first weapon, in its own space. */
function shaftOf(body) { const tip = body.bones.sock_weaponTip; return tip ? tip.position.clone().normalize() : new THREE.Vector3(0, 0, 1); }
const PATH = {};
for (let j = 0; j < NJ; j++) { const list = []; for (let p = j; p >= 0; p = PARENT[p]) list.unshift(p); PATH[j] = list; }
export const motionReady = () => !!library;
