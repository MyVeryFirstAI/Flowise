# Kapitel 1, neue Grafik: FERTIG (28.12.2026)

Zusammenbau, drei Prüfungen, Nachbesserung und Endkontrolle sind durch. Bauen für Spieler: `node pilot/tools/publish.mjs --out <Kopie> --site <Ordner>`
(274 Dateien; in zwei Teilen hochladen, je höchstens 256). Der Rest dieses Ordners ist der Stand der Pause vom 27.12. und nur noch Geschichte.

---

# Kapitel 1, neue Grafik: Stand bei der Pause (27.12.2026, 14:51 UTC)

Die zweite Arbeitsrunde wurde mitten im Schritt „Zusammenbau“ angehalten. Kein Teil dieser Runde ist fertig gemeldet,
aber alle Änderungen, die in `pilot/` lagen, sind in diesem Commit. Fertiges Spiel (`src/`, `index.html`) unberührt.

## Weiter geht es so
1. `stand/*.md` lesen: was jeder der vier Teile erledigt hat und was offen ist. `OPEN.md`: offene Punkte zwischen den Teilen
   (oben die alten, viele davon laut `stand/` erledigt; im Code nachsehen, bevor etwas erneut gebaut wird).
2. `zusammenbau.js` ist der Plan der Runde (vier Bauteile, drei unabhängige Prüfer, zwei Nachbesserer). Neu starten, nicht
   fortsetzen: es gibt keine zwischengespeicherten Ergebnisse. Vorher `SCRATCH`/`REPO` durch die echten Pfade ersetzen
   und jedem der vier sagen: „Lies zuerst `handover/stand/<name>.md` und mach dort weiter, fang nicht von vorn an.“
3. `werkzeug/`: Hilfsprogramme der vier (Bildstreifen, Rundgang, Bewegungslabor) und `slot`, die Warteschlange für
   Browser und Blender (höchstens drei zugleich). Pfade darin sind durch `SCRATCH`, `REPO`, `QUELLEN` ersetzt.
4. `berichte/`: Berichte der acht Erbauer aus der ersten Runde.

## Noch zu tun nach dem Zusammenbau
- `node pilot/tools/files.mjs --write` und Pakete/Gesichter neu, wenn sich Dateien geändert haben (neu: `shots.js`,
  `effectsHeroes.js`, `eaves.js` stehen noch nicht sicher in der Vorladeliste).
- Alle Teile von `check1.mjs`, dazu `check.mjs` (auch `--desktop`, `--ultra`); Prüfer und Nachbesserung.
- Kapitel als eigene Seite anlegen; Spiel und Probe bleiben, wie sie sind. Dieser Ordner gehört nicht auf die Seite.

## Nicht im Repo
Rohquellen und Blender (mehrere GB, frei herunterladbar, siehe `../CREDITS.md` und `../README.md`). Nur nötig, wenn Körper,
Kleidung, Bewegungen oder Bauten neu gerechnet werden; die fertigen Dateien liegen in `pilot/assets/`.
Bilder und Bildstreifen der Runde sind nicht gesichert, sie lassen sich neu erzeugen.
