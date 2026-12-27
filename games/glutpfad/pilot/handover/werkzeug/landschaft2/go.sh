#!/bin/bash
# go.sh log jobs [args…]
S=SCRATCH/k1/landschaft2; L=$1; shift
PILOT_PORT=8154 timeout 1500 SCRATCH/k1/slot node $S/tour.mjs "$@" > $S/$L.log 2>&1
