// Exploration objectives: goto, collect, interact, puzzle.
import { G } from '../../core/ctx.js';
import { distSq2D } from '../../core/util.js';
import { Squad, activeState } from './helpers.js';

/** Extra radius Milo gets on 'goto' so he does not have to squeeze into the same spot as the hero. */
const MILO_SLACK = 5;
/** Seconds the hero waits at a goto target before a lagging Milo is fetched. */
const MILO_FETCH_AFTER = 14;
/** Pick-up radius of the built-in pickup fallback (used when the game offers no spawnPickup). */
const PICKUP_RADIUS = 1.7;
const MARKER_INTERVAL = 0.5;
const PENALTY_COOLDOWN = 20;
const MAX_PENALTIES = 3;

const PUZZLE_PROMPT = { brazier: 'Entzünden', beacon: 'Entzünden', campfire: 'Entzünden', lever: 'Hebel umlegen',
  shrine: 'Berühren', lorestone: 'Berühren' };
const USE_SFX = { lever: 'lever', gate: 'gate', door: 'gate', bridge: 'bridge', chest: 'chest_open', beacon: 'beacon_ignite',
  brazier: 'spell_fire', campfire: 'spell_fire', shrine: 'heal' };

function isTaken(item, hero) {
  if (item.pickup) return item.pickup.taken === true || item.pickup.state?.taken === true;
  return !!hero && distSq2D(hero.x, hero.z, item.p.x, item.p.z) <= PICKUP_RADIUS * PICKUP_RADIUS;
}

function nearestOpenItem(b, hero) {
  let best = null, bd = Infinity;
  for (let i = 0; i < b.items.length; i++) {
    const it = b.items[i];
    if (it.taken) continue;
    const d = hero ? distSq2D(hero.x, hero.z, it.p.x, it.p.z) : i;
    if (d < bd) { bd = d; best = it; }
  }
  return best;
}

/** One press on puzzle object `i`. */
function pressPuzzle(b, R, i) {
  if (b.solved || b.lit[i]) return;
  const order = b.def.order;
  if (order[b.step] === i) {
    b.lit[i] = true;
    b.objs[i].setState?.(activeState(b.objs[i], true));
    b.objs[i].prompt = null;
    b.step++;
    R.sfx('puzzle_ok', 1, 1 + 0.12 * b.step);
    R.setDetail(b.thread, `${b.step}/${order.length}`, b.step / order.length);
    if (b.step >= order.length) { b.solved = true; b.t = 0.7; R.sfx('objective'); }
    return;
  }
  b.fails++;
  R.sfx('puzzle_wrong');
  G.cam?.shake?.(0.12, 0.25);
  G.ui?.toast?.('Falsche Reihenfolge – die Flammen erlöschen.');
  resetPuzzle(b, R);
  if (b.def.penalty?.length && b.penalties < MAX_PENALTIES && R.time - b.penaltyAt >= PENALTY_COOLDOWN) {
    b.penalties++; b.penaltyAt = R.time;
    if (b.def.penalty[0]?.do) R.spawnThread(`penalty:${b.path}`, b.def.penalty, `${b.path}.penalty.`);
    else { b.squad ??= new Squad(R, b.path); b.squad.add(b.def.penalty); }
  }
  if (b.def.hint && b.fails % 2 === 0) R.playBarks(R.lines(b.def.hint, b.path));
}

function resetPuzzle(b, R) {
  b.step = 0;
  for (let i = 0; i < b.objs.length; i++) {
    const o = b.objs[i];
    if (b.lit[i]) o.setState?.(activeState(o, false));
    b.lit[i] = false;
    o.prompt = b.prompts[i];
  }
  R.setDetail(b.thread, `0/${b.def.order.length}`, 0);
}

function solvePuzzle(b) {
  for (const i of b.def.order) {
    if (!b.lit[i]) { b.lit[i] = true; b.objs[i].setState?.(activeState(b.objs[i], true)); }
  }
  b.solved = true;
}

