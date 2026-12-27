# Effekte (`pilot/assets/fx`)

Alles eigene Arbeit und frei verwendbar (CC0 1.0): keine Fotos, keine Filmaufnahmen, keine fremden Dateien.

| Datei | Was | Wie entstanden |
| --- | --- | --- |
| `flame.webp` | 32 Bilder einer brennenden Flamme, Schleife von etwa zwei Sekunden | eigene Strömungsrechnung in numpy (`pilot/tools/build_fx.py flame`), Licht des heißen Gases entlang der Blickrichtung aufsummiert |
| `flame_v.png` | wohin sich jede Stelle der Flamme bis zum nächsten Bild bewegt | Geschwindigkeiten derselben Rechnung, nach Helligkeit gewichtet |
| `burst.webp` | 32 Bilder eines Feuerballs, der zu Ruß wird | derselbe Löser, `build_fx.py burst` |
| `puff.webp` | 64 Bilder einer Staubwolke, jeweils von links, oben und rechts beleuchtet | derselbe Löser, `build_fx.py puff`, Licht durch die Wolke gerechnet |
| `bits.webp` | Blätter, Gras, Steinsplitter, Ascheflocke, Mücke, Samen, weicher Punkt | nach Formeln gezeichnet, `build_fx.py things` |
| `marks.webp` | verbrannte Erde, glühende Risse, Abdruck von Stiefel und bloßem Fuß, verwehter Staub | nach Formeln gezeichnet, `build_fx.py things` |

Werkzeug: Python mit numpy (BSD) und Pillow (MIT-CMU). Alles neu bauen: `python pilot/tools/build_fx.py all` (etwa eine halbe Stunde, mit `--quick` grob in wenigen Minuten).

Die Wirkungen der Helden (`pilot/src/effectsHeroes.js`: aufbrechende Erde, eingebrannte Lampenzeichen, Dornenranken, Tau, Feuerzunge, Glutwelle) sind im Programm gebaut und benutzen nur die Bilder oben; das Lampenzeichen folgt der Zeichnung des fertigen Spiels.
