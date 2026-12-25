// Original generative score: tracks are data (mode, tempo, chords, layers), a step sequencer turns them into
// scheduled voices. Melodies grow from short motifs with seeded variation, so no piece loops note for note.
import { clamp01, lerp, makeRng } from '../core/util.js';
import { EMBER_MOTIF, mtof } from './sfx.js';

const SCALES = {
  ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11], dusk: [0, 1, 4, 5, 7, 8, 10],
};

// Sustained ensemble presets (see kit.sustain).
const SUSTAIN = {
  pad: { wave: 'sawtooth', n: 2, det: 9, cutoff: 900, a: 1.4, r: 2.0 },
  warm: { wave: 'triangle', n: 2, det: 7, cutoff: 1500, a: 1.0, r: 1.8 },
  drone: { wave: 'sawtooth', n: 2, det: 6, cutoff: 240, a: 2.2, r: 2.8 },
  murk: { wave: 'sawtooth', n: 2, det: 24, cutoff: 190, a: 2.5, r: 3.0 },
  strings: { wave: 'sawtooth', n: 2, det: 10, cutoff: 2000, a: 0.7, r: 1.2 },
  tremolo: { wave: 'sawtooth', n: 2, det: 8, cutoff: 2600, a: 0.5, r: 0.9, trem: [9.5, 0.6] },
  choirAh: { wave: 'sawtooth', n: 2, det: 12, formants: [[720, 5, 1], [1180, 6, 0.5], [2700, 7, 0.14]], a: 0.9, r: 1.5 },
  choirOo: { wave: 'sawtooth', n: 2, det: 12, formants: [[360, 5, 1], [760, 6, 0.38], [2400, 7, 0.06]], a: 1.1, r: 1.7 },
  brass: { wave: 'sawtooth', n: 2, det: 5, cutoff: 420, cutoff1: 1500, a: 0.09, r: 0.35 },
  stab: { wave: 'sawtooth', n: 2, det: 6, cutoff: 500, cutoff1: 2300, a: 0.025, r: 0.22 },
};

// Motifs: [scale degree relative to the chord tone they start on, length in beats]. All original figures.
const M = {
  ember: EMBER_MOTIF,
  sigh: [[4, 1.5], [3, 0.5], [2, 1], [0, 3]],
  fall: [[2, 1], [1, 1], [0, 2], [-1, 1], [0, 3]],
  rise: [[0, 1], [1, 1], [2, 1], [4, 3]],
  call: [[0, 0.5], [2, 0.5], [4, 2], [3, 1], [2, 2]],
  turn: [[2, 1], [3, 0.5], [2, 0.5], [1, 1], [0, 3]],
  eerie: [[0, 2], [1, 1], [0, 3]],
  hollow: [[4, 3], [5, 1], [4, 2], [2, 2]],
  drift: [[0, 3], [2, 1], [1, 4]],
  lull: [[2, 1], [4, 1], [2, 1], [1, 1], [0, 2]],
  glint: [[4, 0.5], [5, 0.5], [7, 1], [4, 2]],
  dance1: [[0, 1], [2, 0.5], [4, 0.5], [5, 1], [4, 1], [2, 0.5], [1, 0.5], [0, 1]],
  dance2: [[4, 1.5], [5, 0.5], [4, 1], [2, 1], [1, 1], [2, 1]],
  jig1: [[0, 2 / 3], [1, 1 / 3], [2, 2 / 3], [4, 1 / 3], [3, 2 / 3], [2, 1 / 3], [1, 1]],
  jig2: [[4, 1 / 3], [5, 1 / 3], [4, 1 / 3], [2, 2 / 3], [1, 1 / 3], [0, 1], [1, 1 / 3], [2, 1 / 3], [1, 1 / 3]],
  omen1: [[0, 2], [1, 1], [0, 1], [-2, 2], [-1, 2]],
  omen2: [[4, 1], [5, 1], [4, 2], [1, 2], [0, 2]],
  urgent1: [[0, 0.5], [0, 0.25], [1, 0.25], [2, 1], [1, 0.5], [0, 0.5], [-1, 1]],
  urgent2: [[4, 0.75], [3, 0.25], [2, 0.5], [1, 0.5], [0, 2]],
  cold: [[4, 2], [5, 1], [4, 1], [2, 4]],
};

const TRACK_LEVEL = 0.4;               // headroom for the summed layers of a track
const MAJ = [0, 3, 0, 4, 5, 3, 4, 0];   // I IV I V vi IV V I — shared by the bright pieces

/**
 * Track definitions. bpm counts beats of `spb` steps; `bar` = steps per bar. Chords: degree | [degree, bars, quality].
 * Layer kinds: chord (sustained), stab (rhythmic chord), arp (chord-tone pattern), mel (motif melody), drum.
 * Layers with `combat:true` only sound with setIntensity > 0; `combatLevel` scales the automatic ones on sparse tracks.
 */
