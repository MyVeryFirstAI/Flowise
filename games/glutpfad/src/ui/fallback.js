// Built-in German UI data: used when the game has not provided G.classes / G.abilities / G.items,
// plus static texts (tips, controls overview, credits). Pure data and small accessors.
import { G } from '../core/ctx.js';

// Compact stand-ins that mirror the ids and names of src/combat/{classes,abilities,items}.js.
const tree = (rows) => rows.map(([id, name, desc, maxRank, requires, minLevel]) => ({ id, name, desc, maxRank, requires, minLevel }));

const FALLBACK_CLASSES = {
  elf: {
    id: 'elf', name: 'Sylwen Nachtlaub', folk: 'Elfin', title: 'Waldläuferin', color: 0x7fc46a,
    desc: 'Schnell, leise, tödlich auf Distanz. Sylwen hält Feinde mit Pfeilen und Dornen fern und heilt mit dem Tau des Waldes.',
    base: { hp: 95, stamina: 110, atk: 11, def: 5, speed: 6.2 }, ratings: { attack: 4, defense: 2, speed: 5, magic: 3 },
    abilities: ['pfeilhagel', 'dornenranken', 'heilender_tau'],
    skillTree: tree([
      ['schnelle_sehne', 'Schnelle Sehne', '+6 % Angriff je Rang.', 3],
      ['falkenauge', 'Falkenauge', '+4 % Krit-Chance je Rang.', 3],
      ['windschritt', 'Windschritt', '+3 % Lauftempo und −8 % Ausweichkosten je Rang.', 3],
      ['durchschlag', 'Durchschlag', 'Aufgeladene Schüsse treffen härter und durchbohren einen weiteren Feind je Rang.', 2, 'schnelle_sehne'],
      ['zwillingspfeil', 'Zwillingspfeil', '15 % Chance je Rang auf einen zweiten Pfeil.', 2, 'falkenauge'],
      ['morgentau', 'Morgentau', 'Heilender Tau: +20 % Heilung je Rang.', 2],
      ['waldsegen', 'Waldsegen', '−12 % Abklingzeiten und +25 Leben.', 1, 'morgentau', 10],
    ]),
  },
  dwarf: {
    id: 'dwarf', name: 'Hilka Erzhand', folk: 'Zwergin', title: 'Runenkriegerin', color: 0xd08a3c,
    desc: 'Ein Bollwerk mit Axt und Schild. Hilka steht dort, wo es am schlimmsten ist, und weicht keinen Schritt.',
    base: { hp: 140, stamina: 120, atk: 12, def: 12, speed: 5.0 }, ratings: { attack: 3, defense: 5, speed: 2, magic: 3 },
    abilities: ['erdstoss', 'runenwall', 'axtwurf'],
    skillTree: tree([
      ['erzhaut', 'Erzhaut', '+3 Rüstung und +12 Leben je Rang.', 3],
      ['wuchtschlag', 'Wuchtschlag', '+6 % Angriff je Rang.', 3],
      ['schildmeisterin', 'Schildmeisterin', '−15 % Blockkosten je Rang.', 3],
      ['nachbeben', 'Nachbeben', 'Erdstoß: größerer Radius und längere Betäubung je Rang.', 2, 'wuchtschlag'],
      ['vergeltung', 'Vergeltung', 'Nach einem perfekten Block 4 s lang +25 % Schaden je Rang.', 2, 'schildmeisterin'],
      ['zaehigkeit', 'Zähigkeit', '+0,6 Leben pro Sekunde und +8 Ausdauer je Rang.', 3],
      ['bergkoenigin', 'Bergkönigin', 'Spaltschlag trifft 25 % härter, +30 Leben.', 1, 'erzhaut', 10],
    ]),
  },
  human: {
    id: 'human', name: 'Kael Rabenmark', folk: 'Mensch', title: 'Klingenmagier', color: 0xe0623a,
    desc: 'Klinge und Flamme im Gleichgewicht. Kael tanzt durch die Reihen der Feinde und lässt Feuer und Blitz für sich sprechen.',
    base: { hp: 115, stamina: 100, atk: 12.5, def: 8, speed: 5.6 }, ratings: { attack: 4, defense: 3, speed: 3, magic: 5 },
    abilities: ['flammenklinge', 'kettenblitz', 'feuerring'],
    skillTree: tree([
      ['klingentanz', 'Klingentanz', '+5 % Angriff je Rang.', 3],
      ['funkenflug', 'Funkenflug', '+8 % Feuerschaden je Rang.', 3],
      ['reflexe', 'Reflexe', '+3 % Krit-Chance und −8 % Ausweichkosten je Rang.', 3],
      ['glutklinge', 'Glutklinge', 'Flammenklinge hält länger und trifft härter je Rang.', 2, 'funkenflug'],
      ['riposte', 'Riposte', 'Nach einer perfekten Parade 4 s lang +20 % Schaden je Rang.', 2, 'reflexe'],
      ['ausdauer', 'Langer Atem', '+10 Ausdauer je Rang.', 3],
      ['aschenphoenix', 'Aschenphönix', '−10 % Abklingzeiten und 4 % Lebensraub.', 1, 'glutklinge', 10],
    ]),
  },
};

