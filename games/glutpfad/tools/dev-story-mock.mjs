// Story harness: a mock of everything the script runner talks to (G.game / level / ui / halfling / cam / audio …)
// plus a simple bot that plays the objectives. Works in Node and in the browser (dev/story.html).
import { G } from '../src/core/ctx.js';
import { OBJECT_TYPES } from '../src/story/schema.js';
import { HANDLERS } from '../src/story/beats/index.js';
import { createScript } from '../src/story/script.js';

const HERO_SPEED = 14;
const MILO_SPEED = 10;

function moveToward(pos, x, z, step) {
  const dx = x - pos.x, dz = z - pos.z, d = Math.hypot(dx, dz);
  if (d <= step) { pos.x = x; pos.z = z; return true; }
  pos.x += (dx / d) * step; pos.z += (dz / d) * step;
  return false;
}

function makeActor(id, x, z, extra = {}) {
  return { id, typeId: id, name: id, pos: { x, y: 0, z }, vel: { set() {} }, yaw: 0, radius: 0.4, hp: 10, hpMax: 10, alive: true, ...extra };
}

/**
 * Wrap every beat handler so tests can observe enter / exit / abort. Returns a function that removes the wrappers.
 * @param {(event: 'enter'|'exit'|'abort', beat: object) => void} sink
 */
export function traceHandlers(sink) {
  const originals = [];
  for (const handler of Object.values(HANDLERS)) {
    const { enter, exit } = handler;
    originals.push([handler, enter, exit]);
    handler.enter = (b, R) => { sink('enter', b); return enter(b, R); };
    handler.exit = (b, R, aborted) => { sink(aborted ? 'abort' : 'exit', b); return exit?.(b, R, aborted); };
  }
  return () => { for (const [handler, enter, exit] of originals) { handler.enter = enter; if (exit) handler.exit = exit; else delete handler.exit; } };
}

/**
 * Install a mock game around `chapter` into G and return its controls.
 * Options: classId, enemyLife (s until a spawned enemy dies; Infinity = never), bossLife, bot (bool),
 * choiceIndex, modalSteps (update steps until a dialogue/choice resolves), flags, checkpoint.
 */
