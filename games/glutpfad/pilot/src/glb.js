// Asset loading for the realistic look: files are fetched as bytes with honest progress, GLBs are parsed with the vendored
// GLTFLoader, textures become ImageBitmaps straight from the buffer (no blob: URLs, so any sane CSP is fine).
//   const [kael, meadow] = await loadAssets(['pilot/assets/kael.glb', 'pilot/assets/world/grass_diff.jpg'], (p) => …)
//   .glb → {scene, extras, parser, bytes} · images → THREE.Texture · .json → object · everything else → ArrayBuffer
import * as THREE from '../../src/three.js';
import { GLTFLoader, clone } from '../vendor/GLTFLoader.js';
import { SIZES } from './sizes.js';
import { unpack } from './unpack.js';
import { PACK } from './pack.js';
import { isTouchFirst } from '../../src/core/stage.js';

export { clone };

/** Room for every picture of the highest tier in full size (about 630 MB)? Computers only; phones and tablets get the colour of the skin in 2048 and stay near 500 MB. */
export const ROOMY = !isTouchFirst();

/** Page root: works from a dev server and in the hosted artifact alike. */
const ROOT = new URL('../../', import.meta.url);
const cache = new Map();                 // url → Promise of the finished asset
const meter = new Map();                 // url → {loaded, total}
const listeners = new Set();
let limit = 4096, fineLimit = 4096, reliefLimit = 4096;      // largest texture edge that is uploaded; `fine` is for the skin of the heroes

/** Largest texture edge from now on (weak devices); larger pictures are scaled down while decoding. */
export function setTextureLimit(px, fine = px, relief = px) { limit = px; fineLimit = fine; reliefLimit = relief; }

/** Bytes of everything asked for so far: {loaded, total} (total from the size list, else from the server). */
export function loadedBytes() {
  let loaded = 0, total = 0;
  for (const m of meter.values()) { loaded += m.loaded; total += Math.max(m.total, m.loaded); }
  return { loaded, total };
}

/** Hear about progress of all downloads. @returns {() => void} off */
export function onLoadProgress(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const tell = () => { if (listeners.size) { const p = loadedBytes(); for (const fn of listeners) fn(p); } };

/** Pictures that lie together in one file (pack.js). Tools see the single files, which are newer while somebody works on them, unless &pack=1. */
const query = new URLSearchParams(location.search), packed = PACK && (!query.get('hooks') || query.get('pack')) && !query.get('assets') ? PACK : null;
let bundle = null;
const PACK_SIZE = packed ? Math.max(...Object.values(packed.list).map(([from, n]) => from + n)) : 0;
async function fromBundle([from, length], get) {
  const all = await (bundle ??= fetchBytes(packed.file, get).catch((err) => { bundle = null; throw err; }));
  return all.slice(from, from + length);
}

const line = window.fetch.bind(window);    // as the browser made it: countFetches() puts another one in its place for everybody else
const STALL = 25000;                     // ms without a single byte: this connection is dead, take a new one
/** A mobile connection drops now and then: ask up to four times before giving up, and go on where it broke off when the server can do that. */
async function fetchBytes(path, get = line) {
  if (packed?.list[path]) return fromBundle(packed.list[path], get);
  const got = { parts: [], size: 0, mark: null };
  for (let i = 1; ; i++) {
    const before = got.size;
    try { return await unpack(sound(path, await fetchOnce(path, get, got))); } catch (err) {
      if (/HTTP 40[34]|damaged/.test(err.message) || i >= 4 && got.size === before) { meter.delete(path); tell(); throw err; }
      if (got.size > before) i = 1;                         // it came a bit further: that counts
      await new Promise((done) => { setTimeout(done, 500 * i); });
    }
  }
}

async function fetchOnce(path, get, got) {
  const m = meter.get(path) ?? { loaded: 0, total: SIZES[path] ?? 0 }, stop = new AbortController();
  let alarm = 0;
  const alive = () => { clearTimeout(alarm); alarm = setTimeout(() => stop.abort(new Error(`${path}: the connection stands still`)), STALL); };
  meter.set(path, m); alive();
  try {
    const more = got.size > 0 && got.mark;                  // only the rest, and only if the file is still the same
    const res = await get(new URL(path, ROOT), { signal: stop.signal, ...(more ? { headers: { Range: `bytes=${got.size}-`, 'If-Range': got.mark } } : {}) });
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    const plain = !res.headers.get('content-encoding');
    if (!(more && res.status === 206 && res.headers.get('content-range')?.startsWith(`bytes ${got.size}-`))) {
      if (res.status === 206) { got.mark = null; throw new Error(`${path}: not the part that was asked for`); }
      got.parts = []; got.size = 0; got.mark = plain && res.headers.get('accept-ranges') === 'bytes' && !res.headers.get('etag')?.startsWith('W/') ? res.headers.get('etag') : null;
    }
    m.loaded = got.size; tell();
    if (!m.total && plain && res.status === 200) m.total = Number(res.headers.get('content-length')) || 0;
    if (!res.body?.getReader) {
      const all = await res.arrayBuffer();
      m.loaded = m.total = all.byteLength; tell();
      return all;
    }
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      got.parts.push(value); got.size += value.byteLength; m.loaded = got.size; tell();
    }
  } finally { clearTimeout(alarm); }
  m.total = m.loaded;
  const out = new Uint8Array(got.size);
  let at = 0;
  for (const p of got.parts) { out.set(p, at); at += p.byteLength; }
  got.parts = []; got.size = 0; got.mark = null;
  tell();
  return out.buffer;
}

