// Contact strips of real movement (the game plays, nothing is posed): node pilot/tools/motion.mjs --out dir --jobs '[…]' [--size 420x420] [--quality ultra] [--settle 5]
//   (--settle: with ultra, extra pictures of the same moment before each one is taken; the camera of a strip jumps between them)
//   job: { name, who: hero|milo|foe, at: poi, stick: [x, y], act: [[seconds, action, held seconds]], clip: name (played on `who`),
//          foes: n, cam: { angle (radians from the face), dist, up, aim }, warm: s, n: pictures, every: s, look }
import { openPilot, parseArgs, outPath } from './lib.mjs';

const args = parseArgs(), size = (args.size ?? '420x420').split('x').map(Number);
const s = await openPilot({ viewport: { width: size[0], height: size[1] }, dpr: Number(args.dpr ?? 1.5), query: { look: 'real', quality: args.quality ?? 'medium', ...(args.assets ? { assets: args.assets } : {}) } });
try {
  await s.page.addStyleTag({ content: '#ui, #pilot { opacity: 0 !important; }' });
  for (const job of JSON.parse(args.jobs)) {
    const n = job.n ?? 8;
    await s.page.evaluate(async (o) => {
      const P = window.__pilot, { G } = P;
      G.input.simulateMove(0, 0);
      const c = G.level.pos(o.at ?? 'start'); G.game.teleportParty(c.x, c.z, o.yaw);
      for (const e of G.enemies) e.pos.x > 0 && !o.foes && o.who !== 'foe' && (e.group.visible = false);
      if (o.foes) P.callFoes(o.foes, 'hunt');
      const subject = o.who === 'milo' ? G.halfling : o.who === 'foe' ? (G.enemies.find((e) => e.alive) ?? P.callFoes(1, 'idle')[0]) : G.player;
      const M = window.__motion = { o, subject, t: 0, k: 0, held: [], run(sec) {
        const steps = Math.max(1, Math.round(sec * 60));
        for (let i = 0; i < steps; i++) {
          for (const a of o.act ?? []) { const [t, name, hold] = a; if (!a.on && M.t >= t) { a.on = true; G.input.simulate(name, true); } if (a.on && !a.off && M.t >= t + (hold ?? 0.05)) { a.off = true; G.input.simulate(name, false); } }
          if (o.clip && !M.clip && M.t >= 0) { M.clip = true; subject.anim.play(o.clip, { fade: 0.08, loop: false, restart: true }); }
          G.game.frame(1 / 60, false); P.follow(); M.t += 1 / 60;
        }
      } };
      M.t = -(o.warm ?? 1); G.cam.yaw = o.yaw ?? 0;
      if (o.stick && !o.stickAt) G.input.simulateMove(...o.stick);
      M.run(o.warm ?? 1); M.yaw = subject.yaw;
    }, job);
    for (let i = 0; i < n; i++) {
      await s.page.evaluate(([i, every, settle]) => {
        const P = window.__pilot, { G } = P, M = window.__motion, c = { angle: 2.5, dist: 3.2, up: 0.5, aim: 0.5, ...M.o.cam };
        if (i) M.run(every);
        const h = M.subject.height ?? 1.7, p = M.subject.group.position, a = M.yaw + c.angle, cam = G.camera;
        cam.position.set(p.x + Math.sin(a) * c.dist, 0, p.z + Math.cos(a) * c.dist);
        cam.position.y = Math.max(p.y + h * c.aim + c.up, G.level.heightAt(cam.position.x, cam.position.z) + 0.2);
        cam.lookAt(p.x, p.y + h * c.aim, p.z); cam.fov = c.fov ?? 40; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        P.draw(1, settle ?? Math.min(5, P.pilot.post.settle));
      }, [i, job.every ?? 0.1, args.settle === undefined ? null : Number(args.settle)]);
      await s.page.screenshot({ path: outPath(`${args.out}/${job.name}-${String(i).padStart(2, '0')}.png`) });
    }
    console.log(job.name, await s.page.evaluate(() => `${window.__motion.subject.anim.current} t=${window.__motion.t.toFixed(2)}`));
    await s.page.evaluate(() => { const { G } = window.__pilot; G.input.simulateMove(0, 0); for (const e of G.enemies) e.group.visible = true; for (const a of window.__motion.o.act ?? []) G.input.simulate(a[1], false); });
  }
  if (s.errors.length) console.log('errors:', [...new Set(s.errors)].slice(0, 5).join('\n'));
} finally { await s.close(); }
