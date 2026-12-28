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

Eigene Arbeit: Schnitt und Faltenwurf von Mantel und Hose, Kragen, Halstuch, Gürtel, Tasche, Stiefel, Schulterplatte, Panzerhandschuh mit Runen, Schwert, Augen, Zähne, Zunge, alle Bemalung, Glut am Saum. Haare, Brauen und Stoppeln: eigene Strähnen, Haar für Haar erzeugt und gerendert (`charlib.hair_strands`), keine fremden Haarbilder. Stoffsimulation des Mantels (`pilot/src/cloth.js`), feine Poren- und Gewebemuster und die Lichtrechnung für Haut, Haar und Stoff (`pilot/src/realMaterials.js`): eigener Code.

Die Bewegungen stehen im eigenen Abschnitt „Bewegungen“; aus dem Paket `ara3d-data` stammen keine.

## Sylwen Nachtlaub (`pilot/assets/sylwen.glb`, `pilot/assets/ultra/sylwen.glb`)

Gebaut mit `pilot/tools/build_sylwen.py` und `pilot/tools/charlib.py`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0); aus MakeHuman und MPFB stammen ausschließlich Daten, kein Programmcode.

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Grundkörper `hm08` mit Formzielen (`targets`), Hilfsnetz und Gelenkpunkten | MakeHuman, https://github.com/makehumancommunity/makehuman (`makehuman/data`); freigegeben von Data Collection AB, Joel Palmius, Jonas Hauquier; Formziele ursprünglich von Manuel Bastioni | CC0 1.0 | Kopf, Mund, Hände und Gesichtsausdrücke; Maß für Kleidung und Gelenke. Gesicht aus Formzielen selbst zusammengestellt, kein Vorbild; die langen Ohren sind selbst verformt |
| Knochengewichte des Standardskeletts | MakeHuman Plugin for Blender (MPFB2), https://github.com/makehumancommunity/mpfb2 (`src/mpfb/data`) | CC0 1.0 (nur die Daten) | auf die Knochen des Spiels umgerechnet |
| Hautbilder `middleage_african_female_bare`, `middleage_asian_female_bare`, `old_asian_female_bare`, `middleage_caucasian_female_bare`, Mundraum `middleage_caucasian_male_bare` | MakeHuman, bezogen über das Paket `ara3d-data` 1.4.0 (https://www.npmjs.com/package/ara3d-data) | CC0 1.0 | nur die Zeichnung der Haut, gemischt, auf ein eigenes Braun gestimmt und übermalt (Sommersprossen, müde Augen, Narbe, Schmutz, Kopfhaut) |
| Wimpern `eyelashes01`, Lage der Brauen `eyebrow006` | MakeHuman, über `ara3d-data` 1.4.0 | CC0 1.0 | obere Wimpern; die Brauen sind eigene Haarsträhnen |
| Stoff- und Lederscans `poly_wool_herringbone`, `rough_linen`, `ribbed_corduroy`, `brown_leather`, `fabric_leather_02` | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | umgefärbt; Umhänge, Hemd, Hose, Leder und Abnutzung |

Eigene Arbeit: Schnitt und Faltenwurf von Hemd, Hose, Weste, Rock und den zwei Umhängen, Kapuze, Blattumhang, Gürtel, Tasche, Stiefel, Armschienen, Köcher, Pfeile, Bogen mit Laternenglas, Brosche, Zopf mit Ringen, Augen, Zähne, Zunge, alle Bemalung und Prägung. Haare: eigene Strähnen, Haar für Haar erzeugt und gerendert (`charlib.hair_strands`), keine fremden Haarbilder.

## Hilka Erzhand (`pilot/assets/hilka.glb`, feinere Fassung für Ultra: `pilot/assets/ultra/hilka.glb`)

Gebaut mit `pilot/tools/build_hilka.py` und `pilot/tools/charlib.py`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0); aus MakeHuman und MPFB stammen ausschließlich Daten, kein Programmcode.

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Grundkörper `hm08` mit Formzielen (`targets`), Hilfsnetz und Gelenkpunkten | MakeHuman, https://github.com/makehumancommunity/makehuman (`makehuman/data`); freigegeben von Data Collection AB, Joel Palmius, Jonas Hauquier; Formziele ursprünglich von Manuel Bastioni | CC0 1.0 | Kopf, Mund, Hals, Hände und Gesichtsausdrücke; Maß für Kleidung, Rüstung und Gelenke. Gesicht aus Formzielen selbst zusammengestellt, kein Vorbild; Körper je Knochen auf Zwergenmaße gebracht |
| Knochengewichte des Standardskeletts | MakeHuman Plugin for Blender (MPFB2), https://github.com/makehumancommunity/mpfb2 (`src/mpfb/data`) | CC0 1.0 (nur die Daten) | auf die Knochen des Spiels umgerechnet |
| Hautbilder `middleage_caucasian_female_bare`, `old_caucasian_female_bare`, `young_caucasian_female_bare` | MakeHuman, bezogen über das Paket `ara3d-data` 1.4.0 (https://www.npmjs.com/package/ara3d-data) | CC0 1.0 | gemischt und übermalt (Lachfalten, Sommersprossen, Funkennarben, Ruß, Kopfhaut mit Scheitel) |
| Wimpern `eyelashes02`, Lage der Brauen `eyebrow008` | MakeHuman, über `ara3d-data` 1.4.0 | CC0 1.0 | obere Wimpern; Brauen Haar für Haar neu gemalt und als eigene Strähnen |
| Stoff-, Leder- und Holzscans `caban`, `rough_linen`, `brown_leather`, `fabric_leather_02`, `rough_wood`, `weathered_brown_planks` | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | umgefärbt; Steppmantel, Rock, Hose, Leder, Axtstiel, Schildbretter |

Nur für Prüfbilder, nicht im Spiel: Himmel `mud_road_puresky` (Poly Haven, CC0 1.0).

Eigene Arbeit: Schnitt, Steppung und Faltenwurf der Kleider, Plattenschürze, Schulterstücke, Armschienen, Beinschienen, Stiefel, Gürtel, Bartaxt, Rundschild, Stirnreif mit Stein, alle Runenzeichen, Zöpfe und Haare aus selbst berechneten Strähnen, Augen, Zähne und Zunge, alle Bemalung.

## Milo Distelkamm (`pilot/assets/milo.glb`, feinere Fassung für Ultra: `pilot/assets/ultra/milo.glb`)

Gebaut mit `pilot/tools/build_milo.py` und `pilot/tools/charlib.py`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0); aus MakeHuman und MPFB stammen ausschließlich Daten, kein Programmcode.

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Grundkörper `hm08` mit Formzielen (`targets`), Hilfsnetz und Gelenkpunkten | MakeHuman, https://github.com/makehumancommunity/makehuman (`makehuman/data`); freigegeben von Data Collection AB, Joel Palmius, Jonas Hauquier; Formziele ursprünglich von Manuel Bastioni | CC0 1.0 | Kopf, Mund, Hände, Unterarme, Unterschenkel, Füße und Gesichtsausdrücke; Maß für Kleidung und Gelenke. Gesicht selbst aus Formzielen zusammengestellt, kein Vorbild; Körper je Knochen auf Halblingsmaße gestaucht |
| Knochengewichte des Standardskeletts | MakeHuman Plugin for Blender (MPFB2), https://github.com/makehumancommunity/mpfb2 (`src/mpfb/data`) | CC0 1.0 (nur die Daten) | auf die Knochen des Spiels umgerechnet |
| Hautbilder `middleage_caucasian_male_bare`, `old_caucasian_male_bare`, `young_caucasian_male2_bare` | MakeHuman, bezogen über das Paket `ara3d-data` 1.4.0 (https://www.npmjs.com/package/ara3d-data) | CC0 1.0 | gemischt und übermalt (Lachfalten, Bart, Körperhaar, Schmutz, Kopfhaut) |
| Wimpern `eyelashes01`, Lage der Brauen `eyebrow010` | MakeHuman, über `ara3d-data` 1.4.0 | CC0 1.0 | obere Wimpern; Brauen neu gemalt, darüber eigene Haarstreifen |
| Stoff- und Lederscans `poly_wool_herringbone`, `rough_linen`, `ribbed_corduroy`, `hessian_230`, `denim_fabric`, `brown_leather`, `fabric_leather_02` | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | umgefärbt; Hemd, Weste, Hose, Umhang, Flicken, Leder und Abnutzung |

Nur für Prüfbilder, nicht im Spiel: Himmel `mud_road_puresky` (Poly Haven, CC0 1.0).

Eigene Arbeit: Schnitt und Faltenwurf aller Kleider, Strickschal, Flicken und Nähte, Gürtel, Tasche, Bandelier mit Ölfläschchen, Distel, Wadenwickel, Zwiebellampe mit Glas, Flamme und Glut (unbrennend: rußiges Glas, tote Kohle), Augen, Zähne und Zunge, Haare und Bart aus selbst gezeichneten und berechneten Strähnen, alle Bemalung.

Die Bewegungen stehen im eigenen Abschnitt „Bewegungen“; aus dem Paket `ara3d-data` stammen keine.

## Die Leute von Distelgrund (`pilot/assets/henna.glb`, `veit.glb`, `grete.glb`, `jost.glb`) und Veits Hut (`pilot/assets/things.glb`)

Gebaut mit `pilot/tools/build_dorf.py`, `pilot/tools/build_dorf_things.py` und `pilot/tools/charlib.py`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0); aus MakeHuman und MPFB stammen ausschließlich Daten, kein Programmcode.

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Grundkörper `hm08` mit Formzielen (`targets`), Hilfsnetz und Gelenkpunkten | MakeHuman, https://github.com/makehumancommunity/makehuman (`makehuman/data`); freigegeben von Data Collection AB, Joel Palmius, Jonas Hauquier; Formziele ursprünglich von Manuel Bastioni | CC0 1.0 | Köpfe, Münder, Hälse, Hände und Gesichtsausdrücke; Maß für Kleidung, Stiefel und Gelenke. Vier Gesichter aus Formzielen selbst zusammengestellt, kein Vorbild |
| Knochengewichte des Standardskeletts | MakeHuman Plugin for Blender (MPFB2), https://github.com/makehumancommunity/mpfb2 (`src/mpfb/data`) | CC0 1.0 (nur die Daten) | auf die Knochen des Spiels umgerechnet |
| Hautbilder `middleage_caucasian_female_bare`, `old_caucasian_female_bare`, `young_caucasian_female_bare`, `middleage_caucasian_male_bare`, `old_caucasian_male_bare`, `young_caucasian_male2_bare` | MakeHuman, bezogen über das Paket `ara3d-data` 1.4.0 (https://www.npmjs.com/package/ara3d-data) | CC0 1.0 | je Person anders gemischt und übermalt (Falten, Altersflecken, Stoppeln, Brandstellen, Mehl, Erde, Asche, Kopfhaut) |
| Wimpern `eyelashes02`, Lage der Brauen `eyebrow008` und `eyebrow010` | MakeHuman, über `ara3d-data` 1.4.0 | CC0 1.0 | obere Wimpern; Brauen neu gemalt und als eigene Strähnen |
| Stoff- und Lederscans `caban`, `rough_linen`, `ribbed_corduroy`, `hessian_230`, `poly_wool_herringbone`, `brown_leather`, `fabric_leather_02` | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | umgefärbt; Kleider, Kittel, Schürzen, Tücher, Flicken, Weste, Stiefel, Riemen, Hutband |

Nur für Prüfbilder, nicht im Spiel: Himmel `mud_road_puresky` (Poly Haven, CC0 1.0).

Eigene Arbeit: Schnitt und Faltenwurf aller Kleider, Schultertuch, Umhang, Kopftuch, Flicken und Nähte, Stiefel, Gürtel, Schlüsselbund, Schließen, Haare, Flechtkranz, Schnurrbart und Bartstoppeln aus selbst berechneten Strähnen, Augen, Zähne und Zunge, Filzhut mit Docht, Dochtschere, alle Bemalung.

## Fahlwicht, Speerwicht, Knochenknacker (`pilot/assets/{wicht,speerwicht,knacker}.glb` und dieselben Namen in `ultra/`)

Ergänzt `wicht.md` (Körper und Bilder des Fahlwichts).

- **Speerwicht**: dieselbe eigene Skulptur wie der Fahlwicht, auf andere Knochen gezogen (`warp()` in `pilot/tools/build_wicht.py`), mit eigener Ausrüstung. Er benutzt die Bilder aus `wicht.glb`.
- **Knochenknacker**: vollständig eigene Arbeit. Seine Form entsteht aus gerechneten Körpern (gedrehte Gefäße, Kugeln, Kapseln), die in Scherben zerlegt und wieder zusammengesetzt werden (`pilot/tools/build_knacker.py`). Kein Körpermodell, kein Scan.
- **Ausrüstung** (Laternen, Ketten, Speer, Krone, Töpfe, Laternenpfahl): eigene Arbeit, `pilot/tools/foe_gear.py`. Alle Farben, Glanz- und Tiefenbilder dafür sind gerechnet.
- **Wirkungen im Spiel** (`pilot/src/effectsFoes.js`, `foes.js`): eigene Arbeit, keine Vorlagen.

Neu bauen: `python -I -B pilot/tools/build_wicht.py`, danach dasselbe mit `ultra`; `build_knacker.py` ebenso (erst ohne, dann mit `ultra`).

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

## Welt der realistischen Ansicht (`pilot/assets/world/`, `pilot/assets/ultra/world*`)

Alle Scans stammen von Poly Haven (https://polyhaven.com) und stehen unter CC0 1.0 (gemeinfrei); bezogen über den Spiegel https://github.com/zuujis-cc0 (`polyhaven-*`-Archive), jeweils die Fassung mit 1k- oder 2k-Texturen. Die Dateien im Spiel sind daraus abgeleitet: verkleinert, farblich angepasst, neu ausgeleuchtet oder zusammengesetzt mit `pilot/tools/build_world.py`.

| Datei im Spiel | Quelle (Poly Haven, CC0 1.0) | Was daraus wurde |
| --- | --- | --- |
| `g0` | `forrest_ground_01` | Wiesen- und Waldboden |
| `g1` | `forest_leaves_02` | Laubboden unter den Bäumen |
| `g2` | `forest_ground_04` | ausgetretener Weg |
| `g3` | `mud_forest` | Schlamm und Pfützenrand |
| `g4` | `marble_cliff_03` | Felswand |
| `g5` | `mossy_cobblestone` | abgetretenes Pflaster des Dorfplatzes |
| `g6` | `ganges_river_pebbles` | Bachbett |
| `g7` | `forest_leaves_04` | Boden des Stoppelfelds |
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
| `s17` | `pine_bark` | Rinde der Kiefern |
| `plants.webp` | `grass_medium_01`, `grass_medium_02`, `grass_bermuda_01`, `celandine_01`, `flower_heliophila`, `dandelion_01`, `weed_plant_02`, `shrub_02`, `shrub_03`, `shrub_04`, `fern_02`, `dry_branches_medium_01`, dazu Zweige der Bäume | Bilder von Grasbüscheln, Klee, Blumen, Nesseln, Kräutern, Sträuchern, Farnwedel, Efeu, Laub, Reisig und Zweigen |
| `forest.webp`, `forest_n.jpg`, Bäume in `world.glb` und `ultra/world.glb` | `fir_tree_01`, `tree_small_02`, `island_tree_01`, `island_tree_02` | Bäume in vier Stufen (ganz nah, nah, mittel, Bild) |
| `sky.webp` | `belfast_sunset_puresky` (HDRI, 2k) | Abendhimmel, Spiegelungen |
| `sky_grey.webp` | `overcast_soil_puresky` (HDRI) | grauer Himmel am Anfang des Kapitels |
| `sky_clear.webp` | `rosendal_park_sunset_puresky` (HDRI) | klarer Himmel am Ende des Kapitels |

`yard.glb` (nur für die kleine Probeseite `pilot.html`: zwei Häuser, Brunnen, Feuerstelle, Mauerstücke, Efeu) enthält eigene Modelle mit den Bildern dieser Tabelle.

Birke, Weide, Apfelbaum und Kiefer (Wuchs, Blätter, Nadeln, Birkenrinde `s16`) sind eigene Berechnung (`pilot/tools/world_grow.py`), ebenso Weidenzweige, Schilf, Rohrkolben, Seerosen, Heidekraut, Stoppeln, Heu und Wiesenblumen (`pilot/tools/world_extra.py`); an den Stämmen von Weide und Apfelbaum und an den Zweigen liegt die Rinde von `island_tree_02`.

Häuser, Brunnen, Zäune, Wegweiser, Kisten, Feuerstelle, Laternen, Wagenrad, Rechen, Grashalme (ganz nah), Vögel, Rauch, Mauerform und die Hügel am Horizont sind eigene Modelle beziehungsweise eigene Berechnung (`pilot/tools/world_models.py`, `pilot/src/worldMaterials.js`).

Urheber der Scans (Nennung freiwillig, CC0 verlangt sie nicht): `belfast_sunset_puresky` Dimitrios Savva, Greg Zaal, Jarod Guest; `boulder_01` Rico Cilliers; `celandine_01` Rico Cilliers, Rob Tuytel; `coastal_cliff_02` Rob Tuytel; `dandelion_01` Rico Cilliers, Rob Tuytel; `dead_tree_trunk_02` Jenelle van Heerden, Rico Cilliers; `dry_branches_medium_01` Rico Cilliers; `fern_02` Rico Cilliers, Rob Tuytel; `fir_tree_01` Rico Cilliers, Rob Tuytel; `flower_heliophila` Jenelle van Heerden; `forest_ground_04` Rico Cilliers, Rob Tuytel; `forest_leaves_02` Rob Tuytel; `forest_leaves_04` Rob Tuytel; `forrest_ground_01` Rob Tuytel; `ganges_river_pebbles` Amal Kumar; `grass_bermuda_01` Rico Cilliers; `grass_medium_01` Rico Cilliers, Rob Tuytel; `grass_medium_02` Rico Cilliers; `grass_path_3` Rob Tuytel; `island_tree_01` Rico Cilliers, Rob Tuytel; `island_tree_02` Rico Cilliers, Rob Tuytel; `marble_cliff_03` Amal Kumar; `medieval_blocks_05` Rob Tuytel; `mossy_cobblestone` Sơn Nguyễn; `mossy_stone_wall` Amal Kumar; `mud_forest` eye-candy.xyz; `overcast_soil_puresky` Jarod Guest, Sergej Majboroda; `pine_bark` Dimitrios Savva; `riet_01` Rob Tuytel; `rock_face_01` Dario Barresi; `rock_face_02` Dario Barresi, Rico Cilliers; `rock_moss_set_01` Kless Gyzen; `rock_moss_set_02` Kless Gyzen; `rosendal_park_sunset_puresky` Dimitrios Savva, Jarod Guest; `rough_wood` Rob Tuytel; `shrub_02` Rico Cilliers; `shrub_03` Rico Cilliers; `shrub_04` Rico Cilliers; `tree_small_02` Rico Cilliers; `tree_stump_01` Rob Tuytel; `weathered_brown_planks` Dimitrios Savva, Rico Cilliers; `weed_plant_02` Rico Cilliers, Rob Tuytel; `wine_barrel_01` James Ray Cock.

## Bauten des ersten Kapitels (`pilot/assets/world/village.glb`, Bildschichten `s10`–`s12`)

Gebaut mit `pilot/tools/world_village.py` (dazu `world_mesh.py`, `world_models.py`, `world_tex.py`, `world_common.py`), gezeichnet von `pilot/src/worldVillage.js`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0).

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Scan `old_stone_wall` | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | `s10`: altes Mauerwerk des Lampenhauses, entfärbt, Fugen verschmutzt, Flechten und Moos ergänzt |
| Scan `rough_wood` | Poly Haven, über denselben Spiegel | CC0 1.0 | `s11`: einzeln ausgeschnittene, gespaltene Schindeln, eigene Anordnung, Höhen und Schatten |
| Scan `rough_linen` | Poly Haven, über denselben Spiegel | CC0 1.0 | `s12`: Gewebe von Leinen und Fahnen |

Die Schichten `s0`–`s9` stehen im Abschnitt der Landschaft.

Eigene Arbeit: alle Gebäude und Dinge (Häuser, Hütte, Scheune, Windmühle, Lampenhaus, großes Leuchtfeuer, Brücke, Mauer, Palisade, Marktstände, Girlanden, Papierlaternen, Fahnen, Laternenwächter-Statue, Grabsteine, Säulen), Fahnenbild mit Flamme im Ring, eingeritzte Zeichen, Jahresringe, Seil, Korb, Eisen, Papier, verkohltes Holz, Wachstuch; Licht der Fenster, Asche, Stoffbewegung.

## Dinge des ersten Kapitels (`pilot/assets/world/objects.glb`, `blaze.webp`, `blaze_v.png`, Bildschichten `s13`–`s15`)

Gebaut mit `pilot/tools/world_objects.py` (dazu `world_mesh.py`, `world_models.py`, `world_tex.py`, `world_common.py`, für den Feuerfilm der Rechner aus `build_fx.py`), gezeichnet von `pilot/src/worldObjects.js`, `worldBlaze.js`, `worldShots.js`, `worldSigns.js`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0).

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Scan `treasure_chest` | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | beide Truhen: vereinfacht, Kasten und Deckel getrennt, innen neu gebaut; Teil von `s14` |
| Scan `wicker_basket_02` | Poly Haven, über denselben Spiegel | CC0 1.0 | Korb an Karren und Sperre; Teil von `s14` |
| Scan `hessian_230` | Poly Haven, über denselben Spiegel | CC0 1.0 | Teil von `s14`: Gewebe der Wagenplane, Falten und Flecken ergänzt |
| – | eigene Rechnung | – | Heu: gezeichnete Halme, Teil von `s14` |
| Scan `mossy_rock` | Poly Haven, über denselben Spiegel | CC0 1.0 | `s15`: Flechtenstein der Runensteine und Sockel |
| Scan `rock_moss_set_02` | Poly Haven, über denselben Spiegel | CC0 1.0 | Steine um das Festfeuer und am Fuß der Runensteine |
| Scan `wine_barrel_01` | Poly Haven, über denselben Spiegel | CC0 1.0 | Fass auf Karren und in der Sperre |

