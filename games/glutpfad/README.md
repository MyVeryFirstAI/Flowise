# Glutpfad – Die letzte Flamme

Ein eigenständiges 3D-Fantasy-Action-Abenteuer für den Browser – gedacht für Smartphones und Tablets im
Querformat, ebenso spielbar mit Tastatur und Maus.

Über dem Land Aldermark liegt das Verlöschen: Jedes Feuer stirbt, die Sonne verblasst, und aus der kalten Dämmerung
kommen die Fahlen. Der Halbling **Milo Distelkamm** trägt die letzte lebendige Herdglut in seiner Laterne. Du bist
sein Schutz – als Elfin **Sylwen** (Bogen, Naturmagie), Zwergin **Dagna** (Axt, Schild, Runen) oder Mensch **Kael**
(Schwert, Feuer und Blitz) – und bringst ihn von Wachfeuer zu Wachfeuer.

Alles entsteht im Code: Gelände, Figuren, Texturen, Musik und Klänge. Es gibt keinen Build-Schritt, keine
Binärdateien und zur Laufzeit keine Netzwerkzugriffe (three.js r188 liegt in `vendor/`).

## Starten

```
node tools/serve.mjs 8080
```

Dann <http://localhost:8080/> öffnen. Jeder andere statische Webserver funktioniert genauso; nur direkt als
`file://` lassen sich die ES-Module nicht laden.

Der Spielstand liegt im `localStorage` des Browsers. Läuft die Seite als Claude-Artifact, wird er zusätzlich im
privaten Cloud-Speicher der jeweiligen Person abgelegt und übersteht ein Neuladen nach einer Veröffentlichung.

## Steuerung

| Aktion | Tastatur / Maus | Touch |
|---|---|---|
| Bewegen | W A S D | linker Daumen: virtueller Stick |
| Kamera | Maus (Klick fängt den Zeiger), Pfeiltasten | rechts über den Bildschirm wischen |
| Angriff (halten: schwerer Schlag / gespannter Schuss) | linke Maustaste | große Angriffstaste |
| Blocken (Sylwen: Zielen) | rechte Maustaste oder Umschalt | Schild-Taste |
| Ausweichen | Leertaste | Ausweich-Taste |
| Fähigkeiten 1–3 | Q, E, R | Fähigkeiten-Tasten |
| Glutstoß (wenn Milos Glut voll ist) | X | Flammen-Taste |
| Heiltrank | H | Trank-Taste |
| Benutzen, Milo aufhelfen (halten) | F | erscheint, wenn etwas in Reichweite ist |
| Milo: folgen / verstecken | G | Laternen-Taste oben rechts |
| Ziel wechseln | Tab oder mittlere Maustaste | Augen-Taste oben rechts |
| Pause | Esc oder P | Pause-Taste oben rechts |
| Dialog / Zwischensequenz weiter | Enter | tippen bzw. „Überspringen“ |

Gamepads mit Standardbelegung werden ebenfalls erkannt.

## Aufbau

```
index.html            Seite mit Canvas, UI-Wurzel und Start-/Fehleranzeige
styles.css            gesamtes CSS der Oberfläche
vendor/               three.js (ESM, unverändert)
src/main.js           erzeugt alle Systeme und startet das Spiel
src/core/             Spielablauf (game.js), Speichern (save.js), Einstellwerte (config.js), Eingabe, Kamera
src/render/           Renderer, Nachbearbeitung, Himmel, Wetter, Partikel, Materialien
src/world/            Gelände, Kollision, Wegfindung, Wasser, Requisiten und Bauwerke
src/entities/         Figuren-Rig und Animation, Spielfigur, Milo, Gegner, Bosse, NPCs, Geschosse
src/combat/           Kampfregeln, Klassen, Fähigkeiten, Gegenstände, Stufenaufstieg
src/story/            Skript-Regisseur, Beat-Typen, Kapiteldaten (chapters/)
src/ui/               HUD, Menüs, Dialoge, Markierungen, Touch-Steuerung
src/audio/            prozedurale Musik und Klänge (WebAudio)
src/debug/            Testschnittstelle window.__glut und Autopilot (nur mit ?debug=1)
docs/ARCHITECTURE.md  Vertrag zwischen den Modulen
tools/                Server und Testwerkzeuge
dev/                  Testseiten der einzelnen Module, Bildschirmfotos in dev/out/
```

Kapitel sind reine Daten (`src/story/chapters/chNN.js`) und werden in `src/story/chapters/index.js` eingetragen.

## Testwerkzeuge

Alle Werkzeuge starten ihren eigenen Server und einen Headless-Browser (Playwright muss installiert sein).

| Befehl | Zweck |
|---|---|
| `node tools/smoke.mjs` | startet bis zum Titel, spielt jede Klasse 20 s im Übungsplatz, scheitert bei jedem Konsolenfehler |
| `node tools/autoplay.mjs --chapter sandbox --class human` | der Autopilot spielt ein Kapitel durch; gibt die Zeitleiste der Beats, Tode und Hänger aus (`--god`, `--force`, `--shots`, `--verbose`, `--choice N`, `--secrets`, `--seed N`, `--fps N`, `--json`) |
| `node tools/shot.mjs --chapter sandbox --class elf --poi arena --out dev/out/x.png` | Bildschirmfoto an einem Ort (`--mobile`, `--top`, `--yaw`, `--nohud`, `--chapter title`), mit `--enemies wicht:3,schrat:1` oder `--boss varga` mitten im Kampf |
| `node tools/dev-core-flow.mjs [--mobile]` | kompletter Ablauf über die echte Oberfläche: Titel, Klassenwahl, Spielen, Pause, Tod, Fortsetzen, Abspann |
| `node tools/dev-core.mjs` | Tests des Speichersystems (lokal, Cloud-Abgleich, Neulade-Schnappschuss) |
| `node tools/dev-gauntlet.mjs` | jeder Boss und jeder Gegnertyp gegen jede Klasse: Balance-Tabelle und Regelprüfungen |
| `node tools/validate.mjs` | prüft die Kapiteldaten |
| `node tools/perf.mjs` | misst Simulations- und Renderzeit, Draw-Calls, Dreiecke, Lichter und DOM-Schreibzugriffe mit 12 Gegnern (`--quality low,medium`, `--enemies`, `--frames`, `--poi`, `--desktop`) und prüft das Budget |

Im Browser hilft `?debug=1` mit weiteren Parametern: `class=elf|dwarf|human`, `chapter=<Nummer>|sandbox`,
`quality=low|medium|high`, `autopilot=1`, `god=1`, `mute=1`. Mit `F3` erscheint eine Anzeige für Bildrate,
Draw-Calls und Skriptzustand; in der Konsole steht `__glut` bereit (`start`, `step`, `teleport`, `killAll`,
`completeBeat`, `autopilot`, `state`).
