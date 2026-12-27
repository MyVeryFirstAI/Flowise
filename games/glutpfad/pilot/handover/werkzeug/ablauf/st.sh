#!/bin/bash
# waits up to $1 s (default 105), then shows what is finished
A=SCRATCH/k1/ablauf; sleep ${1:-105}
for f in $A/sw-*.log; do n=$(basename $f .log); if grep -q ^exit $f; then echo "$n: $(grep -c '^FAIL' $f) FAIL, $(tail -1 $f)"; else echo "$n: …"; fi; done
date +%H:%M; ps -eo pid,etimes,args | grep -E "\.mjs" | grep -v "grep\|timeout\|/slot\|run.sh\|sweep" | cut -c1-150
