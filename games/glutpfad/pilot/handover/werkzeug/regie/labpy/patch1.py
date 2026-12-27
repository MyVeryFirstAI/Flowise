p='SCRATCH/k1/bewegung/overlay/pilot/src/motion.js'
s=open('REPO/games/glutpfad/pilot/src/motion.js').read()
def rep(a,b,n=1):
    global s
    assert s.count(a)>=1,('missing',a[:80]); s=s.replace(a,b,n)
rep("""//   motion.update(dt, near)                  writes body.q (local rotations), body.hip and motion.feet; RealBody puts them on the ground
""","""//   motion.update(dt, near)                  writes body.q (local rotations), body.hip and motion.feet; RealBody puts them on the ground
//   motion.act('lever', { dur, loop, turn }) a deed the game has no clip for (ACTS below); ends by itself, or act(null)
//   motion.speak = { on, energy, clip }      hands that go with the words (speech.js); motion.partner = actor to look at
""")
rep("""  close: [[0, 0, 6], [-24, -30, 4], [-92, 0, 0], [0, 0, 0]],                 // hand at the chest
""","""  close: [[0, 0, 6], [-24, -30, 4], [-92, 0, 0], [0, 0, 0]],                 // hand at the chest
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
  club: [[0, 0, 4], [-4, -6, 16], [-24, 0, 0], [-2, 0, 0]],                  // so heavy that it hangs and nearly drags
  clubGuard: [[0, 0, 8], [12, -8, 26], [-64, 0, 0], [12, 0, 0]],
  clubRun: [[0, 0, 4], [20, 0, 24], [-44, 0, 0], [4, 0, 0]],
""")
rep(""" * stoop: a back at least so bent""",""" * right, left: what an arm does that carries something, { rest, guard, run } from ARMS; over: clips of the driver of which only the upper half is taken, the legs live on;
 * two: blows in which the left hand holds the shaft, too; hunch: a back at least so bent in standing and going; waits: how somebody looks around { every, wide, down }.
 * stoop: a back at least so bent""")
