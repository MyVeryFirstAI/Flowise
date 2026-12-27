// The four quality tiers of the pilot. Everybody asks FEATURES here what to do, never the name of the tier.
//   feature('ao')            value of the running tier            isUltra()          only for wording
//   onTier((name) => …)      after a change; returns off()        setPilotTier(name) called by main.js alone
//   beforeTier(async (name) => …)  fetch or decode what a tier needs while the old picture still runs; when it throws, main.js stays on "high"
import { QUALITY_TIERS } from '../../src/render/renderer.js';

export const TIER_LIST = ['low', 'medium', 'high', 'ultra'];
export const TIER_NAMES = { low: 'niedrig', medium: 'mittel', high: 'hoch', ultra: 'Ultra' };

/** The game's own table is mutable: its renderer then accepts setQuality('ultra'). Smoothing comes from TAA, so no samples. */
QUALITY_TIERS.ultra ??= { name: 'ultra', pixelRatio: 2.0, shadowMap: 2048, shadowEvery: 1, bloom: true, bloomDiv: 2, samples: 0, sharpen: true,
  grassDensity: 1, pointLights: 2, particles: 1, actorShadows: 24 };

/**
 * What each tier may spend.
 * ao, shafts, taa, dof, contactShadows, bounce, grade: passes of post.js · cascades: number of sun shadow maps (1 = the game's own)
 * fireShadow: the nearest flame throws a shadow · cloth: 0 old spring chains, 1 solver, 2 solver with more steps
 * motion: 0 the game's clips, 1 motion data, 2 motion data with every layer · hairLayers: shells or card layers of hair (0 = stage 1)
 * grass: factor on number and reach of blades · rockDetail: 0 stage 1, 1 detail textures, 2 with parallax/relief
 * effects: 0 stage 1, 1 new effects, 2 new effects with everything (soft particles need `depth` of post.js)
 * fineTextures: heroes and world in full 2048
 */
export const FEATURES = {
  low: { ao: false, shafts: false, taa: false, cascades: 1, fireShadow: false, dof: false, contactShadows: false, bounce: false, grade: false, cloth: 1, motion: 1, hairLayers: 1, grass: 1, rockDetail: 0, effects: 1, fineTextures: false },
  medium: { ao: false, shafts: false, taa: false, cascades: 1, fireShadow: false, dof: false, contactShadows: false, bounce: false, grade: true, cloth: 1, motion: 1, hairLayers: 1, grass: 1, rockDetail: 1, effects: 1, fineTextures: false },
  high: { ao: false, shafts: false, taa: false, cascades: 1, fireShadow: false, dof: false, contactShadows: false, bounce: false, grade: true, cloth: 1, motion: 1, hairLayers: 2, grass: 1, rockDetail: 1, effects: 1, fineTextures: false },
  ultra: { ao: true, shafts: true, taa: true, cascades: 4, fireShadow: true, dof: true, contactShadows: true, bounce: true, grade: true, cloth: 2, motion: 2, hairLayers: 3, grass: 1.6, rockDetail: 2, effects: 2, fineTextures: true },
};

let now = 'medium';
const listeners = new Set(), helpers = new Set();

export const pilotTier = () => now;
export const isUltra = () => now === 'ultra';
/** The feature table of the running tier, or one entry of it. */
export const feature = (key) => (key === undefined ? FEATURES[now] : FEATURES[now][key]);
/** Hear about changes of the tier. @returns {() => void} off */
export function onTier(fn) { listeners.add(fn); return () => listeners.delete(fn); }
/** Bring files for a tier (path pilot/assets/ultra/…, best through loadAsset of glb.js: it counts the MB). @returns {() => void} off */
export function beforeTier(fn) { helpers.add(fn); return () => helpers.delete(fn); }
/** main.js: wait for everybody's files. @returns {Promise<number>} how many helpers failed (told in the console) */
export async function prepareTier(name) {
  let failed = 0;
  await Promise.all([...helpers].map(async (fn) => { try { await fn(name); } catch (err) { failed++; console.warn(`[pilot] files for "${name}": ${err?.message ?? err}`); } }));
  return failed;
}
export function setPilotTier(name) {
  if (!FEATURES[name] || name === now) return;
  now = name;
  for (const fn of listeners) { try { fn(name); } catch (err) { console.error('[pilot] tier', err); } }
}
