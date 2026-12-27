# Quellen des Grafik-Piloten

Alle Scans, Körperdaten und Texturen der Ansicht „Realistisch“ sind gemeinfrei (CC0 1.0). Die Bewegungen beruhen auf der frei nutzbaren CMU Motion Capture Database (Nennung unten). Die Programmbibliothek three.js steht unter der MIT-Lizenz. Die Ansicht „Bisher“ ist das unveränderte Spiel.

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

Zusammengesetzt aus den Dateien in `pilot/credits/`.

## Kael Rabenmark (`pilot/assets/kael.glb`, `pilot/assets/ultra/kael.glb`)

Gebaut mit `pilot/tools/build_kael.py` und `pilot/tools/charlib.py`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0); aus MakeHuman und MPFB stammen ausschließlich Daten, kein Programmcode.

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Grundkörper `hm08` mit Formzielen (`targets`), Hilfsnetz und Gelenkpunkten | MakeHuman, https://github.com/makehumancommunity/makehuman (`makehuman/data`); freigegeben von Data Collection AB, Joel Palmius, Jonas Hauquier; Formziele ursprünglich von Manuel Bastioni | CC0 1.0 | Kopf, Mund, rechte Hand und Gesichtsausdrücke; Maß für Kleidung und Gelenke. Gesicht aus Formzielen selbst zusammengestellt, kein Vorbild |
| Knochengewichte des Standardskeletts | MakeHuman Plugin for Blender (MPFB2), https://github.com/makehumancommunity/mpfb2 (`src/mpfb/data`) | CC0 1.0 (nur die Daten) | auf die Knochen des Spiels umgerechnet |
| Hautbilder `middleage_caucasian_male_bare`, `old_caucasian_male_bare`, `young_caucasian_male2_bare` | MakeHuman, bezogen über das Paket `ara3d-data` 1.4.0 (https://www.npmjs.com/package/ara3d-data) | CC0 1.0 | gemischt und übermalt (Bartstoppeln, Augenringe, Narben, Schmutz, Kopfhaut) |
| Wimpern `eyelashes01`, Lage der Brauen `eyebrow010` | MakeHuman, über `ara3d-data` 1.4.0 | CC0 1.0 | Form der oberen Wimpern; Bilder von Wimpern und Brauen sind eigene Haarsträhnen |
| Stoff- und Lederscans `poly_wool_herringbone`, `rough_linen`, `ribbed_corduroy`, `brown_leather`, `fabric_leather_02` | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | umgefärbt; Mantel, Leinen, Hose, Leder und Abnutzung |

Nur für Prüfbilder, nicht im Spiel: Himmel `mud_road_puresky` (Poly Haven, CC0 1.0).

Eigene Arbeit: Schnitt und Faltenwurf von Mantel und Hose, Kragen, Halstuch, Gürtel, Tasche, Stiefel, Schulterplatte, Panzerhandschuh mit Runen, Schwert, Augen, alle Bemalung, Glut am Saum. Haare, Brauen und Stoppeln: eigene Strähnen, Haar für Haar erzeugt und gerendert (`charlib.hair_strands`), keine fremden Haarbilder. Stoffsimulation des Mantels (`pilot/src/cloth.js`), feine Poren- und Gewebemuster und die Lichtrechnung für Haut, Haar und Stoff (`pilot/src/realMaterials.js`): eigener Code.

Die Bewegungen stehen im eigenen Abschnitt „Bewegungen“; aus dem Paket `ara3d-data` stammen keine.

## Milo Distelkamm (`pilot/assets/milo.glb`, feinere Fassung für Ultra: `pilot/assets/ultra/milo.glb`)

Gebaut mit `pilot/tools/build_milo.py` und `pilot/tools/charlib.py`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0); aus MakeHuman und MPFB stammen ausschließlich Daten, kein Programmcode.

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Grundkörper `hm08` mit Formzielen (`targets`), Hilfsnetz und Gelenkpunkten | MakeHuman, https://github.com/makehumancommunity/makehuman (`makehuman/data`); freigegeben von Data Collection AB, Joel Palmius, Jonas Hauquier; Formziele ursprünglich von Manuel Bastioni | CC0 1.0 | Kopf, Mund, Hände, Unterarme, Unterschenkel, Füße und Gesichtsausdrücke; Maß für Kleidung und Gelenke. Gesicht selbst aus Formzielen zusammengestellt, kein Vorbild; Körper je Knochen auf Halblingsmaße gestaucht |
| Knochengewichte des Standardskeletts | MakeHuman Plugin for Blender (MPFB2), https://github.com/makehumancommunity/mpfb2 (`src/mpfb/data`) | CC0 1.0 (nur die Daten) | auf die Knochen des Spiels umgerechnet |
| Hautbilder `middleage_caucasian_male_bare`, `old_caucasian_male_bare`, `young_caucasian_male2_bare` | MakeHuman, bezogen über das Paket `ara3d-data` 1.4.0 (https://www.npmjs.com/package/ara3d-data) | CC0 1.0 | gemischt und übermalt (Lachfalten, Bart, Körperhaar, Schmutz, Kopfhaut) |
| Wimpern `eyelashes01`, Lage der Brauen `eyebrow010` | MakeHuman, über `ara3d-data` 1.4.0 | CC0 1.0 | obere Wimpern; Brauen Haar für Haar neu gemalt |
| Stoff- und Lederscans `poly_wool_herringbone`, `rough_linen`, `ribbed_corduroy`, `hessian_230`, `denim_fabric`, `brown_leather`, `fabric_leather_02` | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | umgefärbt; Hemd, Weste, Hose, Umhang, Flicken, Leder und Abnutzung |

Nur für Prüfbilder, nicht im Spiel: Himmel `mud_road_puresky` (Poly Haven, CC0 1.0).

Eigene Arbeit: Schnitt und Faltenwurf aller Kleider, Strickschal, Flicken und Nähte, Gürtel, Tasche, Bandelier mit Ölfläschchen, Distel, Wadenwickel, Zwiebellampe mit Glas, Flamme und Glut, Augen, Zähne und Zunge, Haare und Bart aus selbst gezeichneten und berechneten Strähnen, alle Bemalung.

Die Bewegungen stehen im eigenen Abschnitt „Bewegungen“; aus dem Paket `ara3d-data` stammen keine.

## Fahlwicht (`pilot/assets/wicht.glb`, feinere Fassung für Ultra: `pilot/assets/ultra/wicht.glb`)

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

## Bewegungen der realistischen Ansicht (`pilot/assets/motion.bin`, `motion.json`)

Alle Bewegungen beruhen auf Aufnahmen der **CMU Graphics Lab Motion Capture Database** (http://mocap.cs.cmu.edu). Sie ist ohne Einschränkung frei, auch für kommerzielle Vorhaben („free for use in research and commercial projects worldwide“). Gewünschte Nennung:

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

Gelesen wurde die BVH-Fassung von Bruce Hahne (cgspeed.com, 2010), die er ohne weitere Bedingungen freigegeben hat. `pilot/tools/build_motion.py` überträgt die Aufnahmen auf unsere Skelette, schneidet sie, schließt Schleifen, legt sie auf die Zeitpunkte des Spiels und packt sie klein. Im Spiel verändert `pilot/src/motion.js` sie weiter (Mischung, Schrittweite, Standfüße, Schwertweg).

| Aufnahme | Bewegung im Spiel |
| --- | --- |
| `77_02` | Kael und Milo: ruhiges Stehen |
| `140_07` | Kael: Bereitschaft vor dem Feind |
| `16_15`, `16_22`, `16_36`, `35_22` | Gehen, zügiges Gehen, Traben, Laufen |
| `143_39`, `143_40` | rückwärts und seitwärts |
| `02_07`, `02_08` | drei Schwerthiebe, Hieb des Fahlwichts |
| `79_01` | schwerer Schlag |
| `127_23` | Rolle, rückwärts gelesen der Sprung zurück |
| `90_18` | Kaels Sturz |
| `77_05`, `77_09`, `77_10`, `77_28`, `77_30`, `77_31` | Milo: Umsehen, Kauern, Huschen, vorsichtiges Gehen und Schleichen |
| `139_17` | Milo auf den Knien |
| `140_06`, `136_10`, `127_30` | Fahlwicht: Lauern, Schleichen, geducktes Laufen |
| `140_01` (rückwärts gelesen) | Fahlwicht: Zusammenbrechen |

Blocken, Zaubern, Werfen, Treffer und Taumeln folgen weiterhin den eigenen Posen des Spiels; darüber liegen Atem, Gewicht, Blick und Stoß aus eigener Berechnung.

## Welt der realistischen Ansicht (`pilot/assets/world/`, `pilot/assets/ultra/world*`)

Alle Scans stammen von Poly Haven (https://polyhaven.com) und stehen unter CC0 1.0 (gemeinfrei); bezogen über den Spiegel https://github.com/zuujis-cc0 (`polyhaven-*`-Archive), jeweils die Fassung mit 1k- oder 2k-Texturen. Die Dateien im Spiel sind daraus abgeleitet: verkleinert, farblich angepasst, neu ausgeleuchtet oder zusammengesetzt mit `pilot/tools/build_world.py`.

| Datei im Spiel | Quelle (Poly Haven, CC0 1.0) | Was daraus wurde |
| --- | --- | --- |
| `g0` | `forrest_ground_01` | Wiesen- und Waldboden |
| `g1` | `forest_leaves_02` | Laubboden unter den Bäumen |
| `g2` | `forest_ground_04` | ausgetretener Weg |
| `g3` | `mud_forest` | Schlamm und Pfützenrand |
| `g4` | `marble_cliff_03` | Felswand |
| `s0` | `medieval_blocks_05` | Mauerwerk von Haussockel, Kamin und Brunnen |
| `s1` | `mossy_stone_wall` (auch Höhenkarte) | Feldsteinmauer |
| `s2` | `rough_wood` | Balken, Zäune, Wegweiser |
| `s3` | `weathered_brown_planks` | Türen, Läden, Kisten |
| `s4` | `riet_01` | Strohdach |
| `s5` | `grass_path_3` (nur die Körnung) | Kalkputz |
| `r0`, `ultra/world_r0`, Formen `cliff*` in `world.glb` | `coastal_cliff_02` | Felswände mit Überhängen |
| `r1`, `r2`, `ultra/world_r1`, `ultra/world_r2`, Formen `face*` | `rock_face_01`, `rock_face_02` | Felsvorsprünge |
| `r3`, `ultra/world_r3`, Formen `bould*` | `rock_moss_set_01` | große Felsblöcke |
| `s6`, Steine in `world.glb` | `rock_moss_set_02` | bemooste Steine |
| `s7`, Formen in `world.glb` | `wine_barrel_01`, `tree_stump_01`, `dead_tree_trunk_02`, `boulder_01` | Fässer, Baumstümpfe, toter Stamm; Steinbild |
| `s8` | `island_tree_02` (Rinde) | Rinde der Laubbäume, Brennholz |
| `s9` | `fir_tree_01` (Rinde) | Rinde der Fichten |
| `plants.webp` | `grass_medium_01`, `grass_medium_02`, `grass_bermuda_01`, `celandine_01`, `flower_heliophila`, `dandelion_01`, `weed_plant_02`, `shrub_02`, `shrub_03`, `shrub_04`, `fern_02`, `dry_branches_medium_01`, dazu Zweige der Bäume | Bilder von Grasbüscheln, Klee, Blumen, Nesseln, Kräutern, Sträuchern, Farnwedel, Efeu, Laub, Reisig und Zweigen |
| `forest.webp`, `forest_n.jpg`, Bäume in `world.glb` und `ultra/world.glb` | `fir_tree_01`, `tree_small_02`, `island_tree_01`, `island_tree_02` | Bäume in vier Stufen (ganz nah, nah, mittel, Bild) |
| `sky.webp` | `belfast_sunset_puresky` (HDRI, 2k) | Abendhimmel, Spiegelungen |

Häuser, Brunnen, Zäune, Wegweiser, Kisten, Feuerstelle, Laternen, Wagenrad, Rechen, Grashalme (ganz nah), Vögel, Rauch, Mauerform und die Hügel am Horizont sind eigene Modelle beziehungsweise eigene Berechnung (`pilot/tools/world_models.py`, `pilot/src/worldMaterials.js`).

Urheber der Scans (Nennung freiwillig, CC0 verlangt sie nicht): `belfast_sunset_puresky` Dimitrios Savva, Greg Zaal, Jarod Guest; `boulder_01` Rico Cilliers; `celandine_01` Rico Cilliers, Rob Tuytel; `coastal_cliff_02` Rob Tuytel; `dandelion_01` Rico Cilliers, Rob Tuytel; `dead_tree_trunk_02` Jenelle van Heerden, Rico Cilliers; `dry_branches_medium_01` Rico Cilliers; `fern_02` Rico Cilliers, Rob Tuytel; `fir_tree_01` Rico Cilliers, Rob Tuytel; `flower_heliophila` Jenelle van Heerden; `forest_ground_04` Rico Cilliers, Rob Tuytel; `forest_leaves_02` Rob Tuytel; `forrest_ground_01` Rob Tuytel; `grass_bermuda_01` Rico Cilliers; `grass_medium_01` Rico Cilliers, Rob Tuytel; `grass_medium_02` Rico Cilliers; `grass_path_3` Rob Tuytel; `island_tree_01` Rico Cilliers, Rob Tuytel; `island_tree_02` Rico Cilliers, Rob Tuytel; `marble_cliff_03` Amal Kumar; `medieval_blocks_05` Rob Tuytel; `mossy_stone_wall` Amal Kumar; `mud_forest` eye-candy.xyz; `riet_01` Rob Tuytel; `rock_face_01` Dario Barresi; `rock_face_02` Dario Barresi, Rico Cilliers; `rock_moss_set_01` Kless Gyzen; `rock_moss_set_02` Kless Gyzen; `rough_wood` Rob Tuytel; `shrub_02` Rico Cilliers; `shrub_03` Rico Cilliers; `shrub_04` Rico Cilliers; `tree_small_02` Rico Cilliers; `tree_stump_01` Rob Tuytel; `weathered_brown_planks` Dimitrios Savva, Rico Cilliers; `weed_plant_02` Rico Cilliers, Rob Tuytel; `wine_barrel_01` James Ray Cock.

## Effekte (`pilot/assets/fx`)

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

## Laufzeit des Grafik-Piloten

| Was | Quelle | Lizenz |
| --- | --- | --- |
| three.js r188 (`vendor/three.min.js`, gemeinsam mit dem Spiel) | https://threejs.org, Copyright 2010-2026 three.js authors | MIT |
| `pilot/vendor/GLTFLoader.js` mit `toTrianglesDrawMode` und `clone` aus den three.js-Beispielen (`examples/jsm`) | https://github.com/mrdoob/three.js, Copyright 2010-2026 three.js authors | MIT |

Licht- und Bildrechnung (`post.js`, `light.js`), Stoffphysik (`cloth.js`), Fußstellung und Mischung der Bewegungen (`motion.js`), Effekte (`effects.js`) und Materialien der realistischen Ansicht sind eigener Code.
