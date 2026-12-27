// Script time per picture of the realistic chapter while an automatic player walks through it, and what is built only when it is
// first seen (shaders, textures) – that is what makes a phone stumble. The picture is tiny: only the work of the main thread counts.
//   node pilot/tools/cpu.mjs [--quality high|ultra] [--hero …] [--from 0] [--to 34] [--limit 200] [--fps 30] [--top 14] [--gpu] [--watch] [--profile]
//   --watch     cutscenes are played, not skipped
//   --gpu       really paint (many times slower on a machine without a graphics chip)
//   --profile   also names the functions that cost most, over everything and within the slowest pictures
// Prints per part: median, 95 %, 99 %, highest; the slowest pictures; every shader linked and every texture handed over during play.
import { openPilot, parseArgs } from './lib.mjs';

const args = parseArgs(), quality = args.quality ?? 'ultra';
const s = await openPilot({ file: 'kapitel1.html', viewport: { width: 211, height: 98 }, mobile: true, timeout: 280000, query: { quality, hero: args.hero ?? 'human', beat: args.from ?? 0, strict: 1, ...Object.fromEntries(new URLSearchParams(args.url || '')) } });
const cdp = args.profile ? await s.context.newCDPSession(s.page) : null;
try {
  if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const r = await s.page.evaluate(async ([to, limit, fps, real, watch]) => {
    const P = window.__pilot, { G } = P, three = G.renderer.three, gl = three.getContext(), rows = [], builds = [], heavy = [];
    await P.player(true); window.__glut.god(true);
    if (watch) { const { script } = G, old = script.skip.bind(script); script.skip = () => (G.state === 'cutscene' ? false : old()); }
    let cur = null, last = 0;
    P.pilot.clock = (name) => { const t = performance.now(); if (cur) cur[name] = (cur[name] ?? 0) + t - last; last = t; };
    /** Who uses this picture? */
    const whose = (img) => { const out = new Set(); G.scene.traverse((o) => { for (const m of [o.material ?? []].flat()) { const seen = (t, k) => { if (t?.isTexture && (t.image === img || t.image?.data && t.image.data === img)) { let q = o, s = ''; for (let n = 0; q && n < 4; n++, q = q.parent) s = `${q.name || q.type}/${s}`; out.add(`${s}${m.name}.${k} ${t.image.width}×${t.image.height}`); } }; for (const k in m) seen(m[k], k); for (const k in m.uniforms ?? {}) seen(m.uniforms[k]?.value, k); } }); return [...out].slice(0, 2).join(' ') || img?.constructor?.name; };
    // what is built within a picture
    const G2 = Object.getPrototypeOf(gl), note = (name, how) => { const old = G2[name]; G2[name] = function (...a) { const t = performance.now(), r = old.apply(this, a), d = performance.now() - t; if (cur && how === 'upload' && d > 5) heavy.push([rows.length, d, whose(a[a.length - 1])]); if (cur) { cur[how] = (cur[how] ?? 0) + d; cur[`${how}#`] = (cur[`${how}#`] ?? 0) + 1; } return r; }; };
    if (!real) for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'clear']) { const old = G2[n]; G2[n] = function (...a) { if (!cur) old.apply(this, a); }; }        // nothing is painted: only the work of the main thread counts
    note('linkProgram', 'link'); for (const n of ['texSubImage2D', 'texSubImage3D', 'texImage2D', 'texImage3D', 'compressedTexSubImage2D', 'compressedTexSubImage3D']) note(n, 'upload'); note('bufferData', 'buffer'); note('bufferSubData', 'buffer');
    three.debug.checkShaderErrors = false;               // as for everybody without the tools
    const spinForTheClock = () => { const t = performance.now(); while (performance.now() - t < 25); return t; }, spin = spinForTheClock();
    const t00 = performance.now(), g0 = G.time; let names = new Set(three.info.programs.map((p) => p.cacheKey)), wait = 0;
    for (let i = 0; ; i++) {
      if (P.pilot.held) { wait++; await new Promise((r) => setTimeout(r, 30)); }
      cur = {}; const t0 = last = performance.now();
      G.game.frame(1 / fps, false); P.pilot.clock('game');
      G.renderer.render(1 / fps); P.pilot.clock('draw');
      cur.all = performance.now() - t0; cur.at = `step ${G.script.beatIndex}, ${G.player.pos.x.toFixed(0)},${G.player.pos.z.toFixed(0)}, ${G.enemies.length} foes`; cur.t = t0; cur.i = i;
      const row = cur; cur = null; rows.push(row);
      if (row['link#']) { const now = three.info.programs.filter((p) => !names.has(p.cacheKey)); builds.push({ i, at: row.at, ms: +row.link.toFixed(1), what: now.map((p) => `${p.name}${p.type ? ` ${p.type}` : ''}`), who: (() => { const names = new Set(now.map((p) => p.name).filter(Boolean)), out = new Set(); G.scene.traverse((o) => { for (const m of [o.material ?? []].flat()) if (names.has(m.name) && o.visible) { let q = o, s = ''; for (let n = 0; q && n < 4; n++, q = q.parent) s = `${q.name || q.type}/${s}`; out.add(s); } }); return [...out].slice(0, 4); })() }); for (const p of now) names.add(p.cacheKey); }
      if (three.info.programs.length !== names.size) names = new Set(three.info.programs.map((p) => p.cacheKey));
      // the graphics side is slow here: wait for it outside of what is measured
      if (i % 4 === 3) { gl.finish(); await new Promise((r) => setTimeout(r)); }
      if (G.state === 'dead') break;
      if ((!G.game.loading && G.script.beatIndex >= to) || G.time - g0 > limit || document.querySelector('.k1-end') || performance.now() - t00 > 600e3) break;
    }
    P.pilot.clock = null;
    const uploads = heavy.map(([i, d, who]) => `#${i} ${rows[i]?.at}: ${d.toFixed(0)} ms ${who}`);
    return { rows, builds, uploads, wait, spin, seconds: G.time - g0, step: G.script.beatIndex };
  }, [Number(args.to ?? 34), Number(args.limit ?? 200), Number(args.fps ?? 30), !!args.gpu, !!args.watch]);
  const profile = cdp ? (await cdp.send('Profiler.stop')).profile : null;
  const { rows } = r, q = (l, p) => l.length ? l[Math.min(l.length - 1, Math.floor(l.length * p))] : 0, f = (x) => x.toFixed(1).padStart(6);
  console.log(`${quality}: ${rows.length} pictures, ${r.seconds.toFixed(0)} s of play, step ${args.from ?? 0} to ${r.step}, waited for figures ${r.wait} times`);
  console.log('part            median    95 %    99 %  highest   (ms)');
  for (const k of ['all', 'game', 'game view', 'bodies', 'effects', 'world', 'reach', 'draw', 'link', 'upload', 'buffer']) { const l = rows.map((x) => x[k] ?? 0).sort((a, b) => a - b); console.log(`${k.padEnd(14)}${[0.5, 0.95, 0.99, 1].map((p) => f(q(l, p))).join('  ')}`); }
  const own = rows.map((x) => (x['game view'] ?? 0) + (x.bodies ?? 0) + (x.effects ?? 0) + (x.world ?? 0) + (x.reach ?? 0)).sort((a, b) => a - b); console.log(`${'world+figures'.padEnd(14)}${[0.5, 0.95, 0.99, 1].map((p) => f(q(own, p))).join('  ')}`);
  console.log('slowest pictures:');
  const slow = [...rows].sort((a, b) => b.all - a.all).slice(0, Number(args.top ?? 14));
  for (const x of slow) console.log(`  ${x.all.toFixed(1).padStart(6)} ms  #${x.i} ${x.at}: ${Object.entries(x).filter(([k, v]) => typeof v === 'number' && !['all', 't', 'i'].includes(k) && v > 1.5).map(([k, v]) => `${k} ${v.toFixed(k.endsWith('#') ? 0 : 1)}`).join(', ')}`);
  console.log(`shaders linked within a picture: ${r.builds.length ? '' : 'none'}`);
  for (const b of r.builds) console.log(`  #${b.i} ${b.at}: ${b.ms} ms, ${b.what.join(' | ').slice(0, 300) || 'post or own program'}   ${b.who.join(' ')}`);
  console.log(`pictures handed over within a picture, more than 5 ms: ${r.uploads.length ? '' : 'none'}`); for (const u of r.uploads.slice(0, 40)) console.log(`  ${u}`);
  if (profile) {
    const byId = new Map(profile.nodes.map((n) => [n.id, n])), origin = profile.startTime, name = (n) => `${n.callFrame.functionName || '(anonymous)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
    const self = new Map(); let t = origin;
    profile.samples.forEach((id, i) => { const d = profile.timeDeltas[i]; t += d; const n = byId.get(id), k = name(n); self.set(k, (self.get(k) ?? 0) + d); });
    // the slowest pictures one by one
    let from = null; t = origin; const line = profile.samples.map((id, i) => { t += profile.timeDeltas[i]; if (from === null && byId.get(id).callFrame.functionName === 'spinForTheClock') from = t; return [t, id]; });
    if (from !== null) for (const x of slow) {
      const a = from + (x.t - r.spin) * 1000, b = a + x.all * 1000, own = new Map(), whole = new Map(); const up = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
      for (let i = 1; i < line.length; i++) { const [q, id] = line[i]; if (q < a || q > b) continue; const d = profile.timeDeltas[i]; own.set(name(byId.get(id)), (own.get(name(byId.get(id))) ?? 0) + d); const met = new Set(); for (let n = id; n; n = up.get(n)) { const k = name(byId.get(n)); if (!met.has(k)) { met.add(k); whole.set(k, (whole.get(k) ?? 0) + d); } } }
      const best = (m, n) => [...m].sort((p, q) => q[1] - p[1]).slice(0, n).map(([k, v]) => `${k} ${(v / 1000).toFixed(0)}`).join(', ');
      console.log(`picture #${x.i} (${x.all.toFixed(0)} ms)\n    self: ${best(own, 9)}\n    with everything below: ${best(new Map([...whole].filter(([k]) => !/three\.min|^\(|cpu|evaluate/.test(k))), 14)}`);
    }
    console.log('functions, self time in all (ms):'); for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(`  ${(v / 1000).toFixed(0).padStart(7)}  ${k}`);
  }
  const e = [...new Set(s.errors)]; if (e.length) console.log(`errors:\n${e.slice(0, 5).join('\n').slice(0, 2500)}`);
} finally { await s.close(); }
