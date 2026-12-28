// The pictures of chapter 1 "Asche über Distelgrund": what every cutscene shot shows. Told in people, not in coordinates, so that it
// fits Kael, Sylwen and Hilka alike; director.js finds the place. Lines, lengths and order of the shots are those of the chapter.
// Key: step of the script → { line, side, faces, places, shots: { index: shot | [shot, …] } }; a list cuts one shot of the chapter into several.
//   line [a, b], side ±1   the camera stays on this side of the line from a to b (seen from above, +1: a looks at b, camera to his left)
//   faces { who: whom }     everybody turns to somebody when the scene begins; places { who: [x, z] } (at most a metre from the chapter's)
// A shot of people: on (whose eyes), of (partner), ang (degrees off the line between them), H (metres of picture height at his face: 0.6 close,
//   0.9 medium close, 1.4 waist, 2.2 whole), fov, up (metres above his eyes), x, y (where the eyes lie, −1…1), push (share of the distance
//   at the end), slide, lift (metres), over (metres beside the shoulder of `of`, camera behind him), two (second head to frame), at (second it begins)
// A shot of the land: from, to, look, lookTo ([x, metres above ground, z]), fov, fovTo.   flow 'on': the camera moves evenly and is still moving at the cut
//   instead of of: yaw (degrees, where ang starts) or turn (degrees from where he looks)
// Also: air (haze of this shot, see mood.js)
//   focus (who is sharp), key (strength of the soft light on the face), looks { who: whom }, faces, act { who: deed }, mood { who: name in speech.js }, lantern 0…1 (how high Milo holds it)

