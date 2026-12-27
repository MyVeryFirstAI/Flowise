#!/bin/bash
# sweep.sh port "name|tool args" ...  one after the other
P=$1; shift
for j in "$@"; do n=${j%%|*}; a=${j#*|}; rm -f SCRATCH/k1/ablauf/sw-$n.log; SCRATCH/k1/ablauf/run.sh $P sw-$n $a; done