const ability = (id, name, icon, cooldown, unlockLevel, desc) => ({ id, name, icon, cooldown, unlockLevel, desc });
const FALLBACK_ABILITIES = Object.fromEntries([
  ability('pfeilhagel', 'Pfeilhagel', 'arrows', 14, 1, 'Fünf Wellen von Pfeilen regnen auf ein Gebiet herab und verlangsamen alle Feinde darin.'),
  ability('dornenranken', 'Dornenranken', 'leaf', 11, 2, 'Dornige Ranken brechen in einer Linie aus dem Boden und fesseln Feinde an Ort und Stelle.'),
  ability('heilender_tau', 'Heilender Tau', 'heal', 22, 4, 'Kühler Waldtau heilt Sylwen und Milo über sechs Sekunden.'),
  ability('erdstoss', 'Erdstoß', 'slam', 12, 1, 'Hilka rammt ihre Axt in den Boden. Die Erschütterung betäubt alle Feinde ringsum.'),
  ability('runenwall', 'Runenwall', 'rune', 20, 2, 'Ein Ring aus leuchtenden Runen schützt Hilka und Milo mit einem Schild.'),
  ability('axtwurf', 'Axtwurf', 'axe', 9, 4, 'Die Runenaxt durchschlägt jeden Feind auf ihrer Bahn – und kehrt in die Hand zurück.'),
  ability('flammenklinge', 'Flammenklinge', 'flame', 18, 1, 'Für kurze Zeit treffen Kaels Hiebe härter und setzen Feinde in Brand.'),
  ability('kettenblitz', 'Kettenblitz', 'bolt', 10, 2, 'Ein Blitz springt vom ersten Ziel auf bis zu vier weitere Feinde über.'),
  ability('feuerring', 'Feuerring', 'light', 16, 4, 'Ein Ring aus Flammen verbrennt alle Feinde in der Nähe und schleudert sie zurück.'),
].map((a) => [a.id, a]));

