// Camera check: puts the hero with the back against walls, towers and corridor rims of a chapter, lets the camera
// settle and measures whether he is still in frame. Also frames bosses by lock-on at several distances.
//   node tools/dev-core-camera.mjs [--chapters ch01,ch05,ch10] [--shots]      (default: all ten chapters)
// Failed checks list their worst spots as (x, z) yaw so that tools/shot.mjs --at x,z --yaw … can show them.
// --shots saves the worst spot, a typical spot and every boss framing to dev/out/camera-*.png.
import { parseArgs, startServer, openBrowser, openGame, outPath } from './dev-core-lib.mjs';

const args = parseArgs();
const chapters = String(typeof args.chapters === 'string' ? args.chapters : 'ch01,ch02,ch03,ch04,ch05,ch06,ch07,ch08,ch09,ch10').split(',');
const server = await startServer();
const session = await openBrowser({ viewport: { width: 844, height: 390 } });
const { page, errors } = session;
let failed = 0;
const check = (ok, text) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; };

/** Installed in the page: measuring helpers on window.__cam. */
function install() {
  const { G } = window.__glut;
  const settle = (seconds) => { for (let i = 0; i < seconds * 30; i++) G.cam.update(1 / 30); };
  const project = (x, y, z) => { const v = G.camera.position.clone().set(x, y, z).project(G.camera); return { x: v.x, y: v.y, front: v.z < 1 }; };
  const inFrame = (p) => p.front && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.98;
  const bossBeats = (beats, out) => {
    for (const b of beats ?? []) {
      if (b.do === 'boss') { const p = G.level.pos(b.at); out.push({ id: b.id, x: p.x, z: p.z }); }
      bossBeats(b.then, out); bossBeats(b.else, out);
    }
    return out;
  };
  window.__cam = {
    settle, project,
    bossSpots: () => bossBeats(G.chapter.script, []),
    /** Spots right next to walls: the corridor rim along the path, then every big collider. */
    spots() {
      const L = G.level, out = [], pts = G.chapter.terrain.path;
      const add = (x, z, dx, dz) => {
        const pos = { x, y: 0, z };
        for (let i = 0; i < 60; i++) L.resolveMove(pos, 0.42, dx * 0.5, dz * 0.5);
        out.push({ x: pos.x, z: pos.z, yaw: Math.atan2(-dx, -dz) });
      };
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az);
        for (let k = 0.15; k < 1; k += 0.35) {
          const x = ax + (bx - ax) * k, z = az + (bz - az) * k, nx = -(bz - az) / len, nz = (bx - ax) / len;
          add(x, z, nx, nz); add(x, z, -nx, -nz);
        }
      }
      for (const c of L.collision.byId.values()) {
        if (c.h < 1.8 || !c.sight || (!c.seg && c.r < 0.7)) continue;
        const ux = c.seg ? -c.vz / c.len : 1, uz = c.seg ? c.vx / c.len : 0;
        for (const s of [1, -1]) {
          const pos = { x: c.x + ux * (c.r + 0.5) * s, y: 0, z: c.z + uz * (c.r + 0.5) * s };
          if (L.edgeDistance(pos.x, pos.z) < -1.5 && !L.collision.overlaps(pos.x, pos.z, 0.42)) out.push({ x: pos.x, z: pos.z, yaw: Math.atan2(ux * s, uz * s) });
        }
      }
      return out;
    },
    /** Stand at a spot with the view turned straight away from the wall. */
    stand(s) {
      const p = G.player;
      p.pos.set(s.x, G.level.heightAt(s.x, s.z), s.z); p.yaw = s.yaw;
      p.group.position.copy(p.pos); p.group.rotation.y = s.yaw;
      G.cam.lockOn(null);
      G.cam.yaw = s.yaw; G.cam.pitch = 0.27; G.cam.snap();
      settle(1.2);
      const head = project(p.pos.x, p.pos.y + p.height, p.pos.z), feet = project(p.pos.x, p.pos.y + 0.1, p.pos.z);
      const fx = p.pos.x + Math.sin(s.yaw) * 3.5, fz = p.pos.z + Math.cos(s.yaw) * 3.5;
      const ahead = project(fx, G.level.heightAt(fx, fz) + 1, fz);
      return { hidden: !p.group.visible, head: inFrame(head), feet: inFrame(feet), ahead: inFrame(ahead), dist: G.cam.distance, headY: head.y, feetY: feet.y,
        aheadAt: [ahead.x, ahead.y], drop: G.level.heightAt(fx, fz) - p.pos.y, open: G.level.isWalkable(fx, fz, 0.4) };
    },
  };
}