export const objectiveBeats = {
  goto: {
    enter(b, R) {
      b.p = R.pos(b.def.to, b.path);
      if (!b.p) { b.done = true; return; }
      b.r = b.def.r ?? 6;
      b.withMilo = b.def.withMilo !== false;
      b.wait = 0; b.waiting = false;
      R.setObjective(b.thread, R.text(b.def.text));
      R.setMarker(b.thread, b.p);
    },
    update(b, dt, R) {
      const hero = G.player?.pos;
      if (!hero) return;
      if (distSq2D(hero.x, hero.z, b.p.x, b.p.z) > b.r * b.r) {
        if (b.waiting) { b.waiting = false; R.setDetail(b.thread, ''); }
        b.wait = 0;
        return;
      }
      const m = G.halfling;
      const rm = b.r + MILO_SLACK;
      if (!b.withMilo || !m || (!m.downed && distSq2D(m.pos.x, m.pos.z, b.p.x, b.p.z) <= rm * rm)) { b.done = true; return; }
      // The hero has arrived, Milo has not: call him along, and fetch him if he cannot make it on his own.
      if (!b.waiting) { b.waiting = true; R.setDetail(b.thread, 'Warte auf Milo'); }
      if (m.downed || G.combat?.inCombat) { b.wait = 0; return; }
      if (m.mode === 'stay' || m.mode === 'hide') m.setMode?.('follow');
      b.wait += dt;
      if (b.wait >= MILO_FETCH_AFTER) { b.wait = 0; R.pullMilo(); }
    },
    force(b, R) { R.placeParty(b.p.x, b.p.z); b.done = true; },
    replay(def, R, path) { R.anchor = R.pos(def.to, path) ?? R.anchor; },
    status(b) { return b.waiting ? 'waiting for Milo' : `r=${b.r}`; },
  },

  collect: {
    enter(b, R) {
      b.items = [];
      for (const it of b.def.items ?? []) {
        const p = R.pos(it?.at, b.path);
        if (!p) continue;
        let pickup = null;
        try { pickup = G.game?.spawnPickup?.(b.def.kind, p.x, p.z) ?? null; } catch (err) { R.warn(b.path, `spawnPickup failed: ${err?.message ?? err}`); }
        b.items.push({ p, pickup, taken: false });
      }
      b.need = Math.min(b.def.count ?? b.items.length, b.items.length);
      b.got = 0; b.markT = 0;
      if (b.need <= 0) { b.done = true; return; }
      R.setObjective(b.thread, R.text(b.def.text), `0/${b.need}`, 0);
    },
    update(b, dt, R) {
      const hero = G.player?.pos;
      let changed = false;
      for (let i = 0; i < b.items.length; i++) {
        const it = b.items[i];
        if (it.taken || !isTaken(it, hero)) continue;
        it.taken = true; b.got++; changed = true;
        if (!it.pickup) { G.fx?.burst?.('pickup', it.p); R.sfx('pickup'); }
      }
      if (changed) {
        R.setDetail(b.thread, `${Math.min(b.got, b.need)}/${b.need}`, Math.min(1, b.got / b.need));
        if (b.got >= b.need) { b.done = true; return; }
        b.markT = 0;
      }
      b.markT -= dt;
      if (b.markT <= 0) {
        b.markT = MARKER_INTERVAL;
        const next = nearestOpenItem(b, hero);
        if (next) R.setMarker(b.thread, next.p);
      }
    },
    force(b) { b.got = b.need; b.done = true; },
    replay(def, R, path) {
      const last = def.items?.[def.items.length - 1];
      if (last) R.anchor = R.pos(last.at, path) ?? R.anchor;
    },
    status(b) { return `${b.got}/${b.need}`; },
  },

  interact: {
    enter(b, R) {
      const o = R.object(b.def.object, b.path);
      if (!o) { b.done = true; return; }
      b.obj = o; b.used = false;
      b.prevPrompt = o.prompt ?? null; b.prevOn = o.onInteract ?? null;
      b.hook = () => { b.used = true; };
      o.prompt = R.text(b.def.prompt ?? 'Benutzen');
      o.onInteract = b.hook;
      R.setObjective(b.thread, R.text(b.def.text));
      R.setMarker(b.thread, R.pos(o, b.path));
    },
    update(b) { if (b.used) b.done = true; },
    exit(b, R, aborted) {
      const o = b.obj;
      if (!o) return;
      if (o.onInteract === b.hook) {
        // A scripted state patch consumes the object; otherwise its own behaviour comes back (and runs once).
        const consumed = b.used && !!b.def.set;
        o.prompt = consumed ? null : b.prevPrompt;
        o.onInteract = consumed ? null : b.prevOn;
      }
      if (aborted || !b.used) return;
      if (b.def.set) { o.setState?.(b.def.set); R.sfx(USE_SFX[o.type] ?? 'ui_confirm'); } else b.prevOn?.call(o, G.player);
    },
    force(b) { b.used = true; b.done = true; },
    replay(def, R, path) {
      if (def.set) R.setObject(def.object, def.set, path);
      const o = R.object(def.object, path);
      if (o) R.anchor = R.pos(o, path) ?? R.anchor;
    },
    status(b) { return b.def.object; },
  },

  puzzle: {
    enter(b, R) {
      const ids = b.def.objects ?? [], order = b.def.order ?? [];
      b.objs = ids.map((id) => R.object(id, b.path));
      const valid = b.objs.length && order.length && b.objs.every(Boolean)
        && order.every((i) => Number.isInteger(i) && i >= 0 && i < ids.length);
      if (!valid) { R.warn(b.path, 'puzzle with missing objects or invalid order skipped'); b.objs = null; b.done = true; return; }
      b.step = 0; b.fails = 0; b.penalties = 0; b.penaltyAt = -Infinity; b.solved = false; b.squad = null; b.t = 0;
      b.lit = ids.map(() => false);
      b.prev = b.objs.map((o) => ({ prompt: o.prompt ?? null, on: o.onInteract ?? null }));
      b.prompts = b.objs.map((o) => PUZZLE_PROMPT[o.type] ?? 'Benutzen');
      b.hooks = b.objs.map((o, i) => () => pressPuzzle(b, R, i));
      let cx = 0, cz = 0;
      b.objs.forEach((o, i) => {
        o.setState?.(activeState(o, false));
        o.prompt = b.prompts[i]; o.onInteract = b.hooks[i];
        cx += o.x / b.objs.length; cz += o.z / b.objs.length;
      });
      R.setObjective(b.thread, R.text(b.def.text), `0/${order.length}`, 0);
      R.setMarker(b.thread, R.pos([cx, cz], b.path));
      if (b.def.hint) R.playBarks(R.lines(b.def.hint, b.path));
    },
    update(b, dt) {
      b.squad?.update(dt);
      if (!b.solved) return;
      b.t -= dt;
      if (b.t <= 0) b.done = true;
    },
    exit(b) {
      if (!b.objs) return;
      const inOrder = new Set(b.def.order);
      b.objs.forEach((o, i) => {
        if (o.onInteract !== b.hooks[i]) return;
        const consumed = b.solved && inOrder.has(i);
        o.prompt = consumed ? null : b.prev[i].prompt;
        o.onInteract = consumed ? null : b.prev[i].on;
      });
      if (b.squad) { b.squad.flush(); b.squad.release(); }
    },
    force(b) { solvePuzzle(b); b.done = true; },
    replay(def, R, path) {
      for (const i of def.order ?? []) {
        const o = R.object(def.objects?.[i], path);
        o?.setState?.(activeState(o, true));
      }
      const first = R.object(def.objects?.[0], path);
      if (first) R.anchor = R.pos(first, path) ?? R.anchor;
    },
    status(b) { return b.objs ? `${b.step}/${b.def.order.length}, ${b.fails} wrong` : 'invalid'; },
  },
};