/** First bytes of every kind of file; packed ones begin with 1f 8b. */
const HEADS = { glb: ['glTF'], webp: ['RIFF'], jpg: ['\xff\xd8'], png: ['\x89PNG'], json: ['{', '['] };
/** The page of a hotel's network, or half a file, is no picture: such an answer counts as none, so it is asked for again. */
function sound(path, buffer) {
  const b = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength)), head = String.fromCharCode(...b), known = HEADS[path.split('.').pop()];
  const whole = path === packed?.file ? buffer.byteLength === PACK_SIZE : b[0] === 0x1f && b[1] === 0x8b ? buffer.byteLength > 18 : known ? known.some((h) => head.startsWith(h)) : b[0] !== 0x3c && buffer.byteLength > 0;
  if (!whole) { meter.delete(path); throw new Error(`${path}: this is not the file (${buffer.byteLength} bytes)`); }
  return buffer;
}

const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const BITMAP = { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

/** Plain fetch() calls of other modules for files below `folder` go the same way as everything here: counted, repeated, gone on with, unpacked. Every folder with files of the world must be named, or its packed files arrive packed. */
export function countFetches(folder) {
  const base = new URL(folder, ROOT).href, plain = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? new URL(input, document.baseURI).href : input?.href ?? input?.url ?? '';
    if (!url.startsWith(base)) return plain(input, init);
    const path = folder + url.slice(base.length);
    return new Response(await fetchBytes(path, plain), { headers: { 'Content-Type': TYPES[path.split('.').pop()] ?? 'application/octet-stream' } });
  };
}

function viaDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image could not be decoded'));
      img.src = reader.result;
    };
    reader.readAsDataURL(blob);
  });
}

/** Decode picture bytes: ImageBitmap where possible, else an <img> from a data: URL. */
export async function decodeImage(bytes, type, limit_ = limit) {
  const blob = new Blob([bytes], { type });
  if (typeof createImageBitmap !== 'function') return viaDataUrl(blob);
  let map;
  try { map = await createImageBitmap(blob, BITMAP); } catch { return viaDataUrl(blob); }
  const most = Math.max(map.width, map.height);
  if (most <= limit_) return map;
  try {
    const k = limit_ / most;
    const small = await createImageBitmap(map, { ...BITMAP, resizeWidth: Math.max(1, Math.round(map.width * k)), resizeHeight: Math.max(1, Math.round(map.height * k)), resizeQuality: 'high' });
    map.close();
    return small;
  } catch { return map; }
}

