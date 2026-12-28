# Kapitel 2 "Der Flüsterwald" in the realistic look — build contract

Adds to CONTRACT.md, ULTRA.md and CHAPTER1.md (rules, budgets, interfaces: same) and wins where they differ. The user played chapter 1 on an
Android phone, ultra, "runs smoothly", and ordered chapter 2. Nothing of the old low-poly look may be visible anywhere in it.

- One page for both chapters: `kapitel1.html` (name stays). `src/chapters.js` holds what belongs to a chapter; `?chapter=2` opens it for the tools.
  Story: `src/story/chapters/ch02.js` (never edited). Steps of its script by number: see `parts` and `places` in chapters.js.
- **Chapter 1 must look and run exactly as before.** Whatever you change in shared modules, change per chapter (`def.id`, `chapterInfo().id`).
  Files that only chapter 2 needs are only loaded in chapter 2, and the other way round.
- Original designs: docs/STORY.md and the shapes in src/entities/creatures/. Sources: only CC0, MIT code, CMU motion; no GPL/AGPL code; nobody's likeness; no gore.
- Night, but readable: on a phone in a bright room the player must see the way, the foes and Milo without effort. Moonlight blue-silver from above, warm lantern,
  green-blue mushrooms, drifting mist. Film night, not black.

## Budgets
Picture budgets as in CHAPTER1.md (high 190 draws / 750k, ultra 300 / 1.6 M, textures 400 / 560 MB). New files of chapter 2 together ≤ 22 MB basic, ≤ 8 MB ultra:
wald ≤ 7 MB (+3 ultra) · dinge ≤ 4 MB · tiere ≤ 5 MB (+3) · geister ≤ 3 MB (+1). ≤ 45 new files in all. Fahlwolf ≤ 12k triangles, Grauzahn ≤ 20k (ultra 30k), ≤ 4 draws each.

## Who owns what
| Name | Builds | Owns | Port |
|---|---|---|---|
| wald | ground, trees (oak, pine, birch, willow, dead; the three old trees), glowing mushrooms, deadwood, stumps, rocks, cliffs, ravine, reeds, black pond, bone piles, night sky with moon and stars, mist, fireflies, light of every place and of the story (moods `voice camp moon dawn`), title light | world.js, worldAssets, worldMaterials, worldScatter, worldRock, worldLife, worldWater, new worldForest.js, world_*.py (not world_objects, world_village), assets/world/* of these | 8162 |
| dinge | hut, charcoal kilns (haystack in this chapter), campfire, chests, carts, boat, barrel, crate, signposts, fence, lorestones, obelisk, three shrines (`active`), ruin arch/pillar/wall, wall, root gate `wurzeltor` (variant 1, opens), tent, cage, resin drops of `collect` (kind harz) | worldObjects.js, worldVillage.js, new worldThings2.js, world_objects.py, new world_things2.py, assets/world/things2.glb | 8163 |
| tiere | Fahlwolf, Grauzahn: bodies, fur, movement; the runtime for figures without human joints | new realBeast.js, entries in BODIES, small hooks in realCharacter.js, new build_wolf.py, assets/{fahlwolf,grauzahn}.glb | 8164 |
| geister | Wichtschamane (body, bones, staff, magic), Irrlicht (light being, bursts), everything that flashes: attacks of wolf and boss, howl, summoning, shaman's bolts, boss deaths, resin | foes.js, effects*.js, worldShots/Signs, new realWisp.js, build_wicht.py, assets/{schamane}.glb | 8165 |
| kern (the one who gives you this) | page, flow, cast, camera of the films (shots2.js), speech moods, checks, lists, publishing | everything else | 8300–8330 |

Shared files (realCharacter.js, realMaterials.js, glb.js): small atomic edits, never change what others get. Never run files.mjs --write, credits.mjs --write or pack.mjs; kern does.
Put sources into `pilot/credits/<name>2.md`.

## How to work
- Environment of the builders (Blender as module, sources): `. /tmp/claude-0/s/203980902242/scratchpad/k2/env.sh` → MH_DATA MPFB_DATA MH_PACKS POLYHAVEN CC0_DIR CMU_MOCAP, `$PY`, `$SLOT`.
  Every browser or Blender run goes through `$SLOT <command>` (three places for all) with your own PILOT_PORT. Scratch: `/tmp/claude-0/s/203980902242/scratchpad/k2/<name>/`.
- Pictures: `$SLOT node pilot/tools/shots1.mjs --chapter 2 --quality high --hero human --places "teich;wegstein" --out <scratch>/x --size 422x195` (also `--shots 2,34`, `--beat n`, `--eval js`, `--nohud`). Look at them yourself, large ones for the final judgement (844x390).
  Software rendering: a page needs one to two minutes. Take several places in one run. Never more than one heavy run at a time per person.
- A file on disk must always load: build in scratch, then copy. No commit, no push, no publishing: kern does that. Stop what you started.
- Work economically: get to a good result in few rounds; no essays. Report at the end in at most 40 lines: files, how to use, what was checked with numbers, honest weaknesses.
