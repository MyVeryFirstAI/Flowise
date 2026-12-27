# Sylwen Nachtlaub (`pilot/assets/sylwen.glb`, `pilot/assets/ultra/sylwen.glb`)

Gebaut mit `pilot/tools/build_sylwen.py` und `pilot/tools/charlib.py`. Verwendet wurden nur gemeinfreie Daten (CC0 1.0); aus MakeHuman und MPFB stammen ausschließlich Daten, kein Programmcode.

| Was | Quelle | Lizenz | Was daraus wurde |
| --- | --- | --- | --- |
| Grundkörper `hm08` mit Formzielen (`targets`), Hilfsnetz und Gelenkpunkten | MakeHuman, https://github.com/makehumancommunity/makehuman (`makehuman/data`); freigegeben von Data Collection AB, Joel Palmius, Jonas Hauquier; Formziele ursprünglich von Manuel Bastioni | CC0 1.0 | Kopf, Mund, Hände und Gesichtsausdrücke; Maß für Kleidung und Gelenke. Gesicht aus Formzielen selbst zusammengestellt, kein Vorbild; die langen Ohren sind selbst verformt |
| Knochengewichte des Standardskeletts | MakeHuman Plugin for Blender (MPFB2), https://github.com/makehumancommunity/mpfb2 (`src/mpfb/data`) | CC0 1.0 (nur die Daten) | auf die Knochen des Spiels umgerechnet |
| Hautbilder `middleage_african_female_bare`, `middleage_asian_female_bare`, `old_asian_female_bare`, `middleage_caucasian_female_bare`, Mundraum `middleage_caucasian_male_bare` | MakeHuman, bezogen über das Paket `ara3d-data` 1.4.0 (https://www.npmjs.com/package/ara3d-data) | CC0 1.0 | nur die Zeichnung der Haut, gemischt, auf ein eigenes Braun gestimmt und übermalt (Sommersprossen, müde Augen, Narbe, Schmutz, Kopfhaut) |
| Wimpern `eyelashes01`, Lage der Brauen `eyebrow006` | MakeHuman, über `ara3d-data` 1.4.0 | CC0 1.0 | obere Wimpern; die Brauen sind eigene Haarsträhnen |
| Stoff- und Lederscans `poly_wool_herringbone`, `rough_linen`, `ribbed_corduroy`, `brown_leather`, `fabric_leather_02` | Poly Haven, https://polyhaven.com, über den Spiegel https://github.com/zuujis-cc0 | CC0 1.0 | umgefärbt; Umhänge, Hemd, Hose, Leder und Abnutzung |

Eigene Arbeit: Schnitt und Faltenwurf von Hemd, Hose, Weste, Rock und den zwei Umhängen, Kapuze, Blattumhang, Gürtel, Tasche, Stiefel, Armschienen, Köcher, Pfeile, Bogen mit Laternenglas, Brosche, Zopf mit Ringen, Augen, Zähne, Zunge, alle Bemalung und Prägung. Haare: eigene Strähnen, Haar für Haar erzeugt und gerendert (`charlib.hair_strands`), keine fremden Haarbilder.
