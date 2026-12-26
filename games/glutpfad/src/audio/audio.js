// Audio system (G.audio): WebAudio engine with music / sfx / ambience buses, a master limiter, ambience loops and the
// lifecycle around it (lazy unlock on the first gesture, suspend while hidden). Every public call is a safe no-op
// when no AudioContext is available.
import { G } from '../core/ctx.js';
import { clamp, clamp01, makeRng } from '../core/util.js';
import { createKit, createSfx, mtof } from './sfx.js';
import { createMusic } from './music.js';

const LOOKAHEAD = 0.25;      // seconds scheduled ahead of the audio clock
const LOADING_AHEAD = 3;     // … while a chapter loads: building the world blocks the timer for moments at a time
const CLOCK_CHECK_MS = 300;  // a running context whose clock stands still this long is dead (seen on iPhones after calls)
const TICK_MS = 60;          // look-ahead timer period
const MAX_HEAR_DIST = 75;    // positional sounds beyond this are dropped
const CALM_STATES = new Set(['title', 'menu', 'chapterEnd']);      // no combat layer here, however the fight ended

const AMBIENCE_BY_BIOME = { meadow: 'wind', forest: 'forest_night', marsh: 'marsh', highland: 'wind', mine: 'cave',
  mountain: 'storm', ruins: 'ruins', grove: 'grove', waste: 'blizzard', citadel: 'ruins' };

/**
 * Ambience loop that suits a chapter: its own `ambience` field, else derived from weather, env preset and biome.
 * @param {object} chapter chapter definition
 * @returns {string} AMBIENCE id
 */
export function ambienceFor(chapter) {
  if (chapter?.ambience) return chapter.ambience;
  const env = chapter?.env ?? {};
  if (env.weather === 'blizzard' || env.preset === 'blizzard') return 'blizzard';
  if (env.weather === 'rain' || env.preset === 'storm') return 'storm';
  if (env.preset === 'cave') return 'cave';
  return AMBIENCE_BY_BIOME[chapter?.terrain?.biome] ?? 'wind';
}

// ---------------------------------------------------------------------------------------------------------------------
// Ambience: continuous filtered-noise beds plus sparse random events, crossfaded on change.
// ---------------------------------------------------------------------------------------------------------------------

const GROVE_NOTES = [76, 78, 80, 83, 85, 88, 90];

