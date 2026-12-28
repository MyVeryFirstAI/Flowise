# Kapitel 1 "Asche über Distelgrund" in the realistic look — build contract

Adds to CONTRACT.md and ULTRA.md and wins where they differ. The user played the pilot on an Android phone: **"ultra" runs
smoothly**. Now the whole first chapter is converted: every place, person, foe, thing, scene and all three heroes, from the
title screen to the north gate. Nothing of the old low-poly look may be visible anywhere in it.

## What is built
- A new page `kapitel1.html` + `pilot/src/game.js`: the real game flow (title, choice of hero and difficulty, story script,
  checkpoints, saving, defeat, pause, settings) with chapter `ch01`, always realistic, no comparison tools. It saves under
  its own namespace and never touches the saves of the finished game. After `end` a closing screen: again / other hero / title.
- `pilot.html` keeps working with the same runtime (its three checks stay green).
- The finished game is not touched: nothing under `src/`, `index.html`, `styles.css`, `tools/` is edited; wrap from
  `pilot/src/`. Only Kern may add a no-op hook there if there is really no other way, and reports it.
- Story, texts, route, colliders, fights, timing: exactly those of `src/story/chapters/ch01.js`. Small changes of camera
  shots or places of people (≤ 1 m) are made by overriding in `pilot/src/`, never in the file.
- Rules that stay: original designs of docs/STORY.md and the specs in src/entities/; sources only CC0, MIT code, CMU motion data;
  MakeHuman data only, never its code; no likeness of an actor or another work; all people adults, practically dressed; no gore;
  UI German; strict CSP (no wasm, workers, eval, blob: scripts); WebGL2; everything recorded in `pilot/credits/`.

## Budgets (whole picture, 844×390 css at dpr 2, touch)
| | high | ultra |
|---|---|---|
| draw calls incl. shadows, worst place | ≤ 190 | ≤ 300 |
| triangles incl. shadows, worst place | ≤ 750k | ≤ 1.6 M |
| textures + targets | ≤ 400 MB | ≤ 560 MB |
| CPU per frame for world + figures on this machine | ≤ 5 ms | ≤ 7 ms |

Download for one run (one hero): basic ≤ 42 MB, of which ≤ 30 MB before the first scene, the rest while playing; ultra adds ≤ 20 MB.
All files of the page: ≤ 285 files, ≤ 100 MB, none > 25 MB. Files per person: basic hero ≤ 4.2 MB / 24k triangles, boss ≤ 3.5 MB / 18k,
villager ≤ 2.2 MB / 14k, Speerwicht shares the maps of the Fahlwicht. Ultra versions: heroes ≤ 40k, boss ≤ 30k, villagers only
if visibly better. ≤ 6 draws each. Figures out of sight are not animated or drawn; textures of people who have left are freed.

## Who owns what (nine people at once)
| Name | Owns | Port |
|---|---|---|
| kern | `kapitel1.html`, `pilot/src/{game,main,panel,glb,tier,sizes,post,light,finish,closeup,portrait}.js`, `pilot.css`, `pilot/tools/*.mjs` | 8151 |
| landschaft | `pilot/src/{world,worldAssets,worldMaterials,worldScatter,worldRock,worldLife,worldWater}.js`, `world_*.py` except the two below, `assets/world/*` except the two GLBs below | 8152 |
| haeuser | `pilot/src/worldVillage.js`, `assets/world/village.glb`, `tools/world_village.py` | 8153 |
| dinge | `pilot/src/worldObjects.js`, `assets/world/objects.glb`, `tools/world_objects.py` | 8154 |
| sylwen | `assets/{sylwen,kael}.glb`, `tools/build_{sylwen,kael}.py` | 8155 |
| hilka | `assets/{hilka,milo}.glb`, `tools/build_{hilka,milo}.py` | 8156 |
| dorf | `assets/{veit,henna,grete,jost}.glb`, `tools/build_dorf.py`, hat and wick scissors | 8157 |
| gegner | `assets/{wicht,speerwicht,knacker}.glb`, `tools/build_{wicht,knacker}.py` | 8158 |
| bewegung | `pilot/src/{motion,realCharacter,cloth,speech}.js`, `assets/motion.*`, `tools/build_motion.py` | 8159 |
`charlib.py`, `realMaterials.js`: shared by the four figure people; only add optional things, small atomic edits, never change what others get.
Ultra files of each lie in `assets/ultra/` under the same names. Notes on sources: `pilot/credits/<name>.md`.

## Interfaces
- **Figures**: `BODIES` in realCharacter.js gets, first thing, entries for `elf dwarf villager_elder villager_eldress villager_f
  villager_m wicht_speer haeuptling` with files as above; a missing file only warns. Skeleton rules of CONTRACT.md; rigs of the other
  models are dumped by bewegung into `pilot/tools/rig-<model>.json` FIRST THING (same format as rig-human.json), including weapon
  bones and sockets (bow with string and nock, axe, round shield, spear, club …).
  Morphs on every speaking person: `blink browUp browDown smile mouthOpen mouthWide mouthRound fear` (Kael and Milo have a part of
  them, their owners add the rest; bewegung falls back softly). Eyes `eyeL/R`, `jaw` as before.
- **speech.js** (bewegung): `speak(actor, text, seconds)` moves the mouth from the letters of the German line, with brows, blinks, small
  head and hand gestures; hooked to dialogue and cutscene lines. Mood per line optional.
- **World**: `world.js` calls `createVillage(ctx)` and `createObjects(ctx)` if the modules exist. `ctx = { level, def, three, renderer, parts(name) → loaded
  model parts, place(x,y,z,yaw,scale), H(x,z), M() → materials of the running tier, zone(z) → merged static mesh, own(o), group,
  U, tiles, lamps, dirt, tier() }`. Both return `{ update(dt, camera, seen), setTier(name), flames:[{x,y,z,strength,lit()}], dispose() }` and add what they
  need to `lamps`/`dirt`/blockers BEFORE the ground is painted. They may add solid layers `s10…s15` (1024 px, numbers: haeuser 10–12, dinge 13–15).
  Interactive things mirror the state of the game object (`level.objects[id]`: open, on, lit, broken, opened …) with its own movement and time:
  read the state every frame, animate the new model; the old one is invisible but keeps its logic, sound and colliders.
- **Light of the chapter**: `env` beats (dusk → end of the chapter: warmer, clearer, first stars, embers) fade the realistic light, sky and haze as
  well. `REAL_ENV` stays the single source; landschaft offers `world.setMood(name | values, seconds)`, kern calls it when the game asks for an env change.
- The level is 340 × 600 m: per-view work must go through cells, not over every tree. Masks and maps must stay sharp on the paths.
- A file on disk must always load. Risky work happens on copies in the scratch folder.

## What counts as success
The user plays the chapter from title to gate on the phone with each hero and never sees a trace of the old look, a T-pose, a floating or
missing thing, a mouth that stays shut while speaking, a pop or a stutter; and says the scenes feel like a film.
