export default async (s, { shot }) => {
  for (const [b, i, t] of [[37, 1, 1], [37, 3, 1], [40, 2, 1], [109, 0, 1.2], [111, 0, 1], [111, 1, 1], [113, 0, 1], [113, 1, 1]]) {
    const r = await s.page.evaluate(async ([b, i, t]) => { const P = window.__pilot, ok = await P.freeze(b, i, t); if (!ok) return 'never'; await P.everybody(); P.draw(2); const out = []; P.G.scene.traverse((o) => { if (/pilot:(hat|scissors)|^hat/.test(o.name)) { let q = o, n = ''; for (let k = 0; k < 5 && q; k++, q = q.parent) n += `${q.name || q.type}<`; out.push(n + o.geometry.attributes.position.count); } }); const door = P.G.script.npcs?.get?.('tuer'); return [out, door ? door.group.visible : 'no door', P.pilot.director.state.target?.npcId ?? '']; }, [b, i, t]);
    console.log(b, i, JSON.stringify(r)); await shot(`h${b}-${i}`);
  }
};
