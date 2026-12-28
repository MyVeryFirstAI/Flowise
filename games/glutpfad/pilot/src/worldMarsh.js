// The country of chapter 3, loaded only there. What such a module may export: see the first lines of worldForest.js and `wood` in world.js.
export const STYLE = 'marsh';                                 // STYLE.land in worldMaterials.js: which look materials get that are made for this chapter
export const LAND = { special: true };
export const NIGHT = {};                                      // laid over REAL_ENV
export const MOODS2 = { way: {} };
MOODS2.title = MOODS2.way;
export const WAY2 = [[0, 'way']], NAMES2 = { title: 'way', start: 'way' };
