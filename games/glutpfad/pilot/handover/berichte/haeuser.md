HAEUSER: the buildings of chapter 1 are built and run in the repo. Two faults outside my files still spoil the picture (see OPEN 1 and 2).

FILES (REPO/games/glutpfad/pilot/)
- src/worldVillage.js, 577 lines. Exports VILLAGE_FILES, VILLAGE_LAYERS, loadVillage(), createVillage(ctx).
- assets/world/village.glb: 6,902,916 bytes, 212,594 triangles, 229,430 vertices, all three degrees of detail.
- assets/world/s10 (tower masonry), s11 (split shakes), s12 (atlas: linen, log ends, rope, wicker, banner, carvings, iron, paper, char, hide). Each has _d.webp 1024 and _n.jpg 512; 659 kB together.
- tools/world_village.py: build script, 2,675 lines. Arguments: `textures`, `all`, or name prefixes. Environment: CC0_DIR, WORLD_WORK (cache), VILLAGE_OUT.
- credits/haeuser.md: CC0 only (Poly Haven old_stone_wall, rough_wood, rough_linen).
- No files of mine in assets/ultra/: ultra uses the same models with longer reach.

BUILT (on the places given by the chapter data)
- 7 different houses (variants 0-2: lit, dark, one barred), hut, barn with plank wings, mill with turning sails.
- Lampenhaus: furnished room, lantern room, open door, bench, tools, resin buckets, wood.
- Beacon: iron bowl, laid wood, tarpaulin, ladder, runes.
- Bridge, wall, palisade, 3 stalls, 3 pillars, statue, 3 grave types on the old grave places.
- 4 banners as simulated cloth, plus garlands with paper lanterns.

WIRING
- landschaft's world.js in the repo already loads the module, calls createVillage(ctx) before the ground is painted, and uses flames and chimneys.
- Returned: { group, flames, chimneys, bowl, sheet, stats, update(dt, camera), setTier(name), setAsh(0..1), dispose() }. dispose() of the world ran without error.
- States are read every frame:
  - hauslicht unlit: tower lamps, room and light at the door go out.
  - balken broken: the barn wings open.
  - dorffeuer lit: tarpaulin gone, runes glow, cold candles turn warm slowly, paper lanterns light up.
- The fire itself belongs to dinge (worldObjects.js at o.y + 6.9). It showed in the bowl in my test.

COSTS
- My meshes: buildings, hung cloth and banners are 1 draw each, plus their shadow draws; also sails, 2 barn wings, tarpaulin and door light when in view.
- Village in ultra: about 17-77k triangles in view and 4-39k in shadows, measured on earlier models that were slightly heavier.
- Geometry on the graphics card: about 14 MB.
- Whole picture, 844x390:

| Tier | Draws | Triangles | Note |
|---|---|---|---|
| ultra | 77-199 | 354k-1.14M | highest on the bridge, with figures |
| high | 64-102 | 199-333k | 3 views only |
| medium | 58 | 114k | 1 view |
| low | 39-43 | 62-65k | 2 views |

- CPU: 0.17 ms per frame for the whole world update, standing still in the village square in high. After camera jumps, single updates of the whole world took up to 186 ms. My share was usually 0-0.1 ms, with outliers of 6-14 ms. I did not find the cause.
- The triangle counts come partly from before dinge's things were in the repo, so measure the final totals again.

OPEN, not my files
1. src/worldRock.js, planBoulders lays a boulder over every box collider with h 1.6-6. In ch01 that covers the 3 stalls, 4 palisades and 2 lorestones; only 3 of 12 hits are real rocks. Skipping thick 0.7, 0.75 and 1.8 fixed it in my test copy.
2. Water covers the bridge deck. ch01.js sets that pool to -0.50, while the ground there is at -0.80. The brook adds another 6 cm film over the ground. Suggested, not tested: waterAt returns -99 inside the bridge rectangle (centre 126,164, half 2.2 x 7.0 m), and that pool goes to about -0.85. With the water hidden, the bridge looks right.
   I sent both points to the main session for landschaft; I do not know whether anyone has acted on them.
3. Opening shot [188,11,46]→[150,4,104]: the mill cannot be seen, only haze. Either thin the haze there or bring the camera closer. The later part of that camera move was not rendered.

CHANGED ON PURPOSE
- The bridge deck lies 7 cm over the ground (old: 10 cm), because shoes sank in too far.
- The stalls have two thin poles that carry the garlands over the players' heads. They have no colliders.

CHECKED
- Pictures of every building from about eye height, except house 4, which was only seen from farther away.
- Cutscene cameras rendered: opening start, village flight, some of the Lampenhaus shots, light goes out, garden, beacon, village lights, Henna, north gate.
- Not rendered: Lampenhaus shots [188,2.8,281], [201.2,1.5,287.8] and [197.5,1.5,291] with their exact aims; end positions of moving cameras other than the village flight and village lights.
- States: hauslicht off, balken broken, dorffeuer lit. Motion: banner strip of 4 frames, sails 2 frames.
- Not tested: pilot.html with its original pilot scene, a real phone, a playthrough of the chapter, and the fade between degrees of detail in motion.
- Most pictures used a test copy with the boulder fix. Runs on the unchanged repo files were the names starting with r, plus zbr4 and zdisp.

WEAKNESSES
- village.glb is larger than my own goal of 5-5.5 MB. The near models take about 80 % of it.
- Dressed stones (tower door frame, steps) look blocky from very close, and the plaster grain shows curled cracks.
- One stone texture per block shows mortar lines on plinths and copings.
- Statue and pillars are a little soft up close.
- Patches on thatch still look somewhat rectangular.
- The sails are dark against the rock.

PICTURES AND TEST TOOL
- Pictures: SCRATCH/k1/haeuser/shots/ (for example zvil, zhig, zmob, h0-h6, st0-st2, tw2, tin, off, barno, bea2, stat, pil, zbr4). Strip: strip.png one folder up.
- Test tool, from SCRATCH/k1/haeuser/: `../slot node look.mjs --raw --batch n6.json --quality ultra`. Add `--fixr` for the test-only boulder fix; its water part did not dry the deck.
- None of my processes is running. No commits.
