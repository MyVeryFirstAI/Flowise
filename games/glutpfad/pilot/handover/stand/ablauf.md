# STAND ablauf
- cloth-roll.patch in cloth.js, reset() lays closed skirts upright; roll strip ok on high (SCRATCH/k1/ablauf/roll.png)

## 27.12. 13:25
- cloth.js: roll patch + upright() in reset(): done, proved ($A/roll.png)
- eaves.js: camera under the gate platforms, done (g2.png good)
- squeeze.js rewritten: verifies every picture; canSqueeze() trial before loading, else 512 relief (engine.js, glb.js); part `squeeze` in check1
- glb.js: resume downloads with Range, stall alarm 25 s; lib.mjs serves ranges + `server.breaks`
- game.js: context loss notice stays, Ultra kept if lost in background
- tools new: cpu.mjs, touch1.mjs
- open: run everything, faces, packs, preload, cpu peaks, hat shader warm-up
- faces remade 13:50 (copied); rerun faces.mjs only if bodies change
- 14:30: memory high 394/400 MB, ultra 444/560 ok; touch1 elf green; away green; warm-up: spares rehearsed underground (game.js below()/rehearse()), light.prepare(hidden)
- running: cpu2 (profile), touch-dwarf --upright; then sweep (sweep.sh) of all check1 parts, then packs/preload
- 15:05 sweeps started: sw-*.log on 8151 (play), 8162 (rest)
