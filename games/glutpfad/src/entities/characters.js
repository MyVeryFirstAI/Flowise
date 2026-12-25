// Character factory: buildCharacter(id) for the three protectors, Milo and every registered model; buildHumanoid(spec)
// is the expressive generic builder used for enemies and NPCs. One skinned mesh (one draw call) per character,
// weapons and gear are embedded into that mesh.
import * as THREE from '../three.js';
import { buildHumanoidBlueprint, Rig, HERO_FILL } from './rig.js';
import { Animator, solveArm } from './anim.js';
import { weaponAttachment } from './weapons.js';
import { smoothstep } from '../core/util.js';
import './creatures/heroes.js';

const registry = new Map();
const blueprintCache = new Map();
const specCache = new WeakMap();
const _v = new THREE.Vector3();
/** Aura colour of elites: hot red-orange that no regular enemy light uses. */
export const ELITE_AURA = 0xff4a1e;

/**
 * Register a model builder so buildCharacter(id, opts) resolves it. builder(opts, id) must return the character object
 * ({group, rig, anim, sockets, height, radius, dispose}) – usually by calling buildHumanoid(spec, opts).
 */
export function registerModel(id, builder) { registry.set(id, builder); }

/** Register a humanoid model from a spec (see buildHumanoid). opts passed to buildCharacter may override spec fields. */
export function registerHumanoid(id, spec) {
  registerModel(id, (opts = {}) => buildHumanoid(mergeSpec(spec, opts), { ...opts, cacheKey: id + '|' + overrideKey(opts) }));
}

/** True if a model id has been registered. */
export function hasModel(id) { return registry.has(id); }
/** All registered model ids. */
export function modelIds() { return [...registry.keys()]; }

const OVERRIDE_FIELDS = ['colors', 'face', 'hair', 'beard', 'weapons', 'outfit', 'posture', 'holds', 'height', 'bulk', 'headScale'];
function overrideKey(opts) {
  const o = {};
  for (const f of OVERRIDE_FIELDS) if (opts[f] !== undefined) o[f] = opts[f];
  return Object.keys(o).length ? JSON.stringify(o) : '';
}
function mergeSpec(spec, opts) {
  const out = { ...spec };
  for (const f of OVERRIDE_FIELDS) {
    if (opts[f] === undefined) continue;
    out[f] = (f === 'colors' || f === 'face') ? { ...(spec[f] ?? {}), ...opts[f] } : opts[f];
  }
  return out;
}

const SLOT_SIDE = { handR: 'R', armR: 'R', handL: 'L', armL: 'L', lantern: 'L' };

/**
 * Build a humanoid character.
 * @param {object} spec  Everything rig.humanoidSpec accepts (height, legRatio, shoulderWidth, bulk, headScale, armScale, neck,
 *   belly, bust, footScale, handScale, detail, colors{}, face{}, hair, beard, sleeves, feet, hands, legwear, mats{}, outfit[],
 *   tail, horns, lantern) plus:
 *   weapons: ['sword' | {id, slot?, name?, opts?, hidden?, scale?, pos?, rot?, stow?}] – embedded into the mesh,
 *   holds: {L?, R?} arm poses (default: from the weapons), posture: name|pose, dodge: 'roll'|'step', runSpeed, glow, scale.
 * @param {object} [opts] { scale, cacheKey, seed }
 * @returns {{id:string, group:THREE.Group, rig:Rig, anim:Animator, sockets:object, height:number, radius:number,
 *   weapons:object, bow:object|null, setWeaponVisible:Function, stowWeapon:Function, setGlow:Function, setElite:Function, flash:Function, dispose:Function}}
 */
