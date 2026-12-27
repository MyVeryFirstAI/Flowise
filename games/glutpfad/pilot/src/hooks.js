// window.__pilot of the realistic chapter, only with ?hooks=1: everything the tools need to reach any moment of it and to look
// for traces of the old look. Never loaded by players.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { getChapter } from '../../src/story/chapters/index.js';
import { sleep } from './engine.js';
import { loadedBytes } from './glb.js';
import { feature } from './tier.js';
import { bodies, bodyStats, updateBodies } from './realCharacter.js';

export function installHooks({ page, chapter, begin, go, run }) {
  const script = () => getChapter(chapter).script;
  /** Simulate n steps without drawing; run() hands the loop back. */
  const step = async (dt = 1 / 30, n = 1) => { G.game.manual = true; page.stepDt = dt; for (let i = 0; i < n; i++) { G.game.frame(dt, false); if (i % 8 === 7) await sleep(0); } };
  /** Draw n pictures, on top of the ones a tier needs until its picture is finished. */
  const draw = (n = 1, settle = page.post.settle) => { page.drawFrozen = true; for (let i = 0; i < n + settle; i++) { G.renderer.three.shadowMap.needsUpdate = true; G.renderer.render(1 / 30); } page.drawFrozen = false; return { ...G.renderer.stats }; };
  /** Bodies follow their figures without a picture (feet and cloth need it between steps). */
  const follow = () => { G.scene.updateMatrixWorld(); updateBodies(); };

  /** Everything of the old look that would be drawn now, and everybody without a realistic body. */
  function audit() {
    const old = new Map(), naked = [];
    const add = (o) => { let p = o, name = ''; for (let i = 0; p && i < 4; i++, p = p.parent) name = `${p.name || p.type}/${name}`; old.set(name, (old.get(name) ?? 0) + 1); };
    const FINE = /^(props:fire|sprites|water|clouds)$/;
    const walk = (o, fine) => {
      if (!o.visible || o.name === 'warmup') return;
      const ok = fine || FINE.test(o.name) || o.name.startsWith('real:');
      if (!ok && (o.isMesh || o.isPoints || o.isSprite) && o.layers.mask & 1 && !(o.isInstancedMesh && !o.count) && o.geometry?.instanceCount !== 0) add(o);
      for (const c of o.children) walk(c, ok);
    };
    if (G.level) walk(G.level.root, false);
    if (G.sky?.root) walk(G.sky.root, false);
    // hidden and out of sight, his body still on the way: nothing to see, nothing wrong
    const far = (a) => page.cast.bare.has(a) && Math.hypot(a.pos.x - G.camera.position.x, a.pos.z - G.camera.position.z) > 60;
    for (const a of G.actors) {
      const body = a.visual?.real;
      if (!body?.active) { if (a.visual?.rig && !far(a)) naked.push(a.npcId ?? a.typeId ?? a.classId ?? a.visual.id); continue; }
      a.group.traverse((o) => { if (o.isMesh && o.visible && o.layers.mask & 1 && !isBody(o, body) && o === a.rig?.mesh) add(o); });
    }
    return { old: Object.fromEntries(old), naked, waiting: page.cast.waiting, concealed: [...page.cast.bare].map((a) => a.visual.id) };
  }
  const isBody = (o, body) => { for (let p = o; p; p = p.parent) if (p === body.root || p === body.group) return true; return false; };

  /** Where to begin so that everybody stands for the scene at step n as in a real run: the steps right before it that place people. */
  function setup(n) {
    const list = script(), stage = new Set(['milo', 'npc', 'teleport', 'object', 'cutscene', 'fade', 'wait', 'sfx', 'music', 'env', 'weather', 'title', 'thing']);
    let k = n;
    while (k > 0 && stage.has(list[k - 1].do)) k--;
    return k;
  }

  window.__pilot = {
    G, THREE, pilot: page, bodies, bodyStats, loadedBytes, feature, step, draw, follow, begin, go, audit,
    run() { G.game.manual = false; page.stepDt = null; },
    setQuality: (mode) => run(() => page.quality.choose(mode)),
    /** Put the chapter at step n of the script (the place itself is kept and put back in order). */
    async jump(n, hero = G.profile.classId ?? 'human') { page.frozen = false; await begin({ hero, beat: n, difficulty: 'story' }); },
    /** End whatever talks or plays: dialogue boxes, cutscenes, barks. @returns {number} how many */
    skip() { let n = 0; while (n < 20 && G.script.skip()) n++; return n; },
    /** Bodies that are still on their way. @returns {Promise<boolean>} all there */
    async everybody(limit = 60000) { const t = performance.now(); while (page.cast.pending && performance.now() - t < limit) { page.cast.update(); await sleep(50); } return !page.cast.pending; },
    /**
     * Cutscene beat n (see `beats`), shot i, frozen at t seconds. The chapter is loaded there first when it is elsewhere.
     * @returns {Promise<boolean>} whether that shot exists
     */
    async freeze(n, i = 0, t = 0.5) {
      page.frozen = false; G.game.manual = true;
      const now = () => { const b = G.script.main?.cur; return b?.type === 'cutscene' && G.script.beatIndex === n ? b : null; };
      const b0 = now();
      if (!b0 || b0.i > i || (b0.i === i && b0.t > t)) { await window.__pilot.jump(setup(n)); G.game.manual = true; }
      for (let k = 0; k < 6000; k++) {
        const b = now();
        if (b && (b.i > i || (b.i === i && b.t >= t))) break;
        if (G.script.beatIndex > n) return false;
        G.game.frame(1 / 30, false); if (k % 3 === 0) follow(); if (k % 10 === 9) await sleep(0);
      }
      page.frozen = true;
      return !!now();
    },
    thaw() { page.frozen = false; },
    /** The story stands still while a place is looked at: no next step, no black, no closing screen. */
    hush(on = true) { if (on) { G.script.update = () => {}; G.ui.fade?.(false, 0); } else delete G.script.update; },
    /** The automatic player of the game's own tests. @returns {Promise<object>} it */
    async player(on = true, o = {}) {
      if (!G.debug) { const m = await import('../../src/debug/debug.js'); m.installDebug({}); }
      const bot = G.debug.autopilot;
      Object.assign(bot, { menus: false, ...o }); bot.set(on);
      return bot;
    },
    /** Cutscenes of the chapter: [{beat, shots, seconds}] */
    get beats() { return script().map((b, i) => ({ beat: i, do: b.do, shots: b.shots?.length ?? 0, seconds: b.shots?.map((s) => s.dur) })).filter((b) => b.shots); },
  };
}
