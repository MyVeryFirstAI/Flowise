# Kapitel 1 und Probeszene in der realistischen Ansicht

Zwei Seiten, eine Technik:

- **`kapitel1.html`** – das ganze erste Kapitel „Asche über Distelgrund“ vom Titel bis zum Nordtor, mit allen drei Helden, immer in der neuen Ansicht. Spielstände liegen unter eigenem Namen (`kapitel1`) und berühren die des fertigen Spiels nie. Danach kommt ein Abschlussbild; die Kapitel 2 bis 10 sind nicht umgestellt.
- **`pilot.html`** – die ältere Probeszene zum Vergleichen („Bisher“ / „Realistisch“ / „Geteilt“). Speichert nichts.

Das fertige Spiel (`index.html`, `src/`) ist unverändert; alles Neue liegt in `pilot/` und den beiden Seiten.

## Starten

Einen beliebigen Webserver im Ordner `games/glutpfad` starten, zum Beispiel `python3 -m http.server 8000` → `http://localhost:8000/kapitel1.html`.

Zusätze in der Adresse (beide Seiten): `?quality=low|medium|high|ultra`, `?touch=1`, `?hooks=1` (für die Werkzeuge; speichert unter `kapitel1.test`). Nur das Kapitel, mit `hooks=1`: `hero=human|elf|dwarf`, `beat=<Schritt des Drehbuchs>`, `pack=1` (kleine Bilder aus einer Datei, wie bei Spielern), `strict=1` (fehlende Dateien sind Fehler). Nur die Probeszene: `look=old`, `assets=<Ordner>`.

## Veröffentlichen

Im Repository liegen die Modelle unverpackt, weil die Bauwerkzeuge sie lesen. Veröffentlicht wird immer eine verpackte Kopie:

    node pilot/tools/publish.mjs --out <Ordner> --site <Ordner für den Webserver>
    node <Ordner>/pilot/tools/check1.mjs --part player      # so, wie ein neues Handy die Seite sieht

`--out` ist die Kopie mit Werkzeugen (zum Prüfen), `--site` enthält nur die Dateien, die ein Webserver braucht; das Kapitel heißt dort `index.html`. Unverpackt ist die Seite über dem Ladebudget (eine Reise 47,9 MB statt 36,0 MB).

## Werkzeuge

| `node pilot/tools/…` | Zweck |
| --- | --- |
| `check1.mjs --part <Name>` | Prüft das Kapitel in Teilen von ein bis fünf Minuten: `door play1 play2 play3 play4 defeat again shots places memory squeeze player broken away`. Zusätze: `--hero`, `--quality ultra`, `--mortal` (der Held kann fallen), `--slice 1/3`, `--url pack=1`, `--verbose` |
| `touch1.mjs` | Spielt mit Fingern: Knöpfe, Größen, Hochformat |
| `check.mjs [--desktop] [--ultra]` | Prüft die Probeszene |
| `files.mjs --write` | Nach jeder Änderung an Modulen oder Dateien: Größen, Vorlade-Listen, Budgets. `--packed` rechnet wie nach dem Packen |
| `pack.mjs --write --single` | Modelle packen, kleine Bilder einzeln lassen (macht `publish.mjs`: der Seitendienst nimmt keine Sammeldatei mit Bildern an) |
| `pack.mjs --write --layers` | Nach Änderungen an den kleinen Bildern (`g*`, `s*`, `r*`): `layers.pack` neu |
| `credits.mjs --write` | Setzt `CREDITS.md` aus `credits/*.md` zusammen; `files.mjs` verweigert die Arbeit, wenn beides nicht zusammenpasst |
| `publish.mjs` | Verpackte Kopie, siehe oben |
| `cpu.mjs` | Rechenzeit je Bild |
| `shot.mjs`, `shots1.mjs`, `motion.mjs`, `faces.mjs` | Bilder, Bewegungsstreifen, Köpfe der Dialoge |

Alles, was wirklich gezeichnet wird, muss unter einem Knoten `real:…` oder `pilot:…` hängen: `audit()` in `hooks.js` fragt den Renderer selbst und meldet jedes andere Ding als Rest der alten Ansicht.

