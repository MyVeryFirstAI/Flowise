#!/bin/bash
# l.sh jobs.json name [only]
cd SCRATCH/k1/regie
timeout 2400 flock my.lock ../slot timeout 300 node lab.mjs o/lab_$2 $1 $3 > o/lab_$2.log 2>&1