i=s.index("const LOCO = /^"); j=s.index("// ── data ──")
s=s[:i]+'''Object.assign(STYLE.human.shots, { throw: { clip: 'throw', legs: 0.5, pull: 0.3 } });
Object.assign(STYLE.halfling.shots, { throw: { clip: 'throw', legs: 0.4, pull: 0.2 } });
Object.assign(STYLE, {
  elf: {
    gaits: ['stroll', 'trip', 'jog', 'sprint'], back: 'back', side: ['sideL', 'sideR'], idle: 'grace', guard: 'ready', crouch: 'cower', sneak: 'stroll',
    shots: { attack1: { clip: 'strike1', legs: 0.6, pull: 0.45, lag: 0.02 }, attack2: { clip: 'strike2', legs: 0.6, pull: 0.45, lag: 0.02 }, attack3: { clip: 'strike3', legs: 0.8, pull: 0.5 }, heavy: { clip: 'heavy', legs: 0.9, pull: 0.5 },
      dodge_roll: { clip: 'roll', back: 'rollback', free: true }, death: { clip: 'fall', free: true } },
    archer: true, left: { rest: 'bow', guard: 'bowGuard', run: 'bowRun' }, breath: 0.9, lean: 1.1, run: 0.13, bow: [7, 14, 9], waits: { every: 2.6, wide: 1.3, down: 0.12 },
  },
  dwarf: {
    gaits: ['trudge', 'stomp', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'stout', guard: 'ready', crouch: 'cower', sneak: 'trudge',
    shots: { attack1: { clip: 'strike1', legs: 0.6, pull: 0.5, lag: 0.02 }, attack2: { clip: 'strike2', legs: 0.6, pull: 0.5, lag: 0.02 }, attack3: { clip: 'chop', legs: 0.85, pull: 0.55 }, heavy: { clip: 'heavy', legs: 0.9, pull: 0.55 },
      throw: { clip: 'throw', legs: 0.6, pull: 0.3 }, dodge_roll: { clip: 'roll', back: 'rollback', free: true }, death: { clip: 'fall', free: true } },
    right: { rest: 'axe', guard: 'axeGuard', run: 'axeRun' }, left: { rest: 'shield', guard: 'shieldGuard', run: 'shield' },
    breath: 1.3, lean: 0.7, run: 0.12, short: 0.86, sway: 1, bow: [8, 18, 12], waits: { every: 3.4, wide: 0.8, down: 0.2 },
  },
  villager_elder: {
    gaits: ['elder', 'walk0', 'walk1'], idle: 'folded', guard: 'folded', crouch: 'cower', sneak: 'elder', shots: { death: { clip: 'crumple', free: true } },
    breath: 1.5, lean: 0.4, short: 0.8, bow: [26, 26, 28], hunch: 20, tremble: 1, waits: { every: 4.2, wide: 0.6, down: 0.3 },
  },
  villager_eldress: {
    gaits: ['stroll', 'trip', 'jog'], back: 'back', side: ['sideL', 'sideR'], idle: 'folded', guard: 'folded', crouch: 'cower', sneak: 'stroll', shots: { death: { clip: 'crumple', free: true } },
    breath: 0.9, lean: 0.8, bow: [4, 8, 6], waits: { every: 2.2, wide: 1.0, down: 0.1 },
  },
  villager_f: {
    gaits: ['stroll', 'amble', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'shift', guard: 'folded', crouch: 'cower', sneak: 'stroll', shots: { death: { clip: 'crumple', free: true } },
    breath: 1, lean: 0.8, bow: [9, 12, 10], waits: { every: 2, wide: 1.1, down: 0.15 },
  },
  villager_m: {
    gaits: ['trudge', 'amble', 'jog', 'run'], back: 'back', side: ['sideL', 'sideR'], idle: 'ease', guard: 'ease', crouch: 'cower', sneak: 'trudge', shots: { death: { clip: 'crumple', free: true } },
    breath: 1.2, lean: 0.8, sway: 0.7, bow: [12, 14, 13], waits: { every: 3, wide: 0.9, down: 0.22 },
  },
  wicht_speer: {
    gaits: ['stalk', 'rush'], idle: 'lurk', guard: 'lurk', crouch: 'lurk', sneak: 'stalk',
    shots: { throw: { clip: 'throw', legs: 0.4, pull: 0.35 }, death: { clip: 'crumple', free: true } },
    right: { rest: 'spear', guard: 'spearGuard', run: 'spearRun' }, hang: 1, jerk: 1, breath: 1.2, lean: 0.6, bow: [34, 34, 40], stoop: 28,
  },
  haeuptling: {
    gaits: ['trudge', 'stomp', 'run'], idle: 'stout', guard: 'stout', crouch: 'stout', sneak: 'trudge',
    shots: { attack1: { clip: 'heavy', legs: 0.8, pull: 0.55 }, attack2: { clip: 'strike3', legs: 0.7, pull: 0.55 }, attack3: { clip: 'chop', legs: 0.8, pull: 0.55 }, roar: { clip: 'roar', legs: 0.5 }, death: { clip: 'fall', free: true } },
    right: { rest: 'club', guard: 'clubGuard', run: 'clubRun' }, over: /^(special2|special3)$/, two: /^(attack1|attack3)$/,
    breath: 2.2, lean: 0.5, sway: 1.3, bow: [26, 30, 30], hunch: 20, waits: { every: 1.6, wide: 0.9, down: 0.1 },
  },
});

/**
 * Deeds the game has no clip for. clip: data; dur: seconds; loop; upper: only the upper half (the legs live on), arms: 'R' or 'L' when the other hand is busy;
 * then: what follows; steps: a round of deeds with a turn of the body each; pose: joints in degrees for what nobody recorded.
 */
const ACTS = {
  lever: { clip: 'lever', dur: 1.15 }, beam: { clip: 'haul', dur: 1.8 }, lift: { clip: 'lift', dur: 1.25, then: 'raise' }, raise: { clip: 'raise', dur: 0.95, then: 'hold' }, hold: { clip: 'hold', loop: true, breath: 1.6 },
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

'''+s[j:]
# constructor
rep("""    this.right = style.right && { rest: own(style.right, -1), guard: own('guard', -1), run: own('run', -1) };
    this.left = style.left && { rest: own(style.left, 1), high: own('lanternHigh', 1) };
""","""    const arms = (def, side) => ({ rest: own(def.rest, side), guard: own(def.guard, side), run: own(def.run, side), tmp: own(def.rest, side) });
    this.right = style.right && arms(typeof style.right === 'string' ? { rest: 'sword', guard: 'guard', run: 'run' } : style.right, -1);
    this.left = typeof style.left === 'string' ? { rest: own(style.left, 1), high: own('lanternHigh', 1), light: true } : style.left ? arms(style.left, 1) : null;
    /** A deed under way (ACTS), who is spoken with, and how much the hands take part in the words. */
    this.deed = null; this.partner = null; this.speak = { on: 0, energy: 0.5, clip: 'talk1', u: Math.random(), w: 0 };
    this.sway = 0; this.moodPose = { back: 0, head: 0 };
""")
s=s.replace("reset() { this.fresh = 0;","reset() { this.fresh = 0; this.speak.w = 0;",1)
# stand with a base
rep("""    if (rest > 0.001) {
      const g = this.guard""","""    const bow = style.archer && BOW[name];
    if (rest > 0.001 && bow) this.add(clips[bow], bow === 'aim' ? this.idleT / clips.aim.dur * 0.5 : this.anim.time01, rest);
    else if (rest > 0.001) {
      const g = this.guard""")
