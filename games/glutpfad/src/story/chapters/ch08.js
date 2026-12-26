// Chapter 8 – Glockenhain. The first half is a rest: eleven elves, moon blossoms, fireflies, a nursery rhyme. Then the bell
// willows fall silent and the dusk comes for the moon well: the brook, the sun tree, the well – three stages of a siege.
// North is +z, east is -x. Flags: vargaSpared (ch04), ghostRested (ch07), own flag bogenQuelle (where the two archers stand).
export default {
  id: 'ch08', index: 7, title: 'Glockenhain', subtitle: 'Kapitel 8',
  recap: 'Fünf Wachfeuer brennen, und Milo weiß jetzt, wer Vhar einmal war. Im letzten Elfenhain wartet das sechste: der Mondquell. Und vielleicht, zum ersten Mal seit Langem, eine Pause.',
  enemyLevel: 10, music: 'grove',
  env: { preset: 'twilight', weather: 'leaves', weatherIntensity: 0.8, fogDensity: 0.0085 },
  terrain: {
    size: [360, 450], cell: 2, seed: 158, biome: 'grove',
    path: [[182, 20], [184, 58], [180, 82], [180, 118], [174, 138], [150, 166], [158, 206], [161, 232], [178, 254], [214, 270], [198, 304], [176, 360], [176, 396]],
    rise: [9, 7, 1, 1, 2, 4, 6, 6, 6.5, 8, 9.5, 8, 8],
    corridor: { width: 21, wall: 17, roughness: 0.6, branchWidth: 9 },
    clearings: [{ at: 'wiese', r: 17 }, { at: 'rast', r: 15 }, { at: 'sonnenbaum', r: 24 }, { at: 'weidengrund', r: 16 }, { at: 'mondquell', r: 30 },
      { at: 'webhaus', r: 12 }, { at: 'posten', r: 12 }],
    branches: [[[150, 166], [114, 176], [80, 170]], [[214, 270], [254, 264], [286, 280]]],
    relief: 5,
    water: { level: 0, pools: [{ at: [122, 104], r: 15 }, { at: [150, 100], r: 15 }, { at: [180, 100], r: 11, depth: 1.8 }, { at: [210, 97], r: 15 }, { at: [238, 92], r: 15 },
      { at: [232, 284], r: 8, depth: 1.2, level: 6.8 }] },
  },
  pois: {
    start: [183.5, 38], bach: [180, 86], wiese: [176, 134], hebel: [185.5, 114], rast: [150, 166], sonnenbaum: [180, 230], sonnenring: [163, 224], weidengrund: [214, 270],
    mondquell: [176, 364], quelle: [176, 384.5], webhaus: [80, 170], posten: [286, 280],
  },
  props: [
    // ── arrival: the last elven waymarks above the brook
    { type: 'elven_tree', at: [160, 34], scale: 0.8 }, { type: 'elven_tree', at: [208, 46], scale: 0.9 },
    { type: 'lantern_post', at: [176.5, 40], variant: 1 }, { type: 'lantern_post', at: [190, 62], variant: 1 },
    { type: 'statue', at: [173, 58], rot: 1.2, variant: 1 },

    // ── the brook with its drawbridge, and the meadow the elves mean to hold
    { type: 'bridge', id: 'bruecke', at: [180, 100], length: 15, width: 4 },
    { type: 'lever', id: 'hebel', at: 'hebel', rot: 2.8 },
    { type: 'lantern_post', at: [175.5, 110.5], variant: 1 }, { type: 'lantern_post', at: [184.5, 89.5], variant: 1 },
    { type: 'fence', from: [161, 121], to: [171, 118] }, { type: 'fence', from: [189, 118], to: [197, 123] },
    { type: 'elven_platform', at: [195, 143], rot: -2.2 }, { type: 'banner', at: [168, 121], rot: 3, variant: 2 }, { type: 'banner', at: [192, 121.5], rot: 3.3, variant: 2 },
    { type: 'crate', at: [189, 139], rot: 0.5, variant: 2 }, { type: 'crate', at: [190.4, 137.6], rot: 1.1, variant: 1 },
    { type: 'reeds', at: [150, 104], r: 13, density: 0.6 }, { type: 'reeds', at: [212, 101], r: 13, density: 0.6 },
    { type: 'lorestone', id: 'stein1', at: [163, 137], rot: 1.3,
      text: 'Hier lernte Vharen von den Elfen, wie man ein Feuer schlafen legt. Er lernte es zu gut.' },

    // ── camp: tents for eleven, cups for ninety
    { type: 'campfire', id: 'lagerfeuer', at: [146.5, 169] },
    { type: 'tent', at: [139, 174], rot: 2, variant: 1 }, { type: 'tent', at: [146, 178], rot: 2.9, variant: 1 }, { type: 'tent', at: [139, 160], rot: 1, variant: 2 },
    { type: 'barrel', at: [142, 167], variant: 1 }, { type: 'crate', at: [152, 177], rot: 0.3, variant: 1 }, { type: 'elven_tree', at: [166, 181], scale: 0.85 },
    { type: 'lantern_post', at: [157, 172], variant: 1 }, { type: 'lantern_post', at: [142.5, 153.5], variant: 1 },

    // ── east branch: the abandoned weaving house
    { type: 'house', at: [72, 178], rot: 2.1, variant: 2 },
    { type: 'banner', at: [88, 162], rot: -0.4, variant: 2 }, { type: 'banner', at: [82.5, 159.6], rot: -0.1, variant: 1 }, { type: 'banner', at: [77, 160], rot: 0.2, variant: 2 },
    { type: 'banner', at: [71.6, 163], rot: 0.5, variant: 1 }, { type: 'chest', id: 'truhe1', at: [79.5, 178], rot: 2.9, loot: { gold: 70, item: 'vial_oil' } },
    { type: 'lorestone', id: 'stein2', at: [87, 174.5], rot: -2.2,
      text: 'Maelin, Weberin. Achtundsiebzig Festtücher, eines für jeden, der ging. Beim neunundsiebzigsten nahm sie schwarzes Garn.' },
    { type: 'fence', from: [92, 162], to: [100, 165] }, { type: 'mushrooms', at: 'webhaus', r: 12, density: 0.7 },

    // ── the sun tree: the oldest tree of the grove, four bowls stand around it like the hours of a day
    { type: 'elven_tree', at: 'sonnenbaum', scale: 1.35 },
    { type: 'brazier', id: 'schaleOst', at: [167.5, 230], variant: 1, scale: 1.2, lit: true }, { type: 'brazier', id: 'schaleSued', at: [180, 217], variant: 1, scale: 1.2, lit: true },
    { type: 'brazier', id: 'schaleWest', at: [193, 230], variant: 1, scale: 1.2, lit: true }, { type: 'brazier', id: 'schaleNord', at: [180, 243], variant: 1, scale: 1.2, lit: true },
    { type: 'pillar', at: [174, 208], variant: 2 }, { type: 'pillar', at: [196, 214], variant: 2 }, { type: 'pillar', at: [197, 246], variant: 2 },
    { type: 'flowers', at: 'sonnenbaum', r: 22, density: 0.9 }, { type: 'grassfield', at: 'sonnenbaum', r: 23, density: 0.6 },
    { type: 'chest', id: 'truhe2', at: [199.5, 234], rot: -1.4, loot: { gold: 40, potions: 1 } },

    // ── hollow of the bell willows
    { type: 'tree', species: 'willow', at: [201, 279], scale: 1.4 }, { type: 'tree', species: 'willow', at: [224, 259], scale: 1.3 },
    { type: 'tree', species: 'willow', at: [205, 257], scale: 1.2 }, { type: 'tree', species: 'willow', at: [220, 286], scale: 1.35 },
    { type: 'reeds', at: [231, 283], r: 8, density: 0.7 }, { type: 'mushrooms', at: 'weidengrund', r: 14, density: 0.8 },
    { type: 'ruin_arch', at: [207, 294], rot: -0.3, variant: 1, scale: 1.3 }, { type: 'lantern_post', at: [219, 272], variant: 1 },

    // ── west branch: the old look-out (Sylwen's post)
    { type: 'elven_platform', at: [292, 288], rot: -2.4 }, { type: 'elven_tree', at: [300, 274], scale: 0.9 }, { type: 'banner', at: [281, 289], rot: 2.8, variant: 2 },
    { type: 'chest', id: 'truhe3', at: [287, 286.5], rot: 3, loot: { gold: 60, potions: 1, item: 'pendant_frost' } }, { type: 'crate', at: [280, 272], rot: 0.6, variant: 1 },

    // ── the moon well
    { type: 'moonwell', at: [176, 390], variant: 1 }, { type: 'beacon', id: 'quellfeuer', at: [176, 398.5], rot: 3.14, scale: 0.7 },
    { type: 'elven_tree', at: [146, 390], scale: 1.05 }, { type: 'elven_tree', at: [207, 388], scale: 1.05 },
    { type: 'pillar', at: [165, 390], variant: 2, scale: 1.2 }, { type: 'pillar', at: [187, 390], variant: 2, scale: 1.2 },
    { type: 'pillar', at: [156, 384], variant: 2, scale: 1.2 }, { type: 'pillar', at: [196, 384], variant: 2, scale: 1.2 },
    { type: 'ruin_arch', at: [185.8, 335], rot: -0.35, variant: 0, scale: 1.5 }, { type: 'statue', at: [160, 341], rot: 0.5, variant: 1, scale: 1.2 }, { type: 'statue', at: [200, 345], rot: -0.7, variant: 1, scale: 1.2 },
    { type: 'lantern_post', at: [150.5, 368], variant: 1 }, { type: 'lantern_post', at: [201.5, 368], variant: 1 },
    { type: 'tree', species: 'silverleaf', at: [147, 354], scale: 1.2 }, { type: 'tree', species: 'silverleaf', at: [144, 370], scale: 1.4 },
    { type: 'tree', species: 'silverleaf', at: [207, 352], scale: 1.3 }, { type: 'tree', species: 'silverleaf', at: [209, 368], scale: 1.2 },
    { type: 'tree', species: 'silverleaf', at: [160, 398], scale: 1.3 }, { type: 'tree', species: 'silverleaf', at: [192, 399], scale: 1.4 },
    { type: 'lantern_post', at: [169.5, 383], variant: 1 }, { type: 'lantern_post', at: [182.5, 383], variant: 1 },
    { type: 'mushrooms', at: [176, 390], r: 13, density: 0.7 },
    { type: 'flowers', at: [176, 382], r: 20, density: 0.9 }, { type: 'grassfield', at: 'mondquell', r: 27, density: 0.45 },

    // ── forest: airy near the path, closed on the rims
    { type: 'forest', at: [140, 50], r: 28, density: 0.4, species: 'silverleaf' }, { type: 'forest', at: [228, 60], r: 26, density: 0.4, species: 'silverleaf' },
    { type: 'forest', at: [130, 144], r: 24, density: 0.4, species: 'birch' }, { type: 'forest', at: [222, 146], r: 26, density: 0.4, species: 'silverleaf' },
    { type: 'forest', at: [196, 178], r: 24, density: 0.4, species: 'silverleaf' }, { type: 'forest', at: [116, 210], r: 26, density: 0.4, species: 'silverleaf' },
    { type: 'forest', at: [138, 266], r: 26, density: 0.4, species: 'birch' }, { type: 'forest', at: [234, 234], r: 24, density: 0.35, species: 'silverleaf' },
    { type: 'forest', at: [168, 298], r: 26, density: 0.4, species: 'silverleaf' }, { type: 'forest', at: [236, 306], r: 28, density: 0.4, species: 'silverleaf' },
    { type: 'forest', at: [128, 350], r: 24, density: 0.4, species: 'silverleaf' }, { type: 'forest', at: [224, 360], r: 22, density: 0.4, species: 'silverleaf' },
    { type: 'bushes', at: [160, 144], r: 18, density: 0.4 }, { type: 'bushes', at: [196, 298], r: 20, density: 0.4 }, { type: 'boulders', at: [186, 60], r: 26, density: 0.4 },
    { type: 'grassfield', at: 'wiese', r: 18, density: 0.6 }, { type: 'flowers', at: [172, 142], r: 14, density: 0.6 }, { type: 'grassfield', at: [184, 48], r: 20, density: 0.5 },
  ],
  npcs: [
    { id: 'runja', model: 'elf_guard', name: 'Runja Weidenruf', at: [178.5, 126], yaw: 3.1 },
    { id: 'orlin', model: 'elf_guard', name: 'Orlin', at: [170, 218], yaw: 3.6 },
    { id: 'aurelind', model: 'elf_sage', name: 'Aurelind', at: [149.6, 171.4], yaw: 3.0 },
    { id: 'schlaefer', model: 'elf_sage', name: 'Alter Elf', at: [142.6, 163.6], yaw: 1.2 },
  ],
  triggers: [
    { id: 'webhaus', at: 'webhaus', r: 10, once: true, run: [
      { do: 'say', mode: 'bark', lines: [
        { who: 'milo', text: 'So schöne Tücher. Und dann hört es einfach auf.' },
        { who: 'hero', text: { elf: 'Maelin hat hier gewebt. Zum Abschied ging sie nachts. Ohne Lied.', dwarf: 'Das letzte ist ganz schwarz. So webt nur der Kummer, Kleiner.', human: 'Das letzte ist schwarz. Trauer braucht eigentlich kein ganzes Tuch.' } },
      ] },
    ] },
    { id: 'posten', at: 'posten', r: 11, once: true, run: [
      { do: 'say', mode: 'bark', lines: [{ who: 'hero', text: { elf: 'Mein Posten. Hier stand ich, bis ich nicht mehr hier stand.', dwarf: 'Ein Ausguck ohne Späher. Dafür mit Schatten.', human: 'Ein verlassener Posten. Da ist etwas eingezogen.' } }] },
      { do: 'fight', text: 'Säubere den alten Ausguck', groups: [{ type: 'schattenalb', count: 1, at: 'posten', spread: 8 }] },
      { do: 'give', xp: 100 },
    ] },
  ],
  script: [
    { do: 'title' },
    { do: 'flag', set: { bogenQuelle: false } },
    { do: 'cutscene', shots: [
      { from: [186, 15, 24], to: [184, 10, 50], lookAt: [180, 6, 110], lookAtTo: [178, 6, 130], dur: 6,
        say: [{ who: 'narrator', text: 'Glockenhain. Der letzte Wald, der noch von selbst leuchtet. Ein bisschen jedenfalls.' }] },
      { from: [178.5, 2, 46], to: [180, 1.8, 44.5], lookAt: 'milo', dur: 3.5, say: [{ who: 'milo', text: 'Blätter aus Silber! Und die liegen hier einfach so herum?' }] },
    ] },
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'hero', text: { elf: 'Früher fielen sie an einem Tag im Jahr. Jetzt hören sie nicht mehr auf.', dwarf: 'Ein Wald, der sein Silber verstreut. Meine Tante würde weinen. Und dann einen Sack holen.',
        human: 'In Aldenthal lag ein einziges davon unter Glas. Hier tritt man drauf.' } },
    ] },
    { do: 'goto', to: [180, 118], r: 7, text: 'Geh über die Brücke in den Hain' },
    { do: 'say', lines: [
      { who: 'runja', text: { elf: 'Du bist spät, Sylwen. Seit du fort bist, stehe ich deine Wache mit.', dwarf: 'Halt. Eine Zwergin, ein Halbling und ein offenes Feuer. In einem Wald.', human: 'Halt. Ein Offizier, ein Halbling und ein offenes Feuer. In einem Wald.' } },
      { who: 'hero', text: { elf: 'Ich weiß, Runja. Ich habe jede Nacht davon gezählt.', dwarf: 'Klingt wie der Anfang von einem guten Witz, oder?', human: 'Bei ihm ist es in besseren Händen, als es je bei uns war.' } },
      { who: 'milo', text: 'Wie viele seid ihr denn hier?' },
      { who: 'runja', text: 'Elf.' },
      { who: 'milo', text: 'Elf … Elfen?' },
      { who: 'runja', text: 'Den Witz kennen wir. Früher waren wir neunzig. Aurelind wartet am Lager.' },
    ] },
    { do: 'goto', to: 'rast', r: 6, text: 'Suche Aurelind im Lager auf' },
    { do: 'say', lines: [
      { who: 'aurelind', text: 'Setzt euch. Der Tee ist von gestern, aber er meint es gut.' },
      { who: 'aurelind', text: 'Der Mondquell wird trüb. Er braucht drei Mondblüten und jemanden, der ihn mag.' },
      { who: 'milo', text: 'Kanntest du Vharen?' },
      { who: 'aurelind', text: 'Der Sanfteste von allen. Hat sich bei jeder Kerze entschuldigt, die er ausblies.' },
    ] },
    { do: 'if', flag: 'ghostRested', then: [
      { do: 'say', lines: [
        { who: 'aurelind', text: 'Du trägst sein Siegel. Dann hat Mirle es losgelassen. Danke, Kind.' },
        { who: 'milo', text: 'Sie schläft jetzt. Ich glaube, das hat er nie gewusst.' },
      ] },
    ], else: [
      { do: 'say', lines: [
        { who: 'milo', text: 'Seine Tochter hat mir einen Gruß mitgegeben. Mit Suppe drin.' },
        { who: 'aurelind', text: 'Dann hüte ihn gut. Vharen wird ihn nicht hören wollen. Sag ihn trotzdem.' },
      ] },
    ] },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'aurelind', text: 'Und nehmt Birkensud mit! Schmeckt wie Zaun, hilft wie Schlaf.' }] },
    { do: 'give', xp: 150, gold: 20, potions: 2 },
    { do: 'collect', text: 'Pflücke drei Mondblüten am Sonnenbaum', kind: 'mondblüte', items: [{ at: [161, 209] }, { at: [173, 219] }, { at: [173, 242] }] },
    { do: 'weather', kind: 'fireflies', intensity: 1.4 },
    { do: 'say', lines: [
      { who: 'milo', text: 'Da! Glühwürmchen. Jetzt noch Quarkknödel, und ich ziehe nie wieder um.' },
      { who: 'milo', text: 'Bei uns fängt man sie nicht. Man sagt Guten Abend und geht leise weiter.' },
      { who: 'hero', text: { elf: 'Guten Abend. … Ich hatte vergessen, dass man hier einfach stehen darf.', dwarf: 'Leuchten, ohne dass einer Kohlen schippt. Unverschämt. Und wunderschön.',
        human: 'Guten Abend. … Mir fällt auf, dass ich gerade auf keine einzige Tür achte.' } },
    ] },
    { do: 'say', lines: [
      { who: 'orlin', text: 'Vier Schalen. Solange sie brennen, kommt die Dämmerung nur in kleinen Stücken durch.' },
      { who: 'orlin', text: 'Dazu ein Reim: Der Osten bläst die Asche an, der Süden kocht die Linsen …' },
      { who: 'orlin', text: '… der Westen deckt den Abendtisch, der Norden schläft in Binsen.' },
      { who: 'milo', text: 'Hübsch. … Hört ihr das? Die Bäume haben aufgehört zu klingeln.' },
      { who: 'orlin', text: 'Die Glockenweiden schweigen. Dann ist jemand im Wald.' },
    ] },
    { do: 'give', xp: 150 },
    { do: 'env', set: { preset: 'gloom', weather: 'leaves', weatherIntensity: 1.4, eclipse: 0, fogDensity: 0.0095, exposure: 1.45, ambientIntensity: 1.25 }, dur: 6 },
    { do: 'music', track: 'citadel' },
    { do: 'choice', prompt: 'Sie kommen über den Bach. Wo sollen Runja und Orlin stehen?', options: [
      { text: '„An der Brücke. Wir halten sie vorne auf.“', set: { bogenQuelle: false }, run: [
        { do: 'npc', id: 'runja', model: 'elf_guard', name: 'Runja Weidenruf', at: [170, 122], yaw: 3.0, ally: 'archer', order: 'hold' },
        { do: 'npc', id: 'orlin', model: 'elf_guard', name: 'Orlin', at: [189.5, 124], yaw: 3.3, ally: 'archer', order: 'hold' },
        { do: 'say', mode: 'bark', async: true, lines: [{ who: 'orlin', text: 'Zwei Bögen, kein Gerede. Wir laufen vor.' }] },
      ] },
      { text: '„Am Mondquell. Dort wird es am schlimmsten.“', set: { bogenQuelle: true }, run: [
        { do: 'npc', id: 'runja', model: 'elf_guard', name: 'Runja Weidenruf', at: [165, 382], yaw: 3.0, ally: 'archer', order: 'hold' },
        { do: 'npc', id: 'orlin', model: 'elf_guard', name: 'Orlin', at: [187, 382], yaw: 3.3, ally: 'archer', order: 'hold' },
        { do: 'say', mode: 'bark', async: true, lines: [{ who: 'orlin', text: 'Gut. Wir halten das Wasser, bis ihr kommt.' }] },
      ] },
    ] },
    { do: 'npc', id: 'aurelind', model: 'elf_sage', name: 'Aurelind', at: [171.5, 386], yaw: 2.9 },
    { do: 'npc', id: 'schlaefer', remove: true },
    { do: 'object', id: 'lagerfeuer', set: { lit: false } },
    { do: 'checkpoint', id: 'cp1' },

    // ── siege, first stage: the brook
    { do: 'goto', to: [177, 126], r: 7, text: 'Lauf zurück zur Brücke' },
    { do: 'fight', text: 'Halte die Brückenwiese', groups: [{ type: 'fahlwolf', count: 2, at: [180, 114], spread: 8 }, { type: 'wicht_schamane', count: 1, at: [178, 112], spread: 6 }] },
    { do: 'if', flag: 'vargaSpared', then: [
      { do: 'npc', id: 'varga', model: 'varga', name: 'Varga Rotdorn', at: [178.6, 109], yaw: 0, ally: 'soldier', order: 'follow' },
      { do: 'npc', id: 'tamme', model: 'raeuber', name: 'Tamme', at: [181.6, 107.5], yaw: 0, ally: 'soldier', order: 'follow' },
      { do: 'say', lines: [
        { who: 'varga', text: 'Eure Feuer sieht man bis zum Pass. Ich habe gesagt, dann kommen wir.' },
        { who: 'milo', text: 'Varga! Du bist … pünktlich!' },
        { who: 'varga', text: 'Das lernt man beim Zoll, Barfuß. Tamme, Schild hoch! Da kommen noch mehr.' },
      ] },
      { do: 'fight', text: 'Schlage die Aschenritter zurück', groups: [{ type: 'aschenritter', count: 2, at: [180, 112], spread: 9 }] },
    ], else: [
      { do: 'say', lines: [
        { who: 'milo', text: 'Weißt du, wer jetzt praktisch wäre? Eine Räuberhauptfrau.' },
        { who: 'hero', text: { elf: 'Ich habe daran gedacht. Seit zwei Wölfen.', dwarf: 'Ja, ja. Reib’s mir rein. Aber hinterher!', human: 'Eine Entscheidung, zwei Rechnungen. Hier kommt die zweite.' } },
      ] },
      { do: 'fight', text: 'Schlage die Aschenritter zurück', groups: [{ type: 'aschenritter', count: 2, at: [180, 112], spread: 9 }],
        waves: [[{ type: 'schattenalb', count: 1, at: [172, 116], spread: 8 }]] },
    ] },
    { do: 'give', xp: 300, gold: 20 },
    { do: 'interact', text: 'Ziehe die Brücke hoch', object: 'hebel', prompt: 'Brücke hochziehen', set: { on: true } },
    { do: 'object', id: 'bruecke', set: { down: false } },
    { do: 'if', flag: 'vargaSpared', then: [
      { do: 'npc', id: 'varga', model: 'varga', name: 'Varga Rotdorn', at: [178, 116], yaw: 3.1, ally: 'soldier', order: 'hold' },
      { do: 'npc', id: 'tamme', model: 'raeuber', name: 'Tamme', at: [181, 120], yaw: 0, ally: 'soldier', order: 'guard' },
      { do: 'say', mode: 'bark', async: true, lines: [{ who: 'varga', text: 'Den Übergang mache ich, das kann ich. Tamme, du gehst mit!' }, { who: 'milo', text: 'Da oben! Die pusten die Schalen aus!' }] },
    ], else: [
      { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Da oben! Die pusten die Schalen aus!' }] },
    ] },

    // ── second stage: the sun tree
    { do: 'object', id: 'schaleOst', set: { lit: false } }, { do: 'object', id: 'schaleSued', set: { lit: false } },
    { do: 'object', id: 'schaleWest', set: { lit: false } }, { do: 'object', id: 'schaleNord', set: { lit: false } },
    { do: 'goto', to: 'sonnenring', r: 7, text: 'Lauf zum Sonnenbaum' },
    { do: 'fight', text: 'Vertreibe die Harpyien vom Sonnenbaum', groups: [{ type: 'harpyie', count: 3, at: [168, 218], spread: 9 }] },
    { do: 'give', xp: 200 },
    { do: 'puzzle', text: 'Entzünde die vier Schalen im Lauf der Sonne', kind: 'sequence', objects: ['schaleNord', 'schaleOst', 'schaleSued', 'schaleWest'], order: [1, 2, 3, 0],
      hint: [{ who: 'milo', text: 'Der Reim! Der Osten bläst, der Süden kocht. Dann Abendtisch, dann schlafen.' }, { who: 'milo', text: 'Der Kompass oben weiß, wo Osten ist. Ich nicht.' }],
      penalty: [{ type: 'fahlwolf', count: 2, at: [166, 246], spread: 8 }] },
    { do: 'env', set: { preset: 'twilight', weather: 'leaves', weatherIntensity: 1, fogDensity: 0.0095 }, dur: 6 },
    { do: 'give', xp: 250, gold: 20 },
    { do: 'checkpoint', id: 'cp2' },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Vier Schalen an, alle Haare noch dran.' }] },
    { do: 'goto', to: 'weidengrund', r: 9, text: 'Geh durch den Weidengrund' },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Kein Klingeln. Nur Fäden. Fass die bloß nicht an.' }] },

    // ── third stage: the moon well
    { do: 'goto', to: [176, 377], r: 7, text: 'Geh zum Mondquell' },
    { do: 'if', flag: 'vargaSpared', then: [
      { do: 'say', lines: [{ who: 'aurelind', text: 'Die Schalen brennen, der Bach ist dicht. Jetzt du, Milo. Blüten ins Wasser, Laterne hoch.' }] },
    ], else: [
      { do: 'say', lines: [
        { who: 'milo', text: 'Aurelind! Dein Arm!' },
        { who: 'aurelind', text: 'Einer kam durch. Der Arm will nicht mehr. Also gießt heute du, Milo. Blüten ins Wasser, Laterne hoch.' },
      ] },
    ] },
    { do: 'say', lines: [
      { who: 'milo', text: 'Und was sage ich ihm?' },
      { who: 'aurelind', text: 'Was du vermisst. Alles andere kennt er schon.' },
    ] },
    { do: 'env', set: { preset: 'gloom', weather: 'leaves', weatherIntensity: 1.6, eclipse: 0, fogDensity: 0.0095, exposure: 1.45, ambientIntensity: 1.25 }, dur: 8 },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Also. Den Teekessel. Das Quietschen vom Gartentor …' }, { who: 'milo', text: 'Veits Dochtschere. Und dass er sie dreimal am Tag gesucht hat.' }] },
    { do: 'defend', label: 'Milo erzählt dem Quell', text: 'Beschütze Milo am Mondquell', at: 'quelle', duration: 56, task: 'pray', object: 'quellfeuer', set: { lit: true },
      waves: [
        { t: 3, groups: [{ type: 'fahlwolf', count: 2, at: [176, 344], spread: 9 }, { type: 'schattenalb', count: 1, at: [156, 358], spread: 7 }] },
        { t: 18, groups: [{ type: 'aschenritter', count: 1, at: [184, 346], spread: 7 }, { type: 'harpyie', count: 1, at: [196, 362], spread: 8 }] },
        { t: 33, groups: [{ type: 'wicht_schamane', count: 1, at: [160, 348], spread: 6 }, { type: 'schattenalb', count: 1, at: [192, 352], spread: 9 }] },
        { t: 46, groups: [{ type: 'aschenritter', count: 1, elite: true, at: [176, 346], spread: 6 }, { type: 'fahlwolf', count: 2, at: [160, 354], spread: 8 }] },
      ] },
    { do: 'cutscene', shots: [
      { from: [166, 3, 370], to: [168, 3.5, 374], lookAt: [176, 5, 398], dur: 3.5, say: [{ who: 'milo', text: 'Es brennt! Er mag mich! Er …' }] },
    ] },
    { do: 'object', id: 'quellfeuer', set: { lit: false } },
    { do: 'music', track: 'sorrow' },
    { do: 'sfx', name: 'ghost_wail', vol: 0.7 },
    // everybody turns away from the dark well and looks south, where the weaver steps out of the trees
    { do: 'npc', id: 'aurelind', model: 'elf_sage', name: 'Aurelind', at: [173.6, 372.6], yaw: 3 },
    { do: 'teleport', to: [177, 372], yaw: 3.14, fade: false },
    { do: 'milo', mode: 'stay', at: [177.6, 369] },
    { do: 'cutscene', shots: [
      { from: [174.7, 1.6, 368.9], lookAt: [173.7, 1.4, 372.6], to: [174.5, 1.55, 369.3], dur: 5.8, say: [{ who: 'aurelind', text: 'Maelin. Unsere Weberin. Vhar versprach ihr, dass man mit dem Trauern aufhören kann.' }] },
      { from: [176.7, 1.1, 367.5], lookAt: [177.8, 0.95, 369.8], dur: 3, say: [{ who: 'milo', text: 'Und? Hat sie aufgehört?' }] },
      { from: [175.6, 2.4, 378.5], lookAt: [176, 1.5, 358], to: [175.7, 2, 376.6], dur: 3.6, say: [{ who: 'aurelind', text: 'Mit allem anderen.' }] },
    ] },
    { do: 'milo', mode: 'follow' },
    { do: 'give', xp: 300 },
    { do: 'checkpoint', id: 'cp3' },
    { do: 'boss', id: 'nachtweberin', at: [176, 358], text: 'Besiege die Nachtweberin',
      intro: [
        { who: 'nachtweberin', text: 'Aurelind. Immer noch gießt du, was längst fallen will.' },
        { who: 'hero', text: { elf: 'Maelin. Mein erstes Banner war von dir. Leg den Faden weg.', dwarf: 'Schönes Tuch. Wäre schade, wenn da eine Axt drankommt.', human: 'Meine Dame, die Vorhänge bleiben heute offen.' } },
      ] },

    // ── the well burns
    { do: 'teleport', to: [176, 375], face: 'quelle', fade: true },
    { do: 'env', set: { preset: 'twilight', weather: 'fireflies', weatherIntensity: 1.6, fogDensity: 0.006, exposure: 1.5, ambientIntensity: 1.3, clouds: 0.15, stars: 1 }, dur: 5 },
    { do: 'object', id: 'quellfeuer', set: { lit: true } },
    { do: 'npc', id: 'runja', model: 'elf_guard', name: 'Runja Weidenruf', at: [181, 379], yaw: 3.3 },
    { do: 'npc', id: 'orlin', model: 'elf_guard', name: 'Orlin', at: [184, 381], yaw: 3.5 },
    { do: 'npc', id: 'aurelind', model: 'elf_sage', name: 'Aurelind', at: [173, 381], yaw: 2.9 },
    { do: 'if', flag: 'vargaSpared', then: [
      { do: 'npc', id: 'varga', model: 'varga', name: 'Varga Rotdorn', at: [168.5, 378], yaw: 2.3, ally: 'soldier', order: 'hold' },
      { do: 'npc', id: 'tamme', model: 'raeuber', name: 'Tamme', at: [166.6, 380], yaw: 2.2, ally: 'soldier', order: 'hold' },
    ], else: [] },
    { do: 'cutscene', shots: [
      { from: [160, 4, 354], to: [164, 7, 360], lookAt: [176, 6, 398], dur: 6, say: [{ who: 'narrator', text: 'Der Mondquell brennt silbern und golden. Irgendwo im Wald fängt die erste Weide wieder an zu klingeln.' }] },
    ] },
    { do: 'if', flag: 'vargaSpared', then: [
      { do: 'say', lines: [
        { who: 'varga', text: 'Kein Zoll, keine Kasse, kein Dach. Wir bleiben trotzdem ein paar Tage.' },
        { who: 'milo', text: 'Zum Helfen?' },
        { who: 'varga', text: 'Zum Helfen. Und zum Essen. In der Reihenfolge, Tamme!' },
      ] },
    ], else: [
      { do: 'say', lines: [
        { who: 'milo', text: 'Tut der Arm weh?' },
        { who: 'aurelind', text: 'Ja. Zum Glück. Maelin wollte mir das auch noch abnehmen.' },
      ] },
    ] },
    { do: 'if', flag: 'bogenQuelle', then: [{ do: 'say', lines: [{ who: 'orlin', text: 'Gut, dass wir am Wasser standen.' }] }], else: [] },
    { do: 'say', lines: [
      { who: 'milo', text: 'Fehlt nur noch das Morgenfeuer. Ich trage die Glut hin, und fertig.' },
      { who: 'aurelind', text: 'Tragen kann sie jeder Esel, verzeih. Es braucht einen Hüter. Einen, der sich das aussucht.' },
      { who: 'milo', text: 'Und wenn ich eigentlich lieber nach Hause will?' },
      { who: 'aurelind', text: 'Dann weißt du wenigstens, wofür es brennen soll. Hier, meine Karte. Oben ist sie etwas leer.' },
      { who: 'hero', text: { elf: 'Runja. Meine Wache …', dwarf: 'Elf Elfen, eine Zwergin, ein Halbling. Und gehalten! Das glaubt mir keiner.', human: 'Diesmal steht am Morgen noch alles. Dass das geht!' } },
      { who: 'runja', text: { elf: 'Steht dir offen. Bring erst den Kleinen heim.', dwarf: 'Wir geben es dir schriftlich. Auf Silber.', human: 'Dann merk dir gut, wie es aussieht.' } },
    ] },
    { do: 'give', xp: 450, gold: 30 },
    { do: 'end' },
  ],
};
