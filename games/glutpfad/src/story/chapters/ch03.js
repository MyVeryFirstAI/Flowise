// PLACEHOLDER chapter (engine fixture for biome 'marsh', env 'fogday', boss 'moormutter').
// The chapter author replaces this whole file with the real chapter 3; keep id and index.
export default {
  id: 'ch03', index: 2, title: 'Die Sümpfe von Moorwacht', subtitle: 'Kapitel 3', recap: 'Platzhalter für Kapitel 3.',
  enemyLevel: 3, music: 'marsh',
  env: { preset: 'fogday', weather: 'mist' },
  terrain: {
    size: [260, 360], cell: 2, seed: 115, biome: 'marsh',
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
    { do: 'fight', text: 'Besiege die Angreifer', groups: [{ type: 'moorkriecher', count: 3, at: 'arena', spread: 9 }, { type: 'schrat', count: 2, at: 'arena', spread: 9 }] },
    { do: 'checkpoint', id: 'cp1' },
    { do: 'goto', to: 'bossArena', r: 10, text: 'Geh weiter' },
    { do: 'boss', id: 'moormutter', at: 'bossArena', text: 'Besiege den Gegner' },
    { do: 'goto', to: 'exit', r: 8, text: 'Verlasse das Gebiet' },
    { do: 'end' },
  ],
};
