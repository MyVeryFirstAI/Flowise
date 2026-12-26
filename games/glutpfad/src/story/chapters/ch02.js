// Chapter 2: a night in the Flüsterwald. Milo's lantern is nearly out and grows again with every drop of resin he gets from the
// three old trees; the forest answers with voices of fires that went out. Pure data (docs/ARCHITECTURE.md §12).
// Route: Waldrand → gespaltene Alte → krumme Alte → Schwarzer Teich → Köhlerplatz → Wegstein → Wolfsschlucht → Mondlichtung.
export default {
  id: 'ch02', index: 1, title: 'Der Flüsterwald', subtitle: 'Kapitel 2',
  recap: 'Das Dorffeuer brennt, und Milo trägt die Herdglut nach Norden. Veits Hut und die Dochtschere stecken in seiner Tasche. Vor euch liegt der Flüsterwald, und die Laterne wird mit jeder Stunde kleiner.',
  enemyLevel: 2, music: 'forest',
  env: { preset: 'night', exposure: 1.8, weather: 'fireflies', weatherIntensity: 0.8 },
  terrain: {
    size: [340, 640], cell: 2, seed: 231, biome: 'forest',
    path: [[178, 22], [184, 60], [160, 98], [120, 124], [100, 166], [126, 206], [172, 224], [222, 248], [244, 292], [222, 336], [188, 366],
      [150, 386], [128, 426], [142, 472], [178, 506], [186, 552], [178, 604]],
    rise: [4, 4, 3, 2, 3, 1, 0, 1, 3, 4, 3, 1, -1, 0, 3, 6, 5],
    corridor: { width: 16, wall: 19, roughness: 0.6 },
    clearings: [{ at: 'gespaltene', r: 17 }, { at: 'krumme', r: 18 }, { at: 'teich', r: 18 }, { at: 'koehlerplatz', r: 15 }, { at: 'wegstein', r: 21 },
      { at: 'schluchtende', r: 12 }, { at: 'mondlichtung', r: 29 }, { at: 'senke', r: 13 }],
    branches: [[[126, 206], [98, 218], [70, 212]]],
    water: { level: -2, pools: [{ at: [186, 206], r: 13, depth: 2.6, level: -0.6 }] },
    relief: 4,
  },
  pois: {
    start: [178, 26], gespaltene: [160, 98], krumme: [100, 166], senke: [70, 212], teich: [172, 224], koehlerplatz: [244, 292], wegstein: [222, 336],
    wurzeltor: [203, 353], schlucht: [150, 386], schluchtmitte: [128, 426], schluchtende: [178, 506], mondlichtung: [186, 552], exit: [178, 598],
  },
  props: [
    // The forest itself: trees on both sides of the path between the clearings (scatter keeps the path free)
    { type: 'forest', at: [180, 46], r: 20, density: 0.5, species: 'oak' }, { type: 'forest', at: [176, 76], r: 17, density: 0.6, species: 'pine' },
    { type: 'forest', at: [136, 112], r: 17, density: 0.6, species: 'oak' }, { type: 'forest', at: [108, 140], r: 16, density: 0.55, species: 'pine' },
    { type: 'forest', at: [116, 192], r: 17, density: 0.6, species: 'pine' }, { type: 'forest', at: [146, 214], r: 15, density: 0.5, species: 'oak' },
    { type: 'forest', at: [204, 240], r: 18, density: 0.6, species: 'pine' }, { type: 'forest', at: [234, 268], r: 18, density: 0.55, species: 'oak' },
    { type: 'forest', at: [236, 314], r: 15, density: 0.5, species: 'pine' }, { type: 'forest', at: [172, 376], r: 17, density: 0.55, species: 'pine' },
    { type: 'forest', at: [156, 486], r: 16, density: 0.5, species: 'pine' }, { type: 'forest', at: [182, 524], r: 16, density: 0.45, species: 'oak' }, { type: 'forest', at: [182, 590], r: 18, density: 0.5, species: 'birch' },
    { type: 'grassfield', at: [180, 44], r: 26, density: 0.8 }, { type: 'grassfield', at: [132, 112], r: 22, density: 0.7 }, { type: 'grassfield', at: [236, 280], r: 26, density: 0.7 },
    { type: 'grassfield', at: [142, 420], r: 30, density: 0.6 }, { type: 'grassfield', at: [172, 496], r: 22, density: 0.7 }, { type: 'grassfield', at: [214, 340], r: 24, density: 0.6 },
    { type: 'bushes', at: [204, 238], r: 16, density: 0.5 }, { type: 'bushes', at: [116, 192], r: 14, density: 0.5 }, { type: 'mushrooms', at: [114, 192], r: 14, density: 0.8 }, { type: 'mushrooms', at: [212, 246], r: 14, density: 0.7 },
    { type: 'mushrooms', at: [124, 428], r: 14, density: 0.7 }, { type: 'mushrooms', at: [166, 494], r: 10, density: 0.8 },
    // Waldrand
    { type: 'signpost', at: [173, 40], rot: 2.6, variant: 1 }, { type: 'fence', from: [186, 26], to: [190, 44] }, { type: 'deadwood', at: [190, 66], r: 9, density: 0.8 },
    { type: 'forest', at: [150, 48], r: 26, density: 0.75, species: 'pine' }, { type: 'forest', at: [214, 50], r: 28, density: 0.7, species: 'oak' },
    { type: 'bushes', at: [178, 56], r: 22, density: 0.5 }, { type: 'mushrooms', at: [178, 70], r: 16, density: 0.7 },
    // Die gespaltene Alte: struck by lightning, still standing
    { type: 'tree', at: [149, 106], species: 'dead', scale: 2.3, rot: 0.6 }, { type: 'tree', at: [145.5, 102.5], species: 'oak', scale: 1.55, rot: 2 },
    { type: 'deadwood', at: [150, 94], r: 9, density: 1.4 }, { type: 'stumps', at: [172, 108], r: 9, density: 1 }, { type: 'rocks', at: [148, 100], r: 8, density: 0.7 },
    { type: 'forest', at: [138, 78], r: 24, density: 0.7, species: 'pine' }, { type: 'forest', at: [190, 104], r: 24, density: 0.7, species: 'oak' },
    { type: 'mushrooms', at: [149, 103], r: 10, density: 2 }, { type: 'tree', at: [164, 112], species: 'pine', scale: 1.2 }, { type: 'tree', at: [172, 90], species: 'oak', scale: 1.1 }, { type: 'grassfield', at: [160, 98], r: 20, density: 0.7 },
    // Die krumme Alte: grew around a boulder
    { type: 'tree', at: [89, 172], species: 'oak', scale: 2.1, rot: 1.2 }, { type: 'boulders', at: [84, 164], r: 10, density: 1.6 }, { type: 'deadwood', at: [92, 182], r: 9, density: 1.4 },
    { type: 'rock', at: [90.5, 167.5], scale: 1.5, rot: 0.8 }, { type: 'rock', at: [86, 176.5], scale: 1.1, rot: 2.1 }, { type: 'tree', at: [107, 180], species: 'pine', scale: 1.25 }, { type: 'tree', at: [113, 172], species: 'pine', scale: 1 }, { type: 'tree', at: [88, 153], species: 'oak', scale: 1.2 },
    { type: 'lorestone', id: 'stein_alte', at: [110, 160], rot: -1.9, text: 'Wer Harz nimmt, soll fragen. Wer fragt, soll warten. Wer nicht warten kann, soll frieren.' },
    { type: 'forest', at: [134, 146], r: 22, density: 0.75, species: 'pine' }, { type: 'forest', at: [70, 144], r: 24, density: 0.65, species: 'oak' },
    { type: 'grassfield', at: [100, 166], r: 20, density: 0.7 }, { type: 'mushrooms', at: [89, 171], r: 8, density: 1.8 }, { type: 'bushes', at: [122, 128], r: 18, density: 0.5 },
    // Irrlichtsenke (secret)
    { type: 'chest', id: 'senkentruhe', at: [62, 207], rot: 1.2, loot: { gold: 35, item: 'ring_glimmer' } }, { type: 'cart', id: 'verirrter', at: [66, 220], rot: 0.8, variant: 2 },
    { type: 'bonepile', at: [75, 204] }, { type: 'mushrooms', at: [70, 212], r: 12, density: 1.8 }, { type: 'tree', at: [58, 216], species: 'dead', scale: 1.3 },
    { type: 'forest', at: [92, 238], r: 20, density: 0.7, species: 'willow' }, { type: 'forest', at: [84, 196], r: 13, density: 0.6, species: 'dead' },
    // Schwarzer Teich
    { type: 'tree', at: [168, 210], species: 'willow', scale: 1.9, rot: 0.4 }, { type: 'reeds', at: [193, 212], r: 9, density: 0.7 }, { type: 'boat', at: [197, 201], rot: 0.7, variant: 1 },
    { type: 'rocks', at: [182, 217], r: 7, density: 1 }, { type: 'forest', at: [150, 198], r: 20, density: 0.6, species: 'willow' }, { type: 'forest', at: [210, 214], r: 18, density: 0.65, species: 'pine' },
    { type: 'forest', at: [170, 252], r: 20, density: 0.7, species: 'oak' }, { type: 'mushrooms', at: [176, 232], r: 12, density: 0.8 }, { type: 'grassfield', at: [172, 228], r: 18, density: 0.7 },
    // Köhlerplatz: the charcoal burners left in a hurry
    { type: 'campfire', id: 'lagerfeuer', at: 'koehlerplatz', lit: false }, { type: 'hut', at: [255, 297], rot: -1.9, variant: 0 }, { type: 'haystack', at: [238, 303], rot: 0.3, variant: 1 },
    { type: 'haystack', at: [233, 299], rot: 1.3, variant: 0 }, { type: 'barrel', at: [250, 303], variant: 1 }, { type: 'crate', at: [251, 285], rot: 0.5, variant: 0 },
    { type: 'cart', id: 'kohlenkarren', at: [237, 283], rot: 0.9, variant: 0 }, { type: 'stumps', at: [258, 280], r: 10, density: 1.6 }, { type: 'stumps', at: [228, 294], r: 7, density: 1.4 },
    { type: 'chest', id: 'koehlertruhe', at: [252, 290], rot: -1.7, loot: { gold: 20, potions: 1 } },
    { type: 'forest', at: [268, 266], r: 24, density: 0.65, species: 'pine' }, { type: 'forest', at: [264, 318], r: 22, density: 0.7, species: 'oak' }, { type: 'forest', at: [210, 280], r: 20, density: 0.7, species: 'pine' },
    // Wegstein: three stones, three ages of a tree
    { type: 'obelisk', at: [222, 334], rot: 2.6, variant: 1 }, { type: 'lorestone', id: 'stein_weg', at: [218, 323], rot: 2.7, text: 'Hier gingen die Lampenwächter von Glockenhain nach Süden. Sie trugen ihr Licht verdeckt, damit der Wald schlafen konnte.' },
    { type: 'shrine', id: 'stein_birke', at: [234, 342], rot: -2.1 }, { type: 'tree', at: [237.5, 344.5], species: 'birch', scale: 0.55 },
    { type: 'shrine', id: 'stein_eiche', at: [224, 349.5], rot: 3.1 }, { type: 'tree', at: [226.5, 355], species: 'oak', scale: 1.6 },
    { type: 'shrine', id: 'stein_tot', at: [209, 331], rot: 1.3 }, { type: 'tree', at: [205, 329], species: 'dead', scale: 1.25 },
    { type: 'ruin_arch', at: [231, 318], rot: -0.46, variant: 1 }, { type: 'ruin_pillar', at: [239, 331], variant: 0 }, { type: 'ruin_wall', at: [213, 350], rot: 0.5, variant: 2 },
    { type: 'gate', id: 'wurzeltor', variant: 1, at: 'wurzeltor', rot: -0.85 }, { type: 'wall', from: [205.9, 356.3], to: [214, 365.5], height: 3.6 }, { type: 'wall', from: [200.1, 349.7], to: [192, 340.5], height: 3.6 },
    { type: 'forest', at: [250, 350], r: 18, density: 0.6, species: 'oak' }, { type: 'forest', at: [196, 318], r: 18, density: 0.65, species: 'pine' }, { type: 'mushrooms', at: [222, 336], r: 17, density: 0.6 },
    // Wolfsschlucht
    { type: 'cliff', from: [160, 392], to: [138, 431], seal: false, height: 11 }, { type: 'cliff', from: [139, 380], to: [117, 420], seal: false },
    { type: 'cliff', from: [138, 436], to: [150, 466], seal: false, height: 7 }, { type: 'cliff', from: [117, 430], to: [131, 476], seal: false, height: 12 },
    { type: 'bonepile', at: [135, 420], variant: 1 }, { type: 'bonepile', at: [128, 448] }, { type: 'bonepile', at: [150, 482], variant: 1 }, { type: 'deadwood', at: [140, 446], r: 14, density: 0.8 },
    { type: 'forest', at: [176, 396], r: 20, density: 0.65, species: 'pine' }, { type: 'forest', at: [104, 440], r: 22, density: 0.6, species: 'pine' }, { type: 'forest', at: [168, 460], r: 22, density: 0.65, species: 'pine' },
    // Schluchtende: a poacher's cache
    { type: 'tent', at: [187, 502], rot: -1.4, variant: 0 }, { type: 'chest', id: 'wilderertruhe', at: [183, 510.5], rot: -2.6, loot: { gold: 15, item: 'weapon_t2' } }, { type: 'cage', at: [171, 513], rot: 0.6, variant: 1 },
    { type: 'forest', at: [204, 496], r: 18, density: 0.65, species: 'oak' }, { type: 'forest', at: [152, 512], r: 18, density: 0.65, species: 'pine' },
    // Mondlichtung
    { type: 'rock', at: [204, 571], scale: 2.7, rot: 0.4 }, { type: 'rock', at: [208, 563], scale: 1.7, rot: 2 }, { type: 'rock', at: [198, 576], scale: 1.4, rot: 1.1 }, { type: 'bonepile', at: [201, 569], variant: 1 }, { type: 'bonepile', at: [168, 568] },
    { type: 'tree', at: [161, 556], species: 'dead', scale: 1.7 }, { type: 'tree', at: [165, 534], species: 'pine', scale: 1.4 }, { type: 'tree', at: [209, 538], species: 'pine', scale: 1.3 }, { type: 'tree', at: [160, 545], species: 'pine', scale: 1.1 },
    { type: 'flowers', at: [186, 552], r: 26, density: 0.6 }, { type: 'grassfield', at: [186, 552], r: 28, density: 0.7 },
    { type: 'forest', at: [228, 544], r: 22, density: 0.6, species: 'pine' }, { type: 'forest', at: [142, 552], r: 22, density: 0.6, species: 'pine' }, { type: 'forest', at: [208, 594], r: 20, density: 0.55, species: 'birch' },
    { type: 'forest', at: [150, 594], r: 20, density: 0.55, species: 'willow' }, { type: 'signpost', at: [173, 590], rot: 0.3 },
  ],
  npcs: [
    { id: 'wald', model: 'ghost', name: 'Flüstern', at: [40, 60], yaw: 0 },
    // Vhar, not yet named: nobody in the story knows him before chapter 5
    { id: 'stimme', model: 'ghost', name: 'Stimme im Wasser', at: [40, 66], yaw: 0 },
  ],
  triggers: [
    { id: 'lockung', at: [110, 213], r: 8, once: true, run: [
      { do: 'say', mode: 'bark', lines: [
        { who: 'milo', text: 'Da hinten trägt jemand eine Laterne! Hallo?' },
        { who: 'hero', text: { elf: 'Niemand trägt sein Licht so hoch. Und niemand geht so weich.', dwarf: 'Der winkt mir zu freundlich. Axt raus.', human: 'Ein Licht ohne Schritte. Bleib hinter mir.' } },
      ] },
    ] },
    { id: 'irrlichter', at: 'senke', r: 10, once: true, run: [
      { do: 'fight', text: 'Lösche die Irrlichter', groups: [{ type: 'irrlicht', count: 3, at: 'senke', spread: 10 }], waves: [[{ type: 'wicht', count: 3, at: 'senke', spread: 9 }]] },
      { do: 'say', mode: 'bark', lines: [{ who: 'milo', text: 'Die arme Seele mit dem Karren ist ihnen auch gefolgt.' }] },
    ] },
    { id: 'rudel', at: [174, 372], r: 9, once: true, run: [
      { do: 'sfx', name: 'howl' },
      { do: 'cutscene', shots: [
        { from: [196, 1.8, 357.5], lookAt: [204, 1.5, 351], to: [193.5, 1.7, 360], dur: 2.8 },
        { from: [173, 1.7, 377], lookAt: 'hero', dur: 2.8, say: [{ who: 'hero', text: { elf: 'Zu viele. Sie treiben uns. Lauf, Milo!', dwarf: 'Das ist kein Rudel, das ist ein Umzug! Lauf!', human: 'Hier können wir nicht stehen bleiben. Lauf!' } }] },
        { from: [156, 6.8, 383.5], lookAt: [138, 1.8, 408], to: [150, 6.4, 387.5], lookAtTo: [128, 1, 430], dur: 2.6 },
      ] },
    ] },
    { id: 'wegweiser', at: [180, 588], r: 9, once: true, run: [
      { do: 'say', mode: 'bark', lines: [{ who: 'milo', text: 'Moorwacht, steht da. Und darunter hat jemand geritzt: Lieber nicht.' }] },
    ] },
  ],
  script: [
    // ── 1. The lantern runs low ──
    { do: 'milo', light: 0.4 },
    { do: 'title', async: true },
    { do: 'cutscene', shots: [
      { from: [186, 13, 20], lookAt: [178, 3, 62], to: [182, 9, 32], lookAtTo: [168, 4, 88], dur: 5.5, say: [{ who: 'narrator', text: 'Hinter den Feldern beginnt der Flüsterwald. Nachts geht hier niemand hinein.' }] },
      { from: [176.5, 1.3, 30], lookAt: 'milo', dur: 3, say: [{ who: 'milo', text: 'Fast niemand.' }] },
    ] },
    { do: 'say', lines: [
      { who: 'milo', text: 'Sie wird kleiner. Heute Mittag ging ihr Licht noch bis zu deinen Stiefeln.' },
      { who: 'hero', text: { elf: 'Dann ist sie hungrig. Was gibst du ihr?', dwarf: 'Dann füttere sie. Jede Esse will gefüttert werden.', human: 'Was braucht sie? Öl? Holz? Einen guten Rat?' } },
      { who: 'milo', text: 'Harz. Aber nur von den Alten. Drei davon stehen am Weg, sagt Veit. Sagte Veit.' },
      { who: 'milo', text: 'Und man muss sie fragen. Bäume mögen es nicht, wenn man einfach zugreift.' },
    ] },
    { do: 'goto', to: 'gespaltene', r: 9, text: 'Finde den ersten der drei alten Bäume' },
    { do: 'collect', text: 'Sammle das Harz am gespaltenen Baum', kind: 'harz', items: [{ at: [152.5, 101] }, { at: [156, 109] }] },
    { do: 'milo', light: 0.6 },
    { do: 'say', lines: [
      { who: 'wald', text: '… noch ein Scheit, es ist so kalt heute … wer hat denn das Brot vergessen …' },
      { who: 'milo', text: 'Hast du das gehört? Da deckt jemand den Tisch. Im Baum.' },
      { who: 'hero', text: { elf: 'Was erlischt, spricht hier noch eine Weile. Die Bäume heben es auf.', dwarf: 'Im Berg hallt es auch. Aber der Berg hat noch nie nach Brot gefragt.', human: 'Ich habe davon gelesen. Was erlischt, spricht hier weiter. Ich hielt es für Dichtung.' } },
      { who: 'milo', text: 'Dann war das mal ein Herd. Mit Leuten davor.' },
    ] },
    { do: 'sfx', name: 'howl', vol: 0.8 },
    { do: 'wait', t: 1.2 },
    { do: 'hint', action: 'dodge', dur: 9, text: { touch: 'Wölfe springen geradeaus. Weiche zur Seite aus, dann schlag zu.', keys: 'Wölfe springen geradeaus. Weiche mit Leertaste zur Seite aus.' } },
    { do: 'fight', text: 'Wehre die Fahlwölfe ab', groups: [{ type: 'fahlwolf', count: 2, at: [170, 104], spread: 8 }], waves: [[{ type: 'fahlwolf', count: 1, at: [150, 90], spread: 8 }]] },
    { do: 'give', xp: 25, gold: 10 },

    // ── 2. The crooked tree: hold the wolves off while Milo asks ──
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'hero', text: { elf: 'Die Wärme lockt sie, das helle Licht tut ihnen weh. Also machen wir mehr davon.', dwarf: 'Vor dir haben die Angst, Milo. Vor dir! Merk dir das Gefühl.', human: 'Sie meiden die Laterne. Je heller sie brennt, desto besser für uns.' } },
    ] },
    { do: 'goto', to: 'krumme', r: 9, text: 'Finde den zweiten alten Baum' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Die hier ist einfach um den Felsen herumgewachsen. Stur. Gefällt mir.' },
      { who: 'milo', text: 'Ihr Harz sitzt tief. Ich muss sie richtig bitten. Das dauert. Und Singen macht Lärm.' },
      { who: 'hero', text: { elf: 'Sing. Um den Lärm kümmere ich mich.', dwarf: 'Sing du. Ich mache den Takt.', human: 'Sing leise. Ich höre auf den Rest.' } },
    ] },
    { do: 'defend', label: 'Milo singt für den Baum', text: 'Beschütze Milo, während er um das Harz bittet', label: 'Milo bittet um das Harz', at: [94, 169], duration: 31, task: 'pray', waves: [
      { t: 3, groups: [{ type: 'fahlwolf', count: 2, at: [108, 180], spread: 7 }] },
      { t: 12, groups: [{ type: 'wicht', count: 3, at: [112, 156], spread: 7 }] },
      { t: 21, groups: [{ type: 'fahlwolf', count: 1, at: [108, 180], spread: 7 }, { type: 'wicht_speer', count: 2, at: [114, 166], spread: 5 }] },
    ] },
    { do: 'milo', light: 0.8 },
    { do: 'say', lines: [
      { who: 'wald', text: '… schlaf, kleiner Span, die Asche deckt dich zu … morgen bläst dich einer wach …' },
      { who: 'milo', text: 'Das kenne ich. Das hat meine Mutter gesungen. Nur falscher.' },
    ] },
    { do: 'checkpoint', id: 'cp_krumme' },

    // ── 3. The black pond: Veit's voice, and another one ──
    { do: 'goto', to: [158, 219], r: 7, text: 'Suche den dritten alten Baum am Teich' },
    { do: 'weather', kind: 'mist', intensity: 0.7 },
    { do: 'hint', action: 'ability2', dur: 12, text: {
      touch: { elf: 'Zu nah? Tippe auf Dornenranken: Sie halten Gegner fest.', dwarf: 'Tippe auf Runenwall: Er hält sie von Milo fern.', human: 'Stehen sie dicht? Tippe auf Kettenblitz.' },
      keys: { elf: 'Zu nah? Taste E: Dornenranken halten Gegner fest.', dwarf: 'Taste E: Der Runenwall hält sie von Milo fern.', human: 'Stehen sie dicht? Taste E: Kettenblitz.' } } },
    { do: 'fight', text: 'Vertreibe, was am Teich lauert', groups: [{ type: 'irrlicht', count: 3, at: [174, 228], spread: 9 }, { type: 'wicht', count: 2, at: [178, 234], spread: 7 }],
      waves: [[{ type: 'fahlwolf', count: 1, at: [184, 236], spread: 6, elite: true }]] },
    { do: 'collect', text: 'Sammle das Harz unter der Weide', kind: 'harz', items: [{ at: [172, 215.5] }, { at: [163, 214] }, { at: [167, 218] }] },
    { do: 'music', track: 'sorrow' },
    { do: 'milo', light: 1 },
    { do: 'wait', t: 1 },
    { do: 'say', lines: [
      { who: 'wald', text: '… Milo? … hast du den Docht gekürzt? …' },
      { who: 'milo', text: 'Das ist Veit.' },
      { who: 'milo', text: 'Er fragt immer nach dem Docht.' },
      { who: 'hero', text: { elf: 'Antworte ihm. Der Wald hört dir zu.', dwarf: 'Na los, Kleiner. Sag es ihm.', human: 'Dann solltest du ihm antworten.' } },
      { who: 'milo', text: 'Gekürzt, Veit. Heute Morgen schon.' },
    ] },
    { do: 'milo', mode: 'stay', at: [175, 217.5] },
    { do: 'wait', t: 1.4 },
    { do: 'music', track: 'none' },
    { do: 'env', set: { ambientIntensity: 0.95, fogColor: 0x24323e, saturation: 0.45, stars: 0.2 }, dur: 2.5 },
    { do: 'milo', light: 0.45 },
    { do: 'cutscene', shots: [
      { from: [174, 2.6, 219.5], lookAt: [187, 0, 205], to: [176, 1.6, 216.5], lookAtTo: [188, -0.6, 204], dur: 9, say: [
        { who: 'stimme', text: 'Kleiner Hüter. Deine Arme sind müde.' },
        { who: 'stimme', text: 'Stell sie ab. Nur für eine Nacht. Es tut nicht weh, wenn es aufhört.' }] },
      { from: [178, 1.1, 215], lookAt: 'milo', dur: 2.6, say: [{ who: 'milo', text: 'Wer ist da?' }] },
      { from: [180, 1.4, 213], lookAt: [189, -0.8, 203], to: [181, 1, 212], dur: 4.4, say: [{ who: 'stimme', text: 'Jemand, der auch einmal getragen hat.' }] },
    ] },
    { do: 'env', set: { preset: 'night', exposure: 1.8 }, dur: 4 },
    { do: 'milo', mode: 'follow', light: 1 },
    { do: 'music', track: 'forest' },
    { do: 'say', lines: [
      { who: 'hero', text: { elf: 'Im Wasser war deine Laterne aus, Milo. Hier oben brennt sie. Merk dir, was stimmt.', dwarf: 'Wasser, das redet, trinkt man nicht. Alte Regel. Weiter.', human: 'So freundlich spricht nur, wer etwas will. Ich habe solchen Leuten gedient.' } },
      { who: 'milo', text: 'Meine Arme sind gar nicht müde.' },
      { who: 'milo', text: 'Ein bisschen.' },
    ] },

    // ── 4. Köhlerplatz: a fire, a recipe, a story ──
    { do: 'goto', to: [240, 285], r: 7, text: 'Suche einen Platz zum Ausruhen' },
    { do: 'interact', text: 'Entzünde das Lagerfeuer mit Milos Harz', object: 'lagerfeuer', prompt: 'Harz auflegen', set: { lit: true } },
    { do: 'music', track: 'camp' },
    { do: 'env', set: { ambientIntensity: 1.6, fogColor: 0x2c3038, fogDensity: 0.014 }, dur: 3 },
    { do: 'weather', kind: 'fireflies', intensity: 1 },
    { do: 'say', lines: [
      { who: 'milo', text: 'Für eine Pilzpfanne braucht man Butter, Zwiebeln und Pilze. Pilze hätten wir.' },
      { who: 'hero', text: { elf: 'Die leuchten. Iss sie, und du leuchtest auch.', dwarf: 'Was leuchtet, Kleiner, kommt mir nicht in den Magen.', human: 'Sie leuchten. Ich rate ab. Dringend.' } },
      { who: 'milo', text: 'Dann eben Butter und Zwiebeln. Die wir nicht haben.' },
      { who: 'milo', text: 'Sag mal. Du hättest nicht mitkommen müssen.' },
    ] },
    { do: 'choice', prompt: 'Milo wartet. Was erzählst du ihm?', options: [
      { text: 'Warum du mitgekommen bist', set: { lagerErzaehlung: 'grund' }, run: [
        { do: 'say', lines: [
          { who: 'hero', text: { elf: 'Ich hielt Wache am Rand von Glockenhain. Hundert Jahre lang geschah nichts. Dann ging ich für einen Sommer fort.', dwarf: 'In Tiefenhall ging die Große Esse aus. Mein Clan saß davor und wartete. Ich wurde laut. Dann bin ich gegangen.', human: 'Ich war Offizier in Aldenthal. In der Nacht, als die Stadt brannte, hatte ich Dienst. Am falschen Tor.' } },
          { who: 'milo', text: { elf: 'Und als du wiederkamst?', dwarf: 'Das klingt doch mutig.', human: 'Dafür konntest du nichts.' } },
          { who: 'hero', text: { elf: 'Da fielen die Blätter und hörten nicht mehr auf. Seitdem verlasse ich keinen Posten mehr, der mir etwas bedeutet.', dwarf: 'Gehen ist leicht. Zurückgehen, davor habe ich Bammel. Sag das keinem.', human: 'Das sagen alle, die nicht dabei waren. Trotzdem danke.' } },
        ] },
      ] },
      { text: 'Von einem besseren Abend', set: { lagerErzaehlung: 'abend' }, run: [
        { do: 'say', lines: [
          { who: 'hero', text: { elf: 'Einmal im Jahr fielen in Glockenhain alle Blätter zugleich. Man legte sich darunter und schwieg. Drei Stunden.', dwarf: 'Am Hammerfest kocht bei uns jeder am Amboss. Meine Tante hat einmal einen Pfannkuchen geschmiedet.', human: 'Auf der Mauer von Aldenthal verkaufte einer heiße Kastanien. Nach der Wache standen wir dort und logen uns an.' } },
          { who: 'milo', text: { elf: 'Drei Stunden? Ich schaffe keine drei Minuten.', dwarf: 'Konnte man den essen?', human: 'Worüber denn?' } },
          { who: 'hero', text: { elf: 'Das ist mir aufgefallen.', dwarf: 'Nein. Aber er hängt heute noch an der Wand.', human: 'Über alles. Das war das Schöne daran.' } },
        ] },
      ] },
    ] },
    { do: 'say', lines: [{ who: 'milo', text: 'Veit hätte dich gemocht. Er hätte es nur nicht gesagt.' }] },
    { do: 'give', xp: 40, potions: 2 },
    { do: 'checkpoint', id: 'cp_koehlerplatz' },

    // ── 5. The Wegstein ──
    { do: 'music', track: 'forest' },
    { do: 'env', set: { preset: 'night', exposure: 1.8 }, dur: 6 },
    { do: 'weather', kind: 'mist', intensity: 0.6 },
    { do: 'goto', to: [230, 322], r: 7, text: 'Folge dem alten Elfenweg' },
    { do: 'hint', action: 'ability3', dur: 12, text: {
      touch: { elf: 'Tippe auf Heilender Tau: Er heilt dich und Milo.', dwarf: 'Der Schamane steht weit weg? Tippe auf Axtwurf.', human: 'Kommen sie dir zu nah? Tippe auf Feuerring.' },
      keys: { elf: 'Taste R: Heilender Tau heilt dich und Milo.', dwarf: 'Der Schamane steht weit weg? Taste R: Axtwurf.', human: 'Kommen sie dir zu nah? Taste R: Feuerring.' } } },
    { do: 'fight', text: 'Unterbrich den Schamanen', groups: [{ type: 'wicht_schamane', count: 1, at: [216, 342], spread: 5 }, { type: 'wicht', count: 3, at: [222, 340], spread: 8 }] },
    // three stones, one hearth: lit, shared, let go
    { do: 'say', lines: [
      { who: 'milo', text: 'Drei Steine, drei Bäume. Ein junger, ein großer, ein toter. Und das Tor ist zu.' },
      { who: 'hero', text: { elf: 'Ein Wegstein lässt durch, wer ihm zuhört. Vom Anfang bis zum Ende.', dwarf: 'Bei uns hat ein Tor einen Riegel. Das hier will erst reden.', human: 'Statt eines Schlosses eine Geschichte. Fang mit dem jungen an.' } },
    ] },
    { do: 'interact', text: 'Berühre den Stein an der jungen Birke', object: 'stein_birke', prompt: 'Stein berühren', set: { active: true } },
    { do: 'say', mode: 'bark', lines: [{ who: 'wald', text: '… so klein, und es brennt schon … hol die anderen, das müssen sie sehen …' }] },
    { do: 'interact', text: 'Berühre den Stein an der Eiche', object: 'stein_eiche', prompt: 'Stein berühren', set: { active: true } },
    { do: 'say', mode: 'bark', lines: [{ who: 'wald', text: '… rückt zusammen, es reicht für alle … morgen auch noch …' }] },
    { do: 'interact', text: 'Berühre den Stein am toten Baum', object: 'stein_tot', prompt: 'Stein berühren', set: { active: true } },
    { do: 'say', lines: [
      { who: 'wald', text: '… lass nur. Es war ein gutes Feuer … lass es gehen …' },
      { who: 'milo', text: 'Das war dreimal derselbe Herd. Vom ersten Abend bis zum letzten.' },
      { who: 'hero', text: { elf: 'Der Wald bewahrt nicht das Feuer. Nur, dass es gut war.', dwarf: 'Sag noch mal einer, Steine hätten nichts zu erzählen.', human: 'Und das Loslassen kommt zum Schluss. Weil es am schwersten ist.' } },
    ] },
    { do: 'object', id: 'wurzeltor', set: { open: true } },
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'milo', text: 'Es geht auf! Einfach vom Zuhören. Das kann unser Südtor nicht.' },
    ] },
    { do: 'goto', to: [180, 370], r: 7, text: 'Geh durch das Wurzeltor' },

    // ── 6. The hunt through the ravine ──
    // The look back at the pack is the trigger 'rudel': it needs the wolves of the first wave.
    { do: 'music', track: 'boss' },
    { do: 'flee', text: 'Lauf durch die Schlucht!', to: 'schluchtende', r: 9, time: 74, waves: [
      { t: 0, groups: [{ type: 'fahlwolf', count: 3, at: [207, 347], spread: 4 }] },
      { t: 9, groups: [{ type: 'fahlwolf', count: 1, at: [128, 428], spread: 5 }] },
      { t: 18, groups: [{ type: 'wicht', count: 2, at: [142, 474], spread: 5 }] },
    ] },
    { do: 'music', track: 'forest' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Sie sind stehen geblieben. Warum bleiben Wölfe stehen?' },
      { who: 'hero', text: { elf: 'Weil hier das Revier eines Größeren beginnt.', dwarf: 'Weil vorn einer sitzt, vor dem sogar die sich fürchten.', human: 'Weil sie uns dort haben, wo sie uns haben wollten.' } },
      { who: 'milo', text: 'Ich hätte gern einmal eine beruhigende Antwort.' },
    ] },
    { do: 'interact', text: 'Öffne die Truhe der Wilderer', object: 'wilderertruhe', prompt: 'Truhe öffnen' },
    { do: 'give', xp: 30, potions: 1 },
    { do: 'checkpoint', id: 'cp_mondlichtung' },

    // ── 7. Grauzahn ──
    { do: 'env', set: { preset: 'moonlit', fogDensity: 0.009 }, dur: 7 },
    { do: 'weather', kind: 'none' },
    { do: 'goto', to: [184, 534], r: 7, text: 'Tritt auf die Mondlichtung' },
    { do: 'boss', id: 'grauzahn', at: [192, 562], text: 'Besiege Grauzahn', intro: [
      { who: 'milo', text: 'Mond, Blumen, Knochen. Eins davon passt nicht.' },
      { who: 'hero', text: { elf: 'Grauzahn. Er hat diesen Wald einmal bewacht. Vergib mir, Alter.', dwarf: 'Na, Großväterchen? Komm. Ich kratze dich hinter den Ohren.', human: 'Bleib im Licht, Milo. Er sieht nur, was sich fürchtet.' } },
    ] },
    { do: 'music', track: 'sorrow' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Seine Augen. Für einen Moment waren sie ganz normal. Braun.' },
      { who: 'milo', text: 'Ich lege ihm ein bisschen Harz hin. Damit er es nicht so kalt hat.' },
      { who: 'hero', text: { elf: 'Das hat noch niemand für einen Wolf getan.', dwarf: 'Du bist mir einer. Gib her, ich lege auch was dazu.', human: 'Wir haben kaum genug für uns. Leg es hin.' } },
    ] },

    // ── 8. Morning ──
    { do: 'env', set: { preset: 'dawn', fogDensity: 0.014 }, dur: 9 },
    { do: 'weather', kind: 'mist', intensity: 0.8 },
    { do: 'sfx', name: 'howl', vol: 0.35 },
    { do: 'say', mode: 'bark', lines: [
      { who: 'milo', text: 'Hörst du? Das war ein echter.' },
      { who: 'hero', text: { elf: 'Ja. Ein junger. Er übt noch.', dwarf: 'Den Unterschied hörst du? Alle Achtung.', human: 'Der erste seit Monaten, nehme ich an.' } },
    ] },
    { do: 'music', track: 'forest' },
    { do: 'give', xp: 40, gold: 40 },
    { do: 'goto', to: 'exit', r: 8, text: 'Verlasse den Wald nach Norden' },
    { do: 'end' },
  ],
};
