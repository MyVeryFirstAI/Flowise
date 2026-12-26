# Glutpfad – Die letzte Flamme

Ein eigenständiges 3D-Fantasy-Action-Abenteuer für den Browser – gedacht für Smartphones und Tablets im
Querformat, ebenso spielbar mit Tastatur und Maus. Bleibt die Seite hochkant (Drehsperre, App nur im Hochformat), liegt das
ganze Spiel um 90 Grad gedreht im Bild: Man hält das Gerät einfach quer.

Über dem Land Aldermark liegt das Verlöschen: Jedes Feuer stirbt, die Sonne verblasst, und aus der kalten Dämmerung
kommen die Fahlen. Der Halbling **Milo Distelkamm** trägt die letzte lebendige Herdglut in seiner Laterne. Du bist
sein Schutz – als Elfin **Sylwen** (Bogen, Naturmagie), Zwergin **Hilka** (Axt, Schild, Runen) oder Mensch **Kael**
(Schwert, Feuer und Blitz) – und bringst ihn von Wachfeuer zu Wachfeuer.

Zehn Kapitel mit je eigener Landschaft, eigenem Boss und einem Nachtlager danach (Talente, Ausrüstung, Händler), drei
Schwierigkeitsgrade, Nebenfunde und Entscheidungen, die später wieder auftauchen. Alles entsteht im Code: Gelände, Figuren, Texturen, Musik und Klänge. Es gibt keinen Build-Schritt, keine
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
src/core/             Spielablauf (game.js), Speichern (save.js), Einstellwerte (config.js), Bühne (stage.js: dreht das Bild auf
                      hochkanten Seiten), Eingabe, Kamera
