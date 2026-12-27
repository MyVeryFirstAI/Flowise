## Fahlwicht, Speerwicht, Knochenknacker (`pilot/assets/{wicht,speerwicht,knacker}.glb` und dieselben Namen in `ultra/`)

Ergänzt `wicht.md` (Körper und Bilder des Fahlwichts).

- **Speerwicht**: dieselbe eigene Skulptur wie der Fahlwicht, auf andere Knochen gezogen (`warp()` in `pilot/tools/build_wicht.py`), mit eigener Ausrüstung. Er benutzt die Bilder aus `wicht.glb`.
- **Knochenknacker**: vollständig eigene Arbeit. Seine Form entsteht aus gerechneten Körpern (gedrehte Gefäße, Kugeln, Kapseln), die in Scherben zerlegt und wieder zusammengesetzt werden (`pilot/tools/build_knacker.py`). Kein Körpermodell, kein Scan.
- **Ausrüstung** (Laternen, Ketten, Speer, Krone, Töpfe, Laternenpfahl): eigene Arbeit, `pilot/tools/foe_gear.py`. Alle Farben, Glanz- und Tiefenbilder dafür sind gerechnet.
- **Wirkungen im Spiel** (`pilot/src/effectsFoes.js`, `foes.js`): eigene Arbeit, keine Vorlagen.

Neu bauen: `python -I -B pilot/tools/build_wicht.py`, danach dasselbe mit `ultra`; `build_knacker.py` ebenso (erst ohne, dann mit `ultra`).
