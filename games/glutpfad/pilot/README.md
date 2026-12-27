# Grafik-Pilot

Eine einzelne Vergleichsszene für Glutpfad: derselbe Ort, dieselbe Spielmechanik, zwei Ansichten – „Bisher“ (das fertige Spiel) und „Realistisch“ (gescannte Oberflächen, neue Figuren). Dazu „Geteilt“ (Standbild, links/rechts), Nahaufnahme, „Gegner rufen“ und „Bild frei“. Auf dem Handy klappen diese Knöpfe nach einigen Sekunden ein; „Mehr …“ holt sie zurück. Das Spiel selbst ist unverändert; alles Neue liegt in `pilot.html` und `pilot/`. Es wird nichts gespeichert.

## Starten

Einen beliebigen Webserver im Ordner `games/glutpfad` starten und `pilot.html` öffnen, zum Beispiel `python3 -m http.server 8000` → `http://localhost:8000/pilot.html`.

Zusätze in der Adresse: `?look=old`, `?quality=low|medium|high|ultra`, `?touch=1`, `?assets=<Ordner>` (andere Figuren), `?hooks=1` (für die Werkzeuge).

| Werkzeug (`node pilot/tools/…`) | Zweck |
| --- | --- |
| `check.mjs [--desktop]` | Prüft alles unter strenger CSP: Wechsel, Kampf, Füße, Budgets, fehlende Dateien (gut eine Minute) |
| `check.mjs --ultra` | Prüft Ultra: Budgets, Speicher, Ruhe des stehenden Bildes, Bewegungsdaten der Figuren, zehn Stufenwechsel, unveränderte alte Ansicht, fehlende Dateien (fünf bis sechs Minuten) |
| `files.mjs --write` | Nach jeder Änderung: Dateiliste, Größen, Vorlade-Liste. `--plain` gibt die Liste zum Veröffentlichen aus |
| `shot.mjs`, `motion.mjs` | Bilder und Bewegungsstreifen |

## Dateien neu bauen

Nötig sind Python mit Blender 5.3 als Modul (`bpy`), numpy, Pillow und die Quellen aus `CREDITS.md`. Ihre Orte stehen in den Umgebungsvariablen `MH_DATA`, `MPFB_DATA`, `MH_PACKS`, `POLYHAVEN`; Zwischenstände landen in `PILOT_SCRATCH`.

    python -I -B pilot/tools/build_kael.py      # 3–4 Minuten; mit „face“ nur ein Bild des Kopfes
    python -I -B pilot/tools/build_milo.py
    python -I -B pilot/tools/build_wicht.py
    python -I pilot/tools/build_world.py        # Boden, Pflanzen, Häuser, Himmel
    python -I pilot/tools/build_motion.py       # Bewegungen aus den CMU-Aufnahmen (BVH)
    python -I pilot/tools/build_fx.py all       # Flammen, Rauch, Staub, Spuren (etwa eine halbe Stunde)
    node pilot/tools/files.mjs --write && node pilot/tools/check.mjs

Regeln für Figuren und Welt: `CONTRACT.md`, für die zweite Stufe `ULTRA.md`. Mit dem Zusatz `ultra` bauen die drei Figuren-Werkzeuge die feineren Fassungen (immer erst die einfache, dann `ultra`); `build_motion.py` braucht `CMU_MOCAP`, den Ordner der Aufnahmen.

## Die Stufe „Ultra“

Ultra wird in der Karte „Qualität“ gewählt (oder mit `?quality=ultra`), nie von selbst; läuft „mittel“ oder „hoch“ etwa 20 Sekunden mit voller Bildrate, bietet die Seite sie einmal an. Sie lädt 10,5 MB nach. Fehlt eine Datei, geht es mit „hoch“ und einem Hinweis weiter; kann das Gerät keine Gleitkomma-Bildpuffer, bleibt ihr Licht aus.

Was dazukommt: vier Sonnenschatten statt eines (bis etwa 150 m), Schatten des nächsten Feuers, Pfützen, die ihre Umgebung spiegeln, Licht vom Boden, Umgebungs- und Kontaktschatten, Dunst mit Lichtbahnen, zeitliche Kantenglättung, Unschärfe in der Nahaufnahme, feinere Figuren, Haare und Felsen, einzelne Grashalme in der Nähe, Stoff und Bewegung in voller Güte. Welche Stufe was tut, steht in einer Tabelle in `pilot/src/tier.js`.

Handys und Tablets laden die 2048er Felsen nicht und zeigen nur die Hautfarbe der Helden in 2048; alles in voller Größe bekommen nur Rechner. Startet das Gerät die Grafik neu, beginnt eine mit `?quality=ultra` geöffnete Seite danach mit „hoch“.

## Erreichte Werte

Seite: 196 Dateien, 24,5 MB, dazu 10,5 MB nur für Ultra. Kael 3,9 MB / 23.662 Dreiecke, Milo 3,0 MB / 19.687, Fahlwicht 2,1 MB / 11.686.

| Stufe | Zeichenaufrufe (höchstens) | Dreiecke (höchstens) | zum Vergleich der erste Stand |
| --- | --- | --- | --- |
| niedrig | 95 | 335 Tsd. | 99 / 316 Tsd. |
| mittel (Vorgabe auf Touch-Geräten) | 126 | 434 Tsd. | 118 / 423 Tsd. |
| hoch | 134 | 593 Tsd. | 124 / 557 Tsd. |
| Ultra | 196 | 1,37 Mio. | – |

Höchstwerte aus 16 Blicken an vier Orten mit sechs Gegnern. Speicher für Texturen und Bildpuffer bei Ultra und 1688 × 780: etwa 495 MB auf Handys und Tablets, etwa 630 MB auf Rechnern. Auf Touch-Geräten wird „hoch“ nie von selbst gewählt; ruckelt es, geht die Seite auf „Auto“ schrittweise herunter.

**Die Bildrate wurde nur ohne echte Grafikkarte geprüft.** Ob es auf dem eigenen Handy oder Tablet flüssig läuft, zeigt erst die Anzeige oben auf der Seite (FPS, wo möglich auch die Zeit des Grafikchips).

## Was eine vollständige Umstellung brauchte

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
