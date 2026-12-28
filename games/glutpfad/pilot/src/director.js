// The director of the chapter: camera, focus, light on faces and where people stand and look while the story tells.
// The game says WHEN a shot begins and how long it lasts; shots.js says what it shows, in terms of people ("Milo, medium close, past
// Kael's shoulder"), so the same shot fits all three heroes. A shot without an entry there keeps the place the chapter gives it and
// only gets a longer lens on whoever speaks. Dialogue boxes are framed by the same hand.
//   const director = createDirector({ post, onCut });  director.update(dt) once per drawn frame, before the picture
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { KEY } from './realMaterials.js';
import { everyFrame } from './realCharacter.js';
import * as CH01 from './shots.js';
import * as CH02 from './shots2.js';
import * as CH03 from './shots3.js';
import * as CH04 from './shots4.js';
import * as CH05 from './shots5.js';
import { chapterInfo } from './chapters.js';
import { airOfShot } from './mood.js';
import { setMood } from './speech.js';

const PICTURES = { ch01: CH01, ch02: CH02, ch03: CH03, ch04: CH04, ch05: CH05 };
const DEG = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0);
const _h = new THREE.Vector3(), _f = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _k = new THREE.Vector3();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const CLOSE = 7, TIGHT = 0.58;           // shots without an entry: metres up to which a speaker is brought nearer; the longest lens as a share of the game's
const FIRE = new THREE.Color(1.0, 0.62, 0.34), SKY = new THREE.Color(0.86, 0.90, 1.0), GLOW = new THREE.Color(1.0, 0.80, 0.58);
const MOVE = 3.2;                        // how fast the lens finds another distance (per second)
const X = new THREE.Vector3(1, 0, 0);
const RAISE = 0.1;                       // in a scene the black bar below is taller than the one above (kapitel1.css): the middle of the free picture lies this much higher (share of half its height)
const EYES = 0.045;                      // eyes above the joint of the head, as a share of the height… of a head: see eyesOf()

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const near180 = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** A move of the camera: sets off softly, comes to rest before the cut. */
const glide = (t) => { const s = clamp((t - 0.04) / 0.9, 0, 1); return s * s * s * (s * (s * 6 - 15) + 10); };

