// Does the comparison page work? Exits with 1 when something is wrong.
//   node pilot/tools/check.mjs [--assets dir] [--quality low] [--desktop]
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
