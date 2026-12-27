#!/bin/bash
cd SCRATCH/k1/regie; rm -f $1.done
timeout 5000 flock my.lock ../slot ./b.sh $1
