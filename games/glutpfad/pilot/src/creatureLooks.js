// Creatures of chapters 3 and 5 that are not made of ash: what their surface does in the light, when they are struck and when they die.
// BODIES entries name one of them with `look`; realCharacter.js and realCrawler.js fetch this file for them and call
//   looks[name].dress(material, effects, template)      once per material, right after createRealMaterial
//   looks[name].wear(actor, body, dt)                   once per picture for every figure (foes.js)
// fen: bark, shell and moss of the marsh. The dead turn to black peat from the ground up and sink; the light in them goes out.
// slag: stone, soot and iron around a fire (chapter 5). The dead go cold from the edges inwards, the fire last.
import * as THREE from '../../src/three.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt), frac = (v) => v - Math.floor(v);

const FEN = /* glsl */`
        {
          float rN = texture2D(uGrain, vRest.xz * 0.9 + vRest.y * 0.35).r, rUp = vRest.y / uState.z;
          float rPeat = smoothstep(0.0, 0.22, uState.y * 1.5 - rUp - 0.30 * rN);
          diffuseColor.rgb *= uTone;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.012, 0.0085) * (0.6 + 0.9 * rN), rPeat * 0.94);
          roughnessFactor = mix(max(roughnessFactor, 0.55), 0.62 + 0.25 * rN, rPeat); rWet = 1.0 - 0.75 * rPeat;
          totalEmissiveRadiance *= uState.x * (1.0 - rPeat);
        }`;
const SLAG = /* glsl */`
        {
          float rN = texture2D(uGrain, vRest.xy * 0.8 + vRest.z * 0.5 + vec2(0.0, -uState.w * 0.035)).r, rM = texture2D(uGrain, vRest.zy * 2.3 + vRest.x + uState.w * 0.02).g;
          float rHeat = max(totalEmissiveRadiance.r, totalEmissiveRadiance.g), rHold = 1.0 - smoothstep(0.0, 0.35, uState.y * 1.6 - (1.0 - clamp(length(vRest - uHeart) / uState.z, 0.0, 1.0)) - 0.25 * rN);
          float rGo = uState.x * (0.62 + 0.75 * rN * rM * 2.0) * rHold, rHot = rHeat * rGo;
          totalEmissiveRadiance = vec3(1.0, 0.0, 0.0) * 0.55 * rHot + vec3(1.0, 0.42, 0.06) * rHot * rHot * 0.75 + vec3(1.0, 0.85, 0.45) * pow(max(rHot - 0.9, 0.0), 2.0) * 0.5;
          totalEmissiveRadiance.g += rHot * 0.085;
          totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1.0, 0.46, 0.10) * rHot * (0.55 + 0.6 * rHot), uAmber);       // no fire, but light that grew in stone
          diffuseColor.rgb *= uTone;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 1.12, uState.y * 0.5);
        }`;

function dresser(name, code, extra) {
  return (mat, effects, tpl) => {
    const u = mat.userData.uniforms, own = extra(effects, tpl), compile = mat.onBeforeCompile, key = mat.customProgramCacheKey, soft = mat.userData.kind === 'cloth' && mat.alphaTest > 0;
    Object.assign(u, own);
    if (soft) { mat.side = THREE.DoubleSide; mat.alphaToCoverage = false; }
    mat.onBeforeCompile = (shader, renderer) => {
      compile(shader, renderer); Object.assign(shader.uniforms, u);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec4 uState;                                  // strength of the light, how far gone, height, time\nuniform vec3 uTone, uHeart; uniform float uAmber; float rWet = 1.0;')
        .replace(/float rCut = (?!uDead)([^;]+);/, 'float rCut = uFade < 0.22 ? ($1) * 0.22 : 0.0;')                                            // they sink as a whole, nothing dissolves
        .replace(/rSkyward \* 0\.30 \* rAway/, 'rSkyward * 0.06 * rAway')                                             // no edge of sky on them
        .replace('#include <lights_fragment_begin>', 'float rSheen = 0.55 * rWet; material.specularColor *= rSheen; material.specularColorBlended *= rSheen; material.specularF90 *= rSheen;       // the open sky must not lie on them like frost\n#include <lights_fragment_begin>')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>${code}`);
      if (soft) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal *= faceDirection;                       // hanging moss is lit like the body behind it')
        .replace('#include <alphatest_fragment>', `{
          vec2 rT = vMapUv * vec2(textureSize(map, 0)), rX = dFdx(rT), rY = dFdy(rT);
          diffuseColor.a *= 1.0 + min(max(0.0, 0.5 * log2(max(dot(rX, rX), dot(rY, rY)) + 1e-6)), 5.0) * 0.22;       // small mip levels lose strands
        }
        #include <alphatest_fragment>`);
    };
    mat.customProgramCacheKey = () => `${name}-3-${soft ? 's' : ''}${key()}`;
    return mat;
  };
}
/** All materials of one figure share these values; they hang on the uniforms object of the game's figure, which every figure has for itself. */
const shared = (high, heart) => (effects, tpl) => (effects.own ??= { uState: { value: new THREE.Vector4(1, 0, high(tpl), Math.random() * 40) }, uTone: { value: new THREE.Color(1, 1, 1) }, uHeart: { value: new THREE.Vector3(...heart(tpl)) }, uAmber: { value: tpl.def.amber ?? 0 } });
const tall = (tpl) => tpl.def.tall ?? tpl.rest[4].y * 1.15;