export const TRACKS = {
  title: {
    bpm: 58, spb: 2, bar: 8, root: 50, scale: 'aeolian', bright: 3000, rev: 0.55, gain: 1.01,
    sections: [
      { prog: [0, 5, 2, 6, 0, 5, 3, [4, 1, 'maj']], theme: true, mute: ['choir'] },
      { scale: 'ionian', prog: [0, 3, 0, 4, 5, 3, [4, 1, 'sus'], 0], theme: true },
    ],
    layers: [
      { kind: 'chord', inst: 'drone', oct: -1, tones: [0, 4], pedal: true, vol: 0.19 },
      { kind: 'chord', inst: 'strings', oct: 0, vol: 0.11 },
      { id: 'choir', kind: 'chord', inst: 'choirAh', oct: 1, vol: 0.15 },
      { kind: 'arp', inst: 'harp', every: 2, pat: [0, 2, 4, 2, 3, 2, 4, 1], oct: 1, vol: 0.58, skip: 0.1 },
      { kind: 'mel', inst: 'bowed', oct: 1, vol: 0.47, motifs: [M.ember, M.sigh, M.turn, M.rise], phrase: 2, rest: 0.25, theme: 0.3 },
      { kind: 'drum', pat: { timp: 'x...............' }, vol: 0.5 },
    ],
  },
  village: {
    bpm: 92, spb: 2, bar: 6, root: 55, scale: 'mixolydian', bright: 4200, rev: 0.35, gain: 1.19,
    sections: [{ prog: [0, 6, 3, 0, 0, 3, 6, 0] }, { prog: [3, 0, 6, 0, 3, 0, [4, 1, 'min'], 0] }],
    layers: [
      { kind: 'chord', inst: 'warm', oct: 0, vol: 0.14 },
      { kind: 'arp', inst: 'lute', every: 1, pat: [0, 2, 3, 4, 3, 2], oct: 0, vol: 0.98, skip: 0.08 },
      { kind: 'arp', inst: 'bass', every: 6, pat: [0], oct: -1, vol: 0.89 },
      { kind: 'mel', inst: 'flute', oct: 1, vol: 0.75, motifs: [M.dance1, M.dance2, M.lull], phrase: 4, rest: 0.2 },
      { kind: 'drum', pat: { frame: 'x..-.o' }, vol: 0.3 },
    ],
  },
  forest: {
    bpm: 50, spb: 2, bar: 8, root: 45, scale: 'phrygian', bright: 2400, rev: 0.7, gain: 0.87,
    sections: [{ prog: [[0, 2], [1, 2], [0, 2], [5, 1], [1, 1]] }],
    layers: [
      { kind: 'chord', inst: 'drone', oct: -1, tones: [0, 4], pedal: true, vol: 0.11 },
      { kind: 'chord', inst: 'choirOo', oct: 1, tones: [0, 4], vol: 0.08 },
      { kind: 'arp', inst: 'bell', every: 3, pat: [0, 4, 2, 3, 1, 4, 0, 2, 5], oct: 2, vol: 1.98, skip: 0.55 },
      { kind: 'mel', inst: 'bowed', thin: true, oct: 1, vol: 0.88, motifs: [M.eerie, M.drift, M.sigh], phrase: 2, rest: 0.3 },
    ],
  },
  marsh: {
    bpm: 44, spb: 2, bar: 8, root: 48, scale: 'phrygian', bright: 1500, rev: 0.5, gain: 1.16,
    sections: [{ prog: [[0, 2], [1, 2], [0, 2], [6, 2]] }],
    layers: [
      { kind: 'chord', inst: 'murk', oct: -1, tones: [0, 4], pedal: true, vol: 0.22 },
      { kind: 'chord', inst: 'pad', oct: 0, tones: [0, 2], vol: 0.15 },
      { kind: 'arp', inst: 'lute', every: 4, pat: [0, 2, 1, 4, 0, 3], oct: 0, vol: 1.58, skip: 0.45 },
      { kind: 'mel', inst: 'reed', oct: 0, vol: 1.29, motifs: [M.drift, M.eerie, M.fall], phrase: 2, rest: 0.3 },
      { kind: 'drum', pat: { taiko: 'o...............................' }, vol: 0.7 },
    ],
  },
  highland: {
    bpm: 60, spb: 3, bar: 6, root: 50, scale: 'mixolydian', bright: 5000, rev: 0.4, gain: 0.9,
    sections: [{ prog: [[0, 2, 'open'], 6, [0, 1, 'open'], [0, 1, 'open'], 3, 6, [0, 1, 'open']] }],
    layers: [
      { kind: 'chord', inst: 'drone', oct: -1, tones: [0, 4], pedal: true, vol: 0.19 },
      { kind: 'chord', inst: 'strings', oct: 1, tones: [0, 4], vol: 0.1 },
      { kind: 'arp', inst: 'lute', every: 1, pat: [0, 2, 1, 2, 1, 2], oct: 0, vol: 1.11, skip: 0.12 },
      { kind: 'mel', inst: 'bowed', oct: 1, vol: 1.18, motifs: [M.jig1, M.jig2, M.call], phrase: 4, rest: 0.2 },
      { kind: 'drum', pat: { frame: 'x..x.o' }, vol: 0.4 },
    ],
  },
  mine: {
    bpm: 60, spb: 2, bar: 8, root: 49, scale: 'aeolian', bright: 2600, rev: 0.8, gain: 1.14,
    sections: [{ prog: [[0, 2], [5, 2], [0, 2], [3, 2]] }],
    layers: [
      { kind: 'chord', inst: 'drone', oct: -1, tones: [0, 4], pedal: true, vol: 0.15 },
      { kind: 'chord', inst: 'choirOo', oct: 0, tones: [0, 4], vol: 0.15 },
      { kind: 'arp', inst: 'bell', every: 2, pat: [0, 4, 3, 2, 4, 0, 1], oct: 1, vol: 0.36, skip: 0.4 },
      { kind: 'mel', inst: 'bowed', oct: 0, vol: 0.39, motifs: [M.hollow, M.fall, M.drift], phrase: 2, rest: 0.35 },
      { kind: 'drum', pat: { anvil: 'x...........o...................', taiko: 'o...............' }, vol: 0.4 },
    ],
  },
  mountain: {
    bpm: 76, spb: 2, bar: 8, root: 54, scale: 'harmonic', bright: 3800, rev: 0.5, gain: 0.89,
    sections: [{ prog: [0, 5, 3, [4, 1, 'maj'], 0, 2, 5, [4, 1, 'maj']] }],
    layers: [
      { kind: 'chord', inst: 'drone', oct: -1, tones: [0], vol: 0.2 },
      { kind: 'chord', inst: 'tremolo', oct: 1, vol: 0.12 },
      { kind: 'arp', inst: 'ost', every: 2, pat: [0, 0, 1, 0], oct: -1, vol: 1.17 },
      { kind: 'mel', inst: 'bowed', oct: 1, vol: 0.78, motifs: [M.cold, M.sigh, M.rise], phrase: 4, rest: 0.3 },
      { kind: 'drum', pat: { timp: 'x.............o.' }, vol: 0.4 },
    ],
  },
  ruins: {
    bpm: 52, spb: 2, bar: 8, root: 47, scale: 'aeolian', bright: 2600, rev: 0.7, gain: 0.96,
    sections: [{ prog: [0, 5, 2, 6, 0, 3, 5, 4] }],
    layers: [
      { kind: 'chord', inst: 'choirOo', oct: 1, vol: 0.11 },
      { kind: 'chord', inst: 'warm', oct: 0, vol: 0.14 },
      { kind: 'arp', inst: 'harp', every: 2, pat: [0, 2, 4, 3, 2, 4, 2, 1], oct: 1, vol: 0.64, skip: 0.3 },
      { kind: 'mel', inst: 'bowed', oct: 0, bright: 1.3, vol: 0.56, motifs: [M.sigh, M.fall, M.hollow], phrase: 2, rest: 0.25 },
    ],
  },
  grove: {
    bpm: 66, spb: 2, bar: 8, root: 52, scale: 'lydian', bright: 8000, rev: 0.7, gain: 0.84,
    sections: [{ prog: [0, 1, 0, 4, 5, 1, 4, 0] }],
    layers: [
      { kind: 'chord', inst: 'choirAh', oct: 1, vol: 0.16 },
      { kind: 'chord', inst: 'warm', oct: 0, vol: 0.12 },
      { kind: 'arp', inst: 'bell', every: 1, pat: [0, 2, 4, 5, 4, 2, 3, 2], oct: 2, vol: 0.29, skip: 0.25 },
      { kind: 'arp', inst: 'harp', every: 2, pat: [0, 2, 1, 2], oct: 0, vol: 0.53 },
      { kind: 'mel', inst: 'flute', oct: 2, vol: 0.5, motifs: [M.glint, M.lull, M.rise], phrase: 4, rest: 0.3 },
    ],
  },
  waste: {
    bpm: 42, spb: 2, bar: 8, root: 46, scale: 'phrygian', bright: 2000, rev: 0.6, gain: 0.96, combatLevel: 0.85,
    sections: [{ prog: [[0, 3], [1, 1], [0, 3], [5, 1]] }],
    layers: [
      { kind: 'chord', inst: 'drone', oct: -1, tones: [0, 4], pedal: true, vol: 0.19 },
      { kind: 'chord', inst: 'tremolo', oct: 2, tones: [4], vol: 0.06 },
      { kind: 'mel', inst: 'bowed', thin: true, oct: 1, vol: 1.07, motifs: [M.drift, M.cold, M.eerie], phrase: 2, rest: 0.35 },
      { kind: 'drum', pat: { taiko: 'o...............................' }, vol: 0.7 },
    ],
  },
  citadel: {
    bpm: 100, spb: 2, bar: 8, root: 48, scale: 'dusk', bright: 3200, rev: 0.45, gain: 0.81,
    sections: [{ prog: [0, 1, 0, 6, 0, 1, 3, 0] }],
    layers: [
      { kind: 'chord', inst: 'drone', oct: -1, tones: [0, 4], vol: 0.21 },
      { kind: 'chord', inst: 'brass', oct: 0, vol: 0.14 },
      { kind: 'chord', inst: 'choirOo', oct: 1, tones: [0, 4], vol: 0.15 },
      { kind: 'arp', inst: 'ost', every: 1, pat: [0, 0, 2, 0, 0, 0, 1, 0], oct: -1, vol: 0.94 },
      { kind: 'mel', inst: 'brass', oct: 1, vol: 0.78, motifs: [M.omen1, M.omen2, M.cold], phrase: 4, rest: 0.35 },
      { kind: 'drum', pat: { taiko: 'x.....o.x...o...', frame: '..o...o...o.o.o.' }, vol: 0.4 },
      { kind: 'drum', combat: true, pat: { taiko: 'x..x..x.', rim: '.x.xx.xx' }, vol: 0.5 },
    ],
  },
  boss: {
    bpm: 138, spb: 4, bar: 16, root: 50, scale: 'harmonic', bright: 4200, rev: 0.35, gain: 0.98,
    sections: [{ prog: [0, 0, 5, [4, 1, 'maj'], 0, 3, 5, [4, 1, 'maj']] }, { prog: [3, 3, 0, 0, 5, 5, [4, 2, 'maj']] }],
    layers: [
      { kind: 'chord', inst: 'drone', oct: -1, tones: [0], vol: 0.18 },
      { kind: 'chord', inst: 'choirAh', oct: 1, vol: 0.2 },
      { kind: 'stab', inst: 'stab', oct: -1, tones: [0, 4, 7], pat: 'x.....x.....x...x.....x...x.x...', vol: 0.43 },
      { kind: 'arp', inst: 'ost', every: 1, pat: [0, 0, 2, 0, 0, 2, 0, 1, 0, 0, 2, 0, 3, 2, 1, 2], oct: 0, vol: 0.48 },
      { kind: 'mel', inst: 'brass', oct: 1, vol: 0.7, motifs: [M.urgent1, M.urgent2, M.omen2], phrase: 2, rest: 0.25 },
      { kind: 'drum', pat: { taiko: 'x..x..x.x..x..x.', frame: '..o...o...o.o-o-', timp: 'x...............................' }, vol: 0.5 },
      { kind: 'drum', combat: true, pat: { rim: '.-x-.-x-.-x-x-xx', tom: '............o.oo' }, vol: 0.45 },
    ],
  },
  finale: {
    bpm: 112, spb: 2, bar: 8, root: 50, scale: 'aeolian', bright: 4000, rev: 0.45, gain: 1.04,
    sections: [
      { prog: [0, 5, 2, 6], mute: ['choir', 'bells', 'drums', 'harp'] },
      { prog: [0, 5, 3, [4, 1, 'maj'], 0, 5, 3, [4, 1, 'maj']], mute: ['choir', 'bells', 'harp'] },
      { scale: 'ionian', prog: [0, 3, 0, 4, 5, 3, [4, 1, 'sus'], 4, 0, 3, 5, 3, 0, 4, [0, 2]], theme: true, mute: ['ost'] },
    ],
    layers: [
      { kind: 'chord', inst: 'drone', oct: -1, tones: [0, 4], vol: 0.19 },
      { kind: 'chord', inst: 'strings', oct: 0, vol: 0.13 },
      { kind: 'chord', inst: 'brass', oct: 0, tones: [0, 4], vol: 0.14 },
      { id: 'choir', kind: 'chord', inst: 'choirAh', oct: 1, vol: 0.17 },
      { id: 'ost', kind: 'arp', inst: 'ost', every: 1, pat: [0, 0, 2, 0, 1, 0, 2, 0], oct: -1, vol: 0.84 },
      { id: 'harp', kind: 'arp', inst: 'harp', every: 1, pat: [0, 2, 4, 5, 4, 2, 3, 2], oct: 1, vol: 0.36 },
      { id: 'bells', kind: 'arp', inst: 'bell', every: 4, pat: [4, 2, 5, 3], oct: 2, vol: 0.59 },
      { kind: 'mel', inst: 'bowed', oct: 1, vol: 0.69, motifs: [M.ember, M.rise, M.call, M.turn], phrase: 4, rest: 0.15, theme: 0.45 },
      { id: 'drums', kind: 'drum', pat: { taiko: 'x.....o.x...o.o.', frame: '..o.o...', timp: 'x...............................' }, vol: 0.45 },
    ],
  },
  camp: {
    bpm: 60, spb: 2, bar: 8, root: 55, scale: 'ionian', bright: 3600, rev: 0.45, gain: 1.19,
    sections: [{ prog: MAJ }],
    layers: [
      { kind: 'chord', inst: 'warm', oct: 0, vol: 0.12 },
      { kind: 'arp', inst: 'lute', every: 1, pat: [0, 2, 4, 5, 4, 2, 3, 2], oct: 0, vol: 0.95, skip: 0.1 },
      { kind: 'mel', inst: 'flute', oct: 1, vol: 0.66, motifs: [M.lull, M.turn, M.rise], phrase: 2, rest: 0.3 },
    ],
  },
  credits: {
    bpm: 80, spb: 2, bar: 8, root: 50, scale: 'ionian', bright: 5200, rev: 0.5, gain: 0.88,
    sections: [{ prog: MAJ, theme: true }, { prog: [5, 3, 0, 4, 5, 3, [4, 1, 'sus'], 4] }],
    layers: [
      { kind: 'chord', inst: 'strings', oct: 0, vol: 0.13 },
      { kind: 'chord', inst: 'choirAh', oct: 1, vol: 0.18 },
      { kind: 'arp', inst: 'harp', every: 1, pat: [0, 2, 4, 5, 4, 2, 3, 2], oct: 1, vol: 0.35 },
      { kind: 'arp', inst: 'bass', every: 4, pat: [0, 2], oct: -1, vol: 0.78 },
      { kind: 'mel', inst: 'bowed', oct: 1, vol: 0.67, motifs: [M.ember, M.call, M.turn, M.rise], phrase: 4, rest: 0.15, theme: 0.4 },
      { kind: 'mel', inst: 'flute', oct: 2, vol: 0.49, motifs: [M.glint, M.lull], phrase: 4, rest: 0.55 },
      { kind: 'drum', pat: { frame: 'x..ox.o.', timp: 'x...............................' }, vol: 0.34 },
    ],
  },
  sorrow: {
    bpm: 46, spb: 2, bar: 8, root: 45, scale: 'aeolian', bright: 2400, rev: 0.7, gain: 0.88,
    sections: [{ prog: [0, 5, 3, 0, 2, 6, 4, 0] }],
    layers: [
      { kind: 'chord', inst: 'warm', oct: 0, vol: 0.12 },
      { kind: 'chord', inst: 'choirOo', oct: 1, vol: 0.1 },
      { kind: 'arp', inst: 'harp', every: 4, pat: [0, 2, 4, 1], oct: 1, vol: 0.94, skip: 0.2 },
      { kind: 'mel', inst: 'bowed', oct: 1, vol: 0.45, motifs: [M.fall, M.sigh, M.turn], phrase: 2, rest: 0.15 },
    ],
  },
  hope: {
    bpm: 64, spb: 2, bar: 8, root: 50, scale: 'ionian', bright: 5000, rev: 0.6, gain: 0.88,
    sections: [{ prog: MAJ, theme: true }],
    layers: [
      { kind: 'chord', inst: 'strings', oct: 0, vol: 0.11 },
      { kind: 'chord', inst: 'choirAh', oct: 1, vol: 0.15 },
      { kind: 'arp', inst: 'harp', every: 1, pat: [0, 2, 4, 5, 4, 2, 3, 2], oct: 1, vol: 0.34 },
      { kind: 'arp', inst: 'bell', every: 8, pat: [4, 2, 5, 3], oct: 2, vol: 0.81, skip: 0.3 },
      { kind: 'mel', inst: 'bowed', oct: 1, vol: 0.64, motifs: [M.ember, M.rise, M.turn], phrase: 4, rest: 0.15, theme: 0.55 },
      { kind: 'drum', pat: { timp: 'x...............................' }, vol: 0.34 },
    ],
  },
};

