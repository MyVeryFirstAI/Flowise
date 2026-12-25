// Registry of all single-prop structure builders (buildings, camp and mine props, ruins, monuments, elven works).
import { BUILDINGS } from './buildings.js';
import { MONUMENTS } from './monuments.js';

/**
 * type → {variants, build(P, rng, variant, look), sink?, surface?}. Covers every SINGLE_PROPS entry except 'tree'
 * and 'rock', which are instanced by props.js.
 */
export const STRUCTURES = { ...BUILDINGS, ...MONUMENTS };
