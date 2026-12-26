// WebGL renderer wrapper: quality tiers, adaptive resolution, resize handling, environment grade and the
// post-processing chain. createRenderer() → G.renderer.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp } from '../core/util.js';
import { createPostFx } from './postfx.js';
import { EnvBlend, FOG_GLOW, relayEnv, syncFog } from './sky.js';
import { createContactShadows } from './contact.js';
import { createGroundLitter } from './scatter.js';
import { createLanternHalo } from './halo.js';

/**
 * Settings per quality tier. Other modules read the active one via G.renderer.tier
 * (e.g. `grassDensity` for vegetation scatter, `pointLights` for the effect light pool, `particles` as a count scale,
 * `actorShadows` for how many characters cast a shadow, see game.updateShadows).
 */
export const QUALITY_TIERS = {
  low: { name: 'low', pixelRatio: 1.0, shadowMap: 1024, shadowEvery: 2, bloom: false, bloomDiv: 4, samples: 0, sharpen: false,
    grassDensity: 0.35, pointLights: 1, particles: 0.6, actorShadows: 5 },
  medium: { name: 'medium', pixelRatio: 1.5, shadowMap: 1536, shadowEvery: 1, bloom: true, bloomDiv: 4, samples: 0, sharpen: false,
    grassDensity: 0.7, pointLights: 1, particles: 1, actorShadows: 8 },
  high: { name: 'high', pixelRatio: 2.0, shadowMap: 2048, shadowEvery: 1, bloom: true, bloomDiv: 2, samples: 4, sharpen: true,
    grassDensity: 1, pointLights: 2, particles: 1, actorShadows: 24 },
};
const TIER_ORDER = ['low', 'medium', 'high'];

// Adaptive resolution (quality 'auto'): windows of frames are judged against these frame times.
const WINDOW_FRAMES = 45;
const SLOW_MS = 21;            // slower than ~48 fps → reduce load
const FAST_MS = 17.6;          // at display rate → may raise again
const SCALE_MIN = 0.6, SCALE_DOWN = 0.12, SCALE_UP = 0.07;
const UP_WAIT_START = 6, UP_WAIT_MAX = 48;     // fast windows required before raising (doubles after each drop)
const SETTLE_FRAMES = 30;      // frames ignored after any change (shader compiles, reallocations)

/**
 * three.js lets point lights rise without bound close to their source: whoever carries or stands beside a lantern burns
 * out to white. Real flames have a size; this caps the falloff near the source and leaves it unchanged a few metres away.
 */
function softenPointLights() {
  const hard = 'max( pow( lightDistance, decayExponent ), 0.01 )', chunk = THREE.ShaderChunk;
  chunk.lights_pars_begin = chunk.lights_pars_begin.replace(hard, '( pow( lightDistance, decayExponent ) + 2.0 )');
}

/**
 * Haze lit by the sun: fog takes on the colour of sun or moon in its direction (the sky dome draws the same glow into its
 * lowest band), so distances separate and light seems to stand in the air. Lit materials only; the sun is light 0.
 */
function lightTheFog() {
  const chunk = THREE.ShaderChunk, plain = 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );';
  chunk.fog_fragment = chunk.fog_fragment.replace(plain, `
  vec3 fogTone = fogColor;
  #if ( defined( STANDARD ) || defined( LAMBERT ) ) && NUM_DIR_LIGHTS > 0
    float fogSun = max( dot( normalize( - vViewPosition ), directionalLights[ 0 ].direction ), 0.0 );
    fogTone += directionalLights[ 0 ].color * ${(FOG_GLOW / Math.PI).toFixed(4)} * ( fogSun * fogSun * fogSun );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTone, fogFactor );`);
}

