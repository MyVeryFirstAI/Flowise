// Colour palettes of the prop set, per biome. All values are sRGB hex.

/**
 * leaf: crown colours [shade, light] · grass: [root, tip] · cap: colour that settles on top of rocks and ruins
 * capK: its strength · rock: tint of loose rock · stone: masonry tint · wood: timber tint · flowers: blossom colours
 * shroom: glow of mushrooms · crystal: glow of crystals · tree: default species · snowy: snow lies on things
 */
export const BIOME_LOOK = {
  meadow:   { leaf: [0x24381a, 0x587a2e], grass: [0x232c18, 0x4c5a2e], cap: 0x46582a, capK: 0.55, rock: 0x8f8c84, stone: 0x9a968c, wood: 0x8a7256,
              flowers: [0xe9e2cc, 0xdcb445, 0x9a6fcf], shroom: 0xffb45a, crystal: 0x5fb8ff, tree: 'oak', snowy: false },
  forest:   { leaf: [0x16281a, 0x3c5c2a], grass: [0x182212, 0x384a28], cap: 0x34482a, capK: 0.8, rock: 0x7c7c74, stone: 0x86857c, wood: 0x6e5a44,
              flowers: [0xcfd8e8, 0x8fb0e0, 0xe8e0a0], shroom: 0x6affd0, crystal: 0x6adfff, tree: 'oak', snowy: false },
  marsh:    { leaf: [0x23281a, 0x5c5e30], grass: [0x1e2218, 0x48492a], cap: 0x2e3620, capK: 0.7, rock: 0x6a6e68, stone: 0x777870, wood: 0x5c4f3e,
              flowers: [0xd8d0a0, 0xb8c070, 0xe0e0d0], shroom: 0xa8ff6a, crystal: 0x8affc0, tree: 'willow', snowy: false },
  highland: { leaf: [0x343218, 0x7a6e2e], grass: [0x2c2e1c, 0x5e603a], cap: 0x7a7a52, capK: 0.4, rock: 0x98948c, stone: 0x9c978e, wood: 0x80684c,
              flowers: [0x9a5fae, 0xc084c8, 0xe8d8a0], shroom: 0xffa050, crystal: 0xffc070, tree: 'pine', snowy: false },
  mine:     { leaf: [0x1c2420, 0x3a4a3c], grass: [0x1c201c, 0x3c443a], cap: 0x2a2826, capK: 0.2, rock: 0x7c746c, stone: 0x857c72, wood: 0x7c6248,
              flowers: [0x8adcf0, 0x70b8e0, 0xb0f0e8], shroom: 0x58e4ff, crystal: 0x4fd8ff, tree: 'dead', snowy: false },
  mountain: { leaf: [0x18302c, 0x3a5a4c], grass: [0x3a403a, 0x70766c], cap: 0xe6edf5, capK: 1, rock: 0x8a8e94, stone: 0x92969c, wood: 0x6c5c4c,
              flowers: [0xdfe8f5, 0xb8c8e8, 0xf0f0f0], shroom: 0x9ad8ff, crystal: 0x9ad0ff, tree: 'frostpine', snowy: true },
  ruins:    { leaf: [0x28321c, 0x5e6c30], grass: [0x262a1a, 0x525838], cap: 0x4a5430, capK: 0.6, rock: 0x9a958a, stone: 0xa8a295, wood: 0x74604a,
              flowers: [0xe0d8c0, 0xc8a050, 0xa8a8d0], shroom: 0xffc878, crystal: 0xc8a0ff, tree: 'birch', snowy: false },
  grove:    { leaf: [0x1e3c3a, 0x6aa090], grass: [0x20382e, 0x5a8872], cap: 0x3a5a48, capK: 0.6, rock: 0xa0a8a8, stone: 0xb8c0c0, wood: 0xa89c88,
              flowers: [0xbfe6ff, 0xe8f4ff, 0xd0c0ff], shroom: 0x9ad8ff, crystal: 0xa8e0ff, tree: 'silverleaf', snowy: false },
  waste:    { leaf: [0x1c2c30, 0x4a6468], grass: [0x66707a, 0xa8b4c0], cap: 0xe8eff7, capK: 1, rock: 0x6c7480, stone: 0x7c8490, wood: 0x5c5450,
              flowers: [0xdfefff, 0xb0d8f0, 0xffffff], shroom: 0x8ac8ff, crystal: 0x8fd4ff, tree: 'frostpine', snowy: true },
  citadel:  { leaf: [0x1a1a1c, 0x3a3436], grass: [0x1c1a1c, 0x40383a], cap: 0x1c1a1e, capK: 0.3, rock: 0x68656e, stone: 0x747079, wood: 0x5c4b41,
              flowers: [0xb04060, 0x804070, 0xd09090], shroom: 0xff5a3a, crystal: 0xc050ff, tree: 'dead', snowy: false },
};

/** Look of a biome (meadow when unknown). */
export function biomeLook(biome) { return BIOME_LOOK[biome] ?? BIOME_LOOK.meadow; }

/** Fixed colours shared by many props. */
export const C = {
  barkDark: 0x2a2019, bark: 0x54432f, barkLight: 0x77644a,
  timber: 0x4a3524, timberDark: 0x2e2118, plank: 0x8a6c4a, plankLight: 0xa88a62, plankOld: 0x6a5a48,
  plaster: 0xcbbf9f, plasterDirty: 0x9a8f74,
  thatch: 0xb49a5a, thatchDark: 0x6e5a34, thatchOld: 0x8a7a50,
  stone: 0x9a968c, stoneDark: 0x5f5c56, stoneLight: 0xbab5a8,
  iron: 0x4a4c52, ironDark: 0x24252a, steel: 0x9aa0a8, brass: 0xc09a4a, gold: 0xe0b850,
  snow: 0xe8eef6, ice: 0xb8dcf0, bone: 0xd8cfb4,
  canvas: 0xb8aa88, canvasDark: 0x7a6f58, rope: 0x9a865c,
  red: 0x8a2a22, blue: 0x2c4a7a, green: 0x35603a, violet: 0x5a3a6a,
  window: 0xffb050, rune: 0x6ac8ff, fire: 0xff7a1a,
};