Eigene Arbeit: Schmiedeeisen `s13`, Tore mit Torhaus, Hebel, Feuerschalen, Messingschale, Festfeuer, Sperre aus Balken, Karren, Heuhaufen, Runensteine mit eingeritzten Zeichen, Boot, Kessel, Holzstapel, Pfeil, Speer, Axt, Schleuderstein, Dornenranke, Münzen, brennendes Holz; der Film des großen Feuers (eigene Strömungsrechnung, 40 Bilder mit Bewegungsbildern); Glut, Funken, Rauch, Bodenzeichen und Zielzeichen.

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

Die Wirkungen der Helden (`pilot/src/effectsHeroes.js`: aufbrechende Erde, eingebrannte Lampenzeichen, Dornenranken, Tau, Feuerzunge, Glutwelle) sind im Programm gebaut und benutzen nur die Bilder oben; das Lampenzeichen folgt der Zeichnung des fertigen Spiels.

## Dinge des zweiten Kapitels (`pilot/assets/world/things2.glb`)

Gebaut mit `pilot/tools/world_things2.py` (dazu `world_objects.py`, `world_village.py`, `world_mesh.py`, `world_models.py`, `world_common.py`), gezeichnet von `pilot/src/worldThings2.js`; Truhen, Boot, Feuerstelle, Runensteine, Wegweiser, Zaun, Fass und Kiste sind die Modelle des ersten Kapitels. Neue Bilder gibt es nicht: alles benutzt die vorhandenen Bildschichten `s0`–`s17`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0).

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Scan `rock_moss_set_02` | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | bemooste Steine am Fuß von Hütte, Meilern, Wegsteinen, Mauern und Zelt |