/** Guess a starting tier for 'auto' from coarse device hints. */
function guessTier() {
  const nav = typeof navigator === 'undefined' ? {} : navigator;
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent ?? '') || (nav.maxTouchPoints ?? 0) > 1;
  const cores = nav.hardwareConcurrency ?? 4, memory = nav.deviceMemory ?? 4;
  if (!mobile) return cores >= 8 ? 'high' : 'medium';
  return cores <= 4 || memory <= 3 ? 'low' : 'medium';
}

/**
 * Create the renderer system (contract §7). Creates G.scene and G.camera when absent and registers itself as
 * G.renderer when that slot is empty. Call init(canvas) before the first render.
 * @returns {object} renderer — init(canvas), three, quality, mode, tier, scale, setQuality(q), applyEnv(env, dur),
 *   render(dt), resize(), stats, postfx, dispose()
 */
export function createRenderer() {
  G.scene ??= new THREE.Scene();
  G.camera ??= new THREE.PerspectiveCamera(55, 16 / 9, 0.15, 600);

  const blend = new EnvBlend();
  const contact = createContactShadows(), litter = createGroundLitter(), halo = createLanternHalo();
  let canvas = null, postfx = null, cssSized = false, lost = false, needsResize = true;
  let time = 0, frame = 0, lastNow = 0;
  const listeners = [];

  // adaptive state
  const adapt = { sum: 0, count: 0, outliers: 0, avg: 16.7, settle: SETTLE_FRAMES, slow: 0, fast: 0, upWait: UP_WAIT_START,
    blocked: new Set(), preDropMean: 0, futile: 0, capped: false };

  function listen(target, type, fn, opts) {
    if (!target?.addEventListener) return;
    target.addEventListener(type, fn, opts);
    listeners.push(() => target.removeEventListener(type, fn, opts));
  }

  function pushGrade() {
    const s = blend.state;
    syncFog(G.scene, s);
    if (!postfx) return;
    const p = postfx.params;
    p.exposure = s.exposure; p.tint.copy(s.tint); p.contrast = s.contrast; p.saturation = s.saturation;
    p.vignette = s.vignette; p.lift = s.lift; p.bloom = s.bloom;
    R.three.setClearColor(s.fogColor, 1);
  }

  function applyTier(name, { silent = false } = {}) {
    const changed = name !== R.quality;
    R.quality = name;
    R.tier = QUALITY_TIERS[name];
    if (R.three) {
      postfx.setOptions(R.tier);
      R.three.shadowMap.autoUpdate = R.tier.shadowEvery <= 1;
      R.three.shadowMap.needsUpdate = true;
      needsResize = true;
    }
    adapt.settle = SETTLE_FRAMES;
    if (changed && !silent) G.events?.emit('quality:changed', { tier: name });
  }

  function resetWindow() { adapt.sum = 0; adapt.count = 0; adapt.outliers = 0; }

  function setScale(scale) {
    scale = clamp(Math.round(scale * 100) / 100, SCALE_MIN, 1);
    if (scale === R.scale) return;
    R.scale = scale;
    needsResize = true;
    adapt.settle = SETTLE_FRAMES;
  }

  /** Judge one window of frame times and step resolution scale / tier with hysteresis. */
  function judgeWindow(mean) {
    const tierIndex = TIER_ORDER.indexOf(R.quality);
    if (adapt.preDropMean > 0) {            // did the last drop help? If not, the frame rate is capped elsewhere.
      adapt.futile = mean > adapt.preDropMean * 0.94 ? adapt.futile + 1 : 0;
      adapt.preDropMean = 0;
      if (adapt.futile >= 2) { adapt.capped = true; adapt.futile = 0; setScale(R.scale + SCALE_DOWN * 2); return; }
    }
    if (mean < SLOW_MS - 1) adapt.capped = false;
    if (mean > SLOW_MS && !adapt.capped) {
      adapt.fast = 0;
      if (++adapt.slow < 2) return;
      adapt.slow = 0;
      adapt.upWait = Math.min(UP_WAIT_MAX, adapt.upWait * 2);
      adapt.preDropMean = mean;
      if (R.scale > SCALE_MIN + 0.001) setScale(R.scale - SCALE_DOWN);
      else if (tierIndex > 0) {
        adapt.blocked.add(R.quality);
        applyTier(TIER_ORDER[tierIndex - 1]);
        setScale(0.85);
      } else adapt.preDropMean = 0;
    } else if (mean < FAST_MS) {
      adapt.slow = 0;
      if (++adapt.fast < adapt.upWait) return;
      adapt.fast = 0;
      if (R.scale < 1) setScale(R.scale + SCALE_UP);
      else {
        const next = TIER_ORDER[tierIndex + 1];
        if (next && !adapt.blocked.has(next) && tierIndex + 1 <= TIER_ORDER.indexOf(R.autoCeiling)) applyTier(next);
      }
    } else {
      adapt.slow = 0; adapt.fast = 0;
    }
  }

  function measure(now) {
    const ms = now - lastNow;
    lastNow = now;
    if (R.mode !== 'auto' || frame < 2) return;
    if (adapt.settle > 0) { adapt.settle--; resetWindow(); return; }
    if (ms > 400 || ms > adapt.avg * 3.2) { adapt.outliers++; }     // hitches, tab switches, loading stalls
    else { adapt.sum += ms; adapt.count++; adapt.avg += (ms - adapt.avg) * 0.08; }
    if (adapt.count + adapt.outliers < WINDOW_FRAMES) return;
    const valid = adapt.outliers <= WINDOW_FRAMES * 0.2;
    const mean = adapt.sum / Math.max(1, adapt.count);
    resetWindow();
    if (valid) judgeWindow(mean);
  }

  const R = {
    /** @type {THREE.WebGLRenderer|null} */
    three: null,
    /** Active tier name: 'low' | 'medium' | 'high'. */
    quality: 'medium',
    /** Requested mode: 'auto' or a fixed tier name. */
    mode: 'auto',
    /** Active entry of QUALITY_TIERS. */
    tier: QUALITY_TIERS.medium,
    /** Highest tier 'auto' may climb to. */
    autoCeiling: 'high',
    /** Adaptive resolution scale (0.6..1) applied on top of the tier's pixel-ratio cap. */
    scale: 1,
    /** Draw calls / triangles of the last frame (all passes) and the smoothed frame time in ms. */
    stats: { calls: 0, triangles: 0, frameMs: 16.7, pixelRatio: 1, width: 0, height: 0 },
    postfx: null,

    /**
     * Create the WebGLRenderer on a canvas (looked up or created when omitted).
     * @param {HTMLCanvasElement} [target]
     */
    init(target) {
      if (R.three) return R;
      canvas = target ?? document.querySelector('canvas') ?? document.body.appendChild(document.createElement('canvas'));
      let three;
      try {
        three = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false,
          powerPreference: 'high-performance' });
      } catch (err) {
        throw new Error('WebGL 2 wird von diesem Gerät oder Browser nicht unterstützt.', { cause: err });
      }
      R.three = three;
      softenPointLights();
      lightTheFog();
      three.outputColorSpace = THREE.SRGBColorSpace;
      three.toneMapping = THREE.NoToneMapping;          // tonemapping happens in the composite pass
      three.shadowMap.enabled = true;
      three.shadowMap.type = THREE.PCFShadowMap;
      three.info.autoReset = false;
      postfx = R.postfx = createPostFx(three);

      // Is the canvas size driven by CSS? (then we never touch its style)
      const before = canvas.clientWidth, attr = canvas.width;
      canvas.width = attr + 16;
      cssSized = canvas.clientWidth === before && before > 0;
      canvas.width = attr;

      const flag = () => { needsResize = true; };
      listen(window, 'resize', flag);
      listen(window, 'orientationchange', flag);
      listen(window.visualViewport, 'resize', flag);
      listen(canvas, 'webglcontextlost', () => { lost = true; });
      listen(canvas, 'webglcontextrestored', () => {
        lost = false; three.shadowMap.needsUpdate = true; needsResize = true; adapt.settle = SETTLE_FRAMES * 2;
      });
      if (typeof ResizeObserver !== 'undefined' && cssSized) {
        const ro = new ResizeObserver(flag);
        ro.observe(canvas);
        listeners.push(() => ro.disconnect());
      }
      listeners.push(G.events?.on('settings:changed', ({ settings } = {}) => {
        if (settings?.quality && settings.quality !== R.mode) R.setQuality(settings.quality);
      }) ?? (() => {}));

      R.setQuality(G.settings?.quality ?? R.mode);
      pushGrade();
      R.resize();
      return R;
    },

    /**
     * Select a fixed tier or 'auto' (adaptive). Emits 'quality:changed' {tier} when the active tier changes.
     * @param {'auto'|'low'|'medium'|'high'} q
     */
    setQuality(q) {
      const auto = !QUALITY_TIERS[q];
      R.mode = auto ? 'auto' : q;
      adapt.blocked.clear(); adapt.slow = 0; adapt.fast = 0; adapt.upWait = UP_WAIT_START; adapt.capped = false; adapt.preDropMean = 0;
      resetWindow();
      if (R.scale !== 1) { R.scale = 1; needsResize = true; }
      applyTier(auto ? guessTier() : q);
    },

    /**
     * Blend fog, exposure, grade and bloom toward an environment; forwards to G.sky and G.weather as well.
     * @param {object|string} env chapter env, partial override or preset name
     * @param {number} [dur] seconds
     */
    applyEnv(env, dur = 0) {
      blend.apply(env, dur);
      if (dur <= 0) pushGrade();
      relayEnv('renderer', env, dur);
    },

    /** Fit the drawing buffer and camera to the current canvas / window size. */
    resize() {
      if (!R.three) return;
      needsResize = false;
      let w, h;
      if (cssSized) { w = canvas.clientWidth; h = canvas.clientHeight; }
      else { w = window.innerWidth; h = window.innerHeight; }
      w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
      const pr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, R.tier.pixelRatio) * R.scale);
      R.three.setPixelRatio(pr);
      R.three.setSize(w, h, !cssSized);
      const bw = canvas.width, bh = canvas.height;
      postfx.setSize(bw, bh);
      const cam = G.camera;
      if (cam?.isPerspectiveCamera) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
      R.stats.pixelRatio = pr; R.stats.width = bw; R.stats.height = bh;
    },

    /**
     * Render G.scene through the post chain. Call once per frame, last in the frame order.
     * @param {number} [dt] seconds (drives environment blends)
     */
    render(dt = 1 / 60) {
      const three = R.three;
      if (!three || lost || !G.scene || !G.camera) return;
      const now = performance.now();
      measure(now);
      frame++;
      time += Math.min(0.1, Math.max(dt, 0.001));
      if (needsResize) R.resize();
      if (blend.update(dt)) pushGrade();
      if (R.tier.shadowEvery > 1 && frame % R.tier.shadowEvery === 0) three.shadowMap.needsUpdate = true;
      G.level?.prepareView?.(G.camera);
      contact.update(G.camera);
      litter.update(G.camera, R.quality);
      halo.update();
      three.info.reset();
      postfx.render(G.scene, G.camera, time);
      R.stats.calls = three.info.render.calls;
      R.stats.triangles = three.info.render.triangles;
      R.stats.frameMs = adapt.avg;
    },

    dispose() {
      for (const off of listeners) off();
      listeners.length = 0;
      postfx?.dispose();
      contact.dispose();
      litter.dispose();
      halo.dispose();
      R.three?.dispose();
      R.three = null; R.postfx = postfx = null;
      if (G.renderer === R) G.renderer = null;
    },
  };

  G.renderer ??= R;
  return R;
}
