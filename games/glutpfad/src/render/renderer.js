// WebGL renderer wrapper: quality tiers, adaptive resolution, resize handling, environment grade and the
// post-processing chain. createRenderer() → G.renderer.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { isTouchFirst } from '../core/stage.js';
import { createAdaptive } from './adaptive.js';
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
/** Largest drawing buffer in pixels. Tablets with very fine screens would otherwise need several hundred MB for the targets. */
const MAX_PIXELS = { touch: 2.5e6, desktop: 4.2e6 };
/** Longest wait for shaders to link while loading (ms); what is missing then links when it is drawn. */
const LINK_WAIT = 12000;
/** Pictures behind menus come slower on purpose and say nothing about the device. */
const UNTIMED_STATES = { paused: true, menu: true, chapterEnd: true };

/**
 * three.js lets point lights rise without bound close to their source: whoever carries or stands beside a lantern burns
 * out to white. Real flames have a size; this caps the falloff near the source and leaves it unchanged a few metres away.
 */
function softenPointLights() {
  const hard = 'max( pow( lightDistance, decayExponent ), 0.01 )', chunk = THREE.ShaderChunk;
  chunk.lights_pars_begin = chunk.lights_pars_begin.replace(hard, '( pow( lightDistance, decayExponent ) + 2.0 + 4.0 * exp( - lightDistance * lightDistance * 0.12 ) )');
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
  const listeners = [], touch = isTouchFirst();
  const adapt = createAdaptive({
    apply(tier, scale) {
      if (scale !== R.scale) { R.scale = scale; needsResize = true; }
      if (tier !== R.quality) applyTier(tier);
    },
    onSettled(tier) {                    // the next visit starts where this one ended up
      if (!G.settings || G.settings.autoTier === tier) return;
      G.settings.autoTier = tier;
      G.save?.saveSettings?.();
    },
  });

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

  function applyTier(name) {
    const changed = name !== R.quality;
    R.quality = name;
    R.tier = QUALITY_TIERS[name];
    if (R.three) {
      postfx.setOptions(R.tier);
      R.three.shadowMap.autoUpdate = R.tier.shadowEvery <= 1;
      R.three.shadowMap.needsUpdate = true;
      needsResize = true;
    }
    if (changed) G.events?.emit('quality:changed', { tier: name });
  }

  function measure(now) {
    const ms = now - lastNow;
    lastNow = now;
    if (R.mode !== 'auto' || frame < 2) return;
    if (UNTIMED_STATES[G.state]) adapt.skip(); else adapt.frame(ms);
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
    /** Highest tier 'auto' may climb to: 'high' needs too much memory for the web view of a phone or tablet. */
    autoCeiling: touch ? 'medium' : 'high',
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
      three.debug.checkShaderErrors = false;           // asking for errors makes the browser wait for each shader (debug.js turns it on)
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
      listen(canvas, 'webglcontextlost', () => { lost = true; G.events?.emit('graphics:lost', {}); });
      listen(canvas, 'webglcontextrestored', () => {
        lost = false; three.shadowMap.needsUpdate = true; needsResize = true; adapt.skip();
        G.events?.emit('graphics:restored', {});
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
      if (R.scale !== 1) { R.scale = 1; needsResize = true; }
      if (auto) { adapt.start(G.settings?.autoTier ?? guessTier(), R.autoCeiling); applyTier(adapt.tier); } else applyTier(q);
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
      const most = Math.sqrt((touch ? MAX_PIXELS.touch : MAX_PIXELS.desktop) / (w * h));
      const pr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, R.tier.pixelRatio, most) * R.scale);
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

    /**
     * Link every shader in the scene, shown or not, and draw each kind of mesh once (behind the loading screen), so that
     * nothing has to be built when it first appears. Call it when the scene is complete.
     */
    async warmUp() {
      const three = R.three;
      if (!three || lost) return;
      if (needsResize) R.resize();
      await Promise.race([postfx.compile(G.scene, G.camera), new Promise((resolve) => { setTimeout(resolve, LINK_WAIT); })]);
      if (!R.three || lost) return;
      const undo = [], seen = new Set();
      const put = (o, key, value) => { if (o[key] !== value) { undo.push([o, key, o[key]]); o[key] = value; } };
      const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
      const off = [], meshes = [];
      G.scene.traverse((o) => {
        if (o.isLight) { if (!shown(o)) off.push(o); return; }
        if (!o.isMesh && !o.isPoints && !o.isSprite) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const key = `${mats.map((m) => `${m.customProgramCacheKey()}${m.id}`).join()}|${o.isInstancedMesh ? 'i' : ''}${o.instanceColor ? 'c' : ''}${o.isSkinnedMesh ? o.uuid : ''}${o.castShadow ? 's' : ''}${o.receiveShadow ? 'r' : ''}${o.isSkinnedMesh ? '' : Object.keys(o.geometry.attributes).join()}`;
        if (!seen.has(key)) { seen.add(key); meshes.push(o); }
      });
      for (const light of off) put(light, 'visible', false);        // their number is part of every shader
      for (const mesh of meshes) {
        put(mesh, 'frustumCulled', false);
        if (mesh.isInstancedMesh && !mesh.count) put(mesh, 'count', 1);
        for (let p = mesh; p; p = p.parent) put(p, 'visible', true);
      }
      // All shadows are drawn with one material, and three.js picks its shader by what was drawn before: two-sided things go last.
      const thin = [];
      G.scene.traverse((o) => { if (o.castShadow && o.material?.side === THREE.DoubleSide) thin.push(o); });
      const thick = meshes.filter((o) => o.castShadow && !thin.includes(o));
      try {
        for (const [on, out] of [[thick, thin], [thin, thick]]) {
          for (const o of out) put(o, 'castShadow', false);
          for (const o of on) put(o, 'castShadow', true);
          three.shadowMap.needsUpdate = true;
          postfx.render(G.scene, G.camera, time);
        }
      } finally {
        for (let i = undo.length - 1; i >= 0; i--) undo[i][0][undo[i][1]] = undo[i][2];
        three.shadowMap.needsUpdate = true;
        adapt.skip();
      }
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
