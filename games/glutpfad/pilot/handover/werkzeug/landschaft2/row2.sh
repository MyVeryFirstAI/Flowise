#!/bin/bash
S=SCRATCH/k1/landschaft2; cd REPO/games/glutpfad
$S/go.sh v1 $S/v1.json --limit 900
$S/go.sh l1 $S/l1.json --quality low --limit 600
$S/go.sh l2 $S/l2.json --quality medium --limit 600
for q in high low; do PILOT_PORT=8154 timeout 2400 $S/../slot timeout 500 node pilot/tools/check1.mjs --part places --quality $q --verbose > $S/places_$q.log 2>&1; done