export const SCENES = {
  // The road: the valley under the ash
  5: { shots: {
    0: [{ from: [82.8, 1.2, 137.2], look: [70.4, 8.4, 126], to: [81.4, 1.7, 139.2], lookTo: [70, 8.8, 126], fov: 50, flow: 'on', air: { fogDensity: 0.0125, mist: 0.9 } },
      { at: 3.0, from: [108, 15, 146], look: [172, 3, 232], to: [114, 13, 154], lookTo: [174, 3, 236], fov: 34, air: { fogDensity: 0.0052, mist: 0.5 } }],
  } },
  // Village from above; then the meeting on the road
  7: { line: ['milo', 'hero'], side: 1, faces: { milo: 'hero', hero: 'milo' }, shots: {
    0: { from: [158, 13.5, 207], look: [190, 4, 268], to: [164, 10, 219], lookTo: [203, 6, 290], fov: 42 },
    1: { on: 'milo', of: 'hero', ang: 24, H: 1.12, fov: 32, up: 0.1, x: 0.12, y: 0.32, push: 0.8, lantern: 0.75 },
    2: { on: 'hero', of: 'milo', ang: 30, H: 0.92, fov: 30, up: -0.22, x: -0.14, y: 0.34, push: 0.93, lantern: 0.9 },
    3: { on: 'milo', of: 'hero', two: 'hero', share: 0.45, ang: 78, H: 1.95, fov: 34, up: 0.1, x: 0, y: 0.14, push: 0.9, focus: 'milo', lantern: 0.3 },
    4: { on: 'hero', of: 'milo', ang: 20, H: 0.8, fov: 28, up: -0.14, x: -0.1, y: 0.27, push: 0.94 },
    5: { on: 'milo', of: 'hero', ang: 16, H: 0.7, fov: 28, up: 0.08, x: 0.1, y: 0.3, push: 0.86 },
  } },
  // Lamp house: the farewell. The bowl burns on the camera's side of the line, so it lights the faces.
  37: { line: ['milo', 'veit'], side: -1, faces: { milo: 'veit', veit: 'milo', hero: 'veit' }, shots: {
    0: [{ from: [189.5, 2.6, 282], look: [203, 0.7, 290.4], to: [191.8, 2.0, 284.2], lookTo: [203, 0.6, 290.4], fov: 36 }, { at: 2.7, on: 'veit', of: 'milo', ang: 30, H: 1.0, fov: 30, up: -0.12, x: 0.14, y: 0.28, push: 0.95 }],
    1: [{ on: 'veit', of: 'milo', ang: 62, H: 1.5, fov: 32, up: -0.05, x: -0.42, y: 0.24, push: 0.95 }, { at: 5.6, on: 'milo', of: 'veit', ang: 26, H: 0.78, fov: 28, up: -0.2, x: 0.12, y: 0.3, push: 0.93 }],
    2: { on: 'milo', of: 'veit', ang: 34, H: 0.95, fov: 30, up: -0.2, x: 0.14, y: 0.32, push: 0.95 },
    3: [{ on: 'veit', of: 'milo', ang: 28, H: 0.92, fov: 30, up: -0.1, x: 0.14, y: 0.28, push: 0.92 }, { at: 5.9, on: 'milo', of: 'veit', ang: 22, H: 0.7, fov: 28, up: -0.2, x: 0.1, y: 0.3, push: 0.95 }],
    4: { on: 'milo', of: 'veit', ang: 34, H: 0.95, fov: 30, up: -0.2, x: 0.14, y: 0.32, push: 0.96 },
    5: { on: 'veit', of: 'milo', ang: 20, H: 0.66, fov: 28, up: -0.06, x: 0.08, y: 0.24, push: 0.97 },
  } },
  40: { line: ['milo', 'veit'], side: -1, faces: { milo: 'veit', veit: 'milo', hero: 'milo' }, shots: {
    0: { on: 'milo', of: 'veit', ang: 34, H: 1.0, fov: 30, up: -0.3, x: 0.08, y: 0.26, push: 0.8, lantern: 0.6 },
    1: [{ on: 'veit', of: 'milo', ang: 30, H: 1.05, fov: 30, up: -0.1, x: 0.14, y: 0.28, push: 0.95 }, { at: 4.95, on: 'veit', of: 'milo', ang: 58, H: 1.3, fov: 32, up: -0.04, x: -0.36, y: 0.24, push: 0.94 }, { at: 8.5, on: 'milo', of: 'veit', ang: 24, H: 0.72, fov: 28, up: -0.2, x: 0.1, y: 0.28, push: 0.97 }],
    2: { on: 'milo', of: 'veit', ang: 26, H: 0.74, fov: 28, up: -0.2, x: 0.12, y: 0.3, push: 0.96 },
    3: { on: 'veit', of: 'milo', ang: 24, H: 0.84, fov: 30, up: -0.1, x: 0.12, y: 0.28, push: 0.92 },
    4: { on: 'milo', of: 'veit', ang: 18, H: 0.62, fov: 28, up: -0.2, x: 0.08, y: 0.28, push: 0.9 },
    5: { on: 'veit', of: 'milo', ang: 26, H: 0.74, fov: 28, up: -0.08, x: 0.12, y: 0.26, push: 1.12 },
  } },
  // The last fire of the village; one and the same picture before and after
  63: { shots: { 0: { from: [197.3, 1.4, 287.9], look: [204.2, 2.7, 291.6], to: [198.5, 1.2, 288.4], lookTo: [204.1, 2.5, 291.8], fov: 48, flow: 'on' } } },
  // The orchard: a light has gone out
  65: { line: ['milo', 'hero'], side: 1, faces: { hero: 'milo' }, shots: {
    0: { from: [198.5, 1.2, 288.4], look: [204.1, 2.5, 291.8], to: [198.9, 1.15, 288.6], lookTo: [204.1, 2.45, 291.9], fov: 48, live: 0.6, air: { exposure: 1.12, sunIntensity: 1.1, ambientIntensity: 1.0, fogDensity: 0.0105 } },
    1: [{ from: [108.3, 1.7, 397.1], look: [150, -3, 352], to: [107.4, 3.0, 397.9], lookTo: [150, -4.5, 352], fov: 34, faces: { hero: 137, milo: 137 } }, { at: 2.3, on: 'milo', yaw: 137, ang: 30, H: 0.86, fov: 28, up: -0.3, x: 0.08, y: 0.22, push: 0.94 }],
    2: { faces: { milo: 'hero' }, on: 'hero', of: 'milo', ang: 30, H: 0.9, fov: 30, up: -0.1, x: 0.12, y: 0.3, push: 0.95 },
    3: { mood: { milo: 'grief' }, on: 'milo', of: 'hero', ang: 44, H: 0.72, fov: 28, up: 0.0, x: -0.1, y: 0.3, push: 0.95 },
    4: [{ on: 'milo', of: 'hero', ang: 36, H: 0.66, fov: 28, up: 0.02, x: -0.08, y: 0.26, push: 0.97 }, { at: 2.35, on: 'milo', of: 'hero', two: 'hero', share: 0.45, ang: 74, H: 2.1, fov: 34, up: 0.05, x: 0, y: 0.06, push: 0.96, focus: 'milo', act: { milo: 'weep' } }],
    5: { on: 'hero', of: 'milo', ang: 26, H: 0.8, fov: 28, up: -0.1, x: 0.1, y: 0.32, push: 0.93 },
    6: { act: { milo: null }, on: 'milo', of: 'hero', ang: 36, H: 0.72, fov: 28, up: 0.02, x: -0.06, y: 0.28, push: 0.9 },
  } },
  // Milo is lifted to the bowl of the great fire while this shot begins (speech.js, liftUp): two seconds of it, then the glow leaps up to the bowl, then the fire
  84: { shots: {
    0: [{ on: 'hero', turn: 82, ang: 0, H: 3.0, fov: 36, up: 0.15, x: 0.06, y: -0.04, push: 0.93, focus: 'milo', key: 0.8 }, { at: 1.7, on: 'hero', turn: 82, ang: 0, H: 10.5, fov: 50, up: 0, x: 0.12, y: -0.62, push: 0.97, focus: 'milo' }, { at: 3.0, from: [160.5, 1.3, 451], look: [172, 5.4, 462], to: [153.5, 2.0, 444.5], lookTo: [172, 7.6, 462], fov: 44 }],
  } },
  94: { shots: { 0: { from: [166.5, 2.6, 222.5], look: [180.5, 0.6, 246], to: [167.4, 4.6, 222], lookTo: [180.5, 0.6, 250], fov: 42 } } },
  100: { line: ['henna', 'milo'], side: 1, faces: { henna: 'milo', milo: 'henna', grete: 'milo', jost: 'milo', hero: 'milo' }, places: { grete: [160.7, 452.3], jost: [165.6, 448.4] }, shots: {
    0: { on: 'henna', of: 'milo', ang: 30, H: 1.1, fov: 30, up: -0.1, x: -0.12, y: 0.32, push: 0.9 },
    1: [{ on: 'henna', of: 'milo', ang: 26, H: 0.9, fov: 30, up: -0.08, x: -0.12, y: 0.32, push: 0.94 }, { at: 3.9, from: [168.8, 2.2, 457.2], look: [162.9, 1.0, 450.4], to: [168.3, 2.1, 456.6], lookTo: [162.9, 1.0, 450.4], fov: 32 },
      { at: 6.35, on: 'henna', of: 'milo', ang: 22, H: 0.7, fov: 28, up: -0.06, x: -0.1, y: 0.3, push: 0.95 }, { at: 11, on: 'milo', of: 'henna', ang: 24, H: 0.72, fov: 28, up: 0.03, x: 0.1, y: 0.28, push: 0.9 }],
    2: [{ on: 'milo', of: 'henna', ang: 14, H: 2.0, fov: 34, up: 0.25, x: 0, y: 0.2, push: 0.94 }, { at: 3.35, on: 'milo', of: 'henna', ang: 24, H: 0.7, fov: 28, up: 0.03, x: 0.1, y: 0.28, push: 0.92 }],
  } },
  109: { line: ['milo', 'henna'], side: 1, faces: { henna: 'milo', milo: 'henna', hero: 'henna' }, places: { milo: [166.9, 543.95] }, shots: {
    0: [{ on: 'henna', of: 'milo', ang: 32, H: 1.15, fov: 30, up: -0.08, x: 0.1, y: 0.4, push: 0.95 }, { at: 4.5, on: 'milo', of: 'henna', two: 'henna', ang: 66, H: 1.7, fov: 32, up: 0.1, x: 0, y: 0.3, push: 0.92, focus: 'henna' }],
  } },
  111: { line: ['milo', 'henna'], side: 1, faces: { henna: 'milo', milo: 'henna', hero: 'milo' }, places: { milo: [166.9, 543.95] }, shots: {
    0: { on: 'milo', of: 'henna', ang: 30, H: 1.0, fov: 30, up: 0.05, x: 0.08, y: 0.34, push: 0.93 },
    1: { on: 'henna', of: 'milo', ang: 24, H: 0.7, fov: 28, up: -0.06, x: 0.08, y: 0.3, push: 0.96 },
  } },
  113: { line: ['milo', 'henna'], side: 1, faces: { henna: 'milo', milo: 'henna', hero: 'milo' }, places: { milo: [166.9, 543.95] }, shots: {
    0: { on: 'milo', of: 'henna', ang: 24, H: 0.8, fov: 28, up: 0.02, x: 0.08, y: 0.24, push: 0.95 },
    1: { on: 'milo', of: 'henna', two: 'henna', ang: 70, H: 1.7, fov: 32, up: 0.08, x: 0, y: 0.3, push: 0.92, focus: 'henna' },
  } },
};

/** Dialogue boxes: step → { lines: { index: shot } }; without an entry director.js frames whoever speaks. */
export const TALKS = {
  31: { lines: { 1: { on: 'milo', of: 'henna', two: 'hero', share: 0.45, ang: 28, H: 2.15, fov: 34, up: -0.1, x: 0, y: 0.44, push: 0.95, focus: 'milo', talk: true } } },        // "Die Hilfe."
};
