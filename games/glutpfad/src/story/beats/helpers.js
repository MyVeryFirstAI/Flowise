// Shared helpers for beat handlers: enemy squads (spawn + tracking), modal UI plumbing, object state mapping.
import { G } from '../../core/ctx.js';
import { TAU, distSq2D, yawOf } from '../../core/util.js';

export const noop = () => {};

/** Seconds between two staggered enemy spawns of one squad. */
const SPAWN_INTERVAL = 0.12;
const SPAWN_FX_OPTS = { count: 14, scale: 1.2 };
const DISMISS_FX_OPTS = { count: 18, scale: 1.4 };

/** State key that means "activated" for each interactive object type. */
const ACTIVE_KEY = {
  beacon: 'lit', brazier: 'lit', campfire: 'lit', lever: 'on', shrine: 'active', lorestone: 'read',
  gate: 'open', door: 'open', chest: 'open', bridge: 'down', barricade: 'broken', pickup: 'taken',
};

/** What a finished Milo task does to the object it was performed on (by object type). */
const TASK_RESULT = {
  ignite: { beacon: { lit: true }, brazier: { lit: true }, campfire: { lit: true } },
  unlock: { gate: { open: true }, door: { open: true } },
  read: { lorestone: { read: true } },
  pray: { shrine: { active: true } },
  repair: { bridge: { down: true }, barricade: { broken: false } },
};

/** State patch that switches an interactive object on or off (lit / on / open …, depending on its type). */
export function activeState(obj, on) {
  return { [ACTIVE_KEY[obj?.type] ?? 'on']: on };
}

/** State patch a completed Milo task applies to `obj`, or null when the pair has no defined result. */
export function taskResult(task, obj) {
  return TASK_RESULT[task]?.[obj?.type] ?? null;
}

/** Number of enemies in a list of spawn groups. */
export function countGroups(groups) {
  let n = 0;
  if (Array.isArray(groups)) for (const g of groups) n += Math.max(0, g?.count ?? 1);
  return n;
}

/** Number of enemies in a wave list (`[[groups], …]` or `[{t|atPoint, groups}, …]`). */
export function countWaves(waves) {
  let n = 0;
  if (Array.isArray(waves)) for (const w of waves) n += countGroups(Array.isArray(w) ? w : w?.groups);
  return n;
}

/** Copy of a timed wave list sorted by `t`. */
export function sortedWaves(waves) {
  return Array.isArray(waves) ? waves.filter((w) => w && Array.isArray(w.groups)).sort((a, b) => (a.t ?? 0) - (b.t ?? 0)) : [];
}

/** `m:ss` for a number of seconds. */
export function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Particle type used for the brief spawn effect of an enemy type. */
function spawnFx(type) {
  if (type.startsWith('raeuber')) return 'dust';
  if (type === 'russling') return 'ember';
  if (type === 'eisbrut' || type === 'frostgaenger') return 'frost';
  if (type === 'harpyie') return 'feathers';
  if (type === 'steinling') return 'rock_debris';
  if (type === 'moorkriecher' || type === 'schrat') return 'splash';
  if (type === 'irrlicht') return 'light';
  return 'shadow';
}

/**
 * Pick a walkable spawn position within `spread` of (cx, cz), away from the player's and Milo's immediate
 * position. Writes into `out` {x, z}.
 */
function spawnPoint(R, cx, cz, spread, out) {
  const L = G.level, hero = G.player?.pos, milo = G.halfling?.pos;
  const keepHero = Math.min(4.5, spread * 0.6), keepMilo = Math.min(3, spread * 0.4);
  out.x = cx; out.z = cz;
  for (let i = 0; i < 16; i++) {
    let x, z;
    const q = i < 8 ? L?.randomPointNear?.(cx, cz, spread) : null;
    if (q && Number.isFinite(q.x) && Number.isFinite(q.z)) { x = q.x; z = q.z; } else {
      const a = R.rng() * TAU, r = spread * Math.sqrt(R.rng());
      x = cx + Math.sin(a) * r; z = cz + Math.cos(a) * r;
    }
    if (L?.isWalkable && !L.isWalkable(x, z, 0.6)) continue;
    out.x = x; out.z = z;
    // The last tries accept any walkable spot so a crowded arena can never block a spawn.
    if (i >= 12) return out;
    if (hero && distSq2D(x, z, hero.x, hero.z) < keepHero * keepHero) continue;
    if (milo && distSq2D(x, z, milo.x, milo.z) < keepMilo * keepMilo) continue;
    return out;
  }
  return out;
}

let squadSeq = 0;

/**
 * A set of enemies spawned by one beat. Spawns are staggered over a few frames, deaths are tracked through
 * the runner's 'actor:died' dispatch plus a slow prune pass (so a missed event can never dead-lock a fight).
 */
export class Squad {
  constructor(R, path) {
    this.R = R; this.path = path; this.id = `squad${++squadSeq}`;
    this.alive = []; this.queue = []; this.listed = new WeakSet();
    this.total = 0; this.killed = 0; this.spawnT = 0; this.pruneT = 1; this.dirty = false;
    R.squads.push(this);
  }

  /** Enemies still to be defeated (alive + not yet spawned). */
  get remaining() { return this.alive.length + this.queue.length; }

