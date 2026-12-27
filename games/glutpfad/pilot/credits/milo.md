# Milo Distelkamm (`pilot/assets/milo.glb`, feinere Fassung für Ultra: `pilot/assets/ultra/milo.glb`)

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
