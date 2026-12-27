# Kael Rabenmark (`pilot/assets/kael.glb`, `pilot/assets/ultra/kael.glb`)

Gebaut mit `pilot/tools/build_kael.py` und `pilot/tools/charlib.py`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0); aus MakeHuman und MPFB stammen ausschließlich Daten, kein Programmcode.

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Grundkörper `hm08` mit Formzielen (`targets`), Hilfsnetz und Gelenkpunkten | MakeHuman, https://github.com/makehumancommunity/makehuman (`makehuman/data`); freigegeben von Data Collection AB, Joel Palmius, Jonas Hauquier; Formziele ursprünglich von Manuel Bastioni | CC0 1.0 | Kopf, Mund, rechte Hand und Gesichtsausdrücke; Maß für Kleidung und Gelenke. Gesicht aus Formzielen selbst zusammengestellt, kein Vorbild |
| Knochengewichte des Standardskeletts | MakeHuman Plugin for Blender (MPFB2), https://github.com/makehumancommunity/mpfb2 (`src/mpfb/data`) | CC0 1.0 (nur die Daten) | auf die Knochen des Spiels umgerechnet |
| Hautbilder `middleage_caucasian_male_bare`, `old_caucasian_male_bare`, `young_caucasian_male2_bare` | MakeHuman, bezogen über das Paket `ara3d-data` 1.4.0 (https://www.npmjs.com/package/ara3d-data) | CC0 1.0 | gemischt und übermalt (Bartstoppeln, Augenringe, Narben, Schmutz, Kopfhaut) |
| Wimpern `eyelashes01`, Lage der Brauen `eyebrow010` | MakeHuman, über `ara3d-data` 1.4.0 | CC0 1.0 | Form der oberen Wimpern; Bilder von Wimpern und Brauen sind eigene Haarsträhnen |
| Stoff- und Lederscans `poly_wool_herringbone`, `rough_linen`, `ribbed_corduroy`, `brown_leather`, `fabric_leather_02` | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | umgefärbt; Mantel, Leinen, Hose, Leder und Abnutzung |

Nur für Prüfbilder, nicht im Spiel: Himmel `mud_road_puresky` (Poly Haven, CC0 1.0).

Eigene Arbeit: Schnitt und Faltenwurf von Mantel und Hose, Kragen, Halstuch, Gürtel, Tasche, Stiefel, Schulterplatte, Panzerhandschuh mit Runen, Schwert, Augen, Zähne, Zunge, alle Bemalung, Glut am Saum. Haare, Brauen und Stoppeln: eigene Strähnen, Haar für Haar erzeugt und gerendert (`charlib.hair_strands`), keine fremden Haarbilder. Stoffsimulation des Mantels (`pilot/src/cloth.js`), feine Poren- und Gewebemuster und die Lichtrechnung für Haut, Haar und Stoff (`pilot/src/realMaterials.js`): eigener Code.

Die Bewegungen stehen im eigenen Abschnitt „Bewegungen“; aus dem Paket `ara3d-data` stammen keine.
