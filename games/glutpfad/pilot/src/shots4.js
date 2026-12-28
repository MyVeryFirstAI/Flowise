// The pictures of chapter 4 "Der Räuberpass": what every cutscene shot shows. Same language as shots.js (explained there).
// Key: step of the script, or the name of the trigger whose run list holds the scene.
export const SCENES = {
  // The heath: the wind owns everything
  0: { shots: { 0: { from: [202, 8.5, 28], look: [181, 5, 80], to: [196.5, 4.6, 37], lookTo: [165, 4.5, 92], fov: 46, flow: 'on' } } },
  // Out of the pen
  21: { line: ['hero', 'gerda'], side: 1, faces: { hero: 'gerda', milo: 'gerda', gerda: 'hero', faehrtensucher: 'hero' }, shots: {
    0: { on: 'gerda', of: 'hero', ang: 30, H: 1.05, fov: 30, up: -0.06, x: 0.12, y: 0.3, push: 0.94 },
  } },
  // Two bandits, no plan, and something behind the travellers
  39: { line: ['hero', 'tamme'], side: -1, faces: { hero: 'tamme', milo: 'tamme', tamme: 'hero', hanne: 'hero' }, shots: {
    0: { on: 'tamme', of: 'hero', two: 'hanne', share: 0.4, ang: 22, H: 1.5, fov: 32, up: -0.1, x: 0, y: 0.24, push: 0.9, focus: 'tamme' },
    1: { on: 'hanne', of: 'hero', ang: 26, H: 0.8, fov: 28, up: -0.06, x: 0.12, y: 0.28, push: 0.93, mood: { hanne: 'fear' } },
  } },
  // Four tents, one of them a tablecloth
  53: { faces: { milo: [152, 414], hero: [152, 414] }, shots: {
    0: { from: [170, 6.8, 392], look: [154, 1.6, 412], to: [166, 5.4, 397], lookTo: [152, 1, 414], fov: 40, flow: 'on' },
    1: { from: [161.5, 2.0, 405.5], look: [152, 1, 414], to: [158, 1.6, 408.4], lookTo: [151.4, 0.9, 414.4], fov: 32, flow: 'on' },
  } },
  // The night at the pass shrine: a flame as small as a thumb between two people
  104: { line: ['milo', 'hero'], side: 1, faces: { hero: 'milo' }, shots: {
    0: { on: 'milo', of: 'hero', two: 'hero', share: 0.42, ang: 66, H: 1.9, fov: 32, up: 0.0, x: 0, y: 0.12, push: 0.9, focus: 'milo' },
    1: { on: 'milo', of: 'hero', ang: 26, H: 0.66, fov: 28, up: -0.08, x: 0.1, y: 0.28, push: 0.94, mood: { milo: 'grief' } },
    2: { on: 'hero', of: 'milo', ang: 30, H: 0.8, fov: 28, up: -0.08, x: -0.12, y: 0.28, push: 0.95, mood: { hero: 'tender' } },
  } },
  105: { line: ['milo', 'hero'], side: 1, faces: { hero: 'milo' }, shots: {
    0: [{ on: 'milo', of: 'hero', ang: 34, H: 0.82, fov: 28, up: -0.08, x: 0.12, y: 0.28, push: 0.95, mood: { milo: 'grief' } }, { at: 5.8, on: 'milo', of: 'hero', ang: 18, H: 0.6, fov: 28, up: -0.06, x: 0.08, y: 0.27, push: 0.94, mood: { milo: 'grief' } }],
    1: { on: 'hero', of: 'milo', ang: 24, H: 0.72, fov: 28, up: -0.06, x: -0.1, y: 0.28, push: 0.93, mood: { hero: 'tender' } },
  } },
  106: { line: ['milo', 'hero'], side: 1, faces: { hero: 'milo' }, shots: {
    0: { on: 'hero', of: 'milo', ang: 24, H: 0.72, fov: 28, up: -0.06, x: -0.1, y: 0.28, push: 0.98 },
    1: { on: 'milo', of: 'hero', two: 'hero', share: 0.45, ang: 72, H: 1.8, fov: 32, up: 0.0, x: 0, y: 0.12, push: 0.95, focus: 'hero' },
    2: { on: 'milo', of: 'hero', ang: 24, H: 0.62, fov: 28, up: -0.06, x: 0.1, y: 0.28, push: 0.95, mood: { milo: 'tender' } },
    3: { on: 'milo', of: 'hero', two: 'hero', share: 0.5, ang: 74, H: 2.1, fov: 34, up: 0.1, x: 0, y: 0.1, push: 1.08, focus: 'milo' },
  } },
  // Morning: the mountain in the north
  121: { shots: { 0: { from: [232, 4.6, 598], look: [214, 3, 640], to: [226, 6.4, 612], lookTo: [196, 9, 680], fov: 44, flow: 'on' } } },
  // They come out of the dusk
  fahle: { faces: { hero: [246, 304], milo: [246, 304] }, shots: {
    0: { from: [239.6, 0.7, 316], look: [246.5, 1.0, 304], to: [238.8, 0.72, 318.6], lookTo: [244, 0.95, 308], fov: 32, flow: 'on' },
    1: { on: 'hanne', yaw: 150, ang: 0, H: 0.8, fov: 28, up: -0.08, x: 0.12, y: 0.28, push: 0.94, mood: { hanne: 'urgent' } },
  } },
};

/** Single lines of dialogue boxes with a picture of their own: step → { lines: { index: shot } }. */
export const TALKS = {
  2: { lines: { 0: { on: 'milo', of: 'hero', cutTurn: true, ang: 36, H: 0.86, fov: 30, up: -0.06, x: -0.12, y: 0.3, push: 0.94, talk: true } } },
  9: { lines: { 0: { on: 'rupp', of: 'hero', ang: 28, H: 0.95, fov: 30, up: 0.0, x: 0.12, y: 0.3, push: 0.92, mood: { rupp: 'fear' } } } },
  70: { lines: { 0: { on: 'varga', of: 'hero', ang: 24, H: 1.1, fov: 30, up: -0.14, x: 0.12, y: 0.28, push: 0.88 } } },
  84: { lines: { 0: { on: 'varga', of: 'hero', ang: 30, H: 0.8, fov: 28, up: -0.06, x: 0.12, y: 0.28, push: 0.94, mood: { varga: 'tired' } } } },
  114: { lines: { 0: { on: 'milo', of: 'hero', ang: 28, H: 0.72, fov: 28, up: -0.06, x: -0.1, y: 0.28, push: 0.95, mood: { milo: 'tired' } } } },
};
