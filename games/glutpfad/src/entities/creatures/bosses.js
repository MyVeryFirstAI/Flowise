// The humanoid-skeleton bosses and the storm harpies (Grauzahn: beasts.js, Knochenknacker: wichte.js, Vhar: vhar.js).
// Every boss answers attack1..3, special1..3, roar, stagger and death with its own moves.
import { HUMANOID } from '../anim.js';
import { FAHL, registerCreatureHumanoid } from './kit.js';
import { EXTRA, FLIGHT, FLIGHT_ALIASES, floatClips } from './clips.js';

const VOID_FACE = { eyes: 'glow', browSize: 0, nose: 0, mouth: false, ears: 'none' };
const BOSS_ALIASES = { taunt: 'roar', heavy: 'attack2' };

/** Storm harpy: the arms are the wings. o: { height, feather, tip, belly, glow, crown, span } */
const harpySpec = (o) => ({
  height: o.height, legRatio: 0.44, shoulderWidth: 0.4, bulk: 0.92, headScale: 0.95, armScale: 1.5, handScale: 0.7, footScale: 1.5, neck: 1.5, belly: 0.25, detail: 0,
  sleeves: 'none', feet: 'bare', hands: 'claws', legwear: 'none', mats: { torso: 'fur' },
  colors: { skin: o.feather, torso: o.belly, legs: 0x8d8468, pelvis: o.feather, glow: o.glow },
  face: { ...VOID_FACE, eyeColor: o.glow, eyeSize: 1.25, jaw: 0.72, width: 0.92 }, hair: 'bald',
  outfit: [['wings', { color: o.feather, tip: o.tip, span: o.span ?? 1, glow: o.crown ? o.glow : null }],
    ['harpyparts', { feather: o.feather, tip: o.tip, crown: !!o.crown, glow: o.glow }]],
  posture: { spine: [10, 0, 0], chest: [8, 0, 0], neck: [-8, 0, 0], head: [-8, 0, 0] }, dodge: 'step',
});