rep("""      const target = Math.floor(this.phase * 5""","""      const target = Math.floor(this.phase * 5""")
# shot / act
rep("""  /** The game figure's own pose, as before: for everything nobody ever recorded. */
  driver(dt) {
    const { body, q } = this;
""","""  /**
   * Begin a deed of ACTS, or end it with null. @param {object} [o] dur, loop, turn (radians), arms: 'R'|'L', onEnd
   * @returns {boolean} whether the data for it are there
   */
  act(name, o = {}) {
    if (!name) { if (this.deed) { this.deed = null; } return true; }
    const def = ACTS[name];
    if (!def || !def.pose && !def.steps && !this.clips[def.clip]) return false;
    this.deed = { name, def, t: 0, i: 0, n: (this.deeds = (this.deeds ?? 0) + 1), ...o };
    return true;
  }

  /** The deed that decides this moment, or null; time goes on here. */
  doing(dt, name) {
    const d = this.deed;
    if (!d) return null;
    if (BUSY.test(name) && !d.def.air || !d.def.loop && !d.def.upper && this.speed > 1.4 && d.t > 0.15 || d.def.loop && !d.def.air && this.speed > 0.9) { this.deed = null; return null; }
    const [step, turned] = d.def.steps ? d.def.steps[d.i % d.def.steps.length] : [d.name, d.turn ?? 0], def = ACTS[step];
    d.t += dt; d.step = step; d.now = def; d.turned = turned;
    const dur = d.def.steps ? def.dur : d.dur ?? def.dur ?? 1, loop = d.loop ?? def.loop;
    d.u = loop && def.clip ? this.t / this.clips[def.clip].dur : Math.min(1, d.t / dur);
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
  overlay(clip, u, w, { left = 1, right = 1, back = 1, world = 0 } = {}) {
    if (w <= 0.001) return;
    const { q } = this, n = clip.n, x = clip.loop ? frac(u) * n : clamp(u, 0, 1) * (n - 1), a = Math.min(Math.floor(x), n - 1), b = clip.loop ? (a + 1) % n : Math.min(a + 1, n - 1), f = x - a, Q = clip.q;
    const read = (j, out) => { _q3.fromArray(Q, (b * NJ + j) * 4); return out.fromArray(Q, (a * NJ + j) * 4).slerp(_q3, f); };
    if (world) {
      const hips = read(HIPS, this.o1 ??= new THREE.Quaternion()), spine = hips.multiply(read(SPINE, _q2)), chest = (this.o2 ??= new THREE.Quaternion()).copy(spine).multiply(read(CHEST, _q2));
      const h = this.o3 ??= new THREE.Quaternion(); h.copy(q[HIPS]).invert(); q[SPINE].slerp(h.multiply(spine), w * world);
      h.copy(q[HIPS]).multiply(q[SPINE]).invert(); q[CHEST].slerp(h.multiply(chest), w * world);
    } else for (const j of [SPINE, CHEST]) q[j].slerp(read(j, _q2), w * back);
    if (back) for (const j of [NECK, HEAD]) q[j].slerp(read(j, _q2), w * back * 0.6);
    if (left > 0.001) for (let j = SHL; j <= HANDL; j++) q[j].slerp(read(j, _q2), w * left);
    if (right > 0.001) for (let j = SHR; j <= HANDR; j++) q[j].slerp(read(j, _q2), w * right);
  }

  /** Hands that speak along: only those that hold nothing. */
  gesture(dt, name) {
    const s = this.speak, clip = this.clips[s.clip];
    s.w = damp(s.w, s.on * (1 - 0.7 * this.walk) * (this.deed ? 0 : 1), s.on > s.w ? 3.2 : 2.4, dt);
    if (s.w < 0.004 || !clip) return;
    s.u = frac(s.u + dt / clip.dur * (0.75 + 0.35 * s.energy));
    const { anim } = this, busyL = clamp(anim._holdW[0], 0, 1), busyR = clamp(anim._holdW[1], 0, 1), w = s.w * (0.45 + 0.5 * s.energy);
    this.overlay(clip, s.u, w, { left: (1 - busyL) * (s.left ?? 1), right: (1 - busyR) * (s.right ?? 1), back: 0.3 });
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
""")
# driverHand both sides
rep("""  driverHand() {
    const { driver, dLocal } = this.body;
    this.dp.copy(driver[0].position); this.dq.copy(driver[0].quaternion);
    for (const j of [1, 2, 9, 10, 11, 12]) {
      this.dp.add(_v.copy(dLocal[j]).applyQuaternion(this.dq)); if (j === ARMR) this.dShoulder.copy(this.dp);""","""  driverHand(way = WAY_R) {
    const { driver, dLocal } = this.body;
    this.dp.copy(driver[0].position); this.dq.copy(driver[0].quaternion);
    for (const j of way) {
      this.dp.add(_v.copy(dLocal[j]).applyQuaternion(this.dq)); if (j === way[3]) this.dShoulder.copy(this.dp);""")
