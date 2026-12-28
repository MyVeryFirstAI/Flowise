# Kapitel 3, 4 und 5 in the realistic look — build contract

Adds to CONTRACT.md, ULTRA.md, CHAPTER1.md and CHAPTER2.md (rules, budgets, interfaces, "How to work": same) and wins where they differ.
The user played chapters 1 and 2 on an Android phone, ultra, "runs smoothly", and ordered 3 "Die Sümpfe von Moorwacht", 4 "Der Räuberpass", 5 "Tiefenhall".
They are finished and delivered in this order. Nothing of the old low-poly look may be visible anywhere in them.

- Story: `src/story/chapters/ch03.js … ch05.js` (never edited; nothing under `src/`, `index.html`, `styles.css`, `tools/` is). Steps by number: `parts`, `places` in `pilot/src/chapters.js`.
  `node /tmp/claude-0/s/203980902242/scratchpad/beats.mjs 03 300` lists the steps of a chapter with their numbers. Original designs: docs/STORY.md and src/entities/creatures/.
- **Chapters 1 and 2 must look and run exactly as before.** Whatever changes in shared modules changes per chapter: `modulesOf(id)` in chapters.js names the files of a chapter
  (`land`, `things`, `fx`, each one file or – things, fx – a list; `village: false` = no village.glb), `STYLE.land` in worldMaterials.js is 'marsh' | 'heath' | 'mine' for materials.
  Empty modules with the right names are there: worldMarsh/Heath/Mine.js, worldThings3/4/5.js, effectsMarsh/Heath/Mine.js, shots3/4/5.js. Files that one chapter needs are loaded only there.
- Reuse first. The village (ch. 1), things2 (ch. 2), the scanned ground, rock, bark, leaves, the people's clothes and skins are there: new shapes on old pictures cost little download and memory.
- Same measure for everything: it has to hold beside what exists. Compare with chapters 1 and 2 (`--chapter 2 --places teich`) before calling something finished.

## Budgets
Picture as before (high 190 draws / 750k triangles / 400 MB, ultra 300 / 1.6 M / 560 MB, worst place, shadows included). New files per chapter ≤ 16 MB basic, ≤ 6 MB ultra, of which
land ≤ 4 MB · things ≤ 4 MB · people ≤ 2.2 MB each, boss ≤ 3.5 MB · creatures ≤ 1.6 MB each, boss ≤ 3 MB. Triangles: person 14k (Irla, Varga, Borgrim 18k, Varga ultra ≤ 30k), creature ≤ 12k, swarm creature (Rußling, Moorkriecher) ≤ 6k,
boss ≤ 20k (ultra 30k). ≤ 6 draws a person, ≤ 4 a creature. Only bosses and the three named people get ultra files.

## Who owns what
| Name | Builds | Owns | Port |
|---|---|---|---|
| moor | country, water, weather and light of chapter 3, then of chapter 4 | worldMarsh.js, worldHeath.js; also world.js, worldAssets, worldMaterials, worldScatter, worldRock, worldLife, worldWater (small edits, `berg` needs them, too) | 8310, 8311 |
| dinge | buildings and things of chapter 3, then of chapter 4 | worldThings3.js, worldThings4.js; also worldVillage, worldObjects, worldThings2 (small edits) | 8312, 8313 |
| berg | everything of chapter 5 that is no figure: rock halls with ceilings, light, snow in the shaft, embers, and all its things | worldMine.js, worldThings5.js | 8314, 8315 |
| menschen | people: Irla (`ranger`, also Arnt), then the bandits `raeuber`, `raeuber_schuetze`, `raeuber_schlaeger`, `prisoner`, `varga` (boss), then Borgrim (`dwarf_smith`) | build_*.py of them, their GLBs, their entries in BODIES, faces | 8316, 8317 |
| wesen | creatures and all effects: `moorkriecher`, `schrat`, `moormutter` (boss); then `russling`, `steinling`, `aschenschuetze`, `schlackenwaechter` (boss); then what flies and flashes in chapter 4 (bolts, whirlwind of Varga …) | their builders, GLBs, entries in BODIES, realBeast.js, foes.js, effects*.js | 8318, 8319 |
| kern | page, flow, cast, films (shots3–5), moods of speech, checks, lists, publishing | everything else | 8300–8309 |

Order of work: chapter 3 first, everybody who has a part in it; a message to kern ("ch03 done", what to know) as soon as your part of a chapter stands, then go on by yourself with the next.
Shared files (realCharacter.js, realMaterials.js, glb.js, charlib.py, and those named "small edits"): small atomic edits of exact lines, never a whole-file write, never change what others get.
Never run files.mjs --write, credits.mjs --write or pack.mjs; kern does. Sources: `pilot/credits/<name>3.md`. No commit, no push, no publishing.

## How to work
`. /tmp/claude-0/s/203980902242/scratchpad/k3/env.sh` → sources, `$PY` (Blender as a module), `$SLOT` (three places for all heavy runs: every browser or Blender run goes through it, never two of yours at once, always your own PILOT_PORT).
Scratch: `/tmp/claude-0/s/203980902242/scratchpad/k3/<name>/`. Pictures: `$SLOT node pilot/tools/shots1.mjs --chapter 3 --quality high --hero human --places "faehrhaus;dachspitze" --out <scratch>/x --size 844x390 --nohud`
(also `--shots 10,24`, `--beat n`, `--eval js`). `place` stands at a poi at the step named in chapters.js. Checks: `check1.mjs --chapter 3 --part places --lenient`. Contact sheets: `python3 /tmp/claude-0/s/203980902242/scratchpad/k1/ich/sheet.py out.png <columns> <width> files…`.
A file on disk must always load: build in scratch, then copy. Missing bodies only warn. Stop only what you started.
**Work economically**: the user watches their limits. Few, well prepared rounds; several places in one run; read files in the parts you need; no essays, no long logs in your context; good and finished beats perfect.
