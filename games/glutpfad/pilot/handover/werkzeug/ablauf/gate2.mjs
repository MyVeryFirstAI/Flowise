export default async (s, { args, shot }) => {
  const p = s.page; let i = 0;
  const cases = args.cases ? JSON.parse(args.cases) : [['suedtor',0,-1.5,3.14],['suedtor',0,-3,3.14],['suedtor',0,1.5,0],['suedtor',1,0,1.0],['suedtor',1,0,1.57],['suedtor',1,0,-1.57],['suedtor',1,-1.5,1.3],['suedtor',1,-2,-0.8],['suedtor',1,1.5,2.4],['suedtor',1,0,3.14],['nordtor',0,-1.2,3.14],['nordtor',0,-2,2.4]];
  for (const c of cases) {
    const r = await p.evaluate(async ([g, open, d, turn]) => {
      const P = window.__pilot, { G } = P; P.hush(); const yaw = (g === 'suedtor' ? 0.55 : 0), c = G.level.pos(g);
      const o = G.level.objects[g === 'suedtor' ? 'tor_sued' : 'tor_nord']; o.setState({ open: !!open }, { instant: true });
      P.go(`${c.x + Math.sin(yaw) * d},${c.z + Math.cos(yaw) * d}`, yaw + turn); G.cam.yaw = yaw + turn;
      for (let k = 0; k < 45; k++) { P.skip(); G.game.manual = true; G.game.frame(1 / 30, false); if (k % 4 === 0) P.follow(); }
      P.draw(3);
      const q = G.player.pos, cp = G.camera.position; return { hero: [q.x - c.x, q.y, q.z - c.z].map((v) => +v.toFixed(1)), camUp: +(cp.y - q.y).toFixed(2), dist: +G.cam.distance?.toFixed(2), yaw: +(G.cam.yaw - yaw).toFixed(2), vis: G.player.group.visible };
    }, c);
    console.log(String(i).padStart(2, '0'), JSON.stringify(c), JSON.stringify(r)); await shot(`g-${String(i++).padStart(2, '0')}`);
  }
};
