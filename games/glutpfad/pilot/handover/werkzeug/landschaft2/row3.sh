#!/bin/bash
S=SCRATCH/k1/landschaft2; cd REPO/games/glutpfad
while pgrep -f landschaft2/row2.sh >/dev/null; do sleep 5; done
$S/go.sh c1 $S/c1.json --limit 900
python3 - <<'P'
import json
S='SCRATCH/k1/landschaft2/'
w={j['out']:j for j in json.load(open(S+'walk.json'))}
json.dump([dict(w['w439f'],out='x_l439'),dict(w['w499f'],out='x_l499'),dict(w['w439f'],out='x_u439',quality='ultra'),dict(w['w499f'],out='x_u499',quality='ultra'),dict(out='x_s84',shot=[84,0,4.5],quality='ultra')],open(S+'x1.json','w'))
P
$S/go.sh x1 $S/x1.json --quality low --limit 900
