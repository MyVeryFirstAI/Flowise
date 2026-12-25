// Loudness and scheduling check of the sound mix: renders every track, crossfade and effect offline and measures them.
// Usage: node tools/dev-core-audio.mjs [music|combat|fades|ambience|sfx|reverb …] [--seconds 30]
//   music     loudness of every track within ±3 dB of the median, no clicks, scheduler cost per 100 ms
//   combat    the combat layer adds at most +4 dB
//   fades     crossfades: no level bump, no click, nothing left of the old track afterwards
//   ambience  stays below the music
//   sfx       effects peak above the music and below clipping
//   reverb    an impulse dies away
import { openBrowser, parseArgs, startServer } from './dev-core-lib.mjs';

const args = parseArgs();
const PARTS = ['music', 'combat', 'fades', 'ambience', 'sfx', 'reverb'];
const parts = args._.length ? args._ : PARTS;
const seconds = Number(args.seconds ?? 30);

const db = (v) => (v > 0 ? 20 * Math.log10(v) : -120);
const fmt = (v) => v.toFixed(1).padStart(6);
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
let failures = 0;
function check(name, ok, info = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ` — ${info}` : ''}`);
}

const server = await startServer();
const { page, errors, close } = await openBrowser();
await page.goto(`${server.base}dev/audio.html`);
await page.evaluate(async () => {
  const { createEngine } = await import('/src/audio/audio.js');
  const { TRACKS } = await import('/src/audio/music.js');
  const { SFX_NAMES } = await import('/src/audio/sfx.js');
  const { AMBIENCE_IDS } = await import('/src/audio/audio.js');
  const RATE = 44100, SLICE = 0.1;

  /** Render `seconds` with the engine at its default volumes; `cues` = [[time, (engine) => void], …]. */
  async function render(seconds, cues) {
    const ctx = new OfflineAudioContext(2, Math.ceil(RATE * seconds), RATE);
    let seed = 1;
    const eng = createEngine(ctx, { rand: () => ((seed = (seed * 16807) % 2147483647) / 2147483647) });
    const queue = [...cues].sort((a, b) => a[0] - b[0]);
    const cost = [];
    const tick = (t) => {
      while (queue.length && queue[0][0] <= t + 1e-6) queue.shift()[1](eng);
      const from = performance.now();
      eng.advance(t + 0.25);
      cost.push(performance.now() - from);
    };
    tick(0);
    for (let i = 1; i * SLICE < seconds; i++) ctx.suspend(i * SLICE).then(() => { tick(i * SLICE); ctx.resume(); });
    const buffer = await ctx.startRendering();
    return { L: buffer.getChannelData(0), R: buffer.getChannelData(1), cost };
  }

  /** Level, peak and the hardest single-sample jump of a time span. */
  function measure({ L, R }, from = 0, to = L.length / RATE) {
    const a = Math.floor(from * RATE), b = Math.min(L.length, Math.floor(to * RATE));
    // one-pole high-pass at 250 Hz: phone speakers reproduce little below, so loudness is judged above it
    const pole = Math.exp(-2 * Math.PI * 250 / RATE);
    let sum = 0, high = 0, peak = 0, click = 0, clickAt = 0;
    for (const d of [L, R]) {
      let low = 0, calm = 1e-4;
      for (let i = Math.max(a, 3); i < b; i++) {
        const v = d[i];
        sum += v * v; peak = Math.max(peak, Math.abs(v));
        low = pole * low + (1 - pole) * v; high += (v - low) ** 2;
        // third difference against its own running level: smooth sound is predictable, a cut in the waveform is not
        const jump = Math.abs(v - 3 * d[i - 1] + 3 * d[i - 2] - d[i - 3]);
        if (jump > 0.01 && jump / calm > click) { click = jump / calm; clickAt = i / RATE; }
        calm = Math.max(1e-4, calm * 0.998 + jump * 0.002);
      }
    }
    const n = 2 * (b - a);
    return { rms: Math.sqrt(sum / n), high: Math.sqrt(high / n), peak, click, clickAt };
  }
  const costOf = (list) => ({ mean: list.reduce((a, b) => a + b, 0) / list.length, p95: [...list].sort((a, b) => a - b)[Math.floor(list.length * 0.95)] });

  window.__mix = {
    tracks: Object.keys(TRACKS), sfx: SFX_NAMES, ambiences: AMBIENCE_IDS.filter((id) => id !== 'none'),
    async track(id, seconds, intensity) {
      const r = await render(seconds, [[0, (e) => { e.music.setIntensity(intensity); e.music.setTrack(id, { fade: 0.3 }); }]]);
      return { ...measure(r, 2), cost: costOf(r.cost.slice(5)) };
    },
    async fade(from, to, dur) {
      const r = await render(8 + dur + 8, [[0, (e) => e.music.setTrack(from, { fade: 0.3 })], [8, (e) => e.music.setTrack(to, { fade: dur })]]);
      return { before: measure(r, 2, 8), during: measure(r, 8, 8 + dur), after: measure(r, 8 + dur, 16 + dur), rest: measure(r, 15.8 + dur) };
    },
    async ambience(id, seconds) { return measure(await render(seconds, [[0, (e) => e.ambience.set(id, 0.3)]]), 1); },
    async effect(name) {
      const r = await render(5, [[0, (e) => e.sfx.play(name, { time: 0.1 })]]);
      let loudest = 0;       // loudest 50 ms: how strong it feels
      for (let t = 0; t < 4; t += 0.025) loudest = Math.max(loudest, measure(r, t, t + 0.05).high);
      return { ...measure(r), loudest, tail: measure(r, 4.9).peak };
    },
    async burst() {
      const names = ['swing_heavy', 'hit_metal', 'hit_flesh', 'explosion', 'boss_roar', 'spell_fire', 'golem_stomp', 'ember_burst'];
      const r = await render(8, [[0, (e) => { e.music.setIntensity(1); e.music.setTrack('boss', { fade: 0.3 }); e.ambience.set('blizzard', 0.3); }],
        ...names.map((n, i) => [3 + i * 0.1, (e) => e.sfx.play(n)])]);
      return measure(r, 1);
    },
    /** Level of both reverbs 0.2 s and several seconds after an impulse. */
    async reverb(options) {
      const ctx = new OfflineAudioContext(2, RATE * 12, RATE);
      const eng = createEngine(ctx), unit = eng.K.reverb(options);
      const src = ctx.createBufferSource(), one = ctx.createBuffer(1, 64, RATE);
      one.getChannelData(0).fill(0.5);
      src.buffer = one; src.connect(unit.input); unit.output.connect(ctx.destination); src.start(0.01);
      const buffer = await ctx.startRendering();
      const r = { L: buffer.getChannelData(0), R: buffer.getChannelData(1) };
      return { early: measure(r, 0.1, 0.3).rms, mid: measure(r, 3, 3.5).rms, late: measure(r, 11, 12).rms };
    },
  };
});
const lists = await page.evaluate(() => ({ tracks: window.__mix.tracks, sfx: window.__mix.sfx, ambiences: window.__mix.ambiences }));

/** Loudness of the music (dB above 250 Hz), measured once and shared by the parts that compare against it. */
let calm = null;
async function calmTracks() {
  if (calm) return calm;
  calm = {};
  for (const id of lists.tracks) calm[id] = await page.evaluate(([n, s]) => window.__mix.track(n, s, 0), [id, seconds]);
  return calm;
}
const musicLevel = async () => median(Object.values(await calmTracks()).map((m) => db(m.high)));

if (parts.includes('music')) {
  const all = await calmTracks(), level = await musicLevel(), full = median(Object.values(all).map((m) => db(m.rms)));
  console.log(`--- music: median ${full.toFixed(1)} dB, above 250 Hz ${level.toFixed(1)} dB\n    track        rms   >250   peak  click   ms/tick (p95)`);
  for (const [id, m] of Object.entries(all)) {
    console.log(`    ${id.padEnd(9)}${fmt(db(m.rms))} ${fmt(db(m.high))} ${fmt(db(m.peak))} ${fmt(m.click)}   ${m.cost.mean.toFixed(2)} (${m.cost.p95.toFixed(2)})`);
    check(`${id}: loudness`, Math.abs(db(m.rms) - full) <= 3 && Math.abs(db(m.high) - level) <= 3, `${(db(m.rms) - full).toFixed(1)} / ${(db(m.high) - level).toFixed(1)} dB`);
    check(`${id}: scheduler`, m.cost.mean <= 1, `${m.cost.mean.toFixed(2)} ms`);
    check(`${id}: no click`, m.click < 60, `${m.click.toFixed(0)} at ${m.clickAt.toFixed(2)} s`);
  }
}
if (parts.includes('combat')) {
  console.log('--- combat layer');
  for (const id of lists.tracks) {
    const base = (await calmTracks())[id], m = await page.evaluate(([n, s]) => window.__mix.track(n, s, 1), [id, seconds]);
    const add = db(m.rms) - db(base.rms), high = db(m.high) - db(base.high);
    check(`${id}: at most +4 dB`, add <= 4 && high <= 4, `${add.toFixed(1)} / ${high.toFixed(1)} dB, peak ${db(m.peak).toFixed(1)}, ${m.cost.mean.toFixed(2)} ms`);
    check(`${id}: scheduler in combat`, m.cost.mean <= 1, `${m.cost.mean.toFixed(2)} ms`);
  }
}
if (parts.includes('fades')) {
  console.log('--- crossfades');
  for (const [from, to, dur] of [['forest', 'boss', 2], ['boss', 'hope', 2], ['hope', 'camp', 2], ['camp', 'village', 2], ['finale', 'credits', 2], ['title', 'boss', 0.3], ['boss', 'none', 1]]) {
    const f = await page.evaluate((a) => window.__mix.fade(...a), [from, to, dur]);
    const top = Math.max(db(f.before.rms), db(f.after.rms));
    check(`${from} → ${to}`, db(f.during.rms) < top + 2 && f.during.click < 60 && f.during.peak < 0.95 && (to !== 'none' || f.rest.peak < 1e-3),
      `${db(f.before.rms).toFixed(1)} → ${db(f.during.rms).toFixed(1)} → ${db(f.after.rms).toFixed(1)} dB, click ${f.during.click.toFixed(0)}`);
  }
}
if (parts.includes('ambience')) {
  const level = await musicLevel();
  console.log('--- ambience');
  for (const id of lists.ambiences) {
    const m = await page.evaluate(([n, s]) => window.__mix.ambience(n, s), [id, Math.min(seconds, 20)]);
    check(`${id}: below the music`, db(m.high) < level - 3 && db(m.high) > level - 25, `${(db(m.high) - level).toFixed(1)} dB, peak ${db(m.peak).toFixed(1)}`);
  }
}
if (parts.includes('sfx')) {
  const level = await musicLevel();
  console.log('--- effects: loudest 50 ms against the music');
  for (const name of lists.sfx) {
    const m = await page.evaluate((n) => window.__mix.effect(n), name);
    const over = db(m.loudest) - level, step = name.startsWith('step_');
    check(name, m.peak < 0.95 && over > (step ? -9 : -5) && over < 10, `${over.toFixed(1)} dB, peak ${db(m.peak).toFixed(1)}, tail ${db(m.tail).toFixed(0)}`);
  }
  const burst = await page.evaluate(() => window.__mix.burst());
  check('eight effects over boss music and blizzard: no clipping', burst.peak < 0.99, `peak ${db(burst.peak).toFixed(1)} dB, rms ${db(burst.rms).toFixed(1)}`);
}
if (parts.includes('reverb')) {
  console.log('--- reverb');
  for (const options of [{ lines: 8, time: 2.8, damp: 3200 }, { lines: 4, time: 1.7, damp: 2600 }]) {
    const r = await page.evaluate((o) => window.__mix.reverb(o), options);
    check(`reverb ${options.time} s dies away`, r.mid < r.early * 0.01 && r.late < 1e-5, `${db(r.early).toFixed(0)} → ${db(r.mid).toFixed(0)} → ${db(r.late).toFixed(0)} dB`);
  }
}

for (const e of errors) { failures++; console.log(`console: ${e}`); }
await close();
server.stop();
console.log(failures ? `${failures} FAILURE(S)` : 'mix ok');
process.exit(failures ? 1 : 0);