const item = (id, name, slot, rarity, price, mods, desc, classes) => ({ id, name, slot, rarity, price, mods, desc, classes });
const FALLBACK_ITEMS = Object.fromEntries([
  item('weapon_elf_1', 'Eschenbogen', 'weapon', 'common', 30, { atk: 2 }, 'Ein schlichter Jagdbogen aus dem Flüsterwald.', ['elf']),
  item('weapon_elf_2', 'Bogen der Dämmerwacht', 'weapon', 'uncommon', 104, { atk: 6, crit: 0.03 }, 'Getragen von den Spähern, die als Erste das Verlöschen kommen sahen.', ['elf']),
  item('weapon_dwarf_1', 'Schürferbeil', 'weapon', 'common', 30, { atk: 2 }, 'Halb Werkzeug, halb Waffe.', ['dwarf']),
  item('weapon_dwarf_2', 'Gratbrecher', 'weapon', 'uncommon', 104, { atk: 6, poise: 6 }, 'Schwer genug, um einen Wegelagerer samt Schild umzuwerfen.', ['dwarf']),
  item('weapon_human_1', 'Wachschwert', 'weapon', 'common', 30, { atk: 2 }, 'Ein wenig schartig, aber ehrlich.', ['human']),
  item('weapon_human_2', 'Grenzerklinge', 'weapon', 'uncommon', 104, { atk: 6, stamina: 10 }, 'Gemacht für lange Märsche und kurze Kämpfe.', ['human']),
  item('armor_elf_1', 'Waldläuferleder', 'armor', 'common', 30, { def: 3, hp: 10 }, 'Weiches Leder in den Farben des Unterholzes.', ['elf']),
  item('armor_elf_2', 'Schattenlaubgewand', 'armor', 'rare', 234, { def: 7, hp: 25, dodgeCostPct: -0.1 }, 'Raschelt nicht, selbst wenn man durch trockenes Laub rollt.', ['elf']),
  item('armor_dwarf_1', 'Schürfer-Kettenhemd', 'armor', 'common', 30, { def: 5, hp: 15 }, 'Klirrt gemütlich. Hält mehr aus, als es aussieht.', ['dwarf']),
  item('armor_human_1', 'Gefüttertes Wams', 'armor', 'common', 30, { def: 4, hp: 12 }, 'Warm, fest vernäht und mit vielen Taschen.', ['human']),
  item('flask_moss', 'Glutmoos-Flakon', 'trinket', 'common', 30, { potionPower: 0.3 }, 'Ein Fingerhut Glutmoos im Trank wärmt bis in die Zehen.'),
  item('ring_glimmer', 'Glimmerring', 'trinket', 'uncommon', 80, { crit: 0.05 }, 'Ein schmaler Ring, der im Dunkeln einen Hauch von Licht hält.'),
  item('vial_oil', 'Phiole mit Laternenöl', 'trinket', 'uncommon', 80, { emberGain: 0.35 }, 'Milo schwört, dass die Herdglut damit schneller Atem holt.'),
  item('stone_ward', 'Wachtstein', 'trinket', 'rare', 234, { def: 4, hp: 25 }, 'Ein Splitter aus dem Sockel eines alten Wachfeuers.'),
].map((it) => [it.id, it]));

/** Class definitions (game data when available). */
export const getClasses = () => G.classes ?? FALLBACK_CLASSES;
/** Ability definitions (game data when available). */
export const getAbilities = () => G.abilities ?? FALLBACK_ABILITIES;
/** Item definitions (game data when available). */
export const getItems = () => G.items ?? FALLBACK_ITEMS;

/** Fixed presentation data per class id (order, sigil icon, fallback ratings 1..5). */
export const CLASS_UI = {
  elf: { icon: 'elf', ratings: { attack: 4, defense: 2, speed: 5, magic: 3 } },
  dwarf: { icon: 'dwarf', ratings: { attack: 3, defense: 5, speed: 2, magic: 3 } },
  human: { icon: 'human', ratings: { attack: 4, defense: 3, speed: 3, magic: 5 } },
};

export const STAT_LABELS = [['attack', 'Angriff'], ['defense', 'Verteidigung'], ['speed', 'Tempo'], ['magic', 'Magie']];

export const DIFFICULTY_UI = [
  { id: 'story', name: 'Geschichte', desc: 'Für die Erzählung: schwächere Gegner, Milo hält mehr aus.' },
  { id: 'normal', name: 'Abenteuer', desc: 'Ausgewogen: so ist die Reise gedacht.' },
  { id: 'hard', name: 'Heldenmut', desc: 'Fordernd: Gegner sind zäher und treffen härter.' },
];

export const SLOT_UI = [
  { id: 'weapon', name: 'Waffe', icon: 'sword' },
  { id: 'armor', name: 'Rüstung', icon: 'armor' },
  { id: 'trinket', name: 'Talisman', icon: 'ring' },
];

export const RARITY_UI = {
  common: { name: 'Gewöhnlich', price: 30 }, uncommon: { name: 'Ungewöhnlich', price: 80 },
  rare: { name: 'Selten', price: 180 }, epic: { name: 'Episch', price: 380 }, legendary: { name: 'Legendär', price: 800 },
};

