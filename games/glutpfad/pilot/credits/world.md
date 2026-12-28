# Welt der realistischen Ansicht (`pilot/assets/world/`, `pilot/assets/ultra/world*`)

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
