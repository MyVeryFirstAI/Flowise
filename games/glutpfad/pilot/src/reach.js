// Drops what nobody can see from the pictures: small things (carts, fences, barrels: cells of world objects) far away in the haze,
// shadows of parts of the village that fall far from the player, and the shadows of rags and small gear of the little foes, which
// lie within the shadow of their bodies. The great fire on the hill stays, it is a landmark. Ultra keeps the shadows of
// houses and cliffs however far they stand (a low sun throws them over a hundred metres) and drops only those of small things.
//   const reach = createReach();  reach.update(camera, world.group) → every picture; reach.off() gives everything back
import { G } from '../../src/core/ctx.js';
import { isUltra } from './tier.js';

const FAR = { high: 130, ultra: 160 }, SHADE = 34, SHADE_THINGS = 45, LANDMARK = 520, FOES = /^wicht/, SMALL = 0.22, LITTLE = /^m_(gear|own|hair)/;

export function createReach() {
  let parts = null, world = null, sees = null;
  const slim = new WeakSet();
  /** Countries with many people far off (group.userData.crowd = metres, chapter 4; almost twice as far on ultra): there these lose their shadows (the soft spot under them stays); from a third of it on the shadows of hair and gear, which lie within that of the body, and the blended ends of the hair. */
  function folk(camera, lim) {
    for (const folks of [G.npcs, G.enemies]) for (const a of folks) {
      const b = a.visual?.real; if (!b?.meshes) continue;
      const d = Math.hypot(a.pos.x - camera.position.x, a.pos.z - camera.position.z), was = b.distant ?? 0, far = d > lim + (was > 1 ? -1.5 : 1.5) ? 2 : d > lim * 0.32 + (was ? -0.6 : 0.6) ? 1 : 0;
      if (far || was) for (const m of b.meshes) m.castShadow = far < 2 && b.casting !== false && !!m.userData.solid && !(far && LITTLE.test(m.name));
      if (far || was) for (const m of b.meshes) for (const o of m.parent?.children ?? []) if (o.userData.soft) o.layers.mask = far ? 0 : m.layers.mask;       // made late, by the first picture: looked for each time
      b.distant = far;
    }
  }
  const collect = (root) => {
    parts = []; world = root; sees = root.userData.sees ?? null;          // chapter 5: rock hides whole tunnels
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.castShadow || !o.name.startsWith('real:')) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const { center, radius } = o.geometry.boundingSphere;
      if (radius < 60) parts.push({ o, center, r: radius, at: center.clone(), cell: o.name === 'real:things' });
    });
  };
  /** Once per body: three materials of a small foe need three shadows, one is enough. */
  function plain(body) {
    slim.add(body);
    const n = body.meshes.map((m) => (m.geometry.index ?? m.geometry.attributes.position).count), all = n.reduce((a, b) => a + b, 0);
    body.meshes.forEach((m, i) => { if (n[i] < all * SMALL) { m.userData.solid = false; m.castShadow = false; } });
  }
  return {
    update(camera, root) {
      if (!root) return;
      if (root !== world) collect(root);
      const ultra = isUltra(), far = ultra ? FAR.ultra : FAR.high, me = camera.position, who = G.player?.pos ?? me, crowd = ultra ? 0 : root.userData.crowd ?? 0;
      if (root.userData.crowd) folk(camera, (crowd || root.userData.crowd * 1.8) * Math.max(1, 38 / (camera.fov || 38)));      // a long lens brings them near
      for (const c of parts) {
        c.at.copy(c.center).applyMatrix4(c.o.matrixWorld);
        const edge = (p) => Math.hypot(c.at.x - p.x, c.at.z - p.z) - c.r;
        if (sees) c.o.visible = edge(me) < far && sees(c.at.x, c.at.z, c.r); else if (c.cell) c.o.visible = edge(me) < far || c.at.z > LANDMARK;
        c.o.castShadow = ultra && !c.cell || Math.min(edge(me), edge(who)) < (ultra ? SHADE_THINGS : crowd ? crowd + 6 : SHADE);
      }
      if (!ultra) for (const a of G.enemies) { const b = a.visual?.real; if (b?.meshes && !slim.has(b) && FOES.test(a.visual.id)) plain(b); }
    },
    off() { for (const c of parts ?? []) { c.o.castShadow = true; if (c.cell || sees) c.o.visible = true; } parts = null; world = null; },
  };
}