const AMBIENCES = {
  wind(a) {
    a.bed('pink', { ft: 'bandpass', f: 420, q: 0.7, vol: 0.5, sweep: [0.07, 180], am: [0.11, 0.4] });
    a.bed('white', { ft: 'bandpass', f: 1100, q: 7, vol: 0.05, sweep: [0.05, 300], am: [0.09, 0.9] });
    a.bed('brown', { ft: 'lowpass', f: 160, vol: 0.5, am: [0.05, 0.3] });
    a.every(8, 20, (t, out) => a.gust(out, t, 0.5));
  },
  forest_night(a) {
    a.bed('pink', { ft: 'bandpass', f: 2600, q: 0.8, vol: 0.07, am: [0.08, 0.6] });
    a.bed('brown', { ft: 'lowpass', f: 200, vol: 0.3, am: [0.04, 0.3] });
    a.cricket(4300, 17, 0.028, 0.23);
    a.cricket(5150, 21, 0.018, 0.31);
    a.every(8, 22, (t, out) => {            // owl-like call: two or three soft hoots
      const f = a.K.rr(340, 420), n = a.K.rand() < 0.5 ? 2 : 3;
      for (let i = 0; i < n; i++) {
        a.K.tone(out, t + i * 0.42, { f: f * (i === n - 1 ? 0.94 : 1), f1: f * 0.9, dur: i === n - 1 ? 0.5 : 0.26, shape: 'asr', a: 0.06, r: 0.14, vol: 0.12 });
      }
    }, 0.6);
    a.every(12, 30, (t, out) => {           // rustle / twig
      a.K.noise(out, t, { kind: 'pink', ft: 'bandpass', f: 3000, q: 1, dur: 0.5, shape: 'swell', vol: 0.06, trem: [14, 0.7] });
      if (a.K.rand() < 0.4) a.K.noise(out, t + 0.3, { ft: 'bandpass', f: 1800, q: 4, dur: 0.03, vol: 0.12 });
    }, 0.3);
  },
  marsh(a) {
    a.bed('brown', { ft: 'lowpass', f: 240, vol: 0.45, am: [0.06, 0.3] });
    a.bed('pink', { ft: 'bandpass', f: 600, q: 0.6, vol: 0.08, am: [0.09, 0.5] });
    a.cricket(6200, 31, 0.012, 0.17);
    a.every(0.7, 2.6, (t, out) => {         // bubbles rising through the mire
      const n = a.K.rand() < 0.3 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const f = a.K.rr(180, 460);
        a.K.tone(out, t + i * a.K.rr(0.07, 0.14), { f, f1: f * a.K.rr(1.5, 2.2), dur: a.K.rr(0.04, 0.09), vol: a.K.rr(0.06, 0.14), a: 0.008 });
      }
    }, 0.15);
    a.every(3.5, 9, (t, out) => {           // frog-like croaks
      const f = a.K.rr(105, 165), n = Math.floor(a.K.rr(2, 5));
      for (let i = 0; i < n; i++) {
        a.K.voice(out, t + i * 0.19, { pitch: [[0, f], [1, f * 1.12]], dur: 0.11, a: 0.01, r: 0.03, am: [29, 0.9],
          formants: [[900, 5, 1], [1700, 6, 0.4]], vol: 0.22 });
      }
    }, 0.25);
  },
  cave(a) {
    a.bed('brown', { ft: 'lowpass', f: 95, vol: 0.9, am: [0.04, 0.4] });
    a.bed('pink', { ft: 'bandpass', f: 320, q: 3, vol: 0.07, sweep: [0.03, 60], am: [0.05, 0.7] });
    a.every(1.2, 4.5, (t, out) => {         // water drips with echo
      const f = a.K.rr(1100, 2100);
      a.K.tone(out, t, { f, f1: f * 1.5, dur: 0.05, vol: a.K.rr(0.08, 0.18), a: 0.002 });
      a.K.tone(out, t + 0.012, { f: f * 0.5, dur: 0.07, vol: 0.04 });
    }, 0.9);
    a.every(16, 34, (t, out) => {           // the mountain settles
      a.K.tone(out, t, { f: a.K.rr(48, 70), f1: 40, dur: 2.6, shape: 'swell', rise: 1, vol: 0.35 });
      a.K.noise(out, t, { kind: 'brown', ft: 'lowpass', f: 180, dur: 2.4, shape: 'swell', rise: 0.9, vol: 0.5 });
    }, 0.4);
  },
  storm(a) {
    a.bed('pink', { ft: 'bandpass', f: 500, q: 0.6, vol: 0.5, sweep: [0.09, 260], am: [0.13, 0.45] });
    a.bed('white', { ft: 'highpass', f: 2500, vol: 0.065 });
    a.bed('white', { ft: 'bandpass', f: 7000, q: 0.8, vol: 0.045, am: [0.2, 0.3] });
    a.bed('brown', { ft: 'lowpass', f: 180, vol: 0.6, am: [0.07, 0.3] });
    a.every(11, 26, (t, out) => {           // distant thunder
      a.K.noise(out, t, { kind: 'brown', ft: 'lowpass', f: 380, f1: 80, dur: 3.2, a: 0.08, vol: 0.9 });
      for (let i = 0; i < 3; i++) a.K.noise(out, t + a.K.rr(0.3, 1.8), { kind: 'brown', ft: 'lowpass', f: a.K.rr(140, 300), dur: a.K.rr(0.5, 0.9), shape: 'swell', vol: a.K.rr(0.3, 0.6) });
    }, 0.5);
    a.every(5, 11, (t, out) => a.gust(out, t, 0.7));
  },
  ruins(a) {
    a.bed('pink', { ft: 'bandpass', f: 310, q: 9, vol: 0.18, sweep: [0.06, 40], am: [0.07, 0.75] });
    a.bed('pink', { ft: 'bandpass', f: 465, q: 10, vol: 0.12, sweep: [0.045, 50], am: [0.1, 0.75] });
    a.bed('brown', { ft: 'lowpass', f: 200, vol: 0.4, am: [0.05, 0.3] });
    a.bed('white', { ft: 'bandpass', f: 1800, q: 1, vol: 0.02, am: [0.12, 0.8] });
    a.every(11, 28, (t, out) => {           // stone knocks somewhere in the empty halls
      const n = a.K.rand() < 0.4 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        a.K.tone(out, t + i * 0.33, { f: a.K.rr(150, 210), f1: 90, dur: 0.1, vol: 0.2 });
        a.K.noise(out, t + i * 0.33, { kind: 'brown', ft: 'lowpass', f: 600, dur: 0.1, vol: 0.3 });
      }
    }, 0.9);
  },
  grove(a) {
    a.bed('pink', { ft: 'bandpass', f: 3200, q: 0.7, vol: 0.06, am: [0.1, 0.5] });
    a.bed('brown', { ft: 'lowpass', f: 220, vol: 0.2 });
    a.hum(659.3, 0.014, 0.13);
    a.hum(987.8, 0.009, 0.19);
    a.every(1.6, 5, (t, out) => {           // wind chimes
      const n = a.K.rand() < 0.35 ? 2 : 1;
      for (let i = 0; i < n; i++) a.K.bell(out, t + i * a.K.rr(0.12, 0.3), mtof(GROVE_NOTES[Math.floor(a.K.rand() * GROVE_NOTES.length)]), { dur: 2.2, vol: a.K.rr(0.05, 0.1) });
    }, 0.8);
    a.every(7, 16, (t, out) => {            // night bird warble
      const f = a.K.rr(1900, 2600);
      for (let i = 0; i < 4; i++) a.K.tone(out, t + i * 0.09, { f: f * (1 + 0.08 * (i % 2)), f1: f * 1.12, dur: 0.07, shape: 'asr', a: 0.015, r: 0.03, vol: 0.05 });
    }, 0.5);
  },
  blizzard(a) {
    a.bed('pink', { ft: 'bandpass', f: 650, q: 0.8, vol: 0.6, sweep: [0.11, 350], am: [0.17, 0.45] });
    a.bed('white', { ft: 'highpass', f: 3200, vol: 0.055, am: [0.23, 0.5] });
    a.bed('white', { ft: 'bandpass', f: 1500, q: 10, vol: 0.06, sweep: [0.08, 500], am: [0.13, 0.8] });
    a.bed('brown', { ft: 'lowpass', f: 150, vol: 0.6, am: [0.06, 0.3] });
    a.every(4, 9, (t, out) => a.gust(out, t, 0.8));
  },
  fire(a) {
    a.bed('crackle', { ft: 'highpass', f: 1200, vol: 0.5 });
    a.bed('crackle', { ft: 'lowpass', f: 900, vol: 0.6, rate: 0.6 });
    a.bed('brown', { ft: 'bandpass', f: 380, q: 0.6, vol: 0.45, am: [0.6, 0.35] });
    a.every(1, 4, (t, out) => {             // a log pops
      a.K.noise(out, t, { ft: 'bandpass', f: a.K.rr(900, 1800), q: 2, dur: 0.04, vol: a.K.rr(0.15, 0.35), a: 0.001 });
      a.K.tone(out, t, { f: a.K.rr(200, 320), f1: 120, dur: 0.05, vol: 0.12 });
    }, 0.1);
  },
};

