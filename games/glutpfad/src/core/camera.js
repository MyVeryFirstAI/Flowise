// Third-person follow camera with collision, lock-on framing, trauma shake, FOV kicks and scripted cinematic
// shots. Drives G.camera (THREE.PerspectiveCamera).
//
// Conventions: yaw 0 looks along +Z, positive yaw turns toward +X (flat forward = (sin yaw, 0, cos yaw)).
// pitch is the orbit elevation: positive = camera above the hero, looking down.
// G.input.look.dx > 0 turns the view right (yaw decreases), look.dy > 0 looks down (pitch increases).
import * as THREE from '../three.js';
import { G } from './ctx.js';
import { clamp, clamp01, lerp, damp, dampAngle, angleDiff, wrapAngle, yawOf, smoothstep, easeInOut, easeOutCubic,
  noise2 } from './util.js';

const CFG = {
  pitchMin: -0.42, pitchMax: 1.12, pitchDefault: 0.27,
  dist: 4.6, distCombat: 5.5, distBoss: 6.3, distLock: 5.2, distAim: 2.9,
  shoulder: 0.55, shoulderAim: 0.95,
  pivotHeight: 0.9,          // fraction of the actor height the camera orbits around
  lookRaise: 0.1,            // the view aims this far above the pivot, so the hero sits below screen centre
  hideBelow: 0.8, showAbove: 1.0,   // boom lengths at which the followed actor is hidden / shown again
  followLambda: 14, followLambdaY: 7,
  lookAhead: 0.22, lookAheadMax: 1.2,
  collisionMargin: 0.3, minDist: 0.55, pullIn: 60, easeOut: 2.2,
  groundClearance: 0.4,
  groundNormal: 0.6, groundBoom: 0.7,   // hits on ground flatter than this keep at least this fraction of the boom
  closeLift: 0.5,            // extra height when the boom is squeezed short, to look over the hero's shoulder
  recentreDelay: 2.2, recentreLambda: 1.15, recentreMinSpeed: 1.2,
  lockYawLambda: 5, lockMaxDist: 28, lockFocusShift: 0.22, lockFocusMax: 2.2,
  fovWide: 50, fovNarrow: 58, fovAim: -7,
  blendBack: 0.9,
  shakeYaw: 0.035, shakePitch: 0.03, shakeRoll: 0.028, shakePos: 0.12, shakeFreq: 21,
  teleportDist: 8,
};

/** Yaw offsets tried by snapBehind, nearest to the wanted direction first. */
const SNAP_OFFSETS = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, Math.PI];

const EASES = {
  linear: (t) => t,
  in: (t) => t * t,
  out: easeOutCubic,
  inOut: easeInOut,
};

function setVec(out, v) {
  if (Array.isArray(v)) out.set(v[0], v[1], v[2]);
  else out.set(v.x, v.y, v.z);
  return out;
}

/**
 * Create the camera controller (`G.cam`). Reads G.camera, G.input, G.level, G.combat lazily every frame, so it can
 * be created before those systems exist.
 */
