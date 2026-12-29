// People of the later chapters who share one model of the game but shall not look alike: another body for a certain person, and small
// differences between several of one kind (hood up or down, beard, second face, colours, size). Nothing here costs a draw call.
//   bodyFor(actor)   → id of the body he wears (his model, or an own one); the game learns that id here
//   vary(visual, who, actor)   once per dressed body: what makes this one different, by his name in the story or by turns
import { hasModel, registerModel, buildCharacter } from '../../src/entities/characters.js';

/** Who has a body of his own although the script gives him a model that somebody else wears, too: person → [model of the script, body]. */
const OWN = { faehrtensucher: ['ranger', 'ranger_m'] };
/** Body ids that the game does not know itself → the model they move like. */
const LIKE = { ranger_m: 'ranger' };
for (const [id, like] of Object.entries(LIKE)) if (!hasModel(id)) registerModel(id, (opts) => { const c = buildCharacter(like, opts); c.id = id; return c; });

/** Body of a figure; changes the model id of his visual once, so that everything that asks for it finds the same answer. */
export function bodyFor(actor) {
  const own = OWN[actor.npcId], visual = actor.visual;
  if (own && visual?.id === own[0]) visual.id = own[1];
  return visual?.id;
}

// hood, beard: joints that hide it when shrunk to nothing; other: share of the second face; cloth, own, hair, skin: colour factors; size
const PLAIN = { hood: 1, beard: 1, other: 0, cloth: [1, 1, 1], own: [1, 1, 1], hair: [1, 1, 1], skin: [1, 1, 1], size: 1 };
const LOOKS = {
  raeuber: {
    rupp: { hood: 0, other: 0, hair: [1.25, 1.15, 1.05] },                                                       // once a shepherd: his head bare, his beard greying
    tamme: { hood: 0, beard: 0, other: 1, hair: [1.7, 1.45, 1.05], cloth: [0.92, 0.98, 1.05], size: 1.02 },      // young, fair, smooth-faced
    any: [
      { hood: 1 }, { hood: 0, beard: 0, other: 0.8, cloth: [0.84, 0.92, 1.02], hair: [0.7, 0.7, 0.75], size: 0.98 },
      { hood: 1, beard: 0, other: 1, cloth: [1.02, 0.88, 0.78], skin: [0.94, 0.92, 0.90], size: 1.03 }, { hood: 0, other: 0.4, cloth: [0.86, 0.95, 0.82], hair: [1.5, 1.15, 0.8], size: 1 },
    ],
  },
  raeuber_schuetze: {
    hanne: {}, schuetze: {},
    any: [{ other: 1, cloth: [1.05, 0.92, 0.80], hair: [0.65, 0.62, 0.62], size: 1.02 }, { other: 0.45, cloth: [0.88, 0.90, 1.06], hair: [1.4, 1.0, 0.7], size: 0.98 }],
  },
  villager_f: { gerda: { cloth: [0.70, 0.74, 0.68], stains: 1, hair: [2.3, 2.2, 1.9], size: 1.02 } },          // chapter 4: not Grete, though she wears her dress
  raeuber_schlaeger: { any: [{}, { cloth: [0.88, 0.94, 1.02], hair: [1.6, 1.25, 0.9], skin: [0.95, 0.93, 0.92], size: 0.98 }] },
  prisoner: { any: [{}, { cloth: [0.86, 0.94, 1.04], hair: [0.65, 0.6, 0.6] }, { cloth: [1.05, 0.93, 0.84], hair: [1.3, 1.2, 1.1] }] },
};

/** Old kitchen stains and washed-out dye on the cloth of one person; same draw call, one more small program. */
function stain(m) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, r) {
    before.call(this, shader, r);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', /* glsl */`
        float stH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float stN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
          return mix(mix(mix(stH(i), stH(i + e.yxx), f.x), mix(stH(i + e.xyx), stH(i + e.yyx), f.x), f.y), mix(mix(stH(i + e.xxy), stH(i + e.yxy), f.x), mix(stH(i + e.xyy), stH(i + e.yyy), f.x), f.y), f.z); }
        void main() {`)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
        { vec3 c = diffuseColor.rgb, p = vRest + 7.0; float a = stN(p * 9.0) * 0.6 + stN(p * 23.0) * 0.4, b = stN(p * 34.0) * 0.65 + stN(p * 80.0) * 0.35;
          c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))), 0.52);
          c *= mix(vec3(1.0), vec3(0.60, 0.51, 0.40), smoothstep(0.32, 0.80, a) * 0.95);
          c *= mix(vec3(1.0), vec3(0.46, 0.36, 0.26), smoothstep(0.52, 0.86, b) * 0.55);
          diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = function () { return `${key.call(this)}-stain`; };
  m.needsUpdate = true;
}
const done = new WeakSet(), turns = {};

/** @param {object} visual the figure (actor.visual), dressed already  @param {string} [who] his name in the story  @param {object} [keep] where his turn is remembered, so that he looks the same when he is dressed again */
export function vary(visual, who, keep = {}) {
  const real = visual?.real, table = LOOKS[visual?.id];
  if (!table || !real || done.has(real)) return;
  done.add(real);
  const own = table[who], id = visual.id;
  if (!own && !table.any) return;
  const n = own ? 0 : keep.userLook ??= turns[id] = (turns[id] ?? -1) + 1;
  const o = { ...PLAIN, ...(own ?? table.any[n % table.any.length]) };
  for (const [joint, share] of [['v_hood', o.hood], ['v_beard', o.beard]]) if (real.bones[joint]) real.bones[joint].scale.setScalar(Math.max(share, 1e-4));
  for (const m of real.meshes) { const i = m.morphTargetDictionary?.other; if (i !== undefined) m.morphTargetInfluences[i] = o.other; }
  for (const m of real.materials) {
    const t = /_own/.test(m.name) ? o.own : /^cloth/.test(m.name) ? o.cloth : /^hair/.test(m.name) ? o.hair : /^skin/.test(m.name) ? o.skin : null;
    if (t) { m.color.r *= t[0]; m.color.g *= t[1]; m.color.b *= t[2]; }
    if (o.stains && /^cloth/.test(m.name)) stain(m);
  }
  if (o.size !== 1 && !visual.userSized) { visual.userSized = true; real.rig.group.scale.multiplyScalar(o.size); }
}
