// Chapter 5 – Tiefenhall. A slow, close, dark chapter: grey daylight at the mouth, black tunnels, a lamp room that
// goes out behind the party, a shaft with falling snow, and at the end one hall full of light.
// North is +z, and seen by somebody walking north +x is on the left.
export default {
  id: 'ch05', index: 4, title: 'Tiefenhall', subtitle: 'Kapitel 5',
  recap: 'Das dritte Wachfeuer steht auf keinem Turm. Es ist die Große Esse von Tiefenhall, tief im Berg. Sie ist kalt, und jede Lampe hängt dunkel an ihrem Haken. Nur einer zählt sie noch.',
  enemyLevel: 6, music: 'mine', ambience: 'cave',
  env: { preset: 'cave', weather: 'none', ambientIntensity: 1.15, fogDensity: 0.024, fogColor: 0x232a33, ambientSky: 0x8b9ab4, ambientGround: 0x545662 },
  terrain: {
    size: [300, 590], cell: 2, seed: 512, biome: 'mine',
    path: [[150, 34], [150, 62], [128, 98], [126, 110], [200, 168], [195, 206], [190, 226], [165, 262], [136, 292], [112, 316],
      [150, 378], [168, 420], [160, 452], [150, 486], [169, 510], [167, 538], [164, 560]],
    corridor: { width: 9.5, wall: 24, roughness: 0.6 },
    ceilingHeight: 15,
    clearings: [{ at: 'weiche', r: 17 }, { at: 'schmelze', r: 21 }, { at: 'kaueSued', r: 14 }, { at: 'kaueNord', r: 14 }, { at: 'kammer', r: 14 },
      { at: 'schacht', r: 19 }, { at: 'halle', r: 28 }, { at: 'grotte', r: 11 }, { at: 'nische', r: 9 }],
    branches: [[[126, 110], [92, 114], [68, 136], [62, 146]], [[150, 378], [186, 388], [206, 404], [208, 418]]],
    relief: 3,
  },
  pois: {
    start: [150, 42], weiche: [126, 110], wagen: [136, 121], gleisende: [186, 158], schmelze: [200, 170], tor: [195, 206],
    kaue: [190, 227], kaueSued: [178, 244], kaueNord: [150, 278], kammer: [112, 317], schacht: [150, 378], sperre: [161, 448],
    halle: [150, 486], esse: [144, 508], exit: [168, 532], grotte: [62, 146], nische: [208, 418],
  },
  props: [
    // ── Stollenmund: the last grey daylight, abandoned tools, a swept threshold nobody sweeps any more
    { type: 'mine_support', at: [150, 38], variant: 1 }, { type: 'mine_support', at: [150, 50], variant: 1 }, { type: 'mine_support', at: [147, 66], rot: -0.5 },
    { type: 'mine_support', at: [136, 85], rot: -0.52 },
    { type: 'rail', from: [150, 30], to: [150, 58] }, { type: 'rail', from: [150, 58], to: [129, 96] }, { type: 'rail', from: [129, 96], to: [127, 106] },
    { type: 'mine_cart', at: [156, 45], rot: 0.5, variant: 1 }, { type: 'crate', at: [143.5, 43], rot: 0.3 }, { type: 'crate', at: [142.6, 45], variant: 2 },
    { type: 'barrel', at: [156.6, 54], variant: 1 }, { type: 'signpost', at: [144.5, 58], rot: 0.4 },
    { type: 'rocks', at: [148, 54], r: 22, density: 0.9 },
    { type: 'stalagmites', at: [140, 78], r: 18, density: 0.35 },

    // ── Weichenkammer: turntable of rails, cold crucibles, the last coal wagon
    { type: 'rail', from: [127, 106], to: [98, 113] }, { type: 'rail', from: [130, 116.3], to: [187, 161] },
    { type: 'watchtower', at: [118, 121], rot: 2.4, scale: 0.9 },
    { type: 'brazier', id: 'ofen1', at: [114, 104], scale: 1.9, variant: 1 }, { type: 'brazier', id: 'ofen2', at: [134, 98], scale: 1.6, variant: 1 },
    { type: 'mine_cart', at: [120, 97], rot: 1.2, variant: 0 }, { type: 'mine_cart', at: [139, 110], rot: 2.5, variant: 1 },
    { type: 'crate', at: [131, 124], rot: 0.4, variant: 1 }, { type: 'barrel', at: [129.3, 124.8], variant: 2 },
    { type: 'rocks', at: 'weiche', r: 22, density: 0.8 },
    { type: 'cart', id: 'wagen', at: [134.2, 119.6], rot: 0.905, variant: 1 },
    { type: 'lever', id: 'bremse', at: [138, 116.5], rot: 0.9 },

    // ── Kristallgrotte (secret): the only colour that burns without fire
    { type: 'mine_support', at: [106, 112], rot: 1.45, variant: 0 },
    { type: 'crystals', at: [60, 150], r: 13, density: 1.5 }, { type: 'mushrooms', at: [66, 142], r: 15, density: 1.1 }, { type: 'stalagmites', at: [70, 134], r: 16, density: 0.6 },
    { type: 'chest', id: 'truheGrotte', at: [57.5, 150], rot: 2.2, loot: { gold: 20, item: 'charm_wolf' } },
    { type: 'lorestone', id: 'steinSchalen', at: [68, 150], rot: -2.2, text: 'Aus dieser Esse kamen die Schalen der sieben Wachfeuer. Wer eine trug, ging barfuß, damit er den Weg nicht vergaß.' },

    // ── Förderbahn: the wagon ride
    { type: 'mine_support', at: [149, 131.2], rot: 0.905, variant: 1 }, { type: 'mine_support', at: [175, 151.6], rot: 0.905, variant: 1 },
    { type: 'barricade', id: 'verbau', at: [163.6, 142.6], rot: 0.905, width: 7 },
    { type: 'boulders', at: [160, 146], r: 13, density: 1.2 }, { type: 'stalagmites', at: [168, 136], r: 16, density: 0.8 }, { type: 'mushrooms', at: [150, 124], r: 12, density: 0.5 },

    // ── Schmelze: three cold crucibles around a slag bed, the rune door in the north wall
    { type: 'brazier', id: 'tiegel1', at: [214, 176], scale: 2.6, variant: 1 }, { type: 'brazier', id: 'tiegel2', at: [184, 176], scale: 2.6, variant: 1 },
    { type: 'brazier', id: 'tiegel3', at: [206, 155], scale: 2.6, variant: 1 },
    { type: 'lantern_post', at: [204.5, 203], rot: 3.1, variant: 1 }, { type: 'lantern_post', at: [186.6, 203], rot: 3.1, variant: 1 }, { type: 'mushrooms', at: [216, 158], r: 10, density: 0.8 },
    { type: 'pillar', at: [217, 163], variant: 1 }, { type: 'pillar', at: [183, 168], variant: 1 }, { type: 'pillar', at: [213, 187], variant: 2 },
    { type: 'anvil', at: [194, 158], rot: 0.6 }, { type: 'mine_cart', at: [188.5, 160.5], rot: 0.9, variant: 0 }, { type: 'mine_cart', at: [184, 189], rot: 0.3, variant: 1 },
    { type: 'rocks', at: 'schmelze', r: 23, density: 0.9 }, { type: 'boulders', at: [214, 166], r: 12, density: 0.8 },
    { type: 'wall', from: [199.4, 206], to: [214, 206], height: 6.5 }, { type: 'wall', from: [190.6, 206], to: [177, 206], height: 6.5 },
    { type: 'door', id: 'runentor', at: 'tor', scale: 2, locked: true },
    { type: 'shrine', id: 'runeLinks', at: [202.5, 197], rot: 3.14 }, { type: 'shrine', id: 'runeMitte', at: [195.6, 194.5], rot: 3.14 }, { type: 'shrine', id: 'runeRechts', at: [188.7, 197], rot: 3.14 },

    // ── Lampenkaue: every hook a miner, every lamp brought back
    { type: 'brazier', id: 'l1', at: [186, 233], scale: 0.85 }, { type: 'brazier', id: 'l2', at: [191, 242], scale: 0.85 },
    { type: 'brazier', id: 'l3', at: [168.5, 247], scale: 0.85 }, { type: 'brazier', id: 'l4', at: [177, 258], scale: 0.85 },
    { type: 'brazier', id: 'l5', at: [154, 265], scale: 0.85 }, { type: 'brazier', id: 'l6', at: [161, 277], scale: 0.85 },
    { type: 'brazier', id: 'l7', at: [139, 280], scale: 0.85 }, { type: 'brazier', id: 'l8', at: [144, 292], scale: 0.85 },
    { type: 'brazier', id: 'l9', at: [123, 295], scale: 0.85 }, { type: 'brazier', id: 'l10', at: [128, 306], scale: 0.85 },
    { type: 'mine_support', at: [185.5, 233], rot: 2.55, variant: 1 }, { type: 'mine_support', at: [172, 252], rot: 2.5, variant: 1 },
    { type: 'mine_support', at: [157.5, 270], rot: 2.35, variant: 1 }, { type: 'mine_support', at: [143, 285], rot: 2.35, variant: 1 }, { type: 'mine_support', at: [126, 302], rot: 2.35, variant: 1 },
    { type: 'crate', id: 'haken41', at: [126, 298], rot: 0.8 }, { type: 'brazier', id: 'l41', at: [126, 0.9, 298], scale: 0.32, lit: false },
    { type: 'cage', at: [187, 250], rot: 0.4, variant: 1 }, { type: 'cage', at: [166, 240], rot: 1.1, variant: 1 }, { type: 'cage', at: [140, 272], rot: 0.2 },
    { type: 'banner', at: [181, 232.5], rot: 2.5, variant: 1 }, { type: 'banner', at: [158.5, 288], rot: -0.7, variant: 1 },
    { type: 'crate', at: [172, 236], rot: 0.5 }, { type: 'crate', at: [156, 286], rot: 0.2, variant: 1 }, { type: 'barrel', at: [170.8, 237.4] },
    { type: 'rocks', at: [165, 262], r: 26, density: 0.4 },


    // ── Borgrims Kammer: one small, tidy, stubborn household
    { type: 'campfire', id: 'feuer', at: [110, 318] },
    { type: 'tent', at: [103, 326], rot: 2.3, variant: 1 }, { type: 'lantern_post', at: [101, 314], rot: 1.4, variant: 1 }, { type: 'mine_support', at: [118, 328], rot: 0.55, variant: 2 },
    { type: 'anvil', at: [116, 323], rot: 0.8, variant: 1 }, { type: 'crate', at: [100.5, 319], rot: 0.1, variant: 1 }, { type: 'crate', at: [101, 320.6], rot: 0.5 },
    { type: 'barrel', at: [105, 307.5], variant: 1 }, { type: 'barrel', at: [106.4, 306.8], variant: 2 }, { type: 'banner', at: [108, 329.5], rot: 3, variant: 1 },
    { type: 'lorestone', id: 'steinVharen', at: [121, 312], rot: -1.3, text: 'Erzwächter Vharen fragte hier, ob man ein Feuer schmieden könne, das niemandem wehtut. Die Schmiede schwiegen lange.' },
    { type: 'mushrooms', at: [126, 338], r: 14, density: 0.8 }, { type: 'stalagmites', at: [130, 346], r: 16, density: 0.6 },

    // ── Wetterschacht: a hoist under a hole in the mountain, snow on the floor
    { type: 'watchtower', at: [143, 385], rot: 0.6, scale: 1.15 }, { type: 'cage', at: [154, 389], rot: 0.3 }, { type: 'mine_cart', at: [139, 373], rot: 2, variant: 1 },
    { type: 'snowdrifts', at: [147, 379], r: 9, density: 0.9 }, { type: 'icespikes', at: [136, 392], r: 9, density: 0.8 }, { type: 'boulders', at: [162, 368], r: 12, density: 0.8 },
    { type: 'ruin_pillar', at: [161, 387], variant: 1 }, { type: 'ruin_pillar', at: [144, 364], variant: 2 }, { type: 'bonepile', at: [158, 366], variant: 0 },
    { type: 'crate', at: [135, 381], rot: 0.7, variant: 2 }, { type: 'rocks', at: 'schacht', r: 20, density: 0.7 },
    { type: 'chest', id: 'truheNische', at: [210, 421], rot: -2.6, loot: { gold: 45, potions: 1 } },
    { type: 'mine_support', at: [174, 384.5], rot: 1.3 }, { type: 'crystals', at: [206, 416], r: 11, density: 0.8 }, { type: 'barrel', at: [203, 421] }, { type: 'stalagmites', at: [198, 398], r: 12, density: 0.6 },

    // ── Borgrims Sperre
    { type: 'barricade', id: 'sperre', at: 'sperre', rot: -0.27, width: 8 },
    { type: 'wall', from: [165.6, 449.2], to: [176, 452], height: 5 }, { type: 'wall', from: [156.4, 446.8], to: [146, 444], height: 5 },
    { type: 'mine_support', at: [166, 424], rot: -0.25, variant: 1 }, { type: 'rail', from: [168, 420], to: [161, 446] }, { type: 'crate', at: [170.5, 440], rot: 0.4 }, { type: 'crate', at: [155.5, 440], rot: 0.2, variant: 1 },

    // ── Schmiedehalle: stolen heat along the walls, the Great Forge cold in the middle of it
    { type: 'beacon', id: 'esse', at: 'esse', rot: 3.14, scale: 1.15 },
    { type: 'pillar', at: [126, 476], scale: 1.5 }, { type: 'pillar', at: [128, 500], scale: 1.5 }, { type: 'pillar', at: [174, 474], scale: 1.5 }, { type: 'pillar', at: [176, 496], scale: 1.5 },
    { type: 'pillar', at: [139, 464], scale: 1.5 }, { type: 'pillar', at: [164, 463], scale: 1.5 },
    { type: 'forge', at: [124.5, 488], rot: 1.6, scale: 1.25 }, { type: 'forge', at: [175.5, 485], rot: -1.55, scale: 1.25 }, { type: 'forge', at: [132, 509], rot: 2.4, scale: 1.25 },
    { type: 'anvil', at: [129, 492], rot: 0.5, scale: 1.2 }, { type: 'anvil', at: [172, 489], rot: -0.4, scale: 1.2, variant: 1 },
    { type: 'brazier', id: 'h1', at: [133, 468], variant: 1 }, { type: 'brazier', id: 'h2', at: [169, 467], variant: 1 }, { type: 'brazier', id: 'h3', at: [153, 511], variant: 1 }, { type: 'brazier', id: 'h4', at: [174, 503], variant: 1 },
    { type: 'banner', at: [122.5, 482], rot: 1.57, variant: 1, scale: 1.3 }, { type: 'banner', at: [177, 479], rot: -1.57, variant: 1, scale: 1.3 },
    { type: 'boulders', at: [122, 492], r: 9, density: 1.2 }, { type: 'boulders', at: [180, 484], r: 9, density: 1.2 }, { type: 'rocks', at: 'halle', r: 32, density: 0.5 },
    { type: 'mine_cart', at: [170, 471], rot: 0.6, variant: 1 },
    { type: 'forge', at: [131, 471], rot: 0.95, scale: 1.25 }, { type: 'forge', at: [170, 505], rot: -2.3, scale: 1.25 },
    { type: 'torch', at: [152.5, 503], scale: 1.3 }, { type: 'torch', at: [136, 503.5], scale: 1.3 }, { type: 'torch', at: [146.5, 463], scale: 1.2 }, { type: 'torch', at: [162, 460.5], scale: 1.2 },
    { type: 'rail', from: [159, 452], to: [147, 499] }, { type: 'cage', at: [130, 480], rot: 0.4, variant: 1 }, { type: 'cage', at: [172, 479], rot: 0.2, variant: 1 },

    // ── Nordstollen
    { type: 'mine_support', at: [168, 522], variant: 2, rot: 0.1 }, { type: 'mine_support', at: [166.5, 539], rot: 0.2, variant: 1 }, { type: 'snowdrifts', at: [164, 556], r: 10, density: 1 },
    { type: 'crate', at: [160, 531], rot: 0.3 }, { type: 'barrel', at: [161.5, 532.2] },
  ],
  npcs: [{ id: 'borgrim', model: 'dwarf_smith', name: 'Borgrim', at: [106, 314.6], yaw: 1.9 }],
  triggers: [
    { id: 'grotte', at: [70, 135], r: 9, run: [
      { do: 'say', mode: 'bark', lines: [
        { who: 'milo', text: 'Das leuchtet. Ganz ohne Feuer. Glühchen, nicht hinschauen, sonst wirst du eifersüchtig.' },
        { who: 'hero', text: { elf: 'Wie Tau, der vergessen hat zu fallen.', dwarf: 'Blauglas! Klopf bloß nicht dran, das singt drei Tage lang.', human: 'Schön. Und völlig nutzlos. Ich hatte beinahe vergessen, dass es so etwas gibt.' } }] },
    ] },
    // Runs beside the flight through the lamp room: the lamps go out pair by pair behind the party.
    { id: 'lampenSterben', at: [183, 238], r: 8, run: [
      { do: 'object', id: 'l1', set: { lit: false } }, { do: 'wait', t: 1.6 }, { do: 'object', id: 'l2', set: { lit: false } }, { do: 'wait', t: 2.2 },
      { do: 'object', id: 'l3', set: { lit: false } }, { do: 'wait', t: 1.4 }, { do: 'object', id: 'l4', set: { lit: false } }, { do: 'wait', t: 2.4 },
      { do: 'object', id: 'l5', set: { lit: false } }, { do: 'wait', t: 1.4 }, { do: 'object', id: 'l6', set: { lit: false } }, { do: 'wait', t: 2.4 },
      { do: 'object', id: 'l7', set: { lit: false } }, { do: 'wait', t: 1.4 }, { do: 'object', id: 'l8', set: { lit: false } }, { do: 'wait', t: 2.4 },
      { do: 'object', id: 'l9', set: { lit: false } }, { do: 'wait', t: 1.4 }, { do: 'object', id: 'l10', set: { lit: false } },
    ] },
    { id: 'nische', at: [203, 402], r: 9, run: [
      { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Eine Truhe. Unbewacht. Ich habe das Wort „unbewacht“ gerade laut gesagt, oder?' }] },
      { do: 'fight', text: 'Besiege die Tiefenwichte', groups: [{ type: 'wicht', count: 4, at: 'nische', spread: 7 }] },
      { do: 'give', xp: 60 },
    ] },
    { id: 'nordstollen', at: [168, 522], r: 7, run: [{ do: 'env', set: { ambientIntensity: 0.95, fogDensity: 0.022, fogColor: 0x3c4654, ambientSky: 0x9aacc8, ambientGround: 0x6a5a50, exposure: 1.5, weather: 'none' }, dur: 5 }] },
  ],
  script: [
    { do: 'cutscene', shots: [
      { from: [145, 2.8, 64], lookAt: [150, 1.6, 40], to: [147.5, 2.2, 56], dur: 5, say: [{ who: 'hero', text: { elf: 'Das Tor steht offen. Kein Licht, keine Stimme, kein Rauch.', dwarf: 'Das Haupttor! Sperrangelweit! In dreihundert Jahren stand das nie offen.', human: 'Kein Posten, kein Riegel. Das Tor von Tiefenhall steht einfach offen.' } }] },
    ] },
    { do: 'title' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Es regnet nicht herein. Das ist das Netteste, was mir zu diesem Loch einfällt.' },
      { who: 'hero', text: { elf: 'Kein Wind, kein Blatt, kein Stern. Bleib nah bei mir. Ich sage das nicht deinetwegen.', dwarf: 'Loch? Das ist die Eingangshalle! … Na gut. Früher standen hier Fackeln. Und Blumen. Aus Blech, aber Blumen.', human: 'Der letzte Brief aus Tiefenhall kam ohne Siegel. Sie bekamen das Wachs nicht mehr warm.' } },
    ] },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: { elf: 'Du magst das Dunkel auch nicht? Willkommen, hier ist noch Platz.', dwarf: 'Dann leuchte ich eben für zwanzig Fackeln. Blumen habe ich keine.', human: 'Kein Wachs, keine Kerzen. Ich werde wohl sehr viel leuchten müssen.' } }] },
    { do: 'hint', text: 'Milos Laterne zeigt dir den Weg und die Feinde. Bleib in ihrem Lichtkreis.', dur: 9 },
    { do: 'env', set: { ambientIntensity: 0.8, fogDensity: 0.028, fogColor: 0x1c1511, ambientSky: 0x7c7478, ambientGround: 0x6e5038 }, dur: 9 },
    { do: 'goto', to: 'weiche', r: 9, text: 'Folge den Schienen in den Berg' },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Da drüben glimmt etwas. Und Glühchen ist hier bei mir.' }] },
    { do: 'fight', text: 'Vertreibe die Rußlinge', groups: [{ type: 'russling', count: 3, at: [118, 104], spread: 7 }, { type: 'russling', count: 2, at: [132, 102], spread: 6 }] },
    { do: 'give', xp: 150, gold: 10 },
    { do: 'goto', to: 'wagen', r: 6, text: 'Sieh dir den Wagen auf dem Gleis an' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Da klebt ein Zettel. „Letzte Fuhre Glanzkohle. Für die Esse. Finger weg! B. K.“' },
      { who: 'hero', text: { elf: 'Wer in dieser Finsternis noch schimpft, ist am Leben. Ein gutes Zeichen.', dwarf: 'Borgrim Kohlbart! Mit neun schenkte er mir einen Hammer. Mit zehn nahm er ihn mir wieder weg.', human: 'Völlige Finsternis, und jemand hält Ordnung. Den Mann möchte ich kennenlernen.' } },
      { who: 'milo', text: 'Für die Esse, steht da. Da wollen wir hin. Ich lasse auch neun Finger weg.' },
    ] },
    { do: 'milo', mode: 'stay', at: 'wagen' },
    { do: 'interact', text: 'Löse die Bremse des Kohlewagens', object: 'bremse', prompt: 'Bremse lösen', set: { on: true } },
    { do: 'object', id: 'wagen', set: { at: [158, 138.2] } },
    { do: 'escort', text: 'Begleite Milo und den Kohlewagen', path: ['wagen', [148, 132.4], [156.6, 139.2]], speed: 1.6 },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'hero', text: { elf: 'Halt. Hinter den Balken kichert jemand.', dwarf: 'Wer nagelt mir denn da Balken aufs Gleis? Rauskommen!', human: 'Stehen bleiben. Ein Einsturz nagelt keine Balken.' } }] },
    { do: 'fight', text: 'Vertreibe die Wegelagerer vom Gleis', groups: [{ type: 'wicht', count: 4, at: [169, 147], spread: 6 }] },
    { do: 'interact', text: 'Räume das Gleis frei', object: 'verbau', prompt: 'Balken wegschieben', set: { broken: true } },
    { do: 'object', id: 'wagen', set: { at: [181, 156.3] } },
    { do: 'escort', text: 'Begleite den Wagen bis zur Schmelze', path: [[159, 141], [171, 150.6], [179.4, 157.6]], speed: 1.6 },
    { do: 'give', xp: 150 },
    { do: 'goto', to: [195, 189], r: 7, text: 'Geh zum Tor hinter der Schmelze' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Über dem Tor steht: „Links der Balg und rechts das Erz, in der Mitte schlägt das Herz.“' },
      { who: 'hero', text: { elf: 'Drei Fassungen, alle leer. Die Runensteine sind nicht weit. Stein läuft selten.', dwarf: 'Der Lehrlingsreim! Wir haben ihn gesungen, bis der Meister mit Schuhen warf.', human: 'Drei leere Fassungen. Jemand nahm die Runen heraus, damit niemand hineinkommt. Oder hinaus.' } },
    ] },
    { do: 'collect', text: 'Hole die drei Runensteine von den Tiegeln', kind: 'runenstein', items: [{ at: [210.5, 172.5] }, { at: [187.6, 172.5] }, { at: [203, 159] }] },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Ich fürchte, die Steine haben schon jemandem gehört!' }] },
    { do: 'fight', text: 'Besiege die geweckten Steinlinge', groups: [{ type: 'steinling', count: 2, at: 'schmelze', spread: 13 }] },
    { do: 'puzzle', text: 'Setze die Runen ein, wie der Reim es sagt', kind: 'sequence', objects: ['runeLinks', 'runeMitte', 'runeRechts'], order: [0, 2, 1],
      hint: [{ who: 'milo', text: 'Links der Balg, rechts das Erz, die Mitte zuletzt. Mit Blick aufs Tor, hoffe ich.' }],
      penalty: [{ type: 'russling', count: 2, at: 'schmelze', spread: 9 }] },
    { do: 'object', id: 'runentor', set: { open: true } },
    { do: 'give', xp: 200, gold: 20 },
    { do: 'checkpoint', id: 'cp1' },

    // Lampenkaue
    { do: 'env', set: { ambientIntensity: 0.5, fogDensity: 0.026, fogColor: 0x140f0c }, dur: 4 },
    { do: 'goto', to: 'kaue', r: 7, text: 'Geh durch das Runentor' },
    { do: 'object', id: 'l1', set: { lit: true } }, { do: 'wait', t: 0.35 }, { do: 'object', id: 'l2', set: { lit: true } }, { do: 'wait', t: 0.35 },
    { do: 'object', id: 'l3', set: { lit: true } }, { do: 'wait', t: 0.3 }, { do: 'object', id: 'l4', set: { lit: true } }, { do: 'wait', t: 0.3 },
    { do: 'object', id: 'l5', set: { lit: true } }, { do: 'object', id: 'l6', set: { lit: true } }, { do: 'wait', t: 0.3 },
    { do: 'object', id: 'l7', set: { lit: true } }, { do: 'object', id: 'l8', set: { lit: true } }, { do: 'object', id: 'l9', set: { lit: true } }, { do: 'object', id: 'l10', set: { lit: true } },
    { do: 'cutscene', shots: [
      { from: [190.5, 2.6, 225], lookAt: [176, 1.8, 246], to: [189, 2.3, 228.5], lookAtTo: [170, 1.8, 252], dur: 5, say: [{ who: 'milo', text: 'Sie gehen an. Eine nach der anderen. Dabei hat Glühchen sie nur angeschaut.' }] },
    ] },
    { do: 'say', lines: [
      { who: 'hero', text: { elf: 'Haken an Haken, Lampe an Lampe. Jeder brachte sein Licht zurück.', dwarf: 'Die Lampenkaue. Nach der Schicht hängt jeder seine Lampe hin. Haken einundvierzig ist leer. Meiner.', human: 'Eine Nummer je Haken. So weiß man, wer noch unten ist. Wir hatten nur Listen, hinterher.' } },
      { who: 'narrator', text: 'Hinter ihnen erlischt die erste Lampe. Niemand hat sie berührt.' },
    ] },
    { do: 'env', set: { ambientIntensity: 0.34, fogDensity: 0.03, fogColor: 0x08070c }, dur: 2.5 },
    { do: 'milo', mode: 'follow', light: 0.5 },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Es kommt hinter uns her! Es bläst sie aus!' }] },
    { do: 'flee', text: 'Lauf, bevor die Lampen erlöschen!', to: [120, 308], r: 8, time: 35, hazard: 'darkness' },

    // Borgrims Kammer
    { do: 'milo', mode: 'follow', light: 1.1 },
    { do: 'env', set: { ambientIntensity: 0.78, fogDensity: 0.026, fogColor: 0x2c1c12 }, dur: 3 },
    { do: 'music', track: 'sorrow' },
    { do: 'goto', to: [113, 313], r: 5, text: 'Geh zum Licht' },
    { do: 'teleport', to: [113.4, 311.8], face: 'borgrim', fade: false },
    { do: 'milo', mode: 'stay', at: [110.6, 312.9] },
    { do: 'cutscene', shots: [
      { from: [109.6, 1.5, 310.6], lookAt: [106.4, 1, 314.6], to: [109.2, 1.4, 311.2], dur: 4, say: [{ who: 'borgrim', text: 'Halt! Hände dahin, wo ich sie sehe. Und die Lampe auch.' }] },
      { from: [109, 1.15, 314.2], lookAt: [111.4, 0.95, 312.5], dur: 4, say: [{ who: 'milo', text: 'Das wird schwierig. Die Hände halten die Lampe.' }] },
    ] },
    { do: 'npcMove', id: 'borgrim', to: [108.6, 313.6], speed: 1.3, async: true },
    { do: 'cutscene', shots: [
      { from: [110.6, 1.25, 311.2], lookAt: [107.6, 1, 314], to: [110.8, 1.2, 311.6], lookAtTo: [108.4, 1.05, 313.7], dur: 6.4, say: [
        { who: 'borgrim', text: { dwarf: 'Hilka? … Haken einundvierzig. Seit Jahren zähle ich jeden Abend eine zu wenig.', any: 'Da ist Feuer drin. Richtiges Feuer. Setzt euch, ehe ich davon aufwache.' } }] },
    ] },
    { do: 'milo', mode: 'follow' },
    { do: 'say', lines: [
      { who: 'hero', text: { elf: 'Wir wollen zur Großen Esse, Meister. Sie soll wieder brennen.', dwarf: 'Ich hätte nicht im Streit gehen dürfen, Meister. Eigentlich hätte ich gar nicht gehen dürfen.', human: 'Wir bringen Glut für die Große Esse. Und einen Wagen Kohle, trotz Eures Zettels.' } },
    ] },
    { do: 'checkpoint', id: 'cp2' },
    { do: 'give', xp: 150, potions: 1 },
    { do: 'interact', text: 'Setze dich zu Borgrim ans Feuer', object: 'feuer', prompt: 'Hinsetzen' },
    { do: 'say', lines: [
      { who: 'borgrim', text: 'Vor der Esse steht der Klumpen, unser Schlackenwächter. Keiner hat ihm gesagt, dass Schicht ist.' },
      { who: 'borgrim', text: 'Jetzt hortet er jede Glut im Berg.' },
      { who: 'hero', text: { elf: 'Ein Hund, der ein leeres Haus bewacht.', dwarf: 'Er trug mir die Kiepe, wenn niemand hinsah. Und jetzt kocht er von innen.', human: 'Ein Posten, den niemand abgelöst hat. Ich kenne solche.' } },
      { who: 'borgrim', text: 'Wer hier einfährt, lässt etwas am Haken. Damit jemand merkt, wenn er fehlt. Was hast du, Kleiner?' },
      { who: 'milo', text: 'Einen Kochlöffel. Der war schon in jeder Rußnudelsuppe. Der Name ist schlimmer als das Rezept.' },
    ] },
    { do: 'npc', id: 'borgrim', model: 'dwarf_smith', name: 'Borgrim', at: [126.8, 298.8], yaw: -2.35 },
    { do: 'thing', id: 'loeffel', kind: 'spoon', at: [126.25, 1.35, 298.45], rot: -0.6 },
    { do: 'cutscene', shots: [
      { from: [125, 1.5, 300.9], lookAt: [126.3, 1.05, 298.4], to: [125.2, 1.45, 300.6], dur: 5.5, say: [{ who: 'narrator', text: 'Nun hängt zwischen zweihundert Grubenlampen ein Kochlöffel. Borgrim rückt ihn gerade.' }] },
    ] },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'borgrim', text: 'Genug gesessen. Durch den Wetterschacht, dann links. Ich komme mit.' }] },
    { do: 'music', track: 'mine' },
    { do: 'npc', id: 'borgrim', model: 'dwarf_smith', name: 'Borgrim', at: [115, 319], ally: 'soldier', order: 'follow' },

    // Wetterschacht
    { do: 'env', set: { ambientIntensity: 0.6, fogDensity: 0.032, fogColor: 0x1a1410 }, dur: 4 },
    { do: 'goto', to: [140, 361], r: 7, text: 'Geh weiter zum Wetterschacht' },
    { do: 'env', set: { ambientIntensity: 1.1, fogDensity: 0.024, fogColor: 0x3a4a5e, ambientSky: 0x9ab4d8, ambientGround: 0x4c5464, weather: 'snow', weatherIntensity: 0.35 }, dur: 3 },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Schnee! Hier drin! Dann gibt es da oben noch einen Himmel.' }] },
    { do: 'fight', text: 'Besiege die Eindringlinge im Schacht', groups: [{ type: 'aschenschuetze', count: 2, at: [154, 388], spread: 7 }, { type: 'russling', count: 3, at: 'schacht', spread: 9 }] },
    { do: 'say', lines: [
      { who: 'hero', text: { elf: 'Hohl. Nur Glut im Kopf und darin ein Befehl. So etwas wächst nicht von selbst.', dwarf: 'Die sind hohl! Klopf mal! … Nein, lieber doch nicht.', human: 'Das Zeichen auf dem Ton: Garde von Aldenthal, dritte Kompanie. Ich diente in der zweiten.' } },
      { who: 'borgrim', text: 'Vhar schickt sie, der Dämmerfürst. Er kam auch selbst, mit toter Laterne. Ich solle mich hinlegen, sagte er.' },
      { who: 'milo', text: 'Und?' },
      { who: 'borgrim', text: 'Ich habe den Hammer geworfen.' },
    ] },
    { do: 'give', xp: 150, gold: 20 },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: { human: 'Vhar. So heißt die Stimme also. … Kael? Das mit der Garde … wir könnten darüber reden.', any: 'Vhar also. Jetzt hat die nette Stimme einen Namen. Mir war sie ohne lieber.' } }] },
    { do: 'env', set: { ambientIntensity: 0.6, fogDensity: 0.03, fogColor: 0x2e130b, ambientSky: 0x8a6c66, ambientGround: 0x7a3c20, weather: 'embers', weatherIntensity: 0.7 }, dur: 8 },
    { do: 'goto', to: [164, 440], r: 6, text: 'Geh zur Sperre vor der Schmiedehalle' },
    { do: 'checkpoint', id: 'cp3' },
    { do: 'interact', text: 'Räume Borgrims Sperre beiseite', object: 'sperre', prompt: 'Sperre einreißen', set: { broken: true } },
    { do: 'npc', id: 'borgrim', model: 'dwarf_smith', name: 'Borgrim', at: [165, 446], ally: false, order: 'hold', yaw: 3.4 },
    { do: 'env', set: { ambientIntensity: 1.15, fogDensity: 0.016, fogColor: 0x4a1f10, ambientSky: 0xb07a60, ambientGround: 0x9a4c28 }, dur: 5 },
    { do: 'cutscene', shots: [
      { from: [158, 3, 456], lookAt: [146, 5, 500], to: [152, 6.5, 466], lookAtTo: [144, 6, 508], dur: 4.5, say: [{ who: 'narrator', text: 'Jede Glut des Berges brennt in dieser Halle. Nur die Große Esse nicht.' }] },
    ] },
    { do: 'goto', to: [152, 470], r: 6, text: 'Betritt die Schmiedehalle' },
    { do: 'boss', id: 'schlackenwaechter', at: [150, 492], text: 'Besiege den Schlackenwächter',
      intro: [
        { who: 'milo', text: 'Der Haufen da hat Nieten. Und er steht auf!' },
        { who: 'borgrim', text: 'Reiz ihn, bis er überhitzt! Dann springen die Nähte. Dann schlag zu!' },
      ] },
    { do: 'npcMove', id: 'borgrim', to: [151, 498], speed: 5, async: true },
    { do: 'say', lines: [
      { who: 'borgrim', text: 'Schicht vorbei, Klumpen. Hast lange genug durchgehalten.' },
      { who: 'milo', text: 'Er hat die ganze Zeit bloß auf sein Feuer aufgepasst. So wie ich.' },
      { who: 'borgrim', text: 'Die Kohle liegt in der Esse. Jetzt du, Löffel. Steck sie an.' },
    ] },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'hero', text: { elf: 'Treue, für die niemand mehr da ist. Das höhlt jeden aus.', dwarf: 'Wir bauen dir einen neuen, Meister. Einen, der Pausen macht.', human: 'Ein einziges Wort hätte genügt. Es ist nur keinem eingefallen.' } }] },
    { do: 'checkpoint', id: 'cp4' },
    { do: 'defend', text: 'Beschütze Milo an der Großen Esse', at: 'esse', duration: 34, task: 'ignite', object: 'esse',
      waves: [{ t: 3, groups: [{ type: 'russling', count: 4, at: [136, 484], spread: 9 }] },
        { t: 17, groups: [{ type: 'wicht', count: 3, at: [164, 480], spread: 9 }, { type: 'aschenschuetze', count: 1, at: [152, 466], spread: 6 }] },
        { t: 27, groups: [{ type: 'russling', count: 2, at: [150, 480], spread: 10 }] }] },
    { do: 'env', set: { ambientIntensity: 1.5, fogDensity: 0.013, fogColor: 0x6a3c1c, ambientSky: 0xc89a70, ambientGround: 0xa0602c, exposure: 1.55, weather: 'embers', weatherIntensity: 1.2 }, dur: 5 },
    { do: 'object', id: 'h1', set: { lit: true } }, { do: 'object', id: 'h2', set: { lit: true } }, { do: 'object', id: 'h3', set: { lit: true } }, { do: 'object', id: 'h4', set: { lit: true } },
    { do: 'object', id: 'l1', set: { lit: true } }, { do: 'object', id: 'l2', set: { lit: true } }, { do: 'object', id: 'l3', set: { lit: true } }, { do: 'object', id: 'l4', set: { lit: true } }, { do: 'object', id: 'l5', set: { lit: true } },
    { do: 'object', id: 'l6', set: { lit: true } }, { do: 'object', id: 'l7', set: { lit: true } }, { do: 'object', id: 'l8', set: { lit: true } }, { do: 'object', id: 'l9', set: { lit: true } }, { do: 'object', id: 'l10', set: { lit: true } },
    { do: 'object', id: 'l41', set: { lit: true } },
    { do: 'cutscene', shots: [
      { from: [158, 2.4, 484], lookAt: [144, 7, 508], to: [162, 6, 472], dur: 4.5, say: [{ who: 'borgrim', text: 'Hört ihr das? Der Berg holt Luft.' }] },
      { from: [146, 3, 285], lookAt: [161, 1.8, 270], to: [150, 2.8, 279], lookAtTo: [174, 1.8, 250], dur: 3.6, say: [{ who: 'narrator', text: 'In der Lampenkaue gehen alle Lichter an.', dur: 3.2 }] },
      { from: [125, 1.6, 300.9], lookAt: [126.2, 1.2, 298.2], to: [125.3, 1.5, 300.3], dur: 3.4, say: [{ who: 'narrator', text: 'Auch das über dem Löffel.' }] },
    ] },
    { do: 'say', lines: [
      { who: 'borgrim', text: 'Schicht im Gange! … Das habe ich seit Jahren zu niemandem gesagt.' },
      { who: 'milo', text: 'Weint er?' },
      { who: 'hero', text: { elf: 'Tau. Ich habe es genau gesehen.', dwarf: 'Ruß im Auge. Wir haben hier unten alle Ruß im Auge. Gib mir mal dein Tuch.', human: 'Rauch, nehme ich an. Wir schauen woanders hin.' } },
    ] },
    { do: 'choice', prompt: 'Heißes Eisen, zehn Minuten Zeit. Was soll Borgrim für dich schmieden?', options: [
      { text: 'Eine Waffe, die nicht nachgibt', set: { borgrimGift: 'waffe' }, run: [{ do: 'sfx', name: 'hit_metal' }, { do: 'wait', t: 0.7 }, { do: 'sfx', name: 'hit_metal' }, { do: 'wait', t: 0.7 }, { do: 'sfx', name: 'hit_metal' }, { do: 'give', item: 'weapon_t3' }] },
      { text: 'Eine Rüstung, die den Sturm aushält', set: { borgrimGift: 'ruestung' }, run: [{ do: 'sfx', name: 'hit_metal' }, { do: 'wait', t: 0.7 }, { do: 'sfx', name: 'hit_metal' }, { do: 'wait', t: 0.7 }, { do: 'sfx', name: 'hit_metal' }, { do: 'give', item: 'armor_t2' }] },
    ] },
    { do: 'give', xp: 300, gold: 40, potions: 1 },
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'borgrim', text: 'Der Löffel bleibt am Haken. Den holst du dir selbst wieder ab, verstanden?' },
      { who: 'milo', text: 'Verstanden. … Das war sehr freundlich, für einen Befehl.' },
    ] },
    { do: 'goto', to: 'exit', r: 7, text: 'Nimm den Nordstollen hinauf zum Sturmgrat' },
    { do: 'end' },
  ],
};
