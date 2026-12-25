# Glutpfad – Story bible (canon for chapter authors)

Everything here is original to this game. Do not borrow names, characters, places, creatures, quotes or plot beats
from existing books, films or games. In-game text is German; this bible is English with German names.

## World and tone

**Aldermark** is a northern land of meadows, old forests, moors and mountains. Its people once kept **Wachfeuer**
(great beacon fires) burning on hills and towers; the order of **Lampenwächter** tended them. A generation ago the
order faded. Now comes **das Verlöschen**: hearths will not catch, candles gutter, the sun is a pale coin behind
haze, and the **lange Dämmerung** (long dusk) creeps over the land. Out of it come the **Fahlen** — pale, ashen
things with cold glimmering eyes: creatures and people whose inner fire went out.

Tone: melancholy, tender, brave. Dark but never cynical. Small warmth against a large cold. Humour comes from Milo
(dry, self-deprecating, food and home) and from the protector's personality. No gore. Dialogue is short: lines of
5–18 words, at most 6 lines per conversation block, so it reads well on a phone.

**The Herdglut**: the last living hearth-ember, kept for centuries in the lamp-house of Distelgrund. It burns
anyone who carries it without belonging to a hearth — only a keeper it "knows" can hold the lantern. It knows Milo
because he fed it every evening since he was nine. It feeds on resin, on old songs, and — as the story reveals —
on the courage of those who stand near it. When Milo despairs, it dims (this is the ember meter's fiction).

## Characters

- **Milo Distelkamm** — halfling, 23, apprentice of the old lamp-warden Odo Binsenweis. Round, curly-haired, bare
  feet, mustard waistcoat. Never travelled further than the mill. Afraid of nearly everything, goes on anyway.
  Talks to the ember ("Glühchen") when nervous. Collects recipes. Arc: from "I only carry it" to lighting the
  Morgenfeuer himself, by choice.
- **Sylwen Nachtlaub** (elf protector) — Waldläuferin from Lirienhain, over two hundred years old, dry, precise,
  patient; has watched the forest fade and blames herself for leaving her post. Speaks sparingly, with images from
  nature.
- **Dagna Erzhand** (dwarf protector) — Runenkriegerin from Tiefenhall, loud, warm, stubborn, loves forge-craft and
  bad jokes; left the mine when its Great Forge went cold and her clan gave up. Swears by anvils ("Bei Amboss und
  Esse!").
- **Kael Rabenmark** (human protector) — Klingenmagier, a former officer of the fallen city Aldenthal who studied
  the old flame-lore; quiet guilt about the night the city burned; wry, formal, protective.
- **Odo Binsenweis** — old lamp-warden of Distelgrund, Milo's master; dies (off-screen, gently) defending the
  lamp-house in chapter 1 after handing Milo the lantern.
- **Älteste Henna Krautwurz** — village elder, practical.
- **Irla Fennmoor** — ferrywoman and ranger of Moorwacht (ch. 3), brusque, helpful.
- **Hauptmann Varga Rotdorn** — bandit captain of the Räuberpass (ch. 4), formerly a toll-keeper who fed her
  people by robbing when the fires died. Can be spared (flag `vargaSpared`) — then her people help in ch. 8.
- **Meister Borgrim Kohlbart** — last smith of Tiefenhall (ch. 5), gruff dwarf, guards the cold
  Great Forge.
- **Die Weise Elinwe** — elven sage of Lirienhain (ch. 8), keeper of the Mondquell.
- **Vhar, der Dämmerfürst** — once **Erzwächter Vharen**, the last high lamp-warden. He saw Aldenthal burn when a
  beacon fire ran wild, lost everyone, and concluded that fire is the root of all grief: forge, war, pyre.
  He let his own fire go out and learned to spread the dusk: a quiet, cold, painless world where nothing burns and
  nothing is lost. He is calm, sorrowful, convinced he is merciful. He speaks to Milo across the story through
  cold reflections (water, ice, polished stone). He is wrong, not monstrous — until the last phase, when the dusk
  he fed wears him like a mask.

Speaker ids in chapter data: `milo`, `hero`, `narrator`, and npc ids (`odo`, `henna`, `irla`, `varga`, `borgrim`,
`elinwe`, `vhar`, …) defined in the chapter's `npcs` or spawned by an `npc` beat before they speak.
For a disembodied Vhar voice use an npc with model `ghost` placed out of sight or near a reflecting surface.

## Structure — ten chapters (~12 min each)

Each chapter: one biome/level, 12–20 main beats, 2–4 triggers (ambushes/secrets), 1–2 checkpoints, a signature
mechanic, at least one quiet character moment, a finale (boss from ch. 2 on; ch. 1 has a mini boss). Six chapters end
with a Wachfeuer rekindled (the visual reward: beacon lit, env shifts warmer, music `hope`).
Enemy level curve and expected hero level:

| # | id | Title | Biome / env | Enemy level | Hero level at end | Wachfeuer |
|---|---|---|---|---|---|---|
| 1 | ch01 | Asche über Distelgrund | meadow / dusk, ash | 1 | 2–3 | Dorffeuer von Distelgrund |
| 2 | ch02 | Der Flüsterwald | forest / night, fireflies→mist | 2 | 4 | – (Wegstein, resin for the lantern) |
| 3 | ch03 | Die Sümpfe von Moorwacht | marsh / fogday, mist | 3 | 6 | Wachturm Moorwacht |
| 4 | ch04 | Der Räuberpass | highland / overcast→storm | 4–5 | 8 | – (choice: Varga) |
| 5 | ch05 | Tiefenhall | mine / cave, embers | 6 | 10 | Die Große Esse |
| 6 | ch06 | Der Sturmgrat | mountain / storm, snow→blizzard | 7 | 12 | Gipfelfeuer |
| 7 | ch07 | Die Ruinen von Aldenthal | ruins / moonlit→gloom, ash | 8–9 | 14 | Bibliotheksleuchte (small) |
| 8 | ch08 | Lirienhain | grove / twilight, leaves | 10 | 16 | Der Mondquell |
| 9 | ch09 | Die Fahle Öde | waste / blizzard | 11 | 18 | – (Milo falters; lowest point) |
| 10 | ch10 | Die Dämmerfeste | citadel / gloom → sunrise | 12 | 19–20 | Das Morgenfeuer |

### 1 · Asche über Distelgrund
Dusk. Ash falls like snow. The protector arrives on the village road as the last hearth of Distelgrund goes out and
Fahlwichte swarm between the houses. Tutorial through play: move → first wichte (attack) → dodge prompt → reach the
lamp-house, where old Odo presses the lantern into Milo's hands (cutscene; Odo stays behind to hold the door —
later found gone, only his hat and pipe remain; quiet beat). Escort Milo across the village square, rescue two
villagers (interact: free a barred door; small fight), learn block/abilities, climb the beacon hill. **Defend**
Milo while he lights the Dorffeuer (first use of `defend`). Mini boss **Knochenknacker** (`haeuptling`) attacks the
hill; first Glutstoß tutorial (ember meter is filled by script). The beacon blazes; villagers gather; Älteste Henna
explains: seven Wachfeuer of old; if they burn again the dusk must retreat; the Morgenfeuer in the north is the
heart. Milo: "Ich wollte eigentlich nur Laternen putzen." They leave by the north gate.
Enemies: wicht, wicht_speer. Secret: chest behind the mill; lorestone at the old well.

### 2 · Der Flüsterwald
Night forest; the trees whisper with the voices of things that went out. The lantern runs low: **collect** Harz
(resin) from three wounded old trees while Fahlwölfe hunt in packs (they fear the light: Milo's `stay` near resin
points). Irrlichter lure off the path (trigger: following one leads to an ambush and a chest). A ruined elven
Wegstein: puzzle (three rune stones, `sequence`) opens the root-gate. Quiet moment by a dead campfire: the
protector's back-story (class-specific lines). First cold reflection of Vhar in a black pool ("Kleiner Hüter. Trag
sie nur weiter. Es wird leichter, wenn du sie fallen lässt."). `flee`-light sequence: a wolf pack drives them along
a ravine (`escort` with waves). Boss **Grauzahn, der Rudelvater** in a moonlit clearing; howl summons.
Enemies: fahlwolf, wicht, irrlicht, wicht_schamane (one, late). Reward: first weapon upgrade from a chest.

### 3 · Die Sümpfe von Moorwacht
Pale fog-day, water everywhere, plank walks. Ferrywoman Irla (npc) needs her winch repaired: Milo `repair` task
under attack (`defend`), then a raft crossing staged as `survive` on a small islet/dock while Moorkriecher climb
up. Levers raise sunken bridges (`interact` + `object bridge`). Schrate (brutes) guard the causeway — teaches
dodging telegraphed slams. The half-sunk **Wachturm Moorwacht**: climb, `puzzle` of braziers to drain the door,
boss **Die Moormutter** rises from the pool around the tower. After the fight Milo lights the tower beacon
(`defend` short, or direct `object` + cutscene). Fog thins (`env` → overcast). Irla gives a map north: the pass.
Enemies: moorkriecher, irrlicht, schrat, wicht_schamane. Secrets: two chests on side islets; lorestone about the
first Lampenwächter.

### 4 · Der Räuberpass
Highland heather, wind, standing stones, a toll road. Wegelagerer hold the pass — humans, hungry, not Fahle.
Ambush at a broken cart; a captured ranger/prisoners in cages (`interact` to free; they tell of Varga). Crossbow
nests on terraces (teaches closing distance / using cover; lever-gate). The bandit camp: `survive` an alarm, then
duel boss **Hauptmann Varga Rotdorn** in the palisade yard. **Choice** after the fight: spare her (flag
`vargaSpared=true`; she opens the toll gate, gives supplies, promises "Wenn euer Feuer brennt, kommen wir.") or send
her off in chains/let her go without trust (flag false; you take the toll chest: more gold). A storm rolls in;
during the night at camp Milo admits he wants to go home (key character beat; the ember dims, protector answers
class-specifically). No beacon here — the pass shrine's small flame is rekindled as a token (`shrine`).
Enemies: raeuber, raeuber_schuetze, raeuber_schlaeger, a few fahlwolf on the moor. 

### 5 · Tiefenhall
The dwarven mine-city, cold and dark; only the lantern lights the way (env `cave`; Milo's light radius matters).
Rußlinge (soot imps) pour from dead furnaces; Steinlinge wake where rune-seals broke. Meister Borgrim Kohlbart
(npc) holds the last hall. Tasks: ride/push the **mine cart** (escort along rails with Milo in it — `escort`),
re-seat three rune keys (`collect` Erzbrocken/Runensteine + `puzzle` at the seal door), cross the hall of pillars
in darkness (`flee` hazard `darkness` — the lantern sputters). Boss **Der Schlackenwächter** in the forge hall;
then **defend** Milo while he carries the Herdglut into the Great Forge — the hall floods with orange light (env →
warm cave variant, music `hope`). Dagna-specific lines here are extra emotional (her home); Borgrim forges an
upgrade (give item by class). 
Enemies: russling, steinling, wicht (deep-wichte), aschenschuetze (first hollow ones, foreshadowing).

### 6 · Der Sturmgrat
Mountain storm, snow, narrow ledges, rope bridge. Harpyien dive from the clouds (teaches ranged/ timing).
Frostgänger rise from old climbers' cairns. A hermit's hut (campfire rest, checkpoint, Milo cooks: humour beat).
Avalanche `flee` (hazard `avalanche`) down/across a gully. Wind-break puzzle: light three storm braziers in the
order the wind allows (`sequence`). Summit: **Kreischwind**, queen of the harpies, nests on the cold beacon.
After the boss: `defend` ignite the Gipfelfeuer in a blizzard; the clouds tear open for a moment — far north, a
black fortress under a dark halo: the Dämmerfeste. Vhar's reflection in the ice: he offers Milo rest.
Enemies: harpyie, frostgaenger, eisbrut, fahlwolf.

### 7 · Die Ruinen von Aldenthal
The burned city, moonlit, ash drifting; Kael's home (his lines are extra emotional). Hollow **Aschenritter** still
patrol their posts (teaches guard-break), Aschenschützen on walls, Aschenmagier in the plaza. Ghosts of citizens
(npc `ghost`, non-hostile) repeat their last evening. Milo must `read` the wardens' chronicle in the great library
while waves attack (**defend**) — he learns the truth: the fire that burned Aldenthal was the wardens' own beacon,
and Erzwächter Vharen survived. Lever puzzle to raise the portcullis; a `choice` to lay a ghost to rest (small
reward / lore). Boss **Der Aschenvogt** in the throne court. A small library lamp is rekindled; the ghosts fade in
peace (env → moonlit clear). 
Enemies: aschenritter, aschenschuetze, aschenmagier, wicht.

### 8 · Lirienhain
The last elven grove, twilight, silver leaves falling; Sylwen's home (her lines are extra emotional). A brief
respite: walk through the grove, talk to Elinwe, camp merchant-like gifts (give), Milo sees fireflies for the first
time since home. Then the dusk comes for the **Mondquell** (moonwell beacon): a three-stage **siege** — hold the
outer bridge (`fight` waves with allied elf_guard npcs), relight the ward braziers under attack (`puzzle` +
penalty), **defend** Milo at the Mondquell (longest defend of the game, mixed waves incl. Schattenalben that go
for Milo). If `vargaSpared`: Varga and her people arrive mid-siege (npc allies, bark lines) and one wave is
removed; otherwise an extra wave and Elinwe is wounded (lines change). Boss **Die Nachtweberin** descends when the
well lights. The well blazes silver-gold. Elinwe: the Morgenfeuer needs not a carrier but a keeper who chooses it.
Enemies: schattenalb, aschenritter, wicht_schamane, harpyie, fahlwolf.

### 9 · Die Fahle Öde
Frozen waste under the dark halo, white-out. Long, lonely, quiet (fewer but bigger fights). Milo is weakening: the
ember shrinks (script lowers his light: env `blizzard`→`gloom`). Mechanics: follow cairns between warming braziers
(`goto` chain with `flee` darkness timers — stay too long in the dark and the cold wins), `collect` Frostkerne to
open an ice gate, `escort` where Milo walks slowly and the hero must hold ground. Mid-chapter Milo collapses
(scripted), Vhar speaks gently and Milo answers him for the first time — refuses. The protector carries the
conversation (class lines), the ember flares (give ember, bark). Boss **Der Frostkoloss** on the frozen lake before
the citadel causeway. No beacon — but Milo relights his own lantern from a spark of the hero's (cutscene), which
is the emotional turn: "Es brennt nicht vom Harz. Es brennt von uns."
Enemies: frostgaenger, eisbrut, daemmergarde (first), schattenalb.

### 10 · Die Dämmerfeste
Black citadel under an eclipse halo. Gauntlet: outer wall (lever gate, Dämmergarde, Aschenmagier), the hall of
cold mirrors (Vhar's voice; `puzzle` to shatter three mirrors/obelisks in order, each spawns echoes of earlier
foes), the long stair (`escort` Milo upward through waves; allies from earlier chapters send help as barks/npcs
according to flags: Varga's people, Borgrim's gift, Irla's signal fire seen far south — beacons visible as tiny
lights on the horizon), checkpoint before the summit. **Vhar** — three phases: (1) the sorrowful duel, he does
not want to kill; (2) eclipse: darkness pools, Milo's light makes safe circles, `boss:phase` triggers lines;
(3) the dusk wears him: desperate, monstrous. At his fall he is only an old lamp-warden again; Milo offers him the
lantern's warmth; he lets go ("Es … wärmt ja doch."). **Final defend**: Milo climbs to the great bowl and lights
the **Morgenfeuer** (short, no enemies or only fading ones), env → `sunrise`, music `finale`, a cutscene pans over
Aldermark as all seven beacons answer. Epilogue lines class-specific; Milo: wants to go home — and put the
kettle on. `end` → credits.
Enemies: daemmergarde, aschenritter, aschenmagier, schattenalb, plus echoes (wicht, fahlwolf, frostgaenger).

## Recurring devices

- **Lorestones** (2 per chapter, `lorestone` props with `text`): short carved sayings of the Lampenwächter and
  fragments of Vharen's story, readable in any order. Example voice: "Ein Feuer, das man teilt, wird nicht
  kleiner."
- **Vhar's reflections**: ch. 2 (pool), ch. 6 (ice), ch. 7 (chronicle, indirect), ch. 9 (voice), ch. 10 (person).
- **Milo's recipes**: one silly food line per chapter at a rest point (Kartoffelkrapfen, Brombeermus, Pilzpfanne…).
- **Checkpoints**: after the first third and before the boss.
- **Rewards**: `give` xp after major beats (totals per chapter ≈ what the level table needs — the progression
  module's curve is authoritative; use ~250 xp × chapter index as the scripted total, the rest comes from kills),
  gold 40–120 per chapter, one guaranteed item per chapter (after boss), potions at checkpoints.
- **Flags**: `vargaSpared` (ch. 4), `ghostRested` (ch. 7), `irlaHelped` (ch. 3 optional side task), read lorestones.

## Authoring rules for chapters

- Pure data per `docs/ARCHITECTURE.md` §12; ids only from `src/story/schema.js`.
- Maps are corridors: 300–420 m wide, 500–800 m long; the main path 550–900 m with 5–8 clearings (arenas, r 14–26)
  spaced 60–120 m apart, 1–3 branches for secrets. Total authored play ≈ 11–13 min at validator estimate.
- Give every arena an identity through props (a ruin, a pond, standing stones, a camp) and compose vistas: put the
  beacon/landmark where the player sees it from far away along the path.
- Fights: 3–6 enemies per group early, up to 8–10 late in two or three waves; mix archetypes; never more than ~10
  alive at once (mobile). Always tell the player what to do via `text` (short imperative German).
- Every chapter must be completable by the autopilot (`tools/autoplay.mjs`) and pass `tools/validate.mjs`.
