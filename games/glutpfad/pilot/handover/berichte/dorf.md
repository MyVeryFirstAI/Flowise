DORF: the four people of Distelgrund, Veit's hat and the wick scissors are built, installed in pilot/assets and checked in the game. One step is still open: nobody imports pilot/src/things.js yet, so without the wiring below the old hat stays and the figure behind the door is visible.

**Files (all under REPO/games/glutpfad/pilot/)**

| File | Bytes | Triangles | Joints | Notes |
|---|---|---|---|---|
| assets/henna.glb | 1,413,668 | 13,184 | 125 | also carries the shared hair and leather/metal pictures |
| assets/veit.glb | 1,158,784 | 13,540 | 111 | |
| assets/grete.glb | 751,116 | 11,746 | 123 | |
| assets/jost.glb | 1,064,024 | 13,985 | 27 | only 15 triangles below the limit |
| assets/things.glb | 132,264 | about 2,300 | none | hat and scissors, one material, no skeleton |

- All are within budget (2.2 MB, 14k triangles, 6 draws): 5 draws per person including the soft hair layer. Pictures are 2048 colour, 1024 normal, 512 ORM.
- There are no separate ultra versions.
- Tools: tools/build_dorf.py and tools/build_dorf_things.py. Module: src/things.js. Sources: credits/dorf.md (German).

**How to build**
- `python -I -B pilot/tools/build_dorf.py <henna|veit|grete|jost> [fast] [tex] [own] [out.glb]`. Without out.glb it writes to pilot/assets/<who>.glb; `fast` writes a 1024 version to the scratch folder only.
- Build Henna first: the others take their boot cut and boot layout from her.
- Veit, Grete and Jost take the materials `hair` and `leather_metal` from henna.glb (`extras.maps`). If henna.glb is missing, their hair and leather have no pictures. `own` packs the pictures in, for viewers outside the game.
- `build_dorf.py things` needs no Blender and takes a few seconds.

**Still to wire (kern owns game.js)**
- Once, after the bodies are loaded: `import('./things.js').then((m) => m.installThings()).catch(() => {})`. This is also noted in k1/OPEN_FOR_INTEGRATION.md. In my pictures I loaded it by script.
- Then run `files.mjs --write`, so that things.js and things.glb enter the loading list.
- What things.js does:
  - It gives the script's `thing` of kind hat the new shape and a fitted place in Henna's hand, Milo's hand and on Milo's head. The places are in the table FIT.
  - Veit wears the same hat until the script hands it out.
  - The scissors sit behind the hat band. In Milo's left hand they collided with the lantern and looked like a dagger.
  - It hides `tuer` ("Stimme hinter der Tür"). In the game his figure was reported invisible.
  - If things.glb fails to load, the old hat stays.

**Change to a shared file**
- realMaterials.js, `borrow` (two small edits): a borrowed normal picture goes into `uStrand` for hair, and a 1x1 white placeholder is used while shared pictures load. Without them the shaders failed with 'vMapUv undeclared'.

**Skirts**
- Henna, Grete and Veit have simulated skirts (14 columns, 5 to 6 rows). Jost has none.
- Henna's idle pose `folded` tips the pelvis by about 14 degrees, and her boots stood outside the skirt. I cut her skirt further forward, gave the shins more room and made the cloth softer. She then stood and walked cleanly in the strips.
- The cleaner fix is in cloth.js, which belongs to bewegung: `reset()` should lay closed skirts out upright. This is noted in the same file.

**Checked in the game, by eye**
- High, 844x390: lamp house (beats 37, 40), hill (100) and north gate (109, 111, 113). 86 to 124 draw calls, 289k to 413k triangles for the whole picture.
- Ultra, 1266x585: single shots of the same scenes. 129 to 197 draw calls, 637k to 1,075k triangles. No shader errors were logged.
- Close-ups of all four faces, with single expressions such as blink, smile and open mouth, not all eight morphs on each face.
- Walking strips of Henna, Grete and Jost. Veit was only seen standing and cowering.

**Not checked**
- check.mjs, check1.mjs and files.mjs were not run.
- The low and medium tiers, and a real phone.
- The farm dialogue (beats 54 to 57) as the player sees it. My farm picture came out as an empty grey frame because I gave the places argument wrongly. Grete and Jost were seen close on the hill and walking at the farm, not in that conversation.

**Known weaknesses**
- In 113.1 a boot toe can still show at Henna's hem, and right after a hard cut her skirt needs a few frames to settle.
- From a distance Henna's braid crown reads as short curly hair.
- Close up, Veit's closed eyelids are a little dark, and a few loose tufts of hair stand in front of his ears.
- In the warm light at the lamp house Veit's cloak still looks greener than its colour in the file.
- The hat sits in fixed places. In fast gestures the brim can leave Henna's fingers slightly.

None of my processes is running. Nothing was committed or published.