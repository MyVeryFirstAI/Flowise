// "Nahaufnahme": the world holds still, everybody breathes, and the camera circles Kael → Milo → a Fahlwicht. It starts at the
// face and draws back to the whole figure and again. Dragging turns by hand, a tap goes on.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';

const NAMES = ['Kael', 'Milo', 'Fahlwicht'];
const SWING = 1.05;                 // radians to either side of the face
const FACE_TIME = 9, BODY_TIME = 9;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);

/** @param {{onShow:(name:string) => void, onEnd:() => void, focus?:(f:object|null) => void, foe:() => object|null}} host `foe` finds (or makes) a Fahlwicht to look at */
export function createCloseup(host) {
  const head = new THREE.Vector3(), aim = new THREE.Vector3(), eye = new THREE.Vector3(), dir = new THREE.Vector3(), centre = new THREE.Vector3();
  let i = 0, t = 0, subject = null, zoom = null, pull = 0, hand = 0, tilt = 0, handT = 0, fov = 40, seen = false;

  const cast = () => (i === 0 ? G.player : i === 1 ? G.halfling : host.foe());

  /** Everybody else near the camera steps out of the picture. Only their meshes: a light that goes out would cost new shaders. */
  const away = new Map();
  function show(a, on) {
    if (on !== away.has(a)) return;
    if (on) { for (const [o, mask] of away.get(a)) o.layers.mask = mask; away.delete(a); } else {
      const list = [];
      a.group?.traverse((o) => { if ((o.isMesh || o.isSprite || o.isPoints) && o.layers.mask) { list.push([o, o.layers.mask]); o.layers.mask = 0; } });
      if (a === G.halfling) { const halo = G.scene.getObjectByName('lanternHalo'); if (halo?.layers.mask) { list.push([halo, halo.layers.mask]); halo.layers.mask = 0; } }
      away.set(a, list);
    }
    if (a.group) a.group.userData.away = !on;
  }
  function clearView(eye) {
    for (const a of G.actors) if (a.group) show(a, a === subject || Math.hypot(a.pos.x - eye.x, a.pos.z - eye.z) > 14);
  }

  function take() {
    subject?.visual?.real && (subject.visual.real.lookAt = null);
    subject = cast();
    t = 0; hand = 0; tilt = 0; handT = 0; seen = false;
    if (!subject) return false;
    host.onShow(NAMES[i]);
    for (const a of G.actors) if (a.alive) { a.anim?.setMoveBlend?.(0); a.anim?.play?.('idle', { fade: 0.3, loop: true }); }
    return true;
  }

  const api = {
    active: false,
    get name() { return NAMES[i]; },
    get subject() { return subject; },

    start(index = 0) {
      i = index; zoom = null; pull = 0;
      if (!take()) return;
      api.active = true;
      fov = G.camera.fov;
      G.input.setEnabled(false);
      G.cam.mode = 'closeup';
    },

    /** The next figure. @returns {boolean} false when the tour is over */
    next() {
      while (++i < NAMES.length) if (take()) return true;
      api.stop();
      return false;
    },

    stop() {
      if (!api.active) return;
      api.active = false;
      if (subject?.visual?.real) subject.visual.real.lookAt = null;
      subject = null;
      api.reveal();
      for (const a of G.actors) if (a.alive) a._clip = null;          // the game chooses its clips anew
      G.input.setEnabled(true);
      G.cam.mode = 'follow';
      if (host.focus) host.focus(null);
      G.camera.fov = fov; G.camera.updateProjectionMatrix();
      host.onEnd();
    },

    /** Bring everybody back into the picture (also before the look changes). */
    reveal() { for (const a of [...away.keys()]) show(a, true); },

    /** Hold the face or the whole figure; the next call lets the camera decide again. */
    toggleZoom() { zoom = zoom === null ? (pull > 0.5 ? 0 : 1) : zoom === 0 ? 1 : 0; return zoom; },
    /** The whole figure at once (split picture: heads of the two looks do not lie at the same height). */
    whole() { zoom = 1; pull = 1; api.frame(0); G.camera.updateMatrixWorld(); },
    /** Set by hand (tools): angle around the figure, 0 = straight at the face, 1 = whole figure. */
    pose(angle, whole = 0, up = 0) { hand = angle; tilt = up; handT = 1e9; zoom = whole; pull = whole; },
    drag(dx, dy) { if (handT <= 0) hand = Math.sin(t * 0.22) * SWING; hand -= dx * 0.008; tilt = clamp(tilt + dy * 0.004, -0.5, 0.9); handT = 6; },

    /** One frame instead of the game's: no brains, no blows, only idle figures and the weather. */
    frame(dt) {
      G.input.update(dt); G.input.endFrame();
      if (!subject || subject.removed) { api.stop(); return; }
      t += dt;
      for (const a of G.actors) if (a.anim && !a.removed) a.anim.update(dt);
      G.level.update(dt); G.fx.update(dt); G.sky.update(dt, subject.pos); G.weather.update(dt, subject.pos);
      G.ui.update(dt); G.audio.update(dt);

      const cycle = FACE_TIME + BODY_TIME, want = zoom ?? (t % cycle > FACE_TIME ? 1 : 0);
      pull += (want - pull) * (1 - Math.exp(-1.6 * dt));
      if (handT > 0) handT -= dt;
      const auto = Math.sin(t * 0.22) * SWING, angle = subject.yaw + (handT > 0 || Math.abs(hand) > 0 && zoom !== null ? hand : (hand += (auto - hand) * (1 - Math.exp(-1.5 * dt))));
      const node = subject.visual?.real?.active ? subject.visual.real.bones.head : subject.rig?.bones?.head;
      const size = subject.height ?? 1.7, k = ease(clamp(pull, 0, 1));
      if (node) { head.setFromMatrixPosition(node.matrixWorld); head.y += size * 0.016; } else head.set(subject.pos.x, subject.pos.y + size * 0.9, subject.pos.z);
      if (!seen) { centre.copy(head); seen = true; } else centre.lerp(head, 1 - Math.exp(-4 * dt));
      const near = 0.28 + size * 0.225, far = 0.9 + size * 1.5, r = near + (far - near) * k;
      aim.copy(centre); aim.y += (subject.pos.y + size * 0.55 - centre.y) * k; aim.x += (subject.pos.x - centre.x) * k; aim.z += (subject.pos.z - centre.z) * k;
      dir.set(Math.sin(angle), 0.06 + 0.1 * k + tilt, Math.cos(angle)).normalize();
      const hit = G.level.raycast(aim, dir, r + 0.2);
      eye.copy(aim).addScaledVector(dir, hit ? Math.max(0.35, hit.dist - 0.2) : r);
      eye.y = Math.max(eye.y, G.level.heightAt(eye.x, eye.z) + 0.12);
      clearView(eye);
      const cam = G.camera, wide = 34 + 8 * k;
      cam.position.copy(eye);
      cam.lookAt(aim);
      if (Math.abs(cam.fov - wide) > 0.01) { cam.fov = wide; cam.updateProjectionMatrix(); }
      // the lens rests on the eyes; the closer it is, the sooner everything behind them melts away
      const dist = eye.distanceTo(centre);
      host.focus?.({ subject, dist: Math.max(0.25, dist - size * 0.03), deep: size * (0.085 + 0.42 * k), open: 1.15 - 0.72 * k, near: k < 0.35 });
      if (subject.visual?.real) subject.visual.real.lookAt = Math.cos(angle - subject.yaw) > 0.35 ? cam.position : null;
    },
  };
  return api;
}
