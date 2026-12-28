// Files of the realistic world: loads them once, unpacks world.glb and packs the picture layers into array textures.
import * as THREE from '../../src/three.js';
import { unpack } from './unpack.js';                    // untouched when glb.js has already done it

const DIR = new URL('../assets/world/', import.meta.url).href;
export const GROUND_LAYERS = 8, SOLID_LAYERS = 18, ROCK_LAYERS = 4;
/** Layers of the houses (10–12) and things (13–15) of the chapter: may be missing, then they are plain grey. */
const LATER = /^s1[0-5]_/, SKIES = ['sky_grey.webp', 'sky.webp', 'sky_clear.webp'];
const names = (p, n) => Array.from({ length: n }, (_, i) => [`${p}${i}_d.webp`, `${p}${i}_n.jpg`]).flat();
/** Houses, well, walls and fire place of the pilot scene; the chapter has its own. */
export const YARD_FILE = 'yard.glb';
/** Every file of the world, relative to assets/world/ (for a loading bar). */
export const WORLD_FILES = ['world.glb', ...SKIES, 'plants.webp', 'forest.webp', 'forest_n.jpg', ...names('g', GROUND_LAYERS), ...names('s', SOLID_LAYERS), ...names('r', ROCK_LAYERS)];

// main.js sends these fetches through glb.js (progress and repeated tries).
const files = new Map();                 // name → Promise<Blob>
const grab = (name) => {
  if (!files.has(name)) files.set(name, fetch(DIR + name).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.blob(); })
    .catch((err) => { files.delete(name); throw err; }));
  return files.get(name);
};
/** Bring all files into memory. onProgress(done, total) counts files. */
export async function fetchWorld(onProgress, more = []) {
  let done = 0;
  await Promise.all([...WORLD_FILES, ...more].map((n) => grab(n).catch((err) => { if (!LATER.test(n)) throw err; }).then(() => onProgress?.(++done, WORLD_FILES.length))));
}

const RAW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

async function pixels(name, size, height = size) {
  let file;
  try { file = await grab(name); } catch (err) { if (!LATER.test(name)) throw err; return new Uint8ClampedArray(size * height * 4).fill(/_n/.test(name) ? 128 : 90); }
  const bmp = await createImageBitmap(file, RAW);
  const c = document.createElement('canvas');
  c.width = size; c.height = height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, size, height);
  bmp.close?.();
  return g.getImageData(0, 0, size, height).data;
}

