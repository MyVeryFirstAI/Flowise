#!/bin/bash
# stop only my own strip run
for p in $(pgrep -f "strip.mjs --jobs jobs/"); do [ "$(readlink /proc/$p/cwd)" = "$PWD" ] || continue; case "$(ps -o args= -p $p)" in "node strip.mjs"*) kill -INT $p;; esac; done