/** Every playable track id (plus 'none' for silence). */
export const MUSIC_IDS = [...Object.keys(TRACKS), 'none'];

const COMBAT_DRUMS = { 6: { frame: 'x..x.o', taiko: 'x.....' }, 8: { frame: 'x..ox.o.', taiko: 'x.......' }, 16: { frame: 'x.....o.x...o.o.', taiko: 'x.......x.......' } };
const COMBAT_OST = { 6: [0, 0, 1, 0, 2, 1], 8: [0, 0, 1, 0, 0, 2, 1, 0], 16: [0, 0, 2, 0, 0, 2, 0, 1, 0, 0, 2, 0, 3, 2, 1, 2] };

/** Tracks without authored combat layers get a driving drum + low string ostinato, double-time on slow pieces. */
function withCombatLayers(def) {
  if (def.layers.some((l) => l.combat)) return def.layers;
  const sub = def.bpm * def.spb < 150 ? 2 : 1, level = def.combatLevel ?? 1;
  return [...def.layers,
    { kind: 'drum', combat: true, sub, pat: COMBAT_DRUMS[def.bar * sub] || COMBAT_DRUMS[def.bar], vol: 0.5 * level },
    { kind: 'arp', combat: true, sub, inst: 'ost', every: 1, pat: COMBAT_OST[def.bar * sub] || COMBAT_OST[def.bar], oct: -1, vol: 0.45 * level }];
}

