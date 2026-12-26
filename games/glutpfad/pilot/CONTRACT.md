# Grafik-Pilot — build contract

A **separate comparison page**, not a change to the game. The same small scene, the same game systems (movement, combat,
camera, touch), shown in two looks: **Bisher** (the finished game's look) and **Realistisch** (photo-scanned surfaces,
scanned plants and rocks, real sky, anatomical characters). The user decides on their phone whether a full conversion is
worth it. So: honest, same place, same camera, visible frame rate.

Rules
- The game stays untouched: no edits under `src/`, `index.html`, `styles.css`, `tools/`. If a hook is truly missing, wrap
  or monkey-patch from `pilot/src/`. (Exception only for a no-op hook the integrator reports.)
- ORIGINAL characters and art: Kael, Milo and the Fahlwicht as in docs/STORY.md and SPEC_HUMAN / SPEC_HALFLING
  (src/entities/characters.js) and the wicht spec. No likeness of any existing film, game or actor.
- Milo is an **adult** halfling (about 35 in human terms): small, stocky, large bare feet, adult face with laugh lines —
  never child-like. All characters fully and practically dressed; the Fahlwicht is a gaunt creature in rags.
- Sources only CC0 (or CMU motion data). Record every used source in `pilot/CREDITS.md` (name, origin, licence).
  MakeHuman/MPFB: use the CC0 **data** only, never copy their GPL/AGPL **code** (writing an own loader is fine).
- Page needs no network except its own files. No eval, no wasm, no workers, no blob: scripts. Textures JPEG/PNG/WebP
  (WebP allowed with alpha); no KTX2/Draco/meshopt. KHR_mesh_quantization is fine. Interleaving optional.
- UI German. Code comments short, English.

Layout
```
pilot.html                    page (served as index.html in the artifact); relative URLs `src/…`, `pilot/…`, `vendor/…`
pilot/src/chapter.js          the scene (same data format as story/chapters)         [exists; integrator may tune]
pilot/src/…                   runtime
pilot/assets/kael.glb milo.glb wicht.glb              characters
pilot/assets/world/*          environment glb + textures
pilot/tools/*.py *.mjs        reproducible build scripts (paths of raw downloads as arguments/constants at the top)
pilot/tools/rig-*.json        dumped game skeletons (human, halfling, wicht)
pilot/CREDITS.md
```
Budgets — total download of all assets for "Realistisch" ≤ 24 MB (target 18): kael ≤ 5 MB, milo ≤ 4.5, wicht ≤ 3,
world ≤ 9. Frame ≤ 160 draw calls, ≤ 450k triangles on the default (touch) tier. Kael ≤ 22k triangles, Milo ≤ 18k,
wicht ≤ 11k; ≤ 5 materials/draws each. Textures ≤ 2048 (face may use its own 1024–2048), power of two.

## Character GLB
- Metres, +Y up, facing **+Z**, feet on y = 0. Heights: Kael 1.80, Milo 1.05, wicht 1.15 (crouched posture comes from the
  clips, the rest pose stands upright).
- One skeleton. Joint nodes carry the game's bone names (rig-*.json: root, hips, spine, chest, neck, head, shoulderL/R,
  upperArmL/R, foreArmL/R, handL/R, thighL/R, shinL/R, footL/R, cape1–3, lanternPivot, w_sword / w_lantern /
  w_snuffhook) with the same parents. **Joint nodes have identity rotation and unit scale in the game's rest pose**
  (standing, arms hanging straight down at the sides, palms towards the body, feet forward) and only a translation. The positions are those of *this* body, not of the old figure.
- Then the runtime plays any game clip by copying local rotations 1:1 from the hidden driver rig. The mesh may be bound in
  another pose (A-pose is best for shoulders): put that into the **inverse bind matrices** (bind matrix with rotation),
  never into the joint nodes. So write the GLB skin yourself (small numpy GLB writer) instead of trusting Blender's
  exporter for joints.
- Extra joints are allowed and welcome, driven at runtime by name convention: `foreTwistL/R` (child of foreArm, gets half
  of the hand's twist), `upTwistL/R` (child of upperArm, takes −50 % of the upper arm's twist), `eyeL/R`, `jaw`, `capeXX`
  /`coatXX` chains (see extras). glTF `extras` on the scene: `{ chains:[{bones:[…], stiff, damp, drag, minX, maxX, maxZ}] }`.
- Hands: the right hand of Kael and the wicht and the left hand of Milo are modelled closed around a grip; other hands relaxed.
  The weapon/lantern is part of the GLB, skinned 100 % to its `w_*` bone, whose place and axes match rig-*.json relative
  to the hand (sword blade points along the direction given by the `weaponTip` socket in the rest pose).
- Sockets as empty child nodes of joints: `sock_weaponTip sock_handR sock_handL sock_back sock_head sock_chest
  sock_lantern` with position; rotation as in rig-*.json.
- Morph targets on the face mesh: `blink` (both eyes) at least; optional `browUp browDown smile mouthOpen`.
- Materials metallic-roughness with names `skin`, `eye`, `hair`, `cloth…`, `leather…`, `metal…`, `glow…` (glow =
  emissive, runtime animates its strength). Hair: alpha-tested cards (`alphaMode MASK`, double sided). Normal maps
  everywhere they matter, occlusion baked or painted into ORM. No visible MakeHuman default clothing look: own cuts,
  own colours, wear, dirt, seams.

## Runtime (`pilot/src/`)
`createRealCharacter(id, opts)` returns the same object shape as `buildCharacter(id, opts)` (src/entities/characters.js)
and is registered with `registerModel` only while the look is "real". It builds the normal game figure as an invisible
**driver** (clips, holds, springs, combat timing) and mirrors its bones each frame.
`createRealWorld(level, …)` (env agent) dresses a built `Level`: hides the old terrain/prop meshes and adds the new ones on
the same height field, colliders and positions. API: `{ group, update(dt, camera), setQuality(tier), dispose(), stats }`.
`loadAssets(list, onProgress)` caches by URL; progress in bytes for the loading bar.

## What counts as success
On a phone-sized picture (844×390, landscape) at the normal follow camera: a stranger would call it "realistic, like a
modern game", not "low poly" or "stylised". Close-ups of faces hold up without looking like plastic dolls. Nothing
floats, clips badly, stretches, flickers or T-poses. If something cannot be reached, it is reported, not hidden.
