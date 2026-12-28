# Wichtschamane, Irrlicht und Kampfeffekte im Flüsterwald (`pilot/assets/schamane.glb`, feinere Fassung für Ultra: `pilot/assets/ultra/schamane.glb`)

Gebaut mit `pilot/tools/build_wicht.py schamane` (`pilot/tools/foe_schamane.py`, `foe_gear.py`, `charlib.py`). Es kam keine neue fremde Quelle hinzu: Körper, Haut und Stoff sind die des Fahlwichts (siehe dessen Abschnitt; alles CC0 1.0), die Bilder von Haut und Lumpen werden zur Laufzeit aus `pilot/assets/wicht.glb` geliehen.

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Körper, Haut, Lumpen | Fahlwicht dieses Projekts, darin MakeHuman/MPFB2 (nur Daten) und Poly Haven | CC0 1.0 | auf ein krummeres Skelett gezogen, neu abgetastet, längere Lumpen und Umhang |

Eigene Arbeit: Kapuze, Laternenmaske, Wurzelkranz, Federn, Rabenschädel und Knochenschmuck, Kette mit Löschhütchen, Stab aus verkohlter Wurzel mit kalter Glut, alle Bemalung des Zubehörs.

Das Irrlicht (`pilot/src/realWisp.js`) und die Effekte (`pilot/src/effectsForest.js`) sind reiner eigener Programmcode ohne Dateien; sie verwenden die Bilder in `pilot/assets/fx` (siehe Abschnitt der Effekte).
