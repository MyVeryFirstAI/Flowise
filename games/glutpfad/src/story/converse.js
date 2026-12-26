// Conversations in a dialogue box: the speaker is shown from the front at the listener's side, both turn to each other and
// keep breathing while the world stands still. Whoever cannot be shown (absent, walled in, too far away) leaves the picture
// to the follow camera, which only turns toward the voice (see ScriptRunner.onLine).
import { G } from '../core/ctx.js';
import { clamp, dampAngle, yawOf } from '../core/util.js';

/** Speakers further away from the hero than this are voices, not partners (m); bosses announce themselves from afar. */
const RANGE = 16, BOSS_RANGE = 45;
/** Camera angles off the line between the two, tried in this order on the side in use, then on the other one (rad). */
const ANGLES = [0.6, 0.85, 0.38, 1.15];
/** Free space the camera needs behind it, and the width of the view that nobody else may stand in (m). */
const MARGIN = 0.35, CLEAR = 0.55;
/** Fires close to the picture would fill it with glare; the camera keeps this far away from them (m). */
const FIRES = { campfire: 1.5, brazier: 1.1, torch: 0.7 };
/** The shot creeps this share of the way toward the speaker, so the picture is never quite still. */
const PUSH = 0.07, PUSH_TIME = 9;
/** Clips that are kept while somebody talks; everybody else stands. */
const KEEP = new Set(['crouch', 'down', 'sit', 'revive', 'kneel']);
/** … and whoever lies or sits does not turn either. */
const FIXED = new Set(['down', 'sit', 'kneel']);

const head = { x: 0, y: 0, z: 0 }, dir = { x: 0, y: 0, z: 0 };

/** The actor behind a speaker id, or null for narrators and voices. */
function actorOf(R, who) {
  if (!who || who === 'narrator') return null;
  if (who === 'hero') return G.player;
  if (who === 'milo') return G.halfling;
  return R.npc(who) ?? G.enemies?.find((e) => e.isBoss && e.alive && e.typeId === who) ?? null;
}

const present = (a) => !!a?.pos && a.alive !== false && a.group?.visible !== false;
const flat = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);

/** Whether another actor stands between the camera (cx,cz) and the speaker, or right in front of the lens. */
function crowded(speaker, cx, cz) {
  const dx = cx - speaker.pos.x, dz = cz - speaker.pos.z, len2 = dx * dx + dz * dz || 1;
  for (const a of [G.player, G.halfling, ...G.npcs, ...G.enemies]) {
    if (!present(a) || a === speaker) continue;
    const ax = a.pos.x - speaker.pos.x, az = a.pos.z - speaker.pos.z, t = clamp((ax * dx + az * dz) / len2, 0, 1);
    if (t > 0.05 && Math.hypot(ax - dx * t, az - dz * t) < CLEAR + (a.radius ?? 0.4) * 0.6) return true;
  }
  const objects = G.level?.objects;
  for (const id in objects) {
    const o = objects[id], r = FIRES[o.type];
    if (!r) continue;
    const ox = o.x - speaker.pos.x, oz = o.z - speaker.pos.z, t = clamp((ox * dx + oz * dz) / len2, 0, 1);
    if (t > 0.3 && Math.hypot(ox - dx * t, oz - dz * t) < r) return true;
  }
  return false;
}

/** Shot of one speaker looking along `yaw`, or null when the camera finds no free place. */
function frame(speaker, yaw, side) {
  const h = speaker.height ?? 1.7, L = G.level, p = speaker.pos;
  const reach = 1.35 + h * 0.95, eye = h * (h > 2.2 ? 0.62 : 0.86);
  head.x = p.x; head.y = p.y + h * 0.8; head.z = p.z;
  for (const s of [side, -side]) for (const angle of ANGLES) {
    const a = yaw + s * angle, cx = p.x + Math.sin(a) * reach, cz = p.z + Math.cos(a) * reach;
    const ground = L?.heightAt?.(cx, cz) ?? p.y, cy = Math.max(p.y + eye, ground + 0.6);
    if (cy > p.y + h + 0.9 || crowded(speaker, cx, cz)) continue;
    dir.x = cx - head.x; dir.y = cy - head.y; dir.z = cz - head.z;
    const len = Math.hypot(dir.x, dir.y, dir.z);
    if (L?.raycast?.(head, dir, len + MARGIN)) continue;
    // Aim beside and below the face: it stands in the upper part of the picture, above the dialogue box.
    const lookAt = [p.x, p.y + h * 0.56, p.z];
    const to = [cx + (p.x - cx) * PUSH, cy + (lookAt[1] - cy) * PUSH, cz + (p.z - cz) * PUSH];
    return { side: s, from: [cx, cy, cz], to, lookAt };
  }
  return null;
}

