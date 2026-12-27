# Bewegungen der realistischen Ansicht (`pilot/assets/motion.bin`, `motion.json`)

Alle Bewegungen beruhen auf Aufnahmen der **CMU Graphics Lab Motion Capture Database** (http://mocap.cs.cmu.edu). Sie ist ohne Einschränkung frei, auch für kommerzielle Vorhaben („free for use in research and commercial projects worldwide“). Gewünschte Nennung:

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

Gelesen wurde die BVH-Fassung von Bruce Hahne (cgspeed.com, 2010), die er ohne weitere Bedingungen freigegeben hat. `pilot/tools/build_motion.py` überträgt die Aufnahmen auf unsere Skelette, schneidet sie, schließt Schleifen, legt sie auf die Zeitpunkte des Spiels und packt sie klein. Im Spiel verändert `pilot/src/motion.js` sie weiter (Mischung, Schrittweite, Standfüße, Schwertweg).

| Aufnahme | Bewegung im Spiel |
| --- | --- |
| `77_02` | Kael und Milo: ruhiges Stehen |
| `140_07` | Kael: Bereitschaft vor dem Feind |
| `16_15`, `16_22`, `16_36`, `35_22` | Gehen, zügiges Gehen, Traben, Laufen |
| `143_39`, `143_40` | rückwärts und seitwärts |
| `02_07`, `02_08` | drei Schwerthiebe, Hieb des Fahlwichts |
| `79_01` | schwerer Schlag |
| `127_23` | Rolle, rückwärts gelesen der Sprung zurück |
| `90_18` | Kaels Sturz |
| `77_05`, `77_09`, `77_10`, `77_28`, `77_30`, `77_31` | Milo: Umsehen, Kauern, Huschen, vorsichtiges Gehen und Schleichen |
| `139_17` | Milo auf den Knien |
| `140_06`, `136_10`, `127_30` | Fahlwicht: Lauern, Schleichen, geducktes Laufen |
| `140_01` (rückwärts gelesen) | Fahlwicht: Zusammenbrechen |

Blocken, Zaubern, Werfen, Treffer und Taumeln folgen weiterhin den eigenen Posen des Spiels; darüber liegen Atem, Gewicht, Blick und Stoß aus eigener Berechnung.