/** Every ambience id (plus 'none'). */
export const AMBIENCE_IDS = ['none', ...Object.keys(AMBIENCES)];

function createAmbience(K, out, reverbIn) {
  const ctx = K.ctx;
  const live = [];
  let current = null, currentId = 'none';

  function build(id, t0, fade) {
    const fader = K.gain(0), send = K.gain(0);
    const sources = [], events = [];
    const makePans = (dest) => [-0.65, 0, 0.65].map((p) => { const n = K.panner(p) || K.gain(1); n.connect(dest); return n; });
    const pans = makePans(fader);
    let wetPans = null, wet = 0;
    send.connect(reverbIn);
    fader.connect(out);
    const rise = Math.max(0.05, fade);
    fader.gain.setValueAtTime(0, t0);
    fader.gain.linearRampToValueAtTime(1, t0 + rise);

    const start = (node) => { node.start(t0); sources.push(node); return node; };
    const lfo = (param, rate, depth) => {
      const osc = start(ctx.createOscillator()), g = K.gain(depth);
      osc.frequency.value = rate * K.rr(0.85, 1.15);
      osc.connect(g); g.connect(param);
    };
    const helpers = {
      K,
      /** Looping noise bed. o: {ft, f, q, vol, rate, sweep:[rate, hz], am:[rate, depth 0..1]} */
      bed(kind, o) {
        const src = ctx.createBufferSource();
        src.buffer = K.buffer(kind); src.loop = true;
        if (o.rate) src.playbackRate.value = o.rate;
        const f = K.filter(o.ft, o.f, o.q), g = K.gain(o.vol);
        if (o.sweep) lfo(f.frequency, o.sweep[0], o.sweep[1]);
        if (o.am) { g.gain.value = o.vol * (1 - o.am[1] * 0.5); lfo(g.gain, o.am[0], o.vol * o.am[1] * 0.5); }
        src.connect(f); f.connect(g); g.connect(fader);
        src.start(t0, K.rand() * 1.8); sources.push(src);
      },
      /** Cricket-like trill: high sine chopped by a fast pulse, breathing slowly in and out. */
      cricket(freq, pulse, vol, breathe) {
        const osc = start(ctx.createOscillator()), chop = K.gain(0.5), slow = K.gain(vol * 0.5);
        osc.frequency.value = freq * K.rr(0.97, 1.03);
        lfo(chop.gain, pulse, 0.5);
        lfo(slow.gain, breathe, vol * 0.5);
        osc.connect(chop); chop.connect(slow); slow.connect(pans[K.rand() < 0.5 ? 0 : 2]);
      },
      /** Faint sustained tone with slow tremolo (glowing air). */
      hum(freq, vol, rate) {
        const osc = start(ctx.createOscillator()), g = K.gain(vol * 0.6);
        osc.frequency.value = freq;
        lfo(g.gain, rate, vol * 0.4);
        osc.connect(g); g.connect(fader);
      },
      gust(dest, t, vol) {
        const p = K.rr(0.8, 1.25), d = K.rr(1.8, 3);
        K.noise(dest, t, { kind: 'pink', ft: 'bandpass', f: 280 * p, fm: 950 * p, f1: 320 * p, q: 0.9, dur: d, shape: 'swell', rise: d * 0.42, vol });
        K.noise(dest, t, { ft: 'bandpass', f: 1300 * p, fm: 1900 * p, f1: 1200 * p, q: 9, dur: d * 0.9, shape: 'swell', rise: d * 0.45, vol: vol * 0.2 });
      },
      /** Random event every min..max seconds, placed left/centre/right; `wet` > 0 also feeds the reverb. fire(t, out). */
      every(min, max, fire, wetAmount = 0) {
        events.push({ next: t0 + K.rr(min * 0.4, max * 0.7), min, max, fire, wet: wetAmount > 0 });
        wet = Math.max(wet, wetAmount);
      },
    };
    AMBIENCES[id](helpers);
    if (wet > 0) {
      // echoing events run through their own pan trio, which also feeds the shared reverb (faded like the dry path)
      const wetBus = K.gain(1);
      wetPans = makePans(wetBus);
      wetBus.connect(fader); wetBus.connect(send);
      send.gain.setValueAtTime(0, t0);
      send.gain.linearRampToValueAtTime(wet, t0 + rise);
    }

    return {
      stopAt: Infinity, deadAt: Infinity,
      advance(until) {
        const limit = Math.min(until, this.stopAt);
        for (const ev of events) {
          if (ev.next < ctx.currentTime - 0.5) ev.next = ctx.currentTime + K.rr(0.1, ev.min);   // context was suspended
          while (ev.next < limit) {
            ev.fire(ev.next, (ev.wet ? wetPans : pans)[Math.floor(K.rand() * 3)]);
            ev.next += K.rr(ev.min, ev.max);
          }
        }
      },
      fadeOut(now, dur) {
        const tc = Math.max(0.02, dur / 3.5);
        K.hold(fader.gain, now); fader.gain.setTargetAtTime(0, now, tc);
        K.hold(send.gain, now); send.gain.setTargetAtTime(0, now, tc);
        this.stopAt = now;
        this.deadAt = now + dur + 4;
        for (const src of sources) src.stop(now + dur + 0.5);
      },
      dispose() {
        fader.disconnect(); send.disconnect();
        for (const p of pans) p.disconnect();
        if (wetPans) for (const p of wetPans) p.disconnect();
      },
    };
  }

  /** Crossfade to an ambience loop ('none' = silence). */
  function set(id, fade = 2.5) {
    if (!AMBIENCES[id]) id = 'none';
    if (id === currentId) return;
    const now = ctx.currentTime;
    current?.fadeOut(now, fade);
    current = null; currentId = id;
    if (id === 'none') return;
    current = build(id, now, fade);
    live.push(current);
  }

  function advance(until) {
    for (let i = live.length - 1; i >= 0; i--) {
      const a = live[i];
      a.advance(until);
      if (ctx.currentTime > a.deadAt) { a.dispose(); live.splice(i, 1); }
    }
  }

  return { set, advance, get id() { return currentId; } };
}