rep("""  /** The game deals its damage when""","""  /** Left hand on the shaft in a blow with both hands. */
  bothHands(dt, on) {
    this.both = damp(this.both ?? 0, on, on ? 12 : 8, dt);
    const w = this.body.weapons[0];
    if (this.both < 0.01 || !w) return;
    this.pose(HANDR); this.pose(HANDL);
    const way = this.shaft ??= shaftOf(this.body);
    _v2.copy(way).multiplyScalar(-0.27 * this.body.character.height).applyQuaternion(_q3.copy(this.mq[HANDR]).multiply(w.from.quaternion)).add(_v3.copy(w.to.position).applyQuaternion(this.mq[HANDR]).add(this.mp[HANDR]));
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

  /** The game deals its damage when""")
# layers
rep("""    if (loco) this.straighten(); else if (style.stoop && mode !== 'free') this.crouch();""","""    if (loco) { this.straighten(); if (style.hunch) this.crouch(style.hunch * (1 - 0.6 * (this.speak.w ?? 0))); } else if (style.stoop && mode !== 'free' && mode !== 'act') this.crouch();""")
rep("""        const held = anim._holdW[1], tmp = this.tmp ??= this.right.rest.map(() => new THREE.Quaternion());""","""        const held = anim._holdW[1], { tmp } = this.right;""")
rep("""      if (this.left) {
        const held""","""      if (this.left && !this.left.light) {
        const held = anim._holdW[0], { tmp } = this.left;
        for (let i = 0; i < 4; i++) tmp[i].copy(this.left.rest[i]).slerp(this.left.guard[i], this.guard).slerp(this.left.run[i], fast);
        this.carry(SHL, tmp, held * 0.94, 0.3 + 0.3 * fast, main);
      } else if (this.left) {
        const held""")
