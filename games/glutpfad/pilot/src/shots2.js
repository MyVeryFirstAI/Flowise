// The pictures of chapter 2 "Der Flüsterwald": what every cutscene shot shows. Same language as shots.js (explained there).
// Key: step of the script, or the name of the trigger whose run list holds the scene. Heights are metres above the ground; the bed of the
// Black Pond lies at −3.2, its water at −0.6.
const POND = [186, 2.62, 206];

export const SCENES = {
  // The edge of the forest: nobody goes in there at night. Almost nobody.
  2: { faces: { milo: [172, 80], hero: [172, 80] }, shots: {
    0: [{ from: [189, 8.5, 12], look: [171, 7, 78], to: [185.5, 5.2, 17], lookTo: [171, 6, 80], fov: 46, flow: 'on' }],
    1: { on: 'milo', yaw: -8, ang: 30, H: 0.95, fov: 30, up: -0.14, x: 0.16, y: 0.3, push: 0.86, lantern: 0.8 },
  } },
  // The voice in the water: over Milo's shoulder to the pond, then from the water back to him, small with his small light
  34: { faces: { milo: [186, 206] }, shots: {
    0: [{ from: [172.9, 1.75, 220.6], look: [184, 2.7, 208.5], to: [173.8, 1.45, 219.5], lookTo: [185, 2.6, 207.5], fov: 40, focus: 'milo' },
      { at: 4.3, from: [189.4, 3.0, 203.6], look: [175, 1.0, 217.5], to: [187.6, 2.92, 205.4], lookTo: [175, 0.95, 217.5], fov: 27, flow: 'on', focus: 'milo', lantern: 0.35 }],
    1: { on: 'milo', yaw: 136, ang: 26, H: 0.72, fov: 28, up: -0.16, x: 0.1, y: 0.28, push: 0.9, lantern: 0.55, mood: { milo: 'fear' } },
    2: { from: [178.6, 1.9, 213.6], look: POND, to: [181.2, 2.35, 211], lookTo: [187, 2.4, 205], fov: 36, flow: 'on' },
  } },
  // The pack in the ravine: they come through the gate, the two see them, and the way that is left
  rudel: { faces: { hero: [204, 351], milo: [204, 351] }, shots: {
    0: { from: [197.6, 0.62, 358.0], look: [204.4, 0.95, 350], to: [196.4, 0.6, 359.4], lookTo: [203.8, 0.95, 351], fov: 30, flow: 'on' },
    1: { on: 'hero', yaw: 125, ang: 26, H: 0.6, fov: 28, up: -0.12, x: 0.2, y: 0.3, push: 0.92, mood: { hero: 'urgent', milo: 'fear' } },
    2: { from: [158, 5.2, 382], look: [138, 2, 408], to: [150, 4.6, 388.5], lookTo: [128, 1.6, 430], fov: 46, flow: 'on' },
  } },
};