/** Once a picture is on the graphics card its copy in main memory goes away (tens of MB on a phone). */
function freeAfterUpload(texture) {
  texture.onUpdate = () => {
    texture.onUpdate = null;
    const img = texture.source.data;
    if (texture.userData.shared || typeof img?.close !== 'function') return;
    texture.source.data = { width: img.width, height: img.height };
    img.close();
  };
}

const pictures = [];                     // every picture of a GLB with the way back to its bytes: {bytes(), type, normal, now, textures}
let fine = false;

/**
 * Full size for the pictures of the heroes (colour of skin, hair and Kael's coat, relief of the skin; the rest stays at 1024, or a phone runs out of memory) (true), or back to the size this device started with (false). The bytes come
 * from the GLB that lies in memory anyway; one picture after the other, so the peak stays low.
 */
export async function setFineTextures(on, most = 2048) {
  fine = on;
  for (const p of pictures) {
    if (p.asleep) continue;                                 // setAsleep() brings it in the right size
    const want = on ? Math.max(p.normal, Math.min(most, p.fine)) : p.normal;
    if (fine !== on) return;                                // changed one's mind meanwhile
    if (want === p.now || (p.full && Math.min(want, p.full) === Math.min(p.now, p.full))) { p.now = want; continue; }
    const map = await decodeImage(await p.bytes(), p.type, want);
    p.now = want;
    for (const t of p.textures) t.dispose();                // another size needs new storage on the graphics card
    p.textures[0].source.data = map;
    for (const t of p.textures) t.needsUpdate = true;
    freeAfterUpload(p.textures[0]);
  }
}

let grey = null;
function greyPoint() {
  if (!grey) { grey = document.createElement('canvas'); grey.width = grey.height = 1; const c = grey.getContext('2d'); c.fillStyle = 'rgb(128,128,150)'; c.fillRect(0, 0, 1, 1); }
  return grey;
}

/**
 * Somebody has left the story (or comes back): his pictures and shapes leave the graphics card, the file stays in memory (a few MB).
 * Nobody with this body may be visible meanwhile. @returns {Promise<void>} when he can be drawn again
 */
export async function setAsleep(path, asleep) {
  const mine = pictures.filter((p) => p.file === path);
  if (asleep) {
    // whoever still borrows one of his materials (a thrown spear in the ground) gets a grey point instead of an error
    for (const p of mine) { p.asleep = true; for (const t of p.textures) t.dispose(); if (typeof p.textures[0].source.data?.close !== 'function') p.textures[0].source.data = greyPoint(); for (const t of p.textures) t.needsUpdate = true; }
    (await cache.get(path))?.scene.traverse((o) => o.geometry?.dispose());
    return;
  }
  for (const p of mine) {
    if (!p.asleep) continue;
    const want = fine ? Math.max(p.normal, Math.min(2048, p.fine)) : p.normal, map = await decodeImage(await p.bytes(), p.type, want);
    if (!p.asleep) { map.close?.(); continue; }
    p.now = want; p.asleep = false;
    for (const t of p.textures) t.dispose();                // the grey point may lie on the graphics card in his place
    p.textures[0].source.data = map;
    for (const t of p.textures) t.needsUpdate = true;
    freeAfterUpload(p.textures[0]);
  }
}
export const isAsleep = (path) => pictures.some((p) => p.file === path && p.asleep);

