## Wesen der Kapitel 3 und 5, Effekte der Kapitel 3 bis 5

Eigene Entwürfe nach den Figuren des Spiels (`src/entities/creatures/`); Form, UV und Bilder rechnen `pilot/tools/build_moor.py`, `build_tief.py` und `creature.py` aus eigenem Code. Fremde Netze sind nicht darin.

| Datei | Figur | Oberflächen von Poly Haven (CC0) |
| --- | --- | --- |
| `schrat.glb`, `moorkriecher.glb`, `moormutter.glb` | Moorschrat, Moorkriecher, Moormutter | `pine_bark`, `rough_wood`, `mossy_rock`, `dry_ground_01` |
| `russling.glb`, `steinling.glb`, `schlackenwaechter.glb` | Rußling, Steinling, Schlackenwächter | `rock_07`, `rock_09`, `rock_face_02` |
| `aschenschuetze.glb` | Aschenschütze | `hessian_230` |

Moos- und Stoffsträhnen, Rost, Schlacke, Glut und Kristall sind gerechnet. `effectsMarsh.js`, `effectsHeath.js`, `effectsMine.js`, `creatureLooks.js` und `realCrawler.js` brauchen keine fremden Dateien.

Neu bauen: `python pilot/tools/build_moor.py <figur>` und `python pilot/tools/build_tief.py <figur>` (Poly-Haven-Ordner in `POLYHAVEN`).
