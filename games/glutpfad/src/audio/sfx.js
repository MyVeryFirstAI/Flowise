// Synthesis kit (noise buffers, envelopes, instrument voices, reverb) and every sound effect of the game.
// Everything is built on a BaseAudioContext, so the same graphs render live or in an OfflineAudioContext.
import { clamp } from '../core/util.js';

const EPS = 1e-4;
const BELL_RATIOS = [1, 2.76, 5.4];
const BELL_AMPS = [1, 0.42, 0.18];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** MIDI note number → frequency in Hz. */
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** The ember leitmotif (Milo / die Herdglut): five notes as [scale degree, beats]. */
export const EMBER_MOTIF = [[0, 1.5], [4, 0.5], [3, 1], [1, 1], [2, 2]];

/**
 * Low-level synthesis helpers bound to one audio context.
 * @param {BaseAudioContext} ctx
 * @param {() => number} [rand] random source in [0,1) (seedable for offline previews)
 */
export function createKit(ctx, rand = Math.random) {
  const nyq = ctx.sampleRate / 2 - 300;
  const hz = (f) => clamp(f, 12, nyq);
  const rr = (a, b) => a + (b - a) * rand();
  const buffers = new Map();

  /** Shared looping noise buffers: 'white' | 'pink' | 'brown' | 'crackle'. Created once, reused by every voice. */
  function buffer(kind) {
    let buf = buffers.get(kind);
    if (buf) return buf;
    const len = Math.floor(ctx.sampleRate * (kind === 'crackle' ? 4 : 2));
    buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    if (kind === 'white') {
      for (let i = 0; i < len; i++) d[i] = rand() * 2 - 1;
    } else if (kind === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = rand() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
      }
    } else if (kind === 'brown') {
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.02 * (rand() * 2 - 1)) / 1.02; d[i] = last * 3.4; }
    } else {
      // crackle: sparse, sharply decaying bursts (fire, embers, debris)
      const count = Math.floor(len / ctx.sampleRate * 16);
      for (let n = 0; n < count; n++) {
        const at = Math.floor(rand() * (len - 600));
        const amp = Math.pow(rand(), 3) * 0.9 + 0.05;
        const tau = ctx.sampleRate * rr(0.0006, 0.004);
        for (let k = 0; k < 500; k++) d[at + k] += amp * (rand() * 2 - 1) * Math.exp(-k / tau);
      }
    }
    if (kind === 'pink' || kind === 'brown') {
      // remove the loop seam: bend the buffer so its end meets its start
      const gap = d[0] - d[len - 1];
      for (let i = 0; i < len; i++) d[i] += gap * (i / len);
    }
    buffers.set(kind, buf);
    return buf;
  }

  function gain(v = 1) { const g = ctx.createGain(); g.gain.value = v; return g; }

  /** Biquad filter. Note: for lowpass/highpass Q is in dB (−3 = flat), for bandpass it is linear. */
  function filter(type, f, q) {
    const n = ctx.createBiquadFilter();
    n.type = type; n.frequency.value = hz(f);
    n.Q.value = q ?? (type === 'bandpass' ? 1 : -3);
    return n;
  }

  // ---- envelopes (all end at exactly 0 → no clicks) ----
  function perc(param, t, a, peak, dur) {
    const p = Math.max(peak, EPS * 10);
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(p, t + a);
    param.exponentialRampToValueAtTime(Math.max(EPS, p * 0.002), t + dur);
    param.linearRampToValueAtTime(0, t + dur + 0.012);
  }
  function swell(param, t, rise, peak, dur) {
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + rise);
    param.linearRampToValueAtTime(0, t + dur);
  }
  function asr(param, t, a, peak, dur, r) {
    a = Math.min(a, dur * 0.5); r = Math.min(r, dur * 0.5);
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + a);
    param.setValueAtTime(peak, t + dur - r);
    param.linearRampToValueAtTime(0, t + dur);
  }
  /** Reverse swell: grows exponentially, then is cut off. */
  function rev(param, t, peak, dur) {
    param.setValueAtTime(EPS, t);
    param.exponentialRampToValueAtTime(Math.max(peak, EPS * 10), t + dur - 0.05);
    param.linearRampToValueAtTime(0, t + dur);
  }
  function shape(param, t, o) {
    const vol = o.vol ?? 0.5;
    if (o.shape === 'swell') swell(param, t, o.rise ?? o.dur * 0.4, vol, o.dur);
    else if (o.shape === 'asr') asr(param, t, o.a ?? 0.03, vol, o.dur, o.r ?? 0.1);
    else if (o.shape === 'rev') rev(param, t, vol, o.dur);
    else perc(param, t, o.a ?? 0.004, vol, o.dur);
  }
  /** Freeze a param at its current value from time t on (so a new ramp can start there without a jump). */
  function hold(param, t) {
    if (param.cancelAndHoldAtTime) { param.cancelAndHoldAtTime(t); return; }
    const v = param.value;
    param.cancelScheduledValues(t);
    param.setValueAtTime(v, t);
  }
  /** Frequency glide f → (fm at rise) → f1 at the end. */
  function glide(param, t, o) {
    param.setValueAtTime(hz(o.f), t);
    if (o.fm) param.exponentialRampToValueAtTime(hz(o.fm), t + (o.rise ?? o.dur * 0.4));
    if (o.f1) param.exponentialRampToValueAtTime(hz(o.f1), t + (o.bend ?? o.dur));
  }
  /** LFO into an AudioParam; returns the depth gain node. */
  function lfo(param, t, dur, rate, depth, type = 'sine') {
    const osc = ctx.createOscillator(), g = gain(depth);
    osc.type = type; osc.frequency.value = rate;
    osc.connect(g); g.connect(param);
    osc.start(t); osc.stop(t + dur + 0.06);
    return g;
  }
  /** Tremolo stage (amplitude modulation 0..depth) inserted after `node`; returns the new tail node. */
  function tremolo(node, t, dur, rate, depth, type) {
    const g = gain(1 - depth * 0.5);
    lfo(g.gain, t, dur, rate, depth * 0.5, type);
    node.connect(g);
    return g;
  }

  // ---- basic generators ----
  /**
   * One oscillator with pitch glide and amplitude envelope.
   * o: {type, f, fm, f1, bend, dur, vol, a, shape, rise, r, vib:[rate,cents], trem:[rate,depth], ft, ff, q}
   */
  function tone(dest, t, o) {
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    glide(osc.frequency, t, o);
    if (o.vib) lfo(osc.detune, t, o.dur, o.vib[0], o.vib[1]);
    const g = ctx.createGain();
    shape(g.gain, t, o);
    let node = osc;
    if (o.ft) { const f = filter(o.ft, o.ff, o.q); node.connect(f); node = f; }
    if (o.trem) node = tremolo(node, t, o.dur, o.trem[0], o.trem[1]);
    node.connect(g); g.connect(dest);
    osc.start(t); osc.stop(t + o.dur + 0.04);
    return osc;
  }

  /**
   * Filtered noise burst / whoosh.
   * o: {kind, dur, vol, a, shape, rise, r, ft, f, fm, f1, q, rate, trem:[rate,depth]}
   */
  function noise(dest, t, o) {
    const src = ctx.createBufferSource();
    src.buffer = buffer(o.kind || 'white');
    src.loop = true;
    if (o.rate) src.playbackRate.value = o.rate;
    const g = ctx.createGain();
    shape(g.gain, t, o);
    let node = src;
    if (o.ft) { const f = filter(o.ft, o.f, o.q); glide(f.frequency, t, o); node.connect(f); node = f; }
    if (o.trem) node = tremolo(node, t, o.dur, o.trem[0], o.trem[1]);
    node.connect(g); g.connect(dest);
    src.start(t, rand() * (src.buffer.duration - 0.1)); src.stop(t + o.dur + 0.04);
    return src;
  }

  /** Struck metal / bell: inharmonic sine partials, higher ones decay faster. o: {dur, vol, ratios, amps, a} */
  function bell(dest, t, f, o = {}) {
    const ratios = o.ratios || BELL_RATIOS, amps = o.amps || BELL_AMPS;
    const dur = o.dur ?? 1, vol = o.vol ?? 0.3;
    for (let i = 0; i < ratios.length; i++) {
      const pf = f * ratios[i];
      if (pf < nyq) tone(dest, t, { f: pf, dur: dur / (1 + i * 0.55), vol: vol * amps[i], a: o.a ?? 0.003 });
    }
  }

  /**
   * Formant voice for creatures and grunts: glottal saw (+breath) → roughness AM → parallel band-passes.
   * o: {pitch:[[time01,hz]…], dur, type, formants:[[hz,q,gain,hzEnd?]…], am:[rate,depth], vib:[rate,cents], breath, vol, a, r}
   */
  function voice(dest, t, o) {
    const dur = o.dur;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sawtooth';
    osc.frequency.setValueAtTime(hz(o.pitch[0][1]), t);
    for (let i = 1; i < o.pitch.length; i++) osc.frequency.exponentialRampToValueAtTime(hz(o.pitch[i][1]), t + o.pitch[i][0] * dur);
    if (o.vib) lfo(osc.detune, t, dur, o.vib[0], o.vib[1]);
    let pre = gain(1);
    osc.connect(pre);
    if (o.breath) {
      const src = ctx.createBufferSource(), bg = gain(o.breath);
      src.buffer = buffer('pink'); src.loop = true;
      src.connect(bg); bg.connect(pre);
      src.start(t, rand() * 1.8); src.stop(t + dur + 0.04);
    }
    if (o.am) pre = tremolo(pre, t, dur, o.am[0], o.am[1], 'triangle');
    const env = ctx.createGain();
    asr(env.gain, t, o.a ?? 0.03, o.vol ?? 0.5, dur, o.r ?? Math.min(0.12, dur * 0.4));
    for (const [f, q, g, fEnd] of o.formants) {
      const bp = filter('bandpass', f, q), fg = gain(g);
      if (fEnd) { bp.frequency.setValueAtTime(hz(f), t); bp.frequency.exponentialRampToValueAtTime(hz(fEnd), t + dur * 0.6); }
      pre.connect(bp); bp.connect(fg); fg.connect(env);
    }
    env.connect(dest);
    osc.start(t); osc.stop(t + dur + 0.04);
  }

  /** Wood / rope / hinge creak: slow irregular saw pulses through a resonant band-pass. o: {f, f1, dur, bp, bp1, q, vol} */
  function creak(dest, t, o) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const n = Math.max(3, Math.round(o.dur * 12));
    osc.frequency.setValueAtTime(o.f, t);
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      osc.frequency.linearRampToValueAtTime((o.f + ((o.f1 ?? o.f) - o.f) * k) * rr(0.72, 1.3), t + k * o.dur);
    }
    const bp = filter('bandpass', o.bp, o.q ?? 4);
    if (o.bp1) { bp.frequency.setValueAtTime(o.bp, t); bp.frequency.exponentialRampToValueAtTime(o.bp1, t + o.dur); }
    const g = ctx.createGain();
    asr(g.gain, t, 0.03, o.vol ?? 0.4, o.dur, 0.06);
    osc.connect(bp); bp.connect(g); g.connect(dest);
    osc.start(t); osc.stop(t + o.dur + 0.04);
  }

  // ---- instrument voices (music, stingers, fanfare-like effects) ----
  /**
   * Sustained ensemble voice (pad, drone, choir, brass or string section) for a set of frequencies.
   * p: {wave, n, det, cutoff, cutoff1, formants, a, r, vib:[rate,cents], trem:[rate,depth]}
   */
  function sustain(dest, t, freqs, dur, vol, p) {
    const n = p.n ?? 2, a = Math.min(p.a ?? 1, dur * 0.6), r = p.r ?? 1.5;
    const end = t + dur + r;
    const env = ctx.createGain();
    const peak = vol / Math.pow(freqs.length * n, 0.6);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + a);
    env.gain.setValueAtTime(peak, t + dur);
    env.gain.linearRampToValueAtTime(0, end);
    const vib = p.vib ? gain(p.vib[1]) : null;
    if (vib) {
      const l = ctx.createOscillator();
      l.frequency.value = p.vib[0] * rr(0.92, 1.08);
      l.connect(vib); l.start(t); l.stop(end + 0.05);
    }
    for (const f of freqs) {
      for (let k = 0; k < n; k++) {
        const osc = ctx.createOscillator();
        osc.type = p.wave || 'sawtooth';
        osc.frequency.value = hz(f);
        osc.detune.value = n > 1 ? (k === 0 ? -1 : 1) * (p.det ?? 8) * rr(0.6, 1.4) : 0;
        if (vib) vib.connect(osc.detune);
        osc.connect(env);
        osc.start(t); osc.stop(end + 0.05);
      }
    }
    let node = env;
    if (p.trem) node = tremolo(node, t, dur + r, p.trem[0] * rr(0.95, 1.05), p.trem[1]);
    if (p.formants) {
      for (const [f, q, g] of p.formants) {
        const bp = filter('bandpass', f, q), fg = gain(g * 2.2);
        node.connect(bp); bp.connect(fg); fg.connect(dest);
      }
    } else {
      const lp = filter('lowpass', p.cutoff ?? 1000, p.q ?? -2);
      if (p.cutoff1) {
        lp.frequency.setValueAtTime(hz(p.cutoff), t);
        lp.frequency.linearRampToValueAtTime(hz(p.cutoff1), t + a * 1.5);
        lp.frequency.setTargetAtTime(hz((p.cutoff + p.cutoff1) * 0.5), t + a * 1.5, 0.4);
      }
      node.connect(lp); lp.connect(dest);
    }
  }

  /** Bowed-string-like lead note. p: {thin, bright, a, r} */
  function bowed(dest, t, f, dur, vel = 1, p = {}) {
    const a = Math.min(p.a ?? 0.09, dur * 0.4), r = p.r ?? 0.24;
    const end = t + dur + r;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.3 * vel, t + a);
    env.gain.linearRampToValueAtTime(0.24 * vel, t + Math.max(a + 0.01, dur * 0.7));
    env.gain.setValueAtTime(0.24 * vel, t + dur);
    env.gain.linearRampToValueAtTime(0, end);
    const lp = filter('lowpass', Math.min(f * 3.5 + 500, 3400) * (p.bright ?? 1), 1);
    let vib = null;
    if (dur > 0.45) {
      vib = gain(0);
      const l = ctx.createOscillator();
      l.frequency.value = 5.3 * rr(0.94, 1.06);
      l.connect(vib); l.start(t); l.stop(end + 0.03);
      vib.gain.setValueAtTime(0, t + 0.2);
      vib.gain.linearRampToValueAtTime(13, t + 0.55);
    }
    const count = p.thin ? 1 : 2;
    for (let k = 0; k < count; k++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = hz(f);
      osc.detune.value = k ? 7 : -3;
      if (vib) vib.connect(osc.detune);
      osc.connect(env);
      osc.start(t); osc.stop(end + 0.03);
    }
    env.connect(lp); lp.connect(dest);
  }

  /** Plucked string (harp / lute). p: {wave, decay, bright} */
  function pluck(dest, t, f, vel = 1, p = {}) {
    const decay = p.decay ?? 1.6;
    const osc = ctx.createOscillator();
    osc.type = p.wave || 'triangle';
    osc.frequency.value = hz(f);
    const lp = filter('lowpass', f * 2, 0);
    lp.frequency.setValueAtTime(hz(f * (p.bright ?? 6)), t);
    lp.frequency.exponentialRampToValueAtTime(hz(f * 1.4), t + decay * 0.35);
    const g = ctx.createGain();
    perc(g.gain, t, 0.004, 0.34 * vel, decay);
    osc.connect(lp); lp.connect(g); g.connect(dest);
    osc.start(t); osc.stop(t + decay + 0.05);
  }

  /** Breathy flute / whistle-like lead note. */
  function flute(dest, t, f, dur, vel = 1) {
    const r = 0.16, end = t + dur + r;
    const env = ctx.createGain();
    asr(env.gain, t, 0.07, 0.26 * vel, dur + r, r);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = gain(0.13);
    o1.frequency.value = hz(f); o2.type = 'triangle'; o2.frequency.value = hz(f * 2);
    if (dur > 0.4) {
      const depth = lfo(o1.detune, t, dur + r, 4.9, 0);
      depth.gain.setValueAtTime(0, t + 0.18);
      depth.gain.linearRampToValueAtTime(10, t + 0.5);
    }
    o1.connect(env); o2.connect(g2); g2.connect(env);
    env.connect(dest);
    o1.start(t); o1.stop(end + 0.03); o2.start(t); o2.stop(end + 0.03);
    noise(dest, t, { kind: 'pink', ft: 'bandpass', f: f * 2, q: 1.2, dur: Math.min(dur + r, 0.5), shape: 'swell', rise: 0.04, vol: 0.05 * vel });
  }

  /** Low brass-like note: two saws, filter opens with the attack. */
  function brass(dest, t, f, dur, vel = 1) {
    const r = 0.18, end = t + dur + r;
    const env = ctx.createGain();
    asr(env.gain, t, 0.035, 0.26 * vel, dur + r, r);
    const lp = filter('lowpass', f * 1.2, 2);
    lp.frequency.setValueAtTime(hz(f * 1.2), t);
    lp.frequency.linearRampToValueAtTime(hz(f * 5), t + 0.07);
    lp.frequency.setTargetAtTime(hz(f * 3), t + 0.07, 0.2);
    for (let k = 0; k < 2; k++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth'; osc.frequency.value = hz(f); osc.detune.value = k ? 6 : -6;
      osc.connect(env); osc.start(t); osc.stop(end + 0.03);
    }
    env.connect(lp); lp.connect(dest);
  }

  /** Percussion hit: 'frame' | 'taiko' | 'tom' | 'rim' | 'shaker' | 'timp' | 'anvil'. */
  function drum(dest, t, kind, vel = 1) {
    switch (kind) {
      case 'frame':
        tone(dest, t, { f: 98, f1: 52, bend: 0.12, dur: 0.3, vol: 0.7 * vel });
        noise(dest, t, { kind: 'pink', ft: 'lowpass', f: 520, dur: 0.05, vol: 0.28 * vel });
        break;
      case 'taiko':
        tone(dest, t, { f: 80, f1: 37, bend: 0.2, dur: 0.62, vol: 0.95 * vel });
        tone(dest, t, { type: 'triangle', f: 160, f1: 72, dur: 0.12, vol: 0.22 * vel });
        noise(dest, t, { kind: 'brown', ft: 'lowpass', f: 330, dur: 0.15, vol: 0.6 * vel });
        noise(dest, t, { ft: 'bandpass', f: 1800, q: 1.5, dur: 0.014, vol: 0.14 * vel });
        break;
      case 'tom':
        tone(dest, t, { f: 150, f1: 88, bend: 0.1, dur: 0.22, vol: 0.5 * vel });
        noise(dest, t, { kind: 'pink', ft: 'lowpass', f: 700, dur: 0.04, vol: 0.16 * vel });
        break;
      case 'rim':
        noise(dest, t, { ft: 'bandpass', f: 1900, q: 3, dur: 0.03, vol: 0.3 * vel });
        tone(dest, t, { f: 820, f1: 600, dur: 0.03, vol: 0.14 * vel });
        break;
      case 'shaker':
        noise(dest, t, { ft: 'highpass', f: 5500, dur: 0.045, a: 0.008, vol: 0.12 * vel });
        break;
      case 'timp':
        tone(dest, t, { f: 88, f1: 80, bend: 0.1, dur: 1.0, vol: 0.7 * vel });
        tone(dest, t, { f: 132, f1: 121, bend: 0.1, dur: 0.5, vol: 0.2 * vel });
        noise(dest, t, { kind: 'pink', ft: 'lowpass', f: 600, dur: 0.05, vol: 0.3 * vel });
        break;
      default: // anvil
        bell(dest, t, 830, { ratios: [1, 1.51, 2.37, 3.31, 4.6], amps: [0.4, 0.35, 0.3, 0.2, 0.1], dur: 0.7, vol: 0.5 * vel });
        noise(dest, t, { ft: 'highpass', f: 4000, dur: 0.02, vol: 0.2 * vel });
    }
  }

  /**
   * Convolution-free reverb: feedback delay network with a Householder mixing matrix and damped loops.
   * @returns {{input: GainNode, output: GainNode}}
   */
  function reverb({ lines = 8, time = 2.4, damp = 3000, size = 1 } = {}) {
    const lens = [0.0317, 0.0371, 0.0413, 0.0479, 0.0539, 0.0613, 0.0677, 0.0731];
    lines = lines <= 4 ? 4 : 8;
    const step = 8 / lines;
    const input = gain(1), output = gain(1), mix = gain(-2 / lines);
    const merger = ctx.createChannelMerger(2);
    for (let i = 0; i < lines; i++) {
      const len = lens[i * step] * size;
      const d = ctx.createDelay(0.25);
      d.delayTime.value = len;
      const lp = filter('lowpass', damp, -6);                 // no resonance: keeps the loop stable
      const fb = gain(Math.pow(10, -3 * len / time));
      input.connect(d); d.connect(lp); lp.connect(fb);
      fb.connect(d); fb.connect(mix); mix.connect(d);        // x_j = y_j − (2/N)·Σy
      lp.connect(merger, 0, i % 2);
    }
    merger.connect(output);
    return { input, output };
  }

  /** StereoPanner when available (older Safari lacks it), otherwise null. */
  function panner(pan = 0) {
    if (!ctx.createStereoPanner) return null;
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    return p;
  }

  return { ctx, rand, rr, hz, buffer, gain, filter, perc, swell, asr, hold, lfo, tremolo, tone, noise, bell, voice, creak,
    sustain, bowed, pluck, flute, brass, drum, reverb, panner };
}

