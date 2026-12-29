// Who has to be dressed when: bodies are loaded in the order in which the chapter needs them while it is being played, put on
// every figure that appears, and given back to the graphics card once their part is over.
//   const cast = createCast({ parts, say });  cast.plan(chapter, beat, heroId);  cast.update() once per frame; cast.waiting → hold the game
import { G } from '../../src/core/ctx.js';
import { buildCharacter } from '../../src/entities/characters.js';
import { BODIES, dress, hasBody, prepareCharacter } from './realCharacter.js';
import { isAsleep, setAsleep } from './glb.js';
import { CHAPTERS, chapterInfo } from './chapters.js';
import { bodyFor, vary } from './variety.js';

/** Bodies of the running chapter, in the order of loading. */
const parts = () => chapterInfo().parts;
/** Heroes that somebody played before in this visit. */
/** Bodies of the other chapters that this one does not need. */
const strangers = () => CHAPTERS.flatMap((c) => c.parts).filter((p, i, l) => l.findIndex((q) => q.id === p.id) === i && !parts().some((q) => q.id === p.id)).map(({ id }) => ({ id, to: -1 }));
const HEROES = ['elf', 'dwarf', 'human'].map((id) => ({ id, to: -1 }));
const AHEAD = 18;                   // steps of the script before somebody appears at which his file is fetched (some minutes of play)
const NEAR = 60;                    // metres: closer than this nobody may appear undressed
const REST = 10;                    // seconds nobody of a body has been around before its pictures leave the graphics card
const PAUSE = 900;                  // ms between two bodies, so that reading one never meets reading the next

