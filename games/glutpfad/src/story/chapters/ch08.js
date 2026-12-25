// PLACEHOLDER chapter (engine fixture for biome 'grove', env 'twilight', boss 'nachtweberin').
// The chapter author replaces this whole file with the real chapter 8; keep id and index.
export default {
  id: 'ch08', index: 7, title: 'Lirienhain', subtitle: 'Kapitel 8', recap: 'Platzhalter für Kapitel 8.',
  enemyLevel: 10, music: 'grove',
  env: { preset: 'twilight', weather: 'leaves' },
  terrain: {
    size: [260, 360], cell: 2, seed: 150, biome: 'grove',
    path: [[130, 20], [120, 80], [145, 150], [125, 220], [130, 300], [130, 340]],
    corridor: { width: 24, wall: 22, roughness: 0.6 },
    clearings: [{ at: 'arena', r: 20 }, { at: 'bossArena', r: 24 }],
    relief: 5,
  },
  pois: { start: [130, 24], arena: [145, 150], bossArena: [130, 300], exit: [130, 336] },
  props: [],
  npcs: [],
  triggers: [],
  script: [
    { do: 'title' },
    { do: 'goto', to: 'arena', r: 8, text: 'Folge dem Pfad' },
    { do: 'fight', text: 'Besiege die Angreifer', groups: [{ type: 'schattenalb', count: 3, at: 'arena', spread: 9 }, { type: 'wicht_schamane', count: 2, at: 'arena', spread: 9 }] },
    { do: 'checkpoint', id: 'cp1' },
    { do: 'goto', to: 'bossArena', r: 10, text: 'Geh weiter' },
    { do: 'boss', id: 'nachtweberin', at: 'bossArena', text: 'Besiege den Gegner' },
    { do: 'goto', to: 'exit', r: 8, text: 'Verlasse das Gebiet' },
    { do: 'end' },
  ],
};
