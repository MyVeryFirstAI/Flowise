// The pictures of chapter 3 "Die Sümpfe von Moorwacht": what every cutscene shot shows. Same language as shots.js (explained there).
// Key: step of the script, or the name of the trigger whose run list holds the scene. Heights are metres above the ground; the water lies at −0.4,
// the bed of the lake far below it: over the lake `from` and `look` count from its bed (see BED).
export const SCENES = {
  // The fen: planks into the fog, and two who do not trust them
  0: { faces: { milo: [192, 60], hero: [192, 60] }, shots: {
    0: [{ from: [212, 5.2, 14], look: [195, 1.4, 50], to: [207.5, 3.0, 21], lookTo: [193.5, 1.4, 58], fov: 44, flow: 'on' },
      { at: 4.4, on: 'milo', of: 'hero', two: 'hero', share: 0.45, ang: 62, H: 1.9, fov: 34, up: 0.0, x: 0, y: 0.16, push: 0.92, focus: 'milo', lantern: 0.6 }],
  } },
  // Irla: a drawn bow, then a person behind it
  7: { line: ['milo', 'irla'], side: 1, faces: { milo: 'irla', hero: 'irla', irla: 'milo' }, shots: {
    0: { on: 'irla', of: 'milo', ang: 26, H: 1.15, fov: 30, up: -0.12, x: 0.12, y: 0.3, push: 0.88, mood: { irla: 'stern' } },
  } },
  // The tower across the lake: near, and not to be reached
  10: { faces: { milo: [232, 283], irla: [232, 283], hero: [232, 283] }, shots: {
    0: [{ from: [203.2, 2.6, 211.5], look: [231, 7.5, 283], to: [205.6, 2.9, 216], lookTo: [232, 8.5, 283], fov: 40, flow: 'on' },
      { at: 3.6, on: 'irla', of: 'milo', ang: 40, H: 0.86, fov: 30, up: -0.06, x: 0.14, y: 0.3, push: 0.95 }],
  } },
  // The drowned village, from the raft: chimneys, a mill, nobody
  24: { shots: {
    0: { from: [190, 5.5, 248], look: [180, 6, 266], to: [173, 7.2, 256], lookTo: [164, 6, 274], fov: 42, flow: 'on' },
    1: { from: [176, 9.5, 270], look: [172, 10, 300], to: [166, 10, 284], lookTo: [178, 10, 318], fov: 42, flow: 'on' },
    2: { from: [150, 4.6, 290], look: [128, 3, 298], to: [138, 3.6, 293], lookTo: [116, 1.6, 298], fov: 42, flow: 'on' },
  } },
  // On the willow hill: the fog opens
  55: { faces: { milo: [232, 283], hero: [232, 283] }, shots: {
    0: [{ from: [254.4, 1.7, 366], look: [236, 8.5, 300], to: [253, 1.9, 361.5], lookTo: [232, 11, 283], fov: 40, flow: 'on', focus: 'milo' },
      { at: 4.6, on: 'milo', turn: -28, ang: 0, H: 0.74, fov: 28, up: -0.1, x: 0.1, y: 0.3, push: 0.92, mood: { milo: 'awe' }, lantern: 0.5 }],
  } },
  // At its foot: the door is under water
  66: { shots: { 0: { from: [284, 2.0, 272], look: [240, 7, 280], to: [276, 2.6, 268], lookTo: [232, 15, 283], fov: 44, flow: 'on' } } },
  // The fire runs through the channel and climbs the tower; the fen begins to steam
  78: { shots: {
    0: { from: [270, 2.2, 262], look: [234, 8, 281], to: [280, 5, 252], lookTo: [232, 22, 283], fov: 44, flow: 'on' },
    1: { from: [180, 13, 258], look: [136, 1, 288], to: [170, 11, 264], lookTo: [130, 0, 290], fov: 44, flow: 'on' },
  } },
};

/** Single lines of dialogue boxes with a picture of their own: step → { lines: { index: shot } }. */
export const TALKS = {
  8: { lines: { 0: { on: 'milo', of: 'irla', cutTurn: true, ang: 30, H: 0.9, fov: 30, up: -0.06, x: -0.12, y: 0.3, push: 0.94, talk: true } } },
  52: { lines: { 0: { on: 'milo', of: 'hero', cutTurn: true, ang: 36, H: 0.86, fov: 30, up: -0.06, x: -0.12, y: 0.3, push: 0.94, talk: true } } },
  // The Moormutter: she fills the picture, then him who feels sorry for her
  70: { lines: {
    0: { on: 'moormutter', of: 'milo', ang: 24, H: 3.0, fov: 36, up: -1.0, x: 0.1, y: 0.2, push: 0.9 },
    1: { on: 'milo', of: 'moormutter', ang: 32, H: 0.74, fov: 28, up: -0.06, x: -0.1, y: 0.3, push: 0.94, mood: { milo: 'grief' } },
    3: { on: 'moormutter', of: 'milo', ang: 12, H: 1.9, fov: 32, up: -0.7, x: 0.06, y: 0.2, push: 0.92 },
  } },
  72: { lines: { 0: { on: 'milo', turn: 28, ang: 0, H: 0.8, fov: 28, up: -0.12, x: 0.12, y: 0.3, push: 0.94, mood: { milo: 'tender' } } } },
};
