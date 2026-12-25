// Headless test of the audio module:  node tools/serve.mjs 8108 &  then  node tools/dev-audio.mjs [port]
// 1. public API is a silent no-op before any gesture, 2. everything runs after a click, 3. lifecycle (gesture unlock,
// hidden page, event cues), 4. no WebAudio at all, 5. offline renders of every effect, track, ambience and stinger
// are audible, do not clip and end in silence where they should.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

/** Playwright is installed globally: fall back to NODE_PATH / the global module folder when the bare import fails. */
async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* not resolvable from here */ }
  const require = createRequire(import.meta.url);
  const roots = [...(process.env.NODE_PATH || '').split(path.delimiter), path.resolve(path.dirname(process.execPath), '..', 'lib', 'node_modules')];
  for (const root of roots.filter(Boolean)) {
    try { return require(path.join(root, 'playwright')); } catch { /* try the next root */ }
  }
  throw new Error('playwright is not installed');
}
const { chromium } = await loadPlaywright();

const port = Number(process.argv[2] || 8108);
const quick = process.argv.includes('--quick');
const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dev', 'out');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
await page.goto(`http://localhost:${port}/dev/audio.html`);
await page.waitForFunction(() => window.__audioTest);

// --shot kind:name:seconds[:intensity] … → only render those previews into dev/out/ and exit
const shotArgs = process.argv.filter((a, i) => process.argv[i - 1] === '--shot');
if (shotArgs.length) {
  for (const arg of shotArgs) {
    const [kind, name, seconds, intensity] = arg.split(':');
    const stats = await page.evaluate(([sp]) => window.__audioTest.analyse(sp, true), [{ [kind]: name, seconds: Number(seconds || 8), intensity: Number(intensity || 0) }]);
    console.log(JSON.stringify(stats));
    await page.locator('#view').screenshot({ path: path.join(outDir, `audio-${kind}-${name}${intensity ? '-combat' : ''}.png`) });
  }
  await browser.close();
  if (problems.length) console.log(problems.join('\n'));
  process.exit(problems.length ? 1 : 0);
}

// --- 1. before any gesture ---
const before = await page.evaluate(() => {
  const { G, SFX, MUSIC, AMBIENCE, STINGERS } = window.__audioTest;
  const a = G.audio;
  for (const s of SFX) a.playSfx(s, { pos: { x: 3, y: 0, z: 4 } });
  for (const m of MUSIC) a.setMusic(m);
  for (const m of AMBIENCE) a.setAmbience(m);
  for (const s of STINGERS) a.stinger(s);
  a.setIntensity(0.5); a.setVolumes({ music: 0.4, sfx: 0.5 }); a.update(0.016); a.suspend(); a.resume();
  a.playSfx('does_not_exist'); a.setMusic('does_not_exist'); a.setAmbience(undefined); a.stinger('nope'); a.setVolumes();
  return a.state;
});
console.log('state before gesture:', before);

// --- 2. after a real click ---
await page.click('#unlock');
await page.waitForTimeout(300);
const live = await page.evaluate(async () => {
  const { G, SFX, MUSIC, AMBIENCE, STINGERS } = window.__audioTest;
  const a = G.audio, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const log = { state: a.state, played: 0, refused: [] };
  a.setVolumes({ music: 0.7, sfx: 0.9 });
  for (const m of MUSIC) { a.setMusic(m, { fade: 0.2 }); a.setIntensity(Math.random()); a.update(0.016); await wait(140); }
  for (const m of AMBIENCE) { a.setAmbience(m); a.update(0.016); await wait(140); }
  for (const s of SFX) {
    const ok = a.playSfx(s, { pos: Math.random() < 0.5 ? { x: Math.random() * 20 - 10, y: 0, z: Math.random() * 30 } : undefined, pitch: 0.9 + Math.random() * 0.2 });
    if (ok) log.played++; else log.refused.push(s);
    a.update(0.016);
    await wait(90);
  }
  for (const s of STINGERS) { a.stinger(s); await wait(120); }
  // burst: the voice limiter must hold
  let burst = 0;
  for (let i = 0; i < 60; i++) if (a.playSfx(SFX[i % SFX.length])) burst++;
  log.burst = burst; log.voices = a.voices;
  a.playSfx('hit_metal', { pos: { x: 500, y: 0, z: 500 } });      // too far: dropped
  a.playSfx('nope'); a.setMusic('nope'); a.setAmbience('nope'); a.stinger('nope');
  a.setMusic('boss'); a.setAmbience('storm'); a.setIntensity(1);
  a.suspend(); await wait(150); log.suspended = a.state;
  a.resume(); await wait(250); log.resumed = a.state;
  for (let i = 0; i < 40; i++) { a.update(0.016); await wait(16); }
  a.setMuted(true); a.setMuted(false);
  log.end = { music: a.music, ambience: a.ambience, intensity: a.intensity, voices: a.voices };
  return log;
});
console.log('live run:', JSON.stringify(live));
await page.screenshot({ path: path.join(outDir, 'audio-harness.png') });

