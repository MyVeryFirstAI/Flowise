cd REPO/games/glutpfad; T=$(mktemp -d); for f in pilot/src/*.js; do cp $f $T/$(basename $f .js).mjs; node --check $T/$(basename $f .js).mjs 2>&1 | head -4; done; rm -r $T
