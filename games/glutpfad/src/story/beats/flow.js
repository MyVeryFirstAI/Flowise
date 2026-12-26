// Flow and world-state beats: title, give, npc, thing, npcMove, object, env, weather, music, sfx, milo, teleport,
// fade, wait, flag, if, checkpoint, end, hint, ember.
import { G } from '../../core/ctx.js';
import { clamp, yawOf } from '../../core/util.js';

const TELEPORT_FADE = 0.45;
const HINT_TIME = 8;
/** Seconds after which a waiting hint lets the story go on although the player did not try the action. */
const HINT_PATIENCE = 20;
/** Seconds of walking / radians of turning that count as "tried it" for the hints 'move' and 'look'. */
const HINT_WALK = 0.7, HINT_TURN = 0.5;

/** Does the player do what the hint asks for? */
function hintFollowed(b, dt) {
  const input = G.input, action = b.def.action;
  if (action === 'move') return (b.effort += Math.hypot(input?.move?.x ?? 0, input?.move?.y ?? 0) > 0.4 ? dt : 0) >= HINT_WALK;
  if (action === 'look') return (b.effort += Math.hypot(input?.look?.dx ?? 0, input?.look?.dy ?? 0)) >= HINT_TURN;
  return !!input?.pressed?.(action);
}

/** Direction the hero looks after a teleport: `yaw`, or toward `face` (npc, poi or [x,z]); undefined keeps the old one. */
function arrivalYaw(b, R) {
  if (b.def.yaw !== undefined) return b.def.yaw;
  const p = b.def.face !== undefined ? R.whereIs(b.def.face) : null;
  return p ? yawOf(p.x - b.p.x, p.z - b.p.z) : undefined;
}

function countdown(b, dt) {
  b.t -= dt;
  if (b.t <= 0) b.done = true;
}

