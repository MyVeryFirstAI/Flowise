// What the foes of ash wear and how far they are broken. One file holds several Fahlwichte (rags a, b, c, the crown of the Anführer) and
// Knochenknacker's light comes in three steps; this decides per figure what of it is seen. Needs no hook in the figure itself:
//   const foes = createFoes({ onBreak(actor, points, stage), onFall(actor) });   foes.update(dt) after the bodies have moved, once per picture
//   foes.look(actor)   → the settings of one figure, may be changed by tools: {set: 'a'|'b'|'c', seed, elite, stage}
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';

/** Shade of the ash, seams that glow, further cracks, stoop of chest and head (degrees), length of the arms. */
const SETS = {
  a: { skin: [1.0, 0.97, 0.92], seams: 1.25, cracks: 0.35, fire: 0.6, chest: 0, head: 0, arms: 1 },
  b: { skin: [1.20, 1.10, 0.96], seams: 1.0, cracks: 0.8, fire: 0.35, chest: 7, head: -8, arms: 1.05 },
  c: { skin: [0.70, 0.72, 0.78], seams: 1.7, cracks: 1.0, fire: 1.0, chest: -5, head: 6, arms: 0.97 },
};
const ELITE = { skin: [0.62, 0.64, 0.72], seams: 2.6, cracks: 1.0, fire: 2.0, chest: -8, head: -3, arms: 1.04 };
const SPEAR = { skin: [0.80, 0.82, 0.88], seams: 1.3, cracks: 0.5, fire: 0.8, chest: 0, head: 0, arms: 1 };
/** Crooked: chest far forward, the head comes up again to look at you, a little askew. His own ash is pale, the seams colder and dimmer than the ember he carries. */
const SHAMAN = { skin: [0.92, 0.94, 0.98], seams: 1.15, cracks: 0.7, fire: 0.7, chest: 9, head: -11, tilt: 7, arms: 1.03 };
/** Shards on joints of their own and the step in which they fall. */
const LOOSE = [['loose1', 1], ['loose2', 1], ['loose3', 2], ['loose4', 2], ['loose5', 2]];
const DEG = Math.PI / 180, _q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createFoes({ onBreak = null, onFall = null } = {}) {
  const looks = new WeakMap();
  let count = 0;

  function meet(actor, real) {
    const id = real.tpl.id, n = count++, seed = (n * 0.618034 + 0.13) % 1;
    const s = { id, seed, set: 'abc'[(n * 2) % 3], elite: !!actor.elite, stage: 0, open: [0, 0], flare: 0, beat: 0, fell: false, hot: 0, wasHot: 0, applied: '', real, arms: null };
    looks.set(actor, s);
    if (id === 'wicht' || id === 'wicht_speer' || id === 'wicht_schamane') { const k = 0.94 + 0.12 * ((seed * 7.3) % 1); if (!actor.elite) real.rig.group.scale.multiplyScalar(k); }
    return s;
  }

  function wear(s) {
    const { real } = s, key = `${s.set}${s.elite}${s.seed}`;
    if (key === s.applied) return;
    s.applied = key;
    const spear = s.id === 'wicht_speer' || s.id === 'wicht_schamane', def = s.id === 'wicht_schamane' ? SHAMAN : spear ? SPEAR : s.elite ? ELITE : SETS[s.set], set = s.elite ? 'a' : s.set, tint = 0.92 + 0.16 * ((s.seed * 13.7) % 1);
    for (const m of real.materials) {
      const v = m.userData.variant, u = m.userData.uniforms;
      if (v && !spear) m.visible = v === 'elite' ? s.elite : v === set;
      if (!u?.uFoe) continue;
      u.uFoe.value.set(s.seed * 5 + 0.1, def.cracks, def.seams, def.fire);
      u.uSkin.value.setRGB(...def.skin).multiplyScalar(tint);
    }
    for (const side of 'LR') {
      const fore = real.bones[`foreArm${side}`], hand = real.bones[`hand${side}`];
      for (const b of [fore, hand]) if (b) { const y = b.userData.restY ??= b.position.y; b.position.y = y * def.arms; }
    }
    s.def = def;
  }

  /** Before he strikes, the coals in his cage and the cracks in the ash blaze up: that can be read over any grass. */
  function kindle(actor, s, dt) {
    const act = actor.act ? actor._act : null, up = act?.def?.windup ?? 0, wind = actor.alive && up && act.t < up ? clamp(act.t / up, 0, 1) : 0, to = wind > 0 ? 0.35 + 0.65 * wind : 0;
    s.hot = to > s.hot ? to : Math.max(to, s.hot - dt * 5);
    if (s.hot === s.wasHot) return; s.wasHot = s.hot;
    for (const m of s.real.materials) { const u = m.userData.uniforms?.uFoe; if (u) { u.value.z = s.def.seams * (1 + 2.6 * s.hot); u.value.w = s.def.fire * (1 + 2.2 * s.hot) + 0.8 * s.hot; } }
    if (s.id === 'wicht_schamane') for (const m of s.real.materials) if (m.name === 'metal_gear_s') { m.userData.calm ??= m.emissiveIntensity; m.emissiveIntensity = m.userData.calm * (1 + 2.0 * s.hot); }          // ember, fingers of the staff and the panes of his mask
  }

  /** Stoop on top of the clip: the bodies write their joints anew for every picture. */
  function hold(s) {
    const { real, def } = s, k = def.tilt ? 0.1 : (s.seed * 3.1) % 1 - 0.5;
    if (!def.chest && !def.head) return;
    const { chest, head } = real.bones, last = s.last ??= [new THREE.Quaternion(0, 0, 0, 0), new THREE.Quaternion(0, 0, 0, 0)];
    if (last[0].equals(chest.quaternion) && last[1].equals(head.quaternion)) return;                  // nothing has written them since: do not bend twice
    last[0].copy(chest.quaternion.multiply(_q.setFromAxisAngle(X, (def.chest + k * 5) * DEG)));
    if (def.tilt) head.quaternion.multiply(_q.setFromAxisAngle(Z, def.tilt * DEG));
    last[1].copy(head.quaternion.multiply(_q.setFromAxisAngle(X, (def.head - k * 5) * DEG)));
  }

  function wounds(actor, s, dt) {
    const { real } = s, dead = !actor.alive, left = dead ? 0 : clamp((actor.hp ?? 1) / (actor.hpMax || 1), 0, 1);
    const stage = s.force ?? (left > 0.67 ? 0 : left > 0.34 ? 1 : 2);
    if (stage !== s.stage) {
      const points = [];
      for (const [name, at] of LOOSE) {
        const b = real.bones[name]; if (!b) continue;
        const gone = at <= stage;
        if (gone && b.scale.x > 0.5) { b.updateWorldMatrix(true, false); points.push(new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)); }
        b.scale.setScalar(gone ? 0 : 1);
      }
      if (stage > s.stage) { s.flare = 1; onBreak?.(actor, points, stage); }
      s.stage = stage;
    }
    if (dead && !s.fell) { s.fell = true; s.flare = 1.4; onFall?.(actor); } else if (!dead) s.fell = false;
    s.flare = Math.max(0, s.flare - dt * 0.9); s.beat += dt * (1.5 + s.stage * 1.4);
    s.open[0] += ((stage > 0 ? 1 : 0) - s.open[0]) * Math.min(1, dt * 5); s.open[1] += ((stage > 1 ? 1 : 0) - s.open[1]) * Math.min(1, dt * 5);
    const act = actor._act, wind = actor.act && act?.def?.windup ? clamp(act.t / act.def.windup, 0, 1) * (act.t < act.def.windup ? 1 : 0) : 0;       // he glows up before a blow
    const breath = 0.86 + 0.14 * Math.sin(s.beat * 2) * Math.sin(s.beat * 0.7 + 1);
    for (const m of real.materials) m.userData.uniforms?.uStage?.value.set(s.open[0], s.open[1], (0.95 + 0.30 * s.stage) * breath * (1 + 0.9 * wind * wind), s.flare * 0.9);
  }

  return {
    look: (actor) => looks.get(actor) ?? null,
    update(dt) {
      for (const a of G.actors ?? []) {
        const real = a.visual?.real; if (!real?.active) continue;
        if (real.tpl.look) { real.tpl.look.wear(a, real, dt); continue; }                                       // bark, stone, slag: creatureLooks.js
        if (!real.tpl.def.ash) continue;
        const gone = real.materials[0]?.userData.uniforms?.uDead; if (gone) gone.value = a.alive ? 0 : 1;           // only the dead crumble
        if (real.tpl.def.kind === 'beast') continue;
        let s = looks.get(a); if (!s || s.real !== real) s = meet(a, real);
        if (s.id === 'haeuptling') { wounds(a, s, dt); continue; }
        wear(s); kindle(a, s, dt); hold(s);
      }
    },
  };
}