export function buildHumanoid(spec, opts = {}) {
  let bp = opts.cacheKey ? blueprintCache.get(opts.cacheKey) : specCache.get(spec);
  if (!bp) {
    const weapons = (spec.weapons ?? []).map((w) => (typeof w === 'string' ? weaponAttachment(w) : weaponAttachment(w.id, w)));
    bp = buildHumanoidBlueprint({ ...spec, attachments: [...(spec.attachments ?? []), ...weapons] });
    bp.cached = true;
    if (opts.cacheKey) blueprintCache.set(opts.cacheKey, bp); else specCache.set(spec, bp);
  }
  const rig = new Rig(bp, { seed: opts.seed, dusk: spec.dusk, fill: spec.fill });
  const scale = (opts.scale ?? 1) * (spec.scale ?? 1);
  const group = new THREE.Group();
  group.name = 'character:' + (opts.id ?? spec.id ?? 'humanoid');
  rig.group.scale.setScalar(scale);
  group.add(rig.group);

  const anim = new Animator(rig, { dodge: spec.dodge ?? 'roll', runSpeed: spec.runSpeed });
  if (spec.posture) anim.setPosture(spec.posture);
  const holds = { ...(spec.holds ?? {}) };
  let bow = null;
  for (const name in rig.weapons) {
    const w = rig.weapons[name], side = SLOT_SIDE[w.def.slot];
    if (side && holds[side] === undefined && w.def.meta?.hold) holds[side] = w.def.meta.hold;
    if (w.def.meta?.control) {
      const parts = { main: w.bone };
      for (const sub in w.def.subBones) parts[sub] = rig.bones[w.def.subBones[sub]];
      w.control = w.def.meta.control(parts, new THREE.Quaternion().fromArray(w.def.quat));
      if (w.def.id === 'bow') bow = w;
    }
  }
  if (holds.L) anim.setHold('L', holds.L);
  if (holds.R) anim.setHold('R', holds.R);
  if (spec.glow != null) rig.setGlow(spec.glow);

  if (bow) {
    // While the bow is drawn the string hand is locked onto the nock (arm IK), so string, arrow and hand always agree.
    const ctrl = bow.control, nock = rig.sockets.nock;
    anim.addHook((a) => {
      const d = bow.stowed || !bow.visible ? 0 : a.draw;
      ctrl.setDraw(d);
      ctrl.setArrow(d > 0.03);
      if (d <= 0.02) return;
      nock.updateWorldMatrix(true, false);
      solveArm(rig, 'R', _v.setFromMatrixPosition(nock.matrixWorld), smoothstep(0.03, 0.4, d));
    });
  }

  const character = {
    id: opts.id ?? spec.id ?? 'humanoid',
    group, rig, anim,
    sockets: rig.sockets,
    height: bp.height * scale,
    radius: (spec.radius ?? bp.radius) * scale,
    weapons: rig.weapons,
    bow: bow ? bow.control : null,
    /** setWeaponVisible(visible) for all weapons or setWeaponVisible(name, visible). */
    setWeaponVisible(a, b) { rig.setWeaponVisible(a, b); },
    /** Sheathe / draw an embedded weapon (moves it to its stow slot); also releases / restores the arm hold. */
    stowWeapon(name, stowed = true) {
      const w = rig.weapons[name];
      if (!w) return;
      rig.stowWeapon(name, stowed);
      const side = SLOT_SIDE[w.def.slot];
      if (side && w.def.stow) anim.setHold(side, stowed ? null : holds[side]);
    },
    setGlow(v) { rig.setGlow(v); },
    flash(color, strength, dur) { rig.flash(color, strength, dur); },
    /** Elite look: pulsing coloured aura around the silhouette; false removes it. */
    setElite(on = true, color = ELITE_AURA) { rig.setAura(on ? color : null); },
    dispose() { rig.dispose(); group.removeFromParent(); },
  };
  return character;
}

/** Dispose all cached blueprint geometries (call when no character is alive, e.g. on a full reset). */
export function disposeCharacterCache() {
  for (const bp of blueprintCache.values()) { bp.cached = false; if (bp.refs <= 0) bp.geometry.dispose(); }
  blueprintCache.clear();
}