const CHOIR_AH = { wave: 'sawtooth', n: 2, det: 12, formants: [[720, 5, 1], [1180, 6, 0.5], [2700, 7, 0.14]], a: 0.9, r: 1.4, vib: [4.8, 12] };

// ---- sound definitions: (K, out, t, p, opts) → duration in seconds. p = pitch multiplier. ----
const S = {
  // weapons
  swing(K, o, t, p) {
    K.noise(o, t, { dur: 0.24, shape: 'swell', rise: 0.09, vol: 0.5, ft: 'bandpass', f: 500 * p, fm: 1900 * p, f1: 700 * p, q: 1.4 });
    return 0.26;
  },
  swing_heavy(K, o, t, p) {
    K.noise(o, t, { dur: 0.42, shape: 'swell', rise: 0.17, vol: 0.55, ft: 'bandpass', f: 300 * p, fm: 1300 * p, f1: 360 * p, q: 1.2 });
    K.noise(o, t, { kind: 'brown', dur: 0.38, shape: 'swell', rise: 0.16, vol: 0.6, ft: 'lowpass', f: 420 });
    return 0.45;
  },
  hit_flesh(K, o, t, p) {
    K.tone(o, t, { f: 150 * p, f1: 50, dur: 0.14, vol: 0.8 });
    K.noise(o, t, { kind: 'pink', ft: 'lowpass', f: 900, dur: 0.09, vol: 0.7 });
    K.noise(o, t + 0.005, { ft: 'bandpass', f: 2200 * p, q: 2, dur: 0.045, vol: 0.22 });
    return 0.18;
  },
  hit_metal(K, o, t, p) {
    K.bell(o, t, 560 * p, { ratios: [1, 2.32, 3.71, 5.43, 6.9], amps: [0.5, 0.42, 0.3, 0.2, 0.12], dur: 0.55, vol: 0.5 });
    K.noise(o, t, { ft: 'highpass', f: 3500, dur: 0.035, vol: 0.4 });
    K.tone(o, t, { f: 180, f1: 70, dur: 0.08, vol: 0.5 });
    return 0.6;
  },
  hit_stone(K, o, t, p) {
    K.noise(o, t, { kind: 'brown', ft: 'lowpass', f: 700, dur: 0.12, vol: 0.9 });
    K.tone(o, t, { f: 190 * p, f1: 80, dur: 0.09, vol: 0.6 });
    K.noise(o, t + 0.02, { ft: 'bandpass', f: 2600 * p, q: 1.5, dur: 0.07, vol: 0.2 });
    K.noise(o, t + 0.09, { ft: 'bandpass', f: 1800 * p, q: 1.2, dur: 0.08, a: 0.01, vol: 0.09 });
    return 0.2;
  },
  block(K, o, t, p) {
    K.tone(o, t, { type: 'triangle', f: 230 * p, f1: 105, dur: 0.13, vol: 0.7 });
    K.noise(o, t, { kind: 'pink', ft: 'bandpass', f: 1100 * p, q: 1.2, dur: 0.09, vol: 0.7 });
    K.bell(o, t, 860 * p, { ratios: [1, 2.4], amps: [0.25, 0.12], dur: 0.22, vol: 1 });
    return 0.25;
  },
  parry(K, o, t, p) {
    K.bell(o, t, 1900 * p, { ratios: [1, 1.47, 2.09, 2.9], amps: [0.4, 0.3, 0.25, 0.15], dur: 0.75, vol: 1 });
    K.noise(o, t, { ft: 'highpass', f: 5000, dur: 0.03, vol: 0.35 });
    K.tone(o, t, { f: 300, f1: 120, dur: 0.05, vol: 0.3 });
    return 0.8;
  },
  bow_draw(K, o, t, p) {
    K.creak(o, t, { f: 38 * p, f1: 66 * p, dur: 0.5, bp: 1100, bp1: 1700, q: 5, vol: 0.5 });
    K.tone(o, t, { type: 'triangle', f: 170 * p, f1: 255 * p, dur: 0.5, shape: 'swell', rise: 0.44, vol: 0.1 });
    return 0.55;
  },
  bow_release(K, o, t, p) {
    K.tone(o, t, { type: 'triangle', f: 250 * p, f1: 170 * p, dur: 0.28, vol: 0.55, vib: [38, 70] });
    K.tone(o, t, { f: 500 * p, f1: 330 * p, dur: 0.1, vol: 0.2 });
    K.noise(o, t, { ft: 'bandpass', f: 2500, f1: 6000, q: 1, dur: 0.2, shape: 'swell', rise: 0.03, vol: 0.3 });
    return 0.32;
  },
  arrow_hit(K, o, t, p) {
    K.tone(o, t, { f: 320 * p, f1: 110, dur: 0.07, vol: 0.7 });
    K.noise(o, t, { kind: 'pink', ft: 'lowpass', f: 1200, dur: 0.05, vol: 0.6 });
    K.noise(o, t, { ft: 'bandpass', f: 1100 * p, q: 6, dur: 0.06, vol: 0.5 });
    K.tone(o, t + 0.01, { type: 'triangle', f: 95 * p, dur: 0.2, vol: 0.14, vib: [30, 90] });
    return 0.24;
  },
  throw(K, o, t, p) {
    K.noise(o, t, { dur: 0.4, shape: 'swell', rise: 0.14, vol: 0.6, ft: 'bandpass', f: 420 * p, fm: 1000 * p, f1: 500 * p, q: 2, trem: [19, 0.8] });
    return 0.42;
  },

  // magic
  spell_cast(K, o, t, p) {
    K.tone(o, t, { f: 320 * p, f1: 960 * p, dur: 0.5, shape: 'swell', rise: 0.32, vol: 0.25 });
    K.tone(o, t, { f: 483 * p, f1: 1446 * p, dur: 0.5, shape: 'swell', rise: 0.32, vol: 0.12 });
    K.noise(o, t, { ft: 'bandpass', f: 1500, f1: 5000, q: 2, dur: 0.55, shape: 'swell', rise: 0.36, vol: 0.2 });
    K.bell(o, t + 0.3, 1400 * p, { dur: 0.5, vol: 0.15 });
    return 0.85;
  },
  spell_fire(K, o, t, p) {
    K.noise(o, t, { kind: 'pink', ft: 'bandpass', f: 300 * p, f1: 2600 * p, q: 0.8, dur: 0.7, shape: 'swell', rise: 0.3, vol: 0.7 });
    K.noise(o, t, { kind: 'crackle', ft: 'highpass', f: 1800, dur: 0.95, shape: 'swell', rise: 0.22, vol: 0.8 });
    K.tone(o, t + 0.12, { f: 95, f1: 45, dur: 0.5, vol: 0.6 });
    return 1.0;
  },
  spell_nature(K, o, t, p) {
    const steps = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];
    for (let i = 0; i < 4; i++) K.bell(o, t + i * 0.075, 880 * p * steps[Math.floor(K.rr(i, i + 2.99))], { dur: 0.7, vol: 0.16 });
    K.noise(o, t, { ft: 'highpass', f: 4500, dur: 0.6, shape: 'swell', vol: 0.14, trem: [13, 0.7] });
    return 1.0;
  },
  spell_rune(K, o, t, p) {
    K.bell(o, t, 82 * p, { ratios: [1, 1.48, 2.03, 2.71, 3.62, 4.9], amps: [0.6, 0.5, 0.36, 0.25, 0.15, 0.08], dur: 1.7, vol: 1, a: 0.004 });
    K.noise(o, t, { kind: 'brown', ft: 'lowpass', f: 500, dur: 0.1, vol: 0.7 });
    K.tone(o, t, { f: 41 * p, dur: 1.0, vol: 0.35, a: 0.02 });
    return 1.75;
  },
  spell_lightning(K, o, t, p) {
    const osc = K.tone(o, t, { type: 'sawtooth', f: 1800 * p, dur: 0.27, vol: 0.3, ft: 'highpass', ff: 900 });
    for (let i = 1; i < 16; i++) osc.frequency.setValueAtTime(K.rr(600, 3400) * p, t + i * 0.016);
    K.noise(o, t, { ft: 'highpass', f: 2500, dur: 0.09, vol: 0.6, a: 0.001 });
    K.noise(o, t + 0.03, { kind: 'brown', ft: 'lowpass', f: 320, dur: 0.5, vol: 0.6 });
    return 0.55;
  },
  spell_frost(K, o, t, p) {
    for (let i = 0; i < 5; i++) K.tone(o, t + i * 0.05, { f: K.rr(2200, 6200) * p, dur: 0.5, vol: 0.08, trem: [K.rr(17, 31), 0.85] });
    K.noise(o, t, { ft: 'highpass', f: 6000, dur: 0.7, shape: 'swell', rise: 0.1, vol: 0.13 });
    K.tone(o, t, { f: 3000 * p, f1: 1800 * p, dur: 0.6, vol: 0.06 });
    K.noise(o, t, { ft: 'bandpass', f: 3200, q: 4, dur: 0.03, vol: 0.3 });
    return 0.75;
  },
  spell_shadow(K, o, t, p) {
    const d = 0.7;
    K.noise(o, t, { kind: 'brown', ft: 'lowpass', f: 200, f1: 900, dur: d, shape: 'rev', vol: 0.9 });
    K.tone(o, t, { type: 'sawtooth', f: 55 * p, dur: d, shape: 'rev', vol: 0.3, ft: 'lowpass', ff: 420 });
    K.tone(o, t, { type: 'sawtooth', f: 58.3 * p, dur: d, shape: 'rev', vol: 0.3, ft: 'lowpass', ff: 420 });
    K.tone(o, t + d - 0.03, { f: 72, f1: 30, dur: 0.36, vol: 0.7 });
    return d + 0.36;
  },
  explosion(K, o, t) {
    K.noise(o, t, { kind: 'brown', ft: 'lowpass', f: 2200, f1: 90, dur: 1.3, a: 0.002, vol: 1.1 });
    K.noise(o, t, { ft: 'bandpass', f: 1200, f1: 300, q: 0.7, dur: 0.35, vol: 0.5 });
    K.tone(o, t, { f: 110, f1: 28, dur: 0.7, vol: 0.9 });
    K.noise(o, t + 0.1, { kind: 'crackle', ft: 'highpass', f: 1500, dur: 1.2, shape: 'swell', rise: 0.25, vol: 0.5 });
    return 1.4;
  },

  // movement
  step_grass(K, o, t, p) {
    K.noise(o, t, { kind: 'pink', ft: 'bandpass', f: K.rr(1100, 1900) * p, q: 0.9, dur: K.rr(0.07, 0.1), a: 0.012, vol: 0.5 });
    K.noise(o, t, { kind: 'brown', ft: 'lowpass', f: 220, dur: 0.05, vol: 0.4 });
    return 0.12;
  },
  step_stone(K, o, t, p) {
    K.noise(o, t, { ft: 'bandpass', f: K.rr(2000, 3200) * p, q: 2.2, dur: 0.035, vol: 0.3 });
    K.tone(o, t, { f: K.rr(130, 170), f1: 80, dur: 0.045, vol: 0.3 });
    K.noise(o, t + 0.02, { kind: 'pink', ft: 'bandpass', f: 900, q: 1, dur: 0.06, a: 0.02, vol: 0.1 });
    return 0.1;
  },
  step_snow(K, o, t, p) {
    K.noise(o, t, { ft: 'bandpass', f: K.rr(900, 1400) * p, f1: 600, q: 1.6, dur: 0.13, shape: 'swell', rise: 0.03, vol: 0.34 });
    K.noise(o, t + 0.06, { ft: 'bandpass', f: 1800 * p, q: 3, dur: 0.05, a: 0.01, vol: 0.14 });
    return 0.15;
  },
  step_water(K, o, t, p) {
    K.noise(o, t, { ft: 'bandpass', f: 500 * p, f1: K.rr(1500, 2200), q: 1.1, dur: 0.2, shape: 'swell', rise: 0.04, vol: 0.32 });
    K.tone(o, t + K.rr(0.03, 0.08), { f: K.rr(350, 500), f1: K.rr(800, 1100), dur: 0.06, vol: 0.15 });
    return 0.22;
  },
  step_mud(K, o, t, p) {
    K.noise(o, t, { kind: 'pink', ft: 'lowpass', f: 500 * p, f1: 900, dur: 0.14, shape: 'swell', rise: 0.03, vol: 0.5 });
    K.tone(o, t + 0.05, { f: K.rr(180, 240), f1: K.rr(380, 480), dur: 0.07, vol: 0.2 });
    return 0.16;
  },
  step_wood(K, o, t, p) {
    K.tone(o, t, { f: K.rr(170, 210) * p, f1: 115, dur: 0.075, vol: 0.4 });
    K.noise(o, t, { kind: 'pink', ft: 'bandpass', f: K.rr(450, 600), q: 6, dur: 0.06, vol: 0.6 });
    if (K.rand() < 0.2) K.creak(o, t + 0.03, { f: 40, f1: 55, dur: 0.12, bp: 1200, q: 5, vol: 0.12 });
    return 0.16;
  },
  dodge(K, o, t, p) {
    K.noise(o, t, { kind: 'pink', ft: 'lowpass', f: 500 * p, fm: 1700 * p, f1: 400, dur: 0.28, shape: 'swell', rise: 0.1, vol: 0.6 });
    K.noise(o, t + 0.2, { ft: 'bandpass', f: 1400, q: 1, dur: 0.07, a: 0.01, vol: 0.12 });
    return 0.3;
  },

  // voices
  hurt(K, o, t, p) {
    K.voice(o, t, { pitch: [[0, 165 * p], [0.25, 185 * p], [1, 115 * p]], dur: 0.2, a: 0.01,
      formants: [[720, 5, 1], [1150, 6, 0.6], [2600, 6, 0.2]], breath: 0.15, vol: 0.9 });
    return 0.24;
  },
  hurt_milo(K, o, t, p) {
    K.voice(o, t, { pitch: [[0, 330 * p], [0.2, 395 * p], [1, 260 * p]], dur: 0.17, a: 0.01,
      formants: [[900, 5, 1], [1500, 6, 0.6], [3000, 6, 0.25]], breath: 0.1, vol: 0.9 });
    return 0.2;
  },
  death_small(K, o, t, p) {
    K.voice(o, t, { pitch: [[0, 620 * p], [0.15, 760 * p], [1, 170 * p]], dur: 0.45, a: 0.01, am: [45, 0.5],
      formants: [[1100, 4, 1, 600], [2300, 5, 0.5, 1200]], breath: 0.1, vol: 0.8 });
    K.noise(o, t + 0.2, { kind: 'pink', ft: 'lowpass', f: 800, dur: 0.3, shape: 'swell', vol: 0.2 });
    return 0.55;
  },
  death_big(K, o, t, p) {
    K.voice(o, t, { pitch: [[0, 150 * p], [0.2, 170 * p], [1, 48 * p]], dur: 1.1, a: 0.04, r: 0.3, am: [19, 0.5],
      formants: [[520, 4, 1, 280], [1000, 5, 0.6, 600], [2300, 6, 0.2]], breath: 0.3, vol: 1 });
    K.tone(o, t + 0.9, { f: 90, f1: 35, dur: 0.3, vol: 0.7 });
    K.noise(o, t + 0.9, { kind: 'brown', ft: 'lowpass', f: 300, dur: 0.25, vol: 0.6 });
    return 1.25;
  },
  wolf_growl(K, o, t, p) {
    K.voice(o, t, { pitch: [[0, 70 * p], [0.5, 84 * p], [1, 66 * p]], dur: 0.9, a: 0.15, r: 0.25, am: [27, 0.75],
      formants: [[420, 4, 1], [950, 5, 0.5], [2300, 5, 0.15]], breath: 0.35, vol: 1.2 });
    return 0.95;
  },
  howl(K, o, t, p) {
    K.voice(o, t, { pitch: [[0, 300 * p], [0.18, 500 * p], [0.7, 480 * p], [1, 330 * p]], dur: 2.2, a: 0.25, r: 0.5,
      vib: [5.2, 22], formants: [[560, 5, 1], [1150, 6, 0.5]], breath: 0.05, vol: 0.8 });
    return 2.3;
  },
  wicht_screech(K, o, t, p) {
    K.voice(o, t, { pitch: [[0, 880 * p], [0.3, 1500 * p], [1, 1050 * p]], dur: 0.36, a: 0.01, am: [58, 0.7],
      formants: [[1800, 4, 1], [3300, 5, 0.7]], breath: 0.08, vol: 0.7 });
    return 0.4;
  },
  harpy_cry(K, o, t, p) {
    K.voice(o, t, { pitch: [[0, 1150 * p], [0.25, 2050 * p], [0.6, 1700 * p], [1, 820 * p]], dur: 0.62, a: 0.02,
      vib: [15, 70], am: [38, 0.35], formants: [[2400, 3, 1], [3900, 4, 0.5]], vol: 0.6 });
    K.noise(o, t, { ft: 'bandpass', f: 3000, q: 1, dur: 0.5, shape: 'swell', vol: 0.1 });
    return 0.66;
  },
  golem_stomp(K, o, t, p) {
    K.tone(o, t, { f: 72 * p, f1: 26, dur: 0.55, vol: 1 });
    K.noise(o, t, { kind: 'brown', ft: 'lowpass', f: 320, dur: 0.4, vol: 0.9 });
    K.noise(o, t + 0.06, { ft: 'bandpass', f: 1500, q: 0.8, dur: 0.3, shape: 'swell', rise: 0.05, vol: 0.15 });
    return 0.6;
  },
  brute_roar(K, o, t, p) {
    K.voice(o, t, { pitch: [[0, 95 * p], [0.2, 122 * p], [0.7, 108 * p], [1, 78 * p]], dur: 1.0, a: 0.06, r: 0.3, am: [23, 0.7],
      formants: [[480, 3, 1, 640], [1050, 4, 0.6, 1300], [2500, 5, 0.2]], breath: 0.4, vol: 1.1 });
    return 1.05;
  },
  boss_roar(K, o, t, p) {
    const f = [[340, 3, 1, 520], [820, 4, 0.7, 1100], [2200, 5, 0.25]];
    K.voice(o, t, { pitch: [[0, 56 * p], [0.15, 70 * p], [0.7, 64 * p], [1, 44 * p]], dur: 2.1, a: 0.12, r: 0.7, am: [16, 0.75],
      formants: f, breath: 0.5, vol: 1.2 });
    K.voice(o, t, { pitch: [[0, 84 * p], [0.15, 105 * p], [0.7, 96 * p], [1, 66 * p]], dur: 2.1, a: 0.15, r: 0.7, am: [21, 0.6],
      formants: f, vol: 0.6 });
    K.tone(o, t, { f: 38, dur: 2.0, shape: 'swell', rise: 0.5, vol: 0.5 });
    return 2.2;
  },
  ghost_wail(K, o, t, p) {
    const f = [[800, 6, 1], [1300, 8, 0.5]];
    K.voice(o, t, { type: 'triangle', pitch: [[0, 480 * p], [0.35, 700 * p], [0.75, 560 * p], [1, 400 * p]], dur: 2.3, a: 0.5, r: 0.9,
      vib: [4.5, 35], formants: f, breath: 0.25, vol: 1.6 });
    K.voice(o, t + 0.1, { type: 'triangle', pitch: [[0, 722 * p], [0.35, 1046 * p], [0.75, 836 * p], [1, 602 * p]], dur: 2.1, a: 0.6, r: 0.9,
      vib: [5.1, 30], formants: f, vol: 0.6 });
    return 2.4;
  },

  // interface
  ui_click(K, o, t) {
    K.tone(o, t, { f: 1250, dur: 0.035, vol: 0.3 });
    K.noise(o, t, { ft: 'bandpass', f: 3000, q: 2, dur: 0.012, vol: 0.25 });
    return 0.05;
  },
  ui_confirm(K, o, t) {
    K.tone(o, t, { type: 'triangle', f: 660, dur: 0.12, vol: 0.3 });
    K.tone(o, t + 0.07, { type: 'triangle', f: 990, dur: 0.24, vol: 0.3 });
    K.tone(o, t + 0.07, { f: 1980, dur: 0.2, vol: 0.06 });
    return 0.33;
  },
  ui_back(K, o, t) {
    K.tone(o, t, { type: 'triangle', f: 620, dur: 0.1, vol: 0.3 });
    K.tone(o, t + 0.07, { type: 'triangle', f: 415, dur: 0.2, vol: 0.3 });
    return 0.28;
  },
  ui_open(K, o, t) {
    K.noise(o, t, { ft: 'highpass', f: 2500, dur: 0.18, shape: 'swell', rise: 0.06, vol: 0.15 });
    K.tone(o, t + 0.05, { type: 'triangle', f: 523, dur: 0.2, vol: 0.22 });
    K.tone(o, t + 0.11, { type: 'triangle', f: 784, dur: 0.26, vol: 0.16 });
    return 0.38;
  },

  // items and rewards
  pickup(K, o, t, p) {
    const f = [1175, 1568, 1976, 2349];
    for (let i = 0; i < 4; i++) K.tone(o, t + i * 0.045, { f: f[i] * p, dur: 0.2, vol: 0.2 });
    K.noise(o, t, { ft: 'highpass', f: 7000, dur: 0.12, a: 0.02, vol: 0.06 });
    return 0.36;
  },
  gold(K, o, t, p) {
    let at = t;
    for (let i = 0; i < 3; i++) {
      K.bell(o, at, K.rr(3200, 4600) * p, { ratios: [1, 1.52, 2.31], amps: [0.3, 0.2, 0.1], dur: 0.17, vol: 1 });
      at += K.rr(0.05, 0.09);
    }
    return 0.4;
  },
  potion(K, o, t, p) {
    K.tone(o, t, { f: 480, f1: 900, dur: 0.04, vol: 0.35 });
    K.noise(o, t, { ft: 'bandpass', f: 1600, q: 3, dur: 0.03, vol: 0.3 });
    for (let i = 0; i < 3; i++) K.tone(o, t + 0.12 + i * 0.13, { f: K.rr(240, 300) * p, f1: K.rr(480, 620) * p, dur: 0.09, vol: 0.3 });
    K.bell(o, t + 0.5, 1320, { dur: 0.45, vol: 0.09 });
    return 0.95;
  },
  levelup(K, o, t) {
    const notes = [62, 66, 69, 74];
    for (let i = 0; i < 4; i++) K.brass(o, t + i * 0.11, mtof(notes[i]), 0.14, 0.9);
    K.sustain(o, t + 0.46, [mtof(62), mtof(69), mtof(74), mtof(78)], 0.7, 0.6, { n: 2, det: 6, cutoff: 600, cutoff1: 2400, a: 0.04, r: 0.5 });
    K.bell(o, t + 0.46, mtof(86), { dur: 1.2, vol: 0.16 });
    K.bell(o, t + 0.62, mtof(93), { dur: 1.0, vol: 0.1 });
    K.drum(o, t + 0.46, 'timp', 0.5);
    return 1.75;
  },
  beacon_ignite(K, o, t, p, opts) {
    K.noise(o, t, { kind: 'pink', ft: 'lowpass', f: 200, f1: 3200, q: 3, dur: 1.1, shape: 'swell', rise: 0.72, vol: 0.9 });
    K.tone(o, t, { f: 60, f1: 140, dur: 0.9, shape: 'swell', rise: 0.62, vol: 0.4 });
    K.noise(o, t + 0.5, { kind: 'brown', ft: 'bandpass', f: 500, q: 0.5, dur: 3.4, shape: 'asr', a: 0.5, r: 1.8, vol: 0.9, trem: [7, 0.25] });
    K.noise(o, t + 0.6, { kind: 'crackle', ft: 'highpass', f: 1500, dur: 3.2, shape: 'asr', a: 0.3, r: 1.6, vol: 0.5 });
    K.sustain(o, t + 0.6, [mtof(50), mtof(57), mtof(62), mtof(66)], 1.9, 0.5, CHOIR_AH);
    if (opts?.motif !== false) {
      // ember leitmotif on bells, D major
      let at = t + 0.75;
      for (const [deg, beats] of EMBER_MOTIF) {
        K.bell(o, at, mtof(74 + MAJOR[deg]), { dur: 1.3, vol: 0.2 });
        at += beats * 0.36;
      }
    }
    return 4.0;
  },
  ember_burst(K, o, t) {
    K.tone(o, t, { f: 220, f1: 1700, dur: 0.18, vol: 0.5, a: 0.02 });
    K.noise(o, t, { ft: 'bandpass', f: 1600, f1: 700, q: 0.7, dur: 0.6, vol: 0.6 });
    K.bell(o, t + 0.03, 1760, { dur: 1.3, vol: 0.16 });
    K.bell(o, t + 0.05, 2637, { dur: 1.1, vol: 0.12 });
    K.tone(o, t, { f: 120, f1: 40, dur: 0.5, vol: 0.8 });
    K.noise(o, t, { kind: 'crackle', ft: 'highpass', f: 2500, dur: 1.2, vol: 0.35 });
    return 1.4;
  },
  heal(K, o, t, p) {
    const notes = [69, 73, 76, 81];
    for (let i = 0; i < 4; i++) {
      K.tone(o, t + i * 0.09, { f: mtof(notes[i]) * p, dur: 0.7, shape: 'asr', a: 0.06, r: 0.42, vol: 0.14 });
      K.tone(o, t + i * 0.09, { f: mtof(notes[i] + 12) * p, dur: 0.5, shape: 'asr', a: 0.06, r: 0.3, vol: 0.04 });
    }
    K.noise(o, t, { ft: 'highpass', f: 5000, dur: 0.9, shape: 'swell', vol: 0.05 });
    return 1.0;
  },
  chest_open(K, o, t) {
    K.noise(o, t, { ft: 'bandpass', f: 2200, q: 3, dur: 0.025, vol: 0.4 });
    K.tone(o, t, { f: 400, f1: 200, dur: 0.04, vol: 0.3 });
    K.creak(o, t + 0.06, { f: 45, f1: 80, dur: 0.55, bp: 900, bp1: 1500, q: 4, vol: 0.5 });
    K.tone(o, t + 0.62, { f: 140, f1: 80, dur: 0.08, vol: 0.5 });
    for (let i = 0; i < 3; i++) K.tone(o, t + 0.5 + i * 0.06, { f: [1568, 1976, 2637][i], dur: 0.3, vol: 0.1 });
    return 0.95;
  },

  // world
  gate(K, o, t) {
    K.noise(o, t, { kind: 'brown', ft: 'bandpass', f: 260, q: 0.9, dur: 2.0, shape: 'asr', a: 0.2, r: 0.4, vol: 1.2, trem: [8, 0.4] });
    K.creak(o, t, { f: 30, f1: 42, dur: 1.9, bp: 600, q: 3, vol: 0.4 });
    for (let i = 0; i < 7; i++) K.bell(o, t + K.rr(0.1, 1.8), K.rr(1800, 2600), { ratios: [1, 1.6, 2.4], amps: [0.3, 0.2, 0.1], dur: 0.09, vol: 0.3 });
    K.tone(o, t + 1.95, { f: 85, f1: 35, dur: 0.4, vol: 0.9 });
    K.noise(o, t + 1.95, { kind: 'brown', ft: 'lowpass', f: 350, dur: 0.3, vol: 0.7 });
    return 2.4;
  },
  lever(K, o, t) {
    for (let i = 0; i < 3; i++) {
      K.noise(o, t + i * 0.07, { ft: 'bandpass', f: 1900, q: 4, dur: 0.02, vol: 0.35 });
      K.tone(o, t + i * 0.07, { f: 500, f1: 300, dur: 0.02, vol: 0.2 });
    }
    K.bell(o, t + 0.24, 640, { ratios: [1, 2.41, 3.9], amps: [0.3, 0.2, 0.12], dur: 0.32, vol: 1 });
    K.tone(o, t + 0.24, { f: 160, f1: 90, dur: 0.08, vol: 0.5 });
    return 0.6;
  },
  bridge(K, o, t) {
    K.creak(o, t, { f: 34, f1: 52, dur: 1.3, bp: 800, q: 4, vol: 0.45 });
    K.noise(o, t, { kind: 'brown', ft: 'lowpass', f: 300, dur: 1.4, shape: 'asr', a: 0.15, r: 0.2, vol: 0.7, trem: [11, 0.45] });
    for (let i = 0; i < 4; i++) {
      const at = t + K.rr(0.15, 1.2);
      K.tone(o, at, { f: K.rr(150, 220), f1: 100, dur: 0.07, vol: 0.3 });
      K.noise(o, at, { kind: 'pink', ft: 'bandpass', f: 520, q: 5, dur: 0.05, vol: 0.4 });
    }
    K.tone(o, t + 1.45, { f: 100, f1: 40, dur: 0.35, vol: 0.9 });
    K.noise(o, t + 1.45, { kind: 'brown', ft: 'lowpass', f: 400, dur: 0.25, vol: 0.8 });
    return 1.85;
  },
  thunder(K, o, t) {
    K.noise(o, t, { ft: 'highpass', f: 1200, dur: 0.12, a: 0.001, vol: 0.6 });
    K.noise(o, t, { ft: 'bandpass', f: 800, q: 0.6, dur: 0.3, vol: 0.6 });
    K.noise(o, t + 0.02, { kind: 'brown', ft: 'lowpass', f: 500, f1: 90, dur: 3.6, a: 0.05, vol: 1.2 });
    for (let i = 0; i < 4; i++) {
      K.noise(o, t + K.rr(0.3, 2.2), { kind: 'brown', ft: 'lowpass', f: K.rr(150, 350), dur: K.rr(0.5, 0.9), shape: 'swell', vol: K.rr(0.4, 0.8) });
    }
    K.tone(o, t, { f: 45, f1: 30, dur: 2.0, vol: 0.4, a: 0.03 });
    return 3.8;
  },
  avalanche(K, o, t) {
    K.noise(o, t, { kind: 'brown', ft: 'lowpass', f: 150, fm: 450, f1: 120, dur: 4.2, shape: 'swell', rise: 1.5, vol: 1.4 });
    K.noise(o, t, { kind: 'pink', ft: 'bandpass', f: 700, q: 0.5, dur: 4.0, shape: 'swell', rise: 1.8, vol: 0.45, trem: [6, 0.3] });
    K.tone(o, t, { f: 36, dur: 4.0, shape: 'swell', rise: 1.6, vol: 0.5, trem: [9, 0.5] });
    for (let i = 0; i < 10; i++) {
      const at = t + K.rr(0.4, 3.4), v = K.rr(0.2, 0.5);
      K.tone(o, at, { f: K.rr(90, 200), f1: 60, dur: 0.1, vol: v });
      K.noise(o, at, { kind: 'pink', ft: 'bandpass', f: K.rr(600, 1400), q: 1.5, dur: 0.06, vol: v * 0.6 });
    }
    return 4.3;
  },
  wind_gust(K, o, t, p) {
    K.noise(o, t, { kind: 'pink', ft: 'bandpass', f: 280 * p, fm: 950 * p, f1: 320 * p, q: 0.9, dur: 2.4, shape: 'swell', rise: 1.0, vol: 0.9 });
    K.noise(o, t, { ft: 'bandpass', f: 1300 * p, fm: 1900 * p, f1: 1200 * p, q: 9, dur: 2.2, shape: 'swell', rise: 1.1, vol: 0.2 });
    return 2.45;
  },

  // story cues
  checkpoint(K, o, t) {
    K.bell(o, t, mtof(74), { ratios: [1, 2, 3.01, 4.2], amps: [1, 0.4, 0.2, 0.1], dur: 1.4, vol: 0.25 });
    K.bell(o, t + 0.16, mtof(81), { ratios: [1, 2, 3.01, 4.2], amps: [1, 0.4, 0.2, 0.1], dur: 1.4, vol: 0.2 });
    K.tone(o, t, { f: mtof(62), dur: 1.4, shape: 'asr', a: 0.2, r: 0.8, vol: 0.08 });
    K.tone(o, t, { f: mtof(69), dur: 1.4, shape: 'asr', a: 0.2, r: 0.8, vol: 0.06 });
    return 1.6;
  },
  objective(K, o, t, p) {
    K.bell(o, t, 988 * p, { dur: 0.6, vol: 0.25 });
    K.bell(o, t + 0.19, 988 * p, { dur: 0.5, vol: 0.09 });
    return 0.75;
  },
  fail(K, o, t) {
    K.brass(o, t, mtof(50), 0.4, 0.9);
    K.brass(o, t + 0.45, mtof(48), 0.4, 0.85);
    K.brass(o, t + 0.9, mtof(46), 1.1, 0.9);
    K.brass(o, t + 0.9, mtof(39), 1.1, 0.7);
    K.drum(o, t, 'taiko', 0.7);
    K.drum(o, t + 0.9, 'taiko', 0.9);
    return 2.3;
  },
  victory(K, o, t) {
    K.brass(o, t, mtof(62), 0.1, 0.9);
    K.brass(o, t + 0.16, mtof(62), 0.1, 0.9);
    K.brass(o, t + 0.32, mtof(69), 0.2, 1);
    K.sustain(o, t + 0.6, [mtof(50), mtof(62), mtof(66), mtof(69), mtof(74)], 0.9, 0.7, { n: 2, det: 6, cutoff: 600, cutoff1: 2400, a: 0.04, r: 0.6 });
    K.bell(o, t + 0.6, mtof(86), { dur: 1.3, vol: 0.14 });
    K.drum(o, t, 'tom', 0.8);
    K.drum(o, t + 0.6, 'taiko', 0.8);
    return 2.2;
  },
  revive(K, o, t) {
    K.tone(o, t, { f: 196, f1: 784, dur: 0.7, shape: 'swell', rise: 0.5, vol: 0.2 });
    K.noise(o, t, { ft: 'bandpass', f: 1000, f1: 4000, q: 1.5, dur: 0.75, shape: 'swell', rise: 0.5, vol: 0.16 });
    for (const m of [74, 78, 81]) K.bell(o, t + 0.5, mtof(m), { dur: 1.0, vol: 0.14 });
    return 1.55;
  },
  milo_down(K, o, t) {
    K.voice(o, t, { pitch: [[0, 420], [0.2, 460], [1, 200]], dur: 0.4, a: 0.01,
      formants: [[900, 5, 1], [1500, 6, 0.6], [3000, 6, 0.25]], breath: 0.1, vol: 0.8 });
    K.bell(o, t + 0.1, mtof(66), { dur: 1.0, vol: 0.2 });
    K.bell(o, t + 0.1, mtof(72), { dur: 1.0, vol: 0.2 });
    K.tone(o, t + 0.25, { f: 80, f1: 40, dur: 0.4, vol: 0.7 });
    K.tone(o, t + 0.62, { f: 76, f1: 40, dur: 0.4, vol: 0.5 });
    return 1.15;
  },
  puzzle_ok(K, o, t) {
    K.bell(o, t, 196, { ratios: [1, 1.5, 2.02, 2.74], amps: [1, 0.5, 0.3, 0.2], dur: 1.2, vol: 0.3 });
    for (let i = 0; i < 3; i++) K.bell(o, t + 0.1 + i * 0.12, mtof([74, 79, 83][i]), { dur: 0.6, vol: 0.16 });
    return 1.25;
  },
  puzzle_wrong(K, o, t) {
    K.tone(o, t, { type: 'square', f: 110, dur: 0.35, shape: 'asr', a: 0.01, r: 0.12, vol: 0.25, ft: 'lowpass', ff: 500 });
    K.tone(o, t, { type: 'square', f: 116.5, dur: 0.35, shape: 'asr', a: 0.01, r: 0.12, vol: 0.25, ft: 'lowpass', ff: 500 });
    K.noise(o, t, { kind: 'brown', ft: 'lowpass', f: 400, dur: 0.15, vol: 0.6 });
    K.tone(o, t, { f: 150, f1: 70, dur: 0.12, vol: 0.5 });
    return 0.4;
  },
};

