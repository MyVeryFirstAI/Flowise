// Simulates devices against the automatic quality (src/render/adaptive.js): feeds it frame times that depend on tier and
// resolution and checks where it ends up. Needs no browser: node tools/dev-adaptive.mjs [--verbose]
import { createAdaptive } from '../src/render/adaptive.js';

const verbose = process.argv.includes('--verbose');
const RATIO = { low: 1, medium: 1.5, high: 2 };
let failed = 0;

/** Run `seconds` on a device; model(pixels relative to ratio 1, tier, seconds) → ms per frame. */
function run(name, { model, seconds = 120, start = 'medium', ceiling = 'medium' }, expect) {
  const log = [], settled = [];
  let t = 0;
  const A = createAdaptive({ apply: (tier, scale) => log.push({ t: t / 1000, tier, scale }), onSettled: (tier) => settled.push(tier) });
  A.start(start, ceiling);
  const frame = () => model((RATIO[A.tier] * A.scale) ** 2, A.tier, t / 1000);
  let slowMs = 0;
  while (t < seconds * 1000) { const ms = frame(); t += ms; if (ms > 28) slowMs += ms; A.frame(ms); }
  const steps = log.slice(1).filter((l, i) => l.tier !== log[i].tier || l.scale !== log[i].scale);
  const r = { tier: A.tier, scale: A.scale, ms: frame(), capped: A.capped, steps, settled, slow: slowMs / 1000 };
  const ok = expect(r);
  if (!ok) failed++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}: ends at ${r.tier} ${r.scale} with ${r.ms.toFixed(1)} ms${r.capped ? ' (capped)' : ''}, ${steps.length} changes, ${r.slow.toFixed(0)} s slow`);
  if (verbose || !ok) for (const s of steps) console.log(`         ${s.t.toFixed(1)} s ${s.tier} ${s.scale}`);
}

const vsync = (ms) => (ms < 16.6 ? 16.7 : ms < 33.2 ? 33.3 : ms < 49.9 ? 50 : 66.7);
const within = (r, seconds) => r.steps.length > 0 && r.steps[0].t < seconds;

run('steady 60 fps stays at the ceiling of touch devices', { model: () => 16.7 }, (r) => r.tier === 'medium' && r.scale === 1 && r.settled.at(-1) === 'medium');
run('60 fps from low climbs to medium', { model: () => 16.7, start: 'low' }, (r) => r.tier === 'medium' && r.scale === 1);
run('a computer may climb to high', { model: () => 16.7, ceiling: 'high' }, (r) => r.tier === 'high');
run('25 fps, pixels are the limit', { model: (px) => 6 + px * 15.1 }, (r) => r.ms < 21 && within(r, 3) && r.slow < 5);
run('15 fps, pixels are the limit', { model: (px) => 6 + px * 26.7 }, (r) => r.ms < 21 && r.slow < 20);
run('60 fps, then a heavy fight at 14 fps', { model: (px, q, s) => (s < 10 ? 16.7 : 6 + px * 28.6) }, (r) => r.ms < 21 && r.slow < 20);
run('16.7 ms, then every frame 70 ms for good', { model: (px, q, s) => (s < 10 ? 16.7 : 70) }, (r) => within(r, 14));
run('geometry is the limit: low helps', { model: (px, q) => (q === 'medium' ? 36 : 17) + px * 1.8 }, (r) => r.tier === 'low' && r.scale >= 0.85);
run('power saving caps at 30 fps', { model: () => 33.3 }, (r) => r.tier === 'medium' && r.scale === 1 && r.capped && r.steps.length <= 4);
run('capped at 30 fps, then 60 ms', { model: (px, q, s) => (s < 40 ? 33.3 : 8 + px * 24) }, (r) => r.ms < 34);
run('borderline with vsync: no swinging in ten minutes', { seconds: 600, model: (px) => vsync(6 + px * 5.5) }, (r) => r.ms < 17 && r.slow < 8);
run('single hitches do not count', { model: (px, q, s) => (Math.floor(s * 60) % 40 === 0 ? 120 : 16.7) }, (r) => r.steps.length === 0);
run('low tier too slow at full resolution', { start: 'low', model: (px) => 4 + px * 24 }, (r) => r.ms < 21);
run('hopeless device settles', { model: () => 80, seconds: 300 }, (r) => r.steps.length <= 4);

console.log(failed ? `\n${failed} device(s) FAILED` : '\nall devices behave');
process.exit(failed ? 1 : 0);
