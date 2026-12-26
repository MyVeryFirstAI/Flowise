// Chapter 10 – Die Dämmerfeste. The last climb, a grieving man instead of a dark lord, and a quiet morning.
// Pays off flags from earlier chapters: irlaHelped (3), vargaSpared (4), borgrimGift (5), ghostRested (7), lichtGelassen (9).
/** Vharen without his crown: an old man in the grey robe of a warden, his lantern dead at the belt. */
const VHAREN = {
  height: 1.8,
  colors: { skin: 0xb89c8c, torso: 0x3c3a44, sleeve: 0x34323c, legs: 0x2c2a32, boots: 0x26222a, belt: 0x4a4038, cloak: 0x2c2a34, trim: 0x6a6470, glow: 0x101014 },
  hair: { style: 'long', length: 0.5 }, beard: { style: 'short', color: 0xc8c4c0 },
  outfit: [['boots', { height: 0.4 }], ['skirt', { length: 0.95, flare: 0.36, color: 0x3c3a44, trim: 0x6a6470, rows: 5 }], ['belt', { width: 1.2, buckle: false }],
    ['cloak', { length: 0.75, color: 0x2c2a34, bones: 3, clasp: false, tattered: true }], ['scarf', { color: 0x55505c, tail: false, size: 1.2 }]],
  weapons: [{ id: 'lantern', slot: 'hipR', name: 'lantern', stow: false, opts: { size: 1.1, color: 0x54504a, glass: 0x1a1a20, dead: true } }],
};

