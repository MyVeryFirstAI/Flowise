// The pictures of chapter 5 "Tiefenhall": what every cutscene shot shows. Same language as shots.js (explained there).
// Key: step of the script, or the name of the trigger whose run list holds the scene. The rock is close everywhere: no camera further than the hall is wide.
export const SCENES = {
  // The gate stands open
  0: { faces: { milo: [150, 62], hero: [150, 62] }, shots: {
    0: { from: [147.4, 1.2, 57], look: [150, 1.5, 40], to: [148.4, 1.35, 52], lookTo: [150, 1.5, 40], fov: 38, flow: 'on', focus: 'hero' },
  } },
  // The lamps go on, one after the other
  48: { faces: { milo: [172, 250], hero: [172, 250] }, shots: {
    0: [{ from: [190.5, 2.2, 225], look: [177, 1.7, 246], to: [189, 2.0, 228], lookTo: [171, 1.7, 252], fov: 44, flow: 'on' }, { at: 2.9, on: 'milo', turn: 24, ang: 0, H: 0.8, fov: 28, up: -0.1, x: 0.12, y: 0.3, push: 0.93, mood: { milo: 'awe' } }],
  } },
  // Borgrim: a hammer, a voice, an old man
  60: { line: ['milo', 'borgrim'], side: 1, faces: { milo: 'borgrim', hero: 'borgrim', borgrim: 'milo' }, shots: {
    0: { on: 'borgrim', of: 'milo', ang: 24, H: 1.2, fov: 32, up: -0.1, x: 0.12, y: 0.26, push: 0.86, mood: { borgrim: 'menace' } },
    1: { on: 'milo', of: 'borgrim', ang: 28, H: 0.84, fov: 28, up: -0.04, x: -0.12, y: 0.3, push: 0.95, lantern: 0.8 },
  } },
  62: { line: ['milo', 'borgrim'], side: 1, faces: { milo: 'borgrim', hero: 'borgrim' }, shots: {
    0: { on: 'borgrim', of: 'milo', ang: 22, H: 0.72, fov: 28, up: -0.02, x: 0.1, y: 0.27, push: 0.92, mood: { borgrim: 'awe' } },
  } },
  // Two hundred lamps and a spoon
  71: { shots: { 0: { from: [125.0, 1.5, 300.9], look: [126.3, 1.2, 298.4], to: [125.4, 1.45, 300.1], lookTo: [126.3, 1.2, 298.4], fov: 34, flow: 'on' } } },
  // The hall of the great forge
  89: { shots: { 0: { from: [157.4, 2.4, 457], look: [147, 4.5, 500], to: [152.6, 5.0, 465], lookTo: [144, 5.5, 508], fov: 50, flow: 'on' } } },
  // The mountain draws breath; far behind all lamps go on, and the one above the spoon
  113: { shots: {
    0: [{ on: 'borgrim', of: 'milo', ang: 40, H: 1.0, fov: 30, up: -0.1, x: 0.14, y: 0.28, push: 0.94, mood: { borgrim: 'awe' } }, { at: 2.1, from: [158, 2.4, 484], look: [144, 6, 508], to: [161, 4.6, 475], lookTo: [144, 6.5, 508], fov: 50, flow: 'on' }],
    1: { from: [146, 2.6, 285], look: [161, 1.8, 270], to: [150, 2.5, 279], lookTo: [174, 1.8, 250], fov: 44, flow: 'on' },
    2: { from: [125, 1.6, 300.9], look: [126.2, 1.25, 298.2], to: [125.3, 1.5, 300.3], lookTo: [126.2, 1.25, 298.2], fov: 32, flow: 'on' },
  } },
};

/** Single lines of dialogue boxes with a picture of their own: step → { lines: { index: shot } }. */
export const TALKS = {
  2: { lines: { 0: { on: 'milo', of: 'hero', cutTurn: true, ang: 36, H: 0.86, fov: 30, up: -0.06, x: -0.12, y: 0.3, push: 0.94, talk: true } } },
  11: { lines: { 0: { on: 'milo', of: 'hero', cutTurn: true, ang: 36, H: 0.86, fov: 30, up: -0.06, x: -0.12, y: 0.3, push: 0.94, talk: true } } },
  23: { lines: { 0: { on: 'milo', of: 'hero', cutTurn: true, ang: 36, H: 0.86, fov: 30, up: -0.06, x: -0.12, y: 0.3, push: 0.94, talk: true } } },
  68: { lines: { 0: { on: 'borgrim', of: 'milo', ang: 30, H: 0.8, fov: 28, up: -0.02, x: 0.12, y: 0.27, push: 0.95, mood: { borgrim: 'tired' } } } },
  93: { lines: { 0: { on: 'borgrim', of: 'schlackenwaechter', ang: 34, H: 0.86, fov: 28, up: -0.1, x: 0.12, y: 0.27, push: 0.94, mood: { borgrim: 'grief' } } } },
};