/** Single lines of dialogue boxes with a picture of their own: step → { lines: { index: shot } }. Voices without a body are seen only here. */
export const TALKS = {
  // Milo begins: his face, not his cloak
  3: { lines: { 0: [{ on: 'milo', of: 'hero', cutTurn: true, ang: 36, H: 0.86, fov: 30, up: -0.06, x: -0.12, y: 0.3, push: 0.94, talk: true }] } },
  15: { lines: { 0: [{ on: 'milo', of: 'hero', cutTurn: true, ang: 36, H: 0.86, fov: 30, up: -0.06, x: -0.12, y: 0.3, push: 0.94, talk: true }] } },
  55: { lines: { 0: [{ on: 'milo', of: 'hero', cutTurn: true, ang: 36, H: 0.86, fov: 30, up: -0.06, x: -0.12, y: 0.3, push: 0.94, talk: true }] } },
  68: { lines: { 0: [{ on: 'milo', of: 'hero', cutTurn: true, ang: 36, H: 0.86, fov: 30, up: -0.06, x: -0.12, y: 0.3, push: 0.94, talk: true }] } },
  // Three times the forest speaks out of an old tree: the tree, then whoever listens
  7: { faces: { milo: [149, 106], hero: [149, 106] }, lines: { 0: [{ from: [158.5, 1.1, 100], look: [149, 5.2, 106], to: [157.4, 1.1, 100.8], lookTo: [149, 6, 106], fov: 50, flow: 'on' }, { at: 3.2, on: 'milo', turn: -30, ang: 0, H: 0.72, fov: 28, up: -0.1, x: 0.12, y: 0.3, push: 0.92, mood: { milo: 'awe' } }] } },
  18: { faces: { milo: [89, 172], hero: [89, 172] }, lines: { 0: [{ from: [98.5, 1.1, 164.5], look: [89, 4.4, 172], to: [97.6, 1.1, 165.3], lookTo: [89, 5.2, 172], fov: 50, flow: 'on' }, { at: 3.2, on: 'milo', turn: -30, ang: 0, H: 0.72, fov: 28, up: -0.1, x: 0.12, y: 0.3, push: 0.92, mood: { milo: 'tender' } }] } },
  28: { faces: { milo: [168, 210], hero: [168, 210] }, lines: {
    0: [{ from: [174.6, 1.0, 219], look: [168, 4, 210], to: [174, 1.05, 218], lookTo: [168, 4.6, 210], fov: 50, flow: 'on' }, { at: 2.6, on: 'milo', turn: 26, ang: 0, H: 0.76, fov: 28, up: -0.1, x: 0.1, y: 0.3, push: 0.94, mood: { milo: 'grief' } }],
    2: { on: 'milo', of: 'hero', ang: 34, H: 0.72, fov: 28, up: -0.02, x: -0.08, y: 0.28, push: 0.94, talk: true },
    4: { on: 'milo', turn: 24, ang: 0, H: 0.62, fov: 28, up: -0.06, x: 0.08, y: 0.28, push: 0.94 },
  } },
  61: { faces: { milo: [205, 329], hero: [205, 329] }, lines: { 0: { on: 'milo', turn: 30, ang: 0, H: 1.0, fov: 30, up: -0.1, x: 0.14, y: 0.32, push: 0.92, mood: { milo: 'grief' } } } },
  // The clearing: moon, flowers, bones – and who lies between them
  75: { lines: {
    0: [{ from: [187.0, 0.7, 549], look: [191.6, 1.25, 562], to: [187.8, 0.75, 551], lookTo: [191.8, 1.3, 562], fov: 32, flow: 'on' }, { at: 3.4, on: 'milo', of: 'hero', ang: 34, H: 0.86, fov: 30, up: -0.1, x: -0.12, y: 0.32, push: 0.94, talk: true }],
    1: [{ on: 'hero', of: 'grauzahn', ang: 26, H: 0.95, fov: 30, up: -0.06, x: 0.14, y: 0.32, push: 0.94 }, { at: 3.2, from: [187.4, 1.0, 551.5], look: [192, 1.5, 562], to: [188, 1.0, 553], lookTo: [192, 1.6, 562], fov: 32, flow: 'on' }],
  } },
  // Farewell: for a moment his eyes are brown again. He lies there until Milo is done (chapters.js, rest).
  77: { lines: {
    0: [{ on: 'grauzahn', lying: true, turn: 6, ang: 0, H: 0.56, fov: 28, up: 0.46, low: 0.35, x: 0.04, y: 0.3, push: 0.86 }, { at: 3.4, on: 'milo', of: 'grauzahn', ang: 32, H: 0.74, fov: 28, up: -0.12, x: 0.1, y: 0.3, push: 0.94, talk: true, mood: { milo: 'grief' } }],
    1: { on: 'milo', of: 'grauzahn', ang: 40, H: 0.95, fov: 30, up: 0.05, x: -0.12, y: 0.3, push: 0.95, talk: true, mood: { milo: 'tender' } },
  } },
};