  /** Queue spawn groups `[{type, count, at, spread=5, elite?, level?}]`. */
  add(groups) {
    const R = this.R;
    let queued = 0;
    for (const g of Array.isArray(groups) ? groups : []) {
      const c = g ? R.pos(g.at, this.path) : null;
      if (!c || typeof g.type !== 'string') { R.warn(this.path, 'spawn group without valid type/position skipped'); continue; }
      for (let i = 0, n = Math.max(0, g.count ?? 1); i < n; i++) {
        const q = { type: g.type, x: 0, z: 0, level: g.level, elite: !!g.elite };
        spawnPoint(R, c.x, c.z, g.spread ?? 5, q);
        this.queue.push(q); queued++;
      }
    }
    if (queued) { R.sfx('spell_shadow', 0.5); this.dirty = true; }
    return queued;
  }

  update(dt) {
    if (this.queue.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) { this.spawnT = SPAWN_INTERVAL; this.spawnNext(); }
    }
    this.pruneT -= dt;
    if (this.pruneT <= 0) { this.pruneT = 1; this.prune(); }
  }

  spawnNext() {
    const R = this.R, q = this.queue.shift(), hero = G.player?.pos;
    let actor = null;
    try {
      actor = G.game?.spawnEnemy?.(q.type, q.x, q.z, {
        level: q.level ?? R.chapter?.enemyLevel ?? 1, elite: q.elite, aggro: 'hunt', group: this.id,
        yaw: hero ? yawOf(hero.x - q.x, hero.z - q.z) : 0,
      }) ?? null;
    } catch (err) { R.warn(this.path, `spawnEnemy("${q.type}") failed: ${err?.message ?? err}`); }
    this.dirty = true;
    if (!actor) { this.total = Math.max(0, this.total - 1); return; }
    this.alive.push(actor);
    if (Array.isArray(G.enemies) && G.enemies.includes(actor)) this.listed.add(actor);
    G.fx?.burst?.(spawnFx(q.type), actor.pos ?? q, SPAWN_FX_OPTS);
  }

  /** Spawn everything that is still queued right now. */
  flush() { while (this.queue.length) this.spawnNext(); }

  /** Called by the runner for every 'actor:died'. */
  onDied(actor) {
    const i = this.alive.indexOf(actor);
    if (i >= 0) { this.alive.splice(i, 1); this.killed++; this.dirty = true; }
  }

  prune() {
    const list = Array.isArray(G.enemies) ? G.enemies : null;
    for (let i = this.alive.length - 1; i >= 0; i--) {
      const a = this.alive[i];
      const gone = a.alive === false || a.hp <= 0 || (list && this.listed.has(a) && !list.includes(a));
      if (gone) { this.alive.splice(i, 1); this.killed++; this.dirty = true; }
    }
  }

  /** Nearest living member to a position, or null. */
  nearest(pos) {
    let best = null, bd = Infinity;
    for (let i = 0; i < this.alive.length; i++) {
      const a = this.alive[i], d = distSq2D(a.pos.x, a.pos.z, pos.x, pos.z);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  /** True when a living member is within r of pos. */
  threatNear(pos, r) {
    const r2 = r * r;
    for (let i = 0; i < this.alive.length; i++) {
      const a = this.alive[i];
      if (distSq2D(a.pos.x, a.pos.z, pos.x, pos.z) <= r2) return true;
    }
    return false;
  }

  /** Leftover members dissolve (used when a defend/survive/flee beat ends, and by debug completion). */
  dismiss() {
    this.queue.length = 0;
    if (this.alive.length) this.R.sfx('spell_shadow', 0.6);
    while (this.alive.length) dissolve(this.alive.pop());
    this.dirty = true;
  }

  /** Stop tracking. Living members stay in the world as ordinary enemies. */
  release() {
    const i = this.R.squads.indexOf(this);
    if (i >= 0) this.R.squads.splice(i, 1);
  }
}

/** Remove an enemy from play with a puff of shadow: nobody defeated it, so it pays nothing and counts as no kill. */
export function dissolve(actor) {
  if (!actor || actor.alive === false) return;
  actor.noReward = true; actor.dissolved = true;
  G.fx?.burst?.('shadow', actor.pos, DISMISS_FX_OPTS);
  if (typeof actor.die === 'function') actor.die(null);
  else { actor.alive = false; G.game?.removeActor?.(actor); }
}

/**
 * Open a modal UI interaction (dialogue box / choice): takes the stage lock, freezes the world ('dialogue'
 * state) and calls `onClose(b, R, value)` when the promise returned by `start()` settles.
 * Returns false when another modal/cutscene currently holds the stage (caller retries next update).
 */
export function openModal(b, R, start, onClose) {
  if (!R.acquireStage(b)) return false;
  b.open = true; b.onClose = onClose;
  R.setState('dialogue');
  let p;
  try { p = start(); } catch (err) { R.warn(b.path, `UI call failed: ${err?.message ?? err}`); }
  Promise.resolve(p).then((v) => v, noop).then((v) => closeModal(b, R, v));
  return true;
}

/** Close a modal opened with openModal (idempotent; also used for skip). */
export function closeModal(b, R, value) {
  if (!b.open) return;
  b.open = false;
  R.releaseStage(b);
  if (G.state === 'dialogue') R.setState('playing');
  else if (G.state === 'paused' && G.game?.resumeTo === 'dialogue') G.game.resumeTo = 'playing';
  if (b.alive) b.onClose(b, R, value);
  // What follows a talk at once (the next box, a choice, a cutscene) opens in the same moment, or the play view would flash.
  if (b.alive && b.done && b.thread.cur === b && G.state === 'playing' && R.running) b.thread.update(0);
  if (G.state !== 'dialogue') R.talk.end(G.state === 'cutscene');
}

/** Drop a modal without touching game state (beat aborted on chapter unload). */
export function abandonModal(b, R) {
  if (!b.open) return;
  b.open = false;
  R.releaseStage(b);
  R.talk.end();
}
