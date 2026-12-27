#!/bin/bash
# run.sh <log> <job:quality>...   one after the other, never two at a time
log=$1; shift; : > $log
for a in "$@"; do j=${a%%:*}; q=${a##*:}; echo "== $j $q" >> $log
PILOT_PORT=8152 timeout 1500 ../slot timeout 700 node strip.mjs --jobs jobs/$j.json --out s/$j-$q --size ${SIZE:-844x390} --quality $q ${ONLY:+--only $ONLY} >> $log 2>&1; done; echo END >> $log
