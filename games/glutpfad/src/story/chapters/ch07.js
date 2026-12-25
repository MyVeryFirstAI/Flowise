// PLACEHOLDER chapter (engine fixture for biome 'ruins', env 'moonlit', boss 'aschenvogt').
// The chapter author replaces this whole file with the real chapter 7; keep id and index.
export default {
  id: 'ch07', index: 6, title: 'Die Ruinen von Aldenthal', subtitle: 'Kapitel 7', recap: 'Platzhalter für Kapitel 7.',
  enemyLevel: 8, music: 'ruins',
  env: { preset: 'moonlit', weather: 'ash' },
  terrain: {
    size: [260, 360], cell: 2, seed: 143, biome: 'ruins',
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
    { do: 'fight', text: 'Besiege die Angreifer', groups: [{ type: 'aschenritter', count: 3, at: 'arena', spread: 9 }, { type: 'aschenschuetze', count: 2, at: 'arena', spread: 9 }, { type: 'aschenmagier', count: 2, at: 'arena', spread: 9 }] },
    { do: 'checkpoint', id: 'cp1' },
    { do: 'goto', to: 'bossArena', r: 10, text: 'Geh weiter' },
    { do: 'boss', id: 'aschenvogt', at: 'bossArena', text: 'Besiege den Gegner' },
    { do: 'goto', to: 'exit', r: 8, text: 'Verlasse das Gebiet' },
    { do: 'end' },
  ],
};
