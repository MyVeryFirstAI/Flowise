LANDSCHAFT: the chapter 1 landscape is finished and deployed in the repo. Nothing is committed. All paths are under REPO/games/glutpfad/pilot unless absolute.

FILES
- src/: world.js (513 lines), worldAssets.js, worldMaterials.js, worldScatter.js, worldRock.js, worldLife.js, worldWater.js (new).
- tools/: build_world.py; world_{models,tex,trees,mesh,sky,common,plants,rocks}.py; new are world_grow.py (birch, willow, apple, pine) and world_extra.py. Sources and authors are in credits/world.md.
- assets/world: world.glb 3.5 MB, yard.glb 1.3 MB (houses, well and walls of the pilot scene; chapter page only if a neighbour module is missing), plants.webp 1.4, forest.webp 0.6, three skies. assets/ultra: world.glb 5.4 MB, world_r0-r3 1.9 MB.

WHAT IS THERE
- About 3,900 trees in 18 m groves and 918 ground cells. Grass and plants are sown on the way at 2.2 ms per picture (30 ms after a cut).
- Hayfield with swathes, brook and pools (flow, foam, bed, mirror, reeds, lilies), village paving, orchard slope, heather hill, pine stand, cliffs, distant hills.
- Ash layer on ground, plants and stones, decreasing 1 → 0.14 along the way.
- Neighbours' createVillage/createObjects are wired; old meshes are hidden.

HOW TO USE
- `world.setMood(name|values, seconds)`; names: dusk, opening, brook, village, lamp, orchard, hill, final (plus title, start). Without a name the place on the way decides; `final` applies by itself once the beacon is lit. Also `world.envAt(pos)`, `world.env`, `world.moods`, `world.flames`, `world.patience`.
- Mood keys besides the light values: sky [grey, dusk, clear], stars, ash, mist.
- ctx for the neighbours: level, def, three, renderer, parts(), place, H, M, zone, own, group, U, tiles, lamps, dirt, blockers, tier. They return update/setTier/setAsh/dispose.
- Shader uniforms: `U.tMask` = repeating noise, `U.tMap` = painted map, `U.tSkies` = array of the 3 skies, `U.tSky` = plain 2D dusk sky (worldObjects samples it, do not rename). `solidMaterial({ash:true})` lays ash on a model.

CHECKS (tools/check1.mjs on kapitel1.html with --lenient, figures included, software rendering)
| check | result | budget |
|---|---|---|
| ultra, 14 places × 2 directions | 233 draws, 1.39M triangles | 300 / 1.6M |
| high, same | 159 draws, 724k (tight at heuacker) | 190 / 750k |
| low, same | 128 draws, 429k | 190 / 750k (high's limits) |
| texture + target memory, ultra, phone 1688×780 | at most 510 MB | 560 |
| world.update alone, walking, ultra | median 0.8-0.9 ms, p95 2.1-6.6, max 10.2 | 5 high / 7 ultra ms incl. figures |
- All parts run ended "all good" without console errors: places (high, ultra, low), memory, broken. So did check.mjs for the pilot page (medium 89 draws, 340k; switching looks leaks nothing).
- After high places, memory, broken and check.mjs I changed only the sun glint shader in worldWater.js. Ultra and low places were run after it.
- Not run: play1-4, defeat, door, again; chapter page on medium through check1 (3 medium pictures looked at instead); memory on high; total file count and the "before first scene" download share. Ultra download measured 45.6-48.5 MB. No real phone.

FIXED IN THE LAST ROUND
- Pale sand-like patch on the pool at the bridge was an oversized sun reflection: now narrow, hidden by trees and clouds.
- White glare from broken normals is now caught in solidMaterial. Cliff streaks, orange pine bark, dark willows and the white halo at the lamp bowl were also worked on; I did not re-check the halo separately in ultra.

FOR THE OTHERS
- kern: the mood fade advances only with drawn pictures. `hooks.freeze()` skips drawing, so shots1.mjs shows a cloudy sky for beats 94/100, although the mood is "final". Stepping `world.update` 400 × 1/30 s before the picture gives the clear sky. From the code, the real game is not affected.
- kern: in shots1 pictures of suedtor and nordtor the game camera sits above the gate roof, and planks fill the picture except for a see-through hole round the hero.

HONEST WEAKNESSES
- No footprints in the ash. On open ground in the opening, the ash can still read as thin snow in ultra.
- A single update can exceed the CPU limit while new cells are sown (max 10.2 ms).
- "First stars" are hardly visible at phone size.
- A few cliff blocks look like bright flat slabs in low sun (orchard); on low/medium the slopes look smooth and bare.
- Reeds become grey blocks in the distance; dark lumps under some apple trees; plants end rather abruptly at road edges in places; puddles in the opening still have a faint outline.
- The opening haze is strong: the far end of the hayfield nearly disappears.

PICTURES (folder SCRATCH/k1/landschaft/)
- out/: places 01start…16muehle, cutscene cameras c1a…c15, details x1-x9, medium m1-m3, low l1-l3. Made over several rounds, so some predate the last fixes.
- pl/: ultra from the real page. All places are there; only bachbruecke, muehle and shots 7.1, 94, 100 were retaken after the water fix.
- sh/: cutscene shots from the real page (high: beats 5, 37, 63, 84, 100, 111; ultra: 7, 40, 65, 94.0). sky/: beats 94 and 100 with the finished final sky.

FROM MEMORY (project_glutpfad_grafik_pilot): the user tested the pilot on Android, "Ultra" ran smoothly, and he asked for chapter 1; the other nine chapters are not ordered. Nothing new to save.
None of my processes are left running; port 8152 is free.
