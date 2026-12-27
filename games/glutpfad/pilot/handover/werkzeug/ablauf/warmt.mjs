export const options = { viewport: { width: 211, height: 98 } };
export default async (s) => {
  console.log(await s.page.evaluate(async () => {
    const P = window.__pilot, { G } = P, three = G.renderer.three, out = [], t0 = performance.now(), T = () => Math.round(performance.now() - t0); let frame = 0, inside = false;
    const init = three.initTexture; three.initTexture = function (t) { out.push([T(), frame, 'init', t.name, t.image?.width]); return init.call(this, t); };
    const G2 = WebGL2RenderingContext.prototype; for (const n of ['texSubImage2D']) { const old = G2[n]; G2[n] = function (...a) { const im = a[a.length - 1]; if (im instanceof ImageBitmap) out.push([T(), frame, inside ? 'DRAW' : 'timer', im.width]); return old.apply(this, a); }; }
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const old = G2[n]; G2[n] = function (...a) { if (!inside) old.apply(this, a); }; }
    const w = P.pilot.post.warm; P.pilot.post.warm = async function (o, u) { out.push([T(), frame, 'warm', o.name]); await w.call(this, o, u); out.push([T(), frame, 'warm done', o.name]); };
    const vis = {};
    P.pilot.cast.plan(0);
    for (let i = 0; i < 500 && T() < 40000; i++) { frame = i; inside = true; G.game.frame(1 / 30, false); G.renderer.render(1 / 30); inside = false; for (const [id, f] of P.pilot.cast.spares) if (vis[id] !== f.group.visible) { vis[id] = f.group.visible; out.push([T(), i, id, 'visible', vis[id]]); } if (i % 2) await new Promise((r) => setTimeout(r)); }
    return out.map((x) => x.join(' ')).join('\n');
  }));
};