// ---------------------------------------------------------------------------------------------------------------------
// Engine: the complete graph on one BaseAudioContext (live or offline).
// ---------------------------------------------------------------------------------------------------------------------

function softClipCurve() {
  const n = 2049, curve = new Float32Array(n), knee = 0.7, room = 0.29;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, ax = Math.abs(x);
    curve[i] = Math.sign(x) * (ax < knee ? ax : knee + room * Math.tanh((ax - knee) / room));
  }
  return curve;
}

/**
 * Build the whole audio graph on any BaseAudioContext.
 * @param {BaseAudioContext} ctx
 * @param {{rand?: () => number}} [opts]
 */
export function createEngine(ctx, { rand = Math.random } = {}) {
  const K = createKit(ctx, rand);
  const master = K.gain(0.9);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -9; limiter.knee.value = 8; limiter.ratio.value = 12;
  limiter.attack.value = 0.003; limiter.release.value = 0.2;
  const clip = ctx.createWaveShaper();
  clip.curve = softClipCurve();
  master.connect(limiter); limiter.connect(clip); clip.connect(ctx.destination);

  const musicBus = K.gain(0.7), fxBus = K.gain(0.9);
  const sfxBus = K.gain(1), ambBus = K.gain(0.4);
  musicBus.connect(master); fxBus.connect(master);
  sfxBus.connect(fxBus); ambBus.connect(fxBus);
  const fxReverb = K.reverb({ lines: 4, time: 1.7, damp: 2600 });
  fxReverb.output.connect(fxBus);

  const sfx = createSfx(K, sfxBus, fxReverb.input);
  const music = createMusic(K, musicBus);
  const ambience = createAmbience(K, ambBus, fxReverb.input);

  return {
    ctx, K, sfx, music, ambience,
    /** Schedule music/ambience up to `until` (context time) and release finished voices. */
    advance(until) { music.advance(until); ambience.advance(until); sfx.sweep(ctx.currentTime); },
    setVolumes(musicVol, sfxVol, now = ctx.currentTime) {
      if (musicVol !== undefined) musicBus.gain.setTargetAtTime(clamp01(musicVol), now, 0.05);
      if (sfxVol !== undefined) fxBus.gain.setTargetAtTime(clamp01(sfxVol), now, 0.05);
    },
    setMaster(v, now = ctx.currentTime) { master.gain.setTargetAtTime(v, now, 0.04); },
  };
}