Eigene Arbeit: Köhlerhütte, zwei ausgebrannte Meiler, Kohlenkarren, Karren des Verirrten, drei Steine der Berührung mit eingeritzten Bäumen, elfischer Wegstein mit Schrift, Torbogen, Säulenrest, Mauern, Wurzeltor mit lebenden Wurzeln, Zelt, Käfig, Baumstümpfe mit Harz.

## Wichtschamane, Irrlicht und Kampfeffekte im Flüsterwald (`pilot/assets/schamane.glb`, feinere Fassung für Ultra: `pilot/assets/ultra/schamane.glb`)

Gebaut mit `pilot/tools/build_wicht.py schamane` (`pilot/tools/foe_schamane.py`, `foe_gear.py`, `charlib.py`). Es kam keine neue fremde Quelle hinzu: Körper, Haut und Stoff sind die des Fahlwichts (siehe dessen Abschnitt; alles CC0 1.0), die Bilder von Haut und Lumpen werden zur Laufzeit aus `pilot/assets/wicht.glb` geliehen.

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Körper, Haut, Lumpen | Fahlwicht dieses Projekts, darin MakeHuman/MPFB2 (nur Daten) und Poly Haven | CC0 1.0 | auf ein krummeres Skelett gezogen, neu abgetastet, längere Lumpen und Umhang |