function parseChord(c) {
  return typeof c === 'number' ? { d: c, bars: 1, q: null } : { d: c[0], bars: c[1] ?? 1, q: c[2] ?? null };
}

/** Scale degree → semitones above the track root; honours raised/lowered thirds of the sounding chord. */
function degSemi(deg, chord, scale) {
  const oct = Math.floor(deg / 7), k = deg - oct * 7;
  let semi = scale[k];
  if (chord.q === 'maj' || chord.q === 'min') {
    const cd = ((chord.d % 7) + 7) % 7;
    if ((((deg - chord.d) % 7) + 7) % 7 === 2) {
      const want = (scale[cd] + (chord.q === 'maj' ? 4 : 3)) % 12;
      semi += ((want - semi + 18) % 12) - 6;
    }
  }
  return semi + 12 * oct;
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Music system: crossfading track players, combat intensity layer and stingers.
 * @param {ReturnType<import('./sfx.js').createKit>} K
 * @param {AudioNode} out music bus
 */
export function createMusic(K, out) {
  const ctx = K.ctx;
  const reverb = K.reverb({ lines: 8, time: 2.8, damp: 3200 });
  const duck = K.gain(1);          // lowered while a stinger plays
  const stingBus = K.gain(0.42);
  const stingSend = K.gain(0.4);
  const reverbIn = K.filter('highpass', 220);     // keep drones and drums out of the reverb: no low-end mud
  reverbIn.connect(reverb.input);
  duck.connect(out); stingBus.connect(out); reverb.output.connect(out);
  stingBus.connect(stingSend); stingSend.connect(reverbIn);

  const players = [];
  let current = null, currentId = 'none';
  let intensity = 0, combatQuietAt = 0;
  let plays = 0;

  function note(inst, L, dest, t, f, dur, vel) {
    switch (inst) {
      case 'bowed': K.bowed(dest, t, f, dur, vel, L); break;
      case 'flute': K.flute(dest, t, f, dur, vel); break;
      case 'brass': K.brass(dest, t, f, dur, vel); break;
      case 'reed': K.tone(dest, t, { type: 'triangle', f, dur: dur + 0.2, shape: 'asr', a: 0.08, r: 0.22, vol: 0.3 * vel, vib: [4.4, 8], ft: 'lowpass', ff: f * 3 }); break;
      case 'harp': K.pluck(dest, t, f, vel, { decay: 1.8 }); break;
      case 'lute': K.pluck(dest, t, f, vel, { wave: 'sawtooth', decay: 0.9, bright: 5 }); break;
      case 'bass': K.pluck(dest, t, f, vel, { decay: 1.4, bright: 3 }); break;
      case 'bell': K.bell(dest, t, f, { dur: 2.2, vol: 0.22 * vel }); break;
      default: K.bowed(dest, t, f, Math.min(dur, 0.11), vel, { thin: true, a: 0.012, r: 0.07 });   // 'ost': short low strings
    }
  }

  function createPlayer(id, def, startAt, fade) {
    const rng = makeRng(hashStr(id) + plays * 7919);
    const spb = def.spb, barSteps = def.bar;
    const stepDur = 60 / def.bpm / spb;
    const layers = withCombatLayers(def).map((l, index) => ({ ...l, index, queue: [], last: 0 }));

    // bar timeline: sections flagged once play as an intro, the rest loop
    const intro = [], loop = [];
    for (const sec of def.sections) {
      const list = sec.once ? intro : loop;
      let secBar = 0;
      for (const c of sec.prog) {
        const chord = parseChord(c);
        for (let b = 0; b < chord.bars; b++) list.push({ sec, chord, first: b === 0, secBar: secBar++, voicings: [] });
      }
    }
    const barAt = (bar) => (bar < intro.length ? intro[bar] : loop[(bar - intro.length) % loop.length]);
    const scaleOf = (info) => SCALES[info.sec.scale || def.scale];

    const base = K.gain(1), combat = K.gain(intensity);
    const tone = K.filter('lowpass', brightness(), -3);
    const fader = K.gain(0), send = K.gain(def.rev);
    base.connect(tone); combat.connect(tone); tone.connect(fader);
    fader.connect(duck); fader.connect(send); send.connect(reverbIn);
    fader.gain.setValueAtTime(0, startAt);
    fader.gain.linearRampToValueAtTime(def.gain * TRACK_LEVEL, startAt + Math.max(0.05, fade));

    function brightness() { return K.hz(lerp(def.bright, Math.max(def.bright * 2, 7000), intensity)); }

    /** Chord tones of a layer as ascending MIDI numbers: pads fold into one octave, bass-like layers keep the root lowest. */
    function voicing(L, info) {
      let v = info.voicings[L.index];
      if (v) return v;
      const scale = scaleOf(info);
      const ch = L.pedal ? { d: 0, q: info.chord.q === 'open' ? 'open' : null } : info.chord;
      const lo = def.root + 12 * (L.oct ?? 0);
      const rooted = L.pedal || L.kind === 'stab' || L.inst === 'drone' || L.inst === 'murk' || L.inst === 'bass' || L.inst === 'ost';
      let shift = 0;
      if (rooted) {
        const rootM = lo + degSemi(ch.d, ch, scale);
        while (rootM + shift >= lo + 7) shift -= 12;
        while (rootM + shift < lo - 5) shift += 12;
      }
      v = [];
      for (const off of L.tones || [0, 2, 4]) {
        if (off === 2 && ch.q === 'open') continue;
        let m = lo + degSemi(ch.d + (off === 2 && ch.q === 'sus' ? 3 : off), ch, scale) + shift;
        if (!rooted) { while (m >= lo + 9) m -= 12; while (m < lo - 3) m += 12; }
        v.push(m);
      }
      v.sort((a, b) => a - b);
      info.voicings[L.index] = v;
      return v;
    }

    function chordFreqs(L, info) { return voicing(L, info).map(mtof); }

    /** Build the next phrase of a melody layer from its motifs (transposed, varied, fitted to the harmony). */
    function phrase(L, step, bar, info) {
      const phraseSteps = L.phrase * barSteps;
      const opening = info.sec.theme && info.secBar === 0;
      if (!opening && rng() < L.rest) return;
      const straight = opening || rng() < (L.theme ?? 0);
      let notes = (straight ? L.motifs[0] : rng.pick(L.motifs)).map(([d, b]) => [d, Math.max(1, Math.round(b * spb))]);
      let at = step, shift = 0;
      if (!straight) {
        if (rng() < 0.2) notes = notes.map(([d, n]) => [-d, n]);                       // inversion
        if (rng() < 0.12) notes = notes.map((n, i, arr) => [arr[arr.length - 1 - i][0], n[1]]);   // retrograde pitches
        if (rng() < 0.35) {                                                            // neighbour-note ornament
          const i = rng.int(0, notes.length - 1), [d, n] = notes[i];
          if (n >= 2) notes.splice(i, 1, [d, n >> 1], [d + rng.sign(), n - (n >> 1)]);
        }
        if (notes.length > 3 && rng() < 0.25) { const cut = notes.pop(); notes[notes.length - 1][1] += cut[1]; }
        shift = info.chord.d + rng.pick([0, 0, 2, 4, -3]);
        if (rng() < 0.3) at += spb * rng.int(1, 2);                                    // enter late
      }
      const total = notes.reduce((s, n) => s + n[1], 0);
      const count = !straight && total * 2 + spb <= phraseSteps && rng() < 0.5 ? 2 : 1;   // statement + answer
      for (let rep = 0; rep < count; rep++) {
        const answer = rep === 1 ? rng.pick([-1, 1, 2]) : 0;
        let pos = rep === 1 ? Math.max(at + total + spb, step + (phraseSteps >> 1)) : at;
        notes.forEach(([d, n], i) => {
          if (pos + n > step + phraseSteps + barSteps) return;
          const ci = barAt(Math.floor(pos / barSteps));
          let deg = d + (straight ? 0 : shift) + answer;
          if (!straight && (n >= spb * 2 || i === notes.length - 1)) deg = fit(deg, ci.chord);
          while (deg > 9) deg -= 7;
          while (deg < -6) deg += 7;
          const last = i === notes.length - 1;
          L.queue.push({ step: pos, deg, len: n, vel: 0.72 + 0.28 * Math.sin(Math.PI * (i + 0.5) / notes.length), tie: last ? 1.25 : 0.96 });
          pos += n;
        });
      }
    }

    /** Move a degree to the nearest tone of the chord (prefers stepping down). */
    function fit(deg, chord) {
      for (const off of [0, -1, 1, -2]) {
        const rel = (((deg + off - chord.d) % 7) + 7) % 7;
        if (rel === 0 || rel === 4 || (rel === 2 && chord.q !== 'open' && chord.q !== 'sus')) return deg + off;
      }
      return deg;
    }

    function hitDrums(L, idx, t, dest) {
      for (const kind in L.pat) {
        const pat = L.pat[kind], c = pat[idx % pat.length];
        if (c === '.') continue;
        K.drum(dest, t, kind, (c === 'x' ? 1 : c === 'o' ? 0.62 : 0.34) * L.vol * (0.9 + rng() * 0.2));
      }
    }

    function scheduleStep(step, t) {
      const bar = Math.floor(step / barSteps), s = step - bar * barSteps;
      const info = barAt(bar);
      const combatOn = intensity > 0.01 || t < combatQuietAt;
      for (const L of layers) {
        if (L.combat && !combatOn) continue;
        if (L.id && info.sec.mute && info.sec.mute.includes(L.id)) { if (L.queue.length) L.queue.length = 0; continue; }
        const dest = L.combat ? combat : base;
        const sub = L.sub || 1;
        switch (L.kind) {
          case 'chord':
            if (s === 0 && info.first) K.sustain(dest, t, chordFreqs(L, info), info.chord.bars * barSteps * stepDur, L.vol, SUSTAIN[L.inst]);
            break;
          case 'stab':
            if (L.pat[step % L.pat.length] !== '.') K.sustain(dest, t, chordFreqs(L, info), stepDur * 1.5, L.vol, SUSTAIN[L.inst]);
            break;
          case 'drum':
            for (let k = 0; k < sub; k++) hitDrums(L, step * sub + k, t + k * stepDur / sub, dest);
            break;
          case 'arp':
            for (let k = 0; k < sub; k++) {
              const idx = step * sub + k;
              if (idx % L.every !== 0 || (L.skip && rng() < L.skip)) continue;
              const v = voicing(L, info), i = L.pat[Math.floor(idx / L.every) % L.pat.length];
              const m = v[i % v.length] + 12 * Math.floor(i / v.length);
              const accent = idx % (spb * sub) === 0 ? 1 : 0.78;
              note(L.inst, L, dest, t + k * stepDur / sub + rng() * 0.008, mtof(m), stepDur * L.every / sub, L.vol * accent * (0.88 + rng() * 0.24));
            }
            break;
          default: {   // mel
            if (step % (L.phrase * barSteps) === 0) phrase(L, step, bar, info);
            while (L.queue.length && L.queue[0].step <= step) {
              const n = L.queue.shift();
              if (n.step !== step) continue;
              const f = mtof(def.root + 12 * (L.oct ?? 0) + degSemi(n.deg, info.chord, scaleOf(info)));
              note(L.inst, L, dest, t + rng() * 0.01, f, n.len * stepDur * n.tie, L.vol * n.vel);
            }
          }
        }
      }
    }

    const player = {
      id, step: 0, next: startAt + 0.06, stopAt: Infinity, fader,
      advance(until) {
        if (ctx.currentTime > player.next + 0.3) {
          // fell behind (throttled timer / resumed context): skip ahead on the grid instead of bursting
          const skip = Math.ceil((ctx.currentTime + 0.05 - player.next) / stepDur);
          player.step += skip; player.next += skip * stepDur;
          for (const L of layers) L.queue.length = 0;
        }
        const limit = Math.min(until, player.stopAt);
        while (player.next < limit) { scheduleStep(player.step, player.next); player.step++; player.next += stepDur; }
      },
      setIntensity(now) {
        combat.gain.setTargetAtTime(intensity, now, 0.5);
        tone.frequency.setTargetAtTime(brightness(), now, 0.7);
      },
      fadeOut(now, dur) {
        K.hold(fader.gain, now);
        fader.gain.setTargetAtTime(0, now, Math.max(0.02, dur / 3.5));
        player.stopAt = now + dur;
        player.deadAt = now + dur + 6;
      },
      dispose() { fader.disconnect(); send.disconnect(); tone.disconnect(); base.disconnect(); combat.disconnect(); },
    };
    return player;
  }

  /**
   * Switch to a track ('none' = silence) with a crossfade.
   * @param {string} id MUSIC id
   * @param {{fade?:number, restart?:boolean}} [o]
   */
  function setTrack(id, { fade = 2, restart = false } = {}) {
    if (!TRACKS[id]) id = 'none';
    if (id === currentId && !restart) return;
    const now = ctx.currentTime;
    if (current) current.fadeOut(now, fade);
    current = null; currentId = id;
    if (id === 'none') return;
    plays++;
    current = createPlayer(id, TRACKS[id], now, fade);
    players.push(current);
  }

  /** Combat layer amount 0..1 (percussion/ostinato fade in, mix gets brighter). */
  function setIntensity(v) {
    v = clamp01(v);
    if (v === intensity) return;
    const now = ctx.currentTime;
    if (v <= 0.01) combatQuietAt = now + 2.5;
    intensity = v;
    current?.setIntensity(now);
  }

  /** Schedule everything that starts before `until` (context time); frees finished players. */
  function advance(until) {
    for (let i = players.length - 1; i >= 0; i--) {
      const p = players[i];
      p.advance(until);
      if (p.deadAt !== undefined && ctx.currentTime > p.deadAt) { p.dispose(); players.splice(i, 1); }
    }
  }

  // ---- stingers: short composed cues on their own bus (D as tonal centre, like the leitmotif) ----
  const hzOf = (arr) => arr.map(mtof);
  const STINGERS = {
    victory(t) {
      K.drum(stingBus, t, 'taiko', 0.8);
      K.brass(stingBus, t, mtof(62), 0.12, 1);
      K.brass(stingBus, t + 0.2, mtof(62), 0.12, 1);
      K.brass(stingBus, t + 0.4, mtof(69), 0.3, 1);
      K.drum(stingBus, t + 0.8, 'taiko', 1);
      K.drum(stingBus, t + 0.8, 'timp', 0.8);
      K.sustain(stingBus, t + 0.8, hzOf([50, 57, 62, 66, 69, 74]), 1.8, 0.9, { ...SUSTAIN.brass, cutoff1: 2200, a: 0.05, r: 0.9 });
      K.sustain(stingBus, t + 0.8, hzOf([62, 66, 69]), 1.9, 0.4, SUSTAIN.choirAh);
      K.bell(stingBus, t + 0.8, mtof(86), { dur: 2, vol: 0.16 });
      K.bell(stingBus, t + 1.1, mtof(81), { dur: 2, vol: 0.12 });
      return 4.2;
    },
    fail(t) {
      K.drum(stingBus, t, 'taiko', 0.8);
      [50, 48, 46, 45].forEach((m, i) => K.bowed(stingBus, t + i * 0.55, mtof(m), i === 3 ? 1.8 : 0.6, 1, { bright: 0.8 }));
      K.sustain(stingBus, t + 0.3, hzOf([38, 45]), 2.6, 0.5, SUSTAIN.choirOo);
      K.sustain(stingBus, t + 1.65, hzOf([38, 45, 53]), 1.6, 0.4, SUSTAIN.pad);
      K.drum(stingBus, t + 1.65, 'taiko', 0.6);
      return 4.6;
    },
    discover(t) {
      [62, 64, 66, 69, 71, 74, 78].forEach((m, i) => K.pluck(stingBus, t + i * 0.065, mtof(m), 0.8 + i * 0.03, { decay: 1.6 }));
      K.bell(stingBus, t + 0.46, mtof(86), { dur: 1.8, vol: 0.18 });
      K.sustain(stingBus, t + 0.2, hzOf([62, 69, 74]), 1.2, 0.3, SUSTAIN.warm);
      return 3.0;
    },
    boss_intro(t) {
      [0, 0.5, 0.95, 1.3].forEach((at, i) => K.drum(stingBus, t + at, 'taiko', 0.6 + i * 0.1));
      K.sustain(stingBus, t, hzOf([38, 39]), 1.5, 0.6, { ...SUSTAIN.brass, a: 1.2, cutoff1: 900 });
      K.sustain(stingBus, t + 0.2, hzOf([75]), 1.3, 0.14, SUSTAIN.tremolo);
      K.drum(stingBus, t + 1.6, 'taiko', 1);
      K.drum(stingBus, t + 1.6, 'timp', 1);
      K.sustain(stingBus, t + 1.6, hzOf([38, 45, 50, 53]), 1.5, 0.9, { ...SUSTAIN.stab, r: 1.1 });
      K.sustain(stingBus, t + 1.6, hzOf([50, 57]), 1.8, 0.4, SUSTAIN.choirOo);
      return 4.4;
    },
    levelup(t) {
      [62, 66, 69, 74, 78, 81].forEach((m, i) => K.pluck(stingBus, t + i * 0.07, mtof(m), 0.9, { decay: 1.4 }));
      K.sustain(stingBus, t + 0.42, hzOf([62, 66, 69, 74]), 0.8, 0.6, { ...SUSTAIN.stab, r: 0.7 });
      K.bell(stingBus, t + 0.42, mtof(86), { dur: 1.6, vol: 0.16 });
      K.bell(stingBus, t + 0.6, mtof(93), { dur: 1.4, vol: 0.1 });
      K.drum(stingBus, t + 0.42, 'timp', 0.6);
      return 2.6;
    },
    beacon(t) {
      // the ember leitmotif in D major: strings with bells an octave above, over I – IV – I
      const beat = 0.8, major = SCALES.ionian;
      let at = t + 0.4;
      for (const [deg, beats] of EMBER_MOTIF) {
        const m = 62 + major[deg];
        K.bowed(stingBus, at, mtof(m), beats * beat * 0.98, 1);
        K.bell(stingBus, at, mtof(m + 12), { dur: 1.6, vol: 0.16 });
        at += beats * beat;
      }
      K.sustain(stingBus, t, hzOf([50, 57, 62, 66]), 2.4, 0.5, SUSTAIN.choirAh);
      K.sustain(stingBus, t + 2.4, hzOf([55, 59, 62, 67]), 1.6, 0.5, SUSTAIN.choirAh);
      K.sustain(stingBus, t + 4.0, hzOf([50, 57, 62, 66, 69]), 2.2, 0.6, SUSTAIN.choirAh);
      K.sustain(stingBus, t, hzOf([38, 45]), 6.2, 0.4, SUSTAIN.drone);
      [50, 57, 62, 66, 69, 74].forEach((m, i) => K.pluck(stingBus, t + 4.0 + i * 0.09, mtof(m), 0.8, { decay: 1.8 }));
      K.drum(stingBus, t + 4.0, 'timp', 0.7);
      return 7.6;
    },
  };

  /**
   * Play a composed cue over the current track (which ducks underneath).
   * @param {string} name 'victory' | 'fail' | 'discover' | 'boss_intro' | 'levelup' | 'beacon'
   * @returns {boolean}
   */
  function stinger(name) {
    const fn = STINGERS[name];
    if (!fn) return false;
    const t = ctx.currentTime + 0.02;
    const dur = fn(t);
    K.hold(duck.gain, t);
    duck.gain.setTargetAtTime(0.35, t, 0.12);
    duck.gain.setTargetAtTime(1, t + dur * 0.7, 0.8);
    return true;
  }

  return {
    setTrack, setIntensity, advance, stinger,
    get track() { return currentId; },
    get intensity() { return intensity; },
    stingers: Object.keys(STINGERS),
  };
}