// ---------------------------------------------------------------------------------------------------------------------
// The party
// ---------------------------------------------------------------------------------------------------------------------
/**
 * Sylwen Nachtlaub – elven ranger: brown skin, sage-green braid, rust and moss layered cloaks cut on the slant, a cape of
 * leaf scales over the bow shoulder, tall recurve bow with a drop of lantern glass.
 */
export const SPEC_ELF = {
  id: 'elf', fill: HERO_FILL, height: 1.85, legRatio: 0.53, shoulderWidth: 0.38, bulk: 0.9, headScale: 0.96, neck: 1.15, armScale: 1.03, bust: 0.5, footScale: 0.95,
  colors: { skin: 0xa87850, hair: 0xa8a878, brow: 0x6a6440, eye: 0xb87820, torso: 0x7d8a5a, sleeve: 0xd2c4a0, legs: 0x66583f, boots: 0x7a4c2c, belt: 0x4a3020,
    cloak: 0x66793f, lining: 0x33401f, trim: 0xd0a24e, metal: 0x9c9f94, accent: 0xb5582a, glow: 0xffb054 },
  face: { jaw: 0.86, nose: 0.75, ears: 'long', earSize: 0.85, brow: 0.04, browSize: 0.8, eyeSize: 1.15, lips: 0x7c3f30, cheeks: 0.35 },
  hair: { style: 'braid', side: 'R', beads: 10, volume: 1.35, fringe: true, tie: 0xb5582a, rings: 0xb5582a },
  outfit: [['boots', { height: 0.9, cuff: 0xb5582a }], ['skirt', { length: 0.36, color: 0x7d8a5a, mat: 'leather', flare: 0.34, split: 'front', trim: 0xb5582a }],
    ['vest', { color: 0x9a5430, mat: 'leather', gap: 0.12 }], ['belt', { buckleColor: 0xd0a24e, width: 1.3 }], ['pouch', { side: 'L' }], ['strap', { side: 'R', color: 0x4a3020 }],
    ['bracers', { mat: 'leather', color: 0x8a5230 }],
    ['cloak', { length: 0.74, color: 0x66793f, mantle: false, sides: [1.1, 0.55], slant: 0.3, tattered: true, bones: 3 }],
    ['cloak', { id: 'capeB', length: 0.42, color: 0xb5582a, lining: 0x5a2a16, mantle: false, sides: [0.35, 1.2], slant: -0.24, tattered: true, bones: 2, out: 0.03, seed: 7 }],
    ['hood', { up: false, color: 0x66793f }], ['leafcape', { side: 'L', vein: 0xffb054 }], ['quiver', { at: 'hip', fletch: 0xe8ddc0, color: 0x7a4c2c }]],
  weapons: [{ id: 'bow', slot: 'handL', opts: { length: 1.62, color: 0x8a5a34, tips: 0xe6d9b4, grip: 0xb5582a, charm: 0xffb054 } }],
  dodge: 'roll',
};

/**
 * Dagna Erzhand – dwarven rune smith: copper braids in brass rings, forge apron of rune plates over a quilted ochre coat,
 * broad bearded axe, round rune shield.
 */
