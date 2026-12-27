#!/bin/bash
# bg.sh port name tool args ... ; queue in background, detached
setsid nohup SCRATCH/k1/ablauf/run.sh "$@" >/dev/null 2>&1 < /dev/null &
