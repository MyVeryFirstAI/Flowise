GEGNER – report (foes of chapter 1). Six bodies are installed in assets/; the effects and the foe looks are NOT wired in yet (Kern, see below). No commits.

FILES (under REPO/games/glutpfad/pilot/)
- assets/wicht.glb: 2,502,972 B. The file holds 16,564 tris; visible per figure: variation a 11,686 / b about 11,622 / c 13,088 / elite 14,286. 5–6 draws.
- assets/speerwicht.glb: 339,724 B, 12,058 tris, 4 draws. It has no pictures of its own; at runtime it borrows the textures of wicht.glb (material extra `maps`).
- assets/knacker.glb: 2,183,280 B, 17,954 tris, 30 joints, 5 draws, jaw + morphs, emissive map for the three stages.
- assets/ultra/wicht.glb 425,100 B and ultra/speerwicht.glb 425,140 B: 16,541 tris each. ultra/knacker.glb 711,980 B, 21,326 tris body + face, about 29.9k with gear/rags/eyes.
- src/foes.js: variations, posture, size, elite gear, boss stages. src/effectsFoes.js: effects; it creates foes.js itself.
- tools/build_wicht.py (writes wicht AND speerwicht), tools/build_knacker.py, tools/foe_gear.py (gear), credits/gegner.md.
- Shared files, optional additions only: tools/charlib.py (`write_glb` material key `like` = same pictures as an earlier material); src/realMaterials.js (extras `stages`, `varied`, `hidden`, `maps`; `borrow()`). One behaviour change there: every body marked `ash` loses the old coloured aura (uAura = 0).

LOOK
- Fahlwicht: seed chooses a/b/c (other rags, hood, load, cracks, posture), size 0.94–1.06. Elite "Anführer": crown of bone and lamp shards, bigger, brighter seams.
- Speerwicht: tall and thin, lamp cage on the head, bundle of spears on the back. The spear leaves the hand on the throw.
- Knochenknacker: golem of broken jugs with candle stumps in the crown, lamp-post club, lanterns and pots. Stages at health > 0.67 / > 0.34 / rest; loose shards fall off at each change.

WIRING FOR KERN – src/effects.js (tested by patching it in the test server; effects.js itself is untouched)
1. `import { createFoeEffects } from './effectsFoes.js';`
2. Before `const effects = {`: `const foes = createFoeEffects({ root, puff, bit, spark, mark, count, groundAt, dirt, light: (p, o) => own.light.call(fx, p, o), CHIP, FLAKE, CRACKS, SCORCH, DUSTED });` and expose `foes` in `effects`.
3. `setActive(true)`, after own/fx are swapped: `foes.setActive(true);`. Off branch, first line: `foes.setActive(false);`.
4. `update(camera)`, before `followBlades(dt, camera)`: `if (shown) foes.update(dt, camera);`
- Without this wiring: every Fahlwicht is variation a, the elite has no crown, the boss never cracks, and the old telegraphs and spears stay. One Fahlwicht was checked unwired in pilot.html: hidden variants stay hidden, no errors. Speerwicht and boss were not checked unwired.
- Load wicht.glb before speerwicht.glb, and never let wicht.glb sleep while Speerwichte are around. cast.js has both `to: 78`, which fits.
- Interface: `{ foes, slam(x,z,r,strong), warn, setActive(on), update(dt), clear() }`. setActive takes over G.fx.telegraph and G.projectiles.spawn and gives them back. The death of the boss and the rise out of ash start by themselves; the dissolve of effects.js works on the new bodies.

EFFECTS (own meshes: up to 10 warning patches, 1 instanced mesh of 72 slabs, 1 of 12 spears)
- Warning (circle, cone, line): scorched earth with an ember rim. The heat runs outward and reaches the edge when the blow lands; sparks rise from the rim. Line warnings are toned down.
- Slam: glowing cracks, a ring of raised slabs, flung earth, dust. Summon: wichte rise out of ash. Stage change and death: shards burst off.
- Spear: flies, sticks in the ground for 6 s, then turns to ash.

CHECKED (software rendering, port 8158)
- high, 844x390, pilot.html: boss close 109–116 calls / up to 516k tris; six foes in one picture 130–150 calls / 498–672k. Within budget.
- ultra, 844x390, pilot.html: six foes 208–243 calls. Triangles 1.38–1.64 M, so the worst view (about 6 m) is slightly OVER the 1.6 M limit. That was before the boss was cut from about 31.1k to 29.9k tris; not measured again.
- ultra boss close, larger picture: 184 calls / 1.28 M.
- kapitel1.html, script step 78 (boss intro), with the wiring patched in: the real body appears, mouth and brow morphs move while he speaks. high 87 calls / 343k, ultra 121 / 581k. Only errors: 404s for villager files (henna, grete, jost, veit) that did not exist yet.
- Silhouettes: at 6 and 12 m the three kinds are clearly distinct. At 20 m (phone picture) the boss stands out, but Fahlwicht and Speerwicht are small and hard to tell apart, so that part of the task is not met.
- Strips viewed at high: slam, roar/summon, death, spear flight, spear stuck.

HONEST WEAKNESSES
- The warning shader writes the second render target needed in ultra, but no warning, slam or spear was pictured in ultra. Look at that first.
- One ultra intro picture had the boss partly soft (depth of field). It was a single unsettled frame; check the focus distance in post.js.
- From the side in dusk light the boss is a busy patchwork of shards; the face reads best from the front.
- In tall grass the warning is mostly hidden; rim, sparks and rising embers have to carry it.
- The slam cracks still glow orange, more fantasy than strictly real (strength 0.36 in `slam()`).
- Measured on every third vertex, the boss's soles are 2–5 cm above the ground.
- A stuck spear lies at a low angle, so it looks almost as if lying down.
- The rows of the boss fight were played by script, never as a real fight; no phone test.

BUILD (python with bpy, always `-I -B`, folders from charlib.py)
- `build_wicht.py [out.glb]`, then `build_wicht.py ultra [out.glb]`.
- `build_knacker.py [out.glb]`, then `build_knacker.py ultra [out.glb]`: basic first, ultra needs its atlas from PILOT_WORK. First run about 8 min (distance field, cached afterwards), then about 90 s; ultra about 20 s.
- Scratch: SCRATCH/k1/gegner/ – js/patch.mjs (serves effects.js with the wiring), js/foeshot.mjs, js/kap.mjs, shots/. No process of mine is running.
- An empty folder tools/__pycache__ exists; I do not know who made it, so I left it.