export const SPEC_DWARF = {
  id: 'dwarf', fill: HERO_FILL, height: 1.35, legRatio: 0.41, shoulderWidth: 0.56, bulk: 1.46, headScale: 1.16, neck: 0.6, armScale: 1.12, belly: 0.25, bust: 0.35,
  handScale: 1.12, footScale: 1.18,
  colors: { skin: 0xd0977c, hair: 0xc8622a, eye: 0x2f6d7c, torso: 0xc29a52, sleeve: 0xc29a52, legs: 0x5b4a40, boots: 0x5a3c28, belt: 0x4a2e1e,
    metal: 0x9a9ea8, trim: 0xd09a3c, cloak: 0x5a3c28, glow: 0x6ccfff, accent: 0x8e3626 },
  face: { width: 1.08, jaw: 1.12, nose: 1.25, cheeks: 0.5, browSize: 1.1, brow: 0.02, eyeSize: 1.05, lips: 0x8c4636 },
  hair: { style: 'braids2', volume: 1.3, beads: 9, tie: 0xd09a3c, rings: 0xe0ac48 },
  outfit: [['boots', { height: 0.72, cuff: 0x8e3626 }], ['greaves', { color: 0x7f828c }], ['skirt', { length: 0.42, color: 0x8e3626, flare: 0.28, trim: 0xd09a3c }],
    ['runeapron', { plate: 0x9a9ea8, rune: 0x6ccfff, trim: 0xd09a3c }], ['belt', { width: 1.5 }], ['tassets', { color: 0x7f828c }],
    ['pauldrons', { style: 'layered', size: 1.12, trim: 0xd09a3c, side: 'R', rune: 0x6ccfff }], ['pauldrons', { size: 0.95, trim: 0xd09a3c, side: 'L' }],
    ['bracers', { color: 0x7f828c, rune: 0x6ccfff }], ['collar', { color: 0x7a5636, size: 1.05 }], ['helmet', { style: 'circlet', color: 0xd09a3c, gem: 0x6ccfff }]],
  weapons: [{ id: 'axe', slot: 'handR', opts: { rune: 0x6ccfff, head: 1.2, length: 0.92 } },
    { id: 'shield_round', slot: 'armL', opts: { radius: 0.31, rune: 0x6ccfff, color: 0x8e3626, rim: 0xd09a3c } }],
  dodge: 'step',
};

/**
 * Kael Rabenmark – human blade mage: long slate officer's coat with a burnt, still smouldering hem and pale facings, one
 * heavy gauntlet with ember-orange runes, straight sword, a white lock in his dark hair.
 */
export const SPEC_HUMAN = {
  id: 'human', fill: HERO_FILL, height: 1.8, legRatio: 0.51, shoulderWidth: 0.46, bulk: 1.04, neck: 1,
  colors: { skin: 0xc99b7a, hair: 0x4a3a32, eye: 0x5a4634, torso: 0x6c7a88, sleeve: 0x6c7a88, legs: 0x8a8272, boots: 0x4a3a32, belt: 0x5a3c28,
    metal: 0x9aa0aa, trim: 0xc9a24a, cloak: 0x6c7a88, glow: 0xff8c32, accent: 0x8a3a2a },
  face: { jaw: 1.04, nose: 1.0, brow: 0.05 },
  hair: { style: 'short', volume: 1.15, fringe: true, streak: 0xe6ddd0 },
  beard: { style: 'stubble' },
  outfit: [['boots', { height: 0.84, cuff: 0x6a5040 }], ['skirt', { length: 0.82, split: 'front', flare: 0.42, color: 0x6c7a88, inner: 0xa8977a, singe: 0xe0591a, rows: 6 }],
    ['coat', { color: 0x6c7a88, facing: 0xcfbf9c }], ['belt', { width: 1.4, color: 0x5a3c28 }], ['pouch', { side: 'R' }], ['cuffs', { side: 'R', color: 0xcfbf9c }],
    ['pauldrons', { side: 'R', style: 'layered', size: 0.86, trim: 0xc9a24a }], ['runeGlove', { side: 'L' }], ['strap', { side: 'L', color: 0x5a3c28 }]],
  weapons: [{ id: 'sword', slot: 'handR', opts: { length: 0.92 } }],
  dodge: 'roll',
};

/**
 * Milo Distelkamm – halfling apprentice of the lamp wardens: chestnut curls with a stubborn tuft, mustard waistcoat, oil-vial
 * bandolier, a thistle on the breast, plum cloak with bright patches, bare feet and the onion-shaped brass lamp.
 */
