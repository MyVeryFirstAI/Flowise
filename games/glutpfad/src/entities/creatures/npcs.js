// Townsfolk, travellers, elves, dwarves and the restless dead: friendly models for dialogue and set dressing.
import { HUMANOID } from '../anim.js';
import { POLE_HOLD, registerCreatureHumanoid, setBaseOpacity } from './kit.js';
import { floatClips } from './clips.js';

const GHOST = 0x9fc4d8;
const SPECTRAL = [0.9, 0, 0.5];

const SPECS = {
  villager_m: {
    spec: {
      height: 1.77, shoulderWidth: 0.44, bulk: 1.04, belly: 0.25, detail: 0,
      colors: { skin: 0xc49674, hair: 0x4a3524, torso: 0xb0a07a, sleeve: 0x7c9296, legs: 0x6e6250, boots: 0x4a382a, belt: 0x42322a, cloak: 0x4a4a3a },
      face: { jaw: 1.05, nose: 1.1 }, hair: { style: 'short' }, beard: { style: 'stubble' },
      outfit: [['boots', { height: 0.5 }], ['belt', {}], ['pouch', { side: 'R' }], ['vest', { color: 0x8a6440, mat: 'leather', gap: 0.14 }], ['scarf', { color: 0xc08a3c, tail: false }]],
    },
  },
  villager_f: {
    spec: {
      height: 1.66, shoulderWidth: 0.37, bulk: 0.92, bust: 0.6, detail: 0,
      colors: { skin: 0xcfa283, hair: 0x6a3f22, torso: 0x8a5a6a, sleeve: 0xe0d6bc, legs: 0x5e5142, boots: 0x4a382a, belt: 0x42322a },
      face: { jaw: 0.88, nose: 0.85, lips: 0x9a5548, cheeks: 0.3 }, hair: { style: 'braid', side: 'L' },
      outfit: [['boots', { height: 0.4 }], ['skirt', { length: 0.86, flare: 0.5, color: 0x8a5a6a, trim: 0xc4a05a, rows: 5 }], ['belt', { buckle: false, width: 0.8 }],
        ['apron', { color: 0xd8ccac }], ['scarf', { color: 0x8a3a2c, tail: false, size: 1.1 }]],
    },
  },
  villager_elder: {
    spec: {
      height: 1.68, shoulderWidth: 0.4, bulk: 0.94, belly: 0.7, detail: 0,
      colors: { skin: 0xc09a80, hair: 0xd8d4cc, torso: 0xa87c44, sleeve: 0xd8c8a0, legs: 0x524c44, boots: 0x42322a, belt: 0x42322a, cloak: 0x54505e, trim: 0x8a7a4a },
      face: { jaw: 0.95, nose: 1.25, brow: -0.05, browSize: 1.3 }, hair: { style: 'cropped' }, beard: { style: 'short', color: 0xd8d4cc },
      outfit: [['boots', { height: 0.4 }], ['skirt', { length: 0.46, flare: 0.3, color: 0xa87c44, trim: 0x5f8a86 }], ['belt', {}], ['scarf', { color: 0x5f8a86, size: 1.5 }],
        ['cloak', { length: 0.36, color: 0x5f8a86, bones: 2, clasp: false, patches: [[-0.3, 0.6, 0xd8c8a0], [0.35, 0.5, 0xa84a34]] }]],
      posture: 'old',
    },
  },
  // Village elder: white bun, shawl over a long dark dress.
  villager_eldress: {
    spec: {
      height: 1.6, shoulderWidth: 0.36, bulk: 0.96, bust: 0.55, belly: 0.35, detail: 0,
      colors: { skin: 0xcaa086, hair: 0xe2ded6, brow: 0xb8b2a8, torso: 0x4c5668, sleeve: 0x4c5668, legs: 0x4a4650, boots: 0x3c2e26, belt: 0x42322a, cloak: 0x9a4a3a, trim: 0xc4a05a },
      face: { jaw: 0.9, nose: 1.1, lips: 0x96605a, cheeks: 0.35, brow: -0.03 }, hair: { style: 'bun' },
      outfit: [['boots', { height: 0.35 }], ['skirt', { length: 0.92, flare: 0.42, color: 0x4c5668, trim: 0xc4a05a, rows: 5 }], ['belt', { buckle: false, width: 0.8 }],
        ['cloak', { length: 0.3, color: 0x9a4a3a, bones: 2, clasp: 0xc4a05a, patches: [[0.3, 0.5, 0xd8c8a0]] }], ['scarf', { color: 0x9a4a3a, tail: false, size: 1.35 }]],
      posture: 'old',
    },
  },
  // Wandering trader: bulging pack with a bedroll, wide hat, a lantern swinging from the belt.
  merchant: {
    spec: {
      height: 1.72, shoulderWidth: 0.46, bulk: 1.18, belly: 0.9, detail: 0,
      colors: { skin: 0xc69a7a, hair: 0x3a2c22, torso: 0xa04a34, sleeve: 0xe0c894, legs: 0x565060, boots: 0x4a382a, belt: 0x42322a, cloak: 0x5a4a2c, trim: 0xb28a3a, glow: 0xffb054 },
      face: { jaw: 1.1, nose: 1.2, cheeks: 0.4, width: 1.08 }, hair: { style: 'short' }, beard: { style: 'moustache' },
      outfit: [['boots', { height: 0.6 }], ['belt', { width: 1.4, buckleColor: 0xb28a3a }], ['pouch', { side: 'L' }], ['pouch', { side: 'R' }], ['vest', { color: 0x4a6a70, gap: 0.2 }],
        ['strap', { side: 'L' }], ['strap', { side: 'R' }], ['backpack', { color: 0x6a5232, roll: 0x8a3a2c }], ['scarf', { color: 0xb28a3a, tail: false }],
        ['helmet', { style: 'kettle', color: 0x4f3c26, mat: 'leather' }]],
      weapons: [{ id: 'lantern', slot: 'hipR', name: 'lantern', stow: false, opts: { size: 1.25 } }],
    },
  },
  ranger: {
    spec: {
      height: 1.83, shoulderWidth: 0.44, bulk: 0.98, detail: 0,
      colors: { skin: 0xb07c58, hair: 0x5a4a3c, torso: 0xc4a878, sleeve: 0xddd0ae, legs: 0x6a6472, boots: 0x6a4a34, belt: 0x4a3426, cloak: 0xa85a34, lining: 0x5a3420, trim: 0xe0b45a, metal: 0x9a9ca0 },
      face: { jaw: 1.0, brow: 0.06 }, hair: { style: 'ponytail' }, beard: { style: 'moustache' },
      outfit: [['boots', { height: 0.9 }], ['vest', { color: 0x5c6a80, gap: 0.16 }], ['belt', {}], ['pouch', { side: 'R' }], ['strap', { side: 'R' }], ['bracers', { mat: 'leather', color: 0x6a4a34 }],
        ['cloak', { length: 0.5, color: 0xa85a34, bones: 2, clasp: 0xe0b45a, sides: [1.2, 0.8], slant: 0.16, patches: [[0.3, 0.6, 0xe0b45a]] }], ['scarf', { color: 0xe0b45a, tail: false }],
        ['helmet', { style: 'kettle', color: 0x8a6a48, mat: 'leather' }], ['quiver', { fletch: 0xe0b45a }]],
      weapons: [{ id: 'bow', slot: 'handL', opts: { length: 1.4, color: 0xa07848 } }],
    },
  },
  elf_guard: {
    spec: {
      height: 1.92, legRatio: 0.53, shoulderWidth: 0.41, bulk: 0.9, neck: 1.15, detail: 0,
      colors: { skin: 0x9a6c4a, hair: 0xa8a878, brow: 0x6a6440, torso: 0x8a6a3c, sleeve: 0xcabd96, legs: 0x6a5a40, boots: 0x7a4c2c, belt: 0x4a3020, cloak: 0x7a8a4a, lining: 0x4a5430, metal: 0xb08a50, trim: 0xe0b45a, glow: 0xffc070 },
      face: { jaw: 0.86, nose: 0.85, ears: 'long', earSize: 0.85, eyeColor: 0xb87820, width: 0.96 }, hair: { style: 'topknot', rings: 0xb5582a },
      outfit: [['boots', { height: 0.95, cuff: 0xb5582a }], ['greaves', { color: 0xb08a50 }], ['skirt', { length: 0.44, split: 'front', color: 0x7a8a4a, trim: 0xb5582a, flare: 0.26 }], ['belt', { buckleColor: 0xe0b45a }],
        ['breastplate', { color: 0xb08a50, trim: 0xe0b45a }], ['leafcape', { side: 'L', vein: 0xffb054 }], ['leafcape', { side: 'R', seed: 8, rows: 4, colors: [0xb08a50, 0x7a8a4a] }], ['bracers', { color: 0xb08a50 }],
        ['quiver', { at: 'hip', fletch: 0xe8ddc0, color: 0x7a4c2c }], ['cloak', { length: 0.66, color: 0x7a8a4a, bones: 3, clasp: false, mantle: false, tattered: true, slant: 0.2 }]],
      weapons: [{ id: 'bow', slot: 'handL', opts: { length: 1.6, color: 0x9a6a3c, tips: 0xe6d9b4, grip: 0xb5582a, charm: 0xffb054 } }],
      posture: 'proud',
    },
  },
  elf_sage: {
    spec: {
      height: 1.86, legRatio: 0.53, shoulderWidth: 0.38, bulk: 0.86, neck: 1.15, detail: 0,
      colors: { skin: 0x7c5438, hair: 0xd4d2b4, brow: 0xa8a48a, torso: 0xc8b48a, sleeve: 0xc8b48a, legs: 0x8a7a58, boots: 0x7a4c2c, belt: 0xb5582a, cloak: 0xb5582a, lining: 0x5a2a16, metal: 0xd0a24e, trim: 0xd0a24e, glow: 0xffc070 },
      face: { jaw: 0.84, nose: 0.95, ears: 'long', earSize: 0.85, eyeColor: 0x8a9a50, width: 0.96, brow: -0.06 }, hair: { style: 'braid', side: 'L', beads: 12, volume: 1.4, tie: 0xb5582a, rings: 0xd0a24e },
      outfit: [['skirt', { length: 0.98, flare: 0.42, color: 0xc8b48a, trim: 0xb5582a, rows: 6 }], ['skirt', { length: 0.56, flare: 0.34, color: 0x7a8a4a, split: 'front', trim: 0xd0a24e }], ['belt', { buckleColor: 0xd0a24e, width: 0.8 }], ['bellsleeves', { color: 0xc8b48a, cuff: 0xb5582a }],
        ['leafcape', { side: 'L', rows: 4, vein: 0xffb054 }], ['leafcape', { side: 'R', rows: 4, seed: 9 }], ['helmet', { style: 'circlet', color: 0xd0a24e, gem: 0xffc070 }]],
      weapons: [{ id: 'staff', slot: 'handR', opts: { length: 1.9, color: 0x9a7a50, glow: 0xffc070 } }],
      holds: { R: POLE_HOLD }, posture: 'proud',
    },
  },
  dwarf_smith: {
    spec: {
      height: 1.32, legRatio: 0.4, shoulderWidth: 0.56, bulk: 1.5, headScale: 1.16, armScale: 1.06, handScale: 1.35, footScale: 1.2, neck: 0.5, belly: 0.6, detail: 0, sleeves: 'none',
      colors: { skin: 0xc08a6a, hair: 0x8a3a1c, torso: 0xa08a68, legs: 0x5e544a, boots: 0x44362a, belt: 0x3a2c20, metal: 0x6a6e74, trim: 0xb28a3a, glow: 0xff9a3a },
      face: { jaw: 1.2, nose: 1.4, width: 1.12, brow: 0.08, browSize: 1.5 }, hair: { style: 'topknot' }, beard: { style: 'braided', color: 0x8a3a1c, length: 0.7 },
      outfit: [['boots', { height: 0.6 }], ['belt', { width: 1.6, buckleColor: 0xb28a3a }], ['runeapron', { plate: 0x7e8088, rune: 0xff9a3a }], ['bracers', { mat: 'leather', color: 0x4a3a2c }]],
      weapons: [{ id: 'hammer', slot: 'handR' }],
    },
  },
  dwarf_guard: {
    spec: {
      height: 1.36, legRatio: 0.4, shoulderWidth: 0.58, bulk: 1.5, headScale: 1.15, armScale: 1.04, handScale: 1.3, footScale: 1.2, neck: 0.5, belly: 0.4, detail: 0,
      colors: { skin: 0xc08a6a, hair: 0x4c3a2e, torso: 0x7a7a86, sleeve: 0x6e6e7a, legs: 0x5e544a, boots: 0x44362a, belt: 0x3a2c20, metal: 0x9a9ea8, trim: 0xd09a3c, cloak: 0x8e3626, glow: 0xffb054 },
      mats: { torso: 'mail', sleeve: 'mail' },
      face: { jaw: 1.2, nose: 1.3, width: 1.12, brow: 0.1, browSize: 1.4 }, hair: { style: 'short' }, beard: { style: 'long', color: 0x4c3a2e, length: 0.7 },
      outfit: [['boots', { height: 0.6 }], ['greaves', {}], ['belt', { width: 1.6, buckleColor: 0xb28a3a }], ['tassets', {}], ['breastplate', { trim: 0xb28a3a, rune: 0xffb054 }],
        ['pauldrons', { style: 'layered', size: 1.2, trim: 0xb28a3a }], ['bracers', {}], ['helmet', { style: 'nasal', trim: 0xb28a3a, cheeks: true }]],
      weapons: [{ id: 'axe', slot: 'handR' }, { id: 'shield_round', slot: 'armL', opts: { color: 0x783830, rim: 0x7a7e86, boss: 0xb28a3a } }],
    },
  },
  prisoner: {
    spec: {
      height: 1.74, shoulderWidth: 0.4, bulk: 0.84, detail: 0, sleeves: 'short', feet: 'bare', legwear: 'short',
      colors: { skin: 0xb9967e, hair: 0x4a3e34, torso: 0xa89c80, sleeve: 0xa89c80, legs: 0x7a7058, belt: 0x4a4032, metal: 0x55555a },
      face: { jaw: 0.9, cheeks: -0.3, brow: -0.08 }, hair: { style: 'wild' }, beard: { style: 'short' },
      outfit: [['rags', { count: 6, length: 0.3, color: 0x8a7e62 }], ['belt', { buckle: false, width: 0.6, color: 0x7a6a4a }], ['bracers', { color: 0x55555a, length: 0.35 }]],
      posture: 'timid',
    },
  },
  // Restless dead of Aldenthal: translucent, drifting, lit from within.
  ghost: {
    spec: {
      height: 1.8, shoulderWidth: 0.4, bulk: 0.9, neck: 1.1, detail: 0, hands: 'skin',
      colors: { skin: 0xb9d6e4, hair: 0xd6e8f0, torso: GHOST, sleeve: GHOST, legs: 0x7fa6bc, boots: 0x7fa6bc, belt: 0xd6e8f0, cloak: 0x86aec4, trim: 0xe4f2f8, glow: 0xe4f6ff },
      mats: { torso: SPECTRAL, sleeve: SPECTRAL, legs: SPECTRAL },
      face: { eyes: 'glow', eyeColor: 0xf0fbff, browSize: 0, mouth: false, nose: 0.8, jaw: 0.85 }, hair: { style: 'long', length: 0.6 },
      outfit: [['skirt', { length: 1.05, flare: 0.5, color: GHOST, mat: SPECTRAL, hemShade: 0.35, rows: 6, tattered: true }], ['collar', { fur: false, color: 0xb9d6e4, size: 1.2 }],
        ['rags', { count: 7, length: 0.7, color: 0x86aec4, y: 0.4 }], ['cloak', { length: 0.7, color: 0x86aec4, tattered: true, bones: 3, clasp: false }], ['hood', { up: false, color: 0x86aec4 }]],
      posture: 'floaty',
    },
    clips: floatClips({ ...HUMANOID }, 0.2),
    setup(ch) {
      setBaseOpacity(ch.rig, 0.55);
      ch.setGlow(1.25);
      ch.hover = 0.2 * ch.rig.dims.hipsY;
    },
  },
};

/** Register every NPC model. */
export function registerNpcs() {
  for (const id in SPECS) registerCreatureHumanoid(id, SPECS[id]);
}