// Display of item modifiers: [label, isPercent] (same keys as MOD_LABELS in combat/items.js; G.modLabels wins).
const MOD_LABELS = {
  atk: ['Angriff', false], def: ['Rüstung', false], hp: ['Leben', false], stamina: ['Ausdauer', false],
  poise: ['Standfestigkeit', false], regen: ['Leben pro Sekunde', false], speed: ['Lauftempo', false],
  crit: ['Krit-Chance', true], critChance: ['Krit-Chance', true], critMult: ['Krit-Schaden', true],
  staminaRegenPct: ['Ausdauerregeneration', true], cooldown: ['Abklingzeit', true], lifesteal: ['Lebensraub', true],
  potionPower: ['Trankwirkung', true], xpPct: ['Erfahrung', true], goldPct: ['Goldfund', true],
  emberGain: ['Glutaufladung', true], dodgeCostPct: ['Ausweichkosten', true], blockCostPct: ['Blockkosten', true],
  fireDmgPct: ['Feuerschaden', true], natureDmgPct: ['Naturschaden', true], lightDmgPct: ['Lichtschaden', true],
  physDmgPct: ['Waffenschaden', true], dmgPct: ['Schaden', true], resFire: ['Feuerresistenz', true], resFrost: ['Frostresistenz', true],
  resShadow: ['Schattenresistenz', true], resNature: ['Naturresistenz', true], thornsPct: ['Dornen', true],
  killHealPct: ['Leben pro besiegtem Feind', true], lowHpAtkPct: ['Schaden bei wenig Leben', true],
  fullHpDmgPct: ['Schaden gegen unverletzte Feinde', true],
};
// Mods where a negative value is the improvement.
const LOWER_IS_BETTER = new Set(['cooldown', 'dodgeCostPct', 'blockCostPct']);

/** [label, isPercent] for a mod key. */
export const modLabel = (key) => G.modLabels?.[key] ?? MOD_LABELS[key] ?? [key.charAt(0).toUpperCase() + key.slice(1), false];
/** +1 when `delta` of this mod is an improvement, −1 when it is worse, 0 when equal. */
export const modSign = (key, delta) => Math.sign(delta) * (LOWER_IS_BETTER.has(key) ? -1 : 1);

export const POTION_MAX = 5;
/** Potion price at the camp merchant (same curve as combat/items.js). */
export const potionPrice = () => 25 + 5 * Math.min(9, Math.max(0, G.profile?.chapterIndex ?? 0));
/** Share of the purchase price paid back when selling. */
export const SELL_RATE = 0.4;

/** Story indices of the chapters that end with a lit Wachfeuer. */
export const BEACON_CHAPTERS = [0, 2, 4, 5, 6, 7, 9];

export const LORE_TIPS = [
  'Weiche im letzten Moment aus – für einen Atemzug bist du unverwundbar.',
  'Nur Milo kann die Herdglut tragen. Fällt er, bleibt dir wenig Zeit, ihm aufzuhelfen.',
  'Ist die Glut gefüllt, entfesselt Milo den Glutstoß: Er versengt die Fahlen und heilt euch beide.',
  'Gehaltene Angriffe treffen härter, kosten aber mehr Ausdauer.',
  'Wärme lockt die Fahlen an, helles Licht tut ihnen weh. Milos Glut kann beides.',
  'Schick Milo ins Versteck, wenn ein Kampf zu wild wird.',
  'Abseits des Weges warten Truhen und alte Lehrsteine.',
  'Im Nachtlager verteilst du Fähigkeitspunkte und kaufst beim Händler ein.',
  'Blocken kostet Ausdauer. Ist sie verbraucht, bricht deine Deckung.',
  'Das Verlöschen begann im Norden. Niemand weiß, wie viele Feuer noch brennen.',
  'Gegner kündigen ihre Angriffe an – achte auf die Zeichen am Boden.',
  'Jedes Volk Aldermarks kämpft anders. Ein neuer Beschützer erzählt dieselbe Reise neu.',
];

