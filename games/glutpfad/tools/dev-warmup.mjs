// Counts shaders that are built after a chapter has started. Everything must be linked behind the loading screen, otherwise
// phones freeze in the middle of a fight. Plays with the autopilot: node tools/dev-warmup.mjs [--chapters 1,6] [--class human]
//   [--seconds 60] [--quality medium]
import { startServer, openBrowser, openGame, parseArgs } from './dev-core-lib.mjs';

const a = parseArgs();
const srv = await startServer(), s = await openBrowser({ mobile: true, viewport: { width: 480, height: 222 } });
s.page.setDefaultTimeout(0);
await s.page.addInitScript(() => {
  const P = WebGL2RenderingContext.prototype, link = P.linkProgram;
  window.__links = 0;
  P.linkProgram = function (...x) { window.__links++; return link.apply(this, x); };
});
let failed = 0;
try {
  await openGame(s.page, srv.base, { quality: a.quality ?? 'medium' });
  for (const nr of String(a.chapters ?? '1,6').split(',').map(Number)) {
    const r = await s.page.evaluate(async ({ index, cls, seconds, quality }) => {
      const g = window.__glut, G = g.G, before = window.__links, from = performance.now();
      await g.start(cls, index, { god: true, quality, autopilot: true, seed: 5 });
      G.game.manual = true;
      const loaded = window.__links, loading = performance.now() - from, late = [], end = performance.now() + seconds * 1000;
      let done = false;
      const off = G.events.on('chapter:complete', () => { done = true; });
      while (performance.now() < end && !done) {
        await g.step(1 / 30, 15);
        const had = window.__links;
        G.renderer.render(1 / 30);
        if (window.__links > had) late.push(`${G.time.toFixed(0)} s (${g.state().beatType}): ${window.__links - had}`);
      }
      off();
      return { shaders: loaded - before, loading, late, time: G.time, done };
    }, { index: nr - 1, cls: a.class ?? 'human', seconds: Number(a.seconds ?? 60), quality: a.quality ?? 'medium' });
    if (r.late.length) failed++;
    console.log(`  ${r.late.length ? 'FAIL' : 'ok  '} chapter ${nr}: ${r.shaders} shaders in ${(r.loading / 1000).toFixed(1)} s of loading, ${r.late.length ? `later at ${r.late.join(', ')}` : 'none later'} (${r.time.toFixed(0)} s played${r.done ? ', to the end' : ''})`);
  }
  if (s.errors.length) { failed++; console.log(`  FAIL errors: ${s.errors.slice(0, 5).join(' | ')}`); }
} finally { await s.close(); srv.stop(); }
process.exit(failed ? 1 : 0);
