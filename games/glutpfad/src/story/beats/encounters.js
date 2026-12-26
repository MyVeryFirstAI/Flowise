// Combat encounters: fight, defend, survive, escort, flee, boss.
import { G } from '../../core/ctx.js';
import { clamp01, distSq2D } from '../../core/util.js';
import { Squad, countGroups, countWaves, sortedWaves, formatTime, taskResult, dissolve, openModal, closeModal, abandonModal, noop } from './helpers.js';

const MARKER_INTERVAL = 0.5;
/** Milo counts as "at the task spot" within this distance (objects usually occupy the spot itself). */
const TASK_RADIUS = 4.5;
/** Seconds after a hit during which Milo's channel makes no progress. */
const HIT_PAUSE = 1.5;
/** Seconds Milo may fail to reach a spot (no threat around) before the script places him there. */
const STUCK_AFTER = 20;
const TASK_RETRY = 0.75;
const ESCORT_ARRIVE = 2.6;
const ESCORT_THREAT = 11;
const ESCORT_LEASH = 20;
const ESCORT_CALM = 0.6;
const BOSS_OUTRO = 1.5;

const TASK_LABEL = {
  ignite: 'Milo entfacht das Feuer', unlock: 'Milo öffnet das Schloss', read: 'Milo entziffert die Inschrift',
  pray: 'Milo spricht das Glutgebet', repair: 'Milo setzt alles instand',
};
const TASK_PAUSED_LABEL = 'Milo wird bedrängt!';
const HAZARDS = {
  avalanche: { fx: 'snow_puff', sfx: 'avalanche', front: 4 },
  collapse: { fx: 'rock_debris', sfx: 'hit_stone' },
  flood: { fx: 'splash', sfx: 'step_water' },
  darkness: { fx: 'shadow', sfx: 'ghost_wail' },
};
const BIG_FX_OPTS = { count: 22, scale: 2.2 };

function updateFightDetail(b, R) {
  const s = b.squad;
  if (!s.dirty) return;
  s.dirty = false;
  const total = Math.max(1, s.total);
  R.setDetail(b.thread, `${Math.min(s.killed, total)}/${total}`, clamp01(s.killed / total));
}

/** Keep the objective marker on the nearest living squad member (falls back to `home`). */
function trackMarker(b, R, dt, home) {
  b.markT -= dt;
  if (b.markT > 0) return;
  b.markT = MARKER_INTERVAL;
  const hero = G.player?.pos;
  const foe = hero ? b.squad.nearest(hero) : null;
  R.setMarker(b.thread, foe ? foe.pos : home);
}

/** Spawn every timed wave whose time has come. */
function runTimedWaves(b, clock) {
  while (b.wi < b.waves.length && clock >= (b.waves[b.wi].t ?? 0)) b.squad.add(b.waves[b.wi++].groups);
}

/** (Re)issue Milo's channel task for the time that is still missing. */
function startTask(b, R) {
  const m = G.halfling;
  b.retry = TASK_RETRY;
  if (typeof m?.startTask !== 'function') { m?.setMode?.('stay', b.p); return; }
  const token = ++b.taskToken;
  b.taskOn = true;
  let p;
  try { p = m.startTask(b.def.task ?? 'ignite', b.p, Math.max(0.5, b.dur - b.prog)); } catch (err) {
    R.warn(b.path, `halfling.startTask failed: ${err?.message ?? err}`);
  }
  Promise.resolve(p).then(noop, noop).then(() => { if (b.taskToken === token) b.taskOn = false; });
}

function showTaskProgress(b, R, paused) {
  const v = clamp01(b.prog / b.dur);
  if (Math.abs(v - b.shown) < 0.004 && paused === b.paused) return;
  b.shown = v; b.paused = paused;
  G.ui?.progressBar?.(paused ? TASK_PAUSED_LABEL : b.label, v);
  R.setProgress(b.thread, v);
}

/** What the finished Milo task does to its object (explicit `set`, else by task and object type): [object, patch] or null. */
function taskOutcome(def, R, path) {
  const o = def.object ? R.object(def.object, path) : null;
  const patch = o && (def.set ?? taskResult(def.task ?? 'ignite', o));
  return patch ? [o, patch] : null;
}

/** Countdown on the HUD bar; `drain` makes the bar empty out instead of filling up. */
function showCountdown(b, label, drain) {
  const sec = Math.ceil(b.dur - b.t), v = clamp01(b.t / b.dur);
  if (sec !== b.sec) { b.sec = sec; b.label = `${label} · ${formatTime(sec)}`; b.shown = -1; }
  if (Math.abs(v - b.shown) < 0.004) return;
  b.shown = v;
  G.ui?.progressBar?.(b.label, drain ? 1 - v : v, { percent: false });
}