// name → [volume, pitch variation, reverb send, priority (0 droppable … 2 always), minimum gap between plays]
const MIX = {
  swing: [0.85, 0.1, 0, 0, 0.05], swing_heavy: [0.77, 0.08, 0, 1, 0.08], hit_flesh: [0.55, 0.1, 0, 1, 0.04],
  hit_metal: [0.5, 0.12, 0.1, 1, 0.04], hit_stone: [0.55, 0.1, 0.05, 1, 0.04], block: [0.55, 0.08, 0.05, 1, 0.05],
  parry: [0.5, 0.06, 0.15, 1, 0.08], bow_draw: [0.99, 0.06, 0, 0, 0.1], bow_release: [0.66, 0.06, 0, 1, 0.05],
  arrow_hit: [0.5, 0.1, 0, 0, 0.04], throw: [1.6, 0.08, 0, 0, 0.06], spell_cast: [0.55, 0.06, 0.25, 1, 0.08],
  spell_fire: [0.6, 0.08, 0.15, 1, 0.08], spell_nature: [0.6, 0.05, 0.3, 1, 0.08], spell_rune: [0.45, 0.05, 0.3, 1, 0.1],
  spell_lightning: [0.55, 0.08, 0.2, 1, 0.08], spell_frost: [0.96, 0.06, 0.3, 1, 0.08], spell_shadow: [0.6, 0.06, 0.2, 1, 0.1],
  explosion: [0.75, 0.1, 0.2, 2, 0.1],
  step_grass: [0.75, 0.14, 0, 0, 0.09], step_stone: [0.58, 0.14, 0.05, 0, 0.09], step_snow: [0.86, 0.14, 0, 0, 0.09],
  step_water: [0.73, 0.14, 0, 0, 0.09], step_mud: [0.38, 0.14, 0, 0, 0.09], step_wood: [0.58, 0.14, 0, 0, 0.09],
  dodge: [0.4, 0.1, 0, 1, 0.1],
  hurt: [0.75, 0.08, 0, 1, 0.12], hurt_milo: [0.7, 0.06, 0, 2, 0.15], death_small: [0.59, 0.14, 0.1, 1, 0.06],
  death_big: [0.6, 0.1, 0.15, 1, 0.1], wolf_growl: [0.5, 0.12, 0.05, 0, 0.3], howl: [0.4, 0.1, 0.5, 1, 0.5],
  wicht_screech: [0.8, 0.14, 0.1, 0, 0.15], harpy_cry: [0.63, 0.1, 0.25, 0, 0.2], golem_stomp: [0.7, 0.1, 0.15, 1, 0.1],
  brute_roar: [0.6, 0.1, 0.15, 1, 0.3], boss_roar: [0.64, 0.05, 0.4, 2, 0.5], ghost_wail: [0.28, 0.08, 0.7, 1, 0.5],
  ui_click: [0.52, 0, 0, 2, 0.03], ui_confirm: [0.52, 0, 0.05, 2, 0.05], ui_back: [0.52, 0, 0.05, 2, 0.05], ui_open: [0.52, 0, 0.05, 2, 0.05],
  pickup: [0.68, 0.05, 0.15, 1, 0.06], gold: [0.4, 0.08, 0.1, 1, 0.06], potion: [0.65, 0.05, 0, 2, 0.2],
  levelup: [0.45, 0, 0.3, 2, 0.5], beacon_ignite: [0.56, 0, 0.4, 2, 1], ember_burst: [0.75, 0.03, 0.35, 2, 0.3],
  heal: [0.6, 0.03, 0.3, 1, 0.15], chest_open: [0.55, 0.05, 0.15, 2, 0.3],
  gate: [0.6, 0.05, 0.2, 2, 0.5], lever: [0.55, 0.05, 0.1, 2, 0.2], bridge: [0.6, 0.05, 0.15, 2, 0.5],
  thunder: [0.75, 0.1, 0.3, 2, 0.5], avalanche: [0.64, 0.05, 0.2, 2, 1], wind_gust: [0.59, 0.15, 0.1, 0, 0.5],
  checkpoint: [0.6, 0, 0.35, 2, 0.5], objective: [0.8, 0, 0.25, 2, 0.2], fail: [0.42, 0, 0.3, 2, 1], victory: [0.42, 0, 0.3, 2, 1],
  revive: [0.6, 0, 0.3, 2, 0.3], milo_down: [0.48, 0, 0.25, 2, 0.5], puzzle_ok: [0.6, 0, 0.3, 2, 0.2], puzzle_wrong: [0.5, 0, 0.1, 2, 0.2],
};