export default {
  id: 'ch10', index: 9, title: 'Die Dämmerfeste', subtitle: 'Kapitel 10',
  recap: 'Fünf Schalen brennen in der Öde, und Milos Laterne ist heller als je zuvor. Hinter der schwarzen Mauer wartet Vhar, der früher Vharen hieß. Und ganz oben steht die letzte große Schale.',
  enemyLevel: 12, music: 'citadel',
  env: { preset: 'gloom', weather: 'ash', weatherIntensity: 0.4, fogDensity: 0.0105 },
  terrain: {
    size: [320, 470], cell: 2, seed: 5279, biome: 'citadel',
    path: [[160, 30], [160, 66], [160, 118], [176, 140], [176, 194], [164, 212], [140, 236], [128, 268], [146, 300], [160, 318], [160, 354], [160, 392], [160, 416]],
    rise: [0, 0, 0, 1, 2, 4, 14, 24, 35, 40, 41, 47, 50],
    corridor: { width: 11, wall: 13, roughness: 0.4, branchWidth: 7, drop: 0.5 },
    clearings: [{ at: 'rufhof', r: 19 }, { at: 'wache', r: 10 }, { at: 'spiegel', r: 20 }, { at: 'absatz', r: 13 }, { at: 'gipfel', r: 30 }, { at: 'morgen', r: 15 }],
    branches: [[[160, 84], [130, 88], [112, 96]]],
    relief: 3,
  },
  pois: {
    start: [160, 34], rufhof: [160, 66], kessel: [152, 59], wache: [112, 96], tor: [160, 104], vorhof: [160, 120], spiegel: [176, 164], spiegeltor: [176, 192],
    absatz: [128, 268], gipfel: [160, 354], morgen: [160, 414],
  },
  props: [
    // court of the calling bowls: each burns when its beacon burns, far away
    { type: 'brazier', id: 'ruf1', at: [154, 57], variant: 1, scale: 1.5, lit: true }, { type: 'brazier', id: 'ruf2', at: [148.5, 66], variant: 1, scale: 1.5, lit: true },
    { type: 'brazier', id: 'ruf3', at: [153, 76], variant: 1, scale: 1.5, lit: true }, { type: 'brazier', id: 'ruf4', at: [167, 76], variant: 1, scale: 1.5, lit: true },
    { type: 'brazier', id: 'ruf5', at: [171.5, 66], variant: 1, scale: 1.5, lit: true }, { type: 'brazier', id: 'ruf6', at: [166, 57], variant: 1, scale: 1.5, lit: true },
    { type: 'brazier', id: 'ruf7', at: [160, 67], variant: 1, scale: 2.2 },
    { type: 'lorestone', id: 'lore_ruf', at: [152, 47], rot: 0.5, text: 'Sieben Schalen, sieben Feuer. Brennt es in der Ferne, so brennt es hier. Dann weiß der Wächter: Ihr seid noch da.' },
    { type: 'statue', at: [144, 73], rot: 1.9 }, { type: 'statue', at: [176, 73], rot: -1.9 },
    { type: 'chest', id: 'kiste', at: [170, 50], rot: -0.8, loot: { gold: 30, potions: 1 } }, { type: 'cart', id: 'schlitten', at: [173.5, 56], rot: 0.5, variant: 2 },
    { type: 'crate', at: [171.5, 47], rot: 0.4 }, { type: 'campfire', id: 'kesselfeuer', at: [148, 56], lit: false },
    // over it hangs a pot, and the crate beside it carries two bowls (beats `thing`)
    { type: 'crate', at: [147.4, 60.6], rot: 0.5 },
    { type: 'brazier', id: 'licht1', at: [153, 35], scale: 0.5 }, { type: 'brazier', id: 'licht2', at: [167, 39], scale: 0.5 }, { type: 'brazier', id: 'licht3', at: [154, 42], scale: 0.5 },
    // outer wall
    { type: 'gate', id: 'tor', at: 'tor' }, { type: 'citadel_wall', from: [134, 104], to: [156, 104], height: 13 }, { type: 'citadel_wall', from: [164, 104], to: [186, 104], height: 13 },
    { type: 'tower', at: [147, 107], variant: 1, scale: 1.3, lit: false }, { type: 'tower', at: [173, 107], variant: 1, scale: 1.3, lit: false },
    { type: 'banner', at: [154, 99], variant: 1, rot: 3.1 }, { type: 'banner', at: [166, 99], variant: 1, rot: 3.1 },
    // guard post with the lever
    { type: 'lever', id: 'torhebel', at: [108, 99], rot: 1.2 }, { type: 'torch', at: [105, 92] }, { type: 'crate', at: [106, 103], variant: 1 }, { type: 'barrel', at: [117, 103] },
    { type: 'chest', id: 'truhe_wache', at: [113, 104], rot: 3.2, loot: { gold: 40, potions: 1 } }, { type: 'banner', at: [104, 97], variant: 1, rot: 1.6 },
    // forecourt behind the gate
    { type: 'pillar', at: [152, 116], variant: 1 }, { type: 'pillar', at: [168, 116], variant: 1 }, { type: 'pillar', at: [157, 130], variant: 1 },
    // hall of cold mirrors: an oath, a kitchen table, a night
    { type: 'ice_pillar', at: [193, 160], variant: 2, scale: 1.7 }, { type: 'brazier', id: 'spEid', at: [189, 160.5], variant: 1 }, { type: 'statue', at: [191, 152], rot: -1.2 }, { type: 'banner', at: [193, 167], variant: 2, rot: -1.5 },
    { type: 'ice_pillar', at: [163, 179], variant: 2, scale: 1.7 }, { type: 'brazier', id: 'spTisch', at: [166, 175.5], variant: 1 }, { type: 'altar', at: [160, 172], rot: 1.2 }, { type: 'torch', at: [160.9, 174.3], scale: 0.8 }, { type: 'brazier', id: 'schaleKlein', at: [160.15, 1.32, 172.75], scale: 0.2 }, { type: 'stumps', at: [163, 170], r: 1.5, density: 1 },
    { type: 'ice_pillar', at: [189, 179], variant: 2, scale: 1.7 }, { type: 'brazier', id: 'spNacht', at: [186, 175.5], variant: 1 }, { type: 'ruin_arch', at: [193, 173], rot: 2.2, variant: 1 }, { type: 'rubble', at: [192, 178], r: 5, density: 1 },
    { type: 'ice_pillar', at: [159, 163], variant: 1, scale: 1.1 }, { type: 'ice_pillar', at: [192, 150], variant: 1, scale: 0.9 }, { type: 'ice_pillar', at: [171, 184], variant: 1, scale: 0.8 }, { type: 'ice_pillar', at: [181, 184], variant: 1, scale: 0.8 }, { type: 'pillar', at: [160, 156], variant: 0 }, { type: 'pillar', at: [165, 148], variant: 0 }, { type: 'pillar', at: [187, 148], variant: 0 },
    { type: 'gate', id: 'spiegeltor', at: 'spiegeltor' }, { type: 'citadel_wall', from: [152, 192], to: [172, 192], height: 11 }, { type: 'citadel_wall', from: [180, 192], to: [200, 192], height: 11 },
    // the climb
    { type: 'pillar', at: [156, 206], variant: 1 }, { type: 'pillar', at: [169, 218], variant: 1 }, { type: 'pillar', at: [134, 230], variant: 1 }, { type: 'pillar', at: [148, 242], variant: 1 },
    { type: 'banner', at: [126, 248], variant: 1, rot: 0.4 }, { type: 'banner', at: [142, 254], variant: 1, rot: 0.4 },
    { type: 'lorestone', id: 'lore_dienst', at: [120, 274], rot: 2.0, text: 'Dem neuen Erzwächter zum Dienstantritt: Morgens erst anheizen, dann frühstücken. Nie umgekehrt.' },
    { type: 'statue', at: [118, 264], rot: 1.5 }, { type: 'pillar', at: [129, 284], variant: 1 }, { type: 'pillar', at: [148, 288], variant: 1 },
    { type: 'pillar', at: [143, 312], variant: 1 }, { type: 'pillar', at: [159, 304], variant: 1 },
    // summit: cold lamps in a wide ring, the great bowl above them
    { type: 'brazier', id: 'kalt1', at: [135, 342], variant: 1, scale: 1.3 }, { type: 'brazier', id: 'kalt2', at: [185, 342], variant: 1, scale: 1.3 },
    { type: 'brazier', id: 'kalt3', at: [138, 371], variant: 1, scale: 1.3 }, { type: 'brazier', id: 'kalt4', at: [182, 371], variant: 1, scale: 1.3 },
    { type: 'pillar', at: [133, 354], variant: 2, scale: 1.3 }, { type: 'pillar', at: [187, 354], variant: 2, scale: 1.3 }, { type: 'pillar', at: [145, 379], variant: 2, scale: 1.3 }, { type: 'pillar', at: [175, 379], variant: 2, scale: 1.3 },
    { type: 'pillar', at: [142, 332], variant: 2, scale: 1.3 }, { type: 'pillar', at: [178, 332], variant: 2, scale: 1.3 },
    { type: 'brazier', id: 'lampe', at: [156.5, 360], scale: 0.6 },
    { type: 'statue', at: [150, 405], rot: 0.8 }, { type: 'statue', at: [170, 405], rot: -0.8 }, { type: 'beacon', id: 'morgenfeuer', at: [160, 421], rot: 3.14, scale: 1.4 },
  ],
  npcs: [],
  triggers: [
    { id: 'truhenwache', at: 'wache', r: 11, run: [
      { do: 'say', mode: 'bark', lines: [{ who: 'milo', text: 'Eine Wachstube ohne einen einzigen Krümel. Unheimlich.' }] },
    ] },
    { id: 'aufgang', at: [140, 236], r: 9, run: [
      { do: 'say', mode: 'bark', lines: [{ who: 'vhar', text: 'So viele Schritte, kleiner Hüter. Und keiner davon war deine Idee.' }, { who: 'milo', text: 'Die ersten hundert nicht. Danach schon.' }] },
    ] },
    { id: 'lichterkette', at: [148, 302], r: 9, run: [
      { do: 'if', flag: 'lichtGelassen', then: [{ do: 'say', mode: 'bark', lines: [{ who: 'milo', text: 'Unten kommen Lichter über den Damm. Kleine, eins hinter dem anderen. Das sind Leute!' }] }] },
    ] },
  ],
  script: [
    { do: 'title' },
    { do: 'cutscene', shots: [
      { from: [160, 5, 34], to: [160, 9, 42], lookAt: [160, 3, 72], dur: 4.5, say: [{ who: 'narrator', text: 'Hinter der ersten Mauer liegt ein Hof mit sieben Schalen. Sechs davon brennen.' }] },
    ] },
    { do: 'goto', to: [160, 54], r: 7, text: 'Geh in den Hof der sieben Schalen' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Kein Holz, kein Öl. Und die da riecht nach Kartoffeln. Das ist … das ist Distelgrund!' },
      { who: 'hero', text: { elf: 'Und dort ist Glockenhain. Niemand sonst brennt so still.', dwarf: 'Und die da prustet wie unsere Esse. Das IST unsere Esse!', human: 'Und die kleine dort ist Aldenthal. Sie brennt sehr ordentlich.' } },
    ] },
    { do: 'interact', text: 'Öffne die Kiste mit der Zwergenrune', object: 'kiste', prompt: 'Kiste öffnen' },
    { do: 'if', flag: 'borgrimGift', equals: 'ruestung', then: [{ do: 'give', item: 'armor_t3' }], else: [{ do: 'give', item: 'weapon_t5' }] },
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'milo', text: 'Von Borgrim. Auf dem Zettel steht: „Tor war zu. Kiste passte über die Mauer.“ Für ihn ist das fast ein Gedicht.' },
    ] },
    { do: 'if', flag: 'vargaSpared', then: [
      { do: 'npc', id: 'varga', model: 'varga', name: 'Varga Rotdorn', at: [159, 110], yaw: 3.1, ally: 'soldier', order: 'hold' },
      { do: 'npc', id: 'schuetze', model: 'raeuber_schuetze', name: 'Hanne', at: [163, 111], yaw: 3.1, ally: 'archer', order: 'hold' },
      { do: 'object', id: 'tor', set: { open: true } },
      { do: 'goto', to: [160, 98], r: 6, text: 'Geh zum offenen Tor' },
      { do: 'say', lines: [
        { who: 'varga', text: 'Ihr kommt spät. Wir sind über die Ostmauer.' },
        { who: 'milo', text: 'Varga! Was kostet der Durchgang?' },
        { who: 'varga', text: 'Dich? Nichts, Barfuß. Klingen hoch, sie kommen.' },
      ] },
      { do: 'fight', text: 'Halte das Tor mit Varga', groups: [{ type: 'daemmergarde', count: 1, at: [172, 134], spread: 6 }, { type: 'aschenschuetze', count: 1, at: 'vorhof', spread: 8 }] },
      { do: 'say', mode: 'bark', async: true, lines: [{ who: 'varga', text: 'Geht! Wir räumen hier unten auf.' }] },
    ], else: [
      { do: 'goto', to: [160, 94], r: 7, text: 'Geh zum Tor der Festung' },
      { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Zu. Aber da seitlich geht ein Gang ab. Tore haben immer irgendwo einen Hebel.' }] },
      { do: 'fight', text: 'Besiege die Torwache', groups: [{ type: 'daemmergarde', count: 1, at: [160, 96], spread: 4 }, { type: 'aschenmagier', count: 1, at: [150, 90], spread: 5 }] },
      { do: 'interact', text: 'Lege den Torhebel in der Wachstube um', object: 'torhebel', prompt: 'Hebel umlegen', set: { on: true } },
      { do: 'object', id: 'tor', set: { open: true } },
    ] },
    { do: 'give', xp: 700, gold: 25 },
    { do: 'goto', to: [172, 140], r: 7, text: 'Geh durch das Tor in die Festung' },
    { do: 'checkpoint', id: 'cp1' },
    { do: 'env', set: { preset: 'gloom', weather: 'none', fogDensity: 0.014, skyHorizon: 0x3b5478, fogColor: 0x2b3546 }, dur: 5 },
    { do: 'say', lines: [
      { who: 'vhar', text: 'Mein Spiegelsaal. Was hier friert, tut nicht mehr weh.' },
      { who: 'milo', text: 'Ein Schwur. Ein Küchentisch. Ein brennendes Tor. Das ist dein Leben.' },
      { who: 'vhar', text: 'Eures habe ich auch hier.' },
    ] },
    { do: 'fight', text: 'Besiege die Echos in den Spiegeln', groups: [{ type: 'wicht', count: 2, at: 'spiegel', spread: 11 }, { type: 'frostgaenger', count: 1, at: 'spiegel', spread: 11 }] },
    { do: 'puzzle', text: 'Taue die drei Spiegel in der richtigen Reihenfolge auf', kind: 'sequence', objects: ['spNacht', 'spEid', 'spTisch'], order: [1, 2, 0],
      hint: [{ who: 'vhar', text: 'Erst kam der Eid. Dann der Tisch mit den zwei Schalen. Dann die Nacht.' }, { who: 'milo', text: 'Statue, Tisch, verbrannter Bogen. Der Reihe nach.' }],
      penalty: [{ type: 'irrlicht', count: 2, at: 'spiegel', spread: 10 }] },
    { do: 'object', id: 'spiegeltor', set: { open: true } },
    { do: 'env', set: { preset: 'gloom', weather: 'none', fogDensity: 0.009, ambientIntensity: 2.4, exposure: 1.9 }, dur: 0.6 },
    { do: 'cutscene', shots: [
      { from: [185.6, 1.8, 157.4], lookAt: [191, 2.2, 152.8], to: [186, 1.8, 157.1], dur: 2.4 },
      { from: [162.6, 1.8, 173.4], lookAt: [160, 1.6, 172.1], to: [162, 1.75, 173], dur: 5, say: [{ who: 'milo', text: 'Im zweiten Spiegel standen zwei Schalen auf dem Tisch. Eine große und eine kleine.' }] },
      { from: [186.6, 1.8, 172], lookAt: [191.6, 2, 175.4], to: [186.2, 1.9, 171.6], dur: 2.2 },
    ] },
    { do: 'give', xp: 700, gold: 20 },
    { do: 'env', set: { preset: 'gloom', weather: 'ash', weatherIntensity: 0.4, fogDensity: 0.0085 }, dur: 6 },
    { do: 'goto', to: [164, 212], r: 7, text: 'Geh durch den Spiegelsaal zum Aufgang' },
    { do: 'if', flag: 'vargaSpared', then: [
      { do: 'escort', text: 'Geh mit Milo den Aufgang hinauf', path: [[156, 220], [140, 236], 'absatz'], speed: 2.8,
        waves: [{ atPoint: 1, groups: [{ type: 'schattenalb', count: 1, at: [133, 254], spread: 6 }] }] },
    ], else: [
      { do: 'escort', text: 'Geh mit Milo den Aufgang hinauf', path: [[156, 220], [140, 236], 'absatz'], speed: 2.8,
        waves: [{ atPoint: 1, groups: [{ type: 'aschenritter', count: 1, at: [133, 254], spread: 6 }] }] },
    ] },
    { do: 'if', flag: 'lichtGelassen', then: [{ do: 'object', id: 'licht1', set: { lit: true } }, { do: 'object', id: 'licht2', set: { lit: true } }, { do: 'object', id: 'licht3', set: { lit: true } }] },
    { do: 'env', set: { preset: 'gloom', weather: 'none', fogDensity: 0.0028 }, dur: 0.5 },
    { do: 'cutscene', shots: [
      { from: [160, 27, 116], to: [160, 34, 124], lookAt: [160, 1, 58], dur: 5, say: [{ who: 'milo', text: 'Schau zurück! Man sieht die Schalen bis hier oben.' }] },
    ] },
    { do: 'env', set: { preset: 'gloom', weather: 'ash', weatherIntensity: 0.4, fogDensity: 0.0075 }, dur: 5 },
    { do: 'if', flag: 'irlaHelped', then: [{ do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Ganz hinten ist noch eins, das steht in keinem Lampenbuch. Irlas Notfeuer! Es meint uns.' }] }] },
    { do: 'goto', to: [160, 324], r: 7, text: 'Steig zum Gipfel hinauf' },
    { do: 'give', xp: 700, potions: 1 },
    { do: 'checkpoint', id: 'cp2' },
    { do: 'boss', id: 'vhar', at: [160, 360], text: 'Besiege Vhar', music: 'finale', intro: [
      { who: 'vhar', text: 'Ich habe euch kommen hören. Ihr redet viel, unterwegs.' },
      { who: 'milo', text: 'Das ist die Angst. Ist dir das mit dem Herd eingefallen?' },
      { who: 'vhar', text: 'Nein. Da ist nur noch Rauch.' },
      { who: 'vhar', text: 'Stell die Laterne ab, kleiner Hüter. Dann verliert nie wieder jemand etwas.' },
      { who: 'hero', text: { elf: 'Auch ein Wald ohne Bäume verliert kein Laub. Nein, Vharen.', dwarf: 'Nix da. Und jetzt geh beiseite, alter Mann. Wir machen Licht.', human: 'Erzwächter. Leutnant Rabenmark, Südtor. Ich bitte Euch: Lasst uns vorbei.' } },
    ] },
    { do: 'fade', out: true, dur: 0.8 },
    { do: 'env', set: { preset: 'gloom', weather: 'ash', weatherIntensity: 0.3, fogDensity: 0.007, eclipse: 1, stars: 0.3, clouds: 0.3 }, dur: 0.5 },
    { do: 'music', track: 'sorrow' },
    { do: 'npc', id: 'vharen', model: 'villager_elder', name: 'Vharen', at: [161, 360.5], yaw: 2.7, look: VHAREN },
    { do: 'teleport', to: [164.2, 357.6], face: 'vharen', fade: false },
    { do: 'milo', mode: 'stay', at: [161.2, 359.9] },
    { do: 'checkpoint', id: 'cp3' },
    { do: 'fade', out: false, dur: 1.2 },
    { do: 'cutscene', shots: [
      { from: [156.9, 1.9, 357.4], lookAt: [161.4, 1.05, 359.6], to: [157.7, 1.7, 357.9], dur: 5.6, say: [{ who: 'vharen', text: 'Wie leise es ist. Bin ich … habe ich gewonnen?' }] },
      { from: [162.5, 1.1, 361.4], lookAt: [161.6, 0.9, 359.2], dur: 4.2, say: [{ who: 'milo', text: 'Nein. Setz dich. Hier, an die Laterne.' }] },
    ] },
    { do: 'milo', mode: 'hide' },
    { do: 'npc', id: 'vharen', pose: 'sit' },
    { do: 'cutscene', shots: [
      { from: [163.1, 1.4, 359], lookAt: [161, 1, 360.5], to: [162.8, 1.4, 359.2], dur: 5.4, say: [{ who: 'vharen', text: 'Nicht für mich, Junge. Ich habe sie alle ausgehen lassen.' }] },
    ] },
    { do: 'choice', prompt: 'Vharen sieht dich an und wartet auf ein Urteil.', options: [
      { text: '„Du hast lange genug gefroren.“', set: { vharVerziehen: true }, run: [
        { do: 'cutscene', shots: [{ from: [161.8, 1.45, 360.2], lookAt: [164.1, 1.15, 357.7], to: [162, 1.4, 360], dur: 5.2, say: [{ who: 'hero', text: { elf: 'Ich habe auch einmal meinen Posten verlassen. Man darf zurückkommen.', dwarf: 'Rutsch rüber. Am Feuer fragt bei uns keiner, wer schuld ist.', human: 'Ich stand am Südtor. Wir haben beide gehorcht. Es ist genug.' } }] }] }] },
      { text: '„Vieles kommt nicht wieder. Bleib trotzdem.“', set: { vharVerziehen: false }, run: [
        { do: 'cutscene', shots: [{ from: [161.8, 1.45, 360.2], lookAt: [164.1, 1.15, 357.7], to: [162, 1.4, 360], dur: 5.4, say: [{ who: 'hero', text: { elf: 'Was erfroren ist, treibt nicht mehr aus. Aber du sollst den Morgen sehen.', dwarf: 'Schön reden kann ich dir das nicht. Aber raus in die Kälte schick ich keinen.', human: 'Verzeihen kann ich das nicht für andere. Aber dableiben könnt Ihr.' } }] }] }] },
    ] },
    { do: 'if', flag: 'ghostRested', then: [
      { do: 'cutscene', shots: [
        { from: [162.6, 0.95, 361.2], lookAt: [161.6, 0.6, 359.2], to: [162.4, 0.85, 360.9], dur: 5.8, say: [{ who: 'milo', text: 'Das hier ist von Mirle. Dein Siegel. Du vergisst es immer, hat sie gesagt.' }] },
        { from: [162.8, 1.4, 359.2], lookAt: [161, 1, 360.5], to: [162.3, 1.45, 359.5], dur: 7.8, say: [{ who: 'vharen', text: 'Es lag auf dem Fensterbrett. Neben dem Topf. Linsen … Linsensuppe. Mit viel zu viel Essig.' }] },
        { from: [162.5, 0.95, 361.1], lookAt: [161.6, 0.6, 359.2], dur: 5, say: [{ who: 'milo', text: 'Sie schläft jetzt, Vharen. Ihre Hände waren ganz warm.' }] },
      ] },
    ], else: [
      { do: 'cutscene', shots: [
        { from: [162.6, 0.95, 361.2], lookAt: [161.6, 0.6, 359.2], to: [162.4, 0.85, 360.9], dur: 7.2, say: [{ who: 'milo', text: 'Ich soll dir etwas ausrichten. Von Mirle. Sie hat die Suppe warm gestellt. Und sie ist nicht böse.' }] },
        { from: [162.8, 1.4, 359.2], lookAt: [161, 1, 360.5], to: [162.3, 1.45, 359.5], dur: 6.8, say: [{ who: 'vharen', text: 'Die Suppe. Linsen … Linsensuppe. Mit viel zu viel Essig. Sie mochte das so.' }] },
        { from: [162.5, 0.95, 361.1], lookAt: [161.6, 0.6, 359.2], dur: 5.4, say: [{ who: 'milo', text: 'Sie wartet in der Bibliothek. Da brennt jetzt wieder eine kleine Lampe.' }] },
      ] },
    ] },
    { do: 'cutscene', shots: [
      { from: [165.6, 1.6, 362], to: [164.6, 1.4, 361.5], lookAt: [161.3, 1, 359.8], dur: 4.5, say: [{ who: 'vharen', text: 'Es … wärmt ja doch.' }] },
    ] },
    { do: 'if', flag: 'ghostRested', then: [
      { do: 'cutscene', shots: [{ from: [162.8, 1.4, 359.2], lookAt: [161, 1, 360.5], dur: 5.4, say: [{ who: 'vharen', text: 'Dann muss ich auch nicht mehr wach bleiben. Machst du oben Licht, Junge?' }] }] },
    ], else: [
      { do: 'cutscene', shots: [{ from: [162.8, 1.4, 359.2], lookAt: [161, 1, 360.5], dur: 5.4, say: [{ who: 'vharen', text: 'Dann gehe ich sie abholen. Ich bin spät dran. Machst du oben Licht, Junge?' }] }] },
    ] },
    { do: 'milo', mode: 'stay' },
    { do: 'npc', id: 'vharen', pose: null },
    { do: 'npcMove', id: 'vharen', to: [150, 372], speed: 1.2, async: true },
    { do: 'cutscene', shots: [
      { from: [166.4, 2.1, 353.6], to: [166.8, 2.9, 352.4], lookAt: [153, 1.2, 368], dur: 5 },
    ] },
    { do: 'npc', id: 'vharen', remove: true },
    { do: 'milo', mode: 'follow' },
    { do: 'interact', text: 'Entzünde Vharens alte Lampe', object: 'lampe', prompt: 'Lampe entzünden', set: { lit: true } },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Sie war gar nicht kaputt. Sie war nur aus.' }] },
    { do: 'goto', to: [160, 408], r: 6, text: 'Geh mit Milo zur großen Schale' },
    { do: 'teleport', to: [158.4, 412.4], yaw: 3.14, fade: false },
    { do: 'milo', mode: 'stay', at: [160, 409.2] },
    { do: 'thing', id: 'hut', kind: 'hat', on: 'milo' },
    { do: 'cutscene', shots: [
      { from: [160.4, 1.7, 401.5], lookAt: [160, 5, 420], to: [160.3, 1.5, 403], dur: 3 },
    ] },
    { do: 'thing', id: 'hut', on: 'milo', socket: 'head' },
    { do: 'cutscene', shots: [
      { from: [159.4, 1.05, 407.4], lookAt: [160, 1, 410], to: [159.5, 1.05, 407.7], dur: 7, say: [
        { who: 'milo', text: 'Moment. Erst Veits Hut. Der kam den ganzen Weg mit.', dur: 4.2 },
        { who: 'milo', text: 'Passt immer noch nicht.', dur: 2.4 }] },
      { from: [159.2, 1.4, 409.1], lookAt: [158.5, 1.15, 412.4], dur: 4, say: [{ who: 'hero', text: { elf: 'Du musst das nicht tun, Milo. Das weißt du.', dwarf: 'Du kannst auch Nein sagen. Ich hau jeden, der mault.', human: 'Niemand befiehlt dir das, Milo. Auch ich nicht.' } }] },
      { from: [159.5, 1, 407.8], lookAt: [160, 1, 410], to: [159.6, 1, 408.2], dur: 5.4, say: [{ who: 'milo', text: 'Ich weiß. Bisher habe ich sie getragen. Jetzt will ich.' }] },
    ] },
    { do: 'milo', mode: 'follow' },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Das Grobe zuerst. Und nicht alles auf einmal. Ja, Veit.' }] },
    { do: 'defend', text: 'Bleib bei Milo, während er das Morgenfeuer entzündet', at: [160, 415.5], duration: 8, task: 'ignite', object: 'morgenfeuer', waves: [] },
    { do: 'music', track: 'hope' },
    { do: 'env', set: { preset: 'sunrise', weather: 'none', sunDir: [-0.45, 0.2, 0.75], fogDensity: 0.0055 }, dur: 9 },
    { do: 'cutscene', shots: [
      { from: [168, 2, 404], to: [172, 5, 398], lookAt: [160, 9, 421], dur: 5, say: [{ who: 'narrator', text: 'Das Morgenfeuer fängt nicht an zu brennen. Es wacht auf.' }] },
    ] },
    { do: 'object', id: 'ruf7', set: { lit: true } },
    { do: 'cutscene', shots: [
      { from: [160.6, 4, 48], to: [156.4, 2.7, 53], lookAt: [158, 3, 66], lookAtTo: [154, 2.2, 57], dur: 6, say: [{ who: 'narrator', text: 'In der ersten Schale riecht es nach Kartoffeln. In Distelgrund wirft ein Topf am Fenster einen Schatten.' }] },
    ] },
    { do: 'fade', out: true, dur: 1.2 },
    { do: 'thing', id: 'topf', kind: 'pot', at: [148, 0.12, 56] },
    { do: 'thing', id: 'suppeGross', kind: 'bowl', at: [147.25, 0.86, 60.75], scale: 1.35, rot: 0.6 }, { do: 'thing', id: 'suppeKlein', kind: 'bowl', at: [147.65, 0.86, 60.4], scale: 0.9, rot: 2.1 },
    { do: 'object', id: 'kesselfeuer', set: { lit: true } }, { do: 'object', id: 'tor', set: { open: true } },
    { do: 'env', set: { preset: 'sunrise', weather: 'none', sunDir: [-0.15, 0.62, -0.5], fogDensity: 0.004, skyHorizon: 0xffe0b0, fogColor: 0xd8c0a0, exposure: 1.3, ambientIntensity: 1.5 }, dur: 0.5 },
    { do: 'music', track: 'camp' },
    { do: 'teleport', to: [160, 46], face: 'kessel', fade: false },
    { do: 'milo', mode: 'stay', at: [149.4, 54.6] },
    { do: 'npc', id: 'borgrim', model: 'dwarf_smith', name: 'Borgrim', at: [146.2, 57.7], yaw: 2.3 },
    { do: 'if', flag: 'vargaSpared', then: [{ do: 'npc', id: 'schuetze', remove: true }, { do: 'npc', id: 'varga', remove: true }, { do: 'npc', id: 'varga', model: 'varga', name: 'Varga Rotdorn', at: [150.8, 59.8], yaw: 3.8 }] },
    { do: 'if', flag: 'irlaHelped', then: [{ do: 'npc', id: 'irla', model: 'ranger', name: 'Irla Fennmoor', at: [152.2, 57], yaw: 4.4, ally: false }] },
    { do: 'if', flag: 'lichtGelassen', then: [
      { do: 'npc', id: 'henna', model: 'villager_eldress', name: 'Älteste Henna', at: [152, 53], yaw: 5.2 }, { do: 'npc', id: 'jost', model: 'villager_m', name: 'Jost Kümmel', at: [163, 62], yaw: 3.5, wander: 3 }] },
    { do: 'fade', out: false, dur: 1.5 },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'narrator', text: 'Am dritten Morgen riecht der ganze Hof nach Essig.' }] },
    { do: 'goto', to: 'kessel', r: 5, withMilo: false, text: 'Setze dich zu Milo ans Feuer' },
    { do: 'teleport', to: [151.4, 54.4], face: [148, 56], fade: false },
    { do: 'milo', mode: 'stay', at: [148.9, 55.1] },
    { do: 'cutscene', shots: [
      { from: [144.3, 1.8, 52], lookAt: [148, 1, 56], to: [144.9, 1.6, 52.8], dur: 4.6, say: [{ who: 'borgrim', text: 'Und womit rührst du, Löffel?' }] },
      { from: [147, 1.15, 54], lookAt: [149.3, 1, 54.9], dur: 4.4, say: [{ who: 'milo', text: 'Mit einem Stock. Mein Löffel hängt noch in Tiefenhall.' }] },
    ] },
    { do: 'if', flag: 'lichtGelassen', then: [{ do: 'say', lines: [{ who: 'henna', text: 'In der Hütte am Eis lag Harz. Und ein Zettel über Suppe. Da wussten wir, wir sind richtig.' },
      { who: 'jost', text: 'Grete lässt fragen, ob du noch ihren Topf hast.' },
      { who: 'milo', text: 'Da kocht er doch. Sag ihr, es ist ein guter Topf.' }] }] },
    { do: 'if', flag: 'vargaSpared', then: [{ do: 'say', lines: [{ who: 'varga', text: 'Ich nehme wieder Zoll. Ehrlichen. Eine Kelle Suppe pro Kopf.' }] }] },
    { do: 'if', flag: 'irlaHelped', then: [{ do: 'say', lines: [{ who: 'irla', text: 'Acht Feuer habe ich gezählt. Eins davon war meins.' }] }] },
    { do: 'say', lines: [
      { who: 'milo', text: 'Und du, {hero}? Wohin gehst du jetzt?' },
      { who: 'hero', text: { elf: 'Nach Glockenhain. Runja steht seit Jahren meine Wache mit. Sie soll sich einmal hinsetzen.', dwarf: 'Nach Tiefenhall. Ich soll die Esse führen. Bedingung: Dienstags gibt es Krapfen.', human: 'Nach Aldenthal. Nicht um Wache zu stehen. Um Dächer zu decken.' } },
      { who: 'milo', text: { elf: 'Wieder hundert Jahre?', dwarf: 'Klug verhandelt.', human: 'Kannst du das denn?' } },
      { who: 'hero', text: { elf: 'Bis zum Sommer. Dann lernst du schwimmen. Aber erst bringe ich dich heim. Ich schulde dir zwei Krapfen.', dwarf: 'Aber zuerst bring ich dich heim. Zwei Krapfen schulde ich dir ja noch!', human: 'Nein. Du hältst die Leiter. Aber erst kommst du heim. In meinem Buch stehen noch zwei Krapfen.' } },
      { who: 'milo', text: 'Dann setze ich den Kessel auf. Du kriegst die Tasse ohne Sprung.' },
    ] },
    { do: 'cutscene', shots: [
      { from: [146.2, 1.3, 58.2], lookAt: [147.5, 1.2, 60.6], to: [146.4, 1.27, 58.6], dur: 4.4, say: [{ who: 'hero', text: { elf: 'Du hast zwei Suppenschalen zu viel hingestellt.', dwarf: 'Du hast dich verzählt. Da stehen zwei Suppenschalen zu viel.', human: 'Zwei Suppenschalen zu viel, Milo.' } }] },
      { from: [146.4, 1.27, 58.6], lookAt: [147.5, 1.15, 60.6], to: [146.7, 1.23, 59.2], dur: 5.4, say: [{ who: 'milo', text: 'Nein. Eine große und eine kleine. Falls noch jemand kommt.' }] },
    ] },
    { do: 'if', flag: 'vharVerziehen', then: [{ do: 'cutscene', shots: [
      { from: [146.7, 1.23, 59.2], lookAt: [147.7, 1.1, 60.5], to: [146.9, 1.2, 59.4], dur: 3.6, say: [{ who: 'milo', text: 'Er hat nicht mehr gefroren.' }] },
    ] }], else: [] },
    { do: 'cutscene', shots: [
      { from: [154, 2.4, 50], to: [160, 12, 30], lookAt: [149, 1, 57], lookAtTo: [160, 6, 90], dur: 8, say: [{ who: 'narrator', text: 'Dann essen sie. Es ist viel zu viel Essig darin.' }, { who: 'narrator', text: 'Niemand lässt etwas übrig.' }] },
    ] },
    { do: 'end' },
  ],
};
