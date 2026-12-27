// node tour.mjs jobs.json|'[...]' [--quality ultra] [--size 844x390] [--beat 8] [--pre js]
// job: {out, go:[x,z], yaw}  player walks there, game camera   | {out, from:[x,y,z], at:[x,y,z], abs:1} free camera (y above ground unless abs)
//      | {out, shot:[beat,i,t]}    optional: eval, mood, quality, lit (object ids)
import fs from 'node:fs';
import { openPilot, parseArgs } from 'REPO/games/glutpfad/pilot/tools/lib.mjs';
const S = 'SCRATCH/k1/landschaft2', raw = process.argv[2], args = parseArgs(process.argv.slice(3));
const jobs = JSON.parse(raw.trim().startsWith('[') ? raw : fs.readFileSync(raw, 'utf8')).filter((j) => !args.only || args.only.split(',').includes(j.out));
const [w, h] = (args.size ?? '844x390').split('x').map(Number), t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(0);
const life = setTimeout(() => { console.log('TIME LIMIT'); process.exit(2); }, Number(args.limit ?? 600) * 1000);
let bad = 0;
const s = await openPilot({ file: args.pilot ? 'pilot.html' : 'kapitel1.html', viewport: { width: w, height: h }, mobile: true, dpr: Number(args.dpr ?? 1), timeout: 300000, query: { quality: args.quality ?? 'ultra', ...(args.pilot ? {} : { hero: args.hero ?? 'human', beat: args.beat ?? 8 }) } });
try {
  const p = s.page; console.log('ready', sec());
  await p.addStyleTag({ content: '#ui, #pilot { opacity: 0 !important; }' });
  if (args.pre) await p.evaluate(`(async () => { const P = window.__pilot, G = P.G, W = P.pilot.world; ${args.pre} })()`);
  for (const j of jobs) {
    const st = await p.evaluate(async (o) => {
      const P = window.__pilot, { G } = P, W = P.pilot.world, H = (x, z) => G.level.heightAt(x, z), cam = G.camera;
      if (o.quality && P.pilot.quality.tier !== o.quality) await P.setQuality(o.quality);
      if (o.shot) { P.hush(false); await P.freeze(...o.shot); }
      else {
        P.thaw(); P.hush(); G.game.manual = true;
        for (const e of G.enemies) e.group.visible = false;
        if (o.go) { P.hush(false); for (let q = 0; q < 2; q++) { P.go(`${o.go[0]},${o.go[1]}`); for (let k = 0; k < 90 && (k < 6 || G.state !== 'playing' || G.cam.mode !== 'follow'); k++) { P.skip(); G.game.frame(1 / 30, false); } } P.hush(); if (G.state !== 'playing') G.game.setState('playing'); G.cam.endCinematic(); P.go(`${o.go[0]},${o.go[1]}`); const y = o.yaw ?? G.player.yaw; if (G.player) { G.player.yaw = y; } for (let i = 0; i < 24; i++) { if (i % 8 === 0) { P.skip(); G.cam.endCinematic(); G.ui.cinematic?.(false); } G.cam.yaw = y; if (G.player) G.player.yaw = o.pyaw ?? y; if (o.pitch !== undefined) G.cam.pitch = o.pitch; G.game.frame(1 / 30, false); if (i % 3 === 0) P.follow(); } G.cam.yaw = y; }
        if (o.go && Math.hypot(cam.position.x - G.player.pos.x, cam.position.z - G.player.pos.z) > 9) { const y = o.yaw ?? 0, q = G.player.pos; cam.fov = 55; cam.updateProjectionMatrix(); cam.position.set(q.x - Math.sin(y) * 4.6, Math.max(q.y + 2.5, H(q.x - Math.sin(y) * 4.6, q.z - Math.cos(y) * 4.6) + 0.6), q.z - Math.cos(y) * 4.6); cam.lookAt(q.x + Math.sin(y) * 4, q.y + 1.2, q.z + Math.cos(y) * 4); cam.updateMatrixWorld(); }
        if (o.from) { const [a, b] = [o.from, o.at]; cam.fov = o.fov ?? 50; cam.updateProjectionMatrix(); if (o.party) { G.game.teleportParty(...o.party); await P.step(1 / 30, 6); } cam.position.set(a[0], o.abs ? a[1] : H(a[0], a[2]) + a[1], a[2]); cam.up.set(0, 1, 0); cam.lookAt(b[0], o.abs ? b[1] : H(b[0], b[2]) + b[1], b[2]); cam.updateMatrixWorld(); if (!o.party) for (const a of G.actors) a.group.visible = false; }
      }
      W.patience = 1e9; W.setMood(o.mood ?? W.envAt(o.shot ? undefined : o.go ? { z: o.go[1] } : cam.position), 0);
      const st = P.draw(1), r = { cam: G.cam.mode, st: G.state, at: G.player.pos.z | 0, calls: st.calls, tri: Math.round(st.triangles / 1000) };
      if (o.from && !o.party) for (const a of G.actors) a.group.visible = true;
      r.png = G.renderer.three.domElement.toDataURL('image/png'); return r;
    }, { ...(args.mood ? { mood: args.mood } : {}), ...j });
    if (j.eval) st.said = await p.evaluate(`(async () => { const P = window.__pilot, G = P.G, W = P.pilot.world; ${j.eval} })()`);
    fs.writeFileSync(`${S}/out/${j.out}.png`, Buffer.from(st.png.split(',')[1], 'base64')); delete st.png;
    console.log(sec(), j.out, JSON.stringify(st));
  }
} catch (e) { bad = 1; console.log('FAILED', e.message.slice(0, 1500)); }
if (s.errors.length) console.log('ERRORS', [...new Set(s.errors)].slice(0, 5).join('\n').slice(0, 4000));
const ww = [...new Set(s.warnings)]; if (ww.length) console.log('WARN', ww.slice(0, 5).join('\n').slice(0, 1500));
clearTimeout(life); await s.close(); process.exit(bad);