/** Controls in teaching order: input action (or gesture), name, key cap, and what to do on a touch screen / with keys. */
export const CONTROLS_UI = [
  { action: 'move', name: 'Bewegen', key: 'W A S D', touch: 'Links Daumen auflegen und ziehen', keys: 'Laufen in Blickrichtung der Kamera' },
  { action: 'look', name: 'Umsehen', key: 'Maus', touch: 'Rechts über das Bild wischen', keys: 'Maus bewegen' },
  { action: 'attack', name: 'Angriff', key: 'Maus links', touch: 'Halten für einen schweren Hieb', keys: 'Halten für einen schweren Hieb' },
  { action: 'dodge', name: 'Ausweichen', key: 'Leertaste', touch: 'Kurz unverwundbar, kostet Ausdauer', keys: 'Kurz unverwundbar, kostet Ausdauer' },
  { action: 'block', name: 'Blocken', key: 'Maus rechts', touch: 'Halten; mit dem Bogen: zielen', keys: 'Halten; mit dem Bogen: zielen' },
  { action: 'ability1', name: 'Fähigkeiten', key: 'Q  E  R', touch: 'Drei Tasten im äußeren Bogen', keys: 'Drei Fähigkeiten, zwei davon später' },
  { action: 'ember', name: 'Glutstoß', key: 'X', touch: 'Sobald Milos Glut voll ist', keys: 'Sobald Milos Glut voll ist' },
  { action: 'potion', name: 'Heiltrank', key: 'H', touch: 'Gibt Leben zurück', keys: 'Gibt Leben zurück' },
  { action: 'interact', name: 'Benutzen', key: 'F', touch: 'Truhen, Hebel, Milo helfen', keys: 'Truhen, Hebel, Milo helfen' },
  { action: 'command', name: 'Milo anweisen', key: 'G', touch: 'Folgen oder verstecken', keys: 'Folgen oder verstecken' },
  { action: 'target', name: 'Ziel wechseln', key: 'Tab', touch: 'Hält den Blick auf einem Gegner', keys: 'Hält den Blick auf einem Gegner' },
  { action: 'pause', name: 'Pause', key: 'Esc', touch: 'Fähigkeiten, Ausrüstung, Einstellungen', keys: 'Fähigkeiten, Ausrüstung, Einstellungen' },
];
const EXTRA_KEYS = { ability2: 'E', ability3: 'R', skip: 'Enter' };
/** Key cap text for an input action. */
export const keyLabel = (action) => CONTROLS_UI.find((c) => c.action === action && c.action !== 'ability1')?.key ?? EXTRA_KEYS[action] ?? 'Q';

export const GAME_OVER_REASONS = {
  hero: '{hero} ist gefallen. Ohne Schutz erlischt die Herdglut in der Dämmerung.',
  milo: 'Milo ist gefallen. Niemand sonst kann die Herdglut tragen.',
  time: 'Die Zeit ist abgelaufen. Die Dämmerung hat euch eingeholt.',
};

export const EPILOGUE = [
  'Im Lampenhaus von Distelgrund hängt wieder ein Hut am Haken. Er ist seinem Besitzer immer noch zu groß.',
  {
    elf: 'Im Sommer lernt Milo schwimmen. Sylwen sagt, er lüge inzwischen deutlich besser.',
    dwarf: 'In Tiefenhall gibt es dienstags Krapfen. Haken einundvierzig ist wieder besetzt.',
    human: 'In Aldenthal deckt Kael das Dach der Bäckerei. Milo hält die Leiter. Beides wird schief.',
  },
  'Auf dem Sturmgrat zählt jemand jeden Abend sieben Feuer. Manchmal acht.',
  'Und jeden Abend kürzt Milo den Docht.',
];

export const CREDITS = [
  { head: 'Glutpfad', lines: ['Die letzte Flamme', 'Ein Abenteuer aus Aldermark'] },
  { head: 'Geschichte, Welt und Figuren', lines: ['Eigens für dieses Spiel erdacht'] },
  { head: 'Landschaften, Figuren und Kreaturen', lines: ['Vollständig im Code erzeugt – ohne eine einzige Bilddatei'] },
  { head: 'Musik und Klang', lines: ['In Echtzeit synthetisiert'] },
  { head: 'Technik', lines: ['three.js (MIT-Lizenz)', 'Reines JavaScript, läuft direkt im Browser'] },
  { head: 'Entwurf und Umsetzung', lines: ['Erstellt mit Claude Code'] },
  { head: 'Danke', lines: ['Danke, dass du die Flamme getragen hast.'] },
];
