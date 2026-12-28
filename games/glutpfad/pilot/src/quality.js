// Which tier runs: automatic with a meter that steps down when the picture stutters, by hand, and "Ultra" with files of its own.
// Used by the comparison page (main.js) and by the realistic chapter (game.js); how things are said and hidden is their affair.
//   createQuality({ parts, note, loading, curtain, show, run, warm, counts, offers })
//   .state {mode, tier, step, fps}   .choose(mode)   .apply()   .ready(tier)   .start(first)   .frame() after every picture
import { G } from '../../src/core/ctx.js';
import { mb, sleep } from './engine.js';
import { loadedBytes, onLoadProgress, setFineTextures } from './glb.js';
import { isUltra, prepareTier, setPilotTier, TIER_NAMES } from './tier.js';

const TIERS = ['low', 'medium', 'high'];                  // what "auto" moves between; ultra is only ever chosen by hand
const FPS_WINDOW = 3, FPS_FLOOR = 27, FPS_BAD = 17;       // seconds per average; below this the realistic look steps down
const FPS_FULL = 54, OFFER_AFTER = 7;                     // so many full windows in a row (~20 s) and the page mentions ultra, once
const SCALES = [1, 0.82, 0.68];                           // share of the resolution once the lowest tier is reached

/**
 * @param {object} o
 *   parts: () => ({world, finish, post})   what follows the tier (each may be missing)
 *   note(text, ask, go), loading(text|null, share), curtain(on)   words and curtain of the page
 *   show(mode, tier)     the choice changed          run(job)   one action at a time
 *   warm()               build all shaders           numbers(state)   once a second, for a display
 *   active()             the realistic look is drawn    still()   true while nothing may be measured
 *   offers()             false: no offer of ultra right now          set(tier)   the renderer's own change of tier, when the page has wrapped it
 *   before(deep)         right before a change of tier
 */