/** Position of the first spawn group of a wave list entry / group list, or null. */
function firstSpawnPos(R, groups, path) {
  const at = groups?.[0]?.at;
  return at === undefined ? null : R.pos(at, path);
}

function escortHold(b, R, reason) {
  if (b.walk) { R.cancelWalk(b.walk); b.walk = null; G.halfling?.setMode?.('stay'); }
  b.calm = 0; b.hold = reason;
}

/** Share of the way Milo has covered, in steps of 5 %, or what keeps him from walking. */
function showEscort(b, R, toTarget) {
  let left = toTarget;
  for (let i = b.next + 1; i < b.pts.length; i++) left += Math.hypot(b.pts[i].x - b.pts[i - 1].x, b.pts[i].z - b.pts[i - 1].z);
  b.length = Math.max(b.length, left);
  const step = Math.max(b.step, Math.floor((1 - left / b.length) * 20)), detail = b.hold || `${step * 5} % des Weges`;
  if (detail === b.detail) return;
  b.step = step; b.detail = detail;
  R.setDetail(b.thread, detail, step / 20);
}

function escortFireWaves(b) {
  for (const w of b.def.waves ?? []) if (w && w.atPoint === b.next) b.squad.add(w.groups);
}

/** Objective and marker of a boss beat; set as soon as he appears, so nobody stands there without a direction. */
function announceBoss(b, R) {
  R.setObjective(b.thread, R.text(b.def.text ?? `Besiege ${b.actor.name ?? 'den Gegner'}`));
  R.setMarker(b.thread, b.actor.pos ?? b.p);
}

function beginBossFight(b, R) {
  const boss = b.actor;
  b.phase = 'fight';
  G.ui?.bossBar?.(boss, boss.name, boss.title);
  R.playMusic(b.def.music ?? 'boss');
  b.music = true;
  G.events.emit('boss:start', { actor: boss, name: boss.name });
  announceBoss(b, R);
}

function endBossFight(b, R) {
  b.phase = 'outro'; b.t = BOSS_OUTRO;
  G.ui?.bossBar?.(null);
  if (b.music) { b.music = false; R.playMusic(R.music); }
  G.events.emit('boss:end', { actor: b.actor });
  R.clearObjective(b.thread);
  R.sfx('victory');
  G.halfling?.revive?.();                          // the fight is won: Milo must not run out of time in what follows
  // The boss's retinue falls with its master.
  const list = Array.isArray(G.enemies) ? G.enemies : null;
  for (let i = list ? list.length - 1 : -1; i >= 0; i--) if (list[i] !== b.actor) dissolve(list[i]);
}

/** An escort point may sit on top of a prop (a beacon, a gate post): use the nearest spot Milo can stand on. */
function reachable(p) {
  const L = G.level;
  if (!L?.isWalkable || L.isWalkable(p.x, p.z, 0.6)) return p;
  const near = L.nearestWalkable?.(p.x, p.z, 8);
  return near ? { x: near.x, y: near.y ?? p.y, z: near.z } : p;
}

