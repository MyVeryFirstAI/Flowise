// Built-in German UI data: used when the game has not provided G.classes / G.abilities / G.items,
// plus static texts (tips, controls overview, credits). Pure data and small accessors.
import { G } from '../core/ctx.js';

const SHARED_TREE = [
  { id: 'vigor', name: 'Zähigkeit', desc: '+8 % Lebenspunkte pro Rang.', maxRank: 3 },
  { id: 'edge', name: 'Geübter Hieb', desc: '+6 % Angriff pro Rang.', maxRank: 3 },
  { id: 'breath', name: 'Langer Atem', desc: '+10 % Ausdauer pro Rang.', maxRank: 3 },
  { id: 'ward', name: 'Hüter der Glut', desc: 'Milo erleidet 10 % weniger Schaden pro Rang.', maxRank: 2, requires: 'vigor' },
  { id: 'focus', name: 'Ruhige Hand', desc: 'Fähigkeiten laden 6 % schneller pro Rang.', maxRank: 3, requires: 'edge' },
  { id: 'emberbond', name: 'Glutband', desc: 'Die Glut füllt sich 10 % schneller pro Rang.', maxRank: 2, requires: 'ward' },
];

const FALLBACK_CLASSES = {
  elf: {
    id: 'elf', name: 'Sylwen Nachtlaub', folk: 'Elfin', title: 'Waldläuferin', color: '#86c79b',
    desc: 'Schnell und treffsicher. Hält die Fahlen mit Bogen und Naturmagie auf Abstand.',
    base: { hp: 150, stamina: 120, atk: 22, def: 6, speed: 6.2 }, ratings: { attack: 4, defense: 2, speed: 5, magic: 3 },
    abilities: ['elf_volley', 'elf_roots', 'elf_windstep'], skillTree: SHARED_TREE,
  },
  dwarf: {
    id: 'dwarf', name: 'Dagna Erzhand', folk: 'Zwergin', title: 'Runenkriegerin', color: '#dda25c',
    desc: 'Unerschütterlich. Axt und Schild halten jede Linie, Runen brechen sie auf.',
    base: { hp: 230, stamina: 140, atk: 20, def: 14, speed: 4.6 }, ratings: { attack: 3, defense: 5, speed: 2, magic: 3 },
    abilities: ['dwarf_slam', 'dwarf_bulwark', 'dwarf_throw'], skillTree: SHARED_TREE,
  },
  human: {
    id: 'human', name: 'Kael Rabenmark', folk: 'Mensch', title: 'Klingenmagier', color: '#8fb4e6',
    desc: 'Vielseitig. Verbindet schnelle Schwertfolgen mit Feuer und Blitz.',
    base: { hp: 180, stamina: 130, atk: 21, def: 9, speed: 5.4 }, ratings: { attack: 4, defense: 3, speed: 3, magic: 5 },
    abilities: ['human_flameblade', 'human_chain', 'human_blink'], skillTree: SHARED_TREE,
  },
};

const FALLBACK_ABILITIES = {
  elf_volley: { id: 'elf_volley', name: 'Pfeilhagel', desc: 'Ein Schauer aus Pfeilen geht auf ein Gebiet nieder.', icon: 'bow', cooldown: 12, unlockLevel: 1 },
  elf_roots: { id: 'elf_roots', name: 'Dornenranken', desc: 'Ranken brechen aus dem Boden und fesseln Feinde im Umkreis.', icon: 'leaf', cooldown: 16, unlockLevel: 3 },
  elf_windstep: { id: 'elf_windstep', name: 'Windschritt', desc: 'Ein blitzschneller Satz, der kurz das Tempo erhöht.', icon: 'wind', cooldown: 10, unlockLevel: 5 },
  dwarf_slam: { id: 'dwarf_slam', name: 'Runenschlag', desc: 'Ein Hieb in den Boden lässt Runen bersten und wirft Feinde zurück.', icon: 'rune', cooldown: 12, unlockLevel: 1 },
  dwarf_bulwark: { id: 'dwarf_bulwark', name: 'Erzbollwerk', desc: 'Ein Runenschild schützt Dagna und Milo für kurze Zeit.', icon: 'shield', cooldown: 20, unlockLevel: 3 },
  dwarf_throw: { id: 'dwarf_throw', name: 'Axtwurf', desc: 'Die Axt fliegt in gerader Bahn und kehrt in die Hand zurück.', icon: 'axe', cooldown: 9, unlockLevel: 5 },
  human_flameblade: { id: 'human_flameblade', name: 'Flammenklinge', desc: 'Die Klinge entflammt und setzt Getroffene in Brand.', icon: 'flame', cooldown: 14, unlockLevel: 1 },
  human_chain: { id: 'human_chain', name: 'Kettenblitz', desc: 'Ein Blitz springt zwischen mehreren Feinden über.', icon: 'bolt', cooldown: 12, unlockLevel: 3 },
  human_blink: { id: 'human_blink', name: 'Aschenschritt', desc: 'Kael zerfällt zu Funken und erscheint hinter seinem Ziel.', icon: 'spark', cooldown: 15, unlockLevel: 5 },
};