const SPECS = {
  harpyie: {
    spec: harpySpec({ height: 1.62, feather: 0x8088a4, tip: 0xe0b060, belly: 0xc4beb0, glow: 0xffd27a }),
    clips: FLIGHT, aliases: FLIGHT_ALIASES,
    setup(ch) { ch.hover = 0.62 * ch.rig.dims.hipsY; },
  },
  kreischwind: {
    spec: { ...harpySpec({ height: 2.7, feather: 0x5a6498, tip: 0xbfe6f4, belly: 0xc0bcd0, glow: 0xa8e4ff, crown: true, span: 1.12 }), bulk: 1.05 },
    clips: FLIGHT, aliases: { ...FLIGHT_ALIASES, ...BOSS_ALIASES },
    setup(ch) { ch.hover = 0.62 * ch.rig.dims.hipsY; },
  },

  // Die Moormutter: a towering thing of roots and reeds that lures with soft lights.
  moormutter: {
    spec: {
      height: 3.3, legRatio: 0.44, shoulderWidth: 0.86, bulk: 1.25, headScale: 0.9, armScale: 1.6, handScale: 2.0, neck: 1.3, belly: 0.4, detail: 0,
      sleeves: 'none', feet: 'bare', hands: 'claws', legwear: 'none', mats: { torso: 'wood', sleeve: 'wood', legs: 'wood' },
      colors: { skin: 0x98987a, torso: 0x86866a, legs: 0x7a7a5e, pelvis: 0x6a6a52, glow: 0xc8f08a },
      face: { ...VOID_FACE, eyeColor: 0xc8f08a, eyeSize: 1.4, jaw: 0.8, width: 0.95 }, hair: { style: 'long', length: 1.0, color: 0x74883c, volume: 1.2 },
      outfit: [['rootskirt', { color: 0x827e60 }], ['mosshide', { antlers: false, size: 0.9, bark: 0x86866a, moss: 0x7a9440 }], ['reeds', { count: 9 }], ['lures', { count: 3, glow: 0xd8ffa0 }],
        ['cracks', { count: 5, color: 0xb9e07a, strength: 0.8, legs: false, seed: 44 }]],
      posture: 'hunched', dodge: 'step',
    },
    clips: { attack1: EXTRA.sweep, attack2: EXTRA.slam, attack3: HUMANOID.attack2, special1: EXTRA.summon, special2: EXTRA.breath, special3: EXTRA.stomp, roar: EXTRA.roar },
    aliases: { ...BOSS_ALIASES, slam: 'attack2', sweep: 'attack1', summon: 'special1', breath: 'special2', spores: 'special2', roots: 'special3', stomp: 'special3' },
  },

  // Varga Rotdorn: bandit queen with two sabres and a cloak of thorns.
  varga: {
    spec: {
      height: 1.96, legRatio: 0.53, shoulderWidth: 0.44, bulk: 1.0, bust: 0.5, detail: 0, fill: 0.1,
      colors: { skin: 0xc79a7c, hair: 0xa83224, torso: 0x8a4a38, sleeve: 0xc2a888, legs: 0x6a584c, boots: 0x5a3c2c, belt: 0x4a3428, cloak: 0xa8362a, lining: 0x5a2820, metal: 0xa49c94, trim: 0xc09a4a,
        accent: 0xb83c2c, glow: 0xff5a3a },
      mats: { torso: 'leather' },
      face: { jaw: 0.92, brow: 0.14, browSize: 1.15, eyes: 'narrow', lips: 0x8a2c26 }, hair: { style: 'wild', volume: 1.3 },
      outfit: [['boots', { height: 0.95, cuff: 0x8a4a38 }], ['belt', { buckleColor: 0xc09a4a, width: 1.2 }], ['strap', { side: 'L' }], ['strap', { side: 'R' }],
        ['breastplate', { color: 0x8c827a, high: 0.55, trim: 0xc09a4a }], ['bracers', { color: 0x8c827a }], ['pauldrons', { style: 'layered', side: 'L', size: 1.2, color: 0x8c827a, trim: 0xc09a4a }],
        ['skirt', { length: 0.5, split: 'front', color: 0xa8362a, flare: 0.3, tattered: true }], ['cloak', { length: 0.74, color: 0xa8362a, tattered: true, bones: 3, clasp: 0xc09a4a, sides: [1.1, 0.5], slant: 0.24, mantle: false }],
        ['thorns', { color: 0x6a4030, count: 9 }], ['scarf', { color: 0xd0a040, size: 1.2, tail: false }]],
      weapons: [{ id: 'sabre', slot: 'handR', opts: { length: 0.92, color: 0xc4beb8, guard: 0xc09a4a } },
        { id: 'sabre', slot: 'handL', name: 'sabre2', opts: { length: 0.92, color: 0xc4beb8, guard: 0xc09a4a } }],
      holds: { L: 'sword', R: 'sword' }, posture: 'proud',
    },
    clips: { attack2: EXTRA.twin, attack3: EXTRA.thrust, special1: EXTRA.flurry, special2: EXTRA.leap, special3: HUMANOID.throw, roar: EXTRA.roar },
    aliases: { ...BOSS_ALIASES, twin: 'attack2', thrust: 'attack3', flurry: 'special1', leap: 'special2', throw: 'special3' },
  },

  // Schlackenwächter: a walking furnace of slag with smoke stacks on its shoulders.
  schlackenwaechter: {
    spec: {
      height: 3.3, legRatio: 0.4, shoulderWidth: 1.2, bulk: 1.8, headScale: 0.7, neck: 0.1, armScale: 1.42, handScale: 1.8, footScale: 1.4, belly: 0.4, detail: 0,
      sleeves: 'none', feet: 'bare', legwear: 'none', mats: { torso: 'stone', sleeve: 'stone', legs: 'stone' },
      colors: { skin: 0x7c726c, torso: 0x6a605a, legs: 0x7c726c, pelvis: 0x5a504c, glow: 0xff7a26 },
      face: { ...VOID_FACE, eyeColor: 0xffb060, eyeSize: 1.6, width: 1.1, jaw: 1.2 }, hair: 'bald',
      outfit: [['rockhide', { color: 0xa0948c, dark: 0x6a605c, seam: 0xff7a26, furnace: true, stacks: true, size: 1.0 }]],
      posture: 'brute', dodge: 'step',
    },
    clips: { attack1: EXTRA.slam, attack2: EXTRA.sweep, attack3: EXTRA.stomp, special1: EXTRA.breath, special2: EXTRA.charge, special3: EXTRA.leap, roar: EXTRA.roar },
    aliases: { ...BOSS_ALIASES, slam: 'attack1', sweep: 'attack2', stomp: 'attack3', breath: 'special1', charge: 'special2', leap: 'special3' },
  },

  // Der Aschenvogt: lord of the ashen host, a burning brazier for a head, smouldering mace, the burnt banner of Aldenthal.
  aschenvogt: {
    spec: {
      height: 2.6, legRatio: 0.5, shoulderWidth: 0.64, bulk: 1.3, detail: 0,
      colors: { skin: 0x2a2422, torso: 0x5a5352, sleeve: 0x6a6260, legs: 0x5a5352, boots: 0x4c4542, belt: 0x3c3532, metal: 0xa0968c, trim: 0xb8863c, cloak: 0x9a4a30, lining: 0x4a261c, glow: FAHL.ember, accent: 0x9a4a30 },
      mats: { torso: 'mail', sleeve: 'mail' }, face: { ...VOID_FACE, eyes: 'none' }, hair: 'bald',
      outfit: [['boots', { height: 0.72 }], ['greaves', {}], ['skirt', { length: 0.66, split: 'front', color: 0x9a4a30, flare: 0.3, singe: 0xe0591a }], ['belt', { buckleColor: 0xb8863c, width: 1.3 }],
        ['tassets', {}], ['breastplate', { trim: 0xb8863c, rune: FAHL.ember }], ['pauldrons', { style: 'layered', size: 1.45, trim: 0xb8863c }], ['bracers', { rune: FAHL.ember }],
        ['urnhelm', { slits: 6, tall: 1.05, flare: 1.32, rim: 1.36, coals: 12, handles: true, flames: true, trim: 0x6e5446 }],
        ['emberseams', { strength: 1.4 }], ['cloak', { length: 0.8, color: 0x9a4a30, tattered: true, bones: 3, mantle: false, clasp: 0xb8863c }], ['banner', {}]],
      weapons: [{ id: 'mace', slot: 'handR', opts: { length: 1.5, color: 0xa0968c } }], posture: 'proud',
    },
    clips: { attack1: HUMANOID.heavy, attack2: EXTRA.sweep, attack3: EXTRA.thrust, special1: EXTRA.slam, special2: EXTRA.summon, special3: EXTRA.charge, roar: EXTRA.roar },
    aliases: { ...BOSS_ALIASES, sweep: 'attack2', thrust: 'attack3', slam: 'special1', summon: 'special2', charge: 'special3' },
  },

  // Die Nachtweberin: a veiled, drifting seamstress with needle limbs and too many eyes.
  nachtweberin: {
    spec: {
      height: 2.9, legRatio: 0.54, shoulderWidth: 0.4, bulk: 0.8, headScale: 0.95, armScale: 1.5, handScale: 1.5, neck: 1.7, detail: 0, hands: 'claws',
      colors: { skin: 0x7a6e9c, torso: 0x5a4c84, sleeve: 0x6a5c94, legs: 0x3e3658, boots: 0x3e3658, belt: 0xb4a4ec, metal: 0x8a80aa, trim: 0xb4a4ec, cloak: 0x4c426a, glow: 0xcbb8ff },
      face: { ...VOID_FACE, eyeColor: 0xf0e8ff, eyeSize: 0.8, jaw: 0.7, width: 0.9 }, hair: { style: 'long', length: 1.2, color: 0xc4b8e8, volume: 0.9 },
      outfit: [['skirt', { length: 1.08, flare: 0.75, color: 0x5a4c84, trim: 0xb4a4ec, hemShade: 0.6, rows: 7 }], ['skirt', { length: 0.6, flare: 0.5, color: 0x7a68ac, tattered: true }], ['belt', { buckleColor: 0xb4a4ec, width: 0.9 }],
        ['collar', { fur: false, color: 0x8a78bc, size: 1.7 }], ['smoke', { color: 0x54487a, tip: 0x9a86e0, count: 6 }], ['weaver', { limbs: 3, glow: 0xcbb8ff, color: 0x6a5c94 }], ['manyeyes', { color: 0xf0e8ff }]],
      posture: 'floaty', dodge: 'step',
    },
    clips: floatClips({ ...HUMANOID, attack1: EXTRA.sweep, attack2: EXTRA.thrust, attack3: HUMANOID.cast, special1: EXTRA.summon, special2: EXTRA.breath, special3: EXTRA.flurry, roar: EXTRA.roar }, 0.3),
    aliases: { ...BOSS_ALIASES, sweep: 'attack1', thrust: 'attack2', cast: 'attack3', summon: 'special1', web: 'special2', breath: 'special2', flurry: 'special3' },
    setup(ch) { ch.hover = 0.3 * ch.rig.dims.hipsY; },
  },

  // Der Frostkoloss: a piece of the glacier that got up; the sun it swallowed long ago still shines behind its ribs.
  frostkoloss: {
    spec: {
      height: 3.9, legRatio: 0.38, shoulderWidth: 1.3, bulk: 1.75, headScale: 0.62, neck: 0.1, armScale: 1.4, handScale: 1.7, footScale: 1.3, belly: 0.5, detail: 0,
      sleeves: 'none', legwear: 'none', mats: { torso: 'stone', sleeve: 'stone', legs: 'stone' },
      colors: { skin: 0x7fa6bc, torso: 0x6c94ae, legs: 0x7fa6bc, pelvis: 0x5c809a, boots: 0x5c809a, belt: 0x6c94ae, glow: FAHL.eye },
      face: { ...VOID_FACE, eyes: 'none' }, hair: 'bald',
      outfit: [['rockhide', { color: 0xb8dcea, dark: 0x5c8aa4, crystal: 0xdff4ff, size: 1.05, mat: [0.22, 0.08, 0.06], head: false, seed: 12 }],
        ['swallowedsun', {}], ['icehead', { size: 2.5, lean: 0.3 }], ['icecrust', { size: 1.9, head: false, seed: 4 }]],
      weapons: [{ id: 'icemaul', slot: 'handR', opts: { length: 2.4 } }], posture: 'brute', dodge: 'step',
    },
    clips: { attack1: HUMANOID.heavy, attack2: EXTRA.sweep, attack3: EXTRA.stomp, special1: EXTRA.breath, special2: EXTRA.slam, special3: EXTRA.charge, roar: EXTRA.roar },
    aliases: { ...BOSS_ALIASES, sweep: 'attack2', stomp: 'attack3', breath: 'special1', slam: 'special2', charge: 'special3' },
  },

};

/** Register the humanoid-skeleton bosses and the harpies. */
export function registerBosses() {
  for (const id in SPECS) registerCreatureHumanoid(id, SPECS[id]);
}
