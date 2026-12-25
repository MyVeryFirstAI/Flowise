// Shared game context. Every module imports G from here; main.js / game.js fill it in at boot.
// Do not import anything else into this file (keeps the module graph acyclic).
import { createBus } from './events.js';

export const G = {
  events: createBus(),

  // systems (created once at boot)
  game: null, renderer: null, scene: null, camera: null, cam: null, input: null, audio: null, ui: null,
  fx: null, sky: null, weather: null, save: null, script: null, combat: null, projectiles: null,
  progression: null, debug: null,

  // per-chapter world state
  level: null, chapter: null, player: null, halfling: null,
  actors: [], enemies: [], npcs: [],

  // run state
  state: 'boot', time: 0, dt: 0, timeScale: 1,
  profile: null, settings: null, flags: {},
};
