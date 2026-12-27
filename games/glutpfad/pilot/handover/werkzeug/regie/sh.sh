#!/bin/bash
# sh.sh out hero args...   pictures through the queue
O=SCRATCH/k1/regie/$1; H=$2; shift 2
cd REPO/games/glutpfad
PILOT_PORT=8153 timeout 1500 SCRATCH/k1/slot timeout 600 node pilot/tools/shots1.mjs --out $O --hero $H "$@" > $O.log 2>&1
echo exit $? >> $O.log