export function createDirector({ post, onCut }) {
  const cam = G.cam, ui = G.ui;
  const state = { shot: 0, speaker: null, said: 0, dist: 0, head: new THREE.Vector3(), held: false, factor: 1, power: 1, cinema: false, on: false, target: null, key: '' };
  /** The shot under way: spec of shots.js and what became of it on the spot. */
  let own = null, clock = 0, raised = false;

  const cinematic = cam.cinematic.bind(cam), end = cam.endCinematic.bind(cam);
  cam.cinematic = (shot) => {
    const done = cinematic(shot);
    if (!state.cinema) state.boss = G.script?.stage?.def?.do === 'boss';
    state.shot++; state.cinema = true; leaving = null;
    begin(shot);
    onCut?.(shot);
    return done;
  };
  // Back to play with a cut: a glide out of a close picture would show shoulders and grass while somebody already plays. The last picture of the
  // scene stays until it is clear that no other scene follows, and through a fade to black.
  let leaving = null;
  cam.endCinematic = () => {
    const was = state.cinema, c = G.camera;
    if (was) {
      const next = G.chapter?.script?.[(G.script?.beatIndex ?? -1) + 1];
      leaving = { pos: c.position.clone(), quat: c.quaternion.clone(), fov: c.fov, frames: 3, until: next?.do === 'fade' && next.out ? G.time + (next.dur ?? 1) + 0.1 : 0, boss: state.boss };
      state.cinema = false; state.said = 0; state.speaker = null; own = null; airOfShot(null);
    }
    return end();
  };
  function leave(camera) {
    const l = leaving;
    if (cam.mode === 'cinematic') { leaving = null; return; }
    camera.position.copy(l.pos); camera.quaternion.copy(l.quat);
    if (camera.fov !== l.fov) { camera.fov = l.fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    if (--l.frames > 0 || G.time < l.until) return;
    leaving = null;
    const boss = l.boss && G.player ? G.enemies.find((e) => e.isBoss && e.alive) : null;
    if (boss) cam.yaw = Math.atan2(boss.pos.x - G.player.pos.x, boss.pos.z - G.player.pos.z);       // the fight begins with him in the picture
    cam.fovKick(0.05, 0.1);                                                    // makes the game write its own angle of view again
    cam.snap(); fresh = true;
  }
  let fresh = false;
  const snap = cam.snapBehind?.bind(cam);
  if (snap) cam.snapBehind = (...a) => { const r = snap(...a); post().cut(); return r; };

  const bark = ui.bark.bind(ui);
  ui.bark = (line, ...rest) => { state.speaker = actorOf(line?.who); state.said = performance.now(); return bark(line, ...rest); };

  // ── people ──

  function actorOf(who) {
    if (!who || who === 'narrator') return null;
    if (typeof who === 'object') return who;
    if (who === 'hero') return G.player;
    if (who === 'milo') return G.halfling;
    return G.npcs.find((a) => a.npcId === who || a.id === who) ?? G.enemies.find((e) => e.typeId === who) ?? null;
  }
  const boneOf = (a) => a.visual?.real?.bones?.head ?? a.visual?.sockets?.head;
  /** Middle of the eyes, as they are now. */
  function eyesOf(a, out) {
    const node = boneOf(a), e = node?.matrixWorld?.elements, eye = a.visual?.real?.bones?.eyeL?.position, h = a.height ?? 1.7;
    if (!e) return out.copy(a.pos).setY(a.pos.y + h * 0.92);
    const y = eye?.y ?? h * 0.032, z = eye?.z ?? h * 0.05;
    return out.set(e[12] + e[4] * y + e[8] * z, e[13] + e[5] * y + e[9] * z, e[14] + e[6] * y + e[10] * z);
  }
  /** Where the eyes are when he stands upright: the place of a camera hangs on this, not on a nodding head. */
  function standing(a, out) {
    const tpl = a.visual?.real?.tpl, h = a.height ?? 1.7, y = tpl ? tpl.rest[4].y + (a.visual.real.bones.eyeL?.position.y ?? h * 0.032) : h * 0.92;
    return out.set(a.pos.x, a.pos.y + y * (a.visual?.real?.group.scale.y ?? 1), a.pos.z);
  }

  // ── a shot begins ──

  const TALKS = () => PICTURES[G.chapter?.id]?.TALKS ?? {};
  const ground = (x, z) => G.level?.heightAt?.(x, z) ?? 0;
  /** Which entry of shots.js belongs to what the script does now. */
  function entry(shot) {
    const stage = G.script?.stage, list = G.chapter?.script ?? [];
    const { SCENES, TALKS } = PICTURES[G.chapter?.id] ?? {};
    if (!stage || !SCENES) return null;
    let n = list.indexOf(stage.def);
    if (n < 0) n = (G.chapter.triggers ?? []).find((t) => t.run?.includes(stage.def))?.id ?? n;        // a scene the way sets off
    if (stage.def?.shots) { const scene = SCENES[n]; state.key = `${n}.${stage.i}`; return scene?.shots?.[stage.i] ? { scene, def: scene.shots[stage.i], dur: Math.max(0.1, stage.def.shots[stage.i].dur ?? 3), stage } : null; }
    const talk = G.script.talk, who = talk?.speaker;
    if (!who) return null;
    const at = stage.lines ? stage.lines.findIndex((l, i) => i === talkLine && actorOf(l.who) === who) : -1;
    state.key = `${n}.${at}`;
    const scene = TALKS[n] ?? {}, partner = partnerOf(stage.lines, talkLine, who);
    return { scene, def: there(scene.lines?.[talkLine]) ?? talkShot(who, partner, shot), dur: 9, stage, talk: true, partner };
  }
  /** Pictures of somebody who is not here any more are left out. */
  function there(def) {
    if (!def) return null;
    const cuts = (Array.isArray(def) ? def : [def]).filter((c) => !c.on || actorOf(c.on)?.group);
    return cuts.length ? cuts.map((c, i) => (i ? c : { ...c, at: 0 })) : null;
  }
  let talkLine = 0;
  G.events.on('dialogue:line', ({ index }) => { talkLine = index; });
  // Who gets a farewell lies there until it is said (chapters.js, rest).
  let resting = null;
  G.events.on('boss:end', ({ actor }) => {
    const until = chapterInfo().rest?.[actor?.typeId];
    if (until === undefined || actor.alive !== false) return;
    resting = { actor, until, k: 0 }; actor.corpseTime = Infinity;
  });
  function rest(dt) {
    const { actor, until } = resting;
    resting.k = Math.min(1, resting.k + dt * 0.45); actor.visual?.real?.calm?.(resting.k);
    if (!actor.removed && G.enemies.includes(actor) && G.script.beatIndex <= until) return;
    actor.corpseTime = actor.deadT; resting = null;
  }
  // The runner of the story hears of a new line before this module does: take the number from the source.
  const talk = G.script?.talk, line = talk?.line?.bind(talk);
  if (line) talk.line = (lines, index) => {
    talkLine = index;
    return line(lines, index) || heard(lines[index]?.who, index);
  };
  /** A voice without a body: the picture of this line shows the place it comes from and whoever listens. */
  function heard(who, index) {
    const stage = G.script.stage, def = TALKS()[G.chapter?.script?.indexOf(stage?.def)]?.lines?.[index], milo = G.halfling;
    if (!def || !chapterInfo().voices.includes(who) || !milo?.pos) return false;
    talk.speaker = milo; talk.on = true;
    const { x, y, z } = milo.pos;
    cam.cinematic({ from: [x + 2, y + 1.4, z + 2], lookAt: [x, y + 1, z], dur: 9, ease: 'out' })?.catch?.(() => {});
    return true;
  }

  function partnerOf(lines, index, who) {
    for (let d = 1; d < (lines?.length ?? 0); d++) for (const k of [index + d, index - d]) { const a = actorOf(lines[k]?.who); if (a && a !== who && a.group?.visible !== false) return a; }
    return who === G.player ? G.halfling : G.player;
  }
  /** A box: the game has found a free place at an angle to the line between the two; the same side, but as a film would show it. */
  function talkShot(who, partner, shot) {
    const from = shot.from, ax = facing(who, partner), to = Math.atan2(from[0] - who.pos.x, from[2] - who.pos.z);
    let ang = near180(to - ax) / DEG;
    const big = who.isBoss;
    if (!big) ang = Math.sign(ang || 1) * clamp(Math.abs(ang), who.height > 1.5 ? 18 : 28, 42);
    return big ? { on: who, of: partner, ang, H: 2.6, fov: 40, up: -0.9, x: 0, y: 0.42, push: 0.93, talk: true } : { on: who, of: partner, ang, H: 1.02, fov: 30, up: who.height > 1.5 ? -0.06 : -0.18, x: -Math.sign(ang) * 0.16, y: 0.36, push: 0.95, talk: true };
  }

  /** Direction to the partner; somebody who stands turned away from him only brings his head round so far. */
  function facing(who, partner) {
    const to = Math.atan2(partner.pos.x - who.pos.x, partner.pos.z - who.pos.z), yaw = who.yaw ?? to;
    return yaw + clamp(near180(to - yaw), -45 * DEG, 45 * DEG);
  }
  function begin(shot) {
    state.held = false; state.factor = 1; state.dist = 0; clock = 0;
    own = null;
    const e = entry(shot);
    if (!e) airOfShot(null);
    if (e) {
      const cuts = Array.isArray(e.def) ? e.def : [e.def];
      own = { ...e, cuts, i: -1 }; raised = !e.talk;
      stageScene(e);
      next(0);
    }
    post().cut();
  }

  /** The next picture of this shot (a shot of the chapter may be cut into several). */
  function next(i) {
    const { cuts, dur } = own, c = cuts[i];
    own.i = i; own.c = c; own.t0 = c.at ?? 0; own.t1 = cuts[i + 1]?.at ?? dur;
    own.place = null; own.aim ??= new THREE.Vector3(); own.fresh = true;
    state.held = false; state.dist = 0;
    direct(c);
    if (i) { post().cut(); onCut?.(); }
  }

  /** Camera place of a shot that is told by people. Kept for its whole length, so that nothing swims when somebody steps aside. */
  function placeOf(c) {
    if (c.from) return { from: at3(c.from), to: c.to ? at3(c.to) : null, look: at3(c.look), lookTo: c.lookTo ? at3(c.lookTo) : null, fov: c.fov ?? 40, fovTo: c.fovTo ?? c.fov ?? 40 };
    const who = actorOf(c.on), of = actorOf(c.of);
    if (!who?.group) return null;
    const eyes = (c.lying ? eyesOf : standing)(who, new THREE.Vector3()), fov = c.fov ?? 30, tan = Math.tan(fov * DEG / 2);
    let base = eyes.clone();
    if (c.two) { const b = actorOf(c.two); if (b) base.lerp(standing(b, _a), c.share ?? 0.5); }
    const axis = of && c.talk ? facing(who, of) : of ? Math.atan2(of.pos.x - who.pos.x, of.pos.z - who.pos.z) : c.yaw !== undefined ? c.yaw * DEG : (who.yaw ?? 0) + (c.turn ?? 0) * DEG;
    const side = c.talk || c.turn ? 1 : sideOf(axis);
    const place = (push) => {
      const d = c.H / (2 * tan) * push, out = new THREE.Vector3();
      if (c.over && of) {                                                        // past the shoulder of whoever listens
        const back = Math.hypot(of.pos.x - who.pos.x, of.pos.z - who.pos.z) + (c.back ?? 0.55), off = c.over * side;
        out.set(who.pos.x + Math.sin(axis) * back * push + Math.cos(axis) * off, 0, who.pos.z + Math.cos(axis) * back * push - Math.sin(axis) * off);
        out.y = (c.lens ? standing(of, _a).y : base.y) + (c.up ?? 0);
        return out;
      }
      const a = axis + c.ang * side * DEG, rise = c.up ?? 0, flat = Math.sqrt(Math.max(0.01, d * d - rise * rise));
      return out.set(base.x + Math.sin(a) * flat, base.y + rise, base.z + Math.cos(a) * flat);
    };
    if (c.turn && !c.turned && room(base, place(1)) < 0.95) { const other = placeOf({ ...c, turn: -c.turn, turned: true }); if (!other.tight) return other; }        // a wall on this side: the other one
    const from = place(1), to = place(c.push ?? 1);
    if (c.slide) { const a = axis + (c.ang ?? 0) * side * DEG; to.x += Math.cos(a) * c.slide * side; to.z -= Math.sin(a) * c.slide * side; }
    if (c.lift) to.y += c.lift;
    let wide = c.over ? 2 * Math.atan(c.H / 2 / from.distanceTo(base)) / DEG : fov;
    let tight = false;
    for (const p of [from, to]) {
      p.y = Math.max(p.y, ground(p.x, p.z) + (c.low ?? 0.28));
      const free = room(base, p);
      if (free < 1) { p.lerpVectors(base, p, free); wide = Math.max(wide, 2 * Math.atan(c.H / 2 / p.distanceTo(base)) / DEG); tight = true; }
    }
    return { from, to, fov: Math.min(wide, 62), fovTo: Math.min(wide, 62), who, base, tight };
  }
  const probe = new THREE.PerspectiveCamera();
  /**
   * People stand where the player left them. Of several pictures of the same face take the one in which nobody stands before the lens, nobody
   * else is cut off at the neck and no wall presses the camera into the face; the picture that was asked for wins if all is well.
   */
  function whole(c, aspect, talk) {
    const x = c.x ?? 0, y = c.y ?? 0.34, H = c.H, ang = c.ang ?? 0, top = talk ? 1.02 : 0.86, tries = [c];
    if (talk) {
      const sign = Math.sign(ang || 1), most = Math.max(24, Math.abs(ang));
      for (const a of [ang, -ang, sign * most * 1.6, -sign * most * 1.6, sign * 10, sign * most * 2, -sign * most * 2]) for (const [h, k] of [[1, 1], [0.8, 2]]) tries.push({ ...c, ang: a, H: H * h, x: -Math.sign(a || 1) * Math.abs(x) * k });
    } else tries.push({ ...c, y: y - 0.16 }, { ...c, y: y - 0.28 }, { ...c, x: x * 2.6 }, { ...c, H: H * 1.2, y: y - 0.2 }, { ...c, ang: ang * 0.6 }, { ...c, ang: ang * 1.4 }, { ...c, H: H * 0.8, x: x * 2.6 }, { ...c, x: -x * 1.6 }, { ...c, H: H * 0.72, x: -x * 1.6 });
    if (c.two) for (const k of [1.2, 1.45, 1.75]) tries.push({ ...c, H: H * k }, { ...c, H: H * k, y: y - 0.14 });               // both of them, whatever their height
    let best = c, least = Infinity;
    probe.aspect = aspect;
    for (let i = 0; i < tries.length; i++) {
      const t = tries[i], p = placeOf(t);
      if (!p) return c;
      const far = p.from.distanceTo(p.base), wish = t.H / (2 * Math.tan((t.fov ?? 30) * DEG / 2));
      let bad = i * 0.03 + 2.5 * Math.max(0, 0.9 - far / wish);
      probe.fov = p.fov; probe.position.copy(p.from); probe.updateProjectionMatrix();
      aimAt(probe, p.from, p.base, t.x ?? 0, t.y ?? 0.34, p.fov); probe.updateMatrixWorld();
      for (const a of G.actors ?? []) if (a !== p.who && a.group?.visible !== false && !a.removed && !a.dead) bad += blocks(a, p, far) || (beheaded(a, top) ? 1 : 0);
      if (c.two) for (const a of [p.who, actorOf(c.two)]) if (a?.pos && !within(a, talk ? 0.97 : 0.86)) bad += 1.5;
      if (bad < least - 1e-6) { least = bad; best = t; }
      if (least < 0.03 * (i + 1)) break;
    }
    return best;
  }
  /** Does somebody stand between the lens and the face (3), or so near the lens that a shoulder fills the picture (2)? */
  function blocks(a, p, far) {
    if (a.pos.y + (a.height ?? 1.7) * 1.05 < Math.min(p.from.y, p.base.y) - 0.35) return 0;
    const dx = p.base.x - p.from.x, dz = p.base.z - p.from.z, l = Math.hypot(dx, dz) || 1, ax = a.pos.x - p.from.x, az = a.pos.z - p.from.z;
    const along = (ax * dx + az * dz) / l, off = Math.abs(ax * dz - az * dx) / l, wide = (a.height ?? 1.7) * 0.36;
    if (along < -0.25 || along > l - 0.1) return 0;
    if (off < wide * (0.55 + 0.45 * (1 - along / l)) + 0.05) return 3;
    return off < wide + along * Math.tan(probe.fov * DEG / 2) * probe.aspect * 0.8 && along < l * 0.6 ? 2 : 0;
  }
  /** The whole head of somebody lies in the picture. */
  function within(a, top) { _k.copy(a.pos); _k.y += (a.height ?? 1.7) * 1.03; _k.project(probe); return _k.y < top && _k.y > -0.4 && Math.abs(_k.x) < 0.9; }
  function beheaded(a, top) {
    const h = a.height ?? 1.7;
    _k.copy(a.pos).applyMatrix4(probe.matrixWorldInverse);
    if (_k.z > -0.3 || _k.z < -8) return false;
    const right = _a.setFromMatrixColumn(probe.matrixWorld, 0).multiplyScalar(h * 0.17);
    const body = [0.5, 0.65, 0.8].some((y) => [-1, 0, 1].some((s) => { _b.copy(a.pos).addScaledVector(right, s); _b.y += h * y; _b.project(probe); return Math.abs(_b.x) < 1 && _b.y > -0.35 && _b.y < top; }));
    if (!body) return false;
    _k.copy(a.pos); _k.y += h; _k.project(probe);
    return _k.y > top || Math.abs(_k.x) > 1;
  }
  /** +1 or −1: which way `ang` turns so that the camera stays on its side of the line between two people. */
  function sideOf(axis) {
    const { line, side = 1 } = own.scene ?? {}, a = actorOf(line?.[0]), b = actorOf(line?.[1]);
    if (!a?.pos || !b?.pos) return side;
    own.axis ??= Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
    return (Math.cos(axis - own.axis) < 0 ? -1 : 1) * side;
  }
  const at3 = (p) => new THREE.Vector3(p[0], ground(p[0], p[2]) + p[1], p[2]);
  /** Share of the way from a face to the lens that is free of walls and rocks. */
  function room(a, b) {
    _d.copy(b).sub(a); const long = _d.length(); if (long < 0.2) return 1;
    const hit = G.level?.raycast?.(a, _d.divideScalar(long), long + 0.3);
    return hit ? clamp((hit.dist - 0.3) / long, 0.3, 1) : 1;
  }

  // ── staging: where people stand, whom they face ──

  let lantern = 0;
  const turns = new Map();                        // actor → yaw he turns to
  let stagedAt = null;
  function stageScene(e) {
    const { scene, stage } = e;
    if (stagedAt === stage) return;
    stagedAt = stage; turns.clear();
    for (const [id, p] of Object.entries(scene.places ?? {})) {
      const a = actorOf(id); if (!a?.pos) continue;
      a.pos.x = p[0]; a.pos.z = p[1]; a.pos.y = ground(p[0], p[1]);
      if (a.home) { a.home.x = p[0]; a.home.z = p[1]; } if (a.hold) { a.hold.x = p[0]; a.hold.z = p[1]; }
    }
    if (scene.faces) for (const [id, to] of Object.entries(scene.faces)) face(id, to, true);
  }
  function face(id, to, now) {
    const a = actorOf(id); if (!a?.pos) return;
    let yaw = to;
    if (typeof to !== 'number') { const b = typeof to === 'string' ? actorOf(to)?.pos : { x: to[0], z: to[1] }; if (!b) return; yaw = Math.atan2(b.x - a.pos.x, b.z - a.pos.z); } else yaw = to * DEG;
    turns.set(a, { yaw, now: now ? yaw : a.yaw });
    if (now) { a.yaw = yaw; a._syncVisual?.(); a.visual?.real?.motion?.reset?.(); }
  }
  /** What a shot asks of its people. */
  function direct(c) {
    if (c.talk && c.cutTurn && own.i === 0) { const a = actorOf(c.on), b = actorOf(c.of); if (a?.pos && b?.pos && a !== b) { a.yaw = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z); a._syncVisual?.(); a.visual?.real?.motion?.reset?.(); } }      // whoever begins has turned to the other already
    if (c.faces) for (const [id, to] of Object.entries(c.faces)) face(id, to, own.i === 0 && c.cutTurn);
    if (c.looks) for (const [id, to] of Object.entries(c.looks)) { const m = actorOf(id)?.visual?.real?.motion; if (m) { m.partner = actorOf(to); m.partnerT = own.t1 - own.t0 + 1; } }
    lantern = c.lantern;
    airOfShot(c.air ?? null);
    if (c.act) for (const [id, name] of Object.entries(c.act)) actorOf(id)?.visual?.real?.act?.(name, {});
    if (c.mood) for (const [id, name] of Object.entries(c.mood)) if (actorOf(id)) setMood(actorOf(id), name, 6);
  }
  const hold = (dt) => {
    const milo = G.state === 'cutscene' && lantern && G.halfling?.visual?.real?.motion;
    if (milo) milo.peer = lantern;
    if (G.state !== 'cutscene') { if (turns.size && G.state !== 'paused') turns.clear(); return; }
    for (const [a, t] of turns) {
      if (a.removed || !a.pos || a.walk) { turns.delete(a); continue; }
      t.now += near180(t.yaw - t.now) * (1 - Math.exp(-3.4 * dt));
      a.yaw = t.now; a._syncVisual?.();
    }
  };
  everyFrame.add(hold);

  // ── the picture ──

  const mine = { q: new THREE.Quaternion(), fov: 0, p: new THREE.Vector3() }, base = { q: new THREE.Quaternion(), fov: 50 };
  /** Turn a camera at p so that point `at` lies at (x, y) of the picture (−1…1), horizon level. */
  function aimAt(camera, p, at, x, y_, fov) {
    const y = y_ + (raised ? RAISE : 0);
    const v = Math.tan(fov * DEG / 2), h = v * camera.aspect;
    _d.copy(at).sub(p);
    const flat = Math.hypot(_d.x, _d.z), r = Math.hypot(flat, _d.y);
    // pitch first: the row of the picture the point lies in, then yaw at that row
    let pitch = Math.atan2(_d.y, flat), yaw = Math.atan2(-_d.x, -_d.z);
    for (let i = 0; i < 4; i++) {
      _e.set(pitch, yaw, 0, 'YXZ'); _q.setFromEuler(_e).invert(); _k.copy(_d).applyQuaternion(_q);
      const px = _k.x / -_k.z / h, py = _k.y / -_k.z / v;
      yaw -= (px - x) * h * 0.95; pitch += (py - y) * v * 0.95;
    }
    camera.quaternion.setFromEuler(_e.set(pitch, yaw, 0, 'YXZ'));
    return r;
  }

  function roll(camera, dt) {
    const stage = own.stage, t = own.talk ? clock : stage.t ?? clock;
    while (own.i + 1 < own.cuts.length && t >= (own.cuts[own.i + 1].at ?? 1e9)) next(own.i + 1);
    if (!own.place && own.c.on && !own.c.over && !own.c.turn) own.c = whole(own.c, camera.aspect, !!own.talk);
    const c = own.c, p = own.place ??= placeOf(c);
    if (!p) { own = null; return null; }
    const span = Math.max(0.1, own.t1 - own.t0), e = own.talk ? 1 - Math.exp(-t * 0.32) : c.flow === 'on' ? clamp((t - own.t0) / span, 0, 1) : glide((t - own.t0) / span);
    camera.position.copy(p.from); if (p.to) camera.position.lerp(p.to, e);
    let fov = p.fov + (p.fovTo - p.fov) * e;
    if (p.look) {                                                                  // the land
      _a.copy(p.look); if (p.lookTo) _a.lerp(p.lookTo, e);
      _m.lookAt(camera.position, _a, UP); camera.quaternion.setFromRotationMatrix(_m);
      if (raised) camera.quaternion.multiply(_q.setFromAxisAngle(X, -Math.atan(RAISE * Math.tan(fov * DEG / 2))));
    } else {
      eyesOf(p.who, _h);
      if (c.two) { const b = actorOf(c.two); if (b) _h.lerp(eyesOf(b, _b), c.share ?? 0.5); }
      _b.copy(p.base).lerp(_h, 0.9);
      if (own.fresh) { own.aim.copy(_b); own.fresh = false; own.since = 0; } else { own.since += dt; own.aim.lerp(_b, 1 - Math.exp(-(own.since < 0.35 ? 9 : c.track ?? 1.7) * dt)); }
      aimAt(camera, camera.position, own.aim, c.x ?? 0, c.y ?? 0.34, fov);
    }
    if (c.live !== 0) {                                                             // a hand holds it, barely
      const w = clock + state.shot * 7.3, k = (c.live ?? 1) * 0.0011 * fov / 30;
      camera.quaternion.multiply(_q.setFromEuler(_e.set(k * (Math.sin(w * 0.9) + 0.5 * Math.sin(w * 2.1)), k * (Math.sin(w * 0.7 + 1) + 0.5 * Math.sin(w * 1.7)), 0, 'YXZ')));
    }
    if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    return c;
  }

  /** Depth of a head along the view, or 0 when it is not in the picture. */
  function depthOf(a, camera) {
    if (!a?.group?.visible) return 0;
    eyesOf(a, _h);
    const z = _d.copy(_h).sub(camera.position).dot(_f);
    if (z < 0.3) return 0;
    _h.project(camera);
    return Math.abs(_h.x) < 0.96 && Math.abs(_h.y) < 0.96 ? z : 0;
  }
  const inView = (a, camera) => { camera.updateMatrixWorld(); camera.getWorldDirection(_f); return depthOf(a, camera) > 0; };
  /** Who the picture is about: the speaker when he can be seen, else whoever is nearest to its middle and not far off. */
  function subject(camera, c) {
    const named = c && actorOf(c.focus ?? c.on);
    if (named && depthOf(named, camera)) return named;
    const talk = speakerNow() ?? G.script?.talk?.speaker;
    if (talk && depthOf(talk, camera)) return talk;
    if (state.speaker && depthOf(state.speaker, camera)) return state.speaker;
    let best = null, most = 0;
    for (const a of G.actors) {
      const z = depthOf(a, camera);
      if (!z || z > 14) continue;
      const score = (1.2 - Math.hypot(_h.x * 0.8, _h.y)) / (1 + z * 0.12);
      if (score > most) { most = score; best = a; }
    }
    return best;
  }
  /** Who speaks in this shot (known from its first line on, before the first word). */
  function speakerNow() {
    const stage = G.script?.stage, line = stage?.lines?.[Math.max(0, (stage.li ?? 1) - 1)] ?? stage?.lines?.[0];
    const at = stage?.def?.shots?.[stage.i]?.lookAt;
    return (line && actorOf(line.who)) || (at === 'milo' ? G.halfling : at === 'hero' ? G.player : null);
  }
  /** The shot looks at him, not past him into the land he speaks of. */
  function meant(who) {
    const stage = G.script?.stage, shot = stage?.def?.shots?.[stage.i], at = shot?.lookAtTo ?? shot?.lookAt;
    return !Array.isArray(at) || Math.hypot(at[0] - who.pos.x, at[2] - who.pos.z) < 2.4;
  }

  /** Shots without an entry. Longer lens and a hand that keeps the speaker's head where faces belong; the place of the camera is not touched. */
  function frame(camera, who, dt) {
    if (!camera.quaternion.equals(mine.q)) base.q.copy(camera.quaternion);             // the game has set it anew
    if (camera.fov !== mine.fov) base.fov = camera.fov;
    if (!who) { if (camera.fov !== base.fov) { camera.fov = base.fov; camera.updateProjectionMatrix(); } camera.quaternion.copy(base.q); mine.q.copy(base.q); mine.fov = base.fov; return; }
    eyesOf(who, _h);
    const tall = who.height ?? 1.7, wide = Math.tan((base.fov * Math.PI) / 360), far = _h.distanceTo(camera.position);
    if (!state.held) {
      state.held = true; state.head.copy(_h);
      const want = Math.max(tall * 1.05, (tall * 0.8) / camera.aspect);                 // so much of him is in the picture
      state.factor = Math.min(1, Math.max(TIGHT, want / (2 * far * wide)));
    } else state.head.lerp(_h, 1 - Math.exp(-2.2 * dt));
    _q.copy(base.q).invert();
    _d.copy(state.head).sub(camera.position).applyQuaternion(_q);
    const half = wide * state.factor, x = _d.x / -_d.z / (half * camera.aspect), y = _d.y / -_d.z / half;
    const wx = Math.max(-0.42, Math.min(0.42, x)), wy = Math.max(0.26, Math.min(0.44, y));
    const yaw = Math.atan(wx * half * camera.aspect) - Math.atan(x * half * camera.aspect), pitch = Math.atan(y * half) - Math.atan(wy * half);
    camera.quaternion.copy(base.q).multiply(_q.setFromEuler(_e.set(pitch, yaw, 0, 'YXZ')));
    camera.fov = (Math.atan(half) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    mine.q.copy(camera.quaternion); mine.fov = camera.fov;
  }

  // ── light on the face ──

  const FIRES = /^(brazier|beacon|campfire)$/;
  /** The strongest thing that burns near somebody: Milo's lantern, a bowl, the great fire. */
  function source(who, out) {
    let best = 0;
    const objects = G.level?.objects ?? {};
    for (const id in objects) {
      const o = objects[id];
      if (!FIRES.test(o.type) || !o.state?.lit) continue;
      const big = o.type === 'beacon', d = Math.hypot(o.x - who.pos.x, o.z - who.pos.z), w = (big ? 90 : 9) / (1 + d * d) ;
      if (w > best && d < (big ? 30 : 9)) { best = w; out.set(o.x, (o.y ?? 0) + (big ? 5 : 1.5), o.z); }
    }
    return best;
  }
  /** A soft light near the face, from where light really comes: the fire he stands by, else the open sky on the side of the camera. */
  function light(camera, who, z, c) {
    const k = KEY.uKeyC.value;
    if (!who || z > 9 || c?.key === 0) { k.setScalar(0); return; }
    eyesOf(who, _h);
    const fade = Math.min(1, (9 - z) / 3) * state.power * (typeof c?.key === 'number' ? c.key : 1), fire = source(who, _a);
    const side = c?.keySide ?? (_k.set(Math.sin(who.yaw ?? 0), 0, Math.cos(who.yaw ?? 0)).transformDirection(camera.matrixWorldInverse).x < 0 ? -1 : 1);
    _b.copy(_h).applyMatrix4(camera.matrixWorldInverse);
    if (fire > 0.35) {
      _k.copy(_a).applyMatrix4(camera.matrixWorldInverse).sub(_b).normalize();
      _k.z = Math.max(_k.z, 0.25); _k.y = clamp(_k.y, -0.2, 0.5); _k.normalize().multiplyScalar(1.25);       // it may not come from behind: there the real one does its work
      k.copy(FIRE).multiplyScalar(1.7 * fade * clamp(0.45 + fire * 0.35, 0.5, 1.15));
    } else {
      _k.set(0.75 * side, 0.6, 1.0);
      k.copy(G.halfling === who && (who.lightLevel ?? 0) > 0.5 ? GLOW : SKY).multiplyScalar(1.15 * fade);
    }
    KEY.uKeyAt.value.copy(_b).add(_k);
  }

  return {
    state, eyesOf, get own() { return own; },
    update(dt) {
      if (resting) rest(dt);
      const camera = G.camera, on = cam.mode === 'cinematic';
      if (leaving) leave(camera); else if (fresh) { fresh = false; if (!on) { post().cut(); onCut?.(); } }
      if (!on) { state.on = false; own = null; KEY.uKeyC.value.setScalar(0); if (post().focus?.mine) post().focus = null; return; }
      if (G.state !== 'paused') clock += dt;
      let c = own ? roll(camera, dt) : null;
      if (!c) {
        const talks = speakerNow(), near = talks && meant(talks) && talks.group?.visible !== false && camera.position.distanceTo(eyesOf(talks, _h)) < CLOSE && (state.held || inView(talks, camera));
        frame(camera, near ? talks : null, dt);
      }
      camera.updateMatrixWorld();
      camera.getWorldDirection(_f);
      const who = c?.from && !c.focus ? null : subject(camera, c), z = who ? depthOf(who, camera) : 0;
      state.on = true; state.target = who;
      light(camera, z ? who : null, z, c);
      if (!z || z > 11) { if (post().focus?.mine) post().focus = null; state.dist = 0; return; }       // a view of the land is sharp everywhere
      state.dist = state.dist ? state.dist + (z - state.dist) * Math.min(1, dt * MOVE) : z;
      // The nearer the face, the shorter the sharp part; from about ten metres on the lens closes by itself.
      const f = post().focus?.mine ? post().focus : (post().focus = { mine: true });
      const open = Math.min(1, Math.max(0, (10 - z) / 6)) * (c?.blur ?? 1);
      f.subject = who; f.dist = state.dist; f.deep = (0.16 + z * 0.055) * (c?.deep ?? 1); f.open = open * 0.85; f.near = false;
    },
  };
}
