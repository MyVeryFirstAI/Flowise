// Humanoid-skeleton enemies (the Fahlwichte live in wichte.js): bandits, the frozen and the ashen host, shadow elves, the dusk guard and
// the three "soft" brutes (Moorschrat, Steinling, Rußling) whose bodies are hidden under bark, rock and soot.
import { HUMANOID } from '../anim.js';
import { FAHL, registerCreatureHumanoid } from './kit.js';
import { EXTRA, floatClips } from './clips.js';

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
  // --- Wegelagerer ------------------------------------------------------------------------------------------------
  raeuber: {
    spec: {
      height: 1.8, shoulderWidth: 0.46, bulk: 1.06, detail: 0,
      colors: { skin: 0xc4977a, hair: 0x4a382c, torso: 0xa08258, sleeve: 0xc9b48c, legs: 0x6e6450, boots: 0x5a4432, belt: 0x4a3626, cloak: 0x8f7a52, accent: 0xc4442c, metal: 0x9a9ca0, trim: 0x8a7446 },
      face: { jaw: 1.05, brow: 0.1, browSize: 1.1 }, hair: { style: 'wild' },
      outfit: [['boots', { height: 0.7 }], ['belt', {}], ['pouch', { side: 'L' }], ['vest', { color: 0x8a5a38, mat: 'leather', gap: 0.1 }], ['strap', { side: 'L' }],
        ['bracers', { mat: 'leather', color: 0x6a4c34 }], ['pauldrons', { side: 'L', style: 'layered', mat: 'leather', color: 0x7e5c40, size: 0.95 }],
        ['cloak', { length: 0.4, color: 0x8f7a52, tattered: true, bones: 2, clasp: false, patches: [[-0.4, 0.5, 0xc4442c], [0.4, 0.7, 0x5f7d7a]] }], ['hood', { color: 0x8f7a52 }], ['facewrap', { color: 0xc4442c }]],
      weapons: [{ id: 'sword', slot: 'handR', opts: { length: 0.8, guard: 0x7a746a, color: 0xaeb2b8 } }],
    },
  },
  raeuber_schuetze: {
    spec: {
      height: 1.74, shoulderWidth: 0.41, bulk: 0.92, detail: 0,
      colors: { skin: 0xc79f82, hair: 0x7a5232, torso: 0x5f7d7a, sleeve: 0xc2b490, legs: 0x6e6450, boots: 0x5a4432, belt: 0x4a3626, cloak: 0x7a6a4c, accent: 0xc4442c, metal: 0x8a7a68, trim: 0x8a7446 },
      face: { jaw: 0.95, brow: 0.05 }, hair: { style: 'ponytail' },
      outfit: [['boots', { height: 0.8 }], ['skirt', { length: 0.3, color: 0x5f7d7a, flare: 0.3, tattered: true }], ['belt', {}], ['pouch', { side: 'L' }], ['strap', { side: 'R' }], ['bracers', { mat: 'leather', color: 0x6a4c34 }],
        ['cloak', { length: 0.48, color: 0x7a6a4c, bones: 2, clasp: false, tattered: true }], ['helmet', { style: 'kettle', color: 0x8a6a48, mat: 'leather' }], ['facewrap', { color: 0xc4442c }],
        ['quiver', { at: 'hip', arrows: 4, fletch: 0xc4442c }]],
      weapons: [{ id: 'crossbow', slot: 'handR' }],
    },
    clips: { attack1: EXTRA.crossbow_shot, attack2: HUMANOID.attack1 },
    aliases: { shoot: 'attack1', bow_release: 'attack1', bow_draw: 'attack1', aim: 'attack1', bash: 'attack2' },
  },
  raeuber_schlaeger: {
    spec: {
      height: 2.04, legRatio: 0.48, shoulderWidth: 0.66, bulk: 1.46, belly: 0.6, headScale: 0.95, neck: 0.6, armScale: 1.08, handScale: 1.25, detail: 0,
      sleeves: 'none',
      colors: { skin: 0xc09474, hair: 0x4a3024, torso: 0x9a7650, legs: 0x6a6250, boots: 0x5a4432, belt: 0x4a3626, cloak: 0x7a6a4c, metal: 0x9a948c, trim: 0x8a8478, accent: 0xc4442c },
      mats: { torso: 'leather' },
      face: { width: 1.1, jaw: 1.2, nose: 1.2, brow: 0.14, browSize: 1.3, eyes: 'narrow' }, hair: { style: 'topknot' }, beard: { style: 'short', color: 0x4a3024 },
      outfit: [['boots', { height: 0.6 }], ['belt', { width: 1.7 }], ['strap', { side: 'R' }], ['scarf', { color: 0xc4442c, size: 1.4, tail: false }],
        ['pauldrons', { side: 'L', style: 'layered', size: 1.3, color: 0x9a948c, trim: 0xc4442c }], ['bracers', { mat: 'leather', color: 0x6a4c34 }], ['rags', { count: 6, length: 0.34, color: 0x8a6e4c }]],
      weapons: [{ id: 'club', slot: 'handR', scale: 1.5, opts: { spikes: true, band: 0x9a948c, thick: 1.2, spikeColor: 0xb8b2a4, color: 0x7a5a3c } }],
      posture: 'brute', dodge: 'step',
    },
    clips: { attack1: HUMANOID.heavy, attack2: EXTRA.sweep, special1: EXTRA.slam, special2: EXTRA.charge, roar: EXTRA.roar },
    aliases: { slam: 'special1', smash: 'attack1', sweep: 'attack2', charge: 'special2', taunt: 'roar' },
  },

  // --- frost ------------------------------------------------------------------------------------------------------
  frostgaenger: {
    spec: {
      height: 1.86, shoulderWidth: 0.44, bulk: 0.92, neck: 0.7, armScale: 1.06, detail: 0,
      colors: { skin: 0x6c90a8, torso: 0x5c809a, sleeve: 0x6c90a8, legs: 0x52748c, boots: 0x7a9cb0, belt: 0x8fb6c8, glow: FAHL.eye },
      face: { ...VOID_FACE, eyes: 'none' }, hair: 'bald',
      outfit: [['boots', { height: 0.6 }], ['wraps', { color: 0x8aa6b4 }], ['skirt', { length: 0.5, color: 0x9db8c4, tattered: true, flare: 0.3, hemShade: 1.2 }], ['cloak', { length: 0.5, color: 0xb4c8d0, lining: 0x54748a, mantle: false, tattered: true, bones: 2, clasp: false, slant: 0.3 }],
        ['icehead', { size: 1.08 }], ['icecrust', { size: 1.15, head: false }], ['cracks', { count: 5, color: 0x8fd4f4, strength: 0.9, face: false, seed: 14 }]],
      weapons: [{ id: 'icicle', slot: 'handR' }], posture: 'hunched', dodge: 'step',
    },
    aliases: { breath: 'cast' },
  },

  // --- the ashen host of Aldenthal -------------------------------------------------------------------------------
  aschenritter: {
    spec: {
      height: 1.92, shoulderWidth: 0.5, bulk: 1.12, detail: 0,
      colors: { skin: 0x2a2422, torso: 0x5a5352, sleeve: 0x6a6260, legs: 0x5a5352, boots: 0x4c4542, belt: 0x3c3532, metal: 0xa59c92, trim: 0x7a5a44, cloak: 0x8a6a5a, glow: FAHL.ember },
      mats: { torso: 'mail', sleeve: 'mail' }, face: { ...VOID_FACE, eyes: 'none' }, hair: 'bald',
      outfit: [['boots', { height: 0.7 }], ['greaves', {}], ['skirt', { length: 0.34, color: 0x8a6a5a, flare: 0.22, singe: 0xe0591a }], ['belt', { buckleColor: 0x7a5a44 }], ['tassets', {}],
        ['breastplate', { trim: 0x7a5a44 }], ['pauldrons', { style: 'layered', size: 1.22, trim: 0x7a5a44 }], ['bracers', {}], ['urnhelm', {}], ['emberseams', { strength: 1.3 }]],
      weapons: [{ id: 'sword', slot: 'handR', opts: { length: 0.98, width: 1.15, color: 0xb0aaa2, guard: 0x7a5a44, grip: 0x3c3532 } },
        { id: 'shield_kite', slot: 'armL', opts: { color: 0x6a5a54, rim: 0xa59c92, emblem: FAHL.ember, emblemGlow: true } }],
    },
    clips: { special1: EXTRA.thrust, special2: EXTRA.bash },
    aliases: { thrust: 'special1', bash: 'special2' },
  },
  aschenschuetze: {
    spec: {
      height: 1.82, shoulderWidth: 0.42, bulk: 0.9, detail: 0,
      colors: { skin: 0x2a2422, torso: 0x6a5e5a, sleeve: 0x8a7c74, legs: 0x5a5250, boots: 0x4c4542, belt: 0x3c3532, metal: 0xa59c92, trim: 0x7a5a44, cloak: 0x9a7a64, glow: FAHL.ember },
      face: { ...VOID_FACE, eyes: 'none' }, hair: 'bald',
      outfit: [['boots', { height: 0.8 }], ['skirt', { length: 0.44, color: 0x9a7a64, split: 'front', flare: 0.26, singe: 0xe0591a }], ['belt', {}], ['breastplate', { high: 0.6 }], ['pauldrons', { side: 'L', style: 'layered', size: 1.0 }], ['bracers', {}], ['emberseams', { strength: 1.3 }],
        ['urnhelm', { slits: 3, tall: 0.9, flare: 1.45, coals: 9, color: 0x94897e }], ['quiver', { at: 'hip', fletch: 0xc9bcae, rim: 0x7a5a44 }]],
      weapons: [{ id: 'bow', slot: 'handL', opts: { length: 1.45, color: 0x7a5a48, tips: 0xc9bcae, string: 0xd8cfc4, grip: 0x3c3532, arrow: { shaft: 0x7a6a60, fletch: 0xc9bcae, head: 0xff9a50 } } }],
    },
    clips: { attack1: EXTRA.bow_shot, attack2: HUMANOID.attack1 },
    aliases: { shoot: 'attack1' },
  },
  aschenmagier: {
    spec: {
      height: 1.8, shoulderWidth: 0.4, bulk: 0.84, neck: 1.2, armScale: 1.08, handScale: 1.15, detail: 0, hands: 'claws',
      colors: { skin: 0x3a302c, torso: 0x94827a, sleeve: 0x94827a, legs: 0x4a4240, boots: 0x4a4240, belt: 0x7a5a44, metal: 0xa59c92, trim: 0xb08a5a, cloak: 0x6e5a58, glow: FAHL.ember },
      face: { ...VOID_FACE, eyes: 'none' }, hair: 'bald',
      outfit: [['skirt', { length: 1.0, flare: 0.55, color: 0x94827a, tattered: true, singe: 0xe0591a, rows: 6 }], ['skirt', { length: 0.5, flare: 0.44, color: 0x6e5a58, tattered: true }], ['belt', { buckleColor: 0xb08a5a }], ['collar', { fur: false, color: 0xb08a5a, size: 1.3 }],
        ['bellsleeves', { color: 0x94827a, cuff: 0x6e5a58 }], ['urnhelm', { slits: 2, tall: 1.25, flare: 0.8, handles: true, flames: true, color: 0xb4a698 }],
        ['emberseams', { strength: 0.9 }], ['orbit', { count: 6, color: 0xff8a40, radius: 0.66, size: 0.12 }]],
      posture: 'floaty', dodge: 'step',
    },
    clips: floatClips({ ...HUMANOID, attack1: HUMANOID.cast, attack2: EXTRA.summon, special1: EXTRA.summon }, 0.26),
    aliases: { summon: 'special1' },
    setup(ch) { ch.anim.addHook(orbitHook(ch.rig, 1.1)); ch.hover = 0.26 * ch.rig.dims.hipsY; },
  },

  // --- late-game Fahle ----------------------------------------------------------------------------------------------
  schattenalb: {
    spec: {
      height: 1.94, legRatio: 0.54, shoulderWidth: 0.4, bulk: 0.78, armScale: 1.12, headScale: 0.98, neck: 1.2, handScale: 1.1, detail: 0, hands: 'claws',
      colors: { skin: 0x6a5f88, hair: 0xb9aed8, torso: 0x5c5080, sleeve: 0x6c608f, legs: 0x4c426a, boots: 0x3e3658, belt: 0x8f80c8, metal: 0x8a80aa, trim: 0xb4a4ec, cloak: 0x5c5080, glow: 0xd8ccff },
      mats: { torso: 'leather', sleeve: 'leather' },
      face: { eyes: 'none', browSize: 0, jaw: 0.82, nose: 0.6, mouth: true, lips: 0x3a3052, ears: 'pointed', earSize: 0.8 }, hair: { style: 'topknot' },
      outfit: [['boots', { height: 0.9, cuff: 0x8f80c8 }], ['skirt', { length: 0.42, split: 'front', color: 0x6c608f, flare: 0.3, tattered: true }], ['vest', { color: 0x463c62, mat: 'leather', gap: 0.1 }], ['belt', { buckleColor: 0xb4a4ec, width: 0.8 }], ['bracers', { mat: 'leather', color: 0x463c62, rune: 0xb4a4ec }],
        ['scarf', { color: 0x9a7ac8, size: 1.4, tail: false }], ['halfmask', { side: 'L' }], ['smoke', { color: 0x54487a, tip: 0x9a86e0, count: 4 }],
        ['cracks', { count: 3, color: 0xb09af4, strength: 0.8, face: false, seed: 6 }]],
      weapons: [{ id: 'dagger', slot: 'handR', opts: { length: 0.4, color: 0xd4ccf4, guard: 0x8a80aa, grip: 0x3e3658 } },
        { id: 'dagger', slot: 'handL', name: 'dagger2', opts: { length: 0.4, color: 0xd4ccf4, guard: 0x8a80aa, grip: 0x3e3658 } }],
      holds: { L: 'sword', R: 'sword' }, posture: { hip: [0, -0.06, 0], spine: [8, 0, 0], chest: [8, 0, 0], head: [-12, 0, 0], armL: [-6, 0, 8], armR: [-6, 0, 8] },
    },
    clips: { attack2: EXTRA.twin, special1: EXTRA.thrust, special2: EXTRA.flurry },
    aliases: { backstab: 'special1', stab: 'special1', flurry: 'special2', teleport: 'dodge', vanish: 'dodge' },
  },
  daemmergarde: {
    spec: {
      height: 2.1, legRatio: 0.52, shoulderWidth: 0.55, bulk: 1.16, detail: 0,
      colors: { skin: 0x17131f, torso: 0x4c4664, sleeve: 0x5a5474, legs: 0x5a5474, boots: 0x4a4460, belt: 0x3c3650, metal: 0x9a98b8, trim: 0xb08ad8, cloak: 0x6f5aa0, glow: FAHL.violet, accent: 0x6f5aa0 },
      mats: { torso: 'mail', sleeve: 'mail' }, face: { ...VOID_FACE, eyes: 'none' }, hair: 'bald',
      outfit: [['boots', { height: 0.72 }], ['greaves', {}], ['skirt', { length: 0.52, split: 'front', color: 0x7a68ac, trim: 0xb08ad8, flare: 0.3 }], ['belt', { buckleColor: 0xb08ad8 }], ['tassets', {}],
        ['breastplate', { rune: FAHL.violet, trim: 0xb08ad8 }], ['pauldrons', { style: 'layered', size: 1.35, trim: 0xb08ad8 }], ['bracers', { rune: FAHL.violet }],
        ['emberseams', { color: FAHL.violet, strength: 1.1 }], ['splithelm', {}]],
      weapons: [{ id: 'halberd', slot: 'handR' }], posture: 'proud',
    },
    clips: { attack3: EXTRA.thrust, special1: EXTRA.slam, special2: EXTRA.sweep },
    aliases: { thrust: 'attack3', slam: 'special1', sweep: 'special2' },
  },

  // --- brutes whose humanoid body is buried under bark, stone and soot ---------------------------------------------
  schrat: {
    spec: {
      height: 2.45, legRatio: 0.34, shoulderWidth: 0.86, bulk: 1.5, headScale: 1.75, neck: 0.02, armScale: 1.42, handScale: 1.9, footScale: 1.2, belly: 0.7, detail: 0,
      sleeves: 'none', legwear: 'none', mats: { torso: 'wood', sleeve: 'wood', legs: 'wood' },
      colors: { skin: 0x9a8460, torso: 0x8a7450, legs: 0x8a7450, pelvis: 0x6a5a40, boots: 0x6a5a40, glow: 0xffd08a },
      face: { eyes: 'glow', eyeColor: 0xd8f2a0, eyeSize: 0.8, browSize: 0, nose: 0, mouth: false, ears: 'none', width: 1.25, jaw: 1.3 }, hair: 'bald',
      outfit: [['mosshide', { antlers: false, beard: false, size: 1.15, moss: 0x7a9440, ridges: 3, coat: 22 }], ['bogmaw', {}], ['lures', { count: 1, glow: 0xffd08a, color: 0x7a6440, sockets: false }], ['reeds', { count: 7 }], ['rags', { count: 9, length: 0.34, color: 0x74853e }]],
      posture: 'brute', dodge: 'step',
    },
    clips: { attack1: EXTRA.slam, attack2: EXTRA.sweep, special1: EXTRA.stomp, special2: EXTRA.charge, roar: EXTRA.roar },
    aliases: { slam: 'attack1', smash: 'attack1', sweep: 'attack2', stomp: 'special1', charge: 'special2', taunt: 'roar', heavy: 'attack1' },
  },
  steinling: {
    spec: {
      height: 1.3, legRatio: 0.36, shoulderWidth: 0.82, bulk: 1.75, headScale: 0.95, neck: 0.1, armScale: 1.36, handScale: 1.7, footScale: 1.3, belly: 0.3, detail: 0,
      sleeves: 'none', feet: 'bare', legwear: 'none', mats: { torso: 'stone', sleeve: 'stone', legs: 'stone' },
      colors: { skin: 0x7a766e, torso: 0x6a665e, legs: 0x7a766e, pelvis: 0x5a5650, glow: 0xffc66a },
      face: { eyes: 'glow', eyeColor: 0xffc66a, eyeSize: 1.5, browSize: 0, nose: 0, mouth: false, ears: 'none', width: 1.1, jaw: 1.2 }, hair: 'bald',
      outfit: [['rockhide', { color: 0x9c978a, crystal: 0xffb85a, size: 1.05 }]],
      posture: 'brute', dodge: 'step',
    },
    clips: { attack1: EXTRA.slam, attack2: EXTRA.sweep, special1: EXTRA.stomp, roar: EXTRA.roar },
    aliases: { slam: 'attack1', smash: 'attack1', punch: 'attack2', stomp: 'special1', taunt: 'roar', heavy: 'attack1' },
  },
  russling: {
    spec: {
      height: 0.78, legRatio: 0.3, shoulderWidth: 0.34, bulk: 1.15, headScale: 1.95, armScale: 1.12, handScale: 1.6, neck: 0.05, belly: 0.8, detail: 0,
      sleeves: 'none', legwear: 'none', mats: { torso: 'stone', sleeve: 'stone', legs: 'stone' },
      colors: { skin: 0x5a514d, torso: 0x544b47, legs: 0x4a423e, pelvis: 0x4a423e, boots: 0x3c3532, glow: 0xff8a30 },
      face: { eyes: 'none', browSize: 0, nose: 0, mouth: false, ears: 'none', width: 1.25, jaw: 1.2 }, hair: 'bald',
      outfit: [['sootcoat', {}], ['cracks', { count: 7, color: 0xff7a26, strength: 1.3, width: 2.0, seed: 19 }]],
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
