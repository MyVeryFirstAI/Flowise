#!/bin/bash
# one place in the queue, several of my jobs one after another. Lines of queue file: "lab jobs.json name [only]" | "film name args…"
cd SCRATCH/k1/regie
while IFS=" " read -r kind a b; do
  case $kind in
    lab) timeout 300 node lab.mjs o/lab_$b $a > o/lab_$b.log 2>&1;;
    scene) rm -rf o/$b; mkdir -p o/$b; PILOT_PORT=8153 timeout ${LIM:-420} node scene.mjs $a o/$b > o/$b/log 2>&1; python3 sheet.py o/$b.png 8 240 $(ls -v o/$b/*.png) >> o/$b/log 2>&1;;
    film) mkdir -p o/$a; rm -f o/$a/*.png; PILOT_PORT=8153 timeout ${LIM:-420} node film.mjs --out $PWD/o/$a $b > o/$a/log 2>&1; python3 sheet.py o/$a.png ${COLS:-3} ${W:-640} $(ls -v o/$a/*.png) >> o/$a/log 2>&1;;
  esac
done < $1
echo end >> $1.done