rep("""    if (upper) for (let i = SPINE; i <= HANDR; i++) q[i].copy(this.body.driver[i].quaternion);
""","""    if (upper && style.archer && BOW[name]) {
      const clip = this.clips[BOW[name]];
      if (this.walk > 0.01) { before(q[HIPS], 0, -0.62 * this.walk, 0); this.overlay(clip, BOW[name] === 'aim' ? this.idleT / clip.dur * 0.5 : anim.time01, this.walk, { back: 0, world: 1 }); }
    } else if (upper) for (let i = SPINE; i <= HANDR; i++) q[i].copy(this.body.driver[i].quaternion);
    else if (mode === 'over') this.over();
    if (mode === 'loco' && !upper) this.gesture(dt, name); else this.speak.w = damp(this.speak.w, 0, 6, dt);
    const d = this.deed;
    if (d?.now?.upper) this.overlay(this.clips[d.now.clip], d.u, smooth(0, 0.16, d.u) * (1 - smooth(0.86, 1, d.u)), { left: (d.arms ?? d.now.arms) === 'R' ? 0 : 1, right: (d.arms ?? d.now.arms) === 'L' ? 0 : 1, back: 0.6 });
    else if (mode === 'act' && d?.now?.arms && this.left?.light) this.carry(SHL, this.left.rest, anim._holdW[0] * 0.96, 0, null);
    if (style.sway && loco && this.walk > 0.02) {                                                   // broad people roll over the standing leg
      const s = Math.sin(this.phase * TAU - 0.6) * this.walk * style.sway * DEG;
      before(q[HIPS], 0, 0, s * 2.6); turn(q[SPINE], 0, 0, -s * 4.2); this.hip.x += s * 0.55 * this.leg; this.hip.y -= Math.max(0, Math.cos(this.phase * TAU * 2 - 0.5)) * 0.018 * this.leg * this.walk * style.sway;
    }
""")
rep("""  crouch() {
    this.pose(NECK);
    _v.copy(UP).applyQuaternion(this.mq[CHEST]);
    const less = (this.style.stoop + 24 * this.spent) * DEG""","""  crouch(least = this.style.stoop + 24 * this.spent) {
    this.pose(NECK);
    _v.copy(UP).applyQuaternion(this.mq[CHEST]);
    const less = least * DEG""")
# life additions: tremble, mood
rep("""    if (this.fear > 0.01 && !free) {""","""    if (style.tremble && !free) { const s = Math.sin(t * 23) * Math.sin(t * 3.1) * 0.5 * DEG; turn(q[HEAD], s * 0.5, 0, s); turn(q[HANDL], s * 3, 0, s * 2); turn(q[HANDR], -s * 2, 0, s * 3); }
    const m = this.moodPose, face = this.body.voice?.mood;                                         // grief sinks, courage lifts
    m.back = damp(m.back, free || mode === 'shot' ? 0 : face?.back ?? 0, 1.6, dt); m.head = damp(m.head, free ? 0 : face?.head ?? 0, 2, dt);
    if (Math.abs(m.back) > 0.05 && !out) { turn(q[SPINE], m.back * 0.5 * DEG, 0, 0); turn(q[CHEST], m.back * 0.5 * DEG, 0, 0); turn(q[SHL], 0, 0, -Math.max(0, m.back) * 0.5 * DEG); turn(q[SHR], 0, 0, Math.max(0, m.back) * 0.5 * DEG); }
    if (this.fear > 0.01 && !free) {""")
# gaze
rep("""      look.t = 0.7 + Math.random() * 2.6; look.who = null;""","""      const w = style.waits;
      look.t = 0.7 + Math.random() * (w?.every ?? 2.6); look.who = null;""")
rep("""    const { look, anim, q, body } = this, g = body.character.group;
    look.t -= dt;""","""    const { look, anim, q, body, style } = this, g = body.character.group;
    look.t -= dt;""")
rep("""look.ty = (Math.random() - 0.5) * (this.style.fear ? 1.7 : 1.1); look.tp = (Math.random() - 0.55) * 0.25;""","""look.ty = (Math.random() - 0.5) * (w?.wide ?? (this.style.fear ? 1.7 : 1.1)); look.tp = (Math.random() - 0.55) * 0.25 + (w ? w.down * Math.random() : 0);""")
rep("""    const point = body.lookAt ?? (look.who?.group ?""","""    const other = this.partner?.group && !(this.foe && this.foeD < 7) ? this.partner : null, voice = body.voice;
    if (other) look.who = other === this.actor ? null : other;
    const point = body.lookAt ?? (look.who?.group ?""")