## Erreichte Werte des Kapitels

| | Hoch | Ultra |
| --- | --- | --- |
| Zeichenaufrufe unterwegs, höchstens | 166 (Grenze 190) | 272 (300) |
| Dreiecke unterwegs, höchstens | 674.000 (750.000) | 1,58 Mio. (1,6 Mio.) |
| Zwischenszenen, höchstens | 140 / 533.000 | 206 / 1,30 Mio. |
| erstes Bild nach einem Schnitt | 140 / 532.000 | 270 / 1,75 Mio. (1,76 Mio.) |
| Texturen und Bildpuffer, Handy mit 1688 × 780 | 394 MB (400) | 447 MB (560) |
| dazu Geometrie | 52 MB | 79 MB |

Laden (verpackte Kopie, Text wie ihn Webserver verdichtet senden): vor der ersten Szene 27,9 MB (Grenze 30), eine ganze Reise mit einem Helden 36,0 MB (42), Ultra zusätzlich 9,9 MB (20); 215 Dateien, zusammen 56,0 MB, die größte 8,65 MB. Verdichtet der Webserver Module und Stile nicht, kommen knapp 3 MB dazu.

**Die Bildrate wurde nur ohne echte Grafikkarte geprüft.** Zeichenaufrufe, Dreiecke und Speicher sind gezählt (Stand 28.12.), nicht die Bilder pro Sekunde auf einem Handy.

## Dateien neu bauen

Nötig sind Python mit Blender 5.3 als Modul (`bpy`), numpy, Pillow und die Quellen aus `CREDITS.md`. Ihre Orte stehen in den Umgebungsvariablen `MH_DATA`, `MPFB_DATA`, `MH_PACKS`, `POLYHAVEN`, `CC0_DIR`, `CMU_MOCAP` (siehe `charlib.py`); Zwischenstände landen in `PILOT_SCRATCH`.

    python -I -B pilot/tools/build_kael.py      # 3–4 Minuten; mit „face“ nur ein Bild des Kopfes
    python -I -B pilot/tools/build_milo.py      # ebenso build_sylwen.py, build_hilka.py, build_wicht.py, build_knacker.py
    python -I -B pilot/tools/build_dorf.py henna      # zuerst; dann veit, grete, jost und things (Hut und Dochtschere)
    python -I pilot/tools/build_world.py        # Boden, Pflanzen, Häuser, Himmel
    python -I pilot/tools/build_motion.py       # Bewegungen aus den CMU-Aufnahmen (BVH)
    python -I pilot/tools/build_fx.py all       # Flammen, Rauch, Staub, Spuren (etwa eine halbe Stunde)
    node pilot/tools/credits.mjs --write && node pilot/tools/files.mjs --write && node pilot/tools/check.mjs

Regeln für Figuren und Welt: `CONTRACT.md`, für die zweite Stufe `ULTRA.md`. Mit dem Zusatz `ultra` bauen die Werkzeuge der Helden, von Milo und den Gegnern die feineren Fassungen (immer erst die einfache, dann `ultra`); `build_motion.py` braucht `CMU_MOCAP`, den Ordner der Aufnahmen.

## Die Stufe „Ultra“

Ultra wird in der Karte „Qualität“ gewählt (oder mit `?quality=ultra`), nie von selbst; läuft „mittel“ oder „hoch“ etwa 20 Sekunden mit voller Bildrate, bietet die Seite sie einmal an. Sie lädt etwa 10 MB nach. Fehlt eine Datei, geht es mit „hoch“ und einem Hinweis weiter; kann das Gerät keine Gleitkomma-Bildpuffer, bleibt ihr Licht aus.

Was dazukommt: vier Sonnenschatten statt eines (bis etwa 150 m), Schatten des nächsten Feuers, Pfützen, die ihre Umgebung spiegeln, Licht vom Boden, Umgebungs- und Kontaktschatten, Dunst mit Lichtbahnen, zeitliche Kantenglättung, Unschärfe in der Nahaufnahme, feinere Figuren, Haare und Felsen, einzelne Grashalme in der Nähe, Stoff und Bewegung in voller Güte. Welche Stufe was tut, steht in einer Tabelle in `pilot/src/tier.js`.