Eigene Arbeit: Kapuze, Laternenmaske, Wurzelkranz, Federn, Rabenschädel und Knochenschmuck, Kette mit Löschhütchen, Stab aus verkohlter Wurzel mit kalter Glut, alle Bemalung des Zubehörs.

Das Irrlicht (`pilot/src/realWisp.js`) und die Effekte (`pilot/src/effectsForest.js`) sind reiner eigener Programmcode ohne Dateien; sie verwenden die Bilder in `pilot/assets/fx` (siehe Abschnitt der Effekte).

## Fahlwölfe und Grauzahn (`pilot/assets/fahlwolf.glb`, `pilot/assets/grauzahn.glb`)

Eigene Arbeit ohne fremde Netze, Scans oder Bilder: Körper als Abstandsfeld aus Knochen und Muskeln geformt, Fell, Narben, Brandstellen, Augen, Gebiss und Krallen gerechnet und gemalt mit `pilot/tools/build_wolf.py` (dazu `charlib.py`), Gelenke und Gewichte ebenda, Gangarten, Blick, Ohren, Rute und Sturz in `pilot/src/realBeast.js`. Es gibt keine Quellen Dritter.

## Der Flüsterwald (Kapitel 2): Bäume, Totholz, Pilze, Knochen, Schlucht, Luft

