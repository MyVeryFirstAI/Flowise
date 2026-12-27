#!/bin/bash
# run.sh <port> <logname> <args...>  one tool through the queue
A=SCRATCH/k1/ablauf; export PILOT_PORT=$1; L=$A/$2.log; shift 2
cd REPO/games/glutpfad/pilot
case "$1" in /*) ;; *) set -- "tools/$1" "${@:2}";; esac
exec 8>$A/lock.$PILOT_PORT; flock 8; timeout 3400 SCRATCH/k1/slot timeout 900 node "$@" > $L 2>&1; echo "exit $?" >> $L
