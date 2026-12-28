// window.__pilot of the realistic chapter, only with ?hooks=1: everything the tools need to reach any moment of it and to look
// for traces of the old look. Never loaded by players.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { getChapter } from '../../src/story/chapters/index.js';
import { sleep } from './engine.js';
import { loadedBytes } from './glb.js';
import { feature } from './tier.js';
import { chapterInfo } from './chapters.js';
import { bodies, bodyStats, updateBodies } from './realCharacter.js';

const voice = (a) => chapterInfo().voices.includes(a.npcId);

export function installHooks({ page, chapter, begin, go, run }) {
  const script = () => getChapter(chapter()).script;
  /** Simulate n steps without drawing; run() hands the loop back. */
  const step = async (dt = 1 / 30, n = 1) => { G.game.manual = true; page.stepDt = dt; for (let i = 0; i < n; i++) { G.game.frame(dt, false); if (i % 8 === 7) await sleep(0); } };
  /** Draw n pictures, on top of the ones a tier needs until its picture is finished. */
  const draw = (n = 1, settle = page.post.settle) => { watch(); page.drawFrozen = true; for (let i = 0; i < n + settle; i++) { G.renderer.three.shadowMap.needsUpdate = true; G.renderer.render(1 / 30); } page.drawFrozen = false; return { ...G.renderer.stats }; };
  /** Bodies follow their figures without a picture (feet and cloth need it between steps). */
  const follow = () => { G.scene.updateMatrixWorld(); updateBodies(); };

  // What the renderer was really asked to draw with the eye of the game, picture by picture: no list of rules can overlook anything there.
  const seen = new Set(); let watched = null;
  function watch() {
    const three = G.renderer?.three; if (!three || watched === three) return;
    watched = three;
    const direct = three.renderBufferDirect, render = three.render;
    three.renderBufferDirect = function (camera, scene, geometry, material, object, group) { if (scene === G.scene && camera === G.camera) seen.add(object); return direct.call(this, camera, scene, geometry, material, object, group); };
    three.render = function (scene, camera) { if (scene === G.scene && camera === G.camera) seen.clear(); return render.call(this, scene, camera); };
  }
  /** Drawn, and it is one of ours: everything below a node called real:… or pilot:…, the halo of the lantern with our shader, and the short light over the whole picture. */
  function ours(o) {
    for (let p = o; p; p = p.parent) if (/^(real|pilot):/.test(p.name)) return true;
    return o.name === 'lanternHalo' && /pow\(soft, 9\.0\)/.test(o.material.fragmentShader) || o.renderOrder === 999 && o.parent === G.fx.root;
  }

  /** Everything of the old look that is drawn or would be drawn from here, everybody without a realistic body, and bodies that are not to be seen or do not stand on the ground. */
  function audit() {
    const old = new Map(), naked = [], wrong = [];
    const nothing = (o) => { if (!o.isInstancedMesh) return false; const m = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) if (m[i * 16] || m[i * 16 + 1] || m[i * 16 + 2]) return false; return true; };        // shots whose picture is ours fly on with size 0
    const add = (o) => { if (nothing(o)) return; let p = o, name = ''; for (let i = 0; p && i < 4; i++, p = p.parent) name = `${p.name || p.type}/${name}`; old.set(name, (old.get(name) ?? 0) + 1); };
    if (!seen.size) draw(1, 0);
    for (const o of seen) if (!ours(o)) add(o);
    const FINE = /^(sprites|water|clouds)$/;
    const walk = (o, fine) => {
      if (!o.visible || o.name === 'warmup') return;
      const ok = fine || FINE.test(o.name) || o.name.startsWith('real:');
      if (!ok && !seen.has(o) && (o.isMesh || o.isPoints || o.isSprite) && o.layers.mask & 1 && !(o.isInstancedMesh && !o.count) && o.geometry?.instanceCount !== 0) add(o);
      for (const c of o.children) walk(c, ok);
    };
    if (G.level) walk(G.level.root, false);
    if (G.sky?.root) walk(G.sky.root, false);
    if (G.weather?.root?.visible) for (const c of G.weather.root.children) if (c.visible && /^(ash|embers)$/.test(G.weather.kind) && !seen.has(c)) add(c);
    // hidden and out of sight, his body still on the way: nothing to see, nothing wrong
    const far = (a) => page.cast.bare.has(a) && Math.hypot(a.pos.x - G.camera.position.x, a.pos.z - G.camera.position.z) > 60;
    page.cast.update();                                     // whoever appeared in this very frame is dressed at the start of the next one
    // 'tuer' is only a voice behind a door (things.js hides the figure)
    for (const a of G.actors) {
      const body = a.visual?.real, name = a.npcId ?? a.typeId ?? a.classId ?? a.visual?.id;
      if (!body?.active) { if (a.visual?.rig && !far(a) && !voice(a)) naked.push(name); continue; }
      a.group.traverse((o) => { if (o.isMesh && o.visible && o.layers.mask & 1 && !isBody(o, body) && o === a.rig?.mesh) add(o); });
      if (voice(a) || a.removed || a.dead || a.alive === false || body.asleep || body.held || a.airborne || G.state === 'loading' || a === G.player && !a.group.visible) continue;          // the camera at his neck hides the hero (camera.js)
      let skins = 0; body.group.traverse((o) => { if ((o.isSkinnedMesh || name === 'irrlicht' && o.isMesh) && o.layers.mask & 1) { for (let p = o; p; p = p.parent) if (!p.visible) return; skins++; } });
      if (!skins) { wrong.push(`${name}: no part of the body is visible`); continue; }
      const feet = ['footL', 'footR'].map((n) => body.bones[n]?.getWorldPosition(_foot).y ?? a.pos.y), over = Math.min(...feet) - a.pos.y;
      if (!a.act && !body.motion?.deed && (over > 0.32 || over < -0.25)) wrong.push(`${name}: feet ${over.toFixed(2)} m off the ground`);
    }
    return { old: Object.fromEntries(old), naked, wrong, drawn: seen.size, waiting: page.cast.waiting, concealed: [...page.cast.bare].map((a) => a.visual.id) };
  }
  const _foot = new THREE.Vector3();
  const isBody = (o, body) => { for (let p = o; p; p = p.parent) if (p === body.root || p === body.group) return true; return false; };

  /** Where to begin so that everybody stands for the scene at step n as in a real run: the steps right before it that place people. */
  function setup(n) {
    const list = script(), stage = new Set(['milo', 'npc', 'teleport', 'object', 'cutscene', 'fade', 'wait', 'sfx', 'music', 'env', 'weather', 'title', 'thing']);
    let k = n;
    while (k > 0 && stage.has(list[k - 1].do)) k--;
    return k;
  }

  window.__pilot = {
    G, THREE, pilot: page, places: () => chapterInfo().places, bodies, bodyStats, loadedBytes, feature, step, draw, follow, begin, go, audit, seen,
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
      const trigger = typeof n === 'string' ? chapterInfo().scenes?.[n] : undefined;        // a scene the way sets off: { step it belongs to, where the hero stands }
      const own = trigger && getChapter(chapter()).triggers.find((t) => t.id === n).run.find((b) => b.shots);
      const now = () => { const b = trigger ? G.script.stage : G.script.main?.cur; return b?.type === 'cutscene' && (trigger ? b.def?.shots === own.shots : G.script.beatIndex === n) ? b : null; };
      if (trigger && !now()) {
        await window.__pilot.jump(trigger.step); G.game.manual = true;
        await window.__pilot.everybody(); await step(1 / 30, 45); G.player.pos.x = trigger.at[0]; G.player.pos.z = trigger.at[1]; await step(1 / 30, 2);
      }
      const b0 = now();
      if (!trigger && (!b0 || b0.i > i || (b0.i === i && b0.t > t))) { await window.__pilot.jump(setup(n)); G.game.manual = true; }
      for (let k = 0; k < 6000; k++) {
        const b = now();
        if (b && (b.i > i || (b.i === i && b.t >= t))) break;
        if (trigger ? k > 900 : G.script.beatIndex > n) return false;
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
    get beats() {
      const own = script().map((b, i) => ({ beat: i, ...b })), set = Object.keys(chapterInfo().scenes ?? {}).map((id) => ({ beat: id, ...getChapter(chapter()).triggers.find((t) => t.id === id).run.find((b) => b.shots) }));
      return [...own, ...set].map((b) => ({ beat: b.beat, do: b.do, shots: b.shots?.length ?? 0, seconds: b.shots?.map((s) => s.dur) })).filter((b) => b.shots);
    },
  };
}
