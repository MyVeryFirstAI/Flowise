// Chapter 4 – Der Räuberpass.
// An old toll road over a heather ridge. Everything the bandits own is patched toll-house property: the road tells who
// they were before they were hungry. Landmarks in order: the bait cart, the striped toll house, the crossbow terrace,
// the singing stones, the camp, the palisade yard and at the very top the pass shrine. +Z is north, -X is east.
export default {
  id: 'ch04', index: 3, title: 'Der Räuberpass', subtitle: 'Kapitel 4',
  recap: 'Der Turm von Moorwacht brennt wieder. Irlas Karte zeigt nur einen Weg nach Norden: die alte Zollstraße über die Heide. Milo trägt trockene Hosen, die Laterne und einen letzten Kartoffelkrapfen.',
  enemyLevel: 4, music: 'highland', ambience: 'wind',
  env: { preset: 'overcast', weather: 'none', wind: 0.5, fogDensity: 0.0085 },
  terrain: {
    size: [380, 690], cell: 2, seed: 431, biome: 'highland',
    path: [[190, 22], [187, 52], [162, 92], [130, 132], [138, 180], [182, 214], [228, 250], [252, 292], [228, 344], [186, 372],
      [152, 418], [158, 454], [176, 490], [198, 526], [230, 560], [224, 610], [202, 652]],
    corridor: { width: 20, wall: 20, roughness: 0.55 },
    clearings: [
      { at: 'karren', r: 16 }, { at: 'zollhaus', r: 19 }, { at: 'terrasse', r: 19 }, { at: [240, 262], r: 7, raise: 2.2 }, { at: [221, 268], r: 6, raise: 2.6 },
      { at: 'steinkreis', r: 20 }, { at: 'aussicht', r: 9, raise: 1.2 }, { at: 'lager', r: 19 }, { at: 'hof', r: 24 }, { at: 'schrein', r: 14 },
      { at: 'schmuggler', r: 9 }, { at: 'zollstein', r: 10 }, { at: 'kinderhuette', r: 9 },
    ],
    branches: [
      [[130, 132], [102, 138], [84, 156]],                     // smugglers' hollow behind the toll road
      [[228, 344], [258, 354], [276, 376]],                    // the oldest toll stone, out on the moor
      [[152, 418], [122, 424], [102, 442]],                    // behind the camp: where the children sleep
    ],
    water: { level: 0, pools: [] },
    relief: 7,
  },
  pois: {
    start: [188, 42], karren: [160, 92], zollhaus: [138, 180], verschlag: [127, 190], terrasse: [226, 250], sperrtor: [250, 289],
    steinkreis: [228, 344], aussicht: [186, 372], lager: [152, 418], lagertor: [157, 450], hof: [176, 488], zolltor: [197, 524],
    schrein: [224, 608], schmuggler: [86, 154], zollstein: [274, 374], kinderhuette: [104, 440],
  },
  props: [
    // ── the way up
    { type: 'signpost', at: [193, 50], rot: 2.8 }, { type: 'fence', from: [180, 44], to: [176, 60] }, { type: 'fence', from: [198, 58], to: [190, 74] },
    { type: 'banner', at: [181, 66], rot: 0.5, variant: 1 }, { type: 'rock', at: [197, 58], scale: 1.1 },
    // ── arena 1: the bait cart
    { type: 'cart', id: 'lockkarren', at: [163, 96], rot: 0.9, variant: 2 }, { type: 'crate', at: [168, 97], variant: 1 }, { type: 'barrel', at: [159, 99], variant: 1 },
    { type: 'crate', at: [160, 90], variant: 0 }, { type: 'ruin_wall', at: [147, 88], rot: 1.2, variant: 1 }, { type: 'rock', at: [172, 86], scale: 1.3 },
    { type: 'bushes', at: [152, 78], r: 8, density: 0.9 }, { type: 'bushes', at: [176, 102], r: 8, density: 0.9 },
    // ── secret 1: smugglers' hollow
    { type: 'tent', at: [80, 160], rot: 2.2, variant: 1 }, { type: 'campfire', id: 'kaltesFeuer', at: [87, 156], lit: false }, { type: 'barrel', at: [92, 148], variant: 2 },
    { type: 'chest', id: 'truheSchmuggler', at: [83, 151], rot: 0.9, loot: { gold: 30, item: 'amulet_ember' } }, { type: 'mine_cart', at: [94, 160], rot: 0.5, variant: 1 },
    // ── arena 2: the toll house and the pen
    { type: 'house', at: [152, 188], rot: -1.9, variant: 2 }, { type: 'signpost', at: [147, 170], rot: 0.6, variant: 1 },
    { type: 'fence', from: [140, 163], to: [150, 165] }, { type: 'barricade', id: 'zollsperre', at: [128, 166], rot: 0.35, width: 6 }, { type: 'banner', at: [146, 194], rot: -2.4, variant: 1 },
    { type: 'campfire', id: 'wachfeuerchen', at: [140, 188] }, { type: 'crate', at: [142, 193], variant: 2 },
    { type: 'palisade', from: [121, 184], to: [125.4, 186.2], seal: false }, { type: 'palisade', from: [128.6, 187.8], to: [133, 190], seal: false },
    { type: 'palisade', from: [133, 190], to: [129, 198], seal: false }, { type: 'palisade', from: [129, 198], to: [117, 192], seal: false }, { type: 'palisade', from: [117, 192], to: [121, 184], seal: false },
    { type: 'door', id: 'pferchtuer', at: [127, 187], rot: 2.68, locked: true },
    // ── arena 3: the crossbow terrace
    { type: 'ruin_wall', at: [208, 246], rot: 0.9, variant: 1 }, { type: 'cart', id: 'deckungskarren', at: [224, 242], rot: 2.1, variant: 2 }, { type: 'rock', at: [232, 247], scale: 1.5 },
    { type: 'crate', at: [220, 252], variant: 2 }, { type: 'ruin_wall', at: [238, 254], rot: -0.6 }, { type: 'barricade', id: 'terrassensperre', at: [212, 254], rot: 0.9, width: 5 },
    { type: 'watchtower', at: [244, 268], rot: 2.6 }, { type: 'banner', at: [234, 266], rot: 2.6, variant: 1 }, { type: 'barrel', at: [217, 270], variant: 1 },
    { type: 'lever', id: 'torhebel', at: [241, 260], rot: 2.4 }, { type: 'gate', id: 'sperrtor', at: [250, 289], rot: 0.45 },
    { type: 'palisade', from: [246.4, 290.8], to: [234, 297] }, { type: 'palisade', from: [253.6, 287.2], to: [268, 280] },
    // ── arena 4: the singing stones
    { type: 'obelisk', at: [228, 357], rot: 0.1, variant: 1 }, { type: 'obelisk', at: [239, 352], rot: 0.9, variant: 0 }, { type: 'obelisk', at: [241, 339], rot: 1.7, variant: 1 },
    { type: 'obelisk', at: [232, 331], rot: 2.6, scale: 0.85 }, { type: 'obelisk', at: [219, 334], rot: 3.8, variant: 0 }, { type: 'obelisk', at: [215, 346], rot: 4.6, variant: 1, scale: 1.15 },
    { type: 'altar', at: [228, 344], rot: 0.4 }, { type: 'ruin_pillar', at: [220, 355], variant: 2 },
    // secret 2: the oldest toll stone
    { type: 'lorestone', id: 'steinZoll', at: [277, 379], rot: 2.6, text: 'Hier zahlte Erzwächter Vharen seinen Zoll wie jeder Hirte: eine Kupfermünze. Er bat um eine Quittung und sagte, Ordnung wärme auch.' },
    { type: 'pillar', at: [268, 380], variant: 1 }, { type: 'statue', at: [282, 370], rot: 1.2, variant: 1 },
    // ── arena 5: the camp
    { type: 'tent', at: [140, 408], rot: 1.1 }, { type: 'tent', at: [138, 422], rot: 1.7, variant: 1 }, { type: 'tent', at: [164, 408], rot: -0.9, variant: 2 },
    { type: 'tent', at: [167, 421], rot: -1.7, variant: 1 }, { type: 'campfire', id: 'kochfeuer', at: [152, 414] },
    { type: 'barrel', at: [143, 415], variant: 1 }, { type: 'crate', at: [161, 427], variant: 0 }, { type: 'cart', id: 'lagerkarren', at: [143, 431], rot: 0.8, variant: 1 },
    { type: 'market_stall', at: [169, 432], rot: -2.2, variant: 2 }, { type: 'fence', from: [150, 400], to: [160, 399] },
    { type: 'gate', id: 'lagertor', at: [157, 450], rot: 0.2 }, { type: 'palisade', from: [153, 450.8], to: [138, 454] }, { type: 'palisade', from: [161, 449.2], to: [176, 446] },
    // secret 3: where the children sleep
    { type: 'hut', at: [97, 447], rot: 2.2, variant: 1 }, { type: 'campfire', id: 'kinderfeuer', at: [104, 445] },
    { type: 'chest', id: 'truheKinder', at: [99, 437], rot: 0.8, loot: { gold: 5, potions: 1 } }, { type: 'haystack', at: [113, 431], scale: 0.7 },
    // ── arena 6: the yard, once the customs court
    { type: 'palisade', from: [153, 482], to: [156, 502] }, { type: 'palisade', from: [199, 478], to: [201, 498] }, { type: 'watchtower', at: [196, 474], rot: -2.2, variant: 1 },
    { type: 'watchtower', at: [156, 474], rot: 2.2 }, { type: 'banner', at: [162, 470], rot: 0.3, variant: 1 }, { type: 'banner', at: [188, 468], rot: -0.3, variant: 1 },
    { type: 'ruin_arch', at: [163, 507], rot: 0.5 }, { type: 'barrel', at: [194, 502], variant: 2 }, { type: 'crate', at: [158, 494], variant: 1 }, { type: 'anvil', at: [195, 488] },
    { type: 'torch', at: [190, 511] }, { type: 'torch', at: [177, 512] },
    { type: 'gate', id: 'zolltor', at: [197, 524], rot: 0.65 }, { type: 'palisade', from: [193.8, 526.4], to: [182, 535] }, { type: 'palisade', from: [200.2, 521.6], to: [212, 512.6] },
    { type: 'crate', at: [186, 510], rot: 3.4, variant: 2 },
    // ── the ridge and the pass shrine
    { type: 'fence', from: [214, 536], to: [222, 543] }, { type: 'pillar', at: [221, 560], variant: 1 }, { type: 'pillar', at: [239, 572], variant: 1 }, { type: 'pillar', at: [220, 586], variant: 1 },
    { type: 'ruin_wall', at: [242, 556], rot: 1.4, variant: 1 }, { type: 'lantern_post', at: [236, 584], rot: 1.2, variant: 1 },
    { type: 'shrine', id: 'passschrein', at: [231, 617], rot: 3.8 },
    { type: 'lorestone', id: 'steinPass', at: [235, 611], rot: 4.4, text: 'Wer hier oben Licht macht, macht es für den Nächsten. Holz liegt links. Bitte nachlegen.' }, { type: 'ruin_wall', at: [215, 616], rot: 0.6, variant: 2 }, { type: 'ruin_wall', at: [212, 607], rot: 1.45, variant: 1 },
    { type: 'campfire', id: 'nachtfeuer', at: [221, 610], lit: false }, { type: 'tree', at: [237, 607], species: 'pine', scale: 1.3 }, { type: 'signpost', at: [208, 638], rot: -0.4, variant: 1 },
    // ── vegetation
    { type: 'forest', at: [222, 40], r: 26, density: 0.5, species: 'pine' }, { type: 'forest', at: [152, 48], r: 26, density: 0.5, species: 'birch' },
    { type: 'forest', at: [196, 108], r: 26, density: 0.5, species: 'pine' }, { type: 'forest', at: [104, 92], r: 26, density: 0.45, species: 'birch' },
    { type: 'forest', at: [100, 186], r: 24, density: 0.5, species: 'pine' }, { type: 'forest', at: [172, 172], r: 22, density: 0.45, species: 'birch' },
    { type: 'forest', at: [172, 244], r: 26, density: 0.45, species: 'pine' }, { type: 'forest', at: [270, 244], r: 26, density: 0.5, species: 'pine' },
    { type: 'forest', at: [190, 326], r: 22, density: 0.3, species: 'dead' }, { type: 'forest', at: [194, 408], r: 20, density: 0.5, species: 'pine' },
    { type: 'forest', at: [112, 398], r: 24, density: 0.5, species: 'pine' }, { type: 'forest', at: [130, 482], r: 24, density: 0.5, species: 'pine' },
    { type: 'forest', at: [226, 484], r: 24, density: 0.45, species: 'pine' }, { type: 'forest', at: [264, 540], r: 24, density: 0.35, species: 'dead' },
    { type: 'forest', at: [186, 580], r: 22, density: 0.35, species: 'dead' },
    { type: 'grassfield', at: [186, 48], r: 26, density: 0.9 }, { type: 'grassfield', at: [142, 118], r: 26, density: 0.8 }, { type: 'grassfield', at: [230, 344], r: 28, density: 1 },
    { type: 'grassfield', at: [200, 366], r: 22, density: 0.8 }, { type: 'grassfield', at: [226, 566], r: 26, density: 0.8 }, { type: 'grassfield', at: [222, 612], r: 20, density: 0.8 },
    { type: 'flowers', at: [166, 82], r: 22, density: 0.8 }, { type: 'flowers', at: [204, 232], r: 22, density: 0.7 }, { type: 'flowers', at: [230, 346], r: 24, density: 1 }, { type: 'flowers', at: [184, 376], r: 16, density: 0.9 },
    { type: 'flowers', at: [222, 620], r: 20, density: 0.8 }, { type: 'flowers', at: [102, 442], r: 12, density: 0.7 },
    { type: 'boulders', at: [250, 312], r: 22, density: 0.5 }, { type: 'boulders', at: [170, 392], r: 22, density: 0.4 }, { type: 'boulders', at: [240, 586], r: 22, density: 0.5 }, { type: 'rocks', at: [130, 150], r: 24, density: 0.5 },
    { type: 'rocks', at: [210, 640], r: 22, density: 0.5 },
  ],
  npcs: [
    { id: 'gerda', model: 'villager_f', name: 'Gerda Salzig', at: [124, 191], yaw: 0.4 },
    { id: 'faehrtensucher', model: 'ranger', name: 'Arnt', at: [127, 193], yaw: 0.3, ally: false },
  ],
  triggers: [
    { id: 'schmugglerfalle', at: 'schmuggler', r: 8, once: true, run: [
      { do: 'say', mode: 'bark', lines: [{ who: 'milo', text: 'Ein kaltes Lager. Und etwas, das darin geschlafen hat.' }] },
      { do: 'fight', text: 'Vertreibe die Fahlwölfe', groups: [{ type: 'fahlwolf', count: 2, at: 'schmuggler', spread: 8 }] },
      { do: 'give', xp: 60, gold: 10 },
    ] },
    { id: 'fahle', at: [231.4, 335], r: 2.5, once: true, run: [
      { do: 'sfx', name: 'howl' },
      { do: 'cutscene', shots: [
        { from: [240.5, 1.5, 315.5], lookAt: [246.5, 1.4, 304], to: [239, 1.7, 319], lookAtTo: [244, 1, 308], dur: 2.8, say: [{ who: 'milo', text: 'Das mit dem Geld … vielleicht danach?' }] },
        { from: [229.2, 1.6, 334.8], lookAt: [228.2, 1.3, 338.4], dur: 2, say: [{ who: 'hanne', text: 'Danach. Rücken an Rücken!' }] },
      ] },
    ] },
    { id: 'zollsteinblick', at: 'zollstein', r: 8, once: true, run: [
      { do: 'say', mode: 'bark', lines: [
        { who: 'milo', text: 'Eine Zolltafel. „Pro Rad ein Kupferling. Schweine frei.“' },
        { who: 'hero', text: { elf: 'Ein kluges Gesetz. Schweine zahlen ungern.', dwarf: 'Schweine frei! Das waren noch Könige.', human: 'Die Schweineklausel. Darüber wurde drei Jahre gestritten.' } },
      ] },
    ] },
    { id: 'kinderblick', at: 'kinderhuette', r: 9, once: true, run: [
      { do: 'say', mode: 'bark', lines: [
        { who: 'milo', text: 'Acht kleine Löffel. Geschnitzt. Einer davon ist eine Ente.' },
        { who: 'hero', text: { elf: 'Leise. Hier schläft, wofür sie rauben.', dwarf: 'Ach, Amboss noch mal. Kinder.', human: 'Das steht in keinem Steckbrief.' } },
      ] },
    ] },
  ],
  script: [
    { do: 'cutscene', shots: [
      { from: [202, 9, 30], lookAt: [180, 6, 80], to: [196, 4.5, 38], lookAtTo: [164, 5, 92], dur: 6, say: [
        { who: 'narrator', text: 'Über dem Moor beginnt die Heide. Hier gehört dem Wind alles. Den Rest nehmen andere.' }] },
    ] },
    { do: 'title', async: true },
    { do: 'say', lines: [
      { who: 'milo', text: 'Räuberpass. Man hätte ihn auch Gänseblümchenpass nennen können. Aus Höflichkeit.' },
      { who: 'hero', text: { elf: 'Namen sind Spuren. Diese hier ist frisch.', dwarf: 'Gänseblümchen klauen dir wenigstens nicht die Socken!', human: 'Auf den Karten der Garnison steht: Zollstraße Nord, meist befahrbar.' } },
    ] },
    { do: 'goto', to: [168, 80], r: 7, text: 'Folge der Zollstraße' },
    { do: 'say', mode: 'bark', lines: [
      { who: 'milo', text: 'Ein Karren mit Achsbruch! Da braucht jemand … Moment. Auf dem Rad wächst Moos.' },
      { who: 'hero', text: { elf: 'Ein Köder. Drei im Ginster.', dwarf: 'Der steht hier seit Wochen. Das ist eine Falle, Kleiner!', human: 'Schlampig. Einen Köder putzt man. Bleib dicht bei mir.' } },
    ] },
    { do: 'fight', text: 'Wehre den Überfall ab', groups: [{ type: 'raeuber', count: 2, at: 'karren', spread: 9 }, { type: 'raeuber_schuetze', count: 1, at: [150, 100], spread: 5 }] },
    { do: 'give', xp: 120, gold: 10 },
    { do: 'npc', id: 'rupp', model: 'raeuber', name: 'Rupp', at: [157, 95], yaw: 2.4 },
    { do: 'goto', to: [159, 92], r: 5, text: 'Sieh nach dem Räuber am Karren' },
    { do: 'say', lines: [
      { who: 'rupp', text: 'Nicht hauen! Die anderen liegen schon. Das wird morgen brummen.' },
      { who: 'hero', text: { elf: 'Du hältst das Messer wie eine Sichel.', dwarf: 'Du haust zu wie einer, der Brot teilt!', human: 'Wer bildet euch aus? Die Bäckerei?' } },
      { who: 'rupp', text: 'Ich war Schäfer. Dann gingen die Feuer aus. Und die Schafe.' },
      { who: 'milo', text: 'Hier. Kartoffelkrapfen. Der letzte. Er schmeckt leicht nach Moor.' },
      { who: 'rupp', text: '… Oben halten sie zwei Reisende fest. Der Schlüssel hängt am Zollhaus.' },
    ] },
    { do: 'goto', to: [135, 166], r: 7, text: 'Geh zum alten Zollhaus' },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'hero', text: { elf: 'Der Große trägt eine Tür als Schild. Umgeh sie.', dwarf: 'Der Dicke gehört mir. Wir haben dieselbe Größe. Fast.', human: 'Schläger vorn, Wache dahinter. Erst die Wache.' } }] },
    { do: 'fight', text: 'Besiege die Wachen am Zollhaus', groups: [{ type: 'raeuber_schlaeger', count: 1, at: 'zollhaus', spread: 6 }, { type: 'raeuber', count: 1, at: 'zollhaus', spread: 10 }] },
    { do: 'give', xp: 120 },
    { do: 'collect', text: 'Nimm den Schlüssel am Zollhaus', kind: 'schlüssel', items: [{ at: [144, 184] }] },
    { do: 'interact', text: 'Schließe den Pferch auf', object: 'pferchtuer', prompt: 'Aufschließen', set: { open: true } },
    { do: 'npcMove', id: 'gerda', to: [130, 184], speed: 2, async: true },
    { do: 'npcMove', id: 'faehrtensucher', to: [127.5, 183], speed: 2 },
    { do: 'npc', id: 'gerda', model: 'villager_f', name: 'Gerda Salzig', at: [130, 184], yaw: 2.8 },
    { do: 'npc', id: 'faehrtensucher', model: 'ranger', name: 'Arnt', at: [127.5, 183], yaw: 2.2 },
    { do: 'teleport', to: [131, 180], face: [129, 183.6], fade: false },
    { do: 'cutscene', shots: [
      { from: [126.8, 1.7, 179.4], lookAt: [128.9, 1.05, 183.7], to: [127.1, 1.6, 180], dur: 4.2, say: [{ who: 'gerda', text: 'Gerda Salzig, Fernhandel. Salz, Nadeln, schlechte Laune.' }] },
    ] },
    { do: 'say', lines: [
      { who: 'gerda', text: 'Wehgetan? Nein. Uns gaben sie Suppe. Selber kratzten sie den Topf aus.' },
      { who: 'gerda', text: 'Schlimmer ist der Norden. Da kauft keiner mehr Kerzen. Einer mit toter Laterne rät ihnen ab.' },
      { who: 'milo', text: 'Einer mit … netter Stimme?' },
      { who: 'gerda', text: 'Sehr nett. Die Leute schlafen gut danach. Viel zu gut.' },
      { who: 'faehrtensucher', text: 'Ihre Hauptfrau heißt Varga. Die war hier früher der Zoll. Der ganze.' },
    ] },
    { do: 'give', gold: 20, potions: 1 },
    { do: 'checkpoint', id: 'cpZollhaus' },
    { do: 'goto', to: [212, 237], r: 7, text: 'Steig zur Terrasse hinauf' },
    { do: 'hint', text: 'Bolzen fliegen gerade. Geh hinter Deckung und weiche beim roten Strahl aus!', action: 'dodge', dur: 8 },
    { do: 'fight', text: 'Räume die Armbrustnester', groups: [{ type: 'raeuber_schuetze', count: 2, at: [240, 262], spread: 5 }, { type: 'raeuber_schuetze', count: 1, at: [221, 268], spread: 4 }] },
    { do: 'give', xp: 130, gold: 10 },
    { do: 'interact', text: 'Lege den Torhebel im Nest um', object: 'torhebel', prompt: 'Hebel umlegen', set: { on: true } },
    { do: 'object', id: 'sperrtor', set: { open: true } },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Der Hebel ist frisch geölt. Ordentliche Räuber.' }] },
    { do: 'npc', id: 'hanne', model: 'raeuber_schuetze', name: 'Hanne', at: [224, 339], yaw: 3.4, ally: 'archer', order: 'hold' },
    { do: 'npc', id: 'tamme', model: 'raeuber', name: 'Tamme', at: [231, 339], yaw: 3.0, ally: 'soldier', order: 'hold' },
    { do: 'goto', to: [237, 328], r: 8, text: 'Geh durchs Tor zu den singenden Steinen' },
    { do: 'env', set: { preset: 'dusk', fogDensity: 0.011, wind: 0.7 }, dur: 12 },
    { do: 'npc', id: 'hanne', model: 'raeuber_schuetze', name: 'Hanne', at: [227.4, 338.2], yaw: 2.4 }, { do: 'npc', id: 'tamme', model: 'raeuber', name: 'Tamme', at: [229.6, 339], yaw: 2.6 },
    { do: 'teleport', to: [235, 329.5], face: [229, 338.6], fade: false },
    { do: 'cutscene', shots: [
      { from: [231.4, 1.6, 334.8], lookAt: [228.6, 1.25, 338.6], to: [231, 1.5, 335.4], dur: 4.4, say: [{ who: 'tamme', text: 'Halt! Geld oder … Hanne, was kommt da hinter denen?' }] },
      { from: [229.6, 1.7, 336], lookAt: [227.6, 1.4, 338.1], dur: 3.4, say: [{ who: 'hanne', text: 'Nichts von uns. Die haben kalte Augen.' }] },
    ] },
    // Stepping into the trigger 'fahle' shows the wolves, which only exist once the fight has begun.
    { do: 'teleport', to: [231.4, 335], face: [240, 318], fade: false },
    { do: 'fight', text: 'Halte die Steine mit den Räubern', groups: [{ type: 'fahlwolf', count: 3, at: [247, 304], spread: 4 }],
      waves: [[{ type: 'fahlwolf', count: 1, at: 'steinkreis', spread: 14, elite: true }]] },
    { do: 'give', xp: 130 },
    { do: 'npc', id: 'hanne', model: 'raeuber_schuetze', name: 'Hanne', at: [224, 340], yaw: 2.6 }, { do: 'npc', id: 'tamme', model: 'raeuber', name: 'Tamme', at: [230, 339], yaw: 3.4 },
    { do: 'say', lines: [
      { who: 'tamme', text: 'So. Also. Geld oder Leben?' },
      { who: 'hanne', text: 'Tamme. Lass gut sein. Geht durch, ihr zwei. Wir haben euch nicht gesehen.' },
      { who: 'milo', text: 'Danke, dass du nicht auf uns geschossen hast.' },
      { who: 'hanne', text: 'Ein Bolzen kostet einen Kupferling. So viel seid ihr nicht wert.' },
    ] },
    { do: 'goto', to: 'aussicht', r: 7, text: 'Geh weiter zum Aussichtsfelsen' },
    { do: 'music', track: 'sorrow' },
    { do: 'npc', id: 'lager1', model: 'villager_f', name: 'Räuberin am Topf', at: [153.9, 415.6], yaw: 4 }, { do: 'npc', id: 'lager2', model: 'villager_elder', name: 'Alter Räuber', at: [150, 415.3], yaw: 2.1 },
    { do: 'npc', id: 'lager3', model: 'prisoner', name: 'Räuber ohne Schuhe', at: [150.2, 412.2], yaw: 0.8 }, { do: 'npc', id: 'lager4', model: 'villager_m', name: 'Räuber am Feuer', at: [152.6, 416.8], yaw: 3.3 },
    { do: 'npc', id: 'lager5', model: 'villager_f', name: 'Räuberin am Zelt', at: [148.6, 416.9], yaw: 2.2 },
    { do: 'cutscene', shots: [
      { from: [170, 7.5, 392], lookAt: [154, 2, 412], to: [166, 6, 397], lookAtTo: [152, 1, 414], dur: 5, say: [
        { who: 'milo', text: 'Das ist die Räuberhöhle? Vier Zelte. Und eins davon ist ein Vorhang.' }] },
      { from: [162.5, 2.8, 405], lookAt: [152, 1, 414], to: [158, 2, 407.6], lookAtTo: [151.4, 0.9, 414.4], dur: 5, say: [
        { who: 'hero', text: { elf: 'Ein Feuer für vierzig. Sie heizen mit Zaunlatten.', dwarf: 'Ein Feuer für vierzig Leute! In Tiefenhall hatte jede Katze ihr eigenes.', human: 'Vierzig Schlafplätze, ein Feuer. Das ist keine Bande. Das ist ein Dorf.' } }] },
    ] },
    { do: 'music', track: 'highland' },
    { do: 'goto', to: 'lager', r: 9, text: 'Geh durch das Lager' },
    { do: 'sfx', name: 'hit_metal', vol: 0.9 },
    { do: 'npcMove', id: 'lager1', to: [165, 409], speed: 4.5, async: true }, { do: 'npcMove', id: 'lager2', to: [139.5, 420], speed: 3.5, async: true },
    { do: 'npcMove', id: 'lager3', to: [141.5, 409], speed: 4.5, async: true }, { do: 'npcMove', id: 'lager4', to: [165.5, 422], speed: 4.5, async: true },
    { do: 'npcMove', id: 'lager5', to: [139, 424], speed: 4.5, async: true },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Das war ich nicht! Da war eine Schnur. Mit Löffeln dran.' }] },
    { do: 'survive', text: 'Überstehe den Alarm im Lager', duration: 25, waves: [
      { t: 2, groups: [{ type: 'raeuber', count: 2, at: 'lager', spread: 13 }, { type: 'raeuber_schuetze', count: 1, at: 'lager', spread: 14 }] },
      { t: 10, groups: [{ type: 'raeuber_schlaeger', count: 1, at: [156, 436], spread: 6 }, { type: 'raeuber', count: 1, at: 'lager', spread: 12 }] },
      { t: 17, groups: [{ type: 'raeuber_schuetze', count: 2, at: [150, 434], spread: 9 }] },
    ] },
    { do: 'object', id: 'lagertor', set: { open: true } },
    { do: 'say', lines: [
      { who: 'varga', text: 'Schluss! Alle zurück an die Töpfe! Und ihr zwei: zu mir in den Hof.' },
    ] },
    { do: 'give', xp: 130 },
    { do: 'goto', to: [168, 471], r: 6, text: 'Geh durchs Tor in den Hof' },
    { do: 'checkpoint', id: 'cpHof' },
    { do: 'env', set: { preset: 'overcast', exposure: 0.92, fogDensity: 0.009, wind: 0.9, weather: 'leaves', weatherIntensity: 0.6 }, dur: 5 },
    { do: 'boss', id: 'varga', at: 'hof', text: 'Besiege Hauptfrau Varga im Zweikampf', intro: [
      { who: 'varga', text: 'Zwanzig Jahre Zoll. Dann kamen keine Räder mehr. Nur noch Leute mit leeren Schüsseln.' },
      { who: 'hero', text: { elf: 'Und du hast sie nicht fortgeschickt.', dwarf: 'Und da hast du dir gedacht: Dann rauben wir halt?', human: 'Ihr hättet der Garnison schreiben können.' } },
      { who: 'varga', text: { any: 'Gewinne ich, bleibt eure Lampe hier. Verliere ich, geht das Tor auf.', human: 'Habe ich. Zurück kam Asche. Gewinne ich, bleibt die Lampe. Verliere ich, geht das Tor auf.' } },
    ] },
    { do: 'fade', out: true, dur: 0.7 },
    { do: 'teleport', to: [171, 479], face: [178, 490], fade: false },
    { do: 'npc', id: 'lager1', remove: true }, { do: 'npc', id: 'lager2', remove: true }, { do: 'npc', id: 'lager3', remove: true }, { do: 'npc', id: 'lager4', remove: true }, { do: 'npc', id: 'lager5', remove: true },
    { do: 'npc', id: 'varga', model: 'varga', name: 'Varga Rotdorn', at: [178, 490], yaw: 3.7 },
    { do: 'npc', id: 'hanne', model: 'raeuber_schuetze', name: 'Hanne', at: [186, 497], yaw: 3.8 },
    { do: 'npc', id: 'rupp', model: 'raeuber', name: 'Rupp', at: [169, 499], yaw: 2.8 },
    { do: 'music', track: 'sorrow' },
    { do: 'fade', out: false, dur: 0.7 },
    { do: 'goto', to: [177, 488], r: 2.6, text: 'Geh zu Varga' },
    { do: 'say', lines: [
      { who: 'varga', text: 'Verloren ist verloren. Das Tor gehört euch, meine Leute nicht.' },
      { who: 'milo', text: 'Wenn die Wachfeuer wieder brennen, gehen auch eure Öfen an. Alle.' },
      { who: 'varga', text: 'Und das glaubst du, Barfuß?' },
      { who: 'milo', text: 'Dienstags. Heute ist Dienstag.' },
    ] },
    { do: 'choice', prompt: 'Varga legt ihr Schwert auf den Boden und wartet. Was sagst du?', options: [
      { text: '„Heb es auf. Bewach die Straße, statt sie zu plündern.“', set: { vargaSpared: true }, run: [
        { do: 'say', lines: [
          { who: 'varga', text: { elf: 'Du gibst einer Räuberin die Klinge zurück. Mutig oder müde?', dwarf: 'Zwerge geben sonst nicht mal Wechselgeld zurück.', human: 'Ein Offizier, der ein Schwert zurückgibt. Steht das in der Vorschrift?' } },
          { who: 'hero', text: { elf: 'Ein Wolf mit Rudel ist kein Feind. Nur hungrig.', dwarf: 'Wer Kindern Suppe kocht, darf eine Klinge haben. Hausregel!', human: 'Ich kannte saubere Westen, die weniger Leute gerettet haben.' } },
          { who: 'varga', text: 'Hanne, die Decken. Und das gute Brot. Ja, das versteckte.' },
          { who: 'varga', text: 'Wenn euer Feuer brennt, kommen wir. Darauf mein Siegel. Es ist noch gültig.' },
        ] },
        { do: 'give', potions: 2, item: 'stone_ward' },
      ] },
      { text: '„Das Schwert bleibt hier. Und die Kasse geht zurück an die Beraubten.“', set: { vargaSpared: false }, run: [
        { do: 'say', lines: [
          { who: 'varga', text: 'Dann nehmt sie. Es steht sauber dabei, von wem es ist. Ich war beim Zoll.' },
          { who: 'hero', text: { elf: 'Führ deine Leute ins Tal. Ohne Klingen kommt man weiter.', dwarf: 'Ich nehm dir das Eisen, nicht den Topf. Kocht weiter!', human: 'Ich könnte Euch in Ketten legen. Ich habe keine dabei. Geht.' } },
          { who: 'milo', text: 'Sie hat es hingelegt, als wäre es aus Glas.' },
        ] },
        { do: 'give', gold: 110 },
      ] },
    ] },
    { do: 'object', id: 'zolltor', set: { open: true } },
    { do: 'env', set: { preset: 'storm', fogDensity: 0.0125, wind: 1, weather: 'rain', weatherIntensity: 1.2 }, dur: 6 },
    { do: 'music', track: 'highland' },
    { do: 'milo', light: 0.6 },
    { do: 'say', mode: 'bark', lines: [
      { who: 'milo', text: 'Der Wind kommt von vorn! Geh vor mir, ich halte den Mantel um die Laterne!' },
    ] },
    { do: 'escort', text: 'Schirme Milo auf dem Grat ab', path: ['zolltor', [213, 543], [230, 561], [229, 576]], speed: 2.3, waves: [
      { atPoint: 1, groups: [{ type: 'fahlwolf', count: 2, at: [226, 554], spread: 8 }] },
    ] },
    { do: 'give', xp: 130 },
    { do: 'fade', out: true, dur: 0.8 },
    { do: 'env', set: { preset: 'night', fogDensity: 0.013, wind: 0.35, weather: 'rain', weatherIntensity: 0.35, ambientIntensity: 0.95 }, dur: 0.5 },
    { do: 'ember', value: 10 },
    { do: 'milo', light: 0.35 },
    { do: 'music', track: 'sorrow' },
    { do: 'fade', out: false, dur: 1 },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Ein Schrein. Und zwei halbe Mauern. Das ist fast ein Haus.' }] },
    { do: 'milo', mode: 'stay', at: [222.6, 608.2] },
    { do: 'goto', to: [223.6, 606.6], r: 2.4, text: 'Setze dich zu Milo an die Feuerstelle' },
    // both beside the cold fireplace, seen across it
    { do: 'teleport', to: [223.4, 608.3], yaw: -0.95, fade: false },
    { do: 'milo', mode: 'stay', at: [221.6, 608.8] },
    { do: 'cutscene', shots: [
      { from: [217.8, 1.7, 612.2], lookAt: [222.2, 0.65, 608.6], to: [218.3, 1.6, 611.8], dur: 5.4, say: [
        { who: 'milo', text: 'Sie ist so klein geworden. Das ist nicht der Regen. Das bin ich.' }] },
      { from: [221.1, 0.75, 610.1], lookAt: 'milo', to: [221.2, 0.75, 609.9], dur: 4.4, say: [{ who: 'milo', text: 'Ich will nach Hause. Nicht morgen. Jetzt.' }] },
      { from: [220, 1.35, 609.4], lookAt: [223, 1.05, 608.2], dur: 4.4, say: [
        { who: 'hero', text: { elf: 'Erzähl mir, was dort jetzt ist. Um diese Stunde.', dwarf: 'Na, dann erzähl. Was wär jetzt los, bei dir daheim?', human: 'Was wäre dort jetzt? Genau jetzt. Beschreib es mir.' } }] },
    ] },
    { do: 'cutscene', shots: [
      { from: [221, 0.8, 610.2], lookAt: 'milo', to: [221.1, 0.8, 610.05], dur: 11, say: [
        { who: 'milo', text: 'Veit würde pfeifen. Falsch. Und fragen, ob ich noch einen will.' },
        { who: 'milo', text: 'Ich sage nein, und dann bekomme ich zwei. Das fehlt mir. Dass einer fragt.' }] },
      { from: [220, 1.35, 609.4], lookAt: [223, 1.05, 608.2], to: [220.3, 1.3, 609.3], dur: 6.6, say: [
        { who: 'hero', text: { elf: 'Nachts gehe ich im Kopf den Weg nach Hause. Jede Wurzel. Vor der Tür kehre ich um.', dwarf: 'Bei uns schlug Mutter mit der Kelle auf den Amboss. Essen! Davon wach ich heut noch auf.', human: 'Mein Haus gibt es nicht mehr. Ich weiß trotzdem noch, welche Stufe knarrt.' } }] },
    ] },
    { do: 'cutscene', shots: [
      { from: [220.4, 1.3, 609.3], lookAt: [223, 1.05, 608.2], to: [220.6, 1.3, 609.2], dur: 1.8 },
      { from: [218.1, 1.6, 612], lookAt: [222.2, 0.65, 608.6], dur: 3.4, say: [
        { who: 'hero', text: { elf: 'Milo. Willst du noch einen?', dwarf: 'Du, Kleiner. Willst du noch einen?', human: 'Herr Distelkamm. Noch einen Krapfen?' } }] },
      { from: [221.1, 0.75, 610.1], lookAt: 'milo', dur: 4.6, say: [{ who: 'milo', text: 'Was? Es ist doch gar keiner … Ach so. Nein. Danke.' }] },
      { from: [218.1, 1.6, 612], lookAt: [222.2, 0.65, 608.6], to: [217.6, 1.75, 612.5], dur: 5, say: [
        { who: 'hero', text: { elf: 'Dann bekommst du zwei. Ich merke mir Schulden sehr lange.', dwarf: 'Gut, dann zwei! Sobald wir Fett finden. Und Kartoffeln.', human: 'Dann vermerke ich zwei. Mit Datum und Unterschrift.' } }] },
    ] },
    { do: 'milo', mode: 'follow', light: 0.6 },
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'milo', text: 'Der Schrein hat auch lange keinen Besuch gehabt. Rück mal, Glühchen.' },
      { who: 'milo', text: 'Nur eine kleine. Für den, der als Nächstes hier nass wird.' },
    ] },
    { do: 'defend', text: 'Bleib bei Milo am Passschrein', at: [229.5, 613.5], duration: 7, task: 'pray', object: 'passschrein', waves: [] },
    { do: 'object', id: 'nachtfeuer', set: { lit: true } },
    { do: 'ember', value: 70 },
    { do: 'milo', light: 1 },
    { do: 'music', track: 'camp' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Du hast die erste Wache?' },
      { who: 'hero', text: { elf: 'Ich habe alle. Schlaf.', dwarf: 'Klar! Und die zweite. Und du die nie. Schlaf, Kleiner.', human: 'Die erste, die zweite und den Papierkram. Schlaf.' } },
    ] },
    { do: 'fade', out: true, dur: 1.2 },
    { do: 'weather', kind: 'none' },
    { do: 'env', set: { preset: 'dawn', fogDensity: 0.0065, wind: 0.2 }, dur: 0.5 },
    { do: 'teleport', to: [222, 606], face: [202, 652], fade: false },
    { do: 'music', track: 'hope' },
    { do: 'fade', out: false, dur: 1.2 },
    { do: 'cutscene', shots: [
      { from: [232, 5, 598], lookAt: [214, 3, 640], to: [226, 7, 612], lookAtTo: [196, 8, 680], dur: 7, say: [
        { who: 'narrator', text: 'Am Morgen ist der Pass still. Im Norden steht der Berg, in dem Tiefenhall liegt. Aus keinem Schlot kommt Rauch.' }] },
    ] },
    { do: 'if', flag: 'vargaSpared', then: [
      { do: 'say', lines: [
        { who: 'milo', text: 'Schau zurück. Am Zolltor hängt eine Laterne. Eine echte, zum Durchlassen.' },
        { who: 'hero', text: { elf: 'Sie hält ihr Wort schon am ersten Tag.', dwarf: 'Ha! Und das Tor steht offen. Umsonst!', human: 'Vorschriftsmäßig aufgehängt. Links, Augenhöhe.' } },
      ] },
    ], else: [
      { do: 'say', lines: [
        { who: 'milo', text: 'Das Lager ist leer. Sie haben die Feuerstelle gefegt, bevor sie gingen.' },
        { who: 'hero', text: { elf: 'Wer fegt, will wiederkommen.', dwarf: 'Ordentlich waren sie. Das macht’s nicht leichter.', human: 'Ich hoffe, das war richtig. Ich hoffe das öfter.' } },
      ] },
    ] },
    { do: 'give', xp: 250, gold: 30, potions: 1 },
    { do: 'end' },
  ],
};
