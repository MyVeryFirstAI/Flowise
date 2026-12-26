# Welt der realistischen Ansicht (`pilot/assets/world/`)

Alle Scans stammen von Poly Haven (https://polyhaven.com) und stehen unter CC0 1.0 (gemeinfrei); bezogen über den Spiegel https://github.com/zuujis-cc0 (`polyhaven-*`-Archive), jeweils die Fassung mit 1k-Texturen. Die Dateien im Spiel sind daraus abgeleitet: verkleinert, farblich angepasst, neu ausgeleuchtet oder zusammengesetzt mit `pilot/tools/build_world.py`.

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
| `s6`, Steine in `world.glb` | `rock_moss_set_02` | bemooste Steine |
| `s7`, Formen in `world.glb` | `wine_barrel_01`, `tree_stump_01`, `dead_tree_trunk_02`, `boulder_01` | Fässer, Baumstümpfe, toter Stamm, große Felsen |
| `s8` | `island_tree_02` (Rinde) | Rinde aller Bäume, Brennholz |
| `plants.webp` | `grass_medium_01`, `grass_medium_02`, `dandelion_01`, `weed_plant_02`, `shrub_02`, `shrub_04`, `fern_02`, dazu Zweige der vier Bäume | Bilder von Grasbüscheln, Kräutern, Sträuchern, Farnwedel und Zweigen |
| `forest.webp`, `forest_n.jpg`, Bäume in `world.glb` | `fir_sapling_medium`, `tree_small_02`, `island_tree_02` | Bäume in drei Stufen (nah, mittel, Bild) |
| `sky.webp` | `industrial_sunset_puresky` (HDRI, 2k) | Abendhimmel, Spiegelungen |

Häuser, Brunnen, Zäune, Wegweiser, Kisten, Feuerstelle, Laternen, Mauerform und die Hügel am Horizont sind eigene Modelle beziehungsweise eigene Berechnung (`pilot/tools/world_models.py`, `pilot/src/worldMaterials.js`).

Urheber der Scans (Nennung freiwillig, CC0 verlangt sie nicht): `boulder_01` Rico Cilliers; `dandelion_01` Rico Cilliers, Rob Tuytel; `dead_tree_trunk_02` Jenelle van Heerden, Rico Cilliers; `fern_02` Rico Cilliers, Rob Tuytel; `fir_sapling_medium` Rico Cilliers, Rob Tuytel; `forest_ground_04` Rico Cilliers, Rob Tuytel; `forest_leaves_02` Rob Tuytel; `forrest_ground_01` Rob Tuytel; `grass_medium_01` Rico Cilliers, Rob Tuytel; `grass_medium_02` Rico Cilliers; `grass_path_3` Rob Tuytel; `industrial_sunset_puresky` Jarod Guest, Sergej Majboroda; `island_tree_02` Rico Cilliers, Rob Tuytel; `marble_cliff_03` Amal Kumar; `medieval_blocks_05` Rob Tuytel; `mossy_stone_wall` Amal Kumar; `mud_forest` eye-candy.xyz; `riet_01` Rob Tuytel; `rock_moss_set_02` Kless Gyzen; `rough_wood` Rob Tuytel; `shrub_02` Rico Cilliers; `shrub_04` Rico Cilliers; `tree_small_02` Rico Cilliers; `tree_stump_01` Rob Tuytel; `weathered_brown_planks` Dimitrios Savva, Rico Cilliers; `weed_plant_02` Rico Cilliers, Rob Tuytel; `wine_barrel_01` James Ray Cock.
