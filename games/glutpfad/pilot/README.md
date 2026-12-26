# Grafik-Pilot

Eine einzelne Vergleichsszene für Glutpfad: derselbe Ort, dieselbe Spielmechanik, zwei Ansichten – „Bisher“ (das fertige Spiel) und „Realistisch“ (gescannte Oberflächen, neue Figuren). Dazu „Geteilt“ (Standbild, links/rechts), Nahaufnahme, „Gegner rufen“ und „Bild frei“. Das Spiel selbst ist unverändert; alles Neue liegt in `pilot.html` und `pilot/`. Es wird nichts gespeichert.

## Starten

Einen beliebigen Webserver im Ordner `games/glutpfad` starten und `pilot.html` öffnen, zum Beispiel `python3 -m http.server 8000` → `http://localhost:8000/pilot.html`.

Zusätze in der Adresse: `?look=old`, `?quality=low|medium|high`, `?touch=1`, `?assets=<Ordner>` (andere Figuren), `?hooks=1` (für die Werkzeuge).

| Werkzeug (`node pilot/tools/…`) | Zweck |
| --- | --- |
| `check.mjs [--desktop]` | Prüft alles unter strenger CSP: Wechsel, Kampf, Füße, Budgets, fehlende Dateien (gut eine Minute) |
| `files.mjs --write` | Nach jeder Änderung: Dateiliste, Größen, Vorlade-Liste. `--plain` gibt die Liste zum Veröffentlichen aus |
| `shot.mjs`, `motion.mjs` | Bilder und Bewegungsstreifen |

## Dateien neu bauen

Nötig sind Python mit Blender 5.3 als Modul (`bpy`), numpy, Pillow und die Quellen aus `CREDITS.md`. Ihre Orte stehen in den Umgebungsvariablen `MH_DATA`, `MPFB_DATA`, `MH_PACKS`, `POLYHAVEN`; Zwischenstände landen in `PILOT_SCRATCH`.

    python -I -B pilot/tools/build_kael.py      # 3–4 Minuten; mit „face“ nur ein Bild des Kopfes
    python -I -B pilot/tools/build_milo.py
    python -I -B pilot/tools/build_wicht.py
    python -I pilot/tools/build_world.py        # Boden, Pflanzen, Häuser, Himmel
    node pilot/tools/files.mjs --write && node pilot/tools/check.mjs

Regeln für Figuren und Welt: `CONTRACT.md`.

## Erreichte Werte

Seite: 162 Dateien, 20,7 MB (davon 17,2 MB Grafik). Kael 3,9 MB / 21.997 Dreiecke, Milo 3,3 MB / 17.917, Fahlwicht 2,0 MB / 10.913.

| Stufe | Zeichenaufrufe (höchstens) | Dreiecke (höchstens) | Speicher für Texturen und Bildpuffer |
| --- | --- | --- | --- |
| niedrig (Handy, 844 × 390) | 99 | 316 Tsd. | 206 MB |
| mittel (Vorgabe auf Touch-Geräten, 1266 × 585) | 118 | 423 Tsd. | 318 MB |
| hoch (Rechner, 1600 × 900) | 124 | 557 Tsd. | 570 MB |

Höchstwerte aus 16 Blicken an vier Orten mit sechs Gegnern; Budget für „mittel“: 160 Aufrufe, 450 Tsd. Dreiecke. Auf Touch-Geräten wird „hoch“ nie von selbst gewählt; ruckelt es, geht die Seite auf „Auto“ schrittweise herunter.

**Die Bildrate wurde nur ohne echte Grafikkarte geprüft.** Ob es auf dem eigenen Handy oder Tablet flüssig läuft, zeigt erst die Anzeige oben auf der Seite (FPS).

## Was eine vollständige Umstellung brauchte

- **Figuren:** Jede weitere Heldenklasse, jeder Nebencharakter, jeder Gegner und jeder Endgegner braucht einen eigenen Körper mit Kleidung, Haaren und Texturen in dieser Art (2–4 MB je Figur). Das ist der größte Posten.
- **Bewegungen:** Die Körper folgen den bisherigen, einfachen Bewegungen. Für wirklich glaubwürdige Kämpfe wären neue oder aufgenommene Bewegungen nötig.
- **Welt:** Der Pilot deckt Wiese, Wald, Fels und Dorf am Abend ab. Schnee, Höhlen, Burgen, Moor und Innenräume bräuchten eigene Scans, Bauteile und Lichtstimmungen.
- **Laden:** Dateien müssten kapitelweise geladen und wieder freigegeben werden; komprimierte Texturen (KTX2/Basis) würden den Speicher grob auf ein Viertel senken, brauchen aber einen Decoder (WebAssembly).

## Offene Grenzen

- Haare und Bart bestehen aus Haarstreifen: ganz nah und am Rand sieht man einzelne Büschel statt feiner Haare.
- Milo geht und steht gebückt wie im bisherigen Spiel, weil er dessen Bewegungen benutzt.
- Kaels Mantel ist keine echte Stoffsimulation; bei weiten Schritten kann kurz ein Bein durchscheinen, und beim Rollen taucht die Schwertspitze für einen Moment in den Boden.
- Große Felsen sind aus der Nähe unscharf; die Felswand wiederholt sich auf große Entfernung sichtbar.
- Figuren, die der Kamera im Weg stehen, werden gepunktet ausgeblendet; bei den feinen Oberflächen fällt das stärker auf als bisher.