/** Runs the pictures of one dialogue box after the other; owned by the script runner. */
export class Conversation {
  constructor(runner) { this.R = runner; this.on = false; this.side = 1; this.turns = new Map(); this.posed = new Set(); this.speaker = null; }

  /**
   * Line `index` of `lines` begins.
   * @returns {boolean} false when it is up to the follow camera
   */
  line(lines, index) {
    const R = this.R, speaker = actorOf(R, lines[index]?.who), hero = G.player;
    if (!speaker && this.on && lines[index]?.who === 'narrator') return true;      // the narrator talks over the running shot
    if (!present(speaker) || !hero || flat(speaker, hero) > (speaker.isBoss ? BOSS_RANGE : RANGE)) { this.release(); return false; }
    let partner = null;
    for (let d = 1; d < lines.length && !partner; d++) {
      for (const k of [index + d, index - d]) {
        const a = actorOf(R, lines[k]?.who);
        if (!partner && a !== speaker && present(a)) partner = a;
      }
    }
    partner ??= speaker === hero ? G.halfling : hero;
    const apart = present(partner) && partner !== speaker ? flat(speaker, partner) : 0;
    const yaw = apart > 0.3 && !FIXED.has(speaker._clip) ? yawOf(partner.pos.x - speaker.pos.x, partner.pos.z - speaker.pos.z) : speaker.yaw;
    const shot = frame(speaker, yaw, this.side);
    if (!shot) { this.release(); return false; }
    this.side = -shot.side;                       // the partner is seen from the same side of the line between the two
    this.turns.set(speaker, yaw);
    if (apart > 0.3 && apart < RANGE) this.turns.set(partner, yaw + Math.PI);
    this.speaker = speaker;
    this.on = true;
    G.cam?.cinematic?.({ from: shot.from, to: shot.to, lookAt: shot.lookAt, dur: PUSH_TIME, ease: 'out' })?.catch?.(() => {});
    return true;
  }

  /** Nobody talks with a drawn weapon: the hero puts his away for talks and cutscenes and takes it out again for play. */
  sheathe() {
    const hero = G.player, state = G.state;
    if (!hero?.visual?.stowWeapon || (state !== 'dialogue' && state !== 'cutscene' && state !== 'playing')) return;
    const away = state !== 'playing';
    if ((hero.sheathed ?? false) === away) return;
    hero.sheathed = away;
    for (const name in hero.visual.weapons) hero.visual.stowWeapon(name, away);
  }

  /** Keep the people alive while a box is open (the simulation stands still). */
  update(dt) {
    const hero = G.player;
    if (!hero) return;
    for (const a of [hero, G.halfling, ...G.npcs]) {
      if (!present(a) || !a.anim || a.downed || flat(a, hero) > RANGE + 6) continue;
      if (!this.posed.has(a)) {
        this.posed.add(a);
        a.anim.setMoveBlend?.(0, 0);
        if (!KEEP.has(a._clip)) a.anim.play('idle', { fade: 0.25, loop: true });
      }
      const yaw = this.turns.get(a);
      if (yaw !== undefined && !FIXED.has(a._clip)) a.yaw = dampAngle(a.yaw, yaw, 7, dt);
      a._syncVisual();
      a.anim.update(dt);
    }
    for (const [a, yaw] of this.turns) {                     // a boss keeps his stance and only turns
      if (!a.isBoss || !a.alive) continue;
      a.yaw = dampAngle(a.yaw, yaw, 5, dt);
      a._syncVisual();
      a.anim?.update(dt);
    }
  }

  /** Hand the picture back to the follow camera. */
  release() {
    if (this.on) G.cam?.endCinematic?.();
    this.on = false; this.speaker = null;
  }

  /** The box is closed for good. With `keepShot` a cutscene has already taken over the camera. */
  end(keepShot = false) {
    if (keepShot) this.on = false; else this.release();
    for (const a of this.posed) if (!KEEP.has(a._clip)) a._clip = null;       // they choose their own clip again
    this.posed.clear(); this.turns.clear(); this.speaker = null;
  }
}
