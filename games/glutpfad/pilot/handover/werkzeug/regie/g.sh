#!/bin/bash
cd REPO/games/glutpfad; L=SCRATCH/k1/regie
export PILOT_PORT=8153
timeout 900 node pilot/tools/check.mjs > $L/chk_pilot.log 2>&1; echo "exit $?" >> $L/chk_pilot.log