try {
  await openGame(page, server.base, { quality: 'low' });
  for (const id of chapters) {
    await page.evaluate((ch) => window.__glut.start('human', ch, { god: true }), id);
    await page.evaluate(() => window.__glut.settle());
    await page.evaluate(install);
    const res = await page.evaluate(() => {
      const spots = window.__cam.spots();
      return spots.map((s) => ({ ...s, ...window.__cam.stand(s) }));
    });
    const share = (key) => res.filter((r) => r[key]).length / res.length;
    const worst = (key, bad = false) => {                   // where it goes wrong
      const list = res.filter((r) => !!r[key] === bad).sort((a, b) => a.dist - b.dist).slice(0, 6);
      if (list.length) console.log(`       ${list.map((r) => `(${r.x.toFixed(1)}, ${r.z.toFixed(1)}) yaw ${r.yaw.toFixed(2)} boom ${r.dist.toFixed(1)}${key === 'ahead' ? ` at ${r.aheadAt.map((v) => v.toFixed(2))} drop ${r.drop.toFixed(1)}` : ''}`).join('\n       ')}`);
    };
    const pct = (v) => `${Math.round(v * 100)} %`;
    console.log(`${id} (${res.length} spots)`);
    check(share('hidden') <= 0.01, `hero hardly ever hidden (${pct(share('hidden'))})`);
    worst('hidden', true);
    check(share('head') > 0.98, `head in frame ${pct(share('head'))}`);
    check(share('feet') > 0.9, `feet in frame ${pct(share('feet'))}`);
    // a spot that faces another wall or a ledge has no room for a fight in front of it
    const room = res.filter((r) => r.open && Math.abs(r.drop) < 1.6), seen = room.filter((r) => r.ahead).length / Math.max(1, room.length);
    check(seen > 0.98, `fight 3.5 m ahead in frame ${pct(seen)} of ${room.length} spots with room for one`);
    for (const r of res) r.blind = r.open && Math.abs(r.drop) < 1.6 && !r.ahead;
    if (seen <= 0.98) worst('blind', true);
    console.log(`       shortest boom ${Math.min(...res.map((r) => r.dist)).toFixed(2)} m`);
    if (args.shots) {
      const sorted = res.slice().sort((a, b) => (a.dist - b.dist));
      for (const [name, s] of [['worst', sorted[0]], ['typical', sorted[sorted.length >> 2]]]) {
        await page.evaluate((spot) => { window.__cam.stand(spot); window.__glut.render(); }, s);
        await page.screenshot({ path: outPath(`dev/out/camera-${id}-${name}.png`) });
      }
    }
    const lane = await page.evaluate(() => {               // a 3 m wide lane between 8 m walls, view across and along
      const { G } = window.__glut, at = window.__cam.bossSpots()[0] ?? G.level.pathPoints[G.level.pathPoints.length >> 1];
      const wall = (x) => G.level.addCollider({ x1: x, z1: at.z - 9, x2: x, z2: at.z + 9, thick: 0.6, h: 8 });
      const ids = [wall(at.x - 1.8), wall(at.x + 1.8)];
      const out = [];
      for (const side of [-1, 1]) for (const turn of [0, 0.6, 1.57]) out.push(window.__cam.stand({ x: at.x + side * 1.05, z: at.z, yaw: -side * (Math.PI / 2 - turn) }));
      for (const id of ids) G.level.removeCollider(id);
      return out;
    });
    check(lane.every((r) => !r.hidden && r.head), `narrow lane: hero visible from every side (boom ${Math.min(...lane.map((r) => r.dist)).toFixed(2)} m)`);
    const bosses = await page.evaluate(() => window.__cam.bossSpots());
    for (const { id: bossType, x: bx, z: bz } of bosses) for (const gap of [1.5, 4, 9]) for (const yaw of [0, 1.57, 3.14, 4.71]) {
      const r = await page.evaluate(([bossId, d, x, z, yaw]) => {
        const { G } = window.__glut, at = { x, z };
        for (const e of G.enemies.slice()) G.game.removeActor(e);
        const boss = G.game.spawnBoss(bossId, at.x, at.z);
        const p = G.player, sep = d + boss.radius + p.radius;
        const hx = at.x - Math.sin(yaw) * sep, hz = at.z - Math.cos(yaw) * sep;
        if (!G.level.isWalkable(hx, hz, 0.4)) return null;
        p.pos.set(hx, G.level.heightAt(hx, hz), hz); p.yaw = yaw;
        p.group.position.copy(p.pos); p.group.rotation.y = yaw;
        G.cam.yaw = yaw; G.cam.pitch = 0.27; G.cam.snap(); G.cam.lockOn(boss);
        window.__cam.settle(3);
        const head = window.__cam.project(boss.pos.x, boss.pos.y + boss.height, boss.pos.z);
        const feet = window.__cam.project(p.pos.x, p.pos.y + 0.1, p.pos.z);
        return { head, feet, height: boss.height, name: bossId, dist: G.cam.distance };
      }, [bossType, gap, bx, bz, yaw]);
      if (!r) continue;
      check(r.head.y < 0.72 && r.feet.y > -1.1, `${r.name} (${r.height} m) at ${gap} m, yaw ${yaw}: head ${r.head.y.toFixed(2)}, hero's feet ${r.feet.y.toFixed(2)}`);
      if (args.shots) {
        await page.evaluate(() => window.__glut.render());
        await page.screenshot({ path: outPath(`dev/out/camera-${id}-boss-${gap}-${yaw}.png`) });
      }
    }
  }
  check(errors.length === 0, `no console errors${errors.length ? `: ${[...new Set(errors)].join(' | ')}` : ''}`);
} catch (err) {
  console.error('camera check aborted:', err.message);
  failed++;
} finally {
  await session.close();
  server.stop();
}
console.log(failed ? `\n${failed} camera check(s) failed` : '\ncamera checks passed');
process.exit(failed ? 1 : 0);
