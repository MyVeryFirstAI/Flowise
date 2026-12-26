// Spoken beats: say (box / bark), cutscene, choice.
import { G } from '../../core/ctx.js';
import { clamp } from '../../core/util.js';
import { openModal, closeModal, abandonModal, noop } from './helpers.js';

/** Seconds a cutscene must have run before the 'skip' input action is accepted. */
const SKIP_GRACE = 0.4;

const finishBeat = (b) => { b.done = true; };

function openBox(b, R) {
  return openModal(b, R, () => G.ui?.dialogue?.(b.lines), finishBeat);
}

function openChoice(b, R) {
  return openModal(b, R, () => G.ui?.choice?.(b.prompt, b.labels), pickOption);
}

function pickOption(b, R, value) {
  const options = b.def.options;
  const index = Number.isInteger(value) ? clamp(value, 0, options.length - 1) : 0;
  const option = options[index];
  R.setFlags(option.set);
  R.recordChoice(b.path, index);
  b.sub = option.run; b.subTag = `o${index}`;
  b.done = true;
}

/** Start shot `b.i` of a cutscene: camera move plus the timed lines of that shot. */
function startShot(b, R) {
  const shot = b.def.shots[b.i];
  b.t = 0; b.li = 0;
  b.dur = Math.max(0.1, shot.dur ?? 3);
  const from = R.camPoint(shot.from, 3, b.path), lookAt = R.camPoint(shot.lookAt, 1.3, b.path);
  if (from && lookAt) {
    const move = { from, lookAt, dur: b.dur, ease: shot.ease };
    const to = shot.to ? R.camPoint(shot.to, 3, b.path) : null;
    const lookAtTo = shot.lookAtTo ? R.camPoint(shot.lookAtTo, 1.3, b.path) : null;
    if (to) move.to = to;
    if (lookAtTo) move.lookAtTo = lookAtTo;
    try { G.cam?.cinematic?.(move)?.catch?.(noop); } catch (err) { R.warn(b.path, `camera shot failed: ${err?.message ?? err}`); }
  }
  // Lines are spread over the shot unless they carry their own duration.
  const lines = R.lines(shot.say, b.path, false);
  const slot = b.dur / Math.max(1, lines.length);
  let at = 0.25;
  for (const line of lines) {
    line.at = at;
    if (!line.dur) line.dur = Math.max(1.2, slot - 0.3);
    at += Math.max(line.dur + 0.3, slot);
  }
  b.lines = lines;
}

function startCutscene(b, R) {
  if (!R.acquireStage(b)) return false;
  b.started = true; b.age = 0; b.i = 0;
  R.setState('cutscene');
  R.talk.end(true);
  G.ui?.cinematic?.(true);
  startShot(b, R);
  return true;
}

/** Leave this cutscene and those that follow it without play or talk in between. */
function skipScene(b) { b.thread.skipping = true; b.done = true; }

export const dialogueBeats = {
  say: {
    enter(b, R) {
      const bark = b.def.mode === 'bark';
      const lines = R.lines(b.def.lines, b.path, bark);
      if (!lines.length) { b.done = true; return; }
      if (bark) {
        b.bark = R.playBarks(lines);
        if (b.def.async) b.done = true;
        return;
      }
      b.lines = lines;
      openBox(b, R);
    },
    update(b, dt, R) {
      if (b.bark) { if (b.bark.done) b.done = true; } else if (!b.open) openBox(b, R);
    },
    skip(b, R) {
      if (!b.open) return;
      G.ui?.skipDialogue?.();
      closeModal(b, R);
    },
    force(b, R) {
      if (b.open) { G.ui?.skipDialogue?.(); closeModal(b, R); }
      b.done = true;
    },
    exit(b, R) { abandonModal(b, R); },
    status(b) { return b.bark ? 'bark' : b.open ? 'box open' : 'waiting for stage'; },
  },

  cutscene: {
    enter(b, R) {
      b.started = false;
      if (!Array.isArray(b.def.shots) || !b.def.shots.length || b.thread.skipping) { b.done = true; return; }
      startCutscene(b, R);
    },
    update(b, dt, R) {
      if (!b.started && !startCutscene(b, R)) return;
      b.age += dt; b.t += dt;
      if (b.age > SKIP_GRACE && G.input?.pressed?.('skip')) { skipScene(b); return; }
      while (b.li < b.lines.length && b.t >= b.lines[b.li].at) G.ui?.bark?.(b.lines[b.li++]);
      if (b.t < b.dur) return;
      if (++b.i >= b.def.shots.length) b.done = true; else startShot(b, R);
    },
    skip(b) { if (b.started) skipScene(b); },
    exit(b, R, aborted) {
      if (!b.started) return;
      G.cam?.endCinematic?.();
      G.ui?.cinematic?.(false);
      R.releaseStage(b);
      if (!aborted && G.state === 'cutscene') R.setState('playing');
    },
    status(b) { return b.started ? `shot ${b.i + 1}/${b.def.shots.length}` : 'waiting for stage'; },
  },

  choice: {
    enter(b, R) {
      const options = b.def.options;
      if (!Array.isArray(options) || !options.length) { R.warn(b.path, 'choice without options skipped'); b.done = true; return; }
      b.prompt = R.text(b.def.prompt);
      b.labels = options.map((o) => R.text(o.text));
      openChoice(b, R);
    },
    update(b, dt, R) { if (!b.open && !b.done) openChoice(b, R); },
    force(b, R) {
      if (b.open) { G.ui?.skipDialogue?.(); closeModal(b, R, 0); } else pickOption(b, R, 0);
    },
    exit(b, R) { abandonModal(b, R); },
    replay(def, R, path) {
      const index = R.recordedChoice(path);
      const option = Number.isInteger(index) ? def.options?.[index] : null;
      if (!option) return;
      R.setFlags(option.set);
      R.replayList(option.run, `${path}.o${index}.`);
    },
    status(b) { return b.open ? 'open' : 'waiting for stage'; },
  },
};