export function createCast({ failed, spare = true, lenient = false }) {
  let queue = [], job = null, restT = 0, tries = new Map(), later = [];
  const readying = new Set();                                          // here, but their pictures are still on the way to the graphics card: whoever is far off waits for that
  const bare = new Set(), spares = new Map(), gone = new Set();        // gone: for the tools only, bodies that nobody has made yet
  const fileOf = (id) => BODIES[id]?.file, ready = (id) => hasBody(id) && !isAsleep(fileOf(id));
  /** Load a body, or bring back one that was put to rest. @returns {Promise<boolean>} */
  async function fetchBody(id) { if (!(await prepareCharacter(id))) return false; if (isAsleep(fileOf(id))) await setAsleep(fileOf(id), false); return true; }
  /** The old figure must never be seen, not even while its new body is on its way. */
  function conceal(actor) {
    if (bare.has(actor)) return;
    bare.add(actor);
    const list = [];
    actor.group?.traverse((o) => { if (o.isMesh || o.isSprite) { list.push([o, o.layers.mask]); o.layers.mask = 0; } });
    actor.userConcealed = list;
  }
  function reveal(actor) {
    bare.delete(actor);
    for (const [o, mask] of actor.userConcealed ?? []) o.layers.mask = mask;
    actor.userConcealed = null;
  }
  function dressActor(actor) {
    if (!actor?.visual?.rig) return;
    bodyFor(actor);
    if (readying.has(actor.visual.id)) { conceal(actor); return; }
    if (!ready(actor.visual.id)) { if (BODIES[actor.visual.id] && !gone.has(actor.visual.id)) { conceal(actor); need(actor.visual.id); } return; }
    if (bare.has(actor)) reveal(actor);
    const body = dress(actor.visual);
    if (body) { vary(actor.visual, actor.npcId, actor); body.setActive(true); }
  }
  function need(id) { if (!ready(id) && !gone.has(id) && job?.id !== id) queue = [id, ...queue.filter((x) => x !== id)]; }
  /** One hidden figure per body keeps its shaders alive while none of its kind is on the field. */
  function keep(id) {
    if (!spare || spares.has(id) || !G.player) return;
    const figure = buildCharacter(id);
    figure.group.visible = false;
    figure.group.position.copy(G.player.pos);
    G.scene.add(figure.group);
    dress(figure)?.setActive(true);
    spares.set(id, figure);
    return figure;
  }
  /** Tools: the old figure stands in for a body whose file does not exist yet. */
  function giveUp(id) { gone.add(id); for (const a of [...bare]) if (a.visual.id === id) reveal(a); }
  /** Everybody of this body puts it on. */
  function show(id) { readying.delete(id); for (const a of G.actors) if (a.visual?.id === id) dressActor(a); }
  function start(id) {
    const mine = job = { id };
    mine.done = fetchBody(id).then((tpl) => {
      job = null; restT = performance.now() + PAUSE;
      if (!tpl) {
        if (lenient) { giveUp(id); return; }
        const n = (tries.get(id) ?? 0) + 1;
        tries.set(id, n);
        later.push({ id, at: performance.now() + Math.min(20000, 2500 * n) });
        if (n === 2) failed?.(id);
        return;
      }
      tries.delete(id);
      if (cast.waiting === id) { show(id); cast.arrived?.(id); return; }
      const warm = cast.arrived?.(id);
      if (!warm) { show(id); return; }
      readying.add(id);
      warm.finally(() => { if (readying.has(id)) show(id); });
    });
    return mine.done;
  }
  /** Whose part is over leaves the graphics card (not the memory: a defeat may bring him back). */
  let restAt = 0; const lastSeen = new Map();
  function putToRest(now) {
    if (now < restAt || job) return;
    restAt = now + 1000;
    const beat = G.script?.beatIndex ?? 0;
    for (const p of [...parts(), ...HEROES.filter((h) => h.id !== G.profile?.classId), ...strangers()]) {
      if (p.to >= beat || !ready(p.id)) continue;
      if (G.actors.some((a) => a.visual?.id === p.id)) { lastSeen.set(p.id, now); continue; }
      if (now - (lastSeen.get(p.id) ?? 0) < REST * 1000) { if (!lastSeen.has(p.id)) lastSeen.set(p.id, now); continue; }
      const f = spares.get(p.id);
      if (f) { f.group.removeFromParent(); f.dispose?.(); spares.delete(p.id); }
      setAsleep(fileOf(p.id), true);
      return;                                               // one per second
    }
  }
  /** Whoever appears soon and is not here yet gets in line. */
  function coming(beat) { for (const p of parts()) if (p.to >= beat && p.from - beat <= (p.ahead ?? AHEAD) && !ready(p.id) && !gone.has(p.id) && job?.id !== p.id && !queue.includes(p.id) && !later.some((l) => l.id === p.id)) queue.push(p.id); }
  let lookAt = 0;
  const cast = {
    /** Hear about a body that has just come (its shaders may need warming). */
    arrived: null,
    dressActor, keep, spares, bare, gone,
    /** Bodies that are here and will appear from `beat` on without being on the field now. */
    absent(beat) { return parts().filter((p) => p.to >= beat && ready(p.id) && !G.actors.some((a) => a.visual?.id === p.id)).map((p) => p.id); },
    /** What the chapter needs from `beat` on, soonest first. */
    plan(beat = 0) { queue = [...new Set([...bare].map((a) => a.visual.id))].filter((id) => !ready(id) && !gone.has(id)); tries.clear(); later = []; coming(beat); },
    /** Load these now. @returns {Promise<string[]>} ids that failed */
    async now(ids) {
      const missing = [];
      queue = queue.filter((id) => !ids.includes(id));
      await Promise.all([...new Set(ids)].map(async (id) => { if (await fetchBody(id)) return; if (lenient) giveUp(id); else missing.push(id); }));
      return missing;
    },
    /** Behind the curtain, nobody on the field: whoever played before makes room on the graphics card before the next hero comes. */
    free(hero, beat = 0) {
      for (const p of [...HEROES.filter((h) => h.id !== hero), ...strangers(), ...parts().filter((p) => p.from > beat + (p.ahead ?? AHEAD))]) {
        if (!ready(p.id)) continue;
        const f = spares.get(p.id);
        if (f) { f.group.removeFromParent(); f.dispose?.(); spares.delete(p.id); }
        setAsleep(fileOf(p.id), true);
      }
    },
    /** Ids that must be there when the chapter is entered at `beat`. */
    at(beat) { return parts().filter((p) => p.from <= beat && p.to >= beat).map((p) => p.id); },
    /** A body that is needed at this very moment is not here yet. */
    get waiting() {
      const p = G.player?.pos;
      if (!p) return null;
      for (const a of bare) if (!a.removed && a.group?.visible !== false && Math.hypot(a.pos.x - (G.camera.position.x), a.pos.z - G.camera.position.z) < NEAR) return a.visual.id;
      return null;
    },
    get pending() { return queue.length + (job ? 1 : 0) + later.length + readying.size; },
    update() {
      for (const a of bare) if (a.removed) bare.delete(a);
      if (readying.size) { const near = cast.waiting; if (readying.has(near)) show(near); }
      const now = performance.now();
      if (later.length) { for (const l of later) if (l.at < now) need(l.id); later = later.filter((l) => l.at >= now); }
      if (!job && queue.length && (now > restT || cast.waiting)) start(queue.shift());
      putToRest(now);
      if (now > lookAt) {
        lookAt = now + 1000;
        coming(G.script?.beatIndex ?? 0);
        const missed = cast.waiting;                           // nobody may be waited for who is not on his way
        if (missed && !job && !later.some((l) => l.id === missed)) need(missed);
      }
    },
    clear() { bare.clear(); readying.clear(); for (const f of spares.values()) { f.group.removeFromParent(); f.dispose?.(); } spares.clear(); queue = []; later = []; },
  };
  return cast;
}
