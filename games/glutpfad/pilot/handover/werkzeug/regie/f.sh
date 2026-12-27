#!/bin/bash
# f.sh name args  -> out/name + sheet
R=SCRATCH/k1/regie; O=$R/o/$1; N=$1; shift
rm -rf $O; mkdir -p $O; cd $R
PILOT_PORT=${PORT:-8153} timeout 2400 flock my.lock ../slot timeout ${LIM:-420} node film.mjs --out $O "$@" > $O/log 2>&1
python3 sheet.py $R/o/$N.png ${COLS:-3} ${W:-640} $(ls -v $O/*.png) >> $O/log 2>&1