Für das zweite Kapitel sind keine fremden Dateien dazugekommen. Alle neuen Formen entstehen beim Laden aus Regeln in `pilot/src/worldForest.js`:

| Im Spiel | Woraus |
| --- | --- |
| alte Bäume, tote Bäume, die drei Wahrzeichen (gespaltene Eiche, krumme Eiche über dem Fels, große Weide) | eigene Formen; Rinde und Blätter sind die Bilder `s8`, `s2` und `plants.webp` aus `world.md` (Poly Haven, CC0 1.0) |
| Leuchtpilze, Knochen, ferne Stämme und Stümpfe | eigene Formen und eigener Farbcode; Knochen mit der Körnung `s5` aus `world.md` |
| Wände der Schlucht | Felsformen `cliff*` aus `world.glb` (siehe `world.md`), neu aufgestellt |
| Moos, Mond, Spiegelmond, Glühwürmchen, Nebelschleier | eigener Shadercode |

## Laufzeit des Grafik-Piloten

| Was | Quelle | Lizenz |
| --- | --- | --- |
| three.js r188 (`vendor/three.min.js`, gemeinsam mit dem Spiel) | https://threejs.org, Copyright 2010-2026 three.js authors | MIT |
| `pilot/vendor/GLTFLoader.js` mit `toTrianglesDrawMode` und `clone` aus den three.js-Beispielen (`examples/jsm`) | https://github.com/mrdoob/three.js, Copyright 2010-2026 three.js authors | MIT |

Licht- und Bildrechnung (`post.js`, `light.js`), Stoffphysik (`cloth.js`), Fußstellung und Mischung der Bewegungen (`motion.js`), Effekte (`effects.js`) und Materialien der realistischen Ansicht sind eigener Code.