/**
 * Render a preview offline (tests, harness): one of sfx / music / ambience / stinger.
 * @param {{sfx?:string, music?:string, ambience?:string, stinger?:string, seconds?:number, intensity?:number,
 *          sampleRate?:number, seed?:number}} spec
 * @returns {Promise<{buffer:AudioBuffer, peak:number, rms:number, rmsHi:number, tail:number, renderMs:number}|null>} null without OfflineAudioContext
 */
export async function renderPreview(spec) {
  const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!Offline) return null;
  const sr = spec.sampleRate ?? 44100, seconds = spec.seconds ?? 4;
  const ctx = new Offline(2, Math.ceil(sr * seconds), sr);
  const eng = createEngine(ctx, { rand: makeRng(spec.seed ?? 1234) });
  if (spec.music) { eng.music.setIntensity(spec.intensity ?? 0); eng.music.setTrack(spec.music, { fade: 0.3 }); }
  if (spec.ambience) eng.ambience.set(spec.ambience, 0.3);
  if (spec.sfx) eng.sfx.play(spec.sfx, { time: 0.05 });
  if (spec.stinger) eng.music.stinger(spec.stinger);
  if (ctx.suspend) {
    // schedule in look-ahead slices like the live engine does, so render speed reflects the real load
    const slice = LOOKAHEAD;
    eng.advance(slice * 2);
    for (let t = slice; t < seconds; t += slice) {
      ctx.suspend(t).then(() => { eng.advance(t + slice * 2); ctx.resume(); });
    }
  } else {
    eng.advance(seconds);
  }
  const started = performance.now();
  const buffer = await ctx.startRendering();
  const renderMs = performance.now() - started;
  let peak = 0, sum = 0, sumHi = 0, tail = 0;
  const tailFrom = buffer.length - Math.floor(sr * 0.02);
  const hp = Math.exp(-2 * Math.PI * 250 / sr);        // one-pole high-pass at 250 Hz: what small speakers reproduce
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      const v = Math.abs(d[i]);
      if (v > peak) peak = v;
      if (i >= tailFrom && v > tail) tail = v;
      sum += v * v;
      low = hp * low + (1 - hp) * d[i];
      sumHi += (d[i] - low) * (d[i] - low);
    }
  }
  const n = buffer.length * buffer.numberOfChannels;
  return { buffer, peak, rms: Math.sqrt(sum / n), rmsHi: Math.sqrt(sumHi / n), tail, renderMs };
}

