// Can the hero really walk every way the path finder promises? Walks random routes between reachable places of each
// chapter with the collision code alone (no enemies, no script) and reports where he gets caught.
//   node tools/dev-walk.mjs [--chapters ch01,ch09] [--routes 160] [--around x,z,r]
// --around takes start points near one spot only. All gates count as open. A hand-steered hero gets out of a corner a
// route gets caught in, so single spots are listed but tolerated: exit code 1 when more than 4 % of a chapter's routes fail.
import { parseArgs, startServer, openBrowser, openGame } from './dev-core-lib.mjs';

const args = parseArgs();
const chapters = String(args.chapters ?? 'ch01,ch02,ch03,ch04,ch05,ch06,ch07,ch08,ch09,ch10').split(',');
const around = args.around ? String(args.around).split(',').map(Number) : null;
const server = await startServer();
const { page, errors, close } = await openBrowser();
let failed = 0;
try {
  await openGame(page, server.base, { quality: 'low' });
  for (const chapter of chapters) {
    const res = await page.evaluate(async ([id, routes, near]) => {
      await window.__glut.start('human', id, { god: true, seed: 5 });
      const { G } = window.__glut, L = G.level;
      G.script.stop();
      for (const o of Object.values(L.objects)) {
        if (o.type === 'gate' || o.type === 'door') o.setState({ open: true });
        if (o.type === 'bridge') o.setState({ down: true });
        if (o.type === 'barricade') o.setState({ broken: true });
      }
      await window.__glut.step(1 / 30, 120);
      const spots = [...Object.values(L.pois), ...Object.values(L.objects), ...L.pathPoints, ...L.branches.flat()].map((p) => L.nearestWalkable(p.x, p.z, 4)).filter(Boolean);
      const home = spots[0], reach = spots.filter((p) => L.findPath(home, p));
      const pick = () => reach[Math.floor(Math.random() * reach.length)];
      const caught = [], pos = G.player.pos.clone(), r = G.player.radius;
      let walked = 0;
      for (let n = 0; n < routes; n++) {
        const base = near ? { x: near[0], z: near[1] } : pick(), from = L.randomPointNear(base.x, base.z, near ? near[2] : 9);
        const to = pick(), path = L.findPath(from, to);
        if (!path) continue;
        pos.set(from.x, L.heightAt(from.x, from.z), from.z);
        let i = 1, slow = 0, mx = pos.x, mz = pos.z, t = 0;
        for (; t < 400; t += 1 / 30) {
          while (i < path.length - 1 && Math.hypot(path[i].x - pos.x, path[i].z - pos.z) < 1.3) i++;
          const w = path[Math.min(i, path.length - 1)], dx = w.x - pos.x, dz = w.z - pos.z, d = Math.hypot(dx, dz);
          if (i >= path.length - 1 && d < 1.3) break;
          const step = Math.min(d, 5.6 / 30);
          L.resolveMove(pos, r, dx / d * step, dz / d * step);
          walked += step;
          if (Math.hypot(pos.x - mx, pos.z - mz) > 0.6) { mx = pos.x; mz = pos.z; slow = 0; } else if ((slow += 1 / 30) > 2) {
            caught.push([+pos.x.toFixed(1), +pos.z.toFixed(1), `to (${w.x.toFixed(1)}, ${w.z.toFixed(1)})`]);
            break;
          }
        }
      }
      return { spots: spots.length, reachable: reach.length, walked: Math.round(walked), caught,
        lost: spots.filter((p) => !reach.includes(p)).slice(0, 8).map((p) => [+p.x.toFixed(1), +p.z.toFixed(1)]) };
    }, [chapter, Number(args.routes ?? 160), around]);
    if (res.caught.length > Number(args.routes ?? 160) * 0.04) failed++;
    console.log(`${chapter}  ${res.reachable}/${res.spots} places reachable, ${res.walked} m walked, caught ${res.caught.length}×`);
    for (const c of res.caught.slice(0, 8)) console.log(`    at (${c[0]}, ${c[1]}) on the way ${c[2]}`);
    if (res.lost.length) console.log(`    not reachable: ${res.lost.map((p) => `(${p})`).join(' ')}`);
  }
  if (errors.length) { failed++; console.log([...new Set(errors)].join('\n')); }
} finally {
  await close();
  server.stop();
}
process.exit(failed ? 1 : 0);
