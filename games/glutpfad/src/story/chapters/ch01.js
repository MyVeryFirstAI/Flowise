// Chapter 1: ash falls on Distelgrund. Teaches the controls one at a time, hands the Herdglut to Milo and ends with the
// Dorffeuer burning again. Pure data (docs/ARCHITECTURE.md §12).
// Route: Dorfstraße → Heuacker → Bachbrücke → Südtor → Dorfplatz → Lampenhaus → Kümmelhof → Obstgarten → Feuerhügel → Nordtor.
export default {
  id: 'ch01', index: 0, title: 'Asche über Distelgrund', subtitle: 'Kapitel 1',
  recap: 'Seit drei Tagen fällt Asche auf Distelgrund. Die Herde gehen aus, einer nach dem anderen, und durch die grauen Gassen laufen kleine Dinge mit kalten Augen.',
  enemyLevel: 1, music: 'village',
  env: { preset: 'dusk', weather: 'ash', weatherIntensity: 1, fogDensity: 0.0075 },
  terrain: {
    size: [340, 600], cell: 2, seed: 118, biome: 'meadow',
    path: [[176, 22], [180, 58], [158, 96], [128, 128], [126, 164], [146, 200], [176, 236], [196, 284], [164, 322], [124, 350],
      [110, 394], [138, 430], [172, 462], [176, 512], [168, 550], [168, 582]],
    rise: [3, 3, 2, 1, 0, 1, 2, 3, 3, 5, 7, 11, 16, 14, 12, 12],
    corridor: { width: 19, wall: 18, roughness: 0.55 },
    clearings: [{ at: 'heuacker', r: 17 }, { at: 'dorfplatz', r: 31 }, { at: 'lampenhaus', r: 18 }, { at: 'kuemmelhof', r: 17 },
      { at: 'obstgarten', r: 15 }, { at: 'feuerhuegel', r: 27, raise: 1 }, { at: 'muehle', r: 13 }],
    branches: [[[128, 128], [100, 119], [74, 134]]],
    water: { level: -1, pools: [{ at: [98, 168], r: 11, level: -0.5 }, { at: [126, 164], r: 8, level: -0.5 }, { at: [152, 158], r: 10, level: -0.5 }] },
    relief: 4,
  },
  pois: {
    start: [176, 26], heuacker: [158, 96], muehle: [74, 134], weggabel: [128, 128], bachbruecke: [127, 152], suedtor: [146, 200],
    dorfplatz: [176, 236], lampenhaus: [196, 284], kuemmelhof: [164, 322], obstgarten: [110, 394], hangweg: [138, 430],
    feuerhuegel: [172, 462], hillWest: [152, 456], hillOst: [190, 474], hillNord: [175, 486], nordtor: [168, 550], exit: [168, 576],
  },
  props: [
    // Dorfstraße
    { type: 'signpost', at: [172, 46], rot: 0.4, variant: 1 },
    { type: 'fence', from: [188, 30], to: [192, 62] }, { type: 'fence', from: [190, 66], to: [178, 90] }, { type: 'fence', from: [166, 28], to: [169, 52] },
    { type: 'tree', at: [165, 60], species: 'oak', scale: 1.2 },
    { type: 'forest', at: [150, 34], r: 26, density: 0.55, species: 'oak' }, { type: 'forest', at: [216, 50], r: 30, density: 0.5, species: 'birch' },
    { type: 'grassfield', at: [176, 50], r: 32, density: 0.8 }, { type: 'flowers', at: [172, 62], r: 16, density: 0.6 },
    // Heuacker: abandoned in the middle of the harvest
    { type: 'haystack', at: [148, 104], rot: 0.4 }, { type: 'haystack', at: [168, 107], rot: 1.9, variant: 1 }, { type: 'haystack', at: [146, 88], rot: 2.6 },
    { type: 'cart', id: 'heukarren', at: [171, 92], rot: 0.9, variant: 2 }, { type: 'fence', from: [174, 100], to: [160, 113] },
    { type: 'grassfield', at: [158, 96], r: 24, density: 0.9 }, { type: 'forest', at: [192, 116], r: 24, density: 0.6, species: 'oak' },
    { type: 'bushes', at: [138, 78], r: 16, density: 0.6 },
    // Mühle (secret)
    { type: 'windmill', at: [70, 127], rot: 1.2 }, { type: 'barrel', at: [77, 126], variant: 1 }, { type: 'crate', at: [79, 142], rot: 0.5, variant: 1 },
    { type: 'haystack', at: [83, 141], rot: 0.7 }, { type: 'chest', id: 'muehlentruhe', at: [66, 141], rot: 2.2, loot: { gold: 25, item: 'coin_lucky' } },
    { type: 'fence', from: [112, 116], to: [92, 111] }, { type: 'grassfield', at: [88, 126], r: 22, density: 0.8 },
    { type: 'forest', at: [98, 96], r: 22, density: 0.6, species: 'birch' },
    // Bachbrücke
    { type: 'bridge', id: 'bruecke', at: [126, 164], rot: 0, length: 14, width: 4 },
    { type: 'reeds', at: [104, 166], r: 13, density: 0.7 }, { type: 'reeds', at: [150, 158], r: 12, density: 0.7 },
    { type: 'tree', at: [113, 156], species: 'willow' }, { type: 'tree', at: [140, 172], species: 'willow' },
    { type: 'boat', at: [108, 176], rot: 1.1, variant: 1 }, { type: 'forest', at: [160, 140], r: 18, density: 0.5, species: 'willow' },
    { type: 'forest', at: [90, 194], r: 24, density: 0.6, species: 'oak' }, { type: 'grassfield', at: [130, 180], r: 20, density: 0.7 },
    // Südtor
    { type: 'gate', id: 'tor_sued', at: 'suedtor', rot: 0.55 },
    { type: 'palisade', from: [149.5, 197.9], to: [160, 191.5] }, { type: 'palisade', from: [142.5, 202.1], to: [132, 208.5] },
    { type: 'lever', id: 'hebel_sued', at: [138.6, 195.8], rot: 3.7 }, { type: 'crate', at: [152, 192], rot: 0.3 }, { type: 'barrel', at: [136, 201], variant: 2 },
    // Dorfplatz: ready for a festival that never came
    { type: 'house', at: [200, 251], rot: -2.1, variant: 1 }, { type: 'house', at: [204, 235], rot: -1.54, variant: 0, lit: false }, { type: 'house', at: [199, 219], rot: -0.95, variant: 2 },
    { type: 'house', at: [184, 209], rot: -0.3, variant: 0, lit: false }, { type: 'house', at: [149, 230], rot: 1.35, variant: 2, lit: false }, { type: 'house', at: [152, 249], rot: 2.0, variant: 1, lit: false },
    { type: 'house', at: [169, 264], rot: 2.9, variant: 0 },
    { type: 'well', at: [184, 240], rot: 0.4 }, { type: 'lorestone', id: 'stein_brunnen', at: [189, 245], rot: 3.9, text: 'Ein Feuer, das man teilt, wird nicht kleiner. Es wird nur nicht mehr einsam.' },
    { type: 'campfire', id: 'festfeuer', at: [177, 238], lit: false },
    { type: 'market_stall', at: [164, 226], rot: 1.0, variant: 0 }, { type: 'market_stall', at: [190, 226], rot: -0.8, variant: 1 }, { type: 'market_stall', at: [163, 243], rot: 1.9, variant: 2 },
    { type: 'banner', at: [166, 221], rot: 0.6 }, { type: 'banner', at: [182, 252], rot: 3.6 }, { type: 'banner', at: [193, 232], rot: -1.4 },
    { type: 'brazier', id: 'schale_1', at: [170, 230], variant: 1 }, { type: 'brazier', id: 'schale_2', at: [181, 229], variant: 1 }, { type: 'brazier', id: 'schale_3', at: [172, 247], variant: 1 },
    { type: 'barrel', at: [194, 243], variant: 1 }, { type: 'barrel', at: [161, 239] }, { type: 'crate', at: [159, 223], rot: 0.7, variant: 2 }, { type: 'crate', at: [178, 214], rot: 0.2, variant: 1 },
    { type: 'cart', id: 'festkarren', at: [168, 238.5], rot: 2.2, variant: 1 },
    { type: 'flowers', at: [176, 236], r: 24, density: 0.25 },
    { type: 'tree', at: [212, 222], species: 'oak' }, { type: 'tree', at: [141, 240], species: 'oak' }, { type: 'forest', at: [228, 244], r: 24, density: 0.5, species: 'birch' },
    { type: 'forest', at: [122, 236], r: 24, density: 0.55, species: 'oak' },
    // Lampenhaus: the old round tower with the last light in the village
    { type: 'tower', at: [207, 291], rot: -2.1, variant: 0 }, { type: 'brazier', id: 'hauslicht', at: [201.6, 291.4], variant: 1, lit: true },
    { type: 'wall', from: [201, 298.5], to: [194, 303], seal: false }, { type: 'wall', from: [212, 283], to: [207, 272], seal: false },
    { type: 'hut', at: [191, 300], rot: 2.8, variant: 1 }, { type: 'barrel', at: [201, 281], variant: 0 }, { type: 'crate', at: [203.5, 283], rot: 0.4, variant: 0 },
    { type: 'bushes', at: [214, 300], r: 12, density: 0.7 }, { type: 'tree', at: [184, 294], species: 'birch' }, { type: 'flowers', at: [198, 280], r: 11, density: 0.9 },
    // Kümmelhof
    { type: 'barn', at: [160, 338], rot: 2.95 }, { type: 'barricade', id: 'balken', at: [162.2, 328.5], rot: 2.95, width: 7 },
    { type: 'haystack', at: [175, 330], rot: 0.2 }, { type: 'haystack', at: [151, 316], rot: 1.2, variant: 1 }, { type: 'fence', from: [184, 320], to: [177, 336] },
    { type: 'cart', id: 'hofkarren', at: [150, 327], rot: 0.5, variant: 0 }, { type: 'barrel', at: [170.5, 332], variant: 2 }, { type: 'brazier', id: 'schale_4', at: [173, 317], variant: 0 },
    { type: 'forest', at: [196, 336], r: 24, density: 0.55, species: 'oak' }, { type: 'grassfield', at: [160, 320], r: 20, density: 0.5 }, { type: 'forest', at: [130, 318], r: 20, density: 0.5, species: 'oak' },
    // Obstgarten: where the village buries its lamp-wardens
    { type: 'graves', at: [104, 384], r: 8, density: 0.6, rot: 0.9 }, { type: 'statue', at: [98, 391], rot: 1.5, variant: 0 },
    { type: 'lorestone', id: 'stein_garten', at: [103, 400], rot: 1.9, text: 'Hier ruhen die Lampenwarte von Distelgrund. Keiner von ihnen hat je das Licht für sich behalten.' },
    { type: 'tree', at: [116, 379], species: 'birch' }, { type: 'tree', at: [121, 397], species: 'oak' }, { type: 'tree', at: [98, 376], species: 'birch' },
    { type: 'fence', from: [116, 366], to: [104, 372] }, { type: 'flowers', at: [107, 392], r: 14, density: 1 }, { type: 'grassfield', at: [112, 390], r: 22, density: 0.7 },
    { type: 'forest', at: [82, 372], r: 22, density: 0.6, species: 'oak' }, { type: 'forest', at: [150, 384], r: 24, density: 0.55, species: 'birch' },
    { type: 'forest', at: [96, 424], r: 24, density: 0.6, species: 'oak' },
    // Feuerhügel
    { type: 'beacon', id: 'dorffeuer', at: 'feuerhuegel' },
    { type: 'ruin_pillar', at: [150, 470], variant: 1 }, { type: 'ruin_pillar', at: [158, 482], variant: 2 }, { type: 'ruin_pillar', at: [188, 482], variant: 0 },
    { type: 'ruin_pillar', at: [195, 466], variant: 1 }, { type: 'ruin_pillar', at: [190, 448], variant: 2 }, { type: 'ruin_pillar', at: [174, 440], variant: 0 },
    { type: 'brazier', id: 'schale_5', at: [160, 438], variant: 1 }, { type: 'brazier', id: 'schale_6', at: [186, 486], variant: 1 },
    { type: 'chest', id: 'huegeltruhe', at: [192, 459], rot: -1.6, loot: { gold: 18, potions: 1 } },
    { type: 'banner', at: [152, 447], rot: 3.9 }, { type: 'grassfield', at: [160, 440], r: 26, density: 0.7 }, { type: 'boulders', at: [204, 440], r: 16, density: 0.7 },
    { type: 'forest', at: [206, 500], r: 22, density: 0.5, species: 'pine' }, { type: 'forest', at: [140, 500], r: 22, density: 0.5, species: 'pine' },
    // Nordtor
    { type: 'gate', id: 'tor_nord', at: 'nordtor', rot: 0 }, { type: 'palisade', from: [172.1, 550], to: [186, 550] }, { type: 'palisade', from: [163.9, 550], to: [150, 550] },
    { type: 'brazier', id: 'schale_7', at: [174, 545], variant: 0 }, { type: 'signpost', at: [173, 562], rot: 0.2 }, { type: 'crate', at: [160, 545], rot: 0.9 },
    { type: 'forest', at: [198, 560], r: 24, density: 0.6, species: 'pine' }, { type: 'forest', at: [138, 562], r: 24, density: 0.6, species: 'pine' }, { type: 'grassfield', at: [170, 540], r: 22, density: 0.6 },
  ],
  npcs: [
    { id: 'veit', model: 'villager_elder', name: 'Veit Binsenweis', at: [200.4, 289.2], yaw: -2.29 },
    { id: 'henna', model: 'villager_eldress', name: 'Älteste Henna', at: [172, 257], yaw: 2.9 },
    { id: 'grete', model: 'villager_f', name: 'Grete Kümmel', at: [163.4, 332], yaw: 2.9 },
    { id: 'jost', model: 'villager_m', name: 'Jost Kümmel', at: [160.6, 331.8], yaw: 3.1 },
    { id: 'tuer', model: 'villager_m', name: 'Stimme hinter der Tür', at: [204, 235], yaw: -1.5 },
  ],
  triggers: [
    { id: 'muehlenfund', at: 'muehle', r: 11, once: true, run: [
      { do: 'say', mode: 'bark', lines: [{ who: 'milo', text: 'Die Mühle. Bis hierhin war ich schon mal. Weiter noch nie.' }] },
      { do: 'fight', text: 'Vertreibe die Fahlwichte von der Mühle', groups: [{ type: 'wicht', count: 2, at: 'muehle', spread: 8 }] },
    ] },
    { id: 'zugesperrt', at: [196, 236], r: 6.5, once: true, run: [
      { do: 'say', mode: 'bark', lines: [
        { who: 'tuer', text: 'Geht weg! Hier ist niemand. Und warm ist es auch nicht!' },
        { who: 'milo', text: 'Ich bin es, Bertel. Milo.' },
        { who: 'tuer', text: 'Dann geh erst recht weg. Nein, warte. Da, nehmt das. Viel Glück.' },
      ] },
      { do: 'give', potions: 1, gold: 8 },
    ] },
    { id: 'gartenstille', at: [102, 396], r: 6, once: true, run: [
      { do: 'say', mode: 'bark', lines: [{ who: 'milo', text: 'Hier liegen sie alle. Veit sagt immer, die Aussicht sei das Beste an dem Beruf.' }] },
    ] },
  ],
  script: [
    // ── 1. The road: walking, looking, the first fight ──
    { do: 'milo', light: 0 },
    { do: 'ember', value: 0 },
    { do: 'title', async: true },
    // While the narrator speaks, Milo walks up the road and back, so that he stands face to face with the hero.
    { do: 'teleport', to: [176, 26], yaw: -0.36, fade: false },
    { do: 'milo', mode: 'stay', at: [174.4, 31] },
    { do: 'cutscene', shots: [
      { from: [188, 11, 46], lookAt: [150, 4, 104], to: [177, 11, 74], lookAtTo: [100, 5, 134], dur: 5.5, say: [{ who: 'narrator', text: 'Seit drei Tagen fällt Asche auf Distelgrund. Niemand weiß, was da verbrannt ist.' }] },
    ] },
    { do: 'milo', mode: 'stay', at: [175.5, 27.3] },
    { do: 'cutscene', shots: [
      { from: [176, 14, 208], lookAt: [180, 1, 240], to: [172, 11, 216], lookAtTo: [204, 6, 288], dur: 4.5, say: [{ who: 'narrator', text: 'Heute Abend ist das vorletzte Feuer des Dorfes erloschen.' }] },
      { from: [175.65, 1.1, 26.25], to: [175.6, 1.05, 26.4], lookAt: [175.35, 0.82, 27.7], dur: 6.2, say: [
        { who: 'milo', text: 'Nicht erschrecken! Ich bin bloß Milo. Und das hier ist bloß eine Laterne. Sie ist aus.' }] },
      { from: [177, 1.4, 28.8], to: [176.9, 1.35, 28.6], lookAt: [175.9, 1.05, 26], dur: 5, say: [
        { who: 'hero', text: { elf: 'Das sehe ich. Und du hältst sie hoch wie einen Schild.', dwarf: 'Eine Laterne, die aus ist, nennt man bei uns einen Eimer.', human: 'Eine kalte Laterne als Wegzeichen. Das ist neu. Wer schickt dich?' } }] },
      { from: [178.6, 1.3, 27.9], lookAt: [175.6, 0.95, 27.1], dur: 6.8, say: [
        { who: 'milo', text: 'Veit schickt mich, der Lampenwart. Ich soll Hilfe holen. Du hast Waffen, also bist du die Hilfe.' }] },
      { from: [176.9, 1.35, 28.6], to: [176.8, 1.3, 28.4], lookAt: [175.9, 1.05, 26], dur: 5.8, say: [
        { who: 'hero', text: { elf: 'Ich gehe seit Tagen der Asche nach. Sie zieht zu euch wie ein Zug Krähen.', dwarf: 'Ich wollte ein Bett und eine Suppe. Na schön. Erst die Hilfe, dann die Suppe.', human: 'Solche Asche habe ich schon einmal fallen sehen. Geh voraus, Milo.' } }] },
      { from: [175.6, 1.05, 26.4], to: [175.55, 1, 26.5], lookAt: [175.35, 0.82, 27.7], dur: 6, say: [
        { who: 'milo', text: 'Es sind kleine graue Dinger. Sie gehen dahin, wo es noch warm ist. Also zu uns.' }] },
    ] },
    { do: 'milo', mode: 'follow' },
    { do: 'hint', action: 'move', wait: true, text: { touch: 'Schiebe den linken Daumen über den Bildschirm, um zu gehen.', keys: 'Mit W, A, S und D läufst du.' } },
    { do: 'hint', action: 'look', wait: true, text: { touch: 'Wische rechts über den Bildschirm, um dich umzusehen.', keys: 'Bewege die Maus, um dich umzusehen.' } },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Da vorn ist der Heuacker. Sonst brüllt der alte Kümmel, wenn man quer durchläuft.' }] },
    { do: 'goto', to: 'heuacker', r: 11, text: 'Folge der Straße zum Dorf' },
    { do: 'hint', action: 'attack', dur: 10, text: { touch: 'Tippe auf Angriff. Dein Ziel wird von selbst gewählt.', keys: 'Linke Maustaste: Angriff. Dein Ziel wird von selbst gewählt.' } },
    { do: 'fight', text: 'Besiege die Fahlwichte', groups: [{ type: 'wicht', count: 3, at: 'heuacker', spread: 10 }] },

    // ── 2. Brook and south gate: dodging, using things ──
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'hero', text: { elf: 'Kein Blut, keine Spur. Nur kalte Stellen im Gras.', dwarf: 'Zersprungen wie ein schlecht gebrannter Krug!', human: 'Gebrannter Lehm und Lampenscherben. Die hat jemand gemacht.' } },
    ] },
    { do: 'goto', to: 'bachbruecke', r: 8, text: 'Geh weiter zur Bachbrücke' },
    { do: 'hint', action: 'dodge', dur: 11, text: { touch: 'Ein Speer fliegt? Tippe auf Ausweichen und rolle zur Seite.', keys: 'Ein Speer fliegt? Rolle mit der Leertaste zur Seite.' } },
    { do: 'fight', text: 'Räume die Brücke', groups: [{ type: 'wicht_speer', count: 2, at: [130, 176], spread: 6 }, { type: 'wicht', count: 1, at: [126, 170], spread: 5 }] },
    { do: 'give', xp: 15 },
    { do: 'goto', to: [141, 192], r: 7, text: 'Geh zum Südtor' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Zu! Die haben das Tor zugemacht, während ich draußen war.' },
      { who: 'hero', text: { elf: 'Der Hebel steht vor dem Tor. Nicht dahinter.', dwarf: 'Moment. Euer Torhebel ist außen? AUSSEN?', human: 'Der Hebel ist auf der falschen Seite. Wer hat das entworfen?' } },
      { who: 'milo', text: 'Wir wollten nie jemanden aussperren. Nur die Ziegen.' },
    ] },
    { do: 'hint', action: 'interact', dur: 10, text: { touch: 'Geh nah heran und tippe auf die Hand, um etwas zu benutzen.', keys: 'Geh nah heran und drücke F, um etwas zu benutzen.' } },
    { do: 'interact', text: 'Öffne das Südtor', object: 'hebel_sued', prompt: 'Hebel umlegen', set: { on: true } },
    { do: 'object', id: 'tor_sued', set: { open: true } },
    { do: 'checkpoint', id: 'cp_suedtor' },

    // ── 3. The square: first ability, Henna ──
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'milo', text: 'Morgen ist Lampenfest. Wir haben drei Tage lang Stände gezimmert.' },
      { who: 'milo', text: 'Die Kerzen in den Fenstern brennen kalt. Man kann den Finger hineinhalten.' },
    ] },
    { do: 'goto', to: 'dorfplatz', r: 12, text: 'Geh zum Dorfplatz' },
    { do: 'hint', action: 'ability1', dur: 12, text: {
      touch: { elf: 'Viele auf einmal? Tippe auf Pfeilhagel.', dwarf: 'Umzingelt? Tippe auf Erdstoß.', human: 'Tippe auf Flammenklinge: Deine Klinge brennt eine Weile.' },
      keys: { elf: 'Viele auf einmal? Taste Q: Pfeilhagel.', dwarf: 'Umzingelt? Taste Q: Erdstoß.', human: 'Taste Q: Flammenklinge. Deine Klinge brennt eine Weile.' } } },
    { do: 'fight', text: 'Befreie den Dorfplatz', groups: [{ type: 'wicht', count: 4, at: 'dorfplatz', spread: 12 }],
      waves: [[{ type: 'wicht_speer', count: 1, at: [186, 252], spread: 5 }, { type: 'wicht', count: 2, at: [164, 252], spread: 6 }]] },
    { do: 'goto', to: [174, 252], r: 5, text: 'Sprich mit der Dorfältesten' },
    { do: 'say', lines: [
      { who: 'henna', text: 'Milo Distelkamm! Barfuß durch die Asche, natürlich. Und wen bringst du da?' },
      { who: 'milo', text: 'Die Hilfe.' },
      { who: 'henna', text: 'Eine mehr als heute Mittag. Die Kümmels sitzen in ihrer Scheune fest.' },
      { who: 'henna', text: 'Aber geht zuerst zu Veit. Er sagt, er hat nicht mehr viel Zeit.' },
      { who: 'milo', text: 'Das sagt er seit Jahren.' },
      { who: 'henna', text: 'Ja. Geh trotzdem schnell.' },
    ] },
    { do: 'npcMove', id: 'henna', to: [170, 258], async: true },

    // ── 4. Farewell at the Lampenhaus ──
    { do: 'music', track: 'sorrow' },
    { do: 'goto', to: [196, 285], r: 5, text: 'Geh zum Lampenhaus' },
    { do: 'teleport', to: [196.4, 285.2], yaw: 0.8 },
    { do: 'milo', mode: 'stay', at: [198.8, 287.8] },
    { do: 'cutscene', shots: [
      { from: [188, 2.8, 281], lookAt: [202, 3, 290], to: [193.5, 1.8, 288.5], lookAtTo: [200.4, 1.4, 289.2], dur: 5, say: [{ who: 'veit', text: 'Da bist du ja. Und nicht allein. Gut, Junge. Gut.' }] },
      { from: [197.8, 1.8, 289.3], to: [198.3, 1.7, 289.6], lookAt: [201.4, 1.25, 290.7], dur: 6.6, say: [
        { who: 'veit', text: 'Schau in die Schale. Mehr ist von der Herdglut nicht übrig. Sie passt jetzt in eine Laterne.' }] },
      { from: [201.2, 1.5, 287.8], lookAt: [198.4, 1, 287.4], dur: 4.2, say: [{ who: 'milo', text: 'Dann nimm du sie. Ich trage solange deine Tasche.' }] },
      { from: [197.9, 1.3, 289], lookAt: [200.4, 1.5, 289.2], dur: 7, say: [
        { who: 'veit', text: 'Mir würde sie die Hände verbrennen. Dich kennt sie. Du fütterst sie jeden Abend, seit du neun bist.' }] },
      { from: [201.2, 1.5, 287.8], lookAt: [198.4, 1, 287.4], dur: 4, say: [{ who: 'milo', text: 'Das war doch nur Harz. Und ein bisschen Gesinge.' }] },
      { from: [197.9, 1.3, 289], to: [198.3, 1.35, 289], lookAt: [200.4, 1.5, 289.2], dur: 2.6, say: [{ who: 'veit', text: 'Eben.' }] },
    ] },
    { do: 'milo', light: 1 },
    { do: 'sfx', name: 'heal', vol: 0.6 },
    { do: 'cutscene', shots: [
      { from: [201.2, 1.5, 287.6], lookAt: [198.8, 0.95, 287.8], to: [200.8, 1.3, 287.7], dur: 3.4 },
      { from: [197.5, 1.5, 291], lookAt: [199.7, 1.2, 288.4], dur: 9.5, say: [
        { who: 'veit', text: 'Bring sie auf den Hügel, zum alten Dorffeuer.' },
        { who: 'veit', text: 'Die Fahlen laufen der Wärme nach. Also heize ich hier noch einmal kräftig ein.' }] },
      { from: [201.2, 1.5, 287.8], lookAt: [198.8, 1.05, 287.8], dur: 3.2, say: [{ who: 'milo', text: 'Und dann kommst du nach.' }] },
      { from: [197.9, 1.3, 289], lookAt: [200.4, 1.5, 289.2], dur: 6, say: [{ who: 'veit', text: 'Holz liegt oben, unter der Plane. Das Grobe zuerst, Milo. Nicht wieder alles auf einmal.' }] },
      { from: [201.2, 1.5, 287.8], lookAt: [198.8, 1.05, 287.8], to: [200.6, 1.35, 287.8], dur: 3.6, say: [{ who: 'milo', text: 'Ja, Veit. Du kommst doch nach?' }] },
      { from: [197.9, 1.3, 289], lookAt: [200.4, 1.5, 289.2], to: [198.6, 1.4, 289], dur: 4.6, say: [{ who: 'veit', text: 'Ich schließe nur noch ab.' }] },
    ] },
    { do: 'fade', out: true, dur: 1.2 },
    { do: 'npc', id: 'veit', remove: true },
    { do: 'sfx', name: 'gate', vol: 0.35 },
    { do: 'wait', t: 1.1 },
    { do: 'sfx', name: 'lever', vol: 0.5 },
    { do: 'wait', t: 0.7 },
    { do: 'fade', out: false, dur: 1.4 },
    { do: 'say', mode: 'bark', lines: [
      { who: 'milo', text: 'Er hat den Riegel vorgeschoben. Von innen.' },
      { who: 'hero', text: { elf: 'Ich habe einmal einen Posten verlassen. Dich verlasse ich nicht. Komm.', dwarf: 'Komm, Kleiner. Ich gehe vorn. Hinter mir ist genug Platz.', human: 'Nicht umdrehen, Milo. Geh einfach. Ich bin hier.' } },
    ] },
    { do: 'music', track: 'village' },

    // ── 5. Escort to the farm: guarding Milo, blocking, potions ──
    { do: 'escort', text: 'Begleite Milo zur Scheune der Kümmels', speed: 2.4, path: [[190, 294], [180, 306], [168, 316]],
      waves: [{ atPoint: 0, groups: [{ type: 'wicht', count: 3, at: [178, 304], spread: 7 }] }] },
    { do: 'hint', action: 'block', dur: 13, text: {
      touch: { elf: 'Halte den Knopf mit dem Fadenkreuz: Du zielst ruhiger und triffst härter.', any: 'Der Große holt aus? Halte den Schild-Knopf und blocke.' },
      keys: { elf: 'Halte die rechte Maustaste: Du zielst ruhiger und triffst härter.', any: 'Der Große holt aus? Halte die rechte Maustaste und blocke.' } } },
    { do: 'fight', text: 'Besiege den Anführer der Wichte', groups: [{ type: 'wicht', count: 1, at: [156, 322], spread: 4, elite: true }, { type: 'wicht_speer', count: 2, at: [154, 314], spread: 7 }] },
    { do: 'interact', text: 'Befreie die Kümmels', object: 'balken', prompt: 'Balken wegreißen', set: { broken: true } },
    { do: 'npcMove', id: 'grete', to: [165, 325], speed: 2, async: true },
    { do: 'npcMove', id: 'jost', to: [161, 325], speed: 1.8 },
    { do: 'say', lines: [
      { who: 'grete', text: 'Milo! Du lebst! Hast du noch meinen Topf?' },
      { who: 'milo', text: 'Grete. Es sind Ungeheuer im Dorf.' },
      { who: 'grete', text: 'Es ist ein guter Topf.' },
      { who: 'jost', text: 'Nehmt den Holundersaft, selbst angesetzt. Hilft gegen alles. Außer gegen Grete.' },
    ] },
    { do: 'give', potions: 2, xp: 20, gold: 12 },
    { do: 'hint', action: 'potion', dur: 9, text: { touch: 'Verletzt? Tippe auf die Flasche, um einen Trank zu nehmen.', keys: 'Verletzt? Drücke H, um einen Trank zu nehmen.' } },

    // ── 6. The light goes out ──
    { do: 'goto', to: 'obstgarten', r: 8, text: 'Steig durch den Obstgarten hinauf' },
    { do: 'music', track: 'sorrow' },
    { do: 'teleport', to: [111, 393], yaw: 2.4, fade: false },
    { do: 'milo', mode: 'stay', at: [113.6, 391.2] },
    { do: 'cutscene', shots: [{ from: [193.2, 4.6, 285], lookAt: [201.6, 0.8, 291.2], to: [194.2, 4.2, 285.8], dur: 3 }] },
    { do: 'object', id: 'hauslicht', set: { lit: false } },
    { do: 'cutscene', shots: [
      { from: [194.2, 4.2, 285.8], lookAt: [201.6, 0.8, 291.2], dur: 4 },
      { from: [109.6, 2.7, 396], to: [110, 2.5, 395.5], lookAt: [131.7, 0, 369.7], dur: 4.6, say: [{ who: 'milo', text: 'Da unten, das Lampenhaus. Eben war da noch Licht.' }] },
      { from: [114.4, 1.35, 389.9], lookAt: [112.2, 1.05, 392.2], dur: 4, say: [{ who: 'hero', text: { elf: 'Ich habe es auch gesehen.', dwarf: 'Ich weiß, Kleiner. Ich weiß.', human: 'Er hat uns den Weg freigehalten. Bis hierher.' } }] },
      { from: [114.3, 1.05, 390.4], to: [114.15, 1.05, 390.6], lookAt: 'milo', dur: 2.2 },
      { from: [114.15, 1.05, 390.6], to: [114.1, 1.05, 390.7], lookAt: 'milo', dur: 3.4, say: [{ who: 'milo', text: 'Er wollte doch nur abschließen.' }] },
      { from: [114.4, 1.35, 389.9], lookAt: [112.2, 1.05, 392.2], dur: 5.8, say: [{ who: 'hero', text: { elf: 'Setz dich, wenn du musst. Ich stehe so lange.', dwarf: 'Heul ruhig. Ich hab noch jeden Helm vollgeheult. Und dann gehen wir da hoch.', human: 'Ich könnte jetzt etwas Kluges sagen. Es würde nicht helfen.' } }] },
      { from: [114.1, 1.05, 390.7], lookAt: 'milo', dur: 4, say: [{ who: 'milo', text: 'Das grobe Holz zuerst. Hat er gesagt.' }] },
    ] },
    { do: 'milo', mode: 'follow' },
    { do: 'checkpoint', id: 'cp_obstgarten' },

    // ── 7. The hill: hiding Milo, defending him, Glutstoß ──
    { do: 'goto', to: [158, 448], r: 8, text: 'Bring Milo auf den Feuerhügel' },
    { do: 'music', track: 'village' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Voll nasser Asche. Seit fünfzig Jahren hat hier keiner gefegt.' },
      { who: 'hero', text: { elf: 'Wie lange brauchst du?', dwarf: 'Dann feg. Ich fege hier unten.', human: 'Du räumst auf, ich halte dir den Rücken frei.' } },
    ] },
    { do: 'defend', label: 'Milo schichtet Holz', text: 'Beschütze Milo, während er Holz schichtet', label: 'Milo schichtet das Holz', at: [168, 457], duration: 40, task: 'repair', waves: [
      { t: 2, groups: [{ type: 'wicht', count: 4, at: 'hillNord', spread: 8 }] },
      { t: 15, groups: [{ type: 'wicht_speer', count: 2, at: 'hillOst', spread: 7 }, { type: 'wicht', count: 1, at: 'hillOst', spread: 7 }] },
      { t: 29, groups: [{ type: 'wicht', count: 4, at: 'hillWest', spread: 8 }] },
    ] },
    { do: 'say', lines: [
      { who: 'milo', text: 'Fertig! Grobes unten, Feines oben. Jetzt brauche ich nur noch … oh.' },
      { who: 'milo', text: 'Sie sind überall. Und die Laterne wird heiß. Richtig heiß, {hero}!' },
    ] },
    { do: 'ember', value: 100 },
    { do: 'hint', action: 'ember', dur: 14, text: { touch: 'Die Glut ist voll. Bleib nah bei Milo und tippe auf die Flamme!', keys: 'Die Glut ist voll. Bleib nah bei Milo und drücke X!' } },
    { do: 'fight', text: 'Entfessle den Glutstoß', groups: [{ type: 'wicht', count: 5, at: [168, 452], spread: 9 }] },
    { do: 'checkpoint', id: 'cp_gipfel' },
    { do: 'hint', action: 'command', dur: 9, text: { touch: 'Zu gefährlich für Milo? Tippe auf die Laterne: Er versteckt sich.', keys: 'Zu gefährlich für Milo? Drücke G: Er versteckt sich.' } },
    { do: 'boss', id: 'haeuptling', at: 'hillNord', text: 'Besiege Knochenknacker', intro: [
      { who: 'haeuptling', text: 'Knack! Kleines Licht. Kleine Knochen. Erst das Licht, dann die Knochen.' },
      { who: 'milo', text: 'Mir wäre eine andere Reihenfolge lieber. Zum Beispiel gar keine.' },
    ] },

    // ── 8. The Dorffeuer ──
    { do: 'say', lines: [
      { who: 'milo', text: 'Die Schale hängt zu hoch. Veit hätte dafür einen Hocker.' },
      { who: 'hero', text: { elf: 'Dann steig auf meine Hände. Du wiegst weniger als eine Eule.', dwarf: 'Du bittest eine Zwergin um Höhe? Das erzähle ich noch meinen Enkeln.', human: 'Auf meine Schultern. Und bitte nicht am Kragen festhalten.' } },
    ] },
    { do: 'interact', text: 'Hebe Milo zur Feuerschale hoch', object: 'dorffeuer', prompt: 'Milo hochheben', set: { lit: true } },
    { do: 'env', set: { preset: 'dusk', exposure: 1.42, fogDensity: 0.0052, fogColor: 0xa8785a, sunIntensity: 3.1, stars: 0.5, clouds: 0.25 }, dur: 7 },
    { do: 'weather', kind: 'embers', intensity: 0.8 },
    { do: 'milo', light: 1.2 },
    { do: 'cutscene', shots: [
      { from: [157, 1.6, 444], lookAt: [172, 7, 462], to: [150, 6, 438], lookAtTo: [172, 12, 462], dur: 5.5, say: [{ who: 'milo', text: 'Das Grobe zuerst.' }] },
    ] },
    { do: 'object', id: 'schale_5', set: { lit: true } }, { do: 'object', id: 'schale_6', set: { lit: true } }, { do: 'object', id: 'schale_4', set: { lit: true } },
    { do: 'object', id: 'schale_1', set: { lit: true } }, { do: 'object', id: 'schale_2', set: { lit: true } }, { do: 'object', id: 'schale_3', set: { lit: true } }, { do: 'object', id: 'festfeuer', set: { lit: true } },
    { do: 'npc', id: 'grete', model: 'villager_f', name: 'Grete Kümmel', at: [178, 243], yaw: 0.3 },
    { do: 'npc', id: 'jost', model: 'villager_m', name: 'Jost Kümmel', at: [175, 242], yaw: 0.2 },
    { do: 'cutscene', shots: [
      { from: [178, 9, 212], lookAt: [176, 1, 242], to: [177, 12, 218], lookAtTo: [174, 9, 300], dur: 6, say: [{ who: 'narrator', text: 'Unten im Dorf fangen die Feuerschalen an zu brennen. Niemand hat sie angezündet.' }] },
    ] },
    { do: 'object', id: 'schale_7', set: { lit: true } },
    { do: 'npc', id: 'henna', model: 'villager_eldress', name: 'Älteste Henna', at: [163, 450], yaw: 0.6 },
    { do: 'npc', id: 'grete', model: 'villager_f', name: 'Grete Kümmel', at: [160, 453], yaw: 0.9 },
    { do: 'npc', id: 'jost', model: 'villager_m', name: 'Jost Kümmel', at: [166, 447.5], yaw: 0.3 },
    { do: 'milo', mode: 'stay', at: [165.4, 453] },
    { do: 'cutscene', shots: [
      { from: [169.5, 1.9, 454.5], lookAt: [162.8, 1.2, 450.6], to: [168.2, 1.7, 454], dur: 4.6, say: [{ who: 'henna', text: 'Es brennt. Fünfzig Jahre war das kalt, und ausgerechnet du zündest es an.' }] },
      { from: [165.3, 1.6, 451.6], lookAt: [163, 1.5, 450], dur: 12.6, say: [
        { who: 'henna', text: 'Sieben Wachfeuer hatte Aldermark. Brennen sie alle, muss die Dämmerung weichen. So steht es im Lampenbuch.' },
        { who: 'henna', text: 'Das letzte heißt Morgenfeuer, ganz im Norden. Es zündet nur, wer die Herdglut trägt.' }] },
      { from: [163.6, 1.1, 450.6], lookAt: [165.4, 1.05, 453], to: [164, 1.1, 451.1], dur: 6.6, say: [
        { who: 'milo', text: 'Warum schauen mich jetzt alle an?' }, { who: 'milo', text: 'Oh. Nein. Ich wollte eigentlich nur Laternen putzen.' }] },
    ] },
    { do: 'milo', mode: 'follow' },
    { do: 'say', lines: [
      { who: 'hero', text: { elf: 'Dann putzt du sie eben unterwegs. Ich kenne den Weg durch den Wald.', dwarf: 'Du trägst, ich räume alles weg, was dir im Weg steht. Abgemacht?', human: 'Mit so etwas fängt niemand freiwillig an. Ich begleite dich.' } },
    ] },
    { do: 'give', xp: 25, gold: 30 },

    // ── 9. North gate: the hat ──
    { do: 'npc', id: 'henna', model: 'villager_eldress', name: 'Älteste Henna', at: [166.4, 545.4], yaw: 3.1 },
    { do: 'thing', id: 'hut', kind: 'hat', on: 'henna' },
    { do: 'goto', to: [168, 541], r: 3, text: 'Geh hinunter zum Nordtor' },
    { do: 'teleport', to: [168.4, 541.2], yaw: -0.3 },
    { do: 'milo', mode: 'stay', at: [166.5, 544.8] },
    { do: 'cutscene', shots: [
      { from: [169.8, 1.7, 543.2], to: [169.3, 1.5, 543.8], lookAt: [166.4, 1.1, 544.7], dur: 7, say: [
        { who: 'henna', text: 'Ich war im Lampenhaus. Die Tür stand offen. Kein Kampf, kein Mensch. Nur das hier hing am Haken.' }] },
    ] },
    { do: 'thing', id: 'hut', on: 'milo' },
    { do: 'cutscene', shots: [
      { from: [168, 1.05, 545.9], to: [167.8, 1, 545.8], lookAt: [166.5, 0.75, 544.8], dur: 3.8, say: [{ who: 'milo', text: 'Sein Hut. Und die Dochtschere.' }] },
      { from: [165.7, 1.45, 544.1], lookAt: [166.4, 1.3, 545.4], dur: 2.8, say: [{ who: 'henna', text: 'Sie war noch warm.' }] },
    ] },
    { do: 'thing', id: 'hut', on: 'milo', socket: 'head' },
    { do: 'cutscene', shots: [
      { from: [167.4, 1.2, 545], lookAt: 'milo', dur: 3.4, say: [{ who: 'milo', text: 'Der Hut ist mir zu groß.' }] },
      { from: [163.2, 1.5, 544], to: [163.5, 1.4, 544.2], lookAt: [166.4, 1.05, 544.7], dur: 5, say: [{ who: 'henna', text: 'Ihm auch. Er hat ihn vierzig Jahre lang trotzdem getragen.' }] },
    ] },
    { do: 'thing', id: 'hut', remove: true },
    { do: 'milo', mode: 'follow' },
    { do: 'object', id: 'tor_nord', set: { open: true } },
    { do: 'goto', to: 'exit', r: 8, text: 'Verlasse Distelgrund durch das Nordtor' },
    { do: 'end' },
  ],
};
