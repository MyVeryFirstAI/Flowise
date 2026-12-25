// Humanoid-skeleton enemies: Fahlwichte, bandits, the frozen and the ashen host, shadow elves, the dusk guard and
// the three "soft" brutes (Moorschrat, Steinling, Rußling) whose bodies are hidden under bark, rock and soot.
import { HUMANOID } from '../anim.js';
import { FAHL, SPEAR_HOLD, registerCreatureHumanoid } from './kit.js';
import { EXTRA, floatClips } from './clips.js';

const FAHL_FACE = { eyes: 'glow', eyeColor: FAHL.eye, browSize: 0, nose: 0.55, lips: 0x1b1d22, ears: 'long' };
const VOID_FACE = { eyes: 'glow', browSize: 0, nose: 0, mouth: false, ears: 'none' };

/** Spin the 'orbit' bone (floating shards) and let it sink when the creature dies. */
function orbitHook(rig, speed = 0.9) {
  const bone = rig.bones.orbit, restY = bone.position.y;
  let alive = 1;
  return (a, dt) => {
    bone.rotation.y += dt * speed;
    alive += ((a.current === 'death' ? 0 : 1) - alive) * Math.min(1, dt * 4);
    bone.scale.setScalar(Math.max(0.001, alive));
    bone.position.y = restY + Math.sin(a.time * 1.3) * 0.04;
  };
}