export const SPEC_HALFLING = {
  id: 'halfling', fill: HERO_FILL, height: 1.05, legRatio: 0.4, shoulderWidth: 0.32, bulk: 1.2, headScale: 1.2, neck: 0.6, belly: 0.75, footScale: 1.4, handScale: 1.05,
  feet: 'bare', legwear: 'short', lantern: 'handL',
  colors: { skin: 0xdba27e, hair: 0x9a5a2e, eye: 0x4a7a4a, torso: 0xe6d8b4, sleeve: 0xe6d8b4, legs: 0x4f6a72, belt: 0x5a3c24, trim: 0xd0a24e,
    cloak: 0x74486a, lining: 0x3c2438, accent: 0xd6a032, glow: 0xffb054 },
  face: { width: 1.08, jaw: 0.94, nose: 1.1, cheeks: 1.2, eyeSize: 1.25, brow: -0.24, browSize: 0.9 },
  hair: { style: 'curly', volume: 1.05, count: 26, tuft: 5 },
  outfit: [['vest', { color: 0xd6a032, buttons: 0x7a4a28 }], ['belt', { width: 0.9, color: 0x5a3c24 }], ['oilbelt', { side: 'R' }], ['pouch', { side: 'R' }],
    ['scarf', { color: 0x5f8f86, tail: false }], ['thistle', { side: 'L' }],
    ['cloak', { length: 0.58, tattered: true, bones: 3, mantle: false, patches: [[-0.45, 0.45, 0xd6a032], [0.4, 0.66, 0x5f8f86], [0.05, 0.26, 0xc9654a]] }]],
  weapons: [{ id: 'lantern', slot: 'lantern', opts: { size: 1.0 } }],
  holds: { L: 'lantern' },
  posture: 'timid', dodge: 'step',
};

registerHumanoid('elf', SPEC_ELF);
registerHumanoid('dwarf', SPEC_DWARF);
registerHumanoid('human', SPEC_HUMAN);
registerHumanoid('halfling', SPEC_HALFLING);

// ---------------------------------------------------------------------------------------------------------------------
// Fallback for ids nobody registered: a plain traveller whose palette and build are derived from the id.
// ---------------------------------------------------------------------------------------------------------------------
function hashId(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function fallbackSpec(id) {
  const h = hashId(String(id));
  const pick = (arr, shift) => arr[(h >>> shift) % arr.length];
  const cloth = pick([0x5a4a3a, 0x3f4a3a, 0x4a3f52, 0x58483a, 0x3a4452, 0x5c3f34], 0);
  return {
    id, height: 1.62 + ((h >>> 4) % 22) / 100, bulk: 0.92 + ((h >>> 9) % 26) / 100, detail: 0,
    colors: { torso: cloth, legs: pick([0x2f2a26, 0x3a3228, 0x2a2e33], 6), hair: pick([0x2a1e16, 0x5a4024, 0x8a8478, 0x3a2a1c], 12),
      skin: pick([0xc79a7a, 0xb88868, 0xd4ab8e], 15), cloak: pick([0x3a3a34, 0x2c3a2c, 0x3f3026], 18) },
    hair: { style: pick(['short', 'long', 'bun', 'ponytail'], 21) },
    outfit: [['boots', {}], ['skirt', { length: 0.34 }], ['belt', {}], ...(h & 1 ? [['hood', { up: false }]] : [['scarf', { color: 0x6a3a2a }]])],
  };
}

/**
 * Build the visual for any model id ('elf' | 'dwarf' | 'human' | 'halfling' | every id registered via registerModel).
 * Unknown ids fall back to a generic humanoid, so this never throws for a missing model.
 * opts: { scale?, colors?, face?, hair?, beard?, weapons?, outfit?, posture?, holds?, height?, bulk?, headScale?, seed? }
 * @returns {{group:THREE.Group, rig:object, anim:object, sockets:{handR,handL,back,head,lantern}, height:number, radius:number,
 *   setWeaponVisible:Function, dispose:Function}}
 */
export function buildCharacter(id, opts = {}) {
  const builder = registry.get(id);
  let character;
  if (builder) character = builder(opts, id);
  else {
    const key = 'fallback:' + id;
    character = buildHumanoid(mergeSpec(fallbackSpec(id), opts), { ...opts, cacheKey: key + '|' + overrideKey(opts) });
  }
  character.id = id;
  character.group.name = 'character:' + id;
  return character;
}
