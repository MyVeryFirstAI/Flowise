#!/bin/bash
S=SCRATCH/k1/landschaft2; cd REPO/games/glutpfad
$S/go.sh h1 $S/h1.json --quality high --limit 900
PILOT_PORT=8154 timeout 2400 $S/../slot timeout 500 node pilot/tools/cpu.mjs --quality ultra --from 0 --to 20 --limit 90 --top 10 > $S/cpu1.log 2>&1
$S/go.sh h2 $S/h2.json --quality high --limit 900