/** GLTFLoader plugin: pictures of a GLB without blob: URLs. */
const plainImages = (parser) => {
  const seen = new Map(), size = new Map(), known = new Map(), fine2k = new Set(), hero = /(kael|milo|sylwen|hilka)/.test(parser.options.path + (parser.options.pilotFile ?? ''));
  const image = (t) => (t ? parser.json.textures[t.index]?.source ?? parser.json.textures[t.index]?.extensions?.EXT_texture_webp?.source : undefined);
  for (const m of parser.json.materials ?? []) {
    const pbr = m.pbrMetallicRoughness ?? {};
    if (hero && /^skin/i.test(m.name ?? '')) size.set(image(pbr.baseColorTexture), fineLimit);
    if (hero && (ROOMY ? /^(skin|hair|cloth_coat)/i : /^skin/i).test(m.name ?? '')) { fine2k.add(image(pbr.baseColorTexture)); if (ROOMY && /^skin/i.test(m.name ?? '')) fine2k.add(image(m.normalTexture)); }
    if (reliefLimit < limit) size.set(image(m.normalTexture), reliefLimit);
    size.set(image(pbr.metallicRoughnessTexture), limit < 2048 ? limit / 2 : limit);
  }
  parser.loadImageSource = (index) => {
    if (seen.has(index)) return seen.get(index).then((t) => { t.userData.shared = true; const c = t.clone(); c.userData = { shared: true }; known.get(index).textures.push(c); return c; });
    const def = parser.json.images[index];
    const made = (async () => {
      const read = async () => (def.bufferView !== undefined ? parser.getDependency('bufferView', def.bufferView)
        : def.uri.startsWith('data:') ? Uint8Array.from(atob(def.uri.split(',')[1]), (c) => c.charCodeAt(0)).buffer
          : fetchBytes((parser.options.path ?? '') + def.uri));
      const type = def.mimeType ?? TYPES[def.uri?.split('.').pop()], normal = size.get(index) ?? limit;
      const texture = new THREE.Texture(await decodeImage(await read(), type, normal));
      const note = { file: parser.options.pilotFile, asleep: false, bytes: read, type, normal, fine: fine2k.has(index) ? 4096 : 1024, now: normal, full: Math.max(texture.image.width, texture.image.height) < normal ? Math.max(texture.image.width, texture.image.height) : 0, textures: [texture] };
      known.set(index, note); pictures.push(note);
      texture.name = def.name ?? '';
      texture.flipY = false;
      texture.needsUpdate = true;
      freeAfterUpload(texture);
      return texture;
    })();
    seen.set(index, made);
    return made;
  };
  return { name: 'plainImages' };
};

async function parseGlb(path, bytes) {
  const loader = new GLTFLoader();
  loader.register((parser) => { parser.options.pilotFile = path; return plainImages(parser); });
  const gltf = await loader.parseAsync(bytes, path.slice(0, path.lastIndexOf('/') + 1));
  return { scene: gltf.scene, extras: { ...gltf.userData, ...gltf.scene.userData }, parser: gltf.parser, bytes: bytes.byteLength };
}

async function make(path) {
  const ext = path.split('.').pop().toLowerCase(), bytes = await fetchBytes(path);
  if (ext === 'glb') return parseGlb(path, bytes);
  if (ext === 'json') return JSON.parse(new TextDecoder().decode(bytes));
  if (!TYPES[ext]) return bytes;
  const texture = new THREE.Texture(await decodeImage(bytes, TYPES[ext]));
  texture.name = path;
  texture.flipY = false;                 // as in glTF: v runs downwards
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  freeAfterUpload(texture);
  return texture;
}

/** One file (relative to the page root); the same path always gives the same object. A failed file may be asked for again. */
export function loadAsset(path) {
  if (!cache.has(path)) {
    const job = make(path);
    cache.set(path, job);
    job.catch(() => cache.delete(path));
  }
  return cache.get(path);
}

/**
 * Load files (paths relative to the page root).
 * @param {string[]} list @param {(p:{loaded:number,total:number}) => void} [onProgress] bytes of all downloads so far
 * @returns {Promise<Array>} the assets in the order of `list`; rejects when one is missing
 */
export async function loadAssets(list, onProgress) {
  const off = onProgress ? onLoadProgress(onProgress) : null;
  try { return await Promise.all(list.map(loadAsset)); } finally { off?.(); }
}