/** The three evenings in one array: grey, dusk, clear. */
async function skies(w) {
  const h = w / 4, read = async () => { const data = new Uint8Array(w * h * 4 * SKIES.length); for (let i = 0; i < SKIES.length; i++) data.set(await pixels(SKIES[i], w, h), i * w * h * 4); return data; };
  const t = new THREE.DataArrayTexture(await read(), w, h, SKIES.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  t.onUpdate = () => { t.image.data = null; };
  t.refill = async () => { t.image.data = await read(); t.needsUpdate = true; };
  return t;
}

/** Array texture of n layers; `alphaFrom` names the pictures whose blue channel goes into alpha. */
async function layers(prefix, kind, n, size, srgb, aniso, alphaFrom) {
  const read = async () => {
    const data = new Uint8Array(size * size * 4 * n);
    for (let i = 0; i < n; i++) {                        // one after the other keeps the memory peak low
      const px = await pixels(`${prefix}${i}_${kind}`, size), at = i * size * size * 4;
      data.set(px, at);
      if (alphaFrom) { const h = await pixels(`${prefix}${i}_${alphaFrom}`, size); for (let k = 0; k < h.length; k += 4) data[at + k + 3] = h[k + 2]; }
    }
    return data;
  };
  const t = new THREE.DataArrayTexture(await read(), size, size, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  t.onUpdate = () => { t.image.data = null; };           // the graphics chip has it now: tens of MB less for the browser tab
  t.refill = async () => { t.image.data = await read(); t.needsUpdate = true; };      // after a lost graphics context
  return t;
}

async function picture(name, { srgb = true, repeat = false, mip = true, aniso = 1, size = 0 } = {}) {
  let bmp = await createImageBitmap(await grab(name), RAW);
  if (size && size < bmp.width) bmp = await createImageBitmap(bmp, { ...RAW, resizeWidth: size, resizeHeight: Math.round(bmp.height * size / bmp.width), resizeQuality: 'high' });
  const t = new THREE.Texture(bmp);
  t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mip; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

/** Picture sizes per tier. */
const SIZES = {
  low: { g: 512, gn: 256, s: 512, sn: 256, r: 512, rn: 256, plants: 2048, aniso: 2 },
  touch: { g: 1024, gn: 512, s: 768, sn: 256, r: 1024, rn: 512, plants: 2048, aniso: 4 },
  medium: { g: 1024, gn: 512, s: 1024, sn: 512, r: 1024, rn: 512, plants: 4096, aniso: 4 },
  high: { g: 1024, gn: 512, s: 1024, sn: 512, r: 1024, rn: 768, plants: 4096, aniso: 8 },
  ultra: { g: 1024, gn: 1024, s: 1024, sn: 512, r: 2048, rn: 768, plants: 4096, aniso: 8 },
};

export async function loadTextures(tier, touch) {
  const z = SIZES[touch && tier !== 'low' ? 'touch' : tier] ?? SIZES.medium;
  const [skiesT, sky, plants, forest, forestN] = await Promise.all([skies(tier === 'low' ? 1024 : 2048), picture('sky.webp', { size: 512 }), picture('plants.webp', { size: z.plants, aniso: 2 }), picture('forest.webp', { size: tier === 'low' ? 1024 : 0 }), picture('forest_n.jpg', { srgb: false, size: touch ? 1024 : 0 })]);
  const ground = await layers('g', 'd.webp', GROUND_LAYERS, z.g, true, z.aniso, 'n.jpg');
  const groundN = await layers('g', 'n.jpg', GROUND_LAYERS, z.gn, false, 1);
  const solid = await layers('s', 'd.webp', SOLID_LAYERS, z.s, true, z.aniso);
  const solidN = await layers('s', 'n.jpg', SOLID_LAYERS, z.sn, false, 1);
  const rock = await layers('r', 'd.webp', ROCK_LAYERS, z.r, true, z.aniso);
  const rockN = await layers('r', 'n.jpg', ROCK_LAYERS, z.rn, false, 1);
  return { skies: skiesT, sky, plants, forest, forestN, ground, groundN, solid, solidN, rock, rockN };
}

/** world.glb → { parts: {name: {solid?, leaf?}}, forest } with plain arrays per part: pos, nor, uv, col, dat, index, tris. */
export async function loadModels(name = 'world.glb') {
  const buf = await unpack(await (await grab(name)).arrayBuffer()), head = new DataView(buf), len = head.getUint32(12, true);
  const g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len))), bin = 28 + len;
  const parts = {};
  for (const node of g.nodes) {
    const out = parts[node.name] = {};
    for (const pr of g.meshes[node.mesh].primitives) {
      const a = g.accessors[pr.attributes.POSITION], v = g.bufferViews[a.bufferView], n = a.count, d = new DataView(buf, bin + v.byteOffset, v.byteLength);
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Uint8Array(n * 4), dat = new Uint8Array(n * 4), q = node.scale[0], u = pr.extras.uvScale;
      for (let i = 0; i < n; i++) {
        const o = i * 24;
        for (let k = 0; k < 3; k++) { pos[i * 3 + k] = d.getInt16(o + k * 2, true) * q; nor[i * 3 + k] = d.getInt8(o + 8 + k) / 127; }
        uv[i * 2] = d.getInt16(o + 12, true) * u; uv[i * 2 + 1] = d.getInt16(o + 14, true) * u;
        for (let k = 0; k < 4; k++) { col[i * 4 + k] = d.getUint8(o + 16 + k); dat[i * 4 + k] = d.getUint8(o + 20 + k); }
      }
      const ia = g.accessors[pr.indices], iv = g.bufferViews[ia.bufferView];
      const index = new (ia.componentType === 5123 ? Uint16Array : Uint32Array)(buf.slice(bin + iv.byteOffset, bin + iv.byteOffset + iv.byteLength));
      out[pr.extras.part] = { pos, nor, uv, col, dat, index, tris: index.length / 3 };
    }
  }
  return { parts, forest: g.scenes[0].extras?.forest, tiles: g.scenes[0].extras?.tiles };
}

/** Files of the highest tier, relative to assets/world/. */
export const ULTRA_FILES = ['../ultra/world.glb', ...Array.from({ length: ROCK_LAYERS }, (_, i) => `../ultra/world_r${i}_d.webp`)];
/** @param {boolean} rocks the finer pictures of rock, too (89 MB on the graphics card) */
export async function loadUltra(rocks) {
  await Promise.all((rocks ? ULTRA_FILES : ULTRA_FILES.slice(0, 1)).map(grab));
  const { parts } = await loadModels('../ultra/world.glb'), z = SIZES.ultra;
  const rock = rocks ? await layers('../ultra/world_r', 'd.webp', ROCK_LAYERS, z.r, true, z.aniso) : null;
  return { parts, rock };
}
