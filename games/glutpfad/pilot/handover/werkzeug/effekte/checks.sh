#!/bin/bash
# checks.sh log part:hero[:quality]...   one after the other
log=$1; shift; : > $log; cd REPO/games/glutpfad
for a in "$@"; do IFS=: read p h q <<< "$a"; echo "== $p $h $q" >> $log
if [ $p = pilot ]; then PILOT_PORT=8152 timeout 1500 SCRATCH/k1/slot timeout 600 node pilot/tools/check.mjs >> $log 2>&1
else PILOT_PORT=8152 timeout 1800 SCRATCH/k1/slot timeout 700 node pilot/tools/check1.mjs --part $p --hero $h --quality ${q:-high} --lenient >> $log 2>&1; fi; echo "exit $?" >> $log; done; echo END >> $log