const FALLBACK_ITEMS = {
  bow_ash: { id: 'bow_ash', name: 'Eschenbogen', desc: 'Leicht, zäh und verlässlich.', slot: 'weapon', rarity: 'common', classes: ['elf'], mods: { atk: 4 } },
  axe_iron: { id: 'axe_iron', name: 'Eisenaxt', desc: 'Schwer genug, um Zweifel zu spalten.', slot: 'weapon', rarity: 'common', classes: ['dwarf'], mods: { atk: 4 } },
  sword_steel: { id: 'sword_steel', name: 'Stahlklinge', desc: 'Ausgewogen und scharf geschliffen.', slot: 'weapon', rarity: 'common', classes: ['human'], mods: { atk: 4 } },
  armor_leather: { id: 'armor_leather', name: 'Gehärtetes Leder', desc: 'Schützt, ohne zu behindern.', slot: 'armor', rarity: 'common', mods: { def: 3, hp: 15 } },
  armor_mail: { id: 'armor_mail', name: 'Kettenhemd', desc: 'Dichte Ringe aus Tiefenhaller Stahl.', slot: 'armor', rarity: 'rare', mods: { def: 6, speed: -0.2 } },
  ring_glimmer: { id: 'ring_glimmer', name: 'Glimmerring', desc: 'Ein schwaches Leuchten liegt im Stein.', slot: 'trinket', rarity: 'rare', mods: { critChance: 0.04 } },
  charm_ember: { id: 'charm_ember', name: 'Funkenamulett', desc: 'Wärmt die Hand, die es hält.', slot: 'trinket', rarity: 'rare', mods: { hp: 20, stamina: 10 } },
};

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
  common: { name: 'Gewöhnlich', price: 40 }, uncommon: { name: 'Ungewöhnlich', price: 70 },
  rare: { name: 'Selten', price: 120 }, epic: { name: 'Episch', price: 220 }, legendary: { name: 'Legendär', price: 400 },
};

// Display of item modifiers: [label, isPercent].
export const MOD_LABELS = {
  atk: ['Angriff', false], def: ['Verteidigung', false], hp: ['Leben', false], hpMax: ['Leben', false],
  stamina: ['Ausdauer', false], staminaMax: ['Ausdauer', false], speed: ['Tempo', false],
  critChance: ['Kritische Treffer', true], crit: ['Kritische Treffer', true], critMult: ['Kritischer Schaden', true],
  poise: ['Standfestigkeit', false], cooldown: ['Abklingzeit', true], cdr: ['Abklingzeit', true],
  regen: ['Regeneration', false], emberGain: ['Glut-Aufladung', true], potionPower: ['Trankwirkung', true],
  lifesteal: ['Lebensraub', true], magic: ['Magie', false], block: ['Blockstärke', true],
};

export const POTION_PRICE = 30;
export const POTION_MAX = 6;

export const LORE_TIPS = [
  'Weiche im letzten Moment aus – für einen Atemzug bist du unverwundbar.',
  'Nur Milo kann die Herdglut tragen. Fällt er, bleibt dir wenig Zeit, ihm aufzuhelfen.',
  'Ist die Glut gefüllt, entfesselt Milo den Glutstoß: Er versengt die Fahlen und heilt euch beide.',
  'Gehaltene Angriffe treffen härter, kosten aber mehr Ausdauer.',
  'Die Fahlen meiden das Licht. Wo ein Wachfeuer brennt, hat die Dämmerung keine Macht.',
  'Schick Milo ins Versteck, wenn ein Kampf zu wild wird.',
  'Abseits des Weges warten Truhen und alte Lehrsteine.',
  'Im Nachtlager verteilst du Fähigkeitspunkte und kaufst beim Händler ein.',
  'Blocken kostet Ausdauer. Ist sie verbraucht, bricht deine Deckung.',
  'Das Verlöschen begann im Norden. Niemand weiß, wie viele Feuer noch brennen.',
  'Gegner kündigen ihre Angriffe an – achte auf die Zeichen am Boden.',
  'Jedes Volk Aldermarks kämpft anders. Ein neuer Beschützer erzählt dieselbe Reise neu.',
];

export const CONTROLS_UI = {
  touch: [
    ['Linke Bildhälfte', 'Bewegen (Steuerkreuz erscheint unter dem Daumen)'],
    ['Rechte Bildhälfte ziehen', 'Kamera drehen'],
    ['Große Taste', 'Angriff · gedrückt halten für schweren Angriff'],
    ['Ausweichen / Blocken', 'Rolle mit kurzer Unverwundbarkeit · Deckung halten'],
    ['Drei Fähigkeitstasten', 'Fähigkeiten deiner Klasse'],
    ['Glut', 'Milos Glutstoß, sobald die Anzeige voll ist'],
    ['Kleine Tasten oben', 'Milo anweisen · Ziel wechseln · Pause'],
  ],
  keys: [
    ['W A S D', 'Bewegen'], ['Maus', 'Kamera'], ['Linke Maustaste', 'Angriff (halten: schwer)'],
    ['Rechte Maustaste', 'Blocken / Zielen'], ['Leertaste', 'Ausweichen'], ['Q · E · R', 'Fähigkeiten'],
    ['X', 'Glutstoß'], ['H', 'Heiltrank'], ['F', 'Benutzen / Milo aufhelfen'], ['G', 'Milo anweisen'],
    ['Tab', 'Ziel wechseln'], ['Esc / P', 'Pause'], ['Enter', 'Dialog weiter'],
  ],
};

export const GAME_OVER_REASONS = {
  hero: '{hero} ist gefallen. Ohne Schutz erlischt die Herdglut in der Dämmerung.',
  milo: 'Milo ist gefallen. Niemand sonst kann die Herdglut tragen.',
  time: 'Die Zeit ist abgelaufen. Die Dämmerung hat euch eingeholt.',
};

export const EPILOGUE = [
  'Über der Dämmerfeste brennt das Morgenfeuer.',
  'Von Gipfel zu Gipfel antworten die Wachfeuer, und zum ersten Mal seit langer Zeit hebt sich die Sonne über Aldermark.',
  'Milo Distelkamm stellt die kleine Messinglaterne ab. Sie ist leer – und doch warm.',
  '{hero} sieht dem Licht nach, bis es das Tal erreicht. Der Weg war lang. Er hat sich gelohnt.',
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
