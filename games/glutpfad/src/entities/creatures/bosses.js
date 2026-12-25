// The nine humanoid-skeleton bosses (Grauzahn, the tenth, is a wolf: beasts.js) and the storm harpies.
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

const PHASE_GEAR = ['dawnwings', 'dawnhalo'];
const VHAR_GROUND = { ...HUMANOID, attack3: EXTRA.thrust, special1: HUMANOID.cast, special2: EXTRA.summon, special3: EXTRA.flurry, roar: EXTRA.roar };
const VHAR_FLOAT = floatClips({ ...VHAR_GROUND, special3: EXTRA.breath }, 0.34);

const SPECS = {
  harpyie: {
    spec: harpySpec({ height: 1.62, feather: 0x5e6070, tip: 0x2c2c3a, belly: 0x8e8a82, glow: 0xffd27a }),
    clips: FLIGHT, aliases: FLIGHT_ALIASES,
    setup(ch) { ch.hover = 0.62 * ch.rig.dims.hipsY; },
  },
  kreischwind: {
    spec: { ...harpySpec({ height: 2.7, feather: 0x4a4c68, tip: 0x24243a, belly: 0x9c98a6, glow: 0xa8e4ff, crown: true, span: 1.12 }), bulk: 1.05 },
    clips: FLIGHT, aliases: { ...FLIGHT_ALIASES, ...BOSS_ALIASES },
    setup(ch) { ch.hover = 0.62 * ch.rig.dims.hipsY; },
  },

  // Häuptling Knochenknacker: the biggest Fahlwicht, crowned with horns, swinging a thigh bone.
  haeuptling: {
    spec: {
      height: 1.86, legRatio: 0.41, shoulderWidth: 0.74, bulk: 1.5, headScale: 1.3, armScale: 1.36, handScale: 1.8, footScale: 1.4, neck: 0.4, belly: 0.85, detail: 0,
      sleeves: 'none', feet: 'bare', hands: 'claws', legwear: 'none', mats: { torso: 'skin' },
      colors: { skin: 0x7f888e, torso: 0x778086, legs: 0x7f888e, pelvis: FAHL.rag, belt: 0x2a221c, metal: FAHL.bone, trim: FAHL.bone, glow: FAHL.eye },
      face: { eyes: 'glow', eyeColor: FAHL.eye, eyeSize: 1.5, browSize: 0, nose: 0.7, lips: 0x1b1d22, ears: 'long', earSize: 1.5, width: 1.2, jaw: 1.15 }, hair: 'bald',
      outfit: [['rags', { count: 9, length: 0.5, color: 0x3a3035 }], ['belt', { width: 1.8, buckle: false }], ['necklace', { count: 11 }],
        ['pauldrons', { side: 'L', style: 'spike', size: 1.2, color: FAHL.bone, mat: 'bone' }], ['bracers', { color: 0x2a221c, mat: 'leather' }],
        ['horncrown', { style: 'horns', count: 5, length: 1.1, color: FAHL.bone }], ['cracks', { count: 7, strength: 1.15, seed: 31 }]],
      weapons: [{ id: 'boneclub', slot: 'handR', opts: { length: 1.25 } }], posture: 'brute', dodge: 'step',
    },
    clips: { attack1: HUMANOID.heavy, attack2: EXTRA.sweep, attack3: EXTRA.slam, special1: EXTRA.leap, special2: EXTRA.summon, special3: EXTRA.charge, roar: EXTRA.roar },
    aliases: { ...BOSS_ALIASES, slam: 'attack3', sweep: 'attack2', leap: 'special1', summon: 'special2', charge: 'special3' },
  },

  // Die Moormutter: a towering thing of roots and reeds that lures with soft lights.
  moormutter: {
    spec: {
      height: 3.3, legRatio: 0.44, shoulderWidth: 0.86, bulk: 1.25, headScale: 0.9, armScale: 1.6, handScale: 2.0, neck: 1.3, belly: 0.4, detail: 0,
      sleeves: 'none', feet: 'bare', hands: 'claws', legwear: 'none', mats: { torso: 'wood', sleeve: 'wood', legs: 'wood' },
      colors: { skin: 0x7c7e68, torso: 0x6c6e5a, legs: 0x62644f, pelvis: 0x545644, glow: 0xc8f08a },
      face: { ...VOID_FACE, eyeColor: 0xc8f08a, eyeSize: 1.4, jaw: 0.8, width: 0.95 }, hair: { style: 'long', length: 1.0, color: 0x4c5c2a, volume: 1.2 },
      outfit: [['rootskirt', { color: 0x666853 }], ['mosshide', { antlers: false, size: 0.9, bark: 0x6c6e5a }], ['reeds', { count: 9 }], ['lures', { count: 3, glow: 0xd8ffa0 }],
        ['cracks', { count: 5, color: 0xb9e07a, strength: 0.8, legs: false, seed: 44 }]],
      posture: 'hunched', dodge: 'step',
    },
    clips: { attack1: EXTRA.sweep, attack2: EXTRA.slam, attack3: HUMANOID.attack2, special1: EXTRA.summon, special2: EXTRA.breath, special3: EXTRA.stomp, roar: EXTRA.roar },
    aliases: { ...BOSS_ALIASES, slam: 'attack2', sweep: 'attack1', summon: 'special1', breath: 'special2', spores: 'special2', roots: 'special3', stomp: 'special3' },
  },

  // Varga Rotdorn: bandit queen with two sabres and a cloak of thorns.
  varga: {
    spec: {
      height: 1.96, legRatio: 0.53, shoulderWidth: 0.44, bulk: 1.0, bust: 0.5, detail: 0,
      colors: { skin: 0xb48e74, hair: 0x7a1f18, torso: 0x5a302a, sleeve: 0x4a3e3a, legs: 0x403632, boots: 0x32261f, belt: 0x2a2220, cloak: 0x7c241e, lining: 0x46201c, metal: 0x847e78, trim: 0x9a7a3a,
        accent: 0x8a2a20, glow: 0xff5a3a },
      mats: { torso: 'leather' },
      face: { jaw: 0.92, brow: 0.14, browSize: 1.15, eyes: 'narrow', lips: 0x6e1c18 }, hair: { style: 'wild', volume: 1.3 },
      outfit: [['boots', { height: 0.95, cuff: 0x5a302a }], ['belt', { buckleColor: 0x9a7a3a, width: 1.2 }], ['strap', { side: 'L' }], ['strap', { side: 'R' }],
        ['breastplate', { color: 0x68605a, high: 0.55, trim: 0x9a7a3a }], ['bracers', { color: 0x68605a }], ['pauldrons', { style: 'spike', size: 1.1, color: 0x68605a, trim: 0x9a7a3a }],
        ['skirt', { length: 0.46, split: 'front', color: 0x7c241e, flare: 0.3, trim: 0x46201c }], ['cloak', { length: 0.74, color: 0x7c241e, tattered: true, bones: 3, clasp: 0x9a7a3a }],
        ['thorns', { color: 0x46201c, count: 9 }], ['scarf', { color: 0x8a2a20, size: 1.2, tail: false }]],
      weapons: [{ id: 'sabre', slot: 'handR', opts: { length: 0.92, color: 0xb0aaa4, guard: 0x9a7a3a } },
        { id: 'sabre', slot: 'handL', name: 'sabre2', opts: { length: 0.92, color: 0xb0aaa4, guard: 0x9a7a3a } }],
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
      colors: { skin: 0x5a5450, torso: 0x4c4744, legs: 0x5a5450, pelvis: 0x403c3a, glow: 0xff7a26 },
      face: { ...VOID_FACE, eyeColor: 0xffb060, eyeSize: 1.6, width: 1.1, jaw: 1.2 }, hair: 'bald',
      outfit: [['rockhide', { color: 0x7c7672, dark: 0x4a4644, seam: 0xff7a26, furnace: true, stacks: true, size: 1.0 }]],
      posture: 'brute', dodge: 'step',
    },
    clips: { attack1: EXTRA.slam, attack2: EXTRA.sweep, attack3: EXTRA.stomp, special1: EXTRA.breath, special2: EXTRA.charge, special3: EXTRA.leap, roar: EXTRA.roar },
    aliases: { ...BOSS_ALIASES, slam: 'attack1', sweep: 'attack2', stomp: 'attack3', breath: 'special1', charge: 'special2', leap: 'special3' },
  },

  // Der Aschenvogt: lord of the ashen host, crowned helm, smouldering mace, the burnt banner of Aldenthal.
  aschenvogt: {
    spec: {
      height: 2.6, legRatio: 0.5, shoulderWidth: 0.62, bulk: 1.3, detail: 0,
      colors: { skin: 0x0b0a0a, torso: 0x38373d, sleeve: 0x403f46, legs: 0x343339, boots: 0x28282c, belt: 0x222125, metal: 0x6c6c74, trim: 0x8a6a3a, cloak: 0x5c2c20, lining: 0x301a14, glow: FAHL.ember, accent: 0x6e2a16 },
      mats: { torso: 'mail', sleeve: 'mail' }, face: { ...VOID_FACE, eyes: 'none' }, hair: 'bald',
      outfit: [['boots', { height: 0.72 }], ['greaves', {}], ['skirt', { length: 0.56, split: 'front', color: 0x5c2c20, trim: 0x8a6a3a, flare: 0.26 }], ['belt', { buckleColor: 0x8a6a3a, width: 1.3 }],
        ['tassets', {}], ['breastplate', { trim: 0x8a6a3a, rune: FAHL.ember }], ['pauldrons', { style: 'layered', size: 1.45, trim: 0x8a6a3a }], ['bracers', { rune: FAHL.ember }],
        ['helmet', { style: 'full', glow: FAHL.ember }], ['horncrown', { style: 'spikes', count: 7, length: 0.8, color: 0x5c5c64, mat: 'metal', band: 0x8a6a3a, glow: FAHL.ember }],
        ['emberseams', { strength: 1.2 }], ['cloak', { length: 0.9, color: 0x5c2c20, tattered: true, bones: 3, mantle: true, clasp: 0x8a6a3a }], ['banner', {}]],
      weapons: [{ id: 'mace', slot: 'handR', opts: { length: 1.5 } }], posture: 'proud',
    },
    clips: { attack1: HUMANOID.heavy, attack2: EXTRA.sweep, attack3: EXTRA.thrust, special1: EXTRA.slam, special2: EXTRA.summon, special3: EXTRA.charge, roar: EXTRA.roar },
    aliases: { ...BOSS_ALIASES, sweep: 'attack2', thrust: 'attack3', slam: 'special1', summon: 'special2', charge: 'special3' },
  },

  // Die Nachtweberin: a veiled, drifting seamstress with needle limbs and too many eyes.
  nachtweberin: {
    spec: {
      height: 2.9, legRatio: 0.54, shoulderWidth: 0.4, bulk: 0.78, headScale: 0.9, armScale: 1.5, handScale: 1.5, neck: 1.9, detail: 0, hands: 'claws',
      colors: { skin: 0x363048, torso: 0x2c2639, sleeve: 0x30293f, legs: 0x1e1a28, boots: 0x1e1a28, belt: 0x3c2e66, metal: 0x3a3450, trim: 0x8f80c8, cloak: 0x262133, glow: 0xcbb8ff },
      face: { ...VOID_FACE, eyeColor: 0xe0d4ff, eyeSize: 0.8, jaw: 0.7, width: 0.9 }, hair: { style: 'long', length: 1.2, color: 0x18151f, volume: 0.9 },
      outfit: [['skirt', { length: 1.08, flare: 0.75, color: 0x2c2639, trim: 0x8f80c8, hemShade: 0.4, rows: 7 }], ['belt', { buckleColor: 0x8f80c8, width: 0.9 }],
        ['collar', { fur: false, color: 0x3e3458, size: 1.7 }], ['smoke', { color: 0x2e2840, tip: 0x3c2e66, count: 8 }], ['weaver', { limbs: 3, glow: 0xcbb8ff }], ['manyeyes', { color: 0xe0d4ff }]],
      posture: 'floaty', dodge: 'step',
    },
    clips: floatClips({ ...HUMANOID, attack1: EXTRA.sweep, attack2: EXTRA.thrust, attack3: HUMANOID.cast, special1: EXTRA.summon, special2: EXTRA.breath, special3: EXTRA.flurry, roar: EXTRA.roar }, 0.3),
    aliases: { ...BOSS_ALIASES, sweep: 'attack1', thrust: 'attack2', cast: 'attack3', summon: 'special1', web: 'special2', breath: 'special2', flurry: 'special3' },
    setup(ch) { ch.hover = 0.3 * ch.rig.dims.hipsY; },
  },

  // Der Frostkoloss: a giant of the pass, half man, half glacier, dragging a frozen pillar.
  frostkoloss: {
    spec: {
      height: 4.0, legRatio: 0.46, shoulderWidth: 1.05, bulk: 1.6, headScale: 0.98, neck: 0.8, armScale: 1.22, handScale: 1.5, footScale: 1.3, belly: 0.5, detail: 0,
      sleeves: 'none', feet: 'bare', legwear: 'short', mats: { torso: 'skin' },
      colors: { skin: 0x6f8798, hair: 0xdde9ee, torso: 0x667d8e, legs: 0x4e5a64, pelvis: 0x4e5a64, belt: 0x363e46, metal: 0x55606a, cloak: 0xb7c2c6, glow: FAHL.eye },
      face: { eyes: 'glow', eyeColor: FAHL.eye, eyeSize: 1.3, browSize: 0, nose: 1.2, lips: 0x2a3640, ears: 'round', width: 1.1, jaw: 1.25 },
      hair: { style: 'wild', volume: 1.2 }, beard: { style: 'long', color: 0xdde9ee, length: 0.9 },
      outfit: [['rags', { count: 10, length: 0.42, color: 0x4a545c }], ['belt', { width: 2.0, buckle: false }], ['collar', { color: 0xb7c2c6, size: 1.25 }], ['strap', { side: 'L', color: 0x363e46 }], ['bracers', { color: 0x4e5a64, mat: 'leather' }],
        ['icecrust', { size: 1.5 }], ['cracks', { count: 7, color: 0xd6efff, strength: 1.2, seed: 61 }]],
      weapons: [{ id: 'icemaul', slot: 'handR', opts: { length: 2.4 } }], posture: 'brute', dodge: 'step',
    },
    clips: { attack1: HUMANOID.heavy, attack2: EXTRA.sweep, attack3: EXTRA.stomp, special1: EXTRA.breath, special2: EXTRA.slam, special3: EXTRA.charge, roar: EXTRA.roar },
    aliases: { ...BOSS_ALIASES, sweep: 'attack2', stomp: 'attack3', breath: 'special1', slam: 'special2', charge: 'special3' },
  },

  // Vhar, der Fahle König: tall, still and pale under an eclipse; his second form unfolds wings of cold light.
  vhar: {
    spec: {
      height: 2.5, legRatio: 0.53, shoulderWidth: 0.47, bulk: 0.95, headScale: 0.9, neck: 1.5, armScale: 1.1, handScale: 1.1, detail: 0, hands: 'claws',
      colors: { skin: 0xc3ccd4, hair: 0xe8eef2, torso: 0x2a2c3a, sleeve: 0x30323f, legs: 0x22242f, boots: 0x1a1c25, belt: 0x1a1c25, metal: 0xb9c2cc, trim: 0xdfe6ee, cloak: 0x20223a, lining: 0x2e3460,
        glow: 0xe8f2ff, accent: 0x2a2f52 },
      face: { eyes: 'glow', eyeColor: 0xf4f8ff, eyeSize: 0.9, browSize: 0, nose: 0.8, lips: 0x7d858e, ears: 'long', earSize: 1.1, jaw: 0.78, width: 0.9 },
      hair: { style: 'long', length: 1.0, volume: 0.8 },
      outfit: [['boots', { height: 0.9 }], ['greaves', { color: 0xb9c2cc }], ['skirt', { length: 0.94, split: 'front', color: 0x2a2c3a, trim: 0xdfe6ee, flare: 0.3, hemShade: 0.6 }],
        ['belt', { buckleColor: 0xdfe6ee }], ['breastplate', { color: 0xaab4be, trim: 0xdfe6ee, rune: 0xe8f2ff, high: 0.7 }], ['pauldrons', { style: 'layered', size: 1.2, color: 0xaab4be, trim: 0xdfe6ee }],
        ['bracers', { color: 0xaab4be, rune: 0xe8f2ff }], ['collar', { fur: false, color: 0x2e3460, size: 1.6 }],
        ['cloak', { length: 1.0, width: 1.25, color: 0x20223a, bones: 4, clasp: 0xdfe6ee }], ['stars', { length: 1.0, width: 1.25, bones: 4, count: 26 }],
        ['horncrown', { style: 'spikes', count: 7, length: 1.0, color: 0xdfe6ee, mat: 'steel', band: 0xb9c2cc }], ['eclipse', {}],
        ['cracks', { count: 3, color: 0xffffff, strength: 0.9, legs: false, limbs: false, seed: 77 }]],
      weapons: [{ id: 'paleblade', slot: 'handR', opts: { length: 1.5 } },
        { id: 'dawnwings', slot: 'back', name: 'dawnwings', hidden: true, stow: false }, { id: 'dawnhalo', slot: 'head', name: 'dawnhalo', hidden: true, stow: false }],
      posture: 'proud',
    },
    clips: VHAR_GROUND,
    aliases: { ...BOSS_ALIASES, thrust: 'attack3', lance: 'special1', summon: 'special2', flurry: 'special3', transform: 'roar' },
    setup(ch, opts) {
      /** Switch the visual form: 1 = king, 2 = wings of light unfold, 3 = haloed and floating. */
      ch.setPhase = (n) => {
        const phase = Math.max(1, Math.min(3, Math.round(n) || 1));
        if (phase === ch.phase) return;
        ch.phase = phase;
        ch.rig.setWeaponVisible('dawnwings', phase >= 2);
        ch.rig.setWeaponVisible('dawnhalo', phase >= 3);
        ch.setGlow(phase === 1 ? 1 : phase === 2 ? 1.45 : 1.9);
        ch.hover = phase >= 3 ? 0.34 * ch.rig.dims.hipsY : 0;
        const a = ch.anim, cur = a.current;
        a.clips = phase >= 3 ? VHAR_FLOAT : VHAR_GROUND;
        if (cur !== 'death') a.play(cur === 'walk' || cur === 'run' ? cur : 'idle', { restart: true, fade: 0.5 });
      };
      // The phase gear is not a weapon: hiding / showing "all weapons" must leave it alone.
      ch.setWeaponVisible = (a, b) => {
        if (typeof a === 'string') { if (!PHASE_GEAR.includes(a)) ch.rig.setWeaponVisible(a, b); return; }
        for (const key in ch.rig.weapons) if (!PHASE_GEAR.includes(key)) ch.rig.setWeaponVisible(key, a);
      };
      ch.phase = 0;
      ch.setPhase(opts.phase ?? 1);
    },
  },
};

/** Register the humanoid-skeleton bosses and the harpies. */
export function registerBosses() {
  for (const id in SPECS) registerCreatureHumanoid(id, SPECS[id]);
}
