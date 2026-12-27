// The camera's eye for the story: knows when a shot begins (nothing of the picture before may linger), who is speaking, and
// where the lens is sharp. Works on the game's own shots: the camera stays where they put it, but on whoever speaks a longer lens
// is used, he is held in the upper half of the picture (subtitles lie below), and a soft lamp beside the camera lights his face.
//   const director = createDirector({ post, onCut });  director.update(dt) once per drawn frame, before the picture
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { KEY } from './realMaterials.js';

const _h = new THREE.Vector3(), _f = new THREE.Vector3(), _d = new THREE.Vector3();
const CLOSE = 7, TIGHT = 0.58;           // metres up to which a speaker is brought nearer; the longest lens as a share of the game's
const LAMP = new THREE.Color(1.0, 0.86, 0.70);
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _k = new THREE.Vector3();
const MOVE = 3.2;                       // how fast the lens finds another distance (per second)

export function createDirector({ post, onCut }) {
  const cam = G.cam, ui = G.ui;
  const state = { shot: 0, speaker: null, said: 0, dist: 0, open: 0, factor: 1, head: new THREE.Vector3(), held: false, power: 1.6, cinema: false, on: false, target: null };

  const cinematic = cam.cinematic.bind(cam), end = cam.endCinematic.bind(cam);
  cam.cinematic = (shot) => {
    const done = cinematic(shot);
    state.shot++; state.cinema = true; state.dist = 0; state.held = false; state.factor = 1;
    post().cut();
    onCut?.(shot);
    return done;
  };
  cam.endCinematic = () => { if (state.cinema) { state.cinema = false; state.said = 0; state.speaker = null; } return end(); };
  const snap = cam.snapBehind?.bind(cam);
  if (snap) cam.snapBehind = (...a) => { const r = snap(...a); post().cut(); return r; };

  const bark = ui.bark.bind(ui);
  ui.bark = (line, ...rest) => { state.speaker = actorOf(line?.who); state.said = performance.now(); return bark(line, ...rest); };

  function actorOf(who) {
    if (!who || who === 'narrator') return null;
    if (who === 'hero') return G.player;
    if (who === 'milo') return G.halfling;
    return G.npcs.find((a) => a.npcId === who || a.id === who) ?? G.enemies.find((e) => e.typeId === who) ?? null;
  }
  const headOf = (a, out) => {
    const e = (a.visual?.real?.bones?.head ?? a.visual?.sockets?.head)?.matrixWorld?.elements;
    return e ? out.set(e[12], e[13] + 0.06, e[14]) : out.copy(a.pos).setY(a.pos.y + (a.height ?? 1.7) * 0.9);
  };
  /** Depth of a head along the view, or 0 when it is not in the picture. */
  function depthOf(a, camera) {
    if (!a?.group?.visible) return 0;
    headOf(a, _h);
    const z = _d.copy(_h).sub(camera.position).dot(_f);
    if (z < 0.3) return 0;
    _h.project(camera);
    return Math.abs(_h.x) < 0.96 && Math.abs(_h.y) < 0.96 ? z : 0;
  }
  const inView = (a, camera) => { camera.updateMatrixWorld(); camera.getWorldDirection(_f); return depthOf(a, camera) > 0; };
  /** Who the picture is about: the speaker when he can be seen, else whoever is nearest to its middle and not far off. */
  function subject(camera) {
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
  const mine = { q: new THREE.Quaternion(), fov: 0 }, base = { q: new THREE.Quaternion(), fov: 50 };
  /** Longer lens and a hand that keeps the speaker's head where faces belong. The place of the camera is not touched. */
  function frame(camera, who, dt) {
    if (!camera.quaternion.equals(mine.q)) base.q.copy(camera.quaternion);             // the game has set it anew
    if (camera.fov !== mine.fov) base.fov = camera.fov;
    if (!who) { if (camera.fov !== base.fov) { camera.fov = base.fov; camera.updateProjectionMatrix(); } camera.quaternion.copy(base.q); mine.q.copy(base.q); mine.fov = base.fov; return; }
    headOf(who, _h);
    const tall = who.height ?? 1.7, wide = Math.tan((base.fov * Math.PI) / 360), far = _h.distanceTo(camera.position);
    if (!state.held) {
      state.held = true; state.head.copy(_h);
      const want = Math.max(tall * 1.05, (tall * 0.8) / camera.aspect);                 // so much of him is in the picture
      state.factor = Math.min(1, Math.max(TIGHT, want / (2 * far * wide)));
    } else state.head.lerp(_h, 1 - Math.exp(-2.2 * dt));
    // where the head would be with the game's aim → where it shall be, in angles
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
  /** The lamp: over the shoulder of the camera, on the side the face turns to; weaker the brighter the evening is on him already. */
  function light(camera, who, z) {
    const c = KEY.uKeyC.value;
    if (!who || z > 9) { c.setScalar(0); return; }
    headOf(who, _h);
    const side = _k.set(Math.sin(who.yaw ?? 0), 0, Math.cos(who.yaw ?? 0)).transformDirection(camera.matrixWorldInverse).x < 0 ? -1 : 1;
    KEY.uKeyAt.value.copy(_h).applyMatrix4(camera.matrixWorldInverse).add(_k.set(0.75 * side, 0.55, 1.0));
    c.copy(LAMP).multiplyScalar(state.power * Math.min(1, (9 - z) / 3));
  }

  return {
    state,
    update(dt) {
      const camera = G.camera, on = cam.mode === 'cinematic';
      if (!on) { state.on = false; KEY.uKeyC.value.setScalar(0); if (post().focus?.mine) post().focus = null; return; }
      const talks = speakerNow(), near = talks && meant(talks) && talks.group?.visible !== false && camera.position.distanceTo(headOf(talks, _h)) < CLOSE && (state.held || inView(talks, camera));
      frame(camera, near ? talks : null, dt);
      camera.getWorldDirection(_f);
      camera.updateMatrixWorld();
      const who = subject(camera), z = who ? depthOf(who, camera) : 0;
      state.on = true; state.target = who;
      light(camera, z ? who : null, z);
      if (!z || z > 11) { if (post().focus?.mine) post().focus = null; state.dist = 0; return; }       // a view of the land is sharp everywhere
      state.dist = state.dist ? state.dist + (z - state.dist) * Math.min(1, dt * MOVE) : z;
      // The nearer the face, the shorter the sharp part; from about ten metres on the lens closes by itself.
      const open = Math.min(1, Math.max(0, (10 - z) / 6));
      const f = post().focus?.mine ? post().focus : (post().focus = { mine: true });
      f.subject = who; f.dist = state.dist; f.deep = 0.16 + z * 0.055; f.open = open * 0.85; f.near = false;
    },
  };
}