const failures = [];

// --- 3. lifecycle: unlock by any gesture, suspend while hidden, event cues, settings follow-up ---
{
  const p2 = await browser.newPage({ viewport: { width: 960, height: 540 } });
  p2.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[lifecycle console.${m.type()}] ${m.text()}`); });
  p2.on('pageerror', (e) => problems.push(`[lifecycle pageerror] ${e.message}`));
  await p2.goto(`http://localhost:${port}/dev/audio.html`);
  await p2.waitForFunction(() => window.__audioTest);
  const idle = await p2.evaluate(() => window.__audioTest.G.audio.state);
  await p2.mouse.click(700, 30);                       // empty area: the module's own gesture listener must unlock
  await p2.waitForFunction(() => window.__audioTest.G.audio.state === 'running', null, { timeout: 3000 }).catch(() => {});
  const life = await p2.evaluate(async () => {
    const { G } = window.__audioTest;
    const a = G.audio, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = { unlocked: a.state };
    const setHidden = (v) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
    setHidden(true); await wait(200); out.hidden = a.state;
    out.sfxWhileHidden = a.playSfx('ui_click');
    setHidden(false); await wait(300); out.visible = a.state;
    a.setMusic('village', 0.5);                         // bare number as fade
    G.events.emit('chapter:loaded', { chapter: { terrain: { biome: 'marsh' }, env: { preset: 'fogday' } } });
    out.ambience = a.ambience;
    G.events.emit('boss:start', { actor: {}, name: 'x' }); G.events.emit('halfling:downed', {});
    await wait(60);
    out.cueVoices = a.voices;
    G.combat.inCombat = true; a.update(0.016); out.autoIntensity = a.intensity;
    G.settings.music = 0.2; a.update(0.016);            // settings changed without an event: picked up by update()
    G.events.emit('settings:changed', { settings: { music: 0.3, sfx: 0.4 } });
    a.dispose(); out.disposed = a.state;
    a.playSfx('ui_click'); a.setMusic('title'); a.update(0.016);
    return out;
  });
  console.log('lifecycle:', JSON.stringify({ idle, ...life }));
  const expect = { idle: 'off', unlocked: 'running', hidden: 'suspended', sfxWhileHidden: false, visible: 'running', ambience: 'marsh', autoIntensity: 1, disposed: 'off' };
  for (const k in expect) if ({ idle, ...life }[k] !== expect[k]) failures.push(`lifecycle ${k}: expected ${expect[k]}, got ${{ idle, ...life }[k]}`);
  if (!(life.cueVoices >= 1)) failures.push('lifecycle: halfling:downed cue did not start a voice');
  await p2.close();
}