/** Every playable effect name (the SFX registry plus `step_mud`). */
export const SFX_NAMES = Object.keys(S);

const MAX_VOICES = 16;
const SOFT_VOICES = 10;

/**
 * Sound-effect player with voice limiting.
 * @param {ReturnType<typeof createKit>} K
 * @param {AudioNode} out dry bus
 * @param {AudioNode} [reverbIn] shared reverb input
 */
export function createSfx(K, out, reverbIn) {
  const ctx = K.ctx;
  const voices = [];
  const lastPlayed = new Map();

  function release(v) {
    v.gain.disconnect();
    v.pan?.disconnect();
    v.send?.disconnect();
  }

  /** Disconnect finished voices. Called from the engine tick. */
  function sweep(now = ctx.currentTime) {
    for (let i = voices.length - 1; i >= 0; i--) {
      if (voices[i].end <= now) { release(voices[i]); voices.splice(i, 1); }
    }
  }

  /** Voices currently sounding (voices that are being faded out after a steal do not count). */
  function liveVoices() {
    let n = 0;
    for (let i = 0; i < voices.length; i++) if (voices[i].prio < 3) n++;
    return n;
  }

  /** Fade out the oldest voice of the lowest priority still sounding (already stolen voices have prio 3). */
  function steal(now) {
    let idx = -1;
    for (let i = 0; i < voices.length; i++) {
      const v = voices[i];
      if (v.prio > 2) continue;
      if (idx < 0 || v.prio < voices[idx].prio || (v.prio === voices[idx].prio && v.start < voices[idx].start)) idx = i;
    }
    if (idx < 0) return false;
    const v = voices[idx];
    K.hold(v.gain.gain, now);
    v.gain.gain.setTargetAtTime(0, now, 0.012);
    v.end = now + 0.08;
    v.prio = 3;
    return true;
  }

  /**
   * Play one effect.
   * @param {string} name
   * @param {{vol?:number, pitch?:number, pan?:number, time?:number, motif?:boolean}} [o]
   * @returns {boolean} whether a voice was started
   */
  function play(name, o) {
    const fn = S[name], mix = MIX[name];
    if (!fn) return false;
    const now = ctx.currentTime;
    const t = o?.time ?? now + 0.008;
    const [vol, vary, rev, prio, gap] = mix;
    if (t - (lastPlayed.get(name) ?? -10) < gap) return false;
    const live = liveVoices();
    if (live >= SOFT_VOICES && prio === 0) return false;
    if (live >= MAX_VOICES && (prio < 2 || !steal(now))) return false;
    lastPlayed.set(name, t);

    const gain = K.gain(vol * (o?.vol ?? 1));
    const pan = o?.pan ? K.panner(o.pan) : null;
    const tail = pan || gain;
    if (pan) gain.connect(pan);
    tail.connect(out);
    let send = null;
    if (rev > 0 && reverbIn) { send = K.gain(rev); tail.connect(send); send.connect(reverbIn); }
    const pitch = (o?.pitch ?? 1) * (vary ? K.rr(1 - vary, 1 + vary) : 1);
    const dur = fn(K, gain, t, pitch, o);
    voices.push({ gain, pan, send, start: t, end: t + dur + 0.15, prio });
    return true;
  }

  return {
    play, sweep,
    has: (name) => !!S[name],
    get active() { return liveVoices(); },
  };
}