export const flowBeats = {
  title: {
    enter(b, R) {
      G.ui?.banner?.(R.chapter.title, R.chapter.subtitle);
      b.t = b.def.async ? 0 : (b.def.dur ?? 3);
      if (b.t <= 0) b.done = true;
    },
    update: countdown,
  },

  give: {
    enter(b, R) { R.grant(b.def, b.path); b.done = true; },
  },

  npc: {
    enter(b, R) { R.applyNpc(b.def, b.path, false); b.done = true; },
    replay(def, R, path) { R.applyNpc(def, path, true); },
  },

  thing: {
    enter(b, R) { R.applyThing(b.def, b.path); b.done = true; },
    replay(def, R, path) { R.applyThing(def, path); },
  },

  npcMove: {
    enter(b, R) {
      const actor = R.npc(b.def.id), p = R.pos(b.def.to, b.path);
      if (!actor || !p) {
        if (!actor) R.warn(b.path, `npcMove: unknown npc "${b.def.id}"`);
        b.done = true;
        return;
      }
      b.walk = R.walkTo(actor, p.x, p.z, b.def.speed ?? 1.6, true);
      if (b.def.async) b.done = true;
    },
    update(b) { if (b.walk.done) b.done = true; },
    force(b, R) { R.finishWalk(b.walk); b.done = true; },
    replay(def, R, path) {
      const actor = R.npc(def.id), p = R.pos(def.to, path);
      if (actor && p) R.snapActor(actor, p.x, p.z);
    },
  },

  object: {
    enter(b, R) {
      const o = R.object(b.def.id, b.path);
      if (o && b.def.set) R.useObject(o, b.def.set);
      b.done = true;
    },
    replay(def, R, path) { R.setObject(def.id, def.set, path); },
  },

  env: {
    enter(b, R) { R.applyEnv(b.def.set, b.def.dur ?? 4); b.done = true; },
    replay(def, R) { R.applyEnv(def.set, 0); },
  },

  weather: {
    enter(b) { G.weather?.set?.(b.def.kind, b.def.intensity ?? 1); b.done = true; },
    replay(def) { G.weather?.set?.(def.kind, def.intensity ?? 1); },
  },

  music: {
    enter(b, R) { R.setBaseMusic(b.def.track); b.done = true; },
    replay(def, R) { R.setBaseMusic(def.track); },
  },

  sfx: {
    enter(b, R) { R.sfx(b.def.name, b.def.vol); b.done = true; },
  },

  milo: {
    enter(b, R) { R.setMilo(b.def, b.path); b.done = true; },
    replay(def, R, path) { R.setMilo(def, path); },
  },

  teleport: {
    enter(b, R) {
      b.p = R.pos(b.def.to, b.path);
      if (!b.p) { b.done = true; return; }
      b.moved = false;
      b.fade = b.def.fade === false ? 0 : TELEPORT_FADE;
      b.t = b.fade;
      if (b.fade > 0) R.fade(true, b.fade);
    },
    update(b, dt, R) {
      b.t -= dt;
      if (b.t > 0) return;
      if (b.moved) { b.done = true; return; }
      R.placeParty(b.p.x, b.p.z, arrivalYaw(b, R));
      b.moved = true;
      b.t = b.fade;
      if (b.fade > 0) R.fade(false, b.fade); else b.done = true;
    },
    exit(b, R, aborted) { if (aborted && b.fade > 0 && !b.moved) R.fade(false, 0); },
    force(b, R) {
      if (!b.moved) { R.placeParty(b.p.x, b.p.z, arrivalYaw(b, R)); b.moved = true; }
      if (b.fade > 0) R.fade(false, 0);
      b.done = true;
    },
    replay(def, R, path) { R.anchor = R.pos(def.to, path) ?? R.anchor; },
  },

  fade: {
    enter(b, R) {
      b.t = Math.max(0, b.def.dur ?? 0.8);
      R.fade(!!b.def.out, b.t);
      if (b.t <= 0) b.done = true;
    },
    update: countdown,
    replay(def, R) { R.replayFadedOut = !!def.out; },
  },

  wait: {
    enter(b) { b.t = Math.max(0, b.def.t ?? 0); if (b.t <= 0) b.done = true; },
    update: countdown,
    status(b) { return `${b.t.toFixed(1)}s left`; },
  },

  flag: {
    enter(b, R) { R.setFlags(b.def.set); b.done = true; },
    replay(def, R) { R.setFlags(def.set); },
  },

  if: {
    enter(b, R) {
      const ok = R.testFlag(b.def.flag, b.def.equals);
      b.sub = ok ? b.def.then : b.def.else;
      b.subTag = ok ? 'then' : 'else';
      b.done = true;
    },
    replay(def, R, path) {
      const ok = R.testFlag(def.flag, def.equals);
      R.replayList(ok ? def.then : def.else, `${path}.${ok ? 'then' : 'else'}.`);
    },
  },

  checkpoint: {
    enter(b, R) { R.saveCheckpoint(b); b.done = true; },
  },

  end: {
    enter(b, R) { R.complete(); b.done = true; },
  },

  hint: {
    enter(b, R) {
      const { text, action, wait } = b.def, split = text?.touch !== undefined || text?.keys !== undefined;
      const touch = R.text(split ? text.touch ?? text.keys : text), keys = R.text(split ? text.keys ?? text.touch : text);
      b.waits = !!wait && !!action;
      b.t = HINT_PATIENCE; b.effort = 0; b.followed = false; b.armed = false;
      G.ui?.hint?.({ touch, keys, action, dur: b.waits ? HINT_PATIENCE : b.def.dur ?? HINT_TIME });
      if (!b.waits) b.done = true;
    },
    update(b, dt) {
      b.t -= dt;
      if (!b.armed) { b.armed = true; return; }      // a key press that ended the beat before does not count here
      b.followed = hintFollowed(b, dt);
      if (b.followed || b.t <= 0) b.done = true;
    },
    exit(b) { if (b.waits) G.ui?.hintDone?.(b.followed); },
    status(b) { return `${b.def.action ?? 'text'}, ${b.t.toFixed(0)}s left`; },
  },

  ember: {
    enter(b) {
      const m = G.halfling;
      if (m) m.addEmber(clamp(b.def.value ?? 100, 0, 100) - m.ember);
      b.done = true;
    },
    replay(def) { if (G.halfling) G.halfling.ember = clamp(def.value ?? 100, 0, 100); },
  },
};
