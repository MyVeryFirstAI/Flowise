// node strip.mjs --jobs jobs.json --out dir [--quality high] [--size 640x296] [--hero human] [--only a,b]
// job: {name, hero, at:'heuacker'|'x,z', yaw, level, foes:[{type,f,s,elite,hp}], cam:{angle,dist,up,aim,of,fov}|null, pre:'js', do:'js', acts:[[t,'js']], n, every, warm, crop}
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { openPilot, parseArgs } from 'REPO/games/glutpfad/pilot/tools/lib.mjs';
const args = parseArgs(), out = path.resolve(args.out ?? 's'); fs.mkdirSync(out, { recursive: true });
const [w, h] = (args.size ?? '640x296').split('x').map(Number);
let jobs = JSON.parse(fs.readFileSync(args.jobs, 'utf8')); if (args.only) jobs = jobs.filter((j) => args.only.split(',').includes(j.name));
const T0 = Date.now(), log = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(0) + 's', ...a);
const s = await openPilot({ file: 'kapitel1.html', viewport: { width: w, height: h }, mobile: true, dpr: Number(args.dpr ?? 1), timeout: 280000, query: { quality: args.quality ?? 'high', hero: jobs[0].hero ?? args.hero ?? 'human', beat: jobs[0].beat ?? 12, squeeze: 0 } });
log('open');
const p = s.page; let hero = jobs[0].hero ?? args.hero ?? 'human';
if (!args.hud) await p.addStyleTag({ content: '#ui, #pilot { opacity: 0 !important; }' });
await p.evaluate(async () => {
  const P = window.__pilot, { G, THREE } = P;
  await P.pilot.cast.now(['wicht', 'wicht_speer', 'haeuptling']); P.pilot.cast.update = () => {};
  const X = window.X = { t: 0, clock: 0, foes: [], fx: () => P.pilot.finish.effects,
    ahead(f, s) { const a = X.yaw, q = G.player.pos; return [q.x + Math.sin(a) * f + Math.cos(a) * s, q.z + Math.cos(a) * f - Math.sin(a) * s]; },
    foe(o) { const [x, z] = X.ahead(o.f ?? 3, o.s ?? 0); const e = (o.boss ? G.game.spawnBoss : G.game.spawnEnemy).call(G.game, o.type ?? 'wicht', x, z, { yaw: X.yaw + Math.PI, aggro: 'hunt', elite: !!o.elite, level: 1 }); e.target = G.player; if (!o.free) { e.pauseT = 1e9; e.pauseLook = G.player; } if (o.hp) e.hp = e.hpMax * o.hp; X.foes.push(e); return e; },
    clearFoes() { for (const e of [...G.enemies]) { e.noReward = true; G.game.removeActor?.(e); if (G.enemies.includes(e)) { e.die?.(null); e.removed = true; } } X.foes.length = 0; },
    attack(i, k = 0) { const e = X.foes[i]; e.pauseT = 0; e.faceTowards(G.player.pos.x, G.player.pos.z); e.startAct(typeof k === 'number' ? e.attacks[k] : k, G.player, 0); e.pauseT = 0; },
    cast(id) { const pl = G.player; const slot = pl.classDef.abilities.indexOf(id); G.input.simulate('ability' + (slot + 1), true); X.later.push([X.clock + 0.06, () => G.input.simulate('ability' + (slot + 1), false)]); },
    press(name, hold = 0.06) { G.input.simulate(name, true); X.later.push([X.clock + hold, () => G.input.simulate(name, false)]); },
    later: [],
    run(sec) { const n = Math.max(1, Math.round(sec * 60)); for (let i = 0; i < n; i++) { while (X.acts.length && X.clock >= X.acts[0][0]) (0, eval)(`(async (P,G,X,THREE)=>{${X.acts.shift()[1]}})`)(P, G, X, THREE).catch((e) => console.error('act', e)); X.later = X.later.filter(([t, f]) => (X.clock >= t ? (f(), false) : true)); if (X.hold) X.hold(); G.game.frame(1 / 60, false); P.follow(); X.fxStep(); X.clock += 1 / 60; } },
    // effects follow the pictures: without a picture they are advanced by hand
    fxStep() { P.pilot.finish.update(G.camera); },
    fill() { const f = X.fx().stats; return f.fill ? +f.fill.toFixed(2) : null; },
  };
});
process.on('unhandledRejection', async (e) => { console.error('stopped', e.message?.slice(0, 900)); await s.close(); process.exit(1); });
for (const j of jobs) {
  if ((j.hero ?? hero) !== hero) { hero = j.hero; await p.evaluate(async (o) => { await window.__pilot.begin({ hero: o.hero, beat: o.beat ?? 12, difficulty: 'story' }); }, j); log('hero', hero); }
  const r0 = await p.evaluate(async (o) => {
    const P = window.__pilot, { G, THREE } = P, X = window.X; G.game.manual = true; P.pilot.stepDt = 1 / 60; X.hold = null; X.acts = []; X.later = [];
    P.hush(false); if (o.mood) P.pilot.mood.at?.(o.mood, 0); G.debug?.autopilot?.set(false); X.clearFoes(); G.projectiles.clear(); G.fx.clear(); G.player.runtime?.clear();
    P.go(o.at ?? 'heuacker', o.yaw); P.hush(); P.skip(); G.ui.cinematic?.(false);
    X.yaw = o.yaw ?? G.player.yaw; G.player.yaw = X.yaw; G.cam.yaw = X.yaw; G.profile.level = o.level ?? 4; G.player.refreshStats?.(); G.player.level = o.level ?? 4; G.player.hp = G.player.hpMax; G.player.stamina = G.player.staminaMax; for (const c of Object.values(G.player.cooldowns ?? {})) if (c) c.left = 0; G.player.act = null; if (G.halfling) { G.halfling.ember = 100; G.halfling.hp = G.halfling.hpMax; }
    if (G.combat) G.combat.reset?.(); G.setState?.('playing'); G.player.deathless = true;
    X.acts = []; X.clock = -10; X.run(0.1);
    for (const f of o.foes ?? []) X.foe(f);
    if (o.pre) await (0, eval)(`(async (P,G,X,THREE)=>{${o.pre}})`)(P, G, X, THREE);
    X.clock = -(o.warm ?? 1.2); X.acts = [[0, o.do ?? ''], ...(o.acts ?? [])].sort((a, b) => a[0] - b[0]); G.cam.yaw = X.yaw + (o.camYaw ?? 0); X.o = o;
    if (o.bot) await P.player(true); X.run(o.warm ?? 1.2);
    return { state: G.state, foes: X.foes.length, act: G.player.act?.type };
  }, j);
  const files = [], n = j.n ?? 8, notes = [];
  for (let i = 0; i < n; i++) {
    const st = await p.evaluate(async ([i, every]) => {
      const P = window.__pilot, { G, THREE } = P, X = window.X, o = X.o; if (i) X.run(every);
      const cam = G.camera, keep = [cam.position.clone(), cam.quaternion.clone(), cam.fov];
      if (o.cam) { const c = { angle: 2.6, dist: 4, up: 0.8, aim: 0.55, fov: 45, ...o.cam }, sub = c.of === undefined ? G.player : c.of === 'milo' ? G.halfling : X.foes[c.of], q = X.camAt ??= {}; const at = o.camStill ? (X.still?.o === o ? X.still.p : (X.still = { o, p: sub.group.position.clone() }).p) : sub.group.position, hh = sub.height, a = X.yaw + c.angle;
        cam.position.set(at.x + Math.sin(a) * c.dist, 0, at.z + Math.cos(a) * c.dist); cam.position.y = Math.max(at.y + hh * c.aim + c.up, G.level.heightAt(cam.position.x, cam.position.z) + 0.25); cam.lookAt(at.x, at.y + hh * c.aim, at.z); cam.fov = c.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
      const d = P.draw(1, Math.min(5, P.pilot.post.settle)); const e = P.pilot.finish.effects.stats;
      cam.position.copy(keep[0]); cam.quaternion.copy(keep[1]); cam.fov = keep[2]; cam.updateProjectionMatrix();
      return `${d.calls}c ${Math.round(d.triangles / 1e3)}k soft${e.soft} tiny${e.tiny} fx${e.draws} fill${e.fill?.toFixed(2) ?? '-'} ${e.ms.toFixed(1)}ms p${G.renderer.three.info.programs.length}`;
    }, [i, j.every ?? 0.1]);
    const f = `${out}/${j.name}-${String(i).padStart(2, '0')}.png`; await p.screenshot({ path: f, timeout: 90000 }); files.push(f); notes.push(st);
  }
  spawnSync('SCRATCH/pilot/venv/bin/python', ['-I', '-B', new URL('./sheet.py', import.meta.url).pathname, `${out}/${j.name}.jpg`, String(j.cols ?? (n > 6 ? 3 : 2)), JSON.stringify(j.crop ?? (j.cam ? null : [0.2, 0.3, 0.85, 1])), ...files], { stdio: 'inherit' });
  for (const f of files) if (!args.keep) fs.unlinkSync(f);
  log(j.name, JSON.stringify(r0), notes[0], '|', notes[Math.floor(n / 3)], '|', notes[Math.floor(n / 1.5)]);
  const er = [...new Set(s.errors)]; if (er.length) { console.log('errors:', er.slice(0, 4).join('\n').slice(0, 1800)); s.errors.length = 0; }
}
if (args.verbose) console.log([...new Set(s.warnings)].slice(0, 10).join('\n'));
await s.close();
