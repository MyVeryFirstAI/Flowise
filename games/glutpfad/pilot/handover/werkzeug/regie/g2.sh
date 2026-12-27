#!/bin/bash
cd REPO/games/glutpfad; L=SCRATCH/k1/regie
export PILOT_PORT=8153
timeout 900 node pilot/tools/check1.mjs --part shots $1 $2 $3 $4 > $L/chk_shots_$5.log 2>&1; echo "exit $?" >> $L/chk_shots_$5.log
