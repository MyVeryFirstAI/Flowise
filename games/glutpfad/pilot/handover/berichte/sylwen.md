SYLWEN + KAEL: both figures are built, installed and seen in the real chapter. One thing is open: Kael's coat still folds after a roll on tier "high", and the fix needs a patch to cloth.js, which belongs to bewegung.

FILES (in REPO/games/glutpfad/pilot)
| File | Bytes | Triangles |
|---|---|---|
| assets/sylwen.glb (new) | 3,675,776 | 23,926 (skin 6120, hair 7392, cloth_ranger 2934, leather_wood 7330, glow_glass 150) |
| assets/ultra/sylwen.glb (new, skin + hair only) | 2,418,636 | 29,068; whole figure on ultra 39,482 |
| assets/kael.glb (replaced) | 3,726,920 | 23,992 (skin 7045, hair 3994, coat 6002, gear 6623, embers 328) |
| assets/ultra/kael.glb (replaced) | 1,948,076 | 26,243; whole figure on ultra 39,196 |
- Each figure has 5 materials (5 draws). Textures are at most 2048. Sylwen has 138 joints, Kael 136.
- All four files carry the 8 contract morphs: blink, browUp, browDown, smile, mouthOpen, mouthWide, mouthRound, fear. Both figures now have teeth and a tongue.
- Tools: tools/build_sylwen.py is new and tools/build_kael.py is changed.
- tools/charlib.py: only additions at the end, mouth_parts() and paint_mouth(). build_hilka.py calls mouth_parts too. I later gave it optional drop/forward arguments; the default 0 leaves her result unchanged.
- Credits: credits/sylwen.md is new. credits/kael.md now lists teeth and tongue as own work.

BUILD
- `build_sylwen.py` writes the basic file and `build_sylwen.py ultra` the rich one; `build_kael.py` works the same way. A path ending in .glb redirects the output.
- Environment variables needed: MH_DATA, MPFB_DATA, MH_PACKS, POLYHAVEN, CC0_DIR, PILOT_WORK. Working values are in SCRATCH/k1/sylwen/env.sh.
- After any change to bones or cloth, build basic AND ultra, so the joints stay the same.

SYLWEN, FOR CODE
- Bow bones: w_bow, tipU, tipL, string, arrow. The limbs bend, the string follows the hand and the arrow appears.
- Sockets: sock_nock, sock_weaponTip, handL/R, armL/R, hipL/R, back, chest, head, lantern.
- Cloth grids in the extras: skirt 12x4 anchored to the hips, cloak 9x5 anchored to the chest. The moss and rust cloaks share the cloak grid.
- Braid: zopfO1 hangs on the head, zopf1 and zopf2 on the chest. That keeps the braid out of the hood when she turns her head.
- cloth.js shrinks the capsules to the room the cloth has at rest, so bigger capsule numbers alone do nothing. To gain clearance, move the rest shape.

KAEL
- Same face and costume.
- Hair layers are new. The grey spots between the locks were the scalp shining through; it is now dark and dull.
- The white strand is softer than before.

WIRED (by others, seen working)
- BODIES.elf in realCharacter.js, the hero pattern in glb.js, the bow parts, and the ultra swap through the material extras.

NOT WIRED
1. src/sizes.js (kern) has no entries for the two Sylwen files and still holds the old Kael sizes (3855780 and 1733920). It must be regenerated.
2. Coat after the roll: the cause is legs ending up outside the coat.
   - Measured over 10 rolls, counting leg points outside the coat:
   | cloth.js | high | ultra |
   |---|---|---|
   | current | 126 | 0 |
   | with my patch | 0 | 0 |
   - So the user's tier is already clean by this measure. "high" needs the patch.
   - Patch: SCRATCH/k1/sylwen/cloth-roll.patch. `git apply --check` from the repo root passes against the current cloth.js.
   - I did not make a new picture strip of Kael's roll after rebasing the patch.

CHECKED
- Real chapter via shots1.mjs, final files unless noted:
  - Sylwen on ultra at 844x390: the orchard shot and one opening shot, plus the start, lamp house and hill places. All ran at 118–218 draw calls and 0.6–1.3 M triangles for the whole scene.
  - Kael on ultra: opening and orchard shots, lamp house.
  - On high: both in the orchard. The Sylwen build was one step older, before the last cloak change.
- My own test scene: bow draw, hold and release, walk, run and roll strips, and close-ups in dusk, fire and side light.
- Bugs found there and fixed: trousers showing through the front of the skirt, and the skirt showing through the cloak from behind while walking.
- No phone was tested; rendering here is in software.

HONEST WEAKNESSES
- The opened mouth is mostly dark. The teeth read as one pale block on the lit side, slightly yellow on Kael.
- Of the 8 morphs, I did not view blink, browUp, browDown and mouthWide on Sylwen's finished face. They are in the files.
- Sylwen has a straight loose strand at the left temple that looks a little stiff. The braid is angular when seen very close.
- Two or three small dark spots show on the rust cloak at the right shoulder in some walk and run frames. I did not look into them.
- The back of the skirt was darkened to match the cloak and has a slight sheen in low light.
- Kael's skin pattern looks slightly swirly on ultra closer than about 0.6 m. No chapter camera I checked goes that near.
- Kael's hairline keeps short painted stubble on the forehead. On "high" the outer locks are still a bit ragged.

OTHERS SHOULD KNOW
- Place "suedtor" in shots1.mjs: the camera looks down from above, with wooden planks filling the picture, for both heroes. This may be a camera or roof-hiding problem for the world or camera owner.
- pilot/tools/__pycache__ exists. My documented runs used -B, so I left it for its owner; it should not be committed.
- None of my processes are running, and I committed nothing.

MEMORY
- Used: the pilot runs smoothly on the user's phone at the highest quality (also in the task text). Nothing new worth saving.