// --- 4. no WebAudio at all: everything must be a silent no-op ---
{
  const p3 = await browser.newPage({ viewport: { width: 960, height: 540 } });
  p3.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[no-webaudio console.${m.type()}] ${m.text()}`); });
  p3.on('pageerror', (e) => problems.push(`[no-webaudio pageerror] ${e.message}`));
  await p3.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; delete window.OfflineAudioContext; delete window.webkitOfflineAudioContext; });
  await p3.goto(`http://localhost:${port}/dev/audio.html`);
  await p3.waitForFunction(() => window.__audioTest);
  await p3.click('#unlock');
  const none = await p3.evaluate(async () => {
    const { G, SFX, MUSIC, AMBIENCE, STINGERS, analyse } = window.__audioTest;
    const a = G.audio;
    let played = 0;
    for (const s of SFX) if (a.playSfx(s, { pos: [1, 0, 2] })) played++;
    for (const m of MUSIC) a.setMusic(m);
    for (const m of AMBIENCE) a.setAmbience(m);
    for (const s of STINGERS) a.stinger(s);
    a.setIntensity(1); a.setVolumes({ music: 1, sfx: 1 }); a.update(0.016); a.suspend(); a.resume(); a.setMuted(true);
    G.events.emit('boss:start', {}); G.events.emit('chapter:loaded', { chapter: {} });
    return { state: a.state, supported: a.supported, unlock: a.unlock(), played, preview: await analyse({ sfx: 'swing' }) };
  });
  console.log('no WebAudio:', JSON.stringify(none));
  if (none.state !== 'off' || none.supported || none.unlock || none.played || none.preview !== null) failures.push(`no-webaudio: ${JSON.stringify(none)}`);
  await p3.close();
}

// --- 5. offline renders ---
function check(kind, s, { minRms, maxRms, tail }) {
  const bad = [];
  if (!(s.peak < 1.0)) bad.push(`peak ${s.peak}`);
  if (!(s.rms >= minRms)) bad.push(`rms ${s.rms} < ${minRms}`);
  if (!(s.rms <= maxRms)) bad.push(`rms ${s.rms} > ${maxRms}`);
  if (tail !== undefined && !(s.tail <= tail)) bad.push(`tail ${s.tail}`);
  if (bad.length) failures.push(`${kind} ${s.name}: ${bad.join(', ')}`);
  console.log(`${kind.padEnd(9)} ${s.name.padEnd(16)} peak ${s.peak.toFixed(3)}  rms ${s.rms.toFixed(4)}  hi ${s.rmsHi.toFixed(4)}  tail ${s.tail.toFixed(5)}  ${String(s.speed).padStart(6)}x`);
}
const lists = await page.evaluate(() => ({ sfx: window.__audioTest.SFX_NAMES, music: window.__audioTest.MUSIC_IDS.filter((m) => m !== 'none'),
  ambience: window.__audioTest.AMBIENCE.filter((a) => a !== 'none'), stingers: window.__audioTest.STINGERS }));
const run = (spec, show = false) => page.evaluate(([sp, sh]) => window.__audioTest.analyse(sp, sh), [spec, show]);

for (const name of lists.sfx) check('sfx', await run({ sfx: name, seconds: 6 }), { minRms: 0.002, maxRms: 0.25, tail: 0.004 });
for (const name of lists.stingers) check('stinger', await run({ stinger: name, seconds: 11 }), { minRms: 0.01, maxRms: 0.3, tail: 0.01 });
for (const name of lists.ambience) check('ambience', await run({ ambience: name, seconds: quick ? 6 : 14 }), { minRms: 0.004, maxRms: 0.2 });
for (const name of lists.music) {
  check('music', await run({ music: name, seconds: quick ? 10 : 30 }), { minRms: 0.02, maxRms: 0.3 });
  check('music+cmb', await run({ music: name, seconds: quick ? 10 : 20, intensity: 1 }), { minRms: 0.03, maxRms: 0.35 });
}
check('silence', await run({ music: 'none', seconds: 2 }), { minRms: 0, maxRms: 0 });

// spectrogram screenshots to look at
const shots = [['sfx', 'spell_fire', 3], ['sfx', 'boss_roar', 4], ['sfx', 'beacon_ignite', 6], ['music', 'title', 40], ['music', 'boss', 16],
  ['music', 'grove', 30], ['ambience', 'forest_night', 20], ['stinger', 'beacon', 9]];
for (const [kind, name, seconds] of quick ? shots.slice(0, 3) : shots) {
  await run({ [kind]: name, seconds }, true);
  await page.locator('#view').screenshot({ path: path.join(outDir, `audio-${kind}-${name}.png`) });
}

await browser.close();
console.log(problems.length ? `\nCONSOLE PROBLEMS:\n${problems.join('\n')}` : '\nno console errors or warnings');
console.log(failures.length ? `\nFAILED CHECKS:\n${failures.join('\n')}` : 'all render checks passed');
process.exit(problems.length || failures.length ? 1 : 0);
