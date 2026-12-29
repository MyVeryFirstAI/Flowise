// Small pictures of the realistic figures: faces for the dialogue box and the party frame, and the three heroes for their choice.
// The files in pilot/assets/faces are photographs of the bodies themselves (pilot/tools/faces.mjs makes them again after a
// change); when one is missing, it is taken here as soon as its body is loaded.
import { G } from '../../src/core/ctx.js';
import { hasBody } from './realCharacter.js';
import { realPortrait } from './portrait.js';

const DIR = new URL('../assets/faces/', import.meta.url);
/** Who speaks under which name in the script. */
const BODY = { milo: 'halfling', veit: 'villager_elder', henna: 'villager_eldress', grete: 'villager_f', jost: 'villager_m', haeuptling: 'haeuptling',
  irla: 'ranger', moormutter: 'moormutter', gerda: 'gerda', faehrtensucher: 'arnt', rupp: 'rupp', tamme: 'tamme', hanne: 'hanne', varga: 'varga', borgrim: 'dwarf_smith' };
/** People with a picture of their own who share a body (variety.js): the body that is photographed when the file is missing. */
const WEARS = { gerda: 'villager_f', arnt: 'ranger_m', rupp: 'raeuber', tamme: 'raeuber', hanne: 'raeuber_schuetze' };
export const bodyOf = (who) => (who === 'hero' ? G.profile?.classId ?? 'human' : BODY[who] ?? null);
const cache = new Map();

function file(name) {
  return new Promise((resolve) => { const img = new Image(); img.decoding = 'async'; img.alt = ''; img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = new URL(`${name}.webp`, DIR).href; });
}
async function take(id, kind) {
  const img = await file(kind === 'hero' ? `hero_${id}` : id);
  if (img) return img;
  id = WEARS[id] ?? id;
  if (!hasBody(id)) return null;
  return kind === 'hero' ? realPortrait(id, { width: 340, height: 440, turn: -0.35, zoom: 0.86, clear: true }) : realPortrait(id);
}
async function get(id, kind) {
  const key = `${kind}:${id}`;
  if (!cache.has(key)) { const job = take(id, kind); cache.set(key, job); job.then((p) => { if (!p) cache.delete(key); }); }
  const picture = await cache.get(key);
  if (!picture) return null;
  if (picture instanceof HTMLImageElement) return picture.cloneNode();
  const copy = document.createElement('canvas');
  copy.width = picture.width; copy.height = picture.height; copy.getContext('2d').drawImage(picture, 0, 0);
  return copy;
}
/** Face of a body id. @returns {Promise<HTMLElement|null>} */
export const faceOf = (id) => get(id, 'face');
/** A hero from the head to the knees on nothing, for his card. */
export const heroPicture = (id) => get(id, 'hero');

/** Milo's frame in the corner and the box of every dialogue show the real faces. */
export function watchFaces() {
  const put = async (frame, id) => {
    if (!frame) return;
    if (frame.dataset.face === (id ?? '')) { if (!id || frame.querySelector('.k1-face')) return; }
    frame.dataset.face = id ?? '';
    const face = id ? await faceOf(id) : null;
    if (frame.dataset.face !== (id ?? '')) return;           // somebody else speaks by now
    frame.querySelector('.k1-face')?.remove();
    frame.classList.toggle('has-face', !!face);
    if (face) { face.classList.add('k1-face'); frame.append(face); }
  };
  const milo = () => put(document.querySelector('.gp-milo__portrait'), 'halfling');
  G.events.on('chapter:start', milo);
  G.events.on('dialogue:line', ({ who, lines, index } = {}) => {
    const name = who ?? lines?.[index]?.who;
    setTimeout(() => put(document.querySelector('.gp-dlg__portrait'), bodyOf(name)), 0);
  });
}