export function createCameraController() {
  // follow state
  const pivot = new THREE.Vector3();        // smoothed orbit centre
  const lastTargetPos = new THREE.Vector3();
  const ahead = new THREE.Vector3();        // smoothed look-ahead offset
  const lockShift = new THREE.Vector3();    // smoothed focus shift toward the lock target
  let hasPivot = false;
  let dist = CFG.dist;
  let shoulder = CFG.shoulder;
  let colFrac = 1;                          // collision pull-in as a fraction of the desired boom length
  let lift = 0;                             // extra height to stay above terrain
  let lookIdle = 0;
  let aimBlend = 0;
  let bossActive = false;
  let hidden = null;                        // actor group hidden because the camera sits too close

  // shake / fov
  let trauma = 0, traumaDecay = 1, shakeTime = 0;
  let kickAmp = 0, kickDur = 0, kickT = 0;
  let fovNow = 0;

  // cinematic
  const cine = {
    active: false, t: 0, dur: 0, ease: easeInOut, resolve: null,
    fromPos: new THREE.Vector3(), toPos: new THREE.Vector3(), fromLook: new THREE.Vector3(), toLook: new THREE.Vector3(),
  };
  const blend = { t: 1, pos: new THREE.Vector3(), quat: new THREE.Quaternion() };

  // scratch
  const vOrigin = new THREE.Vector3(), vDir = new THREE.Vector3(), vPos = new THREE.Vector3(), vLook = new THREE.Vector3();
  const qFollow = new THREE.Quaternion();

  const cam = {
    yaw: 0,
    pitch: CFG.pitchDefault,
    /** Actor the camera follows. */
    target: null,
    /** Actor currently framed by lock-on, or null. */
    lockTarget: null,
    /** 'follow' | 'cinematic' */
    mode: 'follow',
    /** Current distance between pivot and camera after collision (others may fade the hero when very close). */
    distance: CFG.dist,

    /** Follow this actor ({pos, yaw, height}); snaps behind it. */
    setTarget(actor) {
      unhide();
      cam.target = actor ?? null;
      if (actor) cam.snapBehind();
    },

    /** Place the camera straight behind the followed actor without any smoothing. */
    snapBehind() {
      const t = cam.target;
      cam.pitch = CFG.pitchDefault;
      if (t) cam.yaw = freeYaw(t, wrapAngle(t.yaw ?? 0));
      cam.snap();
    },

    /** Drop all smoothing (after teleports): the next update starts exactly at the target. */
    snap() {
      hasPivot = false;
      colFrac = 1; lift = 0; lookIdle = 0;
      ahead.set(0, 0, 0); lockShift.set(0, 0, 0);
      blend.t = 1;
    },

    /**
     * Add screen shake (trauma model).
     * @param {number} strength 0..1 (0.25 light hit, 0.6 heavy hit, 1 explosion)
     * @param {number} dur seconds until it has faded
     */
    shake(strength = 0.4, dur = 0.3) {
      const s = clamp01(strength);
      if (s <= 0) return;
      const decay = s / Math.max(dur, 0.05);
      if (s >= trauma) { trauma = s; traumaDecay = decay; } else traumaDecay = Math.min(traumaDecay, decay);
    },

    /** Widen (positive) or narrow (negative) the field of view by `deg`, easing back over `dur` seconds. */
    fovKick(deg = 6, dur = 0.35) {
      const remaining = kickAmp * kickFalloff();
      if (Math.abs(deg) < Math.abs(remaining)) return;
      kickAmp = deg; kickDur = Math.max(dur, 0.05); kickT = 0;
    },

    /** Frame `actor` together with the hero; null releases. Emits 'lock:changed' {target}. */
    lockOn(actor) {
      const next = actor ?? null;
      if (next === cam.lockTarget) return;
      cam.lockTarget = next;
      G.events.emit('lock:changed', { target: next });
    },

    /**
     * Scripted shot. The camera leaves follow mode and stays on the last frame until the next shot or
     * endCinematic(). Positions are absolute world coordinates ([x,y,z] or {x,y,z}).
     * @param {{from:number[], lookAt:number[], to?:number[], lookAtTo?:number[], dur?:number, ease?:string|Function}} shot
     * @returns {Promise<void>} resolves when the move has finished (or was cut short)
     */
    cinematic(shot) {
      finishShot();
      setVec(cine.fromPos, shot.from);
      setVec(cine.toPos, shot.to ?? shot.from);
      setVec(cine.fromLook, shot.lookAt);
      setVec(cine.toLook, shot.lookAtTo ?? shot.lookAt);
      cine.ease = typeof shot.ease === 'function' ? shot.ease : (EASES[shot.ease] ?? easeInOut);
      cine.dur = Math.max(0, shot.dur ?? 0);
      cine.t = 0;
      cine.active = true;
      unhide();
      cam.mode = 'cinematic';
      blend.t = 1;
      applyCinematic(0);
      if (cine.dur === 0) return Promise.resolve();
      return new Promise((resolve) => { cine.resolve = resolve; });
    },

    /** Leave cinematic mode and blend smoothly back to the follow camera. */
    endCinematic() {
      finishShot();
      if (!cine.active) return;
      cine.active = false;
      cam.mode = 'follow';
      const camera = G.camera;
      if (camera) {
        blend.pos.copy(camera.position);
        blend.quat.copy(camera.quaternion);
        blend.t = 0;
      }
      hasPivot = false;           // the party may have been moved during the scene
      colFrac = 1; lift = 0;
    },

    /** Flat (XZ) forward direction of the follow camera. */
    forward(out = new THREE.Vector3()) {
      return out.set(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
    },

    /** Flat (XZ) right direction of the follow camera: worldMove = forward * move.y + right * move.x. */
    right(out = new THREE.Vector3()) {
      return out.set(-Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
    },

    /** Actual 3D view direction (including pitch) — use it for aimed shots. */
    aimDir(out = new THREE.Vector3()) {
      const camera = G.camera;
      if (camera) return camera.getWorldDirection(out);
      const cp = Math.cos(cam.pitch);
      return out.set(Math.sin(cam.yaw) * cp, -Math.sin(cam.pitch), Math.cos(cam.yaw) * cp);
    },

    /** Advance the camera. Call after all actors have moved. */
    update(dt) {
      const camera = G.camera;
      if (!camera) return;
      if (cine.active) updateCinematic(dt);
      else updateFollow(camera, dt);
      applyShake(camera, dt);
      applyFov(camera, dt);
    },

    /** Remove event subscriptions. */
    dispose() {
      for (const off of subscriptions) off();
      subscriptions.length = 0;
      finishShot();
    },
  };

  const subscriptions = [
    G.events.on('boss:start', () => { bossActive = true; }),
    G.events.on('boss:end', () => { bossActive = false; }),
    G.events.on('chapter:loaded', () => { bossActive = false; cam.lockOn(null); }),
    G.events.on('actor:died', ({ actor } = {}) => { if (actor && actor === cam.lockTarget) cam.lockOn(null); }),
  ];

  // ---------------------------------------------------------------------------------------------- follow

  /**
   * View direction for a fresh start (spawn, checkpoint, teleport): `want` when the boom has room there, else the
   * nearest direction that has — a hero placed with the back to a tower must not start with the camera in the wall.
   */
  function freeYaw(t, want) {
    const level = G.level;
    if (!level?.raycast || !t.pos) return want;
    const cp = Math.cos(CFG.pitchDefault), sp = Math.sin(CFG.pitchDefault);
    vOrigin.set(t.pos.x, t.pos.y + (t.height ?? 1.8) * CFG.pivotHeight, t.pos.z);
    let best = want, bestFree = -1;
    for (let i = 0; i < SNAP_OFFSETS.length; i++) {
      const yaw = wrapAngle(want + SNAP_OFFSETS[i]);
      vDir.set(-Math.sin(yaw) * cp, sp, -Math.cos(yaw) * cp);
      const hit = level.raycast(vOrigin, vDir, CFG.dist + CFG.collisionMargin);
      const free = hit ? hit.dist : CFG.dist + CFG.collisionMargin;
      if (free >= CFG.dist) return yaw;
      if (free > bestFree + 0.4) { bestFree = free; best = yaw; }
    }
    return best;
  }

  function unhide() {
    if (hidden) { hidden.visible = true; hidden = null; }
  }

  function isAiming(t) {
    // The ranger narrows the view while drawing/aiming; block is her aim action.
    const classId = t.classDef?.id ?? (t.isPlayer ? G.profile?.classId : null);
    if (classId !== 'elf') return false;
    return t.state === 'block' || t.state === 'aim' || t.aiming === true || (t.isPlayer && !!G.input?.held('block'));
  }

  function validateLock(t) {
    const lt = cam.lockTarget;
    if (!lt) return null;
    const gone = lt.alive === false || (G.actors.length > 0 && !G.actors.includes(lt));
    const dx = lt.pos.x - t.pos.x, dz = lt.pos.z - t.pos.z;
    if (gone || dx * dx + dz * dz > CFG.lockMaxDist * CFG.lockMaxDist) { cam.lockOn(null); return null; }
    return lt;
  }

  function updateFollow(camera, dt) {
    const t = cam.target;
    if (!t) return;
    const tp = t.pos;
    const height = t.height ?? 1.8;

    // --- look input
    const look = G.state === 'playing' ? G.input?.look : null;
    const ldx = look?.dx ?? 0, ldy = look?.dy ?? 0;
    if (ldx !== 0 || ldy !== 0) lookIdle = 0; else lookIdle += dt;
    cam.yaw = wrapAngle(cam.yaw - ldx);
    cam.pitch = clamp(cam.pitch + ldy, CFG.pitchMin, CFG.pitchMax);

    // --- target motion (from position deltas: works for every kind of actor)
    let vx = 0, vz = 0;
    if (!hasPivot || tp.distanceToSquared(lastTargetPos) > CFG.teleportDist * CFG.teleportDist) {
      pivot.set(tp.x, tp.y + height * CFG.pivotHeight, tp.z);
      ahead.set(0, 0, 0); lockShift.set(0, 0, 0);
      colFrac = 1; lift = 0;
      hasPivot = true;
    } else if (dt > 1e-5) {
      vx = (tp.x - lastTargetPos.x) / dt;
      vz = (tp.z - lastTargetPos.z) / dt;
    }
    lastTargetPos.copy(tp);
    const speed = Math.hypot(vx, vz);

    // --- lock-on framing / gentle auto-recentre
    const lt = validateLock(t);
    let sep = 0;
    if (lt) {
      const dx = lt.pos.x - tp.x, dz = lt.pos.z - tp.z;
      sep = Math.hypot(dx, dz);
      if (sep > 0.3) cam.yaw = dampAngle(cam.yaw, yawOf(dx, dz), CFG.lockYawLambda, dt);
      if (lookIdle > 1) cam.pitch = damp(cam.pitch, CFG.pitchDefault, 1.2, dt);
      const shift = Math.min(sep * CFG.lockFocusShift, CFG.lockFocusMax) / Math.max(sep, 0.001);
      lockShift.x = damp(lockShift.x, dx * shift, 3, dt);
      lockShift.z = damp(lockShift.z, dz * shift, 3, dt);
    } else {
      lockShift.x = damp(lockShift.x, 0, 3, dt);
      lockShift.z = damp(lockShift.z, 0, 3, dt);
      if (G.input?.isTouch && lookIdle > CFG.recentreDelay && speed > CFG.recentreMinSpeed) {
        // Swing behind the direction of travel, but never when the hero runs toward the camera.
        const heading = yawOf(vx, vz);
        const off = Math.abs(angleDiff(cam.yaw, heading));
        const weight = 1 - smoothstep(1.75, 2.6, off);
        cam.yaw = dampAngle(cam.yaw, heading, CFG.recentreLambda * weight, dt);
        cam.pitch = damp(cam.pitch, CFG.pitchDefault, 0.5 * weight, dt);
      }
    }

    // --- smoothed pivot with look-ahead
    const aheadLen = Math.min(speed * CFG.lookAhead, CFG.lookAheadMax);
    const aheadScale = speed > 0.01 ? aheadLen / speed : 0;
    ahead.x = damp(ahead.x, vx * aheadScale, 2.5, dt);
    ahead.z = damp(ahead.z, vz * aheadScale, 2.5, dt);
    pivot.x = damp(pivot.x, tp.x, CFG.followLambda, dt);
    pivot.z = damp(pivot.z, tp.z, CFG.followLambda, dt);
    pivot.y = damp(pivot.y, tp.y + height * CFG.pivotHeight, CFG.followLambdaY, dt);

    // --- boom length and shoulder by state
    const aiming = isAiming(t);
    aimBlend = damp(aimBlend, aiming ? 1 : 0, 7, dt);
    let wantDist = CFG.dist;
    if (aiming) wantDist = CFG.distAim;
    else if (lt) wantDist = CFG.distLock + Math.min(sep * 0.12, 1.6);
    else if (bossActive) wantDist = CFG.distBoss;
    else if (G.combat?.inCombat) wantDist = CFG.distCombat;
    dist = damp(dist, wantDist, aiming ? 7 : 2.4, dt);
    shoulder = lerp(CFG.shoulder, CFG.shoulderAim, aimBlend);

    // --- desired camera position on the orbit
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    const sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
    const rx = -cy, rz = sy;                                   // flat right vector
    vOrigin.set(pivot.x + ahead.x, pivot.y, pivot.z + ahead.z);
    vPos.set(vOrigin.x + rx * shoulder - sy * cp * dist, vOrigin.y + sp * dist, vOrigin.z + rz * shoulder - cy * cp * dist);

    // --- collision: one ray from the pivot to the camera; pull in fast, ease back out slowly
    vDir.subVectors(vPos, vOrigin);
    const boom = vDir.length();
    vDir.multiplyScalar(1 / boom);
    const level = G.level;
    let allowed = 1;
    const hit = level?.raycast ? level.raycast(vOrigin, vDir, boom + CFG.collisionMargin) : null;
    if (hit) {
      allowed = clamp((hit.dist - CFG.collisionMargin) / boom, CFG.minDist / boom, 1);
      // Gently rising ground behind the hero: ride up over it (terrain lift below) instead of zooming into the hero.
      if (hit.normal && hit.normal.y > CFG.groundNormal) allowed = Math.max(allowed, CFG.groundBoom);
    }
    colFrac = damp(colFrac, allowed, allowed < colFrac ? CFG.pullIn : CFG.easeOut, dt);
    if (allowed < colFrac && colFrac - allowed < 0.02) colFrac = allowed;
    vPos.copy(vOrigin).addScaledVector(vDir, boom * colFrac);
    cam.distance = boom * colFrac;
    // A boom squeezed against a wall would put the camera inside the hero: hide the model instead of showing its insides.
    const body = t.group;
    if (body) {
      if (body.visible && cam.distance < CFG.hideBelow) { body.visible = false; hidden = body; }
      else if (hidden === body && cam.distance > CFG.showAbove) { body.visible = true; hidden = null; }
    }
    const close = 1 - smoothstep(0.7, 2.4, cam.distance);
    vPos.y += close * CFG.closeLift;

    // --- stay above the terrain
    if (level?.heightAt) {
      const ground = level.heightAt(vPos.x, vPos.z);
      const need = Number.isFinite(ground) ? Math.max(0, ground + CFG.groundClearance - vPos.y) : 0;
      lift = need > lift ? need : damp(lift, need, 4, dt);
      vPos.y += lift;
    }

    // --- orientation: aim slightly above the pivot on the shoulder side
    // (the lock-on shift moves only the point looked at: the boom stays anchored to the hero, who must stay in frame)
    vLook.set(vOrigin.x + lockShift.x + rx * shoulder, vOrigin.y + CFG.lookRaise + close * CFG.closeLift * 0.4,
      vOrigin.z + lockShift.z + rz * shoulder);
    camera.position.copy(vPos);
    camera.lookAt(vLook);

    // --- blend back from a cinematic shot
    if (blend.t < 1) {
      blend.t = Math.min(1, blend.t + dt / CFG.blendBack);
      const e = easeInOut(blend.t);
      qFollow.copy(camera.quaternion);
      camera.position.lerpVectors(blend.pos, vPos, e);
      camera.quaternion.slerpQuaternions(blend.quat, qFollow, e);
    }
  }

  // ---------------------------------------------------------------------------------------------- cinematic

  function finishShot() {
    const resolve = cine.resolve;
    cine.resolve = null;
    if (resolve) resolve();
  }

  function applyCinematic(e) {
    const camera = G.camera;
    if (!camera) return;
    camera.position.lerpVectors(cine.fromPos, cine.toPos, e);
    vLook.lerpVectors(cine.fromLook, cine.toLook, e);
    camera.lookAt(vLook);
  }

  function updateCinematic(dt) {
    if (cine.t < cine.dur) {
      cine.t = Math.min(cine.dur, cine.t + dt);
      applyCinematic(cine.ease(cine.t / cine.dur));
      if (cine.t >= cine.dur) finishShot();
    } else {
      applyCinematic(1);        // hold the last frame (shake is re-applied on top every frame)
    }
  }

  // ---------------------------------------------------------------------------------------------- shake / fov

  function applyShake(camera, dt) {
    if (trauma <= 0) return;
    shakeTime += dt;
    const amount = trauma * trauma;
    const t = shakeTime * CFG.shakeFreq;
    const n1 = noise2(t, 3.7, 11) * 2 - 1, n2 = noise2(t, 9.1, 23) * 2 - 1, n3 = noise2(t, 17.3, 37) * 2 - 1;
    const n4 = noise2(t, 29.9, 41) * 2 - 1, n5 = noise2(t, 41.3, 53) * 2 - 1;
    camera.rotateY(CFG.shakeYaw * amount * n1);
    camera.rotateX(CFG.shakePitch * amount * n2);
    camera.rotateZ(CFG.shakeRoll * amount * n3);
    camera.translateX(CFG.shakePos * amount * n4);
    camera.translateY(CFG.shakePos * amount * n5);
    trauma = Math.max(0, trauma - traumaDecay * dt);
  }

  function kickFalloff() {
    if (kickDur <= 0) return 0;
    const r = 1 - clamp01(kickT / kickDur);
    return r * r;
  }

  function applyFov(camera, dt) {
    // Wide phones get a narrower vertical FOV (cinematic, and the horizontal view stays sane).
    const base = lerp(CFG.fovNarrow, CFG.fovWide, smoothstep(1.4, 2.0, camera.aspect || 1.78));
    let kick = 0;
    if (kickAmp !== 0) {
      kickT += dt;
      kick = kickAmp * kickFalloff();
      if (kickT >= kickDur) kickAmp = 0;
    }
    const want = base + (cine.active ? 0 : CFG.fovAim * aimBlend) + kick;
    if (Math.abs(want - fovNow) > 0.01) {
      fovNow = want;
      camera.fov = want;
      camera.updateProjectionMatrix();
    }
  }

  return cam;
}
