export default async (s, { args, shot }) => {
  const p = s.page;
  for (const g of (args.gate ?? 'suedtor,nordtor').split(',')) {
    for (const back of (args.back ?? '0').split(',').map(Number)) for (const [i, d] of (args.d ?? '-4,-1,0,1.5,3,4.5,6,8').split(',').map(Number).entries()) {
      const r = await p.evaluate(async ([g, d, back]) => {
        const P = window.__pilot, { G } = P; P.hush(); const yaw = (g === 'suedtor' ? 0.55 : 0) + (back ? Math.PI : 0), c = G.level.pos(g);
        const o = G.level.objects[g === 'suedtor' ? 'tor_sued' : 'tor_nord']; if (o && !o.state.open) o.setState({ open: true }, { instant: true });
        const at = (k) => [c.x + Math.sin(yaw) * k, c.z + Math.cos(yaw) * k];
        const [x, z] = at(d - 1.6); P.go(`${x},${z}`, yaw); G.cam.yaw = yaw;
        G.input.simulateMove(0, 1); for (let k = 0; k < 24; k++) { P.skip(); G.game.manual = true; G.game.frame(1 / 30, false); G.cam.yaw = yaw; if (k % 4 === 0) P.follow(); }
        G.input.simulateMove(0, 0); P.draw(3);
        const q = G.player.pos, cp = G.camera.position; return { d, hero: [q.x, q.y, q.z].map((v) => +v.toFixed(1)), along: +((q.x - c.x) * Math.sin(yaw) + (q.z - c.z) * Math.cos(yaw)).toFixed(1), cam: +((cp.x - c.x) * Math.sin(yaw) + (cp.z - c.z) * Math.cos(yaw)).toFixed(1), camUp: +(cp.y - q.y).toFixed(2), dist: +G.cam.distance?.toFixed(2) };
      }, [g, d, back]);
      console.log(g, back, JSON.stringify(r)); await shot(`${g}${back ? 'b' : ''}-${i}`);
    }
  }
};
