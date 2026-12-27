// walks the way: is anything real between the camera and the hero? camera inside a thing?
export default async (s, { args, shot }) => {
  const p = s.page;
  const r = await p.evaluate(async ([step, houses]) => {
    const P = window.__pilot, { G, THREE } = P, out = []; P.hush();
    for (const id of ['tor_sued', 'tor_nord']) G.level.objects[id].setState({ open: true }, { instant: true });
    const sleep = (t) => new Promise((r) => setTimeout(r, t));
    const meshes = []; P.pilot.world.group.traverse((o) => { if (o.isMesh && /real:(buildings|gate|things|wing|sails)/.test(o.name) && !/shade/.test(o.name)) meshes.push(o); });
    const ray = new THREE.Raycaster(); ray.camera = G.camera;
    const spots = [];
    const def = P.pilot.level.chapter;
    if (houses) { for (const q of def.props.filter((x) => /house|barn|mill|tower|hut|stall|lampen|wall|statue|haystack|cart/.test(x.type) && x.at)) { const c = Array.isArray(q.at) ? q.at : def.pois[q.at]; if (!c) continue; for (let a = 0; a < 6.2; a += 0.785) for (const rad of [3.5, 5.5, 7.5]) spots.push([c[0] + Math.sin(a) * rad, c[1] + Math.cos(a) * rad, q.type]); } }
    else { const way = def.terrain.path; for (let i = 0; i < way.length - 1; i++) { const [a, b] = [way[i], way[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = 0; d < L; d += step) spots.push([a[0] + (b[0] - a[0]) * d / L, a[1] + (b[1] - a[1]) * d / L, 'way']); } }
    let n = 0;
    for (const [x, z, kind] of spots) {
      if (G.level.isBlocked?.(x, z, 0.5)) continue;
      for (const turn of [0, 1.57, 3.14, -1.57]) {
        const q = G.player; q.pos.set(x, G.level.heightAt(x, z), z); q.yaw = turn; G.level.resolveMove?.(q.pos, 0.4, 0, 0);
        G.cam.yaw = turn; G.cam.pitch = 0.27; G.cam.snap(); for (let k = 0; k < 20; k++) { G.cam.yaw = turn; G.cam.update(1 / 30); }
        const cam = G.camera; cam.updateMatrixWorld(); const chest = new THREE.Vector3(q.pos.x, q.pos.y + 1.3, q.pos.z), d = chest.clone().sub(cam.position), L = d.length(); d.normalize();
        let hit = null;
        for (const [o, dir] of [[cam.position, d], [chest, d.clone().negate()]]) { ray.set(o, dir); ray.far = L - 0.3; for (const m of meshes) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); const h = []; const ds = m.material.side; m.material.side = 2; try { m.raycast(ray, h); } catch { } m.material.side = ds; const g = h.find((e) => e.distance > 0.02); if (g && !hit) hit = [m.name, +g.distance.toFixed(2)]; } }
        n++; if (hit) out.push([kind, +x.toFixed(1), +z.toFixed(1), turn, +(cam.position.y - q.pos.y).toFixed(1), +L.toFixed(1), ...hit]);
      }
      await sleep(0);
    }
    return { n, meshes: meshes.map((m) => m.name).length, out };
  }, [Number(args.step ?? 5), !!args.houses]);
  console.log(r.n, r.meshes, r.out.length); for (const o of r.out) console.log(JSON.stringify(o));
};