rep("""    this.eyes = seen && !body.lookAt ? this.focus : null;""","""    this.eyes = seen && !body.lookAt ? this.focus : null;
    if (other && voice) { ty += voice.away.x; tp += voice.away.y; if (Math.abs(voice.away.x) > 0.12) this.eyes = null; }           // who thinks looks aside for a moment""")
rep("""> 0.02 && !body.lookAt) { ty = anim._lookTY;""","""> 0.02 && !body.lookAt && !(other && seen)) { ty = anim._lookTY;""")
rep("""    turn(q[CHEST], 0, y * 0.12, 0); turn(q[NECK],""","""    if (seen && other && mode === 'loco') turn(q[CHEST], 0, y * 0.16, 0);
    turn(q[CHEST], 0, y * 0.12, 0); turn(q[NECK],""")
rep("""setFromEuler(_e.set(clamp(x * 0.9 + (this.style.hang ? 0.1 : 0.03), -0.5, 0.5), y, 0, 'YXZ')), calm);""","""setFromEuler(_e.set(clamp(x * 0.9 + (this.style.hang ? 0.1 : 0.03) + this.moodPose.head * DEG + (voice?.nod.x ?? 0), -0.5, 0.6), y + (voice?.nod.y ?? 0), voice?.nod.z ?? 0, 'YXZ')), calm);""")
# update
rep("""    const def = style.shots[name], mode = def ? (def.free ? 'free' : 'shot') : LOCO.test(name) && anim.humanoid ? 'loco' : 'driver';
    const key = mode === 'loco' ? (UPPER.test(name) ? name : 'loco') :""","""    const def = style.shots[name], deed = this.doing(dt, name), acting = deed && !deed.now.upper;
    const over = OVER.test(name) && !(name === 'hit' && style.stoop) || style.over?.test(name);
    const mode = acting ? (deed.now.air ? 'free' : 'act') : def ? (def.free ? 'free' : 'shot') : anim.humanoid && LOCO.test(name) ? 'loco' : anim.humanoid && over ? 'over' : 'driver';
    const key = acting ? `act${deed.n}:${deed.i}` : mode === 'loco' ? (UPPER.test(name) ? name : 'loco') :""")
rep("""      this.key = key; this.seam(mode === 'loco' ?""","""      this.key = key; this.seam(acting || /^act/.test(this.wasKey ?? '') ? 0.13 : BOW[name] ? (name === 'bow_release' ? 0.03 : 0.07) : def?.clip === 'roll' && this.wasMode === 'loco' ? 0.1 : mode === 'loco' ?""")
rep("""    this.wasFree = mode === 'free'; this.mode = mode;
    if (mode === 'loco') this.stand(dt, name); else if (def)""","""    this.wasFree = mode === 'free'; this.mode = mode; this.wasMode = mode; this.wasKey = key;
    if (acting) this.perform(dt, deed); else if (mode === 'loco' || mode === 'over') this.stand(dt, name); else if (def)""")
rep("""    if (mode === 'shot' && anim._clip?.marks?.hit) this.aim(def);
""","""    if (mode === 'shot' && anim._clip?.marks?.hit) this.aim(def);
    if (style.two) this.bothHands(dt, mode === 'shot' && style.two.test(name) ? 1 : 0);
    if (style.archer) this.string(dt, name);
""")
rep("""    this.lying = mode === 'free' || name === 'down';""","""    this.lying = mode === 'free' && !deed?.now.air || name === 'down' || deed?.now.clip === 'sit' || deed?.now.clip === 'kneel';""")
rep("""const PATH = {};""","""const WAY_L = [1, 2, 5, 6, 7, 8], WAY_R = [1, 2, 9, 10, 11, 12];
const JOINT = Object.fromEntries(['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'upperArmL', 'foreArmL', 'handL', 'shoulderR', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'].map((n, i) => [n, i]));
/** Direction from grip to head of the first weapon, in its own space. */
function shaftOf(body) { const tip = body.bones.sock_weaponTip; return tip ? tip.position.clone().normalize() : new THREE.Vector3(0, 0, 1); }
const PATH = {};""")
open(p,'w').write(s)