export function createQuality(o) {
  const state = { mode: 'auto', tier: 'medium', step: 0, fps: 0 };
  const meter = { from: 0, frames: 0, slow: 0, wait: 0, full: 0, offered: false, advised: false };
  const reset = () => { meter.from = performance.now(); meter.frames = 0; meter.slow = 0; meter.wait = 2; };

  /** Files and finer pictures a tier wants; the running picture stays as it is meanwhile. @returns {Promise<boolean>} everything there */
  async function ready(tier) {
    const fine = tier === 'ultra' ? setFineTextures(true).then(() => 0, (err) => { console.warn('[pilot] pictures', err); return 1; }) : 0;
    const failed = await Promise.all([prepareTier(tier), fine]);
    return !(failed[0] + failed[1]);
  }
  const coarse = () => setFineTextures(false).then(() => o.changed?.()).catch((err) => console.warn('[pilot] pictures', err));

  /** Half of ultra would neither look nor run as promised: "hoch" it is, with a word and another try. */
  function refuse() {
    o.note('Die Dateien für „Ultra“ konnten nicht ganz geladen werden. Es geht mit „hoch“ weiter.', 'Nochmal versuchen', () => o.run(() => choose('ultra')));
  }

  function apply() {
    const { tier, step } = state, R = G.renderer, { world, finish, post } = o.parts();
    setPilotTier(tier);
    if (o.owns !== false) G.settings.quality = tier;
    (o.set ?? R.setQuality).call(R, tier);
    if (tier === 'ultra') G.sky.setQuality('high');        // the game's own shadow, in case the cascades of post.js cannot run
    if (step > 0) { R.scale = SCALES[step]; R.resize(); }
    if (tier === 'ultra') world?.setQuality?.('high');
    world?.setQuality?.(tier);
    finish?.tier();
    post?.tier();
    o.show(state.mode, tier);
  }

  /** A tier by hand. Ultra (and the way back) changes files, shaders and shadows: behind the curtain, with progress before. */
  /** Programs on the graphics card before "ultra" came; what was linked for it alone goes with it. three.js keeps every program a material ever had. */
  let plain = null;
  const RICH = /\|ultra/;                                 // light.js marks what it changes for "ultra"
  const linked = () => [...(G.renderer?.three.info.programs ?? [])];
  /** Lets three.js itself drop the programs of `late` that nothing on the screen uses. Materials that had one are disposed and set up anew by the next
   *  picture; every other program is held meanwhile, so nothing is linked again. @returns {() => void} call it after that picture */
  function forget(late) {
    const { properties, info } = G.renderer.three, old = new Set(late), mats = new Set();
    G.scene.traverse((m) => { for (const x of [m.material, m.customDepthMaterial, m.customDistanceMaterial].flat()) if (x) mats.add(x); });
    const sets = [...mats].map((m) => [m, properties.get(m)]).filter(([, p]) => p.programs);
    for (const [, p] of sets) if (p.currentProgram && !RICH.test(p.currentProgram.cacheKey)) old.delete(p.currentProgram);
    const gone = sets.filter(([, p]) => [...p.programs.values()].some((x) => old.has(x)));
    for (const [m, p] of gone) if (m.isShaderMaterial) for (const x of p.programs.values()) old.add(x);           // three.js numbers their text anew: the old program would never be found again
    const held = info.programs.filter((p) => !old.has(p));
    for (const p of held) p.usedTimes++;
    for (const [m] of gone) m.dispose();
    return () => { for (const p of held) if (p.usedTimes > 1) p.usedTimes--; };
  }
  async function choose(mode) {
    const was = state.tier, to = mode !== 'auto' ? mode : was === 'ultra' ? 'high' : was;
    if (!o.active()) { state.mode = mode; state.step = 0; state.tier = to; o.show(mode, to); reset(); return true; }
    const deep = to !== was && (to === 'ultra' || was === 'ultra');
    o.before?.(deep);
    if (deep) {
      if (to === 'ultra') {
        const before = loadedBytes();
        const off = onLoadProgress(({ loaded, total }) => { const n = loaded - before.loaded, all = total - before.loaded; if (all > 0) o.loading(`${mb(n)} von ${mb(all)} MB`, n / all); });
        o.loading('feinere Bilder …', 0);
        let there = false;
        try { there = await ready(to); } finally { off(); o.loading(null); }
        if (!there) { coarse(); await choose('high'); refuse(); return false; }
      }
      await o.curtain(true);
    }
    state.mode = mode; state.step = 0; state.tier = to;
    if (to === 'ultra') plain = new Set(linked()); const late = was === 'ultra' && to !== was ? linked().filter((p) => RICH.test(p.cacheKey) || (plain && !plain.has(p))) : [];
    apply();
    if (deep) {
      await o.warm();
      if (late.length) { const free = forget(late); plain = null; await o.warm(); free(); }
      if (to !== 'ultra') coarse();
    }
    reset();
    meter.full = 0;
    if (deep) { G.game.lastNow = performance.now(); await sleep(40); await o.curtain(false); }
    return true;
  }

  /** The realistic look is too slow: less of it, and say so. */
  function stepDown() {
    meter.offered = true;                                  // this device has shown its limit
    const i = TIERS.indexOf(state.tier);
    if (i > 0) { state.tier = TIERS[i - 1]; o.note(`Es ruckelte – die Qualität steht jetzt auf „${TIER_NAMES[state.tier]}“.`); }
    else if (state.step < SCALES.length - 1) { state.step++; o.note('Es ruckelte – das Bild wird jetzt etwas gröber gezeichnet.'); }
    else return;
    apply();
    o.stepped?.(state.tier);
    reset();
  }

  /** The picture stayed fluent for a while on "mittel" or "hoch": say once that there is more. */
  function offerUltra() {
    if (meter.offered || !o.offers()) return;
    meter.full = state.fps >= FPS_FULL && TIERS.indexOf(state.tier) > 0 && !state.step ? meter.full + 1 : 0;
    if (meter.full < OFFER_AFTER) return;
    meter.offered = true;
    o.note('Es läuft flüssig – dein Gerät schafft vielleicht noch mehr: „Ultra“ mit feinerem Licht, weichen Schatten und Dunst.', 'Ultra ausprobieren', () => o.run(() => choose('ultra')));
  }
  /** A tier that was chosen by hand stays, nothing is taken away unasked; but an easier way is offered, once per tier. */
  function advise() {
    if (state.tier === 'low') return;
    meter.slow = state.fps < FPS_FLOOR ? meter.slow + 1 : 0;
    if (meter.slow < 2 || meter.advised === state.tier) return;
    meter.advised = state.tier;
    const now = Math.max(2, Math.round(state.fps));
    if (isUltra()) o.note(`Mit „Ultra“ sind es hier nur ${now} Bilder pro Sekunde. „Hoch“ läuft flüssiger.`, 'Auf „Hoch“ stellen', () => o.run(() => choose('high')));
    else o.note(`Es sind gerade nur ${now} Bilder pro Sekunde. Mit „Auto“ sucht das Spiel selbst die passende Qualität.`, 'Auf „Auto“ stellen', () => o.run(() => choose('auto')));
  }

  function tick() {
    const now = performance.now(), t = (now - meter.from) / 1000;
    const why = o.still();
    if (document.hidden || why || G.game.manual) { reset(); o.numbers?.(why === true ? null : why || null); return; }
    if (meter.wait > 0) { meter.wait--; meter.from = now; meter.frames = 0; o.numbers?.(null); return; }
    if (t < FPS_WINDOW) { if (t > 1) { state.fps = meter.frames / t; o.numbers?.(); } return; }
    state.fps = meter.frames / t;
    meter.from = now; meter.frames = 0;
    o.numbers?.();
    if (!o.active()) { meter.slow = 0; return; }
    if (isUltra()) { advise(); return; }
    offerUltra();
    if (state.mode !== 'auto') { advise(); return; }
    meter.slow = state.fps < FPS_FLOOR ? meter.slow + 1 : 0;
    if (meter.slow >= 2 || (meter.slow && state.fps < FPS_BAD)) stepDown();
  }

  return { state, meter, ready, refuse, apply, choose, reset, frame() { meter.frames++; }, start() { reset(); setInterval(tick, 1000); } };
}
