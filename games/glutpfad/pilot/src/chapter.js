// The comparison scene: the southern edge of Distelgrund at dusk. Same data format as src/story/chapters/*.js (pure data).
// Route: sunken lane → yard between two houses → stone wall → open meadow where the Fahlwichte come out of the trees.
export default {
  id: 'pilot', index: 0, title: 'Grafik-Pilot', subtitle: 'Vergleich', recap: '',
  enemyLevel: 1, music: 'village',
  env: { preset: 'dusk', weather: 'ash', weatherIntensity: 0.35, fogDensity: 0.0075 },
  terrain: {
    size: [150, 210], cell: 2, seed: 118, biome: 'meadow',
    path: [[74, 16], [70, 46], [80, 78], [78, 106], [66, 134], [68, 168], [72, 194]],
    rise: [2, 2, 2.5, 2.5, 2, 1.5, 2],
    corridor: { width: 18, wall: 15, roughness: 0.55 },
    clearings: [{ at: 'hof', r: 21 }, { at: 'wiese', r: 21 }],
    relief: 3.5,
  },
  pois: { start: [73, 24], hof: [80, 82], wiese: [67, 142], waldrand: [60, 160], exit: [72, 190], portrait: [79, 88] },
  props: [
    // Hohlweg
    { type: 'signpost', at: [67.5, 40], rot: 0.4, variant: 1 },
    { type: 'fence', from: [82, 26], to: [80, 52] }, { type: 'fence', from: [62, 30], to: [60, 54] },
    { type: 'tree', at: [61, 47], species: 'oak', scale: 1.2 }, { type: 'boulders', at: [84, 58], r: 8, density: 0.6 },
    { type: 'forest', at: [46, 32], r: 24, density: 0.55, species: 'oak' }, { type: 'forest', at: [104, 40], r: 24, density: 0.5, species: 'oak' },
    { type: 'grassfield', at: [73, 40], r: 30, density: 0.8 }, { type: 'flowers', at: [70, 52], r: 12, density: 0.5 },
    // Hof
    { type: 'house', at: [97, 86], rot: -1.7, variant: 1 }, { type: 'house', at: [63, 92], rot: 1.45, variant: 0 },
    { type: 'well', at: [86, 74], rot: 0.4 }, { type: 'campfire', id: 'hoffeuer', at: [79, 83], lit: true },
    { type: 'barrel', at: [90.5, 79.5], variant: 1 }, { type: 'barrel', at: [91.6, 80.6] }, { type: 'crate', at: [69.5, 85], rot: 0.5, variant: 1 }, { type: 'crate', at: [69.2, 98.8], rot: 1.1 },
    { type: 'fence', from: [66, 72], to: [60, 82] }, { type: 'tree', at: [92, 100], species: 'oak' }, { type: 'bushes', at: [99, 72], r: 8, density: 0.6 },
    { type: 'grassfield', at: [80, 84], r: 26, density: 0.35 },
    // Feldmauer
    { type: 'wall', from: [84, 116], to: [97, 111], seal: false }, { type: 'wall', from: [68, 117], to: [54, 112], seal: false },
    // Wiese
    { type: 'boulders', at: [82, 146], r: 9, density: 0.6 }, { type: 'boulders', at: [50, 134], r: 7, density: 0.6 },
    { type: 'tree', at: [84, 132], species: 'oak', scale: 1.1 }, { type: 'bushes', at: [54, 152], r: 10, density: 0.6 },
    { type: 'grassfield', at: [67, 142], r: 30, density: 0.9 }, { type: 'flowers', at: [70, 138], r: 16, density: 0.5 },
    { type: 'forest', at: [36, 146], r: 24, density: 0.6, species: 'oak' }, { type: 'forest', at: [100, 142], r: 22, density: 0.55, species: 'oak' },
    { type: 'forest', at: [40, 96], r: 18, density: 0.55, species: 'oak' }, { type: 'forest', at: [122, 90], r: 20, density: 0.55, species: 'oak' },
    { type: 'forest', at: [66, 188], r: 26, density: 0.6, species: 'oak' },
  ],
  npcs: [], triggers: [], beats: [],
};