export const encounterBeats = {
  fight: {
    enter(b, R) {
      b.squad = new Squad(R, b.path);
      b.waves = Array.isArray(b.def.waves) ? b.def.waves : [];
      b.wave = 0; b.markT = 0;
      b.squad.total = countGroups(b.def.groups) + countWaves(b.waves);
      b.home = firstSpawnPos(R, b.def.groups?.length ? b.def.groups : b.waves[0], b.path);
      b.squad.add(b.def.groups);
      if (b.def.music) R.playMusic(b.def.music);
      R.setObjective(b.thread, R.text(b.def.text ?? 'Besiege die Angreifer'), `0/${Math.max(1, b.squad.total)}`, 0);
    },
    update(b, dt, R) {
      const s = b.squad;
      s.update(dt);
      updateFightDetail(b, R);
      if (b.wave < b.waves.length) {
        if (s.remaining <= 1) s.add(b.waves[b.wave++]);
      } else if (s.remaining === 0) { b.done = true; return; }
      trackMarker(b, R, dt, b.home);
    },
    exit(b, R) {
      b.squad.release();
      if (b.def.music) R.playMusic(R.music);
    },
    force(b) { b.wave = b.waves.length; b.squad.dismiss(); b.done = true; },
    replay(def, R, path) {
      const at = def.groups?.[0]?.at;
      if (at) R.anchor = R.pos(at, path) ?? R.anchor;
    },
    status(b) { return `${b.squad.remaining} left, wave ${b.wave}/${b.waves.length}`; },
  },

  defend: {
    enter(b, R) {
      b.p = R.pos(b.def.at, b.path);
      if (!b.p) { b.done = true; return; }
      b.dur = Math.max(1, b.def.duration ?? 30);
      b.prog = 0; b.clock = 0; b.arrived = false; b.stuck = 0; b.wi = 0; b.markT = 0;
      b.taskToken = 0; b.taskOn = false; b.retry = 0; b.shown = -1; b.paused = false;
      b.label = b.def.label ? R.text(b.def.label) : TASK_LABEL[b.def.task] ?? 'Milo ist beschäftigt';
      b.waves = sortedWaves(b.def.waves);
      b.squad = new Squad(R, b.path);
      b.squad.total = countWaves(b.waves);
      R.setObjective(b.thread, R.text(b.def.text ?? 'Beschütze Milo'), '', 0);
      R.setMarker(b.thread, b.p);
      startTask(b, R);
    },
    update(b, dt, R) {
      const m = G.halfling;
      b.squad.update(dt);
      const near = !m || distSq2D(m.pos.x, m.pos.z, b.p.x, b.p.z) <= TASK_RADIUS * TASK_RADIUS;
      const troubled = !!m && (m.downed || R.time - R.miloHitAt < HIT_PAUSE);
      if (near) { b.arrived = true; b.stuck = 0; } else if (!troubled && !b.squad.alive.length) {
        b.stuck += dt;
        if (b.stuck >= STUCK_AFTER) { b.stuck = 0; R.snapActor(m, b.p.x, b.p.z, 1.6); }
      }
      if (b.arrived) { b.clock += dt; runTimedWaves(b, b.clock); }
      const paused = troubled || !near;
      if (!paused) b.prog += dt;
      if (m && !m.downed && !b.taskOn) {
        b.retry -= dt;
        if (b.retry <= 0) startTask(b, R);
      }
      showTaskProgress(b, R, troubled);
      if (b.prog >= b.dur) { b.done = true; return; }
      trackMarker(b, R, dt, b.p);
    },
    exit(b, R, aborted) {
      if (!b.p) return;
      b.taskToken++;
      G.ui?.progressBar?.(null);
      if (!aborted) {
        const m = G.halfling;
        if (b.taskOn) m?.cancelTask?.();
        m?.setMode?.('follow');
        b.squad.dismiss();
        const outcome = taskOutcome(b.def, R, b.path);
        if (outcome) R.useObject(...outcome);
        G.fx?.burst?.('ember', b.p, BIG_FX_OPTS);
      }
      b.squad.release();
    },
    force(b) { b.prog = b.dur; b.done = true; },
    replay(def, R, path) {
      const outcome = taskOutcome(def, R, path);
      if (outcome) outcome[0].setState?.(outcome[1]);
      R.anchor = R.pos(def.at, path) ?? R.anchor;
    },
    status(b) { return `${Math.round(clamp01(b.prog / b.dur) * 100)}%${b.paused ? ' paused' : ''}, ${b.squad.remaining} foes`; },
  },

  survive: {
    enter(b, R) {
      b.dur = Math.max(1, b.def.duration ?? 30);
      b.t = 0; b.wi = 0; b.sec = -1; b.shown = -1; b.markT = 0; b.label = '';
      b.waves = sortedWaves(b.def.waves);
      b.squad = new Squad(R, b.path);
      b.home = firstSpawnPos(R, b.waves[0]?.groups, b.path);
      R.setObjective(b.thread, R.text(b.def.text ?? 'Haltet durch'));
    },
    update(b, dt, R) {
      b.squad.update(dt);
      b.t += dt;
      runTimedWaves(b, b.t);
      showCountdown(b, 'Haltet durch', false);
      if (b.t >= b.dur) { b.done = true; return; }
      trackMarker(b, R, dt, b.home);
    },
    exit(b, R, aborted) {
      G.ui?.progressBar?.(null);
      if (!aborted) b.squad.dismiss();
      b.squad.release();
    },
    force(b) { b.t = b.dur; b.done = true; },
    replay(def, R, path) {
      const at = def.waves?.[0]?.groups?.[0]?.at;
      if (at) R.anchor = R.pos(at, path) ?? R.anchor;
    },
    status(b) { return `${formatTime(b.dur - b.t)} left, ${b.squad.remaining} foes`; },
  },

  escort: {
    enter(b, R) {
      b.pts = (b.def.path ?? []).map((ref) => R.pos(ref, b.path)).filter(Boolean).map(reachable);
      if (!b.pts.length || !G.halfling) { b.pts = null; b.done = true; return; }
      b.next = 0; b.walk = null; b.calm = ESCORT_CALM; b.hold = ''; b.stuck = 0; b.best = Infinity;
      b.length = 1; b.step = 0; b.detail = '';
      b.squad = new Squad(R, b.path);
      R.setObjective(b.thread, R.text(b.def.text ?? 'Begleite Milo'), '', 0);
      R.setMarker(b.thread, b.pts[b.pts.length - 1]);
    },
    update(b, dt, R) {
      const m = G.halfling, hero = G.player?.pos, target = b.pts[b.next];
      b.squad.update(dt);
      const d2 = distSq2D(m.pos.x, m.pos.z, target.x, target.z);
      if (d2 <= ESCORT_ARRIVE * ESCORT_ARRIVE) {
        escortFireWaves(b);
        b.next++; b.best = Infinity; b.stuck = 0;
        if (b.next >= b.pts.length) b.done = true;
        return;
      }
      showEscort(b, R, Math.sqrt(d2));
      if (m.downed || b.squad.threatNear(m.pos, ESCORT_THREAT)) { escortHold(b, R, 'Milo wagt sich nicht weiter'); return; }
      if (hero && distSq2D(hero.x, hero.z, m.pos.x, m.pos.z) > ESCORT_LEASH * ESCORT_LEASH) { escortHold(b, R, 'Milo wartet auf dich'); return; }
      b.hold = '';
      if (b.walk?.done) { b.walk = null; b.calm = 0; }
      b.calm += dt;
      if (!b.walk && b.calm >= ESCORT_CALM) b.walk = R.walkPath(m, b.pts.slice(b.next), b.def.speed ?? 1.7, false);
      // Milo makes no headway although nothing holds him back: put him on the next path point.
      if (d2 < b.best - 0.25) { b.best = d2; b.stuck = 0; } else {
        b.stuck += dt;
        if (b.stuck >= STUCK_AFTER) { b.stuck = 0; b.best = Infinity; R.snapActor(m, target.x, target.z); }
      }
    },
    exit(b, R, aborted) {
      if (!b.pts) return;
      if (b.walk) R.cancelWalk(b.walk);
      if (!aborted) G.halfling?.setMode?.('follow');
      b.squad.release();
    },
    force(b, R) {
      const end = b.pts[b.pts.length - 1];
      R.placeParty(end.x, end.z);
      b.done = true;
    },
    replay(def, R, path) {
      const last = def.path?.[def.path.length - 1];
      if (last) R.anchor = R.pos(last, path) ?? R.anchor;
    },
    status(b) { return b.pts ? `point ${b.next}/${b.pts.length}${b.hold ? ' (hold)' : ''}` : 'skipped'; },
  },

  flee: {
    enter(b, R) {
      b.p = R.pos(b.def.to, b.path);
      if (!b.p) { b.done = true; return; }
      b.r = b.def.r ?? 8;
      b.dur = Math.max(1, b.def.time ?? 60);
      b.t = 0; b.wi = 0; b.sec = -1; b.shown = -1; b.label = ''; b.pulse = 1;
      b.hazard = HAZARDS[b.def.hazard] ?? null;
      b.fxPos = { x: 0, y: 0, z: 0 };
      b.waves = sortedWaves(b.def.waves);
      b.squad = new Squad(R, b.path);
      const m = G.halfling;
      if (m && !m.downed && (m.mode === 'stay' || m.mode === 'hide')) m.setMode?.('follow');
      if (b.hazard) { R.sfx(b.hazard.sfx); G.cam?.shake?.(b.hazard.front ? 0.8 : 0.5, b.hazard.front ? 1.6 : 0.8); }
      R.setObjective(b.thread, R.text(b.def.text ?? 'Lauf!'));
      R.setMarker(b.thread, b.p);
    },
    update(b, dt, R) {
      const hero = G.player?.pos;
      b.squad.update(dt);
      if (hero && distSq2D(hero.x, hero.z, b.p.x, b.p.z) <= b.r * b.r) { b.done = true; return; }
      b.t += dt;
      runTimedWaves(b, b.t);
      showCountdown(b, 'Zeit', true);
      if (b.t >= b.dur) { R.fail('time'); return; }
      if (!b.hazard || !hero) return;
      // The hazard closes in from behind, faster and harder as time runs out.
      b.pulse -= dt;
      if (b.pulse > 0) return;
      const urgency = clamp01(b.t / b.dur);
      b.pulse = 2.4 - 1.4 * urgency;
      const dx = hero.x - b.p.x, dz = hero.z - b.p.z, d = Math.hypot(dx, dz) || 1;
      // An avalanche comes down as a wall of snow across the whole way, everything else strikes here and there.
      const front = b.hazard.front ?? 0;
      for (let i = -front; i <= front; i++) {
        const back = 6 + R.rng() * (front ? 2.5 : 5), side = front ? i * 3.2 + R.rng() : (R.rng() - 0.5) * 10;
        b.fxPos.x = hero.x + (dx / d) * back - (dz / d) * side;
        b.fxPos.z = hero.z + (dz / d) * back + (dx / d) * side;
        b.fxPos.y = G.level?.heightAt?.(b.fxPos.x, b.fxPos.z) ?? hero.y;
        G.fx?.burst?.(b.hazard.fx, b.fxPos, BIG_FX_OPTS);
      }
      G.cam?.shake?.(0.15 + 0.35 * urgency, 0.4);
      if (R.rng() < 0.4) R.sfx(b.hazard.sfx, 0.6);
    },
    exit(b, R, aborted) {
      if (!b.p) return;
      G.ui?.progressBar?.(null);
      if (!aborted) {
        b.squad.dismiss();
        const m = G.halfling, hero = G.player?.pos;
        if (b.done && m && hero && !m.downed && distSq2D(m.pos.x, m.pos.z, hero.x, hero.z) > 15 * 15) R.pullMilo();
      }
      b.squad.release();
    },
    force(b, R) { R.placeParty(b.p.x, b.p.z); b.done = true; },
    replay(def, R, path) { R.anchor = R.pos(def.to, path) ?? R.anchor; },
    status(b) { return `${formatTime(b.dur - b.t)} left`; },
  },

  boss: {
    enter(b, R) {
      b.p = R.pos(b.def.at, b.path);
      b.phase = 'none';
      if (!b.p) { b.done = true; return; }
      let actor = null;
      try { actor = G.game?.spawnBoss?.(b.def.id, b.p.x, b.p.z) ?? null; } catch (err) { R.warn(b.path, `spawnBoss("${b.def.id}") failed: ${err?.message ?? err}`); }
      if (!actor) { R.warn(b.path, `boss "${b.def.id}" could not be spawned – skipped`); b.done = true; return; }
      b.actor = actor; b.music = false; b.t = 0;
      R.sfx('boss_roar');
      G.cam?.shake?.(0.4, 0.6);
      b.lines = R.lines(b.def.intro, b.path, false);
      b.phase = b.lines.length ? 'intro' : 'fight';
      announceBoss(b, R);
      if (b.phase === 'fight') beginBossFight(b, R);
      else openModal(b, R, () => G.ui?.dialogue?.(b.lines), beginBossFight);
    },
    update(b, dt, R) {
      if (b.phase === 'intro') {
        if (!b.open) openModal(b, R, () => G.ui?.dialogue?.(b.lines), beginBossFight);
      } else if (b.phase === 'fight') {
        if (b.actor.alive === false || b.actor.hp <= 0) endBossFight(b, R);
      } else {
        b.t -= dt;
        if (b.t <= 0) b.done = true;
      }
    },
    skip(b, R) { if (b.open) { G.ui?.skipDialogue?.(); closeModal(b, R); } },
    exit(b, R, aborted) {
      abandonModal(b, R);
      if (b.phase !== 'fight') return;
      G.ui?.bossBar?.(null);
      if (b.music && !aborted) R.playMusic(R.music);
    },
    force(b, R) {
      if (b.phase === 'none') return;
      if (b.open) { G.ui?.skipDialogue?.(); abandonModal(b, R); if (G.state === 'dialogue') R.setState('playing'); }
      if (b.phase === 'intro') beginBossFight(b, R);
      if (b.phase === 'fight') {
        if (b.actor.alive !== false) { if (typeof b.actor.die === 'function') b.actor.die(G.player ?? null); else b.actor.alive = false; }
        endBossFight(b, R);
      }
      b.done = true;
    },
    replay(def, R, path) { R.anchor = R.pos(def.at, path) ?? R.anchor; },
    status(b) { return `${b.def.id}: ${b.phase}`; },
  },
};