/** What differs between figures of one kind: size, shade, and how bright they glow. */
const born = new Map();
function meet(actor, body, spread, tones, dim) {
  const id = body.tpl.id, n = born.get(id) ?? 0, a = frac(n * 0.618034 + 0.37), b = frac(n * 0.414214 + 0.61), t = tones[n % tones.length]; born.set(id, n + 1);
  const own = body.materials[0]?.userData.uniforms, s = { own, body, seed: a, pulse: b * 6, hot: 0, tone: t, quiet: 0, bright: 0.8 + 0.4 * b };
  if (own?.uTone) own.uTone.value.setRGB(...t).multiplyScalar((0.90 + 0.20 * b) * dim);
  if (!body.tpl.def.boss) body.vary ? body.vary({ size: 1 + spread * (a - 0.5) * 2, seed: a }) : body.rig.group.scale.multiplyScalar(1 + spread * (a - 0.5) * 2);
  return s;
}
const seen = new WeakMap();
const known = (actor, body, spread, tones, dim = 1) => { let s = seen.get(actor); if (!s || s.body !== body) seen.set(actor, s = meet(actor, body, spread, tones, dim)); return s; };
/** 0 … 1 while he winds up for a blow. */
const windup = (a) => { const act = a.act ? a._act : null, up = act?.def?.windup ?? 0; return a.alive && up && act.t < up ? clamp(act.t / up, 0, 1) : 0; };

const FEN_TONES = [[1, 1, 1], [1.12, 1.02, 0.86], [0.82, 0.90, 0.86], [1.02, 1.10, 0.88], [0.92, 0.84, 0.78]];
const SLAG_TONES = [[1, 1, 1], [1.12, 1.05, 0.98], [0.80, 0.82, 0.86], [0.95, 0.88, 0.82]];

// ── two that do not fall over: the old heart of the fen sinks where she stands, the keeper kneels down before his fire
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
//            hips spine chest neck head | shoulder upperArm foreArm hand (L, then R) | thigh shin foot (L, then R): bent forward (x), outward (z)
const ENDS = {
  sink: { drop: 1.05, time: 5, x: { spine: 0.20, chest: 0.26, neck: 0.22, head: 0.38, upperArmL: -0.30, upperArmR: -0.18, foreArmL: -0.35, foreArmR: -0.55 }, z: { upperArmL: 0.16, upperArmR: -0.16 } },
  kneel: { drop: 0.52, time: 2.2, x: { hips: 0.04, spine: 0.06, chest: 0.10, neck: 0.04, head: 0.16, upperArmL: -0.62, upperArmR: -0.10, foreArmL: -0.30, foreArmR: -0.20, thighL: -1.30, thighR: 0.02, shinL: 1.38, shinR: 1.45, footL: -0.12, footR: 0.5 }, z: { upperArmL: 0.12, upperArmR: -0.12, thighL: 0.10, thighR: -0.10 } },
};
function fall(body, dt) {
  const f = body.fallen, end = ENDS[body.tpl.def.fall], names = body.joints.map((j) => j.name); f.t += dt;
  if (!f.q) { f.q = body.q.map((q) => q.clone()); f.hip = body.hip.clone(); }
  const k = smooth(0, end.time * 0.7, f.t), low = smooth(0, end.time, f.t), breath = Math.sin(f.t * 0.9) * 0.02 * (1 - smooth(3, 9, f.t));
  names.forEach((n, i) => { _q.setFromEuler(_e.set((end.x[n] ?? 0) + (n === 'chest' ? breath : 0), 0, end.z[n] ?? 0)); body.q[i].copy(f.q[i]).slerp(_q, k); });
  const rest = body.tpl.rest[0]; body.hip.set(f.hip.x + (rest.x - f.hip.x) * k, 0, f.hip.z + (rest.z - f.hip.z) * k); body.hip.y = f.hip.y + (rest.y - end.drop - f.hip.y) * low;
}
/** Called with every picture: has he just lost? */
const ends = (a, body) => { if (body.tpl.def.fall) { if (a.alive) body.fallen = null; else body.fallen ??= { t: 0, pose: fall }; } };