src/render/           Renderer, Nachbearbeitung, Himmel, Wetter, Partikel, Materialien, freie Sicht auf die Figur (sight.js)
src/world/            Gelände, Kollision, Wegfindung, Wasser, Requisiten und Bauwerke
src/entities/         Figuren-Rig und Animation, Spielfigur, Milo, Gegner, Bosse, NPCs, Geschosse
src/combat/           Kampfregeln, Klassen, Fähigkeiten, Gegenstände, Stufenaufstieg
src/story/            Skript-Regisseur, Beat-Typen, Gesprächskamera (converse.js), Kapiteldaten (chapters/)
src/ui/               HUD, Menüs, Dialoge, Markierungen, Touch-Steuerung
src/audio/            prozedurale Musik und Klänge (WebAudio)
src/debug/            Testschnittstelle window.__glut und Autopilot (nur mit ?debug=1)
docs/ARCHITECTURE.md  Vertrag zwischen den Modulen
docs/STORY.md         Welt, Figuren, Handlung der zehn Kapitel
docs/CHAPTER_NOTES.md Nachschlagewerk für Kapitel: Beats, Requisiten, Gegner, Richtwerte
tools/                Server und Testwerkzeuge
dev/                  Testseiten der einzelnen Module, Bildschirmfotos in dev/out/
```

Kapitel sind reine Daten (`src/story/chapters/chNN.js`) und werden in `src/story/chapters/index.js` eingetragen.

## Spielzeit

Geschätzt etwa 2 ¼ Stunden für einen normalen ersten Durchgang, 11–15 Minuten je Kapitel. Die Schätzung ist gerechnet, nicht
mit Menschen gemessen: Der Autopilot braucht ohne Dialoge und Zwischensequenzen 60 Minuten für alle Kapitel, 69 mit allen
Nebenfunden. Dazu kommen 38 Minuten Dialoge und Zwischensequenzen (15 Zeichen je Sekunde), rund 1,5 Minuten Nachtlager je
Kapitel und ein angenommener Aufschlag von 30 % für Umwege und Zögern. Wer zügig spielt und Dialoge überspringt, ist in etwa
1 ½ Stunden durch, wer alles sucht und liest, braucht knapp drei.

| Kapitel | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Autopilot (ohne / mit Nebenfunden) | 6,6 / 7,3 | 5,7 / 7,0 | 5,8 / 6,9 | 6,6 / 7,8 | 6,5 / 7,5 | 6,2 / 6,9 | 5,7 / 7,0 | 5,4 / 6,9 | 6,7 / 6,7 | 4,9 / 5,0 |
| Dialoge und Zwischensequenzen | 4,8 | 3,8 | 4,0 | 4,1 | 3,4 | 2,9 | 4,2 | 3,6 | 3,8 | 3,8 |
| Schätzung in Minuten | 15 | 14 | 14 | 15 | 14 | 13 | 14 | 13 | 14 | 12 |

## Testwerkzeuge

Die Werkzeuge starten ihren eigenen Server und einen Headless-Browser (Playwright muss installiert sein). Eine schnelle
Gesamtprüfung sind die ersten vier Befehle.

| Befehl | Zweck |
|---|---|
| `node tools/validate.mjs` | prüft die Kapiteldaten und schätzt die Spielzeit |
| `node tools/matrix.mjs --set full` | der Autopilot spielt alle Kapitel mit allen Klassen, dazu schwer, leicht, Entscheidungen, Vorgeschichten und jeden Rastpunkt (rund 100 Läufe in 4 Minuten; `--chapters`, `--classes`, `--seeds`, `--secrets`) |
| `node tools/playthrough.mjs --class elf` | eine ganze Reise über die echte Oberfläche per Touch: Titel, zehn Kapitel, Nachtlager mit Talenten, Händler und Ausrüstung, Neuladen mittendrin, Abspann (`--choice`, `--secrets all`, `--reload ch08`; `--viewport 390x844` spielt auf einem hochkant gehaltenen Telefon). Prüft auch, dass nur `index.html`, `styles.css`, `vendor/` und `src/` geladen werden |
| `node tools/smoke.mjs` | startet bis zum Titel, spielt jede Klasse 20 s im Übungsplatz, scheitert bei jedem Konsolenfehler |
| `node tools/autoplay.mjs --chapter sandbox --class human` | der Autopilot spielt ein Kapitel durch; gibt die Zeitleiste der Beats, Tode und Hänger aus (`--god`, `--force`, `--shots`, `--verbose`, `--choice N`, `--secrets`, `--seed N`, `--fps N`, `--flags vargaSpared`, `--checkpoint id`, `--json`) |
| `node tools/shot.mjs --chapter sandbox --class elf --poi arena --out dev/out/x.png` | Bildschirmfoto an einem Ort (`--mobile`, `--top`, `--yaw`, `--nohud`, `--chapter title`), mit `--enemies wicht:3,schrat:1` oder `--boss varga` mitten im Kampf |
| `node tools/dev-core-flow.mjs [--mobile]` | kompletter Ablauf über die echte Oberfläche: Titel, Klassenwahl, Spielen, Pause, Tod, Fortsetzen, Abspann |
| `node tools/dev-core.mjs` | Tests des Speichersystems (lokal, Cloud-Abgleich, Neulade-Schnappschuss) |
| `node tools/dev-rules.mjs` | Regeln rund um Ausrüstung, Belohnungen, Entscheidungen, Rastplatz und Kapitelwiederholung |
| `node tools/dev-page.mjs` | langsames und fehlerhaftes Laden, fremde Fehlermeldungen, verlorene Grafik, stehengebliebener Ton |
| `node tools/dev-adaptive.mjs` | automatische Qualität auf simulierten Geräten (ohne Browser) |
| `node tools/dev-warmup.mjs --chapters 1,6` | zählt Shader, die erst während des Spielens entstehen (Soll: keine) |
| `node tools/preload.mjs` | schreibt die Vorladeliste in `index.html` neu; nötig, wenn Dateien dazukommen oder wegfallen (`--check` prüft nur) |
| `node tools/dev-gauntlet.mjs` | jeder Boss und jeder Gegnertyp gegen jede Klasse: Balance-Tabelle und Regelprüfungen (faire Vorwarnzeiten, eingemauerte Gegner, Angriffe auch bei Körperkontakt; `--only rules`, `--boss`, `--seed`) |
| `node tools/dev-core-camera.mjs` | Kamera an Wänden, in engen Gassen und in allen Boss-Arenen |
| `node tools/dev-walk.mjs` | läuft zufällige Wege in jedem Kapitel ab und meldet Stellen, an denen man hängen bleibt |
| `node tools/dev-core-saves.mjs` | alte und beschädigte Spielstände |
| `node tools/dev-ui.mjs all 844,932 --notch` | jeder Bildschirm in Telefongrößen mit Prüfung auf Überlappungen (`upright` statt der Größen: hochkant gehaltene Geräte) |
| `node tools/dev-turned.mjs` | gedrehtes Bild auf hochkanter Seite: Menüs, Dialog, Entscheidung, Stick, Kamera, alle Tasten und ein Kampf mit echten Berührungen, Drehen mitten im Spiel |
| `node tools/perf.mjs` | misst Simulations- und Renderzeit, Draw-Calls, Dreiecke, Lichter und DOM-Schreibzugriffe mit 12 Gegnern an der dichtesten Stelle (`--chapter all`, `--quality low,medium`, `--enemies`, `--frames`, `--poi`, `--desktop`) und prüft das Budget |

Im Browser hilft `?debug=1` mit weiteren Parametern: `class=elf|dwarf|human`, `chapter=<Nummer>|sandbox`,
`quality=low|medium|high`, `autopilot=1`, `god=1`, `mute=1`. Mit `F3` erscheint eine Anzeige für Bildrate,
Draw-Calls und Skriptzustand; in der Konsole steht `__glut` bereit (`start`, `step`, `teleport`, `killAll`,
`completeBeat`, `autopilot`, `state`).

Die übrigen `tools/dev-*.mjs` prüfen einzelne Module (Figuren, Requisiten, Klang, Eingabe, Kampf, Gegner, Darstellung). Einige
brauchen einen laufenden Server; wie sie aufgerufen werden, steht im Kopf jeder Datei.

## Was nicht getestet ist

- Kein Mensch hat das Spiel bisher auf diesem Stand durchgespielt. Schwierigkeit, Verständlichkeit, Humor und Tempo sind nur
  mit dem Autopiloten und an Bildschirmfotos geprüft, die Spielzeit ist gerechnet.
- Kein echtes Telefon oder Tablet: Touch, das gedrehte Bild auf hochkanten Seiten und Displaygrößen wurden im Headless-Browser nachgestellt. Bildrate,
  Erwärmung und Akkuverbrauch auf echten Geräten sind unbekannt; gemessen sind Draw-Calls, Dreiecke und Rechenzeit der
  Simulation, gerendert wurde dabei in Software.
- Nur Chromium. Safari (iPhone, iPad) und Firefox sind ungeprüft, vor allem Ton, Vollbild und WebGL-Eigenheiten.
- Musik und Klänge wurden nur auf Pegel und Fehler gemessen, nicht angehört.
- Die Gamepad-Unterstützung ist geschrieben, aber nie ausprobiert. Der Cloud-Spielstand lief nur gegen eine nachgebaute
  Schnittstelle.
- Auch die eingebettete Ansicht in der mobilen App und das Spiel in einem echten Artifact-Rahmen wurden nicht ausprobiert.
