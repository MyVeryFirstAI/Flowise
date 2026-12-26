// Performance probe: loads a chapter, puts a pack of enemies around the hero and measures CPU time of the
// simulation (update) and of the renderer call per frame, plus draw calls and triangles.
//   node tools/perf.mjs [--chapter sandbox] [--class human] [--poi arena] [--enemies 12] [--frames 300]
//                       [--quality low,medium] [--desktop] [--idle] [--flags a,b=false]
//   node tools/perf.mjs --chapter all (or ch05,ch06)   story chapters at their densest spots, one line per tier;
// takes about a minute per chapter and tier because everything is drawn in software
// --poi densest (default for story chapters) looks around every 20 m of the way and at every point of interest first and
// measures where the picture is most expensive.
// Prints per quality tier: update/render time (avg, p95, max), draw calls, triangles, lights, shadow casters, shader
// programs, heap growth, DOM writes per frame below #ui and the time per system.
// --idle keeps the enemies passive (pure walking-around cost). Default viewport is the phone one (844x390).
// Budget (docs/ARCHITECTURE.md §2): ≤ 150 draw calls, ≤ 350k triangles, update ≤ 4 ms. Exit code 1 when exceeded.
// Render times come from the software GL driver of the headless browser and only compare runs with each other.
import { parseArgs, parseFlags, startServer, openBrowser, openGame } from './dev-core-lib.mjs';

const args = parseArgs();
const STORY = Array.from({ length: 10 }, (_, i) => `ch${String(i + 1).padStart(2, '0')}`), many = String(args.chapter).split(',');
const every = args.chapter === 'all' || many.length > 1;
const chapters = every ? (args.chapter === 'all' ? STORY : many) : [/^\d+$/.test(String(args.chapter ?? '')) ? Number(args.chapter) : args.chapter ?? 'sandbox'];
const tiers = String(args.quality ?? 'low,medium').split(',');
const frames = Number(args.frames ?? 300), enemies = Number(args.enemies ?? 12);
const BUDGET = { calls: 150, triangles: 350000, update: 4 };
const server = await startServer();
const session = await openBrowser({ mobile: !args.desktop, args: ['--enable-precise-memory-info'] });
const { page, errors } = session;
let exitCode = 0;