// ---------------------------------------------------------------------------------------------------------------------
// G.audio
// ---------------------------------------------------------------------------------------------------------------------

// Music stingers and same-named effects are the same cue on two buses: only one of them plays.
const STINGER_SFX = { victory: 'victory', fail: 'fail', levelup: 'levelup', beacon: 'beacon_ignite' };
const SFX_STINGER = { victory: 'victory', fail: 'fail', levelup: 'levelup', beacon_ignite: 'beacon' };

/**
 * Create the audio system. Assign the result to G.audio, call init() at boot and unlock() from the first user gesture
 * (init() also installs its own gesture listeners).
 */
export function createAudio() {
  const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
  let ctx = null, eng = null, timer = 0;
  let inited = false, userSuspended = false, muted = false;
  let lastTick = 0, autoIntensity = true, explicitAmbienceAt = -1e9;
  let clockT = 0, checkNext = false, dead = false;      // see checkClock()
  let resumingUntil = 0, seenMusicVol, seenSfxVol;      // seen*: the G.settings values last applied
  const want = { music: 'none', fade: 2, ambience: 'none', intensity: 0, musicVol: 0.7, sfxVol: 0.9 };
  const recentCue = new Map();           // cue name → performance.now() of the last play
  const offs = [];
  const spatial = { gain: 1, pan: 0 };

  const nowMs = () => (globalThis.performance ? performance.now() : Date.now());
  // also true for the moment between a gesture and the context actually starting, so the unlocking tap is heard
  const running = () => !!eng && (ctx.state === 'running' || nowMs() < resumingUntil);

  function tick() {
    lastTick = nowMs();
    if (!running()) return;
    if (G.game?.loading) eng.music.advance(ctx.currentTime + LOADING_AHEAD);
    eng.advance(ctx.currentTime + LOOKAHEAD);
  }

  /** After a return to the page: does the clock really run? First remedy is a restart, the last one a new context (needs a tap). */
  function checkClock(step = 0) {
    clearTimeout(clockT);
    if (!ctx || userSuspended) return;
    const mine = ctx, from = ctx.currentTime;
    clockT = setTimeout(() => {
      if (ctx !== mine || userSuspended || document.hidden || ctx.state !== 'running' || ctx.currentTime > from) return;
      if (step > 0) { dead = true; return; }
      ctx.suspend().then(() => ctx.resume()).catch(() => {}).finally(() => { if (ctx === mine) checkClock(1); });
    }, CLOCK_CHECK_MS);
  }

  function dropContext() {
    clearInterval(timer);
    clearTimeout(clockT);
    ctx?.close?.().catch(() => {});
    ctx = null; eng = null; dead = false;
  }

  function resumeContext() {
    if (!ctx || userSuspended || ctx.state === 'running' || ctx.state === 'closed') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    resumingUntil = nowMs() + 400;
    ctx.resume().catch(() => {});
  }

  function createContext() {
    if (ctx || !AudioCtx) return;
    try {
      ctx = new AudioCtx({ latencyHint: 'interactive' });
      eng = createEngine(ctx);
    } catch (err) {
      console.warn('[audio] WebAudio unavailable', err);
      ctx = null; eng = null;
      return;
    }
    readSettings();
    eng.setVolumes(want.musicVol, want.sfxVol);
    if (muted) eng.setMaster(0);
    eng.music.setIntensity(want.intensity);
    eng.music.setTrack(want.music, { fade: want.fade });
    eng.ambience.set(want.ambience);
    timer = setInterval(tick, TICK_MS);
  }

  /** Follow the volumes in G.settings: applied whenever they differ from what was seen last (cheap enough per frame). */
  function readSettings() {
    const s = G.settings;
    if (!s || (s.music === seenMusicVol && s.sfx === seenSfxVol)) return;
    seenMusicVol = s.music; seenSfxVol = s.sfx;
    if (typeof s.music === 'number') want.musicVol = clamp01(s.music);
    if (typeof s.sfx === 'number') want.sfxVol = clamp01(s.sfx);
    eng?.setVolumes(want.musicVol, want.sfxVol);
  }

  /** Distance attenuation and stereo position of a world point relative to G.camera. */
  function locate(pos) {
    spatial.gain = 1; spatial.pan = 0;
    const e = G.camera?.matrixWorld?.elements;
    if (!e || !pos) return spatial;
    const dx = (pos.x ?? pos[0] ?? 0) - e[12], dy = (pos.y ?? pos[1] ?? 0) - e[13], dz = (pos.z ?? pos[2] ?? 0) - e[14];
    const d = Math.hypot(dx, dy, dz);
    if (d > MAX_HEAR_DIST) { spatial.gain = 0; return spatial; }
    const far = Math.max(0, d - 5) / 16;
    spatial.gain = 1 / (1 + far * far);
    spatial.pan = clamp((dx * e[0] + dy * e[1] + dz * e[2]) / Math.max(d, 2), -1, 1) * 0.75;
    return spatial;
  }

  function cuePlayedRecently(name, withinMs) {
    const at = recentCue.get(name);
    return at !== undefined && nowMs() - at < withinMs;
  }

  function onVisibility() {
    if (!ctx) return;
    if (document.hidden) { if (ctx.state === 'running') ctx.suspend().catch(() => {}); }
    else { resumeContext(); checkNext = true; checkClock(); }
  }

  const onGesture = () => api.unlock();

  const api = {
    /** Read settings, hook lifecycle events. Safe to call more than once; never throws. */
    init() {
      if (inited) return;
      inited = true;
      readSettings();
      if (typeof window === 'undefined') return;
      try { if (new URLSearchParams(window.location.search).get('mute') === '1') muted = true; } catch { /* no location */ }
      for (const type of ['pointerdown', 'touchend', 'keydown', 'click']) {
        window.addEventListener(type, onGesture, { capture: true, passive: true });
        offs.push(() => window.removeEventListener(type, onGesture, { capture: true }));
      }
      document.addEventListener('visibilitychange', onVisibility);
      offs.push(() => document.removeEventListener('visibilitychange', onVisibility));
      const on = (name, fn) => offs.push(G.events.on(name, fn));
      on('settings:changed', (p) => api.setVolumes(p?.settings ?? G.settings ?? {}));
      // Story cues nobody else plays; a same-named effect from another module within the dedupe window wins.
      on('boss:start', () => api.stinger('boss_intro'));
      on('chapter:failed', () => api.stinger('fail'));
      on('chapter:complete', () => api.stinger('victory'));
      on('halfling:downed', () => api.playSfx('milo_down', { pos: G.halfling?.pos }));
      on('chapter:loaded', (p) => {
        // No beat sets ambience: follow the chapter (explicit `ambience` field or its biome) unless someone just chose one.
        const ch = p?.chapter ?? G.chapter;
        if (!ch || (!ch.ambience && nowMs() - explicitAmbienceAt < 5000)) return;
        setAmbience(ambienceFor(ch));
      });
      if (globalThis.navigator?.userActivation?.hasBeenActive) api.unlock();
    },

    /** Create/resume the AudioContext. Must run inside a user gesture the first time. */
    unlock() {
      try {
        if (dead) dropContext();
        if (!ctx) {
          createContext();
          if (ctx) {      // a silent buffer started inside the gesture unlocks iOS output
            const src = ctx.createBufferSource();
            src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
            src.connect(ctx.destination); src.start(0);
          }
        }
        resumeContext();
        if (checkNext) { checkNext = false; checkClock(); }
      } catch (err) { console.warn('[audio] unlock failed', err); }
      return !!ctx;
    },

    /**
     * Play a sound effect.
     * @param {string} name SFX id (schema.js)
     * @param {{pos?:{x:number,y:number,z:number}|number[], vol?:number, pitch?:number}} [o] pos = world position for pan/attenuation
     */
    playSfx(name, o) {
      if (!running()) return false;
      try {
        const twin = SFX_STINGER[name];
        if (twin && name !== 'beacon_ignite' && cuePlayedRecently('stinger:' + twin, 1500)) return false;
        const sp = locate(o?.pos);
        if (sp.gain < 0.02) return false;
        const ok = eng.sfx.play(name, {
          vol: (o?.vol ?? 1) * sp.gain, pitch: o?.pitch, pan: sp.pan,
          motif: !(twin === 'beacon' && cuePlayedRecently('stinger:beacon', 3000)),
        });
        if (ok && twin) recentCue.set('sfx:' + name, nowMs());
        return ok;
      } catch (err) { console.warn('[audio] playSfx failed', name, err); return false; }
    },

    /**
     * Crossfade to a music track (MUSIC id, 'none' = silence).
     * @param {string} trackId
     * @param {{fade?:number}|number} [o] crossfade seconds (default 2); a bare number is accepted too
     */
    setMusic(trackId, o) {
      const fade = typeof o === 'number' ? o : o?.fade ?? 2;
      want.music = trackId || 'none'; want.fade = Math.max(0, fade);
      try { eng?.music.setTrack(want.music, { fade: want.fade }); } catch (err) { console.warn('[audio] setMusic failed', trackId, err); }
    },

    /** Combat layer 0..1. Calling this turns off the automatic follow of G.combat.inCombat. */
    setIntensity(v) {
      autoIntensity = false;
      want.intensity = clamp01(v);
      try { eng?.music.setIntensity(want.intensity); } catch (err) { console.warn('[audio] setIntensity failed', err); }
    },

    /** Crossfade to an ambience loop (AMBIENCE id, 'none' = silence). */
    setAmbience(id) {
      explicitAmbienceAt = nowMs();
      setAmbience(id);
    },

    /** Musical cue: 'victory' | 'fail' | 'discover' | 'boss_intro' | 'levelup' | 'beacon'. */
    stinger(name) {
      if (!running()) return false;
      try {
        if (cuePlayedRecently('stinger:' + name, 1000)) return false;
        const twin = STINGER_SFX[name];
        if (twin && cuePlayedRecently('sfx:' + twin, name === 'beacon' ? 3000 : 1500)) return false;
        const ok = eng.music.stinger(name);
        if (ok) recentCue.set('stinger:' + name, nowMs());
        return ok;
      } catch (err) { console.warn('[audio] stinger failed', name, err); return false; }
    },

    /** Bus volumes 0..1; missing keys keep their value. Ambience follows the sfx volume. */
    setVolumes({ music, sfx } = {}) {
      if (typeof music === 'number') want.musicVol = clamp01(music);
      if (typeof sfx === 'number') want.sfxVol = clamp01(sfx);
      try { eng?.setVolumes(want.musicVol, want.sfxVol); } catch (err) { console.warn('[audio] setVolumes failed', err); }
    },

    /** Mute/unmute everything without touching the volume settings. */
    setMuted(on) {
      muted = !!on;
      try { eng?.setMaster(muted ? 0 : 0.9); } catch (err) { console.warn('[audio] setMuted failed', err); }
    },

    /** Per-frame hook: follows G.settings volumes and combat state, keeps the scheduler alive when timers are throttled. */
    update() {
      readSettings();
      if (!eng) return;
      if (autoIntensity) {
        const target = G.combat?.inCombat && !CALM_STATES.has(G.state) ? 1 : 0;
        if (target !== want.intensity) { want.intensity = target; eng.music.setIntensity(target); }
      }
      if (nowMs() - lastTick > TICK_MS * 2.5) tick();
    },

    /** Pause all audio (e.g. app in background). Stays paused until resume(). */
    suspend() {
      userSuspended = true;
      if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    },

    resume() {
      userSuspended = false;
      resumeContext();
    },

    /** Remove listeners and close the context. */
    dispose() {
      for (const off of offs.splice(0)) off();
      dropContext();
      inited = false;
    },

    /** 'off' (no context yet / unsupported) | 'suspended' | 'running' | 'closed' */
    get state() { return ctx ? ctx.state : 'off'; },
    get supported() { return !!AudioCtx; },
    get music() { return want.music; },
    get ambience() { return want.ambience; },
    get intensity() { return want.intensity; },
    get muted() { return muted; },
    get voices() { return eng ? eng.sfx.active : 0; },
  };

  function setAmbience(id) {
    want.ambience = id || 'none';
    try { eng?.ambience.set(want.ambience); } catch (err) { console.warn('[audio] setAmbience failed', id, err); }
  }

  return api;
}