const SPECS = {
  // --- Fahlwichte -------------------------------------------------------------------------------------------------
  wicht: {
    spec: {
      height: 1.08, legRatio: 0.42, shoulderWidth: 0.4, bulk: 0.95, headScale: 1.4, armScale: 1.34, handScale: 1.8, footScale: 1.3, neck: 0.5, belly: 0.35, detail: 0,
      sleeves: 'none', feet: 'bare', hands: 'claws', legwear: 'none', mats: { torso: 'skin' },
      colors: { skin: FAHL.skin, torso: 0x848d93, legs: FAHL.skin, pelvis: FAHL.rag, belt: 0x2a221c },
      face: { ...FAHL_FACE, width: 1.12, jaw: 0.76, eyeSize: 1.7, earSize: 1.5 }, hair: 'bald',
      outfit: [['rags', { count: 7, length: 0.5, shoulder: 'L' }], ['belt', { buckle: false, width: 0.8 }], ['cracks', { count: 4, seed: 5 }]],
      weapons: [{ id: 'shiv', slot: 'handR' }], posture: 'feral', dodge: 'step',
    },
    aliases: { claw: 'attack2', stab: 'attack1', screech: 'taunt' },
  },
  wicht_speer: {
    spec: {
      height: 1.36, legRatio: 0.49, shoulderWidth: 0.35, bulk: 0.76, headScale: 1.22, armScale: 1.26, handScale: 1.45, footScale: 1.2, neck: 0.9, detail: 0,
      sleeves: 'none', feet: 'bare', hands: 'claws', legwear: 'none', mats: { torso: 'skin' },
      colors: { skin: 0x98a1a6, torso: 0x8c959a, legs: 0x98a1a6, pelvis: FAHL.rag, belt: 0x2a221c, accent: 0x4a4347 },
      face: { ...FAHL_FACE, width: 1.0, jaw: 0.7, eyeSize: 1.5, earSize: 1.7 }, hair: { style: 'mohawk', color: 0x2c2a30, volume: 0.9 },
      outfit: [['rags', { count: 6, length: 0.42 }], ['belt', { buckle: false, width: 0.7 }], ['strap', { side: 'R', color: 0x2a221c }], ['scarf', { color: 0x3a3438, tail: false, size: 1.2 }],
        ['cracks', { count: 3, seed: 8 }]],
      weapons: [{ id: 'spear', slot: 'handR', opts: { length: 1.3, color: FAHL.bone, mat: 'bone', collar: 0x2a221c, haft: 0x3a2c20, tassel: 0x3a3438 } },
        { id: 'spearpack', slot: 'back', name: 'spearpack', stow: false }],
      holds: { R: SPEAR_HOLD }, posture: 'hunched', dodge: 'step',
    },
    clips: { attack1: HUMANOID.throw, attack2: EXTRA.thrust },
    aliases: { stab: 'attack2' },
  },
  wicht_schamane: {
    spec: {
      height: 1.2, legRatio: 0.42, shoulderWidth: 0.4, bulk: 0.95, headScale: 1.34, armScale: 1.3, handScale: 1.6, neck: 0.6, belly: 0.5, detail: 0,
      sleeves: 'none', feet: 'bare', hands: 'claws', legwear: 'none', mats: { torso: 'skin' },
      colors: { skin: 0x868f96, torso: 0x7f888e, legs: 0x868f96, pelvis: FAHL.rag, belt: 0x2a221c, cloak: 0x3a3438, glow: FAHL.eye },
      face: { ...FAHL_FACE, eyes: 'none', jaw: 0.8, earSize: 1.3, mouth: false, nose: 0 }, hair: 'bald',
      outfit: [['skirt', { length: 0.72, color: 0x332e31, flare: 0.5, trim: 0x1e1b1d, hemShade: 0.6 }], ['rags', { count: 5, length: 0.34, color: 0x4a4347 }],
        ['collar', { color: 0x4f474a, size: 1.5 }], ['necklace', { count: 7 }], ['bonemask', { prongs: 2 }], ['cracks', { count: 2, face: false, legs: false, seed: 2 }]],
      weapons: [{ id: 'flamestaff', slot: 'handR', opts: { length: 1.3 } }], posture: 'old', dodge: 'step',
    },
    clips: { attack1: HUMANOID.cast, attack2: HUMANOID.attack1, special1: EXTRA.summon },
    aliases: { summon: 'special1', curse: 'attack1' },
  },

  // --- Wegelagerer ------------------------------------------------------------------------------------------------
  raeuber: {
    spec: {
      height: 1.8, shoulderWidth: 0.46, bulk: 1.06, detail: 0,
      colors: { skin: 0xb08a6e, hair: 0x2a2019, torso: 0x6c5848, sleeve: 0x7c7264, legs: 0x4c463e, boots: 0x3e3228, belt: 0x35291f, cloak: 0x545044, accent: 0x8c3a2e, metal: 0x77797e, trim: 0x6a5a3a },
      face: { jaw: 1.05, brow: 0.1, browSize: 1.1 }, hair: { style: 'short' }, beard: { style: 'stubble' },
      outfit: [['boots', { height: 0.7 }], ['belt', {}], ['pouch', { side: 'L' }], ['vest', { color: 0x5c4a3c, mat: 'leather', gap: 0.1 }], ['strap', { side: 'L' }],
        ['bracers', { mat: 'leather', color: 0x4c3c2e }], ['pauldrons', { side: 'L', mat: 'leather', color: 0x574434, size: 0.95 }],
        ['cloak', { length: 0.36, color: 0x545044, tattered: true, bones: 2, clasp: false }], ['hood', { up: true, color: 0x545044 }], ['facewrap', { color: 0x8c3a2e }]],
      weapons: [{ id: 'sword', slot: 'handR', opts: { length: 0.8, guard: 0x6a655e, color: 0x8e9298 } }],
    },
  },
  raeuber_schuetze: {
    spec: {
      height: 1.74, shoulderWidth: 0.41, bulk: 0.92, detail: 0,
      colors: { skin: 0xb9937a, hair: 0x4a3524, torso: 0x606c50, sleeve: 0x706a5a, legs: 0x4c463e, boots: 0x3e3228, belt: 0x35291f, cloak: 0x585842, accent: 0x8c3a2e, metal: 0x6c5e52, trim: 0x6a5a3a },
      face: { jaw: 0.95, brow: 0.05 }, hair: { style: 'ponytail' },
      outfit: [['boots', { height: 0.8 }], ['belt', {}], ['pouch', { side: 'L' }], ['strap', { side: 'R' }], ['bracers', { mat: 'leather', color: 0x4c3c2e }],
        ['cloak', { length: 0.48, color: 0x585842, bones: 2, clasp: false }], ['helmet', { style: 'kettle', color: 0x5c4a38, mat: 'leather' }], ['facewrap', { color: 0x8c3a2e }],
        ['quiver', { at: 'hip', arrows: 4, fletch: 0x8c3a2e }]],
      weapons: [{ id: 'crossbow', slot: 'handR' }],
    },
    clips: { attack1: EXTRA.crossbow_shot, attack2: HUMANOID.attack1 },
    aliases: { shoot: 'attack1', bow_release: 'attack1', bow_draw: 'attack1', aim: 'attack1', bash: 'attack2' },
  },
  raeuber_schlaeger: {
    spec: {
      height: 2.04, legRatio: 0.48, shoulderWidth: 0.66, bulk: 1.46, belly: 0.6, headScale: 0.9, neck: 0.6, armScale: 1.08, handScale: 1.25, detail: 0,
      sleeves: 'none',
      colors: { skin: 0xa98468, hair: 0x2a2019, torso: 0x6e5846, legs: 0x4e4840, boots: 0x3e3228, belt: 0x35291f, cloak: 0x545044, metal: 0x7c7874, trim: 0x6a655e, accent: 0x8c3a2e },
      mats: { torso: 'leather' },
      face: { width: 1.1, jaw: 1.2, nose: 1.2, brow: 0.14, browSize: 1.3, eyes: 'narrow' }, hair: 'bald', beard: { style: 'short', color: 0x2a2019 },
      outfit: [['boots', { height: 0.6 }], ['belt', { width: 1.7 }], ['strap', { side: 'R' }], ['collar', { color: 0x6c5846, size: 1.4 }],
        ['pauldrons', { side: 'L', style: 'spike', size: 1.25, color: 0x7c7874 }], ['bracers', { mat: 'leather', color: 0x4c3c2e }], ['rags', { count: 5, length: 0.3, color: 0x6c5846 }]],
      weapons: [{ id: 'club', slot: 'handR', scale: 1.5, opts: { spikes: true, band: 0x7c7874, thick: 1.2, spikeColor: 0x8a8680 } }],
      posture: 'brute', dodge: 'step',
    },
    clips: { attack1: HUMANOID.heavy, attack2: EXTRA.sweep, special1: EXTRA.slam, special2: EXTRA.charge, roar: EXTRA.roar },
    aliases: { slam: 'special1', smash: 'attack1', sweep: 'attack2', charge: 'special2', taunt: 'roar' },
  },

  // --- frost ------------------------------------------------------------------------------------------------------
  frostgaenger: {
    spec: {
      height: 1.88, shoulderWidth: 0.44, bulk: 0.9, neck: 1.1, armScale: 1.06, detail: 0, sleeves: 'short',
      colors: { skin: 0x7b93a6, hair: 0xd3e2ea, torso: 0x56646f, sleeve: 0x56646f, legs: 0x46525c, boots: 0x3a434b, belt: 0x30373f, glow: FAHL.eye },
      face: { ...FAHL_FACE, ears: 'round', jaw: 0.9, nose: 0.9, eyeSize: 1.2, lips: 0x2a3640 }, hair: { style: 'long', length: 0.5 }, beard: { style: 'long', color: 0xd3e2ea, length: 0.4 },
      outfit: [['wraps', { color: 0x68767f }], ['rags', { count: 7, length: 0.5, color: 0x5f6d79 }], ['belt', { buckle: false }],
        ['icecrust', { size: 1 }], ['cracks', { count: 4, color: 0xd6efff, strength: 1.0, seed: 14 }]],
      weapons: [{ id: 'icicle', slot: 'handR' }], posture: 'hunched', dodge: 'step',
    },
    aliases: { breath: 'cast' },
  },

  // --- the ashen host of Aldenthal -------------------------------------------------------------------------------
  aschenritter: {
    spec: {
      height: 1.92, shoulderWidth: 0.5, bulk: 1.12, detail: 0,
      colors: { skin: 0x0b0a0a, torso: 0x3e3d43, sleeve: 0x47464d, legs: 0x3a393f, boots: 0x2e2e33, belt: 0x26252a, metal: FAHL.ash, trim: 0x5a5a61, cloak: 0x4c4440, glow: FAHL.ember },
      mats: { torso: 'mail', sleeve: 'mail' }, face: { ...VOID_FACE, eyes: 'none' }, hair: 'bald',
      outfit: [['boots', { height: 0.7 }], ['greaves', {}], ['skirt', { length: 0.3, mat: 'mail', color: 0x47464d, flare: 0.2 }], ['belt', { buckleColor: 0x5a5a61 }], ['tassets', {}],
        ['breastplate', { trim: 0x5a5a61 }], ['pauldrons', { style: 'layered', size: 1.22 }], ['bracers', {}],
        ['helmet', { style: 'full', glow: FAHL.ember, spike: true }], ['emberseams', {}], ['cloak', { length: 0.56, tattered: true, mantle: false, bones: 2, color: 0x4c4440 }]],
      weapons: [{ id: 'sword', slot: 'handR', opts: { length: 0.98, width: 1.15, color: 0x80808a, guard: 0x5a5a61, grip: 0x26252a } },
        { id: 'shield_kite', slot: 'armL', opts: { color: FAHL.ashDark, rim: FAHL.ash, emblem: FAHL.ember, emblemGlow: true } }],
    },
    clips: { special1: EXTRA.thrust, special2: EXTRA.bash },
    aliases: { thrust: 'special1', bash: 'special2' },
  },
  aschenschuetze: {
    spec: {
      height: 1.82, shoulderWidth: 0.42, bulk: 0.9, detail: 0,
      colors: { skin: 0x0b0a0a, torso: 0x464247, sleeve: 0x524c51, legs: 0x3c383d, boots: 0x2e2e33, belt: 0x26252a, metal: FAHL.ash, trim: 0x5a5a61, cloak: 0x585252, glow: FAHL.ember },
      face: { ...VOID_FACE, eyeColor: FAHL.ember, eyeSize: 1.15 }, hair: 'bald',
      outfit: [['boots', { height: 0.8 }], ['belt', {}], ['breastplate', { high: 0.6 }], ['pauldrons', { side: 'L', size: 0.95 }], ['bracers', {}], ['emberseams', {}],
        ['cloak', { length: 0.62, tattered: true, bones: 2, color: 0x585252, clasp: 0x5a5a61 }], ['hood', { up: true, color: 0x585252 }], ['quiver', { at: 'hip', fletch: 0x4a4648, rim: 0x5a5a61 }]],
      weapons: [{ id: 'bow', slot: 'handL', opts: { length: 1.45, color: 0x403a3e, tips: 0x5c5c61, string: 0x8a8684, grip: 0x26252a, arrow: { shaft: 0x4c4440, fletch: 0x4a4648, head: 0xff9a50 } } }],
    },
    clips: { attack1: EXTRA.bow_shot, attack2: HUMANOID.attack1 },
    aliases: { shoot: 'attack1' },
  },
  aschenmagier: {
    spec: {
      height: 1.86, shoulderWidth: 0.4, bulk: 0.84, neck: 1.2, armScale: 1.08, handScale: 1.15, detail: 0, hands: 'claws',
      colors: { skin: 0x0b0a0a, torso: 0x4c454b, sleeve: 0x4c454b, legs: 0x2a272b, boots: 0x2a272b, belt: 0x5a5a61, metal: FAHL.ash, trim: 0x78716b, cloak: 0x403a3f, glow: FAHL.ember },
      face: { ...VOID_FACE, eyeColor: FAHL.ember, eyeSize: 1.25 }, hair: 'bald',
      outfit: [['skirt', { length: 1.0, flare: 0.55, color: 0x4c454b, trim: 0x78716b, hemShade: 0.5, rows: 6 }], ['belt', { buckleColor: FAHL.ash }], ['collar', { fur: false, color: 0x5c5459, size: 1.5 }],
        ['pauldrons', { size: 0.9, color: 0x68686f }], ['cloak', { length: 0.8, tattered: true, bones: 3, color: 0x403a3f, clasp: FAHL.ash }], ['hood', { up: true, color: 0x403a3f }],
        ['emberseams', { strength: 0.9 }], ['orbit', { count: 6, color: 0xb7613a, radius: 0.66, size: 0.12 }]],
      posture: 'floaty', dodge: 'step',
    },
    clips: floatClips({ ...HUMANOID, attack1: HUMANOID.cast, attack2: EXTRA.summon, special1: EXTRA.summon }, 0.26),
    aliases: { summon: 'special1' },
    setup(ch) { ch.anim.addHook(orbitHook(ch.rig, 1.1)); ch.hover = 0.26 * ch.rig.dims.hipsY; },
  },

  // --- late-game Fahle ----------------------------------------------------------------------------------------------
  schattenalb: {
    spec: {
      height: 1.94, legRatio: 0.54, shoulderWidth: 0.4, bulk: 0.74, armScale: 1.14, headScale: 0.94, neck: 1.35, handScale: 1.1, detail: 0, hands: 'claws',
      colors: { skin: 0x3c354c, hair: 0x17141e, torso: 0x2c2739, sleeve: 0x302b3f, legs: 0x262233, boots: 0x1e1b29, belt: 0x443a58, metal: 0x544c72, trim: 0x8f80c8, cloak: 0x2c2739, glow: 0xd8ccff },
      mats: { torso: 'leather', sleeve: 'leather' },
      face: { ...FAHL_FACE, eyeColor: 0xd8ccff, eyeSize: 1.05, jaw: 0.78, nose: 0.5, mouth: false, earSize: 1.35 }, hair: { style: 'long', length: 0.7, volume: 0.9 },
      outfit: [['boots', { height: 0.9, cuff: 0x3a324c }], ['belt', { buckleColor: 0x8f80c8, width: 0.8 }], ['bracers', { mat: 'leather', color: 0x3a324c, rune: 0x8f80c8 }],
        ['scarf', { color: 0x3a324c, size: 1.3, tail: false }], ['skirt', { length: 0.42, split: 'front', color: 0x302b3f, flare: 0.3, hemShade: 0.5 }], ['smoke', {}],
        ['cracks', { count: 3, color: 0x9a86e0, strength: 0.7, face: false, seed: 6 }]],
      weapons: [{ id: 'dagger', slot: 'handR', opts: { length: 0.36, color: 0xa79fd0, guard: 0x544c72, grip: 0x1e1b29 } },
        { id: 'dagger', slot: 'handL', name: 'dagger2', opts: { length: 0.36, color: 0xa79fd0, guard: 0x544c72, grip: 0x1e1b29 } }],
      holds: { L: 'sword', R: 'sword' }, posture: { hip: [0, -0.06, 0], spine: [8, 0, 0], chest: [8, 0, 0], head: [-12, 0, 0], armL: [-6, 0, 8], armR: [-6, 0, 8] },
    },
    clips: { attack2: EXTRA.twin, special1: EXTRA.thrust, special2: EXTRA.flurry },
    aliases: { backstab: 'special1', stab: 'special1', flurry: 'special2', teleport: 'dodge', vanish: 'dodge' },
  },
  daemmergarde: {
    spec: {
      height: 2.14, legRatio: 0.52, shoulderWidth: 0.55, bulk: 1.2, detail: 0,
      colors: { skin: 0x0b0a0d, torso: 0x363341, sleeve: 0x3c3949, legs: 0x565269, boots: 0x26242f, belt: 0x26242f, metal: 0x565269, trim: 0x7566b4, cloak: 0x3c305f, glow: FAHL.violet, accent: 0x574491 },
      mats: { torso: 'mail', sleeve: 'mail' }, face: { ...VOID_FACE, eyes: 'none' }, hair: 'bald',
      outfit: [['boots', { height: 0.72 }], ['greaves', {}], ['skirt', { length: 0.5, split: 'front', color: 0x3c305f, trim: 0x7566b4, flare: 0.24 }], ['belt', { buckleColor: 0x7566b4 }], ['tassets', {}],
        ['breastplate', { rune: FAHL.violet, trim: 0x7566b4 }], ['pauldrons', { style: 'spike', size: 1.3, trim: 0x7566b4, rune: FAHL.violet }], ['bracers', { rune: FAHL.violet }],
        ['helmet', { style: 'full', glow: FAHL.violet, crest: 0x574491, horns: { length: 0.75, color: 0x464250 } }], ['cloak', { length: 0.82, color: 0x3c305f, mantle: false, bones: 3 }]],
      weapons: [{ id: 'halberd', slot: 'handR' }], posture: 'proud',
    },
    clips: { attack3: EXTRA.thrust, special1: EXTRA.slam, special2: EXTRA.sweep },
    aliases: { thrust: 'attack3', slam: 'special1', sweep: 'special2' },
  },

  // --- brutes whose humanoid body is buried under bark, stone and soot ---------------------------------------------
  schrat: {
    spec: {
      height: 2.45, legRatio: 0.4, shoulderWidth: 0.9, bulk: 1.55, headScale: 0.82, neck: 0.25, armScale: 1.48, handScale: 1.9, footScale: 1.5, belly: 0.5, detail: 0,
      sleeves: 'none', feet: 'bare', legwear: 'none', mats: { torso: 'wood', sleeve: 'wood', legs: 'wood' },
      colors: { skin: 0x8a735a, torso: 0x7c6650, legs: 0x86705a, pelvis: 0x55463a, glow: 0xd8f2a0 },
      face: { eyes: 'glow', eyeColor: 0xd8f2a0, eyeSize: 1.3, browSize: 0, nose: 1.5, mouth: true, lips: 0x1c160f, ears: 'none', width: 1.1, jaw: 1.25 }, hair: 'bald',
      outfit: [['mosshide', {}], ['rags', { count: 8, length: 0.3, color: 0x4e6030 }]],
      posture: 'feral', dodge: 'step',
    },
    clips: { attack1: EXTRA.slam, attack2: EXTRA.sweep, special1: EXTRA.stomp, special2: EXTRA.charge, roar: EXTRA.roar },
    aliases: { slam: 'attack1', smash: 'attack1', sweep: 'attack2', stomp: 'special1', charge: 'special2', taunt: 'roar', heavy: 'attack1' },
  },
  steinling: {
    spec: {
      height: 1.3, legRatio: 0.36, shoulderWidth: 0.82, bulk: 1.75, headScale: 0.95, neck: 0.1, armScale: 1.36, handScale: 1.7, footScale: 1.3, belly: 0.3, detail: 0,
      sleeves: 'none', feet: 'bare', legwear: 'none', mats: { torso: 'stone', sleeve: 'stone', legs: 'stone' },
      colors: { skin: 0x504e4b, torso: 0x45433f, legs: 0x504e4b, pelvis: 0x3a3835, glow: 0xffc66a },
      face: { eyes: 'glow', eyeColor: 0xffc66a, eyeSize: 1.5, browSize: 0, nose: 0, mouth: false, ears: 'none', width: 1.1, jaw: 1.2 }, hair: 'bald',
      outfit: [['rockhide', { color: 0x74726c, crystal: 0xffb85a, size: 1.05 }]],
      posture: 'brute', dodge: 'step',
    },
    clips: { attack1: EXTRA.slam, attack2: EXTRA.sweep, special1: EXTRA.stomp, roar: EXTRA.roar },
    aliases: { slam: 'attack1', smash: 'attack1', punch: 'attack2', stomp: 'special1', taunt: 'roar', heavy: 'attack1' },
  },
  russling: {
    spec: {
      height: 0.78, legRatio: 0.4, shoulderWidth: 0.3, bulk: 1.0, headScale: 1.55, armScale: 1.3, handScale: 1.7, footScale: 1.35, neck: 0.4, belly: 0.6, detail: 0,
      sleeves: 'none', feet: 'bare', hands: 'claws', legwear: 'none', mats: { torso: 'stone', sleeve: 'stone', legs: 'stone' },
      colors: { skin: 0x34302e, torso: 0x2e2a28, legs: 0x34302e, pelvis: 0x262220, glow: 0xff8a30 },
      face: { eyes: 'glow', eyeColor: 0xffa040, eyeSize: 1.9, browSize: 0, nose: 0.4, mouth: true, lips: 0xff6a20, ears: 'pointed', earSize: 1.6, width: 1.15, jaw: 0.8 }, hair: 'bald',
      tail: { length: 0.9, segments: 3, radius: 0.03, color: 0x34302e }, horns: { length: 0.42, color: 0x221e1c },
      outfit: [['cracks', { count: 6, color: 0xff7a26, strength: 1.25, width: 1.5, seed: 19 }]],
      posture: 'feral', dodge: 'step',
    },
    clips: { attack1: HUMANOID.attack2, attack2: EXTRA.leap, special1: HUMANOID.cast },
    aliases: { claw: 'attack1', leap: 'attack2', pounce: 'attack2', spit: 'special1', fire: 'special1' },
  },
};

/** Register every humanoid-skeleton enemy model. */
export function registerEnemies() {
  for (const id in SPECS) registerCreatureHumanoid(id, SPECS[id]);
}
