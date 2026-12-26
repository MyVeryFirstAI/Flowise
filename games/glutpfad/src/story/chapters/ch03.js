// Chapter 3 – Die Sümpfe von Moorwacht.
// The path runs in a wide ring around one lake. The half-sunk watchtower stands in that lake, so it is a smudge in the
// fog at the ferry house, a shape from the willow hill and a landmark in the last arena. +Z is north, -X is east.
export default {
  id: 'ch03', index: 2, title: 'Die Sümpfe von Moorwacht', subtitle: 'Kapitel 3',
  recap: 'Hinter dem Flüsterwald wird der Boden weich. Irgendwo im Nebel steht der Wachturm von Moorwacht, das nächste der sieben Wachfeuer. Milo hat die Laterne in Wachstuch gewickelt und beschlossen, Wasser nicht zu mögen.',
  enemyLevel: 3, music: 'marsh', ambience: 'marsh',
  env: { preset: 'fogday', weather: 'mist', weatherIntensity: 0.8, fogDensity: 0.026 },
  terrain: {
    size: [400, 480], cell: 2, seed: 311, biome: 'marsh',
    path: [[200, 18], [192, 50], [216, 96], [242, 136], [226, 174], [200, 208], [164, 224], [144, 238], [124, 264], [116, 297],
      [122, 331], [148, 366], [174, 380], [207, 384], [236, 376], [256, 362], [273, 342], [281, 320], [284, 297], [274, 261]],
    corridor: { width: 14, wall: 20, roughness: 0.5 },
    clearings: [
      { at: 'torfstich', r: 16 }, { at: 'faehrhaus', r: 18 }, { at: 'dachspitze', r: 15 }, { at: 'damm', r: 16 },
      { at: 'weidenhuegel', r: 12, raise: 2.4 }, { at: 'schleuse', r: 15 }, { at: 'turmufer', r: 24 },
      { at: 'kahlinsel', r: 9 }, { at: 'notfeuerinsel', r: 11 },
      { at: [232, 283], r: 6 },                              // the tower's foundations, under water
    ],
    branches: [
      [[216, 96], [188, 110], [164, 122]],                   // peat cutters' hide-out
      [[226, 174], [256, 178], [288, 166]],                  // Irla's signal fire
      [[200, 208], [214, 232], [228, 241]],                  // plank walk along the lake
    ],
    water: {
      level: -0.4,
      pools: [
        // along the way in: planks lead across these
        { at: [197, 42], r: 9, depth: 1.8 }, { at: [208, 77], r: 8, depth: 1.8 }, { at: [232, 118], r: 8, depth: 1.8 }, { at: [234, 156], r: 8, depth: 1.8 },
        { at: [180, 60], r: 8 }, { at: [173, 98], r: 9 }, { at: [190, 124], r: 8 }, { at: [250, 100], r: 9 }, { at: [262, 146], r: 10 }, { at: [206, 160], r: 10 },
        { at: [262, 190], r: 8 }, { at: [274, 170], r: 9, depth: 1.8 },
        // shallow cuts inside the arenas: ankle-deep, everyone can cross them
        { at: [222, 101], r: 5, depth: 0.4 }, { at: [209, 98], r: 4, depth: 0.4 }, { at: [195, 213], r: 5, depth: 0.35 }, { at: [120, 291], r: 6, depth: 0.4 }, { at: [110, 303], r: 4.5, depth: 0.4 },
        { at: [153, 361], r: 6, depth: 0.45 }, { at: [142, 372], r: 5, depth: 0.4 }, { at: [283, 317], r: 6, depth: 0.4 }, { at: [271, 260], r: 12, depth: 0.45 }, { at: [283, 249], r: 5, depth: 0.4 },
        // the two canals, the flooded dyke road and the lake itself
        { at: [144, 238], r: 11, depth: 3 }, { at: [122, 331], r: 11, depth: 3 }, { at: [102, 318], r: 8 }, { at: [120, 354], r: 9 }, { at: [164, 394], r: 10 },
        { at: [191, 381], r: 9, depth: 2 }, { at: [214, 385], r: 10, depth: 2 }, { at: [240, 392], r: 9 }, { at: [272, 341], r: 6, depth: 1.8 }, { at: [294, 344], r: 8 },
        { at: [282, 285], r: 6, depth: 1.8 }, { at: [200, 300], r: 60, depth: 8 },
      ],
    },
    relief: 4,
  },
  pois: {
    start: [199, 24], torfstich: [216, 96], kahlinsel: [164, 122], notfeuerinsel: [288, 166], faehrhaus: [200, 208], winde: [193, 224],
    dachspitze: [116, 297], hebel: [125, 319], damm: [148, 366], weidenhuegel: [256, 362], schleuse: [280, 320], turmufer: [274, 261],
    zuendschale: [262, 263],
  },
  props: [
    // ── way in: plank walk and boundary posts
    { type: 'rope_bridge', from: [197, 31], to: [193, 52] }, { type: 'rope_bridge', from: [202, 68], to: [212, 87] }, { type: 'rope_bridge', from: [225, 108], to: [238, 129] },
    { type: 'rope_bridge', from: [237, 147], to: [230, 165] },
    { type: 'signpost', at: [204, 30], rot: 3.4, variant: 1 }, { type: 'boat', at: [186, 44], rot: 0.7, variant: 1 },
    { type: 'lantern_post', at: [188, 58], rot: 1.2 },
    { type: 'lantern_post', at: [204, 88], rot: 0.5 }, { type: 'lantern_post', at: [243, 131], rot: -1 }, { type: 'lantern_post', at: [228, 168], rot: 2 },
    // ── arena 1: the peat cutting
    { type: 'haystack', at: [226, 88], variant: 1 }, { type: 'haystack', at: [229, 92], variant: 1, scale: 0.8 }, { type: 'haystack', at: [206, 106], variant: 1 },
    { type: 'cart', id: 'torfkarren', at: [207, 88], rot: 0.9, variant: 2 }, { type: 'hut', at: [231, 104], rot: -1.9, variant: 1 },
    { type: 'barrel', at: [226, 107], variant: 1 }, { type: 'stumps', at: 'torfstich', r: 22, density: 0.6 },
    // secret: the peat cutters' island
    { type: 'rope_bridge', from: [202, 103], to: [176, 116] }, { type: 'hut', at: [157, 127], rot: 1.9 },
    { type: 'chest', id: 'truheTorf', at: [162, 119], rot: 0.6, loot: { gold: 35, item: 'ring_thorn' } },
    { type: 'lorestone', id: 'steinErste', at: [169, 127], rot: 2.4, text: 'Die erste Lampenwächterin war Fischerin. Sie hängte ein Licht hinaus, damit andere heimfanden. Mehr steht am Anfang nicht.' },
    // ── signal-fire island (side task)
    { type: 'rope_bridge', from: [240, 176], to: [276, 171] }, { type: 'brazier', id: 'notfeuer', at: [292, 169], variant: 1 },
    { type: 'watchtower', at: [296, 160], rot: 2.2 }, { type: 'crate', at: [284, 174], variant: 1 }, { type: 'boat', at: [280, 158], rot: 2.1, variant: 1 },
    // ── arena 2: Irla's ferry house
    { type: 'house', at: [215, 199], rot: -0.95, variant: 2 }, { type: 'dock', at: [188, 226], rot: 0.1, variant: 1 },
    { type: 'lever', id: 'winde', at: [193, 226], rot: 3.14, locked: true }, { type: 'boat', at: [181, 226], rot: 0.5 }, { type: 'boat', at: [212, 224], rot: -1.1, variant: 1 },
    { type: 'barrel', at: [205, 197], variant: 2 }, { type: 'crate', at: [184, 215], variant: 2 }, { type: 'lantern_post', at: [198, 226], rot: 3.1, variant: 1 },
    { type: 'fence', from: [186, 196], to: [194, 192] }, { type: 'boat', at: [203, 217], rot: 1.3 }, { type: 'barrel', at: [190, 219], variant: 1 }, { type: 'rail', from: [204, 219], to: [208, 230] }, { type: 'campfire', id: 'irlasFeuer', at: [208, 207], lit: true },
    { type: 'rope_bridge', from: [212, 229], to: [230, 242] }, { type: 'lantern_post', at: [230, 239], rot: 0.6 },
    { type: 'palisade', from: [225, 262], to: [245, 233] },
    // the drawbridge nobody can lower any more
    { type: 'bridge', id: 'alteBruecke', at: [144, 238], rot: -0.785, length: 14, width: 4.6, down: false },
    { type: 'palisade', from: [151.6, 235.6], to: [176, 260] }, { type: 'wall', from: [146.4, 230.4], to: [137, 221], height: 2.6 },
    // ── the drowned village, seen from the raft
    { type: 'house', at: [180, 267], rot: 0.5, variant: 1, lit: false }, { type: 'house', at: [168, 273], rot: 2.0, lit: false }, { type: 'house', at: [157, 280], rot: -0.6, variant: 1, lit: false },
    { type: 'barn', at: [161, 293], rot: 0.9 }, { type: 'house', at: [154, 307], rot: 1.7, variant: 1, lit: false }, { type: 'windmill', at: [178, 318], rot: -2.2 },
    { type: 'hut', at: [150, 270], rot: 0.4, lit: false }, { type: 'house', at: [186, 280], rot: 1.1, lit: false },
    // ── arena 3: the landing between the roofs
    { type: 'dock', at: [127, 300], rot: 1.57 }, { type: 'ruin_wall', at: [106, 302], rot: 1.3, variant: 1 }, { type: 'ruin_wall', at: [110, 287], rot: 0.5 },
    { type: 'ruin_pillar', at: [121, 285], variant: 1 }, { type: 'barrel', at: [107, 295], variant: 1 }, { type: 'boat', at: [129, 291], rot: 0.4, variant: 1 },
    { type: 'chest', id: 'truheDorf', at: [131, 262], rot: -0.7, loot: { gold: 25, potions: 1 } },
    { type: 'lever', id: 'hebelSteg', at: 'hebel', rot: 3.5 }, { type: 'torch', at: [127, 321] },
    { type: 'bridge', id: 'klappsteg', at: [122, 331], rot: 0.384, length: 14, width: 4.6, down: false },
    { type: 'palisade', from: [122.7, 323.1], to: [153, 311] }, { type: 'wall', from: [116.1, 325.8], to: [105, 330], height: 2.6 },
    // ── arena 4: the dam with the lock gates
    { type: 'barricade', id: 'schott', at: [157, 354], rot: -0.65, width: 8 }, { type: 'ruin_tower', at: [135, 374], rot: 0.8, variant: 1 },
    { type: 'pillar', at: [150, 350], variant: 1 }, { type: 'pillar', at: [163, 358], variant: 1 }, { type: 'mine_cart', at: [156, 376], rot: 1.1 },
    { type: 'deadwood', at: 'damm', r: 26, density: 0.8 },
    { type: 'pillar', at: [136, 358], variant: 1 }, { type: 'pillar', at: [142, 380], variant: 1, scale: 0.9 }, { type: 'ruin_wall', at: [150, 383], rot: 0.2, variant: 2 }, { type: 'boat', at: [147, 354], rot: 0.9, variant: 1 },
    // the dyke road that floods
    { type: 'rope_bridge', from: [180, 381], to: [207, 384] }, { type: 'rope_bridge', from: [207, 384], to: [225, 379] }, { type: 'fence', from: [178, 374], to: [188, 376] }, { type: 'fence', from: [228, 372], to: [238, 368] },
    { type: 'lantern_post', at: [186, 388], rot: 2.8 }, { type: 'cart', id: 'deichkarren', at: [238, 383], rot: 1.9 },
    // ── willow hill
    { type: 'tree', at: [262, 368], species: 'willow', scale: 1.7 }, { type: 'campfire', id: 'huegelfeuer', at: [255, 364], lit: false },
    { type: 'rock', at: [250, 368], scale: 0.7 }, { type: 'statue', at: [263, 357], rot: -2.6 },
    { type: 'rope_bridge', from: [267, 350], to: [276, 333] },
    // ── arena 5: the lock with three bowls (barrel, boat, willow)
    { type: 'brazier', id: 'schaleWeide', at: [271, 324], variant: 1 }, { type: 'tree', at: [268, 327.5], species: 'willow', scale: 1.15 },
    { type: 'brazier', id: 'schaleFass', at: [289, 327], variant: 1 }, { type: 'barrel', at: [291.5, 329], variant: 2 }, { type: 'barrel', at: [288, 330.5], variant: 1 },
    { type: 'brazier', id: 'schaleKahn', at: [276, 309], variant: 1 }, { type: 'boat', at: [272.5, 308], rot: 0.3 }, { type: 'ruin_pillar', at: [294, 320], variant: 2 }, { type: 'ruin_pillar', at: [267, 316], variant: 1 },
    { type: 'mine_support', at: [289, 306], rot: 0.5, variant: 2 }, { type: 'crate', at: [292, 309], variant: 1 },
    { type: 'lorestone', id: 'steinSchleuse', at: [291, 314], rot: -1.5, text: 'Kaltes Moor steigt, warmes Moor schläft. Darum brennt hier ein Feuer – nicht gegen das Dunkel, sondern gegen das Wasser.' },
    { type: 'gate', id: 'schleusentor', at: [284, 297], rot: 0 },
    { type: 'wall', from: [280, 297], to: [249, 297], height: 3 }, { type: 'wall', from: [288, 297], to: [300, 297], height: 3 },
    { type: 'rope_bridge', from: [283.5, 293], to: [279, 276] },
    // ── arena 6: the tower shore
    { type: 'beacon', id: 'moorturm', at: [232, 283], rot: 1.1, scale: 2.5 },
    { type: 'brazier', id: 'zuendschale', at: [259, 264], variant: 1 }, { type: 'dock', at: [257, 266], rot: -0.95, variant: 1 },
    { type: 'ruin_arch', at: [288, 279], rot: 0.4 }, { type: 'ruin_wall', at: [295, 262], rot: 1.5, variant: 1 }, { type: 'ruin_wall', at: [284, 241], rot: 0.45, variant: 2 },
    { type: 'ruin_pillar', at: [266, 240], variant: 2 }, { type: 'ruin_pillar', at: [257, 246], variant: 1 }, { type: 'statue', at: [293, 250], rot: -1.1, variant: 1 },
    { type: 'boat', at: [261, 281], rot: 0.9 },
    // ── vegetation
    { type: 'forest', at: [236, 44], r: 28, density: 0.5, species: 'willow' }, { type: 'forest', at: [166, 66], r: 32, density: 0.45, species: 'dead' },
    { type: 'forest', at: [262, 118], r: 24, density: 0.5, species: 'willow' }, { type: 'forest', at: [196, 172], r: 22, density: 0.4, species: 'dead' },
    { type: 'forest', at: [250, 208], r: 24, density: 0.5, species: 'willow' }, { type: 'forest', at: [152, 206], r: 24, density: 0.5, species: 'willow' },
    { type: 'forest', at: [92, 262], r: 28, density: 0.45, species: 'dead' }, { type: 'forest', at: [92, 340], r: 28, density: 0.5, species: 'willow' },
    { type: 'forest', at: [150, 402], r: 28, density: 0.45, species: 'dead' }, { type: 'forest', at: [226, 412], r: 30, density: 0.5, species: 'willow' },
    { type: 'forest', at: [292, 372], r: 30, density: 0.5, species: 'willow' }, { type: 'forest', at: [320, 302], r: 28, density: 0.5, species: 'dead' },
    { type: 'forest', at: [310, 236], r: 26, density: 0.45, species: 'willow' },
    { type: 'reeds', at: [204, 62], r: 24, density: 0.6 }, { type: 'reeds', at: [186, 106], r: 20, density: 0.7 }, { type: 'reeds', at: [262, 176], r: 26, density: 0.6 },
    { type: 'reeds', at: [238, 254], r: 16, density: 0.6 }, { type: 'reeds', at: [168, 236], r: 22, density: 0.6 }, { type: 'reeds', at: [134, 280], r: 14, density: 0.5 },
    { type: 'reeds', at: [150, 336], r: 20, density: 0.7 }, { type: 'reeds', at: [206, 366], r: 26, density: 0.7 }, { type: 'reeds', at: [256, 336], r: 18, density: 0.6 },
    { type: 'grassfield', at: [206, 40], r: 26, density: 0.8 }, { type: 'grassfield', at: [214, 192], r: 26, density: 0.7 }, { type: 'grassfield', at: [256, 362], r: 20, density: 0.9 },
    { type: 'flowers', at: [256, 362], r: 13, density: 0.6 }, { type: 'mushrooms', at: [158, 122], r: 13, density: 0.6 }, { type: 'mushrooms', at: [280, 344], r: 14, density: 0.4 },
    { type: 'rocks', at: [112, 312], r: 18, density: 0.5 }, { type: 'rocks', at: [276, 262], r: 30, density: 0.4 },
  ],
  npcs: [
    { id: 'irla', model: 'ranger', name: 'Irla Fennmoor', at: [197, 220], yaw: 3.0 },
  ],
  triggers: [
    { id: 'notfeuer', at: 'notfeuerinsel', r: 10, once: true, run: [
      { do: 'say', mode: 'bark', lines: [{ who: 'milo', text: 'Ein Signalfeuer. Kalt. Und nicht unbewacht.' }] },
      { do: 'fight', text: 'Sichere das Notfeuer', groups: [{ type: 'moorkriecher', count: 2, at: 'notfeuerinsel', spread: 9 }, { type: 'irrlicht', count: 2, at: 'notfeuerinsel', spread: 9 }] },
      { do: 'object', id: 'notfeuer', set: { lit: true } },
      { do: 'flag', set: { irlaHelped: true } },
      { do: 'give', xp: 60, gold: 20 },
      { do: 'say', mode: 'bark', lines: [{ who: 'milo', text: 'So. Jetzt sieht dich wieder jemand.' }] },
    ] },
    { id: 'torfinsel', at: [180, 113], r: 7, once: true, run: [
      { do: 'say', mode: 'bark', lines: [{ who: 'milo', text: 'Hier hat jemand gewohnt. Mit sehr vielen Pilzen.' }] },
    ] },
    { id: 'dorfstrasse', at: [124, 266], r: 8, once: true, run: [
      { do: 'say', mode: 'bark', lines: [
        { who: 'milo', text: 'Eine Türschwelle. Ohne Tür. Und ohne Haus.' },
        { who: 'hero', text: { elf: 'Das Haus ist nur vorausgegangen. Nach unten.', dwarf: 'Gutes Fundament. Falscher Untergrund.', human: 'Tritt trotzdem die Füße ab. Es gehört sich.' } },
      ] },
    ] },
  ],
  script: [
    { do: 'cutscene', shots: [
      { from: [214, 5, 16], lookAt: [196, 1, 44], to: [207, 2.6, 26], lookAtTo: [193, 1.2, 58], dur: 8.5, say: [
        { who: 'milo', text: 'Der Boden schmatzt. Ich traue keinem Boden, der Geräusche macht.' },
        { who: 'hero', text: { elf: 'Geh, wo Binsen stehen. Binsen lügen nicht.', dwarf: 'Bei uns schmatzt nur die Suppe. Bleib auf den Bohlen, Kleiner!', human: 'Bleib auf den Bohlen. Betrachte das als Dienstanweisung.' } }] },
    ] },
    { do: 'title', async: true },
    { do: 'goto', to: 'torfstich', r: 9, text: 'Folge dem Bohlenweg' },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Blasen. Da steigen Blasen auf. Das ist nicht der Torf, oder?' }] },
    { do: 'fight', text: 'Wehre die Moorkriecher ab', groups: [{ type: 'moorkriecher', count: 3, at: 'torfstich', spread: 10 }],
      waves: [[{ type: 'irrlicht', count: 2, at: 'torfstich', spread: 12 }]] },
    { do: 'give', xp: 90, gold: 10 },
    { do: 'goto', to: [197.6, 216.4], r: 3.5, text: 'Geh zum Licht am See' },
    { do: 'cutscene', shots: [
      { from: [203, 1.9, 216], lookAt: [197.4, 1.1, 218.4], to: [202.2, 1.7, 216.6], dur: 3.6, say: [{ who: 'irla', text: 'Stehen bleiben! Tropft ihr, oder seid ihr Fahle?' }] },
    ] },
    { do: 'say', lines: [
      { who: 'milo', text: 'Wir tropfen.' },
      { who: 'irla', text: 'Gut. Irla Fennmoor. Die Fähre gehört mir.' },
      { who: 'hero', text: { elf: 'Wir suchen den Wachturm von Moorwacht.', dwarf: 'Wir wollen zum Wachturm. Und bitte sag, dass er noch steht!', human: 'Wir müssen zum Wachturm. Amtlich gesprochen: gestern.' } },
      { who: 'irla', text: 'Siehst du den Strich im Nebel? Das ist er. Jedes Jahr eine Stufe kürzer.' },
    ] },
    { do: 'env', set: { fogDensity: 0.0075 }, dur: 3 },
    { do: 'cutscene', shots: [
      { from: [205, 9, 215], lookAt: [230, 9, 272], to: [214, 10, 224], lookAtTo: [232, 9, 283], dur: 6.5, say: [
        { who: 'milo', text: 'Das ist ja gleich da drüben!' },
        { who: 'irla', text: 'Durchs Wasser, ja. Und das Wasser dort ist wach.' }] },
    ] },
    { do: 'env', set: { fogDensity: 0.023 }, dur: 6 },
    { do: 'say', lines: [
      { who: 'irla', text: 'Mein Floß geht außen herum. Aber die Seilwinde frisst sich fest.' },
      { who: 'irla', text: 'Drei Handvoll Glutmoos ins Lager, dann läuft sie. Wächst, wo es nass wird.' },
      { who: 'milo', text: 'Natürlich. Wo sonst.' },
    ] },
    { do: 'collect', text: 'Sammle Glutmoos am Ufer', kind: 'glutmoos', items: [{ at: [213, 231] }, { at: [227, 240] }, { at: [181, 219] }] },
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'milo', text: 'Riecht nach warmer Suppe. Nein, ich koste nicht.' },
      { who: 'irla', text: 'Rein damit, Laternenjunge! Ich halte das Seil.' },
    ] },
    { do: 'npc', id: 'irla', model: 'ranger', name: 'Irla Fennmoor', at: [198, 221], yaw: 0.2, ally: 'archer', order: 'hold' },
    { do: 'defend', text: 'Beschütze Milo an der Seilwinde', label: 'Milo dreht die Winde', at: 'winde', duration: 28, task: 'repair', object: 'winde', set: { on: true }, waves: [
      { t: 2, groups: [{ type: 'moorkriecher', count: 3, at: [188, 218], spread: 11 }] },
      { t: 13, groups: [{ type: 'wicht_schamane', count: 1, at: [206, 200], spread: 6 }, { type: 'wicht', count: 2, at: [202, 202], spread: 8 }] },
      { t: 24, groups: [{ type: 'moorkriecher', count: 2, at: [208, 216], spread: 9 }] },
    ] },
    { do: 'say', lines: [
      { who: 'irla', text: 'Sie läuft. Aufsteigen. Nicht schaukeln.' },
      { who: 'milo', text: 'Ich kann übrigens nicht schwimmen. Nur, damit es mal gesagt ist.' },
      { who: 'irla', text: 'Kann hier keiner. Darum haben wir Boote.' },
    ] },
    { do: 'give', xp: 120, gold: 15 },
    { do: 'fade', out: true, dur: 0.7 },
    { do: 'npc', id: 'irla', model: 'ranger', name: 'Irla Fennmoor', at: [121, 303], yaw: -1.8, ally: 'archer', order: 'hold' },
    { do: 'teleport', to: 'dachspitze', face: 'irla', fade: false },
    { do: 'env', set: { fogDensity: 0.009 }, dur: 1 },
    { do: 'fade', out: false, dur: 0.2 },
    { do: 'cutscene', shots: [
      { from: [190, 5.5, 248], lookAt: [180, 6, 266], to: [173, 7.2, 256], lookAtTo: [164, 6, 274], dur: 7, say: [
        { who: 'irla', text: 'Der Schornstein links: Bäcker Ohms Stube.' },
        { who: 'milo', text: 'Wohnt da … noch jemand?' }, { who: 'irla', text: 'Enten.' }] },
      { from: [176, 9.5, 270], lookAt: [172, 10, 300], to: [166, 10, 284], lookAtTo: [178, 10, 318], dur: 7, say: [
        { who: 'irla', text: 'Alle sind rausgekommen. Nur die Öfen nicht.' },
        { who: 'milo', text: 'Seit wann ist hier alles See?' }] },
      { from: [150, 4.6, 290], lookAt: [128, 3, 298], to: [138, 3.6, 293], lookAtTo: [116, 1.6, 298], dur: 6, say: [
        { who: 'irla', text: 'Seit der Nacht, in der das Wachfeuer ausging. Kaltes Moor steigt.' }] },
    ] },
    { do: 'env', set: { fogDensity: 0.017 }, dur: 5 },
    { do: 'checkpoint', id: 'cpLandung' },
    { do: 'say', mode: 'bark', lines: [{ who: 'irla', text: 'Das Seil hängt am Dachfirst! Haltet sie mir vom Leib!' }] },
    { do: 'survive', text: 'Halte durch, bis das Floß frei ist', duration: 28, waves: [
      { t: 1, groups: [{ type: 'irrlicht', count: 3, at: 'dachspitze', spread: 12 }] },
      { t: 13, groups: [{ type: 'moorkriecher', count: 3, at: 'dachspitze', spread: 11 }] },
      { t: 23, groups: [{ type: 'moorkriecher', count: 1, at: 'dachspitze', spread: 11 }, { type: 'irrlicht', count: 3, at: 'dachspitze', spread: 12 }] },
    ] },
    { do: 'say', lines: [
      { who: 'irla', text: 'Hier endet mein Seil. Am Schleusentor stehen drei Feuerschalen.' },
      { who: 'irla', text: 'Der Spruch dazu: Erst trinkt das Fass, dann fährt der Kahn, zuletzt weint die Weide.' },
      { who: 'milo', text: 'Das reimt sich ja nicht einmal.' },
      { who: 'irla', text: 'Hübsch muss es nicht sein. Nur richtig.' },
    ] },
    { do: 'give', xp: 120 },
    { do: 'if', flag: 'irlaHelped', then: [
      { do: 'say', lines: [{ who: 'irla', text: 'Und das Notfeuer brennt wieder. Hab ich gesehen. Hier, nimm.' }] },
      { do: 'give', potions: 1, gold: 15 },
    ] },
    { do: 'npc', id: 'irla', remove: true },
    { do: 'env', set: { fogDensity: 0.022 }, dur: 5 },
    { do: 'interact', text: 'Lege den Hebel am Klappsteg um', object: 'hebelSteg', prompt: 'Hebel umlegen', set: { on: true } },
    { do: 'object', id: 'klappsteg', set: { down: true } },
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'milo', text: 'Eine Brücke, die kommt, wenn man sie braucht. So eine nehme ich mit nach Hause.' },
    ] },
    { do: 'wait', t: 2.6 },
    { do: 'goto', to: 'damm', r: 9, text: 'Überquere den Klappsteg' },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'hero', text: { elf: 'Der Baumstumpf dort atmet.', dwarf: 'Seit wann hat Treibholz Fäuste?', human: 'Der Baumstumpf hat gerade mit den Schultern gerollt. Vorsicht.' } }] },
    { do: 'hint', text: 'Schrate holen weit aus. Weiche zur Seite, bevor die Fäuste fallen!', action: 'dodge', dur: 8 },
    { do: 'fight', text: 'Besiege die Moorschrate', groups: [{ type: 'schrat', count: 1, at: 'damm', spread: 8 }, { type: 'irrlicht', count: 2, at: 'damm', spread: 11 }],
      waves: [[{ type: 'schrat', count: 1, at: 'damm', spread: 9 }]] },
    { do: 'give', xp: 120, gold: 15 },
    { do: 'object', id: 'schott', set: { broken: true } },
    { do: 'sfx', name: 'bridge', vol: 0.9 },
    { do: 'say', lines: [
      { who: 'milo', text: 'Der Dicke hat das Schott mitgenommen!' },
      { who: 'hero', text: { elf: 'Das Wasser kommt. Lauf voraus.', dwarf: 'Schimpfen später. Laufen jetzt!', human: 'Der Damm hält keine Minute. Lauf!' } },
    ] },
    { do: 'weather', kind: 'rain', intensity: 0.8 },
    { do: 'flee', text: 'Lauf über den Damm zum Weidenhügel!', to: 'weidenhuegel', r: 8, time: 40, hazard: 'flood' },
    { do: 'checkpoint', id: 'cpHuegel' },
    { do: 'weather', kind: 'mist', intensity: 0.6 },
    { do: 'object', id: 'huegelfeuer', set: { lit: true } },
    { do: 'music', track: 'sorrow' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Meine Hose hat jetzt ihren eigenen See.' },
      { who: 'milo', text: 'Zu Hause ist Wasser etwas im Kessel. Man wirft Lauch hinein und fürchtet sich nicht.' },
      { who: 'hero', text: { elf: 'In Glockenhain lernen Kinder schwimmen, bevor sie lügen lernen. Ich zeige es dir.', dwarf: 'Ich schwimme wie ein Amboss. Also halt ich mich an dich und du dich an mich.', human: 'Als Rekrut fiel ich in voller Rüstung vom Kai. Aldenthal hat eine Woche gelacht.' } },
      { who: 'milo', text: { elf: 'Heute noch?', dwarf: 'Dann gehen wir beide unter.', human: 'Und du?' } },
      { who: 'hero', text: { elf: 'Wenn es einen Sommer gibt.', dwarf: 'Aber in guter Gesellschaft!', human: 'Ich habe am zweiten Tag mitgelacht. Vorher war mir kalt.' } },
    ] },
    { do: 'say', lines: [
      { who: 'milo', text: 'Was hilft dagegen? Gegen das Angsthaben, meine ich. Nicht gegen die Hose.' },
      { who: 'hero', text: { elf: 'Nichts. Man geht neben der Angst her, bis sie leiser wird.', dwarf: 'Jemand, der nachts neben dir schnarcht. Das kann ich richtig gut.', human: 'Eine Aufgabe. Du hältst das Licht, und ich sehe, wohin ich trete.' } },
      { who: 'milo', text: 'Ich mochte nie Aalsuppe. Jetzt gäbe ich einen Stiefel dafür. Wenn ich Stiefel hätte.' },
    ] },
    // the fog opens while the camera watches
    { do: 'env', set: { fogDensity: 0.0045 }, dur: 5 },
    { do: 'cutscene', shots: [
      { from: [250, 5.5, 372], lookAt: [240, 9, 310], to: [251, 4.6, 362], lookAtTo: [232, 12, 283], dur: 8, say: [
        { who: 'milo', text: 'Schau. Der Nebel macht auf.' }, { who: 'milo', text: 'Da ist er ja. Er sieht müde aus.' }] },
    ] },
    { do: 'music', track: 'marsh' },
    { do: 'env', set: { fogDensity: 0.0135 }, dur: 8 },
    { do: 'goto', to: 'schleuse', r: 8, text: 'Geh hinunter zur Schleuse' },
    { do: 'puzzle', text: 'Entzünde die drei Schalen nach Irlas Spruch', kind: 'sequence', objects: ['schaleWeide', 'schaleFass', 'schaleKahn'], order: [1, 2, 0],
      hint: [{ who: 'milo', text: 'Erst trinkt das Fass, dann fährt der Kahn …' }, { who: 'milo', text: '… zuletzt weint die Weide. Neben jeder Schale steht etwas!' }],
      penalty: [{ type: 'irrlicht', count: 2, at: 'schleuse', spread: 11 }] },
    { do: 'object', id: 'schleusentor', set: { open: true } },
    { do: 'give', xp: 90 },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Hörst du das Gurgeln? Das Wasser geht. Von allein!' }] },
    { do: 'wait', t: 1.8 },
    { do: 'env', set: { fogDensity: 0.0095 }, dur: 6 },
    { do: 'goto', to: 'turmufer', r: 10, text: 'Geh durch das Tor zum Turm' },
    { do: 'cutscene', shots: [
      { from: [284, 2.2, 272], lookAt: [240, 6, 280], to: [276, 3, 268], lookAtTo: [232, 15, 283], dur: 6, say: [
        { who: 'milo', text: 'Die Tür liegt unter Wasser. Aber hier läuft eine Rinne hin.' }] },
    ] },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'hero', text: { elf: 'Still. Die Frösche haben aufgehört.', dwarf: 'Wer hat hier eben geseufzt?', human: 'Milo. Langsam hinter mich treten.' } }] },
    { do: 'checkpoint', id: 'cpTurm' },
    { do: 'wait', t: 2 },
    { do: 'boss', id: 'moormutter', at: 'turmufer', text: 'Besiege die Moormutter', intro: [
      { who: 'moormutter', text: 'Kalt ist es geworden. So kalt, kleine Flamme.' },
      { who: 'milo', text: 'Sie … friert.' },
      { who: 'hero', text: { elf: 'Sie war vor dem Dorf hier. Das Feuer hielt sie im Schlaf.', dwarf: 'Dann machen wir Feuer. Wenn sie uns lässt.', human: 'Sie hat also einen Grund. Harmloser macht sie das nicht.' } },
      { who: 'moormutter', text: 'Gebt mir das Warme. Ich halte es fest. Ganz fest.' },
    ] },
    { do: 'music', track: 'sorrow' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Sie ist nur zurückgesunken. Da unten blubbert es noch.' },
      { who: 'milo', text: 'Dann soll sie es jetzt warm haben.' },
    ] },
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'milo', text: 'Komm, Glühchen. Die Schale ist feucht, aber du bist stur.' },
      { who: 'milo', text: 'So. Das ist auch für dich da unten.' },
    ] },
    { do: 'defend', text: 'Bleib bei Milo, während er das Feuer legt', at: 'zuendschale', duration: 7, task: 'ignite', object: 'zuendschale', waves: [] },
    { do: 'object', id: 'moorturm', set: { lit: true } },
    { do: 'env', set: { preset: 'overcast', fogDensity: 0.0032, exposure: 1.15, sunIntensity: 1.7, ridges: 0 }, dur: 4 },
    { do: 'weather', kind: 'mist', intensity: 0.35 },
    { do: 'cutscene', shots: [
      { from: [270, 2.5, 262], lookAt: [232, 12, 283], to: [280, 6, 252], lookAtTo: [232, 22, 283], dur: 5.5, say: [
        { who: 'narrator', text: 'Das Feuer läuft durch die Rinne, klettert den Schacht hinauf und findet die große Schale.' }] },
      { from: [180, 13, 258], lookAt: [136, 1, 288], to: [170, 11, 264], lookAtTo: [130, 0, 290], dur: 5.5, say: [
        { who: 'narrator', text: 'Über den versunkenen Dächern beginnt das Moor zu dampfen.' }] },
    ] },
    { do: 'env', set: { fogDensity: 0.0066 }, dur: 6 },
    { do: 'weather', kind: 'none' },
    { do: 'npc', id: 'irla', model: 'ranger', name: 'Irla Fennmoor', at: [264, 257], yaw: 0.9, ally: false },
    { do: 'goto', to: [266, 258], r: 5, text: 'Sprich mit Irla' },
    { do: 'say', lines: [
      { who: 'irla', text: 'Zwei Winter war er ein Strich im Nebel. Jetzt zähle ich die Fenster.' },
      { who: 'irla', text: 'Unser Wächter hat es selbst gelöscht, damals. Eine Stimme im Wasser sagte ihm, er sei müde.' },
      { who: 'milo', text: 'Die kenne ich. Zu mir war sie auch sehr nett.' },
      { who: 'irla', text: 'Dann hör weg, Laternenjunge.' },
      { who: 'irla', text: 'Hier, meine Karte. Nach Norden führt nur der Räuberpass.' },
      { who: 'hero', text: { elf: 'Räuber sind leichter zu lesen als Nebel.', dwarf: 'Räuber! Endlich mal trockene Gegner.', human: 'Früher hieß er Zollpass. Das war fast dasselbe.' } },
    ] },
    { do: 'if', flag: 'irlaHelped', then: [
      { do: 'say', lines: [{ who: 'irla', text: 'Mein Notfeuer lasse ich brennen. Schaut im Norden manchmal zurück. Es meint euch.' }] },
    ] },
    { do: 'say', lines: [
      { who: 'milo', text: 'Vorher setze ich mich hin. Trocken. Fünf Minuten.' },
      { who: 'irla', text: 'Du sitzt auf meinem Aalkorb.' },
    ] },
    { do: 'give', xp: 210, gold: 25, potions: 1 },
    { do: 'end' },
  ],
};
