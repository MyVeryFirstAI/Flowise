# Fahlwicht (`pilot/assets/wicht.glb`, feinere Fassung für Ultra: `pilot/assets/ultra/wicht.glb`)

Gebaut mit `pilot/tools/build_wicht.py` und `pilot/tools/charlib.py`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0); aus MakeHuman und MPFB stammen ausschließlich Daten, kein Programmcode.

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Grundkörper `hm08` mit Formzielen (`targets`), Hilfsnetz und Gelenkpunkten | MakeHuman, https://github.com/makehumancommunity/makehuman (`makehuman/data`); freigegeben von Data Collection AB, Joel Palmius, Jonas Hauquier; Formziele ursprünglich von Manuel Bastioni | CC0 1.0 | stark verformt (lange Arme, schmaler Schädel, krummer Rücken), dann unterteilt und selbst modelliert: Rippen, Schlüsselbeine, Sehnen, Augenhöhlen. Kein Vorbild |
| Knochengewichte des Standardskeletts | MakeHuman Plugin for Blender (MPFB2), https://github.com/makehumancommunity/mpfb2 (`src/mpfb/data`) | CC0 1.0 (nur die Daten) | auf die Knochen des Spiels umgerechnet |
| Hautbilder `old_caucasian_male_bare`, `middleage_caucasian_male_bare` | MakeHuman, bezogen über das Paket `ara3d-data` 1.4.0 (https://www.npmjs.com/package/ara3d-data) | CC0 1.0 | nur die Helligkeit von Falten und Poren; Farbe, Asche, Ruß und Risse selbst gemalt |
| Scans `dry_ground_01` (Haarrisse), `hessian_230` (Sackleinen), `rough_wood` (Stiel) | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | umgefärbt, verrußt, ausgefranst |

Nur für Prüfbilder, nicht im Spiel: Himmel `mud_road_puresky` (Poly Haven, CC0 1.0).

Eigene Arbeit: Anatomie und Gesicht, Krallen, Zähne, Augen, Risse mit kaltem Licht, Lumpen (Stoffsimulation, Risse, Fransen), Stricke, Löschhaken, Kerzenstummel, alle Bemalung.

Die Bewegungen stehen im eigenen Abschnitt „Bewegungen“; aus dem Paket `ara3d-data` stammen keine.