Handys und Tablets laden die 2048er Felsen nicht und zeigen nur die Hautfarbe der Helden in 2048; alles in voller Größe bekommen nur Rechner. Startet das Gerät die Grafik neu, beginnt eine mit `?quality=ultra` geöffnete Seite danach mit „hoch“.

## Erreichte Werte der Probeszene (Stand vor dem Kapitel)

Seite damals: 196 Dateien, 24,5 MB, dazu 10,5 MB nur für Ultra. Kael 3,9 MB / 23.662 Dreiecke, Milo 3,0 MB / 19.687, Fahlwicht 2,1 MB / 11.686.

| Stufe | Zeichenaufrufe (höchstens) | Dreiecke (höchstens) | zum Vergleich der erste Stand |
| --- | --- | --- | --- |
| niedrig | 95 | 335 Tsd. | 99 / 316 Tsd. |
| mittel (Vorgabe auf Touch-Geräten) | 126 | 434 Tsd. | 118 / 423 Tsd. |
| hoch | 134 | 593 Tsd. | 124 / 557 Tsd. |
| Ultra | 196 | 1,37 Mio. | – |

Höchstwerte aus 16 Blicken an vier Orten mit sechs Gegnern. Speicher für Texturen und Bildpuffer bei Ultra und 1688 × 780: etwa 495 MB auf Handys und Tablets, etwa 630 MB auf Rechnern. Auf Touch-Geräten wird „hoch“ nie von selbst gewählt; ruckelt es, geht die Seite auf „Auto“ schrittweise herunter.

**Die Bildrate wurde nur ohne echte Grafikkarte geprüft.** Ob es auf dem eigenen Handy oder Tablet flüssig läuft, zeigt erst die Anzeige oben auf der Seite (FPS, wo möglich auch die Zeit des Grafikchips).

## Was die Kapitel 2 bis 10 noch bräuchten

- **Figuren:** Jede weitere Heldenklasse, jeder Nebencharakter, jeder Gegner und jeder Endgegner braucht einen eigenen Körper mit Kleidung, Haaren und Texturen in dieser Art (2–4 MB je Figur). Das ist der größte Posten.
- **Bewegungen:** Held, Milo und Fahlwicht nutzen Aufnahmen der CMU-Sammlung. Jede weitere Körperform braucht eine eigene Zuordnung, jede Waffe und Zauberart eigene Clips; Tiere und große Gegner gibt es dort nicht.
- **Welt:** Der Pilot deckt Wiese, Wald, Fels und Dorf am Abend ab. Schnee, Höhlen, Burgen, Moor und Innenräume bräuchten eigene Scans, Bauteile und Lichtstimmungen.
- **Laden:** Dateien müssten kapitelweise geladen und wieder freigegeben werden; komprimierte Texturen (KTX2/Basis) würden den Speicher grob auf ein Viertel senken, brauchen aber einen Decoder (WebAssembly).

## Offene Grenzen

- Haare und Bart bestehen aus Haarstreifen: ganz nah sieht man einzelne Büschel statt feiner Haare.
- Blocken, Zaubern, Werfen und Treffer folgen noch den eigenen Posen des Spiels; aufgenommen sind Gehen, Laufen, Hiebe, Rolle, Stürze und Stehen.
- Der Stoff von Mantel und Umhang wird gerechnet, stößt aber nur an einfache Körper (Kapseln): bei sehr weiten Schritten kann eine Kante kurz durch Bein oder Boden gehen.
- In Bewegung ist das Bild von Ultra etwas weicher als im Stand (beim Laufen gehen gut 10 bis 20 % der feinsten Zeichnung verloren): Die Glättung setzt jedes Bild aus mehreren zusammen.
- Pfützen spiegeln nur, was gerade im Bild ist; sonst zeigen sie Himmel und eine angedeutete Baumreihe.
- Nach der Rolle kann der Mantelsaum für einen Augenblick kantig umschlagen.
- Figuren, die der Kamera im Weg stehen, werden gepunktet ausgeblendet; bei den feinen Oberflächen fällt das stärker auf als bisher.
