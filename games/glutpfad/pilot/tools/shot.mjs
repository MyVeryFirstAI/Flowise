// Picture of the comparison page.
//   node pilot/tools/shot.mjs --out x.png [--look real|old|split] [--quality low|medium|high|ultra] [--mobile] [--size 844x390] [--upright]
//     --poi hof | --at x,z   party position      --yaw r --pitch r   camera (0 looks to +Z)
//     --closeup kael|milo|wicht  --angle r (0 = straight at the face)  --whole 0..1 (face … whole figure)  --up r
//     --clip name[@0..1]  freeze that clip of the close-up figure (or of Kael) at a moment     --foes n   call foes first
//     --wait s  simulated seconds before the picture     --nohud     --assets dir  characters from another folder
//     --walk x,y  hold the stick for the time of --wait    --frames n --every s   a contact strip: x-0.png, x-1.png …
//     --dpr n  device pixels per CSS pixel     --eval js  run with P = window.__pilot right before the picture (for tuning)
//     --keep  no simulation before the picture: the same moment again (with another --eval)
//     --settle n  extra pictures until it counts as finished (default: what the tier needs)
//   Several pictures from one page load: --batch '[{"out":"a.png","poi":"hof"},{"out":"b.png","closeup":"milo"}]'
import fs from 'node:fs';
import { openPilot, parseArgs, outPath, MOBILE, DESKTOP } from './lib.mjs';

const args = parseArgs();
const jobs = args.batch ? JSON.parse(args.batch) : [args];
const size = args.size ? args.size.split('x').map(Number) : null;
let viewport = size ? { width: size[0], height: size[1] } : args.mobile ? MOBILE : DESKTOP;
if (args.upright) viewport = { width: Math.min(viewport.width, viewport.height), height: Math.max(viewport.width, viewport.height) };
const s = await openPilot({ viewport, mobile: !!args.mobile || !!args.upright, dpr: Number(args.dpr ?? 1), query: { look: jobs.every((j) => (j.look ?? args.look) === 'old') ? 'old' : 'real', quality: args.quality ?? 'medium', ...(args.assets ? { assets: args.assets } : {}) } });
let bad = 0;
try {
  for (const job of jobs) {
    const o = { ...args, ...job }, out = outPath(o.out ?? 'pilot/out.png');
    await s.page.evaluate(async (o) => {
      const { G, pilot } = window.__pilot, P = window.__pilot;
      const num = (v, d) => (v === undefined ? d : Number(v));
      if (pilot.closeup.active) pilot.closeup.stop();
      if (pilot.split || (o.look && o.look !== 'split' && o.look !== pilot.look)) await P.setLook(o.look ?? 'real');
      if (o.poi || o.at) { const c = o.poi ? G.level.pos(o.poi) : { x: +o.at.split(',')[0], z: +o.at.split(',')[1] }; G.game.teleportParty(c.x, c.z, o.face === undefined ? undefined : +o.face); }
      if (o.yaw !== undefined) { G.cam.yaw = +o.yaw; G.cam.pitch = num(o.pitch, 0.2); }
      if (o.foes) P.callFoes(+o.foes, 'hunt');
      const look = () => { if (o.yaw !== undefined) { G.cam.yaw = +o.yaw; G.cam.pitch = num(o.pitch, 0.2); } };
      const who = { kael: 0, milo: 1, wicht: 2 }[o.closeup];
      if (who !== undefined) { pilot.closeup.start(who); pilot.closeup.pose(num(o.angle, 0.35), num(o.whole, 0), num(o.up, 0)); }
      if (o.walk) { const [x, y] = o.walk.split(',').map(Number); G.input.simulateMove(x, y); }
      const n = o.keep ? 0 : Math.max(2, Math.round(num(o.wait, 1.5) * 30));
      for (let i = 0; i < n; i++) { if (i % 10 === 0) P.pilot.bodyTick = i; G.game.manual = true; if (!o.walk) look(); G.game.frame(1 / 30, false); if (i % 3 === 0) P.follow(); if (i % 10 === 9) await new Promise((r) => setTimeout(r)); }
      if (!o.frames) G.input.simulateMove(0, 0);
      if (o.clip) {
        const [name, at] = o.clip.split('@'), actor = who !== undefined ? pilot.closeup.subject : G.player, anim = actor.anim;
        anim.play(name, { fade: 0, loop: false, restart: true });
        const until = (at === undefined ? 0.5 : +at) * anim.duration(name);
        for (let t = 0; t < until; t += 1 / 60) { anim.update(1 / 60); P.follow(); }
      }
      if (o.look === 'split') await P.setLook('split');
      document.body.classList.toggle('nohud', !!o.nohud);
      if (o.nohud && !document.getElementById('nohud')) { const st = document.createElement('style'); st.id = 'nohud'; st.textContent = '.nohud #ui, .nohud #pilot { opacity: 0 !important; }'; document.head.append(st); }
    }, o);
    const count = Number(o.frames ?? 1);
    for (let i = 0; i < count; i++) {
      if (i) await s.page.evaluate((t) => { const P = window.__pilot; for (let k = 0; k < Math.max(1, Math.round(t * 30)); k++) { P.G.game.frame(1 / 30, false); P.follow(); } }, Number(o.every ?? 0.1));
      const said = !i && o.eval && await s.page.evaluate(`(async () => { const P = window.__pilot; ${o.eval} })()`);
      if (said) console.log('  ', JSON.stringify(said));
      const st = await s.page.evaluate(([settle, grab]) => { const P = window.__pilot, st = P.draw(1, settle ?? undefined); if (grab) st.png = P.G.renderer.three.domElement.toDataURL('image/png'); return st; }, [i && o.settle === undefined ? 0 : o.settle === undefined ? null : Number(o.settle), !!o.nohud]);
      const file = count > 1 ? out.replace(/(\.\w+)$/, `-${i}$1`) : out;
      if (st.png) fs.writeFileSync(file, Buffer.from(st.png.split(',')[1], 'base64')); else await s.page.screenshot({ path: file, timeout: 90000 });      // without the page around it the canvas itself is quicker
      if (!i) console.log(`${file}\n  ${await s.page.evaluate(() => window.__pilot.pilot.look)} · ${st.calls} draw calls · ${Math.round(st.triangles / 1000)}k triangles · ${st.width}x${st.height}`);
    }
    await s.page.evaluate(() => window.__pilot.G.input.simulateMove(0, 0));
  }
  if (s.errors.length) { bad = 1; console.log(`  errors:\n    ${[...new Set(s.errors)].slice(0, 6).join('\n    ').slice(0, 5000)}`); }
  if (s.warnings.length) console.log(`  warnings:\n    ${[...new Set(s.warnings)].slice(0, 8).join('\n    ').slice(0, 2500)}`);
} catch (err) { bad = 1; console.error('shot failed:', err.message, s.errors.slice(0, 3).join('\n').slice(0, 3000)); } finally { await s.close(); }
process.exit(bad);
