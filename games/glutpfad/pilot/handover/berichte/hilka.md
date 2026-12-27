HILKA + MILO: finished and in the repo. No commits, none of my processes left running.

**Files** (all under REPO/games/glutpfad/pilot/)

| File | Bytes | Triangles |
| --- | --- | --- |
| assets/hilka.glb | 2,875,364 | 23,962 (skin 5222, hair 6338, coat 3798, gear 8172, glow 432) |
| assets/ultra/hilka.glb | 2,913,652 | 36,087, plus the coat from the basic file = 39,885 |
| assets/milo.glb | 3,360,208 | 23,736 |
| assets/ultra/milo.glb | 2,983,420 | 39,251, plus the glow from the basic file = 39,493 |

- Each figure has 5 meshes/materials. The hair has a second pass for soft edges, so 6 draws. Hilka has 149 joints, Milo 76.
- Build scripts: tools/build_hilka.py (new), tools/build_milo.py (changed). Sources: credits/hilka.md (new), credits/milo.md (updated).
- src/realMaterials.js (shared), one optional addition: the material extra `lamp` makes a glow material without light show sooty clear glass and dead coal. Only Milo's `glow_ember` uses it; other materials are unaffected.

**Building**
- Needs the environment variables from the task, and `python -I -B`.
- `build_X.py [out.glb] [info] [tex]` writes the basic file, `build_X.py ultra [out.glb]` the ultra one. Always build basic first, because ultra reuses its texture layout.
- Without a path it writes straight into pilot/assets. Safer: build to scratch, then replace.

**Hilka**
- As in the spec: woman of 1.35 m, copper braids with brass rings, circlet with blue stone, apron of steel rune plates over the quilted ochre coat, red skirt with woven border, axe, round shield, blue runes in `glow_rune`. Freckles, laugh lines, small burn marks.
- Cloth: `skirt` (14 x 5, closed, anchor hips) and `braidL/R` (2 x 7, anchor head). Spring chains for skirt and braids are in the file as fallback.
- Already wired: `BODIES.dwarf` and the motions come from "bewegung". The ultra file is found by itself when she is the hero. I left her out of `wanted` in realMaterials.js on purpose, otherwise every player would download her 2.9 MB.

**Milo**
- Same face proportions and costume. New: `mouthWide` and `mouthRound`, so all 8 contract morphs are there.
- Hair, beard, moustache and brows are new strand cards. The dark hole at the crown is closed, and beard and moustache move with the mouth.
- Lantern checked from the script's own beats: 0 = dead (beats 7, 37), 1 = lit (beat 40), 1.2 = brighter (beats 100, 111). The light on his face comes from the game's own lamp.

**Bug fixed in both build scripts:** simplifying the closed mouth gave points of the lower lip the movement of the upper lip, which showed as spikes in Hilka's open mouth. `decimate_open()` now simplifies with the mouth open. charlib.py is unchanged. Kael, Sylwen and the villagers may have the same fault: look at `mouthOpen` on their basic files.

**For "dorf": the hat on Milo** (metres from his head joint, hair included)
- At y .07: half width .070, z -.075 to +.091 (centre +.008). At y .09: .060, z -.070 to +.083. Top of hair y .116, eyes y .0285, brows about .045.
- The old hat is about twice too wide and still covers his brows in beat 113. The new hat's opening in build_dorf_things.py (.100 x .118) needs a scale of about .75 on Milo.
- Also noted in SCRATCH/k1/OPEN_FOR_INTEGRATION.md.

**Checks**
- `check.mjs` (pilot.html): "all good", with the final files.
- `check1.mjs --part shots --slice 1/3 --hero dwarf --quality ultra --lenient`: all good. At most 201 draw calls and 1,085k triangles, no console errors. `--lenient` only reported bodies that were still missing (henna, grete, jost, tuer).
- NOT run: slices 2/3 and 3/3, and the other check1 parts.
- Looked at in kapitel1.html, ultra: beats 7, 37, 40, 65, 100, 111, 113, plus extra cameras at 0.75–1.15 m. Most of these pictures come from builds shortly before the last one. Later changes were only teeth position and small triangle cuts on Hilka, plus a denser braid pull and back-of-head hair that I did see. The final files were seen again in beats 7, 65 and 100, all 8 morphs, and medium at 844x390.
- Motion strips of Hilka: run, one axe swing, dodge. Skirt and braids follow. A braid that once pushed through her back no longer did so after I raised the pull to its sewn shape; checked in one run and one idle strip.

**Open for others**
- "kern": please remake the portraits in assets/faces for dwarf and halfling with `faces.mjs`; I did not touch them.
- assets/ultra is 19.1 MB in total right now, including all heroes, so it is close to the 20 MB limit before the village people are added.

**Honest weaknesses**
- Hilka's braids are real tubes. Within about 0.8 m their edges look slightly angular, more so in the basic file. A few loose strands cross the upper ring.
- At under 1 m Hilka's brows look a little painted, with a few specks under the outer ends.
- Milo's beard on the cheeks looks slightly scaly from the side at under 1 m.
- When Milo kneels very low (beat 65), the cloak gapes at the nape. From directly above and behind you can see shirt and vest cutting into each other. The script's camera shows only a dark gap.
- In fast dodges a braid can fly out sideways for a moment.
- Blinking was judged only in the small viewer, not in the game's shading. The basic versions were looked at less than the ultra ones.
- Not tested on a real phone.

Pictures: SCRATCH/k1/hilka/p/ (f0–f5 and x0–x4 = final files, q0–q5 = Milo and lantern, *_morph.jpg = all morphs; that viewer draws hair without the game's shader).
