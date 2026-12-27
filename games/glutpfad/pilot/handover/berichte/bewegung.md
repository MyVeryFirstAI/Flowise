BEWEGUNG: motion, speech and acting for chapter 1. Installed and running in `pilot.html` and `kapitel1.html`. Not seen on real bodies: Hilka, Veit, Henna, Grete, Jost; their GLBs did not exist when I finished. Nothing measured on a phone.

FILES (all under REPO/games/glutpfad/pilot)
- src/motion.js (75 kB), src/realCharacter.js (52 kB), src/speech.js (new, 31 kB), src/cloth.js (22 kB)
- assets/motion.bin + motion.json: 62 clips, 423 + 5 kB (345 kB gzipped); built by tools/build_motion.py from CMU takes
- tools/rig-{human,elf,dwarf,halfling,wicht,wicht_speer,haeuptling,villager_elder,villager_eldress,villager_f,villager_m}.json: bones and sockets for the body builders
- credits/bewegung.md: list of takes

HOW IT IS WIRED
- Nothing to call. `updateBodies()` loads speech.js once ui, events and script exist, and calls `installActing()` (safe to call twice).
- Speech is hooked to dialogue box, barks and cutscene lines. Mouth shapes come from the German letters; moods come from the table MOODS_CH01. Listeners look and nod; speakers gesture. Changed line texts need their table entry changed.
- API: `speak(actor, text, seconds, {mood, to, who})`, `hush`, `setMood`; `body.act(name, {dur, onEnd, onStop, mid, tick, grip, near})`; `liftUp(holder, carried)`.
- Deeds triggered by the story: lever, barricade, Milo lifted to the fire bowl, wood pile, potion with flask, hat, and grief. Grief starts at "Er wollte doch nur" and ends at "Das grobe Holz zuerst".
- Two deeds move the real game figure a little: the hero steps up to a lever or barricade (at most 1.3 m), and Milo runs to the hero before the lift (at most 1 s).
- In cutscenes and dialogue Milo stands instead of crouching when no foe is within 12 m.

MEASURED (lab, 60 steps/s; numbers taken before the last small edits to arms, grip and lift)
- Sliding of planted feet: mean 0 to 1.1 cm/s, p95 at most 5.7. Exception: Milo at 4.6 m/s, mean 6.4, p95 45 cm/s. Not fixed.
- Bow: string hand to nock mean 0.8 / max 8.1 cm standing, 1.8 / 13.7 walking; aim error at most 1.4 degrees; arrow gone within 2 frames of release.
- Tip distance to the driver at the hit mark, good: boss attack1 0.2 and attack2 0.6 cm, spear throw 4.8, stab 1.9, Hilka heavy 1.3, Kael heavy 8.9, throws 15, wicht 17 to 21.
- Tip distance, NOT good at the mark itself: Kael attack1 142 cm and attack2 210 cm; Hilka attack1 75 and attack2 94 cm. The body trails the driver on purpose; nearest within 4 frames is 13, 21, 5 and 16 cm. Kael attack3 is 30 cm. A strict reading of "hit marks are law" fails here.
- Boss attack3 160 cm, special1 129 cm, Hilka attack3 54 cm: the driver's tip goes below ground there, the body stops at the surface.
- Lever in kapitel1.html: wrist 7 to 10 cm from the grip from 0.5 to 0.8 s when the lever falls towards the hero. From the side the hands stay 0.3 to 0.7 m off.
- CPU for all bodies in kapitel1.html on this software machine: mean 0.2 to 1.5 ms per step; single peaks up to 8.8 ms, above the 2.5 ms budget. Fight with 5 wichte: mean 0.72, max 8.1 ms, 3 bodies asleep.
- Sleep and LOD: outside the picture an update every 12 to 30 frames; beyond 24, 40 and 65 m one, two and four frames are skipped.

CHECKED
- `pilot/tools/check.mjs`: all good on the final files. `check1.mjs` was not run by me.
- Strips in kapitel1.html: intro and lift with Kael and Sylwen, barricade, grief, hat, wood pile, boss intro, wicht fight. The 404 messages in my runs were other people's missing files (textures, blaze, objects.glb); not traced again in the last runs.
- Knacker and Sylwen strips in the lab used unfinished GLBs; the finished Knacker was seen only in his intro dialogue, finished Sylwen in cutscenes and at the lever. Speerwicht idle, walk, throw, stab and death used the finished GLB.

NOT DONE OR WEAK
- Hilka and the four villagers were judged only on stick figures. Look at them first: hands through belly or skirt, shield, two-handed axe, Veit's stoop, talk gestures.
- Elite Fahlwicht has no motion of its own and was not looked at.
- Hands have no finger bones. Sylwen gestures with closed fists when the bow is stowed; an open-hand morph in the GLB plus a line here would fix it.
- kael.glb and milo.glb had no mouthWide / mouthRound morphs when last read, so their speech uses mouthOpen, smile and brows; sylwen.glb has them.
- Veit's hat (old geometry) sits too high and too wide on Milo. The hat belongs to dorf; fit it to the real head and check the offset in src/world/things.js.
- My tests step by hand, and the lever model hardly moved in them. Hand and lever moving together is proven by calculation only; check once in real time.
- If a cutscene cuts while Milo is up, he is dropped at once and the hero still makes the set-down movement. Not visible from the cutscene camera I saw.
- No `bash` clip is ever played by the driver, so Hilka has no separate shield-bash motion. She stows the axe to drink.
- Idle loops are short (about 2.5 s), varied only by weight shift, breath and gaze.

TO CONTINUE
- Scratch: SCRATCH/k1/bewegung. Edit in overlay/, then `bash install.sh`. `run.sh jobs.json out` makes lab strips, `scene.mjs jobs.json out` strips in kapitel1.html, `num.sh .` the numbers.
- No commits made; none of my processes left running.