# Stage 2 "Ultra" — build contract (adds to CONTRACT.md, wins where they differ)

The user played stage 1 on an Android phone: smooth on the highest setting. Question now: how much further can it go?
Stage 2 answers it. The scene, the game systems and the old look stay; the look "Realistisch" gets better everywhere
(motion, hair, cloth, light) and gets a new top tier **ultra** ("Ultra") that spends what the phone still has.

Unchanged rules: nothing under `src/`, `index.html`, `styles.css`, `tools/` is edited; original art only; sources CC0, MIT code,
or CMU motion data; UI German; Milo an unmistakable adult; strict CSP of `pilot/tools/lib.mjs`; no wasm, workers or eval;
WebGL2 only. Every new effect must be able to fail softly (missing extension, missing file → stage-1 behaviour).

## Tier ultra
`QUALITY_TIERS.ultra` is added at runtime from the pilot (the exported table is mutable). `low/medium/high` keep their cost
(±10 %). "auto" on touch never enters ultra by itself; the user picks it in the quality card, and a one-time note offers it
when "hoch"/"mittel" has held a full frame rate for ~20 s. If ultra stays below 27 fps, the page says so and offers "Hoch".

| Budget, 844×390 css at dpr 2–3 | high (stage 1) | ultra |
|---|---|---|
| draw calls incl. shadow passes | 124 | ≤ 280 |
| triangles incl. shadow passes | 557k | ≤ 1.4 M |
| textures + targets on touch | ~318 MB | ≤ 520 MB |
| full-screen passes | bloom, composite | + ≤ 6 half-resolution, ≤ 3 full |
| CPU per frame for cloth, motion, effects | 0.5 ms | ≤ 2.5 ms on this machine |

Figures may have up to 24k / 20k / 12k triangles (Kael / Milo / Fahlwicht) in the basic set; this replaces the smaller limits of CONTRACT.md.

Download: basic set ≤ 26 MB in total as before; what only ultra needs lies in `pilot/assets/ultra/` (≤ 18 MB, fetched when
ultra is chosen, with MB progress). At most 230 files.

## Interfaces (names fixed so that six people can work at once)
- **pilot/src/tier.js** (owner Licht; create it FIRST, within minutes): `TIER_LIST = ['low','medium','high','ultra']`,
  `isUltra()`, `onTier(fn)`, `setPilotTier(name)`, `TIER_NAMES` (German), feature table `FEATURES[tier]` with
  `{ ao, shafts, taa, cascades, dof, contactShadows, cloth, motion, hairLayers, grass, rockDetail, effects, fineTextures }`.
  Everybody reads features from here, never the tier name.
- **pilot/src/post.js** (Licht): `installPost(renderer)` wraps/replaces the game's post chain while the realistic look is shown and
  gives it back untouched. Offers `depth` (depth texture of the last opaque pass) and `params`.
- **pilot/src/motion.js** (Bewegung): `createMotion(body)`; called by `RealBody` after the driver pose is read and before
  feet/cloth; writes the final local rotations of the body bones. Clip data: `pilot/assets/motion.bin` + `motion.json`.
- **pilot/src/cloth.js** (Kael): `createCloth(body, spec)` where `spec = asset.extras.cloth` =
  `{ name, cols, rows, closed, bones:[…cols*rows joint names, row by row, row 0 = fixed], stiff, bend, damp, drag, wind, thickness }`.
  A small position-based solver (capsules for thighs, shins, hips, torso, plus the ground) that moves these joints. `RealBody` calls
  `cloth.update(dt)` after the feet and lets old spring `chains` pass when a cloth spec replaces them. Milo's cloak uses it, too.
- **pilot/src/effects.js** (Effekte): `createEffects()` → `{ setActive(on), update(dt, camera), setTier() }`; finish.js calls it.
- `realCharacter.js` belongs to Bewegung (others ask through the interface above); `realMaterials.js` to Kael; `world*.js` to Welt;
  `finish.js` to Effekte; `main.js`, `panel.js`, `pilot.css`, `pilot.html` and `pilot/tools/*.mjs` to Licht until the integration.
- Do not break the page for the others: a file on disk must always load. Work on copies in your scratch folder for risky
  steps and move finished states over. Never leave a syntax error in the shared tree.

## What counts as success
Side by side with stage 1 at phone size, a stranger names clear improvements without being told where to look, first of all
in motion, light and hair. No new artefacts (ghosting, halos, flicker, popping, cloth explosions). Honest report of the rest.