export function installMock(chapter, opts = {}) {
  const mock = {
    chapter, log: [], counts: {}, time: 0, steps: 0, marker: null, modals: [], pickups: [], checkpoints: [],
    enemyLife: opts.enemyLife ?? 1.2, bossLife: opts.bossLife ?? 2.5, bot: opts.bot ?? true, botHold: false,
    choiceIndex: opts.choiceIndex ?? 0, modalSteps: opts.modalSteps ?? 3, completed: 0, failed: [], wrongPressDone: false,
    skipPressed: false, useCooldown: 0,
  };
  const rec = (kind, data) => { mock.counts[kind] = (mock.counts[kind] ?? 0) + 1; mock.log.push({ kind, t: mock.time, ...data }); };
  mock.count = (kind) => mock.counts[kind] ?? 0;
  mock.last = (kind) => { for (let i = mock.log.length - 1; i >= 0; i--) if (mock.log[i].kind === kind) return mock.log[i]; return null; };
  mock.all = (kind) => mock.log.filter((e) => e.kind === kind);

  // ── world ──
  const poi = (ref) => (typeof ref === 'string' ? chapter.pois[ref] : ref);
  const objects = {};
  for (const p of chapter.props ?? []) {
    if (!OBJECT_TYPES.includes(p.type) || !p.id) continue;
    const xz = poi(p.at);
    objects[p.id] = { id: p.id, type: p.type, x: xz[0], z: xz[1], state: {}, interactRadius: 2.5, prompt: null, onInteract: null,
      setState(patch) { Object.assign(this.state, patch); rec('object', { id: p.id, patch }); } };
  }
  const level = {
    size: chapter.terrain.size, pois: chapter.pois, objects, disposed: false,
    getObject(id) { if (id === '__throw__') throw new Error('mock level failure'); return objects[id] ?? null; },
    pos(ref) { const xz = poi(ref); return xz ? { x: xz[0], y: 0, z: xz[1] } : undefined; },
    heightAt: () => 0, isWalkable: () => true, findPath: (a, b) => [{ x: b.x, z: b.z }],
    dispose() { this.disposed = true; },
  };
  mock.objectStates = () => Object.fromEntries(Object.entries(objects).map(([id, o]) => [id, { ...o.state }]));

  // ── party ──
  const start = chapter.pois.start ?? [10, 10];
  const player = makeActor('hero', start[0], start[1], { isPlayer: true, hp: 100, hpMax: 100, potions: 2, classDef: { id: opts.classId ?? 'elf' } });
  const milo = makeActor('milo', start[0] + 1.5, start[1] - 1, {
    isHalfling: true, hp: 40, hpMax: 40, mode: 'follow', downed: false, ember: 0, lightLevel: 1, order: null,
    addEmber(n) { this.ember = Math.min(100, Math.max(0, this.ember + n)); },
    endOrder(ok) { const o = this.order; this.order = null; o?.resolve(ok); },
    setMode(mode, pos) { this.endOrder(false); this.mode = mode; rec('milo:mode', { mode, pos }); },
    startTask(task, pos, duration) {
      this.endOrder(false); this.mode = 'task'; rec('milo:task', { task, duration });
      return new Promise((resolve) => { this.order = { kind: 'task', x: pos.x, z: pos.z, left: duration, resolve }; });
    },
    cancelTask() { this.endOrder(false); rec('milo:cancel', {}); },
    walkPath(points, speed) {
      this.endOrder(false); this.mode = 'task'; rec('milo:walk', { points: points.length });
      return new Promise((resolve) => { this.order = { kind: 'walk', pts: points.map((p) => ({ x: p.x, z: p.z })), i: 0, speed: speed * 4, resolve }; });
    },
    revive() { this.downed = false; },
  });

  // ── game ──
  const removeFrom = (list, actor) => { const i = list.indexOf(actor); if (i >= 0) list.splice(i, 1); };
  const spawnFoe = (typeId, x, z, life, extra) => {
    const foe = makeActor(`${typeId}#${mock.count('spawn') + 1}`, x, z, { typeId, faction: 'enemy', life, ...extra,
      die(killer) {
        if (!this.alive) return;
        this.alive = false; this.hp = 0;
        removeFrom(G.enemies, this); removeFrom(G.actors, this);
        rec('died', { id: this.id, killer: killer?.id ?? null });
        G.events.emit('actor:died', { actor: this, killer });
      } });
    G.enemies.push(foe); G.actors.push(foe);
    return foe;
  };
  const game = {
    setState(state) { const from = G.state; G.state = state; rec('state', { from, to: state }); G.events.emit('state:changed', { from, to: state }); },
    spawnEnemy(typeId, x, z, o) { const foe = spawnFoe(typeId, x, z, mock.enemyLife, { level: o?.level, elite: o?.elite }); rec('spawn', { typeId, x, z, opts: o }); return foe; },
    spawnBoss(bossId, x, z) { const boss = spawnFoe(bossId, x, z, mock.bossLife, { isBoss: true, name: `Boss ${bossId}`, title: 'Testgegner' }); rec('spawn', { typeId: bossId, x, z, boss: true }); return boss; },
    spawnNpc(npcId, x, z, o) { const npc = makeActor(npcId, x, z, { npcId, name: o?.name, model: o?.model, yaw: o?.yaw ?? 0, faction: 'neutral' }); G.npcs.push(npc); G.actors.push(npc); rec('npc', { npcId, x, z, opts: o }); return npc; },
    spawnPickup(kind, x, z) { const p = { id: `pickup${mock.pickups.length}`, kind, x, z, taken: false, onTaken: null }; mock.pickups.push(p); rec('pickup', { item: kind, x, z }); return p; },
    addActor(actor) { G.actors.push(actor); },
    removeActor(actor) { removeFrom(G.actors, actor); removeFrom(G.enemies, actor); removeFrom(G.npcs, actor); rec('remove', { id: actor.id }); },
    grant(reward) { rec('grant', { reward }); return reward.item ? { itemName: `Gegenstand ${reward.item}` } : null; },
    saveCheckpoint(id, beat) {
      G.profile.checkpoint = { beat, flags: structuredClone(G.flags) };
      mock.checkpoints.push({ id, beat, flags: structuredClone(G.flags), objects: mock.objectStates(), hero: { x: player.pos.x, z: player.pos.z } });
      rec('checkpoint', { id, beat });
      G.events.emit('checkpoint', { id });
    },
    teleportParty(x, z) { player.pos.x = x; player.pos.z = z; milo.pos.x = x + 1.2; milo.pos.z = z - 0.8; rec('teleport', { x, z }); },
    completeChapter() { mock.completed++; rec('complete', {}); },
    failChapter(reason) { mock.failed.push(reason); rec('fail', { reason }); },
  };

  // ── presentation ──
  const modal = (kind, value, data) => new Promise((resolve) => { rec(kind, data); mock.modals.push({ kind, steps: mock.modalSteps, resolve, value }); });
  const ui = {
    banner(title, subtitle) { rec('ui:banner', { title, subtitle }); },
    toast(text) { rec('ui:toast', { text }); },
    setObjective(text, detail, progress) { rec('ui:objective', { text, detail, progress }); },
    setMarker(pos, label) { mock.marker = pos; rec('ui:marker', { pos: pos ? { x: pos.x, z: pos.z } : null, label }); },
    dialogue(lines) { return modal('ui:dialogue', undefined, { lines: lines.map((l) => ({ ...l })) }); },
    choice(prompt, options) { return modal('ui:choice', mock.choiceIndex, { prompt, options: [...options] }); },
    skipDialogue() { rec('ui:skipDialogue', {}); for (const m of mock.modals.splice(0)) m.resolve(undefined); },
    bark(line) { rec('ui:bark', { line: { ...line } }); },
    cinematic(on) { rec('ui:cinematic', { on }); },
    fade(out, dur) { rec('ui:fade', { out, dur }); return Promise.resolve(); },
    bossBar(actor, name, title) { rec('ui:bossBar', { id: actor?.id ?? null, name, title }); },
    progressBar(label, value) { rec('ui:progressBar', { label, value }); },
    hint(spec) { rec('ui:hint', { ...spec }); },
    hintDone(followed) { rec('ui:hintDone', { followed }); },
  };
  const cam = {
    cinematic(shot) { rec('cam:cinematic', { shot }); return Promise.resolve(); },
    endCinematic() { rec('cam:end', {}); }, shake() {}, snapBehind() {},
  };

  // ── install ──
  for (const key of Object.keys(G.flags)) delete G.flags[key];
  Object.assign(G.flags, opts.flags ?? {});
  G.events.clear();
  Object.assign(G, {
    game, level, chapter, player, halfling: milo, ui, cam,
    audio: { playSfx(name, o) { rec('sfx', { name, opts: o }); }, setMusic(track) { rec('music', { track }); } },
    fx: { burst(type, pos) { rec('fx', { type, x: pos?.x, z: pos?.z }); } },
    renderer: { applyEnv(env, dur) { rec('env', { env: { ...env }, dur }); } },
    sky: { applyEnv() {} },
    weather: { set(kind, intensity) { rec('weather', { weather: kind, intensity }); } },
    input: { pressed: (action) => action === 'skip' && mock.skipPressed },
    combat: { inCombat: false },
    progression: { addXp(n) { rec('xp', { n }); } },
    save: { saveProfile() {} },
    profile: { classId: opts.classId ?? 'elf', potions: 2, gold: 0, inventory: [], flags: {}, checkpoint: opts.checkpoint ?? null },
    actors: [player, milo], enemies: [], npcs: [], state: 'playing', time: 0,
  });
  G.script = createScript();
  mock.script = G.script; mock.level = level; mock.player = player; mock.milo = milo; mock.objects = objects;

  // ── simulation of everything that is not the script ──
  function updateMilo(dt) {
    if (milo.downed) return;
    const o = milo.order;
    if (o?.kind === 'task') {
      if (Math.hypot(o.x - milo.pos.x, o.z - milo.pos.z) > 2) moveToward(milo.pos, o.x, o.z, MILO_SPEED * dt);
      else { o.left -= dt; if (o.left <= 0) milo.endOrder(true); }
    } else if (o?.kind === 'walk') {
      const p = o.pts[o.i];
      if (moveToward(milo.pos, p.x, p.z, o.speed * dt) && ++o.i >= o.pts.length) milo.endOrder(true);
    } else if (milo.mode === 'follow' && Math.hypot(player.pos.x - milo.pos.x, player.pos.z - milo.pos.z) > 2.5) {
      moveToward(milo.pos, player.pos.x, player.pos.z, MILO_SPEED * dt);
    }
  }

  function useNearbyObject() {
    for (const o of Object.values(objects)) {
      if (o.prompt && o.onInteract && Math.hypot(o.x - player.pos.x, o.z - player.pos.z) <= o.interactRadius) { rec('use', { id: o.id }); o.onInteract(player); return true; }
    }
    return false;
  }

  /** The bot: walks to the marker, uses objects, solves puzzles (after one deliberate mistake), follows Milo on escorts. */
  function updateBot(dt) {
    const b = mock.script.main?.cur;
    const hero = player.pos, step = HERO_SPEED * dt;
    mock.useCooldown -= dt;
    if (b?.type === 'puzzle' && b.objs) {
      if (mock.useCooldown > 0 || b.solved) return;
      const order = b.def.order;
      const index = mock.wrongPressDone ? order[b.step] : order.find((i) => i !== order[0]);
      const o = b.objs[index];
      if (!moveToward(hero, o.x, o.z - 1, step)) return;
      mock.useCooldown = 0.4;
      mock.wrongPressDone = true;
      rec('use', { id: o.id });
      o.onInteract?.(player);
      return;
    }
    if (b?.type === 'escort') { if (Math.hypot(milo.pos.x - hero.x, milo.pos.z - hero.z) > 3) moveToward(hero, milo.pos.x, milo.pos.z, step); return; }
    if (mock.marker) moveToward(hero, mock.marker.x, mock.marker.z, step);
    if (b?.type === 'interact' && mock.useCooldown <= 0 && useNearbyObject()) mock.useCooldown = 0.4;
  }

  /** Advance the mock world by one step (modals count steps, not time, because the UI is real-time). */
  mock.update = (dt) => {
    mock.steps++;
    for (let i = mock.modals.length - 1; i >= 0; i--) {
      const m = mock.modals[i];
      if (--m.steps <= 0) { mock.modals.splice(i, 1); m.resolve(m.value); }
    }
    if (G.state !== 'playing' && G.state !== 'cutscene') return;
    mock.time += dt; G.time = mock.time;
    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const foe = G.enemies[i];
      foe.life -= dt;
      if (foe.life <= 0) foe.die(player);
    }
    updateMilo(dt);
    for (const p of mock.pickups) {
      if (!p.taken && Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < 1.5) { p.taken = true; rec('picked', { id: p.id }); }
    }
    if (mock.bot && !mock.botHold) updateBot(dt);
  };

  /** Step mock + script `n` times, letting promise callbacks run in between. Stops early when `until()` is true. */
  mock.step = async (n, until, dt = 0.05) => {
    for (let i = 0; i < n; i++) {
      mock.update(dt);
      mock.script.update(dt);
      for (let k = 0; k < 4; k++) await null;
      if (until?.()) return true;
    }
    return false;
  };

  return mock;
}
