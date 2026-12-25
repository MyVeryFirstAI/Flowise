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
      colors: { skin: 0xc49674, hair: 0x4a3524, torso: 0x6a5a3e, sleeve: 0x8a7c62, legs: 0x5e5142, boots: 0x4a382a, belt: 0x42322a, cloak: 0x4a4a3a },
      face: { jaw: 1.05, nose: 1.1 }, hair: { style: 'short' }, beard: { style: 'stubble' },
      outfit: [['boots', { height: 0.5 }], ['belt', {}], ['pouch', { side: 'R' }], ['vest', { color: 0x6a563c, mat: 'leather', gap: 0.14 }], ['scarf', { color: 0x7a5a32, tail: false }]],
    },
  },
  villager_f: {
    spec: {
      height: 1.66, shoulderWidth: 0.37, bulk: 0.92, bust: 0.6, detail: 0,
      colors: { skin: 0xcfa283, hair: 0x6a3f22, torso: 0x5d6a4c, sleeve: 0xb7ab92, legs: 0x5e5142, boots: 0x4a382a, belt: 0x42322a },
      face: { jaw: 0.88, nose: 0.85, lips: 0x9a5548, cheeks: 0.3 }, hair: { style: 'braid', side: 'L' },
      outfit: [['boots', { height: 0.4 }], ['skirt', { length: 0.86, flare: 0.5, color: 0x5d6a4c, trim: 0x4c5a3c, rows: 5 }], ['belt', { buckle: false, width: 0.8 }],
        ['apron', { color: 0xb7ab92 }], ['scarf', { color: 0x8a3a2c, tail: false, size: 1.1 }]],
    },
  },
  villager_elder: {
    spec: {
      height: 1.68, shoulderWidth: 0.4, bulk: 0.94, belly: 0.3, detail: 0,
      colors: { skin: 0xc09a80, hair: 0xd8d4cc, torso: 0x666070, sleeve: 0x666070, legs: 0x524c44, boots: 0x42322a, belt: 0x42322a, cloak: 0x54505e, trim: 0x8a7a4a },
      face: { jaw: 0.95, nose: 1.25, brow: -0.05, browSize: 1.3 }, hair: { style: 'cropped' }, beard: { style: 'long', color: 0xd8d4cc, length: 0.55 },
      outfit: [['boots', { height: 0.4 }], ['skirt', { length: 0.8, flare: 0.3, color: 0x666070, trim: 0x8a7a4a, rows: 5 }], ['belt', {}], ['collar', { color: 0x6a6258, size: 1.3 }],
        ['cloak', { length: 0.6, color: 0x54505e, bones: 2, clasp: 0x8a7a4a }]],
      posture: 'old',
    },
  },
  // Wandering trader: bulging pack with a bedroll, wide hat, a lantern swinging from the belt.
  merchant: {
    spec: {
      height: 1.72, shoulderWidth: 0.46, bulk: 1.18, belly: 0.9, detail: 0,
      colors: { skin: 0xc69a7a, hair: 0x3a2c22, torso: 0x7a3a2a, sleeve: 0xb39a6a, legs: 0x565060, boots: 0x4a382a, belt: 0x42322a, cloak: 0x5a4a2c, trim: 0xb28a3a, glow: 0xffb054 },
      face: { jaw: 1.1, nose: 1.2, cheeks: 0.4, width: 1.08 }, hair: { style: 'short' }, beard: { style: 'moustache' },
      outfit: [['boots', { height: 0.6 }], ['belt', { width: 1.4, buckleColor: 0xb28a3a }], ['pouch', { side: 'L' }], ['pouch', { side: 'R' }], ['vest', { color: 0x6a4030, gap: 0.2 }],
        ['strap', { side: 'L' }], ['strap', { side: 'R' }], ['backpack', { color: 0x6a5232, roll: 0x8a3a2c }], ['scarf', { color: 0xb28a3a, tail: false }],
        ['helmet', { style: 'kettle', color: 0x4f3c26, mat: 'leather' }]],
      weapons: [{ id: 'lantern', slot: 'hipR', name: 'lantern', stow: false, opts: { size: 1.25 } }],
    },
  },
  ranger: {
    spec: {
      height: 1.83, shoulderWidth: 0.44, bulk: 0.98, detail: 0,
      colors: { skin: 0xb98f72, hair: 0x3a2a1c, torso: 0x566446, sleeve: 0x666652, legs: 0x524a3a, boots: 0x44362a, belt: 0x3a2c20, cloak: 0x445440, trim: 0x6a5a3a, metal: 0x7a7e84 },
      mats: { torso: 'leather' }, face: { jaw: 1.0, brow: 0.06 }, hair: { style: 'long', length: 0.3 }, beard: { style: 'short' },
      outfit: [['boots', { height: 0.9 }], ['belt', {}], ['pouch', { side: 'R' }], ['strap', { side: 'R' }], ['bracers', { mat: 'leather', color: 0x4a3a2c }],
        ['cloak', { length: 0.78, color: 0x445440, bones: 3, clasp: 0x6a5a3a }], ['hood', { up: true, color: 0x445440 }], ['quiver', { fletch: 0x8a8a6a }]],
      weapons: [{ id: 'bow', slot: 'handL', opts: { length: 1.4 } }],
    },
  },
  elf_guard: {
    spec: {
      height: 1.92, legRatio: 0.53, shoulderWidth: 0.41, bulk: 0.88, neck: 1.15, detail: 0,
      colors: { skin: 0xd9c2ac, hair: 0xd8cfa8, torso: 0x3e6254, sleeve: 0x39564a, legs: 0x3c5048, boots: 0x544838, belt: 0x4a3c22, cloak: 0x386058, lining: 0x8a8a5a, metal: 0xa9b6a8, trim: 0xc9b46a, glow: 0xa8ffd8 },
      face: { jaw: 0.82, nose: 0.85, ears: 'long', earSize: 1.1, eyes: 'narrow', width: 0.94 }, hair: { style: 'long', length: 0.7 },
      outfit: [['boots', { height: 0.95 }], ['greaves', { color: 0xa9b6a8 }], ['skirt', { length: 0.4, split: 'front', color: 0x3e6254, trim: 0xc9b46a, flare: 0.22 }], ['belt', { buckleColor: 0xc9b46a }],
        ['breastplate', { color: 0xa9b6a8, trim: 0xc9b46a, rune: 0xa8ffd8 }], ['pauldrons', { style: 'layered', color: 0xa9b6a8, trim: 0xc9b46a, size: 0.95 }], ['bracers', { color: 0xa9b6a8 }],
        ['helmet', { style: 'crest', color: 0xa9b6a8, trim: 0xc9b46a, crest: 0x386058 }], ['cloak', { length: 0.8, color: 0x386058, bones: 3, clasp: 0xc9b46a }]],
      weapons: [{ id: 'spear', slot: 'handR', opts: { length: 2.1, color: 0xc9d2c4, collar: 0xc9b46a } }, { id: 'shield_kite', slot: 'armL', opts: { color: 0x3e6254, rim: 0xc9b46a, emblem: 0xc9b46a } }],
      holds: { R: POLE_HOLD }, posture: 'proud',
    },
  },
  elf_sage: {
    spec: {
      height: 1.86, legRatio: 0.53, shoulderWidth: 0.38, bulk: 0.84, neck: 1.2, detail: 0,
      colors: { skin: 0xdcc8b4, hair: 0xe6e2da, torso: 0x3c4a6a, sleeve: 0x4a5878, legs: 0x3c4458, boots: 0x544838, belt: 0xc9b46a, cloak: 0x3c4870, lining: 0x6a7aa0, metal: 0xc9b46a, trim: 0xc9b46a, glow: 0xa8e8ff },
      face: { jaw: 0.8, nose: 0.9, ears: 'long', earSize: 1.1, width: 0.94, brow: -0.06 }, hair: { style: 'long', length: 1.0 },
      outfit: [['skirt', { length: 0.98, flare: 0.42, color: 0x3c4a6a, trim: 0xc9b46a, rows: 6 }], ['belt', { buckleColor: 0xc9b46a, width: 0.8 }], ['collar', { fur: false, color: 0x4a5878, size: 1.4 }],
        ['cloak', { length: 0.9, color: 0x3c4870, bones: 3, clasp: 0xc9b46a }], ['helmet', { style: 'circlet', color: 0xc9b46a, gem: 0xa8e8ff }]],
      weapons: [{ id: 'staff', slot: 'handR', opts: { length: 1.9, color: 0xd8d2c0, glow: 0xa8e8ff } }],
      holds: { R: POLE_HOLD }, posture: 'proud',
    },
  },
  dwarf_smith: {
    spec: {
      height: 1.32, legRatio: 0.4, shoulderWidth: 0.56, bulk: 1.5, headScale: 1.28, armScale: 1.06, handScale: 1.35, footScale: 1.2, neck: 0.5, belly: 0.6, detail: 0, sleeves: 'none',
      colors: { skin: 0xc08a6a, hair: 0x8a3a1c, torso: 0x76624e, legs: 0x544a42, boots: 0x44362a, belt: 0x3a2c20, metal: 0x6a6e74, trim: 0xb28a3a, glow: 0xff9a3a },
      face: { jaw: 1.2, nose: 1.4, width: 1.12, brow: 0.08, browSize: 1.5 }, hair: { style: 'topknot' }, beard: { style: 'braided', color: 0x8a3a1c, length: 0.7 },
      outfit: [['boots', { height: 0.6 }], ['belt', { width: 1.6, buckleColor: 0xb28a3a }], ['apron', { color: 0x5a4636 }], ['bracers', { mat: 'leather', color: 0x4a3a2c }]],
      weapons: [{ id: 'hammer', slot: 'handR' }],
    },
  },
  dwarf_guard: {
    spec: {
      height: 1.36, legRatio: 0.4, shoulderWidth: 0.58, bulk: 1.5, headScale: 1.25, armScale: 1.04, handScale: 1.3, footScale: 1.2, neck: 0.5, belly: 0.4, detail: 0,
      colors: { skin: 0xc08a6a, hair: 0x4c3a2e, torso: 0x62626c, sleeve: 0x55555e, legs: 0x544a42, boots: 0x44362a, belt: 0x3a2c20, metal: 0x7a7e86, trim: 0xb28a3a, cloak: 0x783830, glow: 0xffb054 },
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
      colors: { skin: 0xb9967e, hair: 0x4a3e34, torso: 0x6e6656, sleeve: 0x6e6656, legs: 0x55503f, belt: 0x4a4032, metal: 0x55555a },
      face: { jaw: 0.9, cheeks: -0.3, brow: -0.08 }, hair: { style: 'wild' }, beard: { style: 'short' },
      outfit: [['rags', { count: 6, length: 0.3, color: 0x5a5444 }], ['belt', { buckle: false, width: 0.6, color: 0x7a6a4a }], ['bracers', { color: 0x55555a, length: 0.35 }]],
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
