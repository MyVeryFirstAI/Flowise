// Chapter 6 – Der Sturmgrat. The opposite of Tiefenhall: open, loud, fast. One path winds once around the summit, so the
// cold beacon is always in sight, first far above, then level with the clouds, then right in front of the party.
// North is +z, and seen by somebody walking north +x is on the left. The path runs clockwise on the map seen from above.
export default {
  id: 'ch06', index: 5, title: 'Der Sturmgrat', subtitle: 'Kapitel 6',
  recap: 'In Tiefenhall wird wieder geschmiedet. Über dem Berg tobt seit drei Wintern derselbe Sturm, und mittendrin steht das nächste Wachfeuer. Leider ganz oben.',
  enemyLevel: 7, music: 'mountain', ambience: 'storm',
  env: { preset: 'storm', weather: 'snow', weatherIntensity: 0.6, fogDensity: 0.0085, exposure: 1.02, lightning: 0.35, skyHorizon: 0x9db4c8, fogColor: 0x7288a0 },
  terrain: {
    size: [470, 712], cell: 2, seed: 26, biome: 'mountain',
    path: [[196, 56], [160, 78], [106, 130], [78, 197], [80, 262], [112, 326], [164, 362], [223, 372], [278, 358], [317, 322],
      [334, 274], [325, 230], [298, 202], [262, 193], [236, 214], [235, 245], [229, 272], [225, 290]],
    rise: [0, 8, 29, 40, 47, 60, 72, 82, 66, 50, 59, 74, 87, 100, 111, 116, 113, 107],
    corridor: { width: 15, wall: 15, roughness: 0.7, drop: 1 },
    clearings: [{ at: 'terrasse', r: 12 }, { at: 'kanzel', r: 19 }, { at: 'steinmale', r: 18 }, { at: 'huette', r: 16 }, { at: 'windbruch', r: 18 },
      { at: 'spiegel', r: 17 }, { at: 'zacken', r: 13 }, { at: 'gipfel', r: 29 }, { at: 'adlerstein', r: 9 }],
    branches: [[[106, 130], [78, 118], [56, 106]]],
    relief: 6,
  },
  pois: {
    start: [189, 60], terrasse: [168, 73], kanzel: [106, 130], adlerstein: [54, 105], steinmale: [79, 214], huette: [112, 326],
    windbruch: [186, 368], windtor: [221, 372], rinne: [240, 370], spiegel: [315, 322], steg: [331, 262], zacken: [323, 228], gipfel: [235, 243],
    feuer: [246, 265], exit: [227, 283],
  },
  props: [
    // ── Austritt aus Tiefenhall: a stone door in the snow, the last dwarven lamp
    { type: 'ruin_arch', at: [193, 57.8], rot: 1.02, scale: 1.2 }, { type: 'lantern_post', at: [184, 55], rot: -0.6, variant: 1 }, { type: 'signpost', at: [177, 61], rot: -1.2 },
    { type: 'mine_cart', at: [188, 68], rot: 0.8, variant: 1 }, { type: 'rail', from: [195, 56.6], to: [183, 63.8] }, { type: 'snowdrifts', at: [176, 70], r: 18, density: 1 },
    { type: 'boulders', at: 'terrasse', r: 17, density: 0.7 }, { type: 'forest', at: [168, 92], r: 18, density: 0.6, species: 'frostpine' },
    { type: 'forest', at: [138, 88], r: 18, density: 0.6, species: 'frostpine' }, { type: 'snowdrifts', at: [134, 104], r: 20, density: 0.8 },

    // ── Windkanzel: a lookout over nothing; poles without flags
    { type: 'banner', at: [96, 120], rot: 0.7, scale: 1.2 }, { type: 'banner', at: [101, 113.5], rot: 0.9, scale: 1.2 }, { type: 'banner', at: [92, 128], rot: 0.5, scale: 1.2 },
    { type: 'ruin_wall', at: [94, 139], rot: 1.1 }, { type: 'ruin_pillar', at: [118, 119], variant: 1 }, { type: 'boulders', at: 'kanzel', r: 20, density: 0.7 },
    { type: 'bonepile', at: [112, 142], variant: 1 }, { type: 'bonepile', at: [99, 125], variant: 0 }, { type: 'snowdrifts', at: 'kanzel', r: 20, density: 0.7 },
    { type: 'deadwood', at: [70, 112], r: 11, density: 0.8 }, { type: 'boulders', at: [68, 112], r: 14, density: 0.8 },
    { type: 'chest', id: 'truheAdler', at: [50.5, 103], rot: 1.2, loot: { gold: 30, item: 'brooch_wind' } },
    { type: 'lorestone', id: 'steinHueter', at: [54, 110], rot: 2.2, text: 'Der Hüter dieses Gipfels stieg vierzig Winter lang täglich hinauf. Im Buch steht jeden Abend dasselbe: Es brennt. Mir ist kalt. Schöne Sterne.' },

    // ── Steinmale der Holzträger: standing stones, a cart that never arrived
    { type: 'graves', at: [73, 221], r: 9, density: 1.1, rot: 1.6 }, { type: 'graves', at: [87, 207], r: 7, density: 0.8, rot: 1.2 },
    { type: 'cart', id: 'holzkarren', at: [70, 208], rot: 0.5, variant: 2 }, { type: 'obelisk', at: [67, 214], rot: 0.4, scale: 0.8 }, { type: 'crate', at: [73.5, 205], rot: 0.9 },
    { type: 'lantern_post', at: [90, 226], rot: -1.4, variant: 1 }, { type: 'snowdrifts', at: 'steinmale', r: 20, density: 1.3 }, { type: 'icespikes', at: [70, 226], r: 9, density: 0.7 },
    { type: 'forest', at: [80, 256], r: 20, density: 0.6, species: 'frostpine' }, { type: 'boulders', at: [84, 172], r: 18, density: 0.8 },

    // ── Gundels Hütte: seven bowls, a broom, a swept yard
    { type: 'hut', at: [104, 335], rot: 2.3 }, { type: 'campfire', id: 'herd', at: [114, 324] }, { type: 'haystack', at: [97, 326], scale: 0.7 },
    { type: 'fence', from: [100, 318], to: [107, 312.5] }, { type: 'barrel', at: [109.5, 334], variant: 1 }, { type: 'barrel', at: [110.8, 335], variant: 2 }, { type: 'crate', at: [98.5, 330.5], rot: 0.5, variant: 1 },
    { type: 'lantern_post', at: [121, 335], rot: 2.6, variant: 1 }, { type: 'well', at: [120, 318], scale: 0.9 }, { type: 'forest', at: [101, 344], r: 14, density: 0.8, species: 'frostpine' },
    { type: 'snowdrifts', at: [140, 346], r: 16, density: 1.2 },

    // ── Windbruch: a weather wall of the old lamp-wardens, three storm bowls, a door in a skin of ice
    { type: 'brazier', id: 'schaleFels', at: [177, 359.5], scale: 1.3, variant: 1 }, { type: 'brazier', id: 'schaleMauer', at: [209, 366], scale: 1.3, variant: 1 },
    { type: 'brazier', id: 'schaleAbgrund', at: [191, 382], scale: 1.3, variant: 1 },
    { type: 'rock', at: [173, 356.5], scale: 2.2, variant: 1 }, { type: 'rock', at: [180, 354.5], scale: 1.8 },
    { type: 'wall', from: [221, 376.4], to: [221, 392], height: 6.5 }, { type: 'wall', from: [221, 367.6], to: [221, 353], height: 6.5 },
    { type: 'door', id: 'windtor', at: 'windtor', rot: 1.571, scale: 2, locked: true },
    { type: 'ice_pillar', at: [217.5, 378.5], scale: 0.9 }, { type: 'ice_pillar', at: [218, 365.2], scale: 0.7 }, { type: 'icespikes', at: [215, 380], r: 6, density: 1.4 },
    { type: 'ruin_pillar', at: [198, 355.5], variant: 1 }, { type: 'statue', at: [204, 380], rot: 2.4 }, { type: 'snowdrifts', at: 'windbruch', r: 19, density: 0.9 },

    // ── Lawinenrinne
    { type: 'boulders', at: [262, 363], r: 14, density: 0.7 }, { type: 'forest', at: [292, 346], r: 14, density: 0.5, species: 'frostpine' }, { type: 'snowdrifts', at: [270, 360], r: 18, density: 1 },

    // ── Eisspiegel: a frozen fall, smooth as glass
    { type: 'ice_wall', from: [324, 335], to: [331, 318], height: 7 }, { type: 'ice_pillar', at: [320, 338], scale: 1.3 }, { type: 'ice_pillar', at: [332.5, 313], scale: 1.1, variant: 1 },
    { type: 'ice_pillar', at: [306, 311], scale: 0.9 }, { type: 'icespikes', at: [322, 328], r: 13, density: 1.2 }, { type: 'crystals', at: [326, 312], r: 8, density: 0.6 },
    { type: 'ruin_pillar', at: [302, 327], variant: 2 }, { type: 'bonepile', at: [309, 334], variant: 1 },

    // ── Steg über den Grat, Zackengrat
    { type: 'rope_bridge', from: [334, 276], to: [327, 238] }, { type: 'icespikes', at: [326, 246], r: 12, density: 0.6 }, { type: 'boulders', at: [320, 226], r: 14, density: 0.8 },
    { type: 'banner', at: [333, 229], rot: -1.2 }, { type: 'banner', at: [309, 212], rot: -0.8 }, { type: 'ruin_tower', at: [311, 232], rot: 0.6, scale: 0.8 },
    { type: 'chest', id: 'truheZacken', at: [313.5, 226], rot: 0.9, loot: { gold: 50, potions: 1 } },
    { type: 'lorestone', id: 'steinGrat', at: [324.5, 218], rot: -0.6, text: 'Vom Sturmgrat sah man alle sieben Feuer zugleich. Die Hüter zählten sie jede Nacht, wie andere ihre Kinder zählen.' },
    { type: 'boulders', at: [284, 197], r: 16, density: 0.8 }, { type: 'snowdrifts', at: [270, 196], r: 18, density: 0.9 },

    // ── Gipfel: the nest of the storm around a cold tower
    { type: 'beacon', id: 'gipfelfeuer', at: 'feuer', rot: 2.7 },
    { type: 'deadwood', at: [250, 262], r: 10, density: 1.6 }, { type: 'bonepile', at: [239, 266], variant: 0, scale: 1.4 }, { type: 'bonepile', at: [256, 257], variant: 1, scale: 1.2 },
    { type: 'ruin_pillar', at: [211, 252], variant: 1, scale: 1.3 }, { type: 'ruin_pillar', at: [259, 236], variant: 2, scale: 1.3 }, { type: 'ruin_pillar', at: [215, 229], variant: 2, scale: 1.2 },
    { type: 'ruin_wall', at: [254, 225], rot: 0.8 }, { type: 'ruin_wall', at: [212, 262], rot: 2.4 }, { type: 'banner', at: [225, 218], rot: 0.4, scale: 1.3 }, { type: 'banner', at: [246, 217], rot: -0.4, scale: 1.3 },
    { type: 'icespikes', at: [212, 238], r: 8, density: 0.9 }, { type: 'boulders', at: [261, 247], r: 8, density: 0.9 },
    { type: 'boulders', at: [222, 290], r: 14, density: 0.6 },

    // ── Far north: the Daemmerfeste as a silhouette. All parts stand in one 48 m batching cell and add up to more than
    // 2500 vertices, so the prop batch hides them beyond the fog distance until the sky clears after the finale.
    { type: 'pillar', at: [264, 684], scale: 10, variant: 0 }, { type: 'pillar', at: [257, 686], scale: 9.2, variant: 0 }, { type: 'pillar', at: [271, 686], scale: 9.4, variant: 2 },
    { type: 'pillar', at: [251, 688], scale: 7.6, variant: 2 }, { type: 'pillar', at: [277, 689], scale: 8, variant: 0 }, { type: 'pillar', at: [246, 691], scale: 6.4, variant: 0 },
    { type: 'pillar', at: [283, 692], scale: 6.6, variant: 2 }, { type: 'pillar', at: [261, 680], scale: 8.4, variant: 2 }, { type: 'pillar', at: [268, 679], scale: 7.8, variant: 0 },
    { type: 'pillar', at: [254, 682], scale: 6, variant: 0 }, { type: 'pillar', at: [275, 682], scale: 6.2, variant: 2 }, { type: 'pillar', at: [243, 694], scale: 5, variant: 2 },
    { type: 'pillar', at: [286, 695], scale: 5.2, variant: 0 }, { type: 'ruin_wall', at: [252, 690], rot: 0, scale: 8.5 }, { type: 'ruin_wall', at: [276, 691], rot: 3.14, scale: 8.5 },
    { type: 'ruin_wall', at: [264, 688], rot: 0, scale: 8.5, variant: 1 },
  ],
  npcs: [{ id: 'gundel', model: 'villager_eldress', name: 'Gundel', at: [108, 324], yaw: 0.9, look: { colors: { torso: 0x5a6a4c, sleeve: 0xb8a888, cloak: 0xa8803c } } }],
  triggers: [
    { id: 'adlerstein', at: [66, 111], r: 8, run: [
      { do: 'say', mode: 'bark', lines: [
        { who: 'milo', text: 'Ein Vorsprung ins Nichts. Mit einer Truhe drauf. Wer stellt so etwas hierhin?' },
        { who: 'hero', text: { elf: 'Jemand, der wusste, dass nur Neugierige so weit gehen.', dwarf: 'Ein Zwerg nicht. Wir nageln Truhen fest.', human: 'Jemand mit wenig Besuch und viel Aussicht.' } }] },
    ] },
    { id: 'waldpfad', at: [80, 252], r: 9, run: [
      { do: 'say', mode: 'bark', lines: [{ who: 'milo', text: 'Riechst du das? Rauch! Guter Rauch! Da kocht jemand!' }] },
    ] },
    { id: 'zacken', at: [298, 202], r: 9, run: [
      { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Lass mich raten: hinter den nächsten Zacken und dann noch ein kleines Stück.' }] },
    ] },
  ],
  script: [
    { do: 'cutscene', shots: [
      { from: [226, 5, 230], lookAt: [246, 7, 265], to: [219, 8, 238], dur: 4.5, say: [{ who: 'milo', text: 'Da oben? Im Ernst? Da wohnt ja das Wetter!' }] },
      { from: [174, 7, 78], lookAt: [190, 1.6, 60], to: [178, 4, 72], dur: 3.5, say: [{ who: 'hero', text: { elf: 'Eben. Ich möchte mit ihm reden.', dwarf: 'Dann kriegt es jetzt Besuch!', human: 'Ja. Und es hat uns schon bemerkt.' } }] },
    ] },
    { do: 'title' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Ich nehme alles zurück, was ich über den Berg gesagt habe. Von innen war er herrlich.' },
      { who: 'hero', text: { elf: 'Endlich Himmel. Er hat schlechte Laune, aber er ist wieder da.', dwarf: 'Halt dich an meinem Gürtel fest. Wenn du fliegst, fliegen wir beide. Und ich fliege nicht.', human: 'Der Weg geht einmal ganz um den Gipfel herum. Wer den angelegt hat, wurde nach Metern bezahlt.' } },
    ] },
    { do: 'goto', to: [148, 89], r: 9, text: 'Folge dem Pfad den Berg hinauf' },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Bei uns heißt so ein Wind „Wäschedieb“. Der hier nimmt die Leute gleich mit.' }, { who: 'milo', text: 'Veits Hut kommt jetzt unter die Weste. Sicher ist sicher.' }] },
    { do: 'goto', to: 'kanzel', r: 12, text: 'Steig zur Windkanzel hinauf' },
    { do: 'hint', text: 'Harpyien stürzen sich herab. Weich aus und schlag zu, solange sie tief fliegen.', dur: 8 },
    { do: 'fight', text: 'Hole die Harpyien vom Himmel', groups: [{ type: 'harpyie', count: 3, at: 'kanzel', spread: 11 }] },
    { do: 'give', xp: 200, gold: 20 },
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'milo', text: 'Hast du gesehen, die hatten Reisig in den Krallen. Die bauen irgendwo.' },
      { who: 'hero', text: { elf: 'Ein Nest. Und kein kleines.', dwarf: 'Rat mal, wo. Ganz oben natürlich. Nie baut mal einer im Tal.', human: 'Dann wissen wir auch, wer auf dem Leuchtfeuer wohnt.' } }] },
    { do: 'goto', to: 'steinmale', r: 11, text: 'Folge dem Pfad um den Gipfel' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Lauter Steinmale. Und ein Karren voll Holz. „Für das Gipfelfeuer“ steht drauf.' },
      { who: 'hero', text: { elf: 'Sie kamen vom Tal und wollten hinauf. Der Schnee hat sie höflich zugedeckt.', dwarf: 'Holzträger. Keinen halben Tag vor dem Ziel. Bei Amboss und Esse.', human: 'Eine Seilschaft. Sie wussten, was der Sturm tut, und sind trotzdem gegangen.' } },
      { who: 'milo', text: 'Dann bringen wir es für sie rauf. Es ist doch schon fast da.' },
    ] },
    { do: 'collect', text: 'Sammle das Holz der Träger ein', kind: 'vorrat', items: [{ at: [72, 212] }, { at: [84, 222] }, { at: [88, 206] }] },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Alle drei Bündel haben denselben Knoten. Und … hat der Stein da gerade geniest?' }] },
    { do: 'fight', text: 'Besiege die Frostgänger', groups: [{ type: 'frostgaenger', count: 2, at: [74, 222], spread: 7 }, { type: 'eisbrut', count: 2, at: [88, 204], spread: 6 }],
      waves: [[{ type: 'eisbrut', count: 3, at: 'steinmale', spread: 9 }]] },
    { do: 'give', xp: 250 },
    { do: 'goto', to: 'huette', r: 9, text: 'Folge dem Rauch' },

    // Gundels Hütte
    { do: 'music', track: 'camp' },
    { do: 'say', lines: [
      { who: 'gundel', text: 'Füße abklopfen! Ich habe gerade gefegt.' },
      { who: 'milo', text: 'Den Berg?' },
      { who: 'gundel', text: 'Jeden Morgen. Irgendwer muss ja. Sieben Schalen stehen auch bereit, falls sie heute kommen.' },
      { who: 'gundel', text: 'Das Holz. Das ist Jorins Knoten. Der Junge hat nie ordentlich knoten gelernt.' },
      { who: 'hero', text: { elf: 'Er hat gehalten. Bis heute.', dwarf: 'Der Knoten ist krumm und bombenfest. Das hat er gut gemacht, dein Jorin.', human: 'Sie liegen beisammen, Frau Gundel. Keiner von ihnen war allein.' } },
    ] },
    { do: 'checkpoint', id: 'cp1' },
    { do: 'interact', text: 'Hilf Milo am Kochfeuer', object: 'herd', prompt: 'Rühren' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Käseklöße! Der Käse ist von Gundel. Er ist älter als ich und hat mehr Haare.' },
      { who: 'hero', text: { elf: 'Außen Stein, innen Sommer. Ich nehme noch einen.', dwarf: 'Ich habe schon Schleifsteine gelutscht, die hatten weniger Biss. Gibt’s noch was?', human: 'Ich habe an fürstlichen Tafeln gegessen. Ich erinnere mich an keine einzige.' } },
      { who: 'gundel', text: 'Heute brauchen wir drei Schalen. Dann spüle ich wenigstens mal wieder welche.' },
      { who: 'gundel', text: 'Oben am Windtor stehen drei Sturmschalen. Wenn alle brennen, lässt euch das Eis durch. Dem Wind wird das nicht gefallen.' },
    ] },
    { do: 'give', xp: 150, potions: 1 },
    { do: 'music', track: 'mountain' },
    { do: 'env', set: { fogDensity: 0.0105, lightning: 0.7, weather: 'snow', weatherIntensity: 1 }, dur: 10 },
    { do: 'goto', to: 'windbruch', r: 10, text: 'Steig weiter zum Windtor' },
    // no riddle here: the wind answers the first flame, then the way to the edge gets longer with every bowl
    { do: 'interact', text: 'Entzünde die Sturmschale hinter dem Fels', object: 'schaleFels', prompt: 'Schale entzünden', set: { lit: true } },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Eine! Und der Wind hat es gemerkt.' }] },
    { do: 'fight', text: 'Verteidige die Sturmschale', groups: [{ type: 'eisbrut', count: 3, at: 'windbruch', spread: 8 }], waves: [[{ type: 'harpyie', count: 1, at: 'windbruch', spread: 9 }]] },
    { do: 'interact', text: 'Entzünde die Sturmschale an der Mauer', object: 'schaleMauer', prompt: 'Schale entzünden', set: { lit: true } },
    { do: 'interact', text: 'Entzünde die Sturmschale am Abgrund', object: 'schaleAbgrund', prompt: 'Schale entzünden', set: { lit: true } },
    { do: 'say', mode: 'bark', async: true, lines: [{ who: 'milo', text: 'Das Eis läuft vom Tor! Glühchen, du bist der beste Türöffner der Welt.' }] },
    { do: 'object', id: 'windtor', set: { open: true } },
    { do: 'give', xp: 200, gold: 20 },
    { do: 'goto', to: 'rinne', r: 6, text: 'Geh durch das Windtor' },
    { do: 'sfx', name: 'boss_roar' },
    { do: 'cutscene', shots: [
      { from: [248, 2.2, 373], lookAt: [238, 14, 334], to: [252, 2.6, 372.4], lookAtTo: [240, 9, 344], dur: 4.5, say: [{ who: 'milo', text: 'Das kam vom Gipfel. Und der Schnee … der Schnee kommt mit!' }] },
    ] },
    { do: 'sfx', name: 'avalanche' },
    { do: 'env', set: { fogDensity: 0.0125, weather: 'blizzard', weatherIntensity: 0.6 }, dur: 2 },
    { do: 'flee', text: 'Lauf bergab, die Lawine kommt!', to: 'spiegel', r: 9, time: 28, hazard: 'avalanche' },

    // Eisspiegel
    { do: 'milo', mode: 'follow', light: 0.7 },
    { do: 'env', set: { fogDensity: 0.013, fogColor: 0x5a5a7c, skyHorizon: 0x8478a4, skyTop: 0x2c2848, ambientSky: 0x9890c0, lightning: 0, wind: 0.1, weather: 'mist', weatherIntensity: 0.4 }, dur: 3 },
    { do: 'music', track: 'sorrow' },
    { do: 'checkpoint', id: 'cp2' },
    { do: 'npc', id: 'imEis', model: 'vhar', name: 'Vhar', at: [324.6, 326.4], yaw: -2, spirit: 0.68 },
    { do: 'teleport', to: [316.4, 321], face: [324.6, 326.4], fade: false },
    { do: 'milo', mode: 'stay', at: [318.4, 322.8], light: 0.7 },
    { do: 'cutscene', shots: [
      { from: [313.6, 2.2, 320.6], lookAt: [324.6, 2.1, 326.4], to: [315.4, 1.9, 322.4], dur: 5.4, say: [{ who: 'vhar', text: 'Kalte Hände, kleiner Hüter. Ich weiß noch, wie sich das anfühlte.' }] },
      { from: [320.9, 1.3, 323.6], lookAt: [317.9, 0.95, 322.2], to: [320.6, 1.25, 323.5], dur: 6.4, say: [{ who: 'milo', text: 'Da ist jemand im Eis. Seine Laterne ist aus. Und die Stimme … das ist die aus dem Teich.' }] },
      { from: [320.4, 1.8, 323.2], lookAt: [324.6, 1.9, 326.4], to: [321.4, 1.8, 323.9], dur: 7.4, say: [{ who: 'vhar', text: 'Jeden Abend fütterst du etwas, das nie satt wird. Und wer füttert dich? Setz dich. Nur eine Weile.' }] },
    ] },
    { do: 'npc', id: 'imEis', remove: true, fade: 1.4 },
    { do: 'cutscene', shots: [
      { from: [320, 1.5, 322], lookAt: [316.8, 1.2, 321.4], dur: 4.6, say: [{ who: 'hero', text: { elf: 'Milo. Sieh mich an, nicht das Eis.', dwarf: 'He, Vhar! Der Kleine hat schon gegessen!', human: 'Milo, hierher. Auf Angebote ohne Preis antwortet man nicht.' } }] },
      { from: [315.4, 1.9, 322.4], lookAt: [324.6, 1.8, 326.4], to: [314.8, 2, 321.8], dur: 2 },
      { from: [320.4, 1.15, 323.6], lookAt: [318, 0.95, 322.4], dur: 5.4, say: [{ who: 'milo', text: 'Ich habe nichts gesagt. Aber … er klang so nett. Das ist das Schlimme daran.' }] },
    ] },
    { do: 'milo', mode: 'follow', light: 1.1 },
    { do: 'fight', text: 'Besiege, was aus dem Eis kommt', groups: [{ type: 'eisbrut', count: 3, at: [322, 326], spread: 6 }, { type: 'fahlwolf', count: 2, at: [308, 334], spread: 6 }] },
    { do: 'give', xp: 200, gold: 20 },
    { do: 'env', set: { fogDensity: 0.0082, fogColor: 0x5c7088, skyHorizon: 0x8ba4bc, skyTop: 0x26364e, ambientSky: 0x8298b8, lightning: 1, wind: 1, weather: 'snow', weatherIntensity: 1 }, dur: 8 },
    { do: 'music', track: 'mountain' },

    // Zackengrat
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'milo', text: 'In einem hat er recht, weißt du. Ich bin wirklich müde.' },
      { who: 'hero', text: { elf: 'Müde darfst du sein. Nur nicht allein.', dwarf: 'Ich auch. Und ich hab Blasen an den Füßen. Wir gehen trotzdem.', human: 'Das stimmt. Es folgt nur nicht daraus, was er behauptet.' } }] },
    { do: 'goto', to: [333, 278], r: 6, text: 'Steig zum Seilsteg hinauf' },
    { do: 'say', mode: 'bark', async: true, lines: [
      { who: 'milo', text: 'Ich gehe vor. Dann sehe ich wenigstens nicht, wie weit du noch hinter mir bist.' },
      { who: 'hero', text: { elf: 'Geh. Ich behalte den Himmel im Auge.', dwarf: 'Nicht runterschauen! Ich hab’s getan. Lass es.', human: 'Geh in der Mitte und ohne Hast. Der Rest ist meine Aufgabe.' } }] },
    { do: 'escort', text: 'Bring Milo über den Seilsteg', path: [[333.5, 274], [330, 256], [327, 240], 'zacken'], speed: 2.3,
      waves: [{ atPoint: 1, groups: [{ type: 'harpyie', count: 1, at: [330, 246], spread: 8 }] }, { atPoint: 2, groups: [{ type: 'harpyie', count: 2, at: [322, 232], spread: 8 }] }] },
    { do: 'give', xp: 200 },
    { do: 'goto', to: [258, 194], r: 7, text: 'Steig zum Gipfel hinauf' },
    { do: 'checkpoint', id: 'cp3' },
    { do: 'say', lines: [
      { who: 'milo', text: 'Da ist das Feuer. Also, der Turm. Also, das Nest. Bitte sag, dass niemand zu Hause ist.' },
      { who: 'hero', text: { elf: 'Kreischwind. Mit ihr kam der Sturm. Mit ihr geht er.', dwarf: 'Kreischwind! Mit der hat mir meine Großmutter gedroht. Zu Recht.', human: 'Kreischwind. Laut den Büchern eine Legende. Bücher schreibt man im Warmen.' } },
    ] },
    { do: 'goto', to: [236, 222], r: 6, text: 'Betritt den Gipfel' },
    { do: 'boss', id: 'kreischwind', at: 'gipfel', text: 'Besiege Kreischwind',
      intro: [
        { who: 'milo', text: 'Jemand ist zu Hause!' },
        { who: 'hero', text: { elf: 'Sie muss herunter, um zu treffen. Dann treffe ich.', dwarf: 'Komm runter, du Wetterhahn! Irgendwann musst du ja!', human: 'Nach jedem Sturzflug hängt sie tief. Darauf warten wir.' } },
      ] },
    { do: 'env', set: { fogDensity: 0.02, weather: 'blizzard', weatherIntensity: 0.9, lightning: 0.4 }, dur: 6 },
    { do: 'say', lines: [
      { who: 'milo', text: 'Reisig liegt schon drin. Und obendrauf unser Holz. Lieferung, Jorin. Etwas verspätet.' },
      { who: 'hero', text: { elf: 'Beeil dich. Der Sturm weiß, dass er verliert.', dwarf: 'Mach hin, Löffel! Ich halte dir den Berg vom Leib!', human: 'Ich gebe dir die Zeit. Du gibst mir das Licht.' } },
    ] },
    { do: 'checkpoint', id: 'cp4' },
    { do: 'defend', text: 'Beschütze Milo am Gipfelfeuer', at: 'feuer', duration: 24, task: 'ignite', object: 'gipfelfeuer',
      waves: [{ t: 3, groups: [{ type: 'eisbrut', count: 3, at: [232, 246], spread: 9 }] }, { t: 13, groups: [{ type: 'frostgaenger', count: 1, at: [236, 236], spread: 8 }] }] },
    { do: 'env', set: { fogDensity: 0.0019, fogColor: 0x8d86a0, skyTop: 0x34507c, skyHorizon: 0xf2b48c, cloudColor: 0x6a6482, clouds: 0.4, sunDir: [0.08, 0.23, 0.97], sunColor: 0xffc49a, sunIntensity: 1.8, sunDisc: 1, eclipse: 0.9,
      ambientSky: 0x94a4cc, ambientGround: 0x6e5c58, ambientIntensity: 0.95, exposure: 1.05, lightning: 0, wind: 0.2, horizonFocus: 0.6, saturation: 0.95, ridgeColor: 0x6d6688, weather: 'none' }, dur: 5 },
    { do: 'cutscene', shots: [
      { from: [232, 5, 238], lookAt: [246, 8, 265], to: [226, 3, 232], dur: 4.5, say: [{ who: 'narrator', text: 'Das Gipfelfeuer brennt. Der Sturm, drei Winter alt, geht einfach nach Hause.' }] },
      { from: [238, 10, 470], lookAt: [262, 62, 684], to: [242, 16, 500], dur: 5, say: [{ who: 'milo', text: 'Da hinten, unter der dunklen Sonne. Da wohnt er, oder?' }] },
    ] },
    { do: 'say', lines: [
      { who: 'hero', text: { elf: 'Die Dämmerfeste. Ich hatte gehofft, sie wäre kleiner.', dwarf: 'Die Dämmerfeste. Hässlicher Bau. Kein einziger Schornstein.', human: 'Die Dämmerfeste. Und auf halbem Weg liegt Aldenthal. Ich wusste, dass der Weg dort vorbeiführt.' } },
      { who: 'milo', text: 'Und da unten steht jemand mit einem Besen und winkt. Sieben Schalen, hat sie gesagt. Ich winke siebenmal.' },
    ] },
    { do: 'give', xp: 300, gold: 50, potions: 1 },
    { do: 'goto', to: 'exit', r: 6, text: 'Steig nach Norden ab, Richtung Aldenthal' },
    { do: 'end' },
  ],
};
