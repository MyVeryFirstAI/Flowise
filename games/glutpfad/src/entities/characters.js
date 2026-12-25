// Character factory: buildCharacter(id) for the three protectors, Milo and every registered model; buildHumanoid(spec)
// is the expressive generic builder used for enemies and NPCs. One skinned mesh (one draw call) per character,
// weapons and gear are embedded into that mesh.
import * as THREE from '../three.js';
import { buildHumanoidBlueprint, Rig } from './rig.js';
import { Animator } from './anim.js';
import { weaponAttachment } from './weapons.js';
import { smoothstep } from '../core/util.js';

const registry = new Map();
const blueprintCache = new Map();
const specCache = new WeakMap();
const _v = new THREE.Vector3();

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
 *   weapons:object, bow:object|null, setWeaponVisible:Function, stowWeapon:Function, setGlow:Function, flash:Function, dispose:Function}}
 */
export function buildHumanoid(spec, opts = {}) {
  let bp = opts.cacheKey ? blueprintCache.get(opts.cacheKey) : specCache.get(spec);
  if (!bp) {
    const weapons = (spec.weapons ?? []).map((w) => (typeof w === 'string' ? weaponAttachment(w) : weaponAttachment(w.id, w)));
    bp = buildHumanoidBlueprint({ ...spec, attachments: [...(spec.attachments ?? []), ...weapons] });
    bp.cached = true;
    if (opts.cacheKey) blueprintCache.set(opts.cacheKey, bp); else specCache.set(spec, bp);
  }
  const rig = new Rig(bp, { seed: opts.seed });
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
    // The string follows the drawing hand while the bow is drawn (uses last frame's matrices).
    const ctrl = bow.control, hand = rig.sockets.handR, nock = new THREE.Vector3();
    anim.addHook((a) => {
      const d = a.draw;
      if (d > 0.02 && !bow.stowed) {
        _v.setFromMatrixPosition(hand.matrixWorld);
        bow.bone.worldToLocal(_v);
        ctrl.setDraw(d);
        nock.copy(bow.bone.children.includes(ctrl.stringBone) ? ctrl.stringBone.position : _v);
        ctrl.setDraw(d, nock.lerp(_v, smoothstep(0.2, 0.7, d)));
      } else ctrl.setDraw(0);
      ctrl.setArrow(d > 0.04);
    });
    ctrl.stringBone = rig.bones[bow.def.subBones.string];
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
/** Sylwen Nachtlaub – elven ranger: dark green hooded cloak, leather armour, silver-blonde braid, longbow, quiver. */
export const SPEC_ELF = {
  id: 'elf', height: 1.85, legRatio: 0.53, shoulderWidth: 0.37, bulk: 0.86, headScale: 0.97, neck: 1.25, armScale: 1.03, bust: 0.5, footScale: 0.92,
  colors: { skin: 0xd9b89e, hair: 0xd8d0b0, eye: 0x2f4a34, torso: 0x4b3927, sleeve: 0x2c3a2a, legs: 0x26261f, boots: 0x33261a, belt: 0x241a12,
    cloak: 0x1d3023, lining: 0x121c15, trim: 0xb7a468, metal: 0x8c8f8a, accent: 0x5a6b3a },
  face: { jaw: 0.9, nose: 0.8, ears: 'long', earSize: 1.0, brow: -0.06, browSize: 0.85, eyeSize: 1.08, eyeColor: 0x3f6a48 },
  hair: { style: 'braid', length: 0.42, beads: 9, volume: 1.0, tie: 0x5a6b3a },
  outfit: [['boots', { height: 0.86, cuff: 0x4a3826 }], ['skirt', { length: 0.3, color: 0x4b3927, mat: 'leather', flare: 0.28, trim: 0x2a2015 }],
    ['belt', { buckleColor: 0xb7a468 }], ['pouch', { side: 'L' }], ['strap', { side: 'R' }],
    ['bracers', { mat: 'leather', color: 0x3c2c1c }], ['cloak', { length: 0.66, clasp: 0xb7a468 }], ['hood', { up: false }],
    ['quiver', { at: 'hip', fletch: 0xd9d2bf }]],
  weapons: [{ id: 'bow', slot: 'handL', opts: { length: 1.5 } }],
  dodge: 'roll',
};

/** Dagna Erzhand – dwarven rune warrior: copper braids, mail, rune-engraved plates, bearded axe and round shield. */
export const SPEC_DWARF = {
  id: 'dwarf', height: 1.35, legRatio: 0.41, shoulderWidth: 0.56, bulk: 1.5, headScale: 1.14, neck: 0.5, armScale: 1.12, belly: 0.25, bust: 0.35,
  handScale: 1.12, footScale: 1.18,
  colors: { skin: 0xcf9676, hair: 0xb4551f, eye: 0x2a2018, torso: 0x70747c, sleeve: 0x666a72, legs: 0x392e27, boots: 0x281e17, belt: 0x3a2618,
    metal: 0x8b8e96, trim: 0xb8862f, cloak: 0x4a3524, glow: 0x6ccfff, accent: 0x7a2e22 },
  mats: { torso: 'mail', sleeve: 'mail' },
  face: { width: 1.08, jaw: 1.14, nose: 1.3, cheeks: 0.5, browSize: 1.15, brow: 0.02, eyeSize: 1.05 },
  hair: { style: 'braids2', volume: 1.25, beads: 7, tie: 0xb8862f },
  outfit: [['boots', { height: 0.72, cuff: 0x4a3524 }], ['greaves', {}], ['skirt', { length: 0.3, color: 0x666a72, mat: 'mail', flare: 0.22, trim: 0xb8862f }],
    ['belt', { width: 1.5 }], ['tassets', {}], ['breastplate', { rune: 0x6ccfff, trim: 0xb8862f }],
    ['pauldrons', { style: 'layered', size: 1.22, trim: 0xb8862f, rune: 0x6ccfff }], ['bracers', { rune: 0x6ccfff }],
    ['collar', { color: 0x3a2a1e, size: 1.15 }], ['helmet', { style: 'circlet', color: 0xb8862f, gem: 0x6ccfff }]],
  weapons: [{ id: 'axe', slot: 'handR', opts: { rune: 0x6ccfff, head: 1.12, length: 0.92 } },
    { id: 'shield_round', slot: 'armL', opts: { radius: 0.31, rune: 0x6ccfff, color: 0x4a3626 } }],
  dodge: 'step',
};

/** Kael Rabenmark – human blade mage: dark blue-grey coat, light plates, long sword, glowing rune glove on the off hand. */
export const SPEC_HUMAN = {
  id: 'human', height: 1.8, legRatio: 0.5, shoulderWidth: 0.44, bulk: 1.0, neck: 1,
  colors: { skin: 0xbd8e6c, hair: 0x1c1816, eye: 0x1a1612, torso: 0x2e3947, sleeve: 0x2e3947, legs: 0x22242a, boots: 0x1c1815, belt: 0x241c16,
    metal: 0x7d848e, trim: 0x9a8a5c, cloak: 0x2e3947, glow: 0xff8c32, glove: 0x1a181e, accent: 0x6a2a24 },
  face: { jaw: 1.06, nose: 1.0, brow: 0.06 },
  hair: { style: 'short', volume: 1 },
  beard: { style: 'stubble' },
  hands: 'gloveL',
  outfit: [['boots', { height: 0.78 }], ['greaves', { knee: true }], ['skirt', { length: 0.52, split: 'front', flare: 0.3, trim: 0x1c232d, top: null }],
    ['belt', {}], ['pouch', { side: 'R' }], ['breastplate', { color: 0x717882 }], ['pauldrons', { side: 'R', style: 'layered', size: 1.0 }],
    ['bracers', { side: 'R' }], ['runeGlove', { side: 'L' }], ['collar', { fur: false, color: 0x26303c, size: 0.9 }], ['scarf', { color: 0x6a2a24, tail: false, size: 0.8 }]],
  weapons: [{ id: 'sword', slot: 'handR', opts: { length: 0.9 } }],
  dodge: 'roll',
};

/** Milo Distelkamm – halfling lamp-warden's apprentice: curly brown hair, mustard waistcoat, patched cloak, bare feet, lantern. */
export const SPEC_HALFLING = {
  id: 'halfling', height: 1.05, legRatio: 0.42, shoulderWidth: 0.31, bulk: 1.12, headScale: 1.22, neck: 0.6, belly: 0.75, footScale: 1.5, handScale: 1.05,
  feet: 'bare', legwear: 'short', lantern: 'handL',
  colors: { skin: 0xdcaa86, hair: 0x5b3a22, eye: 0x2a1c12, torso: 0xd5c6a4, sleeve: 0xd5c6a4, legs: 0x4a3626, belt: 0x4a3420, trim: 0xb8923a,
    cloak: 0x47583a, lining: 0x2a3524, accent: 0xc2952c, glow: 0xffb054 },
  face: { width: 1.08, jaw: 0.94, nose: 1.1, cheeks: 1, eyeSize: 1.3, brow: -0.24, browSize: 0.9 },
  hair: { style: 'curly', volume: 1.05, count: 24 },
  outfit: [['vest', { color: 0xc2952c, buttons: 0x7a5a28 }], ['belt', { width: 0.9, color: 0x4a3420 }], ['pouch', { side: 'R' }],
    ['scarf', { color: 0x8a3a2a, side: 'R', length: 0.24 }],
    ['cloak', { length: 0.56, tattered: true, bones: 3, patches: [[-0.45, 0.45, 0x7a5a3a], [0.4, 0.68, 0x5a3f52], [0.05, 0.28, 0x8a7a4a]], clasp: 0xb8923a }]],
  weapons: [{ id: 'lantern', slot: 'lantern', opts: { size: 0.86 } }],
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
