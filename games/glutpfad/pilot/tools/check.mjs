// Does the comparison page work? Exits with 1 when something is wrong.
//   node pilot/tools/check.mjs [--assets dir] [--quality low] [--desktop]
//   node pilot/tools/check.mjs --ultra      only the tier "ultra": budgets, memory, switching, the untouched old look, soft failure
// Starts it on a phone-sized screen under a strict CSP, switches the look back and forth, fights, watches the feet and the
// budgets, tries the missing-file case and that the real game's save is left alone.
import { openPilot, parseArgs, MOBILE } from './lib.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.mjs';

const args = parseArgs(), mobile = !args.desktop, size = mobile ? { width: 422, height: 195 } : { width: 480, height: 270 };        // same shape as a phone, a quarter of the pixels
let bad = 0;
const say = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${text}`); };
const query = { quality: args.quality ?? (mobile ? 'low' : 'high'), ...(args.assets ? { assets: args.assets } : {}) };
const BUDGET = { calls: 160, triangles: 450e3 }, FILES = { 'kael.glb': 5, 'milo.glb': 4.5, 'wicht.glb': 3 };

if (args.ultra) { await ultra(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0); }

const s = await openPilot({ viewport: size, mobile, query });
try {
  const p = s.page;
  say(await p.evaluate(() => window.__pilot.pilot.look === 'real'), 'starts in the realistic look');
  const who = await p.evaluate(() => window.__pilot.bodyStats());
  for (const id of ['human', 'halfling', 'wicht']) { const t = who.templates.find((x) => x.id === id); say(!!t, `${id}: ${t ? `${t.triangles} triangles, ${t.draws} meshes, ${(t.bytes / 1e6).toFixed(2)} MB` : 'NO BODY'}`); }
  say(await p.evaluate(() => !!window.__pilot.pilot.world), 'realistic world is there');

  // both looks, twice, without anything left behind
  const mem = () => p.evaluate(async () => { const P = window.__pilot; await P.step(1 / 30, 4); P.draw(2); const i = P.G.renderer.three.info; return { look: P.pilot.look, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length, objects: (() => { let n = 0; P.G.scene.traverse(() => n++); return n; })(), bodies: P.bodies.size }; });
  const to = (l) => p.evaluate((l) => window.__pilot.setLook(l), l);
  const trail = [];
  for (const l of ['old', 'real', 'old', 'real', 'old', 'real']) { await to(l); trail.push(await mem()); }
  const [, a, , b, , c] = trail;
  say(trail.every((t, i) => t.look === (i % 2 ? 'real' : 'old')), 'switch works both ways, three times');
  say(c.geometries <= b.geometries + 2 && c.textures <= b.textures + 2 && c.programs <= b.programs && Math.abs(c.objects - b.objects) < 30, `no leaks: geometries ${a.geometries}/${b.geometries}/${c.geometries}, textures ${a.textures}/${b.textures}/${c.textures}, programs ${a.programs}/${b.programs}/${c.programs}, objects ${a.objects}/${b.objects}/${c.objects}`);
  await to('split');
  say(await p.evaluate(() => window.__pilot.pilot.split && !document.querySelector('.pl-split').hidden), 'split picture shows');
  await to('real');
  say(await p.evaluate(() => !window.__pilot.pilot.split && window.__pilot.G.input.enabled), 'split picture ends, controls are back');

  // running: feet on the ground, and the standing foot stays where it is
  const feet = await p.evaluate(async () => {
    const P = window.__pilot, { G, THREE } = P, v = new THREE.Vector3();
    const c = G.level.pos('wiese'); for (const e of G.enemies) e.pos.set(5, e.pos.y, 5);
    const out = {};
    for (const [name, back, stick] of [['kael', 26, 1], ['kael', 26, 0.45]]) {
      G.game.teleportParty(c.x, c.z - back); G.cam.yaw = 0;
      G.input.simulateMove(0, stick);
      let slide = 0, n = 0, deep = 0, speed = 0;
      const last = [null, null], body = G.player.visual.real;
      for (let i = 0; i < 190; i++) {
        G.game.manual = true; G.game.frame(1 / 60, false); P.follow(); G.scene.updateMatrixWorld();
        if (i < 110) continue;
        speed += Math.hypot(G.player.vel?.x ?? 0, G.player.vel?.z ?? 0) / 80;
        ['footL', 'footR'].forEach((f, k) => {
          body.bones[f].getWorldPosition(v);
          const h = v.y - G.level.heightAt(v.x, v.z) - body.rAnkle;
          deep = Math.min(deep, h);
          if (last[k] && h < 0.025 && last[k].h < 0.025) { slide += Math.hypot(v.x - last[k].x, v.z - last[k].z) * 60; n++; }
          last[k] = { x: v.x, z: v.z, h };
        });
      }
      G.input.simulateMove(0, 0);
      out[stick] = { speed: +speed.toFixed(2), slide: n ? +(slide / n).toFixed(2) : -1, n, deep: +deep.toFixed(3) };
    }
    return out;
  });
  for (const k in feet) { const f = feet[k]; say(f.deep > -0.05 && f.slide < Math.max(0.6, f.speed * 0.3), `feet, stick ${k}: speed ${f.speed} m/s, standing foot moves ${f.slide} m/s (${f.n} samples), deepest ${f.deep} m`); }

  // a fight
  const fight = await p.evaluate(async () => {
    const P = window.__pilot, { G } = P, c = G.level.pos('wiese');
    G.game.teleportParty(c.x, c.z);
    for (const e of [...G.enemies]) e.takeDamage?.({ amount: 1e6, source: G.player, type: 'physical' });
    await P.step(1 / 30, 90);
    const before = G.enemies.filter((e) => e.alive).length, made = P.callFoes(3, 'hunt');
    let hurt = false, dressed = made.every((e) => e.visual.real?.active);
    for (let i = 0; i < 900 && made.some((e) => e.alive); i++) {
      if (i % 12 === 0) { G.input.simulate('attack', true); G.input.simulate('lock', false); } else if (i % 12 === 3) G.input.simulate('attack', false);
      const t = made.find((e) => e.alive); if (t) { G.player.yaw = Math.atan2(t.pos.x - G.player.pos.x, t.pos.z - G.player.pos.z); G.cam.yaw = G.player.yaw; if (t.pos.distanceTo(G.player.pos) > 2) G.input.simulateMove(0, 1); else G.input.simulateMove(0, 0); }
      G.game.manual = true; G.game.frame(1 / 30, false); P.follow();
      if (G.player.hp < G.player.hpMax) hurt = true;
      if (i % 10 === 0) await new Promise((r) => setTimeout(r));
    }
    G.input.simulateMove(0, 0); G.input.simulate('attack', false);
    const left = made.filter((e) => e.alive).length;
    G.player.takeDamage?.({ amount: 1e6, type: 'physical' }); await P.step(1 / 30, 40);
    const back = G.player.alive && G.player.hp > 1;
    G.halfling.takeDamage?.({ amount: 1e6, type: 'physical' }); await P.step(1 / 30, 30); const down = !!G.halfling.downed; await P.step(1 / 30, 260);
    return { before, made: made.length, dressed, left, hurt, back, down, milo: !G.halfling.downed, state: G.state };
  });
  say(fight.made === 3 && fight.dressed, `called foes come in the realistic look (${fight.made})`);
  say(fight.left === 0, `Kael can beat them (${fight.left} left)`);
  say(fight.back && fight.milo && fight.state === 'playing', `nobody loses: Kael up ${fight.back}, Milo was down ${fight.down}, up again ${fight.milo}, state ${fight.state}`);

  // close-up tour
  const tour = await p.evaluate(async () => { const P = window.__pilot, c = P.pilot.closeup, names = []; c.start(); do { names.push(c.name); for (let i = 0; i < 5; i++) P.G.game.frame(1 / 30, false); P.draw(1); } while (c.next()); return { names, active: c.active, input: P.G.input.enabled }; });
  say(tour.names.length === 3 && !tour.active && tour.input, `close-up tour: ${tour.names.join(', ')}`);

  // budgets at the default tier of touch devices
  const views = await p.evaluate(async () => {
    const P = window.__pilot, { G } = P, out = [];
    P.setQuality('medium'); await P.step(1 / 30, 5);
    for (const n of ['start', 'hof', 'wiese', 'waldrand']) for (const yaw of [0, 1.6, 3.1, -1.6]) {
      const c = G.level.pos(n); G.game.teleportParty(c.x, c.z); G.cam.yaw = yaw; await P.step(1 / 30, 12); G.cam.yaw = yaw; const s = P.draw(2); out.push([n, yaw, s.calls, s.triangles]);
    }
    return out;
  });
  const calls = Math.max(...views.map((v) => v[2])), tris = Math.max(...views.map((v) => v[3]));
  say(calls <= BUDGET.calls && tris <= BUDGET.triangles, `tier "medium": at most ${calls} draw calls (${BUDGET.calls}), ${Math.round(tris / 1e3)}k triangles (${BUDGET.triangles / 1e3}k)`);
  console.log(`      ${views.map((v) => `${v[0]} ${v[1]}: ${v[2]}/${Math.round(v[3] / 1e3)}k`).join(' · ')}`);
  const keys = await p.evaluate(() => Object.keys(localStorage));
  say(keys.length === 0, `nothing saved (${keys.join(', ') || 'no keys'})`);
  if (!args.assets) for (const [f, max] of Object.entries(FILES)) { const file = path.join(ROOT, 'pilot/assets', f), mb = fs.existsSync(file) ? fs.statSync(file).size / 1e6 : 0; say(mb > 0 && mb <= max, `${f}: ${mb.toFixed(2)} MB (at most ${max})`); }
  say(s.errors.length === 0, `no errors in the console${s.errors.length ? `:\n${[...new Set(s.errors)].slice(0, 6).join('\n').slice(0, 3000)}` : ''}`);
  if (s.warnings.length) console.log(`      warnings: ${[...new Set(s.warnings)].slice(0, 6).join('\n                ')}`);
} catch (err) { say(false, `stopped: ${err.stack}`); console.log(s.errors.slice(0, 3).join('\n').slice(0, 2500)); } finally { await s.close(); }

// missing files: the old look stays whole, the page says so and offers another try; a file that fails once is asked for again
const broken = async (name, route, query2 = {}) => {
  const m = await openPilot({ viewport: size, mobile, query: { ...query, ...query2 }, route }).catch((e) => { say(false, `${name}: ${e.message}`); return null; });
  if (!m) return null;
  const r = await m.page.evaluate(async () => { const P = window.__pilot; await P.step(1 / 30, 3); return { look: P.pilot.look, missing: P.pilot.missing, bodies: P.bodies.size, layer: P.G.player.rig.mesh.layers.mask, state: P.G.state,
    note: document.querySelector('.pl-note.is-on span')?.textContent ?? '', again: !!document.querySelector('.pl-again:not([hidden])'), on: document.querySelector('.pl-look.is-on')?.textContent }; });
  return { m, r };
};
for (const [name, route, q] of [['missing characters', null, { assets: 'pilot/none' }], ['missing world file', (c) => c.route('**/world/g2_d.webp', (r) => r.fulfill({ status: 404, body: '' }))]]) {
  const t = await broken(name, route, q);
  if (!t) continue;
  say(t.r.look === 'old' && t.r.on === 'Bisher' && t.r.bodies === 0 && t.r.layer === 1 && t.r.state === 'playing' && t.r.note && t.r.again, `${name}: the old look stays, note and button shown (missing: ${t.r.missing.join(', ')})`);
  if (route) { await t.m.context.unrouteAll(); await t.m.page.evaluate(() => window.__pilot.setLook('real')); say(await t.m.page.evaluate(() => window.__pilot.pilot.look === 'real' && !!window.__pilot.pilot.world), `${name}: the second try brings the realistic look`); }
  await t.m.close();
}
let once = 0;
const flaky = await broken('file that fails once', (c) => c.route('**/milo.glb', (r) => (once++ ? r.continue() : r.abort())));
if (flaky) { say(flaky.r.look === 'real' && once === 2, `file that fails once: asked for ${once} times, look "${flaky.r.look}"`); await flaky.m.close(); }
console.log(bad ? `${bad} failed` : 'all good');
process.exit(bad ? 1 : 0);

/** The tier "ultra" on its own page: a small desktop-shaped one, so that no other tier is chosen for it. */
async function ultra() {
  const LIMIT = { calls: 280, triangles: 1.4e6, bytes: 520e6 };
  // counts what WebGL is asked to keep: textures and render targets, in bytes
  const ledger = (context) => context.addInitScript(() => {
    Object.defineProperty(navigator, 'deviceMemory', { value: 6 });          // a phone of the middle: only with 8 GB (or on a computer) every picture comes in full size
    const G2 = WebGL2RenderingContext.prototype, size = { [0x8814]: 16, [0x881a]: 8, [0x8058]: 4, [0x8c43]: 4, [0x822e]: 4, [0x8229]: 1, [0x81a6]: 4, [0x81a5]: 2, [0x8cac]: 4, [0x88f0]: 4, [0x8c3a]: 4, [0x822b]: 2, [0x822d]: 2 };
    const kept = new WeakMap(), M = window.__gpu = { bytes: 0, log: [] };
    let unit = 0; const bound = new Map();
    const wrap = (name, f) => { const old = G2[name]; G2[name] = function (...a) { const r = old.apply(this, a); try { f(this, a); } catch { /* only counting */ } return r; }; };
    const set = (o, n) => { if (!o) return; M.bytes += n - (kept.get(o) ?? 0); M.log.push([n, kept.get(o) ?? 0]); kept.set(o, n); };
    const at = (target) => bound.get(`${unit}:${target >= 0x8515 && target <= 0x851a ? 0x8513 : target}`);
    wrap('activeTexture', (gl, [u]) => { unit = u; });
    wrap('bindTexture', (gl, [t, x]) => bound.set(`${unit}:${t}`, x));
    wrap('texStorage2D', (gl, [t, l, f, w, h]) => set(at(t), w * h * (size[f] ?? 4) * (l > 1 ? 1.333 : 1) * (t === 0x8513 ? 6 : 1)));
    wrap('texStorage3D', (gl, [t, l, f, w, h, d]) => set(at(t), w * h * d * (size[f] ?? 4) * (l > 1 ? 1.333 : 1)));
    wrap('texImage2D', (gl, a) => { const [t, l, f] = a; if (l || a.length < 9 || !a[3]) return; set(at(t), a[3] * a[4] * (size[f] ?? 4) * (t >= 0x8515 && t <= 0x851a ? 6 : 1)); });
    wrap('deleteTexture', (gl, [x]) => set(x, 0));
    let rb = null;
    wrap('bindRenderbuffer', (gl, [, x]) => { rb = x; });
    wrap('renderbufferStorage', (gl, [, f, w, h]) => set(rb, w * h * (size[f] ?? 4)));
    wrap('renderbufferStorageMultisample', (gl, [, n, f, w, h]) => set(rb, w * h * n * (size[f] ?? 4)));
    wrap('deleteRenderbuffer', (gl, [x]) => set(x, 0));
  });
  const m = await openPilot({ viewport: { width: 422, height: 195 }, mobile: true, query: { quality: 'medium', look: 'old' }, route: ledger });
  const p = m.page;
  if (args.verbose) p.on('console', (c) => { if (c.type() !== 'log') console.log(`        · ${c.text().slice(0, 200)}`); });
  try {
    // the same frozen moment in the old look, before and after everything else
    const picture = () => p.evaluate(() => {
      const { G, pilot } = window.__pilot, src = G.renderer.three.domElement, c = document.createElement('canvas'), x = c.getContext('2d');
      G.renderer.postfx.params.grain = 0;                  // film grain is drawn anew for every picture
      pilot.drawFrozen = true; for (let i = 0; i < 3; i++) { G.renderer.three.shadowMap.needsUpdate = true; G.renderer.render(0); } pilot.drawFrozen = false;
      c.width = src.width; c.height = src.height; x.drawImage(src, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; let h = 0, sum = 0; for (let i = 0; i < d.length; i++) { h = (Math.imul(h, 31) + d[i]) | 0; sum += d[i]; }
      window.__pics = [...(window.__pics ?? []), d]; const [a] = window.__pics; let most = 0, n = 0; for (let i = 0; i < d.length; i++) { const e = Math.abs(d[i] - a[i]); if (e) n++; if (e > most) most = e; }
      return { h, mean: sum / d.length, most, n };
    });
    await p.evaluate(async () => { const P = window.__pilot, c = P.G.level.pos('hof'); P.G.game.teleportParty(c.x, c.z); await P.step(1 / 30, 30); });
    await picture(); const old1 = await picture();
    say(old1.mean > 5 && old1.most <= 2, `old look: the same moment twice gives the same picture (at most ${old1.most} of 255 apart)`);
    const plain = await p.evaluate(() => window.__gpu.bytes);
    await p.evaluate(async () => { const P = window.__pilot; await P.setLook('real'); await P.setQuality('ultra'); });
    say(await p.evaluate(() => { const P = window.__pilot; return P.pilot.look === 'real' && P.G.renderer.quality === 'ultra' && P.pilot.post.canUltra; }), 'realistic look, tier "ultra" is on');
    const views = await p.evaluate(async () => {
      const P = window.__pilot, { G } = P, out = [];
      for (const n of ['start', 'hof', 'wiese', 'waldrand']) for (const yaw of [0.4, 3.5]) {
        const c = G.level.pos(n); G.game.teleportParty(c.x, c.z); G.cam.yaw = yaw; await P.step(1 / 30, 8); G.cam.yaw = yaw; P.draw(1, 1);
        let calls = 0, tris = 0, most = 0; for (let i = 0; i < 4; i++) { const s = P.draw(1, 0); calls += s.calls / 4; tris = Math.max(tris, s.triangles); most = Math.max(most, s.calls); }
        out.push([n, yaw, calls, most, tris]);
      }
      return out;
    });
    const calls = Math.max(...views.map((v) => v[2])), tris = Math.max(...views.map((v) => v[4]));
    say(calls <= LIMIT.calls && tris <= LIMIT.triangles, `tier "ultra": at most ${Math.round(calls)} draw calls on average over four pictures (${LIMIT.calls}), peak ${Math.max(...views.map((v) => v[3]))}, ${Math.round(tris / 1e3)}k triangles (${LIMIT.triangles / 1e3}k)`);
    console.log(`      ${views.map((v) => `${v[0]} ${v[1]}: ${Math.round(v[2])}/${Math.round(v[4] / 1e3)}k`).join(' · ')}`);
    const gpu = await p.evaluate(() => { const P = window.__pilot, T = P.pilot.post.targets, s = P.G.renderer.stats; let px = 0; for (const k in T) if (/^(scene|laid|a|b|farB?|ao2?|haze2?|d\d|u\d|lens)$/.test(k)) px += T[k].width * T[k].height * ({ scene: 20, far: 4, farB: 4, ao: 4, ao2: 4 }[k] ?? 8); return { all: window.__gpu.bytes, px, area: s.width * s.height }; });
    const phone = gpu.all + gpu.px * (1688 * 780 / gpu.area - 1);
    say(phone <= LIMIT.bytes, `textures and targets: ${(gpu.all / 1e6).toFixed(0)} MB here, ${(phone / 1e6).toFixed(0)} MB at 1688 × 780 (${LIMIT.bytes / 1e6}); of these ${(plain / 1e6).toFixed(0)} MB belong to the old look`);
    // the moment stands still and is drawn again and again: every picture is compared with the one before (shadow maps, haze and smoothing work over several pictures)
    const calm = await p.evaluate(async () => {
      const P = window.__pilot, { G, pilot } = P, src = G.renderer.three.domElement, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), out = [];
      c.width = src.width; c.height = src.height;
      const grab = () => { G.renderer.render(0); x.drawImage(src, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
      for (const n of ['start', 'wiese', 'waldrand']) {
        const at = G.level.pos(n); G.game.teleportParty(at.x, at.z); G.cam.yaw = 0.2; await P.step(1 / 30, 8);
        pilot.frozen = pilot.drawFrozen = true;
        P.draw(1); let a = grab(), mean = 0, jump = 0;
        for (let i = 0; i < 9; i++) {
          const b = grab(); let sum = 0, far = 0;
          for (let k = 0; k < a.length; k += 4) { const d = Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]); sum += d; if (d > 72) far++; }
          mean = Math.max(mean, sum / a.length * 4 / 3); jump = Math.max(jump, far / a.length * 400); a = b;
        }
        pilot.frozen = pilot.drawFrozen = false;
        out.push([n, +mean.toFixed(2), +jump.toFixed(2)]);
      }
      return out;
    });
    say(calm.every((r) => r[1] > 0.05 && r[1] < 3 && r[2] < 0.8), `a view at rest stays at rest, nine pictures at three places: ${calm.map((r) => `${r[0]} mean change ${r[1]} of 255, ${r[2]} % of the pixels jump`).join(' · ')}`);
    // bodies must tell the smoothing where they were a picture ago, or everything that moves smears
    const moves = await p.evaluate(() => {
      const P = window.__pilot, { G, THREE, pilot } = P, R = G.renderer, T = pilot.post.targets.scene, w = T.width, h = T.height, px = new Uint16Array(w * h * 4), half = THREE.DataUtils.fromHalfFloat;
      G.input.simulateMove(0, 1); for (let i = 0; i < 12; i++) { G.game.manual = true; G.game.frame(1 / 30, false); R.render(1 / 30); } G.input.simulateMove(0, 0);
      R.three.readRenderTargetPixels(T, 0, 0, w, h, px, undefined, 1);
      let n = 0; for (let i = 0; i < px.length; i += 4) { const d = Math.hypot(half(px[i]), half(px[i + 1])); if (d > 5e-4 && d < 0.5) n++; }
      return n / (w * h);
    });
    say(moves > 0.003, `moving bodies write their motion (${(moves * 100).toFixed(1)} % of the picture)`);
    const mem = () => p.evaluate(() => { const P = window.__pilot; P.draw(2, 1); const i = P.G.renderer.three.info; return { g: i.memory.geometries, t: i.memory.textures, p: i.programs.length, mb: Math.round(window.__gpu.bytes / 1e6) }; });
    const to = (q) => p.evaluate((q) => window.__pilot.setQuality(q), q);
    if (args.verbose) console.log(JSON.stringify(await p.evaluate(() => { const h = {}; for (const [n, o] of window.__gpu.log) { if (n) h[n] = (h[n] ?? 0) + 1; if (o) h[o] = (h[o] ?? 0) - 1; } return Object.entries(h).filter((e) => e[1]).sort((a, b) => b[0] * b[1] - a[0] * a[1]).slice(0, 14); })));
    const trail = [];
    for (const q of ['high', 'low', 'medium', 'high', 'ultra', 'high', 'low', 'medium', 'high', 'ultra']) { await to(q); trail.push(await mem()); }       // together with the way here ten changes in both directions
    const same = (a, b) => b.t <= a.t + 2 && b.g <= a.g + 2 && b.p <= a.p + 4 && b.mb <= a.mb + 3;
    say(same(trail[4], trail[9]) && same(trail[3], trail[8]) && same(trail[1], trail[6]), `ten changes of tier leave nothing behind: ${trail.map((x) => `${x.t} t, ${x.g} g, ${x.p} p, ${x.mb} MB`).join(' | ')}`);
    const shot = await p.evaluate(() => { const P = window.__pilot; P.pilot.closeup.start(0); for (let i = 0; i < 6; i++) P.G.game.frame(1 / 30, false); P.draw(1, 1); const lens = !!P.pilot.post.targets.lens; P.pilot.closeup.stop(); return lens; });
    say(shot, 'close-up: the lens blurs what lies behind');
    await p.evaluate(async () => { const P = window.__pilot, c = P.G.level.pos('hof'); await P.setLook('old'); P.G.game.teleportParty(c.x, c.z); await P.step(1 / 30, 30); });
    await p.evaluate(() => { window.__pics = []; }); await picture(); await p.evaluate(async () => { await window.__pilot.setLook('real'); await window.__pilot.setLook('old'); }); const old2 = await picture();
    say(old2.most <= 2, `old look after ultra: untouched (at most ${old2.most} of 255 apart)`);
    say(m.errors.length === 0, `no errors in the console${m.errors.length ? `:\n${[...new Set(m.errors)].slice(0, 6).join('\n').slice(0, 3000)}` : ''}`);
    const odd = [...new Set(m.warnings)].filter((w) => !/KHR_parallel/.test(w));
    say(odd.length === 0, `no warnings of WebGL${odd.length ? `:\n${odd.slice(0, 5).join('\n')}` : ''}`);
  } catch (err) { say(false, `stopped: ${err.stack}`); console.log(m.errors.slice(0, 3).join('\n').slice(0, 2500)); } finally { await m.close(); }

  // a device without float targets: ultra is not offered, and asking for it still gives a clean picture
  const weak = await openPilot({ viewport: { width: 320, height: 160 }, query: { quality: 'ultra', look: 'real' }, route: (c) => c.addInitScript(() => { const g = WebGL2RenderingContext.prototype.getExtension; WebGL2RenderingContext.prototype.getExtension = function (n) { return n === 'EXT_color_buffer_float' ? null : g.call(this, n); }; }) }).catch((e) => { say(false, `without float targets: ${e.message}`); return null; });
  if (!weak) return;
  const r = await weak.page.evaluate(() => { const P = window.__pilot; P.draw(2); return { can: P.pilot.post.canUltra, look: P.pilot.look, depth: P.pilot.post.depth }; });
  say(!r.can && r.look === 'real' && r.depth === null && weak.errors.length === 0 && !weak.warnings.some((w) => /INVALID/.test(w)), `without float targets: the realistic look runs, ultra's light stays off${weak.errors.length ? ` · ${weak.errors[0].slice(0, 300)}` : ''}`);
  await weak.close();

  // a file of ultra that is missing: "hoch" stays, the page says so in German and the second try works; the same when ultra was in the address
  const cut = (file) => (c) => c.route(`**/assets/ultra/${file}`, (r) => r.fulfill({ status: 404, body: '' }));
  const told = () => { const P = window.__pilot; return { tier: P.G.renderer.quality, mode: P.pilot.quality.mode, look: P.pilot.look, note: document.querySelector('.pl-note.is-on span')?.textContent ?? '', again: !!document.querySelector('.pl-again:not([hidden])') }; };
  const right = (r) => r.tier === 'high' && r.mode === 'high' && r.look === 'real' && /hoch/.test(r.note) && r.again;
  for (const [file, quality] of [['milo.glb', 'medium'], ['world.glb', 'ultra']]) {
    const f = await openPilot({ viewport: { width: 320, height: 160 }, query: { quality, look: 'real' }, route: cut(file) }).catch((e) => { say(false, `ultra/${file} missing: ${e.message}`); return null; });
    if (!f) continue;
    if (quality !== 'ultra') await f.page.evaluate(() => window.__pilot.setQuality('ultra')); else await f.page.waitForTimeout(2500);
    const t = await f.page.evaluate(told);
    say(right(t), `ultra/${file} missing, started with "${quality}": tier "${t.tier}", „${t.note}“`);
    await f.context.unrouteAll(); await f.page.evaluate(() => window.__pilot.setQuality('ultra'));
    const u = await f.page.evaluate(told);
    say(u.tier === 'ultra' && u.look === 'real', `ultra/${file}: the second try brings ultra`);
    await f.close();
  }
}