try {
  await openGame(page, server.base, { quality: tiers[0] });
  for (const chapter of chapters) for (const quality of tiers) {
    await page.evaluate(([cls, ch, q, f]) => window.__glut.start(cls, ch, { god: true, quality: q, flags: f }), [args.class ?? 'human', chapter, quality, parseFlags(args.flags)]);
    await page.evaluate(() => window.__glut.settle());
    // no story from here on: a dialogue triggered by the teleport would freeze the world and fake a cheap update
    if (chapter !== 'sandbox') await page.evaluate(() => { const { G } = window.__glut; G.script.stop(); window.__glut.finishEnv?.(); });
    const poi = args.poi ?? (chapter === 'sandbox' ? 'arena' : 'densest');
    const spot = poi !== 'densest' ? null : await page.evaluate(async () => {
      const g = window.__glut, G = g.G, L = G.level, spots = [...Object.values(L.pois)];
      for (const line of [L.pathPoints, ...L.branches]) {
        for (let i = 0; i + 1 < line.length; i++) {
          const a = line[i], b = line[i + 1], steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 20));
          for (let k = 0; k < steps; k++) spots.push({ x: a.x + (b.x - a.x) * k / steps, z: a.z + (b.z - a.z) * k / steps });
        }
      }
      let best = null, calls = 0, tris = 0;
      for (const p of spots) {
        if (!L.isWalkable(p.x, p.z, 0.4)) continue;
        g.teleport(p.x, p.z);
        for (let yaw = 0; yaw < 6; yaw += Math.PI / 3) {
          g.look(yaw, 0.2);
          G.game.manual = true;
          G.game.frame(1 / 60, false);
          G.renderer.render(0);
          const s = G.renderer.stats, cost = Math.max(s.calls / 150, s.triangles / 350000);
          calls = Math.max(calls, s.calls); tris = Math.max(tris, s.triangles);
          if (!best || cost > best.cost) best = { x: p.x, z: p.z, yaw, cost, calls: s.calls, tris: s.triangles };
        }
        await new Promise((r) => setTimeout(r, 0));
      }
      return { ...best, views: spots.length * 6, callsAll: calls, trisAll: tris };
    });
    const result = await page.evaluate(async ({ poi, spot, count, n, idle }) => {
      const g = window.__glut, G = g.G, game = G.game;
      if (spot) { g.teleport(spot.x, spot.z); g.look(spot.yaw, 0.2); } else if (poi) g.teleport(poi);
      const p = G.player.pos, types = ['wicht', 'wicht', 'fahlwolf', 'wicht_speer'];
      for (let i = 0; G.enemies.filter((e) => e.alive).length < count && i < count * 3; i++) {
        const a = (i / count) * Math.PI * 2, r = 5 + (i % 3) * 2.5;
        game.spawnEnemy(types[i % types.length], p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, { aggro: idle ? 'idle' : 'hunt' });
      }
      // per-system timers: wrap the update methods of the systems the frame loop calls
      const sys = {}, frameSys = {}, peak = {};
      const wrap = (obj, name, label) => {
        if (!obj || typeof obj[name] !== 'function') return () => {};
        const orig = obj[name];
        sys[label] = 0;
        obj[name] = function timed(a, b) {
          const t = performance.now();
          try { return orig.call(this, a, b); } finally { const d = performance.now() - t; sys[label] += d; frameSys[label] = (frameSys[label] ?? 0) + d; }
        };
        return () => { obj[name] = orig; };
      };
      const undo = [
        wrap(G.script, 'update', 'script'), wrap(G.player, 'update', 'player'), wrap(G.halfling, 'update', 'milo'),
        wrap(G.projectiles, 'update', 'projectiles'), wrap(G.combat, 'update', 'combat'), wrap(G.level, 'update', 'level'),
        wrap(G.fx, 'update', 'fx'), wrap(G.sky, 'update', 'sky'), wrap(G.weather, 'update', 'weather'), wrap(G.cam, 'update', 'camera'),
        wrap(G.ui, 'update', 'ui'), wrap(G.audio, 'update', 'audio'), wrap(G.input, 'update', 'input'),
        wrap(G.debug, 'beforeFrame', 'debug'), wrap(G.debug, 'afterFrame', 'debug2'),
      ];
      for (const e of G.enemies) undo.push(wrap(e, 'update', 'enemies'));
      // DOM writes: every attribute, text or child change below #ui counts as one
      let domWrites = 0;
      const domBy = {};
      const observer = new MutationObserver((list) => {
        domWrites += list.length;
        for (const m of list) {
          const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
          const key = `${(el?.className || el?.id || el?.tagName || '?').toString().split(' ')[0]}${m.type === 'attributes' ? `@${m.attributeName}` : ''}`;
          domBy[key] = (domBy[key] ?? 0) + 1;
        }
      });
      observer.observe(document.getElementById('ui'), { attributes: true, childList: true, characterData: true, subtree: true });
      game.manual = true;
      const dt = 1 / 60, upd = [], ren = [];
      let calls = 0, callsMax = 0, tris = 0, trisMax = 0, alive = 0;
      for (let i = 0; i < 30; i++) game.frame(dt, true);                 // warm-up: shader compiles, pools
      for (const k of Object.keys(sys)) { sys[k] = 0; frameSys[k] = 0; }
      let allocUpd = 0, allocRen = 0;
      const heap = () => performance.memory?.usedJSHeapSize ?? 0;
      for (let i = 0; i < n; i++) {
        // a little hero activity so combat, trails and damage numbers are part of the picture
        G.input.simulateMove(Math.sin(i / 40) * 0.8, Math.cos(i / 55) * 0.8);
        if (i % 45 === 0) G.input.simulate('attack', true);
        if (i % 45 === 4) G.input.simulate('attack', false);
        const h0 = heap(), t0 = performance.now();
        game.advance(dt);
        const t1 = performance.now(), h1 = heap();
        G.renderer.render(dt);
        const t2 = performance.now(), h2 = heap();
        if (h1 > h0) allocUpd += h1 - h0;                                 // drops are garbage collections
        if (h2 > h1) allocRen += h2 - h1;
        upd.push(t1 - t0); ren.push(t2 - t1);
        for (const k of Object.keys(frameSys)) { if (frameSys[k] > (peak[k] ?? 0)) peak[k] = frameSys[k]; frameSys[k] = 0; }
        const s = G.renderer.stats;
        calls += s.calls; tris += s.triangles; callsMax = Math.max(callsMax, s.calls); trisMax = Math.max(trisMax, s.triangles);
        alive += G.enemies.filter((e) => e.alive).length;
        if (i % 20 === 19) await new Promise((r) => setTimeout(r, 0));
      }
      G.input.simulateMove(0, 0);
      for (const u of undo) u();
      await new Promise((r) => setTimeout(r, 30));
      observer.disconnect();
      const domTop = Object.entries(domBy).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${(v / n).toFixed(2)}`);
      const stat = (a) => { const s = a.slice().sort((x, y) => x - y); return { avg: a.reduce((x, y) => x + y, 0) / a.length, p95: s[Math.floor(s.length * 0.95)], max: s[s.length - 1] }; };
      const lights = { point: 0, dir: 0 };
      G.scene.traverseVisible((o) => { if (o.isPointLight) lights.point++; else if (o.isDirectionalLight) lights.dir++; });
      let meshes = 0, casters = 0;
      G.scene.traverseVisible((o) => { if (o.isMesh || o.isPoints || o.isLine) { meshes++; if (o.castShadow) casters++; } });
      return { state: G.state, update: stat(upd), render: stat(ren), calls: calls / n, callsMax, tris: tris / n, trisMax, enemies: alive / n,
        systems: Object.fromEntries(Object.entries(sys).map(([k, v]) => [k, v / n])), peak, allocUpd: allocUpd / 1024 / n, allocRen: allocRen / 1024 / n, domWrites: domWrites / n, domTop,
        lights, meshes, casters, programs: G.renderer.three.info.programs?.length ?? 0,
        size: `${G.renderer.stats.width}x${G.renderer.stats.height}` };
    }, { poi, spot, count: enemies, n: frames, idle: !!args.idle });

    const f = (v) => v.toFixed(2).padStart(6);
    if (result.state !== 'playing') { exitCode = 1; console.log(`FAIL ${chapter} ${quality}: the world stood still (state ${result.state}), update times are void`); }
    if (every) {
      const over = result.callsMax > BUDGET.calls || result.trisMax > BUDGET.triangles || result.update.avg > BUDGET.update;
      if (over) exitCode = 1;
      console.log(`${over ? 'OVER' : 'ok  '} ${chapter} ${quality.padEnd(6)} (${spot.x.toFixed(0)}, ${spot.z.toFixed(0)}) yaw ${spot.yaw.toFixed(1)}  empty ${spot.calls} calls ${Math.round(spot.tris / 1000)}k`
        + `  with ${result.enemies.toFixed(0)} enemies ${result.callsMax} calls ${Math.round(result.trisMax / 1000)}k tris  update avg ${result.update.avg.toFixed(2)} p95 ${result.update.p95.toFixed(2)} ms`);
      continue;
    }
    if (spot) console.log(`\ndensest of ${spot.views} views: (${spot.x.toFixed(1)}, ${spot.z.toFixed(1)}) yaw ${spot.yaw.toFixed(1)} · ${spot.calls} calls, ${Math.round(spot.tris / 1000)}k triangles without enemies`);
    console.log(`\n${quality} · ${result.size} · ${frames} frames · ${result.enemies.toFixed(1)} enemies alive on average`);
    console.log(`  update  avg ${f(result.update.avg)} ms   p95 ${f(result.update.p95)}   max ${f(result.update.max)}`);
    console.log(`  render  avg ${f(result.render.avg)} ms   p95 ${f(result.render.p95)}   max ${f(result.render.max)}   (software GL)`);
    console.log(`  draw calls avg ${result.calls.toFixed(0)} max ${result.callsMax} · triangles avg ${Math.round(result.tris / 1000)}k max ${Math.round(result.trisMax / 1000)}k`);
    console.log(`  scene: ${result.meshes} visible meshes, ${result.casters} shadow casters, ${result.lights.point} point + ${result.lights.dir} directional lights, ${result.programs} shader programs`);
    console.log(`  heap growth between collections: update ${result.allocUpd.toFixed(1)} kB/frame · render ${result.allocRen.toFixed(1)} kB/frame (mostly boxed numbers)`);
    console.log(`  DOM writes ${result.domWrites.toFixed(1)}/frame: ${result.domTop.join(' · ')}`);
    console.log(`  systems (ms/frame): ${Object.entries(result.systems).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' · ')}`);
    console.log(`  worst single frame per system (ms): ${Object.entries(result.peak).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' · ')}`);
    const over = [];
    if (result.callsMax > BUDGET.calls) over.push(`draw calls ${result.callsMax} > ${BUDGET.calls}`);
    if (result.trisMax > BUDGET.triangles) over.push(`triangles ${result.trisMax} > ${BUDGET.triangles}`);
    if (result.update.avg > BUDGET.update) over.push(`update ${result.update.avg.toFixed(2)} ms > ${BUDGET.update} ms`);
    console.log(over.length ? `  OVER BUDGET: ${over.join(' · ')}` : '  within budget');
    if (over.length) exitCode = 1;
  }
  if (errors.length) { exitCode = 1; console.log(`errors:\n  ${[...new Set(errors)].join('\n  ')}`); }
} catch (err) {
  console.error('perf failed:', err.message);
  if (errors.length) console.error(errors.join('\n'));
  exitCode = 1;
} finally {
  await session.close();
  server.stop();
}
process.exit(exitCode);
