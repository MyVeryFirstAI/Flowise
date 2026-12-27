## Bewegungen und Sprechen im ganzen ersten Kapitel (`pilot/assets/motion.bin`, `motion.json`)

Ergänzt `motion.md`. Quelle ist wieder die **CMU Graphics Lab Motion Capture Database** (http://mocap.cs.cmu.edu), frei auch für kommerzielle Vorhaben, in der BVH-Fassung von Bruce Hahne (cgspeed.com). Gewünschte Nennung:

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

| Aufnahme | Bewegung im Spiel |
| --- | --- |
| `137_23` | Sylwen: ruhiges Stehen |
| `82_09`, `91_17`, `09_01` | Sylwen: Gehen, Traben, Laufen |
| `79_86` | Sylwen: Pfeil einlegen, zielen, lösen (die Zughand führt am Ende die Rechnung auf die Sehne) |
| `137_41`, `17_09`, `104_29` | Hilka und der Knochenknacker: Stehen, schwerer Gang, Stampfen |
| `80_71` | große Schläge mit Axt und Keule |
| `79_46` | Brüllen des Knochenknackers |
| `111_28`, `137_26`, `137_36`, `142_07`, `104_19` | Dorfbewohner: Hände ineinander, Gewicht verlagern, Gang der Alten, Gang der Bauern |
| `19_08`, `80_48`, `80_14` | Hände beim Sprechen |
| `113_24` | Werfen (Speer, Axt, Feuer) |
| `82_16`, `81_07` | Hebel umlegen, Balken wegziehen |
| `26_11`, `79_93` | Milo hochheben und halten |
| `69_74` | Holz aufheben und ablegen |
| `79_28`, `79_38`, `79_72`, `82_05` | Hut aufsetzen, trinken, weinen, am Boden sitzen |

Eigene Arbeit ohne Vorlage: die Mundbewegungen (`pilot/src/speech.js` rechnet sie aus den Buchstaben der gezeigten Zeile), Blicke, Lidschläge, Stimmungen, Haltung der Arme mit Waffe, Bogen, Schild und Laterne, Milo in den Händen des Helden sowie Holzscheit und Fläschchen in der Hand.

Neu bauen: `CMU_MOCAP=<Ordner> python pilot/tools/build_motion.py`.