export const looks = {
  fen: {
    dress: dresser('fen', FEN, shared(tall, () => [0, 1, 0])),
    wear(a, body, dt) {
      const s = known(a, body, body.tpl.def.spread ?? 0.07, body.tpl.def.boss ? [[1, 1, 1]] : FEN_TONES, body.tpl.def.dim ?? (body.tpl.def.boss ? 0.72 : 0.58)), u = s.own?.uState?.value; if (!u) return; ends(a, body);
      const w = windup(a), boss = body.tpl.def.boss, wild = boss && a.phase >= 1 ? 1 : 0;
      s.hot = Math.max(w * 0.9, damp(s.hot, 0, 3.5, dt)); s.pulse += dt * (boss ? 1.5 + 1.6 * wild : 2.1);
      const beat = boss ? 0.62 + 0.38 * Math.pow(0.5 + 0.5 * Math.sin(s.pulse), 3) + 0.14 * Math.pow(0.5 + 0.5 * Math.sin(s.pulse - 0.9), 6) : 0.85 + 0.15 * Math.sin(s.pulse) * Math.sin(s.pulse * 0.37 + 1);          // hers beats like a tired heart
      s.quiet = damp(s.quiet, a.alive ? 0 : 1, 0.9, dt);
      u.x = (body.tpl.def.glow ?? 1) * s.bright * beat * (1 + (boss ? 1.1 : 1.8) * s.hot + 0.45 * wild) * (1 - (boss ? 0.55 : 0.9) * s.quiet);
      const at = a.corpseTime ?? 1.6;
      u.y = a.alive ? 0 : boss ? smooth(at - 0.2, at + 0.9, a.deadT ?? 0) : smooth(0.35, at + 0.5, a.deadT ?? 0);
    },
  },
  slag: {
    dress: dresser('slag', SLAG, shared(tall, (tpl) => tpl.def.heart ?? tpl.rest[2].toArray())),
    wear(a, body, dt) {
      const def = body.tpl.def, s = known(a, body, def.spread ?? 0.06, def.boss ? [[1, 1, 1]] : SLAG_TONES, def.dim ?? (def.boss ? 0.62 : 0.55)), u = s.own?.uState?.value; if (!u) return; ends(a, body);
      const w = windup(a), late = def.boss ? clamp((a.phase ?? 0) + (a.exposed > 0 ? 2.2 : (a.meter ?? 0) / 100), 0, 3) : 0, at = a.corpseTime ?? 1.6, t = a.deadT ?? 0;
      s.hot = Math.max(w, damp(s.hot, 0, 2.6, dt)); s.pulse += dt * (2 + late); u.w += dt * (1 + 2 * s.hot + late);
      u.x = (def.heat ?? 1) * s.bright * (0.86 + 0.14 * Math.sin(s.pulse)) * (1 + 1.5 * s.hot + 0.45 * late);
      u.y = damp(u.y, a.alive ? 0 : def.boss ? (at === Infinity ? 0.72 : 1) : smooth(0.1, at + 0.2, t), def.boss ? 0.6 : 8, dt);
    },
  },
};
