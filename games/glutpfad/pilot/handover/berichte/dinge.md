DINGE – chapter 1 things: models are in the repo and running in kapitel1.html. One fault outside my files hides both lorestones (see "Needs others", 1).

**Files (repo, under games/glutpfad/pilot/)**
- src/worldObjects.js (41 kB): `loadThings()`, `createObjects(ctx)` → `{update, setTier, flames, dispose}` as in CHAPTER1.md. It also exports OBJECT_FILES, OBJECT_LAYERS [13,14,15], `thingMaterial`, `Mover`.
- src/worldBlaze.js: the great fire. src/worldShots.js: projectiles. src/worldSigns.js: ground warnings, objective marker, reticle.
- tools/world_objects.py: `python -I -B world_objects.py [textures] [models] [name …] [blaze [quick]] [blaze_pack]`, env CC0_DIR, WORLD_WORK, OBJECTS_OUT. Models take about 2.5 min, the fire film about 25 min.
- credits/dinge.md.
- assets/world, 5.1 MB in total:
  - objects.glb: 3.97 MB, 124,251 triangles over all parts
  - s13_*, s14_*, s15_*: 1.11 MB (forged iron; chest, basket, hay and canvas; lichen stone)
  - blaze.webp 79 kB and blaze_v.png 34 kB: own flow simulation, 40 frames with motion vectors
- There are no separate ultra files. Tiers differ in material, embers, smoke and number of flames.

**Edited outside my row: src/effects.js** (owned by nobody, +17/−9 lines)
- `export const hearths = []`: fires that the world describes itself. The game's flames near them are skipped; bump `hearths.version` after a change.
- The light-pillar sprite is hidden.
- Fixed a crash in `burn` when a fire had fewer tongues than the tier asked for.

**What is wired (state is read from the game object every frame)**
- Gates tor_sued and tor_nord open with weight. Lever, both chests (coins, bottles, glow) and the barricade fly or open; the road is free after the barricade breaks.
- Bowls in three variants, including the brass bowl at the lamp house, light and go out. Festfeuer catches over several seconds, with Grete's pot beside it.
- The great fire takes 6.5 s to catch: 9 flame pictures, 520 embers, lit smoke and a glow in the haze, in 4 draws. The masonry, bowl and laid wood belong to haeuser.
- Lorestones: runes light up row by row when read. Milo's wood pile grows with `G.halfling.job`.
- Carts in 3 variants, haystacks in 2 (two of three stalks only close by), boat, signposts, fences, barrels, crates.
- Projectiles: arrow, spear (Speerwicht), axe, Milo's stone and thorn, with an air streak. Arrows and spears stay 16 s in ground or wood.
- Ground warnings are now ember veins with a rim, tested as circle, cone and line. The objective marker is a small flame.

**Checked in pictures**
- Lab scene and real chapter level at high; a selection of the chapter level at low and ultra. Frame strips: gate, barricade, chest, lever, festfeuer, runes, going out, arrows, warnings, great fire.
- kapitel1.html at high: places start, heuacker, suedtor, dorfplatz, feuerhuegel; cutscene beats 63, 65, 84, 94.
- No page errors in the lab and level runs. The kapitel1 picture tool finished without reporting any.

**Costs of the whole picture (software rendering, so no frame rates)**

| | calls | triangles |
| --- | --- | --- |
| high, kapitel1.html | 77–153 | 249–715k |
| ultra, chapter level | 86–140 | 397–728k |
| low, chapter level | 46–88 | 110–326k |

- My CPU share alone was not measured. World update showed about 1–10 ms in settled views and up to 80 ms on the first view of a place, on a loaded machine. The 5/7 ms budget is therefore not proven.

**Needs others**
1. landschaft: `planBoulders()` in worldRock.js takes the box colliders of lorestones, market stalls and palisade ends for boulders. In the real chapter a boulder stands over stein_brunnen [189,245] and stein_garten [103,400], in both market stalls on the square, and at the palisades of tor_sued and tor_nord. The lorestones are hidden by it. Skip colliders that belong to such props; my scratch copy excludes them by prop type and the stones then stand free. The line was still unchanged in the repo when I finished. I could not reach landschaft by message.
2. kern: sizes.js does not list objects.glb, blaze.webp or blaze_v.png (OBJECT_FILES), so regenerate it with files.mjs. Also check s13–s15 there.
3. dorf: the hat that the script puts on Henna is his model; I did nothing for it.
4. kern/landschaft: in beat 84, taken with `freeze`, the sky was still the grey one of the start although the light says "final". Probably only the jump of the picture tool; please check in real play.

**Not built or not tested**
- ch01 has no pickups on the ground, so coins and bottles exist only inside the chests. The chapter's boss throws nothing in the game data I read, so nothing was made for him.
- Wired but never seen in a picture: rolling cart, warm edge on the thing you can use, spear in flight or sticking, restyled reticle, expanding ring (it did not show in the strip).
- Replay of the level (rewind.js) and a full play-through were not tested.

**Honest weaknesses**
- The great fire is tuned for the dusk of the "final" mood; under a grey sky it is more red-orange and flatter.
- The brass bowl looks olive in shade. The sunlit chest lid is rather pale leather.
- The barricade is very dark against the light.
- Haystacks have a smooth outline from far away.
- The thorn projectile is hardly visible under the game's green hit effect.

**Pictures** (scratch, not in the repo), in SCRATCH/k1/dinge/out/:
- things and states: _j3.jpg, _j6.jpg, _r1.jpg, _r2b.jpg, _r3b.jpg (_j3 and _j6 show older versions of hay, chest and metal)
- strips: s1.jpg, s2.jpg, s5.jpg, r3_blaze.png (great fire before the last colour tuning)
- kapitel1.html: k1/, k2/, k3/, k4/

No process of mine is running, and nothing was committed.